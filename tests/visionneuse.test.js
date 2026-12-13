// V10-05 visionneuse universelle : e-mails .eml (MIME) et .msg (Outlook, OLE/CFB), images TIFF,
// archives .zip (limites contre les archives piégées), conversion d'un e-mail en PDF.
// Usage : node --test tests/visionneuse.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const V = require('../js/visionneuse.js');
const JSZip = require('../vendor/jszip.min.js');
const { PDFDocument } = require('../vendor/pdf-lib.min.js');
const { msg } = require('./fixtures/genere_msg.js');

const EML = [
  'From: =?utf-8?Q?Service_soci=C3=A9t=C3=A9?= <info@exemple.be>',
  'To: Ana Dupont <ana@exemple.be>',
  'Subject: =?utf-8?B?Vm90cmUgZG9zc2llcg==?= =?utf-8?Q?_compl=C3=A9t=C3=A9?=',
  'Date: Wed, 18 Nov 2026 10:30:00 +0100',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="ext"',
  '',
  'Préambule ignoré',
  '--ext',
  'Content-Type: multipart/alternative;',
  ' boundary=int',
  '',
  '--int',
  'Content-Type: text/plain; charset=iso-8859-1',
  'Content-Transfer-Encoding: quoted-printable',
  '',
  'Bonjour, voici le r=E9sum=E9 de votre dossier.=',
  ' Merci.',
  '--int',
  'Content-Type: text/html; charset=utf-8',
  'Content-Transfer-Encoding: base64',
  '',
  Buffer.from('<p>Bonjour, voici le <b>résumé</b>.</p><img src="cid:logo@x"><img src="https://pisteur.example/p.gif"><script>alert(1)</script>').toString('base64'),
  '--int--',
  '--ext',
  'Content-Type: application/pdf; name="=?utf-8?Q?r=C3=A9sum=C3=A9.pdf?="',
  'Content-Disposition: attachment',
  'Content-Transfer-Encoding: base64',
  '',
  Buffer.from('%PDF-1.4 faux').toString('base64'),
  '--ext',
  'Content-Type: text/plain',
  "Content-Disposition: attachment; filename*=utf-8''liste%20%C3%A0%20faire.txt",
  '',
  'Pain',
  '--ext',
  'Content-Type: image/png',
  'Content-ID: <logo@x>',
  'Content-Disposition: inline',
  'Content-Transfer-Encoding: base64',
  '',
  'iVBORw0KGgo=',
  '--ext--',
  ''
].join('\r\n');

test('genre de fichier par extension', () => {
  assert.strictEqual(V.genre('Photo.JPG'), 'image');
  assert.strictEqual(V.genre('scan.tiff'), 'image');
  assert.strictEqual(V.genre('courrier.eml'), 'eml');
  assert.strictEqual(V.genre('courrier.msg'), 'msg');
  assert.strictEqual(V.genre('pieces.zip'), 'zip');
  assert.strictEqual(V.genre('lettre.docx'), null);
});

test('.eml : en-têtes encodés (RFC 2047), multipart imbriqué, quoted-printable, base64', () => {
  const m = V.lireEml(Buffer.from(EML, 'utf8'));
  assert.strictEqual(m.sujet, 'Votre dossier complété');
  assert.strictEqual(m.de, 'Service société <info@exemple.be>');
  assert.strictEqual(m.a, 'Ana Dupont <ana@exemple.be>');
  assert.strictEqual(m.date.toISOString(), '2026-11-18T09:30:00.000Z');
  assert.strictEqual(m.texte, 'Bonjour, voici le résumé de votre dossier. Merci.');
  assert.match(m.html, /<b>résumé<\/b>/);
});

test('.eml : pièces jointes (nom encodé, RFC 2231) et image en ligne', () => {
  const m = V.lireEml(Buffer.from(EML, 'utf8'));
  assert.deepStrictEqual(m.pieces.map(p => p.nom), ['résumé.pdf', 'liste à faire.txt', 'pièce jointe3']);
  assert.strictEqual(Buffer.from(m.pieces[0].octets).toString(), '%PDF-1.4 faux');
  assert.strictEqual(Buffer.from(m.pieces[1].octets).toString(), 'Pain');
  assert.strictEqual(m.pieces[2].cid, 'logo@x');
  assert.ok(m.pieces[2].enLigne);
});

test('.eml : message texte simple, sans MIME', () => {
  const m = V.lireEml(Buffer.from('Subject: Bonjour\nFrom: a@b.be\n\nLigne 1\nLigne 2\n', 'utf8'));
  assert.strictEqual(m.sujet, 'Bonjour');
  assert.strictEqual(m.texte, 'Ligne 1\nLigne 2\n');
  assert.deepStrictEqual(m.pieces, []);
});

test('paramètres d’en-tête : guillemets, RFC 2231 en morceaux', () => {
  const v = V.valeur('attachment; filename*0*=utf-8\'\'r%C3%A9; filename*1*=sum%C3%A9.pdf; size="12"');
  assert.strictEqual(v.val, 'attachment');
  assert.strictEqual(v.params.filename, 'résumé.pdf');
  assert.strictEqual(v.params.size, '12');
});

