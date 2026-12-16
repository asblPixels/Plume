// V8-32 : chaque composant distribué garde sa licence et son crédit.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), doc = fs.readFileSync(path.join(root, 'docs/licence-et-credits.md'), 'utf8');

test('chaque police distribuée a son texte de licence', () => {
  const lic = fs.readdirSync(path.join(root, 'vendor/fonts/licences')).map(f => f.replace(/-OFL\.txt$/, ''));
  const familles = new Set(fs.readdirSync(path.join(root, 'vendor/fonts')).filter(f => f.endsWith('.woff2')).map(f => f.replace(/-(latin|regular).*$/, '')));
  const manque = [...familles].filter(f => !lic.includes(f));
  assert.deepEqual(manque, [], 'licences manquantes : ' + manque.join(', '));
});

test('chaque bibliothèque de vendor/ est créditée', () => {
  const noms = { 'qr-reader': 'jsQR', 'qr-transfer': 'qrcode-generator', 'pdf-cert': 'node-forge', 'jszip.min.js': 'JSZip', 'pdf-lib.min.js': 'pdf-lib', 'fontkit.umd.min.js': 'fontkit', 'html2canvas.min.js': 'html2canvas', 'jspdf.umd.min.js': 'jsPDF', pdfjs: 'PDF.js', tesseract: 'tesseract.js' };
  for (const f of fs.readdirSync(path.join(root, 'vendor')).filter(f => f !== 'fonts' && !/LICENSE/i.test(f))) {
    assert.ok(noms[f], `composant non répertorié dans ce test : vendor/${f}`);
    assert.ok(doc.includes(noms[f]), `vendor/${f} absent de docs/licence-et-credits.md`);
  }
});

test('licences des moteurs PDF et OCR présentes', () => {
  assert.ok(fs.existsSync(path.join(root, 'vendor/pdf-lib-LICENSE.md')));
  assert.ok(fs.readdirSync(path.join(root, 'vendor/tesseract')).some(f => /^LICENSE/i.test(f)), 'licence Tesseract absente');
  assert.ok(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').includes('MIT'));
});
