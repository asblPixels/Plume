'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const test=require('node:test'),assert=require('node:assert/strict');
const script=fs.readFileSync(path.join(__dirname,'../js/traduction.js'),'utf8');
function app(pdf,editor){
  const events=[],nodes=[],original='Ceci est une phrase originale.';
  let cmd;
  const make=(tag,attrs={},children=[])=>{const e={tag,attrs,children,style:{},value:'',checked:!!attrs.checked,
    append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},setAttribute(name,value){this.attrs[name]=value;}};nodes.push(e);return e;};
  const context={window:{Tesseract:{},plumeDesktop:{detectLocal:async()=> 'fr',translateLocal:async msg=>{events.push(msg);return 'Vertaling';}}},
    document:{addEventListener:()=>{},documentElement:{dataset:{langueUi:'fr'}},querySelector:()=>editor||Object.freeze({innerText:original}),createElement:tag=>make(tag),createTextNode:nodeValue=>({nodeValue})},
    el:make,PdfEd:{...pdf,registerCommand:c=>{cmd=c;}},PdfOcr:{recognize:async()=>({text:'Texte OCR reconnu et lisible'})},
    dialog:async ({buttons})=>buttons[0].onClick()};
  vm.runInNewContext(script+'\nthis.openTranslation=Traduction.open;',context);
  return {run:()=>pdf?cmd.run():context.openTranslation(),events,nodes,original};
}
test('document command translates the visible text without touching it',async()=>{
  const a=app();await a.run();assert.equal(a.events[0].text,a.original);
  assert.equal(a.nodes.find(x=>x.tag==='textarea').value,'Vertaling');
});
test('PDF command uses local OCR on a scanned page',async()=>{
  const canvas={width:200,height:200},page={w:50,h:50,pdf:{getTextContent:async()=>({items:[]})}};
  const a=app({state:{pages:[page],doc:{}},renderPageToCanvas:async()=>canvas});
  await a.run();assert.equal(a.events[0].text,'Texte OCR reconnu et lisible');
  assert.equal(a.nodes.find(x=>x.tag==='textarea').value,'[1]\nVertaling');assert.equal(canvas.width,0);
});
test('PDF with pending redactions is never passed to the translator',async()=>{
  const a=app({pendingRedactions:()=>true});await a.run();assert.equal(a.events.length,0);
});

test('Word table keeps rows, column spans, and original French cells', async()=>{
  const txt=nodeValue=>({nodeType:3,nodeValue});
  const node=(tagName,childNodes,attrs={})=>({nodeType:1,tagName,childNodes,hasAttribute:k=>k in attrs,getAttribute:k=>attrs[k]});
  const left=txt('Service public'),right=txt('Dix dossiers résolus');
  const editor={innerText:'Service public Dix dossiers résolus',childNodes:[
    node('H1',[txt('Rapport annuel')]),
    node('TABLE',[node('TBODY',[node('TR',[node('TH',[left],{colspan:'2'}),node('TD',[right])])])])
  ]};
  const a=app(null,editor);await a.run();
  const table=a.nodes.find(x=>x.tag==='table'), row=table.children[0].children[0];
  assert.deepEqual(row.children.map(x=>x.tag),['th','td']);assert.equal(row.children[0].attrs.colspan,'2');
  assert.equal(row.children[1].children[0].nodeValue,'Vertaling');assert.equal(right.nodeValue,'Dix dossiers résolus');
  assert.deepEqual(a.events.map(x=>x.text),['Rapport annuel','Service public','Dix dossiers résolus']);
});
