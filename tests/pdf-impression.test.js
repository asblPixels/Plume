'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../vendor/pdf-lib.min.js');
const I = require('../js/pdf-impression.js');

const N = L.PDFName.of;
const controle = (r, nom) => r.controles.find(c => c.nom === nom);
const ETAT = 'Polices incorporées';
// pdf-lib n'enregistre les polices standard qu'à la sauvegarde ; on analyse comme l'application, sur un document chargé.
const charger = async d => L.PDFDocument.load(await d.save(), { ignoreEncryption: true });

// Image d'un PDF : pixels W×H affichés sur wPt×hPt, donc ppi = W / (wPt / 72).
function pageAvecImage(d, { pixels, affichage }) {
  const page = d.addPage();
  const ref = d.context.register(d.context.stream(new Uint8Array([0]), {
    Type: 'XObject', Subtype: 'Image', Width: pixels, Height: pixels, BitsPerComponent: 8, ColorSpace: 'DeviceGray',
  }));
  page.node.set(N('Resources'), d.context.obj({ XObject: { Im1: ref } }));
  const contenu = `q ${affichage} 0 0 ${affichage} 0 0 cm /Im1 Do Q`;
  page.node.set(N('Contents'), d.context.register(d.context.stream(new TextEncoder().encode(contenu))));
  return page;
}

test('un PDF propre obtient 100 sans alerte', async () => {
  const d = await L.PDFDocument.create();
  d.addPage();
  const r = I.analyser(d, L);
  assert.equal(r.score, 100);
  assert.equal(r.partiel, false);
  assert.ok(r.controles.every(c => c.statut === 'ok'), JSON.stringify(r.controles));
});

test('une police standard non incorporée fait perdre des points et indique les pages', async () => {
  const d = await L.PDFDocument.create();
  const page = d.addPage();
  const police = await d.embedFont(L.StandardFonts.Helvetica);
  page.drawText('Bonjour', { font: police });
  const r = I.analyser(await charger(d), L);
  const c = controle(r, ETAT);
  assert.equal(c.statut, 'erreur');
  assert.match(c.detail, /Helvetica/);
  assert.deepEqual(c.pages, [1]);
  assert.equal(r.score, 100 - I.PENALITES.polices);
});

test('un PDF chiffré est signalé comme erreur', async () => {
  const d = await L.PDFDocument.create();
  d.addPage();
  d.context.trailerInfo.Encrypt = d.context.obj({ Filter: 'Standard' });
  const r = I.analyser(d, L);
  assert.equal(controle(r, 'Chiffrement').statut, 'erreur');
  assert.equal(r.score, 100 - I.PENALITES.chiffrement);
});

test('une image sous 72 ppi est une erreur, une image à 72 ppi exactement est une alerte', async () => {
  const basse = await L.PDFDocument.create();
  pageAvecImage(basse, { pixels: 100, affichage: 400 }); // 18 ppi
  const rb = I.analyser(basse, L);
  assert.equal(controle(rb, 'Résolution des images').statut, 'erreur');
  assert.deepEqual(controle(rb, 'Résolution des images').pages, [1]);

  const moyenne = await L.PDFDocument.create();
  pageAvecImage(moyenne, { pixels: 100, affichage: 100 }); // 72 ppi
  const rm = I.analyser(moyenne, L);
  assert.equal(controle(rm, 'Résolution des images').statut, 'alerte');
  assert.equal(rm.score, 100 - I.PENALITES.images / 2);
});

test('une image à 300 ppi reste sans alerte', async () => {
  const d = await L.PDFDocument.create();
  pageAvecImage(d, { pixels: 1200, affichage: 288 }); // 4 in, 300 ppi
  const r = I.analyser(d, L);
  assert.equal(controle(r, 'Résolution des images').statut, 'ok');
  assert.equal(r.score, 100);
});

test('des métadonnées avec courriel ou chemin sont signalées, un auteur seul est une alerte', async () => {
  const courriel = await L.PDFDocument.create();
  courriel.addPage();
  courriel.setTitle('Dossier');
  courriel.setAuthor('jean@example.com');
  assert.equal(controle(I.analyser(courriel, L), 'Métadonnées').statut, 'erreur');

  const chemin = await L.PDFDocument.create();
  chemin.addPage();
  chemin.setSubject('Export depuis /home/user/docs');
  assert.equal(controle(I.analyser(chemin, L), 'Métadonnées').statut, 'erreur');

  const auteur = await L.PDFDocument.create();
  auteur.addPage();
  auteur.setAuthor('Marie Dupont');
  const r = I.analyser(auteur, L);
  assert.equal(controle(r, 'Métadonnées').statut, 'alerte');
  assert.ok(!controle(r, 'Métadonnées').detail.includes('Marie'));
});

test('des formats de page différents sont une alerte avec les pages hors format majoritaire', async () => {
  const d = await L.PDFDocument.create();
  d.addPage([612, 792]);
  d.addPage([612, 792]);
  d.addPage([300, 300]);
  const c = controle(I.analyser(d, L), 'Dimensions des pages');
  assert.equal(c.statut, 'alerte');
  assert.deepEqual(c.pages, [3]);
});

test('une page hors plage est une erreur', async () => {
  const d = await L.PDFDocument.create();
  d.addPage([20000, 800]);
  assert.equal(controle(I.analyser(d, L), 'Dimensions des pages').statut, 'erreur');
});

test('un flux illisible ne plante pas et marque l analyse comme partielle', async () => {
  const d = await L.PDFDocument.create();
  const page = d.addPage();
  const casse = d.context.register(d.context.stream(new Uint8Array([1, 2, 3, 4]), { Filter: 'FlateDecode' }));
  page.node.set(N('Contents'), casse);
  let r;
  assert.doesNotThrow(() => { r = I.analyser(d, L); });
  assert.equal(r.partiel, true);
  assert.equal(controle(r, 'Résolution des images').statut, 'alerte');
});

test('le score reste entre 0 et 100 quels que soient les défauts cumulés', async () => {
  const d = await L.PDFDocument.create();
  d.addPage([20000, 20000]);
  d.addPage([300, 300]);
  const police = await d.embedFont(L.StandardFonts.Courier);
  d.getPage(0).drawText('x', { font: police });
  pageAvecImage(d, { pixels: 10, affichage: 5000 });
  d.setAuthor('a@b.co');
  d.context.trailerInfo.Encrypt = d.context.obj({ Filter: 'Standard' });
  const r = I.analyser(await charger(d), L);
  assert.ok(r.score >= 0 && r.score <= 100, String(r.score));
  const P = I.PENALITES;
  assert.equal(r.score, 100 - (P.polices + P.chiffrement + P.images + P.dimensions + P.metadonnees));
  for (const c of r.controles) assert.ok(['ok', 'alerte', 'erreur'].includes(c.statut));
});
