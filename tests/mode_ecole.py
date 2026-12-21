"""V8-03 Mode école : activation avec code enseignant, grande taille, police scolaire pour les nouveaux
documents, réglages verrouillés, sortie protégée par le code ; règle de lecture (Affichage).

Usage : python3 tests/mode_ecole.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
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
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, bypass_csp=True)
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1200)

        print('— Règle de lecture (pour tous)')
        await ev("Backstage.close(); Ed.editor.innerHTML = '<p>Première ligne</p><p>Deuxième ligne</p><p>Troisième ligne</p>'")
        await pg.click('#tabbar .tab[data-tab=affichage]')
        await pg.click('#ribbon [data-cmd=readingRuler]')
        r = await ev("({ on: Lecture.on, vis: !document.getElementById('regleLecture').hidden, pressed: document.querySelector('#ribbon [data-cmd=readingRuler]').getAttribute('aria-pressed') })")
        check(r == {'on': True, 'vis': True, 'pressed': 'true'}, 'Affichage › Règle de lecture : activée, bouton enfoncé')
        box = await ev("(() => { const r = Ed.editor.querySelectorAll('p')[1].getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; })()")
        await pg.mouse.move(box[0], box[1]); await pg.wait_for_timeout(100)
        l = await ev("(() => { const r = document.querySelector('#regleLecture .rl-ligne').getBoundingClientRect(); return [r.top, r.bottom]; })()")
        check(l[0] <= box[1] <= l[1], 'la bande claire suit la ligne survolée')
        await pg.click('#ribbon [data-cmd=readingRuler]')
        check(await ev("!Lecture.on && document.getElementById('regleLecture').hidden"), 'second clic : règle retirée')

        print('— Activer le mode école')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(200)
        await pg.click('#prefEcoleActiver')
        await pg.fill('#prefEcoleCode', '12a'); await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(100)
        check(await ev("!Prefs.get('ecole') && !!document.querySelector('#prefEcoleCode')"), 'code invalide refusé, la fenêtre reste ouverte')
        await pg.fill('#prefEcoleCode', '2468'); await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(300)
        st = await ev("({ ecole: Prefs.get('ecole'), taille: document.documentElement.dataset.taille, attr: document.documentElement.hasAttribute('data-ecole'), verrou: !!document.querySelector('.pref-ecole-on'), reglages: document.querySelectorAll('.pref-opt').length })")
        check(st == {'ecole': True, 'taille': 'grande', 'attr': True, 'verrou': True, 'reglages': 0}, 'mode école : interface « grande », réglages remplacés par l’écran verrouillé : ' + str(st))
        await ev("Backstage.close(); App.newDoc ? App.newDoc() : null"); await pg.wait_for_timeout(300)
        f = await ev("({ font: Ed.defaultSettings().fontCss, size: Ed.defaultSettings().size })")
        check(f['font'].startswith('Andika') and f['size'] == 14, 'nouveaux documents : Andika 14 pt')

        print('— Quitter (code enseignant)')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(200)
        await pg.fill('#prefEcoleQuitterCode', '1111'); await pg.click('#prefEcoleQuitter'); await pg.wait_for_timeout(100)
        check(await ev("Prefs.get('ecole')"), 'mauvais code : reste en mode école')
        await pg.fill('#prefEcoleQuitterCode', '2468'); await pg.click('#prefEcoleQuitter'); await pg.wait_for_timeout(300)
        st = await ev("({ ecole: Prefs.get('ecole'), taille: document.documentElement.dataset.taille, reglages: document.querySelectorAll('.pref-opt').length > 0, font: Ed.defaultSettings().fontCss.split(',')[0] })")
        check(st == {'ecole': False, 'taille': 'normale', 'reglages': True, 'font': 'Calibri'}, 'bon code : réglages rendus, taille et police d’origine : ' + str(st))
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
