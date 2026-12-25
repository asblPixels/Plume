"""V9-08 Interface multilingue : français (défaut), néerlandais, allemand, anglais.
Choix dans Fichier › Options, libellés du ruban et de l'accueil traduits, ruban et menu Fichier
entièrement traduits, texte du document jamais modifié, retour au français, langue du navigateur
par défaut et réglage explicite prioritaire.

Usage : python3 tests/langues.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

INIT = "sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');"
TEXTE = ['Accueil', 'Fichier Ouvrir Imprimer', 'Enregistrer', 'Bonjour, voici mon courrier.']
# textes de l'interface restés en français après traduction (sources d'origine), dans une zone
RESTES = """(root) => {
  const out = new Set(), r = document.querySelector(root); if (!r) return [];
  const L = Langue, w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  // Une traduction valide peut rester identique (ex. Version {a} en EN et DE).
  const garde = s => { s = (s || '').trim(); if (s && /[A-Za-zÀ-ÿ]{2}/.test(s) && L.cle(s) == null) out.add(s); };
  let n;
  while ((n = w.nextNode())) {
    if (n.nodeType === 3) { if (!L.exclu(n.parentElement) && L.orig.has(n)) garde(L.orig.get(n)); }
    else { const o = L.origA.get(n); if (o) for (const a of L.ATTRS) if (o[a] != null) garde(o[a]); }
  }
  return [...out];
}"""
# noms propres, formats, polices, adresses : identiques dans toutes les langues
IDENTIQUES = {'Plume', 'Pixel', 'PDF', 'Calibri', 'Document1', 'Mehdy Sghaiar', 'Stéphane Quain', "Pixel's ASBL", 'cm', 'pt', 'AaBbCc', 'null',
              'asblpixels.be', 'asblpixels.github.io/Plume', 'github.com/asblPixels/Plume', 'facebook.com/asblpixels', 'info@asblpixels.be', '— Boussu', '21.0 × 29.7 cm',
              'PDF (.pdf)', 'Markdown (.md)', 'Word 2003 XML (.xml)', 'AbiWord (.abw, .zabw)', 'OpenOffice 1 (.sxw, .stw)', 'Word 97-2003 (.doc)'}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)

        print('— Français par défaut')
        check(await ev("Langue.code") == 'fr' and await ev("document.querySelector('#tabbar .tab.file').textContent") == 'Fichier', 'interface en français (navigateur automatisé, aucun réglage)')
        check(await ev("document.querySelector('[data-tab=accueil]').textContent") == 'Accueil', 'onglet « Accueil »')

        print('— Fichier › Options : choisir le néerlandais')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(300)
        check(await ev("!!document.querySelector('#prefLangueUi')"), 'réglage « Langue de l’interface » dans Options')
        noms = await ev("[...document.querySelectorAll('#prefLangueUi .pref-opt')].map(b => b.innerText.trim())")
        check(noms[1:] == ['Français', 'Nederlands', 'Deutsch', 'English'], f'langues proposées dans leur propre langue {noms}')
        await pg.click('#prefLangueUi [data-langue=nl]'); await pg.wait_for_timeout(600)
        check(await ev("Langue.code") == 'nl' and await ev("localStorage.getItem('plume-langue')") == 'nl', 'néerlandais choisi et gardé sur l’appareil')
        check(await ev("document.querySelector('#prefLangueUi h2').textContent") == 'Taal van de interface', 'l’écran Options est traduit aussitôt')
        await ev("Backstage.close()")
        # texte du document tapé avant et après le changement de langue
        await ev("t => { Ed.editor.innerHTML = t.map(x => '<p>' + x + '</p>').join(''); Ed.changed(); }", TEXTE[:2])
        await pg.click('#editor p:last-child'); await pg.keyboard.press('End'); await pg.keyboard.press('Enter')
        await pg.keyboard.type('Enregistrer'); await pg.keyboard.press('Enter'); await pg.keyboard.type('Bonjour, voici mon courrier.')
        await pg.wait_for_timeout(300)

        print('— Libellés traduits (ruban, barre d’état, accueil)')
        tabs = await ev("Object.fromEntries([...document.querySelectorAll('#tabbar .tab')].map(t => [t.dataset.tab || 'file', t.textContent]))")
        check(tabs['file'] == 'Bestand' and tabs['accueil'] == 'Start' and tabs['insertion'] == 'Invoegen' and tabs['affichage'] == 'Beeld', f'onglets : {list(tabs.values())[:6]}')
        labels = await ev("[...document.querySelectorAll('[data-panel=accueil] .rgroup-label')].map(x => x.textContent)")
        check('Klembord' in labels and 'Lettertype' in labels and 'Alinea' in labels, f'groupes de l’onglet Start : {labels}')
        gras = await ev("(b => b.getAttribute('aria-label') || b.dataset.tipSrc || b.title)(document.querySelector('#ribbon [data-cmd=bold]'))")
        check(gras.startswith('Vet'), f'bouton Gras : « {gras} »')
        check((await ev("document.getElementById('sbWords').textContent")).endswith('woorden'), 'barre d’état : nombre de mots traduit')
        check(await ev("document.getElementById('cmdSearch').placeholder") == 'Wat wilt u doen? (Alt+Q)', 'champ « Que voulez-vous faire ? » : texte d’aide traduit avec son raccourci')
        await pg.hover('#ribbon [data-cmd=bold]'); await pg.wait_for_timeout(600)
        tip = await ev("plTip.innerText")
        check('Vet' in tip and 'Ctrl+B' in tip and 'Zet de geselecteerde tekst in het vet' in tip, f'info-bulle traduite : {tip!r}')
        await pg.mouse.move(700, 600)
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(300)
        side = await ev("[...document.querySelectorAll('.bs-side button .t')].map(x => x.textContent)")
        check(side[:4] == ['Terug', 'Start', 'Nieuw', 'Openen'], f'menu Fichier : {side[:6]}')
        home = await ev("document.querySelector('#backstage').innerText")
        check('Leeg document' in home and 'Een papier scannen' in home and 'Een pdf bewerken' in home, 'accueil : cartes traduites')

        print('— Ruban et menu Fichier entièrement traduits')
        restes = set()
        for t in await ev("Ribbon.tabs.map(t => t.id)"):
            await ev(f"Backstage.close(); Ribbon.select('{t}')"); await pg.wait_for_timeout(60)
            for z in ['#tabbar', '#ribbon', '#statusbar', '#titlebar']: restes |= set(await ev(RESTES, z))
        for s in ['home', 'new', 'open', 'info', 'save', 'saveas', 'print', 'share', 'export', 'learn', 'prefs', 'about']:
            await ev(f"Backstage.open('{s}')"); await pg.wait_for_timeout(200)
            restes |= set(await ev(RESTES, '#backstage'))
        restes -= IDENTIQUES
        check(not restes, f'aucun texte resté en français ({sorted(restes)[:12]})')
        await ev("Backstage.close()")

        print('— Le document n’est pas traduit')
        await pg.wait_for_timeout(300)
        paras = await ev("[...Ed.editor.querySelectorAll('p')].map(p => p.textContent)")
        check(paras == TEXTE, f'texte tapé inchangé : {paras}')
        check(await ev("document.getElementById('docTitle').value") == 'Document1', 'nom du document inchangé')

        print('— Rechargement : la langue est gardée')
        await ev("App._quitAllowed = true"); await pg.reload(); await pg.wait_for_timeout(1500)
        check(await ev("document.querySelector('#tabbar .tab.file').textContent") == 'Bestand', 'toujours en néerlandais après rechargement')

        print('— Allemand et anglais')
        await ev("Langue.choisir('de')"); await pg.wait_for_timeout(300)
        check(await ev("[document.querySelector('#tabbar .tab.file').textContent, document.querySelector('[data-tab=insertion]').textContent]") == ['Datei', 'Einfügen'], 'allemand : Datei, Einfügen')
        await ev("Langue.choisir('en')"); await pg.wait_for_timeout(300)
        check(await ev("[document.querySelector('#tabbar .tab.file').textContent, document.querySelector('[data-tab=revision]').textContent]") == ['File', 'Review'], 'anglais : File, Review')

        print('— À propos : traduction complète en NL, DE et EN')
        for code, heading, prefix in [('nl', 'Dankwoord', 'Versie'), ('de', 'Danksagung', 'Version'), ('en', 'Acknowledgements', 'Version')]:
            await ev("code => Langue.choisir(code)", code)
            await ev("Backstage.open('about')"); await pg.wait_for_timeout(200)
            restes = set(await ev(RESTES, '#backstage .about')) - IDENTIQUES
            check(not restes, f'{code} : aucun texte français résiduel dans À propos ({sorted(restes)})')
            check(heading in await pg.locator('.about h2').all_text_contents(), f'{code} : remerciements traduits')
            version = await ev('App.VERSION')
            check(await pg.locator('.about-version b').inner_text() == f'{prefix} {version}', f'{code} : version affichée dans la langue correcte')
            check(await pg.locator('.about a[href="https://asblpixels.be"]').inner_text() == 'asblpixels.be', f'{code} : adresse officielle inchangée')
        await ev("Backstage.close()")

        print('— Retour au français')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(300)
        await pg.click('#prefLangueUi [data-langue=fr]'); await pg.wait_for_timeout(400)
        await ev("Backstage.close()")
        check(await ev("[document.querySelector('#tabbar .tab.file').textContent, document.querySelector('[data-tab=accueil]').textContent, document.getElementById('cmdSearch').placeholder]") == ['Fichier', 'Accueil', 'Que voulez-vous faire ? (Alt+Q)'], 'interface revenue en français')
        check((await ev("[...document.querySelectorAll('[data-panel=accueil] .rgroup-label')].map(x => x.textContent)"))[:1] == ['Presse-papiers'], 'groupes du ruban en français')
        check(await ev("Langue.obs") is None, 'plus aucune surveillance du DOM en français')
        await b.close()

        print('— Langue du navigateur par défaut, réglage explicite prioritaire')
        b = await p.chromium.launch(executable_path=CHROME)
        ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, locale='de-DE', user_agent=ua)
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("[Langue.code, document.querySelector('#tabbar .tab.file').textContent]") == ['de', 'Datei'], 'navigateur en allemand : interface en allemand')
        await pg.evaluate("localStorage.setItem('plume-langue', 'fr'); App._quitAllowed = true"); await pg.reload(); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("[Langue.code, document.querySelector('#tabbar .tab.file').textContent]") == ['fr', 'Fichier'], 'réglage « Français » prioritaire sur la langue du navigateur')
        await b.close()
        ctx2 = None
        b = await p.chromium.launch(executable_path=CHROME)
        ctx2 = await b.new_context(locale='es-ES', user_agent=ua)
        await ctx2.add_init_script(INIT)
        pg = await ctx2.new_page(); await pg.goto(BASE + '/'); await pg.wait_for_timeout(1000)
        check(await pg.evaluate("Langue.code") == 'fr', 'navigateur dans une autre langue (espagnol) : français')
        await b.close()

        check(not [e for e in errs if 'favicon' not in e], f'aucune erreur JavaScript ({errs[:3]})')
    print(f'\n{ok} réussis, {fail} échecs')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
