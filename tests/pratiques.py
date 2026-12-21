"""V8-20 Documents pratiques dans l'éditeur PDF : Outils › Reconnaissance › « Ticket / facture ».
Dialogue modifiable, valeurs « À vérifier », liste gardée sur l'appareil et export CSV (Excel belge).
L'extraction elle-même : tests/pratiques.test.js.

Usage : python3 tests/pratiques.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

# PDF texte créé dans la page avec pdf-lib (déjà présent dans Plume) : une ligne par instruction drawText
def ouvrir_pdf(lignes, nom):
    return f"""(async () => {{
      const d = await PDFLib.PDFDocument.create(), f = await d.embedFont(PDFLib.StandardFonts.Helvetica), p = d.addPage([400, 600]);
      {lignes!r}.forEach((l, i) => p.drawText(l, {{ x: 30, y: 560 - i * 18, size: 11, font: f }}));
      await App.openFile(new File([await d.save()], {nom!r}, {{ type: 'application/pdf' }}), null, null, {{ pdfMode: 'edit' }});
    }})()"""

FACTURE = ['Plomberie Dupont SRL', 'Chaussee de Mons 45 - 7000 Mons', 'Facture N° F-2026-042', 'Date de facture : 02/12/2026',
           'Total HTVA 1.380,00', 'TVA 21 % : 289,80', 'Total TVAC 1.669,80 EUR', 'Compte BE71 0961 2345 6769',
           'Communication : +++123/4567/89012+++']
TICKET = ['Friterie Chez Momo', 'Place de Boussu', '19/10/2026', '1 grand cornet 3,50', 'Total 8,50 EUR']
VAL = "(k) => document.getElementById('pr-' + k).value"
BADGE = "(k) => !document.getElementById('pr-' + k).parentNode.querySelector('.pr-verif').hidden"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1200)
        await ev("Backstage.close(); localStorage.removeItem('plume-pratiques-liste')")

        print('— Facture ouverte dans l’éditeur PDF')
        await ev(ouvrir_pdf(FACTURE, 'facture-dupont.pdf'))
        await pg.wait_for_function("PdfEd.isOpen() && PdfEd.pageCount() > 0", timeout=20000)
        check(await ev("!!PdfEd.commands.get('po.pratique')"), 'commande « Ticket / facture » dans l’onglet Outils')
        await ev("document.querySelectorAll('.pe-tab').forEach(t => { if (/Outils/.test(t.textContent)) t.click(); })"); await pg.wait_for_timeout(200)
        btn = pg.locator('[data-id="po.pratique"]').first
        check(await btn.count() == 1 and await btn.is_visible(), 'bouton visible dans le ruban PDF')
        await btn.click()
        await pg.wait_for_selector('.dlg .pratiques', timeout=5000)
        g = lambda k: ev(f"({VAL})('{k}')")
        bad = lambda k: ev(f"({BADGE})('{k}')")
        check(await g('fournisseur') == 'Plomberie Dupont SRL' and await g('date') == '02/12/2026' and await g('numero') == 'F-2026-042', 'fournisseur, date et numéro lus dans le PDF')
        check(await g('total') == '1669,80' and await g('tva') == '289,80', 'total et TVA')
        check(await g('iban') == 'BE71 0961 2345 6769' and not await bad('iban'), 'IBAN valide, non marqué')
        check(await g('communication') == '+++123/4567/89012+++' and await bad('communication'), 'communication au contrôle faux : « À vérifier »')
        audit = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not audit, 'toutes les commandes du dialogue ont une info-bulle' + (f' : {audit}' if audit else ''))
        # correction par l'utilisateur : le marquage disparaît
        await pg.fill('#pr-communication', '+++123/4567/89002+++')
        check(not await bad('communication'), 'valeur corrigée : « À vérifier » retiré')
        await pg.click('.dlg-f button:has-text("Ajouter à la liste")'); await pg.wait_for_timeout(200)
        n = await ev("JSON.parse(localStorage.getItem('plume-pratiques-liste') || '[]').length")
        check(n == 1 and not await ev("!!document.querySelector('.dlg .pratiques')"), 'document ajouté à la liste locale, dialogue fermé')

        print('— Ticket : liste + export CSV')
        await ev(ouvrir_pdf(TICKET, 'ticket-momo.pdf'))
        await pg.wait_for_function("PdfEd.isOpen() && PdfEd.state.name === 'ticket-momo.pdf' && PdfEd.pageCount() > 0", timeout=20000)
        await ev("void PdfEd.run('po.pratique')")
        await pg.wait_for_selector('.dlg .pratiques', timeout=5000)
        check(await g('total') == '8,50' and await bad('fournisseur'), 'ticket lu ; nom du fournisseur deviné « À vérifier »')
        check(await ev("document.getElementById('pr-inclure').checked"), 'case « exporter aussi la liste » cochée')
        await pg.click('.pr-verif >> nth=0')
        check(not await bad('fournisseur'), 'clic sur « À vérifier » : valeur confirmée')
        async with pg.expect_download() as dl:
            await pg.click('.dlg-f button:has-text("Exporter en CSV")')
        d = await dl.value
        raw = open(await d.path(), 'rb').read()
        txt = raw.decode('utf-8-sig')
        lignes = txt.split('\r\n')
        check(raw.startswith(b'\xef\xbb\xbf') and d.suggested_filename.endswith('.csv'), 'CSV en UTF-8 avec BOM (%s)' % d.suggested_filename)
        check(lignes[0].startswith('Fichier;Fournisseur;Date;') and len(lignes) == 4, 'en-tête « ; » + 2 documents (liste + ticket)')
        check(lignes[1].startswith('facture-dupont.pdf;Plomberie Dupont SRL;02/12/2026;F-2026-042;1669,80;289,80;BE71 0961 2345 6769;123/4567/89002;'), 'ligne de la facture corrigée')
        check(lignes[2].startswith('ticket-momo.pdf;Friterie Chez Momo;19/10/2026;;8,50;'), 'ligne du ticket')

        print('— PDF sans texte')
        await ev("""(async () => { const d = await PDFLib.PDFDocument.create(); d.addPage([300, 300]);
          await App.openFile(new File([await d.save()], 'scan.pdf', { type: 'application/pdf' }), null, null, { pdfMode: 'edit' }); })()""")
        await pg.wait_for_function("PdfEd.isOpen() && PdfEd.state.name === 'scan.pdf'", timeout=20000)
        await ev("void PdfEd.run('po.pratique')")
        await pg.wait_for_selector('.dlg .pratiques', timeout=5000)
        t = await ev("document.querySelector('.dlg .pratiques').innerText")
        check('OCR' in t and await bad('total'), 'invite à lancer l’OCR, total « À vérifier »')
        await ev("document.querySelector('.dlg-f button').click()")
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
