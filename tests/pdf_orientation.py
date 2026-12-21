"""Régression PDF 4.0.2 : orientation, rotations, ordre, annuler/rétablir et export.
Serveur Plume requis : PLUME_URL (défaut http://localhost:8765).
Dépendances de test : playwright, pypdf ; Chromium système ou Playwright.
"""
import asyncio, base64, io, os, shutil
from pathlib import Path
from playwright.async_api import async_playwright
from pypdf import PdfReader

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(**({'executable_path': shutil.which('chromium')} if shutil.which('chromium') else {}))
        ctx = await browser.new_context(bypass_csp=True, viewport={'width':1500,'height':1000},has_touch=True)
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        page = await ctx.new_page()
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        await page.goto(os.environ.get('PLUME_URL','http://localhost:8765')+'/?new=1')
        await page.wait_for_function("typeof PdfPages !== 'undefined' && typeof App !== 'undefined'")
        await page.evaluate('''async()=>{
          const d=await PDFLib.PDFDocument.create();
          for(let i=0;i<3;i++){const p=d.addPage(i===1?[500,300]:[300,500]);p.setRotation(PDFLib.degrees(i===1?90:i===2?180:0));p.drawText('Page '+(i+1),{x:30,y:100,size:20});}
          const form=d.getForm();const field=form.createTextField('reference');field.setText('REF-402');field.addToPage(d.getPage(0),{x:30,y:150,width:120,height:25});
          await PdfEd.open(new File([await d.save()],'orientation.pdf',{type:'application/pdf'}));
          PdfEd.annots.add({type:'text',page:0,x:35,y:40,w:100,text:'Note conservee',color:'#185ABD',size:12});
          PdfEd.history.commit('Annotation de test');
        }''')
        await page.wait_for_function('!PdfEd.state.busy && PdfEd.state.pages.length===3')
        rotations = lambda: page.evaluate('PdfEd.state.pages.map(p=>p.rotate)')
        ids = await page.evaluate('PdfEd.state.pages.map(p=>p.id)')
        assert await rotations()==[0,90,180]
        await page.evaluate("PdfPages.orientation('toggle',[0]);")
        await page.evaluate("PdfPages.orientation('toggle',[0]);")
        assert await rotations()==[0,90,180], 'Deux alternances doivent restaurer la rotation initiale'
        await page.evaluate("PdfPages.orientation('portrait',[0,1,2])")
        assert await rotations()==[0,90,180], 'Portrait doit respecter l’orientation déjà affichée'
        await page.evaluate("PdfPages.orientation('landscape',[0,1,2])")
        assert await rotations()==[90,180,270]
        await page.evaluate("PdfPages.orientation('landscape',[0,1,2])")
        assert await rotations()==[90,180,270], 'L’orientation demandée doit être idempotente'
        await page.evaluate("PdfPages.orientation('toggle',[0])")
        assert await rotations()==[0,180,270]
        await page.evaluate('PdfPages.rotate(90,[0])'); assert (await rotations())[0]==90
        await page.evaluate('PdfPages.rotate(-90,[0])'); assert (await rotations())[0]==0
        await page.evaluate('PdfEd.history.undo()'); assert (await rotations())[0]==90
        await page.evaluate('PdfEd.history.redo()'); assert (await rotations())[0]==0
        # Le clavier déplace la miniature sélectionnée, sans supprimer une page.
        await page.locator('.pe-th').first.focus()
        await page.keyboard.press('Alt+ArrowDown')
        await page.wait_for_function('(ids)=>PdfEd.state.pages[0].id===ids[1]',arg=ids)
        assert await page.evaluate('PdfEd.state.pages.map(p=>p.id)')==[ids[1],ids[0],ids[2]]
        # Glisser-déposer HTML5 avec un indicateur d’insertion avant la première page.
        await page.evaluate('''()=>{
          const cards=document.querySelectorAll('.pe-th'), source=cards[2], target=cards[0], r=target.getBoundingClientRect(), transfer=new DataTransfer();
          source.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:transfer}));
          target.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:r.x+10,clientY:r.y+2}));
          target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:r.x+10,clientY:r.y+2}));
        }''')
        await page.wait_for_function('(id)=>PdfEd.state.pages[0].id===id',arg=ids[2])
        assert await page.evaluate('PdfEd.state.pages.map(p=>p.id)')==[ids[2],ids[1],ids[0]]
        # Déplacement tactile réel via la poignée, puis annulation.
        grip=page.locator('.pe-th .pg-grip').nth(2)
        await grip.scroll_into_view_if_needed()
        source=await grip.bounding_box(); target=await page.locator('.pe-th').first.bounding_box()
        cdp=await ctx.new_cdp_session(page)
        await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':source['x']+8,'y':source['y']+8}]})
        await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':target['x']+10,'y':target['y']+5}]})
        await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        await page.wait_for_function('(id)=>PdfEd.state.pages[0].id===id',arg=ids[0])
        assert await page.evaluate('PdfEd.state.pages.map(p=>p.id)')==[ids[0],ids[2],ids[1]]
        await page.evaluate('PdfEd.history.undo()')
        assert await page.evaluate('PdfEd.state.pages.map(p=>p.id)')==[ids[2],ids[1],ids[0]]
        # Un ordre invalide et une cible périmée ne doivent jamais retirer une page.
        assert await page.evaluate("async()=>{try{await PdfPages.reorder([0,0,1]);return false;}catch{return true;}}")
        await page.evaluate("PdfPages.moveIds([PdfEd.state.pages[0].id],'inexistante',false)")
        assert await page.evaluate('PdfEd.state.pages.length')==3
        # Export réel relu avec un moteur indépendant.
        encoded=await page.evaluate("async()=>{const b=await PdfEd.buildBytes();let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);}")
        data=base64.b64decode(encoded); pdf=PdfReader(io.BytesIO(data),strict=True)
        assert len(pdf.pages)==3
        for i,n in enumerate([3,2,1]): assert 'Page '+str(n) in pdf.pages[i].extract_text()
        assert [p.rotation for p in pdf.pages]==[270,180,0]
        assert pdf.get_fields()['reference']['/V']=='REF-402'
        assert 'Note conservee' in pdf.pages[2].extract_text()
        assert not errors, errors
        print('OK : portrait/paysage, rotations horaire et antihoraire, annuler/rétablir, clavier, glisser-déposer, ordre invalide, texte, formulaire et annotation conservés à l’export.')
        await browser.close()

asyncio.run(main())
