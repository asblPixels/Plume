'use strict';
// Canal local de pilotage (désactivé par défaut) : écoute sur 127.0.0.1 uniquement,
// jeton obligatoire, liste blanche de commandes. Un agent ne peut lancer que ces commandes.
const net = require('net'), crypto = require('crypto');

// Commandes en lecture seule : elles ouvrent un écran sans modifier le document.
const AUTORISEES = ['wordCount', 'about'];
const MAX_LIGNE = 1 << 20;   // 1 Mio : au-delà, la connexion est fermée
const DELAI_AUTH = 10000;    // 10 s pour s'identifier

function jetonValide(recu, attendu) {
  const a = Buffer.from(String(recu || '')), b = Buffer.from(attendu);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function creerCanal({ jeton, autorisees = AUTORISEES, lancerCommande }) {
  const ids = new Set(autorisees);
  return net.createServer(socket => {
    let authentifie = false, tampon = '', file = Promise.resolve();
    socket.setEncoding('utf8');
    const repondre = obj => { if (!socket.destroyed) socket.write(JSON.stringify(obj) + '\n'); };
    const fermer = (id, error) => { repondre({ id: id ?? null, ok: false, error }); socket.end(); };
    const delai = setTimeout(() => { if (!authentifie) socket.destroy(); }, DELAI_AUTH);
    socket.on('close', () => clearTimeout(delai));
    socket.on('error', () => { });

    async function traiter(msg) {
      const { id, method, params = {} } = msg;
      if (!authentifie) {
        if (method !== 'auth' || !jetonValide(params.token, jeton)) return fermer(id, 'authentification requise');
        authentifie = true;
        return repondre({ id, ok: true, result: { authentifie: true } });
      }
      if (method === 'list') return repondre({ id, ok: true, result: [...ids] });
      if (method === 'run') {
        if (!ids.has(params.id)) return repondre({ id, ok: false, error: 'commande non autorisée' });
        try { return repondre({ id, ok: true, result: await lancerCommande(params.id) }); }
        catch (e) { return repondre({ id, ok: false, error: String(e.message || e) }); }
      }
      return repondre({ id, ok: false, error: 'méthode inconnue' });
    }

    socket.on('data', morceau => {
      tampon += morceau;
      if (tampon.length > MAX_LIGNE && !tampon.includes('\n')) return socket.destroy();
      let fin;
      while ((fin = tampon.indexOf('\n')) >= 0) {
        const ligne = tampon.slice(0, fin); tampon = tampon.slice(fin + 1);
        let msg;
        try { msg = JSON.parse(ligne); } catch { return fermer(null, 'JSON invalide'); }
        if (!msg || typeof msg !== 'object') return fermer(null, 'requête invalide');
        // une requête à la fois, dans l'ordre d'arrivée
        file = file.then(() => traiter(msg)).catch(() => { });
      }
    });
  });
}

module.exports = { creerCanal, AUTORISEES, jetonValide };
