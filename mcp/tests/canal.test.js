'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { creerServeur } = require('../server');
// le vrai canal de Plume, utilisé tel quel
const { creerCanal } = require('../../desktop/agent-channel');

const JETON = 'c'.repeat(64);

// Lance le canal de Plume dans un dossier temporaire, comme le fait desktop/main.js.
async function plumeLance(lancees = []) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-userdata-'));
  const canal = creerCanal({ jeton: JETON, lancerCommande: async id => { lancees.push(id); return { lancee: id }; } });
  await new Promise(r => canal.listen(0, '127.0.0.1', r));
  fs.writeFileSync(path.join(dossier, 'agent-control.token'), JETON);
  fs.writeFileSync(path.join(dossier, 'agent-connection.json'), JSON.stringify({ port: canal.address().port }));
  return { dossier, fermer: () => new Promise(r => canal.close(r)) };
}

async function client(plume) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-dir-'));
  const [a, b] = InMemoryTransport.createLinkedPair();
  await creerServeur({ lecture: dir, ecriture: dir, plume }).connect(a);
  const c = new Client({ name: 'test', version: '0' });
  await c.connect(b);
  return c;
}
const texte = r => r.content[0].text;

test('run_command lance une commande autorisée dans Plume', async () => {
  const lancees = [];
  const p = await plumeLance(lancees);
  const c = await client(p.dossier);
  const r = await c.callTool({ name: 'run_command', arguments: { id: 'wordCount' } });
  assert.equal(r.isError, undefined);
  assert.deepEqual(JSON.parse(texte(r)), { lancee: 'wordCount' });
  assert.deepEqual(lancees, ['wordCount']);
  await c.close(); await p.fermer();
});

test('run_command refuse une commande hors liste blanche sans rien lancer', async () => {
  const lancees = [];
  const p = await plumeLance(lancees);
  const c = await client(p.dossier);
  const r = await c.callTool({ name: 'run_command', arguments: { id: 'file.delete' } });
  assert.equal(r.isError, true);
  assert.match(texte(r), /non autorisée/);
  assert.deepEqual(lancees, []);
  await c.close(); await p.fermer();
});

test('sans Plume lancé, un message clair au lieu d’une erreur brute', async () => {
  const vide = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-vide-'));
  const c = await client(vide);
  const r = await c.callTool({ name: 'run_command', arguments: { id: 'wordCount' } });
  assert.equal(r.isError, true);
  assert.match(texte(r), /PLUME_AGENT_CONTROL=1/);
  await c.close();
});

test('un mauvais jeton est refusé', async () => {
  const p = await plumeLance();
  fs.writeFileSync(path.join(p.dossier, 'agent-control.token'), 'd'.repeat(64));
  const c = await client(p.dossier);
  const r = await c.callTool({ name: 'run_command', arguments: { id: 'wordCount' } });
  assert.equal(r.isError, true);
  assert.match(texte(r), /authentification/);
  await c.close(); await p.fermer();
});
