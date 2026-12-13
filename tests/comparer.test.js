// V9-07 comparaison de documents : différences mot à mot, statistiques, rapport HTML.
// Usage : node --test tests/comparer.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/comparer.js');
const rejoue = (d, cote) => d.filter(x => x.t === '=' || x.t === cote).map(x => x.v).join('');

test('mots ajoutés, supprimés et remplacés', () => {
  const d = C.diff('Le chat mange la souris.', 'Le gros chat mange une souris.');
  assert.deepStrictEqual(d, [{ t: '=', v: 'Le ' }, { t: '+', v: 'gros ' }, { t: '=', v: 'chat mange ' }, { t: '-', v: 'la ' }, { t: '+', v: 'une ' }, { t: '=', v: 'souris.' }]);
  assert.deepStrictEqual(C.stats(d), { ajouts: 2, suppressions: 1, identique: false });
});

test('les deux versions se retrouvent à partir des différences', () => {
  const a = 'Madame, Monsieur,\n\nJe vous écris au sujet de ma facture du 15 octobre.\nMerci de me répondre.\n';
  const b = 'Madame, Monsieur,\n\nJe vous écris au sujet de ma facture du 20 octobre 2026.\nMerci de me répondre rapidement.\nCordialement.\n';
  const d = C.diff(a, b);
  assert.strictEqual(rejoue(d, '+').replace(/\s+/g, ' '), b.replace(/\s+/g, ' '));
  assert.strictEqual(d.filter(x => x.t !== '+').map(x => x.v).join('').replace(/\s+/g, ' ').trim().split(' ').length, a.trim().split(/\s+/).length);
});

test('textes identiques ; espaces multiples ignorés', () => {
  assert.ok(C.stats(C.diff('Un texte.', 'Un texte.')).identique);
  assert.ok(C.stats(C.diff('Un   texte.', 'Un texte.')).identique, 'seuls les mots comptent');
  assert.ok(C.stats(C.diff('', '')).identique);
  assert.deepStrictEqual(C.stats(C.diff('', 'Nouveau texte')), { ajouts: 2, suppressions: 0, identique: false });
});

test('long document : reste rapide et exact (comparaison par lignes)', () => {
  const lignes = Array.from({ length: 3000 }, (x, i) => `Ligne numéro ${i} du rapport annuel de l’association.`);
  const b = lignes.slice(); b[1500] = 'Ligne modifiée au milieu.'; b.splice(2500, 1);
  const t0 = Date.now();
  const d = C.diff(lignes.join('\n'), b.join('\n'));
  assert.ok(Date.now() - t0 < 5000, 'moins de 5 secondes');
  const s = C.stats(d);
  assert.ok(s.ajouts >= 4 && s.ajouts <= 10 && s.suppressions >= 9 && s.suppressions <= 20, JSON.stringify(s));
  assert.strictEqual(rejoue(d, '+'), b.join('\n'));
});

test('rapport HTML : autonome, échappé, avec légende et résumé', () => {
  const d = C.diff('a <b>gras</b>', 'a <script>x</script>');
  const h = C.rapportHtml(d, { avant: 'v1.docx', apres: 'v2.docx', date: new Date(2026, 11, 13) });
  assert.match(h, /^<!DOCTYPE html>/);
  assert.ok(!h.includes('<script>x'), 'texte du document échappé');
  assert.match(h, /texte ajouté/);
  assert.match(h, /v1\.docx/);
  assert.match(h, /mot ajouté|mots ajoutés/);
  assert.match(C.differencesHtml(C.diff('x\ny', 'x\nz')), /^<p>x<\/p><p><span class="cmp-suppr"/);
});
