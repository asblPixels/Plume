// Lecture native des anciens formats (js/anciens.js) : fichiers construits octet par octet.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const A = require('../js/anciens.js');
const txt = r => r.html.replace(/<[^>]+>/g, '\n').replace(/\n+/g, '\n').trim();
const le32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const ascii = s => [...Buffer.from(s, 'latin1')];

test('Write (.wri) : texte et paragraphes', async () => {
  const corps = ascii('Bonjour Boussu\r\nDeuxi\xe8me ligne');
  const h = new Array(128).fill(0); h[0] = 0x31; h[1] = 0xBE; le32(128 + corps.length).forEach((v, i) => { h[14 + i] = v; });
  const r = await A.lire('wri', new Uint8Array([...h, ...corps]).buffer);
  assert.equal(txt(r), 'Bonjour Boussu\nDeuxième ligne');
});

test('WordPerfect 6 : texte, retours, caractères accentués et codes ignorés', async () => {
  const h = new Array(16).fill(0); h[0] = 0xFF; h[1] = 0x57; h[2] = 0x50; h[3] = 0x43; le32(16).forEach((v, i) => { h[4 + i] = v; }); h[10] = 2;
  const corps = [...ascii('Cher'), 0x80, ...ascii('client'), 0xCC,
    0xD4, 0x1A, 8, 0, 1, 2, 0x1A, 0xD4,                     // fonction à longueur variable ignorée
    ...ascii('R'), 0xF0, 41, 1, 0xF0, ...ascii('ponse'), 0xCC];  // é = jeu 1, index 41
  const r = await A.lire('wpd', new Uint8Array([...h, ...corps]).buffer);
  assert.equal(txt(r), 'Cher client\nRéponse');
});

test('Palm (.pdb) : décompression PalmDOC', async () => {
  const hdr = new Array(78).fill(0); hdr[60] = 84; hdr[76] = 0; hdr[77] = 2;
  const rec0 = [0, 2, 0, 0, 0, 0, 0, 20, 0, 1, 0x10, 0, 0, 0, 0, 0];
  // « Bonjour bonjour » : littéraux puis une copie (distance 8, longueur 7)
  const rec1 = [...ascii('Bonjour b'), 0x80 | 0, (8 << 3) | 4];
  const base = 78 + 16 + 2;
  const tab = [...le32(base).reverse(), 0, 0, 0, 0, ...le32(base + rec0.length).reverse(), 0, 0, 0, 1];
  const r = await A.lire('pdb', new Uint8Array([...hdr, ...tab, 0, 0, ...rec0, ...rec1]).buffer);
  assert.equal(txt(r), 'Bonjour bonjour');
});

test('Snappy (Pages 2013+) : littéraux et copies', () => {
  const lit = ascii('abcd'), data = [12, (lit.length - 1) << 2, ...lit, 0x01 | ((8 - 4) << 2), 4];
  assert.equal(Buffer.from(A.snappy(new Uint8Array(data))).toString('latin1'), 'abcdabcdabcd');
});

test('Format inconnu : texte lisible récupéré, octets parasites écartés', async () => {
  const b = [0, 1, 2, 3, ...ascii('Objet : demande de rendez-vous'), 0, 0, 7, 255, 254, ...ascii('xQ'), 0, ...ascii('Merci de votre visite.'), 0];
  const r = await A.lire('lwp', new Uint8Array(b).buffer);
  assert.equal(r.rendu, 'texte');
  assert.equal(txt(r), 'Objet : demande de rendez-vous\nMerci de votre visite.');
});

test('Fichier sans texte : message clair', async () => {
  await assert.rejects(A.lire('cwk', new Uint8Array([0, 1, 2, 3, 255, 9, 8]).buffer), e => /aucun texte/.test(e.userMessage));
});
