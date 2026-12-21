"""Info-bulles : délai, contenu, accessibilité, position, clavier, appui long, éléments dynamiques,
et couverture complète : aucun élément interactif visible sans aide (ruban, menus, accueil, menu Fichier,
dialogues, volet de navigation, éditeur PDF).

Usage : python3 tests/infobulles.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PDF = os.path.join(os.path.dirname(__file__), 'fixtures/pdf/formulaire.pdf')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

CLOSE_DLG = "document.querySelectorAll('.dlg-back').forEach(d => d.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)

        print('— Survol de la souris')
        await ev("Backstage.close()")
        await pg.hover('#ribbon [data-cmd=bold]'); await pg.wait_for_timeout(200)
        check(not await ev("plTip.classList.contains('show')"), 'pas d’info-bulle avant le délai (≈ 400 ms)')
        await pg.wait_for_timeout(350)
        info = await ev("(() => { const b = document.querySelector('#ribbon [data-cmd=bold]'); return { show: plTip.classList.contains('show'), text: plTip.innerText, desc: b.getAttribute('aria-describedby'), title: b.hasAttribute('title'), role: plTip.getAttribute('role') }; })()")
        check(info['show'] and 'Met le texte sélectionné en gras' in info['text'] and 'Ctrl+B' in info['text'], 'info-bulle « Gras » avec explication et raccourci')
        check(info['desc'] == 'plTip' and info['role'] == 'tooltip', 'accessible : role="tooltip" et aria-describedby')
        check(not info['title'], 'pas de title natif en doublon')
        await pg.mouse.move(700, 600); await pg.wait_for_timeout(150)
        check(not await ev("plTip.classList.contains('show')") and not await ev("document.querySelector('#ribbon [data-cmd=bold]').hasAttribute('aria-describedby')"), 'disparaît en quittant le bouton (aria-describedby retiré)')
        for sel in ['#zoomPct', '#tabbar .tab.file', '#themeBtn', '#sbPage']:
            await pg.hover(sel); await pg.wait_for_timeout(500)
            r = await ev("(() => { const r = plTip.getBoundingClientRect(); return [plTip.classList.contains('show'), r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, plTip.innerText]; })()")
            check(r[0] and r[1], f'{sel} : info-bulle visible et entièrement dans l’écran ({r[2].splitlines()[0]})')
            await pg.mouse.move(700, 600); await pg.wait_for_timeout(100)

        print('— Clavier')
        await pg.click('#docTitle'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(550)
        check(await ev("plTip.classList.contains('show') && document.activeElement.getAttribute('aria-describedby') === 'plTip'"), 'focus clavier (Tab) : l’info-bulle s’affiche')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        check(not await ev("plTip.classList.contains('show')"), 'Échap : l’info-bulle se ferme')

        print('— Éléments créés dynamiquement')
        await ev("document.body.append(el('button', { id: 'dyn', title: 'Bouton ajouté plus tard', style: 'position:fixed;left:300px;top:400px;z-index:99999' }, ['Dyn']))")
        await pg.hover('#dyn'); await pg.wait_for_timeout(500)
        check(await ev("plTip.classList.contains('show') && plTip.innerText.includes('Bouton ajouté plus tard') && !dyn.hasAttribute('title')"), 'élément ajouté après le démarrage : info-bulle, title natif retiré')
        await ev("dyn.remove()")

        print('— Écran tactile : appui long')
        await pg.mouse.move(700, 600)
        res = await ev("""() => new Promise(res => {
          const t = document.querySelector('#ribbon [data-cmd=italic]'), r = t.getBoundingClientRect();
          const touch = new Touch({ identifier: 1, target: t, clientX: r.left + 5, clientY: r.top + 5 });
          let clicked = false; t.addEventListener('click', () => { clicked = true; }, { once: true });
          t.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [touch], targetTouches: [touch], changedTouches: [touch] }));
          setTimeout(() => {
            const shown = plTip.classList.contains('show') && plTip.innerText.includes('italique');
            const end = new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [touch] });
            const prevented = !t.dispatchEvent(end);
            t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            res({ shown, prevented, clicked, italic: document.queryCommandState('italic') });
          }, 700);
        })""")
        check(res['shown'], 'appui long : l’info-bulle s’affiche')
        check(res['prevented'] and not res['clicked'], 'appui long : l’action n’est pas exécutée (on voulait juste lire l’aide)')
        await ev("Tips.hide()")

        print('— Couverture : aucun élément interactif sans aide')
        gaps = []
        async def audit(tag, root='document'):
            a = await ev(f"Tips.audit({root})")
            for x in a: gaps.append((tag, x['html'][:110]))
        for sec in ['home', 'learn', 'new', 'open', 'info', 'prefs', 'export', 'about']:
            await ev(f"Backstage.open('{sec}')"); await pg.wait_for_timeout(150); await audit('Fichier › ' + sec)
        await ev("Backstage.close(); Ed.focus(); Ed.insertTable(2, 2)"); await pg.wait_for_timeout(200)
        await audit('titre / état / ruban')
        menus = 0
        for t in ['accueil', 'insertion', 'creation', 'miseenpage', 'references', 'publipostage', 'revision', 'affichage', 'aide', 'tcreation', 'tableau']:
            await ev(f"Ribbon.select('{t}')"); await pg.wait_for_timeout(50); await audit('onglet ' + t)
            q = f".rpanel[data-panel={t}] .rbtn.big[data-cmd], .rpanel[data-panel={t}] .split .arrow, .rpanel[data-panel={t}] #fontFamily, .rpanel[data-panel={t}] .rbtn:has(.caret)"
            n = await ev(f"document.querySelectorAll('{q}').length")
            for i in range(n):
                await ev(f"Menus.close(); document.querySelectorAll('{q}')[{i}].click()"); await pg.wait_for_timeout(50)
                if await ev("!!Menus.el"): menus += 1; await audit('menu ' + await ev("Menus.el.dataset.name"), 'Menus.el')
                await ev(CLOSE_DLG)
            await ev("Menus.close()")
        check(menus >= 20, f'{menus} menus déroulants vérifiés')
        for d in ['Dialogs.font()', 'Dialogs.paragraph()', 'Dialogs.pageSetup()', 'Dialogs.table()', 'Dialogs.link()', 'Dialogs.replace()', 'Dialogs.date()', 'Dialogs.bookmark()', 'App.pageNumber()', 'Watermark.set()', 'Captions.insert()', 'Track.setAuthor()']:
            await ev(f"void ({d})"); await pg.wait_for_timeout(120); await audit('dialogue ' + d); await ev(CLOSE_DLG)
        await ev("App.toggleNav(true)")
        for t in ['titles', 'results', 'comments']:
            await ev(f"App.navTab='{t}'; App.navRefresh()"); await pg.wait_for_timeout(250); await audit('volet ' + t)
        await ev("App.toggleNav(false)")
        data = base64.b64encode(open(PDF, 'rb').read()).decode()
        await ev("async d => { const b = Uint8Array.from(atob(d), c => c.charCodeAt(0)); await App.openFile(new File([b], 'f.pdf'), null, null, { pdfMode: 'edit' }); }", data)
        await pg.wait_for_timeout(1500)
        for i in range(await ev("document.querySelectorAll('.pe-tab').length")):
            await ev(f"document.querySelectorAll('.pe-tab')[{i}].click()"); await pg.wait_for_timeout(150); await audit(f'PDF onglet {i}')
        for i in range(await ev("document.querySelectorAll('.pe-dk').length")):
            await ev(f"document.querySelectorAll('.pe-dk')[{i}].click()"); await pg.wait_for_timeout(150); await audit(f'PDF panneau {i}')
        for g in gaps[:15]: print('     sans aide :', g)
        check(not gaps, f'tous les éléments interactifs ont une aide spécifique ({len(gaps)} manquante(s))')
        check(not errs, f'aucune erreur console {errs[:3]}')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
