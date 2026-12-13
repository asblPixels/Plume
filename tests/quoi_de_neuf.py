"""« Nouveautés » (Aide › Nouveautés, comme Office, et en tête de À propos) : notes de la version chargée, sans HTML venu du fichier, repli si absentes.

Usage : python3 tests/quoi_de_neuf.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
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
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        ver = await pg.evaluate("App.VERSION")
        await pg.evaluate("Backstage.open('about')")
        await pg.wait_for_function("!document.querySelector('.about-news').textContent.startsWith('Chargement')")
        r = await pg.evaluate("(() => { const n = document.querySelector('.about-news'); return { h2: [...document.querySelectorAll('.about h2')].map(h => h.textContent), h3: [...n.querySelectorAll('h3')].map(h => h.textContent), li: n.querySelectorAll('li').length, a: n.querySelectorAll('a,script,img').length, txt: n.textContent }; })()")
        check(r['h2'][0] == 'Nouveautés de la version ' + ver, 'À propos : titre « Nouveautés » en premier, avec la version ' + ver)
        check(len(r['h3']) >= 2 and r['li'] >= 3, 'rubriques et nouveautés affichées (%d rubriques, %d points)' % (len(r['h3']), r['li']))
        check(not any(h.lower().startswith('validation') for h in r['h3']) and '**' not in r['txt'] and '](' not in r['txt'], 'ni rubrique technique « Validation », ni syntaxe Markdown visible')
        check(r['a'] == 0, 'aucun lien, script ni image injecté depuis le fichier')
        await pg.evaluate("Backstage.close(); document.querySelector('#tabbar .tab[data-tab=aide]').click()")
        await pg.click('#ribbon [data-cmd=nouveautes]')
        await pg.wait_for_function("document.querySelector('.dlg .about-news') && !document.querySelector('.dlg .about-news').textContent.startsWith('Chargement')")
        d = await pg.evaluate("({ t: document.querySelector('.dlg').innerText, li: document.querySelectorAll('.dlg .about-news li').length, btn: !!document.querySelector('#ribbon [data-cmd=nouveautes]') })")
        check(d['btn'] and ('Nouveautés de Plume ' + ver) in d['t'] and d['li'] >= 3, 'Aide › Nouveautés : bouton dans le ruban, fenêtre avec les nouveautés')
        await pg.evaluate("document.querySelectorAll('.dlg-back').forEach(x => x.remove())")
        await pg.evaluate("Backstage.close(); App.VERSION = '0.0.0-absente'; Backstage.open('about')")
        await pg.wait_for_function("!document.querySelector('.about-news').textContent.startsWith('Chargement')")
        check('github.com/asblPixels/Plume' in await pg.evaluate("document.querySelector('.about-news').textContent"), 'notes absentes : message de repli lisible')
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
