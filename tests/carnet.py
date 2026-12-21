"""V10-03 carnet de notes dans l'interface : accès depuis l'accueil, notes, listes à cocher, recherche,
dossiers, conservation sur l'appareil (IndexedDB), export en document Plume.
La logique elle-même : tests/carnet.test.js.

Usage : python3 tests/carnet.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, service_workers='block')
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off'); localStorage.setItem('plume-memoire','on');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1500)
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(300)

        print('— Accès depuis l’accueil')
        check(await ev("!!document.querySelector('#backstage .bs-card-carnet')"), 'carte « Carnet de notes » sur l’accueil')
        await pg.click('#backstage .bs-card-carnet'); await pg.wait_for_timeout(400)
        check(await ev("!!document.querySelector('.dlg .carnet')"), 'le carnet s’ouvre')
        check('Pas encore de note' in await ev("document.querySelector('.cn-liste').innerText"), 'carnet vide expliqué')

        print('— Notes et listes à cocher')
        await pg.click('.cn-nouvelle'); await pg.wait_for_timeout(100)
        await pg.keyboard.type('Courses du samedi')
        check(await ev("!!document.querySelector('.dlg .carnet')"), 'Entrée/frappe dans le titre ne ferme pas la fenêtre')
        await pg.fill('.cn-texte', 'Penser au marché')
        await pg.click('.cn-ajout-tache'); await pg.keyboard.type('Pain'); await pg.keyboard.press('Enter'); await pg.keyboard.type('Lait')
        check(await ev("document.querySelectorAll('.cn-t').length") == 2, 'Entrée ajoute l’élément suivant de la liste')
        await pg.click('.cn-t >> nth=0 >> .cn-coche')
        check(await ev("document.querySelector('.cn-t').classList.contains('fait')"), 'élément coché, barré')
        check('1 sur 2' in await ev("document.querySelector('.cn-item.on').innerText"), 'avancement dans la liste des notes')
        await pg.click('.cn-nouvelle'); await pg.fill('.cn-titre', 'Mutuelle'); await pg.fill('.cn-texte', 'Envoyer le certificat médical')
        await pg.select_option('.cn-dossier', 'Santé')
        check(await ev("document.querySelectorAll('.cn-item').length") == 2, 'deux notes')
        await pg.click('.cn-nouvelle'); await pg.click('.cn-item:has-text("Mutuelle")')
        check(await ev("document.querySelectorAll('.cn-item').length") == 2, 'une note laissée vide n’est pas gardée')

        print('— Recherche et dossiers')
        await pg.fill('.cn-cherche', 'certificat medical'); await pg.wait_for_timeout(100)
        check(await ev("[...document.querySelectorAll('.cn-item b')].map(x => x.textContent)") == ['Mutuelle'], 'recherche sans accents')
        await pg.fill('.cn-cherche', ''); await pg.select_option('.cn-filtre', 'Santé'); await pg.wait_for_timeout(100)
        check(await ev("[...document.querySelectorAll('.cn-item b')].map(x => x.textContent)") == ['Mutuelle'], 'filtre par dossier « Santé »')
        await pg.select_option('.cn-filtre', '-'); await pg.wait_for_timeout(100)
        check(await ev("[...document.querySelectorAll('.cn-item b')].map(x => x.textContent)") == ['Courses du samedi'], 'filtre « Sans dossier »')
        await pg.select_option('.cn-filtre', '')
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans le carnet %s' % [g['html'][:80] for g in gaps])
        if os.environ.get('CAPTURE'): await pg.screenshot(path=os.environ['CAPTURE'])

        print('— Gardé sur l’appareil')
        await pg.click('.dlg-f .btn'); await pg.wait_for_timeout(500)
        await pg.reload(); await pg.wait_for_timeout(1500)
        n = await ev("Carnet.lire().then(l => l.map(n => n.titre))")
        check(sorted(n) == ['Courses du samedi', 'Mutuelle'], 'notes retrouvées après redémarrage (IndexedDB) : %s' % n)

        print('— En faire un document')
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(300)
        await pg.click('#backstage .bs-card-carnet'); await pg.wait_for_timeout(400)
        await pg.click('.cn-item:has-text("Courses du samedi")')
        await pg.click('.cn-document'); await pg.wait_for_timeout(800)
        doc = await ev("Ed.editor.innerText")
        check(not await ev("!!document.querySelector('.dlg .carnet')") and 'Courses du samedi' in doc and '☑ Pain' in doc and '☐ Lait' in doc and 'Penser au marché' in doc, 'document Plume créé à partir de la note')
        check(await ev("document.querySelector('#docTitle').value") == 'Courses du samedi', 'nom du document = titre de la note')

        print('— Suppression')
        await ev("void Carnet.ouvrir()"); await pg.wait_for_timeout(400)
        await pg.click('.cn-item:has-text("Mutuelle")'); await pg.click('.cn-suppr'); await pg.wait_for_timeout(200)
        await pg.click('.dlg-f .btn.primary:has-text("Supprimer")'); await pg.wait_for_timeout(300)
        check(await ev("document.querySelectorAll('.cn-item').length") == 1, 'note supprimée')
        check(not errs, 'aucune erreur JavaScript %s' % errs)
        await b.close()
    print(f'\n{ok} réussis, {fail} échoués')
    sys.exit(1 if fail else 0)

asyncio.run(main())
