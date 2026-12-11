"""Parcours grand public : accueil à trois boutons, courriers à remplir, « Envoyer », historique,
état d'enregistrement visible et récupération d'une copie de secours.

Usage : python3 tests/grand_public.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900}, accept_downloads=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)

        print('— Accueil')
        big = await ev("[...document.querySelectorAll('#backstage .bs-trois .bs-big b')].map(b => b.textContent)")
        check(big == ['Écrire une lettre', 'Modifier un PDF', 'Scanner un papier'], f'trois gros boutons dans l’ordre : {big}')

        print('— Courrier à remplir')
        await pg.click('[data-act=write-letter]'); await pg.wait_for_timeout(300)
        n = await ev("document.querySelectorAll('.mdl-card').length")
        check(n >= 7, f'choix des courriers ({n})')
        await pg.click('.mdl-card:has-text("Courrier à la mutuelle")'); await pg.wait_for_timeout(300)
        fields = pg.locator('.mdl-form input, .mdl-form textarea')
        await fields.nth(0).fill('Jeanne Test')
        await fields.nth(1).fill('Rue des Écoles 1\n7300 Boussu')
        await fields.nth(2).fill('Mutualité <Exemple>\nRue 2\n7000 Mons')
        await pg.locator('.mdl-form label:has-text("Objet") input').fill('Remboursement')
        await pg.click('.dlg-f .btn.primary'); await pg.wait_for_timeout(500)
        text = await ev("Ed.editor.innerText")
        check('Jeanne Test' in text and 'Mutualité <Exemple>' in text and 'Objet : Remboursement' in text, 'courrier mis en page avec les valeurs saisies (texte échappé)')
        check(await ev("Ed.editor.querySelector('script, exemple') === null"), 'aucune balise injectée par la saisie')
        check(await ev("document.getElementById('docTitle').value") == 'Lettre-mutuelle', 'titre du document parlant')
        check((await ev("App.sendName()")).startswith('Lettre-mutuelle-2'), 'nom d’envoi : Lettre-mutuelle-AAAA-MM-JJ.pdf')

        print('— Envoyer')
        async with pg.expect_download() as d:
            await pg.click('#qat [data-cmd=send]')
        dl = await d.value
        check(dl.suggested_filename == await ev("App.sendName()") and dl.suggested_filename.endswith('.pdf'), f'PDF téléchargé : {dl.suggested_filename}')

        print('— Historique')
        await ev("Ed.editor.append(Object.assign(document.createElement('p'), {textContent: 'Ajout un'})); Ed.changed()")
        await ev("Ed.editor.append(Object.assign(document.createElement('p'), {textContent: 'Ajout deux'})); Ed.changed()")
        await pg.click('#qat [data-cmd=history]'); await pg.wait_for_timeout(200)
        items = await ev("[...document.querySelectorAll('.hist-item b')].map(b => b.textContent)")
        check(len(items) >= 3 and items[0].startswith('Maintenant') and items[1].startswith('Revenir à'), f'historique lisible : {items[:2]}')
        await pg.locator('.hist-item').nth(2).click(); await pg.wait_for_timeout(200)
        check('Ajout' not in await ev("Ed.editor.innerText"), 'retour à un état antérieur')
        await ev("Ed.redo()")
        check('Ajout un' in await ev("Ed.editor.innerText"), 'Rétablir après un retour')

        print('— Enregistrement visible et récupération')
        await ev("App.setKeepLocal(true)"); await pg.wait_for_timeout(300)
        await ev("Ed.editor.append(Object.assign(document.createElement('p'), {textContent: 'Texte non enregistré'})); Ed.changed()")
        await pg.wait_for_timeout(2200)
        st = await ev("document.getElementById('saveState').textContent")
        check(st.startswith('✓ Copie de secours'), f'état visible : « {st} »')
        await ev("App._quitAllowed = true")
        await pg.reload(); await pg.wait_for_timeout(1400)
        bar = await ev("(() => { const b = document.getElementById('infoBar'); return b.hidden ? '' : b.innerText; })()")
        check('n’avait pas été enregistré' in bar, 'copie de secours proposée au redémarrage')
        check(await ev("!!document.querySelector('#backstage .bs-recup')"), 'copie proposée aussi sur l’accueil')
        await pg.click('#backstage .bs-recup .btn'); await pg.wait_for_timeout(600)
        check('Texte non enregistré' in await ev("Ed.editor.innerText") and await ev("App.dirty"), 'document récupéré, toujours signalé comme non enregistré')
        await ev("App.purgeLocal()")

        check(not errs, f'aucune erreur de page {errs}')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
