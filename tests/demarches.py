"""V9 « Démarches belges et quotidien » dans l'interface : courriers belges (V9-01), pense-bête (V9-03),
classement automatique (V9-04), publipostage (V9-05), comparaison de documents (V9-07).
La logique elle-même : tests/courriers-be.test.js, tests/demarches.test.js, tests/comparer.test.js.

Usage : python3 tests/demarches.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

CLOSE = "document.querySelectorAll('.dlg-back').forEach(x => x.remove())"
MAJ = json.load(open(os.path.join(os.path.dirname(__file__), '../js/modeles-courriers.json'), encoding='utf-8'))
MAJ['version'] += 1
MAJ['courriers'].append({'id': 'nouveau-test', 'organisme': 'CPAS', 'nom': 'Courrier ajouté sur le site', 'fichier': 'Nouveau', 'desc': 'Arrivé sans nouvelle version.',
       'dest': 'CPAS de {commune}', 'champs': [{'k': 'commune', 'l': 'Commune'}], 'objet': 'Test', 'corps': ['Bonjour {commune}.']})

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, bypass_csp=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1');")
        # le site de Plume est simulé : jamais de vrai réseau pendant le test
        async def site(route):
            if route.request.url.endswith('modeles-courriers.json'): await route.fulfill(status=200, content_type='application/json', body=json.dumps(MAJ))
            else: await route.fulfill(status=404, body='')
        await ctx.route('https://asblpixels.github.io/**', site)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1200)
        await ev("Backstage.close()")

        print('— V9-01 Courriers belges')
        await ev("void Modeles.choisir()"); await pg.wait_for_timeout(300)
        t = await ev("document.querySelector('.dlg').innerText")
        check('Démarches en Belgique' in t, 'section « Démarches en Belgique » dans « Écrire une lettre »')
        orgs = await ev("[...document.querySelectorAll('.mdl-org')].map(h => h.textContent)")
        check(all(o in orgs for o in ['CPAS', 'Mutuelle', 'ONEM', 'SPF Finances', 'Commune', 'Propriétaire', 'Énergie', 'École']), 'huit organismes : ' + ', '.join(orgs))
        await pg.hover('[data-modele="be-cpas-aide"]'); await pg.wait_for_timeout(550)
        check('Revenu d’intégration' in await ev("plTip.innerText"), 'info-bulle sur chaque courrier')
        await pg.click('[data-modele="be-cpas-aide"]'); await pg.wait_for_timeout(300)
        labels = await ev("[...document.querySelectorAll('.mdl-form label span')].map(s => s.textContent)")
        check('Commune de votre CPAS' in labels and 'Vos prénom et nom' in labels, 'formulaire : cases propres au CPAS et cases communes')
        await ev("""(() => { const f = [...document.querySelectorAll('.mdl-form label')]; const set = (l, v) => { const x = f.find(e => e.textContent.startsWith(l)).querySelector('input,textarea'); x.value = v; };
            set('Vos prénom et nom', 'Ana Dupont'); set('Commune de votre CPAS', 'Boussu'); set('Quelle aide', 'une aide pour ma facture de chauffage'); })()""")
        await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(600)
        doc = await ev("Ed.editor.innerText")
        check('CPAS de Boussu' in doc and 'une aide pour ma facture de chauffage' in doc and 'Ana Dupont' in doc, 'lettre créée avec destinataire et demande remplis')
        check('n° national' not in doc, 'partie facultative vide retirée de l’objet')
        print('— V9-01 Mise à jour depuis le site (sans nouvelle version)')
        v = await ev("CourriersBE.charger().then(l => l.version)")
        check(v == MAJ['version'], 'bibliothèque plus récente lue sur le site (version %s)' % v)
        await ev("void Modeles.choisir()"); await pg.wait_for_timeout(300)
        check(await ev("!!document.querySelector('[data-modele=\"be-nouveau-test\"]')"), 'le nouveau courrier apparaît dans la liste')
        await ev(CLOSE)
        check(await ev("!!localStorage.getItem('plume-courriers-be')"), 'gardée sur l’appareil pour le mode hors ligne')

        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
