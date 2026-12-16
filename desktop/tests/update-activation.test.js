'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { activateUpdate } = require('../update-activation');
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-update-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bundled = path.join(root, 'bundled');
  const live = path.join(root, 'actuelle');
  const staged = path.join(root, 'preparee');
  const backup = live + '-ancienne';
  function put(dir, version, good = true) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'version'), String(version));
    if (good) fs.writeFileSync(path.join(dir, 'valid'), 'ok');
  }
  const readVer = dir => Number(fs.readFileSync(path.join(dir, 'version'), 'utf8'));
  const intact = dir => fs.existsSync(path.join(dir, 'valid'));
  put(bundled, 1);
  const run = (io = fs) => activateUpdate({ root, bundled, intact, readVer, cmpVer: (a,b) => a-b, io });
  return { live, staged, backup, bundled, put, readVer, run };
}
test('nouvelle version activée et ancienne conservée', t => {
  const f = fixture(t); f.put(f.live, 2); f.put(f.staged, 3);
  assert.equal(f.run(), f.live); assert.equal(f.readVer(f.live), 3);
  assert.equal(f.readVer(f.backup), 2);
});
test('version préparée corrompue ignorée', t => {
  const f = fixture(t); f.put(f.live, 2); f.put(f.staged, 3, false);
  assert.equal(f.run(), f.live); assert.equal(f.readVer(f.live), 2);
});
test('pas de rétrogradation de la version active valide', t => {
  const f = fixture(t); f.put(f.live, 3); f.put(f.staged, 2);
  assert.equal(f.run(), f.live); assert.equal(f.readVer(f.live), 3);
});
test('reprise après interruption entre les deux renommages', t => {
  const f = fixture(t); f.put(f.backup, 2); f.put(f.staged, 3);
  assert.equal(f.run(), f.live); assert.equal(f.readVer(f.live), 3);
  assert.equal(f.readVer(f.backup), 2);
});
test('échec de promotion : restauration de la version précédente', t => {
  const f = fixture(t); f.put(f.live, 2); f.put(f.staged, 3);
  const io = { ...fs, renameSync(a,b) { if (a === f.staged) throw Error('simulation'); fs.renameSync(a,b); } };
  assert.equal(f.run(io), f.live); assert.equal(f.readVer(f.live), 2);
});
test('version active corrompue : secours puis version embarquée', t => {
  const f = fixture(t); f.put(f.live, 3, false); f.put(f.backup, 2);
  assert.equal(f.run(), f.live); assert.equal(f.readVer(f.live), 2);
  fs.rmSync(f.live, {recursive:true,force:true});
  assert.equal(f.run(), f.bundled);
});
