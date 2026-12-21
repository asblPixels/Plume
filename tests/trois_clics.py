"""V8-22 / CDC-P01 : trois clics au plus pour chaque tâche courante, depuis l'accueil (menu Fichier).

Les clics sont comptés par la page elle-même (clics réels sur un bouton ou un lien de Plume). Le choix
du fichier dans la fenêtre du système (ouvrir / enregistrer) n'est pas un clic dans Plume : il est simulé
et compté à part. Écrire au clavier, dessiner la signature ou remplir une case ne sont pas des clics.

Tâches : écrire et enregistrer un courrier, remplir et signer un PDF, scanner une feuille,
convertir Word → PDF et PDF → Word, réduire un PDF pour l'e-mail.

Usage : python3 tests/trois_clics.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ICI = os.path.dirname(os.path.abspath(__file__))
FORMULAIRE = os.path.join(ICI, 'fixtures', 'pdf', 'formulaire.pdf')
WORD = os.path.join(ICI, 'fixtures', 'corpus', 'word', 'styles.docx')
MAX_CLICS = 3
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

INIT = """Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1');
localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');
window.__clics = []; window.__systeme = []; window.__ecrits = []; window.__fichier = null;
document.addEventListener('click', e => { const c = e.isTrusted && e.target.closest && e.target.closest('button, a, [role=button], [role=tab], .mdl-card');
  if (c) window.__clics.push((c.innerText || c.title || c.getAttribute('aria-label') || c.className).trim().replace(/\\s+/g, ' ').slice(0, 40)); }, true);
const ecrivain = name => { const parts = []; return { write: async d => { parts.push(d && d.data !== undefined ? d.data : d); }, seek: async () => {}, truncate: async () => {},
  close: async () => { window.__ecrits.push({ name, size: new Blob(parts).size }); } }; };
const poignee = (name, file) => ({ name, kind: 'file', getFile: async () => file || new File([], name), createWritable: async () => ecrivain(name),
  queryPermission: async () => 'granted', requestPermission: async () => 'granted', isSameEntry: async () => false });
window.showOpenFilePicker = async () => { const f = window.__fichier; window.__systeme.push('ouvrir ' + f.name);
  const b = Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)); return [poignee(f.name, new File([b], f.name, { type: f.type }))]; };
