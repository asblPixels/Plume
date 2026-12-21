"""V8-30 : un seul parcours PDF.
- « Convertir en document texte » (fenêtre d'ouverture ou bouton de l'éditeur PDF) convertit vraiment le PDF
  en document Plume, sans jamais réécrire le fichier PDF d'origine.
- Un aperçu PDF tiré d'un ancien format (Apple Pages) s'ouvre dans l'éditeur Plume PDF.
- L'ancienne visionneuse (js/pdf-fidele.js, PdfEditor) n'est plus utilisée par aucun parcours.

Usage : python3 tests/parcours_pdf.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, io, os, shutil, sys, zipfile
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME') or shutil.which('chromium')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def petit_pdf(lignes):
    """PDF texte minimal (Helvetica), une page, avec table xref exacte."""
    flux = 'BT /F1 18 Tf 72 760 Td ' + ' '.join('(%s) Tj 0 -28 Td' % l for l in lignes) + ' ET'
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
            '<< /Length %d >>\nstream\n%s\nendstream' % (len(flux), flux), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    out = b'%PDF-1.4\n'; offs = []
    for i, o in enumerate(objs):
        offs.append(len(out)); out += ('%d 0 obj\n%s\nendobj\n' % (i + 1, o)).encode('latin-1')
    x = len(out)
    out += ('xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1) + ''.join('%010d 00000 n \n' % o for o in offs)).encode()
    out += ('trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, x)).encode()
    return out

OUVRIR = "([b, nom, mode]) => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); App.dirty = false; App.openFile(new File([u], nom), null, null, mode ? { pdfMode: mode } : {}); }"
ETAT = "() => ({ ancien: typeof PdfEditor !== 'undefined' && PdfEditor.active, pdf: PdfEd.isOpen(), format: App.format, handle: App.fileHandle, texte: Ed.editor.innerText })"

async def main():
    pdf = base64.b64encode(petit_pdf(['Facture de chauffage', 'Montant a payer avant le 15 janvier.'])).decode()
    z = io.BytesIO()
    with zipfile.ZipFile(z, 'w') as a:
        a.writestr('QuickLook/Preview.pdf', petit_pdf(['Apercu du document Pages']))
        a.writestr('Data/rien.bin', b'\x00\x01')
    pages = base64.b64encode(z.getvalue()).decode()
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}))
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900}, bypass_csp=True)
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_function("typeof App !== 'undefined' && typeof PdfEd !== 'undefined'")

        print('— Fenêtre d’ouverture : « Convertir en document texte »')
        await pg.evaluate(OUVRIR, [pdf, 'facture.pdf', None])
        await pg.locator('.dlg').get_by_role('button', name='Convertir en document texte', exact=True).click()
        try: await pg.wait_for_function("Ed.editor.innerText.includes('chauffage')", timeout=15000)
        except Exception: print('DBG', await pg.evaluate("[...document.querySelectorAll('.dlg')].map(d=>d.innerText).join('##')"), await pg.evaluate(ETAT), errs); raise
        e = await pg.evaluate(ETAT)
        check(not e['ancien'] and not e['pdf'], 'ni ancienne visionneuse ni éditeur PDF : document texte')
        check('Montant a payer' in e['texte'], 'texte du PDF dans le document')
        check(e['format'] == 'docx' and e['handle'] is None, 'enregistré comme nouveau document (le PDF d’origine n’est pas réécrit)')

        print('— Éditeur PDF : bouton « Convertir en document texte »')
        await pg.evaluate(OUVRIR, [pdf, 'facture2.pdf', 'edit'])
        await pg.wait_for_function('PdfEd.isOpen() && PdfEd.pageCount() === 1', timeout=15000)
        await pg.evaluate("() => { Ed.editor.innerHTML = '<p>vide</p>'; PdfEd.toWord(); }")
        await pg.locator('.dlg').get_by_role('button', name='Convertir', exact=True).click()
        await pg.wait_for_function("!PdfEd.isOpen() && Ed.editor.innerText.includes('chauffage')", timeout=15000)
        e = await pg.evaluate(ETAT)
        check(not e['ancien'] and e['format'] == 'docx', 'converti en document texte depuis l’éditeur PDF')

        print('— Aperçu PDF d’un ancien format')
        await pg.evaluate(OUVRIR, [pages, 'vieux.pages', None])
        await pg.wait_for_function('PdfEd.isOpen() && PdfEd.pageCount() === 1', timeout=15000)
        e = await pg.evaluate(ETAT)
        check(not e['ancien'], 'aperçu ouvert dans l’éditeur Plume PDF, pas dans l’ancienne visionneuse')
        t = await pg.evaluate("(async () => (await PdfEd.getTextItems(0)).map(i => i.str).join(' '))()")
        check('Apercu du document Pages' in t, 'texte de l’aperçu lisible : « %s »' % t.strip())

        print('— Comparaison : le document Word masqué ne remplace pas le PDF actif')
        await pg.evaluate("void Comparer.ouvrir()")
        await pg.locator('.cmp-radio-doc').wait_for(state='attached')
        check(await pg.evaluate("document.querySelector('.cmp-radio-doc').disabled && document.querySelector('.cmp-radio-fichier').checked"), 'PDF actif : le tampon Word masqué ne peut pas être choisi comme document ouvert')
        await pg.locator('.dlg-f').last.get_by_role('button', name='Annuler', exact=True).click()

        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
