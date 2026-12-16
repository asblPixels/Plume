'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {readBounded,downloadVerified,hashFile}=require('../update-download');
test('lecture bornée, annulation et refus du dépassement', async () => {
  assert.equal((await readBounded(new Response('abc'),3)).toString(),'abc');
  let cancelled=false;
  const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(4));},cancel(){cancelled=true;}});
  await assert.rejects(readBounded(new Response(stream),3),/Taille/);
  assert.equal(cancelled,true);
});
test('téléchargement vérifié, refus et nettoyage',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'plume-download-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const dest=path.join(dir,'file');
  const sha256=createHash('sha256').update('abc').digest('hex');
  const entry={size:3,sha256};
  await downloadVerified(new Response('abc'),dest,entry);
  assert.equal(hashFile(dest),sha256);
  await assert.rejects(downloadVerified(new Response('abc'),dest,entry));
  assert.equal(fs.readFileSync(dest,'utf8'),'abc');
  for(const body of ['ab','abcd','xyz']){
    fs.rmSync(dest);
    await assert.rejects(downloadVerified(new Response(body),dest,entry));
    assert.equal(fs.existsSync(dest),false);
    fs.writeFileSync(dest,'abc');
  }
});
