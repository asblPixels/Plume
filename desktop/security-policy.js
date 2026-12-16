'use strict';
function trustedPlumeURL(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'plume:' && u.hostname === 'app' &&
      !u.port && !u.username && !u.password;
  } catch { return false; }
}
function validManifest(m) {
  if (!m || typeof m.version !== 'string' || !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(m.version) ||
      !Array.isArray(m.files) || !m.files.length || m.files.length > 20000) return false;
  const seen = new Set();
  let total = 0;
  for (const f of m.files) {
    if (!f || typeof f.path !== 'string' || !/^[\w.-]+(?:\/[\w.-]+)*$/.test(f.path) ||
        f.path.split('/').some(p => p === '.' || p === '..' || p.endsWith('.') ||
          /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)) ||
        !Number.isSafeInteger(f.size) || f.size < 0 || f.size > 256 * 1024 * 1024 ||
        typeof f.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(f.sha256)) return false;
    const key = f.path.toLowerCase();
    if (key === 'version.json' || seen.has(key)) return false;
    seen.add(key);
    total += f.size;
    if (total > 2 * 1024 * 1024 * 1024) return false;
  }
  return seen.has('index.html');
}
module.exports = { trustedPlumeURL, validManifest };
