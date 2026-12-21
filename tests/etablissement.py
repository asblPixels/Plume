"""Établissements (application de bureau, fichier plume-config.json lu par desktop/config.js) :
V9-16 configuration centrale : copie de secours, mises à jour, dossier imposés ; en ligne : ignorée proprement ;
V9-18 modèles d'établissement : courrier à en-tête (logo, nom, adresse) et modèles distribués ;
V9-19 mode kiosque (EPN) : session d'invité, rien n'est gardé, effacement à la fermeture.

La page reçoit la configuration par window.plumeDesktop.config() : simulé ici (le côté bureau est testé
par desktop/tests/config.test.js).

Usage : python3 tests/etablissement.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
DOCX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'corpus', 'fmt', 'complexe.docx')
PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEklEQVR4nGP4z8DwnxhMWQUAyVQ/wVt9+B0AAAAASUVORK5CYII='
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

# simule l'application de bureau le temps de lire la configuration
CHARGER = """async c => { window.plumeDesktop = { config: async () => c }; try { await Config.charger(); } finally { delete window.plumeDesktop; } }"""
CLOSE = "document.querySelectorAll('.dlg-back').forEach(b => b.remove())"

async def main():
    modele = base64.b64encode(open(DOCX, 'rb').read()).decode()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1366, 'height': 900})
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)

        print('— En ligne : aucune configuration, rien ne change')
        check(await ev("Config.data === null && !document.documentElement.hasAttribute('data-kiosque')"), 'Config vide dans le navigateur')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(150)
        check(await ev("!document.getElementById('prefEtab') && !document.querySelector('.pref-opt:disabled') && !!document.getElementById('prefEcoleActiver')"), 'Préférences habituelles, rien de verrouillé')
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(150)
        check(await ev("!document.querySelector('.bs-etab-bloc') && !!document.querySelector('.bs-privacy-mod')"), 'accueil habituel (pas de modèles d’établissement, copie de secours modifiable)')

        print('— V9-16 Configuration centrale')
        await ev(CHARGER, {'copieDeSecours': True, 'misesAJour': 'manuel', 'dossier': 'bureau', 'erreurs': ['misesAJour : "auto" ou "manuel"']})
        check(await ev("App.keepLocal() === true"), 'copie de secours imposée : activée')
        await ev("localStorage.setItem('plume-memoire', 'off')")
        check(await ev("App.keepLocal() === true"), 'le choix local ne prime pas sur l’établissement')
        await ev("App.setKeepLocal(false)")
        check(await ev("App.keepLocal() === true"), 'impossible de la désactiver')
        await ev("localStorage.setItem('plume-prefs', JSON.stringify({ maj: 'auto', dossier: 'documents' }))")
        check(await ev("Prefs.get('maj') === 'manuel' && Prefs.get('dossier') === 'bureau'"), 'mises à jour et dossier imposés')
        await ev("Prefs.set('maj', 'auto')")
        check(await ev("Prefs.get('maj') === 'manuel'"), 'Prefs.set ne change pas un réglage imposé')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(150)
        txt = await ev("document.getElementById('prefEtab')?.innerText || ''")
        check('plume-config.json' in txt and 'Mises à jour : manuelles' in txt and 'Copie de secours : activée' in txt, 'Préférences : bloc « Réglages de votre établissement »')
        check('Ignoré dans le fichier' in txt, 'erreurs du fichier montrées à l’administrateur')
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(150)
        check(await ev("!document.querySelector('.bs-privacy-mod') && document.querySelector('.bs-privacy').innerText.includes('Réglé par votre établissement')"), 'accueil : copie de secours sans bouton « Modifier »')
        await ev("void App.backupDialog(false)"); await pg.wait_for_timeout(150)
        check(await ev("document.querySelector('.dlg')?.innerText.includes('choisi par votre établissement') && !document.querySelector('.backup-dlg')"), 'la fenêtre de copie de secours explique que c’est imposé')
        await ev(CLOSE)

        print('— V9-18 Modèles d’établissement')
        await ev(CHARGER + "", {'etablissement': {'nom': 'EPN de Boussu', 'adresse': 'Rue de l’Église 1\n7300 Boussu', 'telephone': '065 00 00 00', 'pied': 'Asbl — BCE 0000.000.000', 'logo': 'data:image/png;base64,' + PNG}, 'erreurs': []})
        await ev(f"""async () => {{ const b = Uint8Array.from(atob('{modele}'), c => c.charCodeAt(0)); await ({CHARGER})({{ ...Config.data, modeles: [{{ nom: 'Rapport de l’EPN', description: 'Modèle officiel', fichier: 'rapport.docx', data: b.buffer }}] }}); }}""")
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(200)
        cartes = await ev("[...document.querySelectorAll('.bs-etab-bloc .bs-card')].map(b => [b.dataset.etab, b.innerText.replace(/\\s+/g, ' '), !!b.dataset.tip])")
        check(len(cartes) == 2 and cartes[0][0] == 'courrier' and 'Rapport de l’EPN' in cartes[1][1] and all(c[2] for c in cartes), 'accueil : « Courrier à en-tête » et le modèle distribué, avec infobulles')
        await ev("Backstage.open('new')"); await pg.wait_for_timeout(150)
        check(await ev("document.querySelectorAll('.bs-etab-bloc .bs-card').length") == 2, 'Fichier › Nouveau : modèles de l’établissement')
        await pg.click('.bs-etab-bloc [data-etab=courrier]'); await pg.wait_for_timeout(500)
        hd = await ev("({ t: Ed.headerEl().innerText, img: !!Ed.headerEl().querySelector('img[src^=\"data:image/png\"]'), pied: Ed.footerEl().innerText, titre: docTitle.value })")
        check('EPN de Boussu' in hd['t'] and '7300 Boussu' in hd['t'] and hd['img'], 'courrier : logo, nom et adresse dans l’en-tête')
        check('BCE' in hd['pied'], 'courrier : pied de page de l’établissement')
        x = await ev("(async () => { const z = await JSZip.loadAsync(await App.buildDocx()); const h = Object.keys(z.files).filter(f => /header\\d*\\.xml$/.test(f)); let s = ''; for (const f of h) s += await z.file(f).async('string'); return { h: s.includes('EPN de Boussu'), media: Object.keys(z.files).some(f => f.startsWith('word/media/')) }; })()")
        check(x['h'] and x['media'], 'Word : en-tête et logo enregistrés dans le .docx')
        await ev("App.dirty = false; Backstage.open('new')"); await pg.wait_for_timeout(150)
        await pg.click('.bs-etab-bloc [data-etab=modele]'); await pg.wait_for_timeout(1200)
        st = await ev("({ t: docTitle.value, n: App.nouveau, h: App.fileHandle, p: App.desktopPath, txt: Ed.editor.innerText.includes('Rapport annuel'), f: App.format })")
        check(st['txt'] and st['t'] == 'Rapport de l’EPN', 'modèle distribué ouvert : ' + str(st['t']))
        check(st['n'] is True and st['h'] is None and st['p'] is None and st['f'] == 'docx', 'nouveau document : Ctrl+S propose « Enregistrer sous », le modèle n’est pas écrasé')

        print('— V9-19 Mode kiosque (espace public numérique)')
        await ev("App.dirty = false; Store.putDoc && 0")
        await ev(CHARGER, {'kiosque': True, 'copieDeSecours': False, 'erreurs': []})
        check(await ev("document.documentElement.hasAttribute('data-kiosque') && App.keepLocal() === false"), 'session d’invité : aucune copie de secours')
        check(await ev("Prefs.get('effacerEnQuittant') === true"), 'effacement des traces en quittant imposé')
        await ev("Prefs.set('effacerEnQuittant', false)")
        check(await ev("Prefs.get('effacerEnQuittant') === true"), 'impossible de le décocher')
        badge = await ev("(() => { const b = document.getElementById('sbInvite'); return b ? [b.innerText, b.dataset.tip || ''] : null; })()")
        check(badge and 'Session d’invité' in badge[0] and 'clé USB' in badge[1], 'barre d’état : repère « Session d’invité » avec infobulle')
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(150)
        check(await ev("!!document.querySelector('.bs-invite') && !document.querySelector('.bs-privacy-mod')"), 'accueil : bandeau « Session d’invité » (rien à modifier)')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(150)
        check(await ev("document.getElementById('prefEffacer').disabled && document.getElementById('prefEffacer').checked && !document.getElementById('prefEcoleActiver')"), 'Préférences : case cochée et verrouillée, pas de mode école')
        await ev("Backstage.close()")
        # rien n'est gardé : la frappe ne crée aucune copie, et quitter efface ce qui restait (ex. version précédente)
        await ev("Store.putDoc({ id: 'ancien', name: 'Ancien', html: '<p>x</p>', updated: Date.now() }).catch(() => {}); localStorage.setItem('plume-user', 'Marie')")
        await ev("App.newDoc('blank', true)")
        await pg.click('#editor'); await pg.keyboard.type('Courrier confidentiel'); await pg.wait_for_timeout(2200)
        n = await ev("Store.listDocs().then(d => d.filter(x => x.id !== 'ancien').length)")
        check(n == 0, f'aucune copie gardée pendant la frappe ({n})')
        await ev("Prefs.enQuittant()")
        rest = await ev("(async () => ({ docs: (await Store.listDocs()).length, user: localStorage.getItem('plume-user') }))()")
        check(rest['docs'] == 0 and not rest['user'], 'à la fermeture : documents et nom effacés ' + str(rest))
        check(await ev("Config.charger().then(() => Config.data === null && !document.getElementById('sbInvite'))"), 'hors application de bureau : retour au comportement habituel')
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
