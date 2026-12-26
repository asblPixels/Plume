/* Mise en page de l’éditeur (Ed) : interligne façon Word, calcul de pagination, coupures de lignes et de tableaux, position dans les feuilles. Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdMiseEnPage = {
  /** Pose --pl-lh / --pl-lhx / --pl-fr (affichage uniquement : retirés à l'enregistrement) */
  syncLineVars() {
    const set = (s, k, v) => { if (s.getPropertyValue(k) !== v) { if (v) s.setProperty(k, v); else s.removeProperty(k); } };
    for (const e of this.editor.querySelectorAll('[style*="line-height"],[style*="font-family"],[style*="--pl-"]')) {
      const s = e.style, lh = s.lineHeight, ff = s.fontFamily;
      let n = '', x = '';
      if (lh && lh !== 'normal') {
        if (/^[\d.]+$/.test(lh)) { n = lh; x = 'initial'; }
        else if (/%$/.test(lh)) { n = String(parseFloat(lh) / 100); x = 'initial'; }
        else x = lh;            // interligne exact / au moins : valeur conservée
      }
      set(s, '--pl-lh', n); set(s, '--pl-lhx', x); set(s, '--pl-fr', ff ? String(fontRatio(ff)) : '');
    }
  },

  _layout() {
    if (this.editor.dataset.exporting || this._clean || this._composing) return;
    const t0 = performance.now();
    const ed = this.editor;
    this.stripArtifacts();
    this.syncLineVars();
    this.pushStyle.textContent = '';
    const secs = this.sections();
    const W = Math.max(...secs.map(s => s.w));
    this.sheetW = W;
    const s0 = secs[0];
    const padL = (W - s0.w) / 2 + s0.ml, padR = (W - s0.w) / 2 + s0.mr;
    Object.assign(ed.style, { width: W + 'px', paddingTop: s0.mt + 'px', paddingLeft: padL + 'px', paddingRight: padR + 'px', paddingBottom: s0.mb + 'px' });
    const cols = secs.map(s => this.colsOf(s));
    const offL = s => (W - s.w) / 2 + s.ml;
    const units = this.units();
    const multi = cols.some(c => c.length > 1);

    // --- 1. Géométrie horizontale (sections, largeur de colonne) ---
    const hRules = [];
    const tops = new Map();   // bloc de premier niveau -> {dL, dR, ml, mr}
    const needH = [];
    for (const u of units) {
      if (tops.has(u.top)) continue;
      const s = secs[u.si], c0 = cols[u.si][0];
      const x0 = offL(s) + c0.x, right = W - (x0 + c0.w);
      const dL = x0 - padL, dR = right - padR;
      const t = { dL, dR, sel: u.tsel };
      tops.set(u.top, t);
      if (Math.abs(dL) > 0.01 || Math.abs(dR) > 0.01 || multi) needH.push([u.top, t]);
    }
    for (const [e, t] of needH) { const cs = getComputedStyle(e); t.ml = parseFloat(cs.marginLeft) || 0; t.mr = parseFloat(cs.marginRight) || 0; }
    const hRule = (t, dx = 0, dw = 0) => `${t.sel}{margin-left:${(t.ml + t.dL + dx).toFixed(2)}px !important;margin-right:${(t.mr + t.dR - dx - dw).toFixed(2)}px !important}`;
    for (const [, t] of needH) if (Math.abs(t.dL) > 0.01 || Math.abs(t.dR) > 0.01) hRules.push(hRule(t));
    // largeurs particulières (colonnes de largeurs inégales), affinées en 2e passe
    let widthFix = new Map();   // unité -> index de colonne
    let place, pages, regions, iter = 0, er;
    const z = this.zoom || 1;
    for (; ;) {
      const wRules = [];
      for (const [i, c] of widthFix) {
        const u = units[i], cg = cols[u.si];
        const dw = cg[c].w - cg[0].w;
        if (u.el === u.top) wRules.push(hRule(tops.get(u.top), 0, dw));
      }
      this.pushStyle.textContent = hRules.concat(wRules).join('\n');
      // --- 2. Mesures (une seule mise en page) ---
      er = ed.getBoundingClientRect();
      const Y = r => (r - er.top) / z;
      const M = units.map(u => {
        const r = u.el.getBoundingClientRect();
        const e = u.el, tag = e.tagName;
        return {
          top: Y(r.top), bot: Y(r.bottom),
          kind: tag === 'HR' ? (e.classList.contains('pl-section') ? 'sect' : e.classList.contains('pl-colbreak') ? 'cb' : e.classList.contains('pl-pagebreak') ? 'pb' : 'blk') : tag === 'TABLE' ? 'table' : 'blk'
        };
      });
      ({ place, pages, regions } = this._place(units, M, secs, cols, W, er, z));
      if (!multi || ++iter > 2) { this._M = M; break; }
      // colonnes inégales : la hauteur dépend de la colonne attribuée
      const nf = new Map();
      place.forEach((p, i) => { if (p && p.c > 0 && Math.abs(cols[units[i].si][p.c].w - cols[units[i].si][0].w) > 0.5) nf.set(i, p.c); });
      const same = nf.size === widthFix.size && [...nf].every(([k, v]) => widthFix.get(k) === v);
      if (same) { this._M = M; break; }
      widthFix = nf;
    }
    const M = this._M;

    // --- 3. Règles verticales et décalages de colonnes (lectures d'abord) ---
    const rules = [];
    let prevPB = null, prevMB = null;
    const jumps = [];
    units.forEach((u, i) => {
      const p = place[i], m = M[i];
      // shortcut: une unité sans placement (mise en page de colonnes incohérente) est ignorée au lieu de faire échouer tout l’affichage, quand corriger : reprendre le calcul de placement pour ce cas
      if (!p || !m) return;
      const natural = i === 0 ? m.top : prevPB + (m.top - prevMB);
      const delta = p.t - natural;
      if (Math.abs(delta) > 0.3) rules.push(`${u.sel}{margin-top:${this._marginFor(u.el, delta, m.top, er, z).toFixed(2)}px !important}`);
      const cg = cols[u.si];
      if (p.c > 0 || widthFix.has(i)) {
        const dx = cg[p.c].x - cg[0].x, dw = cg[p.c].w - cg[0].w;
        if (u.el === u.top) rules.push(hRule(tops.get(u.top), dx, dw));
        else if (dx || dw) { const cs = getComputedStyle(u.el); rules.push(`${u.sel}{margin-left:${((parseFloat(cs.marginLeft) || 0) + dx).toFixed(2)}px !important;margin-right:${((parseFloat(cs.marginRight) || 0) - dx - dw).toFixed(2)}px !important}`); }
      }
      let extra = 0;
      for (const j of p.jumps || []) { extra += j.h; jumps.push(j); }
      prevPB = p.t + (m.bot - m.top) + extra; prevMB = m.bot;
    });
    // libellé des marqueurs de section (type de la section suivante)
    const LBL = { nextPage: 'page suivante', continuous: 'continu', evenPage: 'page paire', oddPage: 'page impaire' };
    units.forEach((u, i) => { if (M[i].kind === 'sect') rules.push(`${u.sel}::after{content:"Saut de section (${LBL[(secs[u.si + 1] || {}).type || 'nextPage'] || 'page suivante'})"}`); });
    // --- 4. Écritures ---
    for (let k = jumps.length - 1; k >= 0; k--) this._insertJump(jumps[k]);   // à rebours : offsets intacts
    this.pushStyle.textContent = hRules.concat(rules).join('\n');
    // séparateurs de colonnes
    for (const pg of pages) pg.seps = [];
    for (const r of regions) {
      if (!r.sep || r.cols.length < 2 || !r.units.length) continue;
      let y2 = r.top;
      for (const i of r.units) { const p = place[i]; y2 = Math.max(y2, p.t + (M[i].bot - M[i].top)); }
      const pg = pages[r.p], s = secs[r.si];
      for (let c = 1; c < r.cols.length; c++) {
        const x = s.ml + (r.cols[c - 1].x + r.cols[c - 1].w + r.cols[c].x) / 2;
        pg.seps.push({ x, y1: r.top - pg.y, y2: Math.min(y2, pg.y + pg.h - pg.mb) - pg.y });
      }
    }
    this.pages = pages;
    this._laidOut = true;
    const changedCount = pages.length !== this.pageCount;
    this.pageCount = pages.length;
    this.renderPages(false);
    if (changedCount) Array.from(this.pagesLayer.children).forEach((c, i) => this.updateFields(c, i));
    this.renderNotes();
    this.updateTocPages();
    this.layoutMs = performance.now() - t0;
    this.onLayout && this.onLayout();
  },

  /** Placement des unités : pages, colonnes, coupes à la ligne, solidarités */
  _place(units, M, secs, cols, W, er, z) {
    const pages = [], regions = [];
    const newPage = si => {
      const s = secs[si], prev = pages[pages.length - 1];
      pages.push({ y: prev ? prev.y + prev.h + GAP : 0, x: (W - s.w) / 2, w: s.w, h: s.h, mt: s.mt, mb: s.mb, ml: s.ml, mr: s.mr, mh: s.mh, mf: s.mf, si, seps: [] });
      return pages.length - 1;
    };
    const cTop = p => pages[p].y + pages[p].mt, cBot = p => pages[p].y + pages[p].h - pages[p].mb;
    const newRegion = (p, si, top) => { const r = { p, si, top, bot: cBot(p), cols: cols[si], sep: !!(secs[si].cols && secs[si].cols.sep), units: [] }; regions.push(r); return r; };
    const place = new Array(units.length);
    const keepNext = e => e.dataset.keepnext === '1' || (/^H[1-6]$/.test(e.tagName) && e.dataset.keepnext !== '0');
    const lineCache = new Map();
    const linesOf = i => { if (!lineCache.has(i)) lineCache.set(i, this._lines(units[i].el, er, z)); return lineCache.get(i); };

    let p = newPage(0), reg = newRegion(p, 0, cTop(p)), c = 0;
    let y = null;          // bas de la dernière unité de la colonne courante (null : haut de colonne)
    let prevBot = null;    // bas mesuré de l'unité précédente
    let force = null;      // 'page' | 'col' : saut imposé avant l'unité suivante
    let curSi = 0, guard = 0;
    const snaps = [];
    const goNextPage = si => { p = newPage(si); reg = newRegion(p, si, cTop(p)); c = 0; y = null; };
    const goNextCol = si => { if (c + 1 < reg.cols.length) { c++; y = null; } else goNextPage(si); };
    const balance = r => {
      // colonnes équilibrées en fin de section continue (comme Word)
      const U = r.units.filter(i => M[i].kind !== 'sect');
      if (r.cols.length < 2 || U.length < 2 || r.units.some(i => M[i].kind === 'cb')) return;
      const H = i => M[i].bot - M[i].top;
      const fits = lim => {
        let col = 0, yy = null, res = [];
        for (const i of r.units) {
          let t = yy === null ? r.top : yy + (M[i].top - prevOf(i));
          if (yy !== null && t + H(i) > r.top + lim + 0.5 && M[i].kind !== 'sect') { col++; t = r.top; }
          res.push([i, t, col]); yy = t + H(i);
        }
        return col < r.cols.length ? res : null;
      };
      const prevOf = i => (i > 0 ? M[i - 1].bot : M[i].top);
      let lo = Math.max(...U.map(H)), hi = r.bot - r.top;
      if (!fits(hi)) return;
      for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
      const res = fits(hi);
      let maxB = r.top;
      for (const [i, t, col] of res) { place[i] = { ...place[i], t, c: col }; maxB = Math.max(maxB, t + H(i)); }
      return maxB;
    };

    for (let i = 0; i < units.length; i++) {
      if (++guard > units.length * 6 + 100) break;   // sécurité
      const u = units[i], m = M[i], h = m.bot - m.top, e = u.el;
      snaps[i] = { p, c, y, prevBot, force, curSi, pages: pages.length, regs: regions.length, reg, regUnits: reg.units.length };
      // --- changement de section ---
      if (u.si !== curSi) {
        const s = secs[u.si], old = pages[p];
        const type = s.type || 'nextPage';
        const sameSize = Math.abs(s.w - old.w) < 1 && Math.abs(s.h - old.h) < 1;
        let endY = y === null ? reg.top : y;
        if (reg.cols.length > 1) { const b = balance(reg); if (b != null) endY = b; }
        if (type === 'continuous' && sameSize && force !== 'page') {
          const startY = (y === null && reg.units.length === 0) ? reg.top : endY + (m.top - prevBot);
          if (startY >= cBot(p) - 1) goNextPage(u.si);
          else { reg = newRegion(p, u.si, startY); c = 0; y = startY - (m.top - prevBot); if (reg.top <= cTop(p) + 0.5) y = null; }
        } else {
          goNextPage(u.si);
          const num = pages.length; // numéro (1-based) de la nouvelle page
          if ((type === 'evenPage' && num % 2 === 1) || (type === 'oddPage' && num % 2 === 0)) goNextPage(u.si);
        }
        force = null;
        curSi = u.si;
      }
      // --- sauts imposés ---
      if (force === 'page') { goNextPage(u.si); force = null; }
      else if (force === 'col') { goNextCol(u.si); force = null; }
      if (e.dataset && e.dataset.pbb === '1' && i > 0 && !(y === null && c === 0)) goNextPage(u.si);
      if (place[i] && place[i].moved && !(y === null && c === 0)) goNextPage(u.si);   // ramené par « paragraphes solidaires »

      const isBreak = m.kind === 'sect' || m.kind === 'pb' || m.kind === 'cb';
      const colTop = () => reg.top;
      let t = (i === 0) ? m.top : (y === null ? colTop() : y + (m.top - prevBot));
      if (i === 0 && y === null) t = Math.max(m.top, reg.top);
      let jumps = null;
      if (!isBreak) {
        let tries = 0;
        for (; ;) {
          if (++tries > 400) break;
          const bot = reg.bot, atTop = y === null;
          if (!atTop && t >= bot - 1) { goNextCol(u.si); t = colTop(); continue; }
          if (t + h <= bot + 1) break;           // tient dans la colonne
          // --- ne tient pas ---
          const single = reg.cols.length === 1;
          const keepL = e.dataset.keeplines === '1' && h <= (bot - colTop()) + 1;
          if (single && m.kind === 'blk' && !keepL) {
            const r = this._splitLines(linesOf(i), t - m.top, m, atTop, e.dataset.widow !== '0', () => { const before = pages.length; goNextPage(u.si); return { top: colTop(), bot: reg.bot, created: pages.length > before }; }, bot);
            if (r) { jumps = r; break; }
          } else if (single && m.kind === 'table') {
            const r = this._splitRows(e, er, z, t - m.top, atTop, () => { goNextPage(u.si); return { top: colTop(), bot: reg.bot }; }, bot);
            if (r) { jumps = r; break; }
          }
          if (atTop) break;                      // plus grand qu'une page : on le laisse dépasser
          // solidaire avec le suivant : on emmène les paragraphes « keepNext » précédents
          if (reg.cols.length === 1 && i > 0 && c === 0) {
            let j = i - 1;
            while (j >= 0 && place[j] && place[j].p === p && keepNext(units[j].el) && !['sect', 'pb', 'cb'].includes(M[j].kind) && units[j].si === u.si) j--;
            const s = j + 1;
            if (s < i && snaps[s] && !place[s].moved && place[s].t > cTop(p) + 2 && (M[i - 1].bot - M[s].top) + Math.min(h, 40) < (cBot(p) - cTop(p))) {
              // retour en arrière : la chaîne commence la page suivante
              const sn = snaps[s];
              pages.length = sn.pages; regions.length = sn.regs;
              ({ p, c, y, prevBot, force, curSi } = sn); reg = sn.reg; reg.units.length = sn.regUnits;
              for (let k = s; k < i; k++) place[k] = null;
              place[s] = { moved: true };
              i = s - 1;
              t = NaN;
              break;
            }
          }
          goNextCol(u.si); t = colTop();
        }
        if (Number.isNaN(t)) continue;
      }
      let extra = 0;
      if (jumps) for (const j of jumps) extra += j.h;
      place[i] = { t, c, p, jumps, moved: !!(place[i] && place[i].moved) };
      reg.units.push(i);
      y = t + h + extra; prevBot = m.bot;
      if (m.kind === 'pb') force = 'page';
      if (m.kind === 'cb') force = reg.cols.length > 1 ? 'col' : 'page';
    }
    // fin du document : saut final, section vide
    if (force === 'page') goNextPage(curSi);
    return { place, pages, regions };
  },

  /** Lignes d'un bloc (coordonnées mesurées) : [{top, bot, node, off, blk}] */
  _lines(el, er, z) {
    const Y = v => (v - er.top) / z;
    const frags = [];
    const BLK = /^(P|H[1-6]|LI|DIV|BLOCKQUOTE|PRE|TD|TH|UL|OL)$/;
    const blkOf = n => { let x = n.nodeType === 1 ? n : n.parentElement; while (x && x !== el && !BLK.test(x.tagName)) x = x.parentElement; return x || el; };
    const w = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => {
        if (n.nodeType === 3) return NodeFilter.FILTER_ACCEPT;
        if (n.tagName === 'TABLE') return NodeFilter.FILTER_REJECT;
        if (n.tagName === 'IMG' || n.tagName === 'BR' || (n.isContentEditable === false && n.getAttribute('contenteditable') === 'false') || n.classList.contains('pl-island')) return NodeFilter.FILTER_ACCEPT;
        return NodeFilter.FILTER_SKIP;
      }
    });
    const rg = document.createRange();
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 1) {
        if (n.tagName === 'IMG' && getComputedStyle(n).float !== 'none') continue;
        const rs = Array.from(n.getClientRects()).filter(r => r.height > 0);
        if (!rs.length) continue;
        rs.forEach((r, k) => frags.push({ top: Y(r.top), bot: Y(r.bottom), node: k ? null : n, off: -1, blk: blkOf(n) }));
        // éléments non éditables : pas de descente dans le contenu
        if (n.firstChild) { let k = n; while (k.lastChild) k = k.lastChild; w.currentNode = k; }
        continue;
      }
      if (!n.data.length) continue;
      rg.selectNodeContents(n);
      const rs = Array.from(rg.getClientRects()).filter(r => r.height > 0);
      if (!rs.length) continue;
      const blk = blkOf(n);
      let lastTop = -1e9, lastBot = -1e9;
      for (const r of rs) {
        const top = Y(r.top), bot = Y(r.bottom);
        if (frags.length && (top + bot) / 2 <= lastBot && top >= lastTop - 0.5) { lastBot = Math.max(lastBot, bot); continue; }
        // début de ligne dans ce nœud : recherche dichotomique du premier caractère
        let off = 0;
        if (lastTop > -1e9) {
          let lo = 0, hi = n.data.length - 1;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            rg.setStart(n, mid); rg.setEnd(n, mid + 1);
            const cr = Array.from(rg.getClientRects()).filter(q => q.height > 0);
            const ct = cr.length ? Y(cr[cr.length - 1].top) : lastTop;
            if (ct >= top - 1) hi = mid; else lo = mid + 1;
          }
          off = lo;
        }
        frags.push({ top, bot, node: n, off, blk });
        lastTop = top; lastBot = bot;
      }
    }
    // regroupement en lignes
    const lines = [];
    for (const f of frags) {
      const L = lines[lines.length - 1];
      if (L && L.blk === f.blk && (f.top + f.bot) / 2 <= L.bot + 0.5) { L.top = Math.min(L.top, f.top); L.bot = Math.max(L.bot, f.bot); continue; }
      lines.push({ top: f.top, bot: f.bot, node: f.node, off: f.off, blk: f.blk });
    }
    // limites des boîtes de ligne (interligne compris)
    const box = new Map();
    const contentBox = b => {
      if (!box.has(b)) { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); box.set(b, { top: Y(r.top) + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.paddingTop) || 0), bot: Y(r.bottom) - (parseFloat(cs.borderBottomWidth) || 0) - (parseFloat(cs.paddingBottom) || 0) }); }
      return box.get(b);
    };
    lines.forEach((L, k) => {
      const prev = lines[k - 1], next = lines[k + 1];
      L.boxTop = !prev || prev.blk !== L.blk ? Math.min(L.top, contentBox(L.blk).top) : (prev.bot + L.top) / 2;
      L.boxBot = !next ? Math.max(L.bot, Math.min(contentBox(L.blk).bot, L.bot + (L.bot - L.top))) : next.blk !== L.blk ? Math.max(L.bot, Math.min(contentBox(L.blk).bot, next.top)) : (L.bot + next.top) / 2;
    });
    for (let k = 1; k < lines.length; k++) if (lines[k].blk !== lines[k - 1].blk && lines[k].boxTop < lines[k - 1].boxBot) lines[k].boxTop = lines[k - 1].boxBot;
    return lines;
  },

  /** Coupe un paragraphe à la ligne : renvoie [{node, off, h}] ou null (à déplacer en entier) */
  _splitLines(lines, off0, m, atTop, widow, nextPage, bot) {
    const L = lines.length;
    if (L < 2) return null;
    const out = [];
    let off = off0, start = 0, b = bot;
    const minL = widow ? 2 : 1;
    for (let guard = 0; guard < 500; guard++) {
      if (m.bot + off <= b + 1) return out;
      // nombre de lignes qui tiennent
      let k = start;
      while (k < L && lines[k].boxBot + off <= b + 1) k++;
      let fit = k - start;
      const rest = L - k;
      const first = out.length === 0;
      if (fit >= L - start) return out;                         // seul le bas (marges internes) dépasse
      if (rest < minL) fit -= (minL - rest);                    // veuve
      while (fit > 0 && !lines[start + fit].node) fit--;       // ligne sans point de coupe sûr
      if (fit < (first && !atTop ? minL : 1)) {
        if (first && !atTop) return null;                       // orpheline : paragraphe entier à la page suivante
        fit = Math.max(1, k - start);                           // en tête de page : coupe forcée
        while (fit < L - start && !lines[start + fit].node) fit++;
        if (fit >= L - start) return out;
      }
      const ln = lines[start + fit];
      const np = nextPage();
      const h = np.top - (ln.boxTop + off);
      if (h < 0) return out.length ? out : null;
      out.push({ node: ln.node, off: ln.off, h, kind: 'line' });
      off += h; start += fit; b = np.bot;
    }
    return out;
  },

  /** Coupe un tableau entre deux lignes : [{row, h, cols}] ou null */
  _splitRows(T, er, z, off0, atTop, nextPage, bot) {
    const rows = Array.from(T.rows).filter(r => !r.hasAttribute('data-pl-artifact'));
    if (rows.length < 2) return null;
    const Y = v => (v - er.top) / z;
    const R = rows.map(r => { const b = r.getBoundingClientRect(); return { top: Y(b.top), bot: Y(b.bottom) }; });
    // lignes interdites : traversées par une fusion verticale, ou en-têtes
    const blocked = new Set();
    rows.forEach((r, k) => { for (const c of r.cells) for (let s = 1; s < (c.rowSpan || 1); s++) blocked.add(k + s); });
    let nHead = 0; while (nHead < rows.length && rows[nHead].dataset.header) nHead++;
    let nCols = 1; for (const r of rows) { let n = 0; for (const c of r.cells) n += c.colSpan || 1; nCols = Math.max(nCols, n); }
    const out = [];
    let off = off0, start = 0, b = bot;
    for (let guard = 0; guard < 500; guard++) {
      if (R[R.length - 1].bot + off <= b + 1) return out.length ? out : null;
      let k = start;
      while (k < R.length && R[k].bot + off <= b + 1) k++;
      while (k > start && (blocked.has(k) || k <= nHead - 1)) k--;
      if (k <= start || (out.length === 0 && k <= nHead)) {
        if (out.length === 0 && !atTop) return null;
        k = start + 1; while (k < R.length && blocked.has(k)) k++;
        if (k >= R.length) return out.length ? out : null;
      }
      const np = nextPage();
      const h = np.top - (R[k].top + off);
      if (h < 0) return out.length ? out : null;
      out.push({ row: rows[k], h, cols: nCols, kind: 'row' });
      off += h; start = k; b = np.bot;
    }
    return out;
  },

  /** Insère un artefact de saut (ligne de paragraphe ou rangée de tableau) */
  _insertJump(j) {
    if (j.kind === 'row') {
      const tr = document.createElement('tr');
      tr.className = 'pl-pgjump'; tr.setAttribute('data-pl-artifact', ''); tr.setAttribute('contenteditable', 'false');
      const td = document.createElement('td');
      td.colSpan = j.cols; td.style.cssText = `height:${j.h.toFixed(2)}px;padding:0;border:0;background:transparent`;
      tr.append(td);
      j.row.before(tr);
      return;
    }
    const sp = document.createElement('span');
    sp.className = 'pl-pgjump'; sp.setAttribute('contenteditable', 'false'); sp.setAttribute('data-pl-artifact', '');
    sp.style.height = j.h.toFixed(2) + 'px';
    let n = j.node;
    if (!n.isConnected) return;
    if (n.nodeType === 3 && j.off > 0) { if (j.off >= n.length) return; n = n.splitText(j.off); }
    n.parentNode.insertBefore(sp, n);
  },

  /** Marge haute à poser pour déplacer un bloc de delta (fusion des marges comprise) */
  _marginFor(e, delta, top, er, z) {
    const cs = getComputedStyle(e);
    const own = parseFloat(cs.marginTop) || 0;
    // marges adjacentes (sœur précédente, parents dont e est le premier enfant)
    let pos = 0, n = e, prevBottom = null;
    for (; ;) {
      let prev = n.previousElementSibling;
      while (prev && (prev.tagName === 'STYLE' || getComputedStyle(prev).display === 'none' || getComputedStyle(prev).position === 'absolute')) prev = prev.previousElementSibling;
      if (prev) { pos = Math.max(pos, parseFloat(getComputedStyle(prev).marginBottom) || 0); prevBottom = (prev.getBoundingClientRect().bottom - er.top) / z; break; }
      const par = n.parentElement;
      if (!par || par === this.editor) { const ecs = getComputedStyle(this.editor); prevBottom = parseFloat(ecs.paddingTop) || 0; break; }
      const pcs = getComputedStyle(par);
      if ((parseFloat(pcs.paddingTop) || 0) > 0 || (parseFloat(pcs.borderTopWidth) || 0) > 0 || pcs.display === 'flow-root' || pcs.overflow !== 'visible') { prevBottom = (par.getBoundingClientRect().top - er.top) / z + (parseFloat(pcs.borderTopWidth) || 0) + (parseFloat(pcs.paddingTop) || 0); break; }
      pos = Math.max(pos, parseFloat(pcs.marginTop) || 0);
      n = par;
    }
    const g0 = top - prevBottom;
    const g1 = g0 + delta;
    return g1 >= pos ? g1 : g1 - pos;
  },

  /** Page (0-based) d'une ordonnée de la feuille */
  pageOfY(y) {
    const pg = this.pages || this.defaultPages();
    let lo = 0, hi = pg.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (pg[mid].y - GAP / 2 <= y) lo = mid; else hi = mid - 1; }
    return lo;
  },
  yInSheet(node) {
    const r = (node.nodeType === 1 ? node : node.parentElement).getBoundingClientRect();
    const s = this.sheet.getBoundingClientRect();
    return (r.top - s.top) / this.zoom;
  },
};
