// V10-03 carnet de notes : recherche, dossiers, listes à cocher, export en document.
// Usage : node --test tests/carnet.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/carnet.js');

const N = [
  { id: '1', titre: 'Courses', texte: '', taches: [{ t: 'Pain', fait: true }, { t: 'Lait', fait: false }], dossier: '', maj: 3 },
  { id: '2', titre: 'Rendez-vous mutuelle', texte: 'Apporter la vignette\net le certificat médical', taches: [], dossier: 'Santé', maj: 2 },
  { id: '3', titre: '', texte: 'Appeler le propriétaire pour le loyer', taches: [], dossier: 'Logement', maj: 5 }
];

test('recherche : tous les mots, sans accents ni majuscules, plus récentes d’abord', () => {
  assert.deepStrictEqual(C.chercher(N).map(n => n.id), ['3', '1', '2']);
  assert.deepStrictEqual(C.chercher(N, 'CERTIFICAT medical').map(n => n.id), ['2']);
  assert.deepStrictEqual(C.chercher(N, 'lait').map(n => n.id), ['1'], 'cherche aussi dans les listes à cocher');
  assert.deepStrictEqual(C.chercher(N, 'loyer mutuelle'), []);
});

test('rangement par dossier (mêmes dossiers que le classement)', () => {
  assert.deepStrictEqual(C.chercher(N, '', 'Santé').map(n => n.id), ['2']);
  assert.deepStrictEqual(C.chercher(N, '', '-').map(n => n.id), ['1'], '« Sans dossier »');
  assert.deepStrictEqual(C.chercher(N, 'appeler', 'Logement').map(n => n.id), ['3']);
});

test('titre, note vide, avancement de la liste', () => {
  assert.strictEqual(C.titreDe(N[2]), 'Appeler le propriétaire pour le loyer');
  assert.strictEqual(C.titreDe({ titre: '', texte: '', taches: [] }), 'Note sans titre');
  assert.ok(C.vide(C.nouvelle()));
  assert.ok(!C.vide(N[0]));
  assert.strictEqual(C.avancement(N[0]), '1 sur 2');
  assert.strictEqual(C.avancement(N[1]), '');
  assert.strictEqual(C.nouvelle('Santé').dossier, 'Santé');
});

test('export en document Plume : titre, paragraphes, cases, texte échappé', () => {
  const h = C.versHtml({ titre: 'A <b>&', texte: 'ligne 1\n\nligne 2', taches: [{ t: 'Pain', fait: true }, { t: 'Lait', fait: false }, { t: ' ', fait: false }], dossier: 'Santé' });
  assert.ok(h.startsWith('<h1>A &lt;b&gt;&amp;</h1>'));
  assert.ok(h.includes('<p><i>Dossier : Santé</i></p>'));
  assert.ok(h.includes('<p>ligne 1</p><p><br></p><p>ligne 2</p>'));
  assert.ok(h.includes('<p>☑ <s>Pain</s></p>') && h.includes('<p>☐ Lait</p>'));
  assert.strictEqual((h.match(/☐/g) || []).length, 1, 'élément vide ignoré');
});
