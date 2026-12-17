'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
(async()=>{
 const manifest=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../version.json'),'utf8'));
 assert.ok(!manifest.files.some(f=>f.path==='Plume_Introduction_FX.mp4'),'La vidéo historique ne doit plus être distribuée');
 const events={},bytes=Uint8Array.from({length:256},(_,i)=>i),url='https://plume.test/Plume/Plume_Introduction_FX.mp4';let online=false,puts=0;
 const context={Request,Response,Headers,URL,Promise,Number,Error,location:{origin:'https://plume.test'},self:{registration:{scope:'https://plume.test/Plume/'},addEventListener:(name,fn)=>events[name]=fn},fetch:async()=>{if(!online)throw Error('offline');return new Response(bytes.slice(10,20),{status:206});},caches:{match:async()=>new Response(bytes,{headers:{'Content-Type':'video/mp4'}}),open:async()=>({put:async()=>{puts++;}})}};
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../sw.js'),'utf8'),context);
 async function request(range){let response;events.fetch({request:new Request(url,{headers:range?{Range:range}:{}}),respondWith:p=>response=p});return response;}
 let r=await request('bytes=10-19');assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),'bytes 10-19/256');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[...bytes.slice(10,20)]);
 r=await request('bytes=-4');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[252,253,254,255]);
 for(const range of ['bytes=300-','bytes=20-10','bytes=-0','bytes=','bytes=1-2,4-5']){r=await request(range);assert.equal(r.status,416,range);}
 r=await request();assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,256);
 online=true;r=await request('bytes=10-19');assert.equal(r.status,206);await Promise.resolve();assert.equal(puts,0,'Une réponse partielle ne doit pas être mise en cache');
 console.log('OK : vidéo hors ligne, plages de lecture, demandes invalides et cache des réponses partielles.');
})().catch(e=>{console.error(e);process.exit(1);});
