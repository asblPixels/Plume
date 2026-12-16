'use strict';
const fs = require('node:fs');
const path = require('node:path');
function activateUpdate({ root, bundled, intact, readVer, cmpVer, io = fs, onError = () => {} }) {
  const live = path.join(root, 'actuelle');
  const staged = path.join(root, 'preparee');
  const backup = live + '-ancienne';
  const baseVersion = readVer(bundled);
  const usable = dir => intact(dir) && cmpVer(readVer(dir), baseVersion) > 0;
  try {
    if (!usable(live) && usable(backup)) {
      io.rmSync(live, { recursive: true, force: true });
      io.renameSync(backup, live);
    }
    if (usable(staged) && cmpVer(readVer(staged), usable(live) ? readVer(live) : baseVersion) > 0) {
      io.rmSync(backup, { recursive: true, force: true });
      if (io.existsSync(live)) io.renameSync(live, backup);
      try { io.renameSync(staged, live); }
      catch (err) {
        if (!io.existsSync(live) && io.existsSync(backup)) io.renameSync(backup, live);
        throw err;
      }
    }
  } catch (err) { onError(err); }
  if (usable(live)) return live;
  if (usable(backup)) return backup;
  return bundled;
}
module.exports = { activateUpdate };
