'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { creerServeur } = require('../server');
const { extraire } = require('../catalogue');

const lecture = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-lec-'));
const ecriture = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-ecr-'));
const SERVEUR = path.join(__dirname, '..', 'server.js');

async function client() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await creerServeur({ lecture, ecriture }).connect(a);
  const c = new Client({ name: 'test', version: '0' });
  await c.connect(b);
  return c;
}
const texte = r => JSON.parse(r.content[0].text);

test('les deux outils sont exposés', async () => {
  const c = await client();
  const noms = (await c.listTools()).tools.map(t => t.name).sort();
  assert.deepEqual(noms, ['agent_folders', 'list_commands', 'run_command']);
  await c.close();
});

test('list_commands renvoie les commandes, filtrables', async () => {
  const c = await client();
  const toutes = texte(await c.callTool({ name: 'list_commands', arguments: {} }));
  assert.equal(toutes.length, extraire().length);
  const traduction = texte(await c.callTool({ name: 'list_commands', arguments: { query: 'traduire' } }));
  assert.ok(traduction.some(x => x.id === 'translateDoc'));
  await c.close();
});

test('agent_folders indique les deux dossiers', async () => {
  const c = await client();
  const d = texte(await c.callTool({ name: 'agent_folders', arguments: {} }));
  assert.equal(d.read_folder, fs.realpathSync(lecture));
  assert.equal(d.write_folder, fs.realpathSync(ecriture));
  await c.close();
});

test('sans --read-root et --write-root, le serveur ne démarre pas', () => {
  const r = spawnSync(process.execPath, [SERVEUR], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /obligatoires/);
});

test('un dossier inexistant empêche le démarrage', () => {
  const r = spawnSync(process.execPath, [SERVEUR, '--read-root', '/chemin/absent', '--write-root', ecriture], { encoding: 'utf8' });
  assert.equal(r.status, 2);
});
