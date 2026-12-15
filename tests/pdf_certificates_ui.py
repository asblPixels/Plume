"""Parcours navigateur réels : certificat local et précontrôle d’accessibilité."""
import asyncio, os, shutil
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=shutil.which('chromium') or os.environ.get('CHROME', '/usr/bin/google-chrome'))
        page = await browser.new_page()
        await page.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1');")
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto(os.environ.get('PLUME_URL','http://localhost:8765')+'/?new=1')
        await page.wait_for_function("typeof PdfEd !== 'undefined' && typeof App !== 'undefined'")
        await page.evaluate("""async()=>{const d=await PDFLib.PDFDocument.create();d.addPage();await PdfEd.open(new File([await d.save()],'test.pdf',{type:'application/pdf'}));}""")
        await page.wait_for_function('!PdfEd.state.busy && PdfEd.state.open')
        await page.evaluate("void PdfEd.run('po.accessibility')")
        await page.get_by_text('Accessibilité du PDF',exact=True).last.wait_for()
        await page.get_by_text('Titre du document absent.',exact=False).wait_for()
        assert 'sans certification' in await page.locator('.dlg').last.inner_text()
        await page.locator('.dlg-f').last.get_by_role('button',name='Fermer',exact=True).click()
        await page.evaluate("void PdfEd.run('po.sign')")
        await page.get_by_text('Signature et certificat',exact=True).wait_for()
        await page.locator('.dlg select').select_option('verify')
        await page.locator('.dlg').last.get_by_role('button',name='Continuer',exact=True).click()
        await page.get_by_text('Aucune signature détectée.',exact=False).wait_for()
        await page.locator('.dlg-f').last.get_by_role('button',name='OK',exact=True).click()
        for error_name in ['SecurityError', 'NotAllowedError']:
            await page.evaluate('''name=>{window.showSaveFilePicker=async()=>{throw new DOMException('Test de restriction',name)};window.targetDone=false;window.targetError=null;void App.choisirCible('docx',false).then(r=>{window.targetDone=true;window.targetResult=r}).catch(e=>window.targetError=String(e));}''', error_name)
            await page.locator('#enregNom').wait_for()
            await page.locator('.dlg-f').last.get_by_role('button',name='Annuler',exact=True).click()
            await page.wait_for_function('window.targetDone')
            assert await page.evaluate('window.targetResult===null && window.targetError===null')
        assert not errors, errors
        await browser.close()
    print('OK : précontrôle et vérification chargés à la demande dans le véritable éditeur PDF.')

asyncio.run(main())
