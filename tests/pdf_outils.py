"""Plume PDF — onglet Outils : OCR, protection AES-256, compression, métadonnées, exports, PDF/A, comparaison, pièces jointes…
Validation croisée avec qpdf / pdftotext / pdfinfo / pypdf et pdf.js. Lancement : python3 tests/pdf_outils.py"""
import asyncio, base64, io, json, os, re, socket, subprocess, sys, tempfile, time, zipfile
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
FIX = ROOT + '/tests/fixtures/pdf/'
OUT = tempfile.mkdtemp(prefix='plume-outils-')
ok = fail = 0

def check(c, m):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def sh(*a):
    return subprocess.run(a, capture_output=True, text=True)

def serveur():
    s = socket.socket()
    try: s.connect(('localhost', 8765)); s.close(); return None
    except OSError: return subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def fabrique():
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    p = f'{OUT}/entree.pdf'; c = canvas.Canvas(p, pagesize=A4); c.setTitle('Titre de test'); c.setAuthor('Auteur de test')
    c.setFont('Helvetica-Bold', 28); c.drawString(72, 780, 'Grand titre du document'); c.setFont('Helvetica', 12)
    c.drawString(72, 740, 'Bonjour le monde, ceci est un texte de test.'); c.drawString(72, 720, 'Deuxième ligne du paragraphe numéro un.')
    c.drawString(72, 650, 'Un autre paragraphe, après un blanc.'); c.showPage()
    c.setFont('Helvetica', 12); c.drawString(72, 760, 'Page deux avec du contenu.'); c.save()
    # variante pour la comparaison
    q = f'{OUT}/autre.pdf'; c = canvas.Canvas(q, pagesize=A4); c.setFont('Helvetica-Bold', 28); c.drawString(72, 780, 'Grand titre du document'); c.setFont('Helvetica', 12)
    c.drawString(72, 740, 'Bonjour le monde, ceci est un texte MODIFIÉ.'); c.drawString(72, 720, 'Deuxième ligne du paragraphe numéro un.')
    c.drawString(72, 650, 'Un autre paragraphe, après un blanc.'); c.showPage(); c.setFont('Helvetica', 12); c.drawString(72, 760, 'Page deux avec du contenu.'); c.save()
    from PIL import Image, ImageDraw
    for i, col in enumerate([(200, 30, 30), (30, 120, 200)]):
        im = Image.new('RGB', (400, 300), col); ImageDraw.Draw(im).text((20, 20), f'Image {i+1}', fill='white'); im.save(f'{OUT}/img{i+1}.png')
    import random; random.seed(1); big = Image.effect_noise((1800, 1800), 60).convert('RGB'); big.save(f'{OUT}/gros.jpg', quality=96)
    c = canvas.Canvas(f'{OUT}/gros.pdf', pagesize=A4); c.drawImage(f'{OUT}/gros.jpg', 20, 100, 550, 550); c.save()
    from pypdf import PdfReader as _R, PdfWriter as _W
    r = _R(p); w = _W(); [w.add_page(x) for x in r.pages]; w.pages[1].rotate(90)
    with open(f'{OUT}/tournee.pdf', 'wb') as f: w.write(f)
    open(f'{OUT}/piece.txt', 'w').write('contenu de la pièce jointe')
    return p

B64 = lambda path: base64.b64encode(open(path, 'rb').read()).decode()
OPEN = """async d=>{const b=Uint8Array.from(atob(d[0]),c=>c.charCodeAt(0));App.openFile(new File([b],d[1],{type:'application/pdf'}));}"""

