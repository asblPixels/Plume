"""Scan express : un clic lance la caméra et le flash, la photo se prend seule, la page est redressée,
puis « Terminer et enregistrer le PDF » télécharge le PDF.

Usage : python3 tests/scan_express.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, shutil
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME') or shutil.which('chromium') or '/usr/bin/google-chrome'
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

# caméra simulée : une feuille blanche légèrement inclinée sur une table sombre, avec un flash pilotable
FAKE = """()=>{
  const c=document.createElement('canvas');c.width=960;c.height=720;const x=c.getContext('2d');
  const paint=()=>{x.fillStyle='#3a3530';x.fillRect(0,0,960,720);x.fillStyle='#fafafa';x.beginPath();x.moveTo(250,90);x.lineTo(700,110);x.lineTo(720,650);x.lineTo(230,630);x.closePath();x.fill();
    x.fillStyle='#222';for(let i=0;i<14;i++)x.fillRect(290,160+i*30,320+(i%3)*30,8);requestAnimationFrame(paint);};paint();
  window.__torch=[];
  navigator.mediaDevices.getUserMedia=async()=>{const s=c.captureStream(15),t=s.getVideoTracks()[0];
    t.getCapabilities=()=>({torch:true});t.applyConstraints=async k=>{window.__torch.push(k.advanced[0].torch);};return s;};
}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(bypass_csp=True, accept_downloads=True, viewport={'width': 1200, 'height': 1000})
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1')")
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        await pg.evaluate(FAKE)
        await pg.evaluate("DocumentScanner.open()")
        dlg = pg.locator('.scanner-dialog')
        await dlg.get_by_role('button', name='⚡ Scan express').click()
        await pg.wait_for_function("document.querySelectorAll('.scanner-pages button').length>=1", timeout=20000)
        check(True, 'photo prise automatiquement')
        check(await pg.evaluate("window.__torch[0]===true"), 'flash allumé automatiquement')
        check(await dlg.get_by_role('button', name='Éteindre le flash').is_visible(), 'bouton flash visible')
        await pg.wait_for_function("/page\\(s\\) prête/.test(document.querySelector('.scanner-dialog [role=status]').textContent)", timeout=20000)
        w = await pg.evaluate("(()=>{const c=document.querySelector('.scanner-preview');return [c.width,c.height]})()")
        check(w[1] > w[0], f'page redressée au format de la feuille {w}')
        async with pg.expect_download() as d:
            await dlg.get_by_role('button', name='Terminer et enregistrer le PDF').click()
        f = await d.value
        path = await f.path(); data = open(path, 'rb').read()
        check(f.suggested_filename.startswith('Scan ') and f.suggested_filename.endswith('.pdf'), f'PDF enregistré ({f.suggested_filename})')
        check(data[:5] == b'%PDF-', 'fichier PDF valide')
        check(await pg.evaluate("!document.querySelector('.scanner-dialog video').srcObject"), 'caméra et flash coupés après enregistrement')
        check(not errs, f'aucune erreur de page {errs[:2]}')
        await b.close()
    print(f'\n{ok} vérifications réussies, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
