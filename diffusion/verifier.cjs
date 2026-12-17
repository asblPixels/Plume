'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const prepare = require('./preparer.cjs');

// Reconstituer la distribution attendue hors de l'arborescence publiée.
// Comparer aussi sw.js et version.json qui ne se référencent pas eux-mêmes.
function verify(root, dest) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-reference-'));
  const reference = path.join(temp, 'public');
  try {
    prepare(root, reference);
    function compare(dir) {
      const actual = path.join(dest, dir);
      const expected = path.join(reference, dir);
      const stat = fs.lstatSync(actual);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error('Répertoire non autorisé : ' + dir);
      const names = new Set(fs.readdirSync(actual));
      for (const entry of fs.readdirSync(expected, { withFileTypes: true })) {
        const name = path.join(dir, entry.name);
        if (!names.delete(entry.name)) throw Error('Fichier absent : ' + name);
        if (entry.isDirectory()) {
          compare(name);
          continue;
        }
        const file = path.join(dest, name);
        const info = fs.lstatSync(file);
        const ref = path.join(reference, name);
        if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 ||
            info.size !== fs.statSync(ref).size || !fs.readFileSync(file).equals(fs.readFileSync(ref)))
          throw Error('Fichier non conforme : ' + name);
      }
      if (names.size) throw Error('Élément imprévu : ' + path.join(dir, names.values().next().value));
    }
    compare('');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

module.exports = verify;
if (require.main === module) {
  verify(path.dirname(__dirname), path.join(__dirname, 'dist'));
  console.log('Distribution Plume vérifiée.');
}
