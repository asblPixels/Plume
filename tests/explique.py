"""V8-02 « Explique-moi ce courrier » dans l'interface : Révision › Comprendre (document Word)
et éditeur PDF (Reconnaissance › Expliquer). L'analyse elle-même : tests/courrier.test.js.

Usage : python3 tests/explique.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PDF = os.path.join(os.path.dirname(__file__), 'fixtures/pdf/texte-simple.pdf')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

LETTRE = ("<p>CPAS de Boussu</p><p>Objet : votre demande d'aide</p><p>Dossier n° CPAS-2026-778</p>"
          "<p>Merci de nous faire parvenir vos fiches de paie avant le 15/01/2027.</p><p>Montant de l'aide : 250,00 €</p>")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, bypass_csp=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1200)

        print('— Document Word : Révision › Comprendre')
        await pg.evaluate(f"Backstage.close(); Ed.editor.innerHTML = {LETTRE!r}")
        await pg.click('#tabbar .tab[data-tab=revision]')
        await pg.click('#ribbon [data-cmd=explain]'); await pg.wait_for_timeout(300)
        t = await pg.evaluate("document.querySelector('.dlg .courrier')?.innerText || ''")
        check('Ce courrier vient du CPAS' in t, 'expéditeur reconnu en langage clair')
        check('Date limite : 15 janvier 2027' in t and '250,00 €' in t and 'CPAS-2026-778' in t, 'date limite, montant et référence affichés')
        check('vérifiez toujours le courrier original' in t, 'avertissement « vérifiez l’original » toujours affiché')
        await pg.evaluate("document.querySelectorAll('.dlg-back').forEach(x => x.remove())")

        print('— Éditeur PDF')
        await pg.evaluate("(async () => { const r = await fetch('tests/fixtures/pdf/texte-simple.pdf'); await App.openFile(new File([await r.blob()], 'courrier.pdf', { type: 'application/pdf' }), null, null, { pdfMode: 'edit' }); })()")
        await pg.wait_for_function("PdfEd.isOpen() && PdfEd.pageCount() > 0", timeout=20000)
        await pg.evaluate("PdfEd.run('po.explain')"); await pg.wait_for_timeout(800)
        t = await pg.evaluate("document.querySelector('.dlg .courrier')?.innerText || ''")
        check(len(t) > 80 and 'ne contient pas de texte' not in t, 'le texte du PDF est lu et résumé (%d caractères)' % len(t))
        check(await pg.evaluate("!!PdfEd.commands.get('po.explain')"), 'commande « Expliquer » dans l’éditeur PDF')
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
