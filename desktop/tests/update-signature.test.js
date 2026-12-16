'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, sign } = require('node:crypto');
const { verifyManifestSignature } = require('../update-signature');
test('signature Ed25519 et refus des altérations', () => {
  const keys = generateKeyPairSync('ed25519');
  const pub = keys.publicKey.export({type:'spki',format:'pem'});
  const other = generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
  const bytes = Buffer.from('{"version":"8.2.0"}');
  const sig = sign(null,bytes,keys.privateKey).toString('base64');
  assert.equal(verifyManifestSignature(bytes,sig,pub),true);
  assert.equal(verifyManifestSignature(Buffer.concat([bytes,Buffer.from(' ')]),sig,pub),false);
  assert.equal(verifyManifestSignature(bytes,sig,other),false);
  for (const bad of ['',null,'invalid',sig.slice(1)]) assert.equal(verifyManifestSignature(bytes,bad,pub),false);
});
