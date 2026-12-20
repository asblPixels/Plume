'use strict';
// Client du canal local de Plume (desktop/agent-channel.js) : lit le port et le jeton, envoie une commande.
const fs = require('fs'), net = require('net'), os = require('os'), path = require('path');

// Dossier de données de Plume (même emplacement que app.getPath('userData') d'Electron).
function dossierPlume() {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || '', 'Plume');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Plume');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Plume');
}

function appeler(dossier, methode, params = {}) {
  let port, jeton;
  try {
    port = JSON.parse(fs.readFileSync(path.join(dossier, 'agent-connection.json'), 'utf8')).port;
    jeton = fs.readFileSync(path.join(dossier, 'agent-control.token'), 'utf8').trim();
  } catch {
    return Promise.reject(new Error('Plume ne répond pas : lancez Plume avec PLUME_AGENT_CONTROL=1'));
  }
  return new Promise((resolve, reject) => {
    const c = net.connect(port, '127.0.0.1');
    const delai = setTimeout(() => { c.destroy(); reject(new Error('Plume ne répond pas à temps')); }, 5000);
    let recu = '';
    c.setEncoding('utf8');
    c.on('connect', () => c.write(JSON.stringify({ id: 1, method: 'auth', params: { token: jeton } }) + '\n' +
      JSON.stringify({ id: 2, method: methode, params }) + '\n'));
    c.on('data', d => {
      recu += d;
      const lignes = recu.split('\n'); recu = lignes.pop();
      for (const l of lignes) {
        const r = JSON.parse(l);
        if (r.id === 1 && !r.ok) { clearTimeout(delai); c.destroy(); return reject(new Error(r.error)); }
        if (r.id === 2) { clearTimeout(delai); c.end(); return r.ok ? resolve(r.result) : reject(new Error(r.error)); }
      }
    });
    c.on('error', e => { clearTimeout(delai); reject(new Error('connexion à Plume impossible : ' + e.message)); });
    c.on('close', () => { clearTimeout(delai); reject(new Error('Plume a fermé la connexion sans répondre')); });
  });
}

module.exports = { appeler, dossierPlume };
