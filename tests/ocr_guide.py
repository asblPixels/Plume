"""V8-12 OCR guidé (éditeur PDF) : page scannée à l'envers détectée, redressée (rotation 180°) et texte
invisible écrit dans le bon sens ; page droite laissée telle quelle ; nettoyage de l'image lue ;
liste des mots mal assurés à relire.

OCR local réel (Tesseract.js de vendor/tesseract), 150 ppp : quelques secondes.
Attention : PdfEd.run(...) renvoie la promesse de toute la commande (fenêtre + OCR). L'attendre dans
page.evaluate bloquait l'ancien test jusqu'au délai maximal ; on lance donc la commande sans l'attendre.

Usage : python3 tests/ocr_guide.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, io, os, shutil, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME') or shutil.which('chromium')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def page_texte(lignes, envers):
    im = Image.new('RGB', (1240, 1754), 'white'); d = ImageDraw.Draw(im)
    f = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    font = ImageFont.truetype(f, 44) if Path(f).exists() else ImageFont.load_default(size=44)
    for i, t in enumerate(lignes):
        d.text((120, 200 + i * 110), t, font=font, fill='black')
    if envers: im = im.rotate(180)
    # ombre progressive vers la droite (main ou lampe) : le nettoyage doit la neutraliser
    sh = Image.new('L', im.size, 0); dsh = ImageDraw.Draw(sh)
    for x in range(400, 1240): dsh.line((x, 0, x, 1754), fill=(x - 400) * 120 // 840)
    return Image.composite(Image.new('RGB', im.size, 'black'), im, sh)

def pdf_test():
    p1 = page_texte(['Objet : demande de remboursement', 'Madame, Monsieur,', 'Veuillez trouver ci-joint ma facture.', 'Avec mes salutations distinguées.'], True)
    p2 = page_texte(['Rendez-vous chez le dentiste', 'Le mardi matin a neuf heures.', 'Merci de prevenir en cas de retard.'], False)
    buf = io.BytesIO(); p1.save(buf, 'PDF', resolution=150, save_all=True, append_images=[p2]); return buf.getvalue()

async def lancer_ocr(pg, prepare=''):
    """Ouvre la fenêtre OCR sans attendre la fin de la commande, règle 150 ppp puis lance."""
    await pg.evaluate("() => { PdfEd.run('po.ocr'); }")
    await pg.wait_for_selector('.dlg select')
    await pg.evaluate("() => { const s = document.querySelectorAll('.dlg select')[1]; s.value = '150'; " + prepare + " }")
    await pg.click('.dlg .btn.primary')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}))
        ctx = await b.new_context(viewport={'width': 1300, 'height': 950}, bypass_csp=True)
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_function("typeof App !== 'undefined' && typeof PdfEd !== 'undefined'")
        b64 = base64.b64encode(pdf_test()).decode()
        await ev("b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); App.openFile(new File([u], 'envers.pdf', { type: 'application/pdf' }), null, null, { pdfMode: 'edit' }); }", b64)
        await pg.wait_for_function("PdfEd.isOpen() && PdfEd.pageCount() === 2", timeout=20000)

        print('— Page à l’envers')
        await ev("() => { PdfEd.run('po.ocr'); }"); await pg.wait_for_selector('.dlg select')
        opts = await ev("[...document.querySelectorAll('.dlg label')].map(l => l.textContent.trim() + (l.querySelector('input[type=checkbox]')?.checked ? ' ✓' : ''))")
        check(any('Nettoyer l’image' in o and o.endswith('✓') for o in opts) and any('Redresser les pages à l’envers' in o and o.endswith('✓') for o in opts), 'options « Nettoyer » et « Redresser » cochées par défaut')
        await ev("() => { document.querySelectorAll('.dlg select')[1].value = '150'; }")
        await pg.click('.dlg .btn.primary')
        await pg.wait_for_function("(document.querySelector('#toast') || {}).textContent?.includes('OCR terminé')", timeout=120000)
        toast = await ev("document.querySelector('#toast').textContent")
        check('redressée(s) : 1.' in toast, 'seule la page 1 est signalée redressée : « %s »' % toast[toast.find('Page(s)'):].strip())
        await pg.wait_for_function("!PdfEd.state.busy && !document.querySelector('.dlg progress')")
        b64 = await ev("(async () => { const u = await PdfEd.buildBytes(); let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); })()")
        pages = PdfReader(io.BytesIO(base64.b64decode(b64))).pages
        check(pages[0].rotation == 180, 'page à l’envers redressée : rotation 180° (%s)' % pages[0].rotation)
        check(pages[1].rotation == 0, 'page droite non tournée (%s)' % pages[1].rotation)
        t1 = await ev("(async () => (await PdfEd.getTextItems(0)).map(i => i.str).join(' '))()")
        t2 = await ev("(async () => (await PdfEd.getTextItems(1)).map(i => i.str).join(' '))()")
        check('remboursement' in t1 and 'salutations' in t1, 'texte de la page retournée reconnu : « %s… »' % t1[:60])
        check('dentiste' in t2, 'texte de la page droite reconnu : « %s… »' % t2[:60])
        # texte écrit dans le bon sens : pypdf lit les mots dans l'ordre, pas à l'envers
        check('remboursement' in pages[0].extract_text(), 'texte invisible lisible dans le fichier (pypdf)')
        await ev("document.querySelectorAll('.dlg-back').forEach(d => d.remove())")

        print('— Mots à relire')
        await ev("""() => { window.__vraiOcr = PdfOcr.recognize; PdfOcr.recognize = async () => ({ text: '', words: [
          { text: 'Monsieur', x: 10, y: 10, w: 80, h: 20, conf: 92 }, { text: 'reglement', x: 100, y: 10, w: 90, h: 20, conf: 41 },
          { text: 'factuer', x: 200, y: 10, w: 70, h: 20, conf: 38 }, { text: 'Boussu', x: 300, y: 10, w: 60, h: 20, conf: 95 } ] }); }""")
        await lancer_ocr(pg, "document.querySelectorAll('.dlg input[type=text]')[0].value = '2'; [...document.querySelectorAll('.dlg label')].find(l => /Ignorer les pages/.test(l.textContent)).querySelector('input').checked = false; [...document.querySelectorAll('.dlg label')].find(l => /Redresser/.test(l.textContent)).querySelector('input').checked = false;")
        await pg.wait_for_function("[...document.querySelectorAll('.dlg .dlg-h')].some(h => /mots à relire/.test(h.textContent))", timeout=30000)
        t = await ev("document.querySelector('.ocr-doutes').innerText")
        check('« reglement »' in t and '« factuer »' in t and 'Monsieur' not in t, 'seuls les mots mal assurés sont listés : ' + t.replace('\n', ' '))
        check('Aller à la page 2' in t, 'bouton « Aller à la page 2 »')
        await pg.click('.ocr-doutes button')
        check(await ev("!document.querySelector('.ocr-doutes')"), '« Aller à la page » ferme la liste')
        await ev("() => { PdfOcr.recognize = window.__vraiOcr; }")
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
