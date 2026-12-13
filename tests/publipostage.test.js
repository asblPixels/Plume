// V9-05 publipostage : liste CSV, champs tapés {Nom} ou «Nom», noms de fichiers.
// Usage : node --test tests/publipostage.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/publipostage.js');

test('CSV : point-virgule (Excel belge), virgule, tabulation, guillemets', () => {
  assert.deepStrictEqual(P.lireCsv('﻿Nom;Prénom;Ville\r\nDupont;Ana;Boussu\r\n'), { cols: ['Nom', 'Prénom', 'Ville'], rows: [['Dupont', 'Ana', 'Boussu']] });
  assert.deepStrictEqual(P.lireCsv('Nom,Adresse\n"Martin","Rue Haute, 5"\n').rows, [['Martin', 'Rue Haute, 5']]);
  assert.deepStrictEqual(P.lireCsv('A\tB\n1\t2').rows, [['1', '2']]);
  assert.deepStrictEqual(P.lireCsv('Nom;Ville\nSeul').rows, [['Seul', '']], 'cases manquantes complétées');
  assert.strictEqual(P.lireCsv('Nom;Ville'), null, 'en-têtes sans destinataire');
});

test('champs tapés : {Nom} et «Nom», majuscules et accents ignorés', () => {
  const cols = ['Nom', 'Prénom', 'Ville'];
  const c = P.champsDansTexte('Bonjour {prenom} { Nom }, à « Ville » et {Inconnu}.', cols);
  assert.deepStrictEqual(c.map(x => x.col), ['Prénom', 'Nom', 'Ville'], 'champ inconnu laissé tel quel');
  assert.strictEqual(P.remplirTexte('Bonjour {Prénom} {Nom} de «Ville» {Inconnu}', cols, ['Dupont', 'Ana', 'Boussu']), 'Bonjour Ana Dupont de Boussu {Inconnu}');
});

test('noms de fichiers : nom du destinataire, caractères interdits, sans doublon', () => {
  const deja = new Set(), cols = ['Prénom', 'Nom'];
  assert.strictEqual(P.nomFichier('Lettre', cols, ['Ana', 'Dupont'], deja), 'Lettre - Dupont Ana.docx');
  assert.strictEqual(P.nomFichier('Lettre', cols, ['Ana', 'Dupont'], deja), 'Lettre - Dupont Ana (2).docx');
  assert.strictEqual(P.nomFichier('Lettre', ['Société'], ['A/B: "C"'], deja), 'Lettre - A_B_ _C_.docx');
});
