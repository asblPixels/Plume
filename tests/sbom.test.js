// V9-27 : nomenclature des composants (SBOM CycloneDX) produite par outils/sbom.js.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const { sbom, nonRepertories } = require('../outils/sbom.js');

test('format CycloneDX 1.5 et application décrite', () => {
  const s = sbom();
  assert.strictEqual(s.bomFormat, 'CycloneDX');
  assert.strictEqual(s.specVersion, '1.5');
  assert.match(s.serialNumber, /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const v = /VERSION:\s*'([^']+)'/.exec(fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'))[1];
  assert.strictEqual(s.metadata.component.name, 'Plume');
  assert.strictEqual(s.metadata.component.version, v);
  assert.match(s.metadata.timestamp, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
});

test('chaque composant a une licence, une référence unique et une empreinte', () => {
  const s = sbom(), refs = new Set();
  assert.ok(s.components.length >= 15);
  for (const c of s.components) {
    assert.ok(c.name && c.type && c['bom-ref'], JSON.stringify(c));
    assert.ok(!refs.has(c['bom-ref']), 'référence en double : ' + c['bom-ref']); refs.add(c['bom-ref']);
    assert.ok(Array.isArray(c.licenses) && c.licenses.length, 'licence manquante : ' + c.name);
    assert.ok(c.hashes && /^[0-9a-f]{64,128}$/.test(c.hashes[0].content), 'empreinte manquante : ' + c.name);
  }
  assert.deepStrictEqual(s.dependencies[0].dependsOn.sort(), [...refs].sort());
});

test('tout vendor/ est répertorié (bibliothèques, polices, données OCR) et Electron est listé', () => {
  assert.deepStrictEqual(nonRepertories(), []);
  const noms = sbom().components.map(c => c.name);
  for (const n of ['jszip', 'pdf-lib', '@pdf-lib/fontkit', 'html2canvas', 'jspdf', 'pdfjs-dist', 'tesseract.js', 'tessdata_fast-fra', 'police opendyslexic', 'electron']) assert.ok(noms.includes(n), n);
  assert.strictEqual(sbom().components.find(c => c.name === 'jszip').version, '3.10.2');
});

test('ligne de commande : fichier écrit, sortie reproductible avec SOURCE_DATE_EPOCH', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbom-'));
  const env = { ...process.env, SOURCE_DATE_EPOCH: '1767225600' };
  execFileSync(process.execPath, [path.join(root, 'outils/sbom.js'), '--sortie', path.join(dir, 'a.json')], { env });
  execFileSync(process.execPath, [path.join(root, 'outils/sbom.js'), '--sortie', path.join(dir, 'b.json')], { env });
  const a = fs.readFileSync(path.join(dir, 'a.json'), 'utf8');
  assert.strictEqual(a, fs.readFileSync(path.join(dir, 'b.json'), 'utf8'));
  assert.strictEqual(JSON.parse(a).metadata.timestamp, '2026-01-01T00:00:00Z');
  execFileSync(process.execPath, [path.join(root, 'outils/sbom.js'), '--check']);
});
