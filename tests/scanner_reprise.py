"""V8-14 Reprise d'une numérisation interrompue : rien n'est gardé sans consentement ; avec la case cochée,
les pages survivent à une fermeture brutale (rechargement), « Reprendre » les rend, « Effacer » les supprime,
elles expirent après 24 h et sont effacées quand le PDF est terminé ou par « Effacer mes traces ».

Usage : python3 tests/scanner_reprise.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

LIRE = """() => new Promise(r => { const q = indexedDB.open('plume-scanner', 1); q.onupgradeneeded = () => q.result.createObjectStore('session');
  q.onsuccess = () => { const db = q.result, g = db.transaction('session').objectStore('session').get('derniere'); g.onsuccess = () => { db.close(); r(g.result ? g.result.pages.length : 0); }; }; })"""

async def main():
    with tempfile.TemporaryDirectory() as d:
        photos = []
        for i in range(2):
            im = Image.new('RGB', (600, 800), 'white'); ImageDraw.Draw(im).text((50, 50), f'Page {i + 1}', fill='black')
            pth = str(Path(d) / f'p{i}.png'); im.save(pth); photos.append(pth)
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME)
            ctx = await b.new_context(viewport={'width': 1200, 'height': 950}, bypass_csp=True)
            await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            ev = pg.evaluate
            async def ouvrir():
                await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(800)
                await ev("DocumentScanner.open()"); await pg.wait_for_selector('.scanner-dialog')
            async def ajouter():
                await pg.locator('.scanner-dialog input[type=file]').first.set_input_files(photos)
                await pg.wait_for_function("document.querySelectorAll('.scanner-pages button').length === 2"); await pg.wait_for_timeout(700)

            print('— Sans consentement')
            await ouvrir()
            check(await ev("!document.getElementById('scanner-keep').checked"), 'case « Garder les pages 24 h » décochée par défaut')
            await ajouter()
            check(await ev(LIRE) == 0, 'rien n’est gardé sans la case')

            print('— Avec consentement : fermeture brutale puis reprise')
            await pg.check('#scanner-keep'); await pg.wait_for_timeout(700)
            check(await ev(LIRE) == 2, 'case cochée : les 2 pages sont gardées sur l’appareil')
            await ouvrir()   # rechargement = fermeture brutale
            await pg.wait_for_selector('#scanner-reprendre', timeout=5000)
            check('2 page(s)' in await ev("document.querySelector('.scanner-resume').textContent"), 'au retour : « 2 page(s) d’une numérisation interrompue »')
            check(await ev("document.getElementById('scanner-keep').checked"), 'le choix est mémorisé')
            await pg.click('#scanner-reprendre')
            await pg.wait_for_function("document.querySelectorAll('.scanner-pages button').length === 2")
            check(await ev("document.querySelector('.scanner-resume').hidden"), '« Reprendre » : les 2 pages reviennent')

            print('— Fin du travail et effacement')
            await pg.get_by_role('button', name='Créer le PDF', exact=True).click()
            await pg.wait_for_function("!document.querySelector('.scanner-dialog .scanner-toolbar button[disabled]') || true"); await pg.wait_for_timeout(1500)
            async with pg.expect_download(): await pg.get_by_role('button', name='Télécharger le PDF', exact=True).click()
            await pg.wait_for_timeout(500)
            check(await ev(LIRE) == 0, 'PDF téléchargé : les pages gardées sont effacées')
            await ajouter(); await pg.wait_for_timeout(700)
            await ouvrir(); await pg.wait_for_selector('#scanner-effacer', timeout=5000)
            await pg.click('#scanner-effacer'); await pg.wait_for_timeout(300)
            check(await ev(LIRE) == 0 and await ev("document.querySelector('.scanner-resume').hidden"), '« Effacer » supprime les pages gardées')

            print('— Expiration et ordinateur partagé')
            await ajouter(); await pg.wait_for_timeout(700)
            await ev("""() => new Promise(r => { const q = indexedDB.open('plume-scanner', 1); q.onsuccess = () => { const db = q.result, st = db.transaction('session', 'readwrite').objectStore('session');
              const g = st.get('derniere'); g.onsuccess = () => { g.result.t -= 25 * 3600 * 1000; st.put(g.result, 'derniere').onsuccess = () => { db.close(); r(); }; }; }; })""")
            await ouvrir(); await pg.wait_for_timeout(800)
            check(await ev("document.querySelector('.scanner-resume').hidden") and await ev(LIRE) == 0, 'après 24 h : rien n’est proposé, les pages sont effacées')
            await ajouter(); await pg.wait_for_timeout(700)
            await ev("Prefs.effacerTraces()"); await pg.wait_for_timeout(300)
            await ouvrir(); await pg.wait_for_timeout(800)
            check(await ev("document.querySelector('.scanner-resume').hidden"), '« Effacer mes traces » supprime aussi les pages gardées')
            check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
            await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
