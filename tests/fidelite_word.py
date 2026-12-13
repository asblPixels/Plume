"""Fidélité Word mesurable (V8-21).

Ouvre chaque .docx du corpus généré (tests/fixtures/corpus/word, voir tests/fixtures/genere_corpus.py)
dans Plume, le réexporte en .docx, puis compare la structure des deux fichiers :
paragraphes, titres (niveau + texte), listes (niveau + puce/numéro), cellules de tableau,
cellules fusionnées, en-têtes et pieds de page, champs, liens, images, sections, gras et italique.

Taux d'une catégorie = éléments retrouvés / éléments d'origine (comparaison en multiensemble).
Taux d'un fichier = moyenne des catégories présentes. Taux global = moyenne des fichiers.

Usage :
  PLUME_URL=http://127.0.0.1:8783 CHROME=... python3 tests/fidelite_word.py           → contrôle (seuil)
  ... python3 tests/fidelite_word.py --ecrire                                           → met aussi à jour docs/fidelite-word.md
La mesure seule (sans navigateur) est réutilisable : mesure(chemin) et compare(a, b).
"""
import asyncio, base64, collections, os, re, sys, zipfile
import xml.etree.ElementTree as ET

ICI = os.path.dirname(os.path.abspath(__file__))
CORPUS = os.path.join(ICI, 'fixtures', 'corpus', 'word')
SORTIE = os.path.join(os.environ.get('PLUME_TMP', '/tmp'), 'plume-fidelite-word')
DOC = os.path.join(ICI, '..', 'docs', 'fidelite-word.md')
SEUIL = float(os.environ.get('PLUME_SEUIL_WORD', '0.85'))  # garde-fou contre les régressions

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
V = 'urn:schemas-microsoft-com:vml'
w = lambda t: '{%s}%s' % (W, t)

CATS = [('paragraphes', 'Paragraphes (texte)'), ('titres', 'Titres (niveau + texte)'), ('listes', 'Listes (niveau + type)'),
        ('cellules', 'Cellules de tableau'), ('fusions', 'Cellules fusionnées'), ('entetes', 'En-têtes et pieds'),
        ('champs', 'Champs (PAGE, DATE…)'), ('liens', 'Liens'), ('images', 'Images'), ('sections', 'Sections (orientation)'),
        ('gras_italique', 'Gras et italique'), ('alignements', 'Alignements (centré, droite, justifié)')]


def norm(s):
    return re.sub(r'\s+', ' ', (s or '').replace(' ', ' ')).strip()


def oui(el):
    """Valeur booléenne d'une propriété Word (<w:b/>, <w:b w:val="0"/>…)."""
    if el is None: return None
    v = el.get(w('val'))
    return v not in ('0', 'false', 'off')


