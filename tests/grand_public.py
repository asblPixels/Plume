"""Parcours grand public : accueil à trois boutons, courriers à remplir, « Envoyer », historique,
état d'enregistrement visible et récupération d'une copie de secours.

Usage : python3 tests/grand_public.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, io, os
from PIL import Image, ImageDraw, ImageFilter
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def formulaire_scanne():
    """Page A4 « scannée » (image seule) : lignes à remplir légèrement inclinées, un cadre, du bruit."""
    im = Image.new('L', (1240, 1754), 250); d = ImageDraw.Draw(im)
    for k, y in enumerate((300, 420, 540)):
        d.line([(420, y), (1100, y + 9)], fill=30, width=3)   # ≈ 0,8° d'inclinaison
        d.rectangle([150, y - 40, 380, y - 5], fill=40)          # « étiquette » imprimée
    d.rectangle([150, 700, 850, 800], outline=30, width=3)
    for i in range(0, 1240 * 1754, 7919): im.putpixel((i % 1240, i // 1240), 120)
    im = im.rotate(0.4, fillcolor=250).filter(ImageFilter.GaussianBlur(.6))
    b = io.BytesIO(); im.convert('RGB').save(b, 'PDF', resolution=150); return base64.b64encode(b.getvalue()).decode()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900}, accept_downloads=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-pix-accueil','off'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)

        print('— Accueil')
        big = await ev("[...document.querySelectorAll('#backstage .bs-trois .bs-big b')].map(b => b.textContent)")
        check(big == ['Rédiger', 'Modifier un PDF', 'Scanner un papier'], f'trois gros boutons dans l’ordre : {big}')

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

        print('— Relecture grammaticale')
        await ev("Ed.editor.innerHTML = '<p>Je vous pris de le le lire.</p>'; Ed.changed()")
        await ev("Grammaire.open()"); await pg.wait_for_timeout(200)
        n = await ev("document.querySelectorAll('.gram-item').length")
        check(n == 2 and 'Verbe' in await ev("document.querySelector('.gram-item').innerText"), f'deux remarques expliquées ({n})')
        await pg.locator('.gram-item .btn.primary').nth(1).click(); await pg.locator('.gram-item .btn.primary').nth(0).click()
        check(await ev("Ed.editor.innerText.trim()") == 'Je vous prie de le lire.', 'corrections appliquées dans le texte')
        await ev("Ed.undo()")
        check('pris' in await ev("Ed.editor.innerText") or 'le le' in await ev("Ed.editor.innerText"), 'correction annulable (Ctrl+Z)')
        await pg.click('.dlg-f .btn.primary')
        check(await ev("!!document.querySelector('#qat [data-cmd=speak]')"), '« Lis-moi » dans la barre d’accès rapide')

        print('— Formulaire PDF scanné')
        await ev("async d => { const b = Uint8Array.from(atob(d), c => c.charCodeAt(0)); await PdfEd.open({ bytes: b, name: 'formulaire-scanne.pdf' }); }", formulaire_scanne())
        await pg.wait_for_timeout(1500)
        check(await ev("!!document.querySelector('.pe-hint:not([hidden]) .pe-hint-act')"), 'PDF sans cases : « Trouver les cases à remplir » proposé')
        found = await ev("PdfEd.forms.detect().then(f => f.map(c => c.src))")
        check(found.count('ligne') >= 3 and 'cadre' in found, f'lignes inclinées et cadre trouvés sur un scan ({found})')
        await ev("PdfEd.forceClose ? PdfEd.forceClose() : PdfEd.close()"); await pg.wait_for_timeout(300)

        print('— Enregistrement visible et récupération')
        d = await ev("(() => { localStorage.removeItem('plume-memoire'); const web = App.keepLocal(); window.plumeDesktop = {}; const app = App.keepLocal(); localStorage.setItem('plume-memoire', 'off'); const choix = App.keepLocal(); delete window.plumeDesktop; localStorage.removeItem('plume-memoire'); return [web, app, choix]; })()")
        check(d == [False, True, False], f'copie de secours : off dans le navigateur, on dans l’application installée, choix explicite respecté {d}')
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

        print('— Copie de secours expliquée en fenêtre')
        ctx2 = await b.new_context(viewport={'width': 1300, 'height': 900})
        await ctx2.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        p2 = await ctx2.new_page(); await p2.goto(BASE + '/'); await p2.wait_for_timeout(2000)
        t = await p2.evaluate("(() => { const d = document.querySelector('.dlg'); return d ? d.innerText : ''; })()")
        check('Copie de secours de vos documents' in t and 'jamais envoyée sur internet' in t and 'Ordinateur partagé' in t, 'fenêtre d’explication au premier lancement')
        await p2.click('.dlg-f .btn:has-text("Ordinateur personnel")'); await p2.wait_for_timeout(300)
        check(await p2.evaluate("[App.keepLocal(), localStorage.getItem('plume-memoire'), localStorage.getItem('plume-memoire-vu')]") == [True, 'on', '1'], 'choix « ordinateur personnel » enregistré')
        await p2.reload(); await p2.wait_for_timeout(2000)
        check(await p2.evaluate("!document.querySelector('.dlg .backup-dlg')"), 'la fenêtre ne revient pas au lancement suivant')
        await p2.click('#backstage .bs-privacy .btn'); await p2.wait_for_timeout(300)
        check(await p2.evaluate("document.querySelector('.backup-now').innerText.includes('Actuellement : activée')"), '« Modifier » rouvre l’explication avec le réglage actuel')
        await p2.click('.dlg-f .btn:has-text("Ordinateur partagé")'); await p2.wait_for_timeout(400)
        check(await p2.evaluate("App.keepLocal()") is False, 'retour au mode « ne rien garder »')
        check('désactivée' in await p2.evaluate("document.querySelector('#backstage .bs-privacy').innerText"), 'accueil : simple rappel du réglage, sans case à recocher')
        await p2.evaluate("Backstage.close(); window.showSaveFilePicker = undefined")
        async with p2.expect_download():   # fenêtre « Enregistrer sous » de Plume (nom + type), puis Enregistrer
            await p2.evaluate("App.saveAs('txt'); 0"); await p2.click('.dlg .btn.primary')
        await p2.wait_for_timeout(300)
        check('emportez ce fichier' in await p2.evaluate("document.body.innerText"), 'conseil à l’enregistrement : ordinateur partagé, emporter le fichier')
        await p2.wait_for_timeout(7200)
        async with p2.expect_download():   # fenêtre « Enregistrer sous » de Plume (nom + type), puis Enregistrer
            await p2.evaluate("App.saveAs('txt'); 0"); await p2.click('.dlg .btn.primary')
        await p2.wait_for_timeout(300)
        check('emportez ce fichier' not in await p2.evaluate("document.body.innerText"), 'conseil donné une seule fois (pas invasif)')
        await ctx2.close()

        check(not errs, f'aucune erreur de page {errs}')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
