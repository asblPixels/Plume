"""Contre-expertise PDF sensible (V8-16).

Corpus : tests/fixtures/pdf/sensible.pdf (généré par tests/fixtures/pdf/generer-pdf.py sensible) contient des secrets
dans : texte caviardé, calque masqué (OCG), formulaire (valeur, apparence, script), pièces jointes (document et annotation),
métadonnées Info et XMP, scripts (nommé, ouverture, page, lien), commentaire, signet, miniature.

Trois parcours, chacun vérifié sur le fichier produit par Plume :
  1. « Masquer » + « Appliquer le masquage » : le texte de la zone n'existe plus nulle part ;
  2. « Assainir » (toutes les cases) : plus aucun secret caché (métadonnées, scripts, pièces jointes, calque, formulaire…) ;
  3. « Protéger » : la copie chiffrée ne laisse rien lire sans le mot de passe, et tout se relit avec.
Recherche : extraction pypdf + recherche d'octets bruts dans le fichier et dans TOUS les flux décompressés
(y compris les objets orphelins que les lecteurs ignorent), en ASCII, hexadécimal et UTF-16.
Usage : PLUME_URL=http://127.0.0.1:8765 python3 tests/pdf_sensible.py
"""
import asyncio, base64, importlib.util, io, os, re, sys, zlib
from playwright.async_api import async_playwright
from pypdf import PdfReader

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
SRC = ROOT + '/tests/fixtures/pdf/sensible.pdf'
SECRETS = None
with open(ROOT + '/tests/fixtures/pdf/generer-pdf.py', encoding='utf-8') as f:
    m = re.search(r'SECRETS = (\{.*?\})\n', f.read(), re.S); SECRETS = eval(m.group(1))
ok = fail = 0


def check(c, msg):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + msg); ok += bool(c); fail += (not c)


def flux(data):
    """Tous les morceaux d'octets lisibles du fichier : brut + chaque flux décompressé (Flate), récursivement."""
    out, todo = [data], [data]
    while todo:
        d = todo.pop()
        for mt in re.finditer(rb'stream\r?\n', d):
            start = mt.end()
            try:
                z = zlib.decompressobj(); x = z.decompress(d[start:start + 50_000_000])
            except zlib.error: continue
            if x and x not in out: out.append(x); todo.append(x)
    # chaînes littérales PDF : séquences d'échappement (\055, \(, \\…) décodées
    deesc = lambda d: re.sub(rb'\\([0-7]{1,3}|.)', lambda g: bytes([int(g.group(1), 8) & 255]) if g.group(1)[0] in b'01234567' else g.group(1), d, flags=re.S)
    return out + [deesc(x) for x in out]


def dechiffre(data, mdp):
    """Copie déchiffrée de TOUS les objets (même orphelins) : chaînes et flux décodés concaténés."""
    from pypdf.generic import IndirectObject, StreamObject
    r = PdfReader(io.BytesIO(data)); r.decrypt(mdp); out = []
    for gen, ids in r.xref.items():
        for num in ids:
            try:
                o = r.get_object(IndirectObject(num, gen, r))
                out.append(repr(o).encode('utf-8', 'replace'))
                if isinstance(o, StreamObject): out.append(o.get_data())
            except Exception: pass
    for num in list(getattr(r, 'xref_objStm', {}) or {}):
        try: out.append(repr(r.get_object(num)).encode('utf-8', 'replace'))
        except Exception: pass
    return b'\n'.join(out)


def formes(s):
    a = s.encode('latin-1')
    u = s.encode('utf-16-be')
    return [a, a.hex().encode(), a.hex().upper().encode(), u, u.hex().encode(), u.hex().upper().encode()]


def fuites(data, cles, mdp=None):
    """→ liste des secrets retrouvés (octets bruts, flux décompressés, texte extrait)."""
    morceaux = flux(data); trouve = []
    texte = ''
    try:
        r = PdfReader(io.BytesIO(data))
        if r.is_encrypted: r.decrypt(mdp or '')
        texte = '\n'.join((p.extract_text() or '') for p in r.pages)
        if r.metadata: texte += ' '.join(str(v) for v in r.metadata.values())
    except Exception as e:
        texte = '' if mdp is None else 'ERREUR ' + str(e)
    for k in cles:
        s = SECRETS[k]
        if s in texte or any(f in m for m in morceaux for f in formes(s)): trouve.append(k)
    return trouve


