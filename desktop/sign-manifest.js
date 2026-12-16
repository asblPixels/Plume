'use strict';
const fs = require('node:fs');
const { createPrivateKey, createPublicKey, sign } = require('node:crypto');
const { validManifest } = require('./security-policy');
const { verifyManifestSignature } = require('./update-signature');
const { atomicSave } = require('./atomic-save');
function main() {
  const manifest = process.argv[2];
  const secret = process.env.PLUME_SIGNING_KEY_FILE;
  if (!manifest || !secret) throw new Error('Usage: PLUME_SIGNING_KEY_FILE + node desktop/sign-manifest.js chemin/version.json');
  const bytes = fs.readFileSync(manifest);
  if (bytes.length > 16 * 1024 * 1024 || !validManifest(JSON.parse(bytes.toString('utf8')))) throw new Error('Manifeste invalide');
  const key = createPrivateKey(fs.readFileSync(secret));
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Clé Ed25519 requise');
  const pub = createPublicKey(key).export({type:'spki',format:'pem'});
  const trusted = require('./update-trust-key');
  if (!trusted || createPublicKey(trusted).export({type:'spki',format:'pem'}) !== pub) throw new Error('Clé publique de production absente ou différente');
  const signature = sign(null, bytes, key).toString('base64');
  if (!verifyManifestSignature(bytes, signature, pub)) throw new Error('Auto-vérification échouée');
  atomicSave(manifest + '.sig', Buffer.from(signature + '\n'));
  console.log('Manifeste signé et vérifié.');
}
try { main(); } catch { console.error('Signature refusée : vérifier le manifeste et la configuration des clés.'); process.exitCode = 1; }
