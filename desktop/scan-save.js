/* Scan express : enregistre un PDF directement dans un dossier fixe (Documents\Plume).
   Nom nettoyé (pas de chemin, pas de nom réservé Windows), jamais d'écrasement, PDF uniquement. */
'use strict';
const fs = require('fs');
const path = require('path');

function cleanName(name) {
  let base = path.posix.basename(String(name || '').replace(/\\/g, '/')).replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 100);
  if (!base) base = 'Scan';
  if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(base)) base = '_' + base;
  return base;
}

function saveScan(dir, name, data) {
  const buf = Buffer.from(data);
  if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('Seuls les PDF du scanner peuvent être enregistrés ainsi.');
  fs.mkdirSync(dir, { recursive: true });
  const base = cleanName(name);
  for (let i = 1; i < 1000; i++) {
    const p = path.join(dir, i === 1 ? base + '.pdf' : `${base} (${i}).pdf`);
    try { fs.writeFileSync(p, buf, { flag: 'wx' }); return p; }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  throw new Error('Trop de fichiers portent déjà ce nom.');
}

module.exports = { saveScan, cleanName };