test('.msg Outlook : sujet, expéditeur, destinataire, date, corps, pièces jointes (mini-flux et secteurs)', () => {
  const m = V.lireMsg(msg());
  assert.strictEqual(m.sujet, 'Votre dossier CPAS — pièces à fournir');
  assert.strictEqual(m.de, 'Service social de Boussu <social@cpas-boussu.be>');
  assert.strictEqual(m.a, 'Ana Dupont');
  assert.strictEqual(m.date.toISOString(), '2026-11-18T09:30:00.000Z');
  assert.match(m.texte, /^Bonjour Madame Dupont,\r\nMerci de nous renvoyer le formulaire signé/);
  assert.deepStrictEqual(m.pieces.map(p => p.nom), ['liste.txt', 'detail.txt']);
  assert.strictEqual(Buffer.from(m.pieces[0].octets).toString(), 'Carte d’identité\nFiche de paie\n');
  assert.strictEqual(m.pieces[1].octets.length, Buffer.byteLength('Ligne de la pièce jointe.\n') * 300);
});

test('.msg : un fichier qui n’est pas un conteneur OLE est refusé proprement', () => {
  assert.throws(() => V.lireMsg(Buffer.from('pas un msg')), e => /Outlook/.test(e.userMessage));
});

/** TIFF minimal construit octet par octet */
function tiff({ L, H, spp, photo, comp, data, le = true }) {
  const tags = [[256, 3, L], [257, 3, H], [258, 3, 8], [259, 3, comp], [262, 3, photo], [273, 4, 0], [277, 3, spp], [278, 3, H], [279, 4, data.length]];
  const ifd = 8, debut = ifd + 2 + tags.length * 12 + 4;
  const b = Buffer.alloc(debut + data.length);
  const w16 = (v, o) => (le ? b.writeUInt16LE(v, o) : b.writeUInt16BE(v, o)), w32 = (v, o) => (le ? b.writeUInt32LE(v, o) : b.writeUInt32BE(v, o));
  b.write(le ? 'II' : 'MM', 0, 'latin1'); w16(42, 2); w32(ifd, 4); w16(tags.length, ifd);
  tags.forEach(([t, ty, v], i) => { const o = ifd + 2 + i * 12; w16(t, o); w16(ty, o + 2); w32(1, o + 4); if (t === 273) v = debut; ty === 3 ? w16(v, o + 8) : w32(v, o + 8); });
  Buffer.from(data).copy(b, debut);
  return new Uint8Array(b);
}

test('TIFF : RVB non compressé (Intel) et gris PackBits (Motorola)', () => {
  const t = V.lireTiff(tiff({ L: 2, H: 1, spp: 3, photo: 2, comp: 1, data: [255, 0, 0, 0, 0, 255] }));
  assert.deepStrictEqual([t.largeur, t.hauteur], [2, 1]);
  assert.deepStrictEqual([...t.rgba], [255, 0, 0, 255, 0, 0, 255, 255]);
  // PackBits : 3 répétitions de 200, puis 1 littéral 50
  const g = V.lireTiff(tiff({ L: 4, H: 1, spp: 1, photo: 1, comp: 32773, data: [0xFE, 200, 0, 50], le: false }));
  assert.deepStrictEqual([...g.rgba].filter((x, i) => i % 4 === 0), [200, 200, 200, 50]);
});

test('TIFF : compression non prise en charge expliquée', () => {
  assert.throws(() => V.lireTiff(tiff({ L: 1, H: 1, spp: 1, photo: 1, comp: 4, data: [0] })), e => /fax/.test(e.userMessage));
});

test('zip : liste sans décompresser, extraction d’un fichier', async () => {
  const z = new JSZip(); z.file('dossier/lettre.txt', 'Bonjour'); z.file('photo.png', new Uint8Array([1, 2, 3])); z.folder('vide');
  const l = await V.listerZip(await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
  assert.deepStrictEqual(l.map(x => [x.nom, x.taille]), [['dossier/lettre.txt', 7], ['photo.png', 3]]);
  assert.strictEqual(Buffer.from(await V.extraire(l[0])).toString(), 'Bonjour');
});

test('zip piégé : extraction arrêtée à la limite, même si la taille annoncée ment', async () => {
  const z = new JSZip(); z.file('zeros.bin', new Uint8Array(3 * 1024 * 1024));
  const octets = await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  assert.ok(octets.length < 20000, 'très compressé');
  const [e] = await V.listerZip(octets);
  await assert.rejects(V.extraire(e, 1024 * 1024), x => /trop|dépasse/.test(x.userMessage));
  await assert.rejects(V.extraire({ ...e, taille: 10 }, 1024 * 1024), x => /dépasse/.test(x.userMessage), 'taille annoncée fausse : arrêt pendant la décompression');
});

test('zip : trop d’éléments refusé', async () => {
  const z = new JSZip(); for (let i = 0; i <= V.LIMITES.entrees; i++) z.file('f' + i, '');
  await assert.rejects(V.listerZip(await z.generateAsync({ type: 'uint8array' })), e => /éléments/.test(e.userMessage));
});

test('e-mail converti en PDF : PDF valide, caractères hors police remplacés', async () => {
  const m = V.lireMsg(msg());
  m.texte += '\nSymbole ✓ et emoji 😀 et '.concat('mot'.repeat(80));
  const pdf = await V.mailVersPdf(m);
  assert.strictEqual(Buffer.from(pdf.subarray(0, 5)).toString(), '%PDF-');
  const d = await PDFDocument.load(pdf);
  assert.strictEqual(d.getPageCount(), 1);
  assert.strictEqual(d.getTitle(), 'Votre dossier CPAS — pièces à fournir');
});
