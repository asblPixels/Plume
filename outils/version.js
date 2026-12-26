/* Génère version.json : version de Plume + liste des fichiers de l'application (taille, empreinte SHA-256).
   Sert aux mises à jour automatiques des applications installées (bureau) et au contrôle de version.
   Usage : node outils/version.js   (à relancer avant chaque publication ; la CI le vérifie) */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const version = /VERSION:\s*'([^']+)'/.exec(fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'))[1];
const files = [];
const publicDocs = new Set(['mentions-legales.html', 'licence-et-credits.md', 'compatibilite-word.md', 'dictee-hors-ligne.md', 'dictee-mobile.md', 'pdf-fidelite.md', 'scanner.md', 'transfert-local.md']);
const walk = rel => {
  if (rel.startsWith('docs/') && !['docs/captures', 'docs/notes-de-version'].includes(rel) && !rel.startsWith('docs/captures/') && !rel.startsWith('docs/notes-de-version/') && !publicDocs.has(rel.slice(5))) return;
  const abs = path.join(root, rel);
  if (fs.statSync(abs).isDirectory()) { for (const f of fs.readdirSync(abs).sort()) walk(path.posix.join(rel, f)); return; }
  const data = fs.readFileSync(abs);
  files.push({ path: rel, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') });
};
for (const item of ['index.html', 'manifest.webmanifest', 'css', 'js', 'vendor', 'icons', 'docs', 'LICENSE', 'lang',
  'artwork/plum-3d.png', 'artwork/plum-merci.png', 'artwork/plum-reparation.png']) walk(item);
const out = { app: 'Plume', version, files };
// le service worker change de nom de cache à chaque version : les navigateurs installent la nouvelle
const swPath = path.join(root, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8').replace(/const CACHE = '[^']+'/, `const CACHE = 'plume-${version}'`);
if (!process.argv.includes('--check')) fs.writeFileSync(swPath, sw);
const check = process.argv.includes('--check');
const target = path.join(root, 'version.json');
const json = JSON.stringify(out, null, 1) + '\n';
if (check) {
  const cur = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  if (cur !== json) {
    console.error('version.json n’est pas à jour : lancez « node outils/version.js »');
    try {
      const previous = JSON.parse(cur);
      const oldFiles = new Map(previous.files.map(f => [f.path, f]));
      for (const f of files) {
        const old = oldFiles.get(f.path);
        if (!old) console.error('Absent : ' + f.path);
        else if (old.size !== f.size || old.sha256 !== f.sha256) console.error('Différent : ' + f.path);
        oldFiles.delete(f.path);
      }
      for (const name of oldFiles.keys()) console.error('Excédentaire : ' + name);
      if (previous.version !== version) console.error('Version différente : ' + previous.version + ' / ' + version);
    } catch { console.error('Manifeste illisible ou invalide'); }
    process.exit(1);
  }
  console.log('version.json à jour (' + version + ')');
} else {
  fs.writeFileSync(target, json);
  console.log(`version.json : Plume ${version}, ${files.length} fichiers`);
}
