'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
async function consumeBounded(response, limit, consume) {
  if (!Number.isSafeInteger(limit) || limit < 0 || !response.body) throw Error('Réponse invalide');
  const reader = response.body.getReader();
  let total = 0, done = false;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) { done = true; return total; }
      total += part.value.byteLength;
      if (total > limit) throw Error('Taille maximale dépassée');
      await consume(Buffer.from(part.value.buffer, part.value.byteOffset, part.value.byteLength));
    }
  } finally {
    if (!done) { try { await reader.cancel(); } catch {} }
    reader.releaseLock();
  }
}
async function readBounded(response, limit) {
  const chunks = [];
  await consumeBounded(response, limit, chunk => chunks.push(Buffer.from(chunk)));
  return Buffer.concat(chunks);
}
async function downloadVerified(response, dest, entry) {
  const handle = await fs.promises.open(dest, 'wx', 0o600);
  let ok = false;
  try {
    const hash = createHash('sha256');
    const size = await consumeBounded(response, entry.size, async chunk => {
      hash.update(chunk);
      for (let offset = 0; offset < chunk.length;) {
        const { bytesWritten } = await handle.write(chunk, offset, chunk.length - offset, null);
        if (!bytesWritten) throw Error('Écriture incomplète');
        offset += bytesWritten;
      }
    });
    if (size !== entry.size || hash.digest('hex') !== entry.sha256) throw Error('Fichier incomplet ou altéré');
    await handle.sync();
    ok = true;
  } finally {
    try { await handle.close(); } finally { if (!ok) await fs.promises.rm(dest, {force:true}); }
  }
}
function hashFile(file) {
  const hash = createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const chunk = Buffer.allocUnsafe(64 * 1024);
  try {
    let count;
    while ((count = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0) hash.update(chunk.subarray(0,count));
    return hash.digest('hex');
  } finally { fs.closeSync(fd); }
}
module.exports = { readBounded, downloadVerified, hashFile };
