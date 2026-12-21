"""Nouveautés publiques et À propos : aucune lecture de notes techniques."""
import asyncio, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME)
        ctx = await browser.new_context(viewport={'width': 1400, 'height': 900}, service_workers='block')
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page()
        errors, notes = [], []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('request', lambda r: notes.append(r.url) if '/docs/notes-de-version/' in r.url else None)
        await pg.goto(BASE + '/')
        # Le moteur Playwright de wait_for_function utilise eval, interdit par la CSP.
        # Évaluer directement la disponibilité, avec une borne explicite et sans bypass CSP.
        for _ in range(300):
            if await pg.evaluate("() => performance.getEntriesByName('plume-editeur-pret').length > 0 && !!App.docId"):
                break
            await asyncio.sleep(.1)
        else:
            raise AssertionError('Document initial non disponible après 30 s')
        ver = await pg.evaluate("App.VERSION")
        await pg.locator('#tabbar .tab.file').click()
        await pg.locator('#backstage [data-bs=about]').click()
        about = await pg.locator('.about').inner_text()
        assert 'Version ' + ver in about and 'Bien démarrer' in about and 'Remerciements' in about
        assert 'Périmètre de validation' not in about and 'AGENT_MAP' not in about
        assert await pg.locator('.about-news').count() == 0
        await pg.locator('#backstage .bs-back').click()
        await pg.locator('#tabbar .tab[data-tab=aide]').click()
        await pg.click('#ribbon [data-cmd=nouveautes]')
        assert 'Nouveautés de Plume ' + ver in await pg.locator('.dlg').inner_text()
        assert await pg.locator('.plume-news li').count() == 5
        assert 'Traduction du document' in await pg.locator('.plume-news').inner_text()
        assert not notes, notes
        assert not errors, errors
        await browser.close()
    print('OK : À propos et Nouveautés, contenu public sans notes internes.')

asyncio.run(main())
