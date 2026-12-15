/* =====================================================================
   Plume PDF — noyau de l'éditeur de PDF intégré
   ---------------------------------------------------------------------
   Ce fichier contient : l'état global (PdfEd.state), le système d'événements,
   les registres d'extension (onglets, commandes, outils, panneaux), l'historique
   générique, le chargement et le rendu pdf.js (pages, miniatures, couche de texte),
   le zoom, la recherche, le ruban, l'enregistrement et l'impression.

   Les annotations (js/pdf-annots.js) et l'export pdf-lib (js/pdf-export.js)
   complètent l'objet global PdfEd. L'API d'extension est décrite dans
   docs/pdf-api.md.

   Convention de coordonnées : tout est exprimé en POINTS PDF (1 pt = 1/72 pouce),
   origine = coin haut-gauche de la page NON tournée (zone visible : CropBox).
   ===================================================================== */
'use strict';

const PdfEd = (() => {
  const SC = 96 / 72;                // pixels CSS par point à 100 %
  const S = {
    open: false, name: 'document.pdf', bytes: null, pages: [], cur: 0, zoom: 1, zoomMode: 'width',
    dirty: false, selection: [], tool: 'select', tab: 'home', handle: null, path: null, doc: null, busy: false,
    thumbs: true, side: null
  };
  const api = { state: S, SC };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  api.util = { clamp, uid };

  /* ---------- Événements : 'open' 'close' 'pageschange' 'selection' 'zoom' 'save' 'tool' 'history' 'annots' 'page'
     'pageactive' (une page devient affichée) 'pagerelease' 'thumbs' ---------- */
  const ev = {};
  api.on = (e, f) => { (ev[e] = ev[e] || []).push(f); return () => api.off(e, f); };
  api.off = (e, f) => { ev[e] = (ev[e] || []).filter(x => x !== f); };
  api.emit = (e, d) => { (ev[e] || []).slice().forEach(f => { try { f(d); } catch (x) { console.error('PdfEd/' + e, x); } }); };
  api.toast = (m, ms) => toast(m, ms);
  api.dialog = o => dialog(o);

  /* ---------- Icônes propres à l'éditeur (style Lucide : trait fin, 24×24) ---------- */
  Object.assign(window.ICONS = window.ICONS || {}, {
    'pe-cursor': '<path d="M5 3l14 7-6 2-2 6z"/>',
    'pe-pen': '<path d="M3 21l3-1 12-12-2-2L4 18z"/><path d="M14 6l4 4"/>',
    'pe-eraser': '<path d="M7 21h12"/><path d="M5 15l9-9 5 5-6 6H8z"/><path d="M10 10l5 5"/>',
    'pe-rect': '<rect x="4" y="6" width="16" height="12" rx="1.5"/>',
    'pe-ellipse': '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
    'pe-line': '<path d="M4 20L20 4"/>',
    'pe-arrow': '<path d="M4 20L20 4"/><path d="M10 4h10v10"/>',
    'pe-polygon': '<path d="M12 3l8 6-3 11H7L4 9z"/>',
    'pe-cloud': '<path d="M7 18a4 4 0 0 1-.5-7.9A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9.5z"/>',
    'pe-curve': '<path d="M3 18C8 4 13 22 21 6"/>',
    'pe-note': '<path d="M4 4h16v12l-5 5H4z"/><path d="M15 21v-5h5"/>',
    'pe-stamp': '<path d="M8 3h8v7l3 3v3H5v-3l3-3z"/><path d="M5 21h14"/>',
    'pe-sign': '<path d="M3 16c3-6 5-9 6-9s-1 8 1 8 3-5 4-5 1 3 3 3 2-2 4-2"/><path d="M3 21h18"/>',
    'pe-check': '<path d="M4 12l5 5L20 6"/>',
    'pe-cross': '<path d="M5 5l14 14M19 5L5 19"/>',
    'pe-circle': '<circle cx="12" cy="12" r="8"/>',
    'pe-dot': '<circle cx="12" cy="12" r="5" fill="currentColor"/>',
    'pe-squiggly': '<path d="M3 19q2-3 4 0t4 0 4 0 4 0"/><path d="M8 4l4 11 4-11"/>',
    'pe-redact': '<rect x="3" y="9" width="18" height="6" fill="currentColor"/><path d="M5 5h14M5 19h14"/>',
    'pe-redact-go': '<rect x="3" y="9" width="18" height="6" fill="currentColor"/><path d="M8 3l4 3 4-3M8 21l4-3 4 3"/>',
    'pe-whiteout': '<rect x="4" y="5" width="16" height="14" rx="1" stroke-dasharray="3 2"/>',
    'pe-front': '<rect x="3" y="3" width="11" height="11" rx="1"/><rect x="10" y="10" width="11" height="11" rx="1" fill="currentColor" fill-opacity=".25"/>',
    'pe-back': '<rect x="10" y="10" width="11" height="11" rx="1"/><rect x="3" y="3" width="11" height="11" rx="1" fill="currentColor" fill-opacity=".25"/>',
    'pe-rotate': '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    'pe-al-l': '<path d="M4 3v18"/><rect x="7" y="6" width="13" height="4"/><rect x="7" y="14" width="8" height="4"/>',
    'pe-al-c': '<path d="M12 3v18"/><rect x="5" y="6" width="14" height="4"/><rect x="8" y="14" width="8" height="4"/>',
    'pe-al-r': '<path d="M20 3v18"/><rect x="4" y="6" width="13" height="4"/><rect x="9" y="14" width="8" height="4"/>',
    'pe-al-t': '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="13"/><rect x="14" y="7" width="4" height="8"/>',
    'pe-al-m': '<path d="M3 12h18"/><rect x="6" y="5" width="4" height="14"/><rect x="14" y="8" width="4" height="8"/>',
    'pe-al-b': '<path d="M3 20h18"/><rect x="6" y="4" width="4" height="13"/><rect x="14" y="9" width="4" height="8"/>',
    'pe-sliders': '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    'pe-fitw': '<path d="M4 7v10M20 7v10M8 12h8M10 10l-2 2 2 2M14 10l2 2-2 2"/>',
    'pe-fitp': '<rect x="6" y="3" width="12" height="18" rx="1.5"/>',
    'pe-panel-r': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    'pe-edit-text': '<path d="M4 6h10M4 12h6M4 18h8"/><path d="M14 20l1-4 6-6 3 3-6 6z" transform="translate(-3 -1) scale(.85)"/>',
    'pe-word': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8 13l1.5 5L12 13l2.5 5L16 13"/>',
    'pe-link': '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    'pe-copy2': '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>'
  });

  /* =====================================================================
     Registres d'extension
     ===================================================================== */
  const tabs = [], cmds = new Map(), tools = new Map(), panels = [];
  let ribbonStale = true;
  const stale = () => { ribbonStale = true; if (S.open) queueMicrotask(() => { if (ribbonStale) renderRibbon(); }); };

  /** Onglet du ruban. {id,label,order?} */
  api.registerTab = t => {
    const ex = tabs.find(x => x.id === t.id);
    if (ex) Object.assign(ex, t); else tabs.push({ order: tabs.length * 10, ...t });
    tabs.sort((a, b) => a.order - b.order); stale(); return t.id;
  };
  /** Commande : bouton du ruban qui exécute run(). {id,label,icon,tab,group,run,enabled,kbd,menu,render,order} */
  api.registerCommand = c => { cmds.set(c.id, { ...c, kind: 'cmd', seq: seq++ }); stale(); return c.id; };
  /** Outil : bouton à bascule + gestionnaires de pointeur. {id,label,icon,tab,group,cursor,onPointerDown,onPointerMove,onPointerUp,props,activate,deactivate} */
  api.registerTool = t => { tools.set(t.id, { ...t, kind: 'tool', seq: seq++ }); stale(); return t.id; };
  /** Panneau latéral droit. {id,title,icon,render(container),onShow?,order?} */
  api.registerPanel = p => { const i = panels.findIndex(x => x.id === p.id); if (i >= 0) panels[i] = p; else panels.push(p); if (S.open) buildDock(); return p.id; };
  let seq = 0;
  api.commands = cmds; api.tools = tools; api.panels = panels; api.tabs = tabs;
  api.run = (id, ...a) => { const c = cmds.get(id); if (c && (!c.enabled || c.enabled())) return c.run(...a); };

  /* ---------- Gestionnaires à brancher sur l'enregistrement ---------- */
  const exportHooks = [];
  /** hook(pdfLibDoc, ctx) appelé à l'export. opts.when = 'before' (avant annotations) ou 'after' (défaut) */
  api.onExport = (fn, opts = {}) => { const h = { fn, when: opts.when || 'after' }; exportHooks.push(h); return () => { const i = exportHooks.indexOf(h); if (i >= 0) exportHooks.splice(i, 1); }; };
  api._exportHooks = exportHooks;

  /* =====================================================================
     Historique générique (instantanés)
     ===================================================================== */
  const H = { stack: [], idx: -1, saved: 0, providers: new Map(), t: 0, key: null };
  const snap = label => ({
    label, bytes: S.bytes, annots: api.annots.json(), pageIds: S.pages.map(p => p.id),
    ext: Object.fromEntries([...H.providers].map(([k, v]) => [k, v.get()]))
  });
  api.history = {
    /** Un module qui garde un état à annuler/rétablir : get() renvoie un objet JSON, set(v) le restaure */
    addProvider(id, get, set) { H.providers.set(id, { get, set }); },
    init() { H.stack = [snap('Ouverture')]; H.idx = 0; H.saved = 0; S.dirty = false; },
    /** À appeler APRÈS une modification des annotations (ou de tout état suivi). coalesce : fusionne les appels rapprochés de même clé */
    commit(label, o = {}) {
      const now = Date.now();
      if (o.coalesce && H.key === o.coalesce && now - H.t < 900 && H.idx === H.stack.length - 1 && H.idx > H.saved) { H.stack[H.idx] = snap(label); }
      else {
        H.stack.length = H.idx + 1; if (H.saved > H.idx) H.saved = -1;
        H.stack.push(snap(label)); H.idx++;
        if (H.stack.length > 120) { H.stack.shift(); H.idx--; H.saved--; }
      }
      H.t = now; H.key = o.coalesce || null;
      S.dirty = H.idx !== H.saved; api.emit('history'); updateChrome();
    },
    markSaved() { H.saved = H.idx; S.dirty = false; updateChrome(); },
    canUndo: () => H.idx > 0, canRedo: () => H.idx < H.stack.length - 1,
    labels: () => ({ undo: H.idx > 0 ? H.stack[H.idx].label : null, redo: H.idx < H.stack.length - 1 ? H.stack[H.idx + 1].label : null }),
    async undo() { if (H.idx > 0 && !S.busy) { H.idx--; H.key = null; await restore(H.stack[H.idx]); } },
    async redo() { if (H.idx < H.stack.length - 1 && !S.busy) { H.idx++; H.key = null; await restore(H.stack[H.idx]); } }
  };
  async function restore(st) {
    S.busy = true; updateChrome();
    try {
      api.annots.replace(JSON.parse(st.annots));
      for (const [k, v] of H.providers) if (st.ext && k in st.ext) v.set(st.ext[k]);
      if (st.bytes !== S.bytes) { S.bytes = st.bytes; await loadDoc(st.bytes, st.pageIds); }
      else S.pages.forEach(p => api.refreshPage(p.index));
      api.select(S.selection.filter(id => api.annots.get(id)), true);
    } finally { S.busy = false; }
    S.dirty = H.idx !== H.saved; api.emit('history'); updateChrome();
  }

  /** Modification structurelle du PDF : fn(pdfLibDoc) puis rechargement du rendu en gardant les annotations.
      fn peut renvoyer { map:[ancienIndex|null,…] } (un élément par page du nouveau document) pour renuméroter les annotations. */
  api.exec = async (label, fn) => {
    if (!S.open) throw new Error('Aucun PDF ouvert');
    if (S.busy) throw new Error('Une opération est déjà en cours');
    S.busy = true; updateChrome();
    try {
      const doc = await PDFLib.PDFDocument.load(S.bytes, { updateMetadata: false });
      const oldIds = S.pages.map(p => p.id);
      const res = (await fn(doc, { ids: oldIds, pages: S.pages })) || {};
      const out = await doc.save();
      const n = doc.getPageCount();
      const map = res.map || Array.from({ length: n }, (_, i) => i < oldIds.length ? i : null);
      const used = new Set();
      const newIds = map.map(o => { if (o == null || used.has(o) || !oldIds[o]) return uid(); used.add(o); return oldIds[o]; });
      api.annots.keepPages(new Set(newIds));
      S.bytes = out;
      const top = $('.pe-scroll').scrollTop;
      await loadDoc(out, newIds);
      $('.pe-scroll').scrollTop = top;
      api.history.commit(label);
    } finally { S.busy = false; updateChrome(); }
  };

  /* =====================================================================
     Chargement pdf.js, pages, rendu
     ===================================================================== */
  let io = null, thumbIo = null, renderT = 0;
  const scale = () => S.zoom * SC;
  api.scale = scale;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

  async function loadDoc(bytes, pageIds) {
    const lib = await Formats.loadPdfJs();
    const task = lib.getDocument({ data: bytes.slice(), isEvalSupported: false });
    let doc;
    try { doc = await task.promise; } catch (e) {
      if (e && e.name === 'PasswordException') { const err = new Error('PASSWORD'); err.userMessage = 'Ce PDF est protégé par un mot de passe : Plume ne peut pas encore le modifier. Retirez la protection (avec le mot de passe) puis rouvrez-le.'; throw err; }
      throw e;
    }
    const old = S.doc;
    const metas = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const v = pg.view;
      metas.push({ index: i - 1, w: v[2] - v[0], h: v[3] - v[1], rotate: ((pg.rotate % 360) + 360) % 360, id: pageIds && pageIds[i - 1] || uid(), view: v, pdf: pg });
    }
    // libère les anciennes pages
    S.pages.forEach(p => { if (p.task) try { p.task.cancel(); } catch { } });
    S.doc = doc; S.pages = metas;
    if (old) try { old.destroy(); } catch { }
    S.cur = clamp(S.cur, 0, metas.length - 1);
    buildPages(); buildThumbs();
    if (S.zoomMode !== 'free') applyFit(); else applyZoom();
    api.emit('pageschange', S.pages); updateChrome();
  }

  function buildPages() {
    const host = $('.pe-pages'); host.textContent = '';
    if (io) io.disconnect();
    io = new IntersectionObserver(es => {
      for (const e of es) {
        const p = S.pages[+e.target.dataset.i]; if (!p) continue;
        if (e.isIntersecting) activate(p); else p.visible = false;
      }
      cleanupFar();
    }, { root: $('.pe-scroll'), rootMargin: '150% 0px' });
    for (const p of S.pages) {
      p.el = el('div', { class: 'pe-page', 'data-i': p.index, 'data-id': p.id }, [el('span', { class: 'pe-pno' }, [String(p.index + 1)])]);
      p.visible = false; p.active = false;
      host.append(p.el); io.observe(p.el);
    }
  }
  /** Libère canvas et couches des pages très éloignées de la page courante */
  function cleanupFar() {
    for (const p of S.pages) if (p.active && !p.visible && Math.abs(p.index - S.cur) > 5) release(p);
  }
  function release(p) {
    if (p.task) { try { p.task.cancel(); } catch { } p.task = null; }
    if (p.el) $$('.pe-cv,.pe-rot', p.el).forEach(n => n.remove());
    p.layers = null; p.active = false; p.cv = null; p.cvScale = 0;
    api.emit('pagerelease', p);
  }
  function rotTransform(p, s) {
    const W = p.w * s, H = p.h * s;
    switch (p.rotate) {
      case 90: return `translate(${H}px,0) rotate(90deg) scale(${s})`;
      case 180: return `translate(${W}px,${H}px) rotate(180deg) scale(${s})`;
      case 270: return `translate(0,${W}px) rotate(270deg) scale(${s})`;
      default: return `scale(${s})`;
    }
  }
  function layoutPage(p) {
    const s = scale(), sw = p.rotate % 180 ? p.h : p.w, sh = p.rotate % 180 ? p.w : p.h;
    p.el.style.width = sw * s + 'px'; p.el.style.height = sh * s + 'px';
    if (p.layers) { const r = p.layers.rot; r.style.width = p.w + 'px'; r.style.height = p.h + 'px'; r.style.transform = rotTransform(p, s); }
  }
  async function activate(p) {
    p.visible = true;
    if (!p.active) {
      p.active = true;
      const rot = el('div', { class: 'pe-rot' });
      p.layers = {
        rot, text: el('div', { class: 'pe-text' }), find: el('div', { class: 'pe-find' }),
        ann: document.createElementNS('http://www.w3.org/2000/svg', 'svg'), ui: el('div', { class: 'pe-ui' })
      };
      p.layers.ann.setAttribute('class', 'pe-ann'); p.layers.ann.setAttribute('viewBox', `0 0 ${p.w} ${p.h}`);
      p.layers.ann.setAttribute('width', p.w); p.layers.ann.setAttribute('height', p.h);
      rot.append(p.layers.text, p.layers.find, p.layers.ann, p.layers.ui);
      p.el.append(rot); layoutPage(p);
      buildText(p).catch(e => console.warn('texte', e));
      api.emit('pageactive', p);
      drawFindOn(p);
    }
    paintCanvas(p);
  }
  async function paintCanvas(p) {
    if (!p.active) return;
    const want = Math.min(scale() * dpr(), Math.sqrt(30e6 / (p.w * p.h)));
    if (p.cv && Math.abs(p.cvScale - want) < 0.01) return;
    const my = p.rtoken = (p.rtoken || 0) + 1;
    if (p.task) { try { p.task.cancel(); } catch { } }
    const cv = document.createElement('canvas'); cv.className = 'pe-cv';
    const vp = p.pdf.getViewport({ scale: want });
    cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    const task = p.pdf.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: '#ffffff' });
    p.task = task;
    try { await task.promise; } catch (e) { if (e && e.name === 'RenderingCancelledException') return; console.warn('rendu', e); return; }
    if (my !== p.rtoken || !p.active) return;
    if (p.cv) p.cv.remove();
    p.cv = cv; p.cvScale = want; p.task = null;
    p.el.insertBefore(cv, p.el.firstChild);
    api.emit('render', p);
  }
  /** Éléments de texte (cache) : coordonnées en points, origine haut-gauche de la page non tournée */
  async function getItems(i) {
    const p = S.pages[i]; if (!p) return [];
    if (p.items) return p.items;
    if (!p.itemsP) p.itemsP = p.pdf.getTextContent().then(tc => {
      const [vx0, , , vy1] = p.view;
      p.styles = tc.styles;
      p.items = tc.items.filter(it => it.str !== undefined).map((it, k) => {
        const t = it.transform, h = Math.hypot(t[2], t[3]) || it.height || 10;
        return { k, str: it.str, x: t[4] - vx0, base: vy1 - t[5], w: it.width, h, a: Math.atan2(t[1], t[0]), fontName: it.fontName, eol: !!it.hasEOL, tr: t };
      });
      return p.items;
    });
    return p.itemsP;
  }
  api.getTextItems = getItems;
  async function buildText(p) {
    const items = await getItems(p.index);
    if (!p.layers) return;
    const box = p.layers.text; box.textContent = '';
    const frag = document.createDocumentFragment(), spans = [];
    for (const it of items) {
      if (!it.str) continue;
      const sp = document.createElement('span'); sp.textContent = it.str; sp.dataset.k = it.k;
      const asc = .85 * it.h, st = p.styles && p.styles[it.fontName];
      sp.style.cssText = `left:${it.x}px;top:${it.base - asc}px;font-size:${it.h}px;font-family:${st && st.fontFamily || 'sans-serif'};transform-origin:0 ${asc}px`;
      frag.append(sp); spans.push([sp, it]);
      if (it.eol) { const br = document.createElement('br'); br.setAttribute('role', 'presentation'); frag.append(br); }
    }
    box.append(frag);
    const ws = spans.map(([sp]) => sp.offsetWidth);       // une seule mesure groupée
    spans.forEach(([sp, it], j) => {
      const sx = ws[j] ? it.w / ws[j] : 1;
      const t = (Math.abs(it.a) > .001 ? `rotate(${-it.a}rad) ` : '') + (Math.abs(sx - 1) > .01 && isFinite(sx) ? `scaleX(${sx})` : '');
      if (t) sp.style.transform = t;
    });
  }

  /** Point de page (pt) à partir d'une position écran */
  api.clientToPage = (p, cx, cy) => {
    // positions écran → px CSS (zoom de l'interface, préférence « taille ») → points de la page
    const r = p.el.getBoundingClientRect(), s = scale(), u = uiZoom(), dx = (cx - r.left) / u, dy = (cy - r.top) / u;
    switch (p.rotate) {
      case 90: return { x: dy / s, y: p.h - dx / s };
      case 180: return { x: p.w - dx / s, y: p.h - dy / s };
      case 270: return { x: p.w - dy / s, y: dx / s };
      default: return { x: dx / s, y: dy / s };
    }
  };
  api.pageAt = (cx, cy) => {
    const t = document.elementFromPoint(cx, cy), pe = t && t.closest && t.closest('.pe-page');
    return pe ? S.pages[+pe.dataset.i] : null;
  };
  api.refreshPage = i => { const p = S.pages[i]; if (p && p.active) { api.emit('pageactive', p); drawFindOn(p); } };

  /** Rend une page dans un canvas (scale = pixels par point). opts : { unrotated, background } */
  api.renderPageToCanvas = async (i, sc = 1, opts = {}) => {
    const p = S.pages[i]; if (!p) throw new Error('Page inconnue');
    const vp = p.pdf.getViewport({ scale: sc, rotation: opts.unrotated ? 0 : p.rotate });
    if (!Number.isFinite(vp.width) || !Number.isFinite(vp.height) || vp.width <= 0 || vp.height <= 0
        || vp.width > 32767 || vp.height > 32767 || vp.width * vp.height > 64000000) {
      throw new Error('La page est trop grande pour ce niveau de résolution. Réduisez la résolution.');
    }
    const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    await p.pdf.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: opts.background || '#ffffff' }).promise;
    return cv;
  };
  api.getPdfJsDoc = () => S.doc;

  /* ---------- Miniatures ---------- */
  function buildThumbs() {
    const host = $('.pe-thumbs'); host.textContent = '';
    if (thumbIo) thumbIo.disconnect();
    thumbIo = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { thumbIo.unobserve(e.target); paintThumb(S.pages[+e.target.dataset.i]); } }), { root: host, rootMargin: '200px 0px' });
    for (const p of S.pages) {
      const sw = p.rotate % 180 ? p.h : p.w, sh = p.rotate % 180 ? p.w : p.h, tw = 112, th = Math.round(tw * sh / sw);
      p.thumbEl = el('button', { class: 'pe-th' + (p.index === S.cur ? ' on' : ''), 'data-i': p.index, 'data-id': p.id, title: 'Page ' + (p.index + 1), onclick: () => api.goToPage(p.index) },
        [el('span', { class: 'pe-th-pg', style: { width: tw + 'px', height: th + 'px' } }), el('span', { class: 'pe-th-n' }, [String(p.index + 1)])]);
      host.append(p.thumbEl); thumbIo.observe(p.thumbEl);
    }
    api.emit('thumbs', S.pages);
  }
  async function paintThumb(p) {
    if (!p || !p.thumbEl) return;
    try {
      const sw = p.rotate % 180 ? p.h : p.w, k = (112 * dpr()) / sw;
      const cv = await api.renderPageToCanvas(p.index, k);
      cv.style.cssText = 'width:100%;height:100%;display:block';
      const host = $('.pe-th-pg', p.thumbEl); if (host) { host.textContent = ''; host.append(cv); }
    } catch { /* page supprimée entre-temps */ }
  }
  api.refreshThumbs = () => { buildThumbs(); };

  /* ---------- Zoom et défilement ---------- */
  function fitScale(mode) {
    const sc = $('.pe-scroll'), p = S.pages[S.cur] || S.pages[0]; if (!p) return SC;
    const sw = p.rotate % 180 ? p.h : p.w, sh = p.rotate % 180 ? p.w : p.h;
    const fw = (sc.clientWidth - 36) / sw;
    return mode === 'page' ? Math.min(fw, (sc.clientHeight - 28) / sh) : fw;
  }
  function applyFit() { S.zoom = clamp(fitScale(S.zoomMode) / SC, .1, 6); applyZoom(); }
  function applyZoom() {
    $('.pe-pages').style.setProperty('--pe-inv', String(1 / scale()));
    S.pages.forEach(layoutPage);
    clearTimeout(renderT); renderT = setTimeout(() => S.pages.forEach(p => { if (p.visible) paintCanvas(p); }), 140);
    updateChrome(); api.emit('zoom', S.zoom);
  }
  /** z : nombre (1 = 100 %), 'width' ou 'page' */
  api.setZoom = (z, anchor) => {
    const sc = $('.pe-scroll');
    if (z === 'width' || z === 'page') { S.zoomMode = z; applyFit(); return; }
    const old = scale(), r = sc.getBoundingClientRect();
    const u = uiZoom(), ax = anchor ? (anchor.x - r.left) / u : sc.clientWidth / 2, ay = anchor ? (anchor.y - r.top) / u : sc.clientHeight / 2;
    const dx = (sc.scrollLeft + ax) / old, dy = (sc.scrollTop + ay) / old;
    S.zoomMode = 'free'; S.zoom = clamp(z, .1, 6); applyZoom();
    const n = scale(); sc.scrollLeft = dx * n - ax; sc.scrollTop = dy * n - ay;
  };
  api.goToPage = (i, smooth) => {
    const p = S.pages[clamp(i, 0, S.pages.length - 1)]; if (!p) return;
    $('.pe-scroll').scrollTo({ top: p.el.offsetTop - 12, behavior: smooth ? 'smooth' : 'auto' });
    setCur(p.index);
  };
  function setCur(i) {
    if (i === S.cur) return;
    S.cur = i; $$('.pe-th').forEach(t => t.classList.toggle('on', +t.dataset.i === i));
    const t = S.pages[i] && S.pages[i].thumbEl; if (t && t.scrollIntoView) { const h = $('.pe-thumbs'), tr = t.getBoundingClientRect(), hr = h.getBoundingClientRect(); if (tr.top < hr.top || tr.bottom > hr.bottom) h.scrollTop += (tr.top - hr.top) / uiZoom() - 40; }
    updateChrome(); api.emit('page', i);
  }
  function onScroll() {
    const sc = $('.pe-scroll'), y = sc.scrollTop + sc.clientHeight * .35;
    let best = 0;
    for (const p of S.pages) { if (p.el.offsetTop <= y) best = p.index; else break; }
    setCur(best);
  }

  /* =====================================================================
     Recherche dans le texte
     ===================================================================== */
  const F = { q: '', hits: [], idx: -1, tok: 0 };
  const normChar = c => (c.normalize('NFD')[0] || c).toLowerCase()[0] || c;
  const norm = s => { let o = ''; for (const c of s) o += normChar(c); return o; };
  /** Rectangle (pt) d'un élément de texte, éventuellement une portion [a,b[ de ses caractères */
  api.itemRect = (it, a = 0, b = null) => {
    const n = it.str.length || 1; b = b == null ? n : b;
    return { x: it.x + it.w * a / n, y: it.base - .85 * it.h, w: Math.max(1, it.w * (b - a) / n), h: it.h * 1.05 };
  };
  async function runSearch(q) {
    const tok = ++F.tok; F.q = q; F.hits = []; F.idx = -1; S.pages.forEach(drawFindOn); updateFindUi();
    if (!q.trim()) return;
    const nq = norm(q);
    for (let i = 0; i < S.pages.length; i++) {
      const items = await getItems(i); if (tok !== F.tok) return;
      let str = '', map = [];
      items.forEach((it, k) => {
        if (!it.str && !it.eol) return;
        if (str && !/\s$/.test(str) && !/^\s/.test(it.str)) { const prev = items[map.length ? map[map.length - 1].k : k]; const gap = prev && (it.x - (prev.x + prev.w)); if (!prev || it.eol || Math.abs(it.base - prev.base) > prev.h * .4 || gap > prev.h * .15) { str += ' '; map.push({ k: -1 }); } }
        for (let c = 0; c < it.str.length; c++) { str += it.str[c]; map.push({ k, c }); }
        if (it.eol) { str += ' '; map.push({ k: -1 }); }
      });
      const ns = norm(str); let at = 0, from;
      while ((from = ns.indexOf(nq, at)) >= 0) {
        const rects = [], by = new Map();
        for (let j = from; j < from + nq.length; j++) { const m = map[j]; if (m && m.k >= 0) { const o = by.get(m.k) || [m.c, m.c + 1]; o[1] = m.c + 1; by.set(m.k, o); } }
        for (const [k, [a, b]] of by) rects.push(api.itemRect(items[k], a, b));
        if (rects.length) F.hits.push({ page: i, rects });
        at = from + Math.max(1, nq.length);
      }
      if (F.hits.length && F.idx < 0) { F.idx = 0; gotoHit(); }
      S.pages.forEach(drawFindOn); updateFindUi();
    }
    if (!F.hits.length) updateFindUi();
  }
  function drawFindOn(p) {
    if (!p.layers) return; const box = p.layers.find; box.textContent = '';
    F.hits.forEach((h, n) => { if (h.page === p.index) for (const r of h.rects) box.append(el('div', { class: 'pe-hit' + (n === F.idx ? ' cur' : ''), style: { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' } })); });
  }
  function gotoHit() {
    const h = F.hits[F.idx]; if (!h) return;
    const p = S.pages[h.page], r = h.rects[0], sc = $('.pe-scroll');
    const y = p.el.offsetTop + (p.rotate === 0 ? r.y * scale() : p.rotate === 180 ? (p.h - r.y) * scale() : p.rotate === 90 ? r.x * scale() : (p.w - r.x) * scale());
    if (y < sc.scrollTop + 60 || y > sc.scrollTop + sc.clientHeight - 80) sc.scrollTo({ top: y - sc.clientHeight / 3 });
    S.pages.forEach(drawFindOn);
  }
  function updateFindUi() {
    const c = $('.pe-find-count'); if (!c) return;
    c.textContent = !F.q.trim() ? '' : F.hits.length ? `${F.idx + 1} / ${F.hits.length}` : 'Aucun résultat';
  }
  api.find = {
    open() { const b = $('.pe-search'); b.hidden = false; const i = $('input', b); i.focus(); i.select(); },
    close() { $('.pe-search').hidden = true; F.q = ''; F.hits = []; F.tok++; S.pages.forEach(drawFindOn); },
    next(d = 1) { if (!F.hits.length) return; F.idx = (F.idx + d + F.hits.length) % F.hits.length; gotoHit(); updateFindUi(); },
    run: runSearch
  };

  /* =====================================================================
     Interface : espace de travail
     ===================================================================== */
  let root = null;
  function buildUi() {
    if (root) return;
    root = el('div', { id: 'pdfEd', role: 'application', 'aria-label': 'Plume PDF' });
    const logo = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); logo.setAttribute('viewBox', '0 0 512 512'); logo.setAttribute('class', 'pe-logo');
    logo.innerHTML = '<use href="#plume-logo"/>';
    const tbtn = (id, ic, label, fn, cls = '') => el('button', { class: 'pe-tb ' + cls, 'data-pe': id, title: label, onmousedown: e => e.preventDefault(), onclick: fn }, [icon(ic), cls.includes('txt') ? el('span', {}, [label]) : null]);
    root.append(
      el('header', { class: 'pe-title' }, [
        logo, el('b', { class: 'pe-brand' }, ['Plume ', el('i', {}, ['PDF'])]),
        el('span', { class: 'pe-name', id: 'peName' }), el('span', { class: 'pe-state', id: 'peState' }),
        el('span', { class: 'pe-grow' }),
        tbtn('undo', 'undo-2', 'Annuler (Ctrl+Z)', () => api.history.undo()), tbtn('redo', 'redo-2', 'Rétablir (Ctrl+Y)', () => api.history.redo()),
        tbtn('save', 'save', 'Enregistrer', () => api.save(), 'txt primary'),
        tbtn('close', 'x', 'Fermer', () => api.requestClose())
      ]),
      el('nav', { class: 'pe-tabs', role: 'tablist' }),
      el('section', { class: 'pe-ribbon', onwheel: e => { const r = e.currentTarget; if (r.scrollWidth > r.clientWidth + 1 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { r.scrollLeft += e.deltaY; e.preventDefault(); } } }),
      el('div', { class: 'pe-hint', hidden: true }),
      el('div', { class: 'pe-search', hidden: true }, [
        icon('search'), el('input', { type: 'text', placeholder: 'Rechercher dans le PDF', 'aria-label': 'Rechercher', spellcheck: 'false', oninput: debounce(e => runSearch(e.target.value), 220), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); if (F.q !== e.target.value) runSearch(e.target.value); else api.find.next(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') api.find.close(); } }),
        el('span', { class: 'pe-find-count' }),
        el('button', { class: 'pe-tb', title: 'Précédent', onclick: () => api.find.next(-1) }, [icon('chevron-left')]),
        el('button', { class: 'pe-tb', title: 'Suivant', onclick: () => api.find.next(1) }, [icon('chevron-right')]),
        el('button', { class: 'pe-tb', title: 'Fermer la recherche', onclick: () => api.find.close() }, [icon('x')])
      ]),
      el('div', { class: 'pe-body' }, [
        el('aside', { class: 'pe-thumbs', 'aria-label': 'Miniatures' }),
        el('div', { class: 'pe-scroll', tabindex: '0' }, [el('div', { class: 'pe-pages' })]),
        el('aside', { class: 'pe-side', hidden: true }, [el('div', { class: 'pe-side-h' }), el('div', { class: 'pe-side-b' })]),
        el('nav', { class: 'pe-dock', 'aria-label': 'Panneaux' })
      ]),
      el('footer', { class: 'pe-status' }, [
        el('button', { class: 'sb', id: 'peThumbsBtn', title: 'Afficher / masquer les miniatures', onclick: () => api.toggleThumbs() }, [icon('panel-left')]),
        el('button', { class: 'sb', id: 'pePage', title: 'Aller à la page…', onclick: gotoDialog }, ['Page 1 / 1']),
        el('span', { class: 'sb', id: 'peMsg' }),
        el('span', { class: 'pe-grow' }),
        el('button', { class: 'sb', title: 'Ajuster à la largeur', onclick: () => api.setZoom('width') }, [icon('pe-fitw')]),
        el('button', { class: 'sb', title: 'Page entière', onclick: () => api.setZoom('page') }, [icon('pe-fitp')]),
        el('button', { class: 'sb', title: 'Zoom arrière (Ctrl+−)', onclick: () => api.setZoom(S.zoom / 1.2) }, ['−']),
        el('input', { type: 'range', id: 'peZoomRange', min: '10', max: '400', step: '5', value: '100', 'aria-label': 'Zoom', oninput: e => api.setZoom(+e.target.value / 100) }),
        el('button', { class: 'sb', title: 'Zoom avant (Ctrl++)', onclick: () => api.setZoom(S.zoom * 1.2) }, ['+']),
        el('button', { class: 'sb', id: 'peZoomPct', title: 'Zoom 100 %', onclick: () => api.setZoom(1) }, ['100 %'])
      ]),
      el('div', { class: 'pe-busy', hidden: true }, [el('div', { class: 'pe-spin' }), el('span', { id: 'peBusyMsg' }, ['Un instant…'])])
    );
    document.body.append(root);
    const sc = $('.pe-scroll');
    sc.addEventListener('scroll', () => { cancelAnimationFrame(onScroll.r); onScroll.r = requestAnimationFrame(onScroll); }, { passive: true });
    sc.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault(); api.setZoom(S.zoom * Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), { x: e.clientX, y: e.clientY });
    }, { passive: false });
    initPinch(sc);
    new ResizeObserver(() => { if (S.open && S.zoomMode !== 'free') applyFit(); }).observe(sc);
    initDragDrop();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('beforeunload', e => { if (S.open && S.dirty) { e.preventDefault(); e.returnValue = ''; } });
    document.addEventListener('paste', onPaste);
  }

  /* Pincement à deux doigts (tactile) */
  function initPinch(sc) {
    const pts = new Map(); let d0 = 0, z0 = 1;
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    sc.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { d0 = dist(); z0 = S.zoom; api.emit('pinch', true); } });
    sc.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && d0) { const [a, b] = [...pts.values()]; api.setZoom(z0 * dist() / d0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); }
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) d0 = 0; };
    sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up);
  }

  function gotoDialog() {
    const inp = el('input', { type: 'number', min: 1, max: S.pages.length, value: S.cur + 1, style: 'width:100%' });
    dialog({ title: 'Aller à la page', body: el('div', { class: 'fld' }, [el('label', {}, [`Page (1 à ${S.pages.length})`]), inp]), buttons: [{ label: 'Annuler', value: null }, { label: 'Aller', primary: true, value: true }] })
      .then(v => { if (v) api.goToPage(clamp((+inp.value || 1) - 1, 0, S.pages.length - 1)); });
  }

  /* ---------- Ruban ---------- */
  function renderRibbon() {
    ribbonStale = false;
    const bar = $('.pe-tabs'), rib = $('.pe-ribbon'); if (!bar) return;
    bar.textContent = '';
    const visibleTabs = tabs.filter(t => !t.hidden);
    if (!visibleTabs.find(t => t.id === S.tab)) S.tab = visibleTabs[0] && visibleTabs[0].id;
    for (const t of visibleTabs) bar.append(el('button', { class: 'pe-tab' + (t.id === S.tab ? ' active' : ''), role: 'tab', title: t.label, 'aria-selected': t.id === S.tab, onclick: () => { S.tab = t.id; renderRibbon(); } }, [t.label]));
    rib.textContent = '';
    const items = [...cmds.values(), ...tools.values()].filter(i => i.tab === S.tab && !i.hidden).sort((a, b) => (a.order ?? 1e6) - (b.order ?? 1e6) || a.seq - b.seq);
    const groups = new Map();
    items.forEach(i => { const g = i.group || ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
    for (const [g, list] of groups) {
      const box = el('div', { class: 'pe-grp-items' });
      list.forEach(i => box.append(ribbonButton(i)));
      rib.append(el('div', { class: 'pe-grp' }, [box, g ? el('div', { class: 'pe-grp-n' }, [g]) : null]));
    }
    if (!items.length) rib.append(el('div', { class: 'pe-empty' }, [icon('info'), ' Les outils de cet onglet arrivent bientôt : ils sont ajoutés par des modules (voir docs/pdf-api.md).']));
    refreshRibbon();
  }
  function ribbonButton(i) {
    if (i.render) { const n = i.render(); if (n) { n.dataset.peId = i.id; return n; } }
    const b = el('button', {
      class: 'pe-rb', 'data-id': i.id, title: i.label + (i.kbd ? ` (${i.kbd})` : ''), 'data-tip-desc': i.tip || i.desc || null, onmousedown: e => e.preventDefault(),
      onclick: e => {
        if (i.menu) { openMenu(b, i); return; }
        if (i.kind === 'tool') api.setTool(i.id); else api.run(i.id, e);
      }
    }, [icon(i.icon || 'sparkles'), el('span', {}, [i.short || i.label]), i.menu ? el('i', { class: 'pe-caret' }, ['▾']) : null]);
    return b;
  }
  function refreshRibbon() {
    $$('.pe-rb').forEach(b => {
      const i = cmds.get(b.dataset.id) || tools.get(b.dataset.id); if (!i) return;
      b.classList.toggle('on', i.kind === 'tool' ? S.tool === i.id : !!(i.active && i.active()));
      b.disabled = !!(i.enabled && !i.enabled()) || (S.busy && i.kind === 'cmd');
    });
  }
  /** Petit menu déroulant sous un bouton : item.menu() renvoie [{label, icon?, run, checked?}] */
  function openMenu(anchor, item) {
    closeMenu();
    const m = el('div', { class: 'pe-menu' });
    for (const o of item.menu()) {
      if (o === '-') { m.append(el('hr')); continue; }
      m.append(el('button', { class: o.checked ? 'on' : '', style: o.style || null, onmousedown: e => e.preventDefault(), onclick: () => { closeMenu(); o.run(); } }, [o.icon ? icon(o.icon) : null, o.label]));
    }
    root.append(m);
    const u = uiZoom(), r = anchor.getBoundingClientRect(); m.style.left = Math.min(r.left / u, innerWidth / u - 250) + 'px'; m.style.top = r.bottom / u + 2 + 'px';
    setTimeout(() => document.addEventListener('pointerdown', closeMenu, { once: true, capture: true }), 0);
  }
  const closeMenu = e => { if (e && e.target && e.target.closest && e.target.closest('.pe-menu')) { return; } $$('.pe-menu').forEach(m => m.remove()); };
  api.openMenu = openMenu;

  /* ---------- Panneaux latéraux ---------- */
  function buildDock() {
    const dock = $('.pe-dock'); if (!dock) return; dock.textContent = '';
    for (const p of panels) dock.append(el('button', { class: 'pe-dk' + (S.side === p.id ? ' on' : ''), title: p.title, onclick: () => api.showPanel(S.side === p.id ? null : p.id) }, [icon(p.icon || 'pe-sliders')]));
  }
  api.showPanel = id => {
    S.side = id; const side = $('.pe-side'), p = panels.find(x => x.id === id);
    side.hidden = !p; root.classList.toggle('pe-side-open', !!p);
    if (p) { $('.pe-side-h', side).textContent = p.title; const b = $('.pe-side-b', side); b.textContent = ''; p.render(b); if (p.onShow) p.onShow(b); }
    buildDock();
  };
  api.refreshPanel = () => { const p = panels.find(x => x.id === S.side); if (p && p.update) p.update($('.pe-side-b')); else if (p) { const b = $('.pe-side-b'); b.textContent = ''; p.render(b); } };
  api.toggleThumbs = () => { S.thumbs = !S.thumbs; root.classList.toggle('pe-no-thumbs', !S.thumbs); if (S.zoomMode !== 'free') setTimeout(applyFit, 30); };
  api.hint = (html, cls) => { const h = $('.pe-hint'); if (!html) { h.hidden = true; h.innerHTML = ''; return; } h.innerHTML = html; h.className = 'pe-hint' + (cls ? ' ' + cls : ''); h.hidden = false; };
  api.busy = (on, msg) => { const b = $('.pe-busy'); b.hidden = !on; if (msg) $('#peBusyMsg').textContent = msg; };

  /* ---------- Barre de titre et barre d'état ---------- */
  function updateChrome() {
    if (!root) return;
    $('#peName').textContent = S.name;
    $('#peState').textContent = S.busy ? '• Traitement…' : S.dirty ? '• Modifié' : '';
    $('#peState').classList.toggle('mod', S.dirty && !S.busy);
    const u = $('[data-pe=undo]'), r = $('[data-pe=redo]');
    if (u) { u.disabled = !api.history.canUndo() || S.busy; const l = api.history.labels(); u.title = l.undo ? 'Annuler : ' + l.undo + ' (Ctrl+Z)' : 'Annuler'; }
    if (r) { r.disabled = !api.history.canRedo() || S.busy; const l = api.history.labels(); r.title = l.redo ? 'Rétablir : ' + l.redo + ' (Ctrl+Y)' : 'Rétablir'; }
    $('#pePage').textContent = `Page ${S.cur + 1} / ${S.pages.length || 1}`;
    $('#peZoomPct').textContent = Math.round(S.zoom * 100) + ' %';
    const z = $('#peZoomRange'); if (z) z.value = String(Math.round(S.zoom * 100));
    $('.pe-busy').hidden = !S.busy && $('.pe-busy').dataset.keep !== '1';
    refreshRibbon();
  }
  api.updateChrome = updateChrome;

  /* ---------- Outils : activation ---------- */
  api.setTool = id => {
    const t = tools.get(id) || tools.get('select'); if (!t) return;
    const prev = tools.get(S.tool);
    if (prev && prev.deactivate) prev.deactivate();
    S.tool = t.id; root.dataset.tool = t.id; root.classList.toggle('pe-drawing', !!t.draw);
    if (t.activate) t.activate();
    $('.pe-scroll').style.cursor = t.cursor || '';
    api.emit('tool', t.id); updateChrome();
  };

  /* ---------- Glisser-déposer et coller ---------- */
  function initDragDrop() {
    root.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); root.classList.add('pe-drop'); } });
    root.addEventListener('dragleave', e => { if (e.target === root || !root.contains(e.relatedTarget)) root.classList.remove('pe-drop'); });
    root.addEventListener('drop', async e => {
      root.classList.remove('pe-drop');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
      e.preventDefault();
      if (/^image\//.test(f.type)) { const p = api.pageAt(e.clientX, e.clientY) || S.pages[S.cur]; api.addImageFile && api.addImageFile(f, p.index, api.clientToPage(p, e.clientX, e.clientY)); }
      else if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) App.openFile(f);
    });
  }
  function onPaste(e) {
    if (!S.open || document.querySelector('.dlg-back')) return;
    if (e.target.closest && e.target.closest('input,textarea,[contenteditable]')) return;
    const cd = e.clipboardData; if (!cd) return;
    const img = [...cd.items].find(i => i.kind === 'file' && /^image\//.test(i.type));
    if (img) { e.preventDefault(); api.addImageFile && api.addImageFile(img.getAsFile(), S.cur, null); return; }
    const txt = cd.getData('text/plain');
    if (txt && !(api.clipboardHas && api.clipboardHas())) { e.preventDefault(); api.addTextAnnot && api.addTextAnnot(txt); }
  }

  /* ---------- Clavier (global à l'espace de travail) ---------- */
  function onKey(e) {
    if (!S.open || document.querySelector('.dlg-back')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable]');
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    // le noyau de Plume (traitement de texte) ne doit jamais voir ces raccourcis tant que l'éditeur de PDF est ouvert
    if (mod && ['s', 'p', 'o', 'n', 'f', 'h'].includes(k)) {
      eat();
      if (k === 's') api.save(e.shiftKey);
      else if (k === 'p') api.print();
      else if (k === 'o') App.openPicker();
      else if (k === 'f') api.find.open();
      return;
    }
    if (e.key === 'F12') { eat(); api.save(true); return; }
    if (typing) return;
    if (mod && k === 'z' && !e.shiftKey) { eat(); api.history.undo(); return; }
    if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { eat(); api.history.redo(); return; }
    if (mod && (e.key === '+' || e.key === '=')) { eat(); api.setZoom(S.zoom * 1.2); return; }
    if (mod && (e.key === '-' || e.key === '_')) { eat(); api.setZoom(S.zoom / 1.2); return; }
    if (mod && e.key === '0') { eat(); api.setZoom('width'); return; }
    if (e.key === 'Escape' && !$('.pe-search').hidden) { api.find.close(); return; }
    if (mod) e.stopImmediatePropagation();
  }

  /* =====================================================================
     Ouverture, fermeture, enregistrement, impression
     ===================================================================== */
  /** Ouvre un PDF : File | Blob | {bytes,name}. opts : { handle, path } */
  api.open = async (src, opts = {}) => {
    buildUi();
    try { await api.ensureLibs(); } catch (e) { dialog({ title: 'Éditeur de PDF indisponible', body: '<p>Les bibliothèques PDF n’ont pas pu être chargées : ' + htmlEsc(e.message || e) + '</p>', buttons: [{ label: 'OK', primary: true }] }); return false; }
    let bytes, name;
    if (src instanceof Uint8Array || src instanceof ArrayBuffer) { bytes = new Uint8Array(src); name = opts.name || 'document.pdf'; }
    else if (src && src.bytes && typeof src.bytes !== 'function') { bytes = new Uint8Array(src.bytes); name = src.name || 'document.pdf'; }
    else {
      try { if (window.Ressources) Ressources.verifierFichier(src); }   // V8-25 : refus avant lecture
      catch (e) { dialog({ title: 'Fichier trop volumineux', body: `<p style="line-height:1.55">${e.userMessage}</p>`, buttons: [{ label: 'OK', primary: true }] }); return false; }
      bytes = new Uint8Array(await src.arrayBuffer()); name = src.name || opts.name || 'document.pdf'; }
    if (S.open) { if (!(await confirmDiscard())) return; resetState(); }
    S.name = /\.pdf$/i.test(name) ? name : name.replace(/\.[^.]+$/, '') + '.pdf';
    S.bytes = bytes; S.handle = opts.handle || null; S.path = opts.path || null;
    S.open = true; S.selection = []; S.cur = 0; S.zoomMode = 'width'; S.dirty = false;
    root.classList.add('open'); document.documentElement.classList.add('pdfed-open');
    S.thumbs = innerWidth > 820; root.classList.toggle('pe-no-thumbs', !S.thumbs);
    api.busy(true, 'Ouverture du PDF…'); $('.pe-busy').dataset.keep = '1';
    try {
      api.annots.replace([]);
      await loadDoc(bytes);
      api.history.init();
      renderRibbon(); buildDock();
      api.setTool('select'); api.showPanel(innerWidth > 820 ? (S.side === null ? 'props' : S.side) : null);   // petit écran : panneau fermé par défaut
      $('.pe-scroll').scrollTop = 0;
      api.emit('open', { name: S.name });
      api.hint(null);
    } catch (e) {
      console.error(e); resetState(); closeUi();
      dialog({ title: 'Impossible d’ouvrir le PDF', body: `<p style="line-height:1.55">${e.userMessage || htmlEsc(S.name) + ' n’a pas pu être lu : ' + htmlEsc(e.message || String(e))}</p>`, buttons: [{ label: 'OK', primary: true }] });
      return false;
    } finally { $('.pe-busy').dataset.keep = ''; api.busy(false); updateChrome(); }
    return true;
  };
  function resetState() {
    S.selection = []; S.pages.forEach(p => { if (p.task) try { p.task.cancel(); } catch { } });
    if (S.doc) try { S.doc.destroy(); } catch { }
    S.doc = null; S.pages = []; S.bytes = null; S.dirty = false; S.open = false;
    F.q = ''; F.hits = [];
    api.annots.replace([]); api.clearSelectionUi && api.clearSelectionUi();
  }
  function closeUi() {
    if (!root) return;
    root.classList.remove('open'); document.documentElement.classList.remove('pdfed-open');
    $('.pe-pages').textContent = ''; $('.pe-thumbs').textContent = ''; api.find.close(); api.hint(null); closeMenu(); S.tool = 'select'; root.dataset.tool = 'select'; root.classList.remove('pe-drawing');
  }
  async function confirmDiscard() {
    if (!S.dirty) return true;
    const r = await dialog({
      title: 'Ce PDF a été modifié', body: `<p style="line-height:1.55"><b>${htmlEsc(S.name)}</b> contient des modifications non enregistrées. Voulez-vous l’enregistrer avant de continuer ?</p>`,
      buttons: [{ label: 'Annuler', value: 'cancel' }, { label: 'Ne pas enregistrer', value: 'discard' }, { label: 'Enregistrer', primary: true, value: 'save' }]
    });
    if (r === 'save') { return await api.save(); }
    return r === 'discard';
  }
  api.requestClose = async () => {
    if (!S.open) return true;
    if (!(await confirmDiscard())) return false;
    resetState(); closeUi(); api.emit('close'); return true;
  };
  api.isOpen = () => S.open;
  api.pageCount = () => S.pages.length;
  api.isDirty = () => S.open && S.dirty;
  /** Ferme sans rien demander (utilisé par « Document → Word ») */
  api.forceClose = () => { resetState(); closeUi(); api.emit('close'); };

  /** Charge pdf-lib et fontkit à la demande (≈ 1,2 Mo, mis en cache par le service worker) */
  const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Chargement impossible : ' + src)); document.head.append(s); });
  let libsP = null;
  api.ensureLibs = () => libsP || (libsP = (async () => {
    if (typeof PDFLib === 'undefined') await loadScript('vendor/pdf-lib.min.js');
    if (typeof fontkit === 'undefined') await loadScript('vendor/fontkit.umd.min.js');
    api._bindLib();
  })().catch(e => { libsP = null; throw e; }));
  api.buildBytes = () => api._build();           // défini dans pdf-export.js
  api.blob = async () => new Blob([await api.buildBytes()], { type: 'application/pdf' });

  /** Enregistrer (asNew : « Enregistrer sous »). Renvoie true si le fichier est écrit. */
  api.save = async (asNew = false) => {
    if (!S.open || S.busy) return false;
    try {
      api.busy(true, 'Enregistrement…'); $('.pe-busy').dataset.keep = '1';
      if (api.pendingRedactions && api.pendingRedactions() && !(await api.applyRedactions({ auto: true }))) return false;
      const blob = await api.blob();
      let fname = S.name.replace(/[\\/:*?"<>|]/g, '_');
      if (S.path && window.plumeDesktop && !asNew) {
        await window.plumeDesktop.writeFile(S.path, await blob.arrayBuffer());
      } else if (S.handle && !asNew) {
        const w = await S.handle.createWritable(); await w.write(blob); await w.close();
      } else if (window.plumeDesktop && window.plumeDesktop.saveDialog) {
        const path = await window.plumeDesktop.saveDialog(fname, 'pdf', 'PDF (.pdf)');
        if (!path) return false;
        await window.plumeDesktop.writeFile(path, await blob.arrayBuffer());
        S.path = path; S.name = path.split(/[\\/]/).pop(); fname = S.name;
      } else if (window.showSaveFilePicker) {
        try {
          const h = await showSaveFilePicker({ suggestedName: fname, types: [{ description: 'PDF (.pdf)', accept: { 'application/pdf': ['.pdf'] } }] });
          const w = await h.createWritable(); await w.write(blob); await w.close();
          S.handle = h; S.name = h.name; fname = h.name;
        } catch (e) {
          if (e.name === 'AbortError') return false;
          if (!['SecurityError', 'NotAllowedError'].includes(e.name)) throw e;
          await downloadBlob(blob, fname);
        }
      } else await downloadBlob(blob, fname);           // navigateur sans accès aux fichiers, ou mobile (Capacitor : Documents + partage)
      api.history.markSaved();
      toast(`<b>${htmlEsc(fname)}</b> enregistré`);
      api.emit('save', { name: fname });
      return true;
    } catch (e) {
      console.error(e);
      toast('Erreur à l’enregistrement : ' + htmlEsc(e.userMessage || e.message || e), 7000);
      return false;
    } finally { $('.pe-busy').dataset.keep = ''; api.busy(false); updateChrome(); }
  };

  /** Impression : le PDF final est rendu page par page puis envoyé à l'imprimante du système */
  api.print = async () => {
    if (!S.open || S.busy) return;
    if (window.Native && Native.on) { toast('Sur téléphone ou tablette : enregistrez le PDF puis utilisez « Partager » pour l’imprimer.', 6000); return api.save(true); }
    api.busy(true, 'Préparation de l’impression…'); $('.pe-busy').dataset.keep = '1';
    let box;
    try {
      if (api.pendingRedactions && api.pendingRedactions()) toast('Les zones de masquage sont encore à appliquer : elles seront noircies à l’impression mais pas supprimées.', 5000);
      const bytes = await api.buildBytes(), lib = await Formats.loadPdfJs();
      const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
      box = el('div', { id: 'pdfPrint' }); const css = el('style', { id: 'pdfPrintCss' });
      const sizes = new Map(); let rules = '';
      for (let i = 1; i <= doc.numPages; i++) {
        const pg = await doc.getPage(i), vp1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 200 / 72 });
        const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: '#fff' }).promise;
        const key = Math.round(vp1.width) + 'x' + Math.round(vp1.height);
        if (!sizes.has(key)) { sizes.set(key, 'pp' + sizes.size); rules += `@page ${sizes.get(key)} { size: ${(vp1.width / 72).toFixed(3)}in ${(vp1.height / 72).toFixed(3)}in; margin: 0; } `; }
        const img = el('img', { src: cv.toDataURL('image/jpeg', .92), style: `page:${sizes.get(key)};width:${(vp1.width / 72).toFixed(3)}in;height:${(vp1.height / 72).toFixed(3)}in` });
        box.append(img);
      }
      css.textContent = rules + '@media print { body > *:not(#pdfPrint):not(#pdfPrintCss) { display: none !important; } #pdfPrint { display: block !important; } #pdfPrint img { display: block; break-after: page; } }';
      document.head.append(css); document.body.append(box);
      doc.destroy();
      api.busy(false); $('.pe-busy').dataset.keep = '';
      await new Promise(r => setTimeout(r, 80));
      const done = () => { box.remove(); css.remove(); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
      setTimeout(() => { if (document.body.contains(box)) done(); }, 60000);
    } catch (e) { console.error(e); toast('Impression impossible : ' + htmlEsc(e.message || e), 6000); if (box) box.remove(); }
    finally { $('.pe-busy').dataset.keep = ''; api.busy(false); }
  };

  /** « Document → Word » : l'ancien import (PDF converti en document texte modifiable) */
  api.toWord = async () => {
    if (!S.open) return;
    const ok = await dialog({
      title: 'Convertir en document texte', width: 520,
      body: '<p style="line-height:1.55">Le PDF est converti en <b>document Plume</b> (modifiable, enregistrable en Word). Le texte est récupéré, mais la mise en page d’origine est <b>simplifiée</b>. Les annotations ajoutées sont incluses dans la conversion.</p>' + (S.dirty ? '<p style="line-height:1.55;color:var(--ui-fg-2)">Les modifications du PDF ne seront pas enregistrées dans le fichier PDF lui-même.</p>' : ''),
      buttons: [{ label: 'Annuler', value: false }, { label: 'Convertir', primary: true, value: true }]
    });
    if (!ok) return;
    let bytes = S.bytes;
    try { if (!(api.pendingRedactions && api.pendingRedactions())) bytes = await api.buildBytes(); } catch (e) { console.warn(e); }
    const name = S.name;
    api.forceClose();
    await App.openFile(new File([bytes], name, { type: 'application/pdf' }), null, null, { pdfMode: 'convert' });
  };

  /* ---------- Commandes du noyau ---------- */
  api.registerTab({ id: 'home', label: 'Accueil', order: 0 });
  api.registerTab({ id: 'annot', label: 'Annoter', order: 10 });
  api.registerTab({ id: 'pages', label: 'Pages', order: 20 });
  api.registerTab({ id: 'forms', label: 'Formulaires', order: 30 });
  api.registerTab({ id: 'tools', label: 'Outils', order: 40 });
  const C = (id, label, icon, tab, group, run, o = {}) => api.registerCommand({ id, label, icon, tab, group, run, ...o });
  C('save', 'Enregistrer', 'save', 'home', 'Fichier', () => api.save(false), { kbd: 'Ctrl+S', order: 0 });
  C('saveAs', 'Enregistrer sous', 'download', 'home', 'Fichier', () => api.save(true), { kbd: 'Ctrl+Maj+S', short: 'Enreg. sous', order: 1 });
  C('print', 'Imprimer', 'printer', 'home', 'Fichier', () => api.print(), { kbd: 'Ctrl+P', order: 2 });
  C('toWord', 'Document → Word', 'pe-word', 'home', 'Fichier', () => api.toWord(), { short: 'Doc → Word', order: 3 });
  C('undo', 'Annuler', 'undo-2', 'home', 'Édition', () => api.history.undo(), { enabled: () => api.history.canUndo(), kbd: 'Ctrl+Z', order: 0 });
  C('redo', 'Rétablir', 'redo-2', 'home', 'Édition', () => api.history.redo(), { enabled: () => api.history.canRedo(), kbd: 'Ctrl+Y', order: 1 });
  C('find', 'Rechercher', 'search', 'home', 'Affichage', () => api.find.open(), { kbd: 'Ctrl+F', order: 0 });
  C('zoomOut', 'Zoom −', 'zoom-out', 'home', 'Affichage', () => api.setZoom(S.zoom / 1.2), { order: 1 });
  C('zoomIn', 'Zoom +', 'zoom-in', 'home', 'Affichage', () => api.setZoom(S.zoom * 1.2), { order: 2 });
  C('fitW', 'Largeur', 'pe-fitw', 'home', 'Affichage', () => api.setZoom('width'), { order: 3 });
  C('fitP', 'Page entière', 'pe-fitp', 'home', 'Affichage', () => api.setZoom('page'), { order: 4 });
  C('thumbs', 'Miniatures', 'panel-left', 'home', 'Affichage', () => api.toggleThumbs(), { active: () => S.thumbs, order: 5 });

  api.init = () => { buildUi(); };
  window.addEventListener('DOMContentLoaded', () => { /* l'interface est construite à la première ouverture */ });
  return api;
})();
// accessible aussi par window.PdfEd (les tests « window.PdfEd && … » du reste de Plume en dépendent)
window.PdfEd = PdfEd;
