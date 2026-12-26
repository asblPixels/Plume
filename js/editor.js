/* =====================================================================
   Plume — moteur de l'éditeur
   Pages, pagination, en-têtes / pieds, historique (annuler / rétablir),
   commandes de mise en forme, recherche, tableaux, images.
   ===================================================================== */
'use strict';

const GAP = 26; // espace entre deux pages (px)

/**
 * Hauteur de ligne « naturelle » des polices, comme Word la calcule :
 * (usWinAscent + usWinDescent) / unitsPerEm (ou hhea avec interligne).
 * L'interligne « multiple » de Word (w:line auto) multiplie cette hauteur,
 * pas la taille de police : 11 pt × 1,08 × 1,22 (Calibri) ≈ 14,5 pt.
 * Mesures fontTools (polices installées / vendor/fonts) ou valeurs Word connues.
 */
const FONT_RATIO = {
  calibri: 1.22, carlito: 1.22, aptos: 1.2, arial: 1.149, 'liberation sans': 1.149, arimo: 1.149, helvetica: 1.149,
  'times new roman': 1.149, 'liberation serif': 1.149, tinos: 1.149, times: 1.149, cambria: 1.172, caladea: 1.172,
  georgia: 1.136, verdana: 1.215, 'segoe ui': 1.33, 'courier new': 1.133, 'liberation mono': 1.133, cousine: 1.133,
  'comic sans ms': 1.394, consolas: 1.17, 'cascadia code': 1.17, tahoma: 1.207, 'trebuchet ms': 1.16,
  'dejavu sans': 1.164, 'dejavu serif': 1.164, 'dejavu sans mono': 1.164, 'open sans': 1.362, 'noto sans': 1.362,
  roboto: 1.172, inter: 1.21, marelle: 2.88, borel: 2.304, 'playwrite fr moderne': 2.22, 'playwrite fr trad': 2.867,
  andika: 1.611, 'atkinson hyperlegible': 1.24, 'comic neue': 1.35, lexend: 1.59, opendyslexic: 1.82
};
/** Ratio de la première police d'une pile CSS (1,2 si inconnue) */
function fontRatio(css) {
  const f = String(css || '').split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
  return FONT_RATIO[f] || 1.2;
}

