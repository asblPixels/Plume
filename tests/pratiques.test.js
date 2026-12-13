// V8-20 Documents pratiques : extraction locale (tickets de caisse et factures belges fictifs) et export CSV.
// Usage : node --test tests/pratiques.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { extraire, communicationValide, ibanValide, lireMontant, versCsv } = require('../js/pratiques.js');

const val = (r, k) => r.champs[k].valeur;
const verif = (r, k) => r.champs[k].verifier;

const DOCS = {
  ticketSupermarche: `Delhaize Boussu
Rue de Mons 12, 7300 Boussu
TVA BE 0402.206.045
Ticket n° 4521-0087
13/12/2026 17:42 Caisse 3
Pain gris 2,35
Lait demi-écrémé 1L 1,09
Pommes Jonagold 1kg 2,79
Café moulu 250g 3,49
TVA A 6,00% Base 9,17 TVA 0,55
TOTAL 9,72 €
Bancontact 9,72
Merci de votre visite`,
  factureEnergie: `Luminus SA
Rue du Marquis 1, 1000 Bruxelles
TVA BE 0471.811.661
Facture n° 2026/123456
Date de facture : 05/11/2026
Échéance : 05/12/2026
Électricité novembre
Total HTVA 85,00 €
TVA 6 % 5,10 €
Total TVAC 90,10 €
Montant à payer : 90,10 €
À verser sur le compte BE68 5390 0754 7034
Communication : +++090/9337/55493+++`,
  factureArtisan: `Plomberie Dupont SRL
Chaussée de Mons 45 - 7000 Mons
Facture N° F-2026-042
Mons, le 2 décembre 2026
Remplacement chauffe-eau 1.150,00
Main-d'œuvre 230,00
Total HTVA 1.380,00
TVA 21 % sur 1.380,00 : 289,80
Total TVAC 1.669,80 €
Paiement endéans 30 jours sur BE71 0961 2345 6769
Communication structurée : +++123/4567/89012+++`,
  ticketRestaurant: `Friterie Chez Momo
Place de Boussu
19/10/2026
1 grand cornet 3,50
1 fricadelle 2,80
1 Coca 2,20
Total 8,50 €`,
  ticketDeuxTaux: `Colruyt
Ticket n° 99812
Date: 03.12.2026
TVA 6 % 1,20
TVA 21 % 2,10
Total à payer 32,40`,
  sansTexte: ''
};

test('montants « 12,50 € », « 1.234,56 », « 12.50 »', () => {
  assert.strictEqual(lireMontant('12,50'), 12.5);
  assert.strictEqual(lireMontant('1.234,56'), 1234.56);
  assert.strictEqual(lireMontant('1 234,56'), 1234.56);
  assert.strictEqual(lireMontant('12.50'), 12.5);
  assert.strictEqual(lireMontant('-3,00'), -3);
});

test('communication structurée : contrôle modulo 97', () => {
  assert.ok(communicationValide('+++090/9337/55493+++'));
  assert.ok(communicationValide('***090/9337/55493***'));
  assert.ok(!communicationValide('+++090/9337/55494+++'), 'chiffre de contrôle faux');
  assert.ok(!communicationValide('+++090/9337/5549+++'), 'trop court');
  assert.ok(communicationValide('000/0000/09797'), 'reste 0 → 97');
});

test('IBAN : contrôle modulo 97', () => {
  assert.ok(ibanValide('BE68 5390 0754 7034'));
  assert.ok(ibanValide('BE71096123456769'));
  assert.ok(!ibanValide('BE68 5390 0754 7035'));
  assert.ok(!ibanValide('BE68 5390 0754'));
});

test('ticket de supermarché', () => {
  const r = extraire(DOCS.ticketSupermarche);
  assert.strictEqual(val(r, 'fournisseur'), 'Delhaize Boussu');
  assert.ok(verif(r, 'fournisseur'), 'nom deviné : à vérifier');
  assert.strictEqual(val(r, 'date'), '13/12/2026'); assert.ok(!verif(r, 'date'));
  assert.strictEqual(val(r, 'numero'), '4521-0087'); assert.ok(!verif(r, 'numero'));
  assert.strictEqual(val(r, 'total'), '9,72'); assert.ok(!verif(r, 'total'));
  assert.strictEqual(val(r, 'tva'), '0,55');
  assert.strictEqual(val(r, 'iban'), ''); assert.strictEqual(val(r, 'communication'), '');
});

