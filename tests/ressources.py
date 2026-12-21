"""Ressources mesurées (V8-25) : gros fichiers, refus propres, annulation, aucun plantage.

Corpus généré à la volée (tests/fixtures/generer_gros.py, jamais commité) dans $PLUME_TMP/gros :
PDF de 300 pages, image 8000 × 8000 (PNG 88 Mo et JPEG), .docx de 500 pages, PNG « bombe » de 20000 × 20000.
Chaque étape mesure la durée et la mémoire JavaScript (performance.memory) et vérifie :
  - PDF 300 pages : ouverture dans l'éditeur, rendu de la dernière page, enregistrement, conversion en texte ;
    export en images et OCR lancés puis ANNULÉS (fichier non modifié, rien n'est téléchargé) ;
  - .docx 500 pages : ouverture et réenregistrement ;
  - image 8000 × 8000 : réduite à 4000 px avec un message (document, annotation PDF, « Images vers PDF ») ;
  - image 20000 × 20000 : refusée avec un message clair, sans décodage ;
  - fichier au-delà de la limite d'ouverture : refusé avant lecture, avec un message clair.
Plafond mémoire vérifié : 1 Go de tas JavaScript (cible PC de 4 Go).
Usage : PLUME_URL=http://127.0.0.1:8765 python3 tests/ressources.py   (≈ 2 min : hors CI)
"""
import asyncio, os, subprocess, sys, time
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
G = os.path.join(os.environ.get('PLUME_TMP', '/tmp'), 'gros') + '/'
TAS_MAX = 1000   # Mo
ok = fail = 0
mesures = []


def check(c, msg):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + msg, flush=True); ok += bool(c); fail += (not c)


