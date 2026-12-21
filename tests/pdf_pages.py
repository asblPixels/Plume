"""Plume PDF — onglet Pages : réordonner, pivoter, supprimer, dupliquer, insérer, fusionner, diviser, extraire, rogner, format,
numéros, en-têtes, filigrane, arrière-plan, signets, livret/N-up, aplatir ; validation qpdf / pdfinfo / pdftotext / pypdf.
Lancement : python3 tests/pdf_pages.py"""
import asyncio, base64, io, os, socket, subprocess, sys, tempfile, time, zipfile
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
FIX = ROOT + '/tests/fixtures/pdf/'
OUT = tempfile.mkdtemp(prefix='plume-pages-')
ok = fail = 0

def check(c, m):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def sh(*a): return subprocess.run(a, capture_output=True, text=True)
def serveur():
    s = socket.socket()
    try: s.connect(('localhost', 8765)); s.close(); return None
    except OSError: return subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

B64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
OPEN = """async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));App.openFile(new File([b],'doc.pdf',{type:'application/pdf'}));}"""
SAVE = """async()=>{const b=await PdfEd.buildBytes();let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s)}"""

async def main():
    srv = serveur(); time.sleep(.6)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(bypass_csp=True, viewport={'width': 1500, 'height': 950}, accept_downloads=True)
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(15000); errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(800)
        ev = pg.evaluate

        async def ouvre(f):
            await ev(OPEN, B64(FIX + f)); await pg.wait_for_timeout(400)
            if await pg.query_selector('.dlg .btn.primary'): await pg.click('.dlg .btn.primary')
            await pg.wait_for_function('PdfEd.isOpen() && PdfEd.state.pages.length>0 && !PdfEd.state.busy'); await pg.wait_for_timeout(600)
        async def dump(name):
            path = f'{OUT}/{name}.pdf'; open(path, 'wb').write(base64.b64decode(await ev(SAVE)))
            q = sh('qpdf', '--check', path); check(q.returncode in (0, 3) and 'No syntax or stream encoding errors' in q.stdout + q.stderr, f'{name}.pdf : qpdf --check'); return path
        npages = lambda: ev('PdfEd.state.pages.length')
        txt = lambda path, a=1, b=1: sh('pdftotext', '-f', str(a), '-l', str(b), path, '-').stdout

        await ouvre('signets-liens.pdf')
        print('— Interface')
        await ev("document.querySelectorAll('.pe-tab')[2].click()"); await pg.wait_for_timeout(200)
        labels = await ev("[...document.querySelectorAll('.pe-rb')].map(b=>b.dataset.id)")
        for c in ['rotate', 'delete', 'duplicate', 'reverse', 'blank', 'insertpdf', 'merge', 'extract', 'split', 'crop', 'resize', 'background', 'numbers', 'headfoot', 'watermark', 'bookmarks', 'layout', 'flatten']:
            if 'pages.' + c not in labels: check(False, 'commande manquante ' + c)
        check(all('pages.' + c in labels for c in ['rotate', 'merge', 'split', 'flatten']), f'{len(labels)} commandes dans l’onglet Pages')
        n0 = await npages(); check(n0 == 12, 'fixture 12 pages')
        ids0 = await ev('PdfEd.state.pages.map(p=>p.id)')
        bm0 = await ev('PdfPages.bookmarks.cur().map(b=>b.title+":"+b.level)')
        check(len(bm0) >= 12, f'signets existants lus ({len(bm0)})')

        print('— Sélection et glisser-déposer')
        await ev("PdfEd.showPanel('pagegrid')"); await pg.wait_for_timeout(700)
        check(await ev("document.querySelectorAll('.pg-card').length") == 12, 'grille de 12 miniatures')
        cards = await pg.query_selector_all('.pg-card')
        await cards[1].click(); await cards[3].click(modifiers=['Control']); await cards[5].click(modifiers=['Shift'])
        sel = await ev('PdfPages.SEL().length'); check(sel == 3, f'Ctrl/Maj : sélection multiple ({sel})')  # 1 / 1+3 ... shift 3..5 → ids 3,4,5 + ancre
        await ev("PdfPages.setSel([PdfEd.state.pages[0].id])")
        await pg.drag_and_drop('.pg-card[data-i="0"]', '.pg-card[data-i="3"]', target_position={'x': 80, 'y': 30}); await pg.wait_for_timeout(1200)
        ids = await ev('PdfEd.state.pages.map(p=>p.id)')
        check(ids != ids0 and ids[3] == ids0[0] and sorted(ids) == sorted(ids0), 'glisser-déposer : page 1 déplacée après la page 4 (ids stables)')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(900)
        check(await ev('PdfEd.state.pages.map(p=>p.id)') == ids0, 'annuler rétablit l’ordre')
        await ev('PdfEd.history.redo()'); await pg.wait_for_timeout(900); await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(900)

        print('— Annotations suivent les pages')
        await ev("PdfEd.annots.add({type:'rect',page:2,x:80,y:100,w:100,h:50,stroke:'#f00',lw:2});PdfEd.history.commit('rect')")
        pid = ids0[2]
        await ev('PdfPages.move([2],0)'); await pg.wait_for_timeout(900)
        check(await ev(f"PdfEd.annots.all()[0].page==='{pid}' && PdfEd.state.pages[0].id==='{pid}'"), 'annotation suit sa page réordonnée')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(700)

        print('— Rotation, suppression, duplication, inversion')
        await ev('PdfPages.rotate(90,[0])'); await pg.wait_for_timeout(500)
        check(await ev('PdfEd.state.pages[0].rotate') == 90, 'rotation 90° page 1')
        await ev('PdfPages.rotate(180,[0,1])'); await pg.wait_for_timeout(500)
        check(await ev('PdfEd.state.pages.slice(0,2).map(p=>p.rotate).join()') == '270,180', 'rotation 180° sur 2 pages (270 / 180)')
        await ev('PdfPages.rotate(90,PdfEd.state.pages.map(p=>p.index))'); await pg.wait_for_timeout(700)
        check(await ev('PdfEd.state.pages.map(p=>p.rotate).slice(0,3).join()') == '0,270,90', 'rotation de toutes les pages')
        await dump('rotation')
        await ev('PdfEd.history.undo();'); await pg.wait_for_timeout(600); await ev('PdfEd.history.undo();'); await pg.wait_for_timeout(600); await ev('PdfEd.history.undo();'); await pg.wait_for_timeout(700)
        await ev('PdfPages.remove([0,1])'); await pg.wait_for_timeout(600)
        check(await npages() == 10, 'suppression de 2 pages')
        p1 = await dump('suppr'); check('Chapitre 3' in txt(p1, 1, 1), 'la page 1 est maintenant « Chapitre 3 »')
        await ev('PdfPages.duplicate([0])'); await pg.wait_for_timeout(600)
        check(await npages() == 11 and 'Chapitre 3' in txt(await dump('dup'), 2, 2), 'duplication')
        await ev('PdfPages.reverse()'); await pg.wait_for_timeout(600)
        p2 = await dump('inverse'); check('Chapitre 12' in txt(p2, 1, 1), 'ordre inversé')
        for _ in range(3): await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        check(await npages() == 12, 'annulations en chaîne → 12 pages')

        print('— Pages paires / impaires')
        await ev('PdfPages.remove(PdfEd.state.pages.filter(p=>p.index%2===1).map(p=>p.index))'); await pg.wait_for_timeout(600)
        check(await npages() == 6 and 'Chapitre 3' in txt(await dump('impaires'), 2, 2), 'suppression des pages paires')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(700)

        print('— Pages blanches / insertion / fusion')
        await ev("PdfPages.blank({at:1,format:'Letter',orient:'landscape',count:2,ref:0})"); await pg.wait_for_timeout(700)
        wh = await ev('PdfEd.state.pages.slice(0,4).map(p=>Math.round(p.w)+"x"+Math.round(p.h)).join()')
        check(await npages() == 14 and wh.split(',')[1] == '792x612', f'2 pages blanches Letter paysage ({wh})')
        await dump('blanche'); await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(700)
        other = B64(FIX + 'texte-simple.pdf')
        await ev("async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));await PdfPages.insertFrom(b,[0],12)}", other); await pg.wait_for_timeout(700)
        check(await npages() == 13 and 'Texte simple' in txt(await dump('insere'), 13, 13), 'insertion d’une page d’un autre PDF en fin')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(700)
        await ev("async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));await PdfPages.merge([{bytes:b,name:'Texte.pdf'},{cur:true}],{bookmarks:true})}", other); await pg.wait_for_timeout(900)
        pm = await dump('fusion')
        check(await npages() == 13 and 'Texte simple' in txt(pm, 1, 1) and 'Chapitre 1' in txt(pm, 2, 2), 'fusion ordonnée (autre PDF en tête)')
        check('Texte' in await ev('PdfPages.bookmarks.cur().map(b=>b.title).join("|")'), 'signet par fichier créé')
        for _ in range(2): await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(700)

        print('— Extraire / diviser')
        f = await ev("async()=>{const f=await PdfPages.extract([1,2],{download:false});return btoa(String.fromCharCode(...f.bytes))}")
        open(f'{OUT}/extrait.pdf', 'wb').write(base64.b64decode(f)); i = sh('pdfinfo', f'{OUT}/extrait.pdf').stdout
        check(__import__('re').search(r'Pages:\s+2', i) is not None and 'Chapitre 2' in txt(f'{OUT}/extrait.pdf'), 'extraction de 2 pages → nouveau PDF valide')
        for mode, o, n in [('ranges', "{mode:'ranges',ranges:'1-3;4-6;7-'}", 3), ('every', "{mode:'every',n:5}", 3), ('each', "{mode:'each'}", 12), ('bookmarks', "{mode:'bookmarks'}", 12)]:
            fl = await ev(f"async()=>(await PdfPages.split({o},false)).map(f=>f.name)")
            check(len(fl) == n, f'division « {mode} » → {len(fl)} fichiers (attendu {n})')
        async with pg.expect_download() as d:
            await ev("PdfPages.split({mode:'every',n:4})")
        dl = await d.value; zp = f'{OUT}/div.zip'; await dl.save_as(zp); z = zipfile.ZipFile(zp)
        check(len(z.namelist()) == 3 and all(n.endswith('.pdf') for n in z.namelist()), f'export ZIP : {z.namelist()}')
        z.extractall(OUT + '/zip'); r = sh('qpdf', '--check', OUT + '/zip/' + z.namelist()[0]); check(r.returncode == 0, 'PDF du ZIP valide (qpdf)')

        print('— Rogner / format')
        await ev('PdfPages.crop([0],{t:72,b:72,l:36,r:36})'); await pg.wait_for_timeout(600)
        w, h = await ev('[PdfEd.state.pages[0].w,PdfEd.state.pages[0].h]')
        check(abs(w - (595.28 - 72)) < 1 and abs(h - (841.89 - 144)) < 1, f'rognage des marges ({w:.0f}×{h:.0f})')
        await dump('rogne'); await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        await ev('PdfPages.autoCrop([0])'); await pg.wait_for_timeout(900)
        w, h = await ev('[PdfEd.state.pages[0].w,PdfEd.state.pages[0].h]'); check(w < 400 and h < 300 and w < 595 - 30, f'auto-rognage des blancs ({w:.0f}×{h:.0f})')
        await dump('autorogne'); await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        await ev("PdfEd.annots.add({type:'rect',page:0,x:100,y:100,w:50,h:30,stroke:'#f00',lw:2});PdfEd.history.commit('r')")
        await ev("PdfPages.resize(PdfEd.state.pages.map(p=>p.index),612,792,{scale:true})"); await pg.wait_for_timeout(900)
        w, h = await ev('[PdfEd.state.pages[0].w,PdfEd.state.pages[0].h]'); check(abs(w - 612) < .5 and abs(h - 792) < .5, 'A4 → Letter avec mise à l’échelle')
        pr = await dump('letter'); check('Chapitre 1' in txt(pr), 'contenu conservé après mise à l’échelle')
        a = await ev("PdfEd.annots.all().find(a=>a.page===PdfEd.state.pages[0].id)"); check(abs(a['w'] - 50 * 0.9407) < .5 and a['x'] > 90, f'annotation mise à l’échelle (w={a["w"]:.1f})')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600); await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)

        print('— Numéros, en-têtes, filigrane, arrière-plan')
        await ev("PdfPages.numbers({idx:PdfEd.state.pages.map(p=>p.index),pos:'fr',format:'Page {page} sur {pages}',numStyle:'1',start:5,font:'Helvetica',size:10,color:'#000000',margin:30})"); await pg.wait_for_timeout(800)
        pn = await dump('numeros'); t1 = txt(pn, 1, 1)
        check('Page 5 sur 12' in t1 and 'Page 16 sur 12' in txt(pn, 12, 12), 'numérotation « Page x sur n » démarrant à 5')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        await ev("PdfPages.stamp([0,1,2],{items:[{pos:'hl',text:'Rapport {titre}'},{pos:'hr',text:'Le {date}'},{pos:'fc',text:'{page}/{pages} é€'}],font:'Times',size:11,color:'#0000ff',margin:30,start:1})"); await pg.wait_for_timeout(800)
        ph = await dump('entetes'); t = txt(ph, 2, 2)
        check('Rapport Signets et liens' in t and '2/12 é€' in t and '2026' in t, 'en-tête/pied avec variables {titre} {date} {page} {pages}')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        await ev("PdfPages.rotate(90,[0])"); await pg.wait_for_timeout(500)
        await ev("PdfPages.numbers({idx:[0],pos:'fc',format:'{page}',numStyle:'I',start:3,font:'Helvetica',size:14,color:'#000000',margin:30})"); await pg.wait_for_timeout(700)
        pr2 = await dump('num-rot'); check('III' in txt(pr2), 'numéro correctement posé sur une page tournée')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600); await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        await ev("PdfPages.watermark({idx:[0,1],kind:'text',text:'COPIE é',size:80,angle:45,opacity:.3,color:'#ff0000',font:'Helvetica',bold:true})"); await pg.wait_for_timeout(800)
        pw = await dump('filigrane'); check('COPI' in ''.join(txt(pw, 1, 1).split()) and 'COPI' not in ''.join(txt(pw, 3, 3).split()), 'filigrane texte sur les pages 1-2 seulement')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8Dwn4EIwDiqkL4KAQBl2wQCa5ZyTgAAAABJRU5ErkJggg==')
        open(f'{OUT}/logo.png', 'wb').write(png)
        await ev("async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));await PdfPages.watermark({idx:[0],kind:'image',file:new File([b],'l.png',{type:'image/png'}),size:30,angle:0,opacity:.5})}", base64.b64encode(png).decode()); await pg.wait_for_timeout(800)
        await dump('filigrane-image'); await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)
        await ev("PdfPages.background({idx:[0],kind:'color',color:'#ffeb3b'})"); await pg.wait_for_timeout(900)
        pb = await dump('fond')
        sh('pdftoppm', '-r', '20', '-png', '-f', '1', '-l', '1', pb, f'{OUT}/fond')
        from PIL import Image
        im = Image.open(f'{OUT}/fond-01.png').convert('RGB'); c = im.getpixel((3, 3))
        check(c[0] > 240 and c[1] > 220 and c[2] < 90, f'arrière-plan jaune derrière le contenu {c}, texte conservé : ' + str('Chapitre 1' in txt(pb)))
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(600)

        print('— Signets')
        await ev("PdfPages.bookmarks.add('Mon signet',4)"); await pg.wait_for_timeout(300)
        await ev("PdfPages.bookmarks.edit(l=>{l[l.length-1].level=1;l[l.length-1].title='Sous é'},'x')")
        pbk = await dump('signets')
        from pypdf import PdfReader
        o = PdfReader(pbk).outline
        flat = []
        def walk(x, d=0):
            for e in x:
                if isinstance(e, list): walk(e, d + 1)
                else: flat.append((d, e.title, PdfReader(pbk).get_destination_page_number(e)))
        walk(o); check(any(t == 'Sous é' for _, t, _ in flat) and len(flat) >= 13, f'signets écrits dans le PDF ({len(flat)}, dont « Sous é » niveau {[d for d,t,_ in flat if t=="Sous é"]})')
        await ev('PdfPages.remove([0])'); await pg.wait_for_timeout(700)
        pbk2 = await dump('signets-suppr'); r2 = PdfReader(pbk2)
        check(len(r2.pages) == 11 and not any(getattr(e, 'title', '') == 'Chapitre 1' for e in r2.outline if not isinstance(e, list)), 'signet de la page supprimée retiré')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(700)
        check('Sous é' in await ev('PdfPages.bookmarks.cur().map(b=>b.title).join("|")'), 'annuler restaure les signets')
        await ev("PdfPages.bookmarks.edit(l=>{l.length=0},'vider')"); await pg.wait_for_timeout(200)
        await ev('PdfPages.bookmarks.fromHeadings()'); await pg.wait_for_timeout(2500)
        nh = await ev('PdfPages.bookmarks.cur().length'); check(nh >= 12, f'signets à partir des titres ({nh})')
        await ev("PdfEd.showPanel('bookmarks')"); await pg.wait_for_timeout(300)
        check(await ev("document.querySelectorAll('.pg-bm').length") == nh, 'panneau Signets affiché')
        await ev("document.querySelector('.pg-bm .pg-bm-t').click()")

        print('— Livret / N-up / aplatir')
        await ev("PdfPages.layout({mode:'nup',per:4,format:'A4',orient:'auto',margin:18,gap:8,border:true,order:'row'})"); await pg.wait_for_timeout(1500)
        pu = await dump('nup4'); check(await npages() == 3, 'N-up 4 par feuille : 12 pages → 3 feuilles')
        check('Chapitre 1' in txt(pu, 1, 1) and 'Chapitre 4' in txt(pu, 1, 1), 'contenu des pages sur la feuille')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(900); check(await npages() == 12, 'annuler le N-up')
        await ev("PdfPages.layout({mode:'booklet',format:'A4',orient:'landscape',margin:10,gap:0})"); await pg.wait_for_timeout(1500)
        pl = await dump('livret'); check(await npages() == 6, 'livret : 12 pages → 6 faces')
        t = txt(pl, 1, 1); check('Chapitre 12' in t and 'Chapitre 1' in t.replace('Chapitre 12', ''), 'première face : 12 | 1')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(900)
        await ev("PdfEd.annots.add({type:'rect',page:0,x:100,y:100,w:50,h:30,stroke:'#f00',lw:2});PdfEd.history.commit('r')")
        await ev("PdfPages.flatten([0,1],100)"); await pg.wait_for_timeout(2500)
        pf = await dump('aplati'); check(txt(pf, 1, 1).strip() == '' and 'Chapitre 3' in txt(pf, 3, 3) and await ev('PdfEd.annots.all().filter(a=>PdfEd.state.pages.slice(0,2).some(p=>p.id===a.page)).length') == 0, 'aplatissement des pages 1-2 en images (texte retiré, annotations incrustées)')
        sh('pdfimages', '-list', pf); check('image' in sh('pdfimages', '-list', pf).stdout, 'images présentes dans le PDF')
        await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(900); check(await ev('PdfEd.annots.all().filter(a=>a.page===PdfEd.state.pages[0].id).length') == 1, 'annuler l’aplatissement restaure les annotations')

        print('— Rendu pdf.js du résultat final')
        await ev("PdfPages.numbers({idx:[0],pos:'fc',format:'{page}',numStyle:'1',start:1,font:'Helvetica',size:10,color:'#000000',margin:30})"); await pg.wait_for_timeout(800)
        okr = await ev("async()=>{const b=await PdfEd.buildBytes();const lib=await Formats.loadPdfJs();const d=await lib.getDocument({data:b}).promise;const p=await d.getPage(1);const cv=document.createElement('canvas');const vp=p.getViewport({scale:.3});cv.width=vp.width;cv.height=vp.height;await p.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;return d.numPages===12}")
        check(okr, 'relecture pdf.js du PDF final')


        print('— PDF atypiques (pages tournées / formats mixtes / scanné / formulaire / gros)')
        from pypdf import PdfReader, PdfWriter
        from pypdf.generic import RectangleObject
        r = PdfReader(FIX + 'formats-mixtes.pdf'); w = PdfWriter()
        for k, pgx in enumerate(r.pages):
            w.add_page(pgx)
            if k % 2 == 0: w.pages[-1].rotate(90 * (1 + k % 3))
        w.pages[0].cropbox = RectangleObject([20, 30, w.pages[0].mediabox.right - 40, w.pages[0].mediabox.top - 50])
        w.write(OUT + '/atypique.pdf')
        big = PdfWriter()
        base = PdfReader(FIX + 'texte-simple.pdf')
        for _ in range(150): big.add_page(base.pages[0])
        big.write(OUT + '/gros.pdf')
        STEPS = [
            ('rotate', "PdfPages.rotate(90,[0,1])"), ('dup', "PdfPages.duplicate([0])"), ('rev', "PdfPages.reverse()"), ('move', "PdfPages.move([0],2)"),
            ('blank', "PdfPages.blank({at:1,format:'A4',orient:'same',count:1,ref:0})"), ('del', "PdfPages.remove([0])"),
            ('crop', "PdfPages.crop([0,1],{t:20,b:20,l:20,r:20})"), ('autocrop', "PdfPages.autoCrop([0,1])"), ('resize', "PdfPages.resize(PdfEd.state.pages.map(p=>p.index),595.28,841.89,{scale:true})"),
            ('num', "PdfPages.numbers({idx:PdfEd.state.pages.map(p=>p.index),pos:'fr',format:'Page {page} sur {pages}',numStyle:'1',start:1,font:'Helvetica',size:10,color:'#000000',margin:20})"),
            ('wm', "PdfPages.watermark({idx:PdfEd.state.pages.map(p=>p.index),kind:'text',text:'TEST',size:60,angle:30,opacity:.3,color:'#00aa00',font:'Times',bold:false,tile:true})"),
            ('bg', "PdfPages.background({idx:[0,1],kind:'color',color:'#eeeeee'})"),
            ('nup', "PdfPages.layout({mode:'nup',per:6,format:'A4',orient:'auto',margin:10,gap:5,border:true,order:'col'})"),
            ('booklet', "PdfPages.layout({mode:'booklet',format:'same',orient:'landscape',margin:5,gap:0,rtl:true})"),
            ('flat', "PdfPages.flatten([0],72)"), ('heads', "PdfPages.bookmarks.fromHeadings()"),
            ('split', "PdfPages.split({mode:'every',n:2},false).then(f=>f.length)"), ('extract', "PdfPages.extract([0],{download:false}).then(f=>f.bytes.length)")]
        for nom, fichier in [('formats-mixtes.pdf', FIX + 'formats-mixtes.pdf'), ('atypique (tournées+cropbox)', OUT + '/atypique.pdf'), ('scanné', FIX + 'scanne.pdf'), ('formulaire', FIX + 'formulaire.pdf'), ('images-tableaux', FIX + 'images-tableaux.pdf'), ('accents', FIX + 'accents.pdf')]:
            await ev("PdfEd.forceClose && PdfEd.forceClose()"); await pg.wait_for_timeout(300)
            await ev(OPEN, B64(fichier)); await pg.wait_for_timeout(400)
            if await pg.query_selector('.dlg .btn.primary'): await pg.click('.dlg .btn.primary')
            await pg.wait_for_function('PdfEd.isOpen() && PdfEd.state.pages.length>0 && !PdfEd.state.busy'); await pg.wait_for_timeout(500)
            n_init = await npages(); bad = []; q = 0
            for st, code in STEPS:
                try:
                    await ev(code); await pg.wait_for_timeout(350)
                    path = f'{OUT}/s.pdf'; open(path, 'wb').write(base64.b64decode(await ev(SAVE)))
                    c = sh('qpdf', '--check', path)
                    if 'No syntax or stream encoding errors' not in c.stdout + c.stderr or c.returncode not in (0, 3): bad.append(st + ':qpdf')
                    if sh('pdfinfo', path).returncode: bad.append(st + ':pdfinfo')
                except Exception as e: bad.append(st + ':' + str(e)[:80])
            check(not bad, f'{nom} : {len(STEPS)} opérations enchaînées sans erreur' + (' — ' + ', '.join(bad) if bad else ''))
            for _ in range(60):
                if not await ev('PdfEd.history.canUndo()'): break
                await ev('PdfEd.history.undo()'); await pg.wait_for_timeout(250)
            check(await npages() == n_init, f'{nom} : tout annuler → {n_init} pages')
        await ev("PdfEd.forceClose && PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ev(OPEN, B64(OUT + '/gros.pdf')); await pg.wait_for_timeout(400)
        if await pg.query_selector('.dlg .btn.primary'): await pg.click('.dlg .btn.primary')
        await pg.wait_for_function('PdfEd.isOpen() && PdfEd.state.pages.length>0 && !PdfEd.state.busy', timeout=60000)
        t0 = time.time()
        await ev("PdfPages.reverse()"); await ev("PdfPages.numbers({idx:PdfEd.state.pages.map(p=>p.index),pos:'fc',format:'{page}/{pages}',numStyle:'1',start:1,font:'Helvetica',size:9,color:'#000000',margin:20})")
        await ev("PdfPages.remove(PdfEd.state.pages.filter(p=>p.index%2).map(p=>p.index))"); await pg.wait_for_timeout(500)
        check(await npages() == 75 and time.time() - t0 < 60, f'document de 150 pages : inverser + numéroter + supprimer paires en {time.time()-t0:.1f}s')
        await dump('gros')
        print('— PDF protégé')
        await ev("PdfEd.forceClose && PdfEd.forceClose()"); await pg.wait_for_timeout(300)
        await ev(OPEN, B64(FIX + 'protege.pdf')); await pg.wait_for_timeout(1500)
        check(not await ev('PdfEd.isOpen() && PdfEd.state.pages.length>0'), 'PDF protégé : refusé proprement (pas de plantage)')
        for d in await pg.query_selector_all('.dlg .btn'): await d.click(); break

        real = [e for e in errs if 'favicon' not in e]
        check(not real, 'zéro erreur console' + (' : ' + ' | '.join(real[:4]) if real else ''))
        await b.close()
    if srv: srv.terminate()
    print(f'\n{ok} OK, {fail} échec(s) — fichiers : {OUT}')
    sys.exit(1 if fail else 0)

asyncio.run(main())
