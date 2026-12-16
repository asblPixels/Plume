'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { trustedPlumeURL, validManifest } = require('../security-policy');
test('origine interne exclusivement', () => {
  assert.equal(trustedPlumeURL('plume://app/index.html'), true);
  for (const url of ['https://app/index.html','plume://evil/index.html','plume://app.evil/index.html','plume://app:123/index.html','plume://user@app/index.html','file:///index.html','',null]) assert.equal(trustedPlumeURL(url), false, String(url));
});
const file = (path = 'index.html') => ({ path, size: 12, sha256: 'a'.repeat(64) });
const manifest = (...files) => ({ version: '8.2.0', files });
test('manifestes valides et invalides', () => {
  assert.equal(validManifest(manifest(file(),file('js/main.js'))), true);
  for (const p of ['../x','/x','C:/x','a\\b','a/../x','CON.txt','a/NUL','a.','version.json','INDEX.HTML']) assert.equal(validManifest(manifest(file(),file(p))), false,p);
  for (const f of [{...file(),size:-1},{...file(),size:1.5},{...file(),size:268435457},{...file(),sha256:'bad'}]) assert.equal(validManifest(manifest(f)),false);
  assert.equal(validManifest(manifest(file('other.js'))),false);
  assert.equal(validManifest({...manifest(file()),version:'8.2'}),false);
  assert.equal(validManifest(null),false);
});
