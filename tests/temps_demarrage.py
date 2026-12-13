"""V9-28 Temps de démarrage : de l'ouverture de la page à l'éditeur prêt (repère performance « plume-editeur-pret »),
processeur ralenti 4 fois (Emulation.setCPUThrottlingRate, approximation d'un PC de 2015), cache vide.
Seuil : 3 s (médiane de 3 démarrages). L'écran d'ouverture animé (une fois par session) n'est pas compté.

Usage : python3 tests/temps_demarrage.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
PLUME_SEUIL_MS change le seuil, PLUME_RALENTI le facteur de ralentissement.
"""
import asyncio, os, sys, statistics
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SEUIL = float(os.environ.get('PLUME_SEUIL_MS', '3000'))
RALENTI = float(os.environ.get('PLUME_RALENTI', '4'))
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

async def mesure(b):
    ctx = await b.new_context(viewport={'width': 1366, 'height': 768}, bypass_csp=True)
    await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1');")
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    cdp = await ctx.new_cdp_session(pg)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': RALENTI})
    await pg.goto(BASE + '/', wait_until='commit')
    await pg.wait_for_function("performance.getEntriesByName('plume-editeur-pret').length > 0", timeout=60000)
    r = await pg.evaluate("""(() => { const m = performance.getEntriesByName('plume-editeur-pret')[0]; const n = performance.getEntriesByType('navigation')[0];
      return { pret: m.startTime, dom: n ? n.domContentLoadedEventEnd : 0, editable: Ed.editor.isContentEditable && !!App.docId,
        scripts: performance.getEntriesByType('resource').filter(x => /\\.m?js$/.test(x.name.split('?')[0])).length }; })()""")
    await ctx.close()
    return r, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        temps = []
        for i in range(3):
            r, errs = await mesure(b)
            temps.append(r['pret'])
            print(f'  démarrage {i + 1} : éditeur prêt en {r["pret"]:.0f} ms (DOMContentLoaded {r["dom"]:.0f} ms, {r["scripts"]} scripts)')
            if i == 0:
                check(r['editable'], 'l’éditeur est utilisable (document ouvert, zone modifiable)')
                check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        med = statistics.median(temps)
        check(med < SEUIL, f'médiane {med:.0f} ms < {SEUIL:.0f} ms (processeur ralenti {RALENTI:g}×)')
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