window.showSaveFilePicker = async o => { window.__systeme.push('enregistrer ' + o.suggestedName); return poignee(o.suggestedName); };
"""

# caméra simulée (comme tests/scan_express.py) : une feuille blanche sur une table sombre
CAMERA = """()=>{
  const c=document.createElement('canvas');c.width=960;c.height=720;const x=c.getContext('2d');
  const paint=()=>{x.fillStyle='#3a3530';x.fillRect(0,0,960,720);x.fillStyle='#fafafa';x.beginPath();x.moveTo(250,90);x.lineTo(700,110);x.lineTo(720,650);x.lineTo(230,630);x.closePath();x.fill();
    x.fillStyle='#222';for(let i=0;i<14;i++)x.fillRect(290,160+i*30,320+(i%3)*30,8);requestAnimationFrame(paint);};paint();
  navigator.mediaDevices.getUserMedia=async()=>{const s=c.captureStream(15),t=s.getVideoTracks()[0];t.getCapabilities=()=>({torch:true});t.applyConstraints=async()=>{};return s;};
}"""

def fichier(path, typ):
    return {'name': os.path.basename(path), 'b64': base64.b64encode(open(path, 'rb').read()).decode(), 'type': typ}

async def main():
    resultats = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)

        async def page():
            ctx = await b.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True, bypass_csp=True)
            await ctx.add_init_script(INIT)
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
            await pg.evaluate("Backstage.open('home')"); await pg.wait_for_timeout(400)
            await pg.evaluate("window.__clics = []; window.__systeme = []; window.__ecrits = []")
            return ctx, pg, errs

        async def bilan(pg, tache, errs, reussi):
            clics = await pg.evaluate("window.__clics"); sys_ = await pg.evaluate("window.__systeme")
            resultats.append((tache, len(clics)))
            check(reussi, f'{tache} : tâche menée à bout')
            check(len(clics) <= MAX_CLICS, f'{tache} : {len(clics)} clic(s) {clics}' + (f' + fenêtre du système : {sys_}' if sys_ else ''))
            check(not errs, f'{tache} : aucune erreur JavaScript {errs[:2]}')

        print('— Écrire et enregistrer un courrier')
        ctx, pg, errs = await page()
        await pg.click('#backstage [data-act=write-letter]'); await pg.wait_for_timeout(400)
        await pg.click('.mdl-card[data-modele]'); await pg.wait_for_timeout(400)
        champs = await pg.query_selector_all('.mdl-form input, .mdl-form textarea')
        for i, c in enumerate(champs[:3]): await c.fill(['Marie Dupont', 'Rue de la Station 12, 7300 Boussu', 'Bonjour'][i])
        await pg.click('.dlg-f .btn:has-text("Créer et enregistrer")')
        await pg.wait_for_function("window.__ecrits.length > 0", timeout=20000)
        e = await pg.evaluate("window.__ecrits[0]")
        await bilan(pg, 'Courrier', errs, e['size'] > 2000 and e['name'].endswith('.docx') and 'Dupont' in await pg.evaluate("Ed.editor.innerText"))
        await ctx.close()

        print('— Remplir et signer un PDF')
        ctx, pg, errs = await page()
        await pg.evaluate("f => window.__fichier = f", fichier(FORMULAIRE, 'application/pdf'))
        await pg.click('#backstage .qf-puce[data-qf=signer]')
        await pg.wait_for_selector('.pe-sigcv', timeout=20000); await pg.wait_for_timeout(300)
        bx = await pg.locator('.pe-sigcv').bounding_box()
        await pg.mouse.move(bx['x'] + 30, bx['y'] + 60); await pg.mouse.down()
        for k in range(1, 12): await pg.mouse.move(bx['x'] + 30 + k * 25, bx['y'] + 60 + (k % 3) * 15)
        await pg.mouse.up()
        await pg.evaluate("window.__clics = window.__clics.filter(c => !/pe-sigcv/.test(c))")
        await pg.click('.dlg-f .btn:has-text("Placer sur la page")'); await pg.wait_for_timeout(500)
        await pg.wait_for_selector('.pf-w input', timeout=10000)
        await pg.fill('.pf-w input[type=text], .pf-w input:not([type])', 'Dupont')
        signe = await pg.evaluate("PdfEd.annots.all().filter(a => a.sig).length") == 1
        await pg.click('#pdfEd [data-pe=save]')
        await pg.wait_for_function("window.__ecrits.length > 0", timeout=20000)
        e = await pg.evaluate("window.__ecrits[0]")
        await bilan(pg, 'Remplir et signer', errs, signe and e['name'] == 'formulaire.pdf' and e['size'] > 1000)
        await ctx.close()

        print('— Scanner une feuille')
        ctx, pg, errs = await page()
        await pg.evaluate(CAMERA)
        await pg.click('#backstage [data-act=scan-document]'); await pg.wait_for_timeout(400)
        dlg = pg.locator('.scanner-dialog')
        await dlg.get_by_role('button', name='Scan express').click()
        await pg.wait_for_function("/page\\(s\\) prête/.test(document.querySelector('.scanner-dialog [role=status]').textContent)", timeout=30000)
        async with pg.expect_download() as d:
            await dlg.get_by_role('button', name='Terminer et enregistrer le PDF').click()
        f = await d.value
        await bilan(pg, 'Scanner une feuille', errs, f.suggested_filename.endswith('.pdf'))
        await ctx.close()

        print('— Convertir Word → PDF')
        ctx, pg, errs = await page()
        await pg.evaluate("f => window.__fichier = f", fichier(WORD, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
        await pg.click('#backstage .qf-puce[data-qf=versPdf]')
        await pg.wait_for_function("window.__ecrits.length > 0", timeout=30000)
        e = await pg.evaluate("window.__ecrits[0]")
        await bilan(pg, 'Word → PDF', errs, e['name'] == 'styles.pdf' and e['size'] > 1000 and await pg.evaluate("window.__systeme[0]") == 'ouvrir styles.docx')
        await ctx.close()

        print('— Convertir PDF → Word')
        ctx, pg, errs = await page()
        await pg.evaluate("f => window.__fichier = f", fichier(FORMULAIRE, 'application/pdf'))
        await pg.click('#backstage .qf-puce[data-qf=versWord]')
        await pg.wait_for_function("window.__ecrits.length > 0", timeout=30000)
        e = await pg.evaluate("window.__ecrits[0]")
        await bilan(pg, 'PDF → Word', errs, e['name'].endswith('.docx') and e['size'] > 1000)
        await ctx.close()

        print('— Réduire un PDF pour l’e-mail')
        ctx, pg, errs = await page()
        await pg.evaluate("f => window.__fichier = f", fichier(FORMULAIRE, 'application/pdf'))
        await pg.click('#backstage .qf-puce[data-qf=reduire]')
        await pg.wait_for_selector('.dlg-f .btn:has-text("Optimiser")', timeout=20000)
        await pg.click('.dlg-f .btn:has-text("Optimiser")')
        # la version allégée est une copie « nom-email.pdf » : l'original n'est jamais remplacé
        await pg.wait_for_selector('.dlg-f .btn:has-text("Enregistrer la copie allégée")', timeout=30000)
        await pg.click('.dlg-f .btn:has-text("Enregistrer la copie allégée")')
        await pg.wait_for_function("window.__ecrits.length > 0", timeout=20000)
        e = await pg.evaluate("window.__ecrits[0]")
        await bilan(pg, 'Réduire pour l’e-mail', errs, e['name'].endswith('-email.pdf') and e['size'] > 500)
        await ctx.close()

        print('— Dicter sous Windows (pont simulé)')
        ctx, pg, errs = await page()
        await pg.evaluate("""() => {
            window.__dictationCalls = 0;
            window.plumeDesktop = { platform: 'win32', dictationSystem: async () => { window.__dictationCalls++; return true; } };
            Backstage.close();
            window.__clics = [];
        }""")
        await pg.locator('[data-cmd="dictate"]:visible').first.click()
        await pg.wait_for_function("window.__dictationCalls === 1")
        await bilan(pg, 'Dictée Windows (pont simulé)', errs, True)
        await ctx.close()

        print('— Dictée locale Windows dans le document')
        ctx, pg, errs = await page()
        await pg.evaluate("""() => {
            Backstage.close();
            window.__stops = 0;
            window.plumeDesktop = { platform: 'win32', speech: {
                listen: cb => { window.__speech = cb; return () => { window.__detached = true; }; },
                start: async () => true,
                stop: async () => { window.__stops++; }
            }};
            Ed.focus();
            window.__clics = [];
        }""")
        await pg.locator('[data-cmd="dictate"]:visible').first.click()
        result = await pg.evaluate("""() => {
            window.__speech({kind:'ready', value:'fr-FR'});
            window.__speech({kind:'text', value:'École à Liège'});
            window.__speech({kind:'text', value:'virgule'});
            window.__speech({kind:'text', value:'bonjour'});
            const inserted = Ed.editor.textContent.includes('École à Liège, bonjour');
            Dictation.toggle();
            window.__speech({kind:'text', value:'RETARD'});
            return inserted && window.__stops === 1 && window.__detached &&
              !Ed.editor.textContent.includes('RETARD') && !document.body.classList.contains('dictating');
        }""")
        await bilan(pg, 'Dictée locale Windows (micro simulé)', errs, result)
        await ctx.close()

        await b.close()
    print('\nNombre de clics par tâche : ' + ', '.join(f'{t} {n}' for t, n in resultats))
    print(f'{ok} ok, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
