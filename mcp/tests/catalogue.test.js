'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const path = require('path');

test('mcp/commandes.json est à jour avec js/', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'catalogue.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
