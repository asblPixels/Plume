// V9-03 pense-bête des démarches : échéances extraites du texte, liste locale, rappel.
// Usage : node --test tests/pense-bete.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/pense-bete.js');
const AUJ = new Date(2026, 11, 13);   // 13 décembre 2026

test('date limite repérée dans un courrier, dates passées ignorées', () => {
  const t = `CPAS de Boussu\nBoussu, le 2 décembre 2026\nMerci de nous faire parvenir vos fiches de paie avant le 15/01/2027.\nNous vous rappelons aussi que notre service sera fermé pendant les fêtes.\nRéunion le 20 février 2027.`;
  const e = P.echeances(t, AUJ);
  assert.strictEqual(e[0].iso, '2027-01-15');
  assert.ok(e[0].limite, 'la date limite vient en premier');
  assert.ok(e.some(x => x.iso === '2027-02-20' && !x.limite), 'autre date à venir proposée');
  assert.ok(!e.some(x => x.iso === '2026-12-02'), 'date du courrier (passée) ignorée');
});

test('délai relatif : « dans les 15 jours » compté depuis aujourd’hui', () => {
  const e = P.echeances('Vous devez répondre dans les 15 jours.', AUJ);
  assert.strictEqual(e.length, 1);
  assert.strictEqual(e[0].iso, '2026-12-28');
  assert.match(e[0].contexte, /à vérifier/);
});

test('texte vide ou sans date', () => {
  assert.deepStrictEqual(P.echeances('', AUJ), []);
  assert.deepStrictEqual(P.echeances('Bonjour, voici une simple information.', AUJ), []);
});

test('liste : ajout trié, sans doublon, données invalides refusées', () => {
  let l = [];
  l = P.ajouter(l, { iso: '2027-01-15', titre: 'Fiches de paie au CPAS' });
  l = P.ajouter(l, { iso: '2026-12-20', titre: 'Payer Engie' });
  l = P.ajouter(l, { iso: '2027-01-15', titre: 'Fiches de paie au CPAS' });
  l = P.ajouter(l, { iso: 'demain', titre: 'x' });
  l = P.ajouter(l, { iso: '2027-01-01', titre: '   ' });
  assert.deepStrictEqual(l.map(x => x.iso), ['2026-12-20', '2027-01-15']);
});

test('rappel : en retard ou dans les 7 jours, pas les démarches faites', () => {
  const l = [
    { id: 'a', iso: '2026-12-10', titre: 'En retard', fait: false },
    { id: 'b', iso: '2026-12-18', titre: 'Bientôt', fait: false },
    { id: 'c', iso: '2027-03-01', titre: 'Plus tard', fait: false },
    { id: 'd', iso: '2026-12-14', titre: 'Déjà fait', fait: true }
  ];
  assert.deepStrictEqual(P.aRappeler(l, AUJ).map(x => x.id), ['a', 'b']);
  const r = P.phraseRappel(l, AUJ);
  assert.strictEqual(r.n, 2);
  assert.match(r.html, /En retard, 10 décembre 2026 \(en retard de 3 jours\)/);
  assert.strictEqual(P.phraseRappel([l[2]], AUJ), null);
});

test('libellés : aujourd’hui, demain, dans n jours', () => {
  assert.strictEqual(P.quand('2026-12-13', AUJ), 'aujourd’hui');
  assert.strictEqual(P.quand('2026-12-14', AUJ), 'demain');
  assert.strictEqual(P.quand('2026-12-23', AUJ), 'dans 10 jours');
  assert.strictEqual(P.quand('2026-12-12', AUJ), 'en retard d’un jour');
  assert.strictEqual(P.enLettres('2027-01-01'), '1 janvier 2027');
});

test('titre échappé dans le rappel (pas de HTML)', () => {
  const r = P.phraseRappel([{ id: 'x', iso: '2026-12-14', titre: '<img src=x onerror=alert(1)>', fait: false }], AUJ);
  assert.ok(!r.html.includes('<img'));
});
