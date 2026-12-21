"""V8-04 Aide intégrée : visite guidée en quatre étapes (première ouverture et Aide › Visite guidée),
« ? » sur chaque groupe du ruban avec l'aide de chaque bouton et « Montrer » (mini-animation), F1.

Usage : python3 tests/aide.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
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
        # première ouverture « humaine » : navigator.webdriver masqué, aucune préférence enregistrée sauf la copie de secours
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1')
        await pg.wait_for_selector('#visite .visite-bulle', timeout=8000)
        print('— Visite guidée (première ouverture)')
        titres = []
        for i in range(4):
            t = await ev("document.querySelector('.visite-num').textContent + ' | ' + document.querySelector('.visite-bulle h3').textContent")
            titres.append(t)
            spot = await ev("(() => { const s = document.querySelector('.visite-spot').getBoundingClientRect(); return s.width > 20 && s.height > 10; })()")
            if i < 3: await pg.click('#visiteSuiv')
        check(titres == ['Étape 1 sur 4 | Fichier', 'Étape 2 sur 4 | Le ruban', 'Étape 3 sur 4 | Rechercher une commande', 'Étape 4 sur 4 | Aide'], 'quatre étapes dans l’ordre : ' + str(titres))
        check(spot, 'chaque étape met en lumière l’élément réel')
        bulle = await ev("(() => { const r = document.querySelector('.visite-bulle').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()")
        check(bulle, 'la bulle reste dans l’écran')
        await pg.click('#visiteSuiv')
        check(await ev("!document.getElementById('visite') && localStorage.getItem('plume-guide-vu') === '1'"), '« Terminer » ferme la visite, elle n’est plus proposée au démarrage')
        await pg.reload(); await pg.wait_for_timeout(1500)
        check(await ev("!document.getElementById('visite')"), 'pas de visite au second démarrage')
        await pg.click('#tabbar .tab[data-tab=aide]'); await pg.click('#ribbon [data-cmd=visite]')
        check(await ev("!!document.querySelector('#visite')"), 'Aide › Visite guidée la relance')
        await pg.keyboard.press('Escape')
        check(await ev("!document.getElementById('visite')"), 'Échap ferme la visite')

        print('— « ? » sur chaque groupe du ruban')
        n = await ev("[...document.querySelectorAll('#ribbon .rgroup')].map(g => !!g.querySelector('.rgroup-aide'))")
        check(len(n) > 30 and all(n), 'chaque groupe du ruban a son « ? » (%d groupes)' % len(n))
        vides = await ev("""(() => { const out = []; for (const g of document.querySelectorAll('#ribbon .rgroup')) { const n = Aide.groupe(g);
          if (!n) out.push(g.querySelector('.rgroup-label').firstChild.textContent); document.querySelectorAll('.dlg-back').forEach(d => d.remove()); } return out; })()""")
        check(not vides, 'chaque groupe explique au moins un bouton (sans aide : %s)' % vides)
        await pg.click('#tabbar .tab[data-tab=accueil]')
        await pg.hover('#ribbon .rpanel[data-panel=accueil] .rgroup >> nth=0'); await pg.wait_for_timeout(200)
        await pg.click('#ribbon .rpanel[data-panel=accueil] .rgroup >> nth=0 >> .rgroup-aide')
        items = await ev("document.querySelectorAll('.dlg .aide-item').length")
        check(items >= 2, 'le « ? » du premier groupe d’Accueil liste ses boutons (%d)' % items)
        await pg.click('.dlg .aide-montrer >> nth=0'); await pg.wait_for_timeout(200)
        check(await ev("!!document.querySelector('#ribbon .aide-flash') && !document.querySelector('.dlg-back')"), '« Montrer » ferme l’aide et fait clignoter le bouton à sa place')
        await pg.wait_for_timeout(1700)
        check(await ev("!document.querySelector('#ribbon .aide-flash')"), 'l’animation s’arrête seule')

        print('— F1')
        await pg.hover('#ribbon .rpanel[data-panel=accueil] .rgroup >> nth=1'); await pg.keyboard.press('F1'); await pg.wait_for_timeout(200)
        check(await ev("(document.querySelector('.dlg .dlg-h') || {}).textContent?.startsWith('Aide :')"), 'F1 sur un groupe survolé : son aide')
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
