"""Scanner V5 : import local, cadrage, rotation, PDF, partage et arrêt caméra.
Dépendances : playwright, Pillow, pypdf. PLUME_URL pointe sur l’application de test.
"""
import asyncio,io,os,tempfile,shutil
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from pypdf import PdfReader
from playwright.async_api import async_playwright

async def main():
 with tempfile.TemporaryDirectory() as folder:
  photos=[]
  for i in range(2):
   image=Image.new('RGB',(800,1100),'white');draw=ImageDraw.Draw(image)
   title=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',36) if Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf').exists() else ImageFont.load_default(size=36)
   body=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',23) if Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf').exists() else ImageFont.load_default(size=23)
   draw.text((65,75),'Document numérisé',font=title,fill='#143250')
   draw.text((65,140),'Exemple fictif — page '+str(i+1),font=body,fill='#526377')
   draw.line((65,200,730,200),fill='#2ea994',width=4)
   for y,text in [(270,'Objet : dossier de démonstration'),(340,'Référence : PLUME-EXEMPLE'),(420,'Ce document illustre la numérisation'),(460,'et le travail local dans Plume.'),(560,'Nom : _______________________'),(650,'Date : _______________________')]:draw.text((65,y),text,font=body,fill='#263748')
   draw.text((65,970),'EXEMPLE — SANS VALEUR',font=body,fill='#6b7280')
   path=Path(folder)/f'page-{i+1}.png';image.save(path);photos.append(str(path))
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],**({'executable_path':shutil.which('chromium')} if shutil.which('chromium') else {}))
   ctx=await browser.new_context(bypass_csp=True, viewport={'width':1100,'height':1000},accept_downloads=True)
   await ctx.add_init_script("sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');Object.defineProperty(navigator,'canShare',{value:()=>true});Object.defineProperty(navigator,'share',{value:async data=>{window.scannerShared=data.files[0].name;}});")
   page=await ctx.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
   await page.goto(os.environ.get('PLUME_URL','http://localhost:8767')+'/?new=1')
   await page.evaluate('DocumentScanner.open()')
   dialog=page.locator('.scanner-dialog');assert await dialog.count()==1
   await dialog.locator('input[type=file]').first.set_input_files(photos)
   await page.wait_for_function("document.querySelectorAll('.scanner-pages button').length===2 && !document.querySelector('.scanner-toolbar button').disabled")
   if os.environ.get('PLUME_CAPTURE'): await dialog.screenshot(path=os.environ['PLUME_CAPTURE'])
   original=await dialog.locator('canvas').evaluate('(c)=>[c.width,c.height]')
   await dialog.get_by_role('button',name='90° horaire ↻',exact=True).click()
   await page.wait_for_function('(old)=>document.querySelector(".scanner-preview").width>document.querySelector(".scanner-preview").height',arg=original)
   await dialog.get_by_role('button',name='Annuler la retouche',exact=True).click()
   await page.wait_for_function('document.querySelector(".scanner-preview").height>document.querySelector(".scanner-preview").width')
   await dialog.get_by_role('button',name='Rétablir la retouche',exact=True).click()
   await page.wait_for_function('document.querySelector(".scanner-preview").width>document.querySelector(".scanner-preview").height')
   canvas=dialog.locator('canvas');r=await canvas.bounding_box()
   await page.mouse.move(r['x']+r['width']*.15,r['y']+r['height']*.15);await page.mouse.down()
   await page.mouse.move(r['x']+r['width']*.75,r['y']+r['height']*.75);await page.mouse.up()
   await dialog.get_by_role('button',name='Recadrer la sélection',exact=True).click()
   await page.wait_for_function('!document.querySelector(".scanner-toolbar button").disabled')
   await dialog.get_by_role('button',name='Niveaux de gris',exact=True).click()
   await page.wait_for_function('!document.querySelector(".scanner-toolbar button").disabled')
   await dialog.get_by_role('button',name='Créer le PDF',exact=True).click()
   await dialog.get_by_role('button',name='Télécharger le PDF',exact=True).wait_for(state='visible')
   await page.wait_for_function("[...document.querySelectorAll('.scanner-dialog button')].some(b=>b.textContent==='Télécharger le PDF'&&!b.disabled)")
   async with page.expect_download() as downloaded:
    await dialog.get_by_role('button',name='Télécharger le PDF',exact=True).click()
   data=Path(await (await downloaded.value).path()).read_bytes();pdf=PdfReader(io.BytesIO(data),strict=True)
   assert len(pdf.pages)==2 and len(pdf.pages[0].images)==1
   await dialog.get_by_role('button',name='Partager / Envoyer',exact=True).click()
   assert await page.evaluate('window.scannerShared')=='Document numérisé.pdf'
   await dialog.get_by_role('button',name='Activer la caméra / webcam',exact=True).click()
   await page.wait_for_function('document.querySelector(".scanner-dialog video").videoWidth>0')
   await page.evaluate('window.scannerTrack=document.querySelector(".scanner-dialog video").srcObject.getVideoTracks()[0]')
   await dialog.get_by_role('button',name='Prendre la photo',exact=True).click()
   await page.wait_for_function("document.querySelectorAll('.scanner-pages button').length===3 && !document.querySelector('.scanner-toolbar button').disabled")
   assert await dialog.get_by_role('button',name='Modifier dans Plume',exact=True).is_disabled()
   await dialog.get_by_role('button',name='Créer le PDF',exact=True).click()
   await page.wait_for_function("[...document.querySelectorAll('.scanner-dialog button')].some(b=>b.textContent==='Modifier dans Plume'&&!b.disabled)")
   await dialog.get_by_role('button',name='Modifier et reconnaître le texte',exact=True).click()
   await page.wait_for_function('PdfEd.isOpen() && PdfEd.state.pages.length===3')
   assert await dialog.count()==0
   await page.locator('.dlg').wait_for()
   assert 'Reconnaissance de texte' in await page.locator('.dlg-h').inner_text()
   await page.locator('.dlg select').nth(0).select_option('fra')
   advanced=page.locator('.dlg details.po-advanced')
   resolution=advanced.locator('select')
   assert not await resolution.is_visible()
   await advanced.locator('summary').click()
   assert await resolution.is_visible()
   await resolution.select_option('150')
   assert await resolution.input_value()=='150'
   await page.locator('.dlg').get_by_role('button',name='Lancer l’OCR',exact=True).click()
   await page.wait_for_function("document.querySelector('#toast').textContent.includes('OCR terminé')",timeout=120000)
   assert 'document' in (await page.evaluate("async()=>{const t=await PdfEd.state.pages[0].pdf.getTextContent();return t.items.map(x=>x.str).join(' ')}")).lower()

   assert await page.evaluate('window.scannerTrack.readyState')=='ended'
   # Refus caméra, fichier invalide et protection de fermeture : aucun effacement silencieux.
   await page.evaluate('DocumentScanner.open()')
   await page.evaluate("()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Refus test','NotAllowedError')};}")
   await dialog.get_by_role('button',name='Activer la caméra / webcam',exact=True).click()
   await page.wait_for_function("document.querySelector('.scanner-dialog [role=status]').textContent.includes('refusée')")
   await dialog.locator('input[type=file]').first.set_input_files({'name':'invalide.png','mimeType':'image/png','buffer':b'pas une image'})
   await page.wait_for_function("document.querySelector('.scanner-dialog [role=status]').textContent.includes('non prise en charge')")
   assert await dialog.locator('.scanner-pages button').count()==0
   await dialog.locator('input[type=file]').first.set_input_files(photos[:1])
   await page.wait_for_function("document.querySelectorAll('.scanner-pages button').length===1 && !document.querySelector('.scanner-toolbar button').disabled")
   page.once('dialog',lambda d:d.dismiss())
   assert not await page.evaluate('DocumentScanner.requestClose()')
   assert await page.evaluate('DocumentScanner.hasUnsaved()')
   page.once('dialog',lambda d:d.accept())
   assert await page.evaluate('DocumentScanner.requestClose()')
   assert not await page.evaluate('DocumentScanner.isOpen()')
   mobile=await browser.new_context(bypass_csp=True, viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
   await mobile.add_init_script("sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
   phone=await mobile.new_page();await phone.goto(os.environ.get('PLUME_URL','http://localhost:8767')+'/?new=1')
   await phone.evaluate('DocumentScanner.open()')
   assert await phone.locator('.scanner-dialog input[capture=environment]').count()==1
   assert await phone.locator('.scanner-dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth+1')
   await phone.evaluate('DocumentScanner.requestClose()');await mobile.close()
   assert not errors,errors
   print('OK : import, cadrage, rotations, historique, PDF relu, OCR local réel, partage simulé, caméra simulée et refusée, fichier invalide, fermeture protégée et interface mobile.')
   await browser.close()

asyncio.run(main())
