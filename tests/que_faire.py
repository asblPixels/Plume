"""V8-22 / CDC-P03 : barre « Que voulez-vous faire ? ».
On tape un mot (« réduire », « signer », « Word »…) et l'action s'ouvre : au moins 30 requêtes usuelles
trouvent la bonne action en premier résultat, sans tenir compte des accents ; clavier (flèches, Entrée,
Échap), toucher, accueil, document et éditeur PDF ; champ visible de 420 à 1400 px.

Usage : python3 tests/que_faire.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

INIT = "Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');"

# requête tapée par un débutant → action attendue en premier (accueil)
REQUETES = [
    ('réduire', 'reduire'), ('reduire mon pdf', 'reduire'), ('compresser', 'reduire'), ('alléger un PDF', 'reduire'), ('pdf trop lourd', 'reduire'),
    ('signer', 'signer'), ('signature', 'signer'), ('je veux signer un pdf', 'signer'),
    ('Word', 'versWord'), ('pdf en word', 'versWord'), ('word en pdf', 'versPdf'), ('convertir en PDF', 'versPdf'),
    ('scanner', 'scanner'), ('numériser', 'scanner'), ('photographier un document', 'scanner'),
    ('PDF', 'modifierPdf'), ('annoter', 'modifierPdf'),
    ('imprimer', 'imprimer'), ('impression', 'imprimer'),
    ('enregistrer', 'enregistrer'), ('sauvegarder', 'enregistrer'), ('enregistrer sous', 'enregistrerSous'),
    ('courrier', 'courrier'), ('lettre de résiliation', 'courrier'), ('écrire une lettre', 'courrier'),
    ('nouveau document', 'vierge'), ('page blanche', 'vierge'), ('ouvrir', 'ouvrir'),
    ('remplir un formulaire', 'remplir'), ('fusionner', 'fusionner'), ('assembler des pdf', 'fusionner'), ('photos en pdf', 'imagesPdf'),
    ('ocr', 'ocr'), ('texte sélectionnable', 'ocr'), ('envoyer par mail', 'envoyer'), ('mot de passe', 'proteger'),
    ('explique-moi ce courrier', 'expliquer'), ('lire à voix haute', 'lire'), ('préférences', 'options'), ('réglages', 'options'), ('aide', 'aide'),
    ('tableau', 'cmd:table'), ('marges', 'cmd:margins'), ('orthographe', 'cmd:spell'), ('gras', 'cmd:bold'), ('table des matières', 'cmd:toc'),
    ('réduire la police', 'cmd:shrink'), ('REDUIRE', 'reduire'),
]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)

        print('— Requêtes usuelles (accueil)')
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(400)
        bons = 0
        for q, attendu in REQUETES:
            r = await ev("q => QueFaire.chercher(q, 3).map(e => e.id)", q)
            if r[:1] == [attendu]: bons += 1
            else: check(False, f'« {q} » → {r} (attendu {attendu})')
        check(bons >= 30 and bons == len(REQUETES), f'{bons} requêtes sur {len(REQUETES)} trouvent la bonne action en premier')
        check(await ev("QueFaire.chercher('reduire')[0].id === QueFaire.chercher('réduire')[0].id && QueFaire.chercher('NUMERISER')[0].id === 'scanner'"), 'insensible aux accents et aux majuscules')
        check(await ev("QueFaire.chercher('xqzw').length") == 0, 'mot inconnu : aucun résultat inventé')
        ids = await ev("QueFaire.chercher('enregistrer', 20).map(e => e.id)")
        check('cmd:save' not in ids and 'enregistrer' in ids, 'un seul chemin : « Enregistrer » n’apparaît pas deux fois (CDC-P05)')

        print('— Accueil : champ et tâches à un clic')
        check(await ev("!!document.querySelector('#backstage #qfAccueil') && document.querySelector('#qfAccueil').getBoundingClientRect().width > 300"), 'champ « Que voulez-vous faire ? » visible sur l’accueil')
        puces = await ev("[...document.querySelectorAll('#backstage .qf-puce')].map(b => b.textContent)")
        check(len(puces) == 4 and 'Remplir et signer un PDF' in puces and 'Réduire un PDF pour l’e-mail' in puces, f'tâches courantes : {puces}')
        gaps = await ev("Tips.audit(document.querySelector('#backstage .qf-accueil'))")
        check(not gaps, f'info-bulles du champ et des tâches {[g["html"][:60] for g in gaps]}')
        await pg.click('#qfAccueil'); await pg.keyboard.type('reglages'); await pg.wait_for_timeout(150)
        check(await ev("document.querySelector('#qfAccueil').getAttribute('aria-expanded')") == 'true', 'liste ouverte en tapant (aria-expanded)')
        check(await ev("document.querySelector('#backstage .qf-res button.sel').dataset.qf") == 'options', 'premier résultat sélectionné')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        check(await ev("!!document.querySelector('#backstage.open #prefLangueUi')"), 'Entrée lance l’action (écran Options)')
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(300)

        print('— Clavier dans la barre du haut (document)')
        await ev("Backstage.close()"); await pg.wait_for_timeout(200)
        check(await ev("document.getElementById('cmdSearch').placeholder") == 'Que voulez-vous faire ? (Alt+Q)', 'texte d’aide « Que voulez-vous faire ? (Alt+Q) »')
        await pg.click('#editor'); await pg.keyboard.press('Alt+q'); await pg.wait_for_timeout(150)
        check(await ev("document.activeElement.id") == 'cmdSearch', 'Alt+Q place le curseur dans le champ')
        await pg.keyboard.type('tablea'); await pg.wait_for_timeout(150)
        first = await ev("document.querySelector('#cmdResults button.sel').dataset.qf")
        await pg.keyboard.press('ArrowDown'); await pg.wait_for_timeout(80)
        second = await ev("document.querySelector('#cmdResults button.sel').dataset.qf")
        await pg.keyboard.press('ArrowUp'); await pg.wait_for_timeout(80)
        check(first == 'cmd:table' and second != first and await ev("document.querySelector('#cmdResults button.sel').dataset.qf") == first, f'flèches bas / haut ({first} → {second} → retour)')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(80)
        check(await ev("document.getElementById('cmdSearch').value") == '' and await ev("document.activeElement.id") == 'cmdSearch', 'Échap efface d’abord le mot')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250)
        check(await ev("document.activeElement.id") != 'cmdSearch' and not await ev("document.getElementById('cmdResults').classList.contains('open')"), 'Échap une seconde fois ferme la liste')
        await pg.keyboard.press('Alt+q'); await pg.keyboard.type('tableau'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        check(await ev("!!document.querySelector('.dlg-back') && /Tableau|tableau/.test(document.querySelector('.dlg-h').textContent)"), 'Entrée ouvre la fenêtre « Tableau »')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

        print('— Toucher')
        await pg.focus('#cmdSearch'); await pg.keyboard.type('marges'); await pg.wait_for_timeout(150)
        bt = await pg.query_selector('#cmdResults button.sel')
        await bt.dispatch_event('pointerdown'); await bt.dispatch_event('mousedown'); await bt.dispatch_event('click'); await pg.wait_for_timeout(300)
        check(await ev("!document.getElementById('cmdResults').classList.contains('open')"), 'un appui sur un résultat le lance et ferme la liste')
        await pg.keyboard.press('Escape'); await ev("document.querySelectorAll('.menu').forEach(m => m.remove())")

        print('— Éditeur PDF')
        await ev("""(async () => { const d = await PDFLib.PDFDocument.create(); d.addPage([300, 300]);
          await App.openFile(new File([await d.save()], 'essai.pdf', { type: 'application/pdf' }), null, null, { pdfMode: 'edit' }); })()""")
        await pg.wait_for_function("PdfEd.isOpen()", timeout=20000); await pg.wait_for_timeout(300)
        check(await ev("!!document.querySelector('#pdfEd .pe-title #qfPdf')"), 'champ présent dans la barre de l’éditeur PDF')
        await pg.keyboard.press('Alt+q'); await pg.wait_for_timeout(100)
        check(await ev("document.activeElement.id") == 'qfPdf', 'Alt+Q dans l’éditeur PDF')
        await pg.keyboard.type('tourner'); await pg.wait_for_timeout(150)
        r = await ev("QueFaire.chercher('tourner', 3).map(e => e.id)")
        check(r[0].startswith('pdf:pages.rotate'), f'« tourner » trouve la rotation des pages : {r}')
        r = await ev("QueFaire.chercher('surligner', 3).map(e => e.id)")
        check(r[:1] == ['pdf:hilite'], f'outils PDF trouvés (« surligner ») {r}')
        await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape')
        await ev("QueFaire.lancer(QueFaire.chercher('signer')[0])"); await pg.wait_for_timeout(400)
        check(await ev("document.querySelector('.dlg-h') && document.querySelector('.dlg-h').textContent.startsWith('Signature')"), '« signer » avec un PDF ouvert : fenêtre de signature directement')
        await pg.click('.dlg-f .btn:has-text("Annuler")'); await pg.wait_for_timeout(200)
        gaps = await ev("Tips.audit(document.querySelector('#pdfEd .pe-title'))")
        check(not gaps, f'info-bulles de la barre PDF {[g["html"][:60] for g in gaps]}')
        await ev("PdfEd.forceClose()"); await pg.wait_for_timeout(300)

        print('— Largeurs de 420 à 1400 px')
        for w in (420, 600, 760, 1024, 1400):
            await pg.set_viewport_size({'width': w, 'height': 800}); await pg.wait_for_timeout(250)
            r = await ev("""(() => { const i = document.getElementById('cmdSearch'), r = i.getBoundingClientRect(), t = document.getElementById('titlebar');
              const hors = [...t.children].filter(c => getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().right > innerWidth + 1).map(c => c.id || c.className);
              return { visible: r.width >= 30 && r.right <= innerWidth && getComputedStyle(i).visibility !== 'hidden', hors, sw: document.documentElement.scrollWidth }; })()""")
            check(r['visible'] and not r['hors'] and r['sw'] <= w, f'{w} px : champ visible, barre du haut sans débordement {r}')
        await pg.set_viewport_size({'width': 420, 'height': 800}); await pg.wait_for_timeout(200)
        await pg.click('#cmdSearch'); await pg.wait_for_timeout(200)
        wi = await ev("document.getElementById('cmdSearch').getBoundingClientRect().width")
        check(wi > 300, f'420 px : le champ s’ouvre en entier quand on le touche ({wi:.0f} px)')
        await pg.keyboard.type('imprimer'); await pg.wait_for_timeout(150)
        check(await ev("document.querySelector('#cmdResults button.sel').dataset.qf") == 'imprimer', '420 px : résultats affichés')
        await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape')

        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs[:3]) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
