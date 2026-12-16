/* Copie l'application web dans mobile/www (sans le service worker, inutile dans l'app) */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dest = path.join(__dirname, 'www');
fs.rmSync(dest, { recursive: true, force: true });
for (const item of ['index.html', 'Plume_Introduction_FX.mp4', 'manifest.webmanifest', 'version.json', 'css', 'js', 'vendor', 'icons', 'lang']) fs.cpSync(path.join(root, item), path.join(dest, item), { recursive: true });
// Une seule source de marque : le même SVG que la version Online.
// @capacitor/assets utilise son mode logo SVG pour générer les icônes et splashs.
const assets = path.join(__dirname, 'assets');
fs.mkdirSync(assets, { recursive: true });
fs.copyFileSync(path.join(root, 'icons', 'favicon.svg'), path.join(assets, 'logo.svg'));
console.log('Application copiée dans mobile/www');
