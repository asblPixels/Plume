'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { estDedans, verifier } = require('../confinement');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-mcp-'));
const dedans = path.join(base, 'autorise'), dehors = path.join(base, 'prive');
fs.mkdirSync(dedans); fs.mkdirSync(dehors);
fs.writeFileSync(path.join(dehors, 'secret.docx'), 'x');
fs.writeFileSync(path.join(dedans, 'lettre.docx'), 'x');
fs.symlinkSync(dehors, path.join(dedans, 'lien-vers-prive'));
fs.symlinkSync(path.join(dehors, 'secret.docx'), path.join(dedans, 'lien-fichier'));
// Dossier voisin au nom qui commence pareil : « autorise-2 » n'est pas dans « autorise »
fs.mkdirSync(dedans + '-2');

test('un fichier existant ou nouveau dans le dossier est accepté', () => {
  assert.equal(estDedans(dedans, path.join(dedans, 'lettre.docx')), true);
  assert.equal(estDedans(dedans, path.join(dedans, 'nouveau.docx')), true);
  assert.equal(estDedans(dedans, path.join(dedans, 'sous', 'nouveau.docx')), true);
});

test('un chemin qui remonte avec .. est refusé', () => {
  assert.equal(estDedans(dedans, path.join(dedans, '..', 'prive', 'secret.docx')), false);
  assert.throws(() => verifier(dedans, path.join(dedans, '..', 'prive', 'x.docx'), 'lecture'), /hors du dossier/);
});

test('un dossier voisin au nom commun est refusé', () => {
  assert.equal(estDedans(dedans, dedans + '-2' + path.sep + 'x.docx'), false);
});

test('un lien symbolique qui sort du dossier est refusé', () => {
  assert.equal(estDedans(dedans, path.join(dedans, 'lien-vers-prive', 'secret.docx')), false);
  assert.equal(estDedans(dedans, path.join(dedans, 'lien-fichier')), false);
  assert.throws(() => verifier(dedans, path.join(dedans, 'lien-fichier'), 'lecture'), /hors du dossier/);
});

test('un nouveau fichier sous un lien qui sort est refusé', () => {
  assert.equal(estDedans(dedans, path.join(dedans, 'lien-vers-prive', 'nouveau.docx')), false);
});

test('le dossier autorisé doit exister', () => {
  assert.throws(() => estDedans(path.join(base, 'absent'), path.join(base, 'absent', 'x')));
});