test('facture d’énergie : date de facture (pas l’échéance), IBAN et communication valides', () => {
  const r = extraire(DOCS.factureEnergie);
  assert.strictEqual(val(r, 'fournisseur'), 'Luminus SA'); assert.ok(!verif(r, 'fournisseur'));
  assert.strictEqual(val(r, 'date'), '05/11/2026'); assert.ok(!verif(r, 'date'));
  assert.strictEqual(val(r, 'numero'), '2026/123456');
  assert.strictEqual(val(r, 'total'), '90,10'); assert.ok(!verif(r, 'total'));
  assert.strictEqual(val(r, 'tva'), '5,10'); assert.ok(!verif(r, 'tva'));
  assert.strictEqual(val(r, 'iban'), 'BE68 5390 0754 7034'); assert.ok(!verif(r, 'iban'));
  assert.strictEqual(val(r, 'communication'), '+++090/9337/55493+++'); assert.ok(!verif(r, 'communication'));
});

test('facture d’artisan : milliers, date en toutes lettres, communication invalide à vérifier', () => {
  const r = extraire(DOCS.factureArtisan);
  assert.strictEqual(val(r, 'fournisseur'), 'Plomberie Dupont SRL'); assert.ok(!verif(r, 'fournisseur'));
  assert.strictEqual(val(r, 'date'), '02/12/2026'); assert.ok(!verif(r, 'date'));
  assert.strictEqual(val(r, 'numero'), 'F-2026-042');
  assert.strictEqual(val(r, 'total'), '1669,80'); assert.ok(!verif(r, 'total'));
  assert.strictEqual(val(r, 'tva'), '289,80'); assert.ok(!verif(r, 'tva'), 'HTVA + TVA = TVAC');
  assert.strictEqual(val(r, 'iban'), 'BE71 0961 2345 6769'); assert.ok(!verif(r, 'iban'));
  assert.strictEqual(val(r, 'communication'), '+++123/4567/89012+++');
  assert.ok(verif(r, 'communication'), 'contrôle modulo 97 faux → à vérifier');
  assert.match(r.champs.communication.raison, /contrôle/);
});

test('ticket de friterie : « Total » simple, pas de TVA ni de numéro', () => {
  const r = extraire(DOCS.ticketRestaurant);
  assert.strictEqual(val(r, 'fournisseur'), 'Friterie Chez Momo');
  assert.strictEqual(val(r, 'date'), '19/10/2026'); assert.ok(!verif(r, 'date'));
  assert.strictEqual(val(r, 'total'), '8,50'); assert.ok(!verif(r, 'total'));
  assert.strictEqual(val(r, 'tva'), ''); assert.ok(!verif(r, 'tva'));
  assert.strictEqual(val(r, 'numero'), '');
});

test('deux taux de TVA : additionnés et marqués à vérifier ; date jj.mm.aaaa', () => {
  const r = extraire(DOCS.ticketDeuxTaux);
  assert.strictEqual(val(r, 'date'), '03/12/2026');
  assert.strictEqual(val(r, 'numero'), '99812');
  assert.strictEqual(val(r, 'total'), '32,40');
  assert.strictEqual(val(r, 'tva'), '3,30'); assert.ok(verif(r, 'tva'));
});

test('document sans texte : champs obligatoires à vérifier', () => {
  const r = extraire(DOCS.sansTexte);
  assert.ok(r.vide);
  for (const k of ['fournisseur', 'date', 'total']) assert.ok(verif(r, k), k);
});

test('CSV pour Excel belge : BOM, « ; », guillemets, pas de formule', () => {
  const csv = versCsv([
    { fichier: 'luminus.pdf', fournisseur: 'Luminus SA', date: '05/11/2026', numero: '2026/123456', total: '90,10', tva: '5,10', iban: 'BE68 5390 0754 7034', communication: '+++090/9337/55493+++', aVerifier: '' },
    { fichier: 'b.pdf', fournisseur: 'Dupont; fils "et cie"', date: '', numero: '=1+1', total: '-3,00', tva: '', iban: '', communication: '', aVerifier: 'Date, TVA (€)' }
  ]);
  assert.ok(csv.startsWith('﻿'));
  const l = csv.slice(1).split('\r\n');
  assert.strictEqual(l[0], 'Fichier;Fournisseur;Date;Numéro;Montant total (€);TVA (€);IBAN;Communication structurée;À vérifier');
  assert.strictEqual(l[1], 'luminus.pdf;Luminus SA;05/11/2026;2026/123456;90,10;5,10;BE68 5390 0754 7034;090/9337/55493;');
  assert.strictEqual(l[2], 'b.pdf;"Dupont; fils ""et cie""";;\'=1+1;-3,00;;;;Date, TVA (€)');
  assert.strictEqual(l.length, 4); assert.strictEqual(l[3], '');
});
