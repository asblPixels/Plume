"""V9-06 — Formulaire PDF créé dans Plume : à partir d'un document texte (Insertion › Créer un formulaire PDF),
champs posés à la souris (texte, case à cocher, menu déroulant, signature), propriétés réglées dans le panneau
(nom, obligatoire, choix de la liste), vérification dans Plume (relecture pdf-lib) puis relecture du PDF
enregistré avec pypdf (champs AcroForm, types, drapeaux, options).

Usage : python3 tests/formulaire_cree.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, io, os, sys
from playwright.async_api import async_playwright
from pypdf import PdfReader

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

BYTES = """async()=>{const b=await PdfEd.buildBytes();let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 950}, bypass_csp=True, service_workers='block')
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1200)
        await ev("Backstage.close()")
        await ev("Ed.editor.innerHTML = '<h1>Inscription au stage</h1><p>Nom :</p><p>J’accepte le règlement</p><p>Commune :</p><p>Signature :</p>'; Ed.changed && Ed.changed()")

        print('— Insertion › Créer un formulaire PDF')
        await pg.click('#tabbar .tab[data-tab=insertion]'); await pg.wait_for_timeout(300)
        btn = pg.locator('#ribbon [data-cmd="formPdf"]')
        check(await btn.count() == 1 and await btn.is_visible(), 'bouton « Créer un formulaire PDF » dans l’onglet Insertion')
        await btn.hover(); await pg.wait_for_timeout(600)
        check('PDF à remplir' in await ev("(document.getElementById('plTip')||{}).innerText||''"), 'info-bulle du bouton')
        await btn.click()
        for _ in range(40):
            if await ev("PdfEd.isOpen() && document.querySelectorAll('.pe-page').length > 0"): break
            await pg.wait_for_timeout(250)
        await pg.wait_for_timeout(800)
        check(await ev("PdfEd.isOpen()"), 'le document est ouvert comme PDF dans l’éditeur')
        nom = await ev("PdfEd.state.name"); check('formulaire' in str(nom), f'nommé « … - formulaire.pdf » ({nom})')
        check(await ev("document.querySelector('.pe-tab.active').textContent.trim()") == 'Formulaires', 'onglet Formulaires affiché')
        check('Créer le formulaire' in await ev("document.querySelector('.pe-hint').innerText"), 'consigne affichée')

        print('— Champs posés à la souris')
        box = await ev("(()=>{const r=document.querySelector('.pe-page').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        async def poser(tool, x, y):
            await ev(f"PdfEd.setTool('{tool}')"); await pg.wait_for_timeout(200)
            await pg.mouse.click(box[0] + x, box[1] + y); await pg.wait_for_timeout(350)
        async def props(name, required=False, options=None):
            await pg.fill('.pf-row:has-text("Nom") >> nth=0 >> input', name)
            if required: await pg.check('.pf-row:has-text("Obligatoire") input')
            if options: await pg.fill('.pf-row:has-text("Options") textarea', '\n'.join(options))
            await pg.wait_for_timeout(200)
        await poser('form-text', 200, 160); await props('nom', required=True)
        await poser('form-check', 60, 220); await props('reglement', required=True)
        await poser('form-dropdown', 200, 280); await props('commune', options=['Boussu', 'Mons', 'Quaregnon'])
        await poser('form-sig', 200, 360); await props('signature')
        fs = await ev("PdfEd.forms.fields()")
        got = {f['name']: (f['type'], f['required']) for f in fs}
        check(got == {'nom': ('text', True), 'reglement': ('check', True), 'commune': ('dropdown', False), 'signature': ('sig', False)}, f'quatre champs créés et réglés : {got}')

        print('— Vérifier le formulaire (relecture pdf-lib dans Plume)')
        r = await ev("PdfEd.forms.verify()")
        types = {f['name']: f['type'] for f in r['fields']}
        check(types == {'nom': 'text', 'reglement': 'check', 'commune': 'dropdown', 'signature': 'sig'}, f'pdf-lib relit chaque champ avec son type : {types}')
        check(r['missing'] == [], 'aucun champ manquant')
        check([f['options'] for f in r['fields'] if f['name'] == 'commune'][0] == ['Boussu', 'Mons', 'Quaregnon'], 'choix de la liste relus')
        await ev("PdfEd.setTool('select')")
        await ev("PdfEd.run('forms.verify')"); await pg.wait_for_timeout(1500)
        t = await ev("(document.querySelector('.dlg')||{}).innerText||''")
        check('4 champ(s) à remplir' in t and 'Boussu, Mons, Quaregnon' in t, 'dialogue « Vérifier le formulaire » : 4 champs listés')
        await ev("document.querySelectorAll('.dlg-back').forEach(x => x.remove())")

        print('— PDF enregistré relu par pypdf')
        data = base64.b64decode(await ev(BYTES))
        rd = PdfReader(io.BytesIO(data)); f = rd.get_fields() or {}
        ft = {n: str(f[n].get('/FT')) for n in f}
        check(ft == {'nom': '/Tx', 'reglement': '/Btn', 'commune': '/Ch', 'signature': '/Sig'}, f'types AcroForm : {ft}')
        ff = lambda n: int(f[n].get('/Ff', 0))
        check(ff('nom') & 2 and ff('reglement') & 2 and not ff('signature') & 2, 'obligatoire : nom et règlement')
        check(ff('commune') & (1 << 17), 'commune : menu déroulant (combo)')
        opts = [str(o[1] if isinstance(o, list) else o) for o in f['commune'].get('/Opt', [])]   # [export, affiché] ou texte
        check(opts == ['Boussu', 'Mons', 'Quaregnon'], f'options du menu : {opts}')
        annots = [a.get_object() for a in rd.pages[0].get('/Annots', [])]
        check(sum(1 for a in annots if str(a.get('/Subtype')) == '/Widget') == 4, '4 widgets sur la page 1')
        check(not errs, 'aucune erreur JavaScript' + (f' : {errs}' if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)')
    sys.exit(1 if fail else 0)

asyncio.run(main())
