// V9-01 bibliothèque de courriers belges : remplissage, validation, mise à jour depuis le site.
// Usage : node --test tests/courriers-be.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const C = require('../js/courriers-be.js');
const JSON_SITE = JSON.parse(fs.readFileSync(path.join(__dirname, '../js/modeles-courriers.json'), 'utf8'));

test('la copie embarquée est identique au fichier publié sur le site', () => {
  assert.deepStrictEqual(C.EMBARQUE, JSON_SITE);
});

test('tous les organismes demandés sont couverts', () => {
  const orgs = new Set(JSON_SITE.courriers.map(c => c.organisme));
  for (const o of ['CPAS', 'Mutuelle', 'ONEM', 'SPF Finances', 'Commune', 'Propriétaire', 'Énergie', 'École']) assert.ok(orgs.has(o), o);
  assert.ok(JSON_SITE.courriers.every(C.valide), 'chaque modèle est valide');
});

test('remplir : champs, blocs facultatifs, valeurs vides', () => {
  assert.strictEqual(C.remplir('Bonjour {nom}', { nom: ' Ana ' }), 'Bonjour Ana');
  assert.strictEqual(C.remplir('Objet[[ — dossier {ref}]]', { ref: '' }), 'Objet');
  assert.strictEqual(C.remplir('Objet[[ — dossier {ref}]]', { ref: 'A12' }), 'Objet — dossier A12');
  assert.strictEqual(C.remplir('[[a {x} b {y}]]', { x: '1' }), '', 'un champ vide retire tout le bloc');
  assert.strictEqual(C.remplir('Texte {inconnu}.', {}), 'Texte .');
});

test('corps HTML : tout est échappé, les paragraphes vides disparaissent', () => {
  const def = { corps: ['A {x}', '[[B {y}]]', 'C'] };
  const h = C.corpsHtml(def, { x: '<script>alert(1)</script>\nligne 2' });
  assert.ok(!h.includes('<script>') && h.includes('&lt;script&gt;'), 'aucun HTML injecté');
  assert.ok(h.includes('<br>ligne 2'), 'retour à la ligne conservé');
  assert.strictEqual((h.match(/<p /g) || []).length, 2, 'paragraphe facultatif vide retiré');
});

test('versModele : champs communs, destinataire fixe ou demandé', () => {
  const lettre = (v, objet, corps) => ({ v, objet, corps });
  const cpas = C.versModele(JSON_SITE.courriers.find(c => c.id === 'cpas-aide'), lettre);
  const ks = cpas.champs.map(c => c.k);
  assert.deepStrictEqual(ks.slice(0, 2), ['nom', 'adresse']);
  assert.ok(!ks.includes('dest') && ks.includes('lieu') && ks.includes('commune'));
  const r = cpas.html({ nom: 'Ana', commune: 'Boussu', aide: 'le revenu d’intégration', niss: '' });
  assert.strictEqual(r.v.dest, 'CPAS de Boussu\nService social');
  assert.strictEqual(r.objet, 'Demande d’aide');
  assert.ok(r.corps.includes('le revenu d’intégration'));
  const proprio = C.versModele(JSON_SITE.courriers.find(c => c.id === 'proprio-reparations'), lettre);
  assert.strictEqual(proprio.champs.filter(c => c.k === 'dest').length, 1, 'destinataire demandé une seule fois');
  const libre = C.versModele({ id: 'x1', nom: 'X', fichier: 'X', objet: 'O', corps: ['c'], champs: [] }, lettre);
  assert.ok(libre.champs.some(c => c.k === 'dest'), 'sans destinataire fixe : case « Destinataire » ajoutée');
});

test('mise à jour : la bibliothèque la plus récente et valide gagne', () => {
  const v2 = { version: 2, courriers: [{ id: 'nouveau', nom: 'N', fichier: 'N', objet: 'O', corps: ['c'], champs: [] }] };
  assert.strictEqual(C.plusRecente(C.EMBARQUE, v2).version, 2);
  assert.strictEqual(C.plusRecente(C.EMBARQUE, { version: 9, courriers: [{ id: '!', nom: 1 }] }).version, 1, 'modèles invalides ignorés');
  assert.strictEqual(C.plusRecente(C.EMBARQUE, null, 'nimporte quoi').version, 1);
});

test('charger : site plus récent retenu, hors ligne la copie embarquée reste', async () => {
  const store = {};
  globalThis.localStorage = { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ version: 3, courriers: [{ id: 'nouveau', nom: 'N', fichier: 'N', objet: 'O', corps: ['c'], champs: [] }] }) });
  let lib = await C.charger({ url: 'x' });
  assert.strictEqual(lib.version, 3);
  assert.ok(store['plume-courriers-be'], 'gardée en cache pour la prochaine fois (hors ligne)');
  globalThis.fetch = async () => { throw new Error('hors ligne'); };
  lib = await C.charger({ url: 'x' });
  assert.strictEqual(lib.version, 3, 'cache réutilisé hors ligne');
  delete store['plume-courriers-be'];
  lib = await C.charger({ url: 'x' });
  assert.strictEqual(lib.version, 3, 'déjà en mémoire');
  delete globalThis.fetch; delete globalThis.localStorage;
});
