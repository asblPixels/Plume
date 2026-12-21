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
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, bypass_csp=True, service_workers='block')
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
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
        # le fichier de modèles publié sur le site est remplacé par une version plus récente
        async def site(route): await route.fulfill(status=200, content_type='application/json', body=json.dumps(MAJ))
        await pg.route('**/js/modeles-courriers.json', site)
        check(await ev("CourriersBE.version") == MAJ['version'] - 1, 'au démarrage : bibliothèque du site, même version que la copie embarquée')
        v = await ev("CourriersBE.charger().then(l => l.version)")
        check(v == MAJ['version'], 'bibliothèque plus récente lue sur le site (version %s)' % v)
        await ev("void Modeles.choisir()"); await pg.wait_for_timeout(300)
        check(await ev("!!document.querySelector('[data-modele=\"be-nouveau-test\"]')"), 'le nouveau courrier apparaît dans la liste')
        await ev(CLOSE)
        check(await ev("!!localStorage.getItem('plume-courriers-be')"), 'gardée sur l’appareil pour le mode hors ligne')

        print('— V9-03 Pense-bête des démarches')
        await ev("localStorage.removeItem('plume-pense-bete'); Ed.editor.innerHTML = '<p>CPAS de Boussu</p><p>Merci de nous faire parvenir vos fiches de paie avant le 15/01/2099.</p>'")
        await pg.click('#tabbar .tab[data-tab=revision]')
        await pg.click('#ribbon [data-cmd=penseBete]'); await pg.wait_for_timeout(400)
        t = await ev("document.querySelector('.dlg .pense-bete')?.innerText || ''")
        check('Date limite : 15 janvier 2099' in t, 'date limite du document repérée')
        await pg.click('.pb-ajouter'); await pg.wait_for_timeout(200)
        check(await ev("document.querySelectorAll('.pb-item').length") == 1, 'ajoutée à « Mes démarches »')
        await pg.fill('.pb-date', '2000-01-01'); await pg.fill('.pb-quoi', 'Renvoyer le formulaire'); await pg.click('.pb-ajout-main'); await pg.wait_for_timeout(200)
        check(await ev("document.querySelectorAll('.pb-item').length") == 2 and await ev("!!document.querySelector('.pb-item.retard')"), 'ajout à la main ; démarche en retard signalée')
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans la fenêtre du pense-bête %s' % [g['html'][:80] for g in gaps])
        await ev(CLOSE)
        check(len(json.loads(await ev("localStorage.getItem('plume-pense-bete')"))) == 2, 'liste gardée sur l’appareil (sans compte)')
        await pg.reload(); await pg.wait_for_timeout(1500)
        bar = await ev("(() => { const b = document.getElementById('infoBar'); return b && !b.hidden ? b.innerText : ''; })()")
        check('Renvoyer le formulaire' in bar and 'en retard' in bar, 'rappel au démarrage de Plume : ' + bar.replace('\n', ' ')[:90])
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(300)
        check(await ev("!!document.querySelector('.bs-rappel')"), 'rappel aussi sur l’écran d’accueil')
        await ev("Backstage.close()")

        print('— V9-04 Classement automatique')
        await ev("App.keepLocal = () => true")   # copie de secours active : les documents récents sont gardés
        await ev("Ed.editor.innerHTML = '<p>SPF Finances</p><p>Avertissement-extrait de rôle, exercice d’imposition 2026.</p><p>Montant de l’impôt : 120 EUR.</p>'; document.getElementById('docTitle').value = 'Impots-2026'")
        await ev("App.flushAutosave(true)"); await pg.wait_for_timeout(300)
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(500)
        lab = await ev("(() => { const id = App.docId; const r = [...document.querySelectorAll('.recent-list .rec')].find(x => x.innerText.includes('Impots-2026')); const d = r && r.querySelector('.rec-dossier'); return d ? [d.dataset.dossier, d.className] : null; })()")
        check(lab and lab[0] == 'Impôts' and 'propose' in lab[1], 'dossier « Impôts » proposé et affiché dans les récents %s' % lab)
        await ev("[...document.querySelectorAll('.recent-list .rec')].find(x => x.innerText.includes('Impots-2026')).querySelector('.rec-dossier').click()"); await pg.wait_for_timeout(300)
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans la fenêtre de classement %s' % [g['html'][:80] for g in gaps])
        await pg.click('.cl-opt[data-dossier="Banque"]'); await pg.wait_for_timeout(300)
        lab = await ev("(() => { const r = [...document.querySelectorAll('.recent-list .rec')].find(x => x.innerText.includes('Impots-2026')); const d = r.querySelector('.rec-dossier'); return [d.dataset.dossier, d.className]; })()")
        check(lab[0] == 'Banque' and 'manuel' in lab[1], 'modifiable : « Banque » choisi à la main')
        await ev("Backstage.close(); App.flushAutosave(true)"); await pg.wait_for_timeout(300)
        check(await ev("Classement.de(App.docId).dossier") == 'Banque', 'le choix est gardé après une nouvelle copie de secours')
        await ev("Backstage.open('info')"); await pg.wait_for_timeout(300)
        check(await ev("!!document.querySelector('.props .rec-dossier[data-dossier=\"Banque\"]')"), 'dossier visible et modifiable dans Fichier › Informations')
        await ev("Backstage.close()")

        print('— V9-07 Comparaison de documents')
        await ev("Ed.editor.innerHTML = '<p>Madame, Monsieur,</p><p>Je vous écris au sujet de ma facture du 15 octobre.</p><p>Merci de me répondre.</p>'")
        b64 = await ev("App.buildDocx().then(b => b.arrayBuffer()).then(a => { let s = ''; new Uint8Array(a).forEach(c => s += String.fromCharCode(c)); return btoa(s); })")
        import base64
        avant = {'name': 'courrier-v1.docx', 'mimeType': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'buffer': base64.b64decode(b64)}
        await ev("Ed.editor.innerHTML = '<p>Madame, Monsieur,</p><p>Je vous écris au sujet de ma facture du 20 octobre 2026.</p><p>Merci de me répondre rapidement.</p>'")
        await pg.click('#tabbar .tab[data-tab=revision]')
        await pg.click('#ribbon [data-cmd=compare]'); await pg.wait_for_timeout(300)
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans la fenêtre « Comparer » %s' % [g['html'][:80] for g in gaps])
        await pg.set_input_files('.cmp-avant-input', avant)
        await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(1500)
        res = await ev("(() => { const v = document.querySelector('.cmp-vue'); return v ? { aj: [...v.querySelectorAll('.cmp-ajout')].map(x => x.textContent.trim()), su: [...v.querySelectorAll('.cmp-suppr')].map(x => x.textContent.trim()), resume: document.querySelector('.cmp-resume').innerText } : null; })()")
        check(res and '20 octobre 2026.' in ' '.join(res['aj']) and 'rapidement.' in ' '.join(res['aj']), 'ajouts surlignés (Word comparé au document ouvert) %s' % (res and res['aj']))
        check(res and any('15' in x for x in res['su']), 'suppressions surlignées %s' % (res and res['su']))
        check(res and 'mots ajoutés' in res['resume'], 'résumé : ' + (res['resume'].splitlines()[0] if res else ''))
        async with pg.expect_download() as dl:
            await pg.click('.dlg .btn:has-text("Rapport HTML")')
        html = open(await (await dl.value).path(), encoding='utf-8').read()
        check(html.startswith('<!DOCTYPE html>') and 'cmp-ajout' in html and 'courrier-v1.docx' in html, 'rapport HTML enregistré (%d octets)' % len(html))
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans la fenêtre de résultat %s' % [g['html'][:80] for g in gaps])
        await pg.click('.dlg .btn:has-text("Rapport PDF")'); await pg.wait_for_timeout(1200)
        check(await ev("Ed.editor.querySelectorAll('.cmp-ajout').length >= 2 && App.name().startsWith('Comparaison')"), 'rapport PDF : rapport ouvert dans Plume puis « Enregistrer en PDF » proposé')
        await ev(CLOSE)
        print('— V9-07 Comparaison de deux PDF')
        await pg.click('#ribbon [data-cmd=compare]'); await pg.wait_for_timeout(300)
        pdf = os.path.join(os.path.dirname(__file__), 'fixtures/pdf/texte-simple.pdf')
        await pg.set_input_files('.cmp-avant-input', pdf); await pg.set_input_files('.cmp-apres-input', pdf)
        check(await ev("document.querySelector('.cmp-radio-fichier').checked"), '« un autre fichier » coché automatiquement')
        await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(2500)
        t = await ev("document.querySelector('.cmp-resume')?.innerText || ''")
        n = await ev("document.querySelector('.cmp-vue')?.innerText.length || 0")
        check('même texte' in t and n > 50, 'PDF lu et comparé (%d caractères) : %s' % (n, t.splitlines()[0] if t else ''))
        await ev(CLOSE)

        print('— V9-05 Publipostage')
        await ev("Ed.editor.innerHTML = '<p>Bonjour {Prénom} {Nom},</p><p>Rendez-vous à «Ville» le 3 mars.</p>'; document.getElementById('docTitle').value = 'Invitation'")
        n = await ev("Merge.charger('Nom;Prénom;Ville\\nDupont;Ana;Boussu\\nMartin;Léo;Mons\\n') && Merge.convertir() === 0 && document.querySelectorAll('#editor .pl-merge').length")
        check(n == 3, 'champs tapés {Prénom} {Nom} «Ville» reconnus comme champs de fusion (%s)' % n)
        await ev("void Merge.finish()"); await pg.wait_for_timeout(300)
        modes = await ev("[...document.querySelectorAll('.pp-mode')].map(b => b.dataset.mode)")
        check(modes == ['doc', 'pdf', 'zip'], 'choix : un document, un PDF, un document par destinataire')
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans la fenêtre « Fusionner » %s' % [g['html'][:80] for g in gaps])
        async with pg.expect_download() as dl:
            await pg.click('.pp-mode[data-mode=zip]')
        import zipfile, io
        z = zipfile.ZipFile(await (await dl.value).path())
        noms = sorted(z.namelist())
        check(noms == ['Invitation - Dupont Ana.docx', 'Invitation - Martin Léo.docx'], 'ZIP : un .docx par destinataire %s' % noms)
        xml = zipfile.ZipFile(io.BytesIO(z.read('Invitation - Martin Léo.docx'))).read('word/document.xml').decode()
        check('Léo' in xml and 'Martin' in xml and 'Mons' in xml and 'Dupont' not in xml, 'chaque .docx contient les valeurs de son destinataire')
        check(await ev("App.name()") == 'Invitation' and await ev("document.querySelectorAll('#editor .pl-merge').length") == 3, 'le document modèle reste ouvert, avec ses champs')
        await ev("Merge.finish('doc')"); await pg.wait_for_timeout(800)
        t = await ev("Ed.editor.innerText")
        check('Bonjour Ana Dupont' in t and 'Bonjour Léo Martin' in t and 'à Mons' in t, 'un seul document : une lettre par destinataire')

        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
