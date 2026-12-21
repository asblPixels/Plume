"""Plume PDF — onglet Formulaires : remplissage, création, détection, données, aplatissement, impression sans champs.
Les PDF produits sont relus avec pypdf (get_fields), qpdf --check et pdftotext.
Lancement : python3 tests/pdf_formulaires.py   (démarre un serveur http.server sur le port 8765 si nécessaire)"""
import asyncio, base64, json, os, socket, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright
from pypdf import PdfReader

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
OUT = tempfile.mkdtemp(prefix='plume-forms-')
FIX = f'{ROOT}/tests/fixtures/pdf/formulaire.pdf'
ok = fail = 0

def check(c, m):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def sh(*a): return subprocess.run(a, capture_output=True, text=True)

def serveur():
    s = socket.socket()
    try: s.connect(('localhost', 8765)); s.close(); return None
    except OSError: return subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def fabrique_non_interactif():
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    p = f'{OUT}/plat.pdf'; c = canvas.Canvas(p, pagesize=A4); c.setFont('Helvetica', 12)
    c.drawString(72, 760, 'Nom :'); c.line(130, 758, 400, 758)
    c.drawString(72, 720, 'Adresse :')                      # « : » suivi d'un blanc
    c.drawString(72, 680, 'Ville : ____________')           # soulignement en texte
    c.rect(72, 636, 12, 12); c.drawString(92, 639, "J'accepte les conditions")
    c.rect(72, 600, 12, 12); c.drawString(92, 603, 'Je suis membre')
    c.rect(72, 540, 260, 30)                                # cadre vide
    c.drawString(72, 500, 'Texte déjà présent, souligné'); c.line(72, 497, 230, 497)
    c.save(); return p


def fabrique_atypiques():
    """PDF tournés / mixtes / volumineux / sans champ / protégé"""
    from pypdf import PdfWriter
    from reportlab.pdfgen import canvas
    from reportlab.lib.pagesizes import A4, landscape
    r = PdfReader(FIX); w = PdfWriter(); w.append(r); w.pages[0].rotate(90)
    w.write(f'{OUT}/tourne.pdf')
    c = canvas.Canvas(f'{OUT}/mixte.pdf', pagesize=A4); f = c.acroForm; c.drawString(72, 780, 'Page A4'); f.textfield(name='a4', x=72, y=700, width=200, height=20); c.showPage()
    c.setPageSize(landscape(A4)); c.drawString(72, 500, 'Paysage'); f.textfield(name='paysage', x=72, y=400, width=200, height=20); c.showPage()
    c.setPageSize((300, 200)); f.textfield(name='petit', x=20, y=100, width=120, height=18); c.showPage(); c.save()
    w = PdfWriter(); w.append(PdfReader(f'{OUT}/mixte.pdf')); w.pages[2].rotate(270); w.write(f'{OUT}/mixte.pdf')
    c = canvas.Canvas(f'{OUT}/gros.pdf', pagesize=A4); f = c.acroForm
    for p in range(30):
        c.drawString(72, 800, f'Page {p+1}')
        for k in range(10): f.textfield(name=f'p{p}_c{k}', x=72, y=740 - k * 60, width=240, height=20)
        c.showPage()
    c.save()
    c = canvas.Canvas(f'{OUT}/vide.pdf', pagesize=A4); c.drawString(72, 700, 'Aucun champ ici'); c.save()

def errs_critiques(e): return [x for x in e if 'pdf-forms' in x]

def lire(path):
    r = PdfReader(path); return r, (r.get_fields() or {})

def val(f, n):
    v = f[n].get('/V'); return None if v is None else str(v)

B64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
OPEN = """async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));App.openFile(new File([b],'entree.pdf',{type:'application/pdf'}));}"""
BYTES = """async()=>{const b=await PdfEd.buildBytes();let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}"""

async def ouvrir(pg, path):
    await pg.evaluate(OPEN, B64(path)); await pg.wait_for_timeout(500)
    await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(1800)

async def sortie(pg, nom):
    p = f'{OUT}/{nom}.pdf'; open(p, 'wb').write(base64.b64decode(await pg.evaluate(BYTES)))
    q = sh('qpdf', '--check', p); check(q.returncode in (0, 3) and 'No syntax or stream encoding errors' in (q.stdout + q.stderr), f'{nom}.pdf : qpdf --check propre')
    return p

