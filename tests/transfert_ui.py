"""QR local, consentement et téléchargement dans la véritable UI. --smoke sans réseau RTC."""
import argparse, asyncio, os, shutil
from playwright.async_api import async_playwright
BASE=os.environ.get('PLUME_URL','http://localhost:8769').rstrip('/')
INIT="sessionStorage.setItem('plume-splash','1');localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');"

async def main(smoke):
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CHROME') or shutil.which('chromium'),args=['--allow-loopback-in-peer-connection'])
  context=await browser.new_context(bypass_csp=True,viewport={'width':1366,'height':900})
  await context.add_init_script(INIT)
  pc=await context.new_page();errors=[];pc.on('pageerror',lambda e: errors.append(str(e)))
  print('Navigation Plume',flush=True)
  await pc.goto(BASE+'/?new=1');await pc.wait_for_function("typeof App!=='undefined' && !!App.docId")
  assert await pc.evaluate('typeof PlumeTransferCore')=='undefined'
  print('Éditeur prêt',flush=True)
  await pc.evaluate("Backstage.open('home')")
  print('Accueil prêt',flush=True)
  await pc.locator('[data-act=transfer-document]').click()
  print('Fenêtre transfert ouverte',flush=True)
  await pc.get_by_role('button',name='Recevoir un document',exact=True).click()
  print('Création QR demandée',flush=True)
  await pc.locator('.transfer-qr svg').wait_for()
  offer=await pc.locator('.plume-transfert textarea[readonly]').input_value()
  # Décodage indépendant par jsQR du dessin SVG réellement présenté.
  print('QR affiché, décodage en cours',flush=True)
  decoded=await pc.evaluate('''async()=>{const svg=document.querySelector('.transfer-qr svg');const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));try{const image=new Image();image.src=url;await image.decode();const c=document.createElement('canvas');c.width=Math.round(svg.getBoundingClientRect().width);c.height=Math.round(svg.getBoundingClientRect().height);const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(image,0,0,c.width,c.height);const data=g.getImageData(0,0,c.width,c.height);return jsQR(data.data,data.width,data.height)?.data;}finally{URL.revokeObjectURL(url)}}''')
  assert decoded==offer
  # Modes clair et sombre : les contrôles du dialogue restent lisibles même
  # si le thème du système diffère, et le QR compact est encore décodable.
  for theme in ('light', 'dark'):
   await pc.evaluate("theme=>App.applyTheme(theme)",theme)
   await pc.get_by_text('Afficher le lien à copier',exact=True).click()
   await pc.get_by_text('Options avancées · coller un code ou un lien',exact=True).click()
   result=await pc.evaluate('''() => {
    const rgb=s=>s.match(/[\\d.]+/g).slice(0,3).map(Number);
    const lum=s=>rgb(s).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
    const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const dialog=document.querySelector('.plume-transfert');
    const controls=[...dialog.querySelectorAll('button:not(:disabled), textarea, summary')].filter(e=>e.getBoundingClientRect().width);
    return controls.map(e=>{const s=getComputedStyle(e),bg=e.matches('summary')?getComputedStyle(dialog).backgroundColor:s.backgroundColor;return {text:e.textContent||e.getAttribute('aria-label'),ratio:contrast(s.color,bg)}});
   }''')
   assert all(x['ratio']>=4.5 for x in result), (theme,result)
   await pc.get_by_text('Afficher le lien à copier',exact=True).click()
   await pc.get_by_text('Options avancées · coller un code ou un lien',exact=True).click()
  width=await pc.locator('.transfer-qr svg').evaluate('(e)=>e.getBoundingClientRect().width')
  assert 0<width<=320.5,width
  await pc.get_by_role('button',name='Agrandir le QR',exact=True).click()
  assert await pc.locator('.transfer-qr svg').evaluate('(e)=>e.getBoundingClientRect().width')>width
  await pc.get_by_role('button',name='Réduire le QR',exact=True).click()
  assert abs(await pc.locator('.transfer-qr svg').evaluate('(e)=>e.getBoundingClientRect().width')-width)<1
  await pc.evaluate("App.applyTheme('light')")
  print('QR relu, vérification caméra',flush=True)
  if smoke:
   # Une caméra qui arrive après fermeture doit être arrêtée ; aucun micro demandé.
   await pc.evaluate("()=>{navigator.mediaDevices.getUserMedia=constraints=>{window.captureConstraints=constraints;return new Promise(r=>window.resolveCamera=r)}}")
   print('Début caméra différée',flush=True)
   await pc.get_by_role('button',name='Scanner le QR de l’autre appareil',exact=True).click()
   print('Clic caméra effectué',flush=True)
   assert await pc.evaluate('window.captureConstraints.audio===false')
   await pc.locator('.plume-transfert').get_by_role('button',name='Fermer',exact=True).click()
   await pc.evaluate("window.cameraStopped=false;window.resolveCamera({getTracks:()=>[{stop:()=>window.cameraStopped=true}]})")
   await pc.wait_for_function('window.cameraStopped')
  else:
   phone=await context.new_page();phone.on('pageerror',lambda e: errors.append(str(e)))
   await phone.goto(BASE+'/?new=1'+offer[offer.index('#'):])
   await phone.locator('.transfer-qr svg').wait_for()
   assert '#echanger=' not in phone.url
   answer=await phone.locator('.plume-transfert textarea[readonly]').input_value()
   await pc.get_by_text('Options avancées · coller un code ou un lien',exact=True).click()
   await pc.locator('.plume-transfert textarea:not([readonly])').fill(answer)
   await pc.get_by_role('button',name='Utiliser ce code',exact=True).click()
   for page in [pc,phone]:
    await page.wait_for_function("!![...document.querySelectorAll('.plume-transfert button')].find(b=>b.textContent==='Les six chiffres sont identiques'&&!b.disabled)")
   assert await pc.locator('.transfer-sas').inner_text()==await phone.locator('.transfer-sas').inner_text()
   for page in [pc,phone]:await page.get_by_role('button',name='Les six chiffres sont identiques',exact=True).click()
   await phone.locator('.plume-transfert input[type=file]').set_input_files({'name':'test-plume.txt','mimeType':'text/plain','buffer':b'Copie locale verifiee 82'})
   await phone.get_by_role('button',name='Envoyer le document choisi',exact=True).click()
   await pc.get_by_role('button',name='Accepter',exact=True).wait_for()
   assert await pc.locator('.plume-transfert a[download]').count()==0
   await pc.get_by_role('button',name='Accepter',exact=True).click()
   link=pc.locator('.plume-transfert a[download]');await link.wait_for()
   async with pc.expect_download() as downloaded: await link.click()
   download=await downloaded.value
   assert download.suggested_filename=='test-plume.txt'
   with open(await download.path(),'rb') as f:assert f.read()==b'Copie locale verifiee 82'
   assert 'reçu et vérifié' in await phone.locator('.plume-transfert').inner_text()
   for page in [pc,phone]:await page.locator('.plume-transfert').get_by_role('button',name='Fermer',exact=True).click()
  assert not errors,errors
  await browser.close()
 print('OK : QR généré/décodé et caméra tardive arrêtée.' if smoke else 'OK : téléphone–PC réel, double confirmation, consentement et copie téléchargée identique.')

if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--smoke',action='store_true');args=parser.parse_args();asyncio.run(main(args.smoke))
