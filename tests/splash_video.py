"""Vidéo réelle au démarrage : lecture, fin, son explicite, passage et repli."""
import asyncio,os,shutil
from playwright.async_api import async_playwright
URL=os.environ.get('PLUME_URL','http://127.0.0.1:8780').rstrip('/')+'/'

async def main():
 async with async_playwright() as p:
  # Chrome (codecs H264) d'abord : le Chromium libre des machines de compilation ne lit pas le MP4.
  executable=os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('google-chrome-stable') or shutil.which('chromium')
  browser=await p.chromium.launch(**({'executable_path':executable} if executable else {}))
  # Page minimale : le vrai splash et les vrais fichiers, sans dépendance au démarrage de l’éditeur.
  html='<meta charset="utf-8"><meta name="application-version" content="8.0.0"><body><div id="editor" contenteditable="true"></div><script src="js/splash.js"></script>'
  async def scenario(mode='normal'):
   ctx=await browser.new_context(reduced_motion='reduce' if mode=='reduce' else 'no-preference')
   await ctx.route('**/splash-video-test.html',lambda route:route.fulfill(content_type='text/html; charset=utf-8',body=html))
   if mode=='error':await ctx.route('**/Plume_Introduction_FX.mp4',lambda route:route.abort())
   if mode=='blocked':await ctx.add_init_script("HTMLMediaElement.prototype.play=()=>Promise.reject(new DOMException('Autoplay test','NotAllowedError'))")
   page=await ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto(URL+'splash-video-test.html')
   return ctx,page,errors
  ctx,page,errors=await scenario()
  await page.wait_for_function("(document.querySelector('#plumeSplash video')||{}).currentTime>.15")
  assert await page.locator('#plumeSplash video').evaluate('(v)=>v.muted&&v.playsInline&&v.videoWidth===1344')
  await page.get_by_role('button',name='Activer le son',exact=True).click()
  assert not await page.locator('video').evaluate('(v)=>v.muted')
  await page.get_by_role('button',name='Couper le son',exact=True).click()
  await page.locator('video').evaluate("v=>v.addEventListener('ended',()=>window.movieEnded=true)")
  await page.wait_for_selector('#plumeSplash',state='detached',timeout=14000)
  assert await page.evaluate('window.movieEnded===true'), 'Le splash doit se fermer à la fin réelle de la vidéo'
  await page.reload();assert await page.locator('#plumeSplash').count()==0
  assert not errors,errors;await ctx.close()
  for mode in ['error','blocked']:
   ctx,page,errors=await scenario(mode);await page.wait_for_selector('#plumeSplash',state='detached',timeout=5000);assert not errors,errors;await ctx.close()
  ctx,page,errors=await scenario();await page.get_by_role('button',name='Passer la présentation',exact=True).click();await page.wait_for_selector('#plumeSplash',state='detached');assert not errors,errors;await ctx.close()
  ctx,page,errors=await scenario();await page.keyboard.press('Escape');await page.wait_for_selector('#plumeSplash',state='detached');assert not errors,errors;await ctx.close()
  ctx,page,errors=await scenario('reduce');assert await page.locator('#plumeSplash').count()==0;assert not errors,errors;await ctx.close()
  ctx=await browser.new_context();await ctx.add_init_script("localStorage.setItem('plume-guide-vu','1');localStorage.setItem('plume-memoire-vu','1');")
  page=await ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto(URL)
  await page.wait_for_function("(document.querySelector('#plumeSplash video')||{}).currentTime>.15")
  await page.get_by_role('button',name='Passer la présentation',exact=True).click();await page.wait_for_selector('#plumeSplash',state='detached')
  await page.wait_for_function("typeof App!=='undefined' && !!App.docId");assert not errors,errors;await ctx.close()
  await browser.close();print('OK : lecture H264 réelle, son au clic, fin, session unique, passage, repli et animations réduites.')
asyncio.run(main())
