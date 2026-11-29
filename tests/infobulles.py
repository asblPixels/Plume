"""Info-bulles : chaque élément interactif visible doit avoir une description (data-tip).
Parcourt l'accueil, l'éditeur de texte (tous les onglets du ruban) et Plume PDF (tous les onglets).
Lancement : python3 tests/infobulles.py   (INFOBULLES_DUMP=1 liste aussi les descriptions automatiques)"""
import asyncio, base64, os, socket, subprocess, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
DUMP = bool(os.environ.get('INFOBULLES_DUMP'))
ok = fail = 0

def check(c, m):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def serveur():
    s = socket.socket()
    try:
        s.connect(('localhost', 8765)); s.close(); return None
    except OSError:
        return subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# éléments interactifs visibles de l'interface (hors contenu du document / pages PDF)
SCAN = """() => {
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0' && n.id !== 'plTip') return false; }
    return true; };
  const sel = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=menuitem], [role=option], [data-cmd], [data-pe]';
  const out = [];
  document.querySelectorAll(sel).forEach(e => {
    if (e.closest(Infobulles.EXCLU)) return; if (!vis(e)) return;
    const r = e.getBoundingClientRect(); if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return;
    const top = document.elementFromPoint(Math.min(innerWidth - 1, r.left + r.width / 2), Math.min(innerHeight - 1, r.top + r.height / 2)); if (!top || !(e.contains(top) || top.contains(e))) return;
    out.push({ tag: e.tagName.toLowerCase(), id: e.id || e.dataset.cmd || e.dataset.pe || e.dataset.id || '', cls: (e.className && e.className.baseVal === undefined ? e.className : '').toString().slice(0, 30),
      tip: e.getAttribute('data-tip') || '', src: e.getAttribute('data-tip-src') || '', titre: e.getAttribute('data-tip-title') || '', hasTitle: e.hasAttribute('title'),
      text: (e.textContent || '').trim().slice(0, 30), aria: e.getAttribute('aria-label') || '' });
  });
  return out;
}"""

async def audit(pg, nom, vus):
    await pg.wait_for_timeout(250)
    els = await pg.evaluate(SCAN)
    sans = [e for e in els if not e['tip']]
    dbl = [e for e in els if e['hasTitle']]
    auto = [e for e in els if e['src'] == 'auto']
    for e in els: vus[(e['titre'], e['id'])] = e
    check(not sans, f'{nom} : {len(els)} éléments, tous décrits' + (f' — SANS description : {sans[:6]}' if sans else ''))
    check(not dbl, f'{nom} : aucun title natif restant' + (f' {dbl[:3]}' if dbl else ''))
    return len(auto)

