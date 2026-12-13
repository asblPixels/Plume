"""V8-12 OCR guidé (éditeur PDF) : page scannée à l'envers détectée, redressée (rotation 180°) et texte
invisible écrit dans le bon sens ; nettoyage de l'image lue ; liste des mots mal assurés à relire.

Usage : python3 tests/ocr_guide.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, io, os, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def pdf_a_l_envers():
    im = Image.new('RGB', (1240, 1754), 'white'); d = ImageDraw.Draw(im)
    f = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    font = ImageFont.truetype(f, 44) if Path(f).exists() else ImageFont.load_default(size=44)
    for i, t in enumerate(['Objet : demande de remboursement', 'Madame, Monsieur,', 'Veuillez trouver ci-joint ma facture.', 'Avec mes salutations distinguées.']):
        d.text((120, 200 + i * 110), t, font=font, fill='black')
    im = im.rotate(180)
    # ombre sur la moitié droite : le nettoyage doit la neutraliser
    sh = Image.new('L', im.size, 0); ImageDraw.Draw(sh).rectangle((620, 0, 1240, 1754), fill=90)
    im = Image.composite(Image.new('RGB', im.size, 'black'), im, sh)
    buf = io.BytesIO(); im.save(buf, 'PDF', resolution=150); return buf.getvalue()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 950}, bypass_csp=True)
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(900)
        b64 = base64.b64encode(pdf_a_l_envers()).decode()
        await ev("b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); return App.openFile(new File([u], 'envers.pdf', { type: 'application/pdf' }), null, null, { pdfMode: 'edit' }); }", b64)
        await pg.wait_for_function("PdfEd.isOpen() && PdfEd.pageCount() === 1", timeout=20000)

        print('— Page à l’envers')
        await ev("PdfEd.run('po.ocr')"); await pg.wait_for_selector('.dlg')
        opts = await ev("[...document.querySelectorAll('.dlg label')].map(l => l.textContent.trim() + (l.querySelector('input[type=checkbox]')?.checked ? ' ✓' : ''))")
        check(any('Nettoyer l’image' in o and o.endswith('✓') for o in opts) and any('Redresser les pages à l’envers' in o and o.endswith('✓') for o in opts), 'options « Nettoyer » et « Redresser » cochées par défaut')
        await pg.click('.dlg .btn.primary')
        await pg.wait_for_selector('.dlg progress', timeout=20000)
        await pg.wait_for_function("!document.querySelector('.dlg progress')", timeout=240000)
        await pg.wait_for_timeout(800)
        b64 = await ev("(async () => { const u = await PdfEd.buildBytes(); let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); })()")
        page = PdfReader(io.BytesIO(base64.b64decode(b64))).pages[0]
        check(page.rotation == 180, 'page redressée : rotation 180° (%s)' % page.rotation)
        txt = await ev("(async () => (await PdfEd.getTextItems(0)).map(i => i.str).join(' '))()")
        check('remboursement' in txt and 'salutations' in txt, 'texte reconnu après retournement : « %s… »' % txt[:60])
        await ev("document.querySelectorAll('.dlg-back').forEach(d => d.remove())")

        print('— Mots à relire')
        await ev("""window.__vraiOcr = PdfOcr.recognize; PdfOcr.recognize = async () => ({ text: '', words: [
          { text: 'Monsieur', x: 10, y: 10, w: 80, h: 20, conf: 92 }, { text: 'reglement', x: 100, y: 10, w: 90, h: 20, conf: 41 },
          { text: 'factuer', x: 200, y: 10, w: 70, h: 20, conf: 38 }, { text: 'Boussu', x: 300, y: 10, w: 60, h: 20, conf: 95 } ] })""")
        await ev("PdfEd.run('po.ocr')"); await pg.wait_for_selector('.dlg')
        await ev("[...document.querySelectorAll('.dlg label')].find(l => /Ignorer les pages/.test(l.textContent)).querySelector('input').checked = false")
        await pg.click('.dlg .btn.primary')
        await pg.wait_for_function("[...document.querySelectorAll('.dlg .dlg-h')].some(h => /mots à relire/.test(h.textContent))", timeout=30000)
        t = await ev("document.querySelector('.ocr-doutes').innerText")
        check('« reglement »' in t and '« factuer »' in t and 'Monsieur' not in t, 'seuls les mots mal assurés sont listés : ' + t.replace('\n', ' '))
        check('Aller à la page 1' in t, 'bouton « Aller à la page »')
        await ev("PdfOcr.recognize = window.__vraiOcr")
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
