"""Plume 5.5 : perspective, tonalité, PDF compact/Lettre et annulation sans perte."""
import asyncio,io,os,tempfile,shutil
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from pypdf import PdfReader
from playwright.async_api import async_playwright

async def main():
 with tempfile.TemporaryDirectory() as folder:
  # Texture : permet de vérifier réellement la réduction du PDF, pas un fond vide.
  im=Image.effect_noise((2400,1800),65).convert('RGB');draw=ImageDraw.Draw(im)
  draw.polygon([(360,180),(2040,270),(2160,1620),(240,1530)],fill='#D8D8D8',outline='#34465C')
  draw.rectangle((750,650,1600,1000),fill='#A0A0A0')
  font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',48) if Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf').exists() else ImageFont.load_default(size=48)
  draw.text((480,350),'Document photographié',font=font,fill='#143250')
  draw.text((480,440),'Exemple — Plume 5.5',font=font,fill='#34465C')
  path=Path(folder)/'perspective.png';im.save(path)
  async with async_playwright() as p:
   browser=await p.chromium.launch(**({'executable_path':shutil.which('chromium')} if shutil.which('chromium') else {}))
   ctx=await browser.new_context(bypass_csp=True, viewport={'width':1400,'height':1100},device_scale_factor=2,accept_downloads=True)
   await ctx.add_init_script("sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
   page=await ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto(os.environ.get('PLUME_URL','http://127.0.0.1:8767')+'/?new=1');await page.evaluate('DocumentScanner.open()')
   d=page.locator('.scanner-dialog')
   async def idle():await page.wait_for_function("![...document.querySelectorAll('.scanner-dialog button')].find(b=>b.textContent==='Importer des photos').disabled")
   async def upload():
    await d.locator('input[type=file]').first.set_input_files(str(path));await idle()
   async def coords(points):
    for i,(x,y) in enumerate(points):
     await d.locator(f'#scanner-corner-{i}-x').fill(str(x));await d.locator(f'#scanner-corner-{i}-y').fill(str(y))
   await upload();assert await d.locator('.scanner-pages button').count()==1
   initial=await d.locator('canvas').evaluate('(c)=>[c.width,c.height]')
   await d.get_by_role('button',name='Régler la perspective',exact=True).click()
   await coords([(15,10),(10,85),(90,90),(85,15)])
   await d.get_by_role('button',name='Appliquer le redressement',exact=True).click();await idle()
   assert 'dans l’ordre' in await d.locator('[role=status]').inner_text()
   assert await d.locator('canvas').evaluate('(c)=>[c.width,c.height]')==initial
   await coords([(15,10),(85,15),(90,90),(10,85)])
   if os.environ.get('PLUME_CAPTURE'):await d.locator('canvas').screenshot(path=os.environ['PLUME_CAPTURE'])
   await d.get_by_role('button',name='Appliquer le redressement',exact=True).click();await idle()
   corrected=await d.locator('canvas').evaluate('(c)=>[c.width,c.height]');assert corrected!=initial
   await d.get_by_role('button',name='Annuler la retouche',exact=True).click();await idle()
   assert await d.locator('canvas').evaluate('(c)=>[c.width,c.height]')==initial
   await d.get_by_role('button',name='Rétablir la retouche',exact=True).click();await idle()
   assert await d.locator('canvas').evaluate('(c)=>[c.width,c.height]')==corrected
   pixel="(c)=>c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[0]"
   before=await d.locator('canvas').evaluate(pixel)
   await d.locator('#scanner-brightness').evaluate("i=>{i.value=-20;i.dispatchEvent(new Event('input',{bubbles:true}));}")
   after=await d.locator('canvas').evaluate(pixel);assert after<before
   await d.get_by_role('button',name='Appliquer les réglages',exact=True).click();await idle()
   assert abs(await d.locator('canvas').evaluate(pixel)-after)<5
   await d.locator('#scanner-paper').select_option('letter')
   async def pdf():
    await d.get_by_role('button',name='Créer le PDF',exact=True).click();await idle()
    async with page.expect_download() as downloaded:await d.get_by_role('button',name='Télécharger le PDF',exact=True).click()
    return Path(await (await downloaded.value).path()).read_bytes()
   balanced=await pdf();a=PdfReader(io.BytesIO(balanced),strict=True)
   assert tuple(map(float,[a.pages[0].mediabox.width,a.pages[0].mediabox.height]))==(792,612)
   await d.locator('#scanner-quality').select_option('compact')
   assert await d.get_by_role('button',name='Télécharger le PDF',exact=True).is_disabled()
   compact=await pdf();b=PdfReader(io.BytesIO(compact),strict=True)
   assert len(compact)<len(balanced)
   assert max(b.pages[0].images[0].image.size)<=1600
   assert max(a.pages[0].images[0].image.size)>1600
   # Annuler l’import pendant le décodage doit garder les pages déjà présentes.
   await page.evaluate("()=>{window.originalBitmap=createImageBitmap;window.createImageBitmap=async(...args)=>{await new Promise(r=>setTimeout(r,150));return originalBitmap(...args);};}")
   await d.locator('input[type=file]').first.set_input_files([str(path)]*4)
   await d.get_by_role('button',name='Annuler le traitement',exact=True).click();await idle()
   assert await d.locator('.scanner-pages button').count()<5
   assert 'annulé' in await d.locator('[role=status]').inner_text()
   await page.evaluate('()=>{window.createImageBitmap=window.originalBitmap;}')
   count=await d.locator('.scanner-pages button').count()
   # Annulation de création : pas de PDF partiel publié et aucune page supprimée.
   await page.evaluate("()=>{window.originalCreate=PDFLib.PDFDocument.create;PDFLib.PDFDocument.create=async(...args)=>{const doc=await originalCreate(...args),embed=doc.embedJpg.bind(doc);doc.embedJpg=async(...v)=>{await new Promise(r=>setTimeout(r,200));return embed(...v);};return doc;};}")
   await d.locator('#scanner-paper').select_option('a4')
   await d.get_by_role('button',name='Créer le PDF',exact=True).click()
   await d.get_by_role('button',name='Annuler le traitement',exact=True).click();await idle()
   assert await d.get_by_role('button',name='Télécharger le PDF',exact=True).is_disabled()
   assert await d.locator('.scanner-pages button').count()==count
   assert not errors,errors
   print('OK : perspective invalide rejetée, redressement, historique, tonalité, Lettre, PDF compact et annulations sans perte.')
   await browser.close()

asyncio.run(main())