B64 = lambda b: base64.b64encode(b).decode()
OPEN = """async d=>{const b=Uint8Array.from(atob(d[0]),c=>c.charCodeAt(0));App.openFile(new File([b],d[1],{type:'application/pdf'}));}"""
OCTETS = "(b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s)})"


async def main():
    src = open(SRC, 'rb').read()
    tous = list(SECRETS)
    manq = set(tous) - set(fuites(src, tous))
    check(not manq, 'corpus : les %d secrets sont bien présents dans le fichier d’origine %s' % (len(tous), sorted(manq) or ''))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        ctx = await b.new_context(bypass_csp=True, viewport={'width': 1400, 'height': 900}, accept_downloads=True)
        await ctx.add_init_script("localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(30000); errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))

        async def ouvre():
            await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(700)
            await pg.evaluate(OPEN, [B64(src), 'sensible.pdf']); await pg.wait_for_timeout(600)
            if await pg.locator('.dlg .btn.primary:has-text("Modifier le PDF")').count(): await pg.click('.dlg .btn.primary:has-text("Modifier le PDF")')
            await pg.wait_for_function("PdfEd.isOpen && PdfEd.isOpen() && PdfEd.state.pages.length===2 && !PdfEd.state.busy")
            await pg.wait_for_timeout(500)

        async def octets():
            return base64.b64decode(await pg.evaluate("PdfEd.buildBytes().then(" + OCTETS + ")"))

        async def cmd(i):
            await pg.evaluate(f"(()=>{{PdfEd.run('{i}');return 1}})()"); await pg.wait_for_timeout(400)

        # ---------- 1. Masquage ----------
        print('— Masquer (caviardage définitif)')
        await ouvre()
        items = await pg.evaluate("PdfEd.getTextItems(0)")
        s = next(i for i in items if SECRETS['masque'] in i['str'])
        k = s['str'].index(SECRETS['masque']) / len(s['str'])
        zone = {'x': s['x'] + s['w'] * k - 2, 'y': s['base'] - 14, 'w': s['w'] * (1 - k) + 4, 'h': 19}
        await pg.evaluate("z=>{PdfEd.annots.add({type:'redact',page:0,...z});PdfEd.history.commit('Zone');}", zone)
        tache = asyncio.ensure_future(pg.evaluate("PdfEd.applyRedactions()")); await pg.wait_for_timeout(500)
        await pg.click('.dlg .btn.primary'); await tache; await pg.wait_for_timeout(800)
        out = await octets(); open(os.environ.get('PLUME_TMP', '/tmp') + '/sensible-masque.pdf', 'wb').write(out)
        f = fuites(out, ['masque'])
        check(not f, 'texte caviardé absent : extraction, octets bruts, flux décompressés, objets orphelins')
        check(not fuites(out, ['calque']), 'page convertie en image : le texte du calque masqué n’y revient pas en texte invisible')
        txt = '\n'.join(p.extract_text() for p in PdfReader(io.BytesIO(out)).pages)
        check('Jean Dupont' in txt and 'Page deux publique' in txt, 'le texte hors zone reste lisible et recherchable')

        # ---------- 2. Assainir ----------
        print('— Assainir (informations cachées)')
        await ouvre()
        await cmd('po.sanitize')
        for cb in await pg.locator('.dlg input[type=checkbox]').all():
            if not await cb.is_checked(): await cb.check()
        await pg.click('.dlg .btn:has-text("Assainir")'); await pg.wait_for_timeout(1500)
        out = await octets(); open(os.environ.get('PLUME_TMP', '/tmp') + '/sensible-assaini.pdf', 'wb').write(out)
        caches = [k for k in tous if k != 'masque']
        f = fuites(out, caches)
        check(not f, 'assainir : aucun secret caché ne reste (%s)' % (', '.join(f) or '%d vérifiés' % len(caches)))
        r = PdfReader(io.BytesIO(out))
        check(not r.attachments and '/OpenAction' not in r.trailer['/Root'] and '/OCProperties' not in r.trailer['/Root'] and '/Metadata' not in r.trailer['/Root'],
              'assainir : structure propre (pièces jointes, ouverture automatique, calques, XMP)')
        txt = '\n'.join(p.extract_text() for p in r.pages)
        check('Jean Dupont' in txt and SECRETS['masque'] in txt, 'assainir ne touche pas au texte visible')

        # ---------- 3. Protéger ----------
        print('— Protéger (copie chiffrée)')
        await ouvre()
        await cmd('po.protect')
        pws = pg.locator('.dlg input[type=password]'); await pws.nth(0).fill('ouvre'); await pws.nth(1).fill('ouvre'); await pws.nth(2).fill('chef')
        async with pg.expect_download() as d: await pg.click('.dlg .btn:has-text("Enregistrer la copie protégée")')
        dl = await d.value; path = os.environ.get('PLUME_TMP', '/tmp') + '/sensible-protege.pdf'; await dl.save_as(path)
        out = open(path, 'rb').read()
        r = PdfReader(io.BytesIO(out))
        check(r.is_encrypted, 'copie protégée chiffrée')
        f = fuites(out, tous)
        check(not f, 'sans mot de passe : aucun secret lisible dans les octets ni les flux (%s)' % (', '.join(f) or '%d vérifiés' % len(tous)))
        check(r.decrypt('ouvre') != 0 and 'Jean Dupont' in r.pages[0].extract_text(), 'avec le mot de passe : le document se relit')

        # ---------- 4. Chaîne complète : masquer → assainir → protéger, puis déchiffrement ----------
        print('— Chaîne complète (masquer, assainir, protéger)')
        await ouvre()
        await pg.evaluate("z=>{PdfEd.annots.add({type:'redact',page:0,...z});PdfEd.history.commit('Zone');}", zone)
        tache = asyncio.ensure_future(pg.evaluate("PdfEd.applyRedactions()")); await pg.wait_for_timeout(500)
        await pg.click('.dlg .btn.primary'); await tache; await pg.wait_for_timeout(800)
        await cmd('po.sanitize')
        for cb in await pg.locator('.dlg input[type=checkbox]').all():
            if not await cb.is_checked(): await cb.check()
        await pg.click('.dlg .btn:has-text("Assainir")'); await pg.wait_for_timeout(1500)
        await cmd('po.protect')
        pws = pg.locator('.dlg input[type=password]'); await pws.nth(0).fill('ouvre'); await pws.nth(1).fill('ouvre'); await pws.nth(2).fill('chef')
        async with pg.expect_download() as d: await pg.click('.dlg .btn:has-text("Enregistrer la copie protégée")')
        dl = await d.value; chaine = os.environ.get('PLUME_TMP', '/tmp') + '/sensible-chaine.pdf'; await dl.save_as(chaine)
        out = open(chaine, 'rb').read(); clair = dechiffre(out, 'ouvre')
        check(b'Page deux publique' in clair, 'déchiffrement de contrôle effectif (le texte public est retrouvé en clair)')
        f = [k for k in tous if any(x in clair for x in formes(SECRETS[k])) or fuites(out, [k], 'ouvre')]
        check(not f, 'chaîne complète, une fois déchiffrée : plus aucun secret dans aucun objet (%s)' % (', '.join(f) or '%d vérifiés' % len(tous)))
        r = PdfReader(io.BytesIO(out)); r.decrypt('ouvre')
        check('Jean Dupont' in r.pages[0].extract_text() and len(r.pages) == 2, 'chaîne complète : le texte public reste lisible')

        import shutil, subprocess
        if shutil.which('qpdf'):
            t = os.environ.get('PLUME_TMP', '/tmp')
            bad = [n for n in ('masque', 'assaini') if subprocess.run(['qpdf', '--check', f'{t}/sensible-{n}.pdf'], capture_output=True).returncode != 0]
            bad += [] if subprocess.run(['qpdf', '--password=ouvre', '--check', path], capture_output=True).returncode == 0 else ['protege']
            check(not bad, 'qpdf : fichiers produits valides %s' % (bad or ''))
        check(not errs, 'aucune erreur JavaScript %s' % errs[:3])
        await b.close()
    print(f'\n{ok} réussis, {fail} échec(s)')
    sys.exit(1 if fail else 0)

asyncio.run(main())
