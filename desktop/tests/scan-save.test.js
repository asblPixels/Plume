'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { saveScan, cleanName } = require('../scan-save');
const PDF = Buffer.from('%PDF-1.7\n%%EOF');

test('enregistre dans le dossier sans écraser', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  const a = saveScan(path.join(dir, 'Plume'), 'Scan 12-12-26 10-00.pdf', PDF);
  const b = saveScan(path.join(dir, 'Plume'), 'Scan 12-12-26 10-00.pdf', PDF);
  assert.strictEqual(path.basename(a), 'Scan 12-12-26 10-00.pdf');
  assert.strictEqual(path.basename(b), 'Scan 12-12-26 10-00 (2).pdf');
});

test('aucun chemin ne sort du dossier', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  for (const n of ['../../evil.pdf', '..\\..\\evil.pdf', '/etc/passwd', 'C:\\Windows\\x.pdf', '..', '']) {
    const p = saveScan(dir, n, PDF);
    assert.strictEqual(path.dirname(p), dir, n);
  }
});

test('noms réservés Windows et caractères interdits', () => {
  assert.strictEqual(cleanName('CON.pdf'), '_CON');
  assert.strictEqual(cleanName('CON.txt.pdf'), '_CON.txt');
  assert.strictEqual(cleanName('LPT1.pdf'), '_LPT1');
  assert.strictEqual(cleanName('C:\\Windows\\x.pdf'), 'x');
  assert.strictEqual(cleanName('a:b*c?.pdf'), 'a_b_c_');
});

test('refuse ce qui n’est pas un PDF', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  assert.throws(() => saveScan(dir, 'x.pdf', Buffer.from('MZ...')));
});
