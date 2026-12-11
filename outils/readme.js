/* Met le README à jour depuis la version de l'application et ses notes de version.
   Usage : node outils/readme.js (écrit) · node outils/readme.js --check (CI : échoue si le README est en retard).
   Appelé aussi par outils/set-version.js. Seul le bloc entre les marqueurs « nouveautes » est réécrit. */
'use strict';
const fs = require('fs'), path = require('path');
const DEBUT = '<!-- nouveautes:debut (généré par outils/readme.js à partir de docs/notes-de-version) -->', FIN = '<!-- nouveautes:fin -->';

function generer(root = path.join(__dirname, '..')) {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  const version = (app.match(/VERSION:\s*'([^']+)'/) || [])[1];
  if (!version) throw new Error('Version de l’application introuvable.');
  const court = version.replace(/\.0$/, '');
  const notesRel = `docs/notes-de-version/v${version}.md`, notesAbs = path.join(root, notesRel);
  if (!fs.existsSync(notesAbs)) throw new Error(`Notes de version manquantes : ${notesRel}`);
  const corps = fs.readFileSync(notesAbs, 'utf8').replace(/^# .*\n+/, '').replace(/^## /gm, '### ').trim();
  const bloc = `${DEBUT}\n## Nouveautés de Plume ${court}\n\n${corps}\n\n[Notes de Plume ${version}](${notesRel}) · [Historique des versions](docs/notes-de-version)\n${FIN}`;
  let md = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  if (!md.includes(DEBUT) || !md.includes(FIN)) throw new Error('Marqueurs « nouveautes » absents du README.');
  md = md.slice(0, md.indexOf(DEBUT)) + bloc + md.slice(md.indexOf(FIN) + FIN.length);
  md = md.replace(/^# Plume [\d.]+$/m, `# Plume ${court}`)
         .replace(/La version publiée reste la [\d.]+\./, `La version publiée reste la ${version}.`);
  return md;
}

function maj(root = path.join(__dirname, '..')) { fs.writeFileSync(path.join(root, 'README.md'), generer(root)); }
module.exports = { generer, maj };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  if (process.argv.includes('--check')) {
    if (generer(root) !== fs.readFileSync(path.join(root, 'README.md'), 'utf8')) { console.error('README en retard : lancez node outils/readme.js'); process.exit(1); }
    console.log('README à jour');
  } else { maj(root); console.log('README mis à jour'); }
}