async def main():
    srv = serveur(); await asyncio.sleep(0.6 if srv else 0)
    vus = {}; nauto = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: (errs.append(str(e)), print('PAGEERR', e)))
        await pg.goto(URL); await pg.wait_for_timeout(1000)
        # 1. Accueil (backstage)
        nauto += await audit(pg, 'Accueil', vus)
        for sec in ['learn', 'new', 'open', 'info', 'export', 'about']:
            await pg.evaluate(f"Backstage.go('{sec}')"); nauto += await audit(pg, f'Accueil › {sec}', vus)
        await pg.screenshot(path='/tmp/ib-accueil.png')
        # 2. Éditeur de texte : tous les onglets
        await pg.evaluate("Backstage.open('home')"); await pg.click('text=Document vierge'); await pg.wait_for_timeout(400)
        tabs = await pg.evaluate("[...document.querySelectorAll('#tabbar .tab[data-tab]')].filter(t=>t.offsetParent).map(t=>t.dataset.tab)")
        for t in tabs:
            await pg.evaluate(f"Ribbon.select('{t}')")
            nauto += await audit(pg, f'Éditeur › {t}', vus)
        await pg.evaluate("Ribbon.select('accueil')")
        # survol réel : délai, contenu, position, disparition
        btn = pg.locator('#ribbon [data-cmd="bold"]').first
        await btn.hover(); await pg.wait_for_timeout(150)
        check(not await pg.evaluate("document.getElementById('plTip')?.classList.contains('on')"), 'survol : pas d’info-bulle avant 400 ms')
        await pg.wait_for_timeout(500)
        txt = await pg.evaluate("document.getElementById('plTip').innerText")
        check('Gras' in txt and 'Ctrl+B' in txt, f'survol : titre + raccourci affichés ({txt!r})')
        box = await pg.evaluate("(()=>{const r=document.getElementById('plTip').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,innerWidth,innerHeight, getComputedStyle(document.getElementById('plTip')).pointerEvents]})()")
        check(box[0] >= 0 and box[1] >= 0 and box[2] <= box[4] and box[3] <= box[5] and box[6] == 'none', f'info-bulle dans l’écran, pointer-events none {box}')
        await pg.screenshot(path='/tmp/ib-survol.png', clip={'x': 0, 'y': 0, 'width': 900, 'height': 260})
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        check(not await pg.evaluate("document.getElementById('plTip').classList.contains('on')"), 'Échap ferme l’info-bulle')
        # bord droit : jamais hors écran
        await pg.hover('#zoomPct'); await pg.wait_for_timeout(700)
        box = await pg.evaluate("(()=>{const r=document.getElementById('plTip').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,innerWidth,innerHeight]})()")
        check(box[0] >= 0 and box[2] <= box[4] and box[1] >= 0 and box[3] <= box[5], f'barre d’état : info-bulle dans l’écran {box}')
        await pg.mouse.move(600, 500); await pg.wait_for_timeout(200)
        # clic : disparaît
        await btn.hover(); await pg.wait_for_timeout(700); await btn.click(); await pg.wait_for_timeout(100)
        check(not await pg.evaluate("document.getElementById('plTip').classList.contains('on')"), 'le clic ferme l’info-bulle')
        # focus clavier
        await pg.mouse.move(600, 500); await pg.click('#editor')
        await pg.keyboard.press('Alt+q'); await pg.keyboard.press('Escape'); await pg.focus('#themeBtn'); await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(700)
        check(await pg.evaluate("document.getElementById('plTip').classList.contains('on')"), 'focus clavier : info-bulle affichée')
        await pg.keyboard.press('Escape')
        # thème sombre
        await pg.evaluate("document.documentElement.dataset.theme='dark'")
        await pg.hover('#ribbon [data-cmd="italic"]'); await pg.wait_for_timeout(700)
        await pg.screenshot(path='/tmp/ib-sombre.png', clip={'x': 0, 'y': 0, 'width': 900, 'height': 260})
        await pg.evaluate("document.documentElement.dataset.theme='light'"); await pg.mouse.move(600, 500)
        # barre d'état, règle, recherche de commande, accès rapide
        nauto += await audit(pg, 'Éditeur › barre d’état/accès rapide', vus)
        # fenêtres et menus ouverts à la demande
        for nom, js in [('menu des polices', "Menus.open('fonts', document.getElementById('fontFamily'))"), ('dialogue Police', 'void Dialogs.font()'), ('dialogue Remplacer', 'void Dialogs.replace()'),
                        ('dialogue Paragraphe', 'void Dialogs.paragraph()'), ('dialogue Tableau', 'void Dialogs.table()'), ('dialogue Lien', 'void Dialogs.link()')]:
            await pg.evaluate(js); await pg.wait_for_timeout(300)
            nauto += await audit(pg, nom, vus)
            await pg.keyboard.press('Escape'); await pg.mouse.click(5, 450); await pg.wait_for_timeout(150)
        # 3. tactile : appui long 500 ms
        tctx = await b.new_context(viewport={'width': 800, 'height': 900}, has_touch=True, is_mobile=True)
        await tctx.add_init_script("localStorage.setItem('plume-guide-vu','1');")
        tp = await tctx.new_page(); await tp.goto(URL); await tp.wait_for_timeout(900)
        await tp.evaluate("document.getElementById('backstage').classList.contains('open') && Backstage.close()"); await tp.wait_for_timeout(300)
        await tp.evaluate("window.__c=0; document.addEventListener('click',e=>{ if(e.target.closest('#ribbon [data-cmd=bold]')) window.__c++ })")
        r = await tp.evaluate("(()=>{const r=document.querySelector('#ribbon [data-cmd=bold]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        cdp = await tctx.new_cdp_session(tp)
        pt = [{'x': r[0], 'y': r[1], 'id': 1}]
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt}); await tp.wait_for_timeout(700)
        shown = await tp.evaluate("document.getElementById('plTip')?.classList.contains('on')")
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await tp.wait_for_timeout(300)
        check(shown, 'tactile : appui long 500 ms affiche l’info-bulle')
        check(await tp.evaluate("window.__c") == 0, 'tactile : appui long ne déclenche pas l’action')
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt}); await tp.wait_for_timeout(80)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await tp.wait_for_timeout(300)
        check(await tp.evaluate("window.__c") == 1, 'tactile : appui bref = action normale')
        await tctx.close()
        # 4. Plume PDF
        data = base64.b64encode(open(f'{ROOT}/tests/fixtures/pdf/texte-simple.pdf', 'rb').read()).decode()
        await pg.evaluate("async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));App.openFile(new File([b],'texte-simple.pdf',{type:'application/pdf'}), null, null, { pdfMode: 'edit' });}", data)
        await pg.wait_for_selector('#pdfEd .pe-page', timeout=15000); await pg.wait_for_timeout(1200)
        nauto += await audit(pg, 'PDF › barre de titre/état/miniatures', vus)
        for i in range(await pg.locator('.pe-tab').count()):
            await pg.locator('.pe-tab').nth(i).click(); nom = (await pg.locator('.pe-tab').nth(i).get_attribute('data-tip-title')) or str(i)
            nauto += await audit(pg, f'PDF › {nom}', vus)
            await pg.screenshot(path=f'/tmp/ib-pdf-{i}.png', clip={'x': 0, 'y': 0, 'width': 1400, 'height': 260})
        # panneaux latéraux
        for i in range(await pg.locator('.pe-dk').count()):
            await pg.locator('.pe-dk').nth(i).click(); await pg.wait_for_timeout(300)
            nauto += await audit(pg, f'PDF › panneau {i}', vus)
        await pg.locator('.pe-tab').first.click()
        await pg.hover('.pe-th'); await pg.wait_for_timeout(700)
        check(await pg.evaluate("document.getElementById('plTip').classList.contains('on')"), 'PDF : info-bulle sur une miniature')
        await pg.screenshot(path='/tmp/ib-pdf-th.png')
        check(not errs, f'aucune erreur de script {errs[:2]}')
        await b.close()
    if srv: srv.terminate()
    if DUMP:
        for k, e in sorted(vus.items()):
            if e['src'] == 'auto': print('AUTO', repr(k[0]), k[1], e['tag'], e['cls'])
    print(f'\n{len(vus)} éléments distincts ; {nauto} avec description automatique (libellé + raccourci)')
    print(f'{ok} réussis, {fail} échecs'); sys.exit(1 if fail else 0)
asyncio.run(main())
