/* =====================================================================
   Plume PDF — onglet « Formulaires »
   • remplir les champs AcroForm directement sur la page (Tab / Maj+Tab), formats nombre / date
   • créer, déplacer, redimensionner, dupliquer, supprimer des champs (propriétés dans le panneau « Champs »)
   • détecter les champs d'un PDF non interactif (lignes, cases, « : » suivi d'un blanc)
   • importer / exporter les données (JSON, CSV, FDF, XFDF), effacer, aplatir
   • surligner les champs, imprimer sans les champs
   Les valeurs saisies et les champs créés restent dans l'état du module (annulable) et ne sont écrits
   dans le PDF (pdf-lib) qu'à l'enregistrement, à l'impression, à l'aplatissement.
   ===================================================================== */
'use strict';
(() => {
  const P = PdfEd, S = P.state;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = () => 'f' + Math.random().toString(36).slice(2, 9);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ic = n => icon(n);

  /* ---------- État ---------- */
  const F = {
    created: [],          // champs créés : { id, type, name, page (id), x, y, w, h, … }
    V: {},                // valeurs saisies sur les champs existants : clé → valeur
    hl: true,             // surligner les champs
    sel: null,            // clé du champ sélectionné (mode édition)
    noFrames: false       // export sans cadres (impression)
  };
  let INFO = null, INFO_P = null;   // champs existants du PDF courant
  const resetAll = () => { F.prev = null; F.created = []; F.V = {}; F.sel = null; INFO = null; INFO_P = null; };

  const TYPES = {
    text: { label: 'Texte', icon: 'text-cursor-input', w: 150, h: 22, base: 'Texte' },
    check: { label: 'Case à cocher', icon: 'check', w: 16, h: 16, base: 'Case' },
    radio: { label: 'Bouton radio', icon: 'pe-dot', w: 16, h: 16, base: 'Groupe' },
    list: { label: 'Liste', icon: 'list', w: 150, h: 60, base: 'Liste' },
    dropdown: { label: 'Menu déroulant', icon: 'chevron-down', w: 150, h: 22, base: 'Menu' },
    button: { label: 'Bouton', icon: 'square-stop', w: 100, h: 26, base: 'Bouton' },
    sig: { label: 'Signature', icon: 'pe-sign', w: 180, h: 50, base: 'Signature' },
    date: { label: 'Date', icon: 'calendar', w: 110, h: 22, base: 'Date' }
  };

  /* =====================================================================
     Formats : nombre et date
     ===================================================================== */
  const DATE_PATS = ['dd/mm/yyyy', 'dd-mm-yyyy', 'yyyy-mm-dd', 'd/m/yyyy'];
  const patLabel = p => p.replace('yyyy', 'aaaa').replace(/mm/, 'mm').replace('dd', 'jj').replace(/\bd\b/, 'j');
  function parseDate(s) {
    s = String(s || '').trim(); if (!s) return null;
    let d, m, y, r;
    if ((r = /^(\d{1,4})[\/\-. ](\d{1,2})[\/\-. ](\d{1,4})$/.exec(s))) {
      if (r[1].length === 4) { y = +r[1]; m = +r[2]; d = +r[3]; } else { d = +r[1]; m = +r[2]; y = +r[3]; }
    } else if ((r = /^(\d{2})(\d{2})(\d{4})$/.exec(s))) { d = +r[1]; m = +r[2]; y = +r[3]; }
    else if ((r = /^(\d{2})(\d{2})(\d{2})$/.exec(s))) { d = +r[1]; m = +r[2]; y = +r[3]; }
    else return null;
    if (y < 100) y += y < 70 ? 2000 : 1900;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return { d, m, y };
  }
  const fmtDate = (o, pat) => pat.replace(/yyyy|dd|mm|d|m/g, t => ({ yyyy: String(o.y).padStart(4, '0'), dd: String(o.d).padStart(2, '0'), mm: String(o.m).padStart(2, '0'), d: o.d, m: o.m }[t]));
  function parseNum(s) {
    s = String(s || '').replace(/[\s  ]/g, '').replace(/[€$%]/g, ''); if (!s) return null;
    if (/,/.test(s) && /\./.test(s)) { const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.'; s = dec === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); }
    else s = s.replace(',', '.');
    return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : null;
  }
  function fmtNum(n, dec, sep = 3) {
    let [a, b] = Math.abs(n).toFixed(dec).split('.');
    const th = sep === 0 ? ',' : sep === 2 ? '.' : '';
    if (th) a = a.replace(/\B(?=(\d{3})+(?!\d))/g, th);
    return (n < 0 ? '-' : '') + a + (b ? (sep === 0 || sep === 1 ? '.' : ',') + b : '');
  }
  /** Applique le format du champ à un texte. Renvoie { v, ok } */
  function applyFormat(fmt, v) {
    if (!fmt || v === '' || v == null) return { v, ok: true };
    if (fmt.kind === 'date') { const o = parseDate(v); return o ? { v: fmtDate(o, fmt.pat), ok: true } : { v, ok: false, msg: 'Date non reconnue (' + patLabel(fmt.pat) + ')' }; }
    if (fmt.kind === 'number') { const n = parseNum(v); return n == null ? { v, ok: false, msg: 'Nombre non reconnu' } : { v: fmtNum(n, fmt.dec, fmt.sep), ok: true }; }
    return { v, ok: true };
  }
  const fmtKey = f => !f ? '' : f.kind === 'date' ? 'date:' + f.pat : 'num:' + f.dec;
  const fmtFromKey = k => !k ? null : k.startsWith('date:') ? { kind: 'date', pat: k.slice(5) } : { kind: 'number', dec: +k.slice(4), sep: 3 };
  function fmtFromJs(js) {
    let m = /AFDate_FormatEx\(\s*["']([^"']+)["']/.exec(js); if (m) return { kind: 'date', pat: m[1].replace(/yy(?!yy)/g, 'yyyy').replace(/yyyyyy/, 'yyyy') };
    m = /AFNumber_Format\(\s*(\d+)\s*,\s*(\d+)/.exec(js); if (m) return { kind: 'number', dec: +m[1], sep: +m[2] };
    return null;
  }

  /* =====================================================================
     Lecture des champs existants (pdf-lib)
     ===================================================================== */
  const cssColor = c => {
    if (!c || !c.length) return null; const h = v => Math.round(clamp(v, 0, 1) * 255);
    if (c.length === 1) return `rgb(${h(c[0])},${h(c[0])},${h(c[0])})`;
    if (c.length === 3) return `rgb(${h(c[0])},${h(c[1])},${h(c[2])})`;
    if (c.length === 4) { const k = 1 - c[3]; return `rgb(${h((1 - c[0]) * k)},${h((1 - c[1]) * k)},${h((1 - c[2]) * k)})`; }
    return null;
  };
  async function parseExisting(bytes) {
    await P.ensureLibs();
    const L = PDFLib, doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
    const out = { bytes, fields: [] };
    let form; try { form = doc.getForm(); } catch { return out; }
    const pages = doc.getPages(), byDict = new Map();
    pages.forEach((pg, i) => { const an = pg.node.Annots(); if (an) for (let j = 0; j < an.size(); j++) { const d = doc.context.lookupMaybe(an.get(j), L.PDFDict); if (d) byDict.set(d, i); } });
    let n = 0;
    for (const fld of form.getFields()) {
      try {
        const name = fld.getName(); let type = null;
        if (fld instanceof L.PDFTextField) type = 'text'; else if (fld instanceof L.PDFCheckBox) type = 'check';
        else if (fld instanceof L.PDFRadioGroup) type = 'radio'; else if (fld instanceof L.PDFDropdown) type = 'dropdown';
        else if (fld instanceof L.PDFOptionList) type = 'list'; else if (fld instanceof L.PDFButton) type = 'button'; else if (fld instanceof L.PDFSignature) type = 'sig';
        if (!type) continue;
        const f = { key: 'e:' + name, name, type, created: false, readOnly: fld.isReadOnly(), required: fld.isRequired(), widgets: [], size: 0, color: '#000000', bg: null, bc: null, bw: 1, options: [], tip: '' };
        const dict = fld.acroField.dict;
        const tu = dict.lookupMaybe(L.PDFName.of('TU'), L.PDFString, L.PDFHexString); if (tu) f.tip = tu.decodeText();
        if (type === 'text') { f.multiline = fld.isMultiline(); f.password = fld.isPassword(); f.maxLen = fld.getMaxLength() || 0; f.comb = fld.isCombed(); f.value0 = fld.getText() || ''; f.align = ['left', 'center', 'right'][fld.getAlignment()] || 'left'; }
        else if (type === 'check') f.value0 = fld.isChecked();
        else if (type === 'radio') { f.value0 = fld.getSelected() || ''; f.options = fld.getOptions(); }
        else if (type === 'dropdown') { f.options = fld.getOptions(); f.value0 = fld.getSelected()[0] || ''; f.editable = fld.isEditable && fld.isEditable(); }
        else if (type === 'list') { f.options = fld.getOptions(); f.value0 = fld.getSelected(); }
        else if (type === 'button') f.label = '';
        // format (JavaScript Acrobat)
        try {
          const aa = dict.lookupMaybe(L.PDFName.of('AA'), L.PDFDict), fa = aa && aa.lookupMaybe(L.PDFName.of('F'), L.PDFDict);
          const js = fa && fa.lookup(L.PDFName.of('JS')); const txt = js && (js.decodeText ? js.decodeText() : js.getContents ? new TextDecoder().decode(L.decodePDFRawStream ? L.decodePDFRawStream(js).decode() : js.getContents()) : '');
          const fm = txt && fmtFromJs(txt); if (fm) f.fmt = fm;
        } catch { }
        if (type === 'text' && !f.fmt && /(^|[_\s.-])date($|[_\s.-])|^date/i.test(name)) f.fmt = { kind: 'date', pat: 'dd/mm/yyyy' };
        for (const w of fld.acroField.getWidgets()) {
          const pi = byDict.get(w.dict); if (pi == null) continue;
          const r = w.getRectangle();
          const view = S.pages[pi] ? S.pages[pi].view : [0, 0, pages[pi].getWidth(), pages[pi].getHeight()];
          const wd = { pageIdx: pi, x: r.x - view[0], y: view[3] - (r.y + r.height), w: r.width, h: r.height };
          if (type === 'radio' || type === 'check') { const ov = w.getOnValue(); wd.opt = ov ? ov.decodeText() : 'Yes'; }
          const ac = w.getAppearanceCharacteristics();
          if (ac) { f.bc = f.bc || cssColor(ac.getBorderColor()); f.bg = f.bg || cssColor(ac.getBackgroundColor()); if (type === 'button' && ac.getCaptions() && ac.getCaptions().normal) f.label = ac.getCaptions().normal; }
          const bs = w.getBorderStyle(); if (bs && bs.getWidth && bs.getWidth() != null) f.bw = bs.getWidth();
          const da = w.getDefaultAppearance() || fld.acroField.getDefaultAppearance() || '';
          const sm = /([\d.]+)\s+Tf/.exec(da); if (sm) f.size = parseFloat(sm[1]);
          const cm = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/.exec(da); if (cm) f.color = cssColor([+cm[1], +cm[2], +cm[3]]);
          else { const gm = /([\d.]+)\s+g\b/.exec(da); if (gm) f.color = cssColor([+gm[1]]); }
          f.widgets.push(wd);
        }
        if (!f.widgets.length) continue;
        f.order = n++; out.fields.push(f);
      } catch (e) { console.warn('Champ ignoré', e); }
    }
    return out;
  }
  function ensureInfo() {
    if (!S.open) return Promise.resolve({ fields: [] });
    if (INFO && INFO.bytes === S.bytes) return Promise.resolve(INFO);
    if (INFO_P && INFO_P.bytes === S.bytes) return INFO_P.p;
    const bytes = S.bytes, p = parseExisting(bytes).then(i => { if (S.bytes === bytes) INFO = i; return i; }).catch(e => { console.warn('Formulaire illisible', e); return { bytes, fields: [] }; });
    INFO_P = { bytes, p }; return p;
  }

  /* ---------- Modèle unifié ---------- */
  const pageIdxOf = id => S.pages.findIndex(p => p.id === id);
  function createdModel(c) {
    const pi = pageIdxOf(c.page);
    return { ...c, key: 'c:' + c.id, created: true, ref: c, widgets: pi < 0 ? [] : [{ pageIdx: pi, x: c.x, y: c.y, w: c.w, h: c.h, opt: c.opt }] };
  }
  const allFields = () => [...((INFO && INFO.bytes === S.bytes) ? INFO.fields : []), ...F.created.map(createdModel)];
  const findField = key => allFields().find(f => f.key === key);
  function getVal(f) {
    if (f.created) {
      if (f.type === 'radio') return f.value || '';
      return f.value == null ? (f.type === 'check' ? false : f.type === 'list' ? [] : '') : f.value;
    }
    return f.key in F.V ? F.V[f.key] : f.value0;
  }
  function setVal(f, v) {
    if (f.created) {
      if (f.type === 'radio') F.created.forEach(c => { if (c.type === 'radio' && c.name === f.name) c.value = v; });
      else f.ref.value = v;
    } else F.V[f.key] = v;
  }
  const emptyVal = f => f.type === 'check' ? false : f.type === 'list' ? [] : '';
  const isFilled = f => { const v = getVal(f); return Array.isArray(v) ? v.length > 0 : f.type === 'check' ? !!v : v !== '' && v != null; };
  const fillable = f => !['button', 'sig'].includes(f.type);

  /* ---------- Historique ---------- */
  P.history.addProvider('forms', () => JSON.parse(JSON.stringify({ c: F.created, v: F.V })), v => { F.created = JSON.parse(JSON.stringify(v.c || [])); F.V = JSON.parse(JSON.stringify(v.v || {})); if (F.sel && !findField(F.sel)) F.sel = null; setTimeout(() => { renderAll(); panelRefresh(); }, 0); });
  const commit = (label, co) => P.history.commit(label, co ? { coalesce: co } : undefined);

  /* =====================================================================
     Style
     ===================================================================== */
  const css = document.createElement('style'); css.id = 'pf-style';
  css.textContent = `
.pf-layer { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }
.pf-w { position: absolute; box-sizing: border-box; pointer-events: auto; }
.pf-c { box-sizing: border-box; width: 100%; height: 100%; margin: 0; padding: 0 2px; border: 1px solid #8a949b; background: #fff; color: #000; font-family: Helvetica, Arial, sans-serif; outline: none; display: block; border-radius: 0; min-width: 0; min-height: 0; line-height: 1.15; }
textarea.pf-c { padding: 2px; resize: none; overflow: auto; }
select.pf-c { padding: 0; }
.pf-hl .pf-c { background-image: linear-gradient(rgba(38,239,197,.22), rgba(38,239,197,.22)); }
.pf-c:focus, .pf-w:focus-within .pf-c { outline: 2px solid #0b8f78; outline-offset: 0; }
.pf-c:disabled, .pf-c[readonly], .pf-ro { background-color: #eceff1 !important; color: #5c676d; }
.pf-req:not(.pf-filled) .pf-c { outline: 1.5px dashed #d64545; outline-offset: -1px; }
.pf-bad .pf-c { outline: 2px solid #d64545; }
.pf-check, .pf-radio, .pf-sig, .pf-btn { display: flex; align-items: center; justify-content: center; cursor: pointer; user-select: none; padding: 0; }
.pf-radio { border-radius: 50%; }
.pf-check svg, .pf-radio i { display: none; }
.pf-on svg { display: block; }
.pf-radio i { width: 55%; height: 55%; border-radius: 50%; background: currentColor; }
.pf-on i { display: block; }
.pf-sig { color: #5c676d; font-size: 11px; border-style: dashed; }
.pf-sig.pf-signed { background: transparent !important; background-image: none !important; border-color: transparent; color: transparent; }
.pf-btn { background: #e8edf0; font-size: 12px; font-weight: 600; }
.pf-flash .pf-c { animation: pfflash .5s ease 4; }
@keyframes pfflash { 50% { outline: 3px solid #26efc5; background-color: #b9fbea; } }
.pf-edit .pf-c { pointer-events: none; }
.pf-edit .pf-w { cursor: move; outline: 1px dashed #0b8f78; }
.pf-edit .pf-w.pf-ex { cursor: default; }
.pf-edit .pf-w.pf-sel { outline: 2px solid #0b8f78; z-index: 3; }
.pf-prev { position: absolute; box-sizing: border-box; border: 2px dashed #0b8f78; background: rgba(38,239,197,.28); pointer-events: none; }
.pf-lab { position: absolute; left: 0; bottom: 100%; font: 600 9px/1.2 Arial, sans-serif; background: #0b8f78; color: #fff; padding: 1px 4px; white-space: nowrap; pointer-events: none; display: none; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
.pf-edit .pf-sel .pf-lab { display: block; }
.pf-h { position: absolute; width: 8px; height: 8px; background: #fff; border: 1.5px solid #0b8f78; box-sizing: border-box; z-index: 4; }
.pf-panel .pf-sec { font-weight: 600; margin: 12px 0 6px; }
.pf-panel .pf-row { display: flex; flex-direction: column; gap: 3px; margin: 6px 0; font-size: 12px; }
.pf-panel .pf-row.inl { flex-direction: row; align-items: center; gap: 8px; }
.pf-panel input[type=text], .pf-panel input[type=number], .pf-panel select, .pf-panel textarea { font: inherit; padding: 4px 6px; border: 1px solid var(--ui-border); border-radius: 6px; background: var(--ui-bg); color: var(--ui-fg); min-width: 0; }
.pf-panel .pf-btns { display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0; }
.pf-panel button.pf-b { font: inherit; padding: 5px 10px; border: 1px solid var(--ui-border); background: var(--ui-bg); color: var(--ui-fg); border-radius: 6px; cursor: pointer; }
.pf-panel button.pf-b:hover { background: var(--ui-hover); }
.pf-panel .pf-it { display: flex; align-items: center; gap: 6px; padding: 5px 6px; border-radius: 6px; cursor: pointer; }
.pf-panel .pf-it:hover { background: var(--ui-hover); }
.pf-panel .pf-it.on { background: var(--brand-soft); }
.pf-panel .pf-it small { color: var(--ui-fg-2); margin-left: auto; white-space: nowrap; }
.pf-panel .pf-it .pf-dot { width: 8px; height: 8px; border-radius: 50%; background: #c5ccd0; flex: none; }
.pf-panel .pf-it .pf-dot.f { background: #0b8f78; }
.pf-panel .pf-warn { color: #d64545; font-size: 12px; }
.pf-det { display: grid; grid-template-columns: auto 1fr 120px auto; gap: 6px 10px; align-items: center; max-height: 50vh; overflow: auto; }
`;
  document.head.append(css);

  /* =====================================================================
     Calques sur les pages
     ===================================================================== */
  const editMode = () => String(S.tool || '').startsWith('form-');
  const FONTFAM = { Helvetica: 'Helvetica, Arial, sans-serif', Times: '"Times New Roman", Times, serif', Courier: '"Courier New", Courier, monospace' };
  const CHECK_SVG = '<svg viewBox="0 0 24 24" width="80%" height="80%" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
  const autoSize = (f, wd) => f.size > 0 ? f.size : f.multiline ? 11 : clamp(wd.h * .62, 6, 12);

  async function renderPage(p) {
    if (!p || !p.layers) return;
    const tok = p._pfTok = (p._pfTok || 0) + 1;
    await ensureInfo();
    if (tok !== p._pfTok || !p.layers) return;
    $$('.pf-layer', p.layers.ui).forEach(n => n.remove());
    const edit = editMode();
    const layer = el('div', { class: 'pf-layer' + (edit ? ' pf-edit' : '') + (F.hl ? ' pf-hl' : '') });
    for (const f of allFields()) for (const wd of f.widgets) if (wd.pageIdx === p.index) layer.append(buildWidget(f, wd, p, edit));
    for (const c of F.prev || []) if (c.page === p.index) layer.append(el('div', { class: 'pf-prev' + (c.type === 'check' ? ' chk' : ''), style: `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px` }));
    p.layers.ui.append(layer);
  }
  const renderAll = () => S.pages.forEach(p => p.layers && renderPage(p));
  const wKey = (f, wd) => f.key + '|' + (wd.opt == null ? '' : wd.opt) + '|' + wd.pageIdx + '|' + Math.round(wd.x) + ',' + Math.round(wd.y);

  function buildWidget(f, wd, p, edit) {
    const w = el('div', { class: 'pf-w' + (f.created ? '' : ' pf-ex') + (f.required ? ' pf-req' : '') + (isFilled(f) ? ' pf-filled' : '') + (edit && F.sel === f.key ? ' pf-sel' : ''), tabindex: '-1' });
    w.dataset.fk = f.key; w.dataset.wk = wKey(f, wd);
    w.style.cssText = `left:${wd.x}px;top:${wd.y}px;width:${wd.w}px;height:${wd.h}px`;
    ['pointerdown', 'pointerup', 'dblclick'].forEach(t => w.addEventListener(t, e => e.stopPropagation()));
    const size = autoSize(f, wd), val = getVal(f);
    const base = `font-size:${size}px;color:${f.color || '#000'};font-family:${FONTFAM[f.font] || FONTFAM.Helvetica};` +
      (f.bg ? `background-color:${f.bg};` : '') + (f.bc && f.bw > 0 ? `border:${f.bw}px solid ${f.bc};` : f.created ? (f.bw > 0 ? `border:${f.bw}px solid ${f.bc || '#000'};` : 'border:0;') : 'border-color:rgba(0,0,0,.25);');
    let c; const ro = f.readOnly;
    const upd = v => { setVal(f, v); syncField(f); commit('Remplir « ' + f.name + ' »', 'ffill-' + f.key); };
    if (f.type === 'text' || f.type === 'date') {
      c = f.multiline ? el('textarea', { class: 'pf-c', spellcheck: 'false' }) : el('input', { class: 'pf-c', type: f.password ? 'password' : 'text', autocomplete: 'off', spellcheck: 'false' });
      c.value = val; if (f.maxLen) c.maxLength = f.maxLen; if (f.align) c.style.textAlign = f.align;
      if (f.fmt && f.fmt.kind === 'date') c.placeholder = patLabel(f.fmt.pat);
      c.addEventListener('input', () => { setVal(f, c.value); syncField(f, c); commit('Remplir « ' + f.name + ' »', 'ffill-' + f.key); });
      c.addEventListener('blur', () => {
        if (!f.fmt) return; const r = applyFormat(f.fmt, c.value);
        w.classList.toggle('pf-bad', !r.ok); c.title = r.ok ? (f.tip || '') : r.msg;
        if (r.ok && r.v !== c.value) { c.value = r.v; upd(r.v); }
      });
      if (f.fmt && f.fmt.kind === 'date' && !ro) c.addEventListener('dblclick', () => openDatePicker(f, c, upd));
      if (ro) c.readOnly = true;
    } else if (f.type === 'check') {
      c = el('div', { class: 'pf-c pf-check' + (val ? ' pf-on' : ''), role: 'checkbox', 'aria-checked': String(!!val), tabindex: '0', html: CHECK_SVG });
      const tg = () => { if (ro) return; upd(!getVal(f)); };
      c.addEventListener('click', tg); c.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); tg(); } });
    } else if (f.type === 'radio') {
      const on = val === wd.opt;
      c = el('div', { class: 'pf-c pf-radio' + (on ? ' pf-on' : ''), role: 'radio', 'aria-checked': String(on), tabindex: '0' }, [el('i')]);
      const tg = () => { if (ro) return; upd(wd.opt); };
      c.addEventListener('click', tg); c.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); tg(); } });
    } else if (f.type === 'dropdown') {
      c = el('select', { class: 'pf-c' }, [el('option', { value: '' }, ['']), ...f.options.map(o => el('option', { value: o }, [o]))]);
      if (val && !f.options.includes(val)) c.append(el('option', { value: val }, [val]));
      c.value = val; if (ro) c.disabled = true;
      c.addEventListener('change', () => upd(c.value));
    } else if (f.type === 'list') {
      c = el('select', { class: 'pf-c', multiple: '' }, f.options.map(o => el('option', { value: o }, [o])));
      [...c.options].forEach(o => o.selected = (val || []).includes(o.value)); if (ro) c.disabled = true;
      c.addEventListener('change', () => upd([...c.selectedOptions].map(o => o.value)));
    } else if (f.type === 'button') {
      c = el('button', { class: 'pf-c pf-btn', type: 'button' }, [f.label || f.name]);
      c.addEventListener('click', () => { if (edit) return; if (f.action === 'reset') clearForm(); else if (f.action === 'print') printNoFrames(); });
    } else {
      c = el('div', { class: 'pf-c pf-sig', tabindex: '0', role: 'button' }, [ic('pe-sign'), el('span', { style: 'margin-left:4px' }, ['Cliquer pour signer'])]);
      if (hasSignatureOn(f, wd)) c.classList.add('pf-signed');
      const go = () => { if (!ro && !edit) signField(f, wd, p); };
      c.addEventListener('click', go); c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    }
    c.style.cssText += ';' + base;
    if (f.type === 'sig') c.style.cssText += 'font-size:11px;';
    if (f.tip) c.title = f.tip;
    if (ro) w.classList.add('pf-ro');
    c.dataset.wk = w.dataset.wk;
    if (edit) c.tabIndex = -1;
    else c.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); stepFrom(f, wd, e.shiftKey ? -1 : 1); } });
    w.append(c, el('span', { class: 'pf-lab' }, [f.name]));
    if (edit) {
      w.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); selectField(f.key); if (f.created) startDrag(e, f, wd, p, 'move'); });
      if (F.sel === f.key && f.created) for (const hn of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
        const hh = el('span', { class: 'pf-h' }); const px = hn.includes('w') ? 0 : hn.includes('e') ? 100 : 50, py = hn.includes('n') ? 0 : hn.includes('s') ? 100 : 50;
        hh.style.cssText = `left:calc(${px}% - 4px);top:calc(${py}% - 4px);cursor:${hn}-resize`;
        hh.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); startDrag(e, f, wd, p, hn); });
        w.append(hh);
      }
    }
    return w;
  }

  /** Met à jour tous les contrôles d'un même champ (autres widgets, autres pages) */
  function syncField(f, from) {
    const fm = findField(f.key) || f, val = getVal(fm);
    $$('.pf-w').forEach(w => {
      if (w.dataset.fk !== f.key) return;
      w.classList.toggle('pf-filled', isFilled(fm));
      const c = w.querySelector('.pf-c'); if (!c || c === from) return;
      if (fm.type === 'check') { c.classList.toggle('pf-on', !!val); c.setAttribute('aria-checked', String(!!val)); }
      else if (fm.type === 'radio') { const wk = c.dataset.wk.split('|')[1]; c.classList.toggle('pf-on', val === wk); c.setAttribute('aria-checked', String(val === wk)); }
      else if (fm.type === 'list') [...c.options].forEach(o => o.selected = (val || []).includes(o.value));
      else if ('value' in c) c.value = val;
    });
    if (fm.type === 'radio' && fm.created) $$('.pf-w').forEach(w => { const o = findField(w.dataset.fk); if (o && o.type === 'radio' && o.name === fm.name && o.key !== fm.key) syncField(o, from); });
    panelRefresh(true);
  }

  function openDatePicker(f, c, upd) {
    const d = el('input', { type: 'date', style: 'position:fixed;opacity:0;pointer-events:none;left:50%;top:50%' });
    document.body.append(d); const cur = parseDate(c.value); if (cur) d.value = `${cur.y}-${String(cur.m).padStart(2, '0')}-${String(cur.d).padStart(2, '0')}`;
    d.addEventListener('change', () => { const o = parseDate(d.value); if (o) { const v = fmtDate(o, f.fmt.pat); c.value = v; upd(v); } d.remove(); });
    d.addEventListener('blur', () => setTimeout(() => d.remove(), 300));
    try { d.showPicker(); } catch { d.remove(); }
  }

  /* ---------- Signature ---------- */
  const sigAnnots = () => P.annots.raw().filter(a => a.type === 'image' && a.sig);
  function hasSignatureOn(f, wd) {
    const pg = S.pages[wd.pageIdx]; if (!pg) return false;
    return sigAnnots().some(a => a.page === pg.id && a.x + a.w / 2 >= wd.x && a.x + a.w / 2 <= wd.x + wd.w && a.y + a.h / 2 >= wd.y && a.y + a.h / 2 <= wd.y + wd.h);
  }
  async function signField(f, wd, p) {
    const before = new Set(sigAnnots().map(a => a.id));
    await P.signatureDialog();
    const a = sigAnnots().find(x => !before.has(x.id)); if (!a) return;
    const pg = S.pages[wd.pageIdx], k = Math.min((wd.w - 4) / a.w, (wd.h - 4) / a.h, 1.5), w = a.w * k, h = a.h * k;
    P.annots.update([a.id], { page: pg.id, w, h, x: wd.x + (wd.w - w) / 2, y: wd.y + (wd.h - h) / 2 });
    F.V[f.key] = true; commit('Signer « ' + f.name + ' »'); renderPage(pg);
  }

  /* ---------- Ordre de tabulation et navigation ---------- */
  function tabItems() {
    const items = [], seenRadio = new Set();
    for (const f of allFields()) {
      if (f.readOnly || f.type === 'button') continue;
      for (const wd of f.widgets) {
        if (f.type === 'radio') { if (seenRadio.has(f.type + f.name)) continue; const sel = f.widgets.find(x => x.opt === getVal(f)); if (sel && sel !== wd) continue; seenRadio.add(f.type + f.name); }
        items.push({ f, wd });
      }
    }
    items.sort((a, b) => a.wd.pageIdx - b.wd.pageIdx || (Math.abs(a.wd.y - b.wd.y) > 4 ? a.wd.y - b.wd.y : a.wd.x - b.wd.x));
    return items;
  }
  function stepFrom(f, wd, dir) {
    const items = tabItems(); let i = items.findIndex(t => t.f.key === f.key && (t.wd === wd || (t.wd.pageIdx === wd.pageIdx && t.wd.x === wd.x && t.wd.y === wd.y)));
    if (i < 0) i = dir > 0 ? -1 : items.length;
    const nx = items[(i + dir + items.length) % items.length]; if (nx) focusItem(nx.f, nx.wd);
  }
  async function focusItem(f, wd) {
    const sel = `.pf-w[data-wk="${CSS.escape(wKey(f, wd))}"] .pf-c`;
    if (S.cur !== wd.pageIdx || !S.pages[wd.pageIdx].layers) P.goToPage(wd.pageIdx);
    let c = null;
    for (let i = 0; i < 40 && !c; i++) { const pg = S.pages[wd.pageIdx]; c = pg && pg.layers && pg.layers.ui.querySelector(sel); if (!c) await sleep(60); }
    if (!c) return false;
    c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'center', inline: 'nearest' });
    if (c.select && c.tagName !== 'SELECT') try { c.select(); } catch { }
    return true;
  }
  async function jumpTo(f) {
    const wd = f.widgets[0]; if (!wd) return;
    if (editMode()) { selectField(f.key); P.goToPage(wd.pageIdx); await sleep(200); const w = document.querySelector(`.pf-w[data-fk="${CSS.escape(f.key)}"]`); if (w) w.scrollIntoView({ block: 'center' }); }
    else focusItem(f, wd);
  }

  /* ---------- Sélection, déplacement, redimensionnement (champs créés) ---------- */
  function selectField(key) { F.sel = key; renderAll(); panelRefresh(); }
  function startDrag(e, f, wd, p, mode) {
    const c = f.ref, pt0 = P.clientToPage(p, e.clientX, e.clientY), r0 = { x: c.x, y: c.y, w: c.w, h: c.h };
    let moved = false;
    const wEl = e.currentTarget.closest ? e.currentTarget.closest('.pf-w') : e.currentTarget;
    const mv = ev => {
      const pt = P.clientToPage(p, ev.clientX, ev.clientY), dx = pt.x - pt0.x, dy = pt.y - pt0.y; if (Math.abs(dx) + Math.abs(dy) > .5) moved = true;
      let { x, y, w, h } = r0; const MIN = 8;
      if (mode === 'move') { x = clamp(x + dx, 0, p.w - w); y = clamp(y + dy, 0, p.h - h); }
      else {
        if (mode.includes('e')) w = Math.max(MIN, w + dx); if (mode.includes('s')) h = Math.max(MIN, h + dy);
        if (mode.includes('w')) { const nw = Math.max(MIN, w - dx); x += w - nw; w = nw; } if (mode.includes('n')) { const nh = Math.max(MIN, h - dy); y += h - nh; h = nh; }
      }
      Object.assign(c, { x, y, w, h }); if (wEl) wEl.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (moved) { commit(mode === 'move' ? 'Déplacer le champ' : 'Redimensionner le champ'); renderAll(); panelRefresh(); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }

  /* =====================================================================
     Création de champs
     ===================================================================== */
  const allNames = () => new Set(allFields().map(f => f.name));
  function uniqueName(base) { const n = allNames(); let i = 1; while (n.has(base + i)) i++; return base + i; }
  function addField(type, pageIdx, x, y, w, h, extra = {}) {
    const pg = S.pages[pageIdx], T = TYPES[type];
    const c = {
      id: uid(), type, page: pg.id, x, y, w: w || T.w, h: h || T.h, name: uniqueName(T.base), value: type === 'check' ? false : type === 'list' ? [] : '',
      font: 'Helvetica', size: 0, color: '#000000', bw: 1, bc: '#000000', bg: type === 'button' ? '#e8edf0' : '#ffffff', required: false, readOnly: false, maxLen: 0, tip: ''
    };
    if (type === 'text') c.multiline = c.h > 40;
    if (type === 'radio') c.opt = 'Choix1';
    if (type === 'list' || type === 'dropdown') c.options = ['Option 1', 'Option 2', 'Option 3'];
    if (type === 'button') { c.label = 'Bouton'; c.action = 'none'; }
    if (type === 'date') c.fmt = { kind: 'date', pat: 'dd/mm/yyyy' };
    Object.assign(c, extra);
    F.created.push(c); return c;
  }
  const sameGroupOpt = c => { const n = F.created.filter(x => x.type === 'radio' && x.name === c.name && x !== c).map(x => x.opt); let i = 1, o = 'Choix' + i; while (n.includes(o)) o = 'Choix' + (++i); return o; };

  Object.keys(TYPES).forEach(type => {
    const T = TYPES[type]; let st = null;
    P.registerTool({
      id: 'form-' + type, label: T.label, icon: T.icon, tab: 'forms', group: 'Créer un champ', cursor: 'crosshair', draw: true, order: 20 + Object.keys(TYPES).indexOf(type),
      activate() { P.hint(`<b>${T.label} :</b> cliquez ou tracez un rectangle sur la page pour créer le champ.`); P.showPanel('forms'); setTimeout(renderAll, 0); },
      deactivate() { P.hint(null); setTimeout(renderAll, 0); },
      onPointerDown(e, ctx) { st = { p0: ctx.pt }; return true; },
      onPointerMove(e, ctx) {
        if (!st) return; const a = st.p0, b = ctx.pt, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y); st.box = { x, y, w, h };
        P.setDraft(ctx.p, P.svg('rect', { x, y, width: w, height: h, fill: 'rgba(38,239,197,.2)', stroke: '#0b8f78', 'stroke-dasharray': '4 3' }));
      },
      onPointerUp(e, ctx) {
        P.setDraft(ctx.p, null); const b = st && st.box; st = null;
        let x, y, w, h;
        if (b && b.w > 6 && b.h > 6) ({ x, y, w, h } = b); else { w = T.w; h = T.h; x = clamp(ctx.pt.x - 4, 0, ctx.p.w - w); y = clamp(ctx.pt.y - h / 2, 0, ctx.p.h - h); }
        if (type === 'check' || type === 'radio') { const s = Math.min(w, h); w = h = s; }
        const extra = {}; const c = addField(type, ctx.p.index, x, y, w, h, extra);
        if (type === 'radio' && F.sel) { const cur = findField(F.sel); if (cur && cur.created && cur.type === 'radio') { c.name = cur.name; c.opt = sameGroupOpt(c); c.value = cur.value; } }
        commit('Créer un champ « ' + c.name + ' »'); F.sel = 'c:' + c.id; P.setTool('form-edit'); renderAll(); panelRefresh();
      }
    });
  });
  P.registerTool({
    id: 'form-edit', label: 'Modifier les champs', icon: 'pe-cursor', tab: 'forms', group: 'Créer un champ', order: 19, cursor: '',
    activate() { P.hint('<b>Modifier les champs :</b> cliquez un champ pour le sélectionner, glissez-le ou ses poignées ; Suppr pour le supprimer. Les champs du PDF d’origine ne peuvent qu’être supprimés.'); P.showPanel('forms'); setTimeout(renderAll, 0); },
    deactivate() { P.hint(null); setTimeout(renderAll, 0); },
    onPointerDown() { if (F.sel) { F.sel = null; renderAll(); panelRefresh(); } return false; }
  });
  window.addEventListener('keydown', e => {
    if (!S.open || S.tool !== 'form-edit' || !F.sel || e.target.closest('input,textarea,select,[contenteditable]') || document.querySelector('.dlg-back')) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); deleteSelected(); }
    else if (e.key.startsWith('Arrow')) {
      const f = findField(F.sel); if (!f || !f.created) return; e.preventDefault(); e.stopImmediatePropagation();
      const d = e.shiftKey ? 10 : 1; if (e.key === 'ArrowLeft') f.ref.x -= d; if (e.key === 'ArrowRight') f.ref.x += d; if (e.key === 'ArrowUp') f.ref.y -= d; if (e.key === 'ArrowDown') f.ref.y += d;
      commit('Déplacer le champ', 'fmove-' + f.key); renderAll();
    }
  }, true);

  async function deleteSelected() {
    const f = F.sel && findField(F.sel); if (!f) return;
    if (f.created) { F.created = F.created.filter(c => 'c:' + c.id !== f.key); F.sel = null; commit('Supprimer le champ « ' + f.name + ' »'); renderAll(); panelRefresh(); }
    else {
      const ok = await dialog({ title: 'Supprimer le champ', body: `<p style="line-height:1.55">Supprimer définitivement le champ « ${esc(f.name)} » du PDF ?</p>`, buttons: [{ label: 'Annuler', value: false }, { label: 'Supprimer', primary: true, value: true }] }); if (!ok) return;
      await P.exec('Supprimer le champ « ' + f.name + ' »', async doc => { const form = doc.getForm(); const fld = form.getFieldMaybe(f.name); if (fld) dropField(doc, form, fld); });
      delete F.V[f.key]; F.sel = null; INFO = null; await ensureInfo(); renderAll(); panelRefresh();
    }
  }
  function duplicateSelected() {
    const f = F.sel && findField(F.sel); if (!f || !f.created) { P.toast('Sélectionnez d’abord un champ créé avec Plume.'); return; }
    const c = JSON.parse(JSON.stringify(f.ref)); c.id = uid(); c.x = Math.min(c.x + 12, (S.pages[pageIdxOf(c.page)].w - c.w)); c.y += 12;
    if (c.type === 'radio') c.opt = sameGroupOpt(c); else c.name = uniqueName(TYPES[c.type === 'date' ? 'date' : c.type].base);
    F.created.push(c); F.sel = 'c:' + c.id; commit('Dupliquer le champ'); renderAll(); panelRefresh();
  }

  /* =====================================================================
     Panneau « Champs » : liste + propriétés
     ===================================================================== */
  let panelBox = null, listBox = null, propBox = null, propFor = null;
  const typeIcon = f => (TYPES[f.type] || TYPES.text).icon;
  function panelRefresh(listOnly) { if (S.side !== 'forms' || !panelBox || !panelBox.isConnected) return; drawList(); if (!listOnly || propFor !== F.sel) drawProps(); }
  P.registerPanel({
    id: 'forms', title: 'Champs de formulaire', icon: 'text-cursor-input', order: 40,
    async render(box) {
      panelBox = box; box.classList.add('pf-panel');
      box.append(el('div', { class: 'pf-btns' }, [
        el('button', { class: 'pf-b', onclick: () => toggleHl() }, ['Surligner']), el('button', { class: 'pf-b', onclick: flash }, ['Afficher les champs'])]),
        listBox = el('div', { class: 'pf-list' }), propBox = el('div'));
      await ensureInfo(); drawList(); drawProps();
    }
  });
  function drawList() {
    if (!listBox) return; listBox.textContent = '';
    const fs = allFields();
    listBox.append(el('div', { class: 'pf-sec' }, [`Champs (${fs.length})`]));
    if (!fs.length) listBox.append(el('p', { class: 'pe-hintp' }, ['Aucun champ. Créez-en depuis l’onglet « Formulaires » ou lancez la détection automatique.']));
    for (const f of fs) {
      const wd = f.widgets[0];
      listBox.append(el('div', { class: 'pf-it' + (F.sel === f.key ? ' on' : ''), title: f.tip || f.name, onclick: () => jumpTo(f) }, [
        el('span', { class: 'pf-dot' + (isFilled(f) ? ' f' : '') }), ic(typeIcon(f)), el('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, [f.name + (f.required ? ' *' : '')]),
        el('small', {}, [(f.readOnly ? 'lecture seule · ' : '') + 'p. ' + (wd ? wd.pageIdx + 1 : '?')])]));
    }
  }
  function drawProps() {
    if (!propBox) return; propBox.textContent = ''; propFor = F.sel;
    const f = F.sel && findField(F.sel); if (!f) return;
    propBox.append(el('div', { class: 'pf-sec' }, ['Propriétés : ' + (TYPES[f.type] || {}).label]));
    if (!f.created) {
      propBox.append(el('p', { class: 'pe-hintp' }, ['Champ du PDF d’origine : ' + f.name + (f.required ? ' · obligatoire' : '') + (f.readOnly ? ' · lecture seule' : '') + '.']),
        el('div', { class: 'pf-btns' }, [el('button', { class: 'pf-b', onclick: deleteSelected }, ['Supprimer le champ'])])); return;
    }
    const c = f.ref, row = (label, input, inl) => el('label', { class: 'pf-row' + (inl ? ' inl' : '') }, inl ? [input, label] : [label, input]);
    const patch = (k, v, rerender = true) => { c[k] = v; commit('Propriétés du champ', 'fprop-' + c.id); if (rerender) renderAll(); drawList(); };
    const txt = (k, label, o = {}) => row(label, el('input', { type: 'text', value: c[k] == null ? '' : c[k], oninput: e => patch(k, e.target.value), ...o }));
    const chk = (k, label) => row(label, el('input', { type: 'checkbox', checked: !!c[k], onchange: e => patch(k, e.target.checked) }), true);
    const num = (k, label, min, max) => row(label, el('input', { type: 'number', min, max, value: c[k] || 0, oninput: e => patch(k, Math.max(min, +e.target.value || 0)) }));
    const col = (k, label) => row(label, el('input', { type: 'color', value: c[k] || '#000000', oninput: e => patch(k, e.target.value) }));
    const warn = el('div', { class: 'pf-warn' });
    propBox.append(row('Nom', el('input', {
      type: 'text', value: c.type === 'radio' ? c.name : c.name, oninput: e => {
        const v = e.target.value.replace(/\./g, '_').trim(); if (!v) { warn.textContent = 'Le nom est obligatoire.'; return; }
        const clash = allFields().some(o => o.key !== f.key && o.name === v && !(c.type === 'radio' && o.type === 'radio' && o.created));
        if (clash) { warn.textContent = 'Ce nom existe déjà.'; return; }
        if (c.type === 'radio') { const old = c.name; F.created.forEach(o => { if (o.type === 'radio' && o.name === old) o.name = v; }); commit('Propriétés du champ', 'fprop-' + c.id); }
        else patch('name', v, false); warn.textContent = ''; renderAll(); drawList();
      }
    })), warn, txt('tip', 'Info-bulle'));
    if (c.type === 'radio') propBox.append(txt('opt', 'Valeur d’export de ce bouton'), row('Sélectionné par défaut', el('input', { type: 'checkbox', checked: c.value === c.opt, onchange: e => { const v = e.target.checked ? c.opt : ''; F.created.forEach(o => { if (o.type === 'radio' && o.name === c.name) o.value = v; }); commit('Propriétés du champ', 'fprop-' + c.id); renderAll(); } }), true));
    if (c.type === 'check') propBox.append(chk('value', 'Coché par défaut'));
    if (c.type === 'text' || c.type === 'date') {
      propBox.append(txt('value', 'Valeur par défaut'));
      if (c.type === 'text') propBox.append(chk('multiline', 'Plusieurs lignes'));
      propBox.append(num('maxLen', 'Longueur maximale (0 = illimitée)', 0, 5000));
      const opts = c.type === 'date' ? DATE_PATS.map(p => ['date:' + p, 'Date ' + patLabel(p)]) : [['', 'Aucun'], ['num:0', 'Nombre (0 décimale)'], ['num:2', 'Nombre (2 décimales)'], ...DATE_PATS.map(p => ['date:' + p, 'Date ' + patLabel(p)])];
      propBox.append(row('Format', el('select', { onchange: e => { c.fmt = fmtFromKey(e.target.value); commit('Propriétés du champ', 'fprop-' + c.id); renderAll(); } }, opts.map(([v, l]) => el('option', { value: v, selected: fmtKey(c.fmt) === v }, [l])))));
    }
    if (c.type === 'dropdown' || c.type === 'list') {
      propBox.append(row('Options (une par ligne)', el('textarea', { rows: 4, oninput: e => { c.options = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); commit('Propriétés du champ', 'fprop-' + c.id); renderAll(); } }, [(c.options || []).join('\n')])));
      propBox.append(txt('value', 'Valeur par défaut (une des options)', { oninput: e => { c.value = c.type === 'list' ? (e.target.value ? [e.target.value] : []) : e.target.value; commit('Propriétés du champ', 'fprop-' + c.id); renderAll(); }, value: Array.isArray(c.value) ? c.value[0] || '' : c.value }));
    }
    if (c.type === 'button') propBox.append(txt('label', 'Libellé'), row('Action', el('select', { onchange: e => patch('action', e.target.value) }, [['none', 'Aucune'], ['reset', 'Réinitialiser le formulaire'], ['print', 'Imprimer']].map(([v, l]) => el('option', { value: v, selected: c.action === v }, [l])))));
    if (['text', 'date', 'dropdown', 'list', 'button'].includes(c.type)) {
      propBox.append(row('Police', el('select', { onchange: e => patch('font', e.target.value) }, ['Helvetica', 'Times', 'Courier'].map(v => el('option', { value: v, selected: c.font === v }, [v])))), num('size', 'Taille (0 = automatique)', 0, 96), col('color', 'Couleur du texte'));
    }
    propBox.append(num('bw', 'Épaisseur de bordure', 0, 10), col('bc', 'Couleur de bordure'),
      row('Fond', el('div', { style: 'display:flex;gap:8px;align-items:center' }, [el('input', { type: 'color', value: c.bg || '#ffffff', oninput: e => patch('bg', e.target.value) }), el('label', { style: 'display:flex;gap:4px;align-items:center' }, [el('input', { type: 'checkbox', checked: !c.bg, onchange: e => patch('bg', e.target.checked ? '' : '#ffffff') }), 'Transparent'])])),
      chk('required', 'Obligatoire'), chk('readOnly', 'Lecture seule'),
      el('div', { class: 'pf-btns' }, [el('button', { class: 'pf-b', onclick: duplicateSelected }, ['Dupliquer']), el('button', { class: 'pf-b', onclick: deleteSelected }, ['Supprimer'])]));
  }

  /* =====================================================================
     Écriture dans le PDF (pdf-lib)
     ===================================================================== */
  let ANDIKA = null;
  async function makeFonts(doc) {
    const L = PDFLib, cache = {};
    const std = k => cache[k] || (cache[k] = doc.embedFont(L.StandardFonts[{ Helvetica: 'Helvetica', Times: 'TimesRoman', Courier: 'Courier' }[k] || 'Helvetica']));
    const andika = async () => cache.A || (cache.A = (async () => {
      if (!ANDIKA) ANDIKA = fetch('vendor/fonts/ttf/Andika-Regular.ttf').then(r => { if (!r.ok) throw new Error('Police Andika introuvable'); return r.arrayBuffer(); });
      doc.registerFontkit(fontkit); return doc.embedFont(await ANDIKA, { subset: false });
    })());
    /** police standard si elle sait écrire tout le texte, sinon Andika (accents, œ, €, ’, etc.) */
    return async (family, text) => {
      const f = await std(family), cs = new Set(f.getCharacterSet());
      return [...String(text || '')].every(ch => ch === '\n' || ch === '\r' || ch === '\t' || cs.has(ch.codePointAt(0))) ? f : andika();
    };
  }
  const lrgb = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; const n = parseInt(m[1], 16); return PDFLib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
  const textOf = v => Array.isArray(v) ? v.join('\n') : String(v == null ? '' : v);
  const hasChanges = () => F.created.length || Object.keys(F.V).length || F.noFrames;

  /** Retire un champ (même sans apparence, ce que form.removeField refuse) */
  function dropField(doc, form, fld) {
    try { form.removeField(fld); return; } catch { }
    const L = PDFLib, ws = fld.acroField.getWidgets().map(w => w.dict);
    for (const pg of doc.getPages()) { const an = pg.node.Annots(); if (!an) continue; for (let j = an.size() - 1; j >= 0; j--) { const d = doc.context.lookupMaybe(an.get(j), L.PDFDict); if (ws.includes(d)) an.remove(j); } }
    form.acroForm.removeField(fld.acroField);
  }
  /** Écrit champs créés et valeurs saisies dans le document pdf-lib */
  async function applyToDoc(doc) {
    const L = PDFLib, form = doc.getForm(), ctx = doc.context, fontFor = await makeFonts(doc), pages = doc.getPages(), dirty = [];
    const pg = id => { const i = pageIdxOf(id); return i < 0 ? null : { page: pages[i], view: S.pages[i].view }; };
    const rectOf = (c, view) => ({ x: view[0] + c.x, y: view[3] - (c.y + c.h), width: c.w, height: c.h });
    const avail = n => { let m = n, i = 2; while (form.getFieldMaybe(m)) m = n + '_' + i++; return m; };
    const js = (fld, fmt) => {
      if (!fmt) return; const code = fmt.kind === 'date' ? [`AFDate_FormatEx("${fmt.pat}");`, `AFDate_KeystrokeEx("${fmt.pat}");`] : [`AFNumber_Format(${fmt.dec}, ${fmt.sep}, 0, 0, "", true);`, `AFNumber_Keystroke(${fmt.dec}, ${fmt.sep}, 0, 0, "", true);`];
      const act = s => ctx.obj({ S: L.PDFName.of('JavaScript'), JS: L.PDFString.of(s) });
      fld.acroField.dict.set(L.PDFName.of('AA'), ctx.obj({ F: act(code[0]), K: act(code[1]) }));
    };
    const common = (fld, c) => {
      if (c.required) fld.enableRequired(); if (c.readOnly) fld.enableReadOnly();
      if (c.tip) fld.acroField.dict.set(L.PDFName.of('TU'), L.PDFHexString.fromText(c.tip));
    };
    const setDA = (fld, font, c) => {
      const col = lrgb(c.color) || L.rgb(0, 0, 0), da = `/${font.name} ${c.size || 0} Tf ${col.red.toFixed(3)} ${col.green.toFixed(3)} ${col.blue.toFixed(3)} rg`;
      fld.acroField.setDefaultAppearance(da); fld.acroField.getWidgets().forEach(w => w.setDefaultAppearance(da));
    };
    const look = (c, font) => ({ font, textColor: lrgb(c.color) || undefined, backgroundColor: c.bg ? lrgb(c.bg) : undefined, borderColor: c.bw > 0 ? lrgb(c.bc) : undefined, borderWidth: c.bw > 0 ? c.bw : 0 });

    /* 1. champs créés */
    const radios = new Map();
    for (const c of F.created) {
      const at = pg(c.page); if (!at) continue; const r = rectOf(c, at.view), name = c.type === 'radio' ? c.name : avail(c.name);
      if (c.type === 'radio') { (radios.get(c.name) || radios.set(c.name, []).get(c.name)).push(c); continue; }
      if (form.getFieldMaybe(name) && c.type !== 'radio') continue;
      if (c.type === 'text' || c.type === 'date') {
        const font = await fontFor(c.font, c.value), t = form.createTextField(name);
        if (c.multiline) t.enableMultiline(); if (c.maxLen) t.setMaxLength(c.maxLen);
        const v = c.maxLen ? String(c.value || '').slice(0, c.maxLen) : String(c.value || ''); if (v) t.setText(v);
        t.addToPage(at.page, { ...r, ...look(c, font) }); setDA(t, font, c); t.updateAppearances(font); common(t, c); js(t, c.fmt);
      } else if (c.type === 'check') {
        const k = form.createCheckBox(name); k.addToPage(at.page, { ...r, ...look(c, null), font: undefined }); if (c.value) k.check(); common(k, c);
      } else if (c.type === 'dropdown' || c.type === 'list') {
        const font = await fontFor(c.font, (c.options || []).join('') + textOf(c.value));
        const d = c.type === 'dropdown' ? form.createDropdown(name) : form.createOptionList(name); d.addOptions(c.options || []);
        const sel = (Array.isArray(c.value) ? c.value : [c.value]).filter(v => v && (c.options || []).includes(v)); if (sel.length) d.select(c.type === 'list' ? sel : sel[0]);
        d.addToPage(at.page, { ...r, ...look(c, font) }); setDA(d, font, c); d.updateAppearances(font); common(d, c);
      } else if (c.type === 'button') {
        const font = await fontFor(c.font, c.label), b = form.createButton(name); b.addToPage(c.label || c.name, at.page, { ...r, ...look(c, font) }); common(b, c);
        const wdg = b.acroField.getWidgets()[0];
        if (c.action === 'reset') wdg.dict.set(L.PDFName.of('A'), ctx.obj({ S: L.PDFName.of('ResetForm') }));
        else if (c.action === 'print') wdg.dict.set(L.PDFName.of('A'), ctx.obj({ S: L.PDFName.of('JavaScript'), JS: L.PDFString.of('this.print({bUI:true});') }));
      } else if (c.type === 'sig') {
        const col = lrgb(c.bc) || L.rgb(0, 0, 0), mk = { BC: [col.red, col.green, col.blue] }; if (c.bg) { const b = lrgb(c.bg); mk.BG = [b.red, b.green, b.blue]; }
        const d = { Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: L.PDFHexString.fromText(name), Rect: [r.x, r.y, r.x + r.width, r.y + r.height], F: 4, P: at.page.ref, MK: mk };
        if (c.tip) d.TU = L.PDFHexString.fromText(c.tip); if (c.required) d.Ff = 2; if (c.readOnly) d.Ff = (d.Ff || 0) | 1;
        const ref = ctx.register(ctx.obj(d)); at.page.node.addAnnot(ref); form.acroForm.addField(ref);
      }
    }
    for (const [name, list] of radios) {
      const first = list[0], at0 = pg(first.page); if (!at0 || form.getFieldMaybe(name)) continue;
      const rg = form.createRadioGroup(name), font = await fontFor('Helvetica', '');
      for (const c of list) { const at = pg(c.page); if (!at) continue; rg.addOptionToPage(c.opt, at.page, { ...rectOf(c, at.view), ...look(c, null), font: undefined }); }
      if (first.value && list.some(c => c.opt === first.value)) rg.select(first.value); common(rg, first);
    }
    /* 2. valeurs saisies sur les champs existants */
    for (const [key, v] of Object.entries(F.V)) {
      const f = findField(key); if (!f || f.created) continue;
      const fld = form.getFieldMaybe(f.name); if (!fld) continue;
      try {
        if (fld instanceof L.PDFTextField) { let s = String(v || ''); if (f.maxLen) s = s.slice(0, f.maxLen); if (s) fld.setText(s); else fld.setText(undefined); dirty.push([fld, 'text', s]); }
        else if (fld instanceof L.PDFCheckBox) { v ? fld.check() : fld.uncheck(); }
        else if (fld instanceof L.PDFRadioGroup) { v ? fld.select(v) : fld.clear(); }
        else if (fld instanceof L.PDFDropdown) { if (v) { if (!fld.getOptions().includes(v)) fld.addOptions([v]); fld.select(v); } else fld.clear(); dirty.push([fld, 'choice', textOf(fld.getOptions()) + v]); }
        else if (fld instanceof L.PDFOptionList) { const a = (v || []).filter(o => fld.getOptions().includes(o)); a.length ? fld.select(a) : fld.clear(); dirty.push([fld, 'choice', fld.getOptions().join('')]); }
      } catch (e) { console.warn('Valeur non écrite pour', f.name, e); }
    }
    for (const [fld, , text] of dirty) { try { fld.updateAppearances(await fontFor('Helvetica', text)); } catch (e) { console.warn('Apparence non mise à jour', e); } }
    /* 3. sans cadres (impression) : fond et bordure retirés, boutons et signatures supprimés, puis aplatissement */
    if (F.noFrames) {
      for (const fld of form.getFields()) {
        if (fld instanceof L.PDFButton || fld instanceof L.PDFSignature) { dropField(doc, form, fld); continue; }
        for (const w of fld.acroField.getWidgets()) {
          const ac = w.getAppearanceCharacteristics(); if (ac) { ac.dict.delete(L.PDFName.of('BC')); ac.dict.delete(L.PDFName.of('BG')); }
          w.dict.delete(L.PDFName.of('BS')); w.dict.delete(L.PDFName.of('Border'));
        }
        if (fld instanceof L.PDFTextField || fld instanceof L.PDFDropdown || fld instanceof L.PDFOptionList) { let t = fld instanceof L.PDFTextField ? fld.getText() || '' : fld.getOptions().join(''); fld.markAsDirty(); fld.updateAppearances(await fontFor('Helvetica', t)); }
        else fld.markAsDirty();
      }
      form.flatten({ updateFieldAppearances: false });
    }
  }
  P.onExport(async doc => { if (hasChanges()) await applyToDoc(doc); }, { when: 'before' });

  /* ---------- Aplatir / effacer ---------- */
  async function flattenForm() {
    if (!S.open) return;
    await ensureInfo(); if (!allFields().length) { P.toast('Ce PDF ne contient aucun champ de formulaire.'); return; }
    const ok = await dialog({ title: 'Aplatir le formulaire', width: 520, body: '<p style="line-height:1.55">Les valeurs saisies sont <b>incorporées au contenu des pages</b> : le formulaire ne sera plus modifiable. Vous pouvez encore annuler (Ctrl+Z) tant que le fichier n’est pas enregistré.</p>', buttons: [{ label: 'Annuler', value: false }, { label: 'Aplatir', primary: true, value: true }] });
    if (!ok) return;
    try {
      P.busy(true, 'Aplatissement du formulaire…');
      await P.exec('Aplatir le formulaire', async doc => {
        await applyToDoc(doc); const form = doc.getForm();
        for (const fld of form.getFields()) if (fld instanceof PDFLib.PDFButton || fld instanceof PDFLib.PDFSignature) dropField(doc, form, fld);
        form.flatten({ updateFieldAppearances: false }); F.created = []; F.V = {}; F.sel = null;
      });
      INFO = null; await ensureInfo(); renderAll(); panelRefresh(); P.toast('Formulaire aplati.');
    } catch (e) { console.error(e); P.toast('Aplatissement impossible : ' + esc(e.message || e), 6000); }
    finally { P.busy(false); }
  }
  async function clearForm() {
    await ensureInfo(); const fs = allFields().filter(fillable); if (!fs.length) { P.toast('Aucun champ à effacer.'); return; }
    const ok = await dialog({ title: 'Effacer le formulaire', body: `<p style="line-height:1.55">Vider les ${fs.length} champ(s) du formulaire (valeurs par défaut comprises) ? Vous pouvez annuler avec Ctrl+Z.</p>`, buttons: [{ label: 'Annuler', value: false }, { label: 'Effacer', primary: true, value: true }] });
    if (!ok) return;
    for (const f of fs) setVal(f, emptyVal(f));
    commit('Effacer le formulaire'); renderAll(); panelRefresh();
  }
  async function printNoFrames() {
    if (!S.open || S.busy) return;
    F.noFrames = true;
    try { await P.print(); } finally { F.noFrames = false; }
  }
  const toggleHl = () => { F.hl = !F.hl; renderAll(); P.updateChrome(); };
  async function flash() {
    await ensureInfo(); const n = allFields().length;
    if (!n) { P.toast('Aucun champ dans ce PDF. Utilisez « Détecter les champs » ou créez-en.'); return; }
    const was = F.hl; F.hl = true; renderAll(); await sleep(60);
    $$('.pf-w').forEach(w => w.classList.add('pf-flash')); P.toast(`<b>${n}</b> champ(s) dans ce document.`);
    setTimeout(() => { $$('.pf-w').forEach(w => w.classList.remove('pf-flash')); F.hl = was; renderAll(); }, 2400);
  }

  /* =====================================================================
     Données : JSON, CSV, FDF, XFDF
     ===================================================================== */
  const dataOf = f => { const v = getVal(f); return f.type === 'check' ? !!v : Array.isArray(v) ? v : v; };
  function collect() { const o = {}; for (const f of allFields()) if (fillable(f) && !(f.type === 'radio' && f.name in o && o[f.name] !== '' )) o[f.name] = dataOf(f); return o; }
  const csvCell = v => '"' + String(Array.isArray(v) ? v.join('|') : v === true ? 'Oui' : v === false ? 'Non' : v).replace(/"/g, '""') + '"';
  const pdfStr = s => '(' + String(s).replace(/[\\()]/g, m => '\\' + m).replace(/\r?\n/g, '\\r') + ')';
  function serialize(fmt) {
    const d = collect(), names = Object.keys(d);
    const txt = v => Array.isArray(v) ? v.join('\n') : v === true ? 'Oui' : v === false ? 'Off' : String(v);
    if (fmt === 'json') return JSON.stringify(d, null, 2);
    if (fmt === 'csv') return '﻿' + 'nom;valeur\r\n' + names.map(n => csvCell(n) + ';' + csvCell(d[n])).join('\r\n') + '\r\n';
    if (fmt === 'fdf') return '%FDF-1.2\n1 0 obj\n<< /FDF << /Fields [\n' + names.map(n => `<< /T ${pdfStr(n)} /V ${pdfStr(txt(d[n]))} >>`).join('\n') + '\n] >> >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
    const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    return '<?xml version="1.0" encoding="UTF-8"?>\n<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve">\n<fields>\n' + names.map(n => `<field name="${x(n)}">` + (Array.isArray(d[n]) ? d[n].map(v => `<value>${x(v)}</value>`).join('') : `<value>${x(txt(d[n]))}</value>`) + '</field>').join('\n') + '\n</fields>\n</xfdf>\n';
  }
  function parseCsv(t) {
    t = t.replace(/^﻿/, ''); const sep = (t.split('\n')[0].match(/;/g) || []).length >= (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(c => c !== ''));
  }
  const unpdf = s => s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (m, c) => ({ n: '\n', r: '\n', t: '\t', b: '\b', f: '\f' }[c] || (/^[0-7]+$/.test(c) ? String.fromCharCode(parseInt(c, 8)) : c)));
  function parseData(text, fmt) {
    const o = {};
    if (fmt === 'json') { const j = JSON.parse(text); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('Le JSON doit être un objet { "nom": valeur }.'); return j; }
    if (fmt === 'csv') {
      const rows = parseCsv(text); if (!rows.length) return o;
      if (rows[0].length > 2) { rows[0].forEach((n, i) => { if (rows[1] && rows[1][i] !== undefined) o[n] = rows[1][i]; }); return o; }
      rows.forEach((r, i) => { if (i === 0 && /^(nom|name|champ|field)$/i.test(r[0])) return; if (r.length >= 2) o[r[0]] = r[1]; }); return o;
    }
    if (fmt === 'xfdf') {
      const d = new DOMParser().parseFromString(text, 'application/xml'); if (d.querySelector('parsererror')) throw new Error('XFDF illisible.');
      d.querySelectorAll('field').forEach(fe => { const vs = [...fe.children].filter(c => c.localName === 'value').map(c => c.textContent); if (vs.length) o[fe.getAttribute('name')] = vs.length > 1 ? vs : vs[0]; }); return o;
    }
    const re = /<<\s*(?:\/T\s*\(((?:\\.|[^\\)])*)\)\s*\/V\s*(?:\(((?:\\.|[^\\)])*)\)|\/(\w+))|\/V\s*(?:\(((?:\\.|[^\\)])*)\)|\/(\w+))\s*\/T\s*\(((?:\\.|[^\\)])*)\))/g; let m;
    while ((m = re.exec(text))) { const n = unpdf(m[1] ?? m[6]), v = m[2] ?? m[4] ?? m[3] ?? m[5]; o[n] = m[2] != null || m[4] != null ? unpdf(v) : v; }
    return o;
  }
  const truthy = v => v === true || /^(oui|yes|on|true|1|x|vrai|coch[ée]e?)$/i.test(String(v).trim());
  function importValues(o) {
    let n = 0; const miss = [];
    for (const [name, raw] of Object.entries(o)) {
      const fs = allFields().filter(f => f.name === name && fillable(f)); if (!fs.length) { miss.push(name); continue; }
      const f = fs[0]; let v = raw;
      if (f.type === 'check') v = truthy(raw);
      else if (f.type === 'list') v = (Array.isArray(raw) ? raw : String(raw).split(/[|\n]/)).map(String).filter(x => x !== '');
      else if (f.type === 'radio') { const opts = f.created ? fs.map(x => x.opt) : f.options; v = opts.includes(String(raw)) ? String(raw) : ''; }
      else { v = Array.isArray(raw) ? raw.join('\n') : String(raw ?? ''); if (f.fmt) { const r = applyFormat(f.fmt, v); v = r.v; } if (f.maxLen) v = v.slice(0, f.maxLen); }
      setVal(f, v); n++;
    }
    return { n, miss };
  }
  const MIME = { json: 'application/json', csv: 'text/csv', fdf: 'application/vnd.fdf', xfdf: 'application/vnd.adobe.xfdf' };
  async function exportData(fmt) {
    await ensureInfo(); if (!allFields().some(fillable)) { P.toast('Aucun champ à exporter.'); return null; }
    const text = serialize(fmt), base = (S.name || 'formulaire').replace(/\.pdf$/i, '');
    downloadBlob(new Blob([text], { type: MIME[fmt] + ';charset=utf-8' }), `${base}-donnees.${fmt}`); P.toast(`Données exportées (${fmt.toUpperCase()}).`); return text;
  }
  async function importData(text, fmt) {
    await ensureInfo(); const o = parseData(text, fmt), r = importValues(o);
    commit('Importer des données'); renderAll(); panelRefresh();
    P.toast(`<b>${r.n}</b> champ(s) rempli(s)` + (r.miss.length ? ` — ${r.miss.length} nom(s) sans champ correspondant.` : '.'), 5000); return r;
  }
  function importFile() {
    const inp = el('input', { type: 'file', accept: '.json,.csv,.fdf,.xfdf,.txt', style: 'position:fixed;left:-9999px' }); document.body.append(inp);
    inp.addEventListener('change', async () => {
      const file = inp.files[0]; inp.remove(); if (!file) return;
      try {
        const ext = (file.name.split('.').pop() || '').toLowerCase(), text = await file.text();
        const fmt = ['json', 'csv', 'fdf', 'xfdf'].includes(ext) ? ext : /^\s*[{[]/.test(text) ? 'json' : /<xfdf/i.test(text) ? 'xfdf' : /%FDF/.test(text) ? 'fdf' : 'csv';
        await importData(text, fmt);
      } catch (e) { console.warn(e); P.toast('Import impossible : ' + esc(e.message || e), 6000); }
    });
    inp.click();
  }

  /* =====================================================================
     Détection automatique (PDF non interactif)
     ===================================================================== */
  async function detectPage(i) {
    const pg = S.pages[i], SC = 2, cv = await P.renderPageToCanvas(i, SC, { unrotated: true }), W = cv.width, H = cv.height;
    const img = cv.getContext('2d').getImageData(0, 0, W, H).data, dark = new Uint8Array(W * H);
    for (let k = 0, j = 0; k < dark.length; k++, j += 4) dark[k] = (img[j] * .3 + img[j + 1] * .59 + img[j + 2] * .11) < 150 ? 1 : 0;
    const items = (await P.getTextItems(i)).filter(t => t.str.trim()).map(t => ({ ...t, r: P.itemRect(t) }));
    const out = [], lab = new Int32Array(W * H), stack = new Int32Array(W * H);
    const textOver = (r, frac) => items.some(t => { const ox = Math.min(r.x + r.w, t.r.x + t.r.w) - Math.max(r.x, t.r.x), oy = Math.min(r.y + r.h, t.r.y + t.r.h) - Math.max(r.y, t.r.y); return ox > 0 && oy > 0 && ox * oy > frac * Math.min(r.w * r.h, t.r.w * t.r.h); });
    let nl = 0;
    for (let s = 0; s < dark.length; s++) {
      if (!dark[s] || lab[s]) continue;
      nl++; let sp = 0, cnt = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; stack[sp++] = s; lab[s] = nl;
      while (sp) {
        const q = stack[--sp], x = q % W, y = (q - x) / W; cnt++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx; if (dark[n] && !lab[n]) { lab[n] = nl; stack[sp++] = n; }
        }
      }
      const bw = (x1 - x0 + 1) / SC, bh = (y1 - y0 + 1) / SC, bx = x0 / SC, by = y0 / SC;
      if (cnt < 8) continue;
      const thick = cnt / (x1 - x0 + 1) / SC;   // épaisseur moyenne en pt, mesurée colonne par colonne
      if (bw >= 30 && bw <= 420 && ((bh <= 3.5 && cnt / ((x1 - x0 + 1) * (y1 - y0 + 1)) > .6) || (bh <= 3.5 + bw * .035 && thick >= .5 && thick <= 3.5))) {   // ligne de saisie, droite ou un peu inclinée (scan)          // ligne de saisie
        const r = { x: bx, y: by + bh - 17, w: bw, h: 17 };
        if (!textOver(r, .15)) out.push({ type: 'text', ...r, src: 'ligne' });
      } else if (bw >= 40 && bw <= 420 && bh >= 12 && bh <= 60 && cnt / ((x1 - x0 + 1) * (y1 - y0 + 1)) < .2) {   // cadre vide
        // marge intérieure élargie si le cadre est un peu penché (scan) ; quelques points de bruit tolérés
        const m = 3 + Math.round((x1 - x0) * .01); let inner = 0; for (let y = y0 + m; y < y1 - m + 1; y++) for (let x = x0 + m; x < x1 - m + 1; x++) inner += dark[y * W + x];
        if (inner <= (x1 - x0) * (y1 - y0) * .003) out.push({ type: 'text', x: bx + 1, y: by + 1, w: bw - 2, h: bh - 2, src: 'cadre', multiline: bh > 40 });
      } else if (bw >= 6 && bw <= 26 && bh >= 6 && bh <= 26 && Math.abs(bw - bh) < Math.max(2, bw * .22) && cnt / ((x1 - x0 + 1) * (y1 - y0 + 1)) < .45) {   // case
        let inner = 0; for (let y = y0 + 3; y < y1 - 2; y++) for (let x = x0 + 3; x < x1 - 2; x++) inner += dark[y * W + x];
        const r = { x: bx, y: by, w: bw, h: bh };
        if (inner === 0 && !items.some(t => t.r.x <= bx + bw / 2 && t.r.x + t.r.w >= bx + bw / 2 && t.r.y <= by + bh / 2 && t.r.y + t.r.h >= by + bh / 2)) out.push({ type: 'check', ...r, src: 'case' });
      }
    }
    // traits de soulignement en texte (____, ....) puis « : » suivi d'un blanc
    for (const t of items) {
      const m = /(_{3,}|\.{5,}|…{2,})/.exec(t.str);
      if (m) { const per = t.r.w / t.str.length; out.push({ type: 'text', x: t.r.x + per * m.index, y: t.r.y - 1, w: per * m[0].length, h: t.r.h + 3, src: 'trait' }); continue; }
      if (/:\s*$/.test(t.str)) {
        const right = t.r.x + t.r.w, next = items.filter(o => o !== t && Math.abs(o.base - t.base) < 3 && o.r.x > right - 1).sort((a, b) => a.r.x - b.r.x)[0];
        const gap = (next ? next.r.x : pg.w - 36) - right;
        if (gap >= 60) { const r = { x: right + 4, y: t.r.y - 2, w: Math.min(gap - 8, 250), h: t.r.h + 5 }; if (!out.some(o => inter(o, r))) out.push({ type: 'text', ...r, src: 'deux-points' }); }
      }
    }
    // doublons (ex. cadre + ligne) et champs déjà existants
    await ensureInfo(); const have = allFields().flatMap(f => f.widgets.filter(w => w.pageIdx === i));
    const res = [];
    for (const c of out.sort((a, b) => a.y - b.y || a.x - b.x)) {
      if (res.some(o => inter(o, c, .5)) || have.some(w => inter(w, c, .3))) continue;
      const lbl = items.filter(t => t.r.x + t.r.w <= c.x + 3 && c.x - (t.r.x + t.r.w) < 220 && Math.abs((t.r.y + t.r.h / 2) - (c.y + c.h / 2)) < Math.max(10, c.h * .8)).sort((a, b) => b.r.x - a.r.x)[0];
      const lblR = c.type === 'check' ? items.filter(t => t.r.x >= c.x + c.w - 1 && t.r.x - (c.x + c.w) < 30 && Math.abs((t.r.y + t.r.h / 2) - (c.y + c.h / 2)) < 9).sort((a, b) => a.r.x - b.r.x)[0] : null;
      const raw = ((c.type === 'check' ? lblR : lbl) || {}).str || '';
      c.label = raw.replace(/[:_.…]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); c.page = i; res.push(c);
    }
    return res;
  }
  function inter(a, b, frac = 0) {
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return ox > 0 && oy > 0 && ox * oy > frac * Math.min(a.w * a.h, b.w * b.h);
  }
  async function detectFields() {
    if (!S.open) return [];
    P.busy(true, 'Recherche des champs…'); let found = [];
    try { for (let i = 0; i < S.pages.length; i++) { P.busy(true, `Recherche des champs… page ${i + 1} / ${S.pages.length}`); found = found.concat((await detectPage(i)).slice(0, 80)); await sleep(0); } }
    catch (e) { console.error(e); P.toast('Détection impossible : ' + esc(e.message || e), 6000); return []; }
    finally { P.busy(false); }
    return found;
  }
  async function detectDialog() {
    const found = await detectFields();
    if (!found.length) { P.toast('Aucun champ évident n’a été trouvé (lignes, cases vides, « : » suivis d’un blanc).', 5000); return 0; }
    const names = allNames(), rows = found.map((c, k) => {
      let n = (c.label || (c.type === 'check' ? 'Case' : 'Champ')).replace(/[.\s]+$/, ''), base = n, j = 2; while (names.has(n)) n = base + ' ' + j++; names.add(n); c.name = n;
      return { c, on: el('input', { type: 'checkbox', checked: true }), nm: el('input', { type: 'text', value: n, style: 'min-width:0' }), ty: el('select', {}, [['text', 'Texte'], ['check', 'Case à cocher'], ['date', 'Date']].map(([v, l]) => el('option', { value: v, selected: c.type === v }, [l]))) };
    });
    const body = el('div', {}, [el('p', { style: 'line-height:1.5;margin:0 0 10px' }, [`${found.length} emplacement(s) trouvé(s), repérés en vert sur la page. Décochez ceux à ignorer, corrigez le nom ou le type, puis cliquez sur « Créer les champs » (annulable avec Ctrl+Z).`]),
      el('div', { class: 'pf-det' }, rows.flatMap(r => [r.on, r.nm, r.ty, el('small', { style: 'color:var(--ui-fg-2)' }, ['p. ' + (r.c.page + 1)])]))]);
    const sync = () => { F.prev = rows.filter(r => r.on.checked).map(r => r.c); renderAll(); };
    rows.forEach(r => r.on.addEventListener('change', sync)); sync(); P.goToPage(found[0].page);
    const ok = await dialog({ title: 'Détection des champs', body, width: 640, buttons: [{ label: 'Annuler', value: false }, { label: 'Créer les champs', primary: true, value: true }] });
    F.prev = null; renderAll();
    if (!ok) return 0;
    let n = 0; const used = allNames();
    for (const r of rows) {
      if (!r.on.checked) continue; const c = r.c; let nm = r.nm.value.trim().replace(/\./g, '_') || 'Champ', b = nm, j = 2; while (used.has(nm)) nm = b + ' ' + j++; used.add(nm);
      addField(r.ty.value, c.page, c.x, c.y, c.w, c.h, { name: nm, multiline: !!c.multiline, ...(r.ty.value === 'check' ? { w: Math.min(c.w, c.h), h: Math.min(c.w, c.h) } : {}) }); n++;
    }
    if (n) { commit(`Créer ${n} champ(s) détecté(s)`); renderAll(); panelRefresh(); P.showPanel('forms'); P.toast(`<b>${n}</b> champ(s) créé(s).`); }
    return n;
  }

  /* =====================================================================
     Vérifier : relit le PDF tel qu'il sera enregistré (pdf-lib) et contrôle
     que chaque champ y existe, remplissable, avec le bon type (V9-06)
     ===================================================================== */
  const KIND = fld => { const L = PDFLib; return fld instanceof L.PDFTextField ? 'text' : fld instanceof L.PDFCheckBox ? 'check' : fld instanceof L.PDFRadioGroup ? 'radio' : fld instanceof L.PDFDropdown ? 'dropdown' : fld instanceof L.PDFOptionList ? 'list' : fld instanceof L.PDFSignature ? 'sig' : fld instanceof L.PDFButton ? 'button' : 'autre'; };
  async function verifyBytes(bytes) {
    await ensureInfo();
    const doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
    const fields = doc.getForm().getFields().map(fld => ({ name: fld.getName(), type: KIND(fld), required: fld.isRequired(), options: fld.getOptions ? fld.getOptions() : null }));
    const seen = new Set(), missing = [];
    for (const f of allFields()) {
      if (seen.has(f.name)) continue; seen.add(f.name);
      const want = f.type === 'date' ? 'text' : f.type, got = fields.find(x => x.name === f.name);
      if (!got || got.type !== want || (f.required && !got.required)) missing.push({ name: f.name, type: want, found: got ? got.type : null });
    }
    return { fields, missing };
  }
  async function verifyDialog() {
    if (!S.open) return;
    let r; P.busy(true, 'Vérification du formulaire…');
    try { r = await verifyBytes(await P.buildBytes()); } catch (e) { P.busy(false); P.toast('Vérification impossible : ' + htmlEsc(e.message || e)); return; }
    P.busy(false);
    const lab = t => (TYPES[t] || { label: t === 'autre' ? 'Autre' : t }).label;
    const rows = r.fields.map(f => `<tr><td>${htmlEsc(f.name)}</td><td>${htmlEsc(lab(f.type))}</td><td>${f.required ? 'oui' : ''}</td><td>${f.options ? htmlEsc(f.options.join(', ')) : ''}</td></tr>`).join('');
    const head = !r.fields.length ? '<p>Ce PDF ne contient aucun champ à remplir. Créez des champs avec les boutons « Créer un champ ».</p>'
      : r.missing.length ? `<p><b>Attention :</b> ${r.missing.length} champ(s) ne sont pas correctement enregistrés : ${r.missing.map(m => htmlEsc(m.name)).join(', ')}.</p>`
      : `<p>Le PDF enregistré contient <b>${r.fields.length}</b> champ(s) à remplir. Il pourra être rempli dans n’importe quel lecteur de PDF.</p>`;
    dialog({ title: 'Vérifier le formulaire', width: 620, body: head + (rows ? `<div style="max-height:320px;overflow:auto"><table class="pf-verif" style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left">Nom</th><th style="text-align:left">Type</th><th style="text-align:left">Obligatoire</th><th style="text-align:left">Choix</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''), buttons: [{ label: 'OK', primary: true, value: true }] });
    return r;
  }

  /* =====================================================================
     Ruban
     ===================================================================== */
  const C = (id, label, icon, group, run, o = {}) => P.registerCommand({ id: 'forms.' + id, label, icon, tab: 'forms', group, run, enabled: () => S.open, ...o });
  C('show', 'Afficher les champs', 'eye', 'Remplir', flash, { order: 1 });
  C('hl', 'Surligner les champs', 'highlighter', 'Remplir', toggleHl, { order: 2, active: () => F.hl });
  C('list', 'Liste des champs', 'list', 'Remplir', () => P.showPanel('forms'), { order: 3 });
  C('dup', 'Dupliquer', 'copy', 'Créer un champ', duplicateSelected, { order: 40 });
  C('del', 'Supprimer', 'trash-2', 'Créer un champ', deleteSelected, { order: 41, enabled: () => S.open && !!F.sel });
  C('detect', 'Détecter les champs', 'sparkles', 'Détection', detectDialog, { order: 50 });
  C('import', 'Importer des données', 'folder-open', 'Données', importFile, { order: 60, short: 'Importer' });
  C('export', 'Exporter les données', 'download', 'Données', () => exportData('json'), { order: 61, short: 'Exporter', menu: () => ['json', 'csv', 'fdf', 'xfdf'].map(f => ({ label: f.toUpperCase(), run: () => exportData(f) })) });
  C('clear', 'Effacer le formulaire', 'x', 'Données', clearForm, { order: 62, short: 'Effacer' });
  C('flatten', 'Aplatir le formulaire', 'file-down', 'Données', flattenForm, { order: 63, short: 'Aplatir' });
  C('printnf', 'Imprimer sans les champs', 'printer', 'Impression', printNoFrames, { order: 70 });
  C('verify', 'Vérifier le formulaire', 'spell-check', 'Données', verifyDialog, { order: 64, short: 'Vérifier' });

  /* ---------- Événements ---------- */
  P.on('pageactive', p => renderPage(p));
  P.on('pageschange', () => { INFO = null; INFO_P = null; if (S.side === 'forms') setTimeout(() => panelRefresh(), 0); });
  P.on('tool', () => { setTimeout(renderAll, 0); });
  P.on('close', () => { resetAll(); propFor = null; });
  P.on('open', () => {
    if (F.created.length || Object.keys(F.V).length) resetAll();
    // PDF sans case à remplir (souvent un formulaire scanné ou imprimé) : proposer la détection en un clic
    setTimeout(async () => {
      try { await ensureInfo(); } catch { return; }
      if (!S.open || allFields().length || S.pages.length > 20 || F.depuisDoc) return;
      P.hint('Ce PDF n’a pas de cases à remplir. <button type="button" class="pe-hint-act" title="Plume cherche les lignes, cadres et cases vides pour y placer des champs à remplir.">Trouver les cases à remplir</button>');
      const b = document.querySelector('.pe-hint .pe-hint-act'); if (b) b.onclick = () => { P.hint(null); detectDialog(); };
    }, 300);
  });

  /* ---------- Formulaire créé depuis un document Plume (V9-06) ----------
     Le document texte devient un PDF ouvert dans l'éditeur, onglet « Formulaires » :
     on y pose cases de texte, cases à cocher, listes, signature, puis on enregistre un PDF remplissable. */
  async function depuisDocument() {
    if (P.isOpen && P.isOpen()) { P.toast('Un PDF est déjà ouvert : utilisez l’onglet <b>Formulaires</b>.'); return false; }
    const nom = (App.name ? App.name() : 'Document').replace(/\.[^.]+$/, '') || 'Document';
    let blob;
    try { App.setSaveState('Création du PDF…'); blob = await Formats.build('pdf', App.exportCtx()); }
    catch (e) { App.setSaveState(''); toast('Création du PDF impossible : ' + htmlEsc(e.message || e)); return false; }
    App.setSaveState(App.dirty ? 'Modifié' : '');
    F.depuisDoc = true;
    try {
      if ((await P.open(new File([blob], nom + ' - formulaire.pdf', { type: 'application/pdf' }), {})) === false) return false;
      const t = [...document.querySelectorAll('.pe-tab')].find(b => b.textContent.trim() === 'Formulaires'); if (t) t.click();
      P.showPanel('forms');
      P.hint('<b>Créer le formulaire :</b> choisissez un type de champ (texte, case à cocher, liste, signature…), puis cliquez sur la page. Réglez le nom, « Obligatoire » et les choix dans le panneau <b>Champs</b>. Enregistrez ensuite : le PDF sera remplissable.');
      return true;
    } finally { setTimeout(() => { F.depuisDoc = false; }, 5000); }
  }
  window.FormulairePdf = { depuisDocument };

  /* ---------- API publique (tests, autres modules) ---------- */
  P.forms = {
    fields: async () => { await ensureInfo(); return allFields().map(f => ({ key: f.key, name: f.name, type: f.type, created: f.created, required: !!f.required, readOnly: !!f.readOnly, page: f.widgets[0] ? f.widgets[0].pageIdx : -1, value: getVal(f) })); },
    getValues: async () => { await ensureInfo(); return collect(); },
    setValue: async (name, v) => { await ensureInfo(); const f = allFields().find(x => x.name === name && fillable(x)); if (!f) return false; setVal(f, v); commit('Remplir « ' + name + ' »'); renderAll(); return true; },
    create: (type, o = {}) => { const c = addField(type, o.page || 0, o.x ?? 72, o.y ?? 72, o.w, o.h, o.props || {}); commit('Créer un champ « ' + c.name + ' »'); renderAll(); panelRefresh(); return c.id; },
    update: (id, patch) => { const c = F.created.find(x => x.id === id); if (!c) return false; Object.assign(c, patch); commit('Propriétés du champ'); renderAll(); panelRefresh(); return true; },
    exportData: async fmt => { await ensureInfo(); return serialize(fmt); }, importData, clear: async () => { await ensureInfo(); for (const f of allFields().filter(fillable)) setVal(f, emptyVal(f)); commit('Effacer le formulaire'); renderAll(); },
    flatten: async () => { await ensureInfo(); await P.exec('Aplatir le formulaire', async doc => { await applyToDoc(doc); const form = doc.getForm(); for (const fld of form.getFields()) if (fld instanceof PDFLib.PDFButton || fld instanceof PDFLib.PDFSignature) dropField(doc, form, fld); form.flatten({ updateFieldAppearances: false }); F.created = []; F.V = {}; F.sel = null; }); INFO = null; await ensureInfo(); renderAll(); },
    detect: detectFields, buildPrintBytes: async () => { F.noFrames = true; try { return await P.buildBytes(); } finally { F.noFrames = false; } },
    verify: async () => verifyBytes(await P.buildBytes()), verifyBytes, verifyDialog,
    tabOrder: () => tabItems().map(t => t.f.name), applyFormat, parseDate, state: F
  };
})();
