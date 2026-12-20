'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const net = require('net');
const { creerCanal, jetonValide } = require('../agent-channel');

const JETON = 'a'.repeat(64);

// Ouvre le canal, envoie des lignes et récupère les réponses jusqu'à la fermeture.
function echanger(lignes, { jeton = JETON, appels = [] } = {}) {
  return new Promise((resolve, reject) => {
    const serveur = creerCanal({ jeton, lancerCommande: async id => { appels.push(id); return { lance: id }; } });
    serveur.listen(0, '127.0.0.1', () => {
      const { port } = serveur.address();
      const c = net.connect(port, '127.0.0.1');
      let recu = '';
      c.setEncoding('utf8');
      c.on('data', d => recu += d);
      c.on('error', () => { });
      c.on('close', () => { serveur.close(); resolve(recu.split('\n').filter(Boolean).map(l => JSON.parse(l))); });
      for (const l of lignes) c.write(l);
      setTimeout(() => c.end(), 150);
      setTimeout(() => { c.destroy(); }, 3000);
    });
    serveur.on('error', reject);
  });
}
const auth = (jeton = JETON) => JSON.stringify({ id: 1, method: 'auth', params: { token: jeton } }) + '\n';

test('sans jeton valide, aucune commande n’est acceptée', async () => {
  const appels = [];
  const r = await echanger([JSON.stringify({ id: 2, method: 'list' }) + '\n'], { appels });
  assert.equal(r[0].ok, false);
  assert.match(r[0].error, /authentification/);
  assert.deepEqual(appels, []);
});

test('un mauvais jeton est refusé', async () => {
  const r = await echanger([auth('b'.repeat(64))]);
  assert.equal(r[0].ok, false);
});

test('après authentification, list renvoie la liste blanche seulement', async () => {
  const r = await echanger([auth(), JSON.stringify({ id: 2, method: 'list' }) + '\n']);
  assert.equal(r[0].ok, true);
  assert.deepEqual(r[1].result, ['wordCount', 'about']);
});

test('run lance une commande autorisée', async () => {
  const appels = [];
  const r = await echanger([auth(), JSON.stringify({ id: 3, method: 'run', params: { id: 'wordCount' } }) + '\n'], { appels });
  assert.equal(r[1].ok, true);
  assert.deepEqual(appels, ['wordCount']);
});

test('run refuse une commande hors liste blanche, même une commande qui modifie le document', async () => {
  const appels = [];
  const lignes = ['print', 'file.delete', 'translateDoc'].map((id, i) => JSON.stringify({ id: 10 + i, method: 'run', params: { id } }) + '\n');
  const r = await echanger([auth(), ...lignes], { appels });
  assert.deepEqual(r.slice(1).map(x => x.ok), [false, false, false]);
  assert.deepEqual(appels, []);
});

test('un JSON invalide ferme la connexion', async () => {
  const r = await echanger([auth(), '{pas du json\n']);
  assert.equal(r.at(-1).ok, false);
  assert.match(r.at(-1).error, /JSON/);
});

test('une ligne de plus de 1 Mio sans fin de ligne ferme la connexion', async () => {
  const r = await echanger(['x'.repeat((1 << 20) + 10)]);
  assert.equal(r.length, 0);
});

test('jetonValide compare sans fuite de longueur et refuse le vide', () => {
  assert.equal(jetonValide(JETON, JETON), true);
  assert.equal(jetonValide('', JETON), false);
  assert.equal(jetonValide(undefined, JETON), false);
});

test('le canal n’écoute que sur la boucle locale', async () => {
  const s = creerCanal({ jeton: JETON, lancerCommande: async () => null });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  assert.equal(s.address().address, '127.0.0.1');
  await new Promise(r => s.close(r));
});
