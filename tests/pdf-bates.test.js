'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const L = require('../vendor/pdf-lib.min.js');
const B = require('../js/pdf-bates.js');

// pdf-lib compresse les flux et écrit le texte en hexadécimal : on décode pour lire ce qui est dessiné.
function pageText(doc, index) {
  const ref = doc.getPages()[index].node.get(L.PDFName.of('Contents'));
  if (!ref) return '';
  const obj = doc.context.lookup(ref);
  const streams = [];
  if (obj instanceof L.PDFArray) for (let i = 0; i < obj.size(); i++) streams.push(doc.context.lookup(obj.get(i)));
  else streams.push(obj);
  const raw = streams.map(s => zlib.inflateSync(Buffer.from(s.contents)).toString('latin1')).join('\n');
  return raw.replace(/<([0-9a-fA-F]+)>\s*Tj/g, (_, hex) => '(' + Buffer.from(hex, 'hex').toString('latin1') + ') Tj');
}
async function threePages() {
  const d = await L.PDFDocument.create();
  d.addPage(); d.addPage(); d.addPage();
  return d;
}

test('tampon séquentiel avec préfixe sur 3 pages, relu après sauvegarde', async () => {
  const d = await threePages();
  await B.stamp(d, { prefixe: 'EXH-' }, L);
  const loaded = await L.PDFDocument.load(await d.save());
  assert.equal(loaded.getPageCount(), 3);
  assert.match(pageText(loaded, 0), /\(EXH-000001\) Tj/);
  assert.match(pageText(loaded, 1), /\(EXH-000002\) Tj/);
  assert.match(pageText(loaded, 2), /\(EXH-000003\) Tj/);
});

test('préfixe vide : seul le numéro est écrit, complété à la largeur demandée', async () => {
  const d = await threePages();
  await B.stamp(d, { chiffres: 4, depart: 7 }, L);
  const loaded = await L.PDFDocument.load(await d.save());
  assert.match(pageText(loaded, 0), /\(0007\) Tj/);
  assert.match(pageText(loaded, 2), /\(0009\) Tj/);
});

test('plage de pages : seules les pages choisies reçoivent le tampon, numérotées selon leur position', async () => {
  const d = await threePages();
  await B.stamp(d, { prefixe: 'EXH-', pages: '2-3' }, L);
  const loaded = await L.PDFDocument.load(await d.save());
  assert.doesNotMatch(pageText(loaded, 0), /EXH-/);
  assert.match(pageText(loaded, 1), /\(EXH-000002\) Tj/);
  assert.match(pageText(loaded, 2), /\(EXH-000003\) Tj/);
});

test('plage de pages invalide est refusée avant toute modification', async () => {
  const d = await threePages();
  await assert.rejects(B.stamp(d, { pages: '2-9' }, L), /Les pages vont de 1 à 3/);
  await assert.rejects(B.stamp(d, { pages: 'x' }, L), /Plage de pages invalide/);
  assert.equal(d.getPages()[0].node.get(L.PDFName.of('Contents')), undefined);
});

test('caractère hors WinAnsi refusé, options invalides refusées', async () => {
  const d = await threePages();
  await assert.rejects(B.stamp(d, { prefixe: 'Ω-' }, L), /police standard/);
  await assert.rejects(B.stamp(d, { position: 'milieu' }, L), /Position/);
  await assert.rejects(B.stamp(d, { chiffres: 0 }, L), /chiffres/);
  await assert.rejects(B.stamp(d, { depart: -1 }, L), /départ/);
});

test('format et parsePages restent purs', () => {
  assert.equal(B.format('EXH-', 12, 6), 'EXH-000012');
  assert.equal(B.format('', 1234567, 3), '1234567');
  assert.deepEqual(B.parsePages('1-2, 2', 3), [0, 1]);
  assert.deepEqual(B.parsePages('', 2), [0, 1]);
});

test('coordonnées affichées et brutes concordent pour chaque rotation', () => {
  // un point affiché en bas à droite doit correspondre au même coin après rotation de la page
  for (const rot of [0, 90, 180, 270]) {
    const W = 400, H = 600;
    const [vw, vh] = rot % 180 === 0 ? [W, H] : [H, W];
    const brut = B.visuelVersBrut(vw - 28, 28, rot, W, H);
    const back = { 0: (x, y) => [x, y], 90: (x, y) => [W - y, x], 180: (x, y) => [W - x, H - y], 270: (x, y) => [y, H - x] }[rot](brut.x, brut.y);
    assert.deepEqual(back.map(Math.round), [vw - 28, 28], `rotation ${rot}`);
  }
});

test('page pivotée : le tampon est placé et pivoté avec la page', async () => {
  const d = await L.PDFDocument.create();
  d.addPage([400, 600]).setRotation(L.degrees(90));
  await B.stamp(d, { prefixe: 'EXH-', depart: 1, chiffres: 6 }, L);
  const relu = await L.PDFDocument.load(await d.save());
  const texte = pageText(relu, 0);
  assert.match(texte, /EXH-000001/);
  assert.match(texte, /Tm|cm/);
});

test('refuse un PDF signé sans le modifier', async () => {
  const d = await L.PDFDocument.create();
  d.addPage();
  const sig = d.context.obj({ Type: 'Sig', ByteRange: [0, 10, 20, 30] });
  d.context.register(sig);
  await assert.rejects(B.stamp(d, { prefixe: 'X-', depart: 1, chiffres: 6 }, L), /signé/);
});
