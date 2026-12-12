"""Redimensionnement : à toutes les largeurs, les onglets du ruban restent tous visibles (ils rétrécissent)
et la page ne déborde pas horizontalement.

Usage : python3 tests/redimension.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os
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
        pg = await b.new_page(viewport={'width': 1400, 'height': 700})
        await pg.add_init_script("localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1')")
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_function("document.querySelectorAll('#tabbar .tab[data-tab]').length>0")
        await pg.evaluate("App.closeBackstage && App.closeBackstage()")
        for w in (1400, 1100, 900, 760, 600, 420):
            await pg.set_viewport_size({'width': w, 'height': 700}); await pg.wait_for_timeout(250)
            r = await pg.evaluate("""()=>{const t=[...document.querySelectorAll('#tabbar .tab')].filter(x=>getComputedStyle(x).display!=='none');
              const out=t.filter(x=>{const r=x.getBoundingClientRect();return r.width<8||r.right>innerWidth+1});
              const a=document.querySelector('#tabbar .tab.active');
              return {n:t.length,out:out.map(x=>x.textContent),sw:document.documentElement.scrollWidth,
                      actif:a&&a.scrollWidth<=a.clientWidth+1,titres:t.filter(x=>x.dataset.tab).every(x=>x.title===x.textContent)}}""")
            check(not r['out'], f'{w} px : les {r["n"]} onglets sont visibles {r["out"]}')
            check(r['sw'] <= w, f'{w} px : aucun débordement horizontal de la page ({r["sw"]})')
            check(r['actif'], f'{w} px : le nom de l’onglet actif est entier')
            check(r['titres'], f'{w} px : nom complet de chaque onglet en infobulle')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
