"""Ouverture directe (sans document vierge visible) et boutons Quitter/Fermer selon la plateforme."""
import asyncio, base64, os
from playwright.async_api import async_playwright
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
FMT = '/home/claude/test/fmt/'
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)
B64 = lambda n: base64.b64encode(open(FMT + n, 'rb').read()).decode()
BASE = "Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1');"
CAP = BASE + """window.__calls=[];window.__cb={};
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'%s',Plugins:{App:{
 exitApp:async()=>{window.__calls.push('exit')},addListener:(n,f)=>{window.__cb[n]=f},getLaunchUrl:async()=>null}}};"""
OPEN = "async a=>{const b=Uint8Array.from(atob(a[0]),c=>c.charCodeAt(0));await App.openFile(new File([b],a[1]));}"
OPEN_STATE = "document.getElementById('backstage').classList.contains('open')"

async def page(b, init, w=1300):
    ctx = await b.new_context(viewport={'width': w, 'height': 850})
    await ctx.add_init_script(init)
    pg = await ctx.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(900)
    return pg

async def main():
    async with async_playwright() as p:
        import sys; sys.stdout.reconfigure(line_buffering=True)
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        # ---------- 1. Ouverture directe ----------
        pg = await page(b, BASE)
        check(await pg.evaluate(OPEN_STATE), 'accueil affiché')
        # espion : le contenu de l'éditeur ne doit jamais redevenir vierge pendant l'ouverture
        await pg.evaluate("""window.__vues=[];new MutationObserver(()=>{window.__vues.push([document.getElementById('backstage').classList.contains('open'),!!document.getElementById('openVeil'),Ed.editor.innerText.trim().length])}).observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});""")
        await pg.evaluate(OPEN, [B64('complexe.docx'), 'complexe.docx']); await pg.wait_for_timeout(700)
        vues = await pg.evaluate("window.__vues")
        # tant que le fichier n'est pas chargé : accueil ou voile visible (jamais l'éditeur vierge à nu)
        nu = [v for v in vues if not v[0] and not v[1] and v[2] == 0]
        check(not nu, f'aucun instant « document vierge à nu » visible ({len(nu)})')
        check(not await pg.evaluate(OPEN_STATE) and 'Rapport annuel' in await pg.evaluate("Ed.editor.innerText"), 'document affiché, accueil fermé')
        check(await pg.evaluate("document.getElementById('openVeil')") is None, 'voile retiré')
        check(await pg.evaluate("App.dirty") is False, 'pas de document modifié après ouverture')
        txt = await pg.evaluate("Ed.editor.innerText")
        await pg.click('#editor'); await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("Ed.editor.innerText") == txt and await pg.evaluate("Ed.hIndex") == 0, 'Ctrl+Z ne revient pas à un document vierge')
        check(await pg.evaluate("document.getElementById('docTitle').value") == 'complexe', 'titre = nom du fichier (pas Document1)')
        # fichier illisible : on reste sur l'accueil
        await pg.evaluate("Backstage.open('home')")
        await pg.evaluate("async()=>{await App.openFile(new File([new Uint8Array([1,2,3])],'casse.docx'))}"); await pg.wait_for_timeout(500)
        check(await pg.evaluate("!!document.querySelector('.dlg-back')"), 'fichier illisible : message d’erreur')
        check(await pg.evaluate(OPEN_STATE), 'fichier illisible : on reste sur l’accueil')
        check(await pg.evaluate("document.getElementById('openVeil')") is None, 'fichier illisible : voile retiré')
        # sélecteur annulé : l'accueil reste
        await pg.keyboard.press('Escape'); await pg.evaluate("document.querySelector('.dlg-back')?.remove()")
        await pg.evaluate("Backstage.open('home')")
        await pg.evaluate("()=>{window.showOpenFilePicker=()=>Promise.reject(Object.assign(new Error('x'),{name:'AbortError'}))}")
        await pg.click('.bs-card-open'); await pg.wait_for_timeout(300)
        check(await pg.evaluate(OPEN_STATE), 'sélecteur annulé : on reste sur l’accueil')
        await pg.close()
        # PDF direct dans Plume PDF
        pg = await page(b, BASE)
        pdf = base64.b64encode(open('/home/claude/test/fmt/complexe.pdf', 'rb').read()).decode()
        await pg.evaluate("async a=>{const b=Uint8Array.from(atob(a),c=>c.charCodeAt(0));await App.openFile(new File([b],'a.pdf'),null,null,{pdfMode:'edit'});}", pdf)
        await pg.wait_for_timeout(1500)
        check(await pg.evaluate("PdfEd.isOpen()") and not await pg.evaluate(OPEN_STATE), 'PDF ouvert directement dans Plume PDF, accueil fermé')
        await pg.click('[data-pe=close]'); await pg.wait_for_timeout(500)
        check(not await pg.evaluate("PdfEd.isOpen()") and await pg.evaluate(OPEN_STATE), 'croix Plume PDF : retour à l’accueil (aucun document en cours)')
        await pg.close()

        # ---------- 2. Quitter ----------
        pg = await page(b, BASE)
        check(await pg.evaluate("document.getElementById('quitBtn').hidden"), 'navigateur classique : bouton Quitter retiré')
        check('Quitter Plume' not in await pg.inner_text('#backstage'), 'navigateur classique : « Quitter Plume » retiré de l’accueil')
        check(await pg.evaluate("CMD.quit===undefined"), 'navigateur classique : commande Quitter retirée')
        await pg.close()
        pg = await page(b, BASE + "window.matchMedia0=window.matchMedia;window.matchMedia=q=>({matches:/display-mode/.test(q),addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});window.__closed=0;window.close=()=>{window.__closed++};")
        check(not await pg.evaluate("document.getElementById('quitBtn').hidden"), 'PWA installée : bouton Quitter présent')
        await pg.click('.bs-side button:has-text("Quitter Plume")'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("window.__closed")==1, 'PWA installée : window.close() appelé')
        await pg.wait_for_timeout(600)
        check(await pg.evaluate(OPEN_STATE), 'PWA : si la fermeture est refusée, retour à l’accueil')
        await pg.close()
        # iOS
        pg = await page(b, CAP % 'ios')
        check(await pg.evaluate("document.getElementById('quitBtn').hidden") and 'Quitter Plume' not in await pg.inner_text('#backstage'), 'iOS : boutons Quitter retirés')
        await pg.close()
        # Android
        pg = await page(b, CAP % 'android', 420)
        check(not await pg.evaluate("document.getElementById('quitBtn').hidden"), 'Android : bouton Quitter présent')
        await pg.evaluate("App.requestQuit()"); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__calls")==['exit'], 'Android : App.exitApp appelé')
        # bouton Retour : accueil -> fermé, puis proposition de quitter
        check(await pg.evaluate(OPEN_STATE), 'Android : accueil affiché')
        await pg.evaluate("window.__cb.backButton()"); await pg.wait_for_timeout(200)
        check(not await pg.evaluate(OPEN_STATE), 'Retour matériel : ferme l’accueil')
        await pg.evaluate("window.__cb.backButton()"); await pg.wait_for_timeout(300)
        check('Voulez-vous quitter' in await pg.evaluate("document.querySelector('.dlg')?.innerText||''"), 'Retour matériel : propose de quitter')
        await pg.evaluate("window.__cb.backButton()"); await pg.wait_for_timeout(200)
        check(await pg.evaluate("!document.querySelector('.dlg-back')") and await pg.evaluate("window.__calls")==['exit'], 'Retour matériel : ferme d’abord le dialogue (sans quitter)')
        await pg.evaluate("window.__cb.backButton()"); await pg.wait_for_timeout(300)
        await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__calls")==['exit','exit'], 'Retour matériel : confirmer quitte')
        # Plume PDF ouvert : Retour le ferme
        await pg.evaluate("async a=>{const b=Uint8Array.from(atob(a),c=>c.charCodeAt(0));await App.openFile(new File([b],'a.pdf'),null,null,{pdfMode:'edit'});}", pdf)
        await pg.wait_for_timeout(1500)
        await pg.evaluate("window.__cb.backButton()"); await pg.wait_for_timeout(500)
        check(not await pg.evaluate("PdfEd.isOpen()"), 'Retour matériel : ferme Plume PDF')
        check(not pg.errs, f'aucune erreur JS {pg.errs[:2]}')
        await pg.close()
        # Electron simulé
        pg = await page(b, BASE + "window.__q=0;window.plumeDesktop={platform:'linux',launchCount:0,onOpenFile(){},onQuitRequested(f){window.__qr=f},quit:async()=>{window.__q++;return true},writeFile(){},update:null};")
        check(not await pg.evaluate("document.getElementById('quitBtn').hidden"), 'Electron : bouton Quitter présent')
        await pg.evaluate("document.getElementById('backstage').classList.remove('open')")
        await pg.click('#quitBtn'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__q")==1, 'Electron : plumeDesktop.quit appelé')
        await pg.click('#editor'); await pg.keyboard.type('x'); await pg.wait_for_timeout(200)
        await pg.evaluate("void window.__qr()"); await pg.wait_for_timeout(300)
        check('modifications non enregistrées' in await pg.evaluate("document.querySelector('.dlg')?.innerText||''") and await pg.evaluate("window.__q")==1, 'Electron : croix de la fenêtre -> confirmation si modifié')
        await b.close()
    print(f'\n{ok} OK, {fail} échec(s)'); raise SystemExit(1 if fail else 0)
asyncio.run(main())
