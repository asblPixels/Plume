// V9-04 classement automatique : dossier proposé d'après le contenu, choix de l'utilisateur respecté.
// Usage : node --test tests/classement.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const K = require('../js/classement.js');

const CAS = [
  ['Santé', 'Solidaris — Mutualité socialiste\nObjet : remboursement de soins\nVotre médecin a envoyé l’attestation ; la mutuelle vous rembourse 25 €.'],
  ['Logement', 'Madame, Monsieur, je vous écris au sujet du loyer de l’appartement. Le bail prévoit que le propriétaire assure les réparations.'],
  ['Impôts', 'SPF Finances\nAvertissement-extrait de rôle\nExercice d’imposition 2026. Montant de l’impôt : 1.234,56 EUR.'],
  ['École', 'Athénée royal de Boussu\nObjet : réunion de parents\nVotre enfant, élève de 3e année, a oublié son journal de classe.'],
  ['Travail', 'ONEM — bureau de Mons\nVous êtes convoqué pour un entretien sur vos allocations de chômage. Apportez vos fiches de paie.'],
  ['Énergie', 'Engie\nFacture d’électricité et de gaz\nRelevé d’index du compteur : 4520 kWh.'],
  ['Administration', 'Administration communale de Boussu — Service population\nVotre carte d’identité est prête. Présentez-vous à la commune.']
];

for (const [attendu, texte] of CAS) test(`proposition « ${attendu} »`, () => assert.strictEqual(K.proposer(texte), attendu));

test('pas de proposition quand le texte ne permet pas de choisir', () => {
  assert.strictEqual(K.proposer(''), null);
  assert.strictEqual(K.proposer('Bonjour, voici la recette de la tarte au sucre.'), null);
  assert.strictEqual(K.proposer('Le cours de mathématiques commence au cours de la matinée.'), null, '« au cours de » ne suffit pas');
});

test('le choix de l’utilisateur n’est jamais remplacé', () => {
  const store = {};
  globalThis.localStorage = { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } };
  assert.deepStrictEqual(K.noter('d1', CAS[0][1]), { dossier: 'Santé', manuel: false });
  K.choisir('d1', 'Banque');
  assert.deepStrictEqual(K.noter('d1', CAS[0][1]), { dossier: 'Banque', manuel: true });
  K.choisir('d2', '');
  assert.deepStrictEqual(K.noter('d2', CAS[2][1]), { dossier: '', manuel: true }, '« aucun dossier » est aussi un choix');
  K.noter('d3', CAS[2][1]);
  assert.strictEqual(K.de('d3').dossier, 'Impôts');
  K.noter('d3', 'texte devenu neutre');
  assert.strictEqual(K.de('d3'), null, 'proposition retirée si le contenu change');
  K.oublier('d1');
  assert.strictEqual(K.de('d1'), null);
  delete globalThis.localStorage;
});

test('liste des dossiers proposés', () => {
  for (const d of ['Santé', 'Logement', 'Impôts', 'École', 'Travail', 'Énergie']) assert.ok(K.NOMS.includes(d), d);
});
