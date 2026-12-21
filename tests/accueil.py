"""Menu Fichier façon Word : Accueil (Bonjour / Bonsoir, rangée « Nouveau », Récents / Épinglés avec
recherche et épingles gardées après rechargement) et page « Ouvrir » (emplacements à gauche, fichiers à droite).

Usage : python3 tests/accueil.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
Captures facultatives : CAPTURES=/dossier python3 tests/accueil.py
"""
import asyncio, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
CAPTURES = os.environ.get('CAPTURES', '')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

# trois documents gardés sur l'appareil (copie de secours), comme App les enregistre (Store.putDoc)
SEMER = """async () => {
  const t = Date.now();
  for (const [id, name, age] of [['t-budget', 'Budget familial', 1], ['t-lettre', 'Lettre à la commune', 2], ['t-cv', 'Mon CV', 3]])
    await Store.putDoc({ id, name, html: '<p>' + name + '</p>', format: 'docx', updated: t - age * 3600e3, unsaved: false });
}"""
NOMS = "[...document.querySelectorAll('#backstage .bs-fichiers .rec:not(.rec-tete) .rec-nom b')].map(b => b.textContent)"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900}, device_scale_factor=2)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off'); localStorage.setItem('plume-memoire','on'); sessionStorage.setItem('plume-splash','1');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        await ev(SEMER); await ev("localStorage.removeItem('plume-epingles'); Backstage.open('home')"); await pg.wait_for_timeout(400)

        print('— Accueil')
        h1 = await ev("document.querySelector('#backstage .bs-main h1').textContent")
        check(h1 in ('Bonjour', 'Bonsoir'), f'salutation : {h1}')
        n = await ev("document.querySelectorAll('#backstage .tpl-grid.tpl-ligne .tpl').length")
        check(await ev("[...document.querySelectorAll('#backstage .bs-titre-ligne h2')].some(h => h.textContent === 'Nouveau')") and n >= 3, f'rangée « Nouveau » ({n} modèles)')
        tabs = await ev("[...document.querySelectorAll('#backstage .bs-onglets [role=tab]')].map(t => t.textContent + ':' + t.getAttribute('aria-selected'))")
        check(tabs == ['Récents:true', 'Épinglés:false'], f'onglets Récents / Épinglés : {tabs}')
        noms = await ev(NOMS)
        check(noms[:3] == ['Budget familial', 'Lettre à la commune', 'Mon CV'], f'récents, du plus récent au plus ancien : {noms}')

        print('— Recherche')
        await pg.fill('#backstage .bs-recherche', 'lettre'); await pg.wait_for_timeout(300)
        check(await ev(NOMS) == ['Lettre à la commune'], 'la recherche filtre la liste')
        await pg.fill('#backstage .bs-recherche', 'zzz'); await pg.wait_for_timeout(300)
        check('Aucun document ne correspond' in await ev("document.querySelector('#backstage .bs-fichiers').innerText"), 'aucun résultat : message clair')
        await pg.fill('#backstage .bs-recherche', ''); await pg.wait_for_timeout(300)

        print('— Épingler')
        await pg.click('#backstage .bs-onglets [data-vue=epingles]'); await pg.wait_for_timeout(300)
        check(await ev(NOMS) == [] and 'Aucun document épinglé' in await ev("document.querySelector('#backstage .bs-fichiers').innerText"), 'Épinglés vide au départ')
        await pg.click('#backstage .bs-onglets [data-vue=recents]'); await pg.wait_for_timeout(300)
        await pg.hover('#backstage .rec[data-id="t-cv"]')
        await pg.click('#backstage .rec[data-id="t-cv"] .pin'); await pg.wait_for_timeout(400)
        check(await ev("JSON.parse(localStorage.getItem('plume-epingles'))") == ['t-cv'], 'épingle enregistrée')
        check((await ev(NOMS))[0] == 'Mon CV', 'document épinglé remonté en tête des récents')
        check(not await ev("App.docId === 't-cv'") and await ev("document.querySelector('#backstage').classList.contains('open')"), 'épingler n’ouvre pas le document')
        await pg.click('#backstage .bs-onglets [data-vue=epingles]'); await pg.wait_for_timeout(300)
        check(await ev(NOMS) == ['Mon CV'], 'le document apparaît dans Épinglés')
        await ev("App._quitAllowed = true")
        await pg.reload(); await pg.wait_for_timeout(1400)
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(400)
        await pg.click('#backstage .bs-onglets [data-vue=epingles]'); await pg.wait_for_timeout(300)
        check(await ev(NOMS) == ['Mon CV'], 'épingle conservée après rechargement')
        if CAPTURES:
            await pg.click('#backstage .bs-onglets [data-vue=recents]'); await pg.wait_for_timeout(300)
            await pg.mouse.move(5, 890)
            await pg.screenshot(path=os.path.join(CAPTURES, 'agent-ouvrir-accueil.png'))

        print('— Page Ouvrir')
        await pg.click('#backstage .bs-side [data-bs=open]'); await pg.wait_for_timeout(400)
        check(await ev("document.querySelector('#backstage .bs-main h1').textContent") == 'Ouvrir', 'titre « Ouvrir »')
        lieux = await ev("[...document.querySelectorAll('#backstage .bs-lieu b')].map(b => b.textContent)")
        check(lieux == ['Récents', 'Épinglés', 'Parcourir…', 'Un PDF à modifier', 'Un papier à scanner'], f'emplacements : {lieux}')
        check(await ev("document.querySelector('.bs-lieu[data-vue=recents]').getAttribute('aria-pressed')") == 'true', 'Récents choisi par défaut')
        check((await ev(NOMS))[:3] == ['Mon CV', 'Budget familial', 'Lettre à la commune'], 'fichiers récents à droite (épinglé en tête)')
        check(await ev("[...document.querySelectorAll('#backstage .bs-ouvrir .rec-tete .rec-nom, #backstage .bs-ouvrir .rec-tete .meta')].map(s => s.textContent)") == ['Nom', 'Date de modification'], 'en-tête Nom / Date')
        g = await ev("(() => { const a = document.querySelector('.bs-lieux').getBoundingClientRect(), f = document.querySelector('.bs-ouvrir .bs-fichiers').getBoundingClientRect(); return [a.right <= f.left, Math.abs(a.top - f.top) < 8]; })()")
        check(g == [True, True], f'emplacements à gauche, liste à droite, alignés en haut {g}')
        await pg.fill('#backstage .bs-ouvrir .bs-recherche', 'budget'); await pg.wait_for_timeout(300)
        check(await ev(NOMS) == ['Budget familial'], 'recherche dans la page Ouvrir')
        await pg.fill('#backstage .bs-ouvrir .bs-recherche', ''); await pg.wait_for_timeout(300)

        print('— Clavier')
        await pg.focus('.bs-lieu[data-vue=recents]'); await pg.keyboard.press('Tab')
        check(await ev("document.activeElement.dataset.vue") == 'epingles', 'Tab : passe à « Épinglés »')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        check(await ev(NOMS) == ['Mon CV'] and await ev("document.querySelector('#backstage .bs-fichiers-titre').textContent") == 'Documents épinglés', 'Entrée : affiche les épinglés')
        await pg.focus('.bs-lieu[data-vue=recents]'); await pg.keyboard.press('Space'); await pg.wait_for_timeout(300)
        check(len(await ev(NOMS)) >= 3 and await ev("document.querySelector('.bs-lieu[data-vue=epingles]').getAttribute('aria-pressed')") == 'false', 'Espace : revient aux récents')
        await pg.focus('#backstage .rec[data-id="t-lettre"] .pin'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        check(await ev("JSON.parse(localStorage.getItem('plume-epingles'))") == ['t-lettre', 't-cv'], 'Entrée sur l’épingle : épinglé au clavier')
        check(await ev("document.activeElement.matches('.rec[data-id=\"t-lettre\"] .pin')"), 'le focus reste sur l’épingle')
        check(await ev("document.querySelector('#backstage .bs-main h1').textContent") == 'Ouvrir', 'on reste sur la page Ouvrir')

        print('— Parcourir')
        await ev("window._pick = 0; App._openPicker = App.openPicker; App.openPicker = () => { window._pick++; }; 0")
        await pg.click('.bs-lieu[data-act=browse]'); await pg.wait_for_timeout(200)
        check(await ev("window._pick") == 1 and not await ev("document.querySelector('#backstage').classList.contains('open')"), '« Parcourir… » appelle l’ouverture de fichier et ferme le menu')
        await ev("App.openPicker = App._openPicker; 0")

        print('— Mode sombre')
        await ev("document.documentElement.dataset.theme = 'dark'; Backstage.open('open')"); await pg.wait_for_timeout(400)
        c = await ev("(() => { const s = getComputedStyle(document.querySelector('.bs-lieu.on')), t = getComputedStyle(document.querySelector('.bs-lieu:not(.on) b')); return [s.color, s.backgroundColor, t.color]; })()")
        check(c[0] != 'rgb(24, 90, 189)' and c[1] != 'rgb(231, 240, 251)' and c[2] != 'rgb(0, 0, 0)', f'couleurs adaptées au mode sombre {c}')
        if CAPTURES:
            await pg.mouse.move(5, 890)
            await pg.screenshot(path=os.path.join(CAPTURES, 'agent-ouvrir-ouvrir-sombre.png'))
            await ev("document.documentElement.dataset.theme = 'light'; Backstage.open('open')"); await pg.wait_for_timeout(400)
            await pg.screenshot(path=os.path.join(CAPTURES, 'agent-ouvrir-ouvrir.png'))
            await pg.set_viewport_size({'width': 700, 'height': 900}); await pg.wait_for_timeout(300)
            await pg.screenshot(path=os.path.join(CAPTURES, 'agent-ouvrir-ouvrir-etroit.png'))

        print('— À propos : contenu utilisateur uniquement')
        notes = []
        pg.on('request', lambda req: notes.append(req.url) if '/docs/notes-de-version/' in req.url else None)
        await ev("Backstage.open('about')")
        about = pg.locator('#backstage .about')
        texte = await about.inner_text()
        version = await ev('App.VERSION')
        check('Version ' + version in texte and 'Bien démarrer' in texte and 'Ce que propose Plume' in texte, 'version chargée, mode d’emploi et fonctionnalités')
        check('Remerciements' in texte and 'Pixel’s ASBL' in texte and 'info@asblpixels.be' in texte, 'crédits et contacts')
        check(not notes and not await about.locator('.about-news').count() and not await about.locator('a[href*="notes-de-version"]').count(), 'aucun chargement des notes internes')
        check(not any(m in texte for m in ['Périmètre de validation V8', 'PDS Dictée', 'PR #', 'AGENT_MAP.md', 'Feuille de route V8']), 'aucun bilan technique affiché')

        print('— Erreurs')
        check(not errs, f'aucune erreur JS {errs[:3]}')
        await ev("Promise.all(['t-budget', 't-lettre', 't-cv'].map(id => Store.delDoc(id)))")
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
