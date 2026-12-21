"""V8-01 « Rendre lisible » : une photo de courrier (feuille posée sur une table, ombre) devient en un clic
une page redressée, en noir et blanc net, en PDF, puis la reconnaissance du texte est lancée.
+ ScannerImage.clean : une ombre ne noircit plus la page (seuil adaptatif).

Usage : python3 tests/rendre_lisible.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def photo(path):
    """Feuille blanche inclinée sur une table sombre, moitié droite dans l'ombre."""
    W, H = 1000, 1300
    img = Image.new('RGB', (W, H), (70, 60, 50))
    page = Image.new('RGB', (760, 1060), 'white'); d = ImageDraw.Draw(page)
    f = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    font = ImageFont.truetype(f, 30) if Path(f).exists() else ImageFont.load_default(size=30)
    for i, t in enumerate(['Objet : rappel de paiement', 'Référence : PLUME-0001', 'Merci de répondre avant le 15 janvier.', 'Madame, Monsieur,', 'Nous vous rappelons que la facture', 'reste impayée à ce jour.']):
        d.text((60, 80 + i * 70), t, font=font, fill=(30, 30, 30))
    img.paste(page.rotate(4, expand=True, fillcolor=(70, 60, 50)), (90, 70))
    shade = Image.new('L', (W, H), 0); sd = ImageDraw.Draw(shade)
    for x in range(W // 2, W): sd.line((x, 0, x, H), fill=int(110 * (x - W / 2) / (W / 2)))
    img = Image.composite(Image.new('RGB', (W, H), 'black'), img, shade)
    img.save(path)

async def main():
    with tempfile.TemporaryDirectory() as dossier:
        p_img = str(Path(dossier) / 'courrier.jpg'); photo(p_img)
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME)
            ctx = await b.new_context(viewport={'width': 1200, 'height': 1000}, bypass_csp=True)
            await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1000)

            print('— Seuil adaptatif (ScannerImage.clean)')
            r = await pg.evaluate("""(() => { const w = 200, h = 100, d = new Uint8ClampedArray(w * h * 4);
              for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 4 * (y * w + x), fond = x < 100 ? 235 : 120, texte = (y > 40 && y < 60 && x % 20 < 8);
                const v = texte ? fond - 90 : fond; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
              ScannerImage.clean(d, w, h); const px = (x, y) => d[4 * (y * w + x)];
              return { fondClair: px(50, 10), fondOmbre: px(150, 10), texteClair: px(42, 50), texteOmbre: px(142, 50) }; })()""")
            check(r == {'fondClair': 255, 'fondOmbre': 255, 'texteClair': 0, 'texteOmbre': 0}, 'fond blanc et texte noir, au soleil comme dans l’ombre : ' + str(r))

            print('— Bouton « Rendre lisible »')
            await pg.evaluate("window.__ocr = 0; DocumentScanner.open()")
            dlg = pg.locator('.scanner-dialog')
            await dlg.locator('input[type=file]').first.set_input_files(p_img)
            await pg.wait_for_function("document.querySelectorAll('.scanner-pages button').length === 1 && !document.querySelector('#scanner-readable').disabled")
            btns = await pg.evaluate("[...document.querySelectorAll('.scanner-dialog .scanner-toolbar button')].map(b => b.textContent)")
            check(any(t.startswith('✨ Rendre lisible') for t in btns), 'bouton « Rendre lisible » présent dans le scanner')
            # la reconnaissance elle-même (Tesseract) est testée ailleurs : ici on vérifie qu'elle est lancée sur le PDF ouvert
            await pg.evaluate("""(() => { const real = App.openFile.bind(App); App.openFile = async (...a) => { window.__pdf = a[0]; const r = await real(...a);
              const c = PdfEd.commands.get('po.ocr'); c.run = async () => { window.__ocr++; }; return r; }; })()""")
            await pg.click('#scanner-readable')
            await pg.wait_for_function("window.__ocr === 1", timeout=60000)
            check(True, 'PDF créé, ouvert dans l’éditeur PDF et reconnaissance du texte lancée')
            b64 = await pg.evaluate("(async () => { const u = new Uint8Array(await window.__pdf.arrayBuffer()); let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); })()")
            import base64, io
            from pypdf import PdfReader
            im = list(PdfReader(io.BytesIO(base64.b64decode(b64))).pages[0].images)[0].image.convert('L')
            w, h = im.size; px = im.tobytes()[::97]; gris = sum(1 for v in px if 40 < v < 215) / len(px)
            st = {'w': w, 'h': h, 'gris': gris}
            if os.environ.get('PLUME_CAPTURE'): im.save(os.environ['PLUME_CAPTURE'])
            check(st and st['h'] > st['w'], 'page redressée en portrait : ' + str(st and (st['w'], st['h'])))
            check(st and st['gris'] < 0.08, 'page en noir et blanc net (part de gris : %.3f)' % (st['gris'] if st else -1))
            check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
            await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
