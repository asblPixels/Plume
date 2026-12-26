"""Test de caractérisation de la mise en page : les documents de référence du dépôt doivent
garder la même pagination avant et après tout découpage de js/editor.js.

Usage :
  PLUME_URL=http://127.0.0.1:8765 CHROME=... python3 tests/mise_en_page_reference.py            → compare à la référence
  PLUME_URL=... CHROME=... python3 tests/mise_en_page_reference.py --ecrire                     → écrit la référence

La référence (tests/fixtures/mise-en-page-reference.json) enregistre, pour chaque document :
le nombre de feuilles et, pour chaque feuille, la hauteur et une empreinte du texte affiché.
"""
import asyncio, base64, hashlib, json, os, sys
from playwright.async_api import async_playwright

ICI = os.path.dirname(os.path.abspath(__file__))
CORPUS = os.path.join(ICI, 'fixtures', 'corpus', 'word')
REFERENCE = os.path.join(ICI, 'fixtures', 'mise-en-page-reference.json')
URL = os.environ.get('PLUME_URL', 'http://127.0.0.1:8765') + '/?new=1'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

async def mesurer(b, fichier):
    pg = await b.new_page(viewport={'width': 1300, 'height': 900})
    erreurs = []
    pg.on('pageerror', lambda e: erreurs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(700)
    data = base64.b64encode(open(os.path.join(CORPUS, fichier), 'rb').read()).decode()
    await pg.evaluate("""async ([d,n])=>{const b=Uint8Array.from(atob(d),c=>c.charCodeAt(0));App.dirty=false;await App.openFile(new File([b],n));}""", [data, fichier])
    await pg.wait_for_timeout(900)
    feuilles = await pg.evaluate("""()=>{
      const ed = document.getElementById('editor'), cartes = [...document.querySelectorAll('.page-card')];
      const blocs = [...ed.querySelectorAll('p,h1,h2,h3,h4,li,td,th')].filter(e => e.innerText && e.innerText.trim());
      return cartes.map(c => {
        const r = c.getBoundingClientRect();
        const dans = blocs.filter(e => { const b = e.getBoundingClientRect(); return b.top >= r.top && b.top < r.bottom; });
        return { h: Math.round(r.height), t: dans.map(e => e.innerText.replace(/\\s+/g, ' ').trim()).join('|') };
      });
    }""")
    await pg.close()
    return {
        'feuilles': len(feuilles),
        'pages': [{'hauteur': f['h'], 'empreinte': hashlib.sha256(f['t'].encode('utf-8')).hexdigest()[:16]} for f in feuilles],
        'erreurs': erreurs,
    }

async def main():
    fichiers = sorted(f for f in os.listdir(CORPUS) if f.endswith('.docx'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        resultats = {f: await mesurer(b, f) for f in fichiers}
        await b.close()
    erreurs = {f: r['erreurs'] for f, r in resultats.items() if r['erreurs']}
    if erreurs:
        print('ÉCHEC : erreurs JavaScript', erreurs); sys.exit(1)
    if '--ecrire' in sys.argv:
        open(REFERENCE, 'w', encoding='utf-8').write(json.dumps({f: {k: v for k, v in r.items() if k != 'erreurs'} for f, r in resultats.items()}, ensure_ascii=False, indent=1))
        print('référence écrite :', len(resultats), 'documents'); return
    ref = json.load(open(REFERENCE, encoding='utf-8'))
    ecarts = [f for f in resultats if {k: v for k, v in resultats[f].items() if k != 'erreurs'} != ref.get(f)]
    for f in ecarts: print('ÉCART', f, 'feuilles', resultats[f]['feuilles'], 'attendu', ref.get(f, {}).get('feuilles'))
    if ecarts: sys.exit(1)
    print('OK : pagination identique à la référence sur', len(resultats), 'documents')

asyncio.run(main())
