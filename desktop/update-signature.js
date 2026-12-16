'use strict';
const { createPublicKey, verify } = require('node:crypto');
// Vérifie les octets exacts publiés, avant toute interprétation JSON.
function verifyManifestSignature(bytes, signature, publicKey) {
  try {
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 16 * 1024 * 1024 ||
        typeof signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false;
    const raw = Buffer.from(signature, 'base64');
    if (raw.length !== 64 || raw.toString('base64') !== signature) return false;
    const key = createPublicKey(publicKey);
    return key.asymmetricKeyType === 'ed25519' && verify(null, bytes, key, raw);
  } catch { return false; }
}
module.exports = { verifyManifestSignature };
