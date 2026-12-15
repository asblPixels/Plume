'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyArchive, FILES, URL } = require('../prepare-qpdf');
test('rejects altered dependency archives before extraction', () => {
  assert.throws(() => verifyArchive(Buffer.from('untrusted')), /SHA256 mismatch/);
});
test('bundles only flat executable dependencies from pinned upstream', () => {
  assert.match(URL, /^https:\/\/github.com\/qpdf\/qpdf\/releases\/download\/v12\.2\.0\//);
  assert.deepEqual(FILES, ['qpdf.exe', 'qpdf30.dll']);
  for (const name of FILES) assert.match(name, /^[a-zA-Z0-9_.-]+\.(exe|dll)$/);
});
