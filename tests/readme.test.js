'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { generer } = require('../outils/readme.js');

test('README conserve sa présentation et ne recopie pas les bilans techniques', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-readme-'));
  try {
    fs.mkdirSync(path.join(root, 'js'));
    fs.mkdirSync(path.join(root, 'docs/notes-de-version'), { recursive: true });
    fs.writeFileSync(path.join(root, 'js/app.js'), "VERSION: '8.3.0'");
    fs.writeFileSync(path.join(root, 'docs/notes-de-version/v8.3.0.md'), '# Notes\n\nBilan technique interne');
    const template = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
    fs.writeFileSync(path.join(root, 'README.md'), template);
    const result = generer(root);
    assert.match(result, /^# Plume 8\.3$/m);
    assert.ok(result.includes('**Plume 8.3.0** · [Téléchargements et publications]')); 
    assert.ok(!result.includes('(docs/notes-de-version')); 
    for (const interne of ['docs/feuille-de-route-v8-v10.md', 'docs/cahier-des-charges-v8-v10.md', 'docs/developpement.md']) assert.ok(!result.includes(interne));
    assert.ok(!result.includes('Bilan technique interne'));
    assert.ok(result.includes('artwork/plume-design.jpg'));
    fs.writeFileSync(path.join(root, 'README.md'), result);
    assert.equal(generer(root), result);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('la maquette du README est conservée hors des ressources distribuées', () => {
  const root = path.join(__dirname, '..');
  const asset = 'artwork/plume-design.jpg';
  const md = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(md.includes(asset));
  assert.ok(fs.statSync(path.join(root, asset)).isFile());
  assert.ok(!require('../version.json').files.some(file => file.path === asset || file.path === 'docs/captures/plume-design.jpg'));
});
