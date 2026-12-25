'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../vendor/pdf-lib.min.js');
const R = require('../js/pdf-remplacement.js');

test('comptage sur toutes les pages, casse et accents ignorés, sans chevauchement', () => {
  const r = R.compterOccurrences(['Été à Plume, plume.', 'rien ici', 'PLUME aaaa'], 'plume');
  assert.equal(r.total, 3);
  assert.deepEqual(r.parPage.map(p => p.count), [2, 0, 1]);
  assert.equal(R.compterOccurrences(['aaaa'], 'aa').total, 2);
  assert.equal(R.compterOccurrences(['abc'], '').total, 0);
  assert.equal(R.compterOccurrences(['abc'], 'été').total, 0);
  assert.equal(R.compterOccurrences(['Ete'], 'été').total, 1);
});

test('remplacerTous conserve la casse d\u2019origine hors du terme et gère les point de code hors BMP', () => {
  assert.equal(R.remplacerTous('Un Plume et 😀 plume', 'plume', 'Pluie'), 'Un Pluie et 😀 Pluie');
  assert.equal(R.remplacerTous('abc', 'x', 'y'), 'abc');
});

async function pdfAvecChamps() {
  const d = await L.PDFDocument.create();
  const p = d.addPage([300, 200]);
  const form = d.getForm();
  const a = form.createTextField('nom');
  a.setText('Bonjour Plume, plume !');
  a.addToPage(p, { x: 10, y: 150, width: 250, height: 20 });
  const b = form.createTextField('ville');
  b.setText('Mons');
  b.addToPage(p, { x: 10, y: 100, width: 250, height: 20 });
  const c = form.createTextField('verrou');
  c.setText('plume');
  c.enableReadOnly();
  c.addToPage(p, { x: 10, y: 50, width: 250, height: 20 });
  return d.save();
}

test('remplacement dans les champs texte : valeur mise à jour, autres champs intacts, lecture seule ignorée', async () => {
  const src = await pdfAvecChamps();
  const r = await R.remplacerDansChamps(src, L, 'plume', 'Pluie');
  assert.deepEqual(r.champs.map(c => c.nom), ['nom']);
  assert.equal(r.champs[0].apres, 'Bonjour Pluie, Pluie !');
  assert.deepEqual(r.ignores, [{ nom: 'verrou', raison: 'lecture seule' }]);
  const doc = await L.PDFDocument.load(r.bytes);
  const f = doc.getForm();
  assert.equal(f.getTextField('nom').getText(), 'Bonjour Pluie, Pluie !');
  assert.equal(f.getTextField('ville').getText(), 'Mons');
  assert.equal(f.getTextField('verrou').getText(), 'plume');
});

test('document sans formulaire : octets d\u2019origine renvoyés sans modification', async () => {
  const d = await L.PDFDocument.create(); d.addPage();
  const src = await d.save();
  const r = await R.remplacerDansChamps(src, L, 'plume', 'x');
  assert.equal(r.bytes, src);
  assert.equal(r.champs.length, 0);
});

test('terme vide refusé', async () => {
  await assert.rejects(R.remplacerDansChamps(await pdfAvecChamps(), L, '', 'x'), /vide/);
});
