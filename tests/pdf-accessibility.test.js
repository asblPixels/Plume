'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../vendor/pdf-lib.min.js');
const A = require('../js/pdf-accessibility.js');
test('generated untagged PDF reports missing declarations without claiming compliance', async () => {
  const d = await L.PDFDocument.create(); d.addPage();
  const r = await A.inspect(await d.save(), L);
  assert.equal(r.elements, 0);
  assert.equal(r.checks.find(c => c.id === 'language').status, 'warning');
  assert.equal(r.checks.find(c => c.id === 'figure-alt').status, 'unknown');
  assert.match(r.disclaimer, /sans certification/);
});
test('generated tagged PDF inspects indirect structure, role mapping and alternatives', async () => {
  const d = await L.PDFDocument.create(); d.addPage(); d.setTitle('Exemple');
  d.catalog.set(L.PDFName.of('Lang'), L.PDFString.of('fr-BE'));
  d.catalog.set(L.PDFName.of('MarkInfo'), d.context.obj({Marked: true}));
  const first = d.context.register(d.context.obj({S: 'Illustration', Alt: L.PDFString.of('Un arbre')}));
  const second = d.context.register(d.context.obj({S: 'Figure'}));
  d.catalog.set(L.PDFName.of('StructTreeRoot'), d.context.obj({Type:'StructTreeRoot', RoleMap: {Illustration:'Figure'}, K:[first, second]}));
  const r = await A.inspect(await d.save(), L);
  assert.equal(r.figures, 2); assert.equal(r.missingAlt, 1);
  assert.equal(r.language, 'fr-BE');
  assert.equal(r.checks.find(c => c.id === 'marked').status, 'pass');
});
test('corrections validate atomically and preserve existing structure and payloads', async () => {
  const d = await L.PDFDocument.create(); const page = d.addPage();
  const opaque = d.context.register(d.context.obj({Private: L.PDFString.of('opaque')}));
  const figure = d.context.obj({S:'Art', ActualText:L.PDFString.of('existing'), Pg:page.ref, Private:opaque});
  d.catalog.set(L.PDFName.of('StructTreeRoot'), d.context.obj({RoleMap:{Art:'Figure'}, K:[d.context.register(figure)]}));
  d.getForm().createTextField('retained').setText('value');
  await d.attach(new Uint8Array([1,2,3]), 'payload.bin');
  assert.throws(() => A.mutate(d, {title:'changed',language:'invalid_language'}, L));
  assert.equal(d.getTitle(), undefined);
  assert.throws(() => A.mutate(d, {title:'changed',alternatives:[{id:7,alt:'bad'}]}, L));
  assert.equal(d.getTitle(), undefined);
  A.mutate(d, {title:'Accessible',language:'fr-BE',alternatives:[{id:0,alt:'Description'}]}, L);
  const bytes = await d.save(); const result = await A.inspect(bytes,L);
  assert.equal(result.figureDetails[0].alt,'Description');
  assert.equal(result.figureDetails[0].actualText,'existing');
  assert.equal(result.figureDetails[0].page,1);
  const loaded = await L.PDFDocument.load(bytes);
  assert.equal(loaded.getForm().getTextField('retained').getText(),'value');
  assert.ok(loaded.catalog.lookup(L.PDFName.of('Names')));
  assert.ok(loaded.context.lookup(opaque).lookup(L.PDFName.of('Private')));
});
test('cycles are partial and signed documents refuse mutation', async () => {
  const d = await L.PDFDocument.create(); d.addPage();
  const n = d.context.obj({S:'Figure'}); const ref = d.context.register(n); n.set(L.PDFName.of('K'),ref);
  d.catalog.set(L.PDFName.of('StructTreeRoot'),d.context.obj({K:ref}));
  assert.equal((await A.inspect(await d.save(),L)).partial,true);
  assert.throws(() => A.mutate(d,{alternatives:[{id:0,alt:'description'}]},L));
  d.context.register(d.context.obj({Type:'Sig',ByteRange:[0,1,2,3]}));
  assert.equal((await A.inspect(await d.save(),L)).signed,true);
  assert.throws(() => A.mutate(d,{title:'blocked'},L),/signé/);
});

test('aggregate alternative budget rejects the whole correction', async () => {
  const d = await L.PDFDocument.create(); d.addPage();
  const figures = Array.from({length:9}, () => d.context.register(d.context.obj({S:'Figure'})));
  d.catalog.set(L.PDFName.of('StructTreeRoot'),d.context.obj({K:figures}));
  assert.throws(() => A.mutate(d,{title:'blocked',alternatives:figures.map((_,id) => ({id,alt:'x'.repeat(65536)}))},L),/1 Mo/);
  assert.equal(d.getTitle(),undefined);
});
