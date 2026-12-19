'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {translate} = require('../desktop/local-translation');
const valid = {text:'Bonjour',source:'fr',target:'nl'};
test('twelve language pairs stay on loopback with redirects disabled', async () => {
  for (const source of ['fr','nl','en','de']) for (const target of ['fr','nl','en','de']) if(source!==target) {
    assert.equal(await translate({...valid,source,target},async (u,o)=>{
      assert.equal(u,'http://127.0.0.1:5000/translate');
      assert.equal(o.redirect,'error');
      assert.deepEqual(JSON.parse(o.body),{q:'Bonjour',source,target,format:'text'});
      return Response.json({translatedText:'Text'});
    }),'Text');
  }
});
test('same language needs no server, unsupported input never leaves Plume', async () => {
  assert.equal(await translate({...valid,target:'fr'},()=>assert.fail()),'Bonjour');
  for(const v of [{...valid,target:'xx'},{...valid,text:'X'.repeat(2001)},{...valid,text:'  '}])
    await assert.rejects(translate(v,()=>assert.fail()));
});
test('server failures, oversized and invalid results are refusals', async () => {
  for(const res of [new Response('',{status:500}),Response.json({translatedText:42}),new Response('x'.repeat(67000))])
    await assert.rejects(translate(valid,async()=>res));
});

test('detection uses only the loopback and rejects uncertain or unsupported results',async()=>{ const {detect}=require('../desktop/local-translation');const run=rows=>detect('Une phrase assez longue.',async(u,o)=>{ assert.equal(u,'http://127.0.0.1:5000/detect');assert.equal(o.redirect,'error');return Response.json(rows); }); assert.equal(await run([{language:'nl',confidence:91}]),'nl'); assert.equal(await run([{language:'fr',confidence:80},{language:'en',confidence:73}]),null); assert.equal(await run([{language:'es',confidence:99}]),null); });
