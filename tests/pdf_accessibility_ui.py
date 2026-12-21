"""Corrections guidées dans l’éditeur réel, export et annulation."""
import asyncio, os, shutil, base64, io
from playwright.async_api import async_playwright
from pypdf import PdfReader

async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CHROME') or shutil.which('chromium'))
  page=await browser.new_page(bypass_csp=True,viewport={'width':1400,'height':950})
  await page.add_init_script("sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  await page.goto(os.environ.get('PLUME_URL','http://localhost:8769')+'/?new=1')
  await page.wait_for_function("typeof App!=='undefined' && !!App.docId")
  await page.evaluate('''async()=>{
   const L=PDFLib,d=await L.PDFDocument.create();d.addPage().drawText('Contenu conserve');
   d.setTitle('Titre initial');d.catalog.set(L.PDFName.of('Lang'),L.PDFString.of('fr'));
   const figure=d.context.register(d.context.obj({Type:'StructElem',S:'Figure',Pg:d.getPage(0).ref,Alt:L.PDFString.of('Description initiale')}));
   d.catalog.set(L.PDFName.of('StructTreeRoot'),d.context.obj({Type:'StructTreeRoot',K:[figure]}));
   d.catalog.set(L.PDFName.of('MarkInfo'),d.context.obj({Marked:true}));
   d.getForm().createTextField('reference').setText('KEEP-82');
   await PdfEd.open(new File([await d.save()],'accessible.pdf',{type:'application/pdf'}));
  }''')
  await page.evaluate("void PdfEd.run('po.accessibility')")
  await page.locator('#pdfA11yTitle').fill('Nouveau titre')
  await page.locator('#pdfA11yLanguage').select_option('fr-BE')
  await page.locator('[data-figure-id="0"]').fill('Une photographie de la classe')
  await page.locator('.dlg-f').last.get_by_role('button',name='Appliquer les corrections').click()
  await page.wait_for_function('!PdfEd.state.busy && PdfEd.state.dirty')
  data=await page.evaluate("async()=>{const b=await PdfEd.buildBytes();let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);}")
  reader=PdfReader(io.BytesIO(base64.b64decode(data)));root=reader.trailer['/Root']
  assert reader.metadata.title=='Nouveau titre'
  assert root['/Lang']=='fr-BE'
  assert root['/StructTreeRoot']['/K'][0].get_object()['/Alt']=='Une photographie de la classe'
  assert 'Contenu conserve' in reader.pages[0].extract_text()
  assert reader.get_fields()['reference']['/V']=='KEEP-82'
  await page.evaluate('PdfEd.history.undo()')
  await page.wait_for_function('!PdfEd.state.busy')
  await page.evaluate("void PdfEd.run('po.accessibility')")
  assert await page.locator('#pdfA11yTitle').input_value()=='Titre initial'
  assert await page.locator('[data-figure-id="0"]').input_value()=='Description initiale'
  await page.locator('.dlg-f').last.get_by_role('button',name='Annuler',exact=True).click()
  assert not errors,errors
  await browser.close()
 print('OK : corrections PDF, export indépendant pypdf, contenu et formulaire préservés, annulation réelle.')
asyncio.run(main())
