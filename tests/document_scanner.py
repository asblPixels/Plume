"""Scanner V5 : import local, cadrage, rotation, PDF, partage et arrêt caméra.
Dépendances : playwright, Pillow, pypdf. PLUME_URL pointe sur l’application de test.
"""
import asyncio,io,os,tempfile
from pathlib import Path
from PIL import Image,ImageDraw
from pypdf import PdfReader
from playwright.async_api import async_playwright

async def main():
 with tempfile.TemporaryDirectory() as folder:
  photos=[]
  for i in range(2):
   image=Image.new('RGB',(800,1100),'white');ImageDraw.Draw(image).text((80,80),'Document exemple '+str(i+1),fill='black')
   path=Path(folder)/f'page-{i+1}.png';image.save(path);photos.append(str(path))
  async with async_playwright() as p:
   browser=await p.chromium.launch(executable_path='/usr/bin/chromium',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
   ctx=await browser.new_context(viewport={'width':1100,'height':1000},accept_downloads=True)
   await ctx.add_init_script("sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1');Object.defineProperty(navigator,'canShare',{value:()=>true});Object.defineProperty(navigator,'share',{value:async data=>{window.scannerShared=data.files[0].name;}});")
   page=await ctx.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
   await page.goto(os.environ.get('PLUME_URL','http://localhost:8767')+'/?new=1')
   await page.evaluate('DocumentScanner.open()')
   dialog=page.locator('.scanner-dialog');assert await dialog.count()==1
   await dialog.locator('input[type=file]').first.set_input_files(photos)
   await page.wait_for_function("document.querySelectorAll('.scanner-pages button').length===2 && !document.querySelector('.scanner-toolbar button').disabled")
   original=await dialog.locator('canvas').evaluate('(c)=>[c.width,c.height]')
   await dialog.get_by_role('button',name='Tourner de 90°',exact=True).click()
   await page.wait_for_function('(old)=>document.querySelector(".scanner-preview").width>document.querySelector(".scanner-preview").height',arg=original)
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
   await dialog.get_by_role('button',name='Modifier dans Plume',exact=True).click()
   await page.wait_for_function('PdfEd.isOpen() && PdfEd.state.pages.length===3')
   assert await dialog.count()==0
   assert await page.evaluate('window.scannerTrack.readyState')=='ended'
   assert not errors,errors
   print('OK : import de 2 photos, rotation, cadrage, gris, PDF relu, partage, prise de vue simulée et arrêt caméra à l’ouverture dans Plume.')
   await browser.close()

asyncio.run(main())
