'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { atomicSave } = require('../atomic-save');
test('création, remplacement et échec sans perte', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-save-'));
  try {
    const target = path.join(dir, 'document.docx');
    atomicSave(target, Buffer.from('original'));
    assert.equal(fs.readFileSync(target, 'utf8'), 'original');
    for (const method of ['writeFileSync', 'fsyncSync', 'renameSync']) {
      const io = Object.create(fs);
      io[method] = () => { throw new Error('échec simulé'); };
      assert.throws(() => atomicSave(target, Buffer.from('nouveau'), io));
      assert.equal(fs.readFileSync(target, 'utf8'), 'original');
      assert.deepEqual(fs.readdirSync(dir), ['document.docx']);
    }
    atomicSave(target, Buffer.from('nouveau'));
    assert.equal(fs.readFileSync(target, 'utf8'), 'nouveau');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
