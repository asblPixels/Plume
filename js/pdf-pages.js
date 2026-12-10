/* Plume PDF — onglet « Pages » : organiser, insérer, fusionner, diviser, extraire, rogner, redimensionner,
   numéros, en-têtes/pieds, filigrane, arrière-plan, signets, livret / N-up, aplatir.
   Tout passe par PdfEd.exec (annuler/rétablir, annotations renumérotées). API de test : window.PdfPages. */
(function () {
  'use strict';
  if (typeof PdfEd === 'undefined') return;
  const S = PdfEd.state;
  const L = () => window.PDFLib;
  const PT = 72 / 25.4;
  const FORMATS = { A3: [841.89, 1190.55], A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792], Legal: [612, 1008] };
  const rid = () => Math.random().toString(36).slice(2, 9);
  const baseName = () => (S.name || 'document.pdf').replace(/\.pdf$/i, '');
  const ready = () => S.open && S.pages.length > 0;

  /* ---------- Utilitaires ---------- */
  function parseRange(str, n) {
    const out = [];
    for (const part of String(str || '').split(/[,;\s]+/).filter(Boolean)) {
      const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
      if (m) { let a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : n; if (a > b) [a, b] = [b, a]; for (let i = a; i <= b; i++) if (i >= 1 && i <= n) out.push(i - 1); }
      else if (/^\d+$/.test(part) && +part >= 1 && +part <= n) out.push(+part - 1);
    }
    return out;
  }
  const hexRgb = h => { const n = parseInt(String(h || '#000000').slice(1), 16); return L().rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
  const roman = n => { const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let s = ''; for (const [v, r] of t) while (n >= v) { s += r; n -= v; } return s; };
  const alpha = n => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } return s; };
  const fmtNum = (n, st) => st === 'i' ? roman(n).toLowerCase() : st === 'I' ? roman(n) : st === 'a' ? alpha(n) : st === 'A' ? alpha(n).toUpperCase() : String(n);
  const fontName = (fam, bold) => ({ Helvetica: bold ? 'HelveticaBold' : 'Helvetica', Times: bold ? 'TimesRomanBold' : 'TimesRoman', Courier: bold ? 'CourierBold' : 'Courier' })[fam] || 'Helvetica';
  const safeText = (font, t) => { let o = ''; for (const ch of String(t)) { try { font.encodeText(ch); o += ch; } catch { o += '?'; } } return o; };
  const geo = page => {
    const cb = page.getCropBox(), R = ((page.getRotation().angle % 360) + 360) % 360;
    const g = { x0: cb.x, y0: cb.y, x1: cb.x + cb.width, y1: cb.y + cb.height, w: cb.width, h: cb.height, R };
    g.dw = R % 180 ? g.h : g.w; g.dh = R % 180 ? g.w : g.h; return g;
  };
  /** coordonnées affichées (origine haut-gauche, y vers le bas) → PDF + angle */
  const d2p = (g, dx, dy) => g.R === 90 ? { x: g.x0 + dy, y: g.y0 + dx, a: 90 } : g.R === 180 ? { x: g.x1 - dx, y: g.y0 + dy, a: 180 } : g.R === 270 ? { x: g.x1 - dy, y: g.y1 - dx, a: 270 } : { x: g.x0 + dx, y: g.y1 - dy, a: 0 };
  const mapMargins = (R, m) => R === 90 ? { t: m.r, r: m.b, b: m.l, l: m.t } : R === 180 ? { t: m.b, r: m.l, b: m.t, l: m.r } : R === 270 ? { t: m.l, r: m.t, b: m.r, l: m.b } : m;
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];

  /** recopie sur la page les attributs hérités du nœud parent (ressources, cadres, rotation) : indispensable pour dupliquer/copier */
  function inherit(doc, p) {
    const { PDFName } = L(), n = p.node;
    for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) { try { const v = n[k](); if (v && !n.get(PDFName.of(k))) n.set(PDFName.of(k), v); } catch { /* attribut absent */ } }
    ensureContents(doc, p);
  }
  function ensureContents(doc, p) { const { PDFName } = L(); if (!p.node.get(PDFName.of('Contents'))) p.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream(''))); }
  /** Reconstruit l'arbre des pages : order = [indexAncien | PDFPage | {blank:[w,h]}] */
  async function rebuild(doc, order) {
    const pages = doc.getPages(), seen = new Set(), list = [];
    pages.forEach(p => inherit(doc, p));
    for (const o of order) {
      if (typeof o === 'number') {
        if (!seen.has(o)) { seen.add(o); list.push(pages[o]); } else { const [c] = await doc.copyPages(doc, [o]); list.push(c); }
      } else if (o && o.blank) { const p = L().PDFPage.create(doc); p.setSize(o.blank[0], o.blank[1]); ensureContents(doc, p); list.push(p); }
      else list.push(o);
    }
    for (let i = doc.getPageCount() - 1; i >= 0; i--) doc.removePage(i);
    list.forEach(p => doc.addPage(p));
  }
  /** Supprime les objets devenus inaccessibles (pages retirées…) */
  function gc(doc) {
    const { PDFRef, PDFDict, PDFArray, PDFStream } = L(), ctx = doc.context, mark = new Set(), stack = [];
    const push = o => { if (o) stack.push(o); };
    push(ctx.trailerInfo.Root); push(ctx.trailerInfo.Info); push(ctx.trailerInfo.Encrypt);
    while (stack.length) {
      const o = stack.pop();
      if (o instanceof PDFRef) { if (mark.has(o.tag)) continue; mark.add(o.tag); push(ctx.lookup(o)); }
      else if (o instanceof PDFStream) push(o.dict);
      else if (o instanceof PDFDict) for (const v of o.values()) push(v);
      else if (o instanceof PDFArray) for (const v of o.asArray()) push(v);
    }
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!mark.has(ref.tag)) ctx.delete(ref);
  }
  const notify = label => {
    toast(label + ' — <a href="#" class="pg-undo" style="color:inherit;text-decoration:underline;font-weight:600">Annuler</a>', 6000);
    const t = document.getElementById('toast'), a = t.querySelector('.pg-undo'); t.style.pointerEvents = 'auto'; setTimeout(() => { t.style.pointerEvents = ''; }, 6300);
    if (a) a.onclick = e => { e.preventDefault(); t.classList.remove('show'); t.style.pointerEvents = ''; PdfEd.history.undo(); };
  };
  const exec = async (label, fn) => { const r = await PdfEd.exec(label, fn); notify(label); return r; };
  const execGc = async (label, fn) => { const r = await PdfEd.exec(label, async (doc, c) => { const r = await fn(doc, c); gc(doc); return r; }); notify(label); return r; };   // gc : seulement quand des pages sont retirées (pas avec des ressources en attente d'incorporation)
  const guard = async fn => { try { return await fn(); } catch (e) { console.warn(e); toast('Opération impossible : ' + (e && e.message || e)); return null; } };

  /** transformation géométrique des annotations de Plume d'une page (repère haut-gauche de la zone visible) */
  function xformAnnots(i, s, dx, dy) {
    const list = PdfEd.annots.forPage(i); if (!list.length) return;
    PdfEd.annots.update(list.map(a => a.id), a => {
      if (typeof a.x === 'number') { a.x = dx + s * a.x; a.y = dy + s * a.y; }
      if (s !== 1) { ['w', 'h', 'lw', 'size', 'fontSize', 'fs', 'r'].forEach(k => { if (typeof a[k] === 'number') a[k] *= s; }); }
      if (Array.isArray(a.pts)) a.pts = a.pts.map(p => [dx + s * p[0], dy + s * p[1]]);
      if (Array.isArray(a.rects)) a.rects = a.rects.map(r => ({ ...r, x: dx + s * r.x, y: dy + s * r.y, w: s * r.w, h: s * r.h }));
    });
  }
  /** insère un flux au début du contenu d'une page (juste après le « q » de protection) */
  function prependOps(doc, page, ops) {
    page.getContentStream();
    const ref = doc.context.register(doc.context.stream(ops)); page.node.Contents().insert(1, ref);
  }
  /** exécute un dessin pdf-lib puis place le résultat sous le contenu existant */
  function drawUnder(page, fn) {
    page.getContentStream(); fn();
    const arr = page.node.Contents(), last = arr.get(arr.size() - 1); arr.remove(arr.size() - 1); arr.insert(1, last);
  }
  async function embedImg(doc, file) {
    let bytes = new Uint8Array(await file.arrayBuffer());
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50, isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
    if (!isPng && !isJpg) {
      const bmp = await createImageBitmap(new Blob([bytes])), cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0);
      bytes = new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer());
      return doc.embedPng(bytes);
    }
    return isPng ? doc.embedPng(bytes) : doc.embedJpg(bytes);
  }
  const toBytes = async v => v instanceof Uint8Array ? v : new Uint8Array(await v.arrayBuffer());

  /* ---------- Sélection ---------- */
  let SEL = [], anchor = null;
  const selIdx = () => S.pages.filter(p => SEL.includes(p.id)).map(p => p.index);
  const targets = () => { const s = selIdx(); return s.length ? s : (S.pages[S.cur] ? [S.cur] : []); };
  function paintSel() {
    S.pages.forEach(p => { if (p.thumbEl) p.thumbEl.classList.toggle('pg-sel', SEL.includes(p.id)); });
    document.querySelectorAll('.pg-card').forEach(c => c.classList.toggle('pg-sel', SEL.includes(c.dataset.id)));
    PdfEd.emit && PdfEd.emit('pagesel', SEL.slice());
  }
  function setSel(ids, keepAnchor) { SEL = ids.filter(id => S.pages.some(p => p.id === id)); if (!keepAnchor) anchor = SEL[SEL.length - 1] || null; paintSel(); }
  function clickSel(id, ev) {
    if (ev.shiftKey && anchor) {
      const a = S.pages.findIndex(p => p.id === anchor), b = S.pages.findIndex(p => p.id === id);
      setSel(S.pages.slice(Math.min(a, b), Math.max(a, b) + 1).map(p => p.id), true);
    } else if (ev.ctrlKey || ev.metaKey) setSel(SEL.includes(id) ? SEL.filter(x => x !== id) : [...SEL, id]);
    else setSel([id]);
  }
  /* ---------- Glisser-déposer ---------- */
  let dragIds = null;
  const clearDrop = () => document.querySelectorAll('.pg-drop-b,.pg-drop-a').forEach(e => e.classList.remove('pg-drop-b', 'pg-drop-a'));
  function bindCard(e, id, horizontal) {
    e.draggable = true;
    if (!e.hasAttribute('tabindex')) e.tabIndex = 0;
    e.setAttribute('aria-label', 'Page ' + (S.pages.findIndex(p => p.id === id) + 1) + '. Glisser pour déplacer ; Alt + flèche pour réordonner.');
    e.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight');
    e.addEventListener('keydown', ev => {
      if (!ev.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key) || S.busy) return;
      ev.preventDefault(); ev.stopPropagation();
      const current = S.pages.findIndex(p => p.id === id), delta = ['ArrowUp', 'ArrowLeft'].includes(ev.key) ? -1 : 1;
      const target = S.pages[current + delta];
      if (target) { setSel([id]); guard(() => P.moveIds([id], target.id, delta > 0)).then(() => {
        const cards = [...document.querySelectorAll(horizontal ? '.pg-card' : '.pe-th')];
        cards.find(c => c.dataset.id === id)?.focus();
      }); }
    });
    const grip = el('span', { class: 'pg-grip', title: 'Glisser pour déplacer cette page', 'aria-hidden': 'true' }, ['⠿']);
    e.append(grip);
    let touch = null;
    grip.addEventListener('pointerdown', ev => {
      if (ev.pointerType === 'mouse' || S.busy) return;
      ev.preventDefault(); ev.stopPropagation();
      if (!SEL.includes(id)) setSel([id]);
      touch = { pointer: ev.pointerId, ids: SEL.slice(), target: null, after: false };
      grip.setPointerCapture(ev.pointerId);
    });
    grip.addEventListener('pointermove', ev => {
      if (!touch || touch.pointer !== ev.pointerId) return;
      ev.preventDefault(); clearDrop();
      const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.pg-card,.pe-th');
      touch.target = target && S.pages.some(p => p.id === target.dataset.id) ? target.dataset.id : null;
      if (touch.target) {
        const r = target.getBoundingClientRect(), grid = target.classList.contains('pg-card');
        touch.after = grid ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2;
        target.classList.add(touch.after ? 'pg-drop-a' : 'pg-drop-b');
      }
    });
    grip.addEventListener('pointerup', ev => {
      if (!touch || touch.pointer !== ev.pointerId) return;
      const drop = touch; touch = null; clearDrop();
      if (drop.target && !S.busy) guard(() => P.moveIds(drop.ids, drop.target, drop.after));
    });
    grip.addEventListener('pointercancel', () => { touch = null; clearDrop(); });
    grip.addEventListener('lostpointercapture', () => { touch = null; clearDrop(); });
    e.addEventListener('click', ev => { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) { ev.stopImmediatePropagation(); ev.preventDefault(); clickSel(id, ev); } }, true);
    e.addEventListener('click', ev => { if (!(ev.ctrlKey || ev.metaKey || ev.shiftKey)) clickSel(id, ev); });
    e.addEventListener('dragstart', ev => { if (S.busy) { ev.preventDefault(); return; } if (!SEL.includes(id)) setSel([id]); dragIds = SEL.slice(); ev.dataTransfer.setData('text/plain', 'plume-pages'); ev.dataTransfer.effectAllowed = 'move'; });
    e.addEventListener('dragend', () => { dragIds = null; clearDrop(); });
    const after = ev => { const r = e.getBoundingClientRect(); return horizontal ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2; };
    e.addEventListener('dragover', ev => { if (!dragIds) return; ev.preventDefault(); clearDrop(); e.classList.add(after(ev) ? 'pg-drop-a' : 'pg-drop-b'); });
    e.addEventListener('dragleave', () => e.classList.remove('pg-drop-a', 'pg-drop-b'));
    e.addEventListener('drop', ev => { if (!dragIds) return; ev.preventDefault(); const ids = dragIds, a = after(ev); dragIds = null; clearDrop(); guard(() => P.moveIds(ids, id, a)); });
  }
  function bindCoreThumbs() { S.pages.forEach(p => { if (p.thumbEl && !p.thumbEl._pg) { p.thumbEl._pg = 1; bindCard(p.thumbEl, p.id, false); } }); paintSel(); }

  /* ---------- Mini formulaires ---------- */
  function build(fields) {
    const node = el('div'), refs = {};
    for (const f of fields) {
      let inp;
      if (f.t === 'sel') inp = el('select', {}, f.opts.map(([v, l]) => el('option', { value: v }, [l])));
      else if (f.t === 'chk') inp = el('input', { type: 'checkbox' });
      else if (f.t === 'num') inp = el('input', { type: 'number', min: f.min, max: f.max, step: f.step || 1 });
      else if (f.t === 'color') inp = el('input', { type: 'color' });
      else if (f.t === 'file') inp = el('input', { type: 'file', accept: f.accept || '', multiple: f.multiple ? '' : null });
      else if (f.t === 'range') inp = el('input', { type: 'range', min: f.min, max: f.max, step: f.step || 1 });
      else inp = el('input', { type: 'text' });
      if (f.t === 'chk') inp.checked = !!f.v; else if (f.v !== undefined && f.t !== 'file') inp.value = f.v;
      inp.dataset.k = f.k; refs[f.k] = inp;
      node.append(el('div', { class: 'fld' }, [el('label', {}, [f.label]), inp]));
    }
    const vals = () => { const o = {}; for (const f of fields) { const i = refs[f.k]; o[f.k] = f.t === 'chk' ? i.checked : f.t === 'num' || f.t === 'range' ? +i.value : f.t === 'file' ? (f.multiple ? [...i.files] : i.files[0] || null) : i.value; } return o; };
    return { node, vals, refs };
  }
  async function ask(title, fields, ok = 'Appliquer', width = 460, preview = null) {
    const f = build(fields); let body = f.node;
    if (preview) {
      const p = S.pages[S.cur] || S.pages[0], dw = p.rotate % 180 ? p.h : p.w, dh = p.rotate % 180 ? p.w : p.h, W = 190, k = W / dw;
      const cv = el('canvas', { width: W, height: Math.round(dh * k), style: 'width:' + W + 'px;border:1px solid var(--ui-border);box-shadow:0 1px 6px rgba(0,0,0,.2);background:#fff;flex:none' });
      let base = null; const draw = () => { const c = cv.getContext('2d'); c.save(); c.clearRect(0, 0, cv.width, cv.height); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); if (base) c.drawImage(base, 0, 0, cv.width, cv.height); try { preview(c, f.vals(), k, { dw, dh }); } catch { /* aperçu partiel */ } c.restore(); };
      PdfEd.renderPageToCanvas(p.index, k * 2).then(b => { base = b; draw(); }).catch(draw);
      f.node.addEventListener('input', draw); f.node.addEventListener('change', draw); draw();
      body = el('div', { style: 'display:flex;gap:16px;align-items:flex-start' }, [el('div', { style: 'flex:1;min-width:0' }, [f.node]), el('div', { style: 'text-align:center;font-size:12px;color:var(--ui-fg-2)' }, [cv, el('div', {}, ['Aperçu (page ' + (p.index + 1) + ')'])])]);
      width += 230;
    }
    const r = await dialog({ title, body, width, buttons: [{ label: 'Annuler', value: null }, { label: ok, primary: true, value: true }] });
    return r ? f.vals() : null;
  }
  const FAM = { Helvetica: 'Helvetica, Arial, sans-serif', Times: '"Times New Roman", serif', Courier: '"Courier New", monospace' };
  /** aperçu de textes posés sur la page : items [{pos,text}] */
  function prevText(c, k, g, items, v, num) {
    const size = (v.size || 10) * k, mg = (v.margin ?? 28) * k; c.font = (v.bold ? 'bold ' : '') + size + 'px ' + (FAM[v.font] || FAM.Helvetica); c.fillStyle = v.color || '#000';
    for (const it of items) {
      if (!it.text) continue; const t = it.text.replace(/\{page\}/g, fmtNum(num, v.numStyle || '1')).replace(/\{pages\}/g, String(S.pages.length)).replace(/\{date\}/g, new Date().toLocaleDateString('fr-BE')).replace(/\{titre\}/g, baseName());
      const w = c.measureText(t).width, col = it.pos[1], x = col === 'l' ? mg : col === 'r' ? g.dw * k - mg - w : (g.dw * k - w) / 2, y = it.pos[0] === 'h' ? mg + size * .8 : g.dh * k - mg;
      c.fillText(t, x, y);
    }
  }
  const SCOPES = [['sel', 'Pages sélectionnées (ou page courante)'], ['all', 'Toutes les pages'], ['cur', 'Page courante'], ['even', 'Pages paires'], ['odd', 'Pages impaires'], ['range', 'Plage ci-dessous']];
  const scopeFields = (def = 'all') => [{ k: 'scope', label: 'Pages', t: 'sel', opts: SCOPES, v: def }, { k: 'range', label: 'Plage (ex. 1-3, 5)', t: 'text', v: '' }];
  function scopeIdx(v) {
    const n = S.pages.length, all = S.pages.map(p => p.index);
    switch (v.scope) {
      case 'all': return all; case 'cur': return [S.cur]; case 'even': return all.filter(i => i % 2 === 1); case 'odd': return all.filter(i => i % 2 === 0);
      case 'range': return [...new Set(parseRange(v.range, n))].sort((a, b) => a - b); default: return targets();
    }
  }
  const sizeOf = (fmt, orient, ref) => {
    let w, h; if (fmt === 'same') { w = ref.dw; h = ref.dh; } else [w, h] = FORMATS[fmt];
    if (orient === 'landscape' && w < h || orient === 'portrait' && w > h) [w, h] = [h, w];
    return [w, h];
  };
  const FMT_OPTS = Object.keys(FORMATS).map(k => [k, k]);

  /* =====================================================================
     Opérations
     ===================================================================== */
  const P = {
    SEL: () => SEL.slice(), setSel, targets, parseRange,

    reorder(order) {
      if (!Array.isArray(order) || order.length !== S.pages.length || new Set(order).size !== order.length || order.some(i => !Number.isInteger(i) || i < 0 || i >= S.pages.length)) return Promise.reject(new Error('Ordre des pages invalide.'));
      if (order.every((v, i) => v === i) && order.length === S.pages.length) return Promise.resolve();
      return exec('Réorganiser les pages', async doc => { await rebuild(doc, order); return { map: order }; });
    },
    moveIds(ids, targetId, after) {
      const cur = S.pages.map(p => p.id); if (!cur.includes(targetId) || !ids.length || ids.some(id => !cur.includes(id)) || ids.includes(targetId)) return Promise.resolve();
      const mv = cur.filter(x => ids.includes(x)), rest = cur.filter(x => !ids.includes(x));
      const at = rest.indexOf(targetId) + (after ? 1 : 0);
      rest.splice(at, 0, ...mv);
      return P.reorder(rest.map(id => cur.indexOf(id)));
    },
    /** déplace des pages (indices) devant l'indice `to` (0..n) */
    move(idx, to) {
      const n = S.pages.length, set = new Set(idx), rest = [...Array(n).keys()].filter(i => !set.has(i)), mv = [...set].sort((a, b) => a - b);
      const at = [...Array(to).keys()].filter(i => !set.has(i)).length; rest.splice(at, 0, ...mv); return P.reorder(rest);
    },
    rotate(deg, idx) {
      if (!Number.isFinite(deg) || deg % 90 !== 0) return Promise.reject(new Error('La rotation doit être un multiple de 90°.'));
      idx = idx || targets(); const set = new Set(idx); if (!idx.length) return Promise.resolve();
      return exec('Pivoter ' + (idx.length > 1 ? idx.length + ' pages' : 'la page ' + (idx[0] + 1)) + ' de ' + deg + '°', doc => {
        doc.getPages().forEach((p, i) => { if (set.has(i)) p.setRotation(L().degrees((((p.getRotation().angle + deg) % 360) + 360) % 360)); });
      });
    },
    /** Orientation visuelle, sans déformation ni rasterisation du contenu. */
    orientation(mode, idx) {
      if (!['portrait', 'landscape', 'toggle'].includes(mode)) return Promise.reject(new Error('Orientation invalide.'));
      idx = idx || targets();
      const set = new Set(idx.filter(i => {
        const p = S.pages[i]; if (!p) return false;
        const w = p.rotate % 180 ? p.h : p.w, h = p.rotate % 180 ? p.w : p.h;
        return mode === 'toggle' || (mode === 'portrait' ? w > h : h > w);
      }));
      if (!set.size) return Promise.resolve();
      return exec(mode === 'toggle' ? 'Alterner portrait / paysage' : mode === 'portrait' ? 'Orientation verticale (portrait)' : 'Orientation horizontale (paysage)', doc => {
        doc.getPages().forEach((p, i) => { if (set.has(i)) { const current=((p.getRotation().angle%360)+360)%360,delta=mode==='toggle'&&current%180!==0?-90:90;p.setRotation(L().degrees((current+delta+360)%360)); } });
      });
    },
    remove(idx) {
      idx = idx || targets(); const set = new Set(idx); if (!idx.length) return Promise.resolve();
      if (idx.length >= S.pages.length) { toast('Impossible de supprimer toutes les pages.'); return Promise.resolve(); }
      const order = S.pages.map(p => p.index).filter(i => !set.has(i));
      return execGc(idx.length > 1 ? 'Supprimer ' + idx.length + ' pages' : 'Supprimer la page ' + (idx[0] + 1), async doc => { await rebuild(doc, order); return { map: order }; })
        .then(() => setSel([]));
    },
    duplicate(idx) {
      idx = (idx || targets()).slice().sort((a, b) => a - b); const set = new Set(idx), order = []; if (!idx.length) return Promise.resolve();
      S.pages.forEach(p => { order.push(p.index); if (set.has(p.index)) order.push(p.index); });
      return exec('Dupliquer ' + (idx.length > 1 ? idx.length + ' pages' : 'la page ' + (idx[0] + 1)), async doc => { await rebuild(doc, order); return { map: order }; });
    },
    reverse(idx) {
      const n = S.pages.length; let order = [...Array(n).keys()];
      if (idx && idx.length > 1) { const s = idx.slice().sort((a, b) => a - b), r = s.slice().reverse(); s.forEach((p, k) => { order[p] = r[k]; }); } else order.reverse();
      return exec('Inverser l’ordre des pages', async doc => { await rebuild(doc, order); return { map: order }; });
    },
    keep(idx, label) { const set = new Set(idx), order = S.pages.map(p => p.index).filter(i => set.has(i)); return execGc(label || 'Conserver des pages', async doc => { await rebuild(doc, order); return { map: order }; }); },

    blank(o) {
      const ref = geoOf(o.ref ?? S.cur), [w, h] = sizeOf(o.format || 'same', o.orient || 'same', ref), n = o.count || 1, at = o.at;
      const order = [...Array(S.pages.length).keys()]; order.splice(at, 0, ...Array.from({ length: n }, () => ({ blank: [w, h] })));
      return exec('Insérer ' + (n > 1 ? n + ' pages blanches' : 'une page blanche'), async doc => { await rebuild(doc, order); return { map: order.map(x => typeof x === 'number' ? x : null) }; });
    },
    async insertFrom(bytes, srcIdx, at) {
      bytes = await toBytes(bytes);
      return exec('Insérer ' + srcIdx.length + ' page(s) d’un autre PDF', async doc => {
        const d = await L().PDFDocument.load(bytes), cps = await doc.copyPages(d, srcIdx), order = [...Array(doc.getPageCount()).keys()];
        order.splice(at, 0, ...cps); await rebuild(doc, order); return { map: order.map(x => typeof x === 'number' ? x : null) };
      });
    },
    /** items : [{cur:true} | {bytes,name}] — l'ordre donné est l'ordre final */
    async merge(items, o = {}) {
      const titles = []; let pos = 0;
      await exec('Fusionner ' + items.length + ' PDF', async doc => {
        const n0 = doc.getPageCount(), order = [];
        for (const it of items) {
          titles.push([pos, it.cur ? baseName() : (it.name || 'PDF').replace(/\.pdf$/i, '')]);
          if (it.cur) { for (let i = 0; i < n0; i++) order.push(i); pos += n0; }
          else { const d = await L().PDFDocument.load(await toBytes(it.bytes)), cps = await doc.copyPages(d, d.getPageIndices()); order.push(...cps); pos += cps.length; }
        }
        await rebuild(doc, order); return { map: order.map(x => typeof x === 'number' ? x : null) };
      });
      if (o.bookmarks) BM_.edit(list => { titles.forEach(([p, t]) => { const pg = S.pages[p]; if (pg) list.push({ id: rid(), title: t, page: pg.id, level: 0 }); }); }, 'Signets des fichiers fusionnés');
    },
    /** parts : [[indices…],…] → [{name, bytes}] (annotations incluses) */
    async splitFiles(parts, names) {
      const src = await L().PDFDocument.load(await PdfEd.buildBytes()), out = [];
      for (let k = 0; k < parts.length; k++) {
        const d = await L().PDFDocument.create(), cps = await d.copyPages(src, parts[k]); cps.forEach(p => d.addPage(p));
        d.setTitle(baseName() + ' — partie ' + (k + 1));
        out.push({ name: names ? names[k] : `${baseName()}_partie_${String(k + 1).padStart(2, '0')}.pdf`, bytes: await d.save() });
      }
      return out;
    },
    splitParts(o) {
      const n = S.pages.length, all = [...Array(n).keys()];
      if (o.mode === 'each') return { parts: all.map(i => [i]) };
      if (o.mode === 'every') { const k = Math.max(1, o.n | 0), parts = []; for (let i = 0; i < n; i += k) parts.push(all.slice(i, i + k)); return { parts }; }
      if (o.mode === 'bookmarks') {
        const bm = BM_.cur().filter(b => b.level === 0).map(b => ({ i: S.pages.findIndex(p => p.id === b.page), t: b.title })).filter(b => b.i >= 0).sort((a, b) => a.i - b.i);
        const cut = []; bm.forEach(b => { if (!cut.length || cut[cut.length - 1].i !== b.i) cut.push(b); });
        if (!cut.length) return { parts: [all] };
        if (cut[0].i > 0) cut.unshift({ i: 0, t: 'Début' });
        const parts = cut.map((c, k) => all.slice(c.i, k + 1 < cut.length ? cut[k + 1].i : n));
        const names = cut.map((c, k) => `${baseName()}_${String(k + 1).padStart(2, '0')}_${c.t.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40)}.pdf`);
        return { parts, names };
      }
      const parts = String(o.ranges || '').split(';').map(s => parseRange(s, n)).filter(a => a.length);
      return { parts };
    },
    async split(o, download = true) {
      const { parts, names } = P.splitParts(o); if (!parts.length) { toast('Aucune plage valide.'); return []; }
      const files = await P.splitFiles(parts, names);
      if (download) {
        if (files.length === 1) downloadBlob(new Blob([files[0].bytes], { type: 'application/pdf' }), files[0].name);
        else { const z = new JSZip(); files.forEach(f => z.file(f.name, f.bytes)); downloadBlob(await z.generateAsync({ type: 'blob' }), baseName() + '_divise.zip'); }
      }
      return files;
    },
    async extract(idx, o = {}) {
      idx = (idx || targets()).slice().sort((a, b) => a - b);
      const [f] = await P.splitFiles([idx], [baseName() + '_extrait.pdf']);
      if (o.download !== false) downloadBlob(new Blob([f.bytes], { type: 'application/pdf' }), f.name);
      if (o.remove) await P.remove(idx);
      return f;
    },

    /** m = marges en pt dans le repère affiché {t,r,b,l} ; fn(i) peut renvoyer des marges par page (repère du PDF non tourné) */
    crop(idx, m, fn) {
      idx = idx || targets(); const set = new Set(idx); if (!idx.length) return Promise.resolve();
      return exec('Rogner ' + idx.length + ' page(s)', doc => {
        doc.getPages().forEach((p, i) => {
          if (!set.has(i)) return;
          const g = geo(p), u = fn ? fn(i) : mapMargins(g.R, m); if (!u) return;
          const x0 = g.x0 + u.l, y0 = g.y0 + u.b, x1 = g.x1 - u.r, y1 = g.y1 - u.t;
          if (x1 - x0 < 10 || y1 - y0 < 10) return;
          const mb = p.getMediaBox();
          if (x0 < mb.x || y0 < mb.y || x1 > mb.x + mb.width || y1 > mb.y + mb.height) p.setMediaBox(Math.min(x0, mb.x), Math.min(y0, mb.y), Math.max(x1, mb.x + mb.width) - Math.min(x0, mb.x), Math.max(y1, mb.y + mb.height) - Math.min(y0, mb.y));
          p.setCropBox(x0, y0, x1 - x0, y1 - y0);
          xformAnnots(i, 1, -u.l, -u.t);
        });
      });
    },
    async autoCrop(idx, pad = 8) {
      idx = idx || targets(); const res = {};
      PdfEd.busy(true, 'Détection des marges…');
      try {
        for (const i of idx) {
          const cv = await PdfEd.renderPageToCanvas(i, .5, { unrotated: true }), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, d = ctx.getImageData(0, 0, W, H).data;
          let x0 = W, y0 = H, x1 = -1, y1 = -1;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; if (d[o + 3] > 8 && (d[o] < 245 || d[o + 1] < 245 || d[o + 2] < 245)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
          if (x1 < 0) continue;
          const w = S.pages[i].w, h = S.pages[i].h, k = 2;
          res[i] = { l: Math.max(0, x0 * k - pad), t: Math.max(0, y0 * k - pad), r: Math.max(0, w - (x1 + 1) * k - pad), b: Math.max(0, h - (y1 + 1) * k - pad) };
        }
      } finally { PdfEd.busy(false); }
      if (!Object.keys(res).length) { toast('Aucun contenu détecté.'); return; }
      return P.crop(Object.keys(res).map(Number), null, i => res[i]);
    },
    resetCrop(idx) {
      idx = idx || targets(); const set = new Set(idx);
      return exec('Rétablir le cadrage', doc => { doc.getPages().forEach((p, i) => { if (set.has(i)) { const mb = p.getMediaBox(), g = geo(p); p.setCropBox(mb.x, mb.y, mb.width, mb.height); xformAnnots(i, 1, g.x0 - mb.x, (mb.y + mb.height) - g.y1); } }); });
    },

    /** redimensionne vers w×h (pt, dans l'orientation affichée de chaque page si orient='keep') */
    resize(idx, w, h, o = {}) {
      idx = idx || targets(); const set = new Set(idx), { PDFName, PDFArray } = L(); if (!idx.length) return Promise.resolve();
      return exec('Changer le format de page (' + idx.length + ')', doc => {
        doc.getPages().forEach((p, i) => {
          if (!set.has(i)) return;
          const g = geo(p); let W = w, H = h; if ((g.dw > g.dh) !== (W > H) && o.keepOrient !== false) [W, H] = [H, W];
          if (g.R % 180) [W, H] = [H, W];            // repère non tourné
          const s = o.scale === false ? 1 : Math.min(W / g.w, H / g.h), ox = (W - g.w * s) / 2, oy = (H - g.h * s) / 2;
          prependOps(doc, p, `${s} 0 0 ${s} ${ox - s * g.x0} ${oy - s * g.y0} cm\n`);
          p.setMediaBox(0, 0, W, H); p.setCropBox(0, 0, W, H);
          ['TrimBox', 'BleedBox', 'ArtBox'].forEach(k => p.node.delete(PDFName.of(k)));
          const an = p.node.Annots();
          if (an) for (let k = 0; k < an.size(); k++) {
            const a = doc.context.lookupMaybe(an.get(k), L().PDFDict), r = a && a.lookupMaybe(PDFName.of('Rect'), PDFArray); if (!r) continue;
            const v = r.asArray().map(n => n.asNumber());
            a.set(PDFName.of('Rect'), doc.context.obj([ox + s * (v[0] - g.x0), oy + s * (v[1] - g.y0), ox + s * (v[2] - g.x0), oy + s * (v[3] - g.y0)]));
          }
          xformAnnots(i, s, ox, H - (oy + g.h * s) > 0 ? (H - (oy + g.h * s)) : 0);
        });
      });
    },

    /** spec = {items:[{text,pos:'hl|hc|hr|fl|fc|fr'}], font, bold, size, color, margin, start, numStyle, skipFirst, opacity} */
    stamp(idx, spec, label) {
      idx = idx || []; const total = S.pages.length; if (!idx.length) return Promise.resolve();
      return exec(label || 'Texte sur les pages', async doc => {
        const font = await doc.embedFont(L().StandardFonts[fontName(spec.font, spec.bold)]), color = hexRgb(spec.color), size = spec.size || 10, mg = spec.margin ?? 28;
        const titre = doc.getTitle() || baseName(), date = new Date().toLocaleDateString('fr-BE');
        const ps = doc.getPages();
        idx.forEach((i, k) => {
          if (spec.skipFirst && k === 0) return;
          const p = ps[i], g = geo(p), num = (spec.start ?? 1) + k - (spec.skipFirst ? 1 : 0);
          for (const it of spec.items) {
            if (!it.text) continue;
            const t = safeText(font, it.text.replace(/\{page\}/g, fmtNum(num, spec.numStyle || '1')).replace(/\{pages\}/g, String(total)).replace(/\{date\}/g, date).replace(/\{titre\}/g, titre));
            const tw = font.widthOfTextAtSize(t, size), c = it.pos[1];
            const dx = c === 'l' ? mg : c === 'r' ? g.dw - mg - tw : (g.dw - tw) / 2, dy = it.pos[0] === 'h' ? mg + size * .8 : g.dh - mg;
            const q = d2p(g, dx, dy);
            p.drawText(t, { x: q.x, y: q.y, size, font, color, rotate: L().degrees(q.a), opacity: spec.opacity ?? 1 });
          }
        });
      });
    },
    numbers(o) {
      return P.stamp(o.idx, { items: [{ text: o.format, pos: o.pos }], font: o.font, bold: o.bold, size: o.size, color: o.color, margin: o.margin, start: o.start, numStyle: o.numStyle }, 'Numéroter les pages');
    },

    /** o = {idx, kind:'text'|'image', text, file, size, angle, opacity, color, behind, font, bold, tile} */
    watermark(o) {
      const set = new Set(o.idx); if (!o.idx.length) return Promise.resolve();
      return exec('Ajouter un filigrane', async doc => {
        const font = o.kind === 'text' ? await doc.embedFont(L().StandardFonts[fontName(o.font, o.bold)]) : null;
        const img = o.kind === 'image' ? await embedImg(doc, o.file) : null, th = (o.angle || 0) * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
        doc.getPages().forEach((p, i) => {
          if (!set.has(i)) return;
          const g = geo(p), draw = () => {
            const spots = o.tile ? tileSpots(g) : [[g.dw / 2, g.dh / 2]];
            for (const [cx, cy] of spots) {
              let tw, hh;
              if (font) { tw = font.widthOfTextAtSize(safeText(font, o.text), o.size); hh = o.size * .7; } else { tw = o.size / 100 * g.dw; hh = tw * img.height / img.width; }
              const ox = cx - (tw / 2) * co + (hh / 2) * si, oyUp = (g.dh - cy) - (tw / 2) * si - (hh / 2) * co;
              const q = d2p(g, ox, g.dh - oyUp), ang = q.a + (o.angle || 0);
              if (font) p.drawText(safeText(font, o.text), { x: q.x, y: q.y, size: o.size, font, color: hexRgb(o.color), opacity: o.opacity, rotate: L().degrees(ang) });
              else p.drawImage(img, { x: q.x, y: q.y, width: tw, height: hh, opacity: o.opacity, rotate: L().degrees(ang) });
            }
          };
          if (o.behind) drawUnder(p, draw); else draw();
        });
      });
    },
    background(o) {
      const set = new Set(o.idx); if (!o.idx.length) return Promise.resolve();
      return exec('Arrière-plan', async doc => {
        const img = o.kind === 'image' ? await embedImg(doc, o.file) : null;
        doc.getPages().forEach((p, i) => {
          if (!set.has(i)) return; const g = geo(p);
          drawUnder(p, () => {
            if (!img) p.drawRectangle({ x: g.x0, y: g.y0, width: g.w, height: g.h, color: hexRgb(o.color), opacity: o.opacity ?? 1 });
            else {
              let w = g.w, h = g.h; const k = Math.max(g.w / img.width, g.h / img.height), f = Math.min(g.w / img.width, g.h / img.height);
              if (o.fit === 'cover') { w = img.width * k; h = img.height * k; } else if (o.fit === 'contain') { w = img.width * f; h = img.height * f; }
              p.drawImage(img, { x: g.x0 + (g.w - w) / 2, y: g.y0 + (g.h - h) / 2, width: w, height: h, opacity: o.opacity ?? 1 });
            }
          });
        });
      });
    },

    /** o = {mode:'nup'|'booklet', per, format, orient, margin, gap, border, order, rtl} */
    async layout(o) {
      const baked = await L().PDFDocument.load(await PdfEd.buildBytes()), src = baked.getPages(), n = src.length, g0 = geo(src[0]);
      src.forEach(p => inherit(baked, p));
      let cols = 2, rows = 1, sheets = [];
      if (o.mode === 'booklet') {
        const N = Math.ceil(n / 4) * 4, a = [...Array(N).keys()].map(i => i < n ? i : null);
        for (let k = 0; k < N / 4; k++) { const f = [a[N - 1 - 2 * k], a[2 * k]], b = [a[2 * k + 1], a[N - 2 - 2 * k]]; sheets.push(o.rtl ? f.reverse() : f, o.rtl ? b.reverse() : b); }
        o = { ...o, orient: o.orient || 'landscape' };
      } else {
        [cols, rows] = ({ 2: [2, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3], 16: [4, 4] })[o.per] || [2, 1];
        for (let i = 0; i < n; i += cols * rows) { const s = []; for (let k = 0; k < cols * rows; k++) s.push(i + k < n ? i + k : null); sheets.push(s); }
      }
      let [W, H] = o.format === 'same' ? [g0.dw * (o.mode === 'booklet' ? 2 : 1), g0.dh] : FORMATS[o.format || 'A4'];
      const land = o.orient === 'landscape' || (o.orient === 'auto' && cols > rows) || (o.mode === 'booklet' && o.orient !== 'portrait');
      if (o.format !== 'same' || o.mode === 'booklet') { if (land !== (W > H)) [W, H] = [H, W]; }
      if (o.mode !== 'booklet' && cols !== rows && (W > H) !== (cols > rows)) [cols, rows] = [rows, cols];
      if (o.mode === 'booklet') { cols = 2; rows = 1; }
      const mg = o.margin ?? 18, gap = o.gap ?? 8, cw = (W - 2 * mg - gap * (cols - 1)) / cols, ch = (H - 2 * mg - gap * (rows - 1)) / rows;
      const ids = S.pages.map(p => p.id);
      return exec(o.mode === 'booklet' ? 'Créer un livret' : `Pages en ${o.per} par feuille`, async doc => {
        const used = [...new Set(sheets.flat().filter(v => v !== null))].sort((a, b) => a - b);
        const emb = await doc.embedPages(used.map(i => src[i]), used.map(i => { const c = src[i].getCropBox(); return { left: c.x, bottom: c.y, right: c.x + c.width, top: c.y + c.height }; }));
        const map = new Map(used.map((i, k) => [i, emb[k]]));
        const n0 = doc.getPageCount(), fonts = null; void fonts;
        sheets.forEach(sh => {
          const pg = doc.addPage([W, H]);
          sh.forEach((si, k) => {
            const cI = o.order === 'col' && o.mode !== 'booklet' ? Math.floor(k / rows) : k % cols, rI = o.order === 'col' && o.mode !== 'booklet' ? k % rows : Math.floor(k / cols);
            const cx = mg + cI * (cw + gap), cyTop = mg + rI * (ch + gap);
            if (o.border) pg.drawRectangle({ x: cx, y: H - cyTop - ch, width: cw, height: ch, borderColor: L().rgb(.6, .6, .6), borderWidth: .5 });
            if (si === null) return;
            const gp = geo(src[si]), s = Math.min(cw / gp.dw, ch / gp.dh), x = cx + (cw - gp.dw * s) / 2, y = H - cyTop - ch + (ch - gp.dh * s) / 2;
            const rot = gp.R === 90 ? [0, -1, 1, 0, 0, gp.w] : gp.R === 180 ? [-1, 0, 0, -1, gp.w, gp.h] : gp.R === 270 ? [0, 1, -1, 0, gp.h, 0] : [1, 0, 0, 1, 0, 0];
            const M = mul([1, 0, 0, 1, x, y], mul([s, 0, 0, s, 0, 0], mul(rot, [1, 0, 0, 1, -gp.x0, -gp.y0])));
            const e = map.get(si), nm = pg.node.newXObject('Em' + si, e.ref);
            pg.pushOperators(L().pushGraphicsState(), L().concatTransformationMatrix(...M), L().drawObject(nm), L().popGraphicsState());
          });
        });
        for (let i = 0; i < n0; i++) doc.removePage(0);
        PdfEd.annots.remove(PdfEd.annots.all().map(a => a.id));
        void ids; return { map: sheets.map(() => null) };
      });
    },

    /** remplace les pages par leur image (annotations et filtres de Plume inclus) */
    async flatten(idx, dpi = 150, o = {}) {
      idx = idx || S.pages.map(p => p.index); const set = new Set(idx), k = dpi / 72, imgs = {}; if (!idx.length) return;
      PdfEd.busy(true, 'Aplatissement en images…');
      try {
        const lib = await Formats.loadPdfJs(), d = await lib.getDocument({ data: (await PdfEd.buildBytes()).slice(), isEvalSupported: false }).promise;
        for (const i of idx) {
          const pg = await d.getPage(i + 1), vp = pg.getViewport({ scale: k, rotation: 0 }), cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
          await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp, background: '#ffffff' }).promise;
          const png = o.png; const b = await new Promise(r => cv.toBlob(r, png ? 'image/png' : 'image/jpeg', .88));
          imgs[i] = { bytes: new Uint8Array(await b.arrayBuffer()), png };
        }
        await d.destroy();
      } finally { PdfEd.busy(false); }
      const gone = new Set(idx.map(i => S.pages[i].id));
      return exec('Aplatir en images', async doc => {
        const { PDFName } = L(), ctx = doc.context;
        for (const [i, p] of doc.getPages().entries()) {
          if (!set.has(i)) continue;
          const g = geo(p), im = imgs[i].png ? await doc.embedPng(imgs[i].bytes) : await doc.embedJpg(imgs[i].bytes);
          p.node.set(PDFName.of('Resources'), ctx.obj({ XObject: { Fl: im.ref } }));
          p.node.set(PDFName.of('Contents'), ctx.register(ctx.stream(`q ${g.w} 0 0 ${g.h} ${g.x0} ${g.y0} cm /Fl Do Q`)));
          p.node.delete(PDFName.of('Annots'));
        }
        PdfEd.annots.remove(PdfEd.annots.all().filter(a => gone.has(a.page)).map(a => a.id));
      });
    }
  };
  const geoOf = i => { const p = S.pages[i] || S.pages[0]; return { dw: p.rotate % 180 ? p.h : p.w, dh: p.rotate % 180 ? p.w : p.h }; };
  function tileSpots(g) { const out = [], sx = g.dw / 3, sy = g.dh / 4; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) out.push([sx * (c + .5) + (r % 2 ? sx / 2 : 0) - (r % 2 ? sx * .5 : 0), sy * (r + .5)]); return out; }

  /* =====================================================================
     Signets
     ===================================================================== */
  let ORIG = [], BM = null;
  const BM_ = {
    cur() { const ok = new Set(S.pages.map(p => p.id)); return (BM || ORIG).filter(b => ok.has(b.page)); },
    edit(fn, label) {
      if (!BM) BM = ORIG.map(b => ({ ...b })); BM = BM_.cur().map(b => ({ ...b })); fn(BM);
      PdfEd.history.commit(label || 'Signets'); S.dirty = true; PdfEd.refreshPanel && PdfEd.refreshPanel();
    },
    add(title, pageIdx) { BM_.edit(l => l.push({ id: rid(), title: title || 'Signet', page: S.pages[pageIdx ?? S.cur].id, level: 0 }), 'Ajouter un signet'); },
    async fromHeadings() {
      PdfEd.busy(true, 'Recherche des titres…'); const found = [];
      try {
        const sizes = {};
        const per = [];
        for (let i = 0; i < Math.min(S.pages.length, 300); i++) {
          const items = (await PdfEd.getTextItems(i)) || []; per.push(items);
          items.forEach(t => { const k = Math.round(t.h * 2) / 2; sizes[k] = (sizes[k] || 0) + (t.str || '').length; });
        }
        const body = +Object.entries(sizes).sort((a, b) => b[1] - a[1])[0]?.[0];
        if (!body) { toast('Aucun texte trouvé.'); return; }
        const big = [...new Set(per.flat().filter(t => t.h > body * 1.2 && (t.str || '').trim()).map(t => Math.round(t.h * 2) / 2))].sort((a, b) => b - a).slice(0, 3);
        per.forEach((items, i) => {
          const lines = new Map();
          items.filter(t => t.h > body * 1.2 && (t.str || '').trim()).forEach(t => { const key = Math.round(t.base / 2); const l = lines.get(key) || { t: '', h: t.h, x: t.x }; l.t += (l.t ? ' ' : '') + t.str.trim(); lines.set(key, l); });
          [...lines.values()].sort((a, b) => a.x - b.x === 0 ? 0 : 0).forEach(l => { const lv = big.indexOf(Math.round(l.h * 2) / 2); if (lv >= 0 && l.t.length > 1 && l.t.length <= 100) found.push({ id: rid(), title: l.t, page: S.pages[i].id, level: lv }); });
        });
      } finally { PdfEd.busy(false); }
      if (!found.length) { toast('Aucun titre détecté (texte plus grand que le corps).'); return; }
      BM_.edit(l => { l.length = 0; l.push(...found); }, 'Signets à partir des titres');
    }
  };
  async function loadOutline() {
    ORIG = []; BM = null;
    try {
      const d = PdfEd.getPdfJsDoc(), o = await d.getOutline(); if (!o) return;
      const walk = async (items, lvl) => {
        for (const it of items || []) {
          let pi = null;
          try { let dest = it.dest; if (typeof dest === 'string') dest = await d.getDestination(dest); if (Array.isArray(dest) && dest[0] != null) pi = typeof dest[0] === 'object' ? await d.getPageIndex(dest[0]) : dest[0]; } catch { /* destination invalide */ }
          const pg = S.pages[pi]; if (pg) ORIG.push({ id: rid(), title: it.title || '', page: pg.id, level: lvl });
          await walk(it.items, lvl + 1);
        }
      };
      await walk(o, 0);
    } catch { /* pas de signets */ }
    PdfEd.refreshPanel && PdfEd.refreshPanel();
  }
  function writeOutline(doc, items) {
    const { PDFName, PDFHexString } = L(), ctx = doc.context, cat = doc.catalog;
    if (!items.length) { cat.delete(PDFName.of('Outlines')); return; }
    let prev = -1; items = items.map(b => { const l = Math.max(0, Math.min(b.level, prev + 1)); prev = l; return { ...b, level: l }; });
    const root = { ch: [] }, stack = [{ level: -1, node: root }];
    items.forEach(b => { const n = { b, ch: [] }; while (stack[stack.length - 1].level >= b.level) stack.pop(); stack[stack.length - 1].node.ch.push(n); stack.push({ level: b.level, node: n }); });
    const outRef = ctx.nextRef(), pages = doc.getPages(), idOf = id => S.pages.findIndex(p => p.id === id);
    const mk = n => { n.ref = ctx.nextRef(); n.ch.forEach(mk); };
    root.ch.forEach(mk);
    const count = n => n.ch.reduce((s, c) => s + 1 + count(c), 0);
    const fill = (list, parentRef) => list.forEach((n, i) => {
      const pr = pages[idOf(n.b.page)].ref;
      const d = { Title: PDFHexString.fromText(n.b.title || ' '), Parent: parentRef, Dest: [pr, PDFName.of('XYZ'), null, null, null] };
      if (i > 0) d.Prev = list[i - 1].ref; if (i < list.length - 1) d.Next = list[i + 1].ref;
      if (n.ch.length) { d.First = n.ch[0].ref; d.Last = n.ch[n.ch.length - 1].ref; d.Count = count(n); }
      ctx.assign(n.ref, ctx.obj(d)); fill(n.ch, n.ref);
    });
    fill(root.ch, outRef);
    ctx.assign(outRef, ctx.obj({ Type: 'Outlines', First: root.ch[0].ref, Last: root.ch[root.ch.length - 1].ref, Count: count(root) }));
    cat.set(PDFName.of('Outlines'), outRef);
  }
  PdfEd.onExport(doc => { if (BM !== null) writeOutline(doc, BM_.cur()); }, { when: 'before' });
  PdfEd.history.addProvider('pdfpages-bm', () => ({ bm: BM ? BM.map(b => ({ ...b })) : null }), v => { BM = v && v.bm ? v.bm.map(b => ({ ...b })) : null; PdfEd.refreshPanel && setTimeout(() => PdfEd.refreshPanel(), 0); });
  P.bookmarks = BM_;

  function renderBookmarks(box) {
    box.textContent = '';
    const list = BM_.cur();
    const btn = (t, f, title) => el('button', { class: 'btn', style: 'padding:2px 7px;font-size:12px', title: title || t, onclick: f }, [t]);
    box.append(el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px' }, [
      btn('+ Signet ici', async () => { const r = await ask('Nouveau signet', [{ k: 't', label: 'Titre', t: 'text', v: 'Page ' + (S.cur + 1) }], 'Ajouter'); if (r) BM_.add(r.t, S.cur); }),
      btn('À partir des titres', () => BM_.fromHeadings()),
      btn('Tout supprimer', () => BM_.edit(l => { l.length = 0; }, 'Supprimer les signets'))
    ]));
    if (!list.length) box.append(el('p', { style: 'color:var(--ui-fg-2);font-size:13px' }, ['Aucun signet. Ajoutez-en un sur la page courante ou générez-les à partir des titres.']));
    list.forEach((b, i) => {
      const pi = S.pages.findIndex(p => p.id === b.page);
      const act = (fn, label) => () => BM_.edit(l => { const k = l.findIndex(x => x.id === b.id); if (k >= 0) fn(l, k); }, label);
      box.append(el('div', { class: 'pg-bm', 'data-id': b.id, style: `display:flex;align-items:center;gap:3px;padding:2px 0 2px ${b.level * 16}px` }, [
        el('button', { class: 'pg-bm-t', style: 'flex:1;text-align:left;border:0;background:none;color:inherit;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', title: 'Aller à la page ' + (pi + 1), onclick: () => PdfEd.goToPage(pi) }, [b.title, el('small', { style: 'opacity:.6' }, ['  p. ' + (pi + 1)])]),
        btn('✎', async () => { const r = await ask('Renommer le signet', [{ k: 't', label: 'Titre', t: 'text', v: b.title }], 'Renommer'); if (r) act((l, k) => { l[k].title = r.t; }, 'Renommer un signet')(); }, 'Renommer'),
        btn('←', act((l, k) => { l[k].level = Math.max(0, l[k].level - 1); }, 'Signet : niveau −'), 'Remonter d’un niveau'),
        btn('→', act((l, k) => { l[k].level = Math.min((l[k - 1] ? l[k - 1].level + 1 : 0), l[k].level + 1); }, 'Signet : niveau +'), 'Sous-signet'),
        btn('↑', act((l, k) => { if (k > 0) [l[k - 1], l[k]] = [l[k], l[k - 1]]; }, 'Déplacer un signet'), 'Monter'),
        btn('↓', act((l, k) => { if (k < l.length - 1) [l[k + 1], l[k]] = [l[k], l[k + 1]]; }, 'Déplacer un signet'), 'Descendre'),
        btn('✕', act((l, k) => { const lv = l[k].level; let e = k + 1; while (e < l.length && l[e].level > lv) e++; l.splice(k, e - k); }, 'Supprimer un signet'), 'Supprimer (et sous-signets)')
      ]));
    });
  }
  PdfEd.registerPanel({ id: 'bookmarks', title: 'Signets', icon: 'list-tree', render: renderBookmarks, update: renderBookmarks });

  /* ---------- Panneau « Pages » (grille de miniatures) ---------- */
  function renderGrid(box) {
    box.textContent = ''; box.style.cssText = '';
    const bar = el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px' });
    const b = (t, f, title) => bar.append(el('button', { class: 'btn', style: 'padding:2px 7px;font-size:12px', title: title || t, onclick: f }, [t]));
    b('↻ 90° horaire', () => P.rotate(90), 'Tourner de 90° dans le sens horaire'); b('↺ 90° antihoraire', () => P.rotate(-90), 'Tourner de 90° dans le sens antihoraire');
    b('Portrait ↔ Paysage', () => P.orientation('toggle'), 'Alterner l’orientation des pages sélectionnées'); b('⧉', () => P.duplicate(), 'Dupliquer'); b('🗑', () => P.remove(), 'Supprimer');
    b('Tout', () => setSel(S.pages.map(p => p.id)), 'Tout sélectionner'); b('Rien', () => setSel([]), 'Désélectionner');
    box.append(bar, el('p', { style: 'font-size:12px;color:var(--ui-fg-2);margin:0 0 8px' }, ['Glissez les miniatures pour changer l’ordre. Sur écran tactile : utilisez la poignée ⠿. Au clavier : Alt + flèche. Ctrl / Maj : sélection multiple.']));
    const grid = el('div', { class: 'pg-grid' }); box.append(grid);
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); paintCard(e.target); } }), { root: box.closest('.pe-side-b') || null });
    S.pages.forEach(p => {
      const w = 96, sw = p.rotate % 180 ? p.h : p.w, sh = p.rotate % 180 ? p.w : p.h, c = el('div', { class: 'pg-card' + (SEL.includes(p.id) ? ' pg-sel' : ''), 'data-id': p.id, 'data-i': p.index },
        [el('span', { class: 'pg-th', style: { width: w + 'px', height: Math.round(w * sh / sw) + 'px' } }), el('span', {}, [String(p.index + 1)])]);
      bindCard(c, p.id, true); c.addEventListener('dblclick', () => PdfEd.goToPage(p.index)); grid.append(c); io.observe(c);
    });
  }
  async function paintCard(c) {
    const i = +c.dataset.i, p = S.pages[i]; if (!p) return;
    try { const sw = p.rotate % 180 ? p.h : p.w, cv = await PdfEd.renderPageToCanvas(i, 96 * 1.5 / sw); cv.style.cssText = 'width:100%;height:100%;display:block'; const h = c.querySelector('.pg-th'); h.textContent = ''; h.append(cv); } catch { /* page supprimée */ }
  }
  PdfEd.registerPanel({ id: 'pagegrid', title: 'Pages', icon: 'files', render: renderGrid, update: renderGrid });

  const st = document.createElement('style');
  st.textContent = `.pe-th.pg-sel,.pg-card.pg-sel{outline:2px solid var(--brand);background:color-mix(in srgb,var(--brand) 18%,transparent)}
.pg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}
.pg-card{display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px;border-radius:8px;cursor:grab;font-size:12px;color:var(--ui-fg-2);position:relative}
.pg-th{display:block;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.pg-grip{display:inline-flex;align-items:center;justify-content:center;min-width:32px;min-height:32px;font-size:23px;cursor:grab;touch-action:none;user-select:none;border-radius:6px;color:var(--ui-fg-2)}
.pg-grip:hover{background:var(--ui-hover)}
.pg-card:focus-visible{outline:3px solid var(--brand);outline-offset:2px}
.pg-drop-b::before,.pg-drop-a::after{content:"";position:absolute;top:2px;bottom:2px;width:3px;background:var(--brand);border-radius:2px}
.pg-drop-b::before{left:-3px}.pg-drop-a::after{right:-3px}
.pe-th.pg-drop-b,.pe-th.pg-drop-a{position:relative}
.pe-th.pg-drop-b::before,.pe-th.pg-drop-a::after{width:auto;height:3px;left:4px;right:4px;top:auto;bottom:auto}
.pe-th.pg-drop-b::before{top:-2px}.pe-th.pg-drop-a::after{bottom:-2px}`;
  document.head.append(st);

  PdfEd.on('open', () => { SEL = []; anchor = null; loadOutline(); });
  PdfEd.on('close', () => { SEL = []; ORIG = []; BM = null; });
  PdfEd.on('thumbs', bindCoreThumbs);
  PdfEd.on('pageschange', () => {
    const ok = new Set(S.pages.map(p => p.id));
    SEL = SEL.filter(id => ok.has(id));
    if (PdfEd.state.side === 'pagegrid' || PdfEd.state.side === 'bookmarks') setTimeout(() => PdfEd.refreshPanel(), 0);
  });

  /* =====================================================================
     Commandes du ruban
     ===================================================================== */
  Object.assign(window.ICONS, {
    'pg-rot-l': '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', 'pg-rot-r': '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    'pg-rev': '<path d="m3 8 4-4 4 4"/><path d="M7 4v16"/><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/>', 'pg-crop': '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
    'pg-nup': '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>'
  });
  const C = (id, label, ic, group, run, o = {}) => PdfEd.registerCommand({ id: 'pages.' + id, label, icon: ic, tab: 'pages', group, run, enabled: ready, ...o });
  const G1 = 'Organiser', G2 = 'Insérer', G3 = 'Extraire', G4 = 'Page', G5 = 'Repères', G6 = 'Structure';
  C('panel', 'Miniatures', 'files', G1, () => PdfEd.showPanel(S.side === 'pagegrid' ? null : 'pagegrid'), { order: 0, active: () => S.side === 'pagegrid' });
  C('rotate', '90° horaire', 'pe-rotate', G1, () => P.rotate(90), {
    order: 1, menu: () => [
      { label: 'Sélection : 90° horaire ↻', icon: 'pg-rot-r', run: () => P.rotate(90) }, { label: 'Sélection : 90° antihoraire ↺', icon: 'pg-rot-l', run: () => P.rotate(270) }, { label: 'Page(s) 180°', run: () => P.rotate(180) }, '-',
      { label: 'Toutes les pages : 90° horaire ↻', run: () => P.rotate(90, S.pages.map(p => p.index)) }, { label: 'Toutes les pages : 90° antihoraire ↺', run: () => P.rotate(270, S.pages.map(p => p.index)) }, { label: 'Toutes les pages 180°', run: () => P.rotate(180, S.pages.map(p => p.index)) }]
  });
  C('rotateleft', '90° antihoraire', 'pg-rot-l', G1, () => P.rotate(-90), { order: 1.1 });
  C('orientation', 'Portrait ↔ Paysage', 'pg-nup', G1, () => P.orientation('toggle'), {
    order: 1.2, menu: () => [
      { label: 'Alterner portrait / paysage', run: () => P.orientation('toggle') },
      { label: 'Vertical : portrait', run: () => P.orientation('portrait') },
      { label: 'Horizontal : paysage', run: () => P.orientation('landscape') }, '-',
      { label: 'Toutes les pages : portrait', run: () => P.orientation('portrait', S.pages.map(p => p.index)) },
      { label: 'Toutes les pages : paysage', run: () => P.orientation('landscape', S.pages.map(p => p.index)) }
    ]
  });
  C('delete', 'Supprimer', 'trash-2', G1, () => P.remove(), {
    order: 2, menu: () => [{ label: 'Pages sélectionnées / courante', run: () => P.remove() }, { label: 'Pages paires', run: () => P.remove(S.pages.filter(p => p.index % 2 === 1).map(p => p.index)) }, { label: 'Pages impaires', run: () => P.remove(S.pages.filter(p => p.index % 2 === 0).map(p => p.index)) }, { label: 'Plage…', run: async () => { const r = await ask('Supprimer des pages', [{ k: 'range', label: 'Plage (ex. 2-4, 7)', t: 'text', v: '' }], 'Supprimer'); if (r) P.remove(parseRange(r.range, S.pages.length)); } }]
  });
  C('duplicate', 'Dupliquer', 'copy', G1, () => P.duplicate(), { order: 3 });
  C('reverse', 'Inverser', 'pg-rev', G1, () => P.reverse(), { order: 4, menu: () => [{ label: 'Inverser tout le document', run: () => P.reverse() }, { label: 'Inverser les pages sélectionnées', run: () => P.reverse(targets()) }] });
  C('select', 'Sélection', 'check', G1, () => setSel(S.pages.map(p => p.id)), {
    order: 5, menu: () => [{ label: 'Tout sélectionner', run: () => setSel(S.pages.map(p => p.id)) }, { label: 'Pages paires', run: () => setSel(S.pages.filter(p => p.index % 2 === 1).map(p => p.id)) }, { label: 'Pages impaires', run: () => setSel(S.pages.filter(p => p.index % 2 === 0).map(p => p.id)) }, { label: 'Inverser la sélection', run: () => setSel(S.pages.filter(p => !SEL.includes(p.id)).map(p => p.id)) }, { label: 'Désélectionner', run: () => setSel([]) }]
  });

  C('blank', 'Page blanche', 'file-plus', G2, () => guard(async () => {
    const r = await ask('Insérer une page blanche', [
      { k: 'where', label: 'Position', t: 'sel', opts: [['after', 'Après la page courante / sélection'], ['before', 'Avant la page courante / sélection'], ['start', 'Au début'], ['end', 'À la fin']], v: 'after' },
      { k: 'count', label: 'Nombre', t: 'num', min: 1, max: 50, v: 1 },
      { k: 'format', label: 'Format', t: 'sel', opts: [['same', 'Identique à la page'], ...FMT_OPTS], v: 'same' },
      { k: 'orient', label: 'Orientation', t: 'sel', opts: [['same', 'Identique'], ['portrait', 'Portrait'], ['landscape', 'Paysage']], v: 'same' }], 'Insérer');
    if (!r) return; const t = targets(), at = r.where === 'start' ? 0 : r.where === 'end' ? S.pages.length : r.where === 'before' ? Math.min(...t) : Math.max(...t) + 1;
    await P.blank({ at, format: r.format, orient: r.orient, count: r.count, ref: S.cur });
  }), { order: 10 });
  C('insertpdf', 'Depuis un PDF', 'folder-open', G2, () => guard(async () => {
    const f = build([{ k: 'file', label: 'Fichier PDF', t: 'file', accept: 'application/pdf,.pdf' }, { k: 'pages', label: 'Pages (vide = toutes)', t: 'text', v: '' },
      { k: 'where', label: 'Position', t: 'sel', opts: [['after', 'Après la page courante'], ['before', 'Avant la page courante'], ['start', 'Au début'], ['end', 'À la fin']], v: 'after' }]);
    const info = el('div', { style: 'font-size:12px;color:var(--ui-fg-2);margin:4px 0' }); f.node.append(info); let src = null;
    f.refs.file.onchange = async () => { src = null; info.textContent = ''; const fl = f.refs.file.files[0]; if (!fl) return; try { src = await L().PDFDocument.load(new Uint8Array(await fl.arrayBuffer())); info.textContent = src.getPageCount() + ' page(s) dans ce fichier.'; } catch (e) { info.textContent = 'Fichier illisible ou protégé.'; } };
    const ok = await dialog({ title: 'Insérer des pages d’un autre PDF', body: f.node, width: 460, buttons: [{ label: 'Annuler', value: null }, { label: 'Insérer', primary: true, value: true }] });
    if (!ok) return; const v = f.vals(); if (!v.file) { toast('Choisissez un fichier PDF.'); return; }
    const bytes = new Uint8Array(await v.file.arrayBuffer()), d = await L().PDFDocument.load(bytes), idx = v.pages.trim() ? parseRange(v.pages, d.getPageCount()) : d.getPageIndices();
    if (!idx.length) { toast('Aucune page valide.'); return; }
    const t = targets(), at = v.where === 'start' ? 0 : v.where === 'end' ? S.pages.length : v.where === 'before' ? Math.min(...t) : Math.max(...t) + 1;
    await P.insertFrom(bytes, idx, at);
  }), { order: 11 });
  C('merge', 'Fusionner', 'files', G2, () => guard(async () => {
    const items = [{ cur: true, name: S.name }]; const list = el('div'); const info = el('div', { style: 'font-size:12px;color:var(--ui-fg-2)' });
    const draw = () => { list.textContent = ''; items.forEach((it, i) => list.append(el('div', { class: 'pg-mi', style: 'display:flex;gap:4px;align-items:center;padding:3px 0' }, [
      el('span', { style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, [(i + 1) + '. ' + (it.cur ? 'Document actuel — ' : '') + it.name]),
      el('button', { class: 'btn', style: 'padding:1px 7px', onclick: () => { if (i > 0) { [items[i - 1], items[i]] = [items[i], items[i - 1]]; draw(); } } }, ['↑']),
      el('button', { class: 'btn', style: 'padding:1px 7px', onclick: () => { if (i < items.length - 1) { [items[i + 1], items[i]] = [items[i], items[i + 1]]; draw(); } } }, ['↓']),
      it.cur ? null : el('button', { class: 'btn', style: 'padding:1px 7px', onclick: () => { items.splice(i, 1); draw(); } }, ['✕'])]))); };
    const inp = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: '', 'data-k': 'files', onchange: async () => { for (const f of inp.files) items.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); inp.value = ''; draw(); } });
    const bk = el('input', { type: 'checkbox', checked: '' });
    draw(); const body = el('div', {}, [el('p', { style: 'margin:0 0 6px' }, ['Ajoutez des PDF puis ordonnez la liste : ce sera l’ordre du document final.']), list, el('div', { class: 'fld' }, [el('label', {}, ['Ajouter des PDF']), inp]), el('label', { style: 'display:flex;gap:6px;align-items:center' }, [bk, 'Créer un signet par fichier']), info]);
    const ok = await dialog({ title: 'Fusionner des PDF', body, width: 520, buttons: [{ label: 'Annuler', value: null }, { label: 'Fusionner', primary: true, value: true }] });
    if (!ok) return; if (items.length < 2) { toast('Ajoutez au moins un autre PDF.'); return; }
    await P.merge(items, { bookmarks: bk.checked });
  }), { order: 12 });

  C('extract', 'Extraire', 'file-down', G3, () => guard(async () => {
    const r = await ask('Extraire des pages', [...scopeFields('sel'), { k: 'rm', label: 'Retirer du document', t: 'chk', v: false }], 'Extraire');
    if (!r) return; const idx = scopeIdx(r); if (!idx.length) { toast('Aucune page.'); return; } await P.extract(idx, { remove: r.rm });
  }), { order: 20 });
  C('split', 'Diviser', 'table-columns-split', G3, () => guard(async () => {
    const r = await ask('Diviser le document', [
      { k: 'mode', label: 'Méthode', t: 'sel', opts: [['ranges', 'Par plages'], ['every', 'Tous les N pages'], ['each', 'Une page par fichier'], ['bookmarks', 'Par signets (niveau 1)']], v: 'ranges' },
      { k: 'ranges', label: 'Plages (séparées par « ; »)', t: 'text', v: '1-' + Math.max(1, Math.ceil(S.pages.length / 2)) + '; ' + (Math.ceil(S.pages.length / 2) + 1) + '-' },
      { k: 'n', label: 'N pages par fichier', t: 'num', min: 1, v: 2 }], 'Diviser (ZIP)');
    if (r) await P.split(r);
  }), { order: 21 });

  const marginFields = [['t', 'Haut'], ['b', 'Bas'], ['l', 'Gauche'], ['r', 'Droite']].map(([k, l]) => ({ k, label: l + ' (mm)', t: 'num', min: -50, max: 400, step: .5, v: 0 }));
  marginFields.forEach((f, i) => { f.label = ['Haut', 'Bas', 'Gauche', 'Droite'][i] + ' (mm)'; });
  C('crop', 'Rogner', 'pg-crop', G4, () => guard(async () => {
    const r = await ask('Rogner les pages', [{ k: 'auto', label: 'Auto-rognage des blancs', t: 'chk', v: false }, { k: 'pad', label: 'Marge conservée (mm)', t: 'num', min: 0, step: .5, v: 3 }, ...marginFields, ...scopeFields('sel'), { k: 'reset', label: 'Rétablir le cadrage d’origine', t: 'chk', v: false }], 'Rogner', 440,
      (c, v, k, g) => { if (v.auto || v.reset) return; c.fillStyle = 'rgba(0,0,0,.4)'; const t = v.t * PT * k, b = v.b * PT * k, l = v.l * PT * k, r = v.r * PT * k, W = g.dw * k, H = g.dh * k; c.fillRect(0, 0, W, t); c.fillRect(0, H - b, W, b); c.fillRect(0, t, l, H - t - b); c.fillRect(W - r, t, r, H - t - b); });
    if (!r) return; const idx = scopeIdx(r); if (!idx.length) return;
    if (r.reset) await P.resetCrop(idx); else if (r.auto) await P.autoCrop(idx, r.pad * PT); else await P.crop(idx, { t: r.t * PT, b: r.b * PT, l: r.l * PT, r: r.r * PT });
  }), { order: 30 });
  C('resize', 'Format de page', 'maximize', G4, () => guard(async () => {
    const r = await ask('Redimensionner / changer le format', [{ k: 'fmt', label: 'Format', t: 'sel', opts: [...FMT_OPTS, ['custom', 'Personnalisé']], v: 'A4' },
      { k: 'w', label: 'Largeur perso (mm)', t: 'num', min: 20, max: 5000, v: 210 }, { k: 'h', label: 'Hauteur perso (mm)', t: 'num', min: 20, max: 5000, v: 297 },
      { k: 'scale', label: 'Mettre le contenu à l’échelle', t: 'chk', v: true }, ...scopeFields('all')], 'Appliquer');
    if (!r) return; const [w, h] = r.fmt === 'custom' ? [r.w * PT, r.h * PT] : FORMATS[r.fmt]; await P.resize(scopeIdx(r), w, h, { scale: r.scale });
  }), { order: 31 });
  C('background', 'Arrière-plan', 'image', G4, () => guard(async () => {
    const r = await ask('Arrière-plan', [{ k: 'kind', label: 'Type', t: 'sel', opts: [['color', 'Couleur unie'], ['image', 'Image']], v: 'color' }, { k: 'color', label: 'Couleur', t: 'color', v: '#fff7d6' },
      { k: 'file', label: 'Image', t: 'file', accept: 'image/*' }, { k: 'fit', label: 'Ajustement', t: 'sel', opts: [['cover', 'Remplir'], ['contain', 'Ajuster'], ['stretch', 'Étirer']], v: 'cover' },
      { k: 'opacity', label: 'Opacité (0-1)', t: 'num', min: 0, max: 1, step: .05, v: 1 }, ...scopeFields('all')], 'Appliquer', 440,
      (c, v, k, g) => { if (v.kind !== 'color') return; c.globalCompositeOperation = 'multiply'; c.globalAlpha = v.opacity; c.fillStyle = v.color; c.fillRect(0, 0, g.dw * k, g.dh * k); });
    if (!r) return; if (r.kind === 'image' && !r.file) { toast('Choisissez une image.'); return; } await P.background({ ...r, idx: scopeIdx(r) });
  }), { order: 32 });

  C('numbers', 'Numéros de page', 'hash', G5, () => guard(async () => {
    const r = await ask('Numéros de page', [
      { k: 'pos', label: 'Position', t: 'sel', opts: [['fc', 'Bas, centre'], ['fr', 'Bas, droite'], ['fl', 'Bas, gauche'], ['hc', 'Haut, centre'], ['hr', 'Haut, droite'], ['hl', 'Haut, gauche']], v: 'fc' },
      { k: 'format', label: 'Format', t: 'sel', opts: [['{page}', '1'], ['Page {page}', 'Page 1'], ['Page {page} sur {pages}', 'Page 1 sur n'], ['{page} / {pages}', '1 / n'], ['- {page} -', '- 1 -']], v: 'Page {page} sur {pages}' },
      { k: 'numStyle', label: 'Style', t: 'sel', opts: [['1', '1, 2, 3'], ['i', 'i, ii, iii'], ['I', 'I, II, III'], ['a', 'a, b, c']], v: '1' },
      { k: 'start', label: 'Commencer à', t: 'num', min: 0, v: 1 }, { k: 'font', label: 'Police', t: 'sel', opts: [['Helvetica', 'Helvetica'], ['Times', 'Times'], ['Courier', 'Courier']], v: 'Helvetica' },
      { k: 'bold', label: 'Gras', t: 'chk', v: false }, { k: 'size', label: 'Taille (pt)', t: 'num', min: 5, max: 72, v: 10 }, { k: 'color', label: 'Couleur', t: 'color', v: '#333333' },
      { k: 'margin', label: 'Marge (pt)', t: 'num', min: 0, max: 200, v: 28 }, ...scopeFields('all')], 'Appliquer', 440,
      (c, v, k, g) => prevText(c, k, g, [{ pos: v.pos, text: v.format }], v, v.start));
    if (!r) return; await P.numbers({ ...r, idx: scopeIdx(r) });
  }), { order: 40 });
  C('headfoot', 'En-tête / pied', 'panel-top', G5, () => guard(async () => {
    const r = await ask('En-têtes et pieds de page', [
      { k: 'hl', label: 'En-tête gauche', t: 'text', v: '' }, { k: 'hc', label: 'En-tête centre', t: 'text', v: '{titre}' }, { k: 'hr', label: 'En-tête droite', t: 'text', v: '{date}' },
      { k: 'fl', label: 'Pied gauche', t: 'text', v: '' }, { k: 'fc', label: 'Pied centre', t: 'text', v: 'Page {page} sur {pages}' }, { k: 'fr', label: 'Pied droite', t: 'text', v: '' },
      { k: 'font', label: 'Police', t: 'sel', opts: [['Helvetica', 'Helvetica'], ['Times', 'Times'], ['Courier', 'Courier']], v: 'Helvetica' }, { k: 'size', label: 'Taille (pt)', t: 'num', min: 5, max: 72, v: 10 },
      { k: 'color', label: 'Couleur', t: 'color', v: '#333333' }, { k: 'margin', label: 'Marge (pt)', t: 'num', min: 0, max: 200, v: 28 }, { k: 'start', label: '{page} commence à', t: 'num', v: 1 },
      { k: 'skipFirst', label: 'Ignorer la première page', t: 'chk', v: false }, ...scopeFields('all')], 'Appliquer', 440,
      (c, v, k, g) => prevText(c, k, g, ['hl', 'hc', 'hr', 'fl', 'fc', 'fr'].map(pos => ({ pos, text: v[pos] })), v, v.start));
    if (!r) return; const items = ['hl', 'hc', 'hr', 'fl', 'fc', 'fr'].map(pos => ({ pos, text: r[pos] }));
    await P.stamp(scopeIdx(r), { items, font: r.font, size: r.size, color: r.color, margin: r.margin, start: r.start, skipFirst: r.skipFirst }, 'En-têtes et pieds de page');
  }), { order: 41 });
  C('watermark', 'Filigrane', 'droplet', G5, () => guard(async () => {
    const r = await ask('Filigrane', [{ k: 'kind', label: 'Type', t: 'sel', opts: [['text', 'Texte'], ['image', 'Image']], v: 'text' }, { k: 'text', label: 'Texte', t: 'text', v: 'CONFIDENTIEL' },
      { k: 'file', label: 'Image', t: 'file', accept: 'image/*' }, { k: 'size', label: 'Taille (pt, ou % largeur pour image)', t: 'num', min: 5, max: 600, v: 72 },
      { k: 'angle', label: 'Angle (°)', t: 'num', min: -180, max: 180, v: 45 }, { k: 'opacity', label: 'Opacité (0-1)', t: 'num', min: .05, max: 1, step: .05, v: .25 }, { k: 'color', label: 'Couleur', t: 'color', v: '#d32f2f' },
      { k: 'font', label: 'Police', t: 'sel', opts: [['Helvetica', 'Helvetica'], ['Times', 'Times'], ['Courier', 'Courier']], v: 'Helvetica' }, { k: 'bold', label: 'Gras', t: 'chk', v: true },
      { k: 'behind', label: 'Derrière le contenu', t: 'chk', v: false }, { k: 'tile', label: 'En mosaïque', t: 'chk', v: false }, ...scopeFields('all')], 'Appliquer', 440,
      (c, v, k, g) => {
        const spots = v.tile ? tileSpots({ dw: g.dw, dh: g.dh }) : [[g.dw / 2, g.dh / 2]]; c.globalAlpha = v.opacity;
        for (const [x, y] of spots) {
          c.save(); c.translate(x * k, y * k); c.rotate(-v.angle * Math.PI / 180);
          if (v.kind === 'text') { c.font = (v.bold ? 'bold ' : '') + v.size * k + 'px ' + (FAM[v.font] || FAM.Helvetica); c.fillStyle = v.color; c.textAlign = 'center'; c.fillText(v.text, 0, v.size * k * .35); }
          else { c.fillStyle = '#888'; const w = v.size / 100 * g.dw * k; c.fillRect(-w / 2, -w / 2, w, w); }
          c.restore();
        }
      });
    if (!r) return; if (r.kind === 'image' && !r.file) { toast('Choisissez une image.'); return; } await P.watermark({ ...r, idx: scopeIdx(r) });
  }), { order: 42 });

  C('bookmarks', 'Signets', 'list-tree', G6, () => PdfEd.showPanel(S.side === 'bookmarks' ? null : 'bookmarks'), { order: 50, active: () => S.side === 'bookmarks' });
  C('layout', 'Livret / N-up', 'pg-nup', G6, () => guard(async () => {
    const r = await ask('Livret et pages par feuille', [{ k: 'mode', label: 'Mode', t: 'sel', opts: [['nup', 'N pages par feuille'], ['booklet', 'Livret (piqûre à cheval)']], v: 'nup' },
      { k: 'per', label: 'Pages par feuille', t: 'sel', opts: [[2, '2'], [4, '4'], [6, '6'], [8, '8'], [9, '9'], [16, '16']], v: 2 },
      { k: 'format', label: 'Format de feuille', t: 'sel', opts: [...FMT_OPTS, ['same', 'Identique']], v: 'A4' }, { k: 'orient', label: 'Orientation', t: 'sel', opts: [['auto', 'Automatique'], ['portrait', 'Portrait'], ['landscape', 'Paysage']], v: 'auto' },
      { k: 'order', label: 'Ordre', t: 'sel', opts: [['row', 'Par lignes'], ['col', 'Par colonnes']], v: 'row' }, { k: 'margin', label: 'Marge (pt)', t: 'num', min: 0, v: 18 }, { k: 'gap', label: 'Espace (pt)', t: 'num', min: 0, v: 8 },
      { k: 'border', label: 'Cadre autour des pages', t: 'chk', v: false }, { k: 'rtl', label: 'Livret : reliure à droite', t: 'chk', v: false }], 'Appliquer');
    if (r) { r.per = +r.per; await P.layout(r); }
  }), { order: 51 });
  C('flatten', 'Aplatir en images', 'image', G6, () => guard(async () => {
    const r = await ask('Aplatir en images', [{ k: 'dpi', label: 'Résolution', t: 'sel', opts: [[100, '100 dpi'], [150, '150 dpi'], [200, '200 dpi'], [300, '300 dpi']], v: 150 }, { k: 'png', label: 'PNG sans perte (sinon JPEG)', t: 'chk', v: false }, ...scopeFields('all')], 'Aplatir');
    if (r) await P.flatten(scopeIdx(r), +r.dpi, { png: r.png });
  }), { order: 52 });

  window.PdfPages = P;
})();
