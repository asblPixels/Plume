"""Contrôle automatisé de la sortie « PDF/A-1b (basique) » de Plume (V8-17, contrôles de base).

Ce n'est PAS une validation veraPDF : on vérifie les exigences PDF/A-1b les plus souvent manquées,
sur le fichier final produit par Plume (PdfEd.buildBytes) :
  - XMP : pdfaid:part = 1, pdfaid:conformance = B, dc:title / xmp:ModifyDate cohérents avec le dictionnaire Info ;
  - OutputIntent GTS_PDFA1 avec profil ICC valide (en-tête « acsp », N = 3) ;
  - identifiant /ID dans le trailer, pas de chiffrement, pas de flux d'objets ni de table xref compressée (PDF 1.4) ;
  - en-tête binaire (commentaire de 4 octets > 127) ;
  - pas de JavaScript, d'action de lancement, de fichiers joints, ni de transparence (/SMask, /CA < 1) ;
  - polices : toutes incorporées, sinon Plume doit le SIGNALER à l'utilisateur (liste des polices).
Usage : PLUME_URL=http://127.0.0.1:8765 python3 tests/pdfa_controle.py
"""
import asyncio, base64, io, os, re, sys
from playwright.async_api import async_playwright
from pypdf import PdfReader
from pypdf.generic import IndirectObject

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('PLUME_URL', 'http://localhost:8765') + '/'
ok = fail = 0


def check(c, msg):
    global ok, fail
    print(('  OK   ' if c else '  ÉCHEC ') + msg, flush=True); ok += bool(c); fail += (not c)


def polices_non_incorporees(r):
    out, vus = set(), set()
    def res(d):
        if not d or id(d) in vus: return
        vus.add(id(d))
        for f in (d.get('/Font') or {}).values():
            f = f.get_object(); st = f.get('/Subtype')
            if st == '/Type3': continue
            desc = f
            if st == '/Type0': desc = f['/DescendantFonts'][0].get_object()
            fd = desc.get('/FontDescriptor')
            fd = fd.get_object() if fd else None
            if not fd or not any(k in fd for k in ('/FontFile', '/FontFile2', '/FontFile3')): out.add(str(f.get('/BaseFont')).lstrip('/'))
        for x in (d.get('/XObject') or {}).values():
            x = x.get_object()
            if x.get('/Subtype') == '/Form': res(x.get('/Resources'))
    for p in r.pages:
        res(p.get('/Resources'))
        for a in p.get('/Annots') or []:
            ap = a.get_object().get('/AP')
            if ap and '/N' in ap:
                n = ap['/N'].get_object()
                if hasattr(n, 'get') and n.get('/Subtype') == '/Form': res(n.get('/Resources'))
    return sorted(out)


