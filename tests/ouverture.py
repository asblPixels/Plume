"""Ouverture directe d'un document : aucun document vierge intermédiaire, aucun onglet parasite.

Simule chaque chemin d'ouverture :
  - application de bureau (Electron), nouvelle et ancienne version du pont (preload) ;
  - téléphone Android (Capacitor) : « Ouvrir avec Plume », double signal de lancement, bouton retour, Quitter ;
  - application installée depuis le navigateur (file_handlers → ?ouvrir + launchQueue) ;
  - glisser-déposer sur l'écran d'accueil ;
  - question « Enregistrer les modifications ? » avant de remplacer un document modifié.

Usage : python3 tests/ouverture.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, os, tempfile
from playwright.async_api import async_playwright
import docx

URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

TMP = tempfile.mkdtemp(prefix='plume-ouverture-')
DOCX = os.path.join(TMP, 'lettre.docx')
d = docx.Document(); d.add_heading('Lettre de test Plume', 1); d.add_paragraph('Bonjour depuis un fichier ouvert directement.'); d.save(DOCX)
B64 = base64.b64encode(open(DOCX, 'rb').read()).decode()

# Espion commun : compte les créations de documents vierges et les ouvertures, note les titres de fenêtre
SPY = """
localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');
Object.defineProperty(navigator,'webdriver',{get:()=>false});
window.__titles = []; window.__opens = 0; window.__blank = 0;
new MutationObserver(() => window.__titles.push(document.title)).observe(document, { subtree: true, childList: true, characterData: true });
document.addEventListener('DOMContentLoaded', () => {
  const o = App.openFile.bind(App), n = App.newDoc.bind(App);
  App.openFile = (...a) => { window.__opens++; return o(...a); };
  App.newDoc = (...a) => { window.__blank++; return n(...a); };
});
window.__bytes = () => Uint8Array.from(atob('%s'), c => c.charCodeAt(0));
""" % B64

async def state(pg):
    return await pg.evaluate("""() => ({
      title: document.getElementById('docTitle').value, home: document.getElementById('backstage').classList.contains('open'),
      text: Ed.editor.innerText, blank: window.__blank, opens: window.__opens, n: App._n || 0,
      vierge: window.__titles.some(t => /^Document\\d/.test(t)), url: location.href })""")

async def page(b, init, url=URL, **kw):
    ctx = await b.new_context(viewport={'width': 1300, 'height': 850}, **kw)
    await ctx.add_init_script(SPY + init)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'version.json' not in m.text and 'Failed to load resource' not in m.text else None)
    await pg.goto(url); await pg.wait_for_timeout(1500)
    return ctx, pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)

        print('— Navigateur, démarrage normal')
        ctx, pg, errs = await page(b, '')
        s = await state(pg)
        check(s['home'] and s['title'] == 'Document1', 'accueil et page blanche quand aucun fichier n’est demandé')
        check(not await pg.evaluate("getComputedStyle(document.getElementById('quitBtn')).display !== 'none'"), 'onglet de navigateur : bouton Quitter masqué (pas de bouton mort)')
        check(not await pg.evaluate("[...document.querySelectorAll('#backstage button')].some(b => b.textContent.includes('Quitter'))"), 'onglet de navigateur : « Quitter Plume » absent du menu Fichier')
        check(not await pg.evaluate("Object.values(CMD).some(c => c.id === 'quit' && !c.hidden)"), 'onglet de navigateur : « Quitter » absent de la recherche de commandes')
        await pg.click('#backstage .bs-card-new'); await pg.wait_for_timeout(300)
        check((await state(pg))['title'] == 'Document1', '« Document vierge » réutilise la page blanche du démarrage (pas de « Document2 »)')
        # glisser-déposer d'un fichier sur l'écran d'accueil : ouvert par Plume, pas par le navigateur
        await pg.evaluate("Backstage.open('home')")
        await pg.evaluate("""() => { const dt = new DataTransfer(); dt.items.add(new File([__bytes()], 'depose.docx'));
          const t = document.querySelector('#backstage .bs-main');
          t.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
          window.__dropPrevented = !t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }""")
        await pg.wait_for_timeout(1200)
        s = await state(pg)
        check(await pg.evaluate('window.__dropPrevented') and s['title'] == 'depose' and 'Bonjour depuis' in s['text'] and not s['home'], 'glisser-déposer sur l’accueil : le document s’ouvre dans Plume (pas d’onglet du navigateur)')
        # document modifié : question avant de le remplacer
        await pg.click('#editor'); await pg.keyboard.type(' ajout'); await pg.wait_for_timeout(600)
        check(await pg.evaluate("document.getElementById('saveState').textContent.includes('Modifié')"), 'marqueur « Modifié » après une saisie')
        await pg.evaluate("void App.openFile(new File([__bytes()], 'autre.docx'))"); await pg.wait_for_timeout(500)
        check(await pg.evaluate("!!document.querySelector('.dlg') && document.querySelector('.dlg').innerText.includes('Voulez-vous enregistrer')"), 'ouvrir un autre fichier : « Voulez-vous enregistrer les modifications ? »')
        await pg.click('.dlg .btn:has-text("Annuler")'); await pg.wait_for_timeout(400)
        check((await state(pg))['title'] == 'depose' and 'ajout' in (await state(pg))['text'], 'Annuler : le document modifié reste ouvert, rien n’est perdu')
        await pg.evaluate("void App.newDoc()"); await pg.wait_for_timeout(400)
        check(await pg.evaluate("!!document.querySelector('.dlg')"), 'Nouveau document (Ctrl+N) : la question est aussi posée')
        await pg.click('.dlg .btn:has-text("Ne pas enregistrer")'); await pg.wait_for_timeout(400)
        check((await state(pg))['title'].startswith('Document') and not await pg.evaluate("App.dirty"), '« Ne pas enregistrer » : nouveau document créé')
        check(not errs, f'aucune erreur console {errs[:3]}')
        await ctx.close()

        print('— Bureau (Electron), pont récent : fichier passé au lancement')
        ctx, pg, errs = await page(b, """
          window.__quit = 0;
          window.plumeDesktop = { platform: 'linux',
            onOpenFile: cb => { window.__deskOpen = cb; },
            takeLaunchFiles: async () => [{ name: 'lettre.docx', path: '/tmp/lettre.docx', data: __bytes().buffer }],
            onQuitRequested: cb => { window.__deskQuit = cb; },
            quit: async () => { window.__quit++; return true; },
            writeFile: async () => true, saveDialog: async () => null,
            update: { state: async () => ({}), onReady: () => {}, restart: () => {} } };""")
        s = await state(pg)
        check(s['title'] == 'lettre' and 'Bonjour depuis' in s['text'], 'le fichier demandé est ouvert directement')
        check(s['blank'] == 0 and s['n'] == 0 and not s['vierge'], 'aucun document vierge créé avant (ni « Document1 » dans le titre de la fenêtre)')
        check(not s['home'], 'pas d’écran d’accueil par-dessus')
        check(s['opens'] == 1, f'une seule ouverture ({s["opens"]})')
        check(await pg.evaluate("getComputedStyle(document.getElementById('quitBtn')).display !== 'none'"), 'bureau : bouton Quitter visible')
        # second fichier (double-clic alors que Plume est ouvert)
        await pg.evaluate("window.__deskOpen({ name: 'second.docx', path: '/tmp/second.docx', data: __bytes().buffer })"); await pg.wait_for_timeout(900)
        check((await state(pg))['title'] == 'second', 'double-clic sur un autre fichier : ouvert dans la même fenêtre')
        # fermeture par la croix de la fenêtre
        await pg.evaluate("void window.__deskQuit()"); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__quit") == 1, f'croix de la fenêtre, document non modifié : fermeture immédiate (dirty={await pg.evaluate("App.dirty")}, dlg={await pg.evaluate("!!document.querySelector(\'.dlg\')")})')
        await pg.evaluate("App._quitAllowed = false"); await pg.click('#editor'); await pg.keyboard.type('x'); await pg.wait_for_timeout(500)
        await pg.evaluate("void window.__deskQuit()"); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__quit") == 1 and await pg.evaluate("document.querySelector('.dlg') && document.querySelector('.dlg').innerText.includes('Voulez-vous enregistrer')"), 'croix, document modifié : Plume demande d’enregistrer avant de fermer')
        await pg.click('.dlg .btn:has-text("Ne pas enregistrer")'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__quit") == 2, '« Ne pas enregistrer » : la fenêtre se ferme')
        check(not errs, f'aucune erreur console {errs[:3]}')
        await ctx.close()

        print('— Bureau (Electron), ancien pont : fichier envoyé en fin de chargement')
        ctx, pg, errs = await page(b, """
          window.plumeDesktop = { platform: 'win32', onOpenFile: cb => { addEventListener('load', () => setTimeout(() => cb({ name: 'ancien.docx', path: 'C:\\\\ancien.docx', data: __bytes().buffer }), 30)); },
            writeFile: async () => true, saveDialog: async () => null,
            update: { state: async () => ({}), onReady: () => {}, restart: () => {} } };""")
        s = await state(pg)
        check(s['title'] == 'ancien' and s['blank'] == 0 and not s['vierge'] and not s['home'], 'ancien pont : ouverture directe, sans document vierge')
        check(not errs, f'aucune erreur console (plus de plantage au démarrage) {errs[:3]}')
        await ctx.close()

        print('— Android (Capacitor) : « Ouvrir avec Plume »')
        ctx, pg, errs = await page(b, """
          window.__exit = 0; window.__listeners = {};
          window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
            App: { getLaunchUrl: async () => ({ url: 'content://com.android.providers.downloads.documents/document/msf%3A1234' }),
                   addListener: (ev, cb) => { window.__listeners[ev] = cb;
                     // Android signale parfois la même demande une seconde fois au démarrage
                     if (ev === 'appUrlOpen') setTimeout(() => cb({ url: 'content://com.android.providers.downloads.documents/document/msf%3A1234' }), 50);
                     return { remove() {} }; },
                   exitApp: async () => { window.__exit++; }, minimizeApp: async () => {} },
            Filesystem: { readFile: async () => ({ data: btoa(String.fromCharCode(...__bytes())) }) } } };""")
        s = await state(pg)
        check('Bonjour depuis' in s['text'] and s['blank'] == 0 and not s['vierge'] and not s['home'], 'fichier reçu au lancement : ouvert directement, sans document vierge')
        check(s['opens'] == 1, f'demande signalée deux fois : une seule ouverture ({s["opens"]})')
        check(s['title'] != 'msf%3A1234' and await pg.evaluate("App.format") == 'docx', f'nom sans extension : format reconnu au contenu ({s["title"]})')
        check(await pg.evaluate("getComputedStyle(document.getElementById('quitBtn')).display !== 'none'"), 'Android : bouton Quitter visible')
        await pg.evaluate("void Dialogs.stats()"); await pg.wait_for_timeout(200)
        await pg.evaluate("void window.__listeners.backButton()"); await pg.wait_for_timeout(200)
        check(not await pg.evaluate("!!document.querySelector('.dlg-back')"), 'bouton retour : ferme d’abord la fenêtre ouverte')
        await pg.evaluate("Backstage.open('home')"); await pg.evaluate("void window.__listeners.backButton()"); await pg.wait_for_timeout(200)
        check(not await pg.evaluate("document.getElementById('backstage').classList.contains('open')"), 'bouton retour : ferme le menu Fichier')
        await pg.click('#editor'); await pg.keyboard.type('modif'); await pg.wait_for_timeout(500)
        await pg.evaluate("void window.__listeners.backButton()"); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__exit") == 0 and await pg.evaluate("!!document.querySelector('.dlg') && document.querySelector('.dlg').innerText.includes('Voulez-vous enregistrer')"), 'bouton retour sur le document modifié : demande d’enregistrer, ne ferme pas')
        await pg.click('.dlg .btn:has-text("Annuler")'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("window.__exit") == 0, 'Annuler : l’application reste ouverte')
        await pg.click('#quitBtn'); await pg.wait_for_timeout(300)
        await pg.click('.dlg .btn:has-text("Ne pas enregistrer")'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.__exit") == 1, 'croix « Quitter » : l’application se ferme (App.exitApp)')
        # nouvelle demande alors que Plume est déjà ouvert
        await pg.evaluate("App._quitAllowed = false; window.__listeners.appUrlOpen({ url: 'file:///storage/emulated/0/Download/rapport.docx' })"); await pg.wait_for_timeout(1000)
        check((await state(pg))['title'] == 'rapport', '« Ouvrir avec » quand Plume est déjà ouvert : le fichier s’ouvre')
        check(not errs, f'aucune erreur console {errs[:3]}')
        await ctx.close()

        print('— iPhone (Capacitor iOS) : pas de fermeture possible')
        ctx, pg, errs = await page(b, """window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { App: { getLaunchUrl: async () => ({}), addListener: () => ({ remove() {} }) } } };""")
        check(not await pg.evaluate("getComputedStyle(document.getElementById('quitBtn')).display !== 'none'"), 'iOS : bouton Quitter masqué (Apple interdit de fermer une application)')
        await ctx.close()

        print('— Application installée depuis le navigateur (file_handlers)')
        ctx, pg, errs = await page(b, """
          Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: cb => setTimeout(() => cb({ files: [{ getFile: async () => new File([__bytes()], 'installee.docx') }] }), 250) } });""", url=URL + '?ouvrir=1')
        s = await state(pg)
        check(s['title'] == 'installee' and s['blank'] == 0 and not s['vierge'] and not s['home'], 'double-clic sur un .docx : ouverture directe, sans document vierge')
        check('ouvrir' not in s['url'], 'paramètre de lancement retiré de l’adresse (pas de nouvelle attente au rechargement)')
        await ctx.close()

        print('— Ouverture d’un PDF au lancement (bureau)')
        pdf = base64.b64encode(open(os.path.join(os.path.dirname(__file__), 'fixtures/pdf/texte-simple.pdf'), 'rb').read()).decode()
        ctx, pg, errs = await page(b, """
          window.plumeDesktop = { platform: 'linux', onOpenFile: () => {}, onQuitRequested: () => {}, quit: async () => true,
            takeLaunchFiles: async () => [{ name: 'notice.pdf', path: '/tmp/notice.pdf', data: Uint8Array.from(atob('%s'), c => c.charCodeAt(0)).buffer }],
            update: { state: async () => ({}), onReady: () => {}, restart: () => {} } };""" % pdf)
        check(await pg.evaluate("!!document.querySelector('.dlg') && document.querySelector('.dlg').innerText.includes('notice.pdf')") and not (await state(pg))['home'], 'PDF : le choix « Modifier / Convertir » s’affiche directement, sans accueil')
        check(await pg.locator('#plumeSplash').count() == 0, 'PDF : le logo de démarrage ne cache pas la question')
        await pg.click('.dlg .btn:has-text("Modifier le PDF")'); await pg.wait_for_timeout(2000)
        check(await pg.evaluate("PdfEd.isOpen()") and not (await state(pg))['home'], 'PDF ouvert dans l’éditeur PDF')
        await ctx.close()
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
