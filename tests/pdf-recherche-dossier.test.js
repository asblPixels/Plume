'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/pdf-recherche-dossier.js');

const dossier = [
  { nom: 'a.pdf', pages: ['Le Chat dort.', 'Rien ici.', 'Un chat et un CHAT.'] },
  { nom: 'b.pdf', pages: ['Les chats miaulent.', 'rechat'] },
];

test('casse insensible par défaut, sensible avec l’option', async () => {
  const r = await R.rechercherDansDossier(dossier, 'chat');
  assert.equal(r.total, 5);
  const s = await R.rechercherDansDossier(dossier, 'chat', { casse: true });
  assert.equal(s.total, 3);
  assert.equal(s.resultats[0].page, 3);
});

test('mot entier exclut les formes accolées, accents compris', async () => {
  const r = await R.rechercherDansDossier(
    [{ nom: 'c.pdf', pages: ['élève lève élevé', 'chats chat'] }],
    'lève',
    { motEntier: true },
  );
  assert.equal(r.total, 1);
  const c = await R.rechercherDansDossier(dossier, 'chat', { motEntier: true });
  assert.equal(c.total, 3);
});

test('extrait autour du terme avec points de suite et espaces normalisés', async () => {
  const texte = 'Début du texte\n  avec beaucoup de mots avant le terme cherché ici et après encore des mots';
  const r = await R.rechercherDansDossier([{ nom: 'd.pdf', pages: [texte] }], 'cherché', { contexte: 20 });
  assert.equal(r.resultats.length, 1);
  assert.ok(r.resultats[0].extrait.includes('cherché'));
  assert.ok(r.resultats[0].extrait.startsWith('…'));
  assert.ok(r.resultats[0].extrait.endsWith('…'));
  assert.ok(!r.resultats[0].extrait.includes('\n'));
});

test('un résultat par page avec le nombre d’occurrences', async () => {
  const r = await R.rechercherDansDossier(dossier, 'chat');
  const p3 = r.resultats.find((x) => x.fichier === 'a.pdf' && x.page === 3);
  assert.equal(p3.occurrences, 2);
  assert.equal(r.resultats.length, 4);
});

test('PDF sans texte signalé, pas ignoré', async () => {
  const r = await R.rechercherDansDossier(
    [{ nom: 'scan.pdf', pages: ['   ', ''] }, { nom: 'ok.pdf', pages: ['chat'] }],
    'chat',
  );
  const scan = r.fichiers.find((f) => f.fichier === 'scan.pdf');
  assert.equal(scan.statut, 'sans-texte');
  assert.ok(scan.message.length > 0);
  assert.equal(r.total, 1);
  assert.deepEqual(r.signales.map((f) => f.fichier), ['scan.pdf']);
});

test('PDF protégé et erreur de lecture signalés sans planter', async () => {
  const protege = { nom: 'secret.pdf', pages: async () => { throw Object.assign(new Error('pw'), { name: 'PasswordException' }); } };
  const casse = { nom: 'casse.pdf', pages: async () => { throw new Error('format'); } };
  const r = await R.rechercherDansDossier([protege, casse, { nom: 'ok.pdf', pages: ['chat'] }], 'chat');
  assert.equal(r.fichiers.find((f) => f.fichier === 'secret.pdf').statut, 'protege');
  assert.equal(r.fichiers.find((f) => f.fichier === 'casse.pdf').statut, 'erreur');
  assert.equal(r.total, 1);
  assert.equal(r.signales.length, 2);
});

test('fonction fournissant le texte et terme avec regex ou vide', async () => {
  const r = await R.rechercherDansDossier([{ nom: 'f.pdf', pages: async () => ['a.c abc', 'ligne coupée\nici'] }], 'a.c');
  assert.equal(r.total, 1);
  const v = await R.rechercherDansDossier(dossier, '   ');
  assert.equal(v.total, 0);
  assert.deepEqual(v.resultats, []);
  const multi = await R.rechercherDansDossier([{ nom: 'f.pdf', pages: ['ligne coupée\nici'] }], 'coupée ici');
  assert.equal(multi.total, 1);
});