def controle(data):
    """→ dict nom → (booléen, détail)"""
    r = PdfReader(io.BytesIO(data)); root = r.trailer['/Root']; res = {}
    xmp = root.get('/Metadata'); x = xmp.get_object().get_data().decode('utf-8', 'replace') if xmp else ''
    part = re.search(r'pdfaid:part>\s*(\d)|pdfaid:part="(\d)"', x); conf = re.search(r'pdfaid:conformance>\s*(\w)|pdfaid:conformance="(\w)"', x)
    res['XMP pdfaid part 1 / conformance B'] = (bool(part and conf and (part.group(1) or part.group(2)) == '1' and (conf.group(1) or conf.group(2)) == 'B'), '')
    info = r.trailer.get('/Info'); info = info.get_object() if info else {}
    t = re.search(r'<dc:title>.*?<rdf:li[^>]*>(.*?)</rdf:li>', x, re.S)
    res['titre XMP = titre Info'] = (bool(t) and t.group(1) == str(info.get('/Title', '')), f"{t and t.group(1)!r} / {info.get('/Title')!r}")
    md = re.search(r'<xmp:ModifyDate>(.*?)</xmp:ModifyDate>', x); im = str(info.get('/ModDate', ''))
    def pdfdate(s):   # D:20261213224455Z ou D:20261213224455+01'00' → 2026-12-13T22:44:55
        m = re.match(r"D:(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)", s); return m and '%s-%s-%sT%s:%s:%s' % m.groups()
    res['date de modification XMP = Info'] = (bool(md) and pdfdate(im) is not None and md.group(1).startswith(pdfdate(im)), f'{md and md.group(1)} / {im}')
    ois = root.get('/OutputIntents') or []
    good = False
    for oi in ois:
        oi = oi.get_object()
        if oi.get('/S') == '/GTS_PDFA1' and '/DestOutputProfile' in oi:
            icc = oi['/DestOutputProfile'].get_object(); d = icc.get_data()
            good = d[36:40] == b'acsp' and icc.get('/N') == 3
    res['OutputIntent GTS_PDFA1 + profil ICC valide'] = (good, '')
    res['identifiant /ID dans le trailer'] = ('/ID' in r.trailer, '')
    res['pas de chiffrement'] = (not r.is_encrypted, '')
    res['pas de flux d’objets ni de xref compressée'] = (b'/ObjStm' not in data and b'/XRef' not in data, '')
    res['en-tête binaire'] = (len(data) > 20 and sum(1 for c in data.split(b'\n', 2)[1][1:5] if c > 127) == 4, repr(data[:20]))
    names = root.get('/Names'); names = names.get_object() if names else {}
    res['ni JavaScript ni fichiers joints ni ouverture automatique'] = ('/JavaScript' not in names and '/EmbeddedFiles' not in names and '/OpenAction' not in root and b'/JavaScript' not in data and b'/Launch' not in data, '')
    res['pas de transparence (SMask, CA < 1)'] = (b'/SMask' not in data and not re.search(rb'/(CA|ca)\s+0?\.\d', data), '')
    res['polices'] = (polices_non_incorporees(r), '')
    return res


OPEN = """async d=>{const b=Uint8Array.from(atob(d[0]),c=>c.charCodeAt(0));App.openFile(new File([b],d[1],{type:'application/pdf'}),null,null,{pdfMode:'edit'});return 1}"""
OCTETS = "(b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s)})"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        ctx = await b.new_context(bypass_csp=True, viewport={'width': 1400, 'height': 900})
        await ctx.add_init_script("localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); pg.set_default_timeout(30000); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        for nom, attendu_polices in (('texte-simple.pdf', False), ('images-tableaux.pdf', None)):
            print('— ' + nom, flush=True)
            src = open(ROOT + '/tests/fixtures/pdf/' + nom, 'rb').read()
            await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(700)
            await pg.evaluate(OPEN, [base64.b64encode(src).decode(), nom])
            await pg.wait_for_function("PdfEd.isOpen && PdfEd.isOpen() && PdfEd.state.pages.length>0 && !PdfEd.state.busy")
            await pg.evaluate("(()=>{PdfEd.run('po.pdfa');return 1})()"); await pg.wait_for_timeout(400)
            await pg.click('.dlg .btn:has-text("Appliquer")')
            await pg.wait_for_function("!PdfEd.state.busy"); await pg.wait_for_timeout(600)
            hint = await pg.evaluate("(document.querySelector('.pe-hint')||{}).innerText||''")
            # une annotation ajoutée ensuite : le fichier final reste cohérent (dates, pas de flux d'objets)
            await pg.evaluate("PdfEd.annots.add({type:'text',page:0,x:72,y:72,w:200,text:'Note ajoutée'});PdfEd.history.commit('Note')")
            out = base64.b64decode(await pg.evaluate("PdfEd.buildBytes().then(" + OCTETS + ")"))
            open(os.environ.get('PLUME_TMP', '/tmp') + '/pdfa-' + nom, 'wb').write(out)
            res = controle(out)
            for k, (v, det) in res.items():
                if k == 'polices':
                    if v: check(all(f.split('+')[-1] in hint for f in v), 'polices non incorporées (%s) signalées à l’utilisateur' % ', '.join(v))
                    else: check(True, 'toutes les polices sont incorporées')
                else: check(v, k + (f' ({det})' if det and not v else ''))
        check(not errs, 'aucune erreur JavaScript %s' % errs[:3])
        await b.close()
    print(f'\n{ok} réussis, {fail} échec(s)')
    sys.exit(1 if fail else 0)

asyncio.run(main())
