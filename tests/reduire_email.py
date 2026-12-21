"""Réduire un PDF pour l'e-mail : le fichier d'origine n'est jamais remplacé, la version allégée
est enregistrée à part sous « nom-email.pdf ». Lancement : python3 tests/reduire_email.py"""
import asyncio, base64, io, os, random
from PIL import Image
from playwright.async_api import async_playwright

URL = os.environ.get('PLUME_URL', 'http://127.0.0.1:8765').rstrip('/') + '/'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0

def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def gros_pdf():
    """PDF d'une page avec une grande photo JPEG (bruit : se compresse mal, donc lourd)."""
    random.seed(1); im = Image.effect_noise((1800, 1800), 60).convert('RGB')
    b = io.BytesIO(); im.save(b, 'PDF', resolution=150, quality=96); return b.getvalue()

OPEN = """async d=>{const b=Uint8Array.from(atob(d[0]),c=>c.charCodeAt(0));App.openFile(new File([b],d[1],{type:'application/pdf'}));}"""
# Version bureau simulée : on note chaque écriture de fichier, la boîte « Enregistrer sous » répond un chemin choisi.
DESKTOP = """()=>{window.__ecrits=[];window.plumeDesktop=Object.assign(window.plumeDesktop||{},{
  writeFile:async(p,buf)=>{window.__ecrits.push([p,buf.byteLength]);return true;},
  saveDialog:async(nom)=>'C:/Documents/'+nom});return 1}"""

async def main():
    data = gros_pdf()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(bypass_csp=True, viewport={'width': 1300, 'height': 900})
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(20000); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL + '?new=1'); await pg.wait_for_function("typeof App!=='undefined' && typeof PdfEd!=='undefined'")
        await pg.evaluate(DESKTOP)

        print('— Ouverture d’un PDF lourd enregistré sur le disque')
        await pg.evaluate(OPEN, [base64.b64encode(data).decode(), 'photo.pdf', 'C:/Documents/photo.pdf'])
        await pg.wait_for_timeout(600)
        bouton_modifier = pg.locator('.dlg .btn.primary:has-text("Modifier le PDF")')
        if await bouton_modifier.count(): await bouton_modifier.click()
        await pg.wait_for_function("PdfEd.state.open && !PdfEd.state.busy")
        # le chemin d'origine est connu de l'éditeur (comme un fichier ouvert depuis l'explorateur)
        await pg.evaluate("PdfEd.state.path = 'C:/Documents/photo.pdf'")
        avant = await pg.evaluate("PdfEd.state.bytes.length")

        print('— Réduction « Taille e-mail » (réglage proposé par défaut)')
        await pg.evaluate("(()=>{PdfEd.run('po.compress');return 1})()")
        dlg = pg.locator('.dlg').last
        check(await dlg.locator('select').input_value() == 'email', 'niveau « Taille e-mail » choisi par défaut')
        await dlg.locator('.btn:has-text("Optimiser")').click()
        fin = pg.locator('.dlg:has-text("PDF allégé pour l’e-mail")')
        try:
            await fin.wait_for(timeout=60000)
        except Exception:
            await pg.screenshot(path=os.environ.get('CAPTURE', '/tmp/reduire_email.png')); print(await pg.evaluate("document.body.innerText.slice(-600)")); raise
        texte = await fin.inner_text()
        apres = await pg.evaluate("PdfEd.state.bytes.length")
        check(apres < avant * .8, f'document allégé : {avant} → {apres} octets')
        check('photo.pdf' in texte and 'n’est pas modifié' in texte, 'le message dit que le fichier d’origine n’est pas modifié')
        check('photo-email.pdf' in texte, 'le nom de la copie est annoncé (photo-email.pdf)')
        etat = await pg.evaluate("({nom:PdfEd.state.name,chemin:PdfEd.state.path,poignee:!!PdfEd.state.handle})")
        check(etat['nom'] == 'photo-email.pdf' and etat['chemin'] is None and not etat['poignee'], f'le document ouvert devient la copie : {etat}')
        check(await pg.evaluate("document.getElementById('peName')?.textContent") == 'photo-email.pdf', 'le nom affiché devient photo-email.pdf')
        boutons = await fin.locator('.btn').all_inner_texts()
        check(boutons and boutons[0].strip() == 'Enregistrer la copie allégée', f'action principale en premier : {boutons}')

        print('— Enregistrement : jamais sur le fichier d’origine')
        await fin.locator('.btn:has-text("Enregistrer la copie allégée")').click()
        await pg.wait_for_function("window.__ecrits.length>=1")
        ecrits = await pg.evaluate("window.__ecrits")
        check(ecrits[0][0] == 'C:/Documents/photo-email.pdf' and ecrits[0][1] > 0, f'copie écrite à part : {ecrits[0][0]}')
        await pg.evaluate("(()=>{PdfEd.save();return 1})()")
        await pg.wait_for_timeout(400)
        ecrits = await pg.evaluate("window.__ecrits")
        check(all(not e[0].endswith('/photo.pdf') for e in ecrits), f'le fichier d’origine n’est jamais écrit : {[e[0] for e in ecrits]}')

        print('— « Plus tard » : rien n’est écrit, l’original reste protégé')
        await pg.evaluate("PdfEd.forceClose()")
        await pg.evaluate("window.__ecrits=[]")
        await pg.evaluate(OPEN, [base64.b64encode(data).decode(), 'photo.pdf', 'C:/Documents/photo.pdf'])
        await pg.wait_for_timeout(600)
        if await bouton_modifier.count(): await bouton_modifier.click()
        await pg.wait_for_function("PdfEd.state.open && !PdfEd.state.busy")
        await pg.evaluate("PdfEd.state.path = 'C:/Documents/photo.pdf'")
        await pg.evaluate("(()=>{PdfEd.run('po.compress');return 1})()")
        await pg.locator('.dlg').last.locator('.btn:has-text("Optimiser")').click()
        await fin.wait_for()
        await fin.locator('.btn:has-text("Plus tard")').click()
        await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__ecrits.length") == 0, 'rien n’est écrit sans le demander')
        check(await pg.evaluate("PdfEd.state.path") is None, 'un « Enregistrer » ultérieur demandera où écrire la copie')

        print('— Les autres niveaux de compression restent une simple modification du document')
        await pg.evaluate("PdfEd.forceClose()")
        await pg.evaluate(OPEN, [base64.b64encode(data).decode(), 'photo.pdf', 'C:/Documents/photo.pdf'])
        await pg.wait_for_timeout(600)
        if await bouton_modifier.count(): await bouton_modifier.click()
        await pg.wait_for_function("PdfEd.state.open && !PdfEd.state.busy")
        await pg.evaluate("(()=>{PdfEd.run('po.compress');return 1})()")
        d2 = pg.locator('.dlg').last
        await d2.locator('select').select_option('.65'); await d2.locator('.btn:has-text("Optimiser")').click()
        await pg.wait_for_function("document.body.innerText.includes('Optimisation terminée')")
        check(await pg.evaluate("PdfEd.state.name") == 'photo.pdf', 'niveau « Moyenne » : le nom du document ne change pas')

        check(not errs, f'aucune erreur JavaScript {errs}')
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
