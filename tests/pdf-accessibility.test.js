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
