// V8-02 « Explique-moi ce courrier » : dix courriers types (fictifs) résumés correctement.
// Usage : node --test tests/courrier.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { analyser, enClair } = require('../js/courrier.js');

const C = {
  rappel: `Engie Electrabel
Boulevard Simon Bolivar 34, 1000 Bruxelles
Boussu, le 2 décembre 2026
Objet : rappel de paiement
Numéro de client : 4400123456
Madame, Monsieur,
Sauf erreur de notre part, la facture du 15/10/2026 reste impayée à ce jour.
Nous vous prions de verser la somme de 187,45 € avant le 20/12/2026 sur le compte BE68 5390 0754 7034 avec la communication +++090/9337/55493+++.`,
  impots: `SPF Finances
Avertissement-extrait de rôle
Exercice d'imposition 2026 — Revenus 2025
Montant à payer : 1.234,56 EUR
Date d'échéance : 31/01/2027
Veuillez effectuer le paiement sur le compte BE10 6792 0022 2604.`,
  cpas: `CPAS de Boussu
Rue de la Station 1, 7300 Boussu
Concerne : votre demande d'aide
Dossier n° CPAS-2026-778
Nous vous invitons à vous présenter à un entretien le 8 janvier 2027 à 10 h.
Merci de nous faire parvenir vos trois dernières fiches de paie.`,
  onem: `Office national de l'Emploi (ONEM)
Objet : décision relative à vos allocations
Nous avons le regret de vous informer que votre demande est refusée.
Vous pouvez introduire un recours dans un délai de trois mois.`,
  mutuelle: `Solidaris — Mutualité socialiste
Objet : documents manquants
Pour traiter votre dossier, veuillez nous renvoyer le formulaire complété et signé dans les 15 jours.
Référence : MUT/7744`,
  ecole: `Institut Technique Catholique de Boussu
Objet : convocation à une réunion de parents
Vous êtes invité à une rencontre avec le titulaire le 20 janvier 2027 à 18 h.`,
  proprio: `Monsieur Dupont, propriétaire
Objet : indexation du loyer
Conformément au bail, votre loyer passe à 742,00 € à partir du 1er février 2027.`,
  huissier: `Étude de Maître Lambert, huissier de justice
MISE EN DEMEURE
Dossier n° HJ-55210
Vous devez payer la somme de 312,80 € endéans les huit jours, à défaut de quoi une procédure sera engagée.`,
  commune: `Administration communale de Boussu
Objet : attestation de domicile
Nous certifions que la personne citée habite à l'adresse indiquée depuis le 03.05.2019.`,
  info: `Proximus
Objet : nouvelles conditions générales
Nous vous informons que nos conditions générales changeront au printemps. Aucune action n'est requise de votre part.`
};

test('facture impayée : fournisseur, rappel, montant, date limite, IBAN, communication', () => {
  const r = analyser(C.rappel);
  assert.equal(r.expediteur, 'le fournisseur d’énergie ou d’eau');
  assert.equal(r.type, 'Rappel de paiement');
  assert.equal(r.objet, 'rappel de paiement');
  assert.deepEqual(r.montants, ['187,45 €']);
  assert.equal(r.dates.find(d => d.limite).iso, '2026-12-20');
  assert.deepEqual(r.iban, ['BE68 5390 0754 7034']);
  assert.equal(r.communication, '+++090/9337/55493+++');
  assert.ok(r.references.includes('4400123456'));
  assert.ok(r.actions[0].startsWith('Nous vous prions de verser'));
  assert.match(enClair(r), /Date limite : 20 décembre 2026/);
  assert.match(enClair(r), /^Ce courrier vient du fournisseur d’énergie ou d’eau\. Il s’agit probablement d’un rappel de paiement : /);
});
test('impôts : SPF Finances, montant avec séparateur de milliers, échéance', () => {
  const r = analyser(C.impots);
  assert.equal(r.expediteur, 'le SPF Finances (impôts)');
  assert.equal(r.type, 'Courrier des impôts');
  assert.deepEqual(r.montants, ['1234,56 €']);
  assert.equal(r.dates.find(d => d.limite).iso, '2027-01-31');
});
test('CPAS : convocation, date en toutes lettres, documents demandés, dossier', () => {
  const r = analyser(C.cpas);
  assert.equal(r.expediteur, 'le CPAS');
  assert.equal(r.type, 'Convocation ou rendez-vous');
  assert.equal(r.objet, 'votre demande d\'aide');
  assert.ok(r.dates.some(d => d.iso === '2027-01-08'));
  assert.equal(r.actions.length, 2);
  assert.ok(r.references.includes('CPAS-2026-778'));
});
test('ONEM : décision de refus', () => {
  const r = analyser(C.onem);
  assert.equal(r.expediteur, 'l’ONEM (chômage)');
  assert.equal(r.type, 'Décision');
  assert.match(enClair(r), /^Ce courrier vient de l’ONEM/);
});
test('mutuelle : documents manquants, délai en jours, référence', () => {
  const r = analyser(C.mutuelle);
  assert.equal(r.expediteur, 'votre mutuelle');
  assert.equal(r.type, 'Demande de documents');
  assert.deepEqual(r.delais, ['15 jours']);
  assert.ok(r.references.includes('MUT/7744'));
  assert.match(enClair(r), /Délai indiqué : 15 jours/);
});
test('école : convocation avec date', () => {
  const r = analyser(C.ecole);
  assert.equal(r.expediteur, 'l’école');
  assert.equal(r.type, 'Convocation ou rendez-vous');
  assert.ok(r.dates.some(d => d.iso === '2027-01-20'));
});
test('propriétaire : loyer, montant, « 1er février »', () => {
  const r = analyser(C.proprio);
  assert.equal(r.expediteur, 'le propriétaire (logement)');
  assert.deepEqual(r.montants, ['742,00 €']);
  assert.ok(r.dates.some(d => d.iso === '2027-02-01'));
});
test('huissier : mise en demeure prioritaire, délai « huit jours »', () => {
  const r = analyser(C.huissier);
  assert.equal(r.expediteur, 'un huissier de justice');
  assert.equal(r.type, 'Mise en demeure ou recouvrement');
  assert.match(enClair(r), /^Ce courrier vient d’un huissier de justice\. Il s’agit probablement d’une mise en demeure/);
  assert.deepEqual(r.delais, ['8 jours']);
  assert.deepEqual(r.montants, ['312,80 €']);
});
test('commune : attestation, date avec points', () => {
  const r = analyser(C.commune);
  assert.equal(r.expediteur, 'la commune');
  assert.equal(r.type, 'Attestation');
  assert.ok(r.dates.some(d => d.iso === '2019-05-03' && !d.limite));
});
test('information : pas de demande, conseil de conserver', () => {
  const r = analyser(C.info);
  assert.equal(r.expediteur, 'l’opérateur de téléphone ou d’Internet');
  assert.equal(r.actions.length, 0);
  assert.match(enClair(r), /courrier d’information/);
});
test('document vide : message clair, pas d’erreur', () => {
  const r = analyser('   ');
  assert.ok(r.vide);
  assert.match(enClair(r), /Rendre lisible/);
});
