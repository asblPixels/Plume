/* Copie l'application web dans desktop/app et prépare les icônes */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dest = path.join(__dirname, 'app');
fs.rmSync(dest, { recursive: true, force: true });
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
for (const { path: item } of manifest.files) {
  if (typeof item !== 'string' || path.isAbsolute(item) || item.split('/').includes('..') || item.includes('\\')) throw new Error('Chemin de manifeste invalide');
  const target = path.join(dest, item);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, item), target);
}
fs.copyFileSync(path.join(root, 'version.json'), path.join(dest, 'version.json'));
fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
fs.copyFileSync(path.join(root, 'icons', 'icon-512.png'), path.join(__dirname, 'build', 'icon.png'));
console.log('Application copiée dans desktop/app');
