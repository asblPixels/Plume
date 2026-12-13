/* =====================================================================
   Plume PDF — export fidèle avec pdf-lib
   ---------------------------------------------------------------------
   • incrustation des annotations (texte, formes, images, tampons…) dans les pages ;
   • annotations PDF natives quand c'est possible : /Highlight /Underline /StrikeOut
     /Squiggly (surlignage et soulignements), /Text (notes), /Link (liens), avec flux
     d'apparence pour que tous les lecteurs les affichent ;
   • masquage définitif (caviardage RÉEL) : les pages concernées sont rasterisées,
     le contenu d'origine est supprimé du fichier et le texte hors zone est remis en
     texte invisible (la recherche et la sélection continuent de fonctionner) ;
   • métadonnées conservées (Titre, Auteur, Sujet…), seule la date de modification change.
   ===================================================================== */
'use strict';
(() => {
  const P = PdfEd, S = P.state, G = P.geom;
  // pdf-lib et fontkit sont chargés à la demande (PdfEd.ensureLibs) : on lie les noms ensuite
  let PDFName, PDFString, PDFHexString, PDFArray, PDFDict, PDFRef, PDFStream, PDFNumber, rgb, StandardFonts, pushGraphicsState, popGraphicsState, concatTransformationMatrix, LineCapStyle, BlendMode;
  P._bindLib = () => ({ PDFName, PDFString, PDFHexString, PDFArray, PDFDict, PDFRef, PDFStream, PDFNumber, rgb, StandardFonts, pushGraphicsState, popGraphicsState, concatTransformationMatrix, LineCapStyle, BlendMode } = PDFLib);
  const { PAD, LH, ASC } = P.layoutConsts;

  const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return rgb(0, 0, 0); const n = parseInt(m[1], 16); return rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
  const rgbArr = c => { const r = hex(c); return [r.red, r.green, r.blue]; };
  const num = n => (Math.round(n * 1000) / 1000);

  /* ---------- Polices : standard PDF, sinon polices de Plume embarquées via fontkit ---------- */
  const DIR = 'vendor/fonts/ttf/';
  const FILES = {
    'Marelle': { r: 'Marelle-Regular.ttf' }, 'Borel': { r: 'Borel-Regular.ttf' },
    'Playwrite FR Moderne': { r: 'PlaywriteFRModerne-Regular.ttf' }, 'Playwrite FR Trad': { r: 'PlaywriteFRTrad-Regular.ttf' },
    'Andika': { r: 'Andika-Regular.ttf', b: 'Andika-Bold.ttf', i: 'Andika-Italic.ttf', bi: 'Andika-BoldItalic.ttf' },
    'Comic Neue': { r: 'ComicNeue-Regular.ttf', b: 'ComicNeue-Bold.ttf' },
    'Atkinson Hyperlegible': { r: 'AtkinsonHyperlegible-Regular.ttf', b: 'AtkinsonHyperlegible-Bold.ttf' },
    'Lexend': { r: 'Lexend-Regular.ttf', b: 'Lexend-Bold.ttf' }
  };
  const bytesCache = {};
  const fontBytes = f => bytesCache[f] || (bytesCache[f] = fetch(DIR + f).then(r => { if (!r.ok) throw new Error('Police introuvable : ' + f); return r.arrayBuffer(); }));
  const STD = {
    Helvetica: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'],
    Times: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'],
    Courier: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique']
  };
  /** Renvoie la police pdf-lib (cache par document) ; repli sur Andika si un caractère n'existe pas dans la police standard */
  async function getFont(ctx, key, bold, italic, text = '') {
    const fam = STD[key] ? key : FILES[key] ? key : 'Helvetica';
    const ck = `${fam}|${bold ? 1 : 0}|${italic ? 1 : 0}`;
    if (!ctx.fonts[ck]) {
      if (STD[fam]) ctx.fonts[ck] = ctx.doc.embedFont(StandardFonts[STD[fam][(bold ? 1 : 0) + (italic ? 2 : 0)]]);
      else {
        const f = FILES[fam], file = bold && italic && f.bi || bold && f.b || italic && f.i || f.r;
        if (!ctx.kit) { ctx.doc.registerFontkit(fontkit); ctx.kit = true; }
        ctx.fonts[ck] = fontBytes(file).then(b => ctx.doc.embedFont(b, { subset: true }));
      }
    }
    const font = await ctx.fonts[ck];
    if (STD[fam] && text) {
      const set = ctx.charsets[ck] || (ctx.charsets[ck] = new Set(font.getCharacterSet()));
      if ([...text].some(c => c !== '\n' && c !== '\t' && !set.has(c.codePointAt(0)))) return getFont(ctx, 'Andika', bold, italic);   // ex. « → », cyrillique…
    }
    return font;
  }
  const safe = (font, t) => { try { const cs = font.getCharacterSet(); return [...t].map(c => cs.includes(c.codePointAt(0)) || c === ' ' ? c : '?').join(''); } catch { return t; } };

  /* ---------- Repère local d'une annotation « boîte » : origine au centre, y vers le haut ---------- */
  function frame(ctx, page, view, b, rot, fn) {
    const cx = view[0] + b.x + b.w / 2, cy = view[3] - (b.y + b.h / 2), th = -(rot || 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(num(c), num(s), num(-s), num(c), num(cx), num(cy)));
    try { return fn(); } finally { page.pushOperators(popGraphicsState()); }
  }
  const dashOpt = a => { const d = G.dash(a); return d ? { borderDashArray: d } : {}; };
  const strokeOpt = (a, op) => ({ ...(a.lw > 0 ? { borderColor: hex(a.stroke), borderWidth: a.lw, borderOpacity: op, borderLineCap: a.dash === 'dot' ? LineCapStyle.Round : LineCapStyle.Butt, ...dashOpt(a) } : {}), ...(a.fill ? { color: hex(a.fill), opacity: op } : {}) });
  /** Chemin SVG donné en coordonnées de PAGE (haut-gauche) → PDF */
  const pagePath = (page, view, d, o) => page.drawSvgPath(d, { x: view[0], y: view[3], ...o });
  /** Chemin SVG en repère local de boîte (0,0 = coin haut-gauche de la boîte), dans un frame */
  const boxPath = (page, b, d, o) => page.drawSvgPath(d, { x: -b.w / 2, y: b.h / 2, ...o });

  /* ---------- Annotations natives : apparence + dictionnaire ---------- */
  const pdfDate = d => { const p = n => String(n).padStart(2, '0'); return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  function addNative(ctx, page, dict, ap) {
    const doc = ctx.doc, c = doc.context;
    if (ap) {
      const res = c.obj({ ExtGState: { GS: { Type: 'ExtGState', ca: ap.opacity == null ? 1 : ap.opacity, CA: ap.opacity == null ? 1 : ap.opacity, ...(ap.multiply ? { BM: 'Multiply' } : {}) } } });
      const form = c.stream(ap.content, { Type: 'XObject', Subtype: 'Form', BBox: ap.bbox, Resources: res });
      dict.set(PDFName.of('AP'), c.obj({ N: c.register(form) }));
    }
    const ref = c.register(dict);
    page.node.addAnnot(ref);
    return ref;
  }
  const baseDict = (ctx, subtype, rect, extra = {}) => ctx.doc.context.obj({
    Type: 'Annot', Subtype: subtype, Rect: rect, F: 4, M: PDFString.of(pdfDate(new Date())), ...extra
  });

  const pdfRect = (view, r) => [num(view[0] + r.x), num(view[3] - r.y - r.h), num(view[0] + r.x + r.w), num(view[3] - r.y)];
  function markup(ctx, page, view, a) {
    const subtype = { hilite: 'Highlight', underline: 'Underline', strike: 'StrikeOut', squiggly: 'Squiggly' }[a.type];
    const rects = a.rects.filter(r => r.w > 0 && r.h > 0); if (!rects.length) return;
    const u = rects.reduce((u, r) => ({ x0: Math.min(u.x0, r.x), y0: Math.min(u.y0, r.y), x1: Math.max(u.x1, r.x + r.w), y1: Math.max(u.y1, r.y + r.h) }), { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
    const bb = pdfRect(view, { x: u.x0, y: u.y0, w: u.x1 - u.x0, h: u.y1 - u.y0 }), col = rgbArr(a.color);
    const quads = []; let content = `${col.map(num).join(' ')} ${a.type === 'hilite' ? 'rg' : 'RG'}\n/GS gs\n`;
    for (const r of rects) {
      const [x0, y0, x1, y1] = pdfRect(view, r); quads.push(x0, y1, x1, y1, x0, y0, x1, y0);
      if (a.type === 'hilite') content += `${num(x0)} ${num(y0)} ${num(x1 - x0)} ${num(y1 - y0)} re f\n`;
      else {
        const lw = Math.max(.8, r.h * .07), h = y1 - y0;
        if (a.type === 'underline') content += `${num(lw)} w ${num(x0)} ${num(y0 + h * .1)} m ${num(x1)} ${num(y0 + h * .1)} l S\n`;
        else if (a.type === 'strike') content += `${num(lw)} w ${num(x0)} ${num(y0 + h * .45)} m ${num(x1)} ${num(y0 + h * .45)} l S\n`;
        else { const amp = Math.max(.8, r.h * .06), yy = y0 + h * .1; let up = true, s = `${num(lw)} w ${num(x0)} ${num(yy)} m `; for (let x = x0 + amp * 1.2; x < x1 + amp * 1.2; x += amp * 1.2) { s += `${num(Math.min(x, x1))} ${num(yy + (up ? amp : -amp))} l `; up = !up; } content += s + 'S\n'; }
      }
    }
    const d = baseDict(ctx, subtype, bb, { QuadPoints: quads.map(num), C: col.map(num), CA: a.opacity == null ? 1 : a.opacity, Contents: PDFHexString.fromText(a.text || ''), T: PDFHexString.fromText(author()) });
    addNative(ctx, page, d, { content: content.replace('/GS gs\n', '/GS gs\n'), bbox: bb, opacity: a.type === 'hilite' ? a.opacity : 1, multiply: a.type === 'hilite' });
  }
  const author = () => { try { return localStorage.getItem('plume-user') || sessionStorage.getItem('plume-user') || ''; } catch { return ''; } };

  function noteNative(ctx, page, view, a) {
    const r = pdfRect(view, { x: a.x, y: a.y, w: 20, h: 20 }), col = rgbArr(a.color);
    const [x0, y0, x1, y1] = r;
    const content = `${col.map(num).join(' ')} rg 0.48 0.36 0 RG 0.9 w ${x0} ${y1} m ${x1} ${y1} l ${x1} ${y0 + 7} l ${x1 - 7} ${y0} l ${x0} ${y0} l h B\n0.48 0.36 0 RG 0.9 w ${x0 + 4} ${y1 - 5} m ${x1 - 4} ${y1 - 5} l S ${x0 + 4} ${y1 - 9} m ${x1 - 4} ${y1 - 9} l S ${x0 + 4} ${y1 - 13} m ${x0 + 10} ${y1 - 13} l S\n/GS gs`;
    const d = baseDict(ctx, 'Text', r, { Name: 'Comment', Contents: PDFHexString.fromText(a.text || ''), C: col.map(num), T: PDFHexString.fromText(a.author || author()), Open: false });
    addNative(ctx, page, d, { content, bbox: r });
  }
  function linkNative(ctx, page, view, a) {
    const d = baseDict(ctx, 'Link', pdfRect(view, a), { Border: [0, 0, 0] });
    if (a.url) d.set(PDFName.of('A'), ctx.doc.context.obj({ S: 'URI', URI: PDFString.of(a.url) }));
    else {
      const idx = S.pages.findIndex(p => p.id === a.target); if (idx < 0) return;
      d.set(PDFName.of('Dest'), ctx.doc.context.obj([ctx.doc.getPage(idx).ref, PDFName.of('Fit')]));
    }
    page.node.addAnnot(ctx.doc.context.register(d));
  }

  /* ---------- Incrustation d'une annotation ---------- */
  async function drawAnnot(ctx, page, view, a) {
    const T = P.annotTypes[a.type];
    if (T && T.export) return T.export(a, { ...ctx, page, view, helpers: P.exportHelpers });
    const op = a.opacity == null ? 1 : a.opacity;
    switch (a.type) {
      case 'hilite': case 'underline': case 'strike': case 'squiggly': return markup(ctx, page, view, a);
      case 'note': return noteNative(ctx, page, view, a);
      case 'link': return linkNative(ctx, page, view, a);
      case 'text': {
        const font = await getFont(ctx, a.font, a.bold, a.italic, a.text);
        const lay = P.textLayout(a, (s, x) => font.widthOfTextAtSize(safe(font, s), x.size));
        const b = { x: a.x, y: a.y, w: a.w, h: lay.h };
        return frame(ctx, page, view, b, a.rot, () => {
          if (a.bg) page.drawRectangle({ x: -b.w / 2, y: -b.h / 2, width: b.w, height: b.h, color: hex(a.bg), opacity: op });
          if (a.border) page.drawRectangle({ x: -b.w / 2, y: -b.h / 2, width: b.w, height: b.h, borderColor: hex(a.border), borderWidth: 1, borderOpacity: op });
          lay.lines.forEach((ln, i) => {
            if (!ln.trim()) return; const t = safe(font, ln), w = font.widthOfTextAtSize(t, a.size);
            const x = a.align === 'center' ? -w / 2 : a.align === 'right' ? b.w / 2 - PAD - w : -b.w / 2 + PAD;
            page.drawText(t, { x, y: b.h / 2 - PAD - i * a.size * LH - ASC * a.size, size: a.size, font, color: hex(a.color), opacity: op });
          });
        });
      }
      case 'textedit': {
        const font = await getFont(ctx, a.font, a.bold, a.italic, a.text);
        page.drawRectangle({ x: view[0] + a.x, y: view[3] - a.y - a.h, width: a.w, height: a.h, color: hex(a.bg || '#ffffff') });
        String(a.text).split('\n').forEach((ln, i) => { if (ln.trim()) page.drawText(safe(font, ln), { x: view[0] + a.x + a.bxo, y: view[3] - (a.y + a.bo + i * a.size * LH), size: a.size, font, color: hex(a.color) }); });
        return;
      }
      case 'pen': case 'marker':
        return pagePath(page, view, G.penPath(a.pts), { borderColor: hex(a.color), borderWidth: a.lw, borderOpacity: op, borderLineCap: a.type === 'marker' ? LineCapStyle.Butt : LineCapStyle.Round, ...(a.type === 'marker' ? { blendMode: BlendMode.Multiply } : {}) });
      case 'rect': return frame(ctx, page, view, a, a.rot, () => page.drawRectangle({ x: -a.w / 2, y: -a.h / 2, width: a.w, height: a.h, ...strokeOpt(a, op), ...(!a.fill && !(a.lw > 0) ? { opacity: 0 } : {}) }));
      case 'ellipse': return frame(ctx, page, view, a, a.rot, () => page.drawEllipse({ x: 0, y: 0, xScale: a.w / 2, yScale: a.h / 2, ...strokeOpt(a, op) }));
      case 'cloud': return frame(ctx, page, view, a, a.rot, () => boxPath(page, a, G.cloudPath(a.w, a.h), strokeOpt(a, op)));
      case 'line': case 'arrow': {
        const [p0, p1] = a.pts;
        page.drawLine({ start: { x: view[0] + p0[0], y: view[3] - p0[1] }, end: { x: view[0] + p1[0], y: view[3] - p1[1] }, thickness: a.lw, color: hex(a.stroke), opacity: op, lineCap: a.dash === 'dot' ? LineCapStyle.Round : LineCapStyle.Butt, ...(G.dash(a) ? { dashArray: G.dash(a) } : {}) });
        const head = pts => pagePath(page, view, G.polyPath(pts, true), { color: hex(a.stroke), opacity: op });
        if (a.head === 'end' || a.head === 'both') head(G.head(p0, p1, a.lw));
        if (a.head === 'both') head(G.head(p1, p0, a.lw));
        return;
      }
      case 'polygon': return pagePath(page, view, G.polyPath(a.pts, a.closed), { ...strokeOpt(a, op), ...(a.closed ? {} : { color: undefined }) });
      case 'curve': return pagePath(page, view, G.curvePath(a.pts), strokeOpt({ ...a, fill: null }, op));
      case 'image': {
        const img = await embedAsset(ctx, a.asset); if (!img) return;
        return frame(ctx, page, view, a, a.rot, () => page.drawImage(img, { x: -a.w / 2, y: -a.h / 2, width: a.w, height: a.h, opacity: op }));
      }
      case 'stamp': {
        const bold = await getFont(ctx, 'Helvetica', true, false), reg = await getFont(ctx, 'Helvetica', false, false);
        const L = G.stamp(a, (s, fs, b) => (b ? bold : reg).widthOfTextAtSize(safe(b ? bold : reg, s), fs));
        return frame(ctx, page, view, a, a.rot, () => {
          const r = Math.min(a.h * .18, 8), col = hex(a.color), rr = (x, y, w, h, rad) => `M${x + rad} ${y}h${w - 2 * rad}a${rad} ${rad} 0 0 1 ${rad} ${rad}v${h - 2 * rad}a${rad} ${rad} 0 0 1 ${-rad} ${rad}h${-(w - 2 * rad)}a${rad} ${rad} 0 0 1 ${-rad} ${-rad}v${-(h - 2 * rad)}a${rad} ${rad} 0 0 1 ${rad} ${-rad}z`;
          boxPath(page, a, rr(0, 0, a.w, a.h, r), { borderColor: col, borderWidth: Math.max(1.4, a.h * .045), borderOpacity: op });
          const m = a.h * .08; boxPath(page, a, rr(m, m, a.w - 2 * m, a.h - 2 * m, Math.max(1, r - 2)), { borderColor: col, borderWidth: Math.max(.5, a.h * .015), borderOpacity: op });
          const lab = safe(bold, a.label), tw = bold.widthOfTextAtSize(lab, L.fs);
          page.drawText(lab, { x: -tw / 2, y: a.date ? 0 : -L.fs * .35, size: L.fs, font: bold, color: col, opacity: op });
          if (a.date) { const dt = safe(reg, a.date), dw = reg.widthOfTextAtSize(dt, L.dfs); page.drawText(dt, { x: -dw / 2, y: -(L.dfs * 1.5 + L.fs * .12), size: L.dfs, font: reg, color: col, opacity: op }); }
        });
      }
      case 'mark': return frame(ctx, page, view, a, a.rot, () => {
        const w = a.w, h = a.h, o = { borderColor: hex(a.color), borderWidth: a.lw, borderOpacity: op, borderLineCap: LineCapStyle.Round };
        if (a.kind === 'circle') page.drawEllipse({ x: 0, y: 0, xScale: w / 2 - a.lw / 2, yScale: h / 2 - a.lw / 2, ...o });
        else if (a.kind === 'dot') page.drawEllipse({ x: 0, y: 0, xScale: w / 2, yScale: h / 2, color: hex(a.color), opacity: op });
        else boxPath(page, a, a.kind === 'cross' ? `M${w * .12} ${h * .12}L${w * .88} ${h * .88}M${w * .88} ${h * .12}L${w * .12} ${h * .88}` : `M${w * .12} ${h * .55}L${w * .4} ${h * .85}L${w * .9} ${h * .15}`, o);
      });
      case 'whiteout': page.drawRectangle({ x: view[0] + a.x, y: view[3] - a.y - a.h, width: a.w, height: a.h, color: hex(a.fill || '#ffffff'), opacity: op }); return;
      case 'redact': page.drawRectangle({ x: view[0] + a.x, y: view[3] - a.y - a.h, width: a.w, height: a.h, color: hex(a.color || '#000000') }); return;
      default: console.warn('Type d’annotation sans export :', a.type);
    }
  }
  async function embedAsset(ctx, id) {
    if (ctx.imgs[id] !== undefined) return ctx.imgs[id];
    const as = P.assets.get(id); if (!as) return (ctx.imgs[id] = null);
    return (ctx.imgs[id] = /png/.test(as.mime) ? ctx.doc.embedPng(as.bytes) : ctx.doc.embedJpg(as.bytes));
  }
  P.exportHelpers = { hex, rgbArr, getFont, safe, frame, pagePath, boxPath, embedAsset, pdfRect, addNative, baseDict };

  /* ---------- Construction du PDF final ---------- */
  P._build = async () => {
    const doc = await PDFLib.PDFDocument.load(S.bytes, { updateMetadata: false });
    const ctx = { doc, fonts: {}, charsets: {}, imgs: {}, kit: false, pages: doc.getPages(), ed: P };
    for (const h of P._exportHooks) if (h.when === 'before') await h.fn(doc, ctx);
    const pages = doc.getPages();
    for (const a of P.annots.raw()) {
      const i = S.pages.findIndex(p => p.id === a.page); if (i < 0 || !pages[i]) continue;
      const pg = pages[i], v = S.pages[i].view;
      try { await drawAnnot(ctx, pg, v, a); } catch (e) { console.error('Export de l’annotation', a.type, e); throw e; }
    }
    for (const h of P._exportHooks) if (h.when !== 'before') await h.fn(doc, ctx);
    const now = new Date(); doc.setModificationDate(now);
    // PDF/A-1b : date XMP identique à celle du dictionnaire Info, et ni flux d'objets ni xref compressée (PDF 1.4)
    const pdfa = P.pdfaSync ? P.pdfaSync(doc, now) : false;
    return await doc.save(pdfa ? { useObjectStreams: false } : undefined);
  };

  /* =====================================================================
     Masquage définitif (caviardage réel)
     ===================================================================== */
  P.pendingRedactions = () => P.annots.raw().filter(a => a.type === 'redact').length;

  /** Supprime de l'arbre du fichier tout objet devenu inaccessible (ancien contenu des pages masquées) */
  function collectGarbage(doc) {
    const ctx = doc.context, seen = new Set(), stack = [];
    const push = o => { if (o) stack.push(o); };
    push(ctx.trailerInfo.Root); push(ctx.trailerInfo.Info); push(ctx.trailerInfo.Encrypt);
    while (stack.length) {
      const o = stack.pop();
      if (o instanceof PDFRef) { if (seen.has(o.tag)) continue; seen.add(o.tag); push(ctx.lookup(o)); }
      else if (o instanceof PDFDict) o.entries().forEach(([, v]) => push(v));
      else if (o instanceof PDFArray) { for (let i = 0; i < o.size(); i++) push(o.get(i)); }
      else if (o instanceof PDFStream || (o && o.dict instanceof PDFDict)) push(o.dict);
    }
    let n = 0;
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref.tag)) { ctx.delete(ref); n++; }
    return n;
  }
  P.collectGarbage = doc => collectGarbage(doc);
  const inter = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  /** Applique les zones de masquage : confirmation, rasterisation des pages touchées, nettoyage du fichier */
  P.applyRedactions = async (o = {}) => {
    const zones = P.annots.raw().filter(a => a.type === 'redact');
    if (!zones.length) { P.toast('Aucune zone de masquage : tracez-en avec l’outil « Masquer ».'); return true; }
    const pagesIdx = [...new Set(zones.map(z => S.pages.findIndex(p => p.id === z.page)))].filter(i => i >= 0);
    const ok = await dialog({
      title: 'Appliquer le masquage définitif', width: 560,
      body: `<p style="line-height:1.55"><b>${zones.length}</b> zone(s) sur <b>${pagesIdx.length}</b> page(s) vont être noircies <b>définitivement</b> : le texte et les images situés dessous sont supprimés du fichier, pas seulement cachés.</p>
        <p style="line-height:1.55;color:var(--ui-fg-2)">Les pages concernées sont converties en image (le texte hors des zones reste recherchable). Les autres annotations qui touchent une zone sont retirées. Vous pouvez encore annuler (Ctrl+Z) tant que le fichier n’est pas enregistré.</p>`,
      buttons: [{ label: 'Annuler', value: false }, { label: 'Masquer définitivement', primary: true, value: true }]
    });
    if (!ok) return false;
    const zoneIds = new Set(zones.map(z => z.id)); let dropped = 0;
    try {
      P.busy(true, 'Masquage en cours…'); $('.pe-busy').dataset.keep = '1';
      // calques masqués : leur texte n'est pas dessiné, il ne doit pas revenir en texte invisible sur la page convertie en image
      let visibles = null;
      if (P.stripHiddenLayers) {
        const tmp = await PDFLib.PDFDocument.load(S.bytes, { updateMetadata: false });
        if (P.stripHiddenLayers(tmp)) {
          const pj = await (await Formats.loadPdfJs()).getDocument({ data: await tmp.save(), isEvalSupported: false }).promise;
          visibles = async i => { const tc = await (await pj.getPage(i + 1)).getTextContent(), [vx0, , , vy1] = S.pages[i].view;
            return tc.items.filter(it => it.str !== undefined).map((it, k) => { const t = it.transform, h = Math.hypot(t[2], t[3]) || it.height || 10; return { k, str: it.str, x: t[4] - vx0, base: vy1 - t[5], w: it.width, h, a: Math.atan2(t[1], t[0]), fontName: it.fontName, eol: !!it.hasEOL, tr: t }; }); };
        }
      }
      await P.exec('Masquage définitif', async (doc) => {
        for (const i of pagesIdx) {
          const sp = S.pages[i], zs = zones.filter(z => z.page === sp.id), v = sp.view, W = sp.w, H = sp.h;
          const items = visibles ? await visibles(i) : await P.getTextItems(i);
          const k = Math.min(200 / 72, Math.sqrt(32e6 / (W * H)));
          const cv = await P.renderPageToCanvas(i, k, { unrotated: true }), cx = cv.getContext('2d');
          for (const z of zs) { cx.fillStyle = z.color || '#000'; cx.fillRect(Math.floor(z.x * k), Math.floor(z.y * k), Math.ceil(z.w * k), Math.ceil(z.h * k)); }
          const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92));
          const img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
          const page = doc.getPage(i), node = page.node, c = doc.context;
          // annotations (liens, champs…) situées sous une zone : retirées du fichier
          const removed = new Set();
          const annots = node.lookupMaybe(PDFName.of('Annots'), PDFArray);
          if (annots) for (let j = annots.size() - 1; j >= 0; j--) {
            const ref = annots.get(j), d = c.lookupMaybe(ref, PDFDict); const r = d && d.lookupMaybe(PDFName.of('Rect'), PDFArray); if (!r) continue;
            const q = [0, 1, 2, 3].map(n => r.lookup(n, PDFNumber).asNumber()), box = { x: Math.min(q[0], q[2]) - v[0], y: v[3] - Math.max(q[1], q[3]), w: Math.abs(q[2] - q[0]), h: Math.abs(q[3] - q[1]) };
            if (zs.some(z => inter(z, box))) { annots.remove(j); if (ref instanceof PDFRef) removed.add(ref.tag); }
          }
          if (removed.size) pruneFields(doc, removed);
          // remplace tout le contenu de la page
          const old = node.get(PDFName.of('Contents'));
          node.delete(PDFName.of('Contents')); node.set(PDFName.of('Resources'), c.obj({}));
          ['Thumb', 'PieceInfo', 'StructParents', 'B'].forEach(n => node.delete(PDFName.of(n)));
          if (old instanceof PDFRef) c.delete(old); else if (old instanceof PDFArray) for (let j = 0; j < old.size(); j++) { const r = old.get(j); if (r instanceof PDFRef) c.delete(r); }
          page.drawImage(img, { x: v[0], y: v[1], width: W, height: H });
          // texte invisible hors zones : la recherche et la sélection restent possibles
          const font = await doc.embedFont(StandardFonts.Helvetica), cs = new Set(font.getCharacterSet());
          for (const it of items) {
            if (!it.str.trim()) continue; const r = P.itemRect(it);
            if (zs.some(z => inter({ x: z.x - 1, y: z.y - 1, w: z.w + 2, h: z.h + 2 }, r))) continue;
            const t = [...it.str].map(ch => cs.has(ch.codePointAt(0)) ? ch : '?').join('');
            page.drawText(t, { x: v[0] + it.x, y: v[3] - it.base, size: Math.max(1, it.h), font, opacity: 0 });
          }
        }
        doc.catalog.delete(PDFName.of('StructTreeRoot')); doc.catalog.delete(PDFName.of('MarkInfo'));
        collectGarbage(doc);
        // les autres annotations qui touchent une zone sont retirées du modèle
        for (const a of P.annots.raw()) {
          if (a.type === 'redact' || !pagesIdx.includes(S.pages.findIndex(p => p.id === a.page))) continue;
          const b = P.bboxOf(a); if (zones.some(z => z.page === a.page && inter(z, b))) { zoneIds.add(a.id); dropped++; }
        }
        P.annots.raw().splice(0, P.annots.raw().length, ...P.annots.raw().filter(a => !zoneIds.has(a.id)));
        return { map: S.pages.map((_, i) => i) };
      });
      P.select([], true);
      P.toast(`Masquage appliqué sur ${pagesIdx.length} page(s)` + (dropped ? ` — ${dropped} annotation(s) recouverte(s) retirée(s)` : '') + '.', 5000);
      return true;
    } catch (e) { console.error(e); P.toast('Masquage impossible : ' + htmlEsc(e.message || e), 7000); return false; }
    finally { $('.pe-busy').dataset.keep = ''; P.busy(false); P.updateChrome(); }
  };
  /** Retire des champs de formulaire les widgets supprimés (sinon ils resteraient accessibles) */
  function pruneFields(doc, removed) {
    const c = doc.context, form = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict); if (!form) return;
    const fields = form.lookupMaybe(PDFName.of('Fields'), PDFArray); if (!fields) return;
    const walk = arr => {
      for (let i = arr.size() - 1; i >= 0; i--) {
        const ref = arr.get(i);
        if (ref instanceof PDFRef && removed.has(ref.tag)) { arr.remove(i); continue; }
        const d = c.lookupMaybe(ref, PDFDict); const kids = d && d.lookupMaybe(PDFName.of('Kids'), PDFArray);
        if (kids) { walk(kids); if (!kids.size()) arr.remove(i); }
      }
    };
    walk(fields);
  }
})();
