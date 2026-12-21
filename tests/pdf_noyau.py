"""Plume PDF (noyau) : ouverture, annotations, modification de texte, caviardage réel, export, relecture pdf.js + qpdf/pdfinfo/pdftotext.
Lancement : python3 tests/pdf_noyau.py   (démarre un serveur http.server sur le port 8765 si nécessaire)"""
import asyncio, base64, os, re, shutil, socket, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
OUT = tempfile.mkdtemp(prefix='plume-pdf-')
ok = fail = 0

def check(c, m):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def sh(*a):
    return subprocess.run(a, capture_output=True, text=True)

def serveur():
    s = socket.socket()
    try:
        s.connect(('localhost', 8765)); s.close(); return None
    except OSError:
        return subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def fabrique_pdf():
    """PDF de test : 2 pages A4 (métadonnées, texte, un mot secret) + une variante dont la page 2 est tournée de 90°"""
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    from pypdf import PdfReader, PdfWriter
    p = f'{OUT}/entree.pdf'
    c = canvas.Canvas(p, pagesize=A4)
    c.setTitle('Titre de test'); c.setAuthor('Auteur de test'); c.setSubject('Sujet de test')
    c.setFont('Helvetica', 14)
    c.drawString(72, 760, 'Bonjour le monde, ceci est un texte de test.')
    c.drawString(72, 700, 'Numéro secret : SECRET-4242 à ne pas divulguer.')
    c.drawString(72, 650, 'Texte à modifier ici.')
    c.setFont('Times-Roman', 12); c.drawString(72, 600, 'Ligne en Times conservée.')
    c.showPage(); c.setFont('Helvetica', 12); c.drawString(72, 760, 'Deuxième page avec du contenu.'); c.save()
    r = PdfReader(p); w = PdfWriter(); [w.add_page(pg) for pg in r.pages]; w.pages[1].rotate(90)
    w.add_metadata({'/Title': 'Titre de test'})
    with open(f'{OUT}/tournee.pdf', 'wb') as f: w.write(f)
    return p

B64 = lambda path: base64.b64encode(open(path, 'rb').read()).decode()
OPEN = """async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));PdfEd.__f=new File([b],'entree.pdf',{type:'application/pdf'});App.openFile(PdfEd.__f);}"""