def mesure(chemin):
    z = zipfile.ZipFile(chemin)
    lit = lambda n: ET.fromstring(z.read(n)) if n in z.namelist() else None
    styles, nums = {}, {}
    st = lit('word/styles.xml')
    if st is not None:
        for s in st.iter(w('style')):
            ppr = s.find(w('pPr'))
            np = ppr.find(w('numPr')) if ppr is not None else None
            ol = ppr.find(w('outlineLvl')) if ppr is not None else None
            styles[s.get(w('styleId'))] = {
                'nom': (s.find(w('name')).get(w('val')) if s.find(w('name')) is not None else '').lower(),
                'base': s.find(w('basedOn')).get(w('val')) if s.find(w('basedOn')) is not None else None,
                'num': np, 'outline': int(ol.get(w('val'))) if ol is not None else None}
    nb = lit('word/numbering.xml')
    if nb is not None:
        abstr = {}
        for a in nb.iter(w('abstractNum')):
            abstr[a.get(w('abstractNumId'))] = {l.get(w('ilvl')): (l.find(w('numFmt')).get(w('val')) if l.find(w('numFmt')) is not None else 'decimal') for l in a.iter(w('lvl'))}
        for n in nb.iter(w('num')):
            an = n.find(w('abstractNumId'))
            if an is not None: nums[n.get(w('numId'))] = abstr.get(an.get(w('val')), {})

    def style_chaine(sid):
        vus = 0
        while sid and sid in styles and vus < 10:
            yield styles[sid]; sid = styles[sid]['base']; vus += 1

    def niveau_titre(p):
        ppr = p.find(w('pPr'))
        sid = ppr.find(w('pStyle')).get(w('val')) if ppr is not None and ppr.find(w('pStyle')) is not None else None
        for s in style_chaine(sid):
            m = re.match(r'heading (\d)$', s['nom'])
            if m: return int(m.group(1))
            if s['nom'] == 'title': return 0
            if s['outline'] is not None and s['outline'] < 9: return s['outline'] + 1
        ol = ppr.find(w('outlineLvl')) if ppr is not None else None
        if ol is not None and int(ol.get(w('val'))) < 9: return int(ol.get(w('val'))) + 1
        return None

    def liste(p):
        ppr = p.find(w('pPr'))
        if ppr is None: return None
        np = ppr.find(w('numPr'))
        if np is None:
            sid = ppr.find(w('pStyle')).get(w('val')) if ppr.find(w('pStyle')) is not None else None
            np = next((s['num'] for s in style_chaine(sid) if s['num'] is not None), None)
        if np is None: return None
        nid = np.find(w('numId')); il = np.find(w('ilvl'))
        nid = nid.get(w('val')) if nid is not None else None
        if nid in (None, '0'): return None
        il = il.get(w('val')) if il is not None else '0'
        fmt = nums.get(nid, {}).get(il, 'decimal')
        return (int(il), 'puce' if fmt == 'bullet' else 'numéro')

    def texte(p):
        out = []
        for e in p.iter():
            if e.tag == w('t'): out.append(e.text or '')
            elif e.tag == w('tab'): out.append(' ')
            elif e.tag in (w('br'), w('cr')) and e.get(w('type')) not in ('page', 'column'): out.append(' ')
        return norm(''.join(out))

    def champs_de(racine):
        res = []
        for e in racine.iter():
            if e.tag == w('fldSimple'): res.append((e.get(w('instr')) or '').split()[0:1])
        instr, enc = [], False
        for e in racine.iter():
            if e.tag == w('fldChar'):
                t = e.get(w('fldCharType'))
                if t == 'begin': instr, enc = [], True
                elif t == 'separate' and enc: res.append(''.join(instr).split()[0:1]); enc = False
                elif t == 'end' and enc: res.append(''.join(instr).split()[0:1]); enc = False
            elif e.tag == w('instrText') and enc: instr.append(e.text or '')
        return [x[0].upper() for x in res if x and x[0].upper() != 'HYPERLINK']

    rels = {}
    rx = lit('word/_rels/document.xml.rels')
    if rx is not None:
        for r in rx: rels[r.get('Id')] = (r.get('Target'), r.get('TargetMode'))

    doc = lit('word/document.xml'); body = doc.find(w('body'))
    m = {k: [] for k, _ in CATS}
    # Paragraphes hors tableaux, titres, listes, gras/italique
    dans_tableau = set()
    for t in body.iter(w('tbl')):
        for p in t.iter(w('p')): dans_tableau.add(p)
    for p in body.iter(w('p')):
        tx = texte(p)
        if not tx: continue
        if p not in dans_tableau: m['paragraphes'].append(tx)
        ppr = p.find(w('pPr')); jc = ppr.find(w('jc')) if ppr is not None else None
        if jc is not None and jc.get(w('val')) in ('center', 'right', 'end', 'both'):
            m['alignements'].append(({'end': 'right'}.get(jc.get(w('val')), jc.get(w('val'))), tx))
        n = niveau_titre(p)
        if n is not None: m['titres'].append((n, tx))
        l = liste(p)
        if l: m['listes'].append((l[0], l[1], tx))
        if n is None:
            for r in p.iter(w('r')):
                rpr = r.find(w('rPr'))
                if rpr is None: continue
                rt = norm(''.join(t.text or '' for t in r.iter(w('t'))))
                if not rt: continue
                for nom, marque in (('b', 'gras'), ('i', 'italique')):
                    if oui(rpr.find(w(nom))):
                        m['gras_italique'] += [(marque, mot) for mot in rt.split()]
    # Tableaux
    for t in body.iter(w('tbl')):
        for tc in t.iter(w('tc')):
            tx = norm(' '.join(texte(p) for p in tc.findall(w('p'))))
            m['cellules'].append(tx)
            tcpr = tc.find(w('tcPr'))
            if tcpr is not None:
                gs = tcpr.find(w('gridSpan'))
                if gs is not None and int(gs.get(w('val'))) > 1: m['fusions'].append(('colonnes', int(gs.get(w('val'))), tx))
                vm = tcpr.find(w('vMerge'))
                if vm is not None and vm.get(w('val')) == 'restart': m['fusions'].append(('lignes', tx))
    # Champs et liens
    m['champs'] += champs_de(body)
    for h in body.iter(w('hyperlink')):
        rid = h.get('{%s}id' % R)
        if rid in rels: m['liens'].append((rels[rid][0].rstrip('/'), texte(h)))
    # Images du corps
    m['images'] += ['corps' for _ in body.iter('{%s}blip' % A)] + ['corps' for _ in body.iter('{%s}imagedata' % V)]
    # Sections : orientation de chaque section
    for sp in list(body.iter(w('sectPr'))):
        pg = sp.find(w('pgSz'))
        if pg is not None:
            larg, haut = int(pg.get(w('w'), 0) or 0), int(pg.get(w('h'), 0) or 0)
            m['sections'].append('paysage' if (pg.get(w('orient')) == 'landscape' or larg > haut) else 'portrait')
        else: m['sections'].append('portrait')
    if len(m['sections']) <= 1: m['sections'] = []  # une seule section : rien à mesurer
    # En-têtes et pieds (tous ceux référencés)
    vus = set()
    for sp in body.iter(w('sectPr')):
        for ref in list(sp.findall(w('headerReference'))) + list(sp.findall(w('footerReference'))):
            cible = rels.get(ref.get('{%s}id' % R), (None,))[0]
            if not cible: continue
            nom = 'word/' + cible.lstrip('/').replace('word/', '')
            racine = lit(nom)
            if racine is None: continue
            genre = 'en-tête' if ref.tag == w('headerReference') else 'pied'
            for p in racine.iter(w('p')):
                tx = texte(p)
                if tx and (genre, tx) not in vus:
                    vus.add((genre, tx)); m['entetes'].append((genre, tx))
            m['champs'] += champs_de(racine)
            m['images'] += [genre for _ in racine.iter('{%s}blip' % A)]
    return m