const Ed = {
  editor: null, sheet: null, pagesLayer: null,
  page: null, settings: null,
  props: { title: '', author: '', created: null },
  zoom: 1, pageCount: 1,
  headerHTML: '', footerHTML: '',
  images: new Map(),          // url blob: -> Blob
  lastRange: null,
  onChange: null,             // rappel (autosauvegarde, statut)

  /* ---------- Valeurs par défaut ---------- */
  defaultPage() {
    const cm = U.cmToPx;
    return { w: cm(21), h: cm(29.7), mt: cm(2.5), mr: cm(2.5), mb: cm(2.5), ml: cm(2.5), mh: cm(1.25), mf: cm(1.25) };
  },
  defaultSettings() {
    // V8-03 mode école : police scolaire lisible, plus grande, lignes aérées
    if (typeof Prefs !== 'undefined' && Prefs.get('ecole')) return { fontCss: 'Andika, sans-serif', size: 14, lineHeight: 1.5, after: 10, before: 0, color: '#000000', heading: '#2F5496', tableStyles: {}, normalDefs: TableStyles.PLUME_NORMAL_DEFS.slice() };
    return { fontCss: 'Calibri, Carlito, "Liberation Sans", Arial, sans-serif', size: 11, lineHeight: 1.15, after: 8, before: 0, color: '#000000', heading: '#2F5496', tableStyles: {}, normalDefs: TableStyles.PLUME_NORMAL_DEFS.slice() };
  },

  init() {
    this.editor = $('#editor');
    this.sheet = $('#sheet');
    this.pagesLayer = $('#pagesLayer');
    this.pushStyle = el('style', { id: 'pushStyle' });
    document.head.append(this.pushStyle);
    this.page = this.defaultPage();
    this.settings = this.defaultSettings();
    document.execCommand('defaultParagraphSeparator', false, 'p');

    const ed = this.editor;
    ed.classList.add('pl-wlh');
    ed.addEventListener('input', () => this.changed(true));
    // saisie composée (IME) : pas de recalcul pendant la composition
    ed.addEventListener('compositionstart', () => { this._composing = true; });
    ed.addEventListener('compositionend', () => { this._composing = false; this.relayout(); });
    // copier / couper / glisser : jamais d'artefact de pagination dans le presse-papiers
    const clipClean = () => {
      const r = this.range();
      if (r && [...ed.querySelectorAll('[data-pl-artifact]')].some(a => r.intersectsNode(a))) { this.stripArtifacts(); this.relayout(); }
    };
    ed.addEventListener('copy', clipClean, true);
    ed.addEventListener('cut', clipClean, true);
    ed.addEventListener('dragstart', clipClean, true);
    ed.addEventListener('keydown', e => this.onKeyDown(e));
    ed.addEventListener('beforeinput', e => {
      if (e.inputType === 'historyUndo') { e.preventDefault(); this.undo(); }
      if (e.inputType === 'historyRedo') { e.preventDefault(); this.redo(); }
    });
    ed.addEventListener('paste', e => this.onPaste(e));
    ed.addEventListener('drop', e => this.onDrop(e));
    ed.addEventListener('click', e => this.onClick(e));
    ed.addEventListener('load', e => { if (e.target.tagName === 'IMG') this.relayout(); }, true);
    document.addEventListener('selectionchange', () => {
      const r = this.range();
      if (r && (this.editor.contains(r.commonAncestorContainer) || this.inHF(r.commonAncestorContainer))) {
        this.lastRange = r.cloneRange();
        this.onSelection && this.onSelection();
      }
    });
    new ResizeObserver(() => this.relayout()).observe(this.editor);
    if (document.fonts) document.fonts.ready.then(() => this.relayout());
    this.initImageHandle();
  },

  /* =====================================================================
     Document : charger / sérialiser
     ===================================================================== */
  applySettings() {
    const s = this.settings, st = this.editor.style;
    st.setProperty('--doc-font', s.fontCss);
    st.setProperty('--doc-size', s.size + 'pt');
    st.setProperty('--doc-lh', s.lineHeight);
    st.setProperty('--doc-pafter', s.after + 'pt');
    st.setProperty('--doc-pbefore', s.before + 'pt');
    st.setProperty('--doc-color', s.color || '#000');
    st.setProperty('--doc-heading', s.heading || '#2F5496');
    st.setProperty('--doc-fr', fontRatio(s.fontCss));
    // les en-têtes/pieds héritent de la police du document
    this.pagesLayer.style.setProperty('--doc-font', s.fontCss);
    this.pagesLayer.style.setProperty('--doc-pafter', '0pt');
    this.pagesLayer.style.setProperty('--doc-pbefore', '0pt');
  },

  load({ html, header = '', footer = '', page, settings, props }) {
    this.page = Object.assign(this.defaultPage(), page || {});
    this.settings = Object.assign(this.defaultSettings(), settings || {});
    this.props = Object.assign({ title: '', author: '', created: null }, props || {});
    this.editor.innerHTML = this.sanitizeStored(html || '<p><br></p>');
    if (!this.editor.firstChild) this.editor.innerHTML = '<p><br></p>';
    this.applySettingsTables();
    this.headerHTML = stripActive(header || '');
    this.footerHTML = stripActive(footer || '');
    this.applySettings();
    this.history = []; this.hIndex = -1;
    this.pages = null; this._laidOut = false;
    this.renderPages(true);
    this._layout();
    this.relayout();
    this.commit();
    this.placeCaretStart();
  },

  /** Styles de tableau : recalcul de la mise en forme déduite (registre du document + galerie) */
  applySettingsTables() {
    if (!this.settings.tableStyles) this.settings.tableStyles = {};
    TableStyles.applyAll(this.editor);
  },

  /** Contenu stocké : on retire les éventuels résidus d'interface */
  sanitizeStored(html) {
    return stripActive(this.cleanString(html.replace(/\sclass="sel-img"/g, '')));
  },

  placeCaretStart() {
    const first = this.editor.firstElementChild || this.editor;
    const r = document.createRange();
    r.setStart(first, 0); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    this.lastRange = r;
  },

  /** État complet pour l'enregistrement local (images en data: URL) */
  async getState() {
    const toData = async html => {
      const urls = [...new Set((html.match(/blob:[^"')\s]+/g) || []))];
      for (const u of urls) {
        try {
          const b = this.images.get(u) || await (await fetch(u)).blob();
          const d = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
          html = html.split(u).join(d);
        } catch { /* image perdue */ }
      }
      return html;
    };
    return {
      html: await toData(this.cleanHTML()),
      header: await toData(this.headerHTML), footer: await toData(this.footerHTML),
      page: this.page, settings: this.settings, props: this.props
    };
  },
  /** Convertit les data: URL en blob: (historique léger) */
  async hydrateImages(html) {
    const urls = [...new Set((html.match(/data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+/g) || []))];
    for (const u of urls) {
      const b = await (await fetch(u)).blob();
      html = html.split(u).join(this.registerImage(b));
    }
    return html;
  },
  registerImage(blob) {
    const url = URL.createObjectURL(blob);
    this.images.set(url, blob);
    return url;
  },

  /* =====================================================================
     Sections, pages et pagination
     ---------------------------------------------------------------------
     Le document reste un flux unique (contenteditable). Les pages sont des
     cartes dessinées derrière lui ; la pagination ne modifie jamais le
     modèle : elle pose des règles CSS (#pushStyle : marges, décalages de
     colonnes) et des « artefacts » (sauts de ligne de page, rangées vides de
     tableau) marqués data-pl-artifact, retirés avant chaque recalcul et
     exclus de tout enregistrement / export / copie / historique.
     Sections : <hr class="pl-section" data-sect='{…}'> termine une section
     et porte SES propriétés (comme le w:sectPr de Word) ; la dernière
     section est Ed.page.
     ===================================================================== */
  pages: null,      // [{y, x, w, h, mt, mb, ml, mr, mh, mf, si, seps}]
  sheetW: 0,        // largeur de la feuille (page la plus large)

  /** Marqueurs de fin de section (premier niveau) */
  sectMarkers() { return Array.from(this.editor.children).filter(e => e.tagName === 'HR' && e.classList.contains('pl-section')); },
  /** Propriétés d'un marqueur (mises en cache tant que l'attribut ne change pas) */
  sectOf(m) {
    const raw = m.dataset.sect || '{}';
    if (m._sc && m._sc.raw === raw) return m._sc.v;
    let v = {};
    try { v = JSON.parse(raw); } catch { v = {}; }
    v = Object.assign(this.defaultPage(), v);
    m._sc = { raw, v };
    return v;
  },
  /** Toutes les sections, dans l'ordre ; la dernière est Ed.page */
  sections() { return [...this.sectMarkers().map(m => this.sectOf(m)), this.page]; },
  /** Index de la section contenant un nœud */
  sectIndexOf(node) {
    const ms = this.sectMarkers();
    if (!ms.length || !node) return 0;
    let n = node.nodeType === 1 ? node : node.parentElement;
    while (n && n.parentElement !== this.editor) n = n.parentElement;
    if (!n) return ms.length;
    let i = 0;
    for (const m of ms) { if (m !== n && (m.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)) i++; else break; }
    // le marqueur lui-même appartient à la section qu'il termine
    return ms.includes(n) ? ms.indexOf(n) : i;
  },
  curSectIndex() { const r = this.lastRange; return r && this.editor.contains(r.startContainer) ? this.sectIndexOf(r.startContainer) : this.sections().length - 1; },
  curSect() { return this.sections()[this.curSectIndex()]; },
  /** Modifie les propriétés d'une section (fn reçoit l'objet modifiable) */
  updateSect(i, fn) {
    const ms = this.sectMarkers();
    if (i >= ms.length) { fn(this.page); return; }
    const v = JSON.parse(JSON.stringify(this.sectOf(ms[i])));
    fn(v);
    ms[i].dataset.sect = JSON.stringify(v);
  },
  /** Géométrie des colonnes d'une section : [{x, w}] relatifs au bord gauche de la zone de texte */
  colsOf(s) {
    const cw = s.w - s.ml - s.mr;
    const c = s.cols || {};
    const n = Math.max(1, Math.min(12, c.n | 0 || 1));
    if (n === 1) return [{ x: 0, w: cw }];
    const out = [];
    if (c.eq === false && Array.isArray(c.list) && c.list.length >= n) {
      const tot = c.list.slice(0, n).reduce((a, k, j) => a + k.w + (j < n - 1 ? (k.space || 0) : 0), 0) || cw;
      const k = cw / tot; let x = 0;
      for (let j = 0; j < n; j++) { const w = c.list[j].w * k; out.push({ x, w }); x += w + (c.list[j].space || 0) * k; }
      return out;
    }
    const sp = c.space != null ? c.space : U.cmToPx(1.25);
    const w = Math.max(20, (cw - sp * (n - 1)) / n);
    for (let j = 0; j < n; j++) out.push({ x: j * (w + sp), w });
    return out;
  },
  /** Page par défaut (avant la première mise en page) */
  defaultPages() {
    const s = this.sections()[0];
    return [{ y: 0, x: 0, w: s.w, h: s.h, mt: s.mt, mb: s.mb, ml: s.ml, mr: s.mr, mh: s.mh, mf: s.mf, si: 0, seps: [] }];
  },

  renderPages(force) {
    if (!this.pages || !this._laidOut) this.pages = this.defaultPages();
    const pgs = this.pages;
    const n = pgs.length;
    this.pageCount = n;
    const W = this.sheetW = Math.max(...this.sections().map(s => s.w));
    const layer = this.pagesLayer;
    if (force) layer.innerHTML = '';
    while (layer.children.length > n) layer.lastChild.remove();
    while (layer.children.length < n) {
      const card = el('div', { class: 'page-card' }, [
        el('div', { class: 'hf header', contenteditable: 'true', 'data-ph': 'En-tête (double-clic pour modifier)', spellcheck: 'true' }),
        el('div', { class: 'hf footer', contenteditable: 'true', 'data-ph': 'Pied de page', spellcheck: 'true' }),
        el('div', { class: 'pnotes', style: 'position:absolute' }),
        el('span', { class: 'page-num-badge' })
      ]);
      card.querySelectorAll('.hf').forEach(h => {
        h.addEventListener('input', () => this.onHFInput(h));
        h.addEventListener('focus', () => { this.activeHF = h; });
      });
      layer.append(card);
      this.fillHF(card, layer.children.length - 1);
    }
    Array.from(layer.children).forEach((card, i) => {
      const p = pgs[i];
      Object.assign(card.style, { top: p.y + 'px', left: p.x + 'px', width: p.w + 'px', height: p.h + 'px' });
      const hd = card.querySelector('.header'), ft = card.querySelector('.footer');
      Object.assign(hd.style, { top: p.mh + 'px', left: p.ml + 'px', right: p.mr + 'px' });
      Object.assign(ft.style, { bottom: p.mf + 'px', left: p.ml + 'px', right: p.mr + 'px', top: 'auto' });
      card.querySelector('.page-num-badge').textContent = i + 1;
      // traits de séparation des colonnes
      const key = JSON.stringify(p.seps || []);
      if (card._seps !== key) {
        card._seps = key;
        card.querySelectorAll('.pl-colsep').forEach(x => x.remove());
        for (const s of p.seps || []) card.append(el('div', { class: 'pl-colsep', style: `left:${s.x.toFixed(1)}px;top:${s.y1.toFixed(1)}px;height:${Math.max(0, s.y2 - s.y1).toFixed(1)}px` }));
      }
      if (force) this.fillHF(card, i);
      else this.updateFields(card, i);
    });
    const ed = this.editor, s0 = this.sections()[0];
    const x0 = (W - s0.w) / 2;
    Object.assign(ed.style, {
      width: W + 'px',
      paddingTop: s0.mt + 'px', paddingLeft: (x0 + s0.ml) + 'px',
      paddingRight: (x0 + s0.mr) + 'px', paddingBottom: s0.mb + 'px'
    });
    const last = pgs[n - 1];
    const H = last.y + last.h;
    this.sheet.style.width = W + 'px';
    this.sheet.style.height = H + 'px';
    ed.style.minHeight = H + 'px';
  },
  fillHF(card, i) {
    const hd = card.querySelector('.header'), ft = card.querySelector('.footer');
    // Première page différente (document Word d'origine) : affichée, conservée telle quelle
    const s0 = this.sections()[0];
    const first = i === 0 && (s0.titlePg || this.page.titlePg) && this.page.first;
    for (const [elx, html, firstHtml] of [[hd, this.headerHTML, first && this.page.first.header], [ft, this.footerHTML, first && this.page.first.footer]]) {
      if (first) {
        elx.contentEditable = 'false';
        elx.title = 'En-tête/pied de la première page — conservé tel quel depuis le document d’origine';
        elx.innerHTML = firstHtml || '';
      } else {
        if (elx.contentEditable === 'false' && !document.body.classList.contains('reading')) { elx.contentEditable = 'true'; elx.removeAttribute('title'); }
        if (document.activeElement !== elx) elx.innerHTML = html;
      }
    }
    this.updateFields(card, i);
  },
  updateFields(card, i) {
    card.querySelectorAll('.pl-field[data-field]').forEach(f => {
      const v = f.dataset.field === 'page' ? String(i + 1) : String(this.pageCount);
      if (f.textContent !== v) f.textContent = v;
    });
  },
  onHFInput(h) {
    const isHeader = h.classList.contains('header');
    const html = h.innerHTML;
    if (isHeader) this.headerHTML = html; else this.footerHTML = html;
    Array.from(this.pagesLayer.children).forEach((card, i) => {
      const t = card.querySelector(isHeader ? '.header' : '.footer');
      if (t !== h && t.contentEditable !== 'false') { t.innerHTML = html; this.updateFields(card, i); }
    });
    this.changed(true);
  },
  inHF(n) { return !!(n && (n.nodeType === 1 ? n : n.parentElement)?.closest('.hf')); },
  // En-tête/pied courant (modifiable). Si la première page a un en-tête différent (Word), elle ne compte pas :
  // on prend la page 2, ou à défaut une copie invisible, pour ne jamais exporter l'en-tête de première page à la place du courant.
  headerEl() { return this.hfEl('header'); },
  footerEl() { return this.hfEl('footer'); },
  hfEl(k) {
    const all = this.pagesLayer.querySelectorAll('.' + k), s0 = this.sections()[0] || {};
    if (!((s0.titlePg || this.page.titlePg) && this.page.first)) return all[0] || null;
    if (all[1]) return all[1];
    let box = document.getElementById('pl-hf-courant-' + k);
    if (!box) { box = el('div', { id: 'pl-hf-courant-' + k, hidden: '', 'aria-hidden': 'true' }); document.body.append(box); }
    const x = el('div', { class: 'hf ' + k }); x.innerHTML = k === 'header' ? this.headerHTML : this.footerHTML;
    box.replaceChildren(x);
    return x;
  },

  /** Unités de pagination : blocs de premier niveau, et éléments de liste */
  units() {
    const out = [];
    let si = 0;
    Array.from(this.editor.children).forEach((b, k) => {
      if (b.tagName === 'STYLE' || b.hasAttribute('data-pl-artifact')) return;
      const isSect = b.tagName === 'HR' && b.classList.contains('pl-section');
      if ((b.tagName === 'UL' || b.tagName === 'OL') && b.children.length) {
        Array.from(b.children).forEach((li, j) => out.push({ el: li, top: b, si, sel: `#editor > :nth-child(${k + 1}) > :nth-child(${j + 1})`, tsel: `#editor > :nth-child(${k + 1})` }));
      } else out.push({ el: b, top: b, si, sel: `#editor > :nth-child(${k + 1})`, tsel: `#editor > :nth-child(${k + 1})` });
      if (isSect) si++;
    });
    return out;
  },

  /* ---------- Artefacts de pagination ---------- */
  /** Retire les artefacts (et recolle les nœuds texte coupés) en conservant la sélection */
  stripArtifacts(root = this.editor) {
    const arts = root.querySelectorAll('[data-pl-artifact]');
    if (!arts.length) return false;
    const sel = getSelection();
    const pts = sel.rangeCount && root.contains(sel.anchorNode) ? [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset] : null;
    const lr = this.lastRange && root.contains(this.lastRange.startContainer) ? [this.lastRange.startContainer, this.lastRange.startOffset, this.lastRange.endContainer, this.lastRange.endOffset] : null;
    const moved = new Map();  // nœud texte fusionné -> {into, add}
    for (const a of arts) {
      const prev = a.previousSibling, next = a.nextSibling;
      a.remove();
      if (prev && next && prev.nodeType === 3 && next.nodeType === 3) {
        moved.set(next, { into: prev, add: prev.length });
        prev.appendData(next.data);
        next.remove();
      }
    }
    const map = (n, o) => { while (moved.has(n)) { const m = moved.get(n); o += m.add; n = m.into; } return [n, o]; };
    const fix = p => { if (!p) return null; const [a, ao] = map(p[0], p[1]); const [b, bo] = map(p[2], p[3]); return [a, ao, b, bo]; };
    const ok = n => n && n.isConnected;
    const sp = fix(pts);
    if (sp && (sp[0] !== pts[0] || sp[2] !== pts[2]) && ok(sp[0]) && ok(sp[2])) { try { sel.setBaseAndExtent(sp[0], sp[1], sp[2], sp[3]); } catch { } }
    const lp = fix(lr);
    if (lp && ok(lp[0]) && ok(lp[2])) { try { const r = document.createRange(); r.setStart(lp[0], lp[1]); r.setEnd(lp[2], lp[3]); this.lastRange = r; } catch { } }
    return true;
  },
  /** HTML du document sans artefacts ni variables d'affichage */
  cleanHTML(html = this.editor.innerHTML) {
    return Ed.cleanString(html);
  },
  cleanString(html) {
    if (!html.includes('data-pl-artifact') && !html.includes('--pl-')) return html;
    return html
      .replace(/<tr\b[^>]*\bdata-pl-artifact\b[^>]*>[\s\S]*?<\/tr>/g, '')
      .replace(/<span\b[^>]*\bdata-pl-artifact\b[^>]*>\s*<\/span>/g, '')
      .replace(/\s*--pl-(?:lhx|lh|fr):[^;"]*;?/g, '')
      .replace(/ style="\s*"/g, '');
  },
  /** Exécute fn sur un document « propre » (exports) puis rétablit la pagination */
  async withCleanDom(fn) {
    if (this._clean) return fn();
    this._clean = 1;
    const ed = this.editor;
    this.stripArtifacts();
    const push = this.pushStyle.textContent;
    this.pushStyle.textContent = '';
    ed.classList.remove('pl-wlh');
    try { return await fn(); }
    finally {
      this._clean = 0;
      ed.classList.add('pl-wlh');
      this.pushStyle.textContent = push;
      this._layout();
    }
  },

  caretPage() {
    const r = this.lastRange;
    if (!r) return 0;
    let rect = r.getClientRects()[0] || (r.startContainer.nodeType === 1 ? r.startContainer.getBoundingClientRect() : r.startContainer.parentElement.getBoundingClientRect());
    const s = this.sheet.getBoundingClientRect();
    return this.pageOfY((rect.top - s.top) / this.zoom);
  },
  /** Géométrie de la page du curseur (règle, insertion) */
  caretGeom() {
    const pg = (this.pages || this.defaultPages())[this.caretPage()] || this.defaultPages()[0];
    const s = this.curSect();
    const c = this.colsOf(s);
    return { x: pg.x, w: pg.w, ml: s.ml, mr: s.mr, cols: c };
  },

  /** Notes de bas de page : numérotation + affichage en bas de chaque page */
  renderNotes() {
    const fns = $$('.pl-fn', this.editor);
    const per = {};
    fns.forEach((f, i) => {
      const n = String(i + 1);
      if (f.textContent !== n) f.textContent = n;
      const p = this.pageOfY(this.yInSheet(f));
      (per[p] = per[p] || []).push({ n, f });
    });
    const pgs = this.pages || this.defaultPages();
    Array.from(this.pagesLayer.children).forEach((card, i) => {
      const box = card.querySelector('.pnotes');
      const list = per[i] || [];
      const pg = pgs[i] || pgs[0];
      Object.assign(box.style, { left: pg.ml + 'px', right: pg.mr + 'px', top: (pg.h - pg.mb + 4) + 'px', fontSize: '9pt', fontFamily: 'var(--doc-font)', zIndex: 3, color: '#222', lineHeight: 1.25 });
      box.innerHTML = '';
      if (!list.length) return;
      box.append(el('div', { style: 'width:4cm;border-top:1px solid #555;margin-bottom:3px' }));
      for (const { n, f } of list) {
        box.append(el('div', { style: 'cursor:pointer', title: 'Cliquer pour modifier la note', onclick: () => this.editFootnote(f) }, [el('sup', {}, [n]), ' ', f.dataset.note || '']));
      }
    });
  },

  updateTocPages() {
    for (const toc of $$('.pl-toc', this.editor)) {
      for (const line of $$('.toc-line', toc)) {
        const h = document.getElementById(line.dataset.target);
        const pg = line.querySelector('.pg');
        if (h && pg) { const v = String(this.pageOfY(this.yInSheet(h)) + 1); if (pg.textContent !== v) pg.textContent = v; }
      }
    }
  },

  /* =====================================================================
     Historique (annuler / rétablir) par instantanés
     ===================================================================== */
  history: [], hIndex: -1,
  relayout: null, // défini plus bas (débouncé)
  changed(typing) {
    if (typing) {
      clearTimeout(this._typingTimer);
      this._typingTimer = setTimeout(() => this.commit(), 450);
    } else this.commit();
    this.relayout();
    this.onChange && this.onChange();
  },
  /* ---------- Sélection : chemins de nœuds ---------- */
  range() { const s = getSelection(); return s.rangeCount ? s.getRangeAt(0) : null; },
  /** Chemin « propre » d'un nœud : sans artefacts, nœuds texte adjacents fusionnés (comme après innerHTML) */
  pathOf(node) {
    const p = [];
    while (node && node !== this.editor) {
      const par = node.parentNode;
      if (!par) return null;
      p.unshift(this._cleanCount(par, node, Infinity));
      node = par;
    }
    return node === this.editor ? p : null;
  },
  /** Index propre de « node » dans par (ou nombre d'enfants propres avant la position lim) */
  _cleanCount(par, node, lim) {
    let i = -1, prevText = false, j = 0;
    for (const c of par.childNodes) {
      if (j++ >= lim) break;
      const skip = (c.nodeType === 1 && c.hasAttribute('data-pl-artifact')) || (c.nodeType === 3 && !c.length);
      if (!skip) { const t = c.nodeType === 3; if (!(t && prevText)) i++; prevText = t; }
      if (c === node) return Math.max(0, i);
    }
    return node ? Math.max(0, i) : i + 1;
  },
  _cleanPoint(n, o) {
    if (n.nodeType === 3) {
      for (let x = n.previousSibling; x && ((x.nodeType === 1 && x.hasAttribute('data-pl-artifact')) || x.nodeType === 3); x = x.previousSibling) if (x.nodeType === 3) o += x.length;
      return [this.pathOf(n), o];
    }
    return [this.pathOf(n), this._cleanCount(n, null, o)];
  },
  nodeAt(path) {
    let n = this.editor;
    for (const i of path) { if (!n.childNodes[i]) return null; n = n.childNodes[i]; }
    return n;
  },
  saveSel() {
    const r = this.lastRange;
    if (!r || !this.editor.contains(r.startContainer)) return null;
    const [a, ao] = this._cleanPoint(r.startContainer, r.startOffset), [b, bo] = this._cleanPoint(r.endContainer, r.endOffset);
    return a && b ? { a, ao, b, bo } : null;
  },
  restoreSel(s) {
    if (!s) return;
    const a = this.nodeAt(s.a), b = this.nodeAt(s.b);
    if (!a || !b) return;
    try {
      const r = document.createRange();
      r.setStart(a, Math.min(s.ao, a.nodeType === 3 ? a.length : a.childNodes.length));
      r.setEnd(b, Math.min(s.bo, b.nodeType === 3 ? b.length : b.childNodes.length));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      this.lastRange = r;
    } catch { /* ignore */ }
  },
  /** Remet la sélection mémorisée (après un clic dans le ruban) */
  /** Met à jour lastRange avec la sélection réelle si elle est dans le document */
  syncSel() {
    const cur = this.range();
    if (cur && (this.editor.contains(cur.commonAncestorContainer) || this.inHF(cur.commonAncestorContainer))) this.lastRange = cur.cloneRange();
  },
  focus() {
    this.syncSel();
    const r = this.lastRange;
    const target = r && this.inHF(r.commonAncestorContainer) ? (r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement).closest('.hf') : this.editor;
    if (document.activeElement !== target) target.focus({ preventScroll: true });
    if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  },
  /** Conteneur éditable actif (corps ou en-tête/pied) */
  activeRoot() {
    const r = this.lastRange;
    if (r && this.inHF(r.commonAncestorContainer)) return (r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement).closest('.hf');
    return this.editor;
  },

  /* =====================================================================
     Commandes de mise en forme
     ===================================================================== */
  exec(cmd, val = null) {
    this.focus();
    // suivi des modifications : l'ancienne mise en forme est mémorisée (w:rPrChange)
    const tracked = typeof Track !== 'undefined' && Track.on && /^(bold|italic|underline|strikeThrough)$/.test(cmd) ? Track.beforeFormat() : null;
    document.execCommand('styleWithCSS', false, true);
    document.execCommand(cmd, false, val);
    if (tracked) Track.afterFormat(tracked);
    this.afterCmd();
  },
  afterCmd() {
    const r = this.range(); if (r) this.lastRange = r.cloneRange();
    if (this.inHF(this.lastRange && this.lastRange.commonAncestorContainer)) { const h = this.activeRoot(); this.onHFInput(h); }
    this.changed(false);
    this.onSelection && this.onSelection();
  },
  /** Applique une taille en points à la sélection */
  fontSize(pt) {
    pt = Math.max(1, Math.min(1638, parseFloat(pt) || 11));
    this.focus();
    const r = this.range();
    if (!r) return;
    if (r.collapsed) { this.wrapCaret({ fontSize: pt + 'pt' }); return; }
    document.execCommand('styleWithCSS', false, true);
    document.execCommand('fontSize', false, '7');
    const root = this.activeRoot();
    $$('font[size="7"]', root).forEach(f => { const s = el('span', { style: `font-size:${pt}pt` }); s.append(...f.childNodes); f.replaceWith(s); });
    $$('[style*="xxx-large"]', root).forEach(s => { s.style.fontSize = pt + 'pt'; });
    this.cleanupSpans(root);
    this.afterCmd();
  },
  fontName(stack) {
    this.focus();
    const r = this.range();
    if (r && r.collapsed) { this.wrapCaret({ fontFamily: stack }); return; }
    this.exec('fontName', stack);
  },
  /** Curseur sans sélection : prépare un span vide pour la saisie suivante */
  wrapCaret(style) {
    const r = this.range();
    const s = el('span', { style });
    s.append(document.createTextNode('​'));
    r.insertNode(s);
    const nr = document.createRange();
    nr.setStart(s.firstChild, 1); nr.collapse(true);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(nr);
    this.lastRange = nr;
    const clean = () => { if (s.firstChild && s.firstChild.nodeType === 3 && s.textContent.length > 1) s.firstChild.textContent = s.firstChild.textContent.replace('​', ''); this.editor.removeEventListener('input', clean); };
    this.editor.addEventListener('input', clean);
    this.onSelection && this.onSelection();
  },
  cleanupSpans(root = this.editor) {
    $$('span[style=""], span:not([style]):not([class]):not([id])', root).forEach(s => s.replaceWith(...s.childNodes));
  },
  growFont(dir) {
    const steps = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
    const cur = this.currentFontPt();
    let next = dir > 0 ? steps.find(s => s > cur + 0.01) || cur + 10 : [...steps].reverse().find(s => s < cur - 0.01) || Math.max(1, cur - 1);
    this.fontSize(next);
  },
  currentFontPt() {
    const n = this.anchorEl();
    return n ? Math.round(parseFloat(getComputedStyle(n).fontSize) * 0.75 * 2) / 2 : 11;
  },
  anchorEl() {
    const r = this.lastRange;
    if (!r) return null;
    let n = r.startContainer;
    if (n.nodeType === 1 && n.childNodes[r.startOffset] && n.childNodes[r.startOffset].nodeType === 1 && !r.collapsed) n = n.childNodes[r.startOffset];
    return n.nodeType === 1 ? n : n.parentElement;
  },

  /** Blocs (paragraphes, titres, éléments de liste) touchés par la sélection */
  selectedBlocks() {
    if (document.activeElement === this.editor || (document.activeElement && document.activeElement.classList.contains('hf'))) this.syncSel();
    const r = this.lastRange;
    const root = this.activeRoot();
    if (!r) return [];
    const isB = n => n.nodeType === 1 && /^(P|H[1-6]|LI|BLOCKQUOTE|PRE|DIV)$/.test(n.tagName) && n !== root && !n.classList.contains('hf') && !n.querySelector('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div:not(.pl-anchor)');
    const blockOf = n => { n = n.nodeType === 1 ? n : n.parentElement; while (n && n !== root && !isB(n)) n = n.parentElement; return n && n !== root ? n : null; };
    const out = [];
    const a = blockOf(r.startContainer.nodeType === 1 && r.startContainer.childNodes[r.startOffset] ? r.startContainer.childNodes[r.startOffset] : r.startContainer);
    if (r.collapsed) return a ? [a] : [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, { acceptNode: n => isB(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP });
    let n;
    while ((n = w.nextNode())) if (r.intersectsNode(n)) out.push(n);
    if (!out.length && a) out.push(a);
    return out;
  },
  /** Applique un style CSS aux blocs sélectionnés */
  blockStyle(fn) {
    this.focus();
    const bl = this.selectedBlocks();
    if (!bl.length) {
      // texte directement dans la racine : on crée un paragraphe
      document.execCommand('formatBlock', false, 'p');
      bl.push(...this.selectedBlocks());
    }
    bl.forEach(fn);
    this.afterCmd();
  },
  align(a) {
    this.blockStyle(b => {
      b.style.textAlign = a === 'left' ? '' : a;
      // « Aligner à gauche » sur un bloc centré par son style (titre…) : la gauche est imposée
      if (a === 'left' && !/^(left|start)$/.test(getComputedStyle(b).textAlign)) b.style.textAlign = 'left';
      if (!b.getAttribute('style')) b.removeAttribute('style');
    });
  },
  lineSpacing(v) { this.blockStyle(b => { b.style.lineHeight = v; }); },
  paraSpace(which, pt) { this.blockStyle(b => { b.style[which === 'before' ? 'marginTop' : 'marginBottom'] = pt == null ? '' : pt + 'pt'; }); },
  indent(dir) {
    const bl = this.selectedBlocks();
    if (bl.some(b => b.tagName === 'LI')) { this.exec(dir > 0 ? 'indent' : 'outdent'); return; }
    this.blockStyle(b => {
      const cur = U.cssToPx(b.style.marginLeft) || 0;
      const step = U.cmToPx(1.25);
      const v = Math.max(0, cur + dir * step);
      b.style.marginLeft = v ? U.pxToPt(v).toFixed(1) + 'pt' : '';
    });
  },
  setStyle(tag, cls = '') {
    this.focus();
    const bl = this.selectedBlocks();
    const inList = bl.length && bl.every(b => b.tagName === 'LI');
    if (inList && tag === 'p') {
      const L = bl[0].closest('ul,ol');
      this.exec(L && L.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList');
      return;
    }
    document.execCommand('formatBlock', false, tag);
    for (const b of this.selectedBlocks()) {
      if (b.tagName.toLowerCase() !== tag) continue;
      // Le choix explicite d’un style remplace le style DOCX importé.
      b.removeAttribute('data-pstyle');
      b.classList.remove('title', 'subtitle');
      if (cls) b.classList.add(cls);
      if (!b.className) b.removeAttribute('class');
      // un style de titre remplace la mise en forme de bloc importée
      if (tag !== 'p') ['fontSize', 'color', 'fontFamily', 'fontWeight', 'fontStyle', 'marginTop', 'marginBottom', 'lineHeight'].forEach(k => b.style[k] = '');
      if (b.getAttribute('style') === '') b.removeAttribute('style');
    }
    this.afterCmd();
  },
  currentStyleKey() {
    const b = this.selectedBlocks()[0];
    if (!b) return 'p';
    const t = b.tagName.toLowerCase();
    if (t === 'h1' && b.classList.contains('title')) return 'h1.title';
    if (t === 'p' && b.classList.contains('subtitle')) return 'p.subtitle';
    return t === 'li' ? 'p' : t;
  },
  list(type, styleType) {
    const bl = this.selectedBlocks();
    const cur = bl[0] && bl[0].closest('ul,ol');
    const want = type === 'ol' ? 'insertOrderedList' : 'insertUnorderedList';
    if (cur && cur.tagName.toLowerCase() === type && styleType) {
      cur.style.listStyleType = ['disc', 'decimal'].includes(styleType) ? '' : styleType;
      if (!cur.getAttribute('style')) cur.removeAttribute('style');
      this.afterCmd(); return;
    }
    this.exec(want);
    if (styleType) {
      const b = this.selectedBlocks()[0];
      const L = b && b.closest('ul,ol');
      if (L) { L.style.listStyleType = ['disc', 'decimal'].includes(styleType) ? '' : styleType; if (!L.getAttribute('style')) L.removeAttribute('style'); this.changed(false); }
    }
  },
  clearFormatting() {
    this.focus();
    document.execCommand('removeFormat');
    const r = this.range();
    if (r && !r.collapsed) {
      // retire aussi les styles de caractère des spans entièrement sélectionnés
      $$('span[style]', this.activeRoot()).forEach(s => {
        if (r.intersectsNode(s)) ['fontFamily', 'fontSize', 'color', 'backgroundColor', 'fontWeight', 'fontStyle', 'textDecoration', 'letterSpacing', 'textTransform', 'fontVariant'].forEach(k => s.style[k] = '');
      });
      this.cleanupSpans(this.activeRoot());
    }
    this.afterCmd();
  },
  changeCase(mode) {
    this.focus();
    const r = this.range();
    if (!r || r.collapsed) return;
    const nodes = [];
    const w = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode : r.commonAncestorContainer, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) if (r.intersectsNode(n)) nodes.push(n);
    let sentenceStart = true;
    for (const t of nodes) {
      const s = t === r.startContainer ? r.startOffset : 0;
      const e = t === r.endContainer ? r.endOffset : t.length;
      const part = t.data.slice(s, e);
      let res = part;
      if (mode === 'lower') res = part.toLocaleLowerCase('fr');
      else if (mode === 'upper') res = part.toLocaleUpperCase('fr');
      else if (mode === 'title') res = part.toLocaleLowerCase('fr').replace(/(^|[\s\-'’(«])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('fr'));
      else if (mode === 'sentence') {
        res = ''; for (const ch of part.toLocaleLowerCase('fr')) {
          if (sentenceStart && /\p{L}/u.test(ch)) { res += ch.toLocaleUpperCase('fr'); sentenceStart = false; } else res += ch;
          if (/[.!?]/.test(ch)) sentenceStart = true;
        }
      } else if (mode === 'toggle') res = [...part].map(c => c === c.toLocaleUpperCase('fr') ? c.toLocaleLowerCase('fr') : c.toLocaleUpperCase('fr')).join('');
      t.data = t.data.slice(0, s) + res + t.data.slice(e);
    }
    try { r.setStart(nodes[0], r.startOffset); } catch { }
    this.afterCmd();
  },

  /* ---------- Insertion ---------- */
  insertHTML(html) { this.exec('insertHTML', html); },
  insertText(t) { this.exec('insertText', t); },
  /* ---------- Tableaux ---------- */

};
Ed.relayout = debounce(() => Ed._layout(), 40);


// Recherche et remplacement : méthodes définies dans js/editor-recherche.js
Object.assign(Ed, EdRecherche);

// Historique : méthodes définies dans js/editor-historique.js
Object.assign(Ed, EdHistorique);

// Insertions : méthodes définies dans js/editor-insertions.js
Object.assign(Ed, EdInsertions);

// Tableaux : méthodes définies dans js/editor-tableaux.js
Object.assign(Ed, EdTableaux);

// Images : méthodes définies dans js/editor-images.js
Object.assign(Ed, EdImages);

// Saisie, clavier, souris et collage : méthodes définies dans js/editor-saisie.js
Object.assign(Ed, EdSaisie);

// Éléments Office : méthode définie dans js/editor-office.js
Object.assign(Ed, EdOffice);

// Statistiques : méthodes définies dans js/editor-statistiques.js
Object.assign(Ed, EdStatistiques);

// Mise en page : méthodes définies dans js/editor-mise-en-page.js
Object.assign(Ed, EdMiseEnPage);
