'use strict';
// V8-26 : le contrôle de structure détecte son composant et refuse ce qui n'est pas un PDF.
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const { register } = require('../qpdf');

function brancher(binary) {
  const h = {};
  register({ handle: (nom, f) => { h[nom] = f; } }, binary);
  return h;
}
let present = true;
try { execFileSync('qpdf', ['--version'], { stdio: 'ignore' }); } catch { present = false; }

test('composant absent : détecté comme indisponible, sans erreur', async () => {
  const h = brancher('/chemin/inexistant/qpdf');
  assert.strictEqual(await h['plume:qpdf-available'](), false);
});

test('refuse ce qui n’est pas un PDF', async () => {
  const h = brancher('/chemin/inexistant/qpdf');
  await assert.rejects(h['plume:qpdf-check']({}, new Uint8Array([1, 2, 3, 4, 5, 6])), /PDF invalide/);
  await assert.rejects(h['plume:qpdf-check']({}, 'pas des octets'), /PDF invalide/);
});

test('composant présent : PDF valide accepté, chemin temporaire masqué', { skip: !present && 'composant absent sur ce poste' }, async () => {
  const h = brancher('qpdf');
  assert.strictEqual(await h['plume:qpdf-available'](), true);
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
  const r = await h['plume:qpdf-check']({}, new Uint8Array(pdf));
  assert.ok(r.ok || r.avertissements, r.rapport);
  assert.ok(!/plume-qpdf-/.test(r.rapport), r.rapport);
});
