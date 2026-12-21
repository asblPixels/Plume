"""Parcours navigateur réels : certificat local et précontrôle d’accessibilité."""
import asyncio, os, shutil, datetime, subprocess
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from playwright.async_api import async_playwright

async def main():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'Plume browser regression')])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
        .serial_number(1).not_valid_before(now-datetime.timedelta(minutes=1))
        .not_valid_after(now+datetime.timedelta(days=1)).sign(key,hashes.SHA256()))
    identity = pkcs12.serialize_key_and_certificates(b'test',key,cert,None,serialization.BestAvailableEncryption(b'test'))
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=shutil.which('chromium') or os.environ.get('CHROME', '/usr/bin/google-chrome'))
        page = await browser.new_page(bypass_csp=True)
        await page.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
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
        await page.locator('.dlg-f').last.get_by_role('button',name='Annuler',exact=True).click()
        await page.evaluate("void PdfEd.run('po.sign')")
        await page.get_by_text('Signature et certificat',exact=True).wait_for()
        await page.locator('.dlg select').select_option('verify')
        await page.locator('.dlg').last.get_by_role('button',name='Continuer',exact=True).click()
        await page.get_by_text('Aucune signature détectée.',exact=False).wait_for()
        await page.locator('.dlg-f').last.get_by_role('button',name='OK',exact=True).click()
        original = await page.evaluate('Array.from(PdfEd.state.bytes)')
        await page.evaluate("void PdfEd.run('po.sign')")
        await page.locator('.dlg input[type=file]').set_input_files({'name':'test.p12','mimeType':'application/x-pkcs12','buffer':identity})
        await page.locator('.dlg input[type=password]').fill('test')
        async with page.expect_download() as downloaded:
            await page.locator('.dlg-f').last.get_by_role('button',name='Continuer',exact=True).click()
        download = await downloaded.value
        assert download.suggested_filename == 'test-signe.pdf'
        signed_path = await download.path()
        validation = subprocess.run(['pdfsig',signed_path],capture_output=True,text=True)
        assert 'Signature is Valid' in validation.stdout, validation.stdout+validation.stderr
        assert await page.evaluate('Array.from(PdfEd.state.bytes)') == original
        assert await page.evaluate('PdfEd.state.name') == 'test.pdf'
        # Refus avant copie vers un worker : ne pas doubler un fichier trop gros.
        await page.evaluate("""()=>{window.savedPdfBytes=PdfEd.state.bytes;PdfEd.state.bytes=new Uint8Array(33*1024*1024);window.workerCreated=false;window.originalWorker=window.Worker;window.Worker=class extends window.originalWorker {constructor(...args){super(...args);window.workerCreated=true}};}""")
        await page.evaluate("void PdfEd.run('po.sign')")
        await page.locator('.dlg select').select_option('verify')
        await page.locator('.dlg-f').last.get_by_role('button',name='Continuer',exact=True).click()
        await page.locator('#toast').filter(has_text='supérieur à 32 Mo').wait_for()
        assert not await page.evaluate('window.workerCreated')
        await page.evaluate('PdfEd.state.bytes=window.savedPdfBytes;window.Worker=window.originalWorker;delete window.savedPdfBytes;')
        # Une itération MAC malveillante doit rester annulable hors du fil UI.
        malicious = subprocess.run(['node','-e',
            "global.window=global;const f=require('./vendor/pdf-cert/forge.min.js');const b=require('fs').readFileSync(0);const a=f.asn1.fromDer(b.toString('latin1'));a.value[2].value[2].value=f.asn1.integerToDer(2147483647).getBytes();process.stdout.write(Buffer.from(f.asn1.toDer(a).getBytes(),'latin1'));"],
            input=identity,capture_output=True,check=True).stdout
        await page.evaluate("void PdfEd.run('po.sign')")
        await page.locator('.dlg input[type=file]').set_input_files({'name':'malicious.p12','mimeType':'application/x-pkcs12','buffer':malicious})
        await page.locator('.dlg input[type=password]').fill('test')
        await page.locator('.dlg-f').last.get_by_role('button',name='Continuer',exact=True).click()
        await page.locator('.dlg-h').filter(has_text='Signature locale de la copie…').wait_for()
        assert await page.evaluate('2+2') == 4, 'Le fil de l’interface doit rester disponible.'
        await page.locator('.dlg-f').last.get_by_role('button',name='Annuler',exact=True).click()
        await page.wait_for_function('!PdfEd.state.busy')
        assert await page.evaluate('Array.from(PdfEd.state.bytes)') == original
        for error_name in ['SecurityError', 'NotAllowedError']:
            await page.evaluate('''name=>{window.showSaveFilePicker=async()=>{throw new DOMException('Test de restriction',name)};window.targetDone=false;window.targetError=null;void App.choisirCible('docx',false).then(r=>{window.targetDone=true;window.targetResult=r}).catch(e=>window.targetError=String(e));}''', error_name)
            await page.locator('#enregNom').wait_for()
            await page.locator('.dlg-f').last.get_by_role('button',name='Annuler',exact=True).click()
            await page.wait_for_function('window.targetDone')
            assert await page.evaluate('window.targetResult===null && window.targetError===null')
        assert not errors, errors
        await browser.close()
    print('OK : précontrôle, signature navigateur validée par pdfsig, source préservée, certificat malveillant annulé sans bloquer l’interface et repli d’enregistrement.')

asyncio.run(main())
