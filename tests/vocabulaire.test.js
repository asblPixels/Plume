// V8-28 : pas de promesse absolue non prouvée dans l'interface, le README et les notes de version.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const INTERDIT = /100\s?%\s?(compatible|fid[eè]le|conforme)|enti[eè]rement conforme|parfaitement fid[eè]le|fid[eè]lit[eé] (totale|parfaite|compl[eè]te)|conversion int[eé]grale|conservation int[eé]grale|conforme (PDF\/A|PDF\/UA|eIDAS|RGPD)/i;
const fichiers = () => [
  'README.md', 'index.html',
  ...fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f),
  ...fs.readdirSync(path.join(root, 'docs/notes-de-version')).map(f => 'docs/notes-de-version/' + f).filter(f => /v(7\.[5-9]|[89]|1\d)/.test(f))
];
test('aucune promesse absolue (« 100 % compatible », « conforme PDF/A »…)', () => {
  const trouve = [];
  for (const f of fichiers()) fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((l, i) => { const m = INTERDIT.exec(l); if (m) trouve.push(`${f}:${i + 1} « ${m[0]} »`); });
  assert.deepEqual(trouve, []);
});
