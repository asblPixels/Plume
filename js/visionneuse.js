/* =====================================================================
   Plume — visionneuse universelle (feuille de route V10-05)
   Images (jpg, png, webp, gif, bmp, tiff), e-mails (.eml, .msg d'Outlook)
   et archives .zip, avec conversion en PDF. Tout est lu sur l'appareil.
   Sécurité : le HTML d'un e-mail est assaini puis affiché dans un cadre
   isolé (sandbox sans scripts, CSP sans aucune ressource distante) ;
   l'extraction d'une archive est limitée en nombre et en taille.
   ===================================================================== */
(function (root) {
  'use strict';
  const IMG = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff' };
  const EXT = [...Object.keys(IMG), 'eml', 'msg', 'zip'];
  /** Limites de protection (archives piégées, images démesurées) */
  const LIMITES = { entree: 50 * 1024 * 1024, entrees: 5000, pixels: 60e6, profondeur: 20 };
  const extDe = nom => (String(nom).split('.').pop() || '').toLowerCase();
  /** 'image' | 'eml' | 'msg' | 'zip' | null */
  const genre = nom => { const e = extDe(nom); return IMG[e] ? 'image' : ['eml', 'msg', 'zip'].includes(e) ? e : null; };
  const Legacy = () => (typeof LegacyDoc !== 'undefined' ? LegacyDoc : root.LegacyDoc) || (typeof require === 'function' ? require('./legacy.js') : null);
  const Zip = () => (typeof JSZip !== 'undefined' ? JSZip : root.JSZip) || (typeof require === 'function' ? require('../vendor/jszip.min.js') : null);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const taille = n => n == null ? '' : n < 1024 ? n + ' o' : n < 1048576 ? Math.round(n / 1024) + ' Ko' : (n / 1048576).toFixed(1).replace('.', ',') + ' Mo';

  /* ---------- Texte et jeux de caractères ---------- */
  function decoder(octets, charset) {
    const cs = String(charset || 'utf-8').trim().toLowerCase().replace(/^["']|["']$/g, '');
    try { return new TextDecoder(cs === 'us-ascii' || cs === 'ascii' ? 'windows-1252' : cs).decode(octets); } catch (e) { return new TextDecoder('utf-8').decode(octets); }
  }
  /** UTF-8 si valide, sinon Windows-1252 */
  function utf8OuAnsi(octets) { try { return new TextDecoder('utf-8', { fatal: true }).decode(octets); } catch (e) { return new TextDecoder('windows-1252').decode(octets); } }
  const binVersOctets = s => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 255; return o; };
  function octetsVersBin(o) { let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode.apply(null, o.subarray(i, i + 32768)); return s; }
  function base64(s) {
    const t = String(s).replace(/[^A-Za-z0-9+/]/g, '');
    const bin = atob(t.slice(0, t.length - (t.length % 4 === 1 ? 1 : 0)) + '==='.slice((t.length + 3) % 4));
    return binVersOctets(bin);
  }
  function quotedPrintable(s) {
    return binVersOctets(String(s).replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16))));
  }
  /** Mots encodés des en-têtes (RFC 2047) : =?utf-8?Q?...?= et =?iso-8859-1?B?...?= */
  function motsEncodes(s) {
    const brut = /[\x80-\xff]/.test(s) ? utf8OuAnsi(binVersOctets(s)) : String(s);
    return brut.replace(/(=\?[^?\s]+\?[bq]\?[^?\s]*\?=)\s+(?==\?)/gi, '$1').replace(/=\?([^?\s]+)\?([bq])\?([^?\s]*)\?=/gi, (m, cs, enc, txt) => {
      try { return decoder(/b/i.test(enc) ? base64(txt) : binVersOctets(txt.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16)))), cs.split('*')[0]); } catch (e) { return m; }
    });
  }

  /* ---------- E-mail .eml (MIME, RFC 5322 / 2045) ---------- */
  function enTetes(txt) {
    const out = {};
    for (const l of txt.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
      const i = l.indexOf(':');
      if (i > 0) { const k = l.slice(0, i).trim().toLowerCase(); if (!(k in out)) out[k] = l.slice(i + 1).trim(); }
    }
    return out;
  }
  /** « text/plain; charset="utf-8"; name*=utf-8''r%C3%A9sum%C3%A9.pdf » → { val, params } */
  function valeur(h) {
    const parts = [], re = /((?:[^;"]|"(?:[^"\\]|\\.)*")+)/g;
    let m; while ((m = re.exec(String(h || '')))) parts.push(m[1].trim());
    const params = {}, suites = {};
    for (const p of parts.slice(1)) {
      const i = p.indexOf('='); if (i < 0) continue;
      const k = p.slice(0, i).trim().toLowerCase(); let v = p.slice(i + 1).trim();
      if (v.startsWith('"')) v = v.replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
      const m = /^([^*]+)(?:\*(\d+))?(\*)?$/.exec(k); if (!m) continue;
      if (m[2] === undefined && !m[3]) { params[m[1]] = motsEncodes(v); continue; }
      // RFC 2231 : name*=utf-8''r%C3%A9sum%C3%A9.pdf, éventuellement en morceaux name*0*, name*1*…
      const s = suites[m[1]] || (suites[m[1]] = { cs: '', p: [] });
      if (m[3]) {
        if (!m[2] || m[2] === '0') { const r = /^([^']*)'[^']*'(.*)$/.exec(v); if (r) { s.cs = r[1]; v = r[2]; } }
        v = v.replace(/%([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16)));
      }
      s.p[+(m[2] || 0)] = v;
    }
    for (const [k, s] of Object.entries(suites)) params[k] = decoder(binVersOctets(s.p.join('')), s.cs || 'utf-8');
    return { val: (parts[0] || '').toLowerCase(), params };
  }
  function lireEml(octets) {
    const r = { sujet: '', de: '', a: '', cc: '', date: null, texte: '', html: '', pieces: [] };
    const bin = octetsVersBin(octets instanceof Uint8Array ? octets : new Uint8Array(octets));
    const partie = (bin, prof, racine) => {
      const m = /\r?\n\r?\n/.exec(bin);
      const h = enTetes(m ? bin.slice(0, m.index) : bin), corps = m ? bin.slice(m.index + m[0].length) : '';
      if (racine) {
        r.sujet = motsEncodes(h.subject || ''); r.de = motsEncodes(h.from || ''); r.a = motsEncodes(h.to || ''); r.cc = motsEncodes(h.cc || '');
        const d = h.date ? new Date(h.date) : null; r.date = d && !isNaN(d) ? d : null;
      }
      const ct = valeur(h['content-type'] || 'text/plain'), disp = valeur(h['content-disposition'] || '');
      const type = ct.val || 'text/plain';
      if (type.startsWith('multipart/') && ct.params.boundary && prof < LIMITES.profondeur) {
        const delim = '--' + ct.params.boundary;
        let pos = corps.startsWith(delim) ? 0 : corps.indexOf('\n' + delim);
        if (pos > 0) pos++;
        while (pos >= 0 && !corps.startsWith(delim + '--', pos)) {
          const debut = corps.indexOf('\n', pos);
          if (debut < 0) break;
          const suiv = corps.indexOf('\n' + delim, debut + 1);
          let seg = corps.slice(debut + 1, suiv < 0 ? corps.length : suiv);
          if (seg.endsWith('\r')) seg = seg.slice(0, -1);
          partie(seg, prof + 1, false);
          pos = suiv < 0 ? -1 : suiv + 1;
        }
        return;
      }
      const cte = String(h['content-transfer-encoding'] || '').trim().toLowerCase();
      const donnees = cte === 'base64' ? base64(corps) : cte === 'quoted-printable' ? quotedPrintable(corps) : binVersOctets(corps);
      const nom = disp.params.filename || ct.params.name || '';
      const piece = disp.val === 'attachment' || !!nom || !/^text\/(plain|html)$/.test(type);
      if (!piece && type === 'text/plain' && !r.texte) r.texte = decoder(donnees, ct.params.charset);
      else if (!piece && type === 'text/html' && !r.html) r.html = decoder(donnees, ct.params.charset);
      else if (!piece) r.texte += '\n' + decoder(donnees, ct.params.charset);
      else r.pieces.push({ nom: nom || (type === 'message/rfc822' ? 'message joint.eml' : 'pièce jointe' + (r.pieces.length + 1)), type, octets: donnees, cid: String(h['content-id'] || '').replace(/^<|>$/g, ''), enLigne: disp.val === 'inline' });
    };
    partie(bin, 0, true);
    return r;
  }

  /* ---------- E-mail Outlook .msg (conteneur OLE/CFB lu par legacy.js) ---------- */
  const estOle = b => b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0;
  function lireMsg(octets) {
    const b = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    if (!estOle(b)) throw Object.assign(new Error('MSG'), { userMessage: 'Ce fichier .msg n’est pas un e-mail Outlook lisible.' });
    const f = Legacy().readCfb(b, null, true);
    const chaine = (pre, id) => {
      const u = f[pre + '__substg1.0_' + id + '001F'];
      if (u) return new TextDecoder('utf-16le').decode(u).replace(/\0+$/, '');
      const a = f[pre + '__substg1.0_' + id + '001E'];
      return a ? decoder(a, 'windows-1252').replace(/\0+$/, '') : '';
    };
    const r = { sujet: chaine('', '0037'), de: '', a: chaine('', '0E04'), cc: chaine('', '0E03'), date: null, texte: chaine('', '1000'), html: '', pieces: [] };
    const nom = chaine('', '0C1A'), adr = chaine('', '5D01') || chaine('', '0C1F') || chaine('', '0065');
    r.de = nom && adr && nom !== adr ? `${nom} <${adr}>` : nom || adr;
    const hb = f['__substg1.0_10130102'];
    if (hb) { const tete = new TextDecoder('latin1').decode(hb.subarray(0, 2000)); const cs = /charset=["']?([\w-]+)/i.exec(tete); r.html = cs ? decoder(hb, cs[1]) : utf8OuAnsi(hb); }
    else r.html = chaine('', '1013');
    // date : propriétés de taille fixe (en-tête de 32 octets, puis entrées de 16 octets)
    const p = f['__properties_version1.0'];
    if (p) {
      const dv = new DataView(p.buffer, p.byteOffset, p.byteLength);
      for (const tag of [0x0E060040, 0x00390040]) {
        for (let o = 32; o + 16 <= p.length; o += 16) if (dv.getUint32(o, true) === tag) {
          const ms = (dv.getUint32(o + 12, true) * 4294967296 + dv.getUint32(o + 8, true)) / 10000 - 11644473600000;
          if (ms > 0) { r.date = new Date(ms); break; }
        }
        if (r.date) break;
      }
    }
    const stockages = [...new Set(Object.keys(f).map(k => (/^(__attach_version1\.0_#[0-9A-Fa-f]{8})\//.exec(k) || [])[1]).filter(Boolean))].sort();
    for (const s of stockages) {
      const pre = s + '/', donnees = f[pre + '__substg1.0_37010102'];
      const n = chaine(pre, '3707') || chaine(pre, '3704') || 'pièce jointe' + (r.pieces.length + 1);
      r.pieces.push({ nom: n, type: chaine(pre, '370E') || '', octets: donnees || null, cid: chaine(pre, '3712'), enLigne: false });
    }
    return r;
  }

  /* ---------- TIFF (non compressé, PackBits, LZW ; 8 bits ; gris, RVB, palette) ---------- */
  function lzw(src, attendu) {
    const out = new Uint8Array(attendu); let op = 0, bit = 0;
    const total = src.length * 8;
    const lire = n => { if (bit + n > total) return 257; let v = 0; for (let i = 0; i < n; i++, bit++) v = (v << 1) | ((src[bit >> 3] >> (7 - (bit & 7))) & 1); return v; };
    let dico, larg, ancien = -1;
    const raz = () => { dico = []; for (let i = 0; i < 256; i++) dico.push([i]); dico.push(null, null); larg = 9; ancien = -1; };
    const ecrire = e => { for (let i = 0; i < e.length && op < attendu; i++) out[op++] = e[i]; };
    raz();
    while (op < attendu) {
      const c = lire(larg);
      if (c === 257) break;
      if (c === 256) { raz(); continue; }
      let e;
      if (c < dico.length && dico[c]) e = dico[c];
      else if (c === dico.length && ancien >= 0) e = dico[ancien].concat(dico[ancien][0]);
      else break;
      ecrire(e);
      if (ancien >= 0 && dico.length < 4096) dico.push(dico[ancien].concat(e[0]));
      ancien = c;
      if (dico.length + 1 >= (1 << larg) && larg < 12) larg++;
    }
    return out;
  }
  function packbits(src, attendu) {
    const out = new Uint8Array(attendu); let i = 0, o = 0;
    while (i < src.length && o < attendu) {
      const n = (src[i++] << 24) >> 24;
      if (n >= 0) { for (let k = 0; k <= n && o < attendu; k++) out[o++] = src[i++]; }
      else if (n !== -128) { const v = src[i++]; for (let k = 0; k < 1 - n && o < attendu; k++) out[o++] = v; }
    }
    return out;
  }
  /** → { largeur, hauteur, rgba: Uint8ClampedArray } */
  function lireTiff(octets) {
    const b = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const le = b[0] === 0x49 && b[1] === 0x49;
    if (!(le || (b[0] === 0x4D && b[1] === 0x4D)) || dv.getUint16(2, le) !== 42) throw new Error('Ce fichier n’est pas une image TIFF.');
    const ifd = dv.getUint32(4, le), n = dv.getUint16(ifd, le), t = {};
    const TAILLE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8 };
    for (let i = 0; i < n; i++) {
      const o = ifd + 2 + i * 12, tag = dv.getUint16(o, le), typ = dv.getUint16(o + 2, le), cnt = dv.getUint32(o + 4, le);
      const tz = TAILLE[typ] || 1, at = tz * cnt <= 4 ? o + 8 : dv.getUint32(o + 8, le), v = [];
      for (let k = 0; k < Math.min(cnt, 1 << 20); k++) v.push(typ === 3 ? dv.getUint16(at + k * 2, le) : typ === 4 ? dv.getUint32(at + k * 4, le) : b[at + k]);
      t[tag] = v;
    }
    const L = t[256][0], H = t[257][0], bps = (t[258] || [1])[0], spp = (t[277] || [1])[0], comp = (t[259] || [1])[0], photo = (t[262] || [1])[0];
    const pred = (t[317] || [1])[0], rps = (t[278] || [H])[0], offs = t[273] || [], lens = t[279] || [];
    if (L * H > LIMITES.pixels) throw new Error('Image trop grande.');
    if (![1, 5, 32773].includes(comp)) throw Object.assign(new Error('TIFF'), { userMessage: 'Cette image TIFF utilise une compression que Plume ne lit pas encore (fax, JPEG). Ouvrez-la avec un autre logiciel puis enregistrez-la en PNG.' });
    if (bps !== 8 && !(bps === 1 && spp === 1)) throw Object.assign(new Error('TIFF'), { userMessage: 'Profondeur de couleur TIFF non prise en charge.' });
    if ((t[284] || [1])[0] !== 1 && spp > 1) throw Object.assign(new Error('TIFF'), { userMessage: 'Disposition des couleurs TIFF non prise en charge.' });
    const ligne = Math.ceil(L * spp * bps / 8), brut = new Uint8Array(ligne * H);
    for (let s = 0; s < offs.length; s++) {
      const lignes = Math.min(rps, H - s * rps); if (lignes <= 0) break;
      const src = b.subarray(offs[s], offs[s] + (lens[s] || 0)), att = lignes * ligne;
      const d = comp === 5 ? lzw(src, att) : comp === 32773 ? packbits(src, att) : src.subarray(0, att);
      brut.set(d.subarray(0, Math.min(att, brut.length - s * rps * ligne)), s * rps * ligne);
    }
    if (pred === 2 && bps === 8) for (let y = 0; y < H; y++) for (let x = spp; x < L * spp; x++) brut[y * ligne + x] = (brut[y * ligne + x] + brut[y * ligne + x - spp]) & 255;
    const rgba = new Uint8ClampedArray(L * H * 4), pal = t[320];
    for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
      const o = (y * L + x) * 4;
      if (bps === 1) { const bitv = (brut[y * ligne + (x >> 3)] >> (7 - (x & 7))) & 1; const v = (photo === 0 ? !bitv : bitv) ? 255 : 0; rgba[o] = rgba[o + 1] = rgba[o + 2] = v; rgba[o + 3] = 255; continue; }
      const p = y * ligne + x * spp;
      if (photo === 3 && pal) { const i = brut[p], m = 1 << bps; rgba[o] = pal[i] >> 8; rgba[o + 1] = pal[m + i] >> 8; rgba[o + 2] = pal[2 * m + i] >> 8; rgba[o + 3] = 255; }
      else if (photo === 2 && spp >= 3) { rgba[o] = brut[p]; rgba[o + 1] = brut[p + 1]; rgba[o + 2] = brut[p + 2]; rgba[o + 3] = spp >= 4 ? brut[p + 3] : 255; }
      else { const v = photo === 0 ? 255 - brut[p] : brut[p]; rgba[o] = rgba[o + 1] = rgba[o + 2] = v; rgba[o + 3] = spp >= 2 ? brut[p + 1] : 255; }
    }
    return { largeur: L, hauteur: H, rgba };
  }

  /* ---------- Archives .zip (protection contre les archives piégées) ---------- */
  async function listerZip(octets) {
    const z = await Zip().loadAsync(octets);   // lit seulement le répertoire central, rien n'est décompressé
    const f = Object.values(z.files);
    if (f.length > LIMITES.entrees) throw Object.assign(new Error('ZIP'), { userMessage: `Cette archive contient plus de ${LIMITES.entrees} éléments : Plume ne l’ouvre pas, par prudence.` });
    return f.filter(x => !x.dir).map(x => ({ nom: x.name, taille: x._data && x._data.uncompressedSize, fichier: x }));
  }
  /** Décompresse une entrée en s'arrêtant dès que la limite est dépassée (la taille annoncée peut mentir) */
  function extraire(entree, max = LIMITES.entree) {
    if (entree.taille > max) return Promise.reject(Object.assign(new Error('TROP_GROS'), { userMessage: `Ce fichier ferait ${taille(entree.taille)} une fois décompressé : c’est trop pour l’ouvrir sans risque (limite ${taille(max)}).` }));
    return new Promise((res, rej) => {
      const parts = []; let n = 0, fini = false;
      const h = entree.fichier.internalStream('uint8array');
      h.on('data', c => {
        if (fini) return;
        n += c.length;
        if (n > max) { fini = true; h.pause(); rej(Object.assign(new Error('TROP_GROS'), { userMessage: `Ce fichier dépasse ${taille(max)} une fois décompressé : Plume arrête l’extraction par prudence (archive piégée possible).` })); }
        else parts.push(c);
      }).on('error', e => { if (!fini) { fini = true; rej(e); } }).on('end', () => {
        if (fini) return; fini = true;
        const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } res(out);
      }).resume();
    });
  }

  /* ---------- HTML d'e-mail : assainissement ---------- */
  const CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";
  /** Retire scripts, cadres, formulaires, gestionnaires d'événements et toute ressource distante ;
      les images jointes (cid:) deviennent des data: URL. Renvoie { html, bloquees }. */
  function assainir(html, pieces = []) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    let bloquees = 0;
    const cid = {};
    for (const p of pieces) if (p.cid && p.octets && /^image\//.test(p.type) && p.octets.length < 5e6) cid[p.cid.toLowerCase()] = 'data:' + p.type.split(';')[0] + ';base64,' + btoa(octetsVersBin(p.octets));
    for (const n of doc.querySelectorAll('script, iframe, frame, frameset, object, embed, applet, base, meta, link, form, portal, noscript, audio, video, source, track, template')) n.remove();
    const local = v => /^data:image\//i.test(v.trim());
    const urlCss = css => css.replace(/@import[^;]*;?/gi, () => { bloquees++; return ''; }).replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (m, q, u) => (local(u) ? m : (bloquees++, 'none')));
    for (const s of doc.querySelectorAll('style')) s.textContent = urlCss(s.textContent);
    for (const e of doc.querySelectorAll('*')) {
      for (const a of Array.from(e.attributes)) {
        const n = a.name.toLowerCase(), v = a.value;
        if (n.startsWith('on') || ['formaction', 'srcdoc', 'ping', 'action', 'http-equiv'].includes(n)) e.removeAttribute(a.name);
        else if (['src', 'background', 'poster', 'lowsrc', 'dynsrc', 'data'].includes(n) || n === 'xlink:href' && e.closest('svg')) {
          const c = /^cid:(.*)$/i.exec(v.trim());
          if (c && cid[c[1].toLowerCase()]) e.setAttribute(a.name, cid[c[1].toLowerCase()]);
          else if (!local(v)) { e.removeAttribute(a.name); bloquees++; }
        } else if (n === 'srcset') { e.removeAttribute(a.name); bloquees++; }
        else if (n === 'href') { if (!/^(https?:|mailto:|tel:|#)/i.test(v.trim())) e.removeAttribute(a.name); }
        else if (n === 'style') e.setAttribute('style', urlCss(v));
      }
    }
    return { html: doc.body ? doc.body.innerHTML : '', tete: [...doc.querySelectorAll('style')].map(s => s.outerHTML).join(''), bloquees };
  }
  /** Document complet du cadre isolé */
  const srcdoc = a => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="no-referrer">${a.tete}<style>body{font:14px/1.5 system-ui,sans-serif;margin:12px;color:#222;background:#fff;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${a.html}</body></html>`;

  /* ---------- Conversion en PDF (pdf-lib, déjà embarqué) ---------- */
  async function pdfLib() {
    if (typeof PDFLib === 'undefined' && typeof require === 'function') return require('../vendor/pdf-lib.min.js');
    return PDFLib;
  }
  async function imageVersPdf(png, largeur, hauteur, jpeg) {
    const { PDFDocument } = await pdfLib();
    const doc = await PDFDocument.create();
    const img = jpeg ? await doc.embedJpg(jpeg) : await doc.embedPng(png);
    const paysage = largeur > hauteur, W = paysage ? 842 : 595, H = paysage ? 595 : 842, m = 28;
    const k = Math.min((W - 2 * m) / largeur, (H - 2 * m) / hauteur, 1);
    doc.addPage([W, H]).drawImage(img, { x: (W - largeur * k) / 2, y: (H - hauteur * k) / 2, width: largeur * k, height: hauteur * k });
    return doc.save();
  }
  function texteDuHtml(html) {
    const d = new DOMParser().parseFromString(String(html || ''), 'text/html');
    for (const n of d.querySelectorAll('script,style,head')) n.remove();
    for (const n of d.querySelectorAll('br')) n.replaceWith('\n');
    for (const n of d.querySelectorAll('p,div,tr,li,h1,h2,h3,h4,h5,h6,table,blockquote')) n.append('\n');
    return (d.body ? d.body.textContent : '').replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const dateFr = d => d ? d.toLocaleString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  async function mailVersPdf(m) {
    const { PDFDocument, StandardFonts, rgb } = await pdfLib();
    const doc = await PDFDocument.create();
    const f = await doc.embedFont(StandardFonts.Helvetica), g = await doc.embedFont(StandardFonts.HelveticaBold);
    const ok = new Map();
    const propre = (s, font) => [...String(s).replace(/\t/g, '    ').replace(/[​﻿\r]/g, '')].map(c => {
      const k = c + (font === g ? 'g' : 'f');
      if (!ok.has(k)) { try { font.encodeText(c); ok.set(k, true); } catch (e) { ok.set(k, false); } }
      return ok.get(k) ? c : '?';
    }).join('');
    doc.setTitle(m.sujet || 'E-mail'); doc.setProducer('Plume');
    const W = 595, H = 842, M = 50, T = 10.5, LH = 14.5;
    let page = doc.addPage([W, H]), y = H - M;
    const ligne = (txt, font = f, taille = T, couleur = rgb(0.1, 0.1, 0.1)) => {
      const mots = propre(txt, font).split(/(\s+)/); let cur = '';
      const sortir = s => { if (y < M) { page = doc.addPage([W, H]); y = H - M; } page.drawText(s, { x: M, y, size: taille, font, color: couleur }); y -= taille * 1.4; };
      for (const mot of mots) {
        if (font.widthOfTextAtSize(cur + mot, taille) <= W - 2 * M) { cur += mot; continue; }
        if (cur.trim()) sortir(cur.trimEnd());
        cur = mot.trimStart();
        while (font.widthOfTextAtSize(cur, taille) > W - 2 * M) { let n = cur.length; while (n > 1 && font.widthOfTextAtSize(cur.slice(0, n), taille) > W - 2 * M) n--; sortir(cur.slice(0, n)); cur = cur.slice(n); }
      }
      sortir(cur.trimEnd());
    };
    ligne(m.sujet || '(sans objet)', g, 15);
    y -= 4;
    for (const [k, v] of [['De', m.de], ['À', m.a], ['Cc', m.cc], ['Date', dateFr(m.date)]]) if (v) ligne(k + ' : ' + v, f, 9.5, rgb(0.3, 0.3, 0.3));
    if (m.pieces.length) ligne('Pièces jointes : ' + m.pieces.map(p => p.nom).join(', '), f, 9.5, rgb(0.3, 0.3, 0.3));
    y -= 8;
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.5, color: rgb(0.7, 0.7, 0.7) });
    y -= 6;
    const corps = m.texte && m.texte.trim() ? m.texte : texteDuHtml(m.html);
    for (const l of corps.replace(/\r\n?/g, '\n').split('\n')) { if (!l.trim()) { y -= LH * 0.6; continue; } ligne(l); }
    return doc.save();
  }

  /* ---------- Interface ---------- */
  const piles = [];   // fenêtres ouvertes (une archive peut ouvrir un e-mail qui ouvre une image…)
  const fermerTout = () => { for (const f of piles.splice(0).reverse()) f(); };
  const nomPdf = nom => String(nom).replace(/\.[^.]+$/, '') + '.pdf';
  const enregistrer = (octets, nom, type) => root.downloadBlob(new Blob([octets], { type: type || 'application/octet-stream' }), nom);
  /** Ouvre un fichier contenu (pièce jointe, élément d'archive) : visionneuse, Plume, ou rien (seulement « Enregistrer ») */
  const ouvrable = nom => !!genre(nom) || (typeof Formats !== 'undefined' && Formats.ALL_EXT.includes(extDe(nom)));
  function ouvrirContenu(nom, octets) {
    const f = new File([octets], nom.split('/').pop());
    if (genre(nom)) return ouvrir(f);
    fermerTout();
    return App.openFile(f);
  }
  function ligneFichier(nom, tailleOctets, obtenir, cls) {
    const E = root.el;
    const agir = async (fn) => { try { fn(await obtenir()); } catch (e) { root.dialog({ title: 'Impossible d’ouvrir ce fichier', body: E('p', { style: 'line-height:1.55' }, [e.userMessage || e.message || String(e)]) }); } };
    return E('li', { class: cls }, [root.icon('file'), E('span', { class: 'vw-nom' }, [E('b', {}, [nom]), E('small', {}, [taille(tailleOctets)])]),
      ouvrable(nom) ? E('button', { type: 'button', class: 'btn vw-ouvrir', 'data-nom': nom, onclick: () => agir(o => ouvrirContenu(nom, o)) }, ['Ouvrir']) : null,
      E('button', { type: 'button', class: 'btn vw-enregistrer', 'data-nom': nom, onclick: () => agir(o => enregistrer(o, nom.split('/').pop())) }, ['Enregistrer'])]);
  }

  async function vueImage(file, octets) {
    const E = root.el, ext = extDe(file.name);
    let url, L, H, png = null;
    if (ext === 'tif' || ext === 'tiff') {
      const t = lireTiff(octets); L = t.largeur; H = t.hauteur;
      const c = document.createElement('canvas'); c.width = L; c.height = H;
      c.getContext('2d').putImageData(new ImageData(t.rgba, L, H), 0, 0);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      png = new Uint8Array(await blob.arrayBuffer()); url = URL.createObjectURL(blob);
    } else url = URL.createObjectURL(new Blob([octets], { type: IMG[ext] }));
    const img = E('img', { class: 'vw-img', src: url, alt: file.name });
    try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw Object.assign(new Error('IMG'), { userMessage: 'Cette image est endommagée ou dans un format que ce navigateur ne sait pas afficher.' }); }
    L = L || img.naturalWidth; H = H || img.naturalHeight;
    const versPdf = async () => {
      if (ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') return imageVersPdf(null, L, H, octets);
      if (ext === 'png' && !png) { try { return await imageVersPdf(octets, L, H); } catch (e) { /* PNG particulier : repasse par le canevas */ } }
      if (!png) { const c = document.createElement('canvas'); c.width = L; c.height = H; c.getContext('2d').drawImage(img, 0, 0); png = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); }
      return imageVersPdf(png, L, H);
    };
    return { corps: E('div', { class: 'vw-image' }, [img]), info: `Image ${ext.toUpperCase()}, ${L} × ${H} pixels`, versPdf, fin: () => URL.revokeObjectURL(url) };
  }

  function vueMail(m, file) {
    const E = root.el;
    const tete = E('dl', { class: 'vw-entetes' });
    for (const [k, v] of [['De', m.de], ['À', m.a], ['Cc', m.cc], ['Date', dateFr(m.date)], ['Objet', m.sujet || '(sans objet)']]) if (v) tete.append(E('dt', {}, [k]), E('dd', {}, [v]));
    let corps, note = null;
    if (m.html && m.html.trim()) {
      const a = assainir(m.html, m.pieces);
      corps = E('iframe', { class: 'vw-corps', sandbox: '', referrerpolicy: 'no-referrer', title: 'Contenu de l’e-mail', srcdoc: srcdoc(a) });
      if (a.bloquees) note = E('p', { class: 'pb-note vw-bloque', role: 'note' }, [root.icon('lock'), ` ${a.bloquees} image${a.bloquees > 1 ? 's' : ''} ou ressource${a.bloquees > 1 ? 's' : ''} sur Internet non chargée${a.bloquees > 1 ? 's' : ''} : l’expéditeur ne saura pas que vous avez ouvert ce message.`]);
    } else corps = E('pre', { class: 'vw-texte' }, [m.texte || '(message vide)']);
    const pj = m.pieces.filter(p => p.octets && !(p.enLigne && p.cid && /^image\//.test(p.type)));
    const liste = pj.length ? [E('h3', {}, [`Pièces jointes (${pj.length})`]), E('ul', { class: 'vw-liste' }, pj.map(p => ligneFichier(p.nom, p.octets.length, async () => p.octets, 'vw-pj')))] : [];
    const versDoc = () => {
      const h = [`<h1>${esc(m.sujet || '(sans objet)')}</h1>`, '<p>' + [['De', m.de], ['À', m.a], ['Cc', m.cc], ['Date', dateFr(m.date)]].filter(x => x[1]).map(([k, v]) => `<b>${k} :</b> ${esc(v)}`).join('<br>') + '</p>'];
      if (pj.length) h.push(`<p><b>Pièces jointes :</b> ${pj.map(p => esc(p.nom)).join(', ')}</p>`);
      h.push('<hr>');
      if (m.html && m.html.trim()) h.push(root.stripActive(assainir(m.html, m.pieces).html));
      else h.push(...String(m.texte || '').split(/\r?\n/).map(l => `<p>${esc(l) || '<br>'}</p>`));
      return h.join('');
    };
    return { corps: E('div', { class: 'vw-mail' }, [tete, note, corps, ...liste]), info: `E-mail (.${extDe(file.name)})${pj.length ? ', ' + pj.length + ' pièce' + (pj.length > 1 ? 's' : '') + ' jointe' + (pj.length > 1 ? 's' : '') : ''}`,
      versPdf: () => mailVersPdf(m), versDoc: () => ({ name: m.sujet || file.name.replace(/\.[^.]+$/, ''), html: versDoc() }) };
  }

  async function vueZip(file, octets) {
    const E = root.el, l = await listerZip(octets);
    return { corps: E('div', { class: 'vw-zip' }, [
      l.length ? E('ul', { class: 'vw-liste' }, l.map(x => ligneFichier(x.nom, x.taille, () => extraire(x), 'vw-entree'))) : E('p', { class: 'pb-note' }, ['Cette archive est vide.']),
      E('p', { class: 'pb-note', role: 'note' }, [`Plume n’extrait que le fichier que vous ouvrez, jusqu’à ${taille(LIMITES.entree)}, pour se protéger des archives piégées. Rien n’est envoyé.`])]),
    info: `Archive .zip, ${l.length} fichier${l.length > 1 ? 's' : ''}` };
  }

  /** Affiche un fichier ; renvoie true (la fenêtre reste ouverte sans bloquer Plume) */
  async function ouvrir(file) {
    const E = root.el, g = genre(file.name);
    try {
      const octets = new Uint8Array(await file.arrayBuffer());
      const v = g === 'image' ? await vueImage(file, octets) : g === 'zip' ? await vueZip(file, octets) : vueMail(g === 'msg' ? lireMsg(octets) : lireEml(octets), file);
      let fermer = () => {};
      const actions = E('div', { class: 'vw-actions' }, [E('span', { class: 'vw-info' }, [v.info]),
        v.versPdf ? E('button', { type: 'button', class: 'btn primary vw-pdf', onclick: async ev => {
          const b = ev.currentTarget; b.disabled = true;
          try { enregistrer(await v.versPdf(), nomPdf(file.name), 'application/pdf'); root.toast(`<b>${esc(nomPdf(file.name))}</b> créé.`); }
          catch (e) { console.error(e); root.toast('La conversion en PDF a échoué.'); } finally { b.disabled = false; }
        } }, [root.icon('file-down'), 'Convertir en PDF']) : null,
        v.versDoc ? E('button', { type: 'button', class: 'btn vw-doc', onclick: async () => { const d = v.versDoc(); fermerTout(); if (typeof Backstage !== 'undefined') Backstage.close(); await App.newDoc(d); } }, [root.icon('file-text'), 'Ouvrir comme document']) : null]);
      root.dialog({ title: file.name, width: 900, body: E('div', { class: 'visionneuse vw-' + g }, [actions, v.corps]),
        onOpen: b => { fermer = () => { const x = b.closest('.dlg') && b.closest('.dlg').querySelector('.dlg-h button'); if (x) x.click(); }; piles.push(fermer); },
        buttons: [{ label: 'Fermer', value: true }] }).then(() => { const i = piles.indexOf(fermer); if (i >= 0) piles.splice(i, 1); if (v.fin) v.fin(); });
      return true;
    } catch (e) {
      console.error(e);
      root.dialog({ title: 'Impossible d’afficher le fichier', body: E('div', {}, [E('p', { style: 'line-height:1.55' }, [E('b', {}, [file.name])]), E('p', { style: 'line-height:1.55;color:var(--ui-fg-2)' }, [e.userMessage || 'Le fichier est endommagé ou dans une variante que Plume ne lit pas.'])]) });
      return false;
    }
  }

  const api = { EXT, IMG, LIMITES, genre, lireEml, lireMsg, lireTiff, listerZip, extraire, assainir, srcdoc, motsEncodes, valeur, mailVersPdf, imageVersPdf, ouvrir };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Visionneuse = api;
})(typeof window !== 'undefined' ? window : globalThis);
