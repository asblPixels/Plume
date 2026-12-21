"""Publipostage : les champs de fusion survivent à l'enregistrement en .docx.
Export : vrais champs Word MERGEFIELD (w:fldSimple) ; import .docx : champs de fusion Plume (.pl-merge),
y compris un MERGEFIELD écrit par Word en w:fldChar/w:instrText.

Usage : python3 tests/publipostage_docx.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, io, os, re, sys, zipfile
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

BUILD = """async () => { const b = await App.buildDocx(); const u = new Uint8Array(await b.arrayBuffer()); let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }"""
OPEN = """async d => { const u = Uint8Array.from(atob(d), c => c.charCodeAt(0));
  const r = await Formats.open(new File([u], 'lettre.docx'), { registerImage: b => Ed.registerImage(b) });
  const t = document.createElement('div'); t.innerHTML = r.html;
  return [...t.querySelectorAll('.pl-merge')].map(s => [s.dataset.merge, s.textContent, s.getAttribute('contenteditable')]); }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, bypass_csp=True, service_workers='block')
        await ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1200)
        await ev("Backstage.close()")
        await ev("""(() => { Ed.editor.innerHTML = '<p>Bonjour <b>x</b></p>'; const p = Ed.editor.querySelector('p'); p.innerHTML = 'Bonjour ';
            const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            Merge.insertField('Prénom'); document.execCommand('insertText', false, ' '); Merge.insertField('Code postal'); document.execCommand('insertText', false, ', votre dossier.'); })()""")
        n = await ev("Ed.editor.querySelectorAll('.pl-merge').length")
        check(n == 2, f'deux champs de fusion insérés ({n})')

        print('— Export .docx')
        data = base64.b64decode(await ev(BUILD))
        xml = zipfile.ZipFile(io.BytesIO(data)).read('word/document.xml').decode('utf-8')
        instrs = re.findall(r'<w:fldSimple w:instr="([^"]*)"', xml)
        check(any(re.search(r'MERGEFIELD Prénom\b', i) for i in instrs), f'MERGEFIELD Prénom exporté ({instrs})')
        check(any('MERGEFIELD &quot;Code postal&quot;' in i for i in instrs), 'nom avec espace entre guillemets')
        check('«Prénom»' in xml and 'votre dossier' in xml, 'résultat affiché «Prénom» et texte autour conservés')
        try:
            from docx import Document
            d = Document(io.BytesIO(data)); check('Bonjour' in d.paragraphs[0].text, 'python-docx relit le fichier')
        except ImportError: pass

        print('— Import .docx (aller-retour)')
        got = await ev(OPEN, base64.b64encode(data).decode())
        check([g[0] for g in got] == ['Prénom', 'Code postal'], f'champs relus comme champs de fusion Plume : {got}')
        check(all(g[1] == '«' + g[0] + '»' and g[2] == 'false' for g in got), 'non modifiables, affichés «Nom»')

        print('— Import d’un MERGEFIELD Word (fldChar / instrText)')
        word = xml.replace('<w:body>', '<w:body><w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> MERGEFIELD  Ville  \\* MERGEFORMAT </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>«Ville»</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>', 1)
        buf = io.BytesIO(); zin = zipfile.ZipFile(io.BytesIO(data))
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
            for it in zin.infolist(): z.writestr(it, word if it.filename == 'word/document.xml' else zin.read(it.filename))
        got = await ev(OPEN, base64.b64encode(buf.getvalue()).decode())
        check(got and got[0][0] == 'Ville' and got[0][1] == '«Ville»', f'champ Word complexe relu : {got[:1]}')

        print('— Fusion après réouverture')
        await ev("""d => { const u = Uint8Array.from(atob(d), c => c.charCodeAt(0)); App.dirty = false; void App.openFile(new File([u], 'lettre.docx')); }""", base64.b64encode(data).decode())
        await pg.wait_for_timeout(1200)
        if await ev("!!document.querySelector('.dlg .btn')"):
            print('  (dialogue : ' + (await ev("document.querySelector('.dlg').innerText"))[:120].replace('\n', ' ') + ')')
            await ev("[...document.querySelectorAll('.dlg .btn')].find(b => /Ne pas|Continuer|Ouvrir/.test(b.textContent))?.click()"); await pg.wait_for_timeout(1200)
        check(await ev("Ed.editor.querySelectorAll('.pl-merge[data-merge]').length") == 2, 'les champs sont utilisables dans l’éditeur après ouverture')
        check(not errs, 'aucune erreur JavaScript' + (f' : {errs}' if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)')
    sys.exit(1 if fail else 0)

asyncio.run(main())
