'use strict';
// V9-16 configuration centrale, V9-18 modèles d'établissement, V9-19 mode kiosque (desktop/config.js)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const C = require('../config');
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plume-conf-'));
const ecrire = (dir, obj) => { const f = path.join(dir, C.NOM); fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); return f; };
const opts = (dir, env = {}) => ({ env: { PLUME_CONFIG: path.join(dir, C.NOM), ...env }, execPath: path.join(dir, 'introuvable', 'Plume.exe'), resourcesPath: '', platform: process.platform });

test('emplacements : variable, AppImage, à côté de Plume.exe, dossier commun', () => {
  const l = C.emplacements({ env: { PLUME_CONFIG: '/x/a.json', APPIMAGE: '/opt/Plume.AppImage' }, execPath: '/opt/plume/plume', resourcesPath: '/opt/plume/resources', platform: 'linux' });
  assert.deepStrictEqual(l, [path.resolve('/x/a.json'), ...['/opt/plume-config.json', '/opt/plume/plume-config.json', '/opt/plume/resources/plume-config.json', '/etc/plume/plume-config.json'].map(p => path.normalize(p))]);
  const w = C.emplacements({ env: { ProgramData: 'C:\\ProgramData' }, execPath: '', resourcesPath: '', platform: 'win32' });
  assert.ok(w[0].endsWith(path.join('Plume', 'plume-config.json')));
});

test('aucun fichier : pas de configuration (comportement habituel)', () => {
  const dir = dossier();
  assert.strictEqual(C.charger(opts(dir)), null);
});

test('réglages imposés lus et vérifiés', () => {
  const dir = dossier();
  ecrire(dir, { copieDeSecours: true, misesAJour: 'manuel', dossier: 'bureau', inconnu: 1 });
  const r = C.charger(opts(dir));
  assert.strictEqual(r.fichier, path.join(dir, C.NOM));
  assert.deepStrictEqual(r.config, { copieDeSecours: true, misesAJour: 'manuel', dossier: 'bureau' });
  assert.deepStrictEqual(r.erreurs, []);
});

test('valeurs invalides ignorées avec un message, le reste est appliqué', () => {
  const dir = dossier();
  ecrire(dir, { copieDeSecours: 'oui', misesAJour: 'jamais', dossier: 'relatif/x', kiosque: 1, misesAJourOk: true });
  const r = C.charger(opts(dir));
  assert.deepStrictEqual(r.config, {});
  assert.strictEqual(r.erreurs.length, 4);
});

test('JSON illisible : signalé, aucun réglage imposé', () => {
  const dir = dossier();
  ecrire(dir, '{ "copieDeSecours": fals');
  const r = C.charger(opts(dir));
  assert.deepStrictEqual(r.config, {});
  assert.match(r.erreurs[0], /JSON illisible/);
});

test('BOM UTF-8 accepté (fichier enregistré avec le Bloc-notes)', () => {
  const dir = dossier();
  ecrire(dir, '\uFEFF{"misesAJour":"auto"}');
  assert.deepStrictEqual(C.charger(opts(dir)).config, { misesAJour: 'auto' });
});

test('dossier imposé : chemin complet accepté', () => {
  const dir = dossier();
  ecrire(dir, { dossier: dir });
  assert.strictEqual(C.charger(opts(dir)).config.dossier, path.normalize(dir));
});

test('modèles et en-tête de l’établissement envoyés à la page (octets, logo en data:)', () => {
  const dir = dossier();
  fs.mkdirSync(path.join(dir, 'modeles'));
  fs.writeFileSync(path.join(dir, 'modeles', 'courrier.docx'), Buffer.from('PK modèle'));
  fs.writeFileSync(path.join(dir, 'logo.png'), PNG);
  ecrire(dir, {
    etablissement: { nom: 'EPN de Boussu', adresse: 'Rue de l’Église 1\n7300 Boussu', telephone: '065 00 00 00', logo: 'logo.png' },
    modeles: [{ nom: 'Courrier officiel', fichier: 'modeles/courrier.docx', description: 'Avec en-tête' }, { nom: 'Absent', fichier: 'modeles/absent.docx' }, { nom: 'Mauvais', fichier: 'virus.exe' }]
  });
  const ch = C.charger(opts(dir));
  assert.strictEqual(ch.config.modeles.length, 2);
  const p = C.pourPage(ch);
  assert.strictEqual(p.etablissement.nom, 'EPN de Boussu');
  assert.ok(p.etablissement.logo.startsWith('data:image/png;base64,'));
  assert.strictEqual(p.etablissement.logoFichier, undefined, 'aucun chemin du disque envoyé à la page');
  assert.strictEqual(p.modeles.length, 1);
  assert.strictEqual(p.modeles[0].fichier, 'courrier.docx');
  assert.strictEqual(Buffer.from(p.modeles[0].data).toString(), 'PK modèle');
  assert.ok(!('chemin' in p.modeles[0]));
  assert.strictEqual(p.erreurs.length, 2, p.erreurs.join(' | '));   // .exe refusé, modèle absent signalé
});

test('logo trop grand ou dans un format refusé : ignoré et signalé', () => {
  const dir = dossier();
  fs.writeFileSync(path.join(dir, 'logo.svg'), '<svg/>');
  ecrire(dir, { etablissement: { nom: 'X', logo: 'logo.svg' } });
  const p = C.pourPage(C.charger(opts(dir)));
  assert.strictEqual(p.etablissement.logo, undefined);
  assert.match(p.erreurs[0], /logo/);
});

test('kiosque : copie de secours toujours désactivée', () => {
  const dir = dossier();
  ecrire(dir, { kiosque: true, copieDeSecours: true, dossiersAutorises: [dir, 'relatif'] });
  const c = C.charger(opts(dir)).config;
  assert.strictEqual(c.kiosque, true);
  assert.strictEqual(c.copieDeSecours, false);
  assert.deepStrictEqual(c.dossiersAutorises, [path.normalize(dir)]);
});

test('kiosque : enregistrement limité aux dossiers autorisés', () => {
  const racine = path.join(os.tmpdir(), 'eleves');
  assert.ok(C.cheminAutorise(path.join(racine, 'lettre.docx'), [racine]));
  assert.ok(C.cheminAutorise(path.join(racine, 'a', 'b.docx'), [racine]));
  assert.ok(!C.cheminAutorise(path.join(racine, '..', 'autre', 'x.docx'), [racine]));
  assert.ok(!C.cheminAutorise(path.join(os.tmpdir(), 'eleves-bis', 'x.docx'), [racine]));
  assert.ok(!C.cheminAutorise(racine, [racine]));
  assert.ok(C.cheminAutorise('/nimporte/ou.docx', undefined), 'sans liste : tout est permis');
});
