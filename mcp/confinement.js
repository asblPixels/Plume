'use strict';
// Un agent n'accède qu'aux dossiers donnés. Les liens symboliques sont suivis :
// un lien qui sort du dossier autorisé est refusé comme un chemin hors dossier.
const fs = require('fs'), path = require('path');

function dossierReel(dossier) {
  const reel = fs.realpathSync(dossier);
  if (!fs.statSync(reel).isDirectory()) throw new Error('dossier attendu : ' + dossier);
  return reel;
}

// Chemin réel de `cible`, même si le fichier n'existe pas encore (on suit le dossier parent existant).
function cheminReel(cible) {
  let sonde = path.resolve(cible), reste = [];
  while (!fs.existsSync(sonde)) {
    reste.unshift(path.basename(sonde));
    const parent = path.dirname(sonde);
    if (parent === sonde) break;
    sonde = parent;
  }
  return path.join(fs.realpathSync(sonde), ...reste);
}

function estDedans(dossier, cible) {
  const rel = path.relative(dossierReel(dossier), cheminReel(cible));
  return rel === '' || (!path.isAbsolute(rel) && rel.split(path.sep)[0] !== '..');
}

function verifier(dossier, cible, nature) {
  if (!estDedans(dossier, cible)) throw new Error(`chemin refusé (${nature}) : hors du dossier autorisé : ${cible}`);
  return cheminReel(cible);
}

module.exports = { estDedans, verifier, dossierReel };
