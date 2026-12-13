/* =====================================================================
   Plume — lecture native des anciens formats de traitement de texte
   Sans logiciel à installer : Plume lit lui-même ces fichiers.
   - OpenOffice 1.x (.sxw, .stw) : converti en OpenDocument puis ouvert avec la mise en forme ;
   - AbiWord (.abw, .zabw), Word 2003 XML (.xml), livre numérique (.epub) : texte, titres, gras/italique, tableaux ;
   - Word 6 / Word 95 (.doc), Write (.wri), WordPerfect (.wpd), Palm (.pdb), Hangul (.hwp), Pages (.pages) : texte et paragraphes ;
   - autres (Works, Lotus Word Pro, MacWrite, ClarisWorks, StarWriter, T602, Uniform Office…) : récupération du texte.
   Chaque lecture renvoie { html, rendu } ; rendu = 'complet' | 'texte'.
   ===================================================================== */
'use strict';

(function (root) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const zipLib = () => root.JSZip || (typeof JSZip !== 'undefined' ? JSZip : null);
  const parseXml = s => new root.DOMParser().parseFromString(s, 'application/xml');
  const cp1252 = b => new TextDecoder('windows-1252').decode(b);
  const paras = (txt, sep = /\r\n|\r|\n/) => txt.split(sep).map(l => l.replace(/[\u0000-\u0008\u000B\u000E-\u001F]/g, '').trimEnd())
    .map(l => `<p>${esc(l).replace(/\t/g, '<span class="pl-tab">\t</span>') || '<br>'}</p>`).join('');
  const isZip = b => b[0] === 0x50 && b[1] === 0x4B;
  const isOle = b => b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0;
  async function inflate(data, kind) {
    const ds = new DecompressionStream(kind);
    const out = new Response(new Blob([data]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  }

  /* ---------- Récupération générique du texte (dernier recours, jamais d'erreur muette) ---------- */
  const lisible = s => { const l = (s.match(/[\p{L}\p{N} ,.;:'’!?()«»"-]/gu) || []).length; return s.length >= 6 && l / s.length > 0.85 && /\p{L}{3}/u.test(s) && / /.test(s.trim()); };
  function textesDe(b) {
    // suites de caractères 8 bits (windows-1252) et UTF-16 ; on garde la variante la plus fournie
    const runs8 = [], runs16 = [];
    let cur = '';
    for (let i = 0; i < b.length; i++) {
      const c = b[i];
      if (c === 9 || c >= 0x20 && c !== 0x7F && c !== 0x81 && c !== 0x8D && c !== 0x8F && c !== 0x90 && c !== 0x9D) cur += cp1252(b.subarray(i, i + 1));
      else { if (c === 13 || c === 10) cur += '\n'; else { runs8.push(cur); cur = ''; } }
    }
    runs8.push(cur); cur = '';
    for (let i = 0; i + 1 < b.length; i += 2) {
      const c = u16(b, i);
      if (c === 9 || c >= 0x20 && c < 0xD800 && c !== 0x7F || c >= 0xE000 && c < 0xFFFE) cur += String.fromCharCode(c);
      else { if (c === 13 || c === 10) cur += '\n'; else { runs16.push(cur); cur = ''; } }
    }
    runs16.push(cur);
    const garde = runs => runs.flatMap(r => r.split('\n')).map(s => s.trim()).filter(lisible);
    const a = garde(runs8), w = garde(runs16);
    const taille = l => l.reduce((n, s) => n + s.length, 0);
    return taille(w) > taille(a) ? w : a;
  }
  async function texteGenerique(buf) {
    const b = new Uint8Array(buf);
    let lignes = [];
    if (isZip(b) && zipLib()) {
      const z = await zipLib().loadAsync(buf);
      for (const f of Object.values(z.files)) {
        if (f.dir || !/\.(xml|html?|xhtml|txt)$/i.test(f.name) || /(^|\/)(styles|settings|meta|manifest)\.xml$/i.test(f.name)) continue;
        const t = (await f.async('string')).replace(/<\/(p|h\d|div|li|tr|para|text:p)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&amp;/g, '&');
        lignes.push(...t.split('\n').map(s => s.trim()).filter(Boolean));
      }
    } else if (isOle(b) && root.LegacyDoc) {
      const files = root.LegacyDoc.readCfb(buf);
      for (const [n, d] of Object.entries(files)) if (!/^\u0005|^\u0001|Thumbnail|Ole|CompObj|ObjInfo/i.test(n)) lignes.push(...textesDe(d));
    } else lignes = textesDe(b);
    // doublons consécutifs (copies internes du même texte)
    lignes = lignes.filter((l, i) => l !== lignes[i - 1]);
    if (!lignes.length) throw Object.assign(new Error('VIDE'), { userMessage: 'Plume n’a trouvé aucun texte lisible dans ce fichier.' });
    return { html: lignes.map(l => `<p>${esc(l)}</p>`).join(''), rendu: 'texte' };
  }

  /* ---------- OpenOffice 1.x (.sxw, .stw) → OpenDocument ---------- */
  const NS = { office: 'office', style: 'style', text: 'text', table: 'table', drawing: 'drawing', datastyle: 'datastyle', meta: 'meta', chart: 'chart', dr3d: 'dr3d', form: 'form', script: 'script', number: 'datastyle' };
  async function sxwVersOdt(buf) {
    const Z = zipLib(), z = await Z.loadAsync(buf), out = new Z();
    const conv = s => s
      .replace(/http:\/\/openoffice\.org\/2000\/(\w+)/g, (m, k) => `urn:oasis:names:tc:opendocument:xmlns:${NS[k] || k}:1.0`)
      .replace(/http:\/\/www\.w3\.org\/1999\/XSL\/Format/g, 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0')
      .replace(/http:\/\/www\.w3\.org\/2000\/svg/g, 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0')
      .replace(/<(\/?)text:(?:ordered|unordered)-list\b/g, '<$1text:list')
      .replace(/<office:body([^>]*)>/, '<office:body$1><office:text>').replace(/<\/office:body>/, '</office:text></office:body>');
    for (const f of Object.values(z.files)) {
      if (f.dir) continue;
      if (/^(content|styles|meta)\.xml$/.test(f.name)) out.file(f.name, conv(await f.async('string')));
      else if (f.name !== 'mimetype') out.file(f.name, await f.async('uint8array'));
    }
    out.file('mimetype', 'application/vnd.oasis.opendocument.text');
    return out.generateAsync({ type: 'arraybuffer' });
  }

  /* ---------- AbiWord (.abw, .zabw) ---------- */
  function abiword(xml) {
    const d = parseXml(xml);
    const fmt = (props, inner) => {
      const p = props || '';
      if (/font-weight:\s*bold/.test(p)) inner = `<b>${inner}</b>`;
      if (/font-style:\s*italic/.test(p)) inner = `<i>${inner}</i>`;
      if (/text-decoration:[^;]*underline/.test(p)) inner = `<u>${inner}</u>`;
      if (/text-decoration:[^;]*line-through/.test(p)) inner = `<s>${inner}</s>`;
      return inner;
    };
    const inline = n => [...n.childNodes].map(c => c.nodeType === 3 ? esc(c.nodeValue) : c.localName === 'c' ? fmt(c.getAttribute('props'), inline(c)) : c.localName === 'br' ? '<br>' : c.localName === 'a' ? `<a href="${esc(c.getAttribute('xlink:href') || c.getAttribute('href') || '')}">${inline(c)}</a>` : c.localName === 'tab' ? '<span class="pl-tab">\t</span>' : inline(c)).join('');
    const para = p => { const st = p.getAttribute('style') || '', h = /Heading (\d)/.exec(st); const t = fmt(p.getAttribute('props'), inline(p)) || '<br>'; return h ? `<h${Math.min(6, +h[1])}>${t}</h${Math.min(6, +h[1])}>` : `<p>${t}</p>`; };
    const bloc = n => [...n.children].map(c => {
      if (c.localName === 'p') return para(c);
      if (c.localName === 'table') {
        const rows = new Map();
        for (const cell of [...c.children].filter(x => x.localName === 'cell')) { const top = +(/top-attach:\s*(\d+)/.exec(cell.getAttribute('props') || '') || [0, rows.size])[1]; if (!rows.has(top)) rows.set(top, []); rows.get(top).push(`<td>${bloc(cell) || '<p><br></p>'}</td>`); }
        return `<table data-borders="all"><tbody>${[...rows.keys()].sort((a, b) => a - b).map(k => `<tr>${rows.get(k).join('')}</tr>`).join('')}</tbody></table>`;
      }
      return c.localName === 'section' ? bloc(c) : '';
    }).join('');
    const sections = [...d.getElementsByTagName('section')].filter(s => !s.getAttribute('type') || s.getAttribute('type') === 'body' || !/header|footer/.test(s.getAttribute('type')));
    return sections.map(bloc).join('');
  }

  /* ---------- Word 2003 XML (WordprocessingML) ---------- */
  function word2003(xml) {
    const d = parseXml(xml);
    const kids = (n, name) => [...n.childNodes].filter(c => c.localName === name);
    const val = (n, name) => { const x = n && kids(n, name)[0]; return x ? (x.getAttribute('w:val') ?? '') : null; };
    const run = r => {
      let t = [...r.childNodes].map(c => c.localName === 't' ? esc(c.textContent) : c.localName === 'tab' ? '<span class="pl-tab">\t</span>' : c.localName === 'br' ? '<br>' : '').join('');
      const pr = kids(r, 'rPr')[0];
      if (pr) { const on = k => { const v = val(pr, k); return v !== null && v !== 'off' && v !== '0'; }; if (on('b')) t = `<b>${t}</b>`; if (on('i')) t = `<i>${t}</i>`; if (val(pr, 'u') && val(pr, 'u') !== 'none') t = `<u>${t}</u>`; if (on('strike')) t = `<s>${t}</s>`; }
      return t;
    };
    const inline = p => [...p.childNodes].map(c => c.localName === 'r' ? run(c) : c.localName === 'hlink' ? `<a href="${esc(c.getAttribute('w:dest') || '')}">${inline(c)}</a>` : ['fldSimple', 'smartTag', 'ins'].includes(c.localName) ? inline(c) : '').join('');
    const para = p => { const st = val(kids(p, 'pPr')[0], 'pStyle') || '', h = /^(?:Heading|Titre)\s*(\d)$/i.exec(st.replace(/\s/g, ' ')); const t = inline(p) || '<br>'; return h ? `<h${h[1]}>${t}</h${h[1]}>` : `<p>${t}</p>`; };
    const bloc = n => [...n.childNodes].map(c => c.localName === 'p' ? para(c) : c.localName === 'tbl' ? `<table data-borders="all"><tbody>${kids(c, 'tr').map(tr => `<tr>${kids(tr, 'tc').map(tc => `<td>${bloc(tc) || '<p><br></p>'}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ['sect', 'sub-section'].includes(c.localName) ? bloc(c) : '').join('');
    const body = d.getElementsByTagNameNS('*', 'body')[0];
    if (!body) throw Object.assign(new Error('XML'), { userMessage: 'Ce fichier XML n’est pas un document Word 2003.' });
    return bloc(body);
  }

  /* ---------- Livre numérique (.epub) ---------- */
  async function epub(buf) {
    const z = await zipLib().loadAsync(buf);
    const cont = parseXml(await z.file('META-INF/container.xml').async('string'));
    const opfPath = cont.getElementsByTagNameNS('*', 'rootfile')[0].getAttribute('full-path');
    const base = opfPath.includes('/') ? opfPath.replace(/[^/]+$/, '') : '';
    const opf = parseXml(await z.file(opfPath).async('string'));
    const items = new Map([...opf.getElementsByTagNameNS('*', 'item')].map(i => [i.getAttribute('id'), i.getAttribute('href')]));
    let html = '';
    for (const ref of opf.getElementsByTagNameNS('*', 'itemref')) {
      const href = items.get(ref.getAttribute('idref')); if (!href) continue;
      const f = z.file(decodeURIComponent(base + href.split('#')[0])); if (!f) continue;
      const m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(await f.async('string'));
      if (m) html += m[1].replace(/<(img|image|svg|script|style)\b[\s\S]*?(\/>|<\/\1>)/gi, '');
    }
    return html;
  }

  /* ---------- Word 6 / Word 95 : texte du flux WordDocument ---------- */
  function word95(buf) {
    const files = root.LegacyDoc.readCfb(buf);
    const w = files.WordDocument;
    if (!w) throw new Error('WordDocument absent');
    const fcMin = u32(w, 0x18), fcMac = u32(w, 0x1C);
    const txt = cp1252(w.subarray(fcMin, Math.min(fcMac, w.length)));
    return { html: paras(txt.replace(/\u0007/g, '\t').replace(/\f/g, '\r'), /\r/), rendu: 'texte' };
  }

  /* ---------- Windows Write (.wri) ---------- */
  function write(buf) {
    const b = new Uint8Array(buf);
    const fcMac = u32(b, 14);
    return { html: paras(cp1252(b.subarray(128, Math.min(fcMac, b.length))).replace(/\f/g, '\n')), rendu: 'texte' };
  }

  /* ---------- WordPerfect 5.x / 6+ (.wpd) ---------- */
  // jeu de caractères 1 (« multinational ») de WordPerfect : lettres accentuées à partir de l'index 23
  const WP_MULTI = 'ßĸ\u0000ÁáÂâÄäÀàÅåÆæÇçÉéÊêËëÈèÍíÎîÏïÌìÑñÓóÔôÖöÒòÚúÛûÜüÙùŸÿÃãĐđØøÕõÝýÐðÞþ';
  const WP_TYPO = { 4: { 0: '•', 2: '¶', 3: '§', 4: '¡', 5: '¿', 6: '«', 7: '»', 8: '£', 9: '¥', 11: '€', 18: '–', 19: '—', 20: '‹', 21: '›', 28: '‘', 29: '’', 30: '“', 31: '”', 32: '„', 33: '‚', 34: '…' } };
  const wpChar = (set, c) => set === 1 ? (c >= 23 && c - 23 < WP_MULTI.length ? WP_MULTI[c - 23] : '') : WP_TYPO[set] ? (WP_TYPO[set][c] || '') : '';
  function wordperfect(buf) {
    const b = new Uint8Array(buf);
    if (!(b[0] === 0xFF && b[1] === 0x57 && b[2] === 0x50 && b[3] === 0x43)) throw Object.assign(new Error('WPD'), { userMessage: 'Ce fichier n’est pas un document WordPerfect.' });
    const start = u32(b, 4), major = b[10];
    let out = '', i = start;
    if (major >= 2) {                       // WordPerfect 6 à X9
      while (i < b.length) {
        const c = b[i];
        if (c >= 0x20 && c <= 0x7E) { out += String.fromCharCode(c); i++; }
        else if (c === 0x80 || c === 0x81) { out += ' '; i++; }
        else if (c === 0x84 || c === 0x85) { out += '-'; i++; }
        else if (c >= 0xCC && c <= 0xCF || c === 0xC7 || c === 0x87 || c === 0x88 || c === 0x8C || c === 0x8D || c === 0x8E || c === 0x8F) { out += c === 0xCF || c === 0xCE ? ' ' : '\n'; i++; }
        else if (c >= 0xD0 && c <= 0xEF) {    // fonctions à longueur variable : [code][sous-code][longueur 16 bits]…
          const len = u16(b, i + 2);
          if (c === 0xE0 && b[i + 1] <= 0x0F) out += '\t';
          i += len > 3 ? len : 4;
        } else if (c >= 0xF0) {                // fonctions de longueur fixe
          if (c === 0xF0) { out += wpChar(b[i + 2], b[i + 1]); i += 4; }
          else { const L = [4, 5, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16][c - 0xF0]; let j = i + 1; while (j < b.length && j < i + 64 && b[j] !== c) j++; i = b[j] === c ? j + 1 : i + L; }
        } else i++;
      }
    } else {                                 // WordPerfect 5.x
      while (i < b.length) {
        const c = b[i];
        if (c >= 0x20 && c <= 0x7E) { out += String.fromCharCode(c); i++; }
        else if (c === 0x0A || c === 0x0C) { out += '\n'; i++; }
        else if (c === 0x0D) { out += ' '; i++; }
        else if (c >= 0x80 && c <= 0xBF) { i++; }
        else if (c === 0xC0) { out += wpChar(b[i + 2], b[i + 1]); i += 4; }
        else if (c >= 0xC1 && c <= 0xCF) { const L = [0, 9, 11, 3, 3, 5, 6, 7, 4, 4, 3, 3, 3, 3, 3, 3][c - 0xC0]; if (c === 0xC1) out += '\t'; i += L || 2; }
        else if (c >= 0xD0 && c <= 0xFF) { const len = u16(b, i + 2); i += 4 + len; }
        else i++;
      }
    }
    return { html: paras(out.replace(/\n{3,}/g, '\n\n')), rendu: 'texte' };
  }

  /* ---------- Palm (.pdb, PalmDOC) ---------- */
  function palm(buf) {
    const b = new Uint8Array(buf);
    const n = (b[76] << 8) | b[77];
    const off = k => ((b[78 + k * 8] << 24) | (b[79 + k * 8] << 16) | (b[80 + k * 8] << 8) | b[81 + k * 8]) >>> 0;
    const r0 = off(0), comp = (b[r0] << 8) | b[r0 + 1], nrec = (b[r0 + 8] << 8) | b[r0 + 9];
    const bytes = [];
    for (let k = 1; k <= Math.min(nrec, n - 1); k++) {
      const s = off(k), e = k + 1 < n ? off(k + 1) : b.length, rec = b.subarray(s, e);
      if (comp !== 2) { bytes.push(...rec); continue; }
      const o = [];
      for (let i = 0; i < rec.length;) {
        const c = rec[i++];
        if (c === 0 || c >= 9 && c <= 0x7F) o.push(c);
        else if (c <= 8) { for (let j = 0; j < c && i < rec.length; j++) o.push(rec[i++]); }
        else if (c <= 0xBF) { const v = ((c << 8) | rec[i++]) & 0x3FFF, dist = v >> 3, len = (v & 7) + 3; for (let j = 0; j < len; j++) o.push(o[o.length - dist]); }
        else o.push(0x20, c ^ 0x80);
      }
      bytes.push(...o);
    }
    return { html: paras(cp1252(new Uint8Array(bytes))), rendu: 'texte' };
  }

  /* ---------- Hangul (.hwp 5) ---------- */
  async function hangul(buf) {
    const files = root.LegacyDoc.readCfb(buf);
    const compressed = files.FileHeader ? (files.FileHeader[36] & 1) : 1;
    const sections = Object.keys(files).filter(n => /^Section\d+$/.test(n)).sort((a, b) => +a.slice(7) - +b.slice(7));
    let out = '';
    for (const s of sections) {
      const d = compressed ? await inflate(files[s], 'deflate-raw') : files[s];
      for (let i = 0; i + 4 <= d.length;) {
        const h = u32(d, i), tag = h & 0x3FF; let size = h >>> 20; i += 4;
        if (size === 0xFFF) { size = u32(d, i); i += 4; }
        if (tag === 67) {
          let p = '';
          for (let j = i; j + 1 < i + size;) {
            const c = u16(d, j);
            if (c < 32) { if (c === 9) p += '\t'; j += [0, 10, 13, 24, 30, 31].includes(c) ? 2 : 16; if (c === 10) p += '\n'; }
            else { p += String.fromCharCode(c); j += 2; }
          }
          out += p + '\n';
        }
        i += size;
      }
    }
    return { html: paras(out), rendu: 'texte' };
  }

  /* ---------- Apple Pages ---------- */
  function snappy(b) {
    let i = 0, len = 0, shift = 0;
    for (;;) { const c = b[i++]; len |= (c & 0x7F) << shift; shift += 7; if (!(c & 0x80)) break; }
    const o = new Uint8Array(len); let p = 0;
    while (i < b.length && p < len) {
      const t = b[i++], k = t & 3;
      if (k === 0) { let l = t >> 2; if (l >= 60) { const nb = l - 59; l = 0; for (let j = 0; j < nb; j++) l |= b[i++] << (8 * j); } l++; o.set(b.subarray(i, i + l), p); i += l; p += l; continue; }
      let l, off;
      if (k === 1) { l = ((t >> 2) & 7) + 4; off = ((t >> 5) << 8) | b[i++]; }
      else if (k === 2) { l = (t >> 2) + 1; off = b[i] | (b[i + 1] << 8); i += 2; }
      else { l = (t >> 2) + 1; off = u32(b, i); i += 4; }
      for (let j = 0; j < l; j++, p++) o[p] = o[p - off];
    }
    return o.subarray(0, p);
  }
  async function pages(buf) {
    const z = await zipLib().loadAsync(buf);
    const idx = z.file('index.xml') || z.file('index.xml.gz');
    if (idx) {                                 // Pages 2009 et antérieurs
      let xml = idx.name.endsWith('.gz') ? new TextDecoder().decode(await inflate(await idx.async('uint8array'), 'gzip')) : await idx.async('string');
      const body = /<sf:text-body[\s\S]*?<\/sf:text-body>/.exec(xml);
      xml = body ? body[0] : xml;
      const lignes = xml.replace(/<sf:(?:br|lnbr|pgbr)\s*\/>/g, '\n').replace(/<\/sf:p>/g, '\n').replace(/<sf:tab\s*\/>/g, '\t').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      return { html: paras(lignes.trim()), rendu: 'texte' };
    }
    const iwa = Object.values(z.files).filter(f => /Document\.iwa$/.test(f.name));
    if (iwa.length) {                          // Pages 2013 et suivants : archives IWA (Snappy + Protobuf)
      const morceaux = [];
      for (const f of iwa) {
        const d = await f.async('uint8array');
        for (let i = 0; i + 4 <= d.length;) { const l = d[i + 1] | (d[i + 2] << 8) | (d[i + 3] << 16); morceaux.push(snappy(d.subarray(i + 4, i + 4 + l))); i += 4 + l; }
      }
      const texte = morceaux.map(m => new TextDecoder('utf-8', { fatal: false }).decode(m)).join('\n');
      const lignes = texte.split(/[\u0000-\u0008\u000B\u000C\u000E-\u001F�\n]+/).map(s => s.trim()).filter(s => lisible(s) && s.length > 2);
      if (lignes.length) return { html: lignes.map(l => `<p>${esc(l)}</p>`).join(''), rendu: 'texte' };
    }
    const apercu = z.file('QuickLook/Preview.pdf') || z.file('preview.pdf');
    if (apercu) return { pdfBytes: await apercu.async('uint8array'), rendu: 'apercu' };
    return texteGenerique(buf);
  }

  /** Point d'entrée : ext = extension, buf = ArrayBuffer. */
  async function lire(ext, buf) {
    const b = new Uint8Array(buf);
    switch (ext) {
      case 'sxw': case 'stw': return { odt: await sxwVersOdt(buf), rendu: 'complet' };
      case 'abw': case 'zabw': {
        const raw = b[0] === 0x1F && b[1] === 0x8B ? await inflate(b, 'gzip') : b;
        return { html: abiword(new TextDecoder().decode(raw)), rendu: 'complet' };
      }
      case 'xml': return { html: word2003(new TextDecoder().decode(b)), rendu: 'complet' };
      case 'epub': return { html: await epub(buf), rendu: 'complet' };
      case 'doc': case 'dot': return word95(buf);
      case 'wri': return isOle(b) ? texteGenerique(buf) : write(buf);
      case 'wpd': return wordperfect(buf);
      case 'pdb': return palm(buf);
      case 'hwp': return isOle(b) ? hangul(buf) : texteGenerique(buf);
      case 'pages': return isZip(b) ? pages(buf) : texteGenerique(buf);
      default: return texteGenerique(buf);
    }
  }

  const api = { lire, texteGenerique, wordperfect, palm, write, word2003, abiword, sxwVersOdt, snappy };
  root.Anciens = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
