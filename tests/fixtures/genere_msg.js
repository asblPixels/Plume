// Construit un e-mail Outlook (.msg, conteneur OLE/CFB version 3) octet par octet, pour les tests
// de la visionneuse (V10-05). Petits flux dans le mini-flux (< 4096 octets), gros flux en secteurs.
// Usage : node tests/fixtures/genere_msg.js sortie.msg
'use strict';
const SEC = 512, MINI = 64, CUTOFF = 4096, FIN = 0xFFFFFFFE, LIBRE = 0xFFFFFFFF, FATSECT = 0xFFFFFFFD, AUCUN = 0xFFFFFFFF;
const u16 = s => Buffer.from(s + '\0', 'utf16le');

/** fichiers : { 'chemin/flux': Buffer } → Buffer CFB */
function cfb(fichiers) {
  // arbre : stockages et flux
  const ent = [{ name: 'Root Entry', type: 5, kids: [] }], parIdx = { '': 0 };
  for (const chemin of Object.keys(fichiers)) {
    const parts = chemin.split('/'); let parent = '';
    for (let i = 0; i < parts.length; i++) {
      const p = parts.slice(0, i + 1).join('/');
      if (!(p in parIdx)) {
        const e = { name: parts[i], type: i === parts.length - 1 ? 2 : 1, kids: [], data: i === parts.length - 1 ? fichiers[chemin] : null };
        parIdx[p] = ent.length; ent.push(e); ent[parIdx[parent]].kids.push(parIdx[p]);
      }
      parent = p;
    }
  }
  // mini-flux et flux en secteurs
  const mini = [], minifat = [], gros = [];
  for (const e of ent) if (e.type === 2) {
    if (e.data.length < CUTOFF) {
      const n = Math.ceil(e.data.length / MINI) || 1, d = minifat.length;
      e.start = d; for (let i = 0; i < n; i++) minifat.push(i === n - 1 ? FIN : d + i + 1);
      const b = Buffer.alloc(n * MINI); e.data.copy(b); mini.push(b);
    } else gros.push(e);
  }
  const miniBuf = Buffer.concat(mini);
  const nSec = b => Math.ceil(b / SEC);
  const nDir = nSec(ent.length * 128), nMf = nSec(minifat.length * 4), nMs = nSec(miniBuf.length);
  const nGros = gros.reduce((s, e) => s + nSec(e.data.length), 0);
  let nFat = 1;
  while (nFat * (SEC / 4) < nFat + nDir + nMf + nMs + nGros) nFat++;
  const fat = new Array(nFat * SEC / 4).fill(LIBRE);
  let s = 0;
  const chaine = n => { const d = s; for (let i = 0; i < n; i++) fat[s + i] = i === n - 1 ? FIN : s + i + 1; s += n; return n ? d : FIN; };
  for (let i = 0; i < nFat; i++) fat[s++] = FATSECT;
  const dirStart = chaine(nDir), mfStart = chaine(nMf), msStart = chaine(nMs);
  for (const e of gros) e.start = chaine(nSec(e.data.length));
  const out = Buffer.alloc(SEC * (1 + s));
  // en-tête
  Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]).copy(out, 0);
  out.writeUInt16LE(0x3E, 0x18); out.writeUInt16LE(3, 0x1A); out.writeUInt16LE(0xFFFE, 0x1C); out.writeUInt16LE(9, 0x1E); out.writeUInt16LE(6, 0x20);
  out.writeUInt32LE(nFat, 0x2C); out.writeUInt32LE(dirStart, 0x30); out.writeUInt32LE(CUTOFF, 0x38);
  out.writeUInt32LE(minifat.length ? mfStart : FIN, 0x3C); out.writeUInt32LE(nMf, 0x40); out.writeUInt32LE(FIN, 0x44); out.writeUInt32LE(0, 0x48);
  for (let i = 0; i < 109; i++) out.writeUInt32LE(i < nFat ? i : LIBRE, 0x4C + i * 4);
  const off = sec => SEC * (sec + 1);
  fat.forEach((v, i) => out.writeUInt32LE(v >>> 0, off(0) + i * 4));
  // répertoire : enfants chaînés par le frère de droite
  ent.forEach((e, i) => {
    const o = off(dirStart) + i * 128, nom = u16(e.name);
    nom.copy(out, o); out.writeUInt16LE(nom.length, o + 0x40); out[o + 0x42] = e.type; out[o + 0x43] = 1;
    out.writeUInt32LE(AUCUN, o + 0x44); out.writeUInt32LE(AUCUN, o + 0x48); out.writeUInt32LE(e.kids.length ? e.kids[0] : AUCUN, o + 0x4C);
    if (e.type === 5) { out.writeUInt32LE(miniBuf.length ? msStart : FIN, o + 0x74); out.writeUInt32LE(miniBuf.length, o + 0x78); }
    if (e.type === 2) { out.writeUInt32LE(e.start, o + 0x74); out.writeUInt32LE(e.data.length, o + 0x78); }
  });
  for (const e of ent) e.kids.forEach((k, j) => { if (j + 1 < e.kids.length) out.writeUInt32LE(e.kids[j + 1], off(dirStart) + k * 128 + 0x48); });
  // dir entries vides restantes : AUCUN partout
  for (let i = ent.length; i < nDir * 4; i++) { const o = off(dirStart) + i * 128; out.writeUInt32LE(AUCUN, o + 0x44); out.writeUInt32LE(AUCUN, o + 0x48); out.writeUInt32LE(AUCUN, o + 0x4C); }
  minifat.forEach((v, i) => out.writeUInt32LE(v >>> 0, off(mfStart) + i * 4));
  miniBuf.copy(out, off(msStart));
  for (const e of gros) e.data.copy(out, off(e.start));
  return out;
}

const P = id => '__substg1.0_' + id;
/** Un e-mail Outlook de démonstration */
function msg() {
  const t = Date.UTC(2026, 10, 18, 9, 30) * 10000 + 116444736000000000;   // FILETIME
  const props = Buffer.alloc(32 + 16);
  props.writeUInt32LE(0x0E060040, 32); props.writeUInt32LE(6, 36);
  props.writeUInt32LE(Number(BigInt(t) & 0xFFFFFFFFn), 40); props.writeUInt32LE(Number(BigInt(t) >> 32n), 44);
  const gros = Buffer.from('Ligne de la pièce jointe.\n'.repeat(300), 'utf8');   // > 4096 octets : secteurs ordinaires
  return cfb({
    [P('0037001F')]: u16('Votre dossier CPAS — pièces à fournir').subarray(0, -2),
    [P('0C1A001F')]: u16('Service social de Boussu').subarray(0, -2),
    [P('5D01001F')]: u16('social@cpas-boussu.be').subarray(0, -2),
    [P('0E04001F')]: u16('Ana Dupont').subarray(0, -2),
    [P('1000001F')]: u16('Bonjour Madame Dupont,\r\nMerci de nous renvoyer le formulaire signé.\r\nCordialement.').subarray(0, -2),
    '__properties_version1.0': props,
    ['__attach_version1.0_#00000000/' + P('3707001F')]: u16('liste.txt').subarray(0, -2),
    ['__attach_version1.0_#00000000/' + P('37010102')]: Buffer.from('Carte d’identité\nFiche de paie\n', 'utf8'),
    ['__attach_version1.0_#00000001/' + P('3707001F')]: u16('detail.txt').subarray(0, -2),
    ['__attach_version1.0_#00000001/' + P('37010102')]: gros
  });
}

module.exports = { cfb, msg };
if (require.main === module) require('fs').writeFileSync(process.argv[2] || 'exemple.msg', msg());
