'use strict';
// Liste des commandes de Plume, extraite des appels cmd('id', 'libellé') de js/*.js.
// Usage : node mcp/catalogue.js            → écrit mcp/commandes.json
//         node mcp/catalogue.js --check    → échoue si le fichier n'est plus à jour
const fs = require('fs'), path = require('path');
const JS = path.join(__dirname, '..', 'js');
const SORTIE = path.join(__dirname, 'commandes.json');
const CHAINE = "'((?:[^'\\\\]|\\\\.)*)'";
const APPEL = new RegExp('\\bcmd\\(\\s*' + CHAINE + '\\s*,\\s*' + CHAINE, 'g');
const unescape = s => s.replace(/\\(.)/g, '$1');

function extraire(dossier = JS) {
  const vus = new Map();
  for (const f of fs.readdirSync(dossier).filter(f => f.endsWith('.js')).sort()) {
    for (const m of fs.readFileSync(path.join(dossier, f), 'utf8').matchAll(APPEL)) {
      const id = unescape(m[1]);
      if (!vus.has(id)) vus.set(id, { id, libelle: unescape(m[2]) });
    }
  }
  return [...vus.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function contenu(commandes) {
  return JSON.stringify({ commandes }, null, 2) + '\n';
}

if (require.main === module) {
  const commandes = extraire();
  if (process.argv.includes('--check')) {
    const actuel = fs.existsSync(SORTIE) ? fs.readFileSync(SORTIE, 'utf8') : '';
    if (actuel !== contenu(commandes)) { console.error('mcp/commandes.json n’est pas à jour : lancez « node mcp/catalogue.js »'); process.exit(1); }
    console.log(commandes.length + ' commandes, à jour');
  } else {
    fs.writeFileSync(SORTIE, contenu(commandes));
    console.log(commandes.length + ' commandes écrites dans mcp/commandes.json');
  }
}
module.exports = { extraire, SORTIE };
