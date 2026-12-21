"""Démarrage : logo/version, aucune vidéo ni délai, disparition lorsque Plume est prêt."""
import asyncio, os, shutil
from playwright.async_api import async_playwright

URL = os.environ.get('PLUME_URL', 'http://127.0.0.1:8780').rstrip('/') + '/'
HTML = """<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'"><meta name="application-version" content="8.2.0"><body><script src="js/splash.js"></script>"""

async def main():
    async with async_playwright() as p:
        executable = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('google-chrome-stable') or shutil.which('chromium')
        browser = await p.chromium.launch(**({'executable_path': executable} if executable else {}))
        for mode in ('no-preference', 'reduce'):
            ctx = await browser.new_context(reduced_motion=mode, service_workers='block')
            await ctx.route('**/splash-logo-test.html', lambda route: route.fulfill(content_type='text/html; charset=utf-8', body=HTML))
            page = await ctx.new_page()
            requests, errors = [], []
            page.on('request', lambda r: requests.append(r.url))
            page.on('pageerror', lambda e: errors.append(str(e)))
            await page.goto(URL + 'splash-logo-test.html')
            splash = page.locator('#plumeSplash')
            if mode == 'no-preference':
                assert await splash.is_visible()
                assert await splash.locator('img').get_attribute('src') == 'icons/favicon.svg'
                assert await splash.locator('#psVersion').inner_text() == '8.2.0'
                assert await splash.locator('video, audio, button').count() == 0
                assert await splash.evaluate("e => getComputedStyle(e).pointerEvents") == 'none'
                await page.reload()
            assert await splash.count() == 0
            assert not any('.mp4' in url for url in requests), requests
            assert not errors, errors
            await ctx.close()

        # Le vrai démarrage : pas de suppression artificielle du splash par le test.
        ctx = await browser.new_context(service_workers='block')
        await ctx.add_init_script("localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        page = await ctx.new_page()
        requests, errors = [], []
        page.on('request', lambda r: requests.append(r.url))
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto(URL + '?new')
        for _ in range(600):
            if await page.evaluate("() => performance.getEntriesByName('plume-editeur-pret').length > 0"):
                break
            await asyncio.sleep(.1)
        else:
            raise AssertionError('Éditeur non prêt après 60 s')
        await page.locator('#plumeSplash').wait_for(state='detached', timeout=1000)
        assert await page.evaluate("() => !!App.docId && Ed.editor.isContentEditable")
        assert not any('.mp4' in url for url in requests), requests
        assert not errors, errors
        await ctx.close()
        await browser.close()
        print('OK : logo et version, aucune vidéo, CSP conservée, éditeur prêt sans délai de présentation.')

asyncio.run(main())