def compare(a, b):
    """→ {catégorie: (retrouvés, total, manquants)} pour les catégories présentes dans l'original a."""
    res = {}
    for k, _ in CATS:
        if not a[k]: continue
        ca, cb = collections.Counter(a[k]), collections.Counter(b[k])
        ok = sum((ca & cb).values())
        res[k] = (ok, sum(ca.values()), list((ca - cb).elements()))
    return res


def taux(res):
    return sum(ok / tot for ok, tot, _ in res.values()) / len(res) if res else 1.0


async def aller_retour(fichiers):
    from playwright.async_api import async_playwright
    os.makedirs(SORTIE, exist_ok=True)
    url = os.environ.get('PLUME_URL', 'http://127.0.0.1:8765')
    sorties, erreurs = {}, {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'))
        for f in fichiers:
            pg = await b.new_page(viewport={'width': 1300, 'height': 900})
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(url + '/?new=1'); await pg.wait_for_timeout(700)
            data = base64.b64encode(open(os.path.join(CORPUS, f), 'rb').read()).decode()
            await pg.evaluate("""async ([d,n])=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));App.dirty=false;await App.openFile(new File([b],n));}""", [data, f])
            await pg.wait_for_timeout(600)
            o = await pg.evaluate("""async ()=>{const bl=await Formats.build('docx', App.exportCtx());const a=new Uint8Array(await bl.arrayBuffer());let s='';for(const x of a)s+=String.fromCharCode(x);return btoa(s);}""")
            chemin = os.path.join(SORTIE, f)
            open(chemin, 'wb').write(base64.b64decode(o))
            sorties[f] = chemin; erreurs[f] = errs
            await pg.close()
        await b.close()
    return sorties, erreurs


def pct(x): return ('%.1f' % (100 * x)).replace('.', ',') + ' %'


def rapport(resultats):
    lignes = ['# Fidélité Word mesurée (V8-21)', '',
              'Mesure automatique : chaque document du corpus généré (`tests/fixtures/corpus/word/`, produit par '
              '`tests/fixtures/genere_corpus.py`) est ouvert dans Plume puis réenregistré en .docx. '
              'L’outil `tests/fidelite_word.py` compare ensuite la structure des deux fichiers.', '',
              'Taux d’une catégorie = éléments retrouvés / éléments d’origine. Taux d’un fichier = moyenne de ses catégories. '
              'Le taux global est la moyenne des fichiers. Ce taux mesure la **structure** conservée, pas l’apparence au pixel près.', '']
    glob = sum(taux(r) for r in resultats.values()) / len(resultats)
    lignes += ['**Taux global : %s** sur %d documents.' % (pct(glob), len(resultats)), '',
               '| Fichier | Taux | Détail |', '|---|---|---|']
    for f, r in resultats.items():
        det = ', '.join('%s %d/%d' % (dict(CATS)[k].split(' (')[0].lower(), ok, tot) for k, (ok, tot, _) in r.items())
        lignes.append('| %s | %s | %s |' % (f, pct(taux(r)), det))
    lignes += ['', '## Par catégorie', '', '| Catégorie | Retrouvés | Taux |', '|---|---|---|']
    for k, nom in CATS:
        ok = sum(r[k][0] for r in resultats.values() if k in r); tot = sum(r[k][1] for r in resultats.values() if k in r)
        if tot: lignes.append('| %s | %d / %d | %s |' % (nom, ok, tot, pct(ok / tot)))
    manq = [(f, k, x) for f, r in resultats.items() for k, (_, _, ms) in r.items() for x in ms]
    lignes += ['', '## Pertes restantes', '']
    lignes += ['- %s — %s : `%s`' % (f, dict(CATS)[k], x) for f, k, x in manq] or ['Aucune perte mesurée sur ce corpus.']
    lignes += ['', '## Corrections apportées grâce à la mesure', '',
               'Première mesure : 86,5 %. Pertes corrigées :',
               '- en-tête et pied courants remplacés par ceux de la première page quand le document a une « première page différente » (`js/editor.js`, `hfEl`) ;',
               '- en-tête et pied hérités d’une section précédente perdus (`js/docx-import.js`, recherche dans les sections précédentes) ;',
               '- champs DATE, AUTHOR, TITLE… transformés en texte simple : ils sont désormais conservés comme champs Word (`pl-champ`).']
    lignes += ['', '## Limites', '',
               '- Un bon taux sur ce corpus ne garantit pas la même fidélité sur tous les documents Word.',
               '- Les graphiques Word (diagrammes) ne sont pas dans le corpus : python-docx ne sait pas les produire ; Plume les garde comme îlots protégés (voir `tests/ilots.py`).',
               '- Polices, couleurs, marges et interlignes ne sont pas comptés ici (voir `tests/mise_en_page.py`).',
               '- Corpus synthétique : de vrais documents d’établissements restent à ajouter.', '',
               'Relancer la mesure : `python3 tests/fixtures/genere_corpus.py` puis `PLUME_URL=… python3 tests/fidelite_word.py --ecrire`.', '']
    return '\n'.join(lignes), glob


def main():
    fichiers = sorted(f for f in os.listdir(CORPUS) if f.endswith('.docx'))
    sorties, erreurs = asyncio.run(aller_retour(fichiers))
    resultats = {f: compare(mesure(os.path.join(CORPUS, f)), mesure(sorties[f])) for f in fichiers}
    texte, glob = rapport(resultats)
    for f, r in resultats.items():
        print('%-15s %6s  %s' % (f, pct(taux(r)), '; '.join('%s %d/%d' % (k, ok, tot) for k, (ok, tot, _) in r.items())))
        for k, (_, _, ms) in r.items():
            for x in ms: print('    manque', k, x)
    print('GLOBAL', pct(glob))
    if '--ecrire' in sys.argv:
        open(DOC, 'w', encoding='utf-8').write(texte); print('écrit', os.path.normpath(DOC))
    errs = {f: e for f, e in erreurs.items() if e}
    assert not errs, 'Erreurs JavaScript : %r' % errs
    assert glob >= SEUIL, 'Fidélité Word %s sous le seuil %s' % (pct(glob), pct(SEUIL))
    print('OK fidélité Word')


if __name__ == '__main__':
    main()
