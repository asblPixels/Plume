/* Contrôle PDF isolé : aucune commande ni chemin fourni par la fenêtre. */
'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

function executer(binary, args) {
  return new Promise((resolve, reject) => {
    execFile(binary, args, { timeout: 60000, maxBuffer: 2 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        if (error && ![2, 3].includes(error.code)) return reject(error);
        resolve({ code: error ? error.code : 0, stdout, stderr });
      });
  });
}
function register(ipcMain, binary) {
  ipcMain.handle('plume:qpdf-available', async () => {
    try { return (await executer(binary, ['--version'])).code === 0; } catch { return false; }
  });
  ipcMain.handle('plume:qpdf-check', async (event, data) => {
    if (!(data instanceof Uint8Array) || data.byteLength > 256 * 1024 * 1024
        || Buffer.from(data.subarray(0, 5)).toString() !== '%PDF-') {
      throw new Error('PDF invalide ou supérieur à 256 Mio.');
    }
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'plume-qpdf-'));
    try {
      const file = path.join(dir, 'document.pdf');
      await fs.writeFile(file, data, { mode: 0o600 });
      const result = await executer(binary, ['--check', file]);
      return { ok: result.code === 0, avertissements: result.code === 3,
        rapport: (result.stdout + result.stderr).split(dir).join('[dossier temporaire]') };
    } finally { await fs.rm(dir, { recursive: true, force: true }); }
  });
}
module.exports = { register };
