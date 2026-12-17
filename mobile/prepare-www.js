/* Copie l'application web dans mobile/www (sans le service worker, inutile dans l'app) */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dest = path.join(__dirname, 'www');
fs.rmSync(dest, { recursive: true, force: true });
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
for (const { path: item } of manifest.files) {
  if (typeof item !== 'string' || path.isAbsolute(item) || item.split('/').includes('..') || item.includes('\\')) throw new Error('Chemin de manifeste invalide');
  const target = path.join(dest, item);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, item), target);
}
fs.copyFileSync(path.join(root, 'version.json'), path.join(dest, 'version.json'));
// Une seule source de marque : le même SVG que la version Online.
// @capacitor/assets utilise son mode logo SVG pour générer les icônes et splashs.
const assets = path.join(__dirname, 'assets');
fs.mkdirSync(assets, { recursive: true });
fs.copyFileSync(path.join(root, 'icons', 'favicon.svg'), path.join(assets, 'logo.svg'));
console.log('Application copiée dans mobile/www');
