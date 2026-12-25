'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const lire = c => JSON.parse(fs.readFileSync(path.join(root, 'lang', c + '.json'), 'utf8'));
const src = fs.readFileSync(path.join(root, 'js', 'pix.js'), 'utf8');

test('Pixel : chaque astuce et chaque libellé sont traduits dans les trois langues', () => {
  const astuces = [...src.matchAll(/^    '(.+)',?$/gm)].map(m => m[1]);
  assert.ok(astuces.length >= 5, 'au moins cinq astuces');
  for (const c of ['nl', 'de', 'en']) {
    const t = lire(c);
    for (const s of [...astuces, 'Astuce suivante', 'Désactiver Pixel', 'Astuces de Pixel']) assert.ok(t[s], `${c} : « ${s} »`);
  }
});

test('Pixel : pas d’emoji dans l’assistant', () => {
  assert.doesNotMatch(src, /\p{Extended_Pictographic}/u);
});
