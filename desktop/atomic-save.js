'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Same-directory replacement: never truncate the original before the new data is durable.
function atomicSave(target, data, io = fs) {
  const dest = path.resolve(target);
  const bytes = Buffer.from(data);
  let mode = 0o600;
  try {
    const st = io.lstatSync(dest);
    if (!st.isFile() || st.isSymbolicLink()) throw new Error('Destination non régulière');
    mode = st.mode & 0o777;
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const tmp = path.join(path.dirname(dest), '.plume-' + crypto.randomUUID() + '.tmp');
  let fd, created = false;
  try {
    fd = io.openSync(tmp, 'wx', mode);
    created = true;
    io.writeFileSync(fd, bytes);
    io.fsyncSync(fd);
    io.closeSync(fd);
    fd = undefined;
    io.renameSync(tmp, dest);
    created = false;
  } finally {
    if (fd !== undefined) { try { io.closeSync(fd); } catch {} }
    if (created) { try { io.unlinkSync(tmp); } catch {} }
  }
}
module.exports = { atomicSave };
