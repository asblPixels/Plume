"""V8-09 Mises à jour automatiques ou manuelles (Fichier › Préférences), « Mettre à jour maintenant » comme Office.
Version en ligne : simple explication. Application de bureau : simulée (window.plumeDesktop.update).

Usage : python3 tests/mises_a_jour.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

INIT = "Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');"
BUREAU = INIT + """
window.__maj = { auto: [], checks: 0, reponse: 'a-jour' };
window.plumeDesktop = { platform: 'win32', onOpenFile: () => {}, onQuitRequested: () => {}, takeLaunchFiles: async () => [], update: {
  state: async () => ({ current: '7.5.1', available: '7.6.0', ready: false }),
  onReady: () => {}, restart: async () => {},
  auto: async v => { if (typeof v === 'boolean') __maj.auto.push(v); return true; },
  check: async () => { __maj.checks++; return __maj.reponse; } } };
"""

async def prefs(pg):
    await pg.evaluate("Backstage.open('prefs')")
    await pg.wait_for_timeout(200)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        print('— Version en ligne')
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, bypass_csp=True)
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        await prefs(pg)
        t = await pg.evaluate("[...document.querySelectorAll('.pref-bloc')].find(s => s.querySelector('h2').textContent === 'Mises à jour')?.innerText || ''")
        check('se met à jour toute seule' in t and not await pg.evaluate("!!document.querySelector('#prefMajMaintenant')"), 'en ligne : explication seule, pas de bouton inutile')
        await ctx.close()

        print('— Application de bureau (simulée)')
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, bypass_csp=True)
        await ctx.add_init_script(BUREAU)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("__maj.auto[0] === true"), 'au démarrage : choix « automatiques » (par défaut) transmis à l’application')
        await prefs(pg)
        opts = await pg.evaluate("[...document.querySelectorAll('[aria-label=\"Mises à jour\"] .pref-opt')].map(b => b.textContent + (b.classList.contains('on') ? '*' : ''))")
        check(opts == ['Automatiques (recommandé)*', 'Manuelles'], 'deux choix, « Automatiques » coché par défaut : ' + str(opts))
        await pg.click('[aria-label="Mises à jour"] [data-pref=manuel]'); await pg.wait_for_timeout(100)
        st = await pg.evaluate("({ last: __maj.auto.at(-1), pref: Prefs.get('maj'), on: document.querySelector('[data-pref=manuel]').getAttribute('aria-checked') })")
        check(st == {'last': False, 'pref': 'manuel', 'on': 'true'}, 'Manuelles : mémorisé et transmis à l’application (pas de vérification au démarrage)')
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("__maj.auto[0] === false && __maj.checks === 0"), 'après redémarrage : reste manuel, aucune vérification lancée')
        await prefs(pg)
        for rep, attendu in [('a-jour', 'dernière version de Plume'), ('erreur', 'Vérification impossible'), ('pret', 'Plume 7.6.0')]:
            await pg.evaluate(f"__maj.reponse = '{rep}'; document.querySelector('#toast').textContent = ''")
            await pg.click('#prefMajMaintenant'); await pg.wait_for_timeout(250)
            txt = await pg.evaluate("document.querySelector('#toast').innerText")
            check(attendu in txt, f'« Mettre à jour maintenant » → {rep} : message « {attendu} »')
        check(await pg.evaluate("__maj.checks") == 3, 'chaque clic lance une vérification')
        await pg.hover('#prefEffacerMaintenant'); await pg.wait_for_timeout(700)
        await pg.hover('#prefMajMaintenant'); await pg.wait_for_timeout(700)
        check('nouvelle version' in await pg.evaluate("plTip.innerText"), 'le bouton a son aide au survol')
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