async def main():
    srv = serveur(); time.sleep(.6)
    plat = fabrique_non_interactif(); fabrique_atypiques()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1500, 'height': 950}, accept_downloads=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(12000); errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(800)

        print('— Ouverture et champs existants')
        await ouvrir(pg, FIX)
        await pg.evaluate("document.querySelectorAll('.pe-tab')[3].click()"); await pg.wait_for_timeout(300)
        rib = await pg.inner_text('.pe-ribbon')
        for t in ['Afficher les champs', 'Surligner', 'Détecter', 'Aplatir', 'Imprimer sans', 'Importer', 'Exporter', 'Effacer']:
            check(t.lower() in rib.lower(), f'ruban : « {t} »')
        fl = await pg.evaluate("PdfEd.forms.fields()")
        noms = sorted({f['name'] for f in fl})
        check(noms == ['accepte', 'commune', 'newsletter', 'nom', 'prenom', 'remarques', 'statut'], f'champs détectés : {noms}')
        check(await pg.evaluate("document.querySelectorAll('.pf-w').length") >= 9, 'calque de saisie posé sur la page (champs + 3 radios)')
        check(await pg.evaluate("PdfEd.forms.getValues().then(v=>v.nom)") == 'Dupont', 'valeur initiale « Dupont » lue')

        print('— Remplissage + Tab')
        await pg.click('.pf-w[data-fk="e:nom"] input'); await pg.keyboard.press('Control+A')
        await pg.keyboard.type('Éloïse Çelik œuvre à Mons €')
        await pg.keyboard.press('Tab')
        act = await pg.evaluate("document.activeElement.closest('.pf-w').dataset.fk")
        check(act == 'e:prenom', f'Tab passe au champ suivant ({act})')
        await pg.keyboard.type('Zoé')
        await pg.keyboard.press('Tab'); await pg.keyboard.press('Shift+Tab')
        check(await pg.evaluate("document.activeElement.closest('.pf-w').dataset.fk") == 'e:prenom', 'Maj+Tab revient au champ précédent')
        await pg.keyboard.press('Tab'); await pg.keyboard.type('Ligne 1\nLigne 2 é')
        await pg.keyboard.press('Tab')
        check(await pg.evaluate("document.activeElement.closest('.pf-w').dataset.fk") == 'e:accepte', 'Tab atteint la case à cocher')
        await pg.keyboard.press('Space'); await pg.keyboard.press('Tab'); await pg.keyboard.press('Space')   # décoche accepte, coche newsletter
        await pg.click('.pf-w[data-fk="e:statut"][data-wk*="|benevole|"] .pf-c')
        await pg.select_option('.pf-w[data-fk="e:commune"] select', 'Mons')
        v = await pg.evaluate("PdfEd.forms.getValues()")
        check(v['accepte'] is False and v['newsletter'] is True and v['statut'] == 'benevole' and v['commune'] == 'Mons', f'cases / radio / liste : {v}')
        check(await pg.evaluate("PdfEd.state.dirty"), 'document marqué modifié')
        p1 = await sortie(pg, 'rempli'); r, f = lire(p1)
        check(val(f, 'nom') == 'Éloïse Çelik œuvre à Mons €', f"pypdf nom = {val(f,'nom')}")
        check(val(f, 'prenom') == 'Zoé' and 'Ligne 2 é' in (val(f, 'remarques') or ''), 'prénom et remarques (multi-ligne) relus')
        check(val(f, 'newsletter') not in (None, '/Off') and val(f, 'accepte') == '/Off', 'cases à cocher relues')
        check(val(f, 'statut') == '/benevole' and val(f, 'commune') == 'Mons', 'radio et liste déroulante relus')
        t = sh('pdftotext', '-layout', p1, '-').stdout
        check('Éloïse' in t and 'Zoé' in t, 'apparences : texte accentué visible (pdftotext)')

        print('— Undo, effacer, surligner')
        await pg.evaluate("PdfEd.history.undo()"); await pg.wait_for_timeout(400)
        check(await pg.evaluate("PdfEd.history.canRedo()"), 'annuler possible après remplissage')
        await pg.evaluate("PdfEd.history.redo()"); await pg.wait_for_timeout(300)
        await pg.evaluate("PdfEd.forms.clear()"); await pg.wait_for_timeout(300)
        v = await pg.evaluate("PdfEd.forms.getValues()")
        check(v['nom'] == '' and v['newsletter'] is False and v['statut'] == '', 'effacer le formulaire vide tout')
        await pg.evaluate("PdfEd.history.undo()"); await pg.wait_for_timeout(400)
        check(await pg.evaluate("PdfEd.forms.getValues().then(v=>v.prenom)") == 'Zoé', 'annuler restaure les valeurs')
        hl0 = await pg.evaluate("!!document.querySelector('.pf-layer.pf-hl')")
        await pg.evaluate("PdfEd.run('forms.hl')"); await pg.wait_for_timeout(200)
        check(hl0 != await pg.evaluate("!!document.querySelector('.pf-layer.pf-hl')"), 'Surligner les champs bascule la mise en évidence')
        await pg.evaluate("PdfEd.run('forms.show')"); await pg.wait_for_timeout(300)
        check(await pg.evaluate("!!document.querySelector('.pf-flash')"), 'Afficher les champs fait clignoter les champs')

        print('— Données JSON / CSV / FDF / XFDF')
        attendu = await pg.evaluate("PdfEd.forms.getValues()")
        for fmt in ['json', 'csv', 'fdf', 'xfdf']:
            txt = await pg.evaluate("f=>PdfEd.forms.exportData(f)", fmt)
            await pg.evaluate("PdfEd.forms.clear()")
            await pg.evaluate("([t,f])=>PdfEd.forms.importData(t,f)", [txt, fmt])
            got = await pg.evaluate("PdfEd.forms.getValues()")
            check(got['nom'] == attendu['nom'] and got['prenom'] == 'Zoé' and got['newsletter'] is True and got['statut'] == 'benevole' and got['commune'] == 'Mons' and 'Ligne 2' in got['remarques'], f'aller-retour {fmt.upper()}')
        check(json.loads(await pg.evaluate("PdfEd.forms.exportData('json')"))['commune'] == 'Mons', 'JSON valide')
        async with pg.expect_download() as dl:
            await pg.evaluate("PdfEd.commands.get('forms.export').menu()[1].run()")
        d = await dl.value; check(d.suggested_filename.endswith('.csv'), f'téléchargement CSV ({d.suggested_filename})')
        async with pg.expect_file_chooser() as fc:
            await pg.evaluate("PdfEd.run('forms.import')")
        await (await fc.value).set_files({'name': 'd.json', 'mimeType': 'application/json', 'buffer': json.dumps({'prenom': 'Importé', 'commune': 'Boussu'}).encode()})
        await pg.wait_for_timeout(500)
        check(await pg.evaluate("PdfEd.forms.getValues().then(v=>v.prenom+'/'+v.commune)") == 'Importé/Boussu', 'import par sélecteur de fichier')

        print('— Aplatir')
        await pg.evaluate("PdfEd.forms.flatten()"); await pg.wait_for_timeout(800)
        p2 = await sortie(pg, 'aplati'); r, f = lire(p2)
        check(not f, 'plus aucun champ après aplatissement')
        t = sh('pdftotext', '-layout', p2, '-').stdout
        check('Importé' in t and 'Boussu' in t, 'valeurs incorporées au contenu de la page')
        check(await pg.evaluate("document.querySelectorAll('.pf-w').length") == 0, 'plus de calque de saisie')

        print('— Création de champs (8 types) et propriétés')
        await ouvrir(pg, plat) if False else None
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ouvrir(pg, f'{ROOT}/tests/fixtures/pdf/texte-simple.pdf')
        await pg.evaluate("document.querySelectorAll('.pe-tab')[3].click()")
        # un champ tracé à la souris
        await pg.evaluate("PdfEd.setTool('form-text')"); await pg.wait_for_timeout(300)
        box = await pg.evaluate("(()=>{const r=document.querySelector('.pe-page').getBoundingClientRect();return [r.left,r.top,r.width]})()")
        await pg.mouse.move(box[0] + 100, box[1] + 100); await pg.mouse.down(); await pg.mouse.move(box[0] + 260, box[1] + 130, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(400)
        check(await pg.evaluate("PdfEd.state.tool") == 'form-edit', 'après le tracé : mode « Modifier les champs »')
        cs = await pg.evaluate("PdfEd.forms.fields()")
        check(len(cs) == 1 and cs[0]['type'] == 'text' and cs[0]['created'], f'champ texte tracé à la souris : {cs}')
        wb = await pg.evaluate("(()=>{const r=document.querySelector('.pf-w').getBoundingClientRect();return [r.width,r.height]})()")
        check(wb[0] > 100, f'taille du tracé respectée ({wb})')
        # déplacement + redimensionnement à la souris
        r0 = await pg.evaluate("(()=>{const r=document.querySelector('.pf-w').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        await pg.mouse.move(r0[0] + r0[2] / 2, r0[1] + r0[3] / 2); await pg.mouse.down(); await pg.mouse.move(r0[0] + r0[2] / 2 + 60, r0[1] + r0[3] / 2 + 40, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(300)
        r1 = await pg.evaluate("(()=>{const r=document.querySelector('.pf-w').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        check(r1[0] - r0[0] > 40 and r1[1] - r0[1] > 25 and abs(r1[2] - r0[2]) < 2, 'déplacement à la souris')
        await pg.mouse.move(r1[0] + r1[2], r1[1] + r1[3]); await pg.mouse.down(); await pg.mouse.move(r1[0] + r1[2] + 50, r1[1] + r1[3] + 20, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(300)
        r2 = await pg.evaluate("(()=>{const r=document.querySelector('.pf-w').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        check(r2[2] - r1[2] > 30 and r2[3] - r1[3] > 10, 'redimensionnement par la poignée')
        # dupliquer / supprimer
        await pg.evaluate("PdfEd.run('forms.dup')"); await pg.wait_for_timeout(300)
        check(len(await pg.evaluate("PdfEd.forms.fields()")) == 2, 'duplication')
        await pg.keyboard.press('Delete'); await pg.wait_for_timeout(300)
        check(len(await pg.evaluate("PdfEd.forms.fields()")) == 1, 'suppression (touche Suppr)')
        await pg.evaluate("PdfEd.history.undo()"); await pg.wait_for_timeout(300)
        check(len(await pg.evaluate("PdfEd.forms.fields()")) == 2, 'annuler la suppression')
        await pg.evaluate("PdfEd.history.redo()"); await pg.wait_for_timeout(300)
        # les 8 types avec propriétés
        mk = """async()=>{const F=PdfEd.forms,r={};
          r.t=F.create('text',{y:200,x:72,props:{name:'nom_complet',value:'Éloïse à Mons',required:true,maxLen:40,tip:'Votre nom',size:12,color:'#112233',bw:2,bc:'#aa0000',bg:'#ffffcc'}});
          r.c=F.create('check',{y:240,x:72,props:{name:'ok',value:true,readOnly:true}});
          r.r1=F.create('radio',{y:270,x:72,props:{name:'choix',opt:'a',value:'a'}});
          r.r2=F.create('radio',{y:270,x:110,props:{name:'choix',opt:'b',value:'a'}});
          r.l=F.create('list',{y:300,x:72,w:120,h:60,props:{name:'liste',options:['Rouge','Vert','Bleu é'],value:['Vert']}});
          r.m=F.create('dropdown',{y:380,x:72,props:{name:'menu',options:['Un','Deux','Trois'],value:'Deux'}});
          r.b=F.create('button',{y:420,x:72,props:{name:'btn',label:'Réinitialiser',action:'reset'}});
          r.s=F.create('sig',{y:460,x:72,props:{name:'signature',tip:'Signez ici',required:true}});
          r.d=F.create('date',{y:540,x:72,props:{name:'naissance',value:'05/03/2024'}});
          r.n=F.create('text',{y:580,x:72,props:{name:'montant',fmt:{kind:'number',dec:2,sep:3}}});
          return r}"""
        await pg.evaluate(mk); await pg.wait_for_timeout(500)
        check(await pg.evaluate("PdfEd.forms.fields().then(f=>f.length)") == 11, '8 types de champs créés (11 widgets avec la 2e radio, le doublon et le champ tracé)')
        # format nombre / date à la saisie
        await pg.evaluate("PdfEd.setTool('select')"); await pg.wait_for_timeout(400)
        await pg.click('.pf-w[data-fk$="' + (await pg.evaluate("PdfEd.forms.fields().then(f=>f.find(x=>x.name==='montant').key)")).split(':')[1] + '"] input')
        await pg.keyboard.type('1234.5'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("PdfEd.forms.getValues().then(v=>v.montant)") == '1234,50', 'format nombre : 1234.5 → 1234,50')
        kd = (await pg.evaluate("PdfEd.forms.fields().then(f=>f.find(x=>x.name==='naissance').key)")).split(':')[1]
        await pg.click(f'.pf-w[data-fk$="{kd}"] input'); await pg.keyboard.press('Control+A'); await pg.keyboard.type('7.8.24'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("PdfEd.forms.getValues().then(v=>v.naissance)") == '07/08/2024', 'format date : 7.8.24 → 07/08/2024')
        p3 = await sortie(pg, 'cree'); r, f = lire(p3)
        for n in ['nom_complet', 'ok', 'choix', 'liste', 'menu', 'btn', 'signature', 'naissance', 'montant']:
            check(n in f, f'champ « {n} » relu par pypdf')
        check(val(f, 'nom_complet') == 'Éloïse à Mons', 'valeur par défaut accentuée')
        types = {n: str(f[n].get('/FT')) for n in f}
        check(types.get('nom_complet') == '/Tx' and types.get('ok') == '/Btn' and types.get('menu') == '/Ch' and types.get('liste') == '/Ch' and types.get('signature') == '/Sig' and types.get('btn') == '/Btn', f'types AcroForm : {types}')
        ff = lambda n: int(f[n].get('/Ff', 0))
        check(ff('nom_complet') & 2 and ff('ok') & 1 and ff('signature') & 2, 'drapeaux obligatoire / lecture seule')
        fd = [x.get_object() for x in r.trailer['/Root']['/AcroForm']['/Fields'] if str(x.get_object().get('/T')) == 'nom_complet'][0]
        check(str(fd.get('/MaxLen')) == '40' and str(fd.get('/TU')) == 'Votre nom', 'longueur max et info-bulle')
        check(val(f, 'choix') == '/0' and 'b' in str(f['choix'].get('/Opt')) and val(f, 'ok') not in (None, '/Off') and val(f, 'menu') == 'Deux', 'radio / case / menu par défaut')
        check('Vert' in str(f['liste'].get('/V')), 'liste : sélection par défaut')
        w = [a.get_object() for a in r.pages[0]['/Annots']]
        tx = [a for a in w if str(a.get('/T')) == 'nom_complet' or str(a.get('/Parent', {}).get('/T', '') if a.get('/Parent') else '') == 'nom_complet'][0]
        mkd = tx['/MK']; check(abs(float(mkd['/BC'][0]) - 2 / 3) < .01 and len(mkd['/BG']) == 3, 'bordure et fond écrits (MK)')
        check('Tf' in str(tx.get('/DA', '')) and '12' in str(tx.get('/DA', '')), 'police et taille dans /DA')
        t = sh('pdftotext', '-layout', p3, '-').stdout; check('Éloïse à Mons' in t and '07/08/2024' in t, 'apparences visibles (pdftotext)')
        # aplatir ce document (dont signature et bouton)
        await pg.evaluate("PdfEd.forms.flatten()"); await pg.wait_for_timeout(800)
        p4 = await sortie(pg, 'cree-aplati'); check(not lire(p4)[1], 'aplatissement des champs créés')
        check('Éloïse à Mons' in sh('pdftotext', p4, '-').stdout, 'valeurs créées incorporées')

        print('— Imprimer sans les champs')
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ouvrir(pg, FIX)
        await pg.evaluate("PdfEd.forms.setValue('prenom','Léa')")
        pb = f'{OUT}/sans-champs.pdf'; open(pb, 'wb').write(base64.b64decode(await pg.evaluate("PdfEd.forms.buildPrintBytes().then(b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)})")))
        check(not lire(pb)[1] and 'Léa' in sh('pdftotext', pb, '-').stdout, 'impression : champs retirés, valeurs conservées')
        check(sh('qpdf', '--check', pb).returncode in (0, 3), 'qpdf --check (version imprimable)')
        check((await pg.evaluate("PdfEd.forms.fields().then(f=>f.length)")) >= 7, 'le document ouvert garde ses champs')
        await pg.evaluate("window.print=()=>{window.__imp=1}"); await pg.evaluate("PdfEd.run('forms.printnf')"); await pg.wait_for_timeout(2500)
        check(await pg.evaluate("window.__imp") == 1 and (await pg.evaluate("PdfEd.forms.fields().then(f=>f.length)")) >= 7, 'commande « Imprimer sans les champs » : impression lancée, champs conservés')

        print('— Détection sur PDF non interactif')
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ouvrir(pg, plat)
        det = await pg.evaluate("PdfEd.forms.detect()")
        kinds = sorted((d['type'], d['src']) for d in det)
        print('     détectés :', [(d['type'], d['src'], d.get('label')) for d in det])
        check(sum(d['type'] == 'check' for d in det) == 2, 'deux cases vides détectées')
        check(any(d['src'] == 'ligne' and d['label'].startswith('Nom') for d in det), 'ligne de saisie après « Nom : »')
        check(any(d['src'] == 'deux-points' for d in det), '« : » suivi d’un blanc détecté')
        check(any(d['src'] == 'trait' for d in det), 'soulignement en texte détecté')
        check(any(d['src'] == 'cadre' for d in det), 'cadre vide détecté')
        check(not any(d['y'] > 440 and d['y'] < 480 for d in det), 'texte souligné non pris pour un champ')
        await pg.evaluate("document.querySelectorAll('.pe-tab')[3].click()"); await pg.evaluate("()=>{PdfEd.run('forms.detect')}")
        await pg.wait_for_selector('.dlg .pf-det'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("document.querySelectorAll('.dlg .pf-det input[type=checkbox]').length") >= 5, 'dialogue de confirmation avec liste cochable')
        await pg.evaluate("document.querySelector('.dlg .pf-det input[type=checkbox]').click()")   # ignore le 1er
        await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(600)
        n = await pg.evaluate("PdfEd.forms.fields().then(f=>f.length)")
        check(n == len(det) - 1, f'{n} champs créés après confirmation (1 ignoré)')
        await pg.evaluate("PdfEd.setTool('select')"); await pg.wait_for_timeout(300)
        p5 = await sortie(pg, 'detecte'); f = lire(p5)[1]
        check(len(f) == n, f'pypdf relit les {len(f)} champs créés par détection')
        check(any(str(f[k].get('/FT')) == '/Btn' for k in f) and any(str(f[k].get('/FT')) == '/Tx' for k in f), 'cases (/Btn) et textes (/Tx)')

        print('— Panneau liste des champs')
        await pg.evaluate("PdfEd.showPanel('forms')"); await pg.wait_for_timeout(500)
        items = await pg.evaluate("document.querySelectorAll('.pf-list .pf-it').length")
        check(items == n, f'liste de {items} champs dans le panneau')
        await pg.click('.pf-list .pf-it >> nth=0'); await pg.wait_for_timeout(500)
        check(await pg.evaluate("document.activeElement && !!document.activeElement.closest('.pf-w')"), 'clic dans la liste : saut direct et focus sur le champ')


        print('— PDF atypiques')
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ouvrir(pg, f'{OUT}/tourne.pdf')
        check(await pg.evaluate("PdfEd.state.pages[0].rotate") == 90, 'page tournée à 90° ouverte')
        r0 = await pg.evaluate("(()=>{const a=document.querySelector('.pe-page').getBoundingClientRect(),b=document.querySelector('.pf-w[data-fk=\"e:nom\"]').getBoundingClientRect();return [a.width,a.height,b.left-a.left,b.top-a.top,b.width,b.height]})()")
        check(r0[0] > r0[1] and r0[4] < r0[5] and r0[2] >= 0 and r0[3] >= 0 and r0[2] + r0[4] <= r0[0] + 2 and r0[3] + r0[5] <= r0[1] + 2, f'champs placés dans la page tournée {[round(x) for x in r0]}')
        await pg.click('.pf-w[data-fk="e:prenom"] input'); await pg.keyboard.type('Tourné'); await pg.keyboard.press('Tab')
        check(await pg.evaluate("document.activeElement.closest('.pf-w').dataset.fk") == 'e:remarques', 'Tab fonctionne sur page tournée')
        await pg.evaluate("PdfEd.forms.create('text',{page:0,x:50,y:50,props:{name:'neuf',value:'ok'}})")
        pr = await sortie(pg, 'tourne-sortie'); f = lire(pr)[1]
        check(val(f, 'prenom') == 'Tourné' and val(f, 'neuf') == 'ok', 'valeurs écrites (page tournée)')
        det = await pg.evaluate("PdfEd.forms.detect()"); check(isinstance(det, list), 'détection sans erreur sur page tournée')
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ouvrir(pg, f'{OUT}/mixte.pdf')
        check(await pg.evaluate("PdfEd.forms.fields().then(f=>f.map(x=>x.name).join())") == 'a4,paysage,petit', 'pages de formats mixtes (A4, paysage, petit tourné)')
        await pg.evaluate("PdfEd.forms.setValue('petit','Mini')"); await pg.evaluate("PdfEd.forms.setValue('paysage','Large')")
        pm = await sortie(pg, 'mixte-sortie'); f = lire(pm)[1]
        check(val(f, 'petit') == 'Mini' and val(f, 'paysage') == 'Large', 'valeurs écrites (pages mixtes)')
        await pg.click('.pf-w[data-fk="e:a4"] input'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(800)
        check(await pg.evaluate("document.activeElement.closest('.pf-w')?.dataset.fk") == 'e:paysage', 'Tab traverse les pages')
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        t0 = time.time(); await ouvrir(pg, f'{OUT}/gros.pdf')
        check(await pg.evaluate("PdfEd.forms.fields().then(f=>f.length)") == 300, f'gros PDF : 300 champs sur 30 pages ({time.time()-t0:.1f} s)')
        check(await pg.evaluate("document.querySelectorAll('.pf-w').length") < 120, 'seules les pages visibles portent des champs à l’écran')
        await pg.click('.pf-w[data-fk="e:p0_c0"] input'); 
        for _ in range(12): await pg.keyboard.press('Tab'); await pg.wait_for_timeout(120)
        check(await pg.evaluate("document.activeElement.closest('.pf-w')?.dataset.fk") == 'e:p1_c2', 'Tab de la page 1 à la page 2 (gros PDF)')
        await pg.evaluate("PdfEd.forms.setValue('p29_c9','fin')"); pg_ = await sortie(pg, 'gros-sortie'); check(val(lire(pg_)[1], 'p29_c9') == 'fin', 'enregistrement du gros PDF')
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ouvrir(pg, f'{OUT}/vide.pdf')
        for cmd in ['forms.flatten', 'forms.clear', 'forms.export', 'forms.show', 'forms.printnf']:
            if cmd == 'forms.printnf': continue
            await pg.evaluate("c=>{PdfEd.run(c)}", cmd); await pg.wait_for_timeout(400)
        check(not await pg.evaluate("!!document.querySelector('.dlg')"), 'PDF sans champ : aplatir / effacer / exporter se contentent d’un message')
        txt = await pg.evaluate("document.querySelector('.toast, #toast, [class*=toast]')?.textContent || ''"); print('     message :', txt[:80])
        await pg.evaluate("PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await pg.evaluate(OPEN, B64(f'{ROOT}/tests/fixtures/pdf/protege.pdf')); await pg.wait_for_timeout(500)
        await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("PdfEd.forms.fields().then(f=>f.length)") == 0 and not errs_critiques(errs), 'PDF protégé : aucun plantage du module')
        for b_ in await pg.query_selector_all('.dlg .btn'): await b_.click(); break
        await pg.wait_for_timeout(300)

        print('— Console')
        check(not errs, 'zéro erreur console' + ('' if not errs else ' : ' + ' | '.join(errs[:5])))
        await b.close()
    if srv: srv.terminate()
    print(f'\n{ok} OK, {fail} échec(s)  —  fichiers : {OUT}')
    sys.exit(1 if fail else 0)

asyncio.run(main())
