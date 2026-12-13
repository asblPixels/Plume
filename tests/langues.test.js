// V9-08 Interface multilingue : fichiers lang/*.json et outils/langues.js
'use strict';
const test = require('node:test'), assert = require('node:assert');
const L = require('../outils/langues.js');
const Langue = require('../js/langue.js');

const tables = Object.fromEntries(L.LANGUES.map(c => [c, L.table(c)]));

test('les trois fichiers de langue ont exactement les mêmes clés', () => {
  const ref = Object.keys(tables.nl).sort();
  assert.ok(ref.length > 300, 'au moins 300 textes');
  for (const c of ['de', 'en']) assert.deepStrictEqual(Object.keys(tables[c]).sort(), ref, `clés de ${c}.json`);
});

test('aucune traduction vide, valeurs {1} {a} conservées', () => {
  for (const [c, t] of Object.entries(tables)) for (const [fr, tr] of Object.entries(t)) {
    assert.ok(typeof tr === 'string' && tr.trim(), `${c} : « ${fr} » sans traduction`);
    const v = s => (s.match(/\{[1-9a-c]\}/g) || []).sort().join();
    assert.equal(v(tr), v(fr), `${c} : valeurs de « ${fr} »`);
  }
});

test('ruban, menu Fichier et accueil entièrement traduits dans les trois langues', () => {
  assert.ok(L.tous(true).length > 300);
  for (const c of L.LANGUES) assert.deepStrictEqual(L.manquants(c, true), [], `textes sans traduction en ${c}`);
});

test('traduction : raccourcis, ponctuation, motifs, retour au français', () => {
  Langue.preparer(tables.nl);
  assert.equal(Langue.t('Fichier'), 'Bestand');
  assert.equal(Langue.t('Accueil'), 'Start');
  assert.match(Langue.t('Gras (Ctrl+B)'), /^Vet \(Ctrl\+B\)$/);
  assert.equal(Langue.t('  Insertion '), '  Invoegen ');
  assert.equal(Langue.t('Texte inconnu de Plume'), 'Texte inconnu de Plume');
  assert.equal(Langue.fr('Bestand'), 'Fichier');
  Langue.preparer(tables.de); assert.equal(Langue.t('Fichier'), 'Datei');
  Langue.preparer(tables.en); assert.equal(Langue.t('Fichier'), 'File');
  Langue.preparer(null); assert.equal(Langue.t('Fichier'), 'Fichier');
});
