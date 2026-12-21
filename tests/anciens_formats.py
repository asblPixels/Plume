"""Anciens formats lus par Plume sans logiciel à installer (OpenOffice 1, AbiWord, Word 2003 XML, ePub)
et « Enregistrer » qui propose tous les formats de sortie (Ctrl+S, disquette).

Usage : python3 tests/anciens_formats.py   (serveur Plume sur PLUME_URL)
"""
import asyncio, base64, io, os, sys, zipfile
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

def zipper(entries, first=None):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        if first: z.writestr(first[0], first[1], compress_type=zipfile.ZIP_STORED)
        for n, d in entries.items(): z.writestr(n, d)
    return buf.getvalue()

OO = 'xmlns:office="http://openoffice.org/2000/office" xmlns:text="http://openoffice.org/2000/text" xmlns:style="http://openoffice.org/2000/style" xmlns:fo="http://www.w3.org/1999/XSL/Format"'
SXW = zipper({'content.xml': f'<?xml version="1.0"?><office:document-content {OO} office:version="1.0"><office:automatic-styles><style:style style:name="T1" style:family="text"><style:properties fo:font-weight="bold"/></style:style></office:automatic-styles><office:body><text:h text:level="1">Rapport annuel</text:h><text:p>Texte <text:span text:style-name="T1">important</text:span> ici.</text:p><text:unordered-list><text:list-item><text:p>Premier point</text:p></text:list-item></text:unordered-list></office:body></office:document-content>'},
             ('mimetype', 'application/vnd.sun.xml.writer'))
ABW = '<?xml version="1.0"?><abiword><section><p style="Heading 1">Compte rendu</p><p>Réunion du <c props="font-weight:bold">lundi</c>.</p><table><cell props="left-attach:0; top-attach:0"><p>A1</p></cell><cell props="left-attach:1; top-attach:0"><p>B1</p></cell></table></section></abiword>'
W03 = '<?xml version="1.0"?><w:wordDocument xmlns:w="http://schemas.microsoft.com/office/word/2003/wordml"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Facture</w:t></w:r></w:p><w:p><w:r><w:rPr><w:i/></w:rPr><w:t>Montant dû</w:t></w:r><w:r><w:t> : 25 €</w:t></w:r></w:p></w:body></w:wordDocument>'
EPUB = zipper({'META-INF/container.xml': '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/c.opf"/></rootfiles></container>',
               'OEBPS/c.opf': '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><manifest><item id="a" href="ch1.xhtml"/><item id="b" href="ch2.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
               'OEBPS/ch1.xhtml': '<html><body><h1>Chapitre 1</h1><p>Il était une fois.</p></body></html>',
               'OEBPS/ch2.xhtml': '<html><body><h1>Chapitre 2</h1><p>La suite.</p><script>alert(1)</script></body></html>'}, ('mimetype', 'application/epub+zip'))

OPEN = "async ([d, n]) => { const b = Uint8Array.from(atob(d), c => c.charCodeAt(0)); App.dirty = false; return App.openFile(new File([b], n)); }"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900}, bypass_csp=True, accept_downloads=True)
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(900)
        print('— Anciens formats')
        for nom, data, attendus, html in [('rapport.sxw', SXW, ['Rapport annuel', 'important', 'Premier point'], ['<h1', '<b>|font-weight']),
                                         ('cr.abw', ABW.encode(), ['Compte rendu', 'lundi', 'A1', 'B1'], ['<h1', '<b>', '<table']),
                                         ('facture.xml', W03.encode(), ['Facture', 'Montant dû : 25 €'], ['<h1', '<i>']),
                                         ('livre.epub', EPUB, ['Chapitre 1', 'Il était une fois.', 'Chapitre 2', 'La suite.'], ['<h1'])]:
            await ev(OPEN, [base64.b64encode(data).decode(), nom]); await pg.wait_for_timeout(500)
            t = await ev("Ed.editor.innerText"); h = await ev("Ed.editor.innerHTML")
            import re
            check(all(a in t for a in attendus) and all(re.search(x, h) for x in html), f'{nom} : texte et structure ({t[:50].strip()!r}…)')
            ui = await ev("document.body.innerText")
            check('LibreOffice' not in ui and 'installer' not in ui.lower(), f'{nom} : aucune invitation à installer un autre logiciel')
        check('alert' not in await ev("Ed.editor.innerHTML"), 'ePub : scripts retirés')

        print('— Enregistrer : tous les formats')
        await ev("App.dirty = false; App.newDoc('blank', true).then(() => 0)"); await pg.wait_for_timeout(300)
        await ev("window.__types = null; window.showSaveFilePicker = async o => { window.__types = o.types.map(t => Object.values(t.accept)[0][0]); throw new DOMException('x', 'AbortError'); }; 0")
        await pg.keyboard.press('Control+s'); await pg.wait_for_timeout(500)
        types = await ev("window.__types")
        check(types and types[0] == '.docx' and {'.odt', '.pdf', '.rtf', '.doc', '.html', '.md', '.txt'} <= set(types), f'Ctrl+S : la fenêtre du système propose tous les formats {types}')
        await ev("delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; 0")
        await pg.click('#qatSave, [data-cmd=save]') if await pg.locator('#qatSave, [data-cmd=save]').count() else await pg.keyboard.press('Control+s')
        await pg.wait_for_selector('#enregType', timeout=5000)
        opts = await ev("[...document.querySelectorAll('#enregType option')].map(o => o.value)")
        check(len(opts) >= 9 and opts[0] == 'docx', f'sans fenêtre du système : liste « Type » dans Plume ({len(opts)} formats)')
        await pg.select_option('#enregType', 'odt'); await pg.fill('#enregNom', 'Courrier école')
        async with pg.expect_download() as dl:
            await pg.click('.dlg .btn.primary')
        d = await dl.value
        check(d.suggested_filename == 'Courrier école.odt', 'fichier enregistré au format choisi : ' + d.suggested_filename)
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
