"""Préférences grand public (feuille de route V8) :
V8-05 taille de l'interface (aucune fenêtre coupée en « très grande » sur 1366×768),
V8-07 langue unique pour l'OCR et le correcteur, mémorisée,
V8-06 format (Word, PDF ou les deux) et dossier d'enregistrement par défaut,
V8-08 ordinateur partagé : documents récents, copies et nom effacés en quittant.

Usage : python3 tests/preferences.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PDF = os.path.join(os.path.dirname(__file__), 'fixtures/pdf/formulaire.pdf')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

CLOSE_DLG = "document.querySelectorAll('.dlg-back, #visite').forEach(b => b.remove())"

# Éléments coupés : une fenêtre, un menu ou l'écran Fichier qui dépasse de l'écran, ou une page plus large
# que l'écran (défilement horizontal). Coordonnées comparées dans le même repère (zoom de la racine compris).
COUPES = """() => {
  const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  const W = innerWidth, H = innerHeight, out = [];
  const vues = [...document.querySelectorAll('.dlg, .menu.open, #backstage.open .bs-main, #backstage.open .bs-side, #ribbon, #tabbar, #titlebar, #statusbar')]
    .filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
  for (const e of vues) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)
      out.push(`${e.className || e.id} ${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)} (écran ${W}×${H}, zoom ${z})`);
  }
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) out.push('défilement horizontal de la page');
  return out;
}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1366, 'height': 768})
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)

        print('— Écran Préférences')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(200)
        titres = await ev("[...document.querySelectorAll('#backstage .pref-bloc h2')].map(h => h.textContent)")
        check(titres == ['Habillage', 'Taille de l’interface', 'Langue de l’interface', 'Langue de vos documents', 'Enregistrement', 'Mode école', 'Mises à jour', 'Ordinateur partagé'], f'huit réglages : {titres}')
        check(await ev("[...document.querySelectorAll('.bs-side button')].some(b => b.textContent.includes('Options'))"), 'entrée « Options » (préférences) dans le menu Fichier, comme Word')
        gaps = await ev("Tips.audit(document.querySelector('#backstage')).map(x => x.html)")
        check(not gaps, f'chaque réglage a une aide ({len(gaps)} manquante(s)) {gaps[:2]}')

        print('— Habillage facultatif, mémorisé et indépendant du thème')
        check(await ev("Prefs.get('habillage')")== 'office', 'interface historique par défaut')
        for skin, radius in [('libreoffice','5px'),('openoffice','3px'),('pixels','12px'),('office','16px')]:
            await pg.locator(f'.pref-opt[data-pref="{skin}"]').click()
            check(await ev("document.documentElement.dataset.habillage")==skin, f'habillage {skin} appliqué')
            check(await pg.locator(f'.pref-opt[data-pref="{skin}"]').get_attribute('aria-checked')=='true', f'{skin} sélectionné')
            await ev("Backstage.open('home')")
            check(await pg.locator('.bs-card').first.evaluate("e=>getComputedStyle(e).borderRadius")==radius, f'{skin} : présentation distincte')
            await ev("Backstage.open('prefs')")
        await pg.locator('.pref-opt[data-pref="pixels"]').click()
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await ev("document.documentElement.dataset.habillage")== 'pixels', 'habillage restauré après rechargement')
        await ev("Backstage.open('prefs')")
        await ev("App.applyTheme('dark')")
        check(await ev("document.documentElement.dataset.habillage")== 'pixels', 'thème sombre indépendant de l’habillage')
        await pg.locator('.pref-opt[data-pref="office"]').click()
        await ev("App.applyTheme('light')")

        print('— Contraste des choix en thème sombre, quatre habillages')
        await ev("App.applyTheme('dark')")
        for skin in ('office', 'libreoffice', 'openoffice', 'pixels'):
            await pg.locator(f'.pref-opt[data-pref="{skin}"]').click()
            await pg.mouse.move(1, 1)
            # Attendre la fin des transitions de couleur (120 ms), pas une couleur intermédiaire.
            await pg.wait_for_timeout(200)
            contrast = await ev("""() => {
              const selected = document.querySelector('.pref-opt.on'), other = document.querySelector('.pref-opt:not(.on)');
              const lum=s=>s.match(/[\\d.]+/g).slice(0,3).map(Number).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
              const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
              const s=getComputedStyle(selected), o=getComputedStyle(other);
              return [ratio(o.color,o.backgroundColor),ratio(o.borderTopColor,o.backgroundColor),ratio(s.borderTopColor,s.backgroundColor),ratio(s.color,s.backgroundColor)];
            }""")
            check(contrast[0] >= 4.5 and contrast[1] >= 3 and contrast[2] >= 3 and contrast[3] >= 4.5, f'{skin} : choix lisibles et sélection distincte : {contrast}')
        await pg.locator('.pref-opt[data-pref="office"]').click()
        await ev("App.applyTheme('light')")

        print('— V8-05 Taille de l’interface')
        for t, z in (('grande', 1.15), ('tres-grande', 1.3)):
            await pg.click(f'.pref-opt[data-pref="{t}"]'); await pg.wait_for_timeout(250)
            check(abs(await ev("parseFloat(getComputedStyle(document.documentElement).zoom)") - z) < 1e-6, f'« {t} » : interface agrandie (zoom {z})')
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await ev("Prefs.get('taille')") == 'tres-grande' and await ev("document.documentElement.dataset.taille") == 'tres-grande', 'taille mémorisée après rechargement')
        coupes = []
        for sec in ['home', 'learn', 'new', 'open', 'info', 'prefs', 'export', 'about']:
            await ev(f"Backstage.open('{sec}')"); await pg.wait_for_timeout(120)
            coupes += [f'Fichier › {sec} : {c}' for c in await ev(COUPES)]
        await ev("Backstage.close()"); await pg.wait_for_timeout(150)
        for t in ['accueil', 'insertion', 'creation', 'miseenpage', 'references', 'publipostage', 'revision', 'affichage', 'aide']:
            await ev(f"Ribbon.select('{t}')"); await pg.wait_for_timeout(80)
            coupes += [f'onglet {t} : {c}' for c in await ev(COUPES)]
            q = f".rpanel[data-panel={t}] .rbtn.big[data-cmd], .rpanel[data-panel={t}] .split .arrow, .rpanel[data-panel={t}] .rbtn:has(.caret)"
            for i in range(await ev(f"document.querySelectorAll('{q}').length")):
                await ev(f"Menus.close(); document.querySelectorAll('{q}')[{i}].click()"); await pg.wait_for_timeout(60)
                if await ev("!!Menus.el"):
                    coupes += [f'menu {await ev("Menus.el.dataset.name")} : {c}' for c in await ev(COUPES)]
                await ev(CLOSE_DLG)
            await ev("Menus.close()")
        for d in ['Dialogs.font()', 'Dialogs.paragraph()', 'Dialogs.pageSetup()', 'Dialogs.table()', 'Dialogs.link()', 'Dialogs.replace()',
                  'Dialogs.date()', 'Dialogs.bookmark()', 'App.pageNumber()', 'Watermark.set()', 'Captions.insert()', 'Track.setAuthor()', 'App.backupDialog()']:
            await ev(f"void ({d})"); await pg.wait_for_timeout(150)
            coupes += [f'fenêtre {d} : {c}' for c in await ev(COUPES)]
            await ev(CLOSE_DLG)
        for c in coupes[:8]: print('     coupé :', c)
        check(not coupes, f'« très grande » sur 1366×768 : aucune fenêtre coupée ({len(coupes)} problème(s))')
        await ev("Prefs.set('taille', 'normale')")
        check(await ev("getComputedStyle(document.documentElement).zoom") in ('1', 'normal'), 'retour à la taille normale')

        print('— V8-07 Langue de l’OCR et du correcteur')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(150)
        await pg.click('.pref-opt[data-pref="en"]'); await pg.wait_for_timeout(150)
        check(await ev("Ed.editor.lang") == 'en-GB', 'correcteur en anglais')
        check(await ev("Prefs.ocr()") == 'eng', 'OCR en anglais')
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await ev("Ed.editor.lang") == 'en-GB' and await ev("Prefs.get('langue')") == 'en', 'langue mémorisée après rechargement')
        data = base64.b64encode(open(PDF, 'rb').read()).decode()
        await ev("async d => { const b = Uint8Array.from(atob(d), c => c.charCodeAt(0)); await App.openFile(new File([b], 'f.pdf'), null, null, { pdfMode: 'edit' }); }", data)
        await pg.wait_for_timeout(1500)
        await ev("()=>{PdfEd.run('po.ocr')}"); await pg.wait_for_timeout(600)
        langue_ocr = await ev("(() => { const s = [...document.querySelectorAll('.dlg select')].find(x => [...x.options].some(o => o.value === 'fra+eng')); return s ? s.value : null; })()")
        check(langue_ocr == 'eng', f'outil OCR : langue proposée = préférence ({langue_ocr})')
        await ev(CLOSE_DLG)
        # en « très grande », un clic au centre d'une page PDF vise bien le centre de la page (annotations bien placées)
        await ev("Prefs.set('taille', 'tres-grande')"); await pg.wait_for_timeout(300)
        pt = await ev("(() => { const p = PdfEd.state.pages[0], r = p.el.getBoundingClientRect(), q = PdfEd.clientToPage(p, r.left + r.width / 2, r.top + r.height / 2); return [q.x / p.w, q.y / p.h]; })()")
        check(abs(pt[0] - .5) < .02 and abs(pt[1] - .5) < .02, f'« très grande » : clic au centre d’une page PDF = centre de la page ({pt[0]:.3f}, {pt[1]:.3f})')
        tip = await ev("(() => { const b = document.querySelector('.pe-rb, .pe-tb'); Tips.show ? Tips.show(b) : null; const t = document.getElementById('plTip'); if (!t || !t.offsetWidth) return null; const a = b.getBoundingClientRect(), r = t.getBoundingClientRect(); return [a.left, a.right, a.bottom, r.left, r.right, r.top]; })()")
        check(tip is None or (tip[3] < tip[1] and tip[4] > tip[0] and 0 <= tip[5] - tip[2] < 30), f'« très grande » : infobulle placée sous son bouton ({tip})')
        await ev("Prefs.set('taille', 'normale')"); await pg.wait_for_timeout(200)
        await ev("Prefs.set('langue', 'fr')")
        check(await ev("Ed.editor.lang") == 'fr-BE' and await ev("Prefs.ocr()") == 'fra', 'retour au français')

        print('— V8-06 Format et dossier d’enregistrement')
        # fenêtre « Enregistrer sous » du navigateur simulée : on note chaque fichier écrit (nom, taille, signature)
        PICKER = """() => { window._ecrits = []; window.showSaveFilePicker = async o => ({ name: o.suggestedName, createWritable: async () => {
            let b; return { write: async x => { b = x; }, close: async () => { const u = new Uint8Array(await b.arrayBuffer());
              window._ecrits.push({ nom: o.suggestedName, sig: String.fromCharCode(...u.slice(0, 4)), n: u.length }); } }; } }); }"""
        async def enregistre(prep):
            await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
            await ev(PICKER); await ev(prep)
            await ev("App.newDoc('blank', true)"); await pg.wait_for_timeout(200)
            await ev("Ed.editor.innerHTML = '<p>Lettre à la mutuelle</p>'; Ed.onChange(); document.getElementById('docTitle').value = 'Lettre'")
            await ev("App.save()"); await pg.wait_for_timeout(2500)
            return await ev("window._ecrits")
        e = await enregistre("Prefs.set('format', 'docx')")
        check([x['nom'] for x in e] == ['Lettre.docx'] and e[0]['sig'] == 'PK\x03\x04', f'par défaut : Word ({[x["nom"] for x in e]})')
        e = await enregistre("Prefs.set('format', 'pdf')")
        check([x['nom'] for x in e] == ['Lettre.pdf'] and e[0]['sig'] == '%PDF', f'« PDF » : nouveau document enregistré en PDF ({[x["nom"] for x in e]})')
        e = await enregistre("Prefs.set('format', 'docx+pdf')")
        check([x['nom'] for x in e] == ['Lettre.docx', 'Lettre.pdf'] and e[0]['sig'] == 'PK\x03\x04' and e[1]['sig'] == '%PDF', f'« Word et PDF » : les deux fichiers ({[x["nom"] for x in e]})')
        await ev("window._ecrits = []; Ed.editor.innerHTML += '<p>Suite</p>'; Ed.onChange(); App.save()"); await pg.wait_for_timeout(2500)
        e = await ev("window._ecrits")
        check([x['nom'] for x in e] == ['Lettre.docx', 'Lettre.pdf'], f'Ctrl+S suivant : Word et PDF mis à jour sans redemander ({[x["nom"] for x in e]})')
        # un fichier ouvert garde son format : la préférence ne vaut que pour un nouveau document
        await ev("window._ecrits = []; App.nouveau = false; App.fileHandle = null; App.format = 'odt'; App.avecPdf = false; App.save()"); await pg.wait_for_timeout(2500)
        e = await ev("window._ecrits")
        check([x['nom'][-4:] for x in e] == ['.odt'], f'document ouvert (.odt) : format d’origine gardé ({[x["nom"] for x in e]})')
        # application de bureau simulée : dossier proposé et PDF écrit à côté du document
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        await ev("""() => { window._appels = []; window.plumeDesktop = {
            saveDialog: async (name, ext, label, o) => { _appels.push(['dialogue', name, o.dossier, o.compagnon]); return '/home/x/Bureau/' + name; },
            writeFile: async (p, d) => { _appels.push(['ecrit', p, new Uint8Array(d).length > 100]); return true; } }; }""")
        await ev("Prefs.set('format', 'docx+pdf'); Prefs.set('dossier', 'bureau')")
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(150)
        check(await ev("document.querySelectorAll('.pref-choix[aria-label^=\"Dossier\"] .pref-opt').length") == 3, 'bureau : choix du dossier (Documents, Bureau, dernier utilisé)')
        gaps = await ev("Tips.audit(document.querySelector('#backstage')).map(x => x.html)")
        check(not gaps, f'réglages d’enregistrement : chacun a une aide ({len(gaps)} manquante(s))')
        await ev("Backstage.close(); App.newDoc('blank', true)"); await pg.wait_for_timeout(200)
        await ev("Ed.editor.innerHTML = '<p>Devis</p>'; Ed.onChange(); document.getElementById('docTitle').value = 'Devis'; App.save()"); await pg.wait_for_timeout(2500)
        a = await ev("window._appels")
        check(a[:1] == [['dialogue', 'Devis.docx', 'bureau', 'pdf']], f'bureau : fenêtre ouverte sur le Bureau, PDF annoncé ({a[:1]})')
        check([x[1] for x in a if x[0] == 'ecrit'] == ['/home/x/Bureau/Devis.docx', '/home/x/Bureau/Devis.pdf'], f'bureau : Devis.docx et Devis.pdf côte à côte ({[x[1] for x in a if x[0] == "ecrit"]})')
        await ev("Prefs.set('format', 'docx'); Prefs.set('dossier', 'documents')")

        print('— V8-08 Ordinateur partagé')
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        await ev("localStorage.setItem('plume-memoire', 'on'); localStorage.setItem('plume-user', 'Jeanne'); Prefs.set('effacerEnQuittant', false)")
        await ev("Ed.editor.innerHTML = '<p>Courrier confidentiel</p>'; Ed.onChange(); App.flushAutosave(true)"); await pg.wait_for_timeout(600)
        avant = await ev("Store.listDocs().then(l => l.length)")
        check(avant >= 1, f'copie de secours gardée ({avant} document(s))')
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(150)
        await pg.click('#prefEffacer'); await pg.wait_for_timeout(150)
        check(await ev("Prefs.get('effacerEnQuittant')") is True, 'option « effacer mes traces en quittant » cochée')
        await ev("Prefs.enQuittant()"); await pg.wait_for_timeout(300)
        check(await ev("Store.listDocs().then(l => l.length)") == 0, 'en quittant : documents récents et copies effacés')
        check(await ev("localStorage.getItem('plume-user')") is None, 'en quittant : nom d’auteur effacé')
        # fenêtre fermée sans « Quitter » : les traces de la session précédente sont effacées au démarrage suivant
        await ev("Ed.editor.innerHTML = '<p>Autre</p>'; Ed.onChange(); App.flushAutosave(true)"); await pg.wait_for_timeout(500)
        check(await ev("Store.listDocs().then(l => l.length)") >= 1, 'nouvelle copie pendant la session')
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1500)
        check(await ev("Store.listDocs().then(l => l.length)") == 0, 'au démarrage suivant : traces effacées')
        await ev("Prefs.set('effacerEnQuittant', false); localStorage.removeItem('plume-memoire')")
        await ev("Backstage.open('prefs')"); await pg.wait_for_timeout(150)
        await ev("localStorage.setItem('plume-user', 'Paul')")
        await pg.click('#prefEffacerMaintenant'); await pg.wait_for_timeout(300)
        check(await ev("localStorage.getItem('plume-user')") is None, '« Effacer maintenant »')

        check(not errs, f'aucune erreur de page {errs[:3]}')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
