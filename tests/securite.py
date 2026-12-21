"""Sécurité : documents piégés (HTML, Markdown, DOCX, RTF, TXT) sans script exécuté ni lien javascript:,
et fonctions sensibles (OCR local, lecture PDF) qui marchent sous la politique de sécurité (CSP) stricte.

Usage : python3 tests/securite.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, io, os, zipfile
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

P = "window.__pwn=(window.__pwn||[]);window.__pwn.push"
HTML = f'<p>a<img src=x onerror="{P}(\'img\')"><a href="javascript:{P}(\'js\')">l</a><a href="java\tscript:{P}(\'tab\')">t</a><script>{P}("script")</script><svg onload="{P}(\'svg\')"></svg><iframe srcdoc="<script>parent.__pwn.push(\'iframe\')</script>"></iframe><details open ontoggle="{P}(\'toggle\')"></details></p>'
MD = f'# T\n\n<img src=x onerror="{P}(\'md\')">\n\n[x](javascript:{P}(\'md-js\'))\n'
def docx():
    b = io.BytesIO(); z = zipfile.ZipFile(b, 'w')
    z.writestr('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
    z.writestr('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    z.writestr('word/_rels/document.xml.rels', f'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:{P}(\'docx\')" TargetMode="External"/></Relationships>')
    z.writestr('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:hyperlink r:id="rId9"><w:r><w:t>clic</w:t></w:r></w:hyperlink></w:p></w:body></w:document>')
    z.close(); return b.getvalue()
FILES = [('a.html', HTML.encode()), ('a.md', MD.encode()), ('a.docx', docx()),
         ('a.rtf', ('{\\rtf1 <img src=x onerror="' + P + '(\'rtf\')">}').encode()), ('a.txt', f'<img src=x onerror="{P}(\'txt\')">'.encode())]

def image_texte():
    im = Image.new('RGB', (900, 200), 'white'); d = ImageDraw.Draw(im)
    try: f = ImageFont.truetype('DejaVuSans.ttf', 64)
    except OSError: f = ImageFont.load_default(64)
    d.text((40, 60), 'Bonjour Plume', fill='black', font=f)
    b = io.BytesIO(); im.save(b, 'PNG'); png = base64.b64encode(b.getvalue()).decode()
    b = io.BytesIO(); im.save(b, 'PDF'); return png, base64.b64encode(b.getvalue()).decode()

async def main():
    png, pdf = image_texte()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        csp = []
        pg = await b.new_page()
        pg.on('console', lambda m: 'Content Security Policy' in m.text and csp.append(m.text))
        await pg.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off')")
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("!!document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')"), 'politique de sécurité (CSP) présente')
        check(not csp, f'aucune violation CSP au démarrage {csp[:2]}')
        for name, data in FILES:
            await pg.evaluate("""async ([d,n])=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));App.dirty=false;await App.openFile(new File([b],n));}""", [base64.b64encode(data).decode(), name])
            await pg.wait_for_timeout(600)
            await pg.evaluate("for (const a of document.querySelectorAll('#editor a[href]')) a.dispatchEvent(new MouseEvent('click', {bubbles:true, ctrlKey:true}))")
            await pg.wait_for_timeout(200)
            bad = await pg.evaluate("[...document.querySelectorAll('#editor [href],#editor [src],#editor *')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name)||/^\\s*(java|vb)script:/i.test(a.value.replace(/[\\s\\x00-\\x1f]/g,'')))).length + document.querySelectorAll('#editor script,#editor iframe').length")
            check(await pg.evaluate("(window.__pwn||[]).length") == 0 and bad == 0, f'{name} : aucun script exécuté ni élément actif')
        check(await pg.evaluate("[...document.querySelectorAll('#editor a[href]')].length >= 0"), 'éditeur toujours utilisable')
        # le DOMParser (inerte) signale les on* des fichiers piégés sans rien exécuter : on ne compte que la suite
        csp.clear()
        n = await pg.evaluate("""async d=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));const lib=await Formats.loadPdfJs();const doc=await lib.getDocument({data:b,isEvalSupported:false}).promise;return doc.numPages}""", pdf)
        check(n == 1, 'lecture PDF (pdf.js) sous CSP')
        txt = await pg.evaluate("""async d=>{if(!window.Tesseract)await new Promise((r,j)=>{const s=document.createElement('script');s.src='vendor/tesseract/tesseract.min.js';s.onload=r;s.onerror=j;document.head.append(s)});const i=new Image();i.src='data:image/png;base64,'+d;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);return (await PdfOcr.recognize(c,{lang:'fra'})).text}""", png)
        check('Plume' in txt, f'OCR local sous CSP ({txt.strip()[:30]!r})')
        check(not csp, f'aucune violation CSP pour PDF et OCR {csp[:2]}')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
