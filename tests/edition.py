"""Édition au quotidien : raccourcis, états des boutons, annuler/rétablir, alignement, styles, listes,
collage (Word, Google Docs, web, texte brut), tableaux, taille de police, commandes sans effet.

Usage : python3 tests/edition.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os
from playwright.async_api import async_playwright

URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/?new=1'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

PASTE = """([html, text, img]) => {
  const dt = new DataTransfer();
  if (html) dt.setData('text/html', html);
  if (text) dt.setData('text/plain', text);
  if (img) dt.items.add(new File([new Uint8Array([137,80,78,71,13,10,26,10])], 'capture.png', { type: 'image/png' }));
  Ed.editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.add_init_script("localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        ev = pg.evaluate
        await pg.goto(URL); await pg.wait_for_timeout(800)
        reset = "Ed.load({ html: '<p><br></p>' }); App.dirty = false; Ed.focus();"

        print('— Gras / italique / souligné et état des boutons')
        await ev(reset); await pg.click('#editor')
        await pg.keyboard.type('normal ')
        await pg.keyboard.press('Control+b'); await pg.keyboard.type('gras'); await pg.wait_for_timeout(200)
        check(await ev("!!Ed.editor.querySelector('b,strong,[style*=\"font-weight\"]')"), 'Ctrl+B puis saisie : texte en gras')
        check(await ev("document.querySelector('#ribbon [data-cmd=bold]').getAttribute('aria-pressed')") == 'true', 'bouton Gras actif (aria-pressed) dans le texte gras')
        await pg.keyboard.press('Home'); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(200)
        check(await ev("document.querySelector('#ribbon [data-cmd=bold]').getAttribute('aria-pressed')") == 'false', 'bouton Gras inactif dans le texte normal')
        await pg.keyboard.press('Control+a'); await pg.keyboard.press('Control+i'); await pg.keyboard.press('Control+u'); await pg.wait_for_timeout(200)
        check(await ev("document.queryCommandState('italic') && document.queryCommandState('underline')"), 'Ctrl+I et Ctrl+U sur la sélection')

        print('— Annuler / rétablir')
        await ev(reset); await pg.click('#editor'); await pg.keyboard.type('Bonjour'); await pg.wait_for_timeout(600)
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(200)
        check('Bonjour' not in await ev("Ed.editor.innerText"), 'Ctrl+Z annule la saisie')
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(200)
        check('Bonjour' in await ev("Ed.editor.innerText"), 'Ctrl+Y rétablit la saisie')

        print('— Raccourcis avec Maj (plus de conflit)')
        await ev(reset); await pg.click('#editor'); await pg.keyboard.type('Ligne')
        await pg.keyboard.press('Control+Shift+E'); await pg.wait_for_timeout(200)
        check(await ev("Track.on") and await ev("getComputedStyle(Ed.selectedBlocks()[0]).textAlign") != 'center', 'Ctrl+Maj+E active le suivi des modifications (et ne centre pas)')
        await ev("Track.toggle()")
        await pg.keyboard.press('Control+Shift+L'); await pg.wait_for_timeout(200)
        check(await ev("!!Ed.editor.querySelector('ul li')"), 'Ctrl+Maj+L crée une liste à puces (et n’aligne pas à gauche)')

        print('— Styles, listes, alignement')
        await ev("Ed.load({ html: '<ul><li>un</li><li>deux</li></ul>' }); Ed.focus()")
        await ev("const r=document.createRange(); r.selectNodeContents(Ed.editor.querySelector('li')); r.collapse(true); Ed.selectRange(r)")
        await ev("CMD['style:p'].run()"); await pg.wait_for_timeout(200)
        check(await ev("!Ed.editor.querySelector('li') || Ed.editor.querySelectorAll('li').length < 2"), 'style « Normal » sur une liste : la liste est retirée (plus d’action sans effet)')
        await ev("Ed.load({ html: '<h1 class=\"title\" style=\"text-align:center\">Titre</h1>' }); Ed.focus()")
        await ev("const r=document.createRange(); r.selectNodeContents(Ed.editor.firstChild); r.collapse(true); Ed.selectRange(r)")
        await ev("CMD.left.run()"); await pg.wait_for_timeout(200)
        check(await ev("getComputedStyle(Ed.editor.firstElementChild).textAlign") in ('left', 'start'), '« Aligner à gauche » s’applique même à un titre centré')
        await pg.wait_for_timeout(200)
        check(await ev("document.querySelector('#ribbon [data-cmd=left]').getAttribute('aria-pressed')") == 'true', 'bouton « Aligner à gauche » actif')
        await ev("CMD['style:h1'].run()"); await pg.wait_for_timeout(200)
        check(await ev("document.querySelector('#styleGallery .gitem.on') && document.querySelector('#styleGallery .gitem.on').dataset.style") == 'h1', 'galerie de styles : « Titre 1 » mis en évidence')

        print('— Collage')
        await ev(reset)
        await ev(PASTE, ['<p>Voici du <font color="#ff0000" face="Georgia">rouge</font>.</p>', 'Voici du rouge.', False]); await pg.wait_for_timeout(200)
        check(await ev("(()=>{const s=[...Ed.editor.querySelectorAll('span')].find(x=>x.textContent==='rouge'); return !!s && /255, 0, 0|#ff0000/i.test(s.style.color) && /Georgia/.test(s.style.fontFamily)})()"), 'page web : couleur et police d’un <font> conservées')
        await ev(reset)
        await ev(PASTE, ['<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p><span style="font-weight:400">Texte Google Docs</span></p></b>', 'Texte Google Docs', False]); await pg.wait_for_timeout(200)
        check('Texte Google Docs' in await ev("Ed.editor.innerText") and not await ev("!!Ed.editor.querySelector('b,strong')"), 'Google Docs : le texte n’est plus mis tout en gras')
        await ev(reset)
        word = ("<html xmlns:o='urn:schemas-microsoft-com:office:office'><body>"
                "<p class=MsoListParagraphCxSpFirst style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt \"Times New Roman\"'>&nbsp;&nbsp;</span></span></span><![endif]>Premier point</p>"
                "<p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span>&nbsp;</span></span></span><![endif]>Second point</p>"
                "<p class=MsoListParagraphCxSpFirst style='mso-list:l1 level1 lfo2'><![if !supportLists]><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span><![endif]>Étape un</p></body></html>")
        await ev(PASTE, [word, 'Premier point\nSecond point', True]); await pg.wait_for_timeout(300)
        check(await ev("Ed.editor.querySelectorAll('ul > li').length") == 2 and await ev("Ed.editor.querySelectorAll('ol > li').length") == 1, 'Word : listes à puces et numérotées reconstituées')
        check('·' not in await ev("Ed.editor.innerText"), 'Word : plus de puce « · » parasite dans le texte')
        check(not await ev("!!Ed.editor.querySelector('img')"), 'Word : l’image jointe par Word n’est pas collée à la place du texte')
        await ev(reset)
        await ev(PASTE, ['', 'ligne 1\nligne 2', False]); await pg.wait_for_timeout(200)
        check('ligne 1' in await ev("Ed.editor.innerText") and 'ligne 2' in await ev("Ed.editor.innerText"), 'texte brut collé')
        await ev("Ed.load({ html: '<p>a</p>' }); Ed.focus()")
        await ev("Ed.insertPlainText('x\\ny\\nz')"); await pg.wait_for_timeout(200)
        check(await ev("['x','y','z'].every(t => [...Ed.editor.querySelectorAll('p')].some(p => p.textContent.includes(t)))"), 'bouton Coller (texte brut) : une ligne = un paragraphe')

        print('— Tableaux')
        await ev(reset); await ev("Ed.insertTable(2, 2)"); await pg.wait_for_timeout(200)
        check(await ev("!!Ed.cellCtx()") and await ev("getComputedStyle(document.querySelector('#tabbar [data-tab=tableau]')).display") != 'none', 'curseur dans la première cellule, onglet Tableau visible')
        await ev("CMD.delTable.run()"); await pg.wait_for_timeout(200)
        check(await ev("!Ed.editor.querySelector('table')") and await ev("!!Ed.lastRange && Ed.editor.contains(Ed.lastRange.startContainer)"), 'supprimer le tableau : le curseur reste dans le document')
        await ev("CMD.delRow.run()"); await pg.wait_for_timeout(200)
        check('tableau' in await ev("document.getElementById('toast').textContent"), 'commande de tableau hors tableau : message clair au lieu de ne rien faire')

        print('— Taille de police')
        await ev("Ed.load({ html: '<p>Texte à agrandir</p>' }); Ed.focus(); const r=document.createRange(); r.selectNodeContents(Ed.editor.firstChild); Ed.selectRange(r)")
        n0 = await ev("Ed.history.length")
        await pg.click('#fontSize'); await pg.keyboard.press('Control+a'); await pg.keyboard.type('18'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
        await pg.click('#ribbon [data-cmd=bold]'); await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(200)
        check(await ev("Ed.currentFontPt()") == 18, 'taille 18 appliquée à la sélection')
        check(await ev("Ed.history.length") - n0 <= 2, 'la taille n’est appliquée qu’une fois (Entrée puis sortie du champ)')
        await pg.click('#fontSize'); await pg.keyboard.press('Control+a'); await pg.keyboard.type('abc'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
        check(await ev("Ed.currentFontPt()") == 18, 'taille invalide refusée (plus de retour silencieux à 11)')

        print('— Commandes à menu lancées depuis la recherche (Alt+Q)')
        await ev("Menus.close(); CMD.margins.run()"); await pg.wait_for_timeout(100)
        check(await ev("Menus.el && Menus.el.dataset.name") == 'margins', '« Marges » ouvre la liste des marges')
        await ev("Menus.close(); CMD.symbol.run()"); await pg.wait_for_timeout(100)
        check(await ev("Menus.el && Menus.el.dataset.name") == 'symbols', '« Symbole » ouvre la liste des symboles')
        await ev("Menus.close()")
        await ev("CMD.margins.run([2,2,2,2])")
        check(abs(await ev("U.pxToCm(Ed.page.ml)") - 2) < 0.01, 'menu Marges : la valeur choisie est appliquée')

        print('— Document modifié')
        await ev("App.dirty=false; App.setSaveState('')")
        await ev("document.getElementById('docTitle').value='Renommé'; document.getElementById('docTitle').dispatchEvent(new Event('change'))")
        check('Modifié' in await ev("document.getElementById('saveState').textContent"), 'renommer le document : marqueur « Modifié »')

        check(not errs, f'aucune erreur console {errs[:3]}')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
