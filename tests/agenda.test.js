// V10-04 agenda des démarches : génération et lecture .ics (RFC 5545), grille du mois.
// Usage : node --test tests/agenda.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const A = require('../js/agenda.js');
const MAINTENANT = new Date(Date.UTC(2026, 11, 13, 10, 30, 0));
const DEM = [
  { id: 'a1', iso: '2027-01-15', titre: 'CPAS : renvoyer les fiches de paie, avant midi; urgent', doc: 'Courrier CPAS.pdf', fait: false },
  { id: 'b2', iso: '2027-02-28', titre: 'Mutuelle', doc: '', fait: false }
];

test('structure : VCALENDAR, un VEVENT journée entière par démarche, rappel la veille', () => {
  const t = A.ics(DEM, MAINTENANT);
  assert.ok(t.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:'));
  assert.ok(t.endsWith('END:VCALENDAR\r\n'));
  assert.strictEqual((t.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(t, /DTSTART;VALUE=DATE:20270115\r\nDTEND;VALUE=DATE:20270116\r\n/);
  assert.match(t, /DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301\r\n/, 'fin de mois : lendemain correct');
  assert.match(t, /DTSTAMP:20261213T103000Z/);
  assert.match(t, /UID:a1@plume\.pixels/);
  assert.strictEqual((t.match(/BEGIN:VALARM\r\nACTION:DISPLAY\r\n/g) || []).length, 2);
  assert.strictEqual((t.match(/TRIGGER:-PT15H/g) || []).length, 2, 'rappel la veille à 9 h');
});

test('CRLF partout, aucune ligne de plus de 75 octets', () => {
  const long = { id: 'x', iso: '2027-03-01', titre: 'Écrire à l’administration communale de Boussu pour la composition de ménage, le certificat de résidence et la carte d’identité — très long titre', doc: 'é'.repeat(120) };
  const t = A.ics([long], MAINTENANT);
  assert.ok(!/[^\r]\n/.test(t), 'aucun LF seul');
  for (const l of t.split('\r\n')) assert.ok(Buffer.byteLength(l, 'utf8') <= 75, `ligne trop longue (${Buffer.byteLength(l, 'utf8')}) : ${l}`);
  assert.ok(/\r\n [^ ]/.test(t), 'lignes de suite commencent par une espace');
  // le dépliage redonne le texte d'origine, sans caractère coupé
  const deplie = t.replace(/\r\n /g, '');
  assert.ok(deplie.includes('SUMMARY:' + A.echapper(long.titre)));
  assert.ok(!deplie.includes('�'));
});

test('pliage : coupe sur des caractères entiers (UTF-8 multi-octets)', () => {
  const l = 'SUMMARY:' + '€'.repeat(60);
  const p = A.plier(l).split('\r\n');
  for (const x of p) assert.ok(Buffer.byteLength(x) <= 75);
  assert.strictEqual(p.map((x, i) => (i ? x.slice(1) : x)).join(''), l);
  assert.strictEqual(A.plier('court'), 'court');
});

test('échappement des valeurs TEXT : \\ ; , et retours à la ligne', () => {
  assert.strictEqual(A.echapper('a\\b;c,d\ne'), 'a\\\\b\\;c\\,d\\ne');
  const t = A.ics(DEM, MAINTENANT).replace(/\r\n /g, '');
  assert.match(t, /SUMMARY:CPAS : renvoyer les fiches de paie\\, avant midi\\; urgent\r\n/);
  assert.match(t, /DESCRIPTION:Document : Courrier CPAS\.pdf\\nDémarche/);
});

test('démarche faite : annulée dans l’agenda ; dates invalides ignorées', () => {
  const t = A.ics([{ id: 'f', iso: '2027-01-02', titre: 'Fait', fait: true }, { iso: 'demain', titre: 'x' }], MAINTENANT);
  assert.strictEqual((t.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.match(t, /STATUS:CANCELLED/);
});

test('aller-retour : lecture du .ics produit (dépliage, déséchappement)', () => {
  const r = A.lireIcs(A.ics(DEM, MAINTENANT));
  assert.deepStrictEqual(r, [{ iso: '2027-01-15', titre: DEM[0].titre }, { iso: '2027-02-28', titre: 'Mutuelle' }]);
});

test('import d’un .ics venu d’un autre agenda (date-heure, LF seuls, lignes pliées)', () => {
  const ext = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;TZID=Europe/Brussels:20270310T140000\nSUMMARY:Rendez-vous chez \n le médecin\\, cabinet 2\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:Sans date\nEND:VEVENT\nEND:VCALENDAR\n';
  assert.deepStrictEqual(A.lireIcs(ext), [{ iso: '2027-03-10', titre: 'Rendez-vous chez le médecin, cabinet 2' }]);
  assert.deepStrictEqual(A.lireIcs(''), []);
});

test('grille du mois : semaines du lundi au dimanche', () => {
  const g = A.grille(2027, 1);   // février 2027 : commence un lundi, 28 jours
  assert.strictEqual(g.length, 4);
  assert.strictEqual(g[0][0].iso, '2027-02-01');
  assert.strictEqual(g[3][6].iso, '2027-02-28');
  const d = A.grille(2026, 11);  // décembre 2026 : commence un mardi
  assert.strictEqual(d[0][0].iso, '2026-11-30');
  assert.ok(!d[0][0].dansMois && d[0][1].dansMois);
  assert.ok(d.every(s => s.length === 7));
});

test('nom de fichier sans accents ni caractères spéciaux', () => {
  assert.strictEqual(A.nomFichier({ iso: '2027-01-15', titre: 'Écrire à l’école : réunion' }), 'demarche-2027-01-15-ecrire-a-l-ecole-reunion.ics');
});