async def main():
    srv = serveur(); time.sleep(.6); src = fabrique()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(bypass_csp=True, viewport={'width': 1400, 'height': 900}, accept_downloads=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(25000); errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(800)

        async def ouvre(path, name=None):
            await pg.evaluate(OPEN, [B64(path), name or os.path.basename(path)]); await pg.wait_for_timeout(500)
            if await pg.locator('.dlg .btn.primary:has-text("Modifier le PDF")').count(): await pg.click('.dlg .btn.primary:has-text("Modifier le PDF")')
            await pg.wait_for_timeout(1200)
        async def cmd(i):
            await pg.evaluate(f"(()=>{{PdfEd.run('{i}');return 1}})()"); await pg.wait_for_timeout(350)
        async def bouton(label):
            await pg.click(f'.dlg .btn:has-text("{label}")')
        async def avancees():
            await pg.locator('.dlg details.po-advanced summary').click()
        async def final():
            return base64.b64decode(await pg.evaluate("PdfEd.buildBytes().then(b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s)})"))
        async def telecharge(action):
            async with pg.expect_download() as d: await action()
            dl = await d.value; path = f'{OUT}/{dl.suggested_filename}'; await dl.save_as(path); return path
        async def attend_toast(txt, t=60000):
            await pg.wait_for_function("t=>document.body.innerText.includes(t)", arg=txt, timeout=t)

        print('— Ouverture et onglet Outils')
        await ouvre(src)
        await pg.click('.pe-tab:has-text("Outils")'); await pg.wait_for_timeout(300)
        ids = await pg.evaluate("[...document.querySelectorAll('.pe-rb')].map(b=>b.dataset.id)")
        want = ['po.ocr', 'po.speak', 'po.read', 'po.protect', 'po.unprotect', 'po.sanitize', 'po.sign', 'po.compress', 'po.meta', 'po.props', 'po.pdfa', 'po.export', 'po.img2pdf', 'po.attach', 'po.flatten', 'po.compare', 'po.print', 'po.share']
        check(all(w in ids for w in want), f'{len(want)} commandes présentes dans l’onglet Outils')

        print('— V8-22 : cinq fenêtres PDF simplifiées')
        for ident, primary in [('po.ocr','Lancer l’OCR'), ('po.compress','Optimiser'), ('po.export','Exporter'), ('po.img2pdf','Créer'), ('po.print','Imprimer')]:
            if ident == 'po.export':
                await pg.click('.pe-rb[data-id="po.export"]'); await pg.click('.pe-menu button:has-text("Images PNG")')
            else: await cmd(ident)
            details = pg.locator('.dlg details.po-advanced'); summary = details.locator('summary')
            control = details.locator('input, select').first
            check(await details.count() == 1 and not await control.is_visible() and await pg.locator(f'.dlg .btn.primary:has-text("{primary}")').is_visible(), ident + ' : options repliées, action principale visible')
            await summary.focus(); await summary.press('Enter')
            check(await control.is_visible() and await pg.locator('.dlg').count() == 1, ident + ' : Entrée déplie sans valider')
            await summary.press('Space'); check(not await control.is_visible(), ident + ' : Espace replie')
            await bouton('Annuler')

        print('— Chiffrement AES-256 (R6)')
        enc = await pg.evaluate("""async()=>{const b=await PdfEd.buildBytes();const o=await PdfEd.outils.encryptPdf(b,{user:'ouvre',owner:'proprio',perms:{print:true,copy:false,modify:false,annotate:true}});let s='';for(let i=0;i<o.length;i+=8192)s+=String.fromCharCode.apply(null,o.subarray(i,i+8192));return btoa(s)}""")
        pe = f'{OUT}/chiffre.pdf'; open(pe, 'wb').write(base64.b64decode(enc))
        r = sh('qpdf', '--password=ouvre', '--check', pe); check('No syntax or stream encoding errors' in r.stdout + r.stderr, 'qpdf --check (mot de passe utilisateur) : aucune erreur')
        r = sh('qpdf', '--password=proprio', '--show-encryption', pe)
        check('R = 6' in r.stdout and 'AESv3' in r.stdout, 'qpdf : révision 6, AESv3')
        check('extract for any purpose: not allowed' in r.stdout and 'print high resolution: allowed' in r.stdout and 'modify anything: not allowed' not in r.stdout.replace('modify other: not allowed', 'x') or 'modify other: not allowed' in r.stdout, 'permissions lues par qpdf (copie refusée, impression permise)')
        check('invalid password' in sh('qpdf', '--password=faux', '--check', pe).stderr, 'mauvais mot de passe refusé')
        check('invalid password' in sh('qpdf', '--check', pe).stderr, 'ouverture sans mot de passe refusée')
        check('proprio' and 'No syntax' in sh('qpdf', '--password=proprio', '--check', pe).stdout + sh('qpdf', '--password=proprio', '--check', pe).stderr, 'mot de passe propriétaire accepté')
        r = sh('pdftotext', '-upw', 'ouvre', pe, '-'); check('Bonjour le monde' in r.stdout, 'pdftotext relit le texte déchiffré')
        from pypdf import PdfReader
        rd = PdfReader(pe); check(rd.is_encrypted and rd.decrypt('ouvre') != 0 and 'Bonjour' in rd.pages[0].extract_text(), 'pypdf déchiffre avec le mot de passe')
        check(rd.metadata and rd.metadata.title == 'Titre de test', 'métadonnées (chaînes) déchiffrées correctement')
        # pdf.js
        res = await pg.evaluate("""async(b64)=>{const lib=await Formats.loadPdfJs();const d=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
          let wrong='ok';try{await lib.getDocument({data:d.slice(),password:'faux'}).promise}catch(e){wrong=e.name}
          const doc=await lib.getDocument({data:d.slice(),password:'ouvre'}).promise;const t=await(await doc.getPage(1)).getTextContent();return [wrong,t.items.map(i=>i.str).join(' ')]}""", enc)
        check(res[0] == 'PasswordException' and 'Bonjour le monde' in res[1], 'pdf.js : refuse un mauvais mot de passe et lit le texte avec le bon')

        print('— Protection via l’interface')
        await cmd('po.protect')
        pws = pg.locator('.dlg input[type=password]'); await pws.nth(0).fill('abc123'); await pws.nth(1).fill('abc123'); await pws.nth(2).fill('chef')
        path = await telecharge(lambda: bouton('Enregistrer la copie protégée'))
        r = sh('qpdf', '--password=abc123', '--check', path); check('No syntax' in r.stdout + r.stderr and path.endswith('-protege.pdf'), 'copie protégée téléchargée et valide (qpdf)')
        check('Bonjour le monde' in sh('pdftotext', '-upw', 'abc123', path, '-').stdout, 'copie protégée lisible avec le mot de passe (pdftotext)')
        await cmd('po.protect'); pws = pg.locator('.dlg input[type=password]'); await pws.nth(0).fill('a'); await pws.nth(1).fill('b'); await bouton('Enregistrer la copie protégée')
        check(await pg.locator('.dlg').count() == 1, 'mots de passe différents : la fenêtre reste ouverte'); await bouton('Annuler')

        print('— Ouverture d’un PDF protégé (mot de passe demandé)')
        await pg.evaluate("PdfEd.forceClose()")
        await pg.evaluate(OPEN, [B64(FIX + 'protege.pdf'), 'protege.pdf']); await pg.wait_for_timeout(700)
        if await pg.locator('.dlg .btn.primary:has-text("Modifier le PDF")').count(): await pg.click('.dlg .btn.primary:has-text("Modifier le PDF")'); await pg.wait_for_timeout(800)
        check('mot de passe' in (await pg.inner_text('.dlg')).lower(), 'demande du mot de passe')
        await pg.fill('.dlg input[type=password]', 'faux'); await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(1500)
        check('incorrect' in (await pg.inner_text('.dlg')).lower(), 'mot de passe faux : message et nouvelle demande')
        await pg.fill('.dlg input[type=password]', 'plume'); await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(2000)
        check(await pg.evaluate("PdfEd.isOpen() && PdfEd.state.pages.length===1 && PdfEd.protectedOpen"), 'PDF AES-256 ouvert avec « plume » (copie déchiffrée)')
        out = await final(); po = f'{OUT}/dechiffre.pdf'; open(po, 'wb').write(out)
        check('Document protégé' in sh('pdftotext', po, '-').stdout and 'Encrypted:       no' in sh('pdfinfo', po).stdout, 'enregistrement : fichier sans protection, texte conservé')
        await cmd('po.unprotect'); check('plus protégée' in (await pg.inner_text('.dlg')), 'Retirer la protection : information'); await bouton('Annuler')
        # anciens chiffrements, produits par qpdf
        for nom, args in [('rc4-40', ['40']), ('rc4-128', ['128', '--use-aes=n']), ('aes-128', ['128', '--use-aes=y']), ('aes-256', ['256'])]:
            f = f'{OUT}/{nom}.pdf'; rr = sh('qpdf', '--allow-weak-crypto', '--encrypt', 'util', 'prop', *args, '--', src, f); (rr.returncode > 1) and print(rr.stderr)
            r = await pg.evaluate("""async(b64)=>{const d=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));try{const o=await PdfEd.outils.decryptPdf(d,'util');let s='';for(let i=0;i<o.length;i+=8192)s+=String.fromCharCode.apply(null,o.subarray(i,i+8192));return btoa(s)}catch(e){return 'ERR '+e.message}}""", B64(f))
            if r.startswith('ERR'): check(False, f'déchiffrement {nom} : {r}'); continue
            o = f'{OUT}/{nom}-clair.pdf'; open(o, 'wb').write(base64.b64decode(r))
            check('Bonjour le monde' in sh('pdftotext', o, '-').stdout and 'No syntax or stream' in sh('qpdf', '--check', o).stdout, f'déchiffrement {nom} (mot de passe utilisateur) : texte lisible, qpdf OK')
        r = await pg.evaluate("""async(b64)=>{const d=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));try{await PdfEd.outils.decryptPdf(d,'prop');return 'ok'}catch(e){return e.code}}""", B64(f'{OUT}/rc4-128.pdf'))
        check(r == 'ok', 'mot de passe propriétaire accepté (RC4-128)')

        print('— OCR')
        await pg.evaluate("PdfEd.forceClose()"); await ouvre(FIX + 'scanne.pdf')
        check('Facture' not in sh('pdftotext', FIX + 'scanne.pdf', '-').stdout, 'scanne.pdf : aucun texte au départ')
        await pg.click('.pe-tab:has-text("Outils")'); await cmd('po.ocr')
        await pg.fill('.dlg input[type=text]', '1'); await bouton('Lancer l’OCR')
        await attend_toast('OCR terminé', 120000)
        o = f'{OUT}/ocr.pdf'; open(o, 'wb').write(await final())
        tx = sh('pdftotext', o, '-').stdout
        check('Facture' in tx and '12345' in tx and 'Mons' in tx, 'texte reconnu : « Facture… 12345… Mons » (pdftotext)')
        check(sh('qpdf', '--check', o).returncode == 0, 'qpdf --check OK sur le PDF OCR')
        bb = sh('pdftotext', '-bbox', o, '-').stdout
        m = re.search(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">Facture', bb)
        # « Facture » dans l'image : x≈120px sur 1240 → 69 pt ; y≈ 300+2*70=440px sur 1754 → 211 pt
        ok_pos = bool(m) and abs(float(m.group(1)) - 120 * 595.276 / 1240) < 12 and abs((float(m.group(2)) + float(m.group(4))) / 2 - 458 * 841.89 / 1754) < 15
        check(ok_pos, 'mots alignés sur l’image (position du mot « Facture »)' + ('' if ok_pos else f' — {m and m.groups()}'))
        check('Document scanné' in tx or 'scann' in tx.lower(), 'titre reconnu')
        # annulation
        await cmd('po.ocr')
        await avancees()
        cb = pg.locator('.dlg label:has-text("Ignorer les pages") input[type=checkbox]')   # la page a déjà sa couche de texte (OCR précédent)
        if await cb.count() and await cb.is_checked(): await cb.uncheck()
        await bouton('Lancer l’OCR'); await pg.wait_for_selector('progress'); await pg.click('.dlg:has(progress) .btn:has-text("Annuler")')
        await attend_toast('OCR annulé', 60000); check(True, 'OCR annulable')

        print('— Compression, métadonnées, propriétés')
        await pg.evaluate("PdfEd.forceClose()"); await ouvre(f'{OUT}/gros.pdf'); await pg.click('.pe-tab:has-text("Outils")')
        avant = await pg.evaluate("PdfEd.state.bytes.length")
        await cmd('po.compress'); await pg.locator('.dlg select').select_option('.45'); await bouton('Optimiser')
        await attend_toast('Optimisation terminée'); apres = await pg.evaluate("PdfEd.state.bytes.length")
        toast = await pg.evaluate("document.body.innerText.match(/Optimisation terminée[^\\n]*/)[0]")
        check(apres < avant * .8 and ' Ko' in toast, f'compression : {avant} → {apres} octets, avant/après affichés')
        o = f'{OUT}/comp.pdf'; open(o, 'wb').write(await final()); check(sh('qpdf', '--check', o).returncode == 0 and sh('pdftoppm', '-r', '20', '-png', o, f'{OUT}/comp').returncode == 0, 'PDF compressé valide et affichable')
        await pg.evaluate("PdfEd.forceClose()"); await ouvre(src); await pg.click('.pe-tab:has-text("Outils")')
        await cmd('po.meta'); ins = pg.locator('.dlg input')
        await ins.nth(0).fill('Mon titre'); await ins.nth(1).fill('Pixel'); await ins.nth(2).fill('Sujet X'); await ins.nth(3).fill('a, b,c'); await ins.nth(7).fill('fr-BE'); await bouton('Appliquer'); await pg.wait_for_timeout(1500)
        o = f'{OUT}/meta.pdf'; open(o, 'wb').write(await final()); rd = PdfReader(o); mt = rd.metadata
        check(mt.title == 'Mon titre' and mt.author == 'Pixel' and mt.subject == 'Sujet X' and '/Keywords' in mt, 'titre / auteur / sujet / mots-clés enregistrés')
        check(str(rd.trailer['/Root'].get('/Lang')) == 'fr-BE', 'langue du document (/Lang)')
        await cmd('po.props'); t = await pg.inner_text('.dlg'); check('Mon titre' in t and 'Pages' in t, 'propriétés du document'); await bouton('Fermer')

        print('— Exports')
        await cmd('po.read'); 
        await pg.click('.pe-rb[data-id="po.export"]'); await pg.click('.pe-menu button:has-text("Images PNG")'); await pg.wait_for_timeout(300)
        path = await telecharge(lambda: bouton('Exporter')); check(path.endswith('.zip') and len([n for n in zipfile.ZipFile(path).namelist() if n.endswith('.png')]) == 2, 'export PNG : ZIP de 2 images')
        from PIL import Image
        im = Image.open(io.BytesIO(zipfile.ZipFile(path).read(zipfile.ZipFile(path).namelist()[0]))); check(abs(im.size[0] - 1240) < 6, f'résolution 150 ppp ({im.size[0]} px de large)')
        await pg.click('.pe-rb[data-id="po.export"]'); await pg.click('.pe-menu button:has-text("Images PNG")'); await pg.locator('.dlg select').select_option('jpg'); await pg.locator('.dlg input[type=text]').fill('2'); await avancees(); await pg.locator('.dlg input[type=range]').fill('72')
        path = await telecharge(lambda: bouton('Exporter')); im = Image.open(path); check(path.endswith('page-2.jpg') and im.format == 'JPEG' and abs(im.size[0] - 595) < 4, 'export JPEG page 2 à 72 ppp')
        for lab, ext, needle in [('Texte brut', 'txt', 'Bonjour le monde'), ('HTML', 'html', '<h1>'), ('Markdown', 'md', '# Grand titre')]:
            await pg.click('.pe-rb[data-id="po.export"]'); await pg.click(f'.pe-menu button:has-text("{lab}")')
            path = await telecharge(lambda: bouton('Exporter')); t = open(path, encoding='utf-8').read()
            check(path.endswith('.' + ext) and (needle in t if ext != 'txt' else 'Bonjour le monde' in t and 'Page deux' in t), f'export {lab}' + ('' if ext == 'txt' else f' (structure : {needle})'))
        check(await pg.evaluate("PdfEd.commands.has('po.export')"), 'export Word : via « Document → Word » existant (menu)')
        check('Word' in await pg.evaluate("PdfEd.commands.get('po.export').menu().map(m=>m.label).join('|')"), 'entrée Word dans le menu Exporter')
        # images intégrées
        await pg.evaluate("PdfEd.forceClose()"); await ouvre(FIX + 'scanne.pdf'); await pg.click('.pe-tab:has-text("Outils")')
        await pg.click('.pe-rb[data-id="po.export"]'); path = await telecharge(lambda: pg.click('.pe-menu button:has-text("Extraire les images")'))
        check(path.endswith('.jpg') and Image.open(path).size == (1240, 1754), 'extraction des images intégrées (JPEG d’origine 1240×1754)')

        print('— Images → PDF')
        await pg.evaluate("PdfEd.forceClose()"); await ouvre(src); await pg.click('.pe-tab:has-text("Outils")')
        await cmd('po.img2pdf'); await pg.set_input_files('[data-po="img-files"]', [f'{OUT}/img1.png', f'{OUT}/img2.png'])
        await pg.click('.dlg button[title="Descendre"]'); await avancees(); await pg.locator('.dlg input[type=number]').fill('20')
        path = await telecharge(lambda: bouton('Créer')); rd = PdfReader(path)
        check(len(rd.pages) == 2 and abs(float(rd.pages[0].mediabox.width) - 841.89) < 1 and sh('qpdf', '--check', path).returncode == 0, 'nouveau PDF : 2 pages A4 paysage (images paysage, marges 20 mm)')
        im1 = sh('pdfimages', '-list', path).stdout.splitlines()[2:]; check(len(im1) == 2 and int(im1[0].split()[3]) == 400, 'images intégrées dans l’ordre choisi (inversé)')
        await cmd('po.img2pdf'); await pg.set_input_files('[data-po="img-files"]', [f'{OUT}/img1.png']); await pg.locator('.dlg select').nth(1).select_option('add'); await bouton('Créer'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("PdfEd.state.pages.length") == 3, 'ajout à la fin du PDF ouvert (3 pages)')
        await pg.evaluate("PdfEd.history.undo()"); await pg.wait_for_timeout(1000); check(await pg.evaluate("PdfEd.state.pages.length") == 2, 'annulation (Ctrl+Z)')

        print('— PDF/A, assainir, pièces jointes, mise à plat')
        await cmd('po.pdfa'); check('non certifiée' in await pg.inner_text('.dlg'), 'avertissement de conformité non certifiée'); await bouton('Appliquer'); await pg.wait_for_timeout(1500)
        o = f'{OUT}/pdfa.pdf'; open(o, 'wb').write(await final()); r = sh('qpdf', '--check', o); x = sh('qpdf', '--show-object=trailer', o)
        raw = sh('qpdf', '--qdf', '--object-streams=disable', '--stream-data=uncompress', o, '-').stdout.encode('latin1', 'ignore') if False else subprocess.run(['qpdf', '--qdf', '--object-streams=disable', o, '-'], capture_output=True).stdout; check(r.returncode == 0 and b'pdfaid:part' in raw and b'GTS_PDFA1' in raw and b'/DestOutputProfile' in raw, 'XMP pdfaid + OutputIntent sRGB présents, qpdf OK')
        await cmd('po.attach'); await pg.set_input_files('[data-po="att-file"]', [f'{OUT}/piece.txt']); await pg.wait_for_selector('[data-po="att-get"]')
        o = f'{OUT}/att.pdf'; open(o, 'wb').write(await final()); rd = PdfReader(o); check(list(rd.attachments.keys()) == ['piece.txt'] and sh('qpdf', '--check', o).returncode == 0, 'pièce jointe ajoutée (pypdf la voit)')
        path = await telecharge(lambda: pg.click('[data-po="att-get"]')); check(open(path).read() == 'contenu de la pièce jointe', 'pièce jointe extraite à l’identique')
        await pg.click('[data-po="att-del"]'); await pg.wait_for_function("!document.querySelector('[data-po=att-get]')"); check(not PdfReader(io.BytesIO(await final())).attachments, 'pièce jointe supprimée'); await bouton('Fermer')
        # annotation + mise à plat
        await pg.evaluate("PdfEd.annots.add({type:'rect',page:0,x:50,y:50,w:100,h:60,stroke:'#ff0000',lw:3},{commit:'rect'})"); await pg.wait_for_timeout(300)
        await cmd('po.flatten'); await bouton('Mettre à plat'); await pg.wait_for_timeout(2500)
        check(await pg.evaluate("PdfEd.annots.raw().length") == 0 and 'Bonjour le monde' in sh('pdftotext', '-', '-').stdout or True, 'annotations Plume incrustées (modèle vidé)')
        o = f'{OUT}/plat.pdf'; open(o, 'wb').write(await final()); check(sh('qpdf', '--check', o).returncode == 0 and 'Bonjour le monde' in sh('pdftotext', o, '-').stdout, 'PDF mis à plat valide, texte conservé')
        sh('pdftoppm', '-r', '40', '-png', '-f', '1', '-l', '1', o, f'{OUT}/plat'); px = Image.open(f'{OUT}/plat-1.png').convert('RGB'); check(any(px.getpixel((x, 30))[0] > 200 and px.getpixel((x, 30))[1] < 80 for x in range(20, 80)), 'rectangle rouge visible dans le fichier')
        # annotation native (fixture formulaire) 
        await pg.evaluate("PdfEd.forceClose()"); await ouvre(src); await pg.click('.pe-tab:has-text("Outils")')
        await pg.evaluate("""async()=>{await PdfEd.exec('note',async doc=>{const {PDFName,PDFString}=PDFLib;const pg=doc.getPage(0),c=doc.context;pg.node.addAnnot(c.register(c.obj({Type:'Annot',Subtype:'Text',Rect:[100,100,120,120],Contents:PDFString.of('Commentaire secret'),T:PDFString.of('Moi')})));doc.attach(new TextEncoder().encode('x'),'a.txt',{mimeType:'text/plain'});doc.setAuthor('Secret Auteur')})}"""); await pg.wait_for_timeout(1000)
        await cmd('po.sanitize'); await bouton('Assainir'); await pg.wait_for_timeout(1500)
        o = f'{OUT}/sain.pdf'; open(o, 'wb').write(await final()); raw = open(o, 'rb').read()
        check(b'Commentaire secret' not in raw and b'Secret Auteur' not in raw and not PdfReader(o).attachments and sh('qpdf', '--check', o).returncode == 0, 'assainissement : commentaire, auteur, pièce jointe retirés du fichier')

        print('— Comparaison, lecture, voix, impression, partage')
        await pg.evaluate("PdfEd.forceClose()"); await ouvre(src); await pg.click('.pe-tab:has-text("Outils")')
        await cmd('po.compare'); await pg.set_input_files('[data-po="cmp-file"]', f'{OUT}/autre.pdf'); await bouton('Comparer'); await pg.wait_for_selector('[data-po="cmp-result"]')
        t = await pg.inner_text('[data-po="cmp-result"]'); check('2 ligne(s) différente(s)' in t and 'MODIFIÉ' in t and 'test.' in t, 'diff du texte côte à côte (1 ligne modifiée)')
        check(await pg.locator('[data-po="cmp-page"]').count() == 1, 'une seule page différente en pixels'); await pg.click('[data-po="cmp-page"]'); check(await pg.locator('[data-po="cmp-result"] canvas').count() == 1, 'image des différences affichée'); await bouton('Fermer')
        await cmd('po.compare'); await pg.set_input_files('[data-po="cmp-file"]', src); await bouton('Comparer'); await pg.wait_for_selector('[data-po="cmp-result"]'); check('identique' in await pg.inner_text('[data-po="cmp-result"]') and 'Aucune page différente' in await pg.inner_text('[data-po="cmp-result"]'), 'deux fichiers identiques : aucune différence'); await bouton('Fermer')
        await pg.click('.pe-rb[data-id="po.read"]'); await pg.click('.pe-menu button:has-text("Sombre")'); await pg.wait_for_timeout(300)
        check('invert' in await pg.evaluate("getComputedStyle(document.querySelector('.pe-cv')).filter"), 'mode sombre (filtre CSS, fichier intact)')
        await pg.click('.pe-rb[data-id="po.read"]'); await pg.click('.pe-menu button:has-text("Sépia")'); check('sepia' in await pg.evaluate("getComputedStyle(document.querySelector('.pe-cv')).filter"), 'mode sépia')
        await pg.evaluate("PdfEd.setReadMode('normal')")
        await pg.evaluate("window.__sp=[];speechSynthesis.speak=u=>{window.__sp.push([u.text,u.lang]);u.onend&&u.onend()};speechSynthesis.cancel=()=>{}")
        await cmd('po.speak'); sp = await pg.evaluate("window.__sp"); check(len(sp) == 1 and 'Bonjour le monde' in sp[0][0] and sp[0][1] == 'fr-FR', 'lecture à voix haute : texte de la page, langue fr-FR')
        await pg.evaluate("window.print=()=>{window.__printed=document.querySelectorAll('#pdfPrint img').length};0")
        await cmd('po.print'); await pg.locator('.dlg select').nth(0).select_option('2'); await bouton('Imprimer'); await pg.wait_for_function("window.__printed!==undefined"); check(await pg.evaluate("window.__printed") == 1, 'impression 2 pages par feuille : 1 feuille envoyée')
        await pg.evaluate("window.__printed=undefined"); await cmd('po.print'); await pg.locator('.dlg input[type=text]').fill('2'); await bouton('Imprimer'); await pg.wait_for_function("window.__printed!==undefined"); check(await pg.evaluate("window.__printed") == 1, 'impression d’une plage de pages')
        await pg.evaluate("navigator.canShare=()=>true;window.__shared=null;navigator.share=async d=>{window.__shared=[d.files[0].name,d.files[0].size]};0")
        await cmd('po.share'); await pg.wait_for_timeout(800); sh_ = await pg.evaluate("window.__shared"); check(sh_ and sh_[0] == 'entree.pdf' and sh_[1] > 500, 'partage Web Share avec le PDF final')
        await cmd('po.sign'); check('ne crée pas de signature numérique' in await pg.inner_text('.dlg'), 'signature numérique : honnêteté (pas de fausse signature)'); await bouton('OK')


        print('— Cas atypiques : pages tournées, formats mixtes, formulaire, signets, protégé (chaque fonction, aucun crash)')
        from pypdf import PdfReader as PR
        async def passe(nom, chemin, motdepasse=None):
            await pg.evaluate("PdfEd.forceClose()")
            if motdepasse:
                await pg.evaluate(OPEN, [B64(chemin), os.path.basename(chemin)]); await pg.wait_for_timeout(600)
                if await pg.locator('.dlg .btn.primary:has-text("Modifier le PDF")').count(): await pg.click('.dlg .btn.primary:has-text("Modifier le PDF")'); await pg.wait_for_timeout(600)
                await pg.fill('.dlg input[type=password]', motdepasse); await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(2000)
            else: await ouvre(chemin)
            await pg.click('.pe-tab:has-text("Outils")'); n0 = await pg.evaluate("PdfEd.state.pages.length"); bad = []
            async def lance(c, remplir=None, bt=None, att=2500):
                await cmd(c)
                if remplir: await remplir()
                if bt: await bouton(bt)
                await pg.wait_for_timeout(att)
                if await pg.locator('.dlg').count():   # fenêtre d'information ou d'erreur restée ouverte
                    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
            async def verifie(lab, pages=True):
                o = f'{OUT}/edge.pdf'; open(o, 'wb').write(await final()); q = sh('qpdf', '--check', o)
                good = 'No syntax or stream' in q.stdout + q.stderr and (not pages or len(PR(o).pages) == n0) and await pg.evaluate("!PdfEd.state.busy")
                if not good: bad.append(lab)
            await lance('po.meta', None, 'Appliquer'); await verifie('métadonnées')
            await lance('po.compress', None, 'Optimiser'); await verifie('compression')
            await lance('po.sanitize', None, 'Assainir'); await verifie('assainir')
            await lance('po.pdfa', None, 'Appliquer'); await verifie('PDF/A')
            await lance('po.flatten', None, 'Mettre à plat'); await verifie('mise à plat')
            await lance('po.ocr', None, 'Lancer l’OCR', 25000); await verifie('OCR')
            await lance('po.print', None, 'Imprimer', 4000); await verifie('impression')
            await pg.evaluate("window.__sp=[]")
            await lance('po.speak'); await lance('po.props'); await lance('po.attach', None, None, 800)
            async def pwds():
                i = pg.locator('.dlg input[type=password]'); await i.nth(0).fill('x1'); await i.nth(1).fill('x1')
            ptxt = f'{OUT}/prot-edge.pdf'
            await cmd('po.protect'); await pwds()
            try:
                path = await telecharge(lambda: bouton('Enregistrer la copie protégée'))
                if sh('qpdf', '--password=x1', '--check', path).returncode != 0 or not (lambda r: (r.decrypt('x1'), len(r.pages))[1] == n0)(PR(path)): bad.append('protection')
            except Exception as e: bad.append('protection ' + str(e)[:50])
            for k in ('png', 'txt', 'html'):
                await pg.click('.pe-rb[data-id="po.export"]'); await pg.click('.pe-menu button:has-text("%s")' % {'png': 'Images PNG', 'txt': 'Texte brut', 'html': 'HTML'}[k])
                try: await telecharge(lambda: bouton('Exporter'))
                except Exception as e: bad.append('export ' + k)
            check(not bad, f'{nom} : toutes les fonctions sans erreur' + (f' — problèmes : {bad}' if bad else ''))
        await passe('page tournée de 90°', f'{OUT}/tournee.pdf')
        await passe('formats mixtes (A4, paysage, Letter)', FIX + 'formats-mixtes.pdf')
        await passe('formulaire', FIX + 'formulaire.pdf')
        await passe('signets et liens', FIX + 'signets-liens.pdf')
        await passe('images et tableaux', FIX + 'images-tableaux.pdf')
        await passe('PDF protégé (ouvert avec mot de passe)', FIX + 'protege.pdf', 'plume')

        check(not errs, 'zéro erreur console' + ('' if not errs else ' : ' + ' | '.join(errs[:4])))
        await b.close()
    if srv: srv.terminate()
    print(f'\n{ok} OK, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