async def main():
    subprocess.run([sys.executable, ROOT + '/tests/fixtures/generer_gros.py', G], check=True, stdout=subprocess.DEVNULL)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--enable-precise-memory-info'])
        ctx = await b.new_context(bypass_csp=True, viewport={'width': 1400, 'height': 900}, accept_downloads=True)
        await ctx.add_init_script("localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(120000); errs = []; telech = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('crash', lambda: errs.append('PLANTAGE de l’onglet'))
        pg.on('download', lambda d: telech.append(d.suggested_filename))
        ev = pg.evaluate
        tas = lambda: ev("Math.round(performance.memory.usedJSHeapSize/1e6)")
        dlgs = lambda: ev("[...document.querySelectorAll('.dlg-back')].map(d=>d.innerText.replace(/\\s+/g,' '))")
        toasts = []

        async def depart():
            await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(900)
            await ev("""(()=>{const i=Object.assign(document.createElement('input'),{type:'file',id:'__f',hidden:true,multiple:true});document.body.append(i);
              const t=window.toast;window.toast=(m,...a)=>{(window.__toasts=window.__toasts||[]).push(String(m));return t(m,...a)};
              if(window.PdfEd){const pt=PdfEd.toast;PdfEd.toast=(m,...a)=>{(window.__toasts=window.__toasts||[]).push(String(m));return pt.call(PdfEd,m,...a)};}return 1})()""")

        async def fichier(*noms):
            await pg.set_input_files('#__f', [G + n for n in noms])

        def mesure(nom, t0, mo):
            d = round(time.time() - t0, 1); mesures.append((nom, d, mo)); return f'{d} s, tas {mo} Mo'

        async def ouvre_pdf():
            await fichier('gros-300p.pdf')
            await ev("(()=>{App.openFile(document.getElementById('__f').files[0],null,null,{pdfMode:'edit'});return 1})()")
            await pg.wait_for_function("PdfEd.isOpen && PdfEd.isOpen() && PdfEd.state.pages.length===300 && !PdfEd.state.busy")

        # ---------- PDF 300 pages ----------
        print('— PDF de 300 pages', flush=True)
        await depart(); t0 = time.time()
        await ouvre_pdf(); mo = await tas()
        check(time.time() - t0 < 30 and mo < TAS_MAX, 'ouverture dans l’éditeur : ' + mesure('PDF 300 p : ouverture', t0, mo))
        t0 = time.time()
        await ev("(()=>{PdfEd.goToPage(299,true);return 1})()")
        await pg.wait_for_function("PdfEd.state.cur===299", timeout=30000); await pg.wait_for_timeout(1500)
        rendu = await ev("(()=>{const c=[...document.querySelectorAll('#pdfEd canvas')].filter(c=>c.width>300);return c.length})()")
        check(rendu > 0, 'dernière page atteinte et dessinée : ' + mesure('PDF 300 p : aller à la page 300', t0, await tas()))
        t0 = time.time(); n = await ev("PdfEd.buildBytes().then(b=>b.length)")
        check(n > 500_000, 'enregistrement (%d Ko) : ' % (n // 1024) + mesure('PDF 300 p : enregistrement', t0, await tas()))

        # export en images, annulé
        t0 = time.time(); telech.clear()
        await ev("(()=>{PdfEd.commands.get('po.export').menu()[0].run();return 1})()"); await pg.wait_for_timeout(500)
        await pg.click('.dlg .btn:has-text("Exporter")')
        await pg.wait_for_function("[...document.querySelectorAll('.dlg')].some(d=>/Page \\d+/.test(d.innerText))", timeout=30000)
        await pg.click('.dlg .btn:has-text("Annuler")')
        await pg.wait_for_function("!document.querySelector('progress')", timeout=60000); await pg.wait_for_timeout(500)
        t = await ev("window.__toasts||[]")
        check(any('annulé' in x for x in t) and not telech, 'export en images de 300 pages annulé en cours, rien n’est téléchargé : ' + mesure('PDF 300 p : export images annulé', t0, await tas()))

        # OCR de toutes les pages, annulé
        t0 = time.time(); await ev("window.__toasts=[]")
        await ev("(()=>{PdfEd.run('po.ocr');return 1})()"); await pg.wait_for_timeout(500)
        cb = pg.locator('.dlg label:has-text("Ignorer les pages") input[type=checkbox]')
        if await cb.count() and await cb.is_checked(): await cb.uncheck()
        await pg.click('.dlg .btn:has-text("Lancer")')
        await pg.wait_for_function("[...document.querySelectorAll('.dlg')].some(d=>/Page \\d+ \\(/.test(d.innerText))", timeout=60000)
        await pg.click('.dlg .btn:has-text("Annuler")')
        await pg.wait_for_function("!document.querySelector('progress')", timeout=120000); await pg.wait_for_timeout(500)
        t = await ev("window.__toasts||[]")
        check(any('OCR annulé' in x for x in t) and not await ev("PdfEd.state.dirty"), 'OCR de 300 pages annulé en cours, PDF non modifié : ' + mesure('PDF 300 p : OCR annulé', t0, await tas()))

        # limite d'ouverture (abaissée sous la taille du fichier pour le test)
        await ev("window.__lim=Ressources.LIMITES.fichierMo;Ressources.LIMITES.fichierMo=0.5")
        await fichier('gros-300p.pdf')
        r = await ev("App.openFile(document.getElementById('__f').files[0],null,null,{pdfMode:'edit'})")
        d = await dlgs()
        check(r is False and any('Fichier trop volumineux' in x and 'jusqu’à 0.5 Mo' in x for x in d), 'fichier au-delà de la limite : refusé avant lecture, message clair')
        await ev("Ressources.LIMITES.fichierMo=window.__lim;document.querySelectorAll('.dlg-back').forEach(d=>d.remove())")
        check(await ev("Ressources.LIMITES.fichierMo") >= 300, 'limite réelle d’ouverture : %s Mo' % await ev("Ressources.LIMITES.fichierMo"))

        # image 8000 × 8000 en annotation PDF, puis image 20000 × 20000 refusée
        await ev("window.__toasts=[]"); await fichier('image-8000.png'); t0 = time.time()
        await ev("PdfEd.addImageFile(document.getElementById('__f').files[0],0,null)")
        t = await ev("window.__toasts||[]")
        check(any('réduite à 4000 × 4000' in x for x in t), 'image 8000 × 8000 posée sur le PDF : réduite à 4000 px, message : ' + mesure('Image 8000 px sur le PDF', t0, await tas()))
        await ev("window.__toasts=[]"); await fichier('bombe-20000.png'); t0 = time.time()
        await ev("PdfEd.addImageFile(document.getElementById('__f').files[0],0,null)")
        t = await ev("window.__toasts||[]")
        check(any('trop grande' in x and '20000 × 20000' in x for x in t), 'image 20000 × 20000 sur le PDF : refusée, message clair : ' + mesure('Image 20000 px sur le PDF (refus)', t0, await tas()))

        # Images vers PDF avec l'image 8000 × 8000 (PNG 88 Mo)
        await ev("window.__toasts=[]"); telech.clear(); t0 = time.time()
        await ev("(()=>{PdfEd.run('po.img2pdf');return 1})()"); await pg.wait_for_timeout(500)
        await pg.set_input_files('.dlg input[type=file]', [G + 'image-8000.png', G + 'image-8000.jpg'])
        async with pg.expect_download(timeout=120000) as dl: await pg.click('.dlg .btn:has-text("Créer")')
        f = await (await dl.value).path(); taille = os.path.getsize(f)
        t = await ev("window.__toasts||[]")
        check(any('2 image(s) très grande(s) réduite(s)' in x for x in t) and taille < 30e6, 'Images vers PDF (8000 px) : PDF de %.1f Mo, images réduites signalées : ' % (taille / 1e6) + mesure('Images vers PDF (2 × 8000 px)', t0, await tas()))

        # conversion du PDF de 300 pages en document texte
        await depart(); await fichier('gros-300p.pdf'); t0 = time.time()
        await ev("(()=>{App.openFile(document.getElementById('__f').files[0],null,null,{pdfMode:'convert'});return 1})()")
        await pg.wait_for_function("!App._opening && Ed.editor.children.length>100", timeout=120000)
        check(time.time() - t0 < 60, 'PDF de 300 pages converti en document texte (%d blocs) : ' % await ev("Ed.editor.children.length") + mesure('PDF 300 p : conversion en texte', t0, await tas()))

        # ---------- Word 500 pages ----------
        print('— Document Word de 500 pages', flush=True)
        await depart(); await fichier('gros-500p.docx'); t0 = time.time()
        await ev("(()=>{App.openFile(document.getElementById('__f').files[0]);return 1})()")
        await pg.wait_for_function("!App._opening && Ed.editor.children.length>3000", timeout=120000)
        mo = await tas()
        check(time.time() - t0 < 60 and mo < TAS_MAX, 'ouverture (%d blocs) : ' % await ev("Ed.editor.children.length") + mesure('Word 500 p : ouverture', t0, mo))
        t0 = time.time(); n = await ev("App.buildDocx().then(b=>b.size||b.length)")
        check(n > 100_000, 'réenregistrement en .docx (%d Ko) : ' % (n // 1024) + mesure('Word 500 p : enregistrement', t0, await tas()))

        # ---------- Images dans un document ----------
        print('— Images dans un document', flush=True)
        await depart()
        for nom in ('image-8000.png', 'image-8000.jpg'):
            await ev("window.__toasts=[];Ed.editor.innerHTML='<p><br></p>'"); await fichier(nom); t0 = time.time()
            await ev("Ed.insertImageFile(document.getElementById('__f').files[0])")
            nat = await ev("(()=>{const i=Ed.editor.querySelector('img');return i?i.naturalWidth+'x'+i.naturalHeight:null})()")
            t = await ev("window.__toasts||[]")
            n = await ev("App.buildDocx().then(b=>b.size||b.length)")
            check(nat == '4000x4000' and any('réduite à 4000 × 4000' in x for x in t) and n < 30e6,
                  '%s inséré : réduit à %s, message affiché, .docx de %.1f Mo : ' % (nom, nat, n / 1e6) + mesure('Document : ' + nom, t0, await tas()))
        await ev("Ed.editor.innerHTML='<p><br></p>'"); await fichier('bombe-20000.png'); t0 = time.time()
        await ev("Ed.insertImageFile(document.getElementById('__f').files[0])")
        d = await dlgs()
        check(any('Image trop grande' in x and '20000 × 20000' in x for x in d) and not await ev("Ed.editor.querySelector('img')"),
              'image 20000 × 20000 : refusée sans décodage, message clair : ' + mesure('Document : image 20000 px (refus)', t0, await tas()))

        check(max(m for _, _, m in mesures) < TAS_MAX, 'tas JavaScript maximal mesuré : %d Mo (plafond %d Mo)' % (max(m for _, _, m in mesures), TAS_MAX))
        check(not errs, 'aucun plantage ni erreur JavaScript %s' % errs[:3])
        await b.close()
    print('\nMesures (durée, tas JavaScript après l’étape) :')
    for nom, d, mo in mesures: print(f'  {nom:<40} {d:>6} s  {mo:>5} Mo')
    print(f'\n{ok} réussis, {fail} échec(s)')
    sys.exit(1 if fail else 0)

asyncio.run(main())
