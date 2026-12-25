/* =====================================================================
   Plume PDF — onglet « Outils »
   OCR, protection (AES-256 révision 6, écrite ici avec WebCrypto), compression,
   métadonnées, exports, images → PDF, PDF/A basique, comparaison, pièces jointes,
   assainissement, lecture à voix haute, mode lecture, impression, partage.
   Tout est local : rien ne quitte l'appareil.
   ===================================================================== */
'use strict';
(() => {
  const P = PdfEd, S = P.state;
  const sub = crypto.subtle, enc = new TextEncoder();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const L = () => PDFLib;
  const base = () => (S.name || 'document.pdf').replace(/\.pdf$/i, '');
  const ko = n => (n / 1024 >= 100 ? Math.round(n / 1024) : (n / 1024).toFixed(1).replace('.', ',')) + ' Ko';
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const hexOf = u => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
  const save = (blob, name) => { downloadBlob(blob, name); };
  const blobOf = (bytes, type = 'application/pdf') => new Blob([bytes], { type });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ok = m => P.toast(m, 5000);
  const fail = (e, what) => { console.error(e); P.toast(`${what} : ${esc(e && e.message || e)}`, 7000); };
  const ready = () => S.open && !S.busy;

  /* ---------- Icônes ---------- */
  Object.assign(window.ICONS, {
    'po-hash': '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    'po-find': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    'po-unlock': '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    'po-clip': '<path d="m21 11-8.6 8.6a5 5 0 0 1-7-7L14 4a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4L15 7"/>',
    'po-share': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    'po-scan': '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h8M8 13h8M8 17h5"/>',
    'po-shield': '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
    'po-zip': '<path d="M5 4h14v16H5zM12 4v3M12 9v2M12 13v2"/>',
    'po-layers': '<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>',
    'po-tag': '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    'po-broom': '<path d="m14 4 6 6M9 9l6 6-5 5H4v-6zM13 5l-3-3"/>',
    'po-compress': '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    'po-diff': '<rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/><path d="M5.5 9h3M15.5 9h3M15.5 13h3"/>'
  });

  /* ---------- Petits utilitaires d'interface ---------- */
  const fld = (label, node, hint) => el('div', { class: 'fld', style: 'margin-bottom:10px' }, [el('label', {}, [label]), node, hint ? el('div', { style: 'font-size:12px;opacity:.75;margin-top:2px' }, [hint]) : null]);
  const chk = (label, checked = true) => { const i = el('input', { type: 'checkbox' }); i.checked = checked; return { i, row: el('label', { style: 'display:flex;gap:8px;align-items:center;margin:4px 0' }, [i, label]) }; };
  const inp = (type = 'text', value = '', ph = '') => el('input', { type, value, placeholder: ph, style: 'width:100%' });
  const sel = (opts, v) => { const s = el('select', { style: 'width:100%' }, opts.map(([val, lab]) => el('option', { value: val }, [lab]))); if (v != null) s.value = v; return s; };
  // Les réglages usuels restent visibles ; les réglages fins conservent leurs valeurs.
  const advanced = (label, ...children) => el('details', { class: 'po-advanced', style: 'margin:8px 0' }, [el('summary', { style: 'cursor:pointer;margin-bottom:8px' }, ['Options avancées — ' + label]), ...children]);
  const ask = (title, body, okLabel = 'Valider', width = 520, check) => dialog({ title, width, body, buttons: [{ label: 'Annuler', value: false }, { label: okLabel, primary: true, value: true, onClick: check }] });
  const note = (html, warn) => el('p', { style: `font-size:13px;line-height:1.5;margin:6px 0;${warn ? 'color:#b45309' : 'opacity:.85'}`, html });
  const rootEl = () => document.getElementById('pdfEd') || document.body;

  /** Parse « 1-3, 5 » (ou « toutes ») en indices 0-based */
  function parsePages(str, n) {
    str = (str || '').trim().toLowerCase();
    if (!str || str === 'toutes' || str === 'tout') return [...Array(n).keys()];
    const out = new Set();
    for (const part of str.split(/[,;\s]+/).filter(Boolean)) {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) throw new Error(`Plage de pages invalide : « ${part} »`);
      let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a];
      if (a < 1 || b > n) throw new Error(`Les pages vont de 1 à ${n}.`);
      for (let i = a; i <= b; i++) out.add(i - 1);
    }
    return [...out].sort((x, y) => x - y);
  }
  const pageInput = (v = 'toutes') => inp('text', v, 'ex. 1-3, 5');

  /** Fenêtre de progression annulable */
  function progress(title, onCancel) {
    const bar = el('progress', { max: 100, value: 0, style: 'width:100%;height:16px' }), msg = el('div', { style: 'margin-top:8px;font-size:13px' }, ['…']);
    const cancel = el('button', { class: 'btn', onclick: () => { st.cancelled = true; cancel.disabled = true; msg.textContent = 'Annulation…'; onCancel && onCancel(); } }, ['Annuler']);
    const back = el('div', { class: 'dlg-back', style: 'z-index:10000' }, [el('div', { class: 'dlg', role: 'dialog', style: 'width:min(420px,calc(100vw - 24px))' }, [el('div', { class: 'dlg-h' }, [title]), el('div', { class: 'dlg-b' }, [bar, msg]), el('div', { class: 'dlg-f' }, [cancel])])]);
    document.body.append(back);
    const st = { cancelled: false, set(p, m) { bar.value = Math.round(p * 100); if (m) msg.textContent = m; }, close() { back.remove(); } };
    return st;
  }

  /* =====================================================================
     Cryptographie : MD5, RC4, AES (WebCrypto), algorithmes du gestionnaire de sécurité standard
     ===================================================================== */
  function md5(d) {
    const K = [], R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    const n = d.length, len = ((n + 8) >> 6) + 1 << 6, b = new Uint8Array(len); b.set(d); b[n] = 0x80;
    const dv = new DataView(b.buffer); dv.setUint32(len - 8, (n * 8) >>> 0, true); dv.setUint32(len - 4, Math.floor(n * 8 / 4294967296), true);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let o = 0; o < len; o += 64) {
      const M = []; for (let i = 0; i < 16; i++) M[i] = dv.getUint32(o + i * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) >>> 0; A = D; D = C; C = B;
        const s = R[(i >> 4) * 4 + (i & 3)]; B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    const out = new Uint8Array(16), ov = new DataView(out.buffer); [a0, b0, c0, d0].forEach((v, i) => ov.setUint32(i * 4, v, true)); return out;
  }
  function rc4(key, data) {
    const s = new Uint8Array(256); for (let i = 0; i < 256; i++) s[i] = i;
    for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; }
    const o = new Uint8Array(data.length);
    for (let k = 0, i = 0, j = 0; k < data.length; k++) { i = (i + 1) & 255; j = (j + s[i]) & 255; [s[i], s[j]] = [s[j], s[i]]; o[k] = data[k] ^ s[(s[i] + s[j]) & 255]; }
    return o;
  }
  const sha = async (alg, d) => new Uint8Array(await sub.digest(alg, d));
  async function aesEncNoPad(key, iv, data) {   // CBC sans bourrage : on retire le bloc de bourrage ajouté par WebCrypto
    const k = await sub.importKey('raw', key, 'AES-CBC', false, ['encrypt']);
    return new Uint8Array(await sub.encrypt({ name: 'AES-CBC', iv }, k, data)).slice(0, data.length);
  }
  async function aesDecNoPad(key, iv, data) {   // on ajoute un bloc de bourrage valide chiffré avec le dernier bloc comme IV
    const k = await sub.importKey('raw', key, 'AES-CBC', false, ['encrypt', 'decrypt']);
    const pad = new Uint8Array(await sub.encrypt({ name: 'AES-CBC', iv: data.slice(data.length - 16) }, k, new Uint8Array(0)));
    return new Uint8Array(await sub.decrypt({ name: 'AES-CBC', iv }, k, cat(data, pad)));
  }
  async function aesEnc(key, data) {            // IV aléatoire en tête, PKCS7
    const iv = rnd(16), k = await sub.importKey('raw', key, 'AES-CBC', false, ['encrypt']);
    return cat(iv, new Uint8Array(await sub.encrypt({ name: 'AES-CBC', iv }, k, data)));
  }
  async function aesDec(key, data) {
    if (data.length < 32 || data.length % 16) return data.length >= 16 ? new Uint8Array(0) : data;
    const k = await sub.importKey('raw', key, 'AES-CBC', false, ['decrypt']);
    try { return new Uint8Array(await sub.decrypt({ name: 'AES-CBC', iv: data.slice(0, 16) }, k, data.slice(16))); } catch { return new Uint8Array(0); }
  }
  /** Algorithme 2.B (révision 6) ; R5 : simple SHA-256 */
  async function hash2B(pwd, salt, udata, R) {
    let K = await sha('SHA-256', cat(pwd, salt, udata));
    if (R < 6) return K;
    for (let i = 0; ;) {
      const one = cat(pwd, K, udata), K1 = new Uint8Array(one.length * 64); for (let j = 0; j < 64; j++) K1.set(one, j * one.length);
      const E = await aesEncNoPad(K.slice(0, 16), K.slice(16, 32), K1);
      let m = 0; for (let j = 0; j < 16; j++) m += E[j];
      K = await sha(['SHA-256', 'SHA-384', 'SHA-512'][m % 3], E); i++;
      if (i >= 64 && E[E.length - 1] <= i - 32) break;
    }
    return K.slice(0, 32);
  }
  const pwdBytes = s => enc.encode((s || '').normalize('NFC')).slice(0, 127);
  const PAD = Uint8Array.from([0x28, 0xBF, 0x4E, 0x5E, 0x4E, 0x75, 0x8A, 0x41, 0x64, 0x00, 0x4E, 0x56, 0xFF, 0xFA, 0x01, 0x08, 0x2E, 0x2E, 0x00, 0xB6, 0xD0, 0x68, 0x3E, 0x80, 0x2F, 0x0C, 0xA9, 0xFE, 0x64, 0x53, 0x69, 0x7A]);
  const padPwd = b => cat(b, PAD).slice(0, 32);

  /** Droits PDF (bit 3 impression, 4 modification, 5 copie, 6 annotation) → entier signé 32 bits */
  const permValue = ({ print, copy, modify, annotate }) => (0xFFFFF0C0 | (print ? 4 | 2048 : 0) | (modify ? 8 | 1024 : 0) | (copy ? 16 | 512 : 0) | (annotate ? 32 | 256 : 0)) | 0;

  /** Chiffre un PDF (octets) en AES-256 révision 6 ; renvoie les octets du fichier chiffré */
  async function encryptPdf(bytes, { user = '', owner = '', perms }) {
    const { PDFDocument, PDFName, PDFNumber, PDFHexString, PDFString, PDFDict, PDFArray, PDFRawStream, PDFRef } = L();
    const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: false });
    const ctx = doc.context, key = rnd(32), P32 = permValue(perms);
    const u = pwdBytes(user), o = pwdBytes(owner || hexOf(rnd(12)));
    // U / UE
    const uvs = rnd(8), uks = rnd(8);
    const U = cat(await hash2B(u, uvs, new Uint8Array(0), 6), uvs, uks);
    const UE = await aesEncNoPad(await hash2B(u, uks, new Uint8Array(0), 6), new Uint8Array(16), key);
    // O / OE
    const ovs = rnd(8), oks = rnd(8);
    const O = cat(await hash2B(o, ovs, U, 6), ovs, oks);
    const OE = await aesEncNoPad(await hash2B(o, oks, U, 6), new Uint8Array(16), key);
    // Perms
    const pm = new Uint8Array(16); new DataView(pm.buffer).setInt32(0, P32, true); pm.set([0xff, 0xff, 0xff, 0xff], 4); pm[8] = 0x54; pm.set([0x61, 0x64, 0x62], 9); pm.set(rnd(4), 12);
    const PermsE = await aesEncNoPad(key, new Uint8Array(16), pm);
    // chiffrement de tous les objets
    const strs = async (obj) => {
      if (obj instanceof PDFDict) { for (const [k, v] of obj.entries()) { const r = await strRepl(v); if (r) obj.set(k, r); } }
      else if (obj instanceof PDFArray) { for (let i = 0; i < obj.size(); i++) { const r = await strRepl(obj.get(i)); if (r) obj.set(i, r); } }
    };
    const strRepl = async v => {
      if (v instanceof PDFString || v instanceof PDFHexString) return PDFHexString.of(hexOf(await aesEnc(key, v.asBytes())));
      if (v instanceof PDFDict || v instanceof PDFArray) await strs(v);
      return null;
    };
    for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream) {
        await strs(obj.dict);
        const c = await aesEnc(key, obj.contents); obj.contents = c; obj.dict.set(PDFName.of('Length'), PDFNumber.of(c.length));
      } else if (obj instanceof PDFDict || obj instanceof PDFArray) await strs(obj);
      else if (obj && obj.contents && obj.getContents) {   // flux de contenu non encore sérialisé
        throw new Error('Flux inattendu');
      }
    }
    const enc2 = ctx.obj({
      Filter: 'Standard', V: 5, R: 6, Length: 256, P: P32,
      CF: { StdCF: { AuthEvent: 'DocOpen', CFM: 'AESV3', Length: 32 } }, StmF: 'StdCF', StrF: 'StdCF',
      O: PDFHexString.of(hexOf(O)), U: PDFHexString.of(hexOf(U)), OE: PDFHexString.of(hexOf(OE)), UE: PDFHexString.of(hexOf(UE)), Perms: PDFHexString.of(hexOf(PermsE))
    });
    ctx.trailerInfo.Encrypt = ctx.register(enc2);
    const id = PDFHexString.of(hexOf(rnd(16)));
    ctx.trailerInfo.ID = ctx.obj([id, id]);
    return await doc.save({ useObjectStreams: false });
  }

  /** Déchiffre un PDF (R2 à R6, RC4 / AESV2 / AESV3) avec un mot de passe ; lève 'MDP' si faux, 'NONSUP' si non pris en charge */
  async function decryptPdf(bytes, password) {
    const { PDFDocument, PDFName, PDFNumber, PDFHexString, PDFString, PDFDict, PDFArray, PDFRawStream, PDFRef } = L();
    let doc;
    try { doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false }); }
    catch (e) { const er = new Error('Ce fichier chiffré ne peut pas être analysé (flux d’objets compressés chiffrés non pris en charge).'); er.code = 'NONSUP'; throw er; }
    const ctx = doc.context, encRef = ctx.trailerInfo.Encrypt, E = encRef && ctx.lookup(encRef, PDFDict);
    if (!E) return bytes;
    const num = (k, d) => { const v = E.lookup(PDFName.of(k)); return v instanceof PDFNumber ? v.asNumber() : d; };
    const bs = k => { const v = E.lookup(PDFName.of(k)); return v && v.asBytes ? v.asBytes() : null; };
    const V = num('V', 0), R = num('R', 2), Pv = num('P', 0) | 0, len = num('Length', 40) / 8;
    const nm = k => { const v = E.lookup(PDFName.of(k)); return v && v.decodeText ? v.decodeText() : (v && v.asString ? v.asString() : ''); };
    const cfm = (nameKey) => {
      if (V < 4) return 'RC4';
      const n = nm(nameKey) || 'Identity'; if (n === 'Identity') return 'None';
      const cf = E.lookup(PDFName.of('CF'), PDFDict), d = cf && cf.lookup(PDFName.of(n), PDFDict), m = d && d.lookup(PDFName.of('CFM'));
      const s = m && m.decodeText ? m.decodeText() : ''; return s === 'AESV2' ? 'AESV2' : s === 'AESV3' ? 'AESV3' : s === 'V2' ? 'RC4' : 'None';
    };
    const stmM = cfm('StmF'), strM = cfm('StrF');
    const encMeta = !(E.lookup(PDFName.of('EncryptMetadata'))?.toString() === 'false');
    const O = bs('O'), U = bs('U'); let key = null;
    const pw = pwdBytes(password);
    if (R >= 5) {
      const OE = bs('OE'), UE = bs('UE'), tryHash = async (p, sec, ud) => {
        const h = await hash2B(p, sec.slice(32, 40), ud, R), ok2 = h.every((b, i) => b === sec[i]); if (!ok2) return null;
        return aesDecNoPad(await hash2B(p, sec.slice(40, 48), ud, R), new Uint8Array(16), ud.length ? OE : UE);
      };
      key = await tryHash(pw, U.slice(0, 48), new Uint8Array(0)) || await tryHash(pw, O.slice(0, 48), U.slice(0, 48));
    } else {
      const idArr = ctx.trailerInfo.ID, id0 = idArr && idArr.lookup ? (idArr.lookup(0).asBytes ? idArr.lookup(0).asBytes() : new Uint8Array(0)) : new Uint8Array(0);
      const n = R === 2 ? 5 : len || 5;
      const mk = async pass => {
        let h = md5(cat(padPwd(pass), O.slice(0, 32), Uint8Array.of(Pv & 255, (Pv >> 8) & 255, (Pv >> 16) & 255, (Pv >>> 24) & 255), id0, R >= 4 && !encMeta ? Uint8Array.of(255, 255, 255, 255) : new Uint8Array(0)));
        if (R >= 3) for (let i = 0; i < 50; i++) h = md5(h.slice(0, n));
        return h.slice(0, n);
      };
      const check = k => {
        if (R === 2) return rc4(k, PAD).every((b, i) => b === U[i]);
        let x = md5(cat(PAD, id0)); x = rc4(k, x);
        for (let i = 1; i <= 19; i++) x = rc4(k.map(b => b ^ i), x);
        return x.slice(0, 16).every((b, i) => b === U[i]);
      };
      const k = await mk(pw); if (check(k)) key = k;
      else {   // mot de passe propriétaire (algorithme 7)
        let h = md5(padPwd(pw)); if (R >= 3) for (let i = 0; i < 50; i++) h = md5(h);
        const ok5 = h.slice(0, n); let up = O.slice(0, 32);
        if (R === 2) up = rc4(ok5, up); else for (let i = 19; i >= 0; i--) up = rc4(ok5.map(b => b ^ i), up);
        const k2 = await mk(up); if (check(k2)) key = k2;
      }
    }
    if (!key) { const er = new Error('Mot de passe incorrect.'); er.code = 'MDP'; throw er; }
    const objKey = (ref, aes) => {
      const t = Uint8Array.of(ref.objectNumber & 255, (ref.objectNumber >> 8) & 255, (ref.objectNumber >> 16) & 255, ref.generationNumber & 255, (ref.generationNumber >> 8) & 255);
      return md5(cat(key, t, aes ? enc.encode('sAlT') : new Uint8Array(0))).slice(0, Math.min(key.length + 5, 16));
    };
    const dec = async (m, ref, data) => {
      if (m === 'None') return data;
      if (m === 'AESV3') return aesDec(key, data);
      if (m === 'AESV2') return aesDec(objKey(ref, true), data);
      return rc4(objKey(ref, false), data);
    };
    const strs = async (obj, ref) => {
      const rep = async v => {
        if (v instanceof PDFString || v instanceof PDFHexString) return PDFHexString.of(hexOf(await dec(strM, ref, v.asBytes())));
        if (v instanceof PDFDict || v instanceof PDFArray) await strs(v, ref); return null;
      };
      if (obj instanceof PDFDict) { for (const [k, v] of obj.entries()) { const r = await rep(v); if (r) obj.set(k, r); } }
      else if (obj instanceof PDFArray) { for (let i = 0; i < obj.size(); i++) { const r = await rep(obj.get(i)); if (r) obj.set(i, r); } }
    };
    for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
      if (encRef instanceof PDFRef && ref.objectNumber === encRef.objectNumber) continue;
      if (obj instanceof PDFRawStream) {
        const type = obj.dict.lookup(PDFName.of('Type'))?.toString();
        if (type === '/XRef') continue;
        await strs(obj.dict, ref);
        if (type === '/Metadata' && !encMeta) continue;
        const c = await dec(stmM, ref, obj.contents); obj.contents = c; obj.dict.set(PDFName.of('Length'), PDFNumber.of(c.length));
      } else if (obj instanceof PDFDict || obj instanceof PDFArray) await strs(obj, ref);
    }
    ctx.delete(encRef); delete ctx.trailerInfo.Encrypt;
    ctx.largestObjectNumber = Math.max(0, ...ctx.enumerateIndirectObjects().map(([r]) => r.objectNumber));
    return await doc.save({ useObjectStreams: false });
  }

  /* ---------- Ouverture d'un PDF protégé : demande du mot de passe, puis ouverture de la copie déchiffrée ---------- */
  P.protectedOpen = false;
  const origOpen = P.open;
  P.open = async (src, opts = {}) => {
    try {
      let bytes, name;
      if (src instanceof Uint8Array || src instanceof ArrayBuffer) { bytes = new Uint8Array(src); name = opts.name; }
      else if (src && src.bytes && typeof src.bytes !== 'function') { bytes = new Uint8Array(src.bytes); name = src.name; }
      else if (src && src.arrayBuffer) { bytes = new Uint8Array(await src.arrayBuffer()); name = src.name || opts.name; }
      if (bytes && enc2lat(bytes).includes('/Encrypt')) {
        await P.ensureLibs();
        let encrypted = false;
        try { await L().PDFDocument.load(bytes, { updateMetadata: false }); } catch (e) { encrypted = /encrypt/i.test(e && (e.name + e.message)); }
        if (encrypted) {
          let pwd = '', out = null, asked = false;
          for (;;) {
            try { out = await decryptPdf(bytes, pwd); break; }
            catch (e) {
              if (e.code === 'NONSUP') { await dialog({ title: 'PDF protégé', body: `<p style="line-height:1.55">${esc(e.message)}</p>`, buttons: [{ label: 'OK', primary: true }] }); return false; }
              if (e.code !== 'MDP') throw e;
              const i = inp('password', '', 'Mot de passe'); i.autocomplete = 'off'; i.setAttribute('data-po', 'open-pwd');
              const body = el('div', {}, [note(esc(name || 'Ce PDF') + ' est protégé par un mot de passe.'), asked ? note('Mot de passe incorrect, réessayez.', true) : null, fld('Mot de passe', i)]);
              const r = await dialog({ title: 'PDF protégé', body, width: 420, buttons: [{ label: 'Annuler', value: false }, { label: 'Ouvrir', primary: true, value: true }] });
              if (!r) return false; pwd = i.value; asked = true;
            }
          }
          const res = await origOpen({ bytes: out, name: name || 'document.pdf' }, opts);
          if (res !== false) { P.protectedOpen = true; P.hint('Ce PDF était protégé : la copie ouverte est <b>déchiffrée</b>. Utilisez <b>Outils → Protéger</b> pour la protéger de nouveau à l’enregistrement.'); }
          return res;
        }
      }
    } catch (e) { console.error(e); }
    P.protectedOpen = false;
    return origOpen(src, opts);
  };
  const enc2lat = b => { let s = ''; const n = Math.min(b.length, 1 << 26); for (let i = 0; i < n; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, Math.min(n, i + 32768))); return s; };
  P.on('close', () => { P.protectedOpen = false; });

  /* =====================================================================
     OCR
     ===================================================================== */
  const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Chargement impossible : ' + src)); document.head.append(s); });
  /** Qualité d'une lecture : confiance moyenne des mots de plus d'une lettre (0 si presque rien n'est lu). */
  function ocrQualite(words) { const v = words.filter(w => w.text && w.text.trim().length > 1); return v.length < 3 ? 0 : v.reduce((s, w) => s + w.conf, 0) / v.length; }
  async function cmdOcr() {
    const n = S.pages.length, pages = pageInput(S.pages.length > 1 ? 'toutes' : '1'), lang = sel([['fra+eng', 'Français + anglais'], ['fra', 'Français'], ['fra+nld', 'Français + néerlandais'], ['nld', 'Néerlandais'], ['deu', 'Allemand'], ['eng', 'Anglais']], window.Prefs ? Prefs.ocr() : 'fra+eng');
    const resolution = sel([['150', 'Rapide · 150 ppp'], ['200', 'Équilibré · 200 ppp'], ['300', 'Détaillé · 300 ppp']], '200');
    const ignorerTexte = chk('Ignorer les pages qui contiennent déjà du texte');
    // V8-12 OCR guidé : nettoyage de l'image lue (le PDF n'est pas modifié) et pages à l'envers redressées
    const nettoyer = chk('Nettoyer l’image avant la lecture (ombres, fond gris)', true), orienter = chk('Redresser les pages à l’envers', true);
    const body = el('div', {}, [
      note('Rend un PDF <b>scanné</b> recherchable et sélectionnable : le texte reconnu est ajouté en couche <b>invisible</b>, alignée sur chaque mot. L’image d’origine n’est pas modifiée. La reconnaissance se fait <b>sur votre appareil</b>, sans envoi.'),
      fld('Pages', pages, `1 à ${n}`), fld('Langue du document', lang), advanced('qualité et traitement', fld('Résolution', resolution, 'La résolution est ajustée sur les pages très grandes pour préserver la mémoire.'), ignorerTexte.row, nettoyer.row, orienter.row)]);
    let idx;
    if (!(await ask('Reconnaissance de texte (OCR)', body, 'Lancer l’OCR', 520, () => { try { idx = parsePages(pages.value, n); } catch (e) { P.toast(esc(e.message), 4000); return false; } }))) return;
    const documentOcr = S.doc;
    const pr = progress('Reconnaissance du texte…');
    try {
      if (!window.Tesseract) await loadScript('vendor/tesseract/tesseract.min.js');
      if (!window.PdfOcr) await loadScript('js/pdf-ocr.js');
      const results = [];
      let ignorees = 0;
      for (let k = 0; k < idx.length; k++) {
        if (pr.cancelled) break;
        if (S.doc !== documentOcr) throw new Error('Le document a changé pendant la reconnaissance.');
        const i = idx[k], pageOcr = S.pages[i];
        if (ignorerTexte.i.checked) {
          const texte = await pageOcr.pdf.getTextContent();
          if (texte.items.some(item => item.str && item.str.trim())) { ignorees++; continue; }
        }
        const surface = Math.max(1, pageOcr.w * pageOcr.h);
        const sc = Math.min(Number(resolution.value) / 72, Math.sqrt(16000000 / surface));
        pr.set(k / idx.length, `Page ${i + 1} (${k + 1} sur ${idx.length})…`);
        const cv = await P.renderPageToCanvas(i, sc, { unrotated: true, background: '#fff' });
        let r, flip = false;
        try {
          if (nettoyer.i.checked && window.ScannerImage) { const c2 = cv.getContext('2d'), im = c2.getImageData(0, 0, cv.width, cv.height); ScannerImage.clean(im.data, cv.width, cv.height); c2.putImageData(im, 0, 0); }
          r = await PdfOcr.recognize(cv, { lang: lang.value, onProgress: p => pr.set((k + p) / idx.length) });
          // lecture peu sûre : la page est peut-être à l'envers ; on garde le sens le mieux lu
          if (orienter.i.checked && ocrQualite(r.words) < 60) {
            const t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height;
            const tc = t.getContext('2d'); tc.translate(t.width, t.height); tc.rotate(Math.PI); tc.drawImage(cv, 0, 0);
            const r2 = await PdfOcr.recognize(t, { lang: lang.value });
            t.width = t.height = 0;
            if (ocrQualite(r2.words) > ocrQualite(r.words) + 15) { r = r2; flip = true; }
          }
          var W = cv.width, H = cv.height;
        } finally {
          cv.width = 0; cv.height = 0;
        }
        results.push({ i, k: sc, flip, W, H, words: r.words.filter(w => w.text && w.text.trim() && w.conf > 10) });
        if (pr.cancelled) break;
      }
      if (pr.cancelled) { P.toast('OCR annulé : le fichier n’a pas été modifié.', 4000); return; }
      if (S.doc !== documentOcr) throw new Error('Le document a changé pendant la reconnaissance.');
      if (!results.length) { ok('Aucune page à reconnaître : les pages sélectionnées contiennent déjà du texte.'); return; }
      pr.set(1, 'Écriture de la couche de texte…');
      let total = 0;
      await P.exec('OCR', async doc => {
        const { StandardFonts, PDFOperator, PDFNumber, pushGraphicsState, popGraphicsState, beginText, endText, moveText, showText, setFontAndSize } = L();
        const font = await doc.embedFont(StandardFonts.Helvetica), cs = new Set(font.getCharacterSet());
        for (const r of results) {
          const page = doc.getPage(r.i), v = P.state.pages[r.i].view;
          page.setFont(font);
          if (r.flip) page.setRotation(L().degrees((((page.getRotation().angle + 180) % 360) + 360) % 360));
          for (const w of r.words) {
            const t = [...w.text].map(c => cs.has(c.codePointAt(0)) ? c : '?').join(''); if (!t.trim()) continue;
            const size = Math.max(2, w.h / r.k * .8), w1 = font.widthOfTextAtSize(t, size), wt = w.w / r.k;
            const tz = Math.max(10, Math.min(400, 100 * wt / (w1 || 1)));
            // page à l'envers : mot lu sur l'image retournée, écrit retourné dans le repère de la page (puis la page pivote de 180°)
            const pos = r.flip
              ? PDFOperator.of('Tm', [-1, 0, 0, -1, v[0] + (r.W - w.x) / r.k, v[3] - (r.H - w.y - w.h + w.h * .22) / r.k].map(x => PDFNumber.of(x)))
              : moveText(v[0] + w.x / r.k, v[3] - (w.y + w.h) / r.k + w.h / r.k * .22);
            page.pushOperators(pushGraphicsState(), beginText(), setFontAndSize(page.fontKey, size), PDFOperator.of('Tr', [PDFNumber.of(3)]), PDFOperator.of('Tz', [PDFNumber.of(tz)]),
              pos, showText(font.encodeText(t)), endText(), popGraphicsState());
            total++;
          }
        }
      });
      const retournees = results.filter(r => r.flip).map(r => r.i + 1);
      const doutes = results.flatMap(r => r.words.filter(w => w.conf < 60 && w.text.trim().length > 1).map(w => ({ page: r.i, mot: w.text.trim(), conf: Math.round(w.conf) })));
      const resume = `OCR terminé : ${total} mot(s) reconnu(s) sur ${results.length} page(s), ${ignorees} page(s) déjà textuelle(s) ignorée(s). Le texte est maintenant recherchable (Ctrl+F).`
        + (retournees.length ? ` Page(s) à l’envers redressée(s) : ${retournees.join(', ')}.` : '');
      ok(resume);                       // toujours le message habituel ; la liste à relire vient en plus
      if (!doutes.length) return;
      // zones incertaines : mots mal lus, page par page, à relire sur l'image
      const parPage = new Map(); for (const d of doutes) { if (!parPage.has(d.page)) parPage.set(d.page, []); parPage.get(d.page).push(d); }
      const liste = el('ul', { class: 'ocr-doutes' }, [...parPage].map(([pg, ds]) => el('li', {}, [
        el('button', { class: 'btn', type: 'button', onclick: () => { document.querySelectorAll('.dlg-back').forEach(d => d.remove()); P.goToPage(pg, true); } }, ['Aller à la page ' + (pg + 1)]),
        ' ' + ds.slice(0, 12).map(d => `« ${d.mot} »`).join(', ') + (ds.length > 12 ? ` et ${ds.length - 12} autre(s)` : '')])));
      dialog({ title: 'OCR terminé : mots à relire', width: 560, body: el('div', {}, [note(esc(resume)), note(`<b>${doutes.length} mot(s) mal assuré(s)</b> : vérifiez-les sur l’image avant d’utiliser le texte (copie, recherche).`), liste]), buttons: [{ label: 'Fermer', primary: true }] });
    } catch (e) { fail(e, 'OCR impossible'); } finally { pr.close(); }
  }

  /* =====================================================================
     Protection
     ===================================================================== */
  async function cmdProtect() {
    const pu = inp('password', '', 'Laisser vide : ouverture libre'), pu2 = inp('password'), po = inp('password', '', 'Recommandé pour les permissions');
    const cp = chk('Autoriser l’impression'), cc = chk('Autoriser la copie du texte'), cm = chk('Autoriser la modification'), ca = chk('Autoriser les annotations et formulaires');
    const body = el('div', {}, [
      note('Crée une <b>copie chiffrée en AES-256</b> (révision 6, compatible Acrobat, pdf.js, qpdf). Le document ouvert dans Plume n’est pas modifié.'),
      fld('Mot de passe d’ouverture', pu), fld('Confirmer le mot de passe d’ouverture', pu2), fld('Mot de passe des permissions (propriétaire)', po),
      cp.row, cc.row, cm.row, ca.row,
      note('Les permissions sont des demandes faites au lecteur de PDF : certains logiciels les ignorent. Seul le mot de passe d’ouverture empêche réellement la lecture. Conservez-le : il n’existe aucun moyen de le récupérer.', true)]);
    if (!(await ask('Protéger par mot de passe', body, 'Enregistrer la copie protégée', 560, () => {
      if (pu.value !== pu2.value) { P.toast('Les deux mots de passe d’ouverture ne correspondent pas.', 4000); return false; }
      if (!pu.value && !po.value) { P.toast('Indiquez au moins un mot de passe.', 4000); return false; }
    }))) return;
    try {
      P.busy(true, 'Chiffrement…');
      const bytes = await P.buildBytes();
      const out = await encryptPdf(bytes, { user: pu.value, owner: po.value, perms: { print: cp.i.checked, copy: cc.i.checked, modify: cm.i.checked, annotate: ca.i.checked } });
      save(blobOf(out), base() + '-protege.pdf'); ok(`Copie protégée enregistrée (${ko(out.length)}), AES-256.`);
    } catch (e) { fail(e, 'Protection impossible'); } finally { P.busy(false); }
  }
  async function cmdUnprotect() {
    if (P.protectedOpen) {
      if (await ask('Retirer la protection', note('Ce PDF a été ouvert avec son mot de passe : la copie en cours de modification n’est <b>plus protégée</b>. Enregistrez-la pour obtenir un fichier sans mot de passe.'), 'Enregistrer sous…', 480)) { await P.save(true); P.protectedOpen = false; }
    } else P.toast('Ce PDF n’est pas protégé par un mot de passe. Pour retirer la protection d’un fichier protégé, ouvrez-le (le mot de passe est demandé) puis enregistrez-le.', 6000);
  }

  /* =====================================================================
     Compression / optimisation
     ===================================================================== */
  const imgBitmap = async bytes => createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const filterNames = d => { const f = d.lookup(L().PDFName.of('Filter')); if (!f) return []; return (f instanceof L().PDFArray ? f.asArray() : [f]).map(x => x.toString().slice(1)); };
  /** Octets JPEG d'une image dont le dernier filtre est DCTDecode (les filtres précédents, ex. ASCII85, sont décodés) ; null sinon */
  function jpegOf(o, ctx) {
    const n = filterNames(o.dict); if (n[n.length - 1] !== 'DCTDecode') return null;
    if (n.length === 1) return o.contents;
    const pre = n.slice(0, -1); if (pre.some(x => !/^(ASCII85Decode|ASCIIHexDecode|FlateDecode|RunLengthDecode)$/.test(x))) return null;
    return L().decodePDFRawStream(L().PDFRawStream.of(ctx.obj({ Filter: pre.length === 1 ? pre[0] : pre }), o.contents)).decode();
  }
  async function cmdCompress() {
    const q = sel([['email', 'Taille e-mail (moins de 5 Mo visés)'], ['.85', 'Légère (qualité 85 %)'], ['.65', 'Moyenne (65 %)'], ['.45', 'Forte (45 %, images réduites)']], 'email');
    const meta = chk('Supprimer les métadonnées XMP, miniatures et données d’édition inutiles'), ok2 = chk('Compresser les objets (flux d’objets)');
    const before = S.bytes.length;
    const body = el('div', {}, [note(`Taille actuelle : <b>${ko(before)}</b>. Les images JPEG sont recompressées (et réduites en qualité « forte »). Les images non JPEG ne sont pas touchées.`), fld('Niveau', q), advanced('métadonnées et objets', meta.row, ok2.row),
      note('Cette opération modifie le document (annulable avec Ctrl+Z).')]);
    if (!(await ask('Compresser et optimiser', body, 'Optimiser', 520))) return;
    const email = q.value === 'email', quality = email ? .45 : +q.value, maxDim = quality <= .45 ? 1600 : quality <= .65 ? 2400 : 4000;
    if (email) meta.i.checked = ok2.i.checked = true;   // taille e-mail : tout ce qui réduit sans toucher au texte
    const pr = progress('Optimisation…');
    try {
      let nImg = 0, saved = 0;
      await P.exec('Compression', async doc => {
        const { PDFName, PDFRawStream, PDFNumber } = L(), imgs = [];
        for (const [, o] of doc.context.enumerateIndirectObjects()) {
          if (!(o instanceof PDFRawStream)) continue;
          const d = o.dict, g = k => d.lookup(PDFName.of(k));
          if (g('Subtype')?.toString() !== '/Image') continue;
          if (filterNames(d).pop() !== 'DCTDecode') continue;
          const cs = g('ColorSpace'); if (!cs || !/^\/Device(RGB|Gray)$/.test(cs.toString())) continue;
          imgs.push(o);
        }
        let k = 0;
        for (const o of imgs) {
          pr.set(k++ / imgs.length, `Image ${k} sur ${imgs.length}…`); if (pr.cancelled) throw new Error('Opération annulée');
          const d = o.dict, W = d.lookup(PDFName.of('Width')).asNumber(), H = d.lookup(PDFName.of('Height')).asNumber();
          try {
            const jpg = jpegOf(o, doc.context); if (!jpg) continue; const bmp = await imgBitmap(jpg), s = Math.min(1, maxDim / Math.max(W, H)), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
            const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
            const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', quality)), nb = new Uint8Array(await blob.arrayBuffer());
            if (nb.length < jpg.length * .97) {
              saved += jpg.length - nb.length; nImg++; o.contents = nb; d.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
              d.set(PDFName.of('Length'), PDFNumber.of(nb.length)); d.set(PDFName.of('Width'), PDFNumber.of(w)); d.set(PDFName.of('Height'), PDFNumber.of(h));
              d.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB')); d.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8)); d.delete(PDFName.of('Decode')); d.delete(PDFName.of('DecodeParms'));
            }
          } catch (e) { console.warn('image ignorée', e); }
        }
        if (meta.i.checked) stripExtras(doc, { meta: true, thumbs: true });
        const orig = doc.save.bind(doc); doc.save = o2 => orig({ ...(o2 || {}), useObjectStreams: ok2.i.checked });
      });
      const after = S.bytes.length;
      if (email) {
        // Taille e-mail : le PDF d'origine n'est jamais remplacé. Le document allégé devient une copie
        // « nom-email.pdf » : « Enregistrer » demande toujours où l'écrire, sans écraser l'original.
        const origine = S.name; S.path = null; S.handle = null; S.name = base() + '-email.pdf';
        const nomAffiche = document.getElementById('peName'); if (nomAffiche) nomAffiche.textContent = S.name;
        pr.close();
        const leger = after < 5 * 1024 * 1024;
        const choix = await dialog({ title: 'PDF allégé pour l’e-mail', width: 480,
          body: `<p style="line-height:1.55"><b>${esc(ko(before))}</b> → <b>${esc(ko(after))}</b>. ${leger ? 'Assez léger pour un e-mail.' : '<b>Encore plus de 5 Mo</b> : envoyez-le en plusieurs parties (onglet Pages, Extraire) ou par un service de transfert.'}</p><p style="line-height:1.55">Votre fichier d’origine <b>${esc(origine)}</b> n’est pas modifié. La version allégée est enregistrée à part, sous le nom <b>${esc(S.name)}</b>.</p>`,
          buttons: [{ label: 'Enregistrer la copie allégée', primary: true, value: true }, { label: 'Plus tard', value: false }] });
        if (choix) await P.save(true);
        return;
      }
      ok(`Optimisation terminée : <b>${ko(before)}</b> → <b>${ko(after)}</b> (${nImg} image(s) recompressée(s)${after >= before ? ' ; ce fichier était déjà compact' : ''}).` + (email ? (after < 5 * 1024 * 1024 ? ' <b>✓ Assez léger pour un e-mail.</b>' : ' <b>Encore plus de 5 Mo</b> : envoyez-le en plusieurs parties (onglet Pages → Extraire) ou par un service de transfert.') : ''));
    } catch (e) { if (/annulée/.test(e.message)) P.toast('Optimisation annulée : rien n’a été modifié.', 4000); else fail(e, 'Optimisation impossible'); } finally { pr.close(); }
  }
  /** Retire du document les éléments facultatifs : métadonnées XMP, miniatures, données d'édition, commentaires… */
  function stripExtras(doc, o) {
    const { PDFName, PDFDict, PDFArray, PDFString, PDFRef } = L(), ctx = doc.context, N = PDFName.of;
    if (o.meta) { doc.catalog.delete(N('Metadata')); doc.catalog.delete(N('PieceInfo')); }
    for (const page of doc.getPages()) {
      if (o.thumbs) page.node.delete(N('Thumb')); if (o.meta) page.node.delete(N('PieceInfo'));
      if (o.comments) {
        const an = page.node.lookupMaybe(N('Annots'), PDFArray); if (!an) continue;
        for (let i = an.size() - 1; i >= 0; i--) { const d = ctx.lookupMaybe(an.get(i), PDFDict), st = d && d.lookup(N('Subtype'))?.toString(); if (st && /^\/(Text|FreeText|Popup|Highlight|Underline|StrikeOut|Squiggly|Stamp|Ink|Line|Square|Circle|Polygon|PolyLine|Caret|FileAttachment|Sound)$/.test(st)) an.remove(i); }
      }
    }
  }

  /* =====================================================================
     Métadonnées et propriétés
     ===================================================================== */
  const toLocal = d => { if (!d) return ''; const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  async function cmdMeta() {
    await P.ensureLibs();
    const d0 = await L().PDFDocument.load(S.bytes, { updateMetadata: false });
    const f = { title: inp('text', d0.getTitle() || ''), author: inp('text', d0.getAuthor() || ''), subject: inp('text', d0.getSubject() || ''), keywords: inp('text', d0.getKeywords() || '', 'séparés par des virgules'), creator: inp('text', d0.getCreator() || ''), created: inp('datetime-local', toLocal(d0.getCreationDate())), modified: inp('datetime-local', toLocal(d0.getModificationDate())), lang: inp('text', (d0.catalog.lookupMaybe(L().PDFName.of('Lang'), L().PDFString, L().PDFHexString)?.decodeText?.() || ''), 'fr-BE, fr-FR, en…') };
    const body = el('div', {}, [fld('Titre', f.title), fld('Auteur', f.author), fld('Sujet', f.subject), fld('Mots-clés', f.keywords), fld('Application créatrice', f.creator), fld('Date de création', f.created), fld('Date de modification', f.modified, 'Elle sera remplacée par la date d’enregistrement.'), fld('Langue du document', f.lang)]);
    if (!(await ask('Métadonnées', body, 'Appliquer', 520))) return;
    try {
      await P.exec('Métadonnées', async doc => {
        const v = k => f[k].value.trim();
        doc.setTitle(v('title')); doc.setAuthor(v('author')); doc.setSubject(v('subject')); doc.setKeywords(v('keywords') ? v('keywords').split(/\s*,\s*/) : []); doc.setCreator(v('creator'));
        if (v('created')) doc.setCreationDate(new Date(v('created'))); if (v('modified')) doc.setModificationDate(new Date(v('modified')));
        if (v('lang')) doc.catalog.set(L().PDFName.of('Lang'), L().PDFString.of(v('lang'))); else doc.catalog.delete(L().PDFName.of('Lang'));
        doc.catalog.delete(L().PDFName.of('Metadata'));
      });
      ok('Métadonnées mises à jour.');
    } catch (e) { fail(e, 'Métadonnées impossibles'); }
  }
  async function cmdProps() {
    try {
      await P.ensureLibs();
      const d = await L().PDFDocument.load(S.bytes, { updateMetadata: false }), lib = await Formats.loadPdfJs(), pj = P.getPdfJsDoc();
      const meta = await pj.getMetadata().catch(() => ({ info: {} })), info = meta.info || {};
      const hdr = enc2lat(S.bytes.subarray(0, 12)).match(/%PDF-(\d\.\d)/);
      let imgs = 0, fonts = new Set(), att = 0;
      for (const [, o] of d.context.enumerateIndirectObjects()) { const t = o.dict && o.dict.lookup && o.dict.lookup(L().PDFName.of('Subtype'))?.toString(); if (t === '/Image') imgs++; }
      att = listAttachments(d).length;
      const sz = S.pages[0] ? `${(S.pages[0].w / 72 * 25.4).toFixed(0)} × ${(S.pages[0].h / 72 * 25.4).toFixed(0)} mm` : '';
      const rows = [['Nom du fichier', S.name], ['Taille', ko(S.bytes.length)], ['Pages', S.pages.length], ['Taille de la 1re page', sz], ['Version PDF', hdr ? hdr[1] : '?'], ['Titre', d.getTitle() || '—'], ['Auteur', d.getAuthor() || '—'], ['Sujet', d.getSubject() || '—'], ['Mots-clés', d.getKeywords() || '—'], ['Créé avec', d.getCreator() || '—'], ['Producteur', d.getProducer() || '—'], ['Création', d.getCreationDate() ? d.getCreationDate().toLocaleString('fr-BE') : '—'], ['Modification', d.getModificationDate() ? d.getModificationDate().toLocaleString('fr-BE') : '—'], ['Images intégrées', imgs], ['Pièces jointes', att], ['Formulaire', d.getForm().getFields().length ? d.getForm().getFields().length + ' champ(s)' : 'non'], ['Protection d’origine', P.protectedOpen ? 'oui (copie déchiffrée)' : 'non'], ['Modifications en attente', S.dirty ? 'oui' : 'non']];
      const t = el('table', { style: 'width:100%;border-collapse:collapse;font-size:13px' }, rows.map(([k, v]) => el('tr', {}, [el('td', { style: 'padding:3px 8px 3px 0;opacity:.7;white-space:nowrap' }, [k]), el('td', { style: 'padding:3px 0;word-break:break-word' }, [String(v)])])));
      await dialog({ title: 'Propriétés du document', width: 520, body: t, buttons: [{ label: 'Fermer', primary: true }] });
    } catch (e) { fail(e, 'Propriétés indisponibles'); }
  }

  /* =====================================================================
     Rendu / texte (sur le PDF final, annotations comprises)
     ===================================================================== */
  async function finalDoc() { const bytes = await P.buildBytes(), lib = await Formats.loadPdfJs(); return { bytes, doc: await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise }; }
  async function renderPg(doc, i, scale) {
    const pg = await doc.getPage(i + 1), vp = pg.getViewport({ scale }), cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff' }).promise; return cv;
  }
  async function pageLines(doc, i) {
    const pg = await doc.getPage(i + 1), tc = await pg.getTextContent(), lines = []; let cur = null;
    for (const it of tc.items) {
      if (!it.str && !it.hasEOL) continue;
      const y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
      if (!cur || Math.abs(y - cur.y) > h * .4) { cur = { y, size: h, text: '', x1: -1e9 }; lines.push(cur); }
      const x = it.transform[4]; if (cur.text && x - cur.x1 > h * .15 && !cur.text.endsWith(' ') && !it.str.startsWith(' ')) cur.text += ' ';
      cur.text += it.str; cur.x1 = x + (it.width || 0); cur.size = Math.max(cur.size, h);
    }
    return lines.filter(l => l.text.trim()).map(l => ({ ...l, text: l.text.replace(/\s+$/, '') }));
  }
  const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 10; };

  /* =====================================================================
     Exports
     ===================================================================== */
  async function exportImages() {
    const n = S.pages.length, pages = pageInput(), dpi = el('input', { type: 'range', min: 72, max: 300, step: 6 }); dpi.value = 150;
    const lab = el('b', {}, ['150 ppp']); dpi.oninput = () => lab.textContent = dpi.value + ' ppp';
    const fmt = sel([['png', 'PNG (sans perte)'], ['jpg', 'JPEG (plus léger)']], 'png'), zip = chk('Regrouper dans un fichier ZIP', true);
    const body = el('div', {}, [fld('Pages', pages), fld('Format', fmt), advanced('résolution et ZIP', fld('Résolution', el('div', {}, [dpi, lab])), zip.row)]);
    let idx; if (!(await ask('Exporter en images', body, 'Exporter', 480, () => { try { idx = parsePages(pages.value, n); } catch (e) { P.toast(esc(e.message), 4000); return false; } }))) return;
    const pr = progress('Export des images…');
    try {
      const { doc } = await finalDoc(), files = [], jpg = fmt.value === 'jpg', sc = +dpi.value / 72;
      for (let k = 0; k < idx.length; k++) {
        if (pr.cancelled) break; pr.set(k / idx.length, `Page ${idx[k] + 1}…`);
        const cv = await renderPg(doc, idx[k], sc), b = await new Promise(r => cv.toBlob(r, jpg ? 'image/jpeg' : 'image/png', .92));
        files.push({ name: `${base()}-page-${String(idx[k] + 1).padStart(String(n).length, '0')}.${jpg ? 'jpg' : 'png'}`, blob: b });
      }
      if (pr.cancelled) { P.toast('Export annulé.', 3000); return; }
      if (files.length > 1 && zip.i.checked) { const z = new JSZip(); files.forEach(f => z.file(f.name, f.blob)); save(await z.generateAsync({ type: 'blob' }), base() + '-images.zip'); }
      else files.forEach(f => save(f.blob, f.name));
      ok(`${files.length} image(s) exportée(s) à ${dpi.value} ppp.`);
    } catch (e) { fail(e, 'Export impossible'); } finally { pr.close(); }
  }
  async function extractText(kind) {
    const n = S.pages.length, pages = pageInput();
    const lab = { txt: 'texte brut', html: 'HTML', md: 'Markdown' }[kind];
    let idx; if (!(await ask('Exporter en ' + lab, fld('Pages', pages), 'Exporter', 420, () => { try { idx = parsePages(pages.value, n); } catch (e) { P.toast(esc(e.message), 4000); return false; } }))) return;
    try {
      P.busy(true, 'Extraction du texte…');
      const { doc } = await finalDoc(), all = [];
      for (const i of idx) all.push({ i, lines: await pageLines(doc, i) });
      const med = median(all.flatMap(p => p.lines.map(l => l.size)));
      const level = l => l.size > med * 1.45 ? 1 : l.size > med * 1.18 ? 2 : 0;
      let out = '';
      if (kind === 'txt') out = all.map(p => p.lines.map(l => l.text).join('\n')).join('\n\n\f\n');
      else if (kind === 'md') out = all.map(p => { let s = '', prev = null; for (const l of p.lines) { const lv = level(l); if (prev && (prev.y - l.y > prev.size * 1.7 || lv || prev.lv)) s += '\n\n'; else if (prev) s += ' '; s += (lv ? '#'.repeat(lv) + ' ' : '') + l.text; prev = { y: l.y, size: l.size, lv }; } return s; }).join('\n\n---\n\n') + '\n';
      else {
        const parts = all.map(p => { let s = '', open = false, prev = null; for (const l of p.lines) { const lv = level(l); if (lv) { if (open) { s += '</p>\n'; open = false; } s += `<h${lv}>${esc(l.text)}</h${lv}>\n`; prev = null; continue; } if (open && prev && prev.y - l.y > prev.size * 1.7) { s += '</p>\n'; open = false; } if (!open) { s += '<p>'; open = true; } else s += ' '; s += esc(l.text); prev = l; } if (open) s += '</p>\n'; return `<section data-page="${p.i + 1}">\n${s}</section>`; });
        out = `<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><title>${esc(base())}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem}section{border-bottom:1px solid #ddd;margin-bottom:2rem}</style></head><body>\n${parts.join('\n')}\n</body></html>\n`;
      }
      const type = kind === 'html' ? 'text/html' : kind === 'md' ? 'text/markdown' : 'text/plain';
      save(new Blob([out], { type: type + ';charset=utf-8' }), `${base()}.${kind === 'md' ? 'md' : kind}`); ok(`Export ${lab} enregistré (${all.reduce((a, p) => a + p.lines.length, 0)} lignes).`);
    } catch (e) { fail(e, 'Export impossible'); } finally { P.busy(false); }
  }
  async function extractImages() {
    try {
      P.busy(true, 'Recherche des images…'); await P.ensureLibs();
      const doc = await L().PDFDocument.load(S.bytes, { updateMetadata: false }), { PDFName, PDFRawStream, decodePDFRawStream } = L(), out = []; let skipped = 0, k = 0;
      for (const [, o] of doc.context.enumerateIndirectObjects()) {
        if (!(o instanceof PDFRawStream)) continue; const d = o.dict, g = x => d.lookup(PDFName.of(x));
        if (g('Subtype')?.toString() !== '/Image') continue; k++;
        const jp = jpegOf(o, doc.context), f = g('Filter'), fs = f ? (f.toString()) : '';
        if (jp) { out.push({ name: `image-${k}.jpg`, blob: new Blob([jp], { type: 'image/jpeg' }) }); continue; }
        const W = g('Width')?.asNumber(), H = g('Height')?.asNumber(), cs = g('ColorSpace')?.toString(), bpc = g('BitsPerComponent')?.asNumber();
        if (!(fs === '' || fs === '/FlateDecode') || bpc !== 8 || !/^\/Device(RGB|Gray)$/.test(cs || '') || g('DecodeParms')) { skipped++; continue; }
        const raw = fs ? decodePDFRawStream(o).decode() : o.contents, ch = cs === '/DeviceRGB' ? 3 : 1;
        if (raw.length < W * H * ch) { skipped++; continue; }
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), im = cx.createImageData(W, H);
        for (let p = 0; p < W * H; p++) { im.data[p * 4] = raw[p * ch]; im.data[p * 4 + 1] = raw[p * ch + (ch === 3 ? 1 : 0)]; im.data[p * 4 + 2] = raw[p * ch + (ch === 3 ? 2 : 0)]; im.data[p * 4 + 3] = 255; }
        cx.putImageData(im, 0, 0); out.push({ name: `image-${k}.png`, blob: await new Promise(r => cv.toBlob(r, 'image/png')) });
      }
      if (!out.length) { P.toast('Aucune image extractible' + (skipped ? ` (${skipped} image(s) dans un format non pris en charge)` : '') + '.', 5000); return; }
      if (out.length === 1) save(out[0].blob, base() + '-' + out[0].name); else { const z = new JSZip(); out.forEach(f => z.file(f.name, f.blob)); save(await z.generateAsync({ type: 'blob' }), base() + '-images-integrees.zip'); }
      ok(`${out.length} image(s) extraite(s)` + (skipped ? `, ${skipped} ignorée(s) (format non pris en charge : masques, CMJN, palettes…)` : '') + '.');
    } catch (e) { fail(e, 'Extraction impossible'); } finally { P.busy(false); }
  }

  /* ---------- Images → PDF ---------- */
  const SIZES = { a4: [595.28, 841.89], letter: [612, 792], a5: [419.53, 595.28] };
  async function cmdImg2Pdf() {
    let files = [];
    const list = el('div', { style: 'max-height:200px;overflow:auto;border:1px solid var(--ui-border,#ccc);border-radius:6px;margin:6px 0' });
    const draw = () => { list.textContent = ''; files.forEach((f, i) => list.append(el('div', { style: 'display:flex;gap:6px;align-items:center;padding:3px 6px' }, [el('span', { style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, [`${i + 1}. ${f.name}`]), el('button', { class: 'btn', title: 'Monter', onclick: () => { if (i) { [files[i - 1], files[i]] = [files[i], files[i - 1]]; draw(); } } }, ['↑']), el('button', { class: 'btn', title: 'Descendre', onclick: () => { if (i < files.length - 1) { [files[i + 1], files[i]] = [files[i], files[i + 1]]; draw(); } } }, ['↓']), el('button', { class: 'btn', title: 'Retirer', onclick: () => { files.splice(i, 1); draw(); } }, ['✕'])]))); if (!files.length) list.append(el('div', { style: 'padding:8px;opacity:.7' }, ['Aucune image choisie.'])); };
    const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, 'data-po': 'img-files', onchange: () => { files.push(...pick.files); pick.value = ''; draw(); } });
    draw();
    const size = sel([['a4', 'A4'], ['letter', 'Lettre US'], ['a5', 'A5'], ['img', 'Taille de l’image']], 'a4'), margin = inp('number', 10); margin.min = 0; margin.max = 50;
    const dest = sel([['new', 'Créer un nouveau PDF (téléchargé)'], ['add', 'Ajouter à la fin du PDF ouvert']], 'new');
    const body = el('div', {}, [fld('Images (PNG, JPEG, WebP…)', pick), list, fld('Taille de page', size), fld('Destination', dest), advanced('marges', fld('Marges (mm)', margin))]);
    if (!(await ask('Images vers PDF', body, 'Créer', 540, () => { if (!files.length) { P.toast('Choisissez au moins une image.', 3000); return false; } }))) return;
    try {
      P.busy(true, 'Création du PDF…');
      let reduites = 0;
      const plus = () => reduites ? ` ${reduites} image(s) très grande(s) réduite(s) à ${Ressources.LIMITES.imageCote} pixels de côté.` : '';
      const build = async doc => {
        const mg = (+margin.value || 0) / 25.4 * 72;
        for (let f of files) {
          // V8-25 : image démesurée refusée (message clair), très grande image réduite avant le décodage par pdf-lib
          if (window.Ressources) { const r = await Ressources.preparerImage(f); if (r.reduite) { reduites++; f = new File([r.blob], f.name, { type: r.blob.type }); } }
          const raw = new Uint8Array(await f.arrayBuffer()); let img;
          const isJpg = raw[0] === 0xFF && raw[1] === 0xD8, isPng = raw[0] === 0x89 && raw[1] === 0x50;
          if (isJpg) img = await doc.embedJpg(raw); else if (isPng) img = await doc.embedPng(raw);
          else { const bmp = await createImageBitmap(f), cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0); img = await doc.embedPng(new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer())); }
          let [pw, ph] = size.value === 'img' ? [img.width * .75 + 2 * mg, img.height * .75 + 2 * mg] : SIZES[size.value];
          if (size.value !== 'img' && img.width > img.height) [pw, ph] = [ph, pw];
          const page = doc.addPage([pw, ph]), k = Math.min((pw - 2 * mg) / img.width, (ph - 2 * mg) / img.height), w = img.width * k, h = img.height * k;
          page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
        }
      };
      if (dest.value === 'add') { const before = S.pages.length; await P.exec('Images vers PDF', async doc => { await build(doc); return { map: [...Array(before).keys(), ...files.map(() => null)] }; }); ok(`${files.length} page(s) ajoutée(s).` + plus()); }
      else { await P.ensureLibs(); const doc = await L().PDFDocument.create(); await build(doc); const out = await doc.save(); save(blobOf(out), 'images.pdf'); ok(`PDF créé : ${files.length} page(s), ${ko(out.length)}.` + plus()); }
    } catch (e) { if (e.userMessage) P.toast(e.userMessage.replace(/<br>/g, ' '), 9000); else fail(e, 'Création impossible'); } finally { P.busy(false); }
  }

  /* =====================================================================
     PDF/A-1b (basique)
     ===================================================================== */
  const ICC = 'AAACTGxjbXMEQAAAbW50clJHQiBYWVogB+oACwAdAAkAOgAGYWNzcEFQUEwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1sY21zAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALZGVzYwAAAQgAAAA2Y3BydAAAAUAAAABMd3RwdAAAAYwAAAAUY2hhZAAAAaAAAAAsclhZWgAAAcwAAAAUYlhZWgAAAeAAAAAUZ1hZWgAAAfQAAAAUclRSQwAAAggAAAAgZ1RSQwAAAggAAAAgYlRSQwAAAggAAAAgY2hybQAAAigAAAAkbWx1YwAAAAAAAAABAAAADGVuVVMAAAAaAAAAHABzAFIARwBCACAAYgB1AGkAbAB0AC0AaQBuAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAADAAAAAcAE4AbwAgAGMAbwBwAHkAcgBpAGcAaAB0ACwAIAB1AHMAZQAgAGYAcgBlAGUAbAB5WFlaIAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDEIAAAXe///zJQAAB5MAAP2Q///7of///aIAAAPcAADAblhZWiAAAAAAAABvoAAAOPUAAAOQWFlaIAAAAAAAACSfAAAPhAAAtsNYWVogAAAAAAAAYpcAALeHAAAY2XBhcmEAAAAAAAMAAAACZmYAAPKnAAANWQAAE9AAAApbY2hybQAAAAAAAwAAAACj1wAAVHsAAEzNAACZmgAAJmYAAA9c';
  /** Fichier marqué PDF/A : met la date XMP au même instant que l'Info (exigence PDF/A) ; renvoie true si PDF/A */
  P.pdfaSync = (doc, now) => {
    const { PDFName, PDFRawStream, decodePDFRawStream } = L(), N = PDFName.of, ctx = doc.context;
    const ref = doc.catalog.get(N('Metadata')), s = ref && ctx.lookup(ref);
    if (!(s instanceof PDFRawStream) && !(s && s.getContents)) return false;
    let x; try { x = new TextDecoder().decode(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents()); } catch (e) { return false; }
    if (!/pdfaid:part/.test(x)) return false;
    const iso = now.toISOString().replace(/\.\d+Z$/, 'Z');
    x = x.replace(/<xmp:ModifyDate>[^<]*<\/xmp:ModifyDate>/, `<xmp:ModifyDate>${iso}</xmp:ModifyDate>`);
    ctx.assign(ref, ctx.stream(enc.encode(x), { Type: 'Metadata', Subtype: 'XML' }));
    return true;
  };
  /** Polices non incorporées (pages, formulaires XObject, apparences d'annotations) : liste de noms */
  function policesNonIncorporees(doc) {
    const { PDFName, PDFDict, PDFArray, PDFRawStream } = L(), N = PDFName.of, ctx = doc.context, out = new Set(), vus = new Set();
    const res = r => {
      const d = ctx.lookupMaybe(r, PDFDict); if (!d || vus.has(d)) return; vus.add(d);
      const fonts = d.lookupMaybe(N('Font'), PDFDict);
      if (fonts) for (const [, v] of fonts.entries()) {
        const f = ctx.lookupMaybe(v, PDFDict); if (!f) continue;
        const st = f.lookup(N('Subtype'))?.toString(); if (st === '/Type3') continue;
        let desc = f; if (st === '/Type0') { const df = f.lookupMaybe(N('DescendantFonts'), PDFArray); desc = df ? ctx.lookupMaybe(df.get(0), PDFDict) : null; }
        const fd = desc && desc.lookupMaybe(N('FontDescriptor'), PDFDict);
        if (!fd || !['FontFile', 'FontFile2', 'FontFile3'].some(k => fd.get(N(k)))) out.add((f.lookup(N('BaseFont'))?.toString() || '/?').slice(1).replace(/^[A-Z]{6}\+/, ''));
      }
      const xo = d.lookupMaybe(N('XObject'), PDFDict);
      if (xo) for (const [, v] of xo.entries()) { const s = ctx.lookup(v); if (s instanceof PDFRawStream && s.dict.lookup(N('Subtype'))?.toString() === '/Form') res(s.dict.get(N('Resources'))); }
    };
    for (const pg of doc.getPages()) {
      res(pg.node.get(N('Resources')));
      const an = pg.node.lookupMaybe(N('Annots'), PDFArray);
      if (an) for (let i = 0; i < an.size(); i++) { const a = ctx.lookupMaybe(an.get(i), PDFDict), ap = a && a.lookupMaybe(N('AP'), PDFDict), n = ap && ctx.lookup(ap.get(N('N'))); if (n instanceof PDFRawStream) res(n.dict.get(N('Resources'))); }
    }
    return [...out].sort();
  }
  async function cmdPdfA() {
    if (!(await ask('PDF/A-1b (basique)', el('div', {}, [
      note('Ajoute les métadonnées <b>XMP</b> « PDF/A-1b » et un <b>profil de sortie sRGB</b>, et retire le chiffrement s’il y en avait.'),
      note('<b>Attention — conformité non certifiée.</b> Plume ne vérifie pas le fichier : les polices non incorporées (Helvetica, Times, Courier standard), les transparences, les couleurs hors sRGB ou les contenus interdits peuvent rendre le fichier non conforme. Pour un archivage officiel, validez le résultat avec un outil comme veraPDF.', true)]), 'Appliquer', 540))) return;
    try {
      let polices = [];
      await P.exec('PDF/A-1b', async doc => {
        polices = policesNonIncorporees(doc);
        const { PDFName, PDFString, PDFHexString } = L(), ctx = doc.context, N = PDFName.of, now = new Date();
        if (!doc.getTitle()) doc.setTitle(base());
        doc.setProducer('Plume PDF'); doc.setCreationDate(doc.getCreationDate() || now); doc.setModificationDate(now);
        const iso = d => d.toISOString().replace(/\.\d+Z$/, 'Z'), t = esc(doc.getTitle() || base()), au = esc(doc.getAuthor() || '');
        const xmp = `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>1</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>\n<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${t}</rdf:li></rdf:Alt></dc:title>${au ? `<dc:creator><rdf:Seq><rdf:li>${au}</rdf:li></rdf:Seq></dc:creator>` : ''}</rdf:Description>\n<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>Plume PDF</pdf:Producer></rdf:Description>\n<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreateDate>${iso(doc.getCreationDate())}</xmp:CreateDate><xmp:ModifyDate>${iso(now)}</xmp:ModifyDate></rdf:Description>\n</rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>`;
        const ms = ctx.stream(enc.encode(xmp), { Type: 'Metadata', Subtype: 'XML' }); doc.catalog.set(N('Metadata'), ctx.register(ms));
        const icc = ctx.stream(Uint8Array.from(atob(ICC), c => c.charCodeAt(0)), { N: 3, Alternate: 'DeviceRGB' });
        const oi = ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PDFString.of('sRGB'), Info: PDFString.of('sRGB IEC61966-2.1'), DestOutputProfile: ctx.register(icc) });
        doc.catalog.set(N('OutputIntents'), ctx.obj([ctx.register(oi)]));
        const id = PDFHexString.of(hexOf(rnd(16))); ctx.trailerInfo.ID = ctx.obj([id, id]);
        doc.catalog.delete(N('OpenAction')); doc.catalog.delete(N('AA'));
        const nm = doc.catalog.lookupMaybe(N('Names'), L().PDFDict); if (nm) { nm.delete(N('JavaScript')); nm.delete(N('EmbeddedFiles')); }
      });
      P.hint('PDF/A-1b <b>basique</b> appliqué : conformité <b>non certifiée</b>. ' + (polices.length
        ? `<b>Polices non incorporées</b> (le fichier ne sera pas accepté comme PDF/A) : ${polices.map(esc).join(', ')}. Pour les incorporer, recréez le PDF depuis le document d’origine avec ces polices incorporées.`
        : 'Toutes les polices sont incorporées.') + ' Validez avec veraPDF avant tout dépôt officiel.', 'warn');
      ok('Métadonnées PDF/A-1b et profil sRGB ajoutés.');
    } catch (e) { fail(e, 'PDF/A impossible'); }
  }

  /* =====================================================================
     Comparaison de deux PDF
     ===================================================================== */
  function lcsDiff(a, b) {
    const n = a.length, m = b.length; if (n * m > 12e6) { return [...a.map(t => ({ t: 'del', a: t })), ...b.map(t => ({ t: 'add', b: t }))]; }
    const w = m + 1, d = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i * w + j] = a[i] === b[j] ? d[(i + 1) * w + j + 1] + 1 : Math.max(d[(i + 1) * w + j], d[i * w + j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < n && j < m) { if (a[i] === b[j]) { out.push({ t: 'eq', a: a[i], b: b[j] }); i++; j++; } else if (d[(i + 1) * w + j] >= d[i * w + j + 1]) out.push({ t: 'del', a: a[i++] }); else out.push({ t: 'add', b: b[j++] }); }
    while (i < n) out.push({ t: 'del', a: a[i++] }); while (j < m) out.push({ t: 'add', b: b[j++] });
    return out;
  }
  async function cmdCompare() {
    const pick = el('input', { type: 'file', accept: 'application/pdf,.pdf', 'data-po': 'cmp-file' });
    if (!(await ask('Comparer avec un autre PDF', el('div', {}, [note('Compare le document ouvert (avec ses annotations) à un second PDF : différences de <b>texte</b> côte à côte, puis pages <b>différentes en pixels</b>.'), fld('Second PDF', pick)]), 'Comparer', 480, () => { if (!pick.files[0]) { P.toast('Choisissez un PDF.', 3000); return false; } }))) return;
    const pr = progress('Comparaison…');
    try {
      const lib = await Formats.loadPdfJs(), A = (await finalDoc()).doc, B = await lib.getDocument({ data: new Uint8Array(await pick.files[0].arrayBuffer()), isEvalSupported: false }).promise;
      const txt = async d => { const o = []; for (let i = 0; i < d.numPages; i++) { for (const l of await pageLines(d, i)) o.push(l.text.trim()); } return o; };
      pr.set(.1, 'Texte…'); const ta = await txt(A), tb = await txt(B), diff = lcsDiff(ta, tb);
      const nd = diff.filter(x => x.t !== 'eq').length;
      const pages = [], np = Math.max(A.numPages, B.numPages);
      for (let i = 0; i < np; i++) {
        if (pr.cancelled) break; pr.set(.2 + .8 * i / np, `Page ${i + 1}…`);
        if (i >= A.numPages || i >= B.numPages) { pages.push({ i, pct: 100, only: i >= A.numPages ? 'B' : 'A' }); continue; }
        const ca = await renderPg(A, i, .8), cb = await renderPg(B, i, .8), w = Math.max(ca.width, cb.width), h = Math.max(ca.height, cb.height);
        const g = c => { const x = document.createElement('canvas'); x.width = w; x.height = h; const cx = x.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(c, 0, 0); return cx.getImageData(0, 0, w, h); };
        const ia = g(ca), ib = g(cb), out = new ImageData(w, h); let diffPx = 0;
        for (let p = 0; p < w * h * 4; p += 4) { const dd = Math.abs(ia.data[p] - ib.data[p]) + Math.abs(ia.data[p + 1] - ib.data[p + 1]) + Math.abs(ia.data[p + 2] - ib.data[p + 2]); if (dd > 60) { diffPx++; out.data.set([255, 0, 0, 255], p); } else { const gr = 255 - (255 - ia.data[p]) * .25; out.data.set([gr, gr, gr, 255], p); } }
        const oc = document.createElement('canvas'); oc.width = w; oc.height = h; oc.getContext('2d').putImageData(out, 0, 0);
        pages.push({ i, pct: diffPx / (w * h) * 100, canvas: oc });
      }
      pr.close();
      const colA = el('div', { style: 'flex:1;min-width:0;font:12px/1.5 monospace' }), colB = el('div', { style: 'flex:1;min-width:0;font:12px/1.5 monospace' });
      for (const x of diff) {
        const mk = (txt2, c) => el('div', { style: `padding:0 4px;white-space:pre-wrap;word-break:break-word;min-height:1.5em;${c ? 'background:' + c : ''}` }, [txt2 || ' ']);
        colA.append(mk(x.t === 'add' ? '' : x.a, x.t === 'del' ? '#fecaca' : ''));
        colB.append(mk(x.t === 'del' ? '' : x.b, x.t === 'add' ? '#bbf7d0' : ''));
      }
      const diffPages = pages.filter(p => p.pct > .05), prev = el('div', { style: 'margin-top:8px;text-align:center' });
      const pl = el('div', {}, diffPages.length ? diffPages.map(p => el('button', { class: 'btn', style: 'margin:2px', 'data-po': 'cmp-page', onclick: () => { prev.textContent = ''; if (p.canvas) { p.canvas.style.cssText = 'max-width:100%;border:1px solid #ccc'; prev.append(p.canvas); } else prev.append(note(`Page présente uniquement dans le PDF ${p.only === 'A' ? 'ouvert' : 'comparé'}.`)); } }, [`Page ${p.i + 1} : ${p.pct >= 99.9 ? 'absente' : p.pct.toFixed(1).replace('.', ',') + ' %'}`])) : [note('<b>Aucune page différente</b> en pixels.')]);
      const body = el('div', { 'data-po': 'cmp-result' }, [
        note(`<b>Texte :</b> ${nd ? `${nd} ligne(s) différente(s) (rouge : seulement dans le PDF ouvert ; vert : seulement dans l’autre).` : 'identique.'}`),
        el('div', { style: 'display:flex;gap:6px;max-height:260px;overflow:auto;border:1px solid var(--ui-border,#ccc);border-radius:6px' }, [colA, colB]),
        note(`<b>Pages différentes en pixels :</b> ${diffPages.length} sur ${np}`), pl, prev]);
      await dialog({ title: 'Résultat de la comparaison', width: 900, body, buttons: [{ label: 'Fermer', primary: true }] });
    } catch (e) { pr.close(); fail(e, 'Comparaison impossible'); }
  }

  /* =====================================================================
     Mise à plat, assainissement, pièces jointes
     ===================================================================== */
  async function cmdFlatten() {
    const nAnn = P.annots.raw().length;
    if (!(await ask('Mettre à plat les annotations', note(`Incruste dans les pages les <b>annotations</b> (${nAnn} de Plume, ainsi que les annotations et champs de formulaire déjà présents dans le fichier) : elles ne seront plus modifiables ni supprimables. Les signets et liens sont conservés autant que possible.`), 'Mettre à plat', 500))) return;
    try {
      P.busy(true, 'Mise à plat…');
      let bakedBytes = null; if (nAnn) bakedBytes = await P.buildBytes();
      P.busy(false);
      await P.exec('Mise à plat', async doc => {
        const { PDFName, PDFDict, PDFArray, PDFRawStream, PDFRef, PDFNumber, PDFDocument } = L(), ctx = doc.context, N = PDFName.of;
        if (bakedBytes) {   // annotations de Plume : on reprend les pages incrustées
          const src = await PDFDocument.load(bakedBytes), cp = await doc.copyPages(src, src.getPageIndices());
          for (let i = doc.getPageCount() - 1; i >= 0; i--) doc.removePage(i); cp.forEach(p => doc.addPage(p));
          P.annots.raw().splice(0, P.annots.raw().length);
        }
        try { doc.getForm().flatten(); } catch (e) { console.warn('formulaire', e); }
        let k = 0;
        for (const page of doc.getPages()) {
          const an = page.node.lookupMaybe(N('Annots'), PDFArray); if (!an) continue;
          for (let i = an.size() - 1; i >= 0; i--) {
            const d = ctx.lookupMaybe(an.get(i), PDFDict); if (!d) continue; const st = d.lookup(N('Subtype'))?.toString();
            if (st === '/Link' || st === '/Popup') continue;
            const ap = d.lookupMaybe(N('AP'), PDFDict), nrm = ap && ap.get(N('N')), form = nrm && ctx.lookup(nrm);
            const rect = d.lookupMaybe(N('Rect'), PDFArray);
            if (form instanceof PDFRawStream && rect) {
              const r = [0, 1, 2, 3].map(j => rect.lookup(j, PDFNumber).asNumber()), bb = (form.dict.lookupMaybe(N('BBox'), PDFArray)?.asArray() || []).map(x => x.asNumber()), mt = (form.dict.lookupMaybe(N('Matrix'), PDFArray)?.asArray() || [1, 0, 0, 1, 0, 0].map(PDFNumber.of)).map(x => x.asNumber());
              if (bb.length === 4) {
                const xs = [[bb[0], bb[1]], [bb[2], bb[1]], [bb[0], bb[3]], [bb[2], bb[3]]].map(([x, y]) => [mt[0] * x + mt[2] * y + mt[4], mt[1] * x + mt[3] * y + mt[5]]);
                const bx0 = Math.min(...xs.map(p => p[0])), bx1 = Math.max(...xs.map(p => p[0])), by0 = Math.min(...xs.map(p => p[1])), by1 = Math.max(...xs.map(p => p[1]));
                const sx = (Math.max(r[0], r[2]) - Math.min(r[0], r[2])) / ((bx1 - bx0) || 1), sy = (Math.max(r[1], r[3]) - Math.min(r[1], r[3])) / ((by1 - by0) || 1);
                const tx = Math.min(r[0], r[2]) - bx0 * sx, ty = Math.min(r[1], r[3]) - by0 * sy, nm = 'PlumeFlat' + (k++);
                let res = page.node.lookupMaybe(N('Resources'), PDFDict); if (!res) { res = ctx.obj({}); page.node.set(N('Resources'), res); }
                let xo = res.lookupMaybe(N('XObject'), PDFDict); if (!xo) { xo = ctx.obj({}); res.set(N('XObject'), xo); }
                xo.set(N(nm), nrm);
                page.pushOperators(L().pushGraphicsState(), L().concatTransformationMatrix(sx, 0, 0, sy, tx, ty), L().PDFOperator.of('Do', [N(nm)]), L().popGraphicsState());
              }
            }
            an.remove(i);
          }
          if (!an.size()) page.node.delete(N('Annots'));
        }
        return { map: [...Array(doc.getPageCount()).keys()] };
      });
      P.select([], true); ok('Annotations mises à plat.');
    } catch (e) { P.busy(false); fail(e, 'Mise à plat impossible'); }
  }
  /** Retire des flux de contenu les passages marqués d'un calque éteint (/OC … BDC … EMC). Renvoie le nombre de passages supprimés. */
  function stripHiddenLayers(doc) {
    const { PDFName, PDFDict, PDFArray, PDFRef, PDFRawStream, decodePDFRawStream } = L(), ctx = doc.context, N = PDFName.of;
    const ocp = doc.catalog.lookupMaybe(N('OCProperties'), PDFDict); if (!ocp) return 0;
    const d = ocp.lookupMaybe(N('D'), PDFDict), off = new Set();
    const offArr = d && d.lookupMaybe(N('OFF'), PDFArray);
    if (offArr) for (let i = 0; i < offArr.size(); i++) { const r = offArr.get(i); if (r instanceof PDFRef) off.add(r.tag); }
    if (d && d.lookup(N('BaseState'))?.toString() === '/OFF') { const all = ocp.lookupMaybe(N('OCGs'), PDFArray), on = d.lookupMaybe(N('ON'), PDFArray), onS = new Set(); if (on) for (let i = 0; i < on.size(); i++) onS.add(on.get(i).tag); if (all) for (let i = 0; i < all.size(); i++) { const r = all.get(i); if (r instanceof PDFRef && !onS.has(r.tag)) off.add(r.tag); } }
    if (!off.size) return 0;
    const hiddenRef = v => {
      if (v instanceof PDFRef && off.has(v.tag)) return true;
      const o = ctx.lookupMaybe(v, PDFDict); if (!o || o.lookup(N('Type'))?.toString() !== '/OCMD') return false;
      const g = o.lookup(N('OCGs')); const list = g instanceof PDFArray ? g.asArray() : [g];
      return list.length > 0 && list.every(x => x instanceof PDFRef && off.has(x.tag));   // règle AnyOn (par défaut)
    };
    const latin = b => { let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return t; };
    const bytesOf = t => Uint8Array.from(t, ch => ch.charCodeAt(0) & 255);
    let removed = 0;
    // découpe en jetons (chaînes, noms, tableaux, dictionnaires, images en ligne) ; supprime /OC /nom BDC … EMC si le calque est éteint
    function filter(src, props) {
      const n = src.length, ws = ch => ' \t\r\n\f\0'.includes(ch), delim = ch => '()<>[]{}/%'.includes(ch);
      let i = 0, ops = [], cut = [], skip = null, depth = 0;
      while (i < n) {
        const ch = src[i];
        if (ws(ch)) { i++; continue; }
        if (ch === '%') { while (i < n && src[i] !== '\n' && src[i] !== '\r') i++; continue; }
        const st = i;
        if (ch === '(') { let lv = 0; for (; i < n; i++) { if (src[i] === '\\') { i++; continue; } if (src[i] === '(') lv++; else if (src[i] === ')' && --lv === 0) { i++; break; } } ops.push({ st, v: null }); continue; }
        if (ch === '<' && src[i + 1] === '<') { i += 2; ops.push({ st, v: '<<' }); continue; }
        if (ch === '>' && src[i + 1] === '>') { i += 2; ops.push({ st, v: '>>' }); continue; }
        if (ch === '<') { i = src.indexOf('>', i) + 1 || n; ops.push({ st, v: null }); continue; }
        if (ch === '[' || ch === ']' || ch === '{' || ch === '}') { i++; ops.push({ st, v: ch }); continue; }
        if (ch === '/') { i++; while (i < n && !ws(src[i]) && !delim(src[i])) i++; ops.push({ st, v: src.slice(st, i) }); continue; }
        while (i < n && !ws(src[i]) && !delim(src[i])) i++;
        if (i === st) { i++; continue; }
        const w = src.slice(st, i);
        if (/^[-+.\d]/.test(w) || w === 'true' || w === 'false' || w === 'null') { ops.push({ st, v: w }); continue; }
        // opérateur
        if (w === 'ID') { const m = /\sEI(?=[\s]|$)/g; m.lastIndex = i; const r = m.exec(src); i = r ? r.index + 3 : n; ops = []; continue; }
        if (skip) {
          if (w === 'BDC' || w === 'BMC') depth++;
          else if (w === 'EMC' && --depth === 0) { cut.push([skip, i]); skip = null; removed++; }
        } else if (w === 'BDC' && ops.length >= 2 && ops[ops.length - 2].v === '/OC') {
          const nm = ops[ops.length - 1].v, ref = nm && nm[0] === '/' && props ? props.get(N(nm.slice(1))) : null;
          if (ref && hiddenRef(ref)) { skip = ops[ops.length - 2].st; depth = 1; }
        }
        ops = [];
      }
      if (skip) cut.push([skip, n]);
      if (!cut.length) return null;
      let out = '', at = 0; for (const [a, b] of cut) { out += src.slice(at, a) + ' '; at = b; } return out + src.slice(at);
    }
    const seen = new Set();
    function forms(res) {   // formulaires XObject utilisés par la page (et leurs propres ressources)
      const xo = res && res.lookupMaybe(N('XObject'), PDFDict); if (!xo) return;
      for (const [, v] of xo.entries()) {
        if (!(v instanceof PDFRef) || seen.has(v.tag)) continue; seen.add(v.tag);
        const s = ctx.lookup(v); if (!(s instanceof PDFRawStream) || s.dict.lookup(N('Subtype'))?.toString() !== '/Form') continue;
        const r2 = s.dict.lookupMaybe(N('Resources'), PDFDict);
        let txt; try { txt = latin(decodePDFRawStream(s).decode()); } catch (e) { continue; }
        const f = filter(txt, r2 && r2.lookupMaybe(N('Properties'), PDFDict));
        if (f != null) { const nd = s.dict.clone(ctx); nd.delete(N('Filter')); nd.delete(N('DecodeParms')); nd.delete(N('Length')); ctx.assign(v, ctx.flateStream(bytesOf(f), Object.fromEntries(nd.entries().map(([k, x]) => [k.asString().slice(1), x])))); }
        forms(r2);
      }
    }
    for (const page of doc.getPages()) {
      const node = page.node, res = node.Resources ? node.Resources() : node.lookupMaybe(N('Resources'), PDFDict), props = res && res.lookupMaybe(N('Properties'), PDFDict);
      const cs = node.get(N('Contents')), list = cs instanceof PDFArray ? cs.asArray() : cs ? [cs] : [];
      let txt = '';
      try { for (const r of list) { const s = ctx.lookup(r); if (s instanceof PDFRawStream) txt += latin(decodePDFRawStream(s).decode()) + '\n'; else if (s && s.getContents) txt += latin(s.getContents()) + '\n'; } } catch (e) { console.warn(e); continue; }
      const f = filter(txt, props);
      if (f != null) node.set(N('Contents'), ctx.register(ctx.flateStream(bytesOf(f))));
      forms(res);
      // annotations rattachées à un calque éteint
      const an = node.lookupMaybe(N('Annots'), PDFArray);
      if (an) for (let i = an.size() - 1; i >= 0; i--) { const a = ctx.lookupMaybe(an.get(i), PDFDict), oc = a && a.get(N('OC')); if (oc && hiddenRef(oc)) { an.remove(i); removed++; } }
    }
    doc.catalog.delete(N('OCProperties'));
    return removed;
  }
  P.stripHiddenLayers = doc => stripHiddenLayers(doc);
  /** Retire les actions JavaScript / lancement d'application des annotations, champs et pages */
  function stripActions(doc) {
    const { PDFName, PDFDict, PDFArray } = L(), ctx = doc.context, N = PDFName.of;
    const bad = a => { const d = ctx.lookupMaybe(a, PDFDict); return d && /^\/(JavaScript|Launch|ImportData|SubmitForm|RichMediaExecute)$/.test(d.lookup(N('S'))?.toString() || ''); };
    const clean = d => { if (!d) return; d.delete(N('AA')); if (d.get(N('A')) && bad(d.get(N('A')))) d.delete(N('A')); };
    for (const pg of doc.getPages()) { const an = pg.node.lookupMaybe(N('Annots'), PDFArray); if (an) for (let i = 0; i < an.size(); i++) clean(ctx.lookupMaybe(an.get(i), PDFDict)); }
    const form = doc.catalog.lookupMaybe(N('AcroForm'), PDFDict), walk = arr => { if (arr) for (let i = 0; i < arr.size(); i++) { const f = ctx.lookupMaybe(arr.get(i), PDFDict); clean(f); walk(f && f.lookupMaybe(N('Kids'), PDFArray)); } };
    if (form) walk(form.lookupMaybe(N('Fields'), PDFArray));
  }
  async function cmdSanitize() {
    const c = { meta: chk('Métadonnées (titre, auteur, dates, XMP, miniatures, données d’édition)'), comm: chk('Commentaires et notes (annotations de relecture)'), att: chk('Pièces jointes'), js: chk('JavaScript et actions automatiques'), layers: chk('Calques masqués (contenu invisible à l’écran)'), form: chk('Valeurs saisies dans les formulaires', false), book: chk('Signets (table des matières)', false) };
    if (!(await ask('Assainir le document', el('div', {}, [note('Supprime définitivement du fichier les informations <b>cachées</b> avant partage :'), ...Object.values(c).map(x => x.row), note('Les <b>annotations de Plume</b> encore visibles ne sont pas concernées (retirez-les ou utilisez « Masquage définitif »). Le texte masqué par un rectangle n’est <b>pas</b> supprimé par cet outil.', true)]), 'Assainir', 560))) return;
    try {
      const rep = [];
      await P.exec('Assainir', async doc => {
        const { PDFName, PDFDict, PDFArray, PDFString } = L(), ctx = doc.context, N = PDFName.of;
        if (c.meta.i.checked) {
          doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator(''); doc.setProducer('');
          const inf = ctx.lookupMaybe(ctx.trailerInfo.Info, PDFDict); if (inf) for (const k of [...inf.keys()]) inf.delete(k);
          delete ctx.trailerInfo.Info;
          stripExtras(doc, { meta: true, thumbs: true }); rep.push('métadonnées');
        }
        if (c.comm.i.checked) { stripExtras(doc, { comments: true }); rep.push('commentaires'); }
        const nm = doc.catalog.lookupMaybe(N('Names'), PDFDict);
        if (c.att.i.checked) { if (nm) nm.delete(N('EmbeddedFiles')); for (const pg of doc.getPages()) { const an = pg.node.lookupMaybe(N('Annots'), PDFArray); if (an) for (let i = an.size() - 1; i >= 0; i--) { const d = ctx.lookupMaybe(an.get(i), PDFDict); if (d && d.lookup(N('Subtype'))?.toString() === '/FileAttachment') an.remove(i); } } doc.catalog.delete(N('AF')); rep.push('pièces jointes'); }
        if (c.js.i.checked) { if (nm) nm.delete(N('JavaScript')); doc.catalog.delete(N('OpenAction')); doc.catalog.delete(N('AA')); for (const pg of doc.getPages()) pg.node.delete(N('AA')); stripActions(doc); rep.push('JavaScript'); }
        if (c.layers.i.checked) { const n = stripHiddenLayers(doc); if (n) rep.push('calques masqués'); }
        if (c.form.i.checked) {
          // (pas de constructor.name : les noms de classes sont raccourcis dans pdf-lib minifié)
          try { const f = doc.getForm(); for (const fl of f.getFields()) { try { if (fl instanceof L().PDFTextField) fl.setText(''); else if (fl instanceof L().PDFCheckBox) fl.uncheck(); } catch (e) { console.warn(e); } if (fl instanceof L().PDFTextField) { fl.acroField.dict.delete(N('V')); for (const w of fl.acroField.getWidgets()) if (!fl.getText()) w.dict.delete(N('AP')); } } } catch (e) { console.warn(e); }
          rep.push('formulaires');
        }
        if (c.book.i.checked) { doc.catalog.delete(N('Outlines')); rep.push('signets'); }
        // les objets détachés (ancienne apparence, fichier joint, XMP…) resteraient dans le fichier : on les supprime
        if (P.collectGarbage) P.collectGarbage(doc);
      });
      ok('Document assaini : ' + (rep.join(', ') || 'rien à faire') + '.');
    } catch (e) { fail(e, 'Assainissement impossible'); }
  }
  function listAttachments(doc) {
    const { PDFName, PDFDict, PDFArray, PDFRawStream } = L(), ctx = doc.context, N = PDFName.of, out = [];
    const root = doc.catalog.lookupMaybe(N('Names'), PDFDict)?.lookupMaybe(N('EmbeddedFiles'), PDFDict); if (!root) return out;
    const walk = nd => {
      const names = nd.lookupMaybe(N('Names'), PDFArray);
      if (names) for (let i = 0; i + 1 < names.size(); i += 2) { const fs = ctx.lookupMaybe(names.get(i + 1), PDFDict); const ef = fs && fs.lookupMaybe(N('EF'), PDFDict); const f = ef && ctx.lookup(ef.get(N('F')) || ef.get(N('UF'))); const nmv = (fs.lookup(N('UF')) || fs.lookup(N('F')) || names.lookup(i)); if (f instanceof PDFRawStream) out.push({ name: nmv.decodeText ? nmv.decodeText() : String(nmv), stream: f, key: names.get(i) }); }
      const kids = nd.lookupMaybe(N('Kids'), PDFArray); if (kids) for (let i = 0; i < kids.size(); i++) { const k = ctx.lookupMaybe(kids.get(i), PDFDict); if (k) walk(k); }
    };
    walk(root); return out;
  }
  async function cmdAttach() {
    await P.ensureLibs();
    const box = el('div', { 'data-po': 'att-list' }), pick = el('input', { type: 'file', multiple: true, 'data-po': 'att-file' });
    const refresh = async () => {
      const d = await L().PDFDocument.load(S.bytes, { updateMetadata: false }), list = listAttachments(d); box.textContent = '';
      if (!list.length) box.append(note('Aucune pièce jointe.'));
      list.forEach((a, i) => box.append(el('div', { style: 'display:flex;gap:6px;align-items:center;padding:3px 0' }, [el('span', { style: 'flex:1;overflow:hidden;text-overflow:ellipsis' }, [`${a.name} (${ko(L().decodePDFRawStream(a.stream).decode().length)})`]),
        el('button', { class: 'btn', 'data-po': 'att-get', onclick: () => save(new Blob([L().decodePDFRawStream(a.stream).decode()]), a.name) }, ['Extraire']),
        el('button', { class: 'btn', 'data-po': 'att-del', onclick: async () => { await P.exec('Supprimer une pièce jointe', async doc => { const l2 = listAttachments(doc); removeAttachment(doc, l2[i]); }); await refresh(); } }, ['Supprimer'])])));
    };
    pick.onchange = async () => {
      const fs = [...pick.files]; pick.value = '';
      await P.exec('Ajouter une pièce jointe', async doc => { for (const f of fs) await doc.attach(new Uint8Array(await f.arrayBuffer()), f.name, { mimeType: f.type || 'application/octet-stream', creationDate: new Date(), modificationDate: new Date() }); });
      await refresh();
    };
    await refresh();
    await dialog({ title: 'Pièces jointes', width: 520, body: el('div', {}, [box, fld('Ajouter des fichiers', pick)]), buttons: [{ label: 'Fermer', primary: true }] });
  }
  function removeAttachment(doc, a) {
    const { PDFName, PDFDict, PDFArray } = L(), N = PDFName.of, ctx = doc.context;
    const root = doc.catalog.lookupMaybe(N('Names'), PDFDict).lookupMaybe(N('EmbeddedFiles'), PDFDict);
    const walk = nd => {
      const names = nd.lookupMaybe(N('Names'), PDFArray);
      if (names) for (let i = 0; i + 1 < names.size(); i += 2) if (names.get(i) === a.key || (names.lookup(i).toString() === a.key.toString())) { names.remove(i + 1); names.remove(i); return true; }
      const kids = nd.lookupMaybe(N('Kids'), PDFArray); if (kids) for (let i = 0; i < kids.size(); i++) { const k = ctx.lookupMaybe(kids.get(i), PDFDict); if (k && walk(k)) return true; }
    };
    walk(root);
  }

  /* =====================================================================
     Lecture : voix, modes d'affichage, impression, partage
     ===================================================================== */
  let speaking = false;
  async function cmdSpeak() {
    if (!('speechSynthesis' in window)) { P.toast('La lecture à voix haute n’est pas disponible sur cet appareil.', 4000); return; }
    if (speaking) { speechSynthesis.cancel(); speaking = false; P.hint(null); return; }
    const items = await P.getTextItems(S.cur), txt = items.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
    if (!txt) { P.toast('Cette page ne contient pas de texte (essayez d’abord l’OCR).', 5000); return; }
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'fr-FR';
    const v = speechSynthesis.getVoices().find(x => /^fr/i.test(x.lang)); if (v) u.voice = v;
    u.onend = u.onerror = () => { speaking = false; P.hint(null); };
    speaking = true; P.hint('Lecture de la page ' + (S.cur + 1) + ' en cours… <button class="pe-tb" onclick="PdfEd.run(\'po.speak\')">Arrêter</button>');
    window.__poSpoken = txt; speechSynthesis.speak(u);
  }
  const READ_CSS = { normal: '', dark: 'invert(.9) hue-rotate(180deg)', sepia: 'sepia(.55) saturate(.9) brightness(.96)' };
  let readMode = 'normal'; const rstyle = el('style', { id: 'poReadCss' }); document.head.append(rstyle);
  function setRead(m) { readMode = m; rstyle.textContent = m === 'normal' ? '' : `#pdfEd .pe-cv { filter: ${READ_CSS[m]}; } #pdfEd .pe-page { background: ${m === 'dark' ? '#222' : '#f4ecd8'}; }`; P.refreshRibbon && P.refreshRibbon(); }
  P.setReadMode = setRead; P.on('close', () => setRead('normal'));

  async function cmdPrint() {
    const n = S.pages.length, pages = pageInput(), per = sel([['1', '1 page par feuille'], ['2', '2 pages par feuille'], ['4', '4 pages par feuille'], ['6', '6 pages par feuille'], ['9', '9 pages par feuille']], '1'), side = sel([['all', 'Toutes les pages'], ['odd', 'Pages impaires seulement (recto-verso manuel, 1re passe)'], ['even', 'Pages paires, en ordre inverse (2e passe)']], 'all');
    let idx; if (!(await ask('Imprimer avec options', el('div', {}, [fld('Pages', pages), fld('Disposition', per), advanced('recto-verso', fld('Recto-verso', side, 'Pour le recto-verso automatique, choisissez-le dans la fenêtre d’impression du système.'))]), 'Imprimer', 520, () => { try { idx = parsePages(pages.value, n); } catch (e) { P.toast(esc(e.message), 4000); return false; } }))) return;
    try {
      P.busy(true, 'Préparation de l’impression…');
      const bytes = await P.buildBytes(); let sel2 = idx;
      if (side.value === 'odd') sel2 = idx.filter((_, k) => k % 2 === 0); else if (side.value === 'even') sel2 = idx.filter((_, k) => k % 2 === 1).reverse();
      if (!sel2.length) throw new Error('Aucune page à imprimer.');
      const per2 = +per.value, { PDFDocument } = L(), src = await PDFDocument.load(bytes), out = await PDFDocument.create(), cols = Math.ceil(Math.sqrt(per2)), rows = Math.ceil(per2 / cols);
      const emb = await out.embedPdf(src, sel2);
      for (let s = 0; s < emb.length; s += per2) {
        const first = emb[s], land = per2 > 1 && (per2 === 2 || per2 === 6) ? true : first.width > first.height && per2 === 1;
        const pw = per2 === 1 ? first.width : (land ? 841.89 : 595.28), ph = per2 === 1 ? first.height : (land ? 595.28 : 841.89), pg = out.addPage([pw, ph]);
        const c = land && per2 === 6 ? 3 : land && per2 === 2 ? 2 : cols, r = Math.ceil(per2 / c), cw = (pw - 20) / c, ch = (ph - 20) / r;
        for (let k = 0; k < per2 && s + k < emb.length; k++) { const e = emb[s + k], sc = per2 === 1 ? 1 : Math.min(cw / e.width, ch / e.height) * .96; pg.drawPage(e, { x: per2 === 1 ? 0 : 10 + (k % c) * cw + (cw - e.width * sc) / 2, y: per2 === 1 ? 0 : ph - 10 - (Math.floor(k / c) + 1) * ch + (ch - e.height * sc) / 2, xScale: sc, yScale: sc }); }
      }
      const ob = await out.save(), lib = await Formats.loadPdfJs(), pj = await lib.getDocument({ data: ob.slice(), isEvalSupported: false }).promise;
      document.querySelectorAll('#pdfPrint,#pdfPrintCss').forEach(n => n.remove());
      const box = el('div', { id: 'pdfPrint' }), css = el('style', { id: 'pdfPrintCss' }); let rules = ''; const sizes = new Map();
      for (let i = 1; i <= pj.numPages; i++) {
        const pg = await pj.getPage(i), v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 200 / 72 }), cv = document.createElement('canvas'); cv.width = Math.ceil(v.width); cv.height = Math.ceil(v.height);
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: v, background: '#fff' }).promise;
        const key = Math.round(v1.width) + 'x' + Math.round(v1.height); if (!sizes.has(key)) { sizes.set(key, 'pq' + sizes.size); rules += `@page ${sizes.get(key)} { size: ${(v1.width / 72).toFixed(3)}in ${(v1.height / 72).toFixed(3)}in; margin: 0; } `; }
        box.append(el('img', { src: cv.toDataURL('image/jpeg', .92), style: `page:${sizes.get(key)};width:${(v1.width / 72).toFixed(3)}in;height:${(v1.height / 72).toFixed(3)}in` }));
      }
      css.textContent = rules + '@media print { body > *:not(#pdfPrint):not(#pdfPrintCss) { display: none !important; } #pdfPrint { display: block !important; } #pdfPrint img { display: block; break-after: page; } }';
      document.head.append(css); document.body.append(box); pj.destroy(); P.busy(false); await sleep(80);
      const done = () => { box.remove(); css.remove(); window.removeEventListener('afterprint', done); }; window.addEventListener('afterprint', done);
      window.__poPrintPages = box.children.length; window.print(); setTimeout(() => { if (document.body.contains(box)) done(); }, 60000);
    } catch (e) { P.busy(false); fail(e, 'Impression impossible'); }
  }
  async function cmdShare() {
    try {
      P.busy(true, 'Préparation…'); const bytes = await P.buildBytes(), file = new File([bytes], S.name, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { P.busy(false); await navigator.share({ files: [file], title: S.name }); }
      else { save(file, S.name); P.toast('Le partage n’est pas disponible ici : le fichier a été téléchargé à la place.', 5000); }
    } catch (e) { if (e && e.name !== 'AbortError') fail(e, 'Partage impossible'); } finally { P.busy(false); }
  }
  async function cmdAccessibility() {
    try {
      if (S.bytes.byteLength > 128 * 1024 * 1024) throw new Error('PDF supérieur à 128 Mo.');
      P.busy(true, 'Précontrôle d’accessibilité…');
      if (!window.PdfAccessibility) await loadScript('js/pdf-accessibility.js');
      const report = await PdfAccessibility.inspect(S.bytes);
      P.busy(false);
      const title = inp('text', report.title); title.maxLength = 4096; title.id = 'pdfA11yTitle';
      const language = sel([['', 'Non renseignée'], ['fr-BE','Français (Belgique)'], ['fr-FR','Français (France)'],
        ['nl-BE','Nederlands (België)'], ['nl-NL','Nederlands (Nederland)'], ['de-DE','Deutsch'], ['en-GB','English'], ['other','Autre langue…']], report.language || '');
      language.id = 'pdfA11yLanguage';
      const custom = inp('text', report.language, 'ex. es-ES'); custom.maxLength = 63; custom.id = 'pdfA11yCustomLanguage';
      if (report.language && ![...language.options].some(o => o.value === report.language)) language.value = 'other';
      custom.hidden = language.value !== 'other'; language.addEventListener('change', () => { custom.hidden = language.value !== 'other'; });
      const label = (text, node) => el('label', {style:'display:block;margin:12px 0'}, [el('span', {style:'display:block;margin-bottom:4px'}, [text]), node]);
      const body = el('div', {}, [note(report.disclaimer), el('ul', {}, report.checks.map(c => el('li', {}, [
        (c.status === 'pass' ? 'Détecté : ' : c.status === 'warning' ? 'À vérifier : ' : 'Non évalué : ') + c.message
      ])))]);
      if (report.signed) {
        body.append(note('Document signé : les corrections sont désactivées pour préserver sa signature.'));
        await dialog({title:'Accessibilité du PDF', width:620, body, buttons:[{label:'Fermer', primary:true}]});
        return;
      }
      body.append(note('Ces corrections sont annulables. Le titre, la langue et les descriptions ne créent pas un balisage complet.'), label('Titre du document', title), label('Langue principale', language), label('Code de langue personnalisé', custom));
      custom.parentElement.hidden = custom.hidden;
      language.addEventListener('change', () => { custom.parentElement.hidden = custom.hidden; });
      const edits = new Map(), figures = report.figureDetails || [], area = el('div'), navigation = el('div');
      let offset = 0;
      const render = () => {
        area.replaceChildren(); navigation.replaceChildren();
        for (const figure of figures.slice(offset, offset + 10)) {
          const description = el('textarea', {rows:3, maxlength:4096, style:'width:100%;resize:vertical', 'data-figure-id':figure.id});
          description.value = edits.has(figure.id) ? edits.get(figure.id) : figure.alt;
          description.addEventListener('input', () => { if (description.value === figure.alt) edits.delete(figure.id); else edits.set(figure.id, description.value); });
          area.append(label('Image balisée ' + (figure.id + 1) + (figure.page ? ' · page ' + figure.page : ''), description));
          if (figure.actualText) area.append(el('details', {}, [el('summary', {}, ['Texte de remplacement existant']), el('p', {}, [figure.actualText.slice(0,4096)])]));
        }
        const move = (text, delta, disabled) => el('button', {type:'button', class:'btn', disabled, title:text, onclick:()=>{offset += delta; render();}}, [text]);
        if (figures.length > 10) navigation.append(move('Images précédentes', -10, offset === 0), move('Images suivantes', 10, offset + 10 >= figures.length));
      };
      if (report.partial) body.append(note('Structure partielle : les descriptions ne peuvent pas être modifiées.'));
      else if (figures.length) { render(); body.append(area, navigation); }
      else body.append(note('Aucune image balisée à décrire. Les images non balisées ne sont pas inventoriées.'));
      const apply = await ask('Accessibilité du PDF', body, 'Appliquer les corrections', 660);
      if (!apply) return;
      const patch = {};
      if (title.value !== report.title) patch.title = title.value;
      const lang = language.value === 'other' ? custom.value.trim() : language.value;
      if (lang && lang !== report.language) patch.language = lang;
      if (edits.size) patch.alternatives = [...edits].map(([id,alt]) => ({id,alt}));
      if (!Object.keys(patch).length) { ok('Aucune correction à appliquer.'); return; }
      await P.exec('Correction d’accessibilité', doc => { PdfAccessibility.mutate(doc, patch); });
      ok('Corrections appliquées. Enregistrez une copie du PDF ; Annuler reste disponible.');
    } catch (e) { fail(e, 'Correction d’accessibilité impossible'); }
    finally { P.busy(false); }
  }
  function certificateJob(action, args) {
    return new Promise((resolve, reject) => {
      let worker, timer, progressBox, done = false;
      const finish = (error, result) => {
        if (done) return; done = true;
        clearTimeout(timer); worker?.terminate(); progressBox?.close();
        if (error) reject(error); else resolve(result);
      };
      try {
        // Refuser avant structuredClone : ne pas dupliquer un gros PDF dans le worker.
        if (!args.data || args.data.byteLength > 32 * 1024 * 1024) throw new Error('PDF invalide ou supérieur à 32 Mo.');
        worker = new Worker('js/pdf-certificate-worker.js');
        progressBox = progress(action === 'sign' ? 'Signature locale de la copie…' : 'Vérification cryptographique…',
          () => finish(new DOMException('Opération annulée.', 'AbortError')));
        timer = setTimeout(() => finish(new Error('Le traitement du certificat a dépassé 45 secondes. Aucun fichier n’a été remplacé.')), 45000);
        worker.onmessage = ({ data }) => data.error ? finish(new Error(data.error)) : finish(null, data.result);
        worker.onerror = event => { event.preventDefault(); finish(new Error('Le moteur de certificat n’a pas pu être chargé. Réessayez après rechargement de Plume.')); };
        worker.postMessage({ action, args });
      } catch (error) { finish(error); }
    });
  }
  async function cmdSignInfo() {
    const mode = sel([['sign', 'Signer une copie'], ['verify', 'Vérifier le PDF ouvert']], 'sign');
    const file = inp('file'); file.accept = '.p12,.pfx';
    const password = inp('password'); password.autocomplete = 'off';
    const reason = inp('text', 'Document signé dans Plume');
    const body = el('div', {}, [note('Signature cryptographique locale RSA/SHA-256. La confiance de la chaîne et l’identité ne sont pas attestées par Plume. Aucune signature qualifiée ni horodatage qualifié. Toute modification ultérieure invalide la signature.'), fld('Action', mode), fld('Certificat avec clé privée (.p12 / .pfx)', file), fld('Mot de passe du certificat', password), fld('Motif', reason)]);
    try {
      if (!(await ask('Signature et certificat', body, 'Continuer', 560))) return;
      if (mode.value === 'verify') {
        const report = await certificateJob('verify', {data: S.bytes});
        const labels = { valid: 'intégrité vérifiée', invalid: 'signature invalide', unverified: 'vérification non prise en charge' };
        const lines = report.signatures.map((r, i) => esc('Signature ' + (i + 1) + ' : ' + labels[r.integrity] + '. ' + r.reason + (r.modifiedAfter ? ' Modifications ajoutées après signature.' : '')));
        await dialog({ title: 'Vérification cryptographique', width: 560, body: note((report.none ? 'Aucune signature détectée.' : lines.join('<br><br>')) + '<br><br>Confiance de chaîne inconnue. Signature qualifiée non attestée. Vérification du fichier ouvert avant les modifications en attente.'), buttons: [{ label: 'OK', primary: true }] });
        return;
      }
      if (!file.files[0]) throw new Error('Choisissez un certificat PKCS#12.');
      if (!(await certificateJob('verify', {data: S.bytes})).none) throw new Error('Ce document est déjà signé ; la signature incrémentale n’est pas prise en charge.');
      if (file.files[0].size > 4 * 1024 * 1024) throw new Error('Le certificat doit faire moins de 4 Mo.');
      P.busy(true, 'Signature locale de la copie…');
      let secret = password.value; password.value = '';
      let result;
      try { result = await certificateJob('sign', {data: await P.buildBytes(), pkcs12: new Uint8Array(await file.files[0].arrayBuffer()), password: secret, options: {reason: reason.value}}); }
      finally { secret = ''; }
      await downloadBlob(blobOf(result.bytes), base() + '-signe.pdf');
      ok('Copie signée téléchargée. Confiance de chaîne inconnue ; aucune qualification attestée.');
    } catch (e) { if (e.name === 'AbortError') ok('Opération annulée.'); else fail(e, 'Signature ou vérification impossible'); }
    finally { password.value = ''; file.value = ''; P.busy(false); }
  }

  /* =====================================================================
     Enregistrement des commandes
     ===================================================================== */
  const C = (id, label, ic, group, run, o = {}) => P.registerCommand({ id, label, icon: ic, tab: 'tools', group, run: () => !run ? null : Promise.resolve(run()).catch(e => fail(e, label)), enabled: ready, ...o });
  // V8-26 : contrôle de structure seulement dans l'application pour ordinateur ; composant détecté avant usage,
  // aucun nom d'outil ni message brut affiché (CDC-E02)
  const moteurStructure = () => window.plumeDesktop && window.plumeDesktop.qpdf;
  async function cmdQpdf() {
    const moteur = moteurStructure();
    if (!moteur || !await moteur.available()) {
      await dialog({ title: 'Vérifier la structure du PDF', width: 480, body: note('Le composant de vérification est indisponible. Sur Windows, sélectionnez « Vérification approfondie des PDF » dans l’installeur. Le runtime Microsoft Visual C++ 2015–2022 x64 doit aussi être installé. Les autres outils PDF fonctionnent normalement.'), buttons: [{ label: 'Fermer', primary: true }] });
      return;
    }
    P.busy(true, 'Vérification de la structure du PDF…');
    try {
      const resultat = await moteur.check(await P.buildBytes());
      const verdict = resultat.ok ? 'Aucune erreur trouvée : la structure du PDF est correcte.' : resultat.avertissements ? 'Le PDF s’ouvre, mais quelques avertissements ont été trouvés. Le détail technique est ci-dessous.' : 'Des erreurs ont été trouvées : ce PDF risque de ne pas s’ouvrir dans d’autres logiciels. Le détail technique est ci-dessous.';
      await dialog({ title: 'Vérifier la structure du PDF', width: 640, body: el('div', {}, [note(verdict, !resultat.ok), el('details', {}, [el('summary', {}, ['Détail technique']), el('pre', { style: 'white-space:pre-wrap;max-height:360px;overflow:auto' }, [resultat.rapport])])]), buttons: [{ label: 'Fermer', primary: true }] });
    } catch (e) { fail(e, 'Vérification impossible'); }
    finally { P.busy(false); }
  }
  async function cmdBates() {
    await loadScript('js/pdf-bates.js');
    const prefixe = inp('text', 'EXH-', 'ex. EXH-'); prefixe.maxLength = 32;
    const depart = inp('number', '1'); depart.min = 0;
    const chiffres = inp('number', '6'); chiffres.min = 1; chiffres.max = 12;
    const position = sel([['bas-droite', 'Bas, à droite'], ['bas-centre', 'Bas, au centre'], ['bas-gauche', 'Bas, à gauche'], ['haut-droite', 'Haut, à droite']], 'bas-droite');
    const pages = inp('text', '', 'toutes, ou 1-3, 5');
    const taille = inp('number', '10'); taille.min = 5; taille.max = 72;
    let opts;
    const body = el('div', {}, [
      fld('Préfixe', prefixe, 'Facultatif, 32 caractères maximum.'),
      fld('Premier numéro', depart),
      fld('Nombre de chiffres', chiffres),
      fld('Position', position),
      fld('Pages', pages, 'Vide : toutes les pages. Le numéro suit la position de la page.'),
      advanced('taille de police', fld('Taille (pt)', taille))]);
    if (!(await ask('Numérotation Bates', body, 'Numéroter', 520, () => {
      try {
        opts = { prefixe: prefixe.value, depart: Number(depart.value), chiffres: Number(chiffres.value), position: position.value, taille: Number(taille.value), pages: pages.value };
        window.PdfBates.options(opts);
      } catch (e) { P.toast(esc(e.message), 4000); return false; }
    }))) return;
    P.busy(true, 'Numérotation Bates…');
    try {
      const bytes = await window.PdfBates.stampBytes(await P.buildBytes(), opts, L());
      await downloadBlob(blobOf(bytes), base() + '-bates.pdf');
      ok('Copie numérotée téléchargée.');
    } catch (e) { fail(e, 'Numérotation impossible'); }
    finally { P.busy(false); }
  }

  async function cmdImpression() {
    try {
      if (S.bytes.byteLength > 128 * 1024 * 1024) throw new Error('PDF supérieur à 128 Mo.');
      P.busy(true, 'Contrôle d’impression…');
      if (!window.PdfImpression) await loadScript('js/pdf-impression.js');
      const lib = L();
      const doc = await lib.PDFDocument.load(await P.buildBytes(), { ignoreEncryption: true });
      const r = window.PdfImpression.analyser(doc, lib);
      P.busy(false);
      const liste = el('ul', {}, r.controles.map(c => el('li', {}, [
        (c.statut === 'ok' ? 'OK : ' : c.statut === 'alerte' ? 'À vérifier : ' : 'Problème : ') + c.nom + ' — ' + c.detail + (c.pages ? ' (p. ' + c.pages.join(', ') + ')' : '')
      ])));
      await dialog({ title: 'Contrôle d’impression', width: 560, body: el('div', {}, [
        el('p', { style: 'font-size:28px;font-weight:600' }, [r.score + ' / 100']),
        r.partiel ? note('Analyse partielle : résultat indicatif.', true) : '',
        note('Score indicatif, sans rendu ni RIP : il ne garantit pas le rendu à l’impression.'),
        liste]), buttons: [{ label: 'Fermer', primary: true }] });
    } catch (e) { fail(e, 'Contrôle d’impression impossible'); }
    finally { P.busy(false); }
  }

  async function cmdRemplacement() {
    await loadScript('js/pdf-remplacement.js');
    const terme = inp('text', '', 'Texte à remplacer');
    const nouveau = inp('text', '', 'Nouveau texte');
    const bilan = el('div', { style: 'margin-top:8px' });
    const compter = async () => {
      const pj = P.getPdfJsDoc(), pages = [];
      for (let i = 1; i <= pj.numPages; i++) pages.push((await pageLines(pj, i - 1)).map(l => l.text).join('\n'));
      const c = window.PdfRemplacement.compterOccurrences(pages, terme.value);
      bilan.textContent = `${c.total} occurrence(s) trouvée(s) dans le texte des pages. Le texte des pages n’est pas modifié : seules les zones de formulaire le sont.`;
    };
    const appliquer = async () => {
      const r = await window.PdfRemplacement.remplacerDansChamps(await P.buildBytes(), L(), terme.value, nouveau.value);
      if (!r.champs.length) { ok('Aucun champ de formulaire à modifier.'); return; }
      await downloadBlob(blobOf(r.bytes), base() + '-remplace.pdf');
      ok(`${r.champs.length} champ(s) modifié(s) dans une copie.`);
    };
    const body = el('div', {}, [
      fld('Texte à remplacer', terme),
      fld('Nouveau texte', nouveau),
      el('div', { style: 'display:flex;gap:8px' }, [el('button', { class: 'btn', onclick: () => compter().catch(e => fail(e, 'Comptage impossible')) }, ['Compter']), el('button', { class: 'btn', onclick: () => appliquer().catch(e => fail(e, 'Remplacement impossible')) }, ['Remplacer dans les champs'])]),
      bilan,
      note('Limite : le remplacement dans le texte des pages n’est pas disponible ; la copie ne contient que les champs de formulaire modifiés.', true)]);
    await dialog({ title: 'Remplacer le texte', width: 560, body, buttons: [{ label: 'Fermer', primary: true }] });
  }

  async function cmdRechercheDossier() {
    await loadScript('js/pdf-recherche-dossier.js');
    const fichiers = el('input', { type: 'file', accept: 'application/pdf', multiple: true });
    const terme = inp('text', '', 'Terme recherché');
    const casse = chk('Respecter la casse'), mot = chk('Mot entier');
    const sortie = el('div', { style: 'max-height:260px;overflow:auto;margin-top:8px' });
    const lancer = async () => {
      if (!fichiers.files.length || !terme.value) { P.toast('Choisissez des fichiers et un terme.', 3000); return; }
      const lib = await Formats.loadPdfJs(); sortie.textContent = '';
      const dossier = [...fichiers.files].map(f => ({ nom: f.name, pages: async () => {
        const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise;
        const out = []; for (let i = 0; i < doc.numPages; i++) out.push((await pageLines(doc, i)).map(l => l.text).join('\n'));
        return out;
      } }));
      const r = await window.PdfRechercheDossier.rechercherDansDossier(dossier, terme.value, { casse: casse.i.checked, motEntier: mot.i.checked });
      r.resultats.forEach(x => sortie.append(el('div', { style: 'padding:4px 0' }, [`${x.fichier} · p. ${x.page} (${x.occurrences}) : ${x.extrait}`])));
      r.signales.forEach(f => sortie.append(el('div', { style: 'color:#b45309;padding:4px 0' }, [`${f.fichier} : ${f.message}`])));
      P.toast(`${r.total} occurrence(s) dans ${fichiers.files.length} fichier(s).`, 3000);
    };
    const body = el('div', {}, [fld('Fichiers PDF', fichiers), fld('Terme', terme), el('div', {}, [casse.row, mot.row]), el('button', { class: 'btn', onclick: () => lancer().catch(e => fail(e, 'Recherche impossible')) }, ['Rechercher']), sortie]);
    await dialog({ title: 'Rechercher dans plusieurs PDF', width: 560, body, buttons: [{ label: 'Fermer', primary: true }] });
  }

  C('po.bates', 'Numérotation Bates', 'po-hash', 'Document', cmdBates, { short: 'Bates', order: 6 });
  C('po.impression', 'Contrôle d’impression', 'po-shield', 'Document', cmdImpression, { short: 'Impression', order: 7 });
  C('po.remplacement', 'Remplacer le texte', 'po-find', 'Document', cmdRemplacement, { short: 'Remplacer', order: 8 });
  C('po.recherche-dossier', 'Rechercher dans plusieurs PDF', 'po-find', 'Document', cmdRechercheDossier, { short: 'Recherche multiple', order: 9 });
  C('po.accessibility', 'Accessibilité du PDF', 'po-shield', 'Document', cmdAccessibility, { short: 'Accessibilité', order: 5 });
  C('po.qpdf', 'Vérifier la structure du PDF', 'po-shield', 'Document', cmdQpdf, { short: 'Vérifier PDF', order: 4, hidden: !moteurStructure() });
  C('po.ocr', 'OCR (texte invisible)', 'po-scan', 'Reconnaissance', cmdOcr, { short: 'OCR', order: 0 });
  C('po.explain', 'Explique-moi ce courrier', 'messages-square', 'Reconnaissance', () => Courrier.ouvrir(), { short: 'Expliquer', order: 2, enabled: () => S.open });
  C('po.penseBete', 'Pense-bête des démarches', 'calendar', 'Reconnaissance', () => PenseBete.ouvrir(), { short: 'Pense-bête', order: 3, enabled: () => S.open });
  C('po.speak', 'Lire à voix haute', 'volume-2', 'Reconnaissance', cmdSpeak, { short: 'Lire', order: 1, enabled: () => S.open, active: () => speaking });
  C('po.read', 'Mode lecture', 'sun', 'Affichage', null, { short: 'Lecture', order: 0, enabled: () => S.open, active: () => readMode !== 'normal', menu: () => [{ label: 'Normal', checked: readMode === 'normal', run: () => setRead('normal') }, { label: 'Sombre', icon: 'moon', checked: readMode === 'dark', run: () => setRead('dark') }, { label: 'Sépia', icon: 'sun', checked: readMode === 'sepia', run: () => setRead('sepia') }] });
  C('po.protect', 'Protéger par mot de passe', 'lock', 'Protection', cmdProtect, { short: 'Protéger', order: 0 });
  C('po.unprotect', 'Retirer la protection', 'po-unlock', 'Protection', cmdUnprotect, { short: 'Retirer', order: 1, enabled: () => S.open });
  C('po.sanitize', 'Assainir (informations masquées)', 'po-broom', 'Protection', cmdSanitize, { short: 'Assainir', order: 2 });
  C('po.sign', 'Signature numérique', 'po-shield', 'Protection', cmdSignInfo, { short: 'Certificat', order: 3, enabled: () => S.open });
  C('po.compress', 'Compresser / optimiser', 'po-compress', 'Optimiser', cmdCompress, { short: 'Compresser', order: 0 });
  C('po.meta', 'Métadonnées', 'po-tag', 'Optimiser', cmdMeta, { order: 1 });
  C('po.props', 'Propriétés du document', 'info', 'Optimiser', cmdProps, { short: 'Propriétés', order: 2, enabled: () => S.open });
  C('po.pdfa', 'PDF/A-1b (basique)', 'po-shield', 'Optimiser', cmdPdfA, { short: 'PDF/A', order: 3 });
  C('po.export', 'Exporter', 'file-down', 'Exporter', null, { order: 0, enabled: () => S.open, menu: () => [
    { label: 'Images PNG / JPEG…', icon: 'image', run: exportImages }, { label: 'Texte brut (.txt)…', icon: 'file-text', run: () => extractText('txt') },
    { label: 'Word (document modifiable)…', icon: 'pe-word', run: () => P.toWord() }, { label: 'HTML…', run: () => extractText('html') }, { label: 'Markdown…', run: () => extractText('md') }, '-',
    { label: 'Extraire les images intégrées…', icon: 'po-zip', run: extractImages }] });
  C('po.img2pdf', 'Images vers PDF', 'image', 'Exporter', cmdImg2Pdf, { short: 'Images → PDF', order: 1 });
  C('po.attach', 'Pièces jointes', 'po-clip', 'Document', cmdAttach, { short: 'Pièces jointes', order: 0 });
  C('po.flatten', 'Mettre à plat les annotations', 'po-layers', 'Document', cmdFlatten, { short: 'Mettre à plat', order: 1 });
  C('po.compare', 'Comparer deux PDF', 'po-diff', 'Document', cmdCompare, { short: 'Comparer', order: 2 });
  C('po.print', 'Imprimer avec options', 'printer', 'Diffusion', cmdPrint, { short: 'Imprimer…', order: 0 });
  C('po.transfer', 'Échanger entre deux appareils', 'po-share', 'Diffusion', () => TransfertLauncher.ouvrir(), {short:'Échanger', order:2});
  C('po.share', 'Partager', 'po-share', 'Diffusion', cmdShare, { order: 1 });

  P.outils = { encryptPdf, decryptPdf, parsePages };
})();
