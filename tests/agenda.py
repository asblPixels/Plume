"""V10-04 agenda des démarches dans l'interface : vue du mois, export .ics (une démarche, toutes), import .ics.
La génération .ics elle-même : tests/agenda.test.js.

Usage : python3 tests/agenda.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, datetime, json, os, sys, tempfile
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

auj = datetime.date.today()
DANS10 = (auj + datetime.timedelta(days=5 if auj.day <= 20 else -5)).isoformat()   # même mois
LISTE = [{'id': 'a1', 'iso': auj.isoformat(), 'titre': 'Payer la facture, vite', 'doc': 'Facture.pdf', 'fait': False},
         {'id': 'b2', 'iso': DANS10, 'titre': 'Renvoyer le formulaire au CPAS', 'doc': '', 'fait': False}]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True, service_workers='block')
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1200)
        await ev("Backstage.close()")
        await ev("localStorage.setItem('plume-pense-bete', %s)" % json.dumps(json.dumps(LISTE)))

        print('— Depuis le pense-bête')
        await pg.click('#tabbar .tab[data-tab=revision]')
        await pg.click('#ribbon [data-cmd=penseBete]'); await pg.wait_for_timeout(400)
        await pg.click('.dlg .dlg-f button:has-text("Agenda et téléphone")'); await pg.wait_for_timeout(400)
        check(await ev("!!document.querySelector('.dlg .agenda')"), 'bouton « Agenda et téléphone » : ouvre l’agenda')
        mois = await ev("document.querySelector('.ag-titre').textContent")
        check(str(auj.year) in mois, 'mois en cours affiché : ' + mois)
        n = await ev("document.querySelector('.ag-case[data-iso=\"%s\"]')?.dataset.n" % auj.isoformat())
        check(n == '1' and await ev("document.querySelector('.ag-case.auj.on') !== null"), 'aujourd’hui sélectionné, pastille « 1 démarche »')
        check('Payer la facture, vite' in await ev("document.querySelector('.ag-jour').innerText"), 'démarches du jour listées')

        print('— Export .ics')
        async with pg.expect_download() as dl:
            await pg.click('.ag-export-un')
        d = await dl.value
        t = open(await d.path(), encoding='utf-8', newline='').read()
        check(d.suggested_filename.endswith('.ics') and 'BEGIN:VEVENT' in t and t.count('BEGIN:VEVENT') == 1, 'une démarche : ' + d.suggested_filename)
        check('\r\n' in t and 'SUMMARY:Payer la facture\\, vite' in t and 'TRIGGER:-PT15H' in t, 'CRLF, échappement, rappel la veille')
        async with pg.expect_download() as dl:
            await pg.click('.ag-export-tout')
        t = open(await (await dl.value).path(), encoding='utf-8', newline='').read()
        check(t.count('BEGIN:VEVENT') == 2 and t.count('BEGIN:VALARM') == 2, 'toutes les démarches : 2 événements avec rappel')

        print('— Navigation')
        await pg.click('.ag-suiv'); await pg.wait_for_timeout(100)
        check(await ev("document.querySelector('.ag-titre').textContent") != mois, 'mois suivant')
        await pg.click('.ag-aujourdhui'); await pg.wait_for_timeout(100)
        check(await ev("document.querySelector('.ag-titre').textContent") == mois, 'retour à aujourd’hui')
        await pg.click('.ag-case[data-iso="%s"]' % DANS10); await pg.wait_for_timeout(100)
        check('Renvoyer le formulaire au CPAS' in await ev("document.querySelector('.ag-jour').innerText"), 'clic sur un jour : ses démarches')

        print('— Import .ics')
        f = os.path.join(tempfile.mkdtemp(), 'rdv.ics')
        open(f, 'w', newline='').write('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:%sT100000\r\nSUMMARY:Rendez-vous mutuelle\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n' % DANS10.replace('-', ''))
        await pg.set_input_files('.agenda input[type=file]', f); await pg.wait_for_timeout(400)
        l = json.loads(await ev("localStorage.getItem('plume-pense-bete')"))
        check(any(x['titre'] == 'Rendez-vous mutuelle' and x['iso'] == DANS10 for x in l), 'événement importé dans le pense-bête')
        check(await ev("document.querySelector('.ag-case[data-iso=\"%s\"]').dataset.n" % DANS10) == '2', 'calendrier mis à jour')

        if os.environ.get('CAPTURE'): await pg.screenshot(path=os.environ['CAPTURE'])
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans l’agenda %s' % [g['html'][:80] for g in gaps])
        await pg.hover('.ag-export-tout'); await pg.wait_for_timeout(550)
        check('rappel la veille' in await ev("plTip.innerText"), 'info-bulle de l’export')
        check(not errs, 'aucune erreur JavaScript %s' % errs)
        await b.close()
    print(f'\n{ok} réussis, {fail} échoués')
    sys.exit(1 if fail else 0)

asyncio.run(main())
