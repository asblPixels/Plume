'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../vendor/pdf-lib.min.js');
const P = require('../js/pdf-polices.js');

test('police standard non incorporée : nom et pages concernées', async () => {
  const d = await L.PDFDocument.create();
  d.addPage(); d.addPage();
  const f = d.embedStandardFont(L.StandardFonts.Helvetica);
  d.getPages()[1].drawText('x', { font: await f, size: 10 });
  const r = P.policesNonIncorporees(await L.PDFDocument.load(await d.save()), L);
  assert.equal(r.length, 1);
  assert.equal(r[0].nom, 'Helvetica');
  assert.deepEqual(r[0].pages, [2]);
});

test('document sans police : liste vide', async () => {
  const d = await L.PDFDocument.create();
  d.addPage();
  assert.deepEqual(P.policesNonIncorporees(d, L), []);
});
