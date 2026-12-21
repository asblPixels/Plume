"""V8-13 Lots : recto-verso remis dans l'ordre, documents séparés dans un même lot, un PDF par document
(noms « Nom - 1.pdf »… réunis dans un .zip dans le navigateur), marqueur conservé après retouche.

Usage : python3 tests/scanner_lots.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, io, os, sys, tempfile, zipfile
from pathlib import Path
from PIL import Image, ImageDraw
from pypdf import PdfReader
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

async def main():
    with tempfile.TemporaryDirectory() as d:
        # pages d'un scan recto-verso « à plat » : R1 R2 R3 puis V3 V2 V1 ; tailles différentes pour les reconnaître
        noms = ['R1', 'R2', 'R3', 'V3', 'V2', 'V1']
        photos = []
        for i, n in enumerate(noms):
            im = Image.new('RGB', (600 + 10 * int(n[1]) + (5 if n[0] == 'V' else 0), 800), 'white'); ImageDraw.Draw(im).text((50, 50), n, fill='black')
            pth = str(Path(d) / f'{i}-{n}.png'); im.save(pth); photos.append(pth)
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME)
            ctx = await b.new_context(viewport={'width': 1200, 'height': 950}, bypass_csp=True, accept_downloads=True)
            await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            ev = pg.evaluate
            await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(800)
            await ev("DocumentScanner.open()")
            await pg.locator('.scanner-dialog input[type=file]').first.set_input_files(photos)
            await pg.wait_for_function("document.querySelectorAll('.scanner-pages button').length === 6")
            largeurs = "Promise.all([...document.querySelectorAll('.scanner-pages img')].map(i => new Promise(r => { const x = new Image(); x.onload = () => r(x.naturalWidth); x.src = i.src; })))"

            print('— Recto-verso')
            await pg.click('#scanner-rectoverso'); await pg.wait_for_timeout(500)
            w = await ev(largeurs)
            ordre = ['R1', 'V1', 'R2', 'V2', 'R3', 'V3']
            attendu = [600 + 10 * int(n[1]) + (5 if n[0] == 'V' else 0) for n in ordre]
            check(w == attendu, 'ordre recto 1, verso 1, recto 2… : ' + str(w))
            await pg.get_by_role('button', name='Annuler la retouche', exact=True).click(); await pg.wait_for_timeout(400)
            check(await ev(largeurs) == [600 + 10 * int(n[1]) + (5 if n[0] == 'V' else 0) for n in noms], 'annulable')
            await pg.click('#scanner-rectoverso'); await pg.wait_for_timeout(400)

            print('— Séparer en documents')
            await pg.click('.scanner-pages button >> nth=2'); await pg.wait_for_timeout(300)
            await pg.click('#scanner-debut'); await pg.wait_for_timeout(300)
            await pg.click('.scanner-pages button >> nth=4'); await pg.wait_for_timeout(300)
            await pg.click('#scanner-debut'); await pg.wait_for_timeout(300)
            libelles = await ev("[...document.querySelectorAll('.scanner-pages span')].map(s => s.textContent)")
            check(libelles == ['Page 1 · Doc 1', 'Page 2 · Doc 1', 'Page 3 · Doc 2', 'Page 4 · Doc 2', 'Page 5 · Doc 3', 'Page 6 · Doc 3'], 'vignettes : document de chaque page')
            await pg.click('.scanner-pages button >> nth=2'); await pg.wait_for_timeout(300)
            await pg.get_by_role('button', name='90° horaire ↻', exact=True).click(); await pg.wait_for_timeout(600)
            check('Doc 2' in await ev("document.querySelectorAll('.scanner-pages span')[2].textContent"), 'le début de document reste après une retouche de la page')

            print('— Un PDF par document')
            await pg.fill('#scanner-name', 'Courrier mutuelle')
            async with pg.expect_download() as dl: await pg.click('#scanner-pardoc')
            dlv = await dl.value
            z = zipfile.ZipFile(await dlv.path())
            check(dlv.suggested_filename == 'Courrier mutuelle.zip', 'un seul téléchargement : Courrier mutuelle.zip')
            check(sorted(z.namelist()) == ['Courrier mutuelle - 1.pdf', 'Courrier mutuelle - 2.pdf', 'Courrier mutuelle - 3.pdf'], 'noms cohérents : ' + str(sorted(z.namelist())))
            pages = [len(PdfReader(io.BytesIO(z.read(n))).pages) for n in sorted(z.namelist())]
            check(pages == [2, 2, 2], 'deux pages par document : ' + str(pages))
            check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
            await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
