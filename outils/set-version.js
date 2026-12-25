/* Met à jour la version de Plume sans modifier les versions des dépendances.
   Usage : node outils/set-version.js 4.0.2, puis node outils/version.js. */
'use strict';
const fs = require('fs'), path = require('path');
function setVersion(version, root = path.join(__dirname, '..')) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Version attendue : majeure.mineure.correctif');
  const appPath = path.join(root, 'js/app.js');
  const app = fs.readFileSync(appPath, 'utf8');
  if (!/VERSION:\s*'[^']+'/.test(app)) throw new Error('Version de l’application introuvable.');
  const packagePath = path.join(root, 'desktop/package.json'), lockPath = path.join(root, 'desktop/package-lock.json');
  const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8')), lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  if (!lock.packages || !lock.packages['']) throw new Error('Métadonnées racine du verrouillage introuvables.');
  pkg.version = version; lock.version = version; lock.packages[''].version = version;
  fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');
  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  // Android et iPhone : le nom des fichiers et le numéro affiché par le téléphone viennent d'ici
  const mobilePath = path.join(root, 'mobile/package.json');
  if (fs.existsSync(mobilePath)) {
    const mobile = JSON.parse(fs.readFileSync(mobilePath, 'utf8'));
    mobile.version = version;
    fs.writeFileSync(mobilePath, JSON.stringify(mobile, null, 2) + '\n');
  }
  const indexPath=path.join(root,'index.html');
  if (fs.existsSync(indexPath)) {
    const html=fs.readFileSync(indexPath,'utf8');
    fs.writeFileSync(indexPath,html.replace(/(<meta name="application-version" content=")[^"]+(">)/,(_,before,after)=>before+version+after));
  }
  // fiche AppStream (Flatpak) : la nouvelle version en tête de l'historique, datée du jour
  const metaPath = path.join(root, 'flatpak/be.asblpixels.Plume.metainfo.xml');
  if (fs.existsSync(metaPath)) {
    const meta = fs.readFileSync(metaPath, 'utf8');
    if (!meta.includes(`<release version="${version}"`)) fs.writeFileSync(metaPath, meta.replace(/<releases>\n/, `<releases>\n    <release version="${version}" date="${new Date().toISOString().slice(0, 10)}"/>\n`));
  }
  fs.writeFileSync(appPath, app.replace(/VERSION:\s*'[^']+'/, `VERSION: '${version}'`));
  // README : titre et nouveautés, si les notes de cette version existent déjà
  if (fs.existsSync(path.join(root, 'README.md')) && fs.existsSync(path.join(root, `docs/notes-de-version/v${version}.md`))) require('./readme.js').maj(root);
}
module.exports = setVersion;
if (require.main === module) setVersion(process.argv[2]);