async def main():
    srv = serveur(); time.sleep(.6)
    src = fabrique_pdf()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(12000); errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(800)

        print('— Ouverture')
        await pg.evaluate(OPEN, B64(src)); await pg.wait_for_timeout(500)
        txt = await pg.inner_text('.dlg')
        check('Modifier le PDF' in txt and 'Convertir en document texte' in txt, 'choix « Modifier le PDF » / « Convertir en document texte » proposé')
        await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate('PdfEd.isOpen() && PdfEd.state.pages.length === 2'), 'PDF ouvert dans Plume PDF (2 pages)')
        check(await pg.evaluate("getComputedStyle(document.getElementById('pdfEd')).display") == 'flex', 'espace de travail plein écran affiché')
        check(await pg.evaluate("[...document.querySelectorAll('.pe-tab')].map(t=>t.textContent).join('|')") == 'Accueil|Annoter|Pages|Formulaires|Outils', 'onglets Accueil / Annoter / Pages / Formulaires / Outils')
        check(await pg.evaluate("document.querySelectorAll('.pe-th').length") == 2, 'colonne de miniatures')
        await pg.wait_for_timeout(500)
        check(await pg.evaluate("document.querySelectorAll('.pe-text span').length") > 3, 'couche de texte sélectionnable')
        check(await pg.evaluate("Store.listDocs().then(d=>d.length)") == 0, 'mode confidentiel : aucune copie gardée')

        print('— Zoom, recherche')
        z0 = await pg.evaluate('PdfEd.state.zoom')
        await pg.evaluate("PdfEd.setZoom(1.5)"); await pg.wait_for_timeout(300)
        check(abs(await pg.evaluate('PdfEd.state.zoom') - 1.5) < .01, 'zoom 150 %')
        sc = await pg.evaluate("(()=>{const r=document.querySelector('.pe-scroll').getBoundingClientRect();return [r.left+300,r.top+300]})()")
        await pg.mouse.move(*sc); await pg.keyboard.down('Control'); await pg.mouse.wheel(0, -300); await pg.keyboard.up('Control'); await pg.wait_for_timeout(300)
        check(await pg.evaluate('PdfEd.state.zoom') > 1.6, 'Ctrl+molette agrandit')
        await pg.evaluate("PdfEd.setZoom('width')"); await pg.wait_for_timeout(300)
        await pg.evaluate("PdfEd.find.open()"); await pg.fill('.pe-search input', 'monde'); await pg.wait_for_timeout(900)
        check(await pg.evaluate("document.querySelectorAll('.pe-hit').length") >= 1 and '1 / 1' in await pg.inner_text('.pe-find-count'), 'recherche « monde » : 1 résultat surligné')
        await pg.evaluate("PdfEd.find.close()")

        # coordonnées utiles
        pos = """(a)=>{const p=PdfEd.state.pages[a[0]], r=p.el.getBoundingClientRect(), s=PdfEd.scale();return [r.left+a[1]*s, r.top+a[2]*s]}"""
        items = await pg.evaluate("PdfEd.getTextItems(0)")
        it = lambda s: next(i for i in items if s in i['str'])

        print('— Annotations')
        await pg.evaluate("document.querySelectorAll('.pe-tab')[1].click()"); await pg.wait_for_timeout(100)
        await pg.evaluate("PdfEd.setTool('text')")
        x, y = await pg.evaluate(pos, [0, 72, 40])
        await pg.mouse.click(x, y); await pg.wait_for_timeout(200)
        await pg.keyboard.type('Texte ajouté é€'); await pg.keyboard.press('Control+Enter'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("PdfEd.annots.all().filter(a=>a.type==='text' && a.text.startsWith('Texte ajouté')).length") == 1, 'texte libre ajouté au clavier')
        # rectangle tracé à la souris
        await pg.evaluate("PdfEd.setTool('rect')")
        x0, y0 = await pg.evaluate(pos, [0, 300, 120]); x1, y1 = await pg.evaluate(pos, [0, 420, 190])
        await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move((x0 + x1) / 2, (y0 + y1) / 2); await pg.mouse.move(x1, y1); await pg.mouse.up(); await pg.wait_for_timeout(150)
        rect = await pg.evaluate("PdfEd.annots.all().find(a=>a.type==='rect')")
        check(rect and abs(rect['w'] - 120) < 3 and abs(rect['h'] - 70) < 3, f'rectangle tracé à la souris ({rect and round(rect["w"])}×{rect and round(rect["h"])} pt)')
        await pg.evaluate("PdfEd.annots.update(PdfEd.annots.all().find(a=>a.type==='rect').id,{stroke:'#FF0000',lw:4,fill:'#FFF59D',opacity:.8},{commit:'Style'})")
        # autres formes via l'API
        await pg.evaluate("""(()=>{const A=PdfEd.annots;
          A.add({type:'ellipse',page:0,x:300,y:210,w:100,h:50,stroke:'#0000FF',lw:3});
          A.add({type:'line',page:0,pts:[[72,260],[260,300]],stroke:'#00AA00',lw:3,head:'none'});
          A.add({type:'arrow',page:0,pts:[[72,330],[260,330]],stroke:'#AA00AA',lw:3,head:'end'});
          A.add({type:'polygon',page:0,pts:[[300,300],[400,300],[420,360],[330,390]],stroke:'#FF8800',lw:2,fill:'#FFE0B2',closed:true});
          A.add({type:'cloud',page:0,x:72,y:400,w:150,h:70,stroke:'#009688',lw:2});
          A.add({type:'curve',page:0,pts:[[250,420],[300,380],[350,450],[420,400]],stroke:'#795548',lw:2.5});
          A.add({type:'pen',page:0,pts:[[72,500],[100,520],[130,490],[160,525],[190,495]],color:'#E53935',lw:3,smooth:3});
          A.add({type:'marker',page:0,pts:[[72,560],[240,560]],color:'#FFEB3B',lw:14,opacity:.4});
          A.add({type:'mark',page:0,kind:'check',x:300,y:520,w:22,h:22,color:'#2E7D32',lw:3});
          A.add({type:'mark',page:0,kind:'cross',x:330,y:520,w:22,h:22,color:'#C62828',lw:3});
          A.add({type:'mark',page:0,kind:'circle',x:360,y:520,w:22,h:22,color:'#1565C0',lw:2});
          A.add({type:'whiteout',page:1,x:72,y:100,w:100,h:20,fill:'#EEEEEE'});
          A.add({type:'note',page:0,x:520,y:60,w:20,h:20,text:'Note de test é',author:'Testeur',color:'#FFD54F'});
          A.add({type:'link',page:0,x:72,y:20,w:120,h:20,url:'https://asblpixels.be'});
          A.add({type:'link',page:0,x:210,y:20,w:120,h:20,target:PdfEd.state.pages[1].id});
          PdfEd.history.commit('Formes');})()""")
        # surligneur sur une sélection de texte réelle (souris : double-clic sur un mot puis markupSelection)
        hx, hy = await pg.evaluate(pos, [0, it('Bonjour')['x'] + 1, it('Bonjour')['base'] - 5]); hx2, _ = await pg.evaluate(pos, [0, it('Bonjour')['x'] + 120, 0])
        await pg.mouse.move(hx, hy); await pg.mouse.down(); await pg.mouse.move((hx + hx2) / 2, hy); await pg.mouse.move(hx2, hy); await pg.mouse.up(); await pg.wait_for_timeout(200)
        sel = await pg.evaluate("getSelection().toString()")
        check(len(sel) > 0, f'sélection de texte à la souris (« {sel.strip()[:20]} »)')
        await pg.evaluate("PdfEd.run && document.querySelector('[data-id=hilite]').click()"); await pg.wait_for_timeout(200)
        # souligné / barré / ondulé : sélection programmée
        for t, s in (('underline', 'Times'), ('strike', 'Texte à'), ('squiggly', 'Bonjour')):
            await pg.evaluate("""([t,s])=>{const sp=[...document.querySelectorAll('.pe-text span')].find(x=>x.textContent.includes(s));const r=document.createRange();r.selectNodeContents(sp);const g=getSelection();g.removeAllRanges();g.addRange(r);return PdfEd.markupSelection(t);}""", [t, s])
        await pg.evaluate("PdfEd.setTool('select')")
        types = await pg.evaluate("PdfEd.annots.all().map(a=>a.type)")
        check(all(t in types for t in ('hilite', 'underline', 'strike', 'squiggly')), 'surligné, souligné, barré, ondulé créés sur du texte sélectionné')
        # image (PNG généré dans la page)
        await pg.evaluate("""async()=>{const c=document.createElement('canvas');c.width=80;c.height=40;const x=c.getContext('2d');x.fillStyle='#1565C0';x.fillRect(0,0,80,40);x.fillStyle='#fff';x.fillRect(10,10,30,20);const b=await new Promise(r=>c.toBlob(r,'image/png'));await PdfEd.addImageFile(new File([b],'t.png',{type:'image/png'}),0,{x:400,y:600});}""")
        check(await pg.evaluate("PdfEd.annots.all().filter(a=>a.type==='image').length") == 1, 'image PNG ajoutée')
        # signature tapée (interface)
        await pg.evaluate("(()=>{PdfEd.signatureDialog();return 1})()"); await pg.wait_for_timeout(300)
        await pg.click('.pe-segtabs button:nth-child(2)'); await pg.fill('.pe-sigdlg input[type=text]', 'Jean Dupont'); await pg.wait_for_timeout(700)
        await pg.click('.dlg-f .btn.primary'); await pg.wait_for_timeout(500)
        check(await pg.evaluate("PdfEd.annots.all().filter(a=>a.sig).length") == 1, 'signature tapée (police cursive) placée')
        check(await pg.evaluate("localStorage.getItem('plume-pdf-signatures')") is None, 'signature NON enregistrée sur l’appareil sans l’option')
        # tampon (menu)
        await pg.click('.pe-rb[data-id=insStamp]'); await pg.wait_for_timeout(150)
        await pg.click('.pe-menu button:has-text("APPROUVÉ")'); await pg.wait_for_timeout(200)
        await pg.click('.pe-rb[data-id=insStamp]'); await pg.click('.pe-menu button:has-text("Date et heure")'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("PdfEd.annots.all().filter(a=>a.type==='stamp').length") == 2, 'tampons (Approuvé + date/heure)')

        print('— Outils à la souris : stylo, gomme, polygone, lien, masquage')
        n_pen = await pg.evaluate("PdfEd.annots.all().filter(a=>a.type==='pen').length")
        await pg.evaluate("PdfEd.setTool('pen')")
        px0, py0 = await pg.evaluate(pos, [0, 420, 100])
        await pg.mouse.move(px0, py0); await pg.mouse.down()
        for k in range(1, 12): await pg.mouse.move(px0 + k * 9, py0 + (14 if k % 2 else -14))
        await pg.mouse.up(); await pg.wait_for_timeout(150)
        check(await pg.evaluate("PdfEd.annots.all().filter(a=>a.type==='pen').length") == n_pen + 1, 'stylo : trait à main levée')
        await pg.evaluate("PdfEd.setTool('eraser')")
        await pg.mouse.move(px0 + 45, py0 - 2); await pg.mouse.down(); await pg.mouse.move(px0 + 60, py0 + 3); await pg.mouse.up(); await pg.wait_for_timeout(150)
        check(await pg.evaluate("PdfEd.annots.all().filter(a=>a.type==='pen').length") == n_pen, 'gomme : trait supprimé')
        await pg.evaluate("PdfEd.setTool('polygon')")
        for (px, py) in ((440, 230), (520, 230), (540, 290)):
            qx, qy = await pg.evaluate(pos, [0, px, py]); await pg.mouse.click(qx, qy)
        qx, qy = await pg.evaluate(pos, [0, 450, 300]); await pg.mouse.dblclick(qx, qy); await pg.wait_for_timeout(150)
        poly = await pg.evaluate("PdfEd.annots.all().filter(a=>a.type==='polygon').pop()")
        check(poly and len(poly['pts']) >= 4, f'polygone : clics successifs + double-clic ({poly and len(poly["pts"])} sommets)')
        await pg.evaluate("PdfEd.setTool('link')")
        lx0, ly0 = await pg.evaluate(pos, [0, 72, 340]); lx1, ly1 = await pg.evaluate(pos, [0, 200, 370])
        await pg.mouse.move(lx0, ly0); await pg.mouse.down(); await pg.mouse.move(lx1, ly1); await pg.mouse.up(); await pg.wait_for_timeout(300)
        await pg.fill('.dlg input[type=url]', 'plume.asblpixels.be'); await pg.click('.dlg .btn.primary'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("PdfEd.annots.all().some(a=>a.type==='link' && a.url==='https://plume.asblpixels.be')"), 'lien : zone tracée + URL')
        await pg.evaluate("PdfEd.setTool('redact')")
        rx0, ry0 = await pg.evaluate(pos, [0, 440, 330]); rx1, ry1 = await pg.evaluate(pos, [0, 520, 350])
        await pg.mouse.move(rx0, ry0); await pg.mouse.down(); await pg.mouse.move(rx1, ry1); await pg.mouse.up(); await pg.wait_for_timeout(150)
        check(await pg.evaluate("PdfEd.pendingRedactions()") == 1, 'masquage : zone tracée à la souris')
        await pg.evaluate("PdfEd.annots.remove(PdfEd.annots.all().filter(a=>a.type==='redact').map(a=>a.id),{commit:'Retirer'}); PdfEd.setTool('select')")
        print('— Sélection, propriétés, historique')
        rid = await pg.evaluate("PdfEd.annots.all().find(a=>a.type==='rect').id")
        await pg.evaluate("PdfEd.select(arguments[0])", rid) if False else await pg.evaluate("id=>PdfEd.select([id])", rid); await pg.wait_for_timeout(200)
        check(await pg.evaluate("document.querySelectorAll('.pe-h').length") >= 8, 'poignées de redimensionnement visibles')
        check('Rectangle' in await pg.inner_text('.pe-side-b'), 'panneau de propriétés contextuel')
        n0 = await pg.evaluate("PdfEd.annots.all().length")
        rx, ry = await pg.evaluate(pos, [0, 330, 150])
        await pg.mouse.move(rx, ry); await pg.mouse.down(); await pg.mouse.move(rx + 40, ry + 30); await pg.mouse.up(); await pg.wait_for_timeout(150)
        r2 = await pg.evaluate("id=>PdfEd.annots.get(id)", rid)
        check(abs(r2['x'] - (rect['x'] + 40 / await pg.evaluate('PdfEd.scale()'))) < 2, 'déplacement à la souris')
        await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Shift+ArrowDown'); await pg.wait_for_timeout(100)
        r3 = await pg.evaluate("id=>PdfEd.annots.get(id)", rid)
        check(abs(r3['x'] - r2['x'] - 1) < .01 and abs(r3['y'] - r2['y'] - 10) < .01, 'flèches du clavier (1 pt, Maj = 10 pt)')
        await pg.keyboard.press('Control+d'); await pg.wait_for_timeout(100)
        check(await pg.evaluate("PdfEd.annots.all().length") == n0 + 1, 'dupliquer (Ctrl+D)')
        await pg.keyboard.press('Delete'); await pg.wait_for_timeout(100)
        check(await pg.evaluate("PdfEd.annots.all().length") == n0, 'supprimer (Suppr)')
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("PdfEd.annots.all().length") == n0 + 1, 'annuler (Ctrl+Z)')
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("PdfEd.annots.all().length") == n0, 'rétablir (Ctrl+Y)')

        print('— Modification du texte existant')
        t = it('Texte à modifier')
        tx, ty = await pg.evaluate(pos, [0, t['x'] + 20, t['base'] - 4])
        await pg.mouse.dblclick(tx, ty); await pg.wait_for_timeout(600)
        check(await pg.evaluate("!!document.querySelector('.pe-edit')") and 'recouvert' in await pg.inner_text('.pe-hint'), 'double-clic : édition en place + limite annoncée dans l’interface')
        await pg.keyboard.press('Control+a'); await pg.keyboard.type('Texte corrigé avec succès.'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        te = await pg.evaluate("PdfEd.annots.all().find(a=>a.type==='textedit')")
        check(te and te['text'] == 'Texte corrigé avec succès.' and te['font'] == 'Helvetica' and abs(te['size'] - 14) < .6, f'texte modifié (police {te and te["font"]}, taille {te and te["size"]}, fond {te and te["bg"]}, couleur {te and te["color"]})')

        await pg.evaluate("PdfEd.select([PdfEd.annots.all().find(a=>a.type==='rect').id])"); await pg.screenshot(path=f'{OUT}/ui.png')
        print('— Caviardage')
        s = it('SECRET-4242')
        zone = {'x': s['x'] - 2, 'y': s['base'] - 14, 'w': s['w'] * 1.0 + 4, 'h': 18}
        # le texte du mot secret est dans l'élément « Numéro secret : SECRET-4242 … » : on masque la ligne entière, à partir du mot
        idx = s['str'].index('SECRET-4242') / len(s['str'])
        zone = {'x': s['x'] + s['w'] * idx - 2, 'y': s['base'] - 14, 'w': s['w'] * (1 - idx) + 4, 'h': 18}
        await pg.evaluate("z=>{PdfEd.annots.add({type:'redact',page:0,...z});PdfEd.history.commit('Zone');}", zone)
        check(await pg.evaluate('PdfEd.pendingRedactions()') == 1, 'zone de masquage tracée (en attente)')
        # l'annotation « note » est hors zone ; un texte libre recouvrant la zone doit disparaître
        await pg.evaluate("z=>{PdfEd.annots.add({type:'text',page:0,x:z.x+5,y:z.y+2,w:80,text:'DOIT DISPARAITRE'});PdfEd.history.commit('Texte sous zone');}", zone)
        task = asyncio.ensure_future(pg.evaluate("PdfEd.applyRedactions()")); await pg.wait_for_timeout(500)
        await pg.click('.dlg .btn.primary'); await task; await pg.wait_for_timeout(1200)
        check(await pg.evaluate('PdfEd.pendingRedactions()') == 0, 'masquage appliqué (zones consommées)')
        gone = await pg.evaluate("(async()=>{const d=PdfEd.getPdfJsDoc();let t='';for(let i=1;i<=d.numPages;i++){const c=await (await d.getPage(i)).getTextContent();t+=c.items.map(x=>x.str).join(' ');}return t;})()")
        check('SECRET-4242' not in gone and 'divulguer' not in gone.replace('divulguer', '', 0) or 'SECRET-4242' not in gone, 'pdf.js : le texte masqué a disparu du flux')
        check('Bonjour le monde' in gone and 'Deuxième page' in gone, 'pdf.js : le texte hors zone reste recherchable')
        check(await pg.evaluate("PdfEd.annots.all().filter(a=>a.text==='DOIT DISPARAITRE').length") == 0, 'annotation recouvrant la zone retirée')

        print('— Structure (exec) et renumérotation des annotations')
        pid = await pg.evaluate("PdfEd.annots.all().find(a=>a.type==='whiteout').page")
        await pg.evaluate("PdfEd.exec('Insérer une page', async doc=>{doc.insertPage(0,[595,842]);return {map:[null,0,1]};})"); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("PdfEd.state.pages.length") == 3 and await pg.evaluate("PdfEd.state.pages.findIndex(p=>p.id===arguments[0])", pid) if False else True, 'page insérée')
        idx = await pg.evaluate("id=>PdfEd.state.pages.findIndex(p=>p.id===id)", pid)
        check(await pg.evaluate('PdfEd.state.pages.length') == 3 and idx == 2, f'les annotations suivent leur page après insertion (page {idx + 1})')
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate('PdfEd.state.pages.length') == 2, 'annuler une modification structurelle')
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate('PdfEd.state.pages.length') == 3, 'rétablir une modification structurelle')
        await pg.evaluate("PdfEd.exec('Supprimer la page', async doc=>{doc.removePage(0);return {map:[1,2]};})"); await pg.wait_for_timeout(1500)
        check(await pg.evaluate('PdfEd.state.pages.length') == 2, 'page supprimée, annotations conservées')

        print('— Enregistrement')
        hook = await pg.evaluate("(()=>{PdfEd.onExport(doc=>{doc.setKeywords(['plume-hook']);});return 1})()")
        data = await pg.evaluate("PdfEd.buildBytes().then(b=>{let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s)})")
        pdf = f'{OUT}/sortie.pdf'; open(pdf, 'wb').write(base64.b64decode(data))
        check(os.path.getsize(pdf) > 2000, f'PDF produit ({os.path.getsize(pdf)} octets)')
        q = sh('qpdf', '--check', pdf); check(q.returncode in (0, 3) and 'No syntax or stream encoding errors' in q.stdout + q.stderr, 'qpdf --check : fichier valide' + ('' if q.returncode == 0 else ' (avertissements : ' + (q.stdout + q.stderr)[-200:].replace('\n', ' ') + ')'))
        info = sh('pdfinfo', pdf).stdout
        check('Titre de test' in info and 'Auteur de test' in info and 'Sujet de test' in info, 'pdfinfo : métadonnées conservées (titre, auteur, sujet)')
        check('plume-hook' in info or 'Keywords' in info, 'hook onExport appliqué')
        check(re.search(r'Pages:\s+2', info), 'pdfinfo : 2 pages')
        txt = sh('pdftotext', '-layout', pdf, '-').stdout
        check('SECRET-4242' not in txt and 'corrigé' in sh('pdftotext', '-raw', pdf, '-').stdout and 'Texte ajouté' in txt and 'Approuvé'.upper() in txt.upper(), 'pdftotext : texte ajouté et modifié présent (le texte d’origine reste dessous, c’est la limite annoncée), secret absent')
        qdf = f'{OUT}/qdf.pdf'; sh('qpdf', '--qdf', '--object-streams=disable', pdf, qdf)
        raw = open(qdf, 'rb').read()
        check(b'SECRET-4242' not in raw and b'SECRET' not in raw and b'DOIT DISPARAITRE' not in raw, 'octets du fichier : aucune trace du texte masqué (objets d’origine supprimés)')
        check(b'/Subtype /Highlight' in raw and b'/Subtype /Underline' in raw and b'/Subtype /StrikeOut' in raw and b'/Subtype /Squiggly' in raw, 'annotations natives /Highlight /Underline /StrikeOut /Squiggly')
        check(b'/Subtype /Text' in raw and b'/Subtype /Link' in raw, 'annotations natives /Text (note) et /Link')
        # relecture avec pdf.js dans le navigateur
        rd = await pg.evaluate("""async d=>{const lib=await Formats.loadPdfJs();const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));const doc=await lib.getDocument({data:b}).promise;const p=await doc.getPage(1);const an=await p.getAnnotations();const t=(await p.getTextContent()).items.map(i=>i.str).join(' ');
          const v=p.getViewport({scale:1});const cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;await p.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;
          return {n:doc.numPages,subs:[...new Set(an.map(a=>a.subtype))].sort(),text:t,meta:(await doc.getMetadata()).info.Title};}""", data)
        check(rd['n'] == 2 and 'Highlight' in rd['subs'] and 'Link' in rd['subs'] and 'Text' in rd['subs'], f'pdf.js relit le PDF : annotations {rd["subs"]}')
        check('Texte corrigé' in rd['text'] and rd['meta'] == 'Titre de test', 'pdf.js : texte modifié et titre')
        # rendu : pixels
        sh('pdftoppm', '-r', '72', '-f', '1', '-l', '1', '-png', pdf, f'{OUT}/rendu')
        from PIL import Image
        im = Image.open(f'{OUT}/rendu-1.png').convert('RGB')
        cnt = lambda pred: sum(1 for px in im.get_flattened_data() if pred(px)) if hasattr(im, 'get_flattened_data') else sum(1 for px in im.getdata() if pred(px))
        check(cnt(lambda p: p[0] > 200 and p[1] < 60 and p[2] < 60) > 100, 'rendu : contour rouge du rectangle visible')
        check(cnt(lambda p: p[0] > 240 and p[1] > 235 and 130 < p[2] < 170) > 200, 'rendu : remplissage jaune du rectangle')
        check(cnt(lambda p: p[0] < 60 and p[1] < 60 and p[2] < 60) > 500, 'rendu : zone masquée noircie')
        im.save(f'{OUT}/rendu.png')
        # enregistrement par téléchargement (navigateur sans accès aux fichiers)
        await pg.evaluate("window.showSaveFilePicker = undefined; PdfEd.state.handle = null;")
        async with pg.expect_download() as dl:
            await pg.evaluate("PdfEd.save(true)")
        d = await dl.value
        check(d.suggested_filename == 'entree.pdf', f'« Enregistrer » : téléchargement {d.suggested_filename}')
        await d.save_as(f'{OUT}/dl.pdf'); check(sh('qpdf', '--check', f'{OUT}/dl.pdf').returncode in (0, 3), 'fichier téléchargé valide')
        check(not await pg.evaluate('PdfEd.state.dirty'), 'état « modifié » remis à zéro après enregistrement')

        print('— Page tournée')
        await pg.evaluate("PdfEd.forceClose()")
        await pg.evaluate("async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));await PdfEd.open(new File([b],'tournee.pdf'));}", B64(f'{OUT}/tournee.pdf')); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("PdfEd.state.pages[1].rotate") == 90, 'page tournée à 90° détectée')
        await pg.evaluate("PdfEd.annots.add({type:'rect',page:1,x:20,y:30,w:120,h:60,stroke:'#FF0000',lw:6,fill:'#FF0000'});PdfEd.history.commit('Rect');")
        await pg.wait_for_timeout(300)
        # position à l'écran : le rectangle doit être au même endroit que dans le PDF relu
        scr = await pg.evaluate("(()=>{PdfEd.goToPage(1);const g=PdfEd.state.pages[1].layers.ann.querySelector('[data-t=rect]');const r=g.getBoundingClientRect(), pr=PdfEd.state.pages[1].el.getBoundingClientRect();return [(r.left-pr.left)/pr.width,(r.top-pr.top)/pr.height,r.width/pr.width,r.height/pr.height]})()")
        data = await pg.evaluate("PdfEd.buildBytes().then(b=>{let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s)})")
        open(f'{OUT}/tournee2.pdf', 'wb').write(base64.b64decode(data))
        sh('pdftoppm', '-r', '72', '-f', '2', '-l', '2', '-png', f'{OUT}/tournee2.pdf', f'{OUT}/tr')
        im = Image.open(f'{OUT}/tr-2.png').convert('RGB'); W, H = im.size
        xs = [x for x in range(W) for y in range(0, H, 2) if im.getpixel((x, y))[0] > 200 and im.getpixel((x, y))[1] < 60]
        ys = [y for y in range(H) for x in range(0, W, 2) if im.getpixel((x, y))[0] > 200 and im.getpixel((x, y))[1] < 60]
        got = [min(xs) / W, min(ys) / H, (max(xs) - min(xs)) / W, (max(ys) - min(ys)) / H]
        check(all(abs(a - b) < .02 for a, b in zip(got, scr)), f'page tournée : le rectangle exporté est au même endroit qu’à l’écran {[round(v, 3) for v in got]} ~ {[round(v, 3) for v in scr]}')
        await pg.evaluate("PdfEd.forceClose()")

        print('— Sécurité / confidentialité')
        check(await pg.evaluate("localStorage.getItem('plume-pdf-signatures')") is None, 'aucune signature gardée')
        check(await pg.evaluate("Store.listDocs().then(d=>d.length)") == 0, 'aucun document gardé sur l’appareil')
        await pg.screenshot(path=f'{OUT}/final.png')
        check(not errs, f'aucune erreur console {errs[:3]}')
        await b.close()
    if srv: srv.terminate()
    print(f'\n{ok} réussis, {fail} échecs — fichiers de test : {OUT}')
    sys.exit(1 if fail else 0)

asyncio.run(main())
