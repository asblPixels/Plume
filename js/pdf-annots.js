/* =====================================================================
   Plume PDF — annotations : modèle objet, dessin SVG, outils, sélection,
   panneau de propriétés, modification du texte existant, signatures.

   Chaque annotation est un objet JSON { id, type, page (id stable de la page), … }.
   Coordonnées en points PDF, origine haut-gauche de la page non tournée.
   Les annotations ne sont écrites dans le PDF qu'à l'enregistrement (js/pdf-export.js).
   Extension : PdfEd.registerAnnotType(type, définition) — voir docs/pdf-api.md.
   ===================================================================== */
'use strict';
(() => {
  const P = PdfEd, S = P.state, NS = 'http://www.w3.org/2000/svg';
  const { clamp, uid } = P.util;
  const PAD = 3, LH = 1.2, ASC = .95;          // mise en page du texte (identique à l'export)

  /** Élément SVG : svg('rect', {x:1}) */
  const svg = (tag, attrs = {}, kids = []) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) n.setAttribute(k, v);
    for (const c of [].concat(kids)) if (c != null) n.append(c);
    return n;
  };
  P.svg = svg;

  /* =====================================================================
     Ressources binaires (images, signatures) : conservées hors des instantanés d'historique
     ===================================================================== */
  const assets = new Map();
  P.assets = assets;
  P.addAsset = (bytes, mime, w, h) => {
    const id = uid(); const blob = new Blob([bytes], { type: mime });
    assets.set(id, { bytes, mime, w, h, url: URL.createObjectURL(blob) }); return id;
  };

  /* =====================================================================
     Polices proposées pour les textes ajoutés
     ===================================================================== */
  const FONTS = [
    ['Helvetica', 'Helvetica / Arial', 'Helvetica, Arial, "Liberation Sans", sans-serif'],
    ['Times', 'Times', '"Times New Roman", Times, "Liberation Serif", serif'],
    ['Courier', 'Courier', '"Courier New", Courier, "Liberation Mono", monospace'],
    ['Andika', 'Andika (lecture)', 'Andika, sans-serif'],
    ['Lexend', 'Lexend', 'Lexend, sans-serif'],
    ['Atkinson Hyperlegible', 'Atkinson Hyperlegible', '"Atkinson Hyperlegible", sans-serif'],
    ['Comic Neue', 'Comic Neue', '"Comic Neue", cursive'],
    ['Marelle', 'Marelle (cursive scolaire)', 'Marelle, cursive'],
    ['Borel', 'Borel (cursive)', 'Borel, cursive'],
    ['Playwrite FR Moderne', 'Playwrite FR Moderne', '"Playwrite FR Moderne", cursive'],
    ['Playwrite FR Trad', 'Playwrite FR Trad', '"Playwrite FR Trad", cursive']
  ];
  const fontCss = k => (FONTS.find(f => f[0] === k) || FONTS[0])[2];
  P.FONTS = FONTS; P.fontCss = fontCss;

  /** Mesure du texte à l'écran (canvas) : largeur pour une taille donnée */
  const mcv = document.createElement('canvas').getContext('2d');
  const measureScreen = (str, a, size) => {
    mcv.font = `${a.italic ? 'italic ' : ''}${a.bold ? '700 ' : '400'} 100px ${fontCss(a.font)}`;
    return mcv.measureText(str).width * (size || a.size) / 100;
  };
  /** Découpe en lignes : measure(texte) → largeur en points */
  function wrapText(text, maxW, measure) {
    const out = [];
    for (const para of String(text).split('\n')) {
      if (maxW <= 0) { out.push(para); continue; }
      const words = para.split(/(\s+)/); let line = '';
      for (const w of words) {
        if (!w) continue;
        if (measure(line + w) <= maxW || !line.trim()) {
          if (measure(w) > maxW && !line.trim()) {        // mot plus large que la boîte : coupe par caractères
            let cur = line;
            for (const ch of w) { if (measure(cur + ch) > maxW && cur) { out.push(cur); cur = ''; } cur += ch; }
            line = cur;
          } else line += w;
        } else { out.push(line.replace(/\s+$/, '')); line = w.replace(/^\s+/, ''); }
      }
      out.push(line.replace(/\s+$/, ''));
    }
    return out;
  }
  /** Mise en page d'un texte libre : { lines, h } ; measure(str) en points */
  P.textLayout = (a, measure) => {
    const lines = wrapText(a.text || '', a.w - 2 * PAD, s => measure(s, a));
    return { lines, h: lines.length * a.size * LH + 2 * PAD };
  };
  const layoutScreen = a => {
    const key = [a.text, a.font, a.size, a.bold, a.italic, a.w].join('|');
    if (a._lk !== key) { a._lay = P.textLayout(a, (s, x) => measureScreen(s, x)); a._lk = key; }
    return a._lay;
  };
  P.layoutConsts = { PAD, LH, ASC };

  /* =====================================================================
     Géométrie partagée (aperçu et export)
     ===================================================================== */
  const f2 = n => (Math.round(n * 100) / 100);
  const G = P.geom = {
    /** Trait à main levée lissé par milieux de segments (quadratiques) */
    penPath(pts) {
      if (!pts.length) return '';
      if (pts.length === 1) return `M${f2(pts[0][0])} ${f2(pts[0][1])}l.01 0`;
      if (pts.length === 2) return `M${f2(pts[0][0])} ${f2(pts[0][1])}L${f2(pts[1][0])} ${f2(pts[1][1])}`;
      let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`;
      for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += `Q${f2(pts[i][0])} ${f2(pts[i][1])} ${f2(mx)} ${f2(my)}`; }
      const l = pts[pts.length - 1]; return d + `L${f2(l[0])} ${f2(l[1])}`;
    },
    /** Courbe passant par les points (Catmull-Rom → Bézier) */
    curvePath(pts) {
      if (pts.length < 3) return G.polyPath(pts, false);
      let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        d += `C${f2(p1[0] + (p2[0] - p0[0]) / 6)} ${f2(p1[1] + (p2[1] - p0[1]) / 6)} ${f2(p2[0] - (p3[0] - p1[0]) / 6)} ${f2(p2[1] - (p3[1] - p1[1]) / 6)} ${f2(p2[0])} ${f2(p2[1])}`;
      }
      return d;
    },
    polyPath(pts, closed) { return pts.map((p, i) => (i ? 'L' : 'M') + f2(p[0]) + ' ' + f2(p[1])).join('') + (closed ? 'Z' : ''); },
    /** Nuage : arcs le long du rectangle (0,0,w,h) */
    cloudPath(w, h) {
      const r = clamp(Math.min(w, h) / 5, 5, 14), nx = Math.max(2, Math.round(w / (r * 1.7))), ny = Math.max(2, Math.round(h / (r * 1.7)));
      const sx = w / nx, sy = h / ny; let d = `M0 0`;
      const arc = (x, y, rr) => `A${f2(rr)} ${f2(rr)} 0 0 1 ${f2(x)} ${f2(y)}`;
      for (let i = 1; i <= nx; i++) d += arc(i * sx, 0, sx * .62);
      for (let i = 1; i <= ny; i++) d += arc(w, i * sy, sy * .62);
      for (let i = nx - 1; i >= 0; i--) d += arc(i * sx, h, sx * .62);
      for (let i = ny - 1; i >= 0; i--) d += arc(0, i * sy, sy * .62);
      return d + 'Z';
    },
    /** Pointe de flèche (triangle) à l'extrémité p1 d'un segment p0→p1 */
    head(p0, p1, lw) {
      const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), L = Math.max(9, lw * 4.5), W = L * .45;
      const bx = p1[0] - Math.cos(ang) * L, by = p1[1] - Math.sin(ang) * L;
      return [[p1[0], p1[1]], [bx + Math.sin(ang) * W, by - Math.cos(ang) * W], [bx - Math.sin(ang) * W, by + Math.cos(ang) * W]];
    },
    squiggle(x0, x1, y, amp) { let d = `M${f2(x0)} ${f2(y)}`, up = true, step = amp * 1.2; for (let x = x0 + step; x < x1 + step; x += step) { d += `L${f2(Math.min(x, x1))} ${f2(y + (up ? -amp : amp))}`; up = !up; } return d; },
    dash(a) { const lw = a.lw || 1; return a.dash === 'dash' ? [lw * 3.5, lw * 2.5] : a.dash === 'dot' ? [.01, lw * 2.2] : null; },
    /** Ramer–Douglas–Peucker */
    simplify(pts, eps) {
      if (pts.length < 3 || eps <= 0) return pts;
      const dist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; if (!l) return Math.hypot(p[0] - a[0], p[1] - a[1]); const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
      const rec = (i, j, keep) => { let m = 0, k = -1; for (let n = i + 1; n < j; n++) { const d = dist(pts[n], pts[i], pts[j]); if (d > m) { m = d; k = n; } } if (m > eps) { keep[k] = 1; rec(i, k, keep); rec(k, j, keep); } };
      const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; rec(0, pts.length - 1, keep);
      return pts.filter((_, i) => keep[i]);
    },
    /** Mise en page d'un tampon : tailles de police ajustées à la boîte. measure(str, size, bold) */
    stamp(a, measure) {
      const lab = a.label || '', hasDate = !!a.date;
      let fs = Math.min(a.h * (hasDate ? .42 : .56), 200);
      const avail = a.w - Math.max(12, a.h * .35);
      const w1 = measure(lab, fs, true); if (w1 > avail) fs *= avail / w1;
      let dfs = hasDate ? Math.min(fs * .5, a.h * .2) : 0;
      if (hasDate) { const w2 = measure(a.date, dfs, false); if (w2 > avail) dfs *= avail / w2; }
      return { fs, dfs };
    }
  };

  /* =====================================================================
     Types d'annotations : dessin SVG, boîte englobante, propriétés
     ===================================================================== */
  const T = P.annotTypes = {};
  /** registerAnnotType(type, { kind:'box'|'pts'|'rects', label, draw(a,ctx)→SVG, bbox(a), props:[…], defaults:{…}, export(a, ctx) }) */
  P.registerAnnotType = (type, def) => { T[type] = { kind: 'box', props: [], defaults: {}, ...def }; };

  const COLORS = ['#000000', '#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#FFFFFF'];
  const PF = {
    color: (key = 'color', label = 'Couleur') => ({ key, label, type: 'color' }),
    optColor: (key, label) => ({ key, label, type: 'color', nullable: true }),
    lw: (min = .5, max = 24) => ({ key: 'lw', label: 'Épaisseur', type: 'range', min, max, step: .5, unit: ' pt' }),
    opacity: (min = .1) => ({ key: 'opacity', label: 'Opacité', type: 'range', min, max: 1, step: .05, pct: true }),
    dash: () => ({ key: 'dash', label: 'Trait', type: 'select', options: [['', 'Continu'], ['dash', 'Tirets'], ['dot', 'Pointillés']] })
  };
  const textProps = [
    { key: 'text', label: 'Texte', type: 'textarea' },
    { key: 'font', label: 'Police', type: 'select', options: FONTS.map(f => [f[0], f[1]]) },
    { key: 'size', label: 'Taille', type: 'number', min: 4, max: 200, step: 1, unit: ' pt' },
    { key: 'style', label: 'Style', type: 'toggles', items: [['bold', 'bold', 'Gras'], ['italic', 'italic', 'Italique']] },
    { key: 'align', label: 'Alignement', type: 'seg', options: [['left', 'align-left', 'Gauche'], ['center', 'align-center', 'Centré'], ['right', 'align-right', 'Droite']] },
    PF.color('color', 'Couleur'), PF.optColor('bg', 'Fond'), PF.optColor('border', 'Cadre'), PF.opacity()
  ];
  const strokeProps = [PF.color('stroke', 'Contour'), PF.lw(0, 24), PF.dash(), PF.optColor('fill', 'Remplissage'), PF.opacity()];

  /** Nœud « zone cliquable » : trait épais invisible (formes creuses) ou surface (formes pleines) */
  const hitF = (attrs, tag = 'rect') => svg(tag, { ...attrs, class: 'hit-f' });
  const hitS = (attrs, tag = 'path') => svg(tag, { ...attrs, class: 'hit-s' });
  const strokeAttrs = a => ({ stroke: a.stroke, 'stroke-width': a.lw, 'stroke-dasharray': (G.dash(a) || []).join(' ') || null, 'stroke-linecap': a.dash === 'dot' ? 'round' : null, 'stroke-linejoin': 'round' });

  const def = (type, o) => { T[type] = { kind: 'box', props: [], defaults: {}, ...o }; };

  def('text', {
    label: 'Texte', defaults: { font: 'Helvetica', size: 14, bold: false, italic: false, color: '#000000', align: 'left', bg: null, border: null, opacity: 1, w: 220 },
    props: textProps, handles: 'x',
    draw(a) {
      const L = layoutScreen(a); a.h = L.h; const g = svg('g');
      if (a.bg) g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, fill: a.bg }));
      if (a.border) g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, fill: 'none', stroke: a.border, 'stroke-width': 1 }));
      g.append(hitF({ x: a.x, y: a.y, width: a.w, height: a.h }));
      if (!a._editing) {
        const ax = a.align === 'center' ? a.x + a.w / 2 : a.align === 'right' ? a.x + a.w - PAD : a.x + PAD;
        L.lines.forEach((ln, i) => { const t = svg('text', { x: ax, y: a.y + PAD + i * a.size * LH + ASC * a.size, 'text-anchor': a.align === 'center' ? 'middle' : a.align === 'right' ? 'end' : 'start', 'font-size': a.size, fill: a.color, 'font-weight': a.bold ? 700 : 400, 'font-style': a.italic ? 'italic' : 'normal', style: `font-family:${fontCss(a.font)};white-space:pre` }); t.textContent = ln || ' '; t.setAttribute('xml:space', 'preserve'); g.append(t); });
      }
      return g;
    }
  });

  def('textedit', {
    label: 'Texte modifié', defaults: { opacity: 1 },
    handles: 'none',
    draw(a) {
      const g = svg('g');
      g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, fill: a.bg || '#ffffff' }));
      g.append(hitF({ x: a.x, y: a.y, width: Math.max(a.w, 8), height: a.h }));
      if (!a._editing) String(a.text).split('\n').forEach((ln, i) => { const t = svg('text', { x: a.x + a.bxo, y: a.y + a.bo + i * a.size * LH, 'font-size': a.size, fill: a.color, 'font-weight': a.bold ? 700 : 400, 'font-style': a.italic ? 'italic' : 'normal', style: `font-family:${fontCss(a.font)};white-space:pre` }); t.textContent = ln || ' '; t.setAttribute('xml:space', 'preserve'); g.append(t); });
      return g;
    }
  });
  // bg + couleur pour textedit
  T.textedit.props = [{ key: 'text', label: 'Texte', type: 'textarea' }, textProps[1], textProps[2], textProps[3], PF.color('color', 'Couleur du texte'), PF.optColor('bg', 'Fond de masquage')];

  const markDef = (type, label, color, op, drawLine) => def(type, {
    kind: 'rects', label, defaults: { color, opacity: op }, props: [PF.color('color', 'Couleur'), PF.opacity()],
    bbox(a) { return unionRects(a.rects); },
    draw(a) {
      const g = svg('g');
      for (const r of a.rects) {
        g.append(hitF({ x: r.x, y: r.y, width: r.w, height: r.h }));
        g.append(drawLine(a, r));
      }
      return g;
    }
  });
  markDef('hilite', 'Surlignage', '#FFEB3B', .45, (a, r) => svg('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: a.color, 'pointer-events': 'none' }));
  markDef('underline', 'Soulignement', '#1E88E5', 1, (a, r) => svg('line', { x1: r.x, x2: r.x + r.w, y1: r.y + r.h * .9, y2: r.y + r.h * .9, stroke: a.color, 'stroke-width': Math.max(.8, r.h * .07), 'pointer-events': 'none' }));
  markDef('strike', 'Barré', '#E53935', 1, (a, r) => svg('line', { x1: r.x, x2: r.x + r.w, y1: r.y + r.h * .55, y2: r.y + r.h * .55, stroke: a.color, 'stroke-width': Math.max(.8, r.h * .07), 'pointer-events': 'none' }));
  markDef('squiggly', 'Ondulé', '#43A047', 1, (a, r) => svg('path', { d: G.squiggle(r.x, r.x + r.w, r.y + r.h * .9, Math.max(.8, r.h * .06)), fill: 'none', stroke: a.color, 'stroke-width': Math.max(.7, r.h * .06), 'pointer-events': 'none' }));

  const penDef = (type, label, defaults) => def(type, {
    kind: 'pts', label, defaults, props: [PF.color('color', 'Couleur'), PF.lw(.5, 40), PF.opacity(), { key: 'smooth', label: 'Lissage', type: 'range', min: 0, max: 10, step: 1 }],
    draw(a) {
      const g = svg('g'), d = G.penPath(a.pts);
      g.append(hitS({ d, fill: 'none' }));
      g.append(svg('path', { d, fill: 'none', stroke: a.color, 'stroke-width': a.lw, 'stroke-linecap': a.type === 'marker' ? 'butt' : 'round', 'stroke-linejoin': 'round'  , 'pointer-events': 'none' }));
      return g;
    }
  });
  penDef('pen', 'Dessin', { color: '#E53935', lw: 2.5, opacity: 1, smooth: 3 });
  penDef('marker', 'Marqueur', { color: '#FFEB3B', lw: 14, opacity: .45, smooth: 3 });

  def('rect', {
    label: 'Rectangle', defaults: { stroke: '#E53935', lw: 2, fill: null, dash: '', opacity: 1 }, props: strokeProps,
    draw(a) { const g = svg('g'); const at = { x: a.x, y: a.y, width: a.w, height: a.h }; g.append(a.fill ? hitF(at) : hitS(at, 'rect')); g.append(svg('rect', { ...at, fill: a.fill || 'none', ...(a.lw > 0 ? strokeAttrs(a) : {}), 'pointer-events': 'none' })); return g; }
  });
  def('ellipse', {
    label: 'Ellipse', defaults: { stroke: '#E53935', lw: 2, fill: null, dash: '', opacity: 1 }, props: strokeProps,
    draw(a) { const g = svg('g'); const at = { cx: a.x + a.w / 2, cy: a.y + a.h / 2, rx: a.w / 2, ry: a.h / 2 }; g.append(a.fill ? hitF(at, 'ellipse') : hitS(at, 'ellipse')); g.append(svg('ellipse', { ...at, fill: a.fill || 'none', ...(a.lw > 0 ? strokeAttrs(a) : {}), 'pointer-events': 'none' })); return g; }
  });
  def('cloud', {
    label: 'Nuage', defaults: { stroke: '#E53935', lw: 2, fill: null, dash: '', opacity: 1 }, props: strokeProps,
    draw(a) { const g = svg('g', { transform: `translate(${a.x} ${a.y})` }); const d = G.cloudPath(a.w, a.h); g.append(a.fill ? hitF({ x: 0, y: 0, width: a.w, height: a.h }) : hitS({ d, fill: 'none' })); g.append(svg('path', { d, fill: a.fill || 'none', ...strokeAttrs(a), 'pointer-events': 'none' })); return g; }
  });
  const lineDef = (type, label, head) => def(type, {
    kind: 'pts', label, defaults: { stroke: '#E53935', lw: 2, dash: '', opacity: 1, head }, handlesMode: 'ends',
    props: [PF.color('stroke', 'Couleur'), PF.lw(.5, 24), PF.dash(), { key: 'head', label: 'Extrémités', type: 'select', options: [['none', 'Aucune'], ['end', 'Flèche à la fin'], ['both', 'Flèche aux deux bouts']] }, PF.opacity()],
    draw(a) {
      const [p0, p1] = a.pts, g = svg('g');
      g.append(hitS({ d: G.polyPath(a.pts, false), fill: 'none' }));
      g.append(svg('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], ...strokeAttrs(a), 'pointer-events': 'none' }));
      const hd = pts => svg('polygon', { points: pts.map(p => p.join(',')).join(' '), fill: a.stroke, 'pointer-events': 'none' });
      if (a.head === 'end' || a.head === 'both') g.append(hd(G.head(p0, p1, a.lw)));
      if (a.head === 'both') g.append(hd(G.head(p1, p0, a.lw)));
      return g;
    }
  });
  lineDef('line', 'Ligne', 'none'); lineDef('arrow', 'Flèche', 'end');
  def('polygon', {
    kind: 'pts', label: 'Polygone', handlesMode: 'verts', defaults: { stroke: '#E53935', lw: 2, fill: null, dash: '', opacity: 1, closed: true },
    props: [...strokeProps, { key: 'closed', label: 'Fermé', type: 'check' }],
    draw(a) { const g = svg('g'), d = G.polyPath(a.pts, a.closed); g.append(a.fill && a.closed ? hitF({ d }, 'path') : hitS({ d, fill: 'none' })); g.append(svg('path', { d, fill: a.closed && a.fill ? a.fill : 'none', ...strokeAttrs(a), 'pointer-events': 'none' })); return g; }
  });
  def('curve', {
    kind: 'pts', label: 'Courbe', handlesMode: 'verts', defaults: { stroke: '#E53935', lw: 2, dash: '', opacity: 1 },
    props: [PF.color('stroke', 'Couleur'), PF.lw(.5, 24), PF.dash(), PF.opacity()],
    draw(a) { const g = svg('g'), d = G.curvePath(a.pts); g.append(hitS({ d, fill: 'none' })); g.append(svg('path', { d, fill: 'none', ...strokeAttrs(a), 'pointer-events': 'none' })); return g; }
  });

  def('image', {
    label: 'Image', defaults: { opacity: 1 }, props: [PF.opacity(), { key: 'sigcolor', label: '', type: 'none' }], keepRatio: true,
    draw(a) { const as = assets.get(a.asset), g = svg('g'); g.append(hitF({ x: a.x, y: a.y, width: a.w, height: a.h })); if (as) g.append(svg('image', { href: as.url, x: a.x, y: a.y, width: a.w, height: a.h, preserveAspectRatio: 'none', 'pointer-events': 'none' })); return g; }
  });
  def('note', {
    label: 'Note', defaults: { color: '#FFD54F', text: '', opacity: 1 }, handles: 'none', fixed: true,
    props: [{ key: 'text', label: 'Commentaire', type: 'textarea' }, PF.color('color', 'Couleur'), { key: 'author', label: 'Auteur', type: 'text' }],
    draw(a) {
      const g = svg('g'), x = a.x, y = a.y;
      g.append(hitF({ x, y, width: 20, height: 20 }));
      g.append(svg('path', { d: `M${x} ${y}h20v13l-7 7h-13z`, fill: a.color, stroke: '#7a5b00', 'stroke-width': .9, 'pointer-events': 'none' }));
      g.append(svg('path', { d: `M${x + 13} ${y + 20}v-7h7`, fill: 'none', stroke: '#7a5b00', 'stroke-width': .8, 'pointer-events': 'none' }));
      g.append(svg('path', { d: `M${x + 4} ${y + 5}h12M${x + 4} ${y + 9}h12M${x + 4} ${y + 13}h6`, stroke: '#7a5b00', 'stroke-width': .9, fill: 'none', 'pointer-events': 'none' }));
      const tt = svg('title'); tt.textContent = (a.author ? a.author + ' : ' : '') + (a.text || 'Note vide'); g.append(tt);
      return g;
    }
  });
  const measureStamp = (s, fs, bold) => { mcv.font = `${bold ? '700' : '400'} 100px Helvetica, Arial, "Liberation Sans", sans-serif`; return mcv.measureText(s).width * fs / 100; };
  def('stamp', {
    label: 'Tampon', defaults: { color: '#C62828', label: 'CONFIDENTIEL', date: '', opacity: 1 },
    props: [{ key: 'label', label: 'Texte', type: 'text' }, PF.color('color', 'Couleur'), { key: 'stampDate', label: 'Date et heure', type: 'check' }, PF.opacity()],
    draw(a) {
      const g = svg('g'), r = Math.min(a.h * .18, 8), L = G.stamp(a, measureStamp);
      g.append(hitF({ x: a.x, y: a.y, width: a.w, height: a.h }));
      g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, rx: r, fill: 'none', stroke: a.color, 'stroke-width': Math.max(1.4, a.h * .045), 'pointer-events': 'none' }));
      g.append(svg('rect', { x: a.x + a.h * .08, y: a.y + a.h * .08, width: a.w - a.h * .16, height: a.h - a.h * .16, rx: Math.max(0, r - 2), fill: 'none', stroke: a.color, 'stroke-width': Math.max(.5, a.h * .015), 'pointer-events': 'none' }));
      const ty = a.date ? a.y + a.h * .5 : a.y + a.h / 2 + L.fs * .35;
      const t = svg('text', { x: a.x + a.w / 2, y: ty, 'text-anchor': 'middle', 'font-size': L.fs, 'font-weight': 700, fill: a.color, 'pointer-events': 'none', style: 'font-family:Helvetica,Arial,"Liberation Sans",sans-serif' }); t.textContent = a.label; g.append(t);
      if (a.date) { const d = svg('text', { x: a.x + a.w / 2, y: a.y + a.h * .5 + L.dfs * 1.5 + L.fs * .12, 'text-anchor': 'middle', 'font-size': L.dfs, fill: a.color, 'pointer-events': 'none', style: 'font-family:Helvetica,Arial,"Liberation Sans",sans-serif' }); d.textContent = a.date; g.append(d); }
      return g;
    }
  });
  const markPaths = { check: w => `M${w * .12} ${w * .55}L${w * .4} ${w * .85}L${w * .9} ${w * .15}`, cross: w => `M${w * .12} ${w * .12}L${w * .88} ${w * .88}M${w * .88} ${w * .12}L${w * .12} ${w * .88}` };
  P.markPath = (kind, w, h) => kind === 'check' ? markPaths.check(w) : kind === 'cross' ? markPaths.cross(w) : '';
  def('mark', {
    label: 'Marque', defaults: { kind: 'check', color: '#000000', lw: 2.2, opacity: 1 }, keepRatio: true,
    props: [{ key: 'kind', label: 'Marque', type: 'select', options: [['check', 'Coche ✓'], ['cross', 'Croix ✗'], ['circle', 'Rond ○'], ['dot', 'Rond plein ●']] }, PF.color('color', 'Couleur'), PF.lw(.5, 8), PF.opacity()],
    draw(a) {
      const g = svg('g', { transform: `translate(${a.x} ${a.y})` }), w = a.w, h = a.h;
      g.append(hitF({ x: 0, y: 0, width: w, height: h }));
      const at = { 'pointer-events': 'none', stroke: a.color, 'stroke-width': a.lw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' };
      if (a.kind === 'circle') g.append(svg('ellipse', { cx: w / 2, cy: h / 2, rx: w / 2 - a.lw / 2, ry: h / 2 - a.lw / 2, ...at }));
      else if (a.kind === 'dot') g.append(svg('ellipse', { cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2, ...at, fill: a.color, stroke: 'none' }));
      else g.append(svg('path', { d: a.kind === 'cross' ? `M${w * .12} ${h * .12}L${w * .88} ${h * .88}M${w * .88} ${h * .12}L${w * .12} ${h * .88}` : `M${w * .12} ${h * .55}L${w * .4} ${h * .85}L${w * .9} ${h * .15}`, ...at }));
      return g;
    }
  });
  def('link', {
    label: 'Lien', defaults: { url: '', target: null, opacity: 1 }, props: [{ key: 'url', label: 'Adresse (URL)', type: 'text' }, { key: 'target', label: 'Ou page n°', type: 'pagenum' }],
    draw(a) { const g = svg('g'); g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, fill: 'rgba(30,99,181,.10)', stroke: '#1E63B5', 'stroke-width': .8, 'stroke-dasharray': '3 2' })); g.append(hitF({ x: a.x, y: a.y, width: a.w, height: a.h })); const tt = svg('title'); tt.textContent = a.url ? 'Lien : ' + a.url : 'Lien vers la page ' + (pageNumOf(a.target) || '?'); g.append(tt); return g; }
  });
  def('redact', {
    label: 'Masquage', defaults: { color: '#000000', opacity: 1 }, props: [PF.color('color', 'Couleur du masquage')],
    draw(a) {
      const g = svg('g');
      g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, fill: a.color, 'fill-opacity': .55, stroke: '#B71C1C', 'stroke-width': 1.2, 'stroke-dasharray': '4 2' }));
      g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, fill: 'url(#pe-hatch)', 'pointer-events': 'none' }));
      g.append(hitF({ x: a.x, y: a.y, width: a.w, height: a.h }));
      return g;
    }
  });
  def('whiteout', {
    label: 'Cache blanc', defaults: { fill: '#FFFFFF', opacity: 1 }, props: [PF.color('fill', 'Couleur du cache')],
    draw(a) { const g = svg('g'); g.append(svg('rect', { x: a.x, y: a.y, width: a.w, height: a.h, fill: a.fill, 'pointer-events': 'none' })); g.append(hitF({ x: a.x, y: a.y, width: a.w, height: a.h })); return g; }
  });

  const pageNumOf = id => { const p = S.pages.find(x => x.id === id); return p ? p.index + 1 : null; };

  /* =====================================================================
     Magasin d'annotations
     ===================================================================== */
  let list = [];
  const defaults = {};                   // dernières valeurs utilisées par type
  const getDef = type => ({ ...(T[type] ? T[type].defaults : {}), ...(defaults[type] || {}) });
  P.defaults = defaults;
  const pageById = id => S.pages.find(p => p.id === id);
  const get = id => list.find(a => a.id === id);
  const strip = (k, v) => (k[0] === '_' ? undefined : v);
  const A = P.annots = {
    raw: () => list, json: () => JSON.stringify(list, strip), get,
    all: () => list.slice(),
    forPage: i => { const p = S.pages[i]; return p ? list.filter(a => a.page === p.id) : []; },
    replace(l) { list = l; S.pages.forEach(drawPage); P.emit('annots', list); },
    keepPages(ids) { list = list.filter(a => ids.has(a.page)); },
    /** Crée une annotation : add({type:'rect', page:index|id, x, y, w, h…}, {select, commit:'Libellé'}) */
    add(a, o = {}) {
      if (typeof a.page === 'number') a.page = S.pages[a.page].id;
      a = { id: uid(), opacity: 1, rot: 0, ...getDef(a.type), ...a };
      list.push(a); fixup(a); const p = pageById(a.page); if (p) { redrawAnnot(a); drawUi(p); }
      if (o.select) P.select([a.id], true);
      if (o.commit) P.history.commit(o.commit); P.emit('annots', list); return a;
    },
    update(ids, patch, o = {}) {
      ids = [].concat(ids); const pages = new Set();
      for (const id of ids) { const a = get(id); if (!a) continue; Object.assign(a, typeof patch === 'function' ? patch(a) : patch); fixup(a); pages.add(a.page); redrawAnnot(a); }
      pages.forEach(id => { const p = pageById(id); if (p) drawUi(p); });
      if (o.commit) P.history.commit(o.commit, { coalesce: o.coalesce }); P.emit('annots', list);
    },
    remove(ids, o = {}) {
      ids = new Set([].concat(ids)); const pages = new Set(list.filter(a => ids.has(a.id)).map(a => a.page));
      list = list.filter(a => !ids.has(a.id)); S.selection = S.selection.filter(i => !ids.has(i));
      pages.forEach(id => { const p = pageById(id); if (p) { drawPage(p); } });
      if (o.commit) P.history.commit(o.commit); P.emit('selection', S.selection); P.emit('annots', list); refreshPanel();
    },
    order(ids, how) {
      ids = new Set([].concat(ids)); const sel = list.filter(a => ids.has(a.id)), rest = list.filter(a => !ids.has(a.id));
      if (how === 'front') list = [...rest, ...sel]; else if (how === 'back') list = [...sel, ...rest];
      else if (how === 'up' || how === 'down') { const l = list.slice(); const idx = l.map((a, i) => ids.has(a.id) ? i : -1).filter(i => i >= 0); if (how === 'up') idx.reverse(); for (const i of idx) { const j = i + (how === 'up' ? 1 : -1); if (j >= 0 && j < l.length && !ids.has(l[j].id)) { [l[i], l[j]] = [l[j], l[i]]; } } list = l; }
      S.pages.forEach(drawPage); P.history.commit('Changer l’ordre'); P.emit('annots', list);
    }
  };
  /** Recalcule les dimensions dérivées */
  function fixup(a) { const t = T[a.type]; if (!t) return; if (a.type === 'text') { a.h = layoutScreen(a).h; } if (t.kind === 'rects') { /* rien */ } }
  function unionRects(rs) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of rs) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
  const bboxOf = a => {
    const t = T[a.type]; if (!t) return { x: a.x || 0, y: a.y || 0, w: a.w || 0, h: a.h || 0 };
    if (t.bbox) return t.bbox(a);
    if (t.kind === 'pts') { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of a.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
    if (t.kind === 'rects') return unionRects(a.rects);
    return { x: a.x, y: a.y, w: a.w, h: a.h };
  };
  P.bboxOf = bboxOf;
  function moveAnnot(a, dx, dy) {
    const t = T[a.type];
    if (t.kind === 'pts') a.pts = a.pts.map(([x, y]) => [x + dx, y + dy]);
    else if (t.kind === 'rects') a.rects = a.rects.map(r => ({ ...r, x: r.x + dx, y: r.y + dy }));
    else { a.x += dx; a.y += dy; }
  }
  const pageOf = a => pageById(a.page);

  /* ---------- Dessin des annotations d'une page ---------- */
  function drawPage(p) {
    if (!p.layers) return;
    const ann = p.layers.ann; ann.textContent = '';
    ann.append(svg('defs', {}, [svg('pattern', { id: 'pe-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, [svg('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#B71C1C', 'stroke-width': 1.4, 'stroke-opacity': .6 })])]));
    for (const a of list) if (a.page === p.id) ann.append(annotNode(a));
    drawUi(p);
  }
  function annotNode(a) {
    const t = T[a.type], g = svg('g', { class: 'pe-a' + (S.selection.includes(a.id) ? ' sel' : ''), 'data-aid': a.id, 'data-t': a.type });
    if (!t) return g;
    try { g.append(t.draw(a)); } catch (e) { console.error('annotation', a.type, e); }
    const o = a.opacity == null ? 1 : a.opacity; if (o < 1 && a.type !== 'hilite' && a.type !== 'marker') g.setAttribute('opacity', o);
    else if (a.type === 'hilite' || a.type === 'marker') g.setAttribute('opacity', o);
    if (a.rot && t.kind === 'box') { const b = bboxOf(a); g.setAttribute('transform', `rotate(${a.rot} ${b.x + b.w / 2} ${b.y + b.h / 2})`); }
    return g;
  }
  function redrawAnnot(a) {
    const p = pageOf(a); if (!p || !p.layers) return;
    const old = p.layers.ann.querySelector(`[data-aid="${a.id}"]`), n = annotNode(a);
    if (old) old.replaceWith(n); else p.layers.ann.append(n);
  }
  P.on('pageactive', drawPage);

  /* =====================================================================
     Sélection et poignées
     ===================================================================== */
  P.select = (ids, silent) => {
    ids = [].concat(ids || []).filter(id => get(id));
    const prev = S.selection; S.selection = ids;
    new Set([...prev, ...ids]).forEach(id => { const a = get(id); if (a) { const p = pageOf(a); if (p) { const n = p.layers && p.layers.ann.querySelector(`[data-aid="${id}"]`); if (n) n.classList.toggle('sel', ids.includes(id)); } } });
    S.pages.forEach(drawUi);
    if (!silent) { P.emit('selection', ids); refreshPanel(); } else refreshPanel();
  };
  P.clearSelection = () => P.select([]);
  P.clearSelectionUi = () => { };

  const HANDLES = [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['e', 1, .5], ['se', 1, 1], ['s', .5, 1], ['sw', 0, 1], ['w', 0, .5]];
  function drawUi(p) {
    if (!p.layers) return;
    const ui = p.layers.ui; $$('.pe-sel,.pe-h', ui).forEach(n => n.remove());
    const single = S.selection.length === 1;
    for (const id of S.selection) {
      const a = get(id); if (!a || a.page !== p.id || a._editing) continue;
      const t = T[a.type], b = bboxOf(a);
      const fr = el('div', { class: 'pe-sel', style: { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', transform: a.rot && t.kind === 'box' ? `rotate(${a.rot}deg)` : null } });
      ui.append(fr);
      if (!single) continue;
      const mk = (cls, h, left, top, parent = fr) => { const d = el('div', { class: 'pe-h ' + cls, 'data-h': h, style: { left, top } }); parent.append(d); return d; };
      if (t.kind === 'box' && t.handles !== 'none') {
        const textOnly = t.handles === 'x';
        for (const [h, fx, fy] of HANDLES) { if (textOnly && fy !== .5) continue; mk('sq ' + h, h, fx * 100 + '%', fy * 100 + '%'); }
        mk('rot', 'rot', '50%', 'calc(-26px * var(--pe-inv))');
      } else if (t.kind === 'pts') {
        if (t.handlesMode === 'ends' || t.handlesMode === 'verts') {
          a.pts.forEach((pt, i) => { const d = el('div', { class: 'pe-h pt', 'data-h': 'v' + i, style: { left: pt[0] + 'px', top: pt[1] + 'px' } }); ui.append(d); });
        } else {
          for (const [h, fx, fy] of HANDLES) mk('sq ' + h, h, fx * 100 + '%', fy * 100 + '%');
          mk('rot', 'rot', '50%', 'calc(-26px * var(--pe-inv))');
        }
      }
    }
  }
  P.on('selection', () => { });

  /* =====================================================================
     Interaction : pointeur
     ===================================================================== */
  let drag = null, pinching = false;
  const isTyping = e => e.target.closest && e.target.closest('input,textarea,select,[contenteditable]');
  P.on('pinch', () => { pinching = true; cancelDrag(); setTimeout(() => pinching = false, 700); });
  function cancelDrag() { if (drag) { const t = drag.tool; try { t.onCancel && t.onCancel(drag.ctx); } catch { } if (drag.draftPage) setDraft(drag.draftPage, null); drag = null; } }
  function setDraft(p, node) {
    if (!p.layers) return;
    $$('.pe-draft', p.layers.ann).forEach(n => n.remove());
    if (node) { node.classList.add('pe-draft'); p.layers.ann.append(node); }
  }
  /** Aperçu temporaire pendant un geste d'outil : un nœud SVG (ou une annotation) sur la page p */
  P.setDraft = (p, nodeOrAnnot) => { if (typeof p === 'number') p = S.pages[p]; if (nodeOrAnnot && !(nodeOrAnnot instanceof Node)) { const a = { id: 'draft', opacity: 1, rot: 0, ...getDef(nodeOrAnnot.type), ...nodeOrAnnot }; fixup(a); nodeOrAnnot = annotNode(a); } setDraft(p, nodeOrAnnot); };
  P.getDefaults = getDef;

  function ctxOf(e, p) { return { p, pt: P.clientToPage(p, e.clientX, e.clientY), e, ed: P, state: {} }; }
  function onDown(e) {
    if (!S.open || S.busy || pinching) return;
    if (e.button > 0 && e.pointerType === 'mouse') return;
    if (e.target.closest('.pe-edit')) return;
    const pe = e.target.closest('.pe-page'); if (!pe) return;
    endEdit(true);
    const p = S.pages[+pe.dataset.i], t = P.tools.get(S.tool); if (!p || !t || !p.layers) return;
    const c = ctxOf(e, p);
    const r = t.onPointerDown && t.onPointerDown(e, c);
    if (r === false) { drag = null; return; }
    drag = { tool: t, p, ctx: c, id: e.pointerId };
    if (t.draw || r === 'capture') { e.preventDefault(); try { pe.setPointerCapture(e.pointerId); } catch { } }
    if (r === 'capture') { try { pe.setPointerCapture(e.pointerId); } catch { } }
  }
  function onMove(e) {
    if (!S.open) return;
    if (drag) {
      if (e.pointerId !== drag.id) return;
      drag.ctx.e = e; drag.ctx.pt = P.clientToPage(drag.p, e.clientX, e.clientY);
      drag.tool.onPointerMove && drag.tool.onPointerMove(e, drag.ctx);
    } else {
      const t = P.tools.get(S.tool); if (!t || !t.hover) return;
      const p = P.pageAt(e.clientX, e.clientY); if (!p || !p.layers) return;
      t.onPointerMove(e, { ...ctxOf(e, p), hover: true });
    }
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; d.ctx.e = e; d.ctx.pt = P.clientToPage(d.p, e.clientX, e.clientY);
    try { d.p.el.releasePointerCapture(e.pointerId); } catch { }
    d.tool.onPointerUp && d.tool.onPointerUp(e, d.ctx);
  }
  function onDbl(e) {
    if (!S.open || e.target.closest('.pe-edit')) return;
    const pe = e.target.closest('.pe-page'); if (!pe) return;
    const p = S.pages[+pe.dataset.i], t = P.tools.get(S.tool), c = ctxOf(e, p);
    if (t && t.onDblClick && t.onDblClick(e, c) === true) return;
    if (S.tool === 'select' || S.tool === 'edittext') {
      const g = e.target.closest('[data-aid]');
      if (g) { const a = get(g.dataset.aid); if (a && (a.type === 'text' || a.type === 'textedit')) { startTextEdit(a); return; } if (a && a.type === 'note') { P.showPanel('props'); return; } }
      // le texte peut se trouver sous une annotation de marquage : on cherche l'élément de texte sous le pointeur
      const sp = e.target.closest('.pe-text span') || document.elementsFromPoint(e.clientX, e.clientY).find(n => n.matches && n.matches('.pe-text span'));
      if (sp) { e.preventDefault(); getSelection().removeAllRanges(); editExisting(p, +sp.dataset.k); }
    }
  }
  function setupPointer() {
    const host = $('.pe-pages');
    host.addEventListener('pointerdown', onDown);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerup', onUp);
    host.addEventListener('pointercancel', onUp);
    host.addEventListener('dblclick', onDbl);
    host.addEventListener('contextmenu', onContext);
    document.addEventListener('selectionchange', onSelChange);
    host.addEventListener('pointerup', () => setTimeout(markupFromSelectionIfTool, 10));
  }
  P.on('open', () => { if (!setupPointer.done) { setupPointer.done = true; setupPointer(); } });

  /* ---------- Outil Sélection ---------- */
  const rad = d => d * Math.PI / 180;
  function selTool() {
    return {
      id: 'select', label: 'Sélection', icon: 'pe-cursor', tab: 'home', group: 'Outils', cursor: 'default', kbd: 'V', order: 0,
      onPointerDown(e, c) {
        const h = e.target.closest('[data-h]');
        const st = c.state;
        if (h && S.selection.length === 1) {
          const a = get(S.selection[0]); st.mode = h.dataset.h === 'rot' ? 'rotate' : h.dataset.h[0] === 'v' && /^v\d+$/.test(h.dataset.h) ? 'vertex' : 'resize';
          st.h = h.dataset.h; st.a = a; st.orig = JSON.parse(JSON.stringify(a)); st.moved = false; return 'capture';
        }
        const g = e.target.closest('[data-aid]');
        if (g) {
          const id = g.dataset.aid;
          if (e.shiftKey) { P.select(S.selection.includes(id) ? S.selection.filter(x => x !== id) : [...S.selection, id]); if (!S.selection.includes(id)) return false; }
          else if (!S.selection.includes(id)) P.select([id]);
          st.mode = 'move'; st.start = c.pt; st.origs = S.selection.map(i => JSON.parse(JSON.stringify(get(i)))); st.moved = false;
          // les poignées de la sélection peuvent changer la page courante : on suit la page de l'annotation
          return 'capture';
        }
        // fond de page : sur du texte → sélection de texte native ; sinon rectangle de sélection
        P.clearSelection();
        if (e.target.closest('.pe-text span') || S.tool !== 'select') return false;
        st.mode = 'marquee'; st.start = c.pt; st.box = svg('rect', { class: 'pe-marquee', x: c.pt.x, y: c.pt.y, width: 0, height: 0 });
        P.setDraft(c.p, st.box); return 'capture';
      },
      onPointerMove(e, c) {
        const st = c.state, pt = c.pt;
        if (st.mode === 'move') {
          let dx = pt.x - st.start.x, dy = pt.y - st.start.y;
          if (!st.moved && Math.hypot(dx, dy) * P.scale() < 3) return;
          st.moved = true;
          if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
          for (const o of st.origs) { const a = get(o.id); Object.assign(a, JSON.parse(JSON.stringify(o))); moveAnnot(a, dx, dy); redrawAnnot(a); }
          S.pages.forEach(drawUi);
        } else if (st.mode === 'resize') { st.moved = true; resizeTo(st, pt, e); }
        else if (st.mode === 'rotate') { st.moved = true; rotateTo(st, pt, e); }
        else if (st.mode === 'vertex') { st.moved = true; const i = +st.h.slice(1); const a = st.a; a.pts[i] = [pt.x, pt.y]; if (e.shiftKey && a.pts.length === 2) { const o = a.pts[1 - i], dx = pt.x - o[0], dy = pt.y - o[1], ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, l = Math.hypot(dx, dy); a.pts[i] = [o[0] + Math.cos(ang) * l, o[1] + Math.sin(ang) * l]; } redrawAnnot(a); drawUi(c.p); }
        else if (st.mode === 'marquee') { const x = Math.min(st.start.x, pt.x), y = Math.min(st.start.y, pt.y); st.box.setAttribute('x', x); st.box.setAttribute('y', y); st.box.setAttribute('width', Math.abs(pt.x - st.start.x)); st.box.setAttribute('height', Math.abs(pt.y - st.start.y)); }
      },
      onPointerUp(e, c) {
        const st = c.state;
        if (st.mode === 'marquee') {
          P.setDraft(c.p, null);
          const x0 = Math.min(st.start.x, c.pt.x), y0 = Math.min(st.start.y, c.pt.y), x1 = Math.max(st.start.x, c.pt.x), y1 = Math.max(st.start.y, c.pt.y);
          if (x1 - x0 > 2 || y1 - y0 > 2) P.select(list.filter(a => a.page === c.p.id && (b => b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0)(bboxOf(a))).map(a => a.id));
        } else if (st.moved) P.history.commit(st.mode === 'move' ? 'Déplacer' : st.mode === 'rotate' ? 'Pivoter' : 'Redimensionner');
        P.emit('annots', list); refreshPanel();
      },
      onCancel(c) { }
    };
  }
  /** Redimensionnement par poignée (repère local de l'annotation, rotation prise en compte) */
  function resizeTo(st, pt, e) {
    const a = st.a, o = st.orig, t = T[a.type];
    const [, sx, sy] = HANDLES.find(h => h[0] === st.h);
    const dx_ = sx === 0 ? -1 : sx === 1 ? 1 : 0, dy_ = sy === 0 ? -1 : sy === 1 ? 1 : 0, ex = st.h.includes('e') ? 1 : st.h.includes('w') ? -1 : 0, ey = st.h.includes('s') ? 1 : st.h.includes('n') ? -1 : 0;
    void dx_; void dy_;
    const ob = t.kind === 'pts' ? bboxOf(o) : { x: o.x, y: o.y, w: o.w, h: o.h };
    const r = t.kind === 'pts' ? 0 : rad(o.rot || 0), cos = Math.cos(r), sin = Math.sin(r);
    const cx = ob.x + ob.w / 2, cy = ob.y + ob.h / 2, dx = pt.x - cx, dy = pt.y - cy;
    const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
    let L = -ob.w / 2, R = ob.w / 2, Tp = -ob.h / 2, B = ob.h / 2, min = 6;
    if (ex > 0) R = Math.max(lx, L + min); if (ex < 0) L = Math.min(lx, R - min);
    if (ey > 0) B = Math.max(ly, Tp + min); if (ey < 0) Tp = Math.min(ly, B - min);
    const ratio = ob.w / (ob.h || 1);
    if (ex && ey && (t.keepRatio ? !e.altKey : e.shiftKey)) {
      let nw = R - L, nh = B - Tp; if (nw / ratio > nh) nh = nw / ratio; else nw = nh * ratio;
      if (ex > 0) R = L + nw; else L = R - nw; if (ey > 0) B = Tp + nh; else Tp = B - nh;
    }
    const nw = R - L, nh = B - Tp, lcx = (L + R) / 2, lcy = (Tp + B) / 2;
    const ncx = cx + lcx * cos - lcy * sin, ncy = cy + lcx * sin + lcy * cos;
    const nb = { x: ncx - nw / 2, y: ncy - nh / 2, w: nw, h: nh };
    if (t.kind === 'pts') {
      a.pts = o.pts.map(([x, y]) => [nb.x + (x - ob.x) * nb.w / (ob.w || 1), nb.y + (y - ob.y) * nb.h / (ob.h || 1)]);
    } else { a.x = nb.x; a.y = nb.y; a.w = nb.w; if (a.type !== 'text') a.h = nb.h; }
    fixup(a); redrawAnnot(a); drawUi(pageOf(a));
  }
  function rotateTo(st, pt, e) {
    const a = st.a, o = st.orig, t = T[a.type], b = bboxOf(o), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    let ang = Math.atan2(pt.y - cy, pt.x - cx) * 180 / Math.PI + 90;
    if (e.shiftKey) ang = Math.round(ang / 15) * 15;
    if (t.kind === 'box') a.rot = ((ang % 360) + 360) % 360;
    else { const d = rad(ang - (st.base == null ? (st.base = ang) : st.base)), cs = Math.cos(d), sn = Math.sin(d); a.pts = o.pts.map(([x, y]) => [cx + (x - cx) * cs - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * cs]); }
    redrawAnnot(a); drawUi(pageOf(a));
  }

  /* ---------- Menu contextuel ---------- */
  function onContext(e) {
    const g = e.target.closest('[data-aid]'); if (!g) return;
    e.preventDefault(); const id = g.dataset.aid; if (!S.selection.includes(id)) P.select([id]);
    const a = { label: 'x', menu: () => [
      { label: 'Copier', icon: 'copy', run: copySel }, { label: 'Dupliquer', icon: 'pe-copy2', run: duplicateSel }, '-',
      { label: 'Premier plan', icon: 'pe-front', run: () => A.order(S.selection, 'front') }, { label: 'Arrière-plan', icon: 'pe-back', run: () => A.order(S.selection, 'back') }, '-',
      { label: 'Supprimer', icon: 'trash-2', run: deleteSel }] };
    const fake = el('span', { style: { position: 'fixed', left: e.clientX / uiZoom() + 'px', top: e.clientY / uiZoom() + 'px', width: 0, height: 0 } }); document.body.append(fake);
    P.openMenu(fake, a); setTimeout(() => fake.remove(), 50);
  }

  /* =====================================================================
     Édition de texte en place (texte libre, texte modifié)
     ===================================================================== */
  let editing = null;
  function startTextEdit(a, o = {}) {
    const p = pageOf(a); if (!p || !p.layers) return;
    endEdit(true);
    a._editing = true; redrawAnnot(a); drawUi(p);
    const isEd = a.type === 'textedit', asc = ASC * a.size;
    const ta = el('textarea', { class: 'pe-edit', spellcheck: 'false', rows: 1, 'aria-label': 'Texte' });
    const st = ta.style;
    st.left = (isEd ? a.x + a.bxo : a.x) + 'px'; st.top = (isEd ? a.y + a.bo - asc : a.y) + 'px';
    st.width = Math.max(isEd ? a.w + 12 : a.w, 30) + 'px';
    st.fontSize = a.size + 'px'; st.fontFamily = fontCss(a.font); st.color = a.color; st.fontWeight = a.bold ? 700 : 400; st.fontStyle = a.italic ? 'italic' : 'normal';
    st.textAlign = a.align || 'left'; st.padding = isEd ? '0' : PAD + 'px'; st.lineHeight = String(LH);
    st.background = isEd ? 'transparent' : a.bg || 'rgba(255,255,255,.85)';
    if (a.rot && !isEd) st.transform = `rotate(${a.rot}deg)`;
    ta.value = a.text || '';
    const grow = () => { st.height = '0'; st.height = ta.scrollHeight + 'px'; if (isEd) { const m = Math.max(...ta.value.split('\n').map(l => measureScreen(l, a))); st.width = Math.max(a.w + 12, m + 14) + 'px'; } };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); endEdit(true); }
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (isEd && !e.shiftKey))) { e.preventDefault(); endEdit(true); }
    });
    ta.addEventListener('blur', () => setTimeout(() => { if (editing && editing.ta === ta) endEdit(true); }, 60));
    p.layers.ui.append(ta);
    editing = { a, ta, p, isNew: !!o.isNew, orig: a.text };
    grow(); ta.focus(); if (!o.isNew) ta.select();
    if (isEd) P.hint('<b>Modification du texte du PDF.</b> Le texte d’origine est <b>recouvert puis remplacé</b> : il reste présent dans le fichier sous le nouveau texte. Pour le supprimer pour de bon, utilisez <b>Masquer</b> (onglet Annoter). Entrée valide, Maj+Entrée = nouvelle ligne.', 'warn');
  }
  function endEdit(commit) {
    if (!editing) return; const { a, ta, p, isNew, orig } = editing; editing = null;
    const val = ta.value; ta.remove(); delete a._editing;
    const changed = val !== orig;
    if (a.type === 'textedit') P.hint(null);
    if ((!val.trim() && a.type === 'text') || (a.type === 'textedit' && val === a.orig)) { A.remove(a.id, { commit: isNew ? null : 'Supprimer' }); if (isNew) { S.dirty = S.dirty; } P.updateChrome(); return; }
    a.text = val; fixup(a); redrawAnnot(a); drawUi(p);
    if (a.type === 'textedit') { const w = Math.max(...val.split('\n').map(l => measureScreen(l, a))); a._w = w; }
    if (isNew || changed) P.history.commit(isNew ? (a.type === 'textedit' ? 'Modifier le texte' : 'Ajouter du texte') : 'Modifier le texte');
    P.select([a.id], true); P.emit('annots', list); refreshPanel();
    if (isNew && a.type === 'text' && S.tool === 'text') P.setTool('select');
  }
  P.startTextEdit = startTextEdit; P.endEdit = endEdit;

  /* ---------- Modification du texte existant du PDF ---------- */
  function lineOf(items, k) {
    const it = items[k], tol = Math.max(1, it.h * .35);
    const same = items.filter(o => o.str && Math.abs(o.base - it.base) < tol && Math.abs(o.h - it.h) < it.h * .5 && !(Math.abs(o.a) > .01)).sort((a, b) => a.x - b.x);
    // chaîne contiguë autour de l'élément cliqué
    let i = same.indexOf(it); if (i < 0) return [it];
    let lo = i, hi = i;
    while (lo > 0 && same[lo].x - (same[lo - 1].x + same[lo - 1].w) < it.h * 1.6) lo--;
    while (hi < same.length - 1 && same[hi + 1].x - (same[hi].x + same[hi].w) < it.h * 1.6) hi++;
    return same.slice(lo, hi + 1);
  }
  function detectFont(p, it) {
    let name = '', bold = false, italic = false, serif = false, mono = false;
    try { const f = p.pdf.commonObjs.has(it.fontName) ? p.pdf.commonObjs.get(it.fontName) : null; if (f) { name = String(f.name || f.loadedName || ''); bold = !!(f.bold || f.black); italic = !!f.italic; mono = !!f.isMonospace; serif = !!f.isSerifFont; } } catch { /* police non chargée */ }
    const fam = (p.styles && p.styles[it.fontName] && p.styles[it.fontName].fontFamily) || '';
    const n = name.replace(/^[A-Z]{6}\+/, '');
    if (/bold|black|heavy|demi|semibold/i.test(n)) bold = true;
    if (/italic|oblique|ital\b/i.test(n)) italic = true;
    let font = 'Helvetica';
    const known = FONTS.slice(3).find(f => n.replace(/[\s-]/g, '').toLowerCase().includes(f[0].replace(/\s/g, '').toLowerCase()));
    if (known) font = known[0];
    else if (mono || /courier|mono|consolas|lucidaconsole|menlo/i.test(n) || /monospace/.test(fam)) font = 'Courier';
    else if (serif || /times|serif|georgia|garamond|palatino|cambria|minion|book|roman|century/i.test(n) && !/sans/i.test(n) || (/serif/.test(fam) && !/sans-serif/.test(fam))) font = 'Times';
    return { font, bold, italic, name: n };
  }
  async function sampleColors(p, box) {
    const k = 2, cv = await P.renderPageToCanvas(p.index, k, { unrotated: true }), ctx = cv.getContext('2d');
    const x0 = Math.max(0, Math.floor(box.x * k)), y0 = Math.max(0, Math.floor(box.y * k)), x1 = Math.min(cv.width, Math.ceil((box.x + box.w) * k)), y1 = Math.min(cv.height, Math.ceil((box.y + box.h) * k));
    const m = 3, rx0 = Math.max(0, x0 - m), ry0 = Math.max(0, y0 - m), rx1 = Math.min(cv.width, x1 + m), ry1 = Math.min(cv.height, y1 + m);
    const img = ctx.getImageData(rx0, ry0, rx1 - rx0, ry1 - ry0), W = img.width, H = img.height, d = img.data;
    const ring = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const gx = rx0 + x, gy = ry0 + y; if (gx >= x0 && gx < x1 && gy >= y0 && gy < y1) continue; const i = (y * W + x) * 4; ring.push([d[i], d[i + 1], d[i + 2]]); }
    const med = c => { const v = ring.map(p => p[c]).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 255; };
    const bg = [med(0), med(1), med(2)];
    let best = 0, tc = [0, 0, 0], acc = [];
    for (let y = y0 - ry0; y < y1 - ry0; y++) for (let x = x0 - rx0; x < x1 - rx0; x++) {
      const i = (y * W + x) * 4, dist = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
      acc.push([dist, d[i], d[i + 1], d[i + 2]]); if (dist > best) best = dist;
    }
    const sel = acc.filter(v => v[0] > best * .85 && v[0] > 60);
    if (sel.length) tc = [0, 1, 2].map(c => Math.round(sel.reduce((s, v) => s + v[c + 1], 0) / sel.length));
    const hx = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
    return { bg: hx(bg), color: best < 60 ? '#000000' : hx(tc) };
  }
  async function editExisting(p, k) {
    const items = await P.getTextItems(p.index), it = items[k]; if (!it) return;
    const line = lineOf(items, k); if (!line.length) return;
    // texte de la ligne : un espace est ajouté entre deux éléments séparés
    let text = '';
    line.forEach((o, i) => { if (i) { const prev = line[i - 1], gap = o.x - (prev.x + prev.w); if (gap > o.h * .12 && !/\s$/.test(text) && !/^\s/.test(o.str)) text += ' '; } text += o.str; });
    const x0 = Math.min(...line.map(o => o.x)), x1 = Math.max(...line.map(o => o.x + o.w)), base = line[0].base, h = Math.max(...line.map(o => o.h));
    const box = { x: x0 - 1.2, y: base - h * .92, w: x1 - x0 + 2.4, h: h * 1.18 };
    const f = detectFont(p, it);
    const cols = await sampleColors(p, box);
    const exist = list.find(a => a.type === 'textedit' && a.page === p.id && Math.abs(a.x - box.x) < 1 && Math.abs(a.y - box.y) < 1);
    if (exist) { P.select([exist.id]); startTextEdit(exist); return; }
    const a = A.add({ type: 'textedit', page: p.index, ...box, bxo: x0 - box.x, bo: base - box.y, text, orig: text, font: f.font, size: Math.round(h * 10) / 10, bold: f.bold, italic: f.italic, color: cols.color, bg: cols.bg, srcFont: f.name });
    P.select([a.id], true); startTextEdit(a, { isNew: true });
  }
  P.editExisting = editExisting;

  /* =====================================================================
     Marquage de texte : surligner / souligner / barrer / ondulé
     ===================================================================== */
  function selectionRects() {
    const sel = getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0), out = new Map(); let txt = '';
    for (const p of S.pages) {
      if (!p.layers || !p.items) continue;
      const rs = [];
      for (const sp of p.layers.text.querySelectorAll('span')) {
        if (!range.intersectsNode(sp)) continue;
        const it = p.items[+sp.dataset.k]; if (!it || !it.str) continue;
        const tn = sp.firstChild; let a0 = 0, b0 = it.str.length;
        if (tn === range.startContainer) a0 = range.startOffset; if (tn === range.endContainer) b0 = range.endOffset;
        if (b0 <= a0) continue;
        rs.push(P.itemRect(it, a0, b0)); txt += it.str.slice(a0, b0) + ' ';
      }
      if (rs.length) out.set(p, mergeLines(rs));
    }
    return out.size ? { pages: out, text: txt.trim() } : null;
  }
  function mergeLines(rs) {
    rs.sort((a, b) => Math.abs(a.y - b.y) < Math.min(a.h, b.h) * .5 ? a.x - b.x : a.y - b.y); const out = [];
    for (const r of rs) { const l = out[out.length - 1]; if (l && Math.abs(l.y - r.y) < Math.min(l.h, r.h) * .5 && r.x - (l.x + l.w) < r.h * .6) { const x1 = Math.max(l.x + l.w, r.x + r.w), y0 = Math.min(l.y, r.y), y1 = Math.max(l.y + l.h, r.y + r.h); l.w = x1 - l.x; l.y = y0; l.h = y1 - y0; } else out.push({ ...r }); }
    return out;
  }
  /** Applique un marquage sur le texte actuellement sélectionné. Renvoie false s'il n'y a pas de sélection. */
  P.markupSelection = (type) => {
    const s = selectionRects(); if (!s) return false;
    const ids = [];
    for (const [p, rects] of s.pages) ids.push(A.add({ type, page: p.index, rects, text: s.text }).id);
    P.history.commit({ hilite: 'Surligner', underline: 'Souligner', strike: 'Barrer', squiggly: 'Souligner (ondulé)' }[type]);
    getSelection().removeAllRanges(); P.select(ids, false); return true;
  };
  function markupFromSelectionIfTool() { const t = P.tools.get(S.tool); if (t && t.markup && getSelection().toString().trim()) P.markupSelection(t.markup); }
  function onSelChange() { }

  /* =====================================================================
     Presse-papiers interne, copie, suppression, alignement
     ===================================================================== */
  let clip = null;
  const clone = a => { const c = JSON.parse(JSON.stringify(a, strip)); c.id = uid(); return c; };
  function copySel() { if (!S.selection.length) return; clip = S.selection.map(i => get(i)).filter(Boolean).map(a => JSON.parse(JSON.stringify(a, strip))); P.toast(S.selection.length > 1 ? S.selection.length + ' éléments copiés' : 'Élément copié'); }
  function pasteClip(dx = 12, dy = 12) {
    if (!clip) return; const pg = S.pages[S.cur]; const ids = [];
    const first = clip[0], onSame = first.page === pg.id;
    for (const c of clip) { const a = clone(c); a.page = pg.id; if (onSame) moveAnnot(a, dx, dy); list.push(a); ids.push(a.id); fixup(a); }
    drawPage(pg); P.history.commit('Coller'); P.select(ids); clip = clip.map(c => { const k = JSON.parse(JSON.stringify(c)); if (onSame) moveAnnot(k, dx, dy); return k; });
  }
  function duplicateSel() { if (!S.selection.length) return; const src = S.selection.map(get).filter(Boolean), ids = []; for (const s of src) { const a = clone(s); moveAnnot(a, 12, 12); list.push(a); ids.push(a.id); fixup(a); } S.pages.forEach(drawPage); P.history.commit('Dupliquer'); P.select(ids); }
  function deleteSel() { if (S.selection.length) A.remove(S.selection, { commit: 'Supprimer' }); }
  P.clipboardHas = () => !!clip;
  P.copy = copySel; P.paste = pasteClip; P.duplicate = duplicateSel; P.deleteSelection = deleteSel;
  function align(how) {
    const sel = S.selection.map(get).filter(Boolean); if (!sel.length) return;
    const pg = pageOf(sel[0]), bs = sel.map(bboxOf);
    const ref = sel.length > 1 ? unionRects(bs) : { x: 0, y: 0, w: pg.w, h: pg.h };
    sel.forEach((a, i) => { const b = bs[i]; let dx = 0, dy = 0;
      if (how === 'l') dx = ref.x - b.x; else if (how === 'c') dx = ref.x + ref.w / 2 - (b.x + b.w / 2); else if (how === 'r') dx = ref.x + ref.w - (b.x + b.w);
      else if (how === 't') dy = ref.y - b.y; else if (how === 'm') dy = ref.y + ref.h / 2 - (b.y + b.h / 2); else if (how === 'b') dy = ref.y + ref.h - (b.y + b.h);
      moveAnnot(a, dx, dy); redrawAnnot(a); });
    S.pages.forEach(drawUi); P.history.commit('Aligner');
  }
  P.align = align;

  /* ---------- Clavier ---------- */
  window.addEventListener('keydown', e => {
    if (!S.open || S.busy || document.querySelector('.dlg-back') || isTyping(e)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (mod && k === 'c' && S.selection.length) { eat(); copySel(); return; }
    if (mod && k === 'x' && S.selection.length) { eat(); copySel(); deleteSel(); return; }
    if (mod && k === 'v' && clip && !getSelection().toString()) { eat(); pasteClip(); return; }
    if (mod && k === 'd') { eat(); duplicateSel(); return; }
    if (mod && k === 'a') { eat(); P.select(A.forPage(S.cur).map(a => a.id)); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.selection.length) { eat(); deleteSel(); return; }
    if (e.key.startsWith('Arrow') && S.selection.length) {
      eat(); const st = e.shiftKey ? 10 : 1; const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
      for (const id of S.selection) { const a = get(id); if (a) { moveAnnot(a, dx, dy); redrawAnnot(a); } }
      S.pages.forEach(drawUi); P.history.commit('Déplacer', { coalesce: 'nudge' }); return;
    }
    if (e.key === 'Enter' && S.selection.length === 1) { const a = get(S.selection[0]); if (a && (a.type === 'text' || a.type === 'textedit')) { eat(); startTextEdit(a); return; } }
    if (e.key === 'Escape') { if (S.tool !== 'select') { P.setTool('select'); } else if (S.selection.length) P.clearSelection(); else if (getSelection().toString()) getSelection().removeAllRanges(); return; }
    if (!mod && !e.altKey && !e.shiftKey && k === 'v') P.setTool('select');
  }, true);

  /* =====================================================================
     Panneau de propriétés
     ===================================================================== */
  function refreshPanel() { if (S.side === 'props') P.refreshPanel(); }
  function swatches(cur, nullable, set) {
    const box = el('div', { class: 'pe-sw' });
    if (nullable) box.append(el('button', { class: 'pe-swb none' + (!cur ? ' on' : ''), title: 'Aucun', onclick: () => set(null) }, ['∅']));
    for (const c of COLORS) box.append(el('button', { class: 'pe-swb' + (cur && cur.toLowerCase() === c.toLowerCase() ? ' on' : ''), style: { background: c }, title: c, onclick: () => set(c) }));
    const inp = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(cur || '') ? cur : '#000000', title: 'Autre couleur', oninput: e => set(e.target.value, true), onchange: e => set(e.target.value) });
    box.append(inp); return box;
  }
  function field(def, vals, apply) {
    const v = vals[def.key], row = el('div', { class: 'pe-f' });
    if (def.label) row.append(el('label', {}, [def.label]));
    const set = (val, live) => apply(def.key, val, live);
    switch (def.type) {
      case 'color': row.append(swatches(v, def.nullable, set)); break;
      case 'range': {
        const out = el('span', { class: 'pe-rv' }, [def.pct ? Math.round((v == null ? 1 : v) * 100) + ' %' : (v == null ? '' : v) + (def.unit || '')]);
        const inp = el('input', { type: 'range', min: def.min, max: def.max, step: def.step, value: v == null ? def.max : v, oninput: e => { const n = +e.target.value; out.textContent = def.pct ? Math.round(n * 100) + ' %' : n + (def.unit || ''); set(n, true); }, onchange: e => set(+e.target.value) });
        row.append(el('div', { class: 'pe-rg' }, [inp, out])); break;
      }
      case 'number': row.append(el('input', { type: 'number', min: def.min, max: def.max, step: def.step, value: v == null ? '' : v, onchange: e => set(clamp(+e.target.value || def.min, def.min, def.max)) })); break;
      case 'select': { const s = el('select', { onchange: e => set(e.target.value) }, def.options.map(([k, l]) => el('option', { value: k, selected: String(v == null ? '' : v) === String(k) }, [l]))); row.append(s); break; }
      case 'text': row.append(el('input', { type: 'text', value: v || '', onchange: e => set(e.target.value) })); break;
      case 'textarea': row.append(el('textarea', { rows: 3, onchange: e => set(e.target.value), oninput: e => set(e.target.value, true) }, [v || ''])); break;
      case 'check': row.append(el('input', { type: 'checkbox', checked: !!v, onchange: e => set(e.target.checked) })); break;
      case 'toggles': row.append(el('div', { class: 'pe-tg' }, def.items.map(([k, ic, lab]) => el('button', { class: vals[k] ? 'on' : '', title: lab, onmousedown: e => e.preventDefault(), onclick: () => apply(k, !vals[k]) }, [icon(ic)])))); break;
      case 'seg': row.append(el('div', { class: 'pe-tg' }, def.options.map(([k, ic, lab]) => el('button', { class: v === k ? 'on' : '', title: lab, onclick: () => set(k) }, [icon(ic)])))); break;
      case 'pagenum': row.append(el('input', { type: 'number', min: 1, max: S.pages.length, value: pageNumOf(v) || '', onchange: e => { const n = clamp(+e.target.value || 0, 0, S.pages.length); set(n ? S.pages[n - 1].id : null); } })); break;
      case 'none': return el('span');
      default: row.append(el('span', {}, [String(v == null ? '' : v)]));
    }
    return row;
  }
  function renderProps(box) {
    box.textContent = '';
    const sel = S.selection.map(get).filter(Boolean);
    if (sel.length) {
      const types = [...new Set(sel.map(a => a.type))];
      box.append(el('div', { class: 'pe-ph' }, [sel.length > 1 ? `${sel.length} éléments` : (T[sel[0].type] || {}).label || sel[0].type]));
      const defs = types.length === 1 ? (T[types[0]].props || []) : [PF.opacity()];
      const vals = sel.length === 1 ? sel[0] : { ...sel[0] };
      const apply = (key, val, live) => {
        let patch = { [key]: val };
        if (key === 'stampDate') patch = { date: val ? fmtStamp() : '' };
        if (key === 'closed' || key === 'smooth') { /* simple */ }
        if (key === 'target' && val) patch.url = '';
        if (key === 'url' && val) patch.target = null;
        A.update(S.selection, patch, { commit: live ? null : 'Modifier', coalesce: 'prop:' + key });
        if (live) { S.dirty = true; P.updateChrome(); }
        defaults[types[0]] = { ...(defaults[types[0]] || {}), ...(['text', 'asset', 'label', 'date', 'url', 'target', 'kind'].includes(key) && types[0] !== 'mark' ? {} : { [key]: val }) };
        if (!live && ['kind', 'closed', 'stampDate', 'target', 'url', 'font'].includes(key)) refreshPanel();
      };
      const vv = { ...vals }; if (sel.length === 1 && sel[0].type === 'stamp') vv.stampDate = !!sel[0].date;
      for (const d of defs) box.append(field(d, vv, apply));
      box.append(actionsBlock());
      return;
    }
    const t = P.tools.get(S.tool);
    const tt = t && (t.annotType || t.id);
    if (t && (t.props || (T[tt] && T[tt].props.length)) && S.tool !== 'select') {
      box.append(el('div', { class: 'pe-ph' }, [t.label]), el('div', { class: 'pe-hintp' }, ['Réglages appliqués aux prochains éléments.']));
      const dd = T[tt] ? getDef(tt) : (P.toolValues[t.id] = P.toolValues[t.id] || {});
      const apply = (key, val) => { if (T[tt]) defaults[tt] = { ...(defaults[tt] || {}), [key]: val }; else dd[key] = val; if (t.onProp) t.onProp(key, val); };
      for (const d of (t.props || T[tt].props)) { if (d.key === 'text' || d.key === 'label' && tt !== 'stamp') continue; box.append(field(d, T[tt] ? { ...dd, style: null } : dd, apply)); }
      return;
    }
    const pg = S.pages[S.cur];
    box.append(el('div', { class: 'pe-ph' }, ['Propriétés']), el('div', { class: 'pe-hintp' }, ['Sélectionnez un élément ajouté pour modifier ses propriétés, ou choisissez un outil de l’onglet « Annoter ».']),
      el('div', { class: 'pe-hintp' }, [pg ? `Page ${pg.index + 1} — ${Math.round(pg.w)} × ${Math.round(pg.h)} pt (${(pg.w / 72 * 25.4).toFixed(0)} × ${(pg.h / 72 * 25.4).toFixed(0)} mm)` : '']));
  }
  P.toolValues = {};
  function actionsBlock() {
    const b = (ic, lab, fn) => el('button', { class: 'pe-ab', title: lab, onclick: fn }, [icon(ic)]);
    const multi = S.selection.length > 1;
    return el('div', { class: 'pe-acts' }, [
      el('div', { class: 'pe-ph sm' }, ['Disposition']),
      el('div', { class: 'pe-arow' }, [b('pe-al-l', multi ? 'Aligner à gauche' : 'Aligner à gauche de la page', () => align('l')), b('pe-al-c', 'Centrer horizontalement', () => align('c')), b('pe-al-r', 'Aligner à droite', () => align('r')), b('pe-al-t', 'Aligner en haut', () => align('t')), b('pe-al-m', 'Centrer verticalement', () => align('m')), b('pe-al-b', 'Aligner en bas', () => align('b'))]),
      el('div', { class: 'pe-arow' }, [b('pe-front', 'Premier plan', () => A.order(S.selection, 'front')), b('pe-back', 'Arrière-plan', () => A.order(S.selection, 'back')), b('copy', 'Copier (Ctrl+C)', copySel), b('pe-copy2', 'Dupliquer (Ctrl+D)', duplicateSel), b('trash-2', 'Supprimer (Suppr)', deleteSel)])
    ]);
  }
  P.registerPanel({ id: 'props', title: 'Propriétés', icon: 'pe-sliders', render: renderProps });
  P.on('tool', () => refreshPanel());

  /* =====================================================================
     Création d'annotations : outils
     ===================================================================== */
  const done = (a, label, keep) => { P.history.commit(label); P.select([a.id], false); if (!keep && S.tool !== 'select') P.setTool('select'); return a; };
  const fmtStamp = () => new Date().toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const viewCenter = () => {
    const sc = $('.pe-scroll').getBoundingClientRect(); const p = P.pageAt(sc.left + sc.width / 2, sc.top + sc.height / 2) || S.pages[S.cur];
    const r = p.el.getBoundingClientRect(); const cx = clamp(sc.left + sc.width / 2, r.left + 10, r.right - 10), cy = clamp(sc.top + sc.height / 2, r.top + 10, r.bottom - 10);
    const pt = P.clientToPage(p, cx, cy), k = (viewCenter.n = ((viewCenter.n || 0) + 1) % 6) * 16;   // les éléments successifs se décalent un peu
    return { p, pt: { x: pt.x + k, y: pt.y + k } };
  };

  /** Outil « glisser pour tracer une boîte » */
  function boxTool(id, label, ic, type, o = {}) {
    return {
      id, label, icon: ic, tab: 'annot', group: o.group, draw: true, cursor: 'crosshair', annotType: type, ...(o.extra || {}), order: o.order,
      onPointerDown(e, c) { c.state.p0 = c.pt; return true; },
      onPointerMove(e, c) {
        let { x, y } = c.pt; const p0 = c.state.p0; let w = x - p0.x, h = y - p0.y;
        if (e.shiftKey && o.square !== false) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; }
        const b = { x: Math.min(p0.x, p0.x + w), y: Math.min(p0.y, p0.y + h), w: Math.abs(w), h: Math.abs(h) }; c.state.box = b;
        P.setDraft(c.p, { type, ...b, ...(o.fields || {}) }); drag.draftPage = c.p;
      },
      onPointerUp(e, c) {
        P.setDraft(c.p, null); const b = c.state.box;
        if (!b || b.w < 4 || b.h < 4) return;
        const a = A.add({ type, page: c.p.index, ...b, ...(o.fields || {}) });
        if (o.after) o.after(a, c); else done(a, label, o.keep);
      }
    };
  }

  const tools = [];
  tools.push(selTool());
  tools.push({
    id: 'edittext', label: 'Modifier le texte', icon: 'pe-edit-text', tab: 'home', group: 'Outils', cursor: 'text', order: 1, short: 'Texte du PDF',
    activate() { P.hint('<b>Modifier le texte du PDF :</b> cliquez sur un texte pour le modifier sur place. Le texte d’origine est <b>recouvert puis remplacé</b> (il reste dans le fichier sous la nouvelle ligne).', 'warn'); },
    deactivate() { P.hint(null); },
    onPointerDown(e, c) { const sp = e.target.closest('.pe-text span'); if (sp) { e.preventDefault(); editExisting(c.p, +sp.dataset.k); return 'capture'; } return false; },
    onPointerUp() { }
  });
  // texte libre : clic (largeur par défaut) ou glisser (boîte)
  tools.push({
    id: 'text', label: 'Texte', icon: 'type', tab: 'annot', group: 'Texte', draw: true, cursor: 'text', annotType: 'text', order: 0,
    onPointerDown(e, c) { c.state.p0 = c.pt; return true; },
    onPointerMove(e, c) { const p0 = c.state.p0, b = { x: Math.min(p0.x, c.pt.x), y: Math.min(p0.y, c.pt.y), w: Math.abs(c.pt.x - p0.x), h: Math.abs(c.pt.y - p0.y) }; c.state.box = b; if (b.w > 6) { P.setDraft(c.p, svg('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: 'none', stroke: '#26EFC5', 'stroke-dasharray': '4 3' })); drag.draftPage = c.p; } },
    onPointerUp(e, c) {
      P.setDraft(c.p, null); const b = c.state.box, d = getDef('text');
      const w = b && b.w > 20 ? b.w : Math.min(d.w || 220, c.p.w - c.pt.x - 6 > 60 ? c.p.w - c.pt.x - 6 : 120);
      const x = b && b.w > 20 ? b.x : c.pt.x, y = b && b.w > 20 ? b.y : c.pt.y - d.size * .6;
      const a = A.add({ type: 'text', page: c.p.index, x, y: Math.max(0, y), w, text: '' });
      P.select([a.id], true); startTextEdit(a, { isNew: true });
    }
  });
  const shape = (id, label, ic, type, order) => tools.push(boxTool(id, label, ic, type, { group: 'Formes', order }));
  shape('rect', 'Rectangle', 'pe-rect', 'rect', 10); shape('ellipse', 'Ellipse', 'pe-ellipse', 'ellipse', 11); shape('cloud', 'Nuage', 'pe-cloud', 'cloud', 15);
  // lignes et flèches
  const lineTool = (id, label, ic, type, order) => ({
    id, label, icon: ic, tab: 'annot', group: 'Formes', draw: true, cursor: 'crosshair', annotType: type, order,
    onPointerDown(e, c) { c.state.p0 = [c.pt.x, c.pt.y]; return true; },
    onPointerMove(e, c) {
      let p1 = [c.pt.x, c.pt.y]; const p0 = c.state.p0;
      if (e.shiftKey) { const ang = Math.round(Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) / (Math.PI / 4)) * Math.PI / 4, l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); p1 = [p0[0] + Math.cos(ang) * l, p0[1] + Math.sin(ang) * l]; }
      c.state.p1 = p1; P.setDraft(c.p, { type, pts: [p0, p1] }); drag.draftPage = c.p;
    },
    onPointerUp(e, c) { P.setDraft(c.p, null); const p0 = c.state.p0, p1 = c.state.p1; if (!p1 || Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 4) return; done(A.add({ type, page: c.p.index, pts: [p0, p1] }), label); }
  });
  tools.push(lineTool('line', 'Ligne', 'pe-line', 'line', 12), lineTool('arrow', 'Flèche', 'pe-arrow', 'arrow', 13));
  // polygone et courbe : clics successifs, double-clic ou Entrée pour terminer
  const multiTool = (id, label, ic, type, order, closed) => {
    const st = { pts: null, p: null };
    const redraw = hover => { if (!st.p) return; const pts = hover ? [...st.pts, hover] : st.pts; P.setDraft(st.p, { type, pts, closed, fill: null }); };
    const finish = () => { const p = st.p, pts = st.pts; reset(); if (!p) return; P.setDraft(p, null); if (pts.length >= (type === 'polygon' ? 3 : 2)) { const a = A.add({ type, page: p.index, pts, ...(type === 'polygon' ? { closed } : {}) }); done(a, label); } };
    const reset = () => { st.pts = null; st.p = null; };
    return {
      id, label, icon: ic, tab: 'annot', group: 'Formes', draw: true, hover: true, cursor: 'crosshair', annotType: type, order,
      activate() { reset(); P.hint(`<b>${label} :</b> cliquez pour poser les points, double-clic (ou Entrée) pour terminer, Échap pour annuler.`); }, deactivate() { if (st.p) P.setDraft(st.p, null); reset(); P.hint(null); },
      onPointerDown(e, c) {
        if (st.p && st.p !== c.p) { finish(); return true; }
        if (!st.pts) { st.pts = []; st.p = c.p; }
        const first = st.pts[0];
        if (type === 'polygon' && first && st.pts.length > 2 && Math.hypot(first[0] - c.pt.x, first[1] - c.pt.y) * P.scale() < 9) { finish(); return false; }
        const last = st.pts[st.pts.length - 1]; if (!last || Math.hypot(last[0] - c.pt.x, last[1] - c.pt.y) > 1) st.pts.push([c.pt.x, c.pt.y]);
        redraw(); return false;
      },
      onPointerMove(e, c) { if (c.hover && st.p === c.p && st.pts) redraw([c.pt.x, c.pt.y]); },
      onDblClick(e) { if (st.pts) { finish(); return true; } },
      onKey(e) { if (e.key === 'Enter') finish(); }
    };
  };
  const polyT = multiTool('polygon', 'Polygone', 'pe-polygon', 'polygon', 14, true), curveT = multiTool('curve', 'Courbe', 'pe-curve', 'curve', 16, false);
  tools.push(polyT, curveT);
  window.addEventListener('keydown', e => { const t = P.tools.get(S.tool); if (S.open && t && t.onKey && !document.querySelector('.dlg-back')) t.onKey(e); }, true);
  // dessin à main levée
  const penTool = (id, label, ic, type, group, order) => ({
    id, label, icon: ic, tab: 'annot', group, draw: true, cursor: 'crosshair', annotType: type, order,
    onPointerDown(e, c) { c.state.pts = [[c.pt.x, c.pt.y]]; return true; },
    onPointerMove(e, c) {
      const pts = c.state.pts, l = pts[pts.length - 1]; const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const x of (ev.length ? ev : [e])) { const q = P.clientToPage(c.p, x.clientX, x.clientY); if (Math.hypot(q.x - l[0], q.y - l[1]) > .4) pts.push([q.x, q.y]); }
      P.setDraft(c.p, { type, pts: pts.slice() }); drag.draftPage = c.p;
    },
    onPointerUp(e, c) {
      P.setDraft(c.p, null); let pts = c.state.pts; const d = getDef(type);
      pts = G.simplify(pts, (d.smooth || 0) * .12);
      if (pts.length === 1) pts = [pts[0], [pts[0][0] + .1, pts[0][1]]];
      const a = A.add({ type, page: c.p.index, pts }); P.history.commit(label); P.select([a.id], true);
    }
  });
  tools.push(penTool('pen', 'Stylo', 'pe-pen', 'pen', 'Dessin', 20), penTool('marker', 'Marqueur', 'highlighter', 'marker', 'Dessin', 21));
  // gomme : supprime les traits de stylo/marqueur touchés
  tools.push({
    id: 'eraser', label: 'Gomme', icon: 'pe-eraser', tab: 'annot', group: 'Dessin', draw: true, cursor: 'crosshair', order: 22,
    props: [{ key: 'radius', label: 'Taille de la gomme', type: 'range', min: 2, max: 30, step: 1, unit: ' pt' }],
    onPointerDown(e, c) { c.state.hit = new Set(); this.hitAt(c); return true; },
    hitAt(c) {
      const r = (P.toolValues.eraser && P.toolValues.eraser.radius) || 8;
      for (const a of list) {
        if (a.page !== c.p.id || (a.type !== 'pen' && a.type !== 'marker') || c.state.hit.has(a.id)) continue;
        for (let i = 0; i < a.pts.length; i++) {
          const p0 = a.pts[i], p1 = a.pts[i + 1] || p0, dx = p1[0] - p0[0], dy = p1[1] - p0[1], l2 = dx * dx + dy * dy;
          const t = l2 ? clamp(((c.pt.x - p0[0]) * dx + (c.pt.y - p0[1]) * dy) / l2, 0, 1) : 0;
          if (Math.hypot(c.pt.x - (p0[0] + t * dx), c.pt.y - (p0[1] + t * dy)) <= r + a.lw / 2) { c.state.hit.add(a.id); const n = c.p.layers.ann.querySelector(`[data-aid="${a.id}"]`); if (n) n.style.opacity = .25; break; }
        }
      }
    },
    onPointerMove(e, c) { this.hitAt(c); },
    onPointerUp(e, c) { if (c.state.hit.size) A.remove([...c.state.hit], { commit: 'Gommer' }); }
  });
  P.toolValues.eraser = { radius: 8 };

  // marquages de texte
  const markupTool = (id, label, ic, type, order) => ({
    id, label, icon: ic, tab: 'annot', group: 'Marquage', cursor: 'text', markup: type, annotType: type, order,
    onPointerDown() { return false; }, activate() { P.hint(`<b>${label} :</b> sélectionnez du texte avec la souris ou le doigt.`); if (!P.markupSelection(type)) { /* en attente d'une sélection */ } }, deactivate() { P.hint(null); }
  });
  tools.push(markupTool('hilite', 'Surligner', 'highlighter', 'hilite', 0), markupTool('underline', 'Souligner', 'underline', 'underline', 1), markupTool('strike', 'Barrer', 'strikethrough', 'strike', 2), markupTool('squiggly', 'Ondulé', 'pe-squiggly', 'squiggly', 3));

  // notes autocollantes
  tools.push({
    id: 'note', label: 'Note', icon: 'pe-note', tab: 'annot', group: 'Insérer', draw: true, cursor: 'copy', annotType: 'note', order: 30,
    onPointerDown() { return true; },
    onPointerUp(e, c) { const a = A.add({ type: 'note', page: c.p.index, x: c.pt.x - 10, y: c.pt.y - 10, w: 20, h: 20, text: '', author: localStorage.getItem('plume-user') || sessionStorage.getItem('plume-user') || '' }); done(a, 'Ajouter une note'); P.showPanel('props'); setTimeout(() => { const t = $('.pe-side-b textarea'); if (t) t.focus(); }, 60); }
  });
  // marques : coche, croix, rond
  const markTool = (id, label, ic, kind, order) => ({
    id, label, icon: ic, tab: 'annot', group: 'Marques', draw: true, cursor: 'crosshair', annotType: 'mark', order,
    onPointerDown() { return true; },
    onPointerUp(e, c) { const s = (P.toolValues.markSize || 16); const a = A.add({ type: 'mark', page: c.p.index, kind, x: c.pt.x - s / 2, y: c.pt.y - s / 2, w: s, h: s }); P.history.commit(label); P.select([a.id], true); }
  });
  tools.push(markTool('markCheck', 'Coche', 'pe-check', 'check', 40), markTool('markCross', 'Croix', 'pe-cross', 'cross', 41), markTool('markCircle', 'Rond', 'pe-circle', 'circle', 42), markTool('markDot', 'Point', 'pe-dot', 'dot', 43));
  // lien
  tools.push(boxTool('link', 'Lien', 'pe-link', 'link', {
    group: 'Insérer', order: 31, square: false,
    after: async (a, c) => {
      const r = await linkDialog(a); if (!r) { A.remove(a.id); return; }
      A.update(a.id, r); done(a, 'Ajouter un lien');
    }
  }));
  // masquage définitif et cache blanc
  tools.push(boxTool('redact', 'Masquer', 'pe-redact', 'redact', { group: 'Protection', order: 50, square: false, keep: true, after: (a) => { P.history.commit('Zone de masquage'); P.select([a.id], false); } }));
  tools.push(boxTool('whiteout', 'Cache blanc', 'pe-whiteout', 'whiteout', {
    group: 'Protection', order: 52, square: false, keep: true,
    after: async (a, c) => { try { const cols = await sampleColors(c.p, { x: a.x, y: a.y, w: a.w, h: a.h }); A.update(a.id, { fill: cols.bg }); } catch { } P.history.commit('Cache'); P.select([a.id], false); }
  }));
  tools.forEach(t => P.registerTool(t));

  // commandes d'annotation (ruban)
  const C = (id, label, ic, group, run, o = {}) => P.registerCommand({ id, label, icon: ic, tab: 'annot', group, run, ...o });
  C('selectA', 'Sélection', 'pe-cursor', 'Texte', () => P.setTool('select'), { order: -1, active: () => S.tool === 'select' });
  C('editTextA', 'Modifier le texte', 'pe-edit-text', 'Texte', () => P.setTool('edittext'), { order: 1, short: 'Texte du PDF', active: () => S.tool === 'edittext' });
  C('insImage', 'Image', 'image', 'Insérer', () => pickImage(), { order: 32 });
  C('insSign', 'Signature', 'pe-sign', 'Insérer', () => signatureDialog(), { order: 33 });
  C('insStamp', 'Tampon', 'pe-stamp', 'Insérer', () => { }, { order: 34, menu: () => stampMenu() });
  C('redactGo', 'Appliquer le masquage', 'pe-redact-go', 'Protection', () => P.applyRedactions(), { order: 51, enabled: () => P.pendingRedactions && P.pendingRedactions() > 0, short: 'Appliquer' });
  C('toFront', 'Premier plan', 'pe-front', 'Organiser', () => A.order(S.selection, 'front'), { enabled: () => S.selection.length > 0, order: 60 });
  C('toBack', 'Arrière-plan', 'pe-back', 'Organiser', () => A.order(S.selection, 'back'), { enabled: () => S.selection.length > 0, order: 61 });
  C('dup', 'Dupliquer', 'pe-copy2', 'Organiser', duplicateSel, { enabled: () => S.selection.length > 0, order: 62 });
  C('del', 'Supprimer', 'trash-2', 'Organiser', deleteSel, { enabled: () => S.selection.length > 0, order: 63 });
  P.on('selection', () => P.updateChrome()); P.on('history', () => P.updateChrome());
  P.registerCommand({ id: 'copy', label: 'Copier', icon: 'copy', tab: 'home', group: 'Presse-papiers', run: copySel, enabled: () => S.selection.length > 0, order: 0 });
  P.registerCommand({ id: 'paste', label: 'Coller', icon: 'clipboard-paste', tab: 'home', group: 'Presse-papiers', run: () => pasteClip(), enabled: () => !!clip, order: 1 });
  P.registerCommand({ id: 'delete', label: 'Supprimer', icon: 'trash-2', tab: 'home', group: 'Presse-papiers', run: deleteSel, enabled: () => S.selection.length > 0, order: 2 });
  P.registerCommand({ id: 'props', label: 'Propriétés', icon: 'pe-sliders', tab: 'home', group: 'Affichage', run: () => P.showPanel(S.side === 'props' ? null : 'props'), active: () => S.side === 'props', order: 9 });

  /* ---------- Tampons ---------- */
  const STAMPS = [['APPROUVÉ', '#2E7D32'], ['REFUSÉ', '#C62828'], ['BROUILLON', '#546E7A'], ['CONFIDENTIEL', '#C62828'], ['PAYÉ', '#2E7D32'], ['REÇU', '#1565C0'], ['URGENT', '#EF6C00'], ['COPIE', '#546E7A'], ['À VÉRIFIER', '#EF6C00'], ['ORIGINAL', '#1565C0']];
  function stampMenu() {
    return [...STAMPS.map(([l, c]) => ({ label: l, style: `color:${c};font-weight:700`, run: () => placeStamp(l, c, '') })),
      '-', { label: 'Date et heure', icon: 'clock', run: () => placeStamp('DATE', '#1565C0', fmtStamp(), true) },
      { label: 'Personnalisé…', icon: 'pe-stamp', run: customStamp }];
  }
  function placeStamp(label, color, date, dateOnly) {
    const { p, pt } = viewCenter(), fs = 22, w = Math.max(100, measureStamp(label, fs, true) + 36), h = date ? 52 : 38;
    const a = A.add({ type: 'stamp', page: p.index, label: dateOnly ? date.split(' ')[0] : label, date: dateOnly ? date.split(' ')[1] || '' : date, color, w, h, x: clamp(pt.x - w / 2, 0, p.w - w), y: clamp(pt.y - h / 2, 0, p.h - h) });
    P.history.commit('Ajouter un tampon'); P.select([a.id], false);
  }
  async function customStamp() {
    const t = el('input', { type: 'text', value: 'MON TAMPON', style: 'width:100%' }), c = el('input', { type: 'color', value: '#C62828' }), d = el('input', { type: 'checkbox' });
    const ok = await dialog({ title: 'Tampon personnalisé', body: el('div', {}, [el('div', { class: 'fld' }, [el('label', {}, ['Texte']), t]), el('div', { class: 'fld' }, [el('label', {}, ['Couleur']), c]), el('div', { class: 'fld' }, [el('label', {}, ['Ajouter la date et l’heure']), d])]), buttons: [{ label: 'Annuler', value: false }, { label: 'Placer', primary: true, value: true }] });
    if (ok && t.value.trim()) placeStamp(t.value.trim().toUpperCase(), c.value, d.checked ? fmtStamp() : '');
  }

  /* ---------- Liens ---------- */
  async function linkDialog(a) {
    const u = el('input', { type: 'url', placeholder: 'https://…', value: a.url || '' }), n = el('input', { type: 'number', min: 1, max: S.pages.length, value: pageNumOf(a.target) || '', placeholder: 'ex. 3' });
    const r = await dialog({ title: 'Lien', body: el('div', {}, [el('div', { class: 'fld' }, [el('label', {}, ['Adresse web (URL)']), u]), el('div', { class: 'fld' }, [el('label', {}, ['…ou aller à la page n°']), n])]), buttons: [{ label: 'Annuler', value: false }, { label: 'Créer le lien', primary: true, value: true }] });
    if (!r) return null;
    if (u.value.trim()) {
      let url = u.value.trim(); if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
      if (!/^(https?|mailto|tel|ftp):/i.test(url)) { P.toast('Adresse refusée : seuls http, https, mailto et tel sont autorisés.', 5000); return null; }   // jamais de javascript: dans un PDF
      return { url, target: null };
    }
    const k = clamp(+n.value || 0, 0, S.pages.length); if (k) return { url: '', target: S.pages[k - 1].id };
    return null;
  }

  /* =====================================================================
     Images : fichier, glisser-déposer, coller
     ===================================================================== */
  function pickImage() {
    const inp = el('input', { type: 'file', accept: 'image/*', style: 'display:none' }); document.body.append(inp);
    inp.addEventListener('change', () => { const f = inp.files[0]; inp.remove(); if (f) P.addImageFile(f, S.cur, null); });
    inp.click();
  }
  /** Lit une image et la prépare pour pdf-lib (PNG ou JPEG) : { bytes, mime, w, h } */
  async function prepImage(file) {
    // V8-25 : image démesurée refusée, très grande image réduite avant d'entrer dans le PDF
    if (window.Ressources) { const r = await Ressources.preparerImage(file); if (r.reduite) { P.toast(Ressources.messageReduite(r), 6000); file = new File([r.blob], file.name || 'image', { type: r.blob.type }); } }
    const buf = new Uint8Array(await file.arrayBuffer());
    const isPng = buf[0] === 0x89 && buf[1] === 0x50, isJpg = buf[0] === 0xFF && buf[1] === 0xD8;
    const blob = new Blob([buf], { type: file.type || (isPng ? 'image/png' : 'image/jpeg') });
    const bmp = await createImageBitmap(blob);
    let exif = false; if (isJpg) { const head = new TextDecoder('latin1').decode(buf.slice(0, 4096)); exif = /Exif\0\0/.test(head); }
    if (isPng || (isJpg && !exif)) return { bytes: buf, mime: isPng ? 'image/png' : 'image/jpeg', w: bmp.width, h: bmp.height };
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0);
    const out = await new Promise(r => cv.toBlob(r, isJpg ? 'image/jpeg' : 'image/png', .93));
    return { bytes: new Uint8Array(await out.arrayBuffer()), mime: out.type, w: bmp.width, h: bmp.height };
  }
  P.prepImage = prepImage;
  P.addImageFile = async (file, pageIndex, pt) => {
    try {
      const im = await prepImage(file), id = P.addAsset(im.bytes, im.mime, im.w, im.h), p = S.pages[pageIndex] || S.pages[S.cur];
      const nat = im.w * .75, w = Math.min(nat, p.w * .5), h = w * im.h / im.w;
      const at = pt || viewCenter().pt;
      const a = A.add({ type: 'image', page: p.index, asset: id, w, h, x: clamp(at.x - w / 2, 0, Math.max(0, p.w - w)), y: clamp(at.y - h / 2, 0, Math.max(0, p.h - h)) });
      P.history.commit('Ajouter une image'); P.select([a.id], false);
    } catch (e) { console.error(e); P.toast(e.userMessage ? e.userMessage.replace(/<br>/g, ' ') : 'Image illisible.', 8000); }
  };
  P.addTextAnnot = txt => {
    const { p, pt } = viewCenter(); const a = A.add({ type: 'text', page: p.index, x: pt.x - 100, y: pt.y, w: 220, text: txt.slice(0, 2000) });
    P.history.commit('Coller du texte'); P.select([a.id], false);
  };

  /* =====================================================================
     Signature : dessinée, tapée ou image. Enregistrée en local uniquement sur demande.
     ===================================================================== */
  const SIG_KEY = 'plume-pdf-signatures';
  const savedSigs = () => { try { return JSON.parse(localStorage.getItem(SIG_KEY) || '[]'); } catch { return []; } };
  const trimCanvas = cv => {
    const ctx = cv.getContext('2d'), d = ctx.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null; const m = 6, w = x1 - x0 + 1 + 2 * m, h = y1 - y0 + 1 + 2 * m;
    const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(cv, x0 - m, y0 - m, w, h, 0, 0, w, h); return out;
  };
  async function signatureDialog() {
    const tabs = ['Dessiner', 'Taper', 'Image'], st = { tab: 0, color: '#1a237e', font: 'Marelle', dirty: false, img: null };
    const colors = ['#000000', '#1a237e', '#0b5ed7', '#b71c1c'];
    const W = 520, H = 190;
    const cv = el('canvas', { width: W * 2, height: H * 2, class: 'pe-sigcv', style: `width:100%;max-width:${W}px;aspect-ratio:${W}/${H}` });
    const cx = cv.getContext('2d'); cx.scale(2, 2); cx.lineCap = 'round'; cx.lineJoin = 'round';
    let last = null, pts = [];
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    cv.addEventListener('pointerdown', e => { if (st.tab !== 0) return; cv.setPointerCapture(e.pointerId); last = pos(e); pts = [last]; st.dirty = true; cx.strokeStyle = st.color; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(...last); cx.lineTo(last[0] + .01, last[1]); cx.stroke(); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (!last) return; const p = pos(e), mid = [(last[0] + p[0]) / 2, (last[1] + p[1]) / 2]; cx.strokeStyle = st.color; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(...last); cx.quadraticCurveTo(last[0], last[1], mid[0], mid[1]); cx.stroke(); last = p; });
    const stop = () => { last = null; }; cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);
    const typed = el('input', { type: 'text', placeholder: 'Tapez votre nom', value: '', style: 'width:100%;font-size:18px', oninput: () => draw() });
    const fonts = ['Marelle', 'Borel', 'Playwrite FR Moderne', 'Playwrite FR Trad'];
    const fontSel = el('div', { class: 'pe-fonts' });
    const draw = async () => {
      if (st.tab === 1) { cx.clearRect(0, 0, W, H); const t = typed.value || ''; if (!t) return; await document.fonts.load(`60px "${st.font}"`); let fs = 80; cx.font = `${fs}px "${st.font}"`; const w = cx.measureText(t).width; if (w > W - 30) { fs *= (W - 30) / w; cx.font = `${fs}px "${st.font}"`; } cx.fillStyle = st.color; cx.textBaseline = 'middle'; cx.fillText(t, 15, H / 2); }
    };
    const rebuildFonts = () => { fontSel.textContent = ''; fonts.forEach(f => fontSel.append(el('button', { class: 'pe-fontb' + (f === st.font ? ' on' : ''), style: `font-family:"${f}"`, onclick: () => { st.font = f; rebuildFonts(); draw(); } }, [typed.value || 'Signature']))); };
    const fileInp = el('input', { type: 'file', accept: 'image/*', onchange: async () => { const f = fileInp.files[0]; if (!f) return; const bmp = await createImageBitmap(f); const sc = Math.min(1, 900 / bmp.width); const t = document.createElement('canvas'); t.width = Math.round(bmp.width * sc); t.height = Math.round(bmp.height * sc); t.getContext('2d').drawImage(bmp, 0, 0, t.width, t.height); st.img = t; showImg(); } });
    const rmBg = el('input', { type: 'checkbox', checked: true, onchange: () => showImg() });
    const showImg = () => { if (!st.img) return; cx.clearRect(0, 0, W, H); const t = document.createElement('canvas'); t.width = st.img.width; t.height = st.img.height; const c2 = t.getContext('2d'); c2.drawImage(st.img, 0, 0); if (rmBg.checked) { const im = c2.getImageData(0, 0, t.width, t.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const lum = (d[i] + d[i + 1] + d[i + 2]) / 3; d[i + 3] = lum > 235 ? 0 : lum < 200 ? d[i + 3] : d[i + 3] * (235 - lum) / 35; } c2.putImageData(im, 0, 0); } const k = Math.min((W - 20) / t.width, (H - 20) / t.height); cx.drawImage(t, (W - t.width * k) / 2, (H - t.height * k) / 2, t.width * k, t.height * k); st.dirty = true; };
    const keep = el('input', { type: 'checkbox' });
    const colorRow = el('div', { class: 'pe-sw' }, colors.map(c => el('button', { class: 'pe-swb' + (c === st.color ? ' on' : ''), style: { background: c }, onclick: e => { st.color = c; $$('.pe-swb', colorRow).forEach(b => b.classList.toggle('on', b === e.currentTarget)); draw(); } })));
    const panes = [el('div', {}, [el('div', { class: 'pe-hintp' }, ['Dessinez votre signature avec la souris, le doigt ou le stylet.'])]), el('div', {}, [typed, fontSel]), el('div', {}, [fileInp, el('label', { style: 'display:flex;gap:8px;margin-top:8px;align-items:center' }, [rmBg, 'Rendre le fond blanc transparent'])])];
    const tabBar = el('div', { class: 'pe-segtabs' }, tabs.map((t, i) => el('button', { class: i === 0 ? 'on' : '', onclick: e => { st.tab = i; $$('button', tabBar).forEach((b, k) => b.classList.toggle('on', k === i)); panes.forEach((p, k) => p.hidden = k !== i); cx.clearRect(0, 0, W, H); st.dirty = false; if (i === 1) { rebuildFonts(); draw(); } if (i === 2) showImg(); } }, [t])));
    panes.forEach((p, i) => p.hidden = i !== 0);
    const saved = savedSigs();
    const savedRow = saved.length ? el('div', { class: 'pe-saved' }, [el('div', { class: 'pe-hintp' }, ['Signatures enregistrées sur cet appareil :']), ...saved.map((s, i) => el('span', { class: 'pe-sv' }, [el('button', { title: 'Utiliser', onclick: () => { st.useSaved = s; dlgBtn.click(); } }, [el('img', { src: s })]), el('button', { class: 'x', title: 'Oublier', onclick: e => { const l = savedSigs(); l.splice(i, 1); localStorage.setItem(SIG_KEY, JSON.stringify(l)); e.currentTarget.parentElement.remove(); } }, ['×'])]))]) : null;
    const body = el('div', { class: 'pe-sigdlg' }, [savedRow, tabBar, ...panes, colorRow, el('div', { class: 'pe-sigwrap' }, [cv, el('button', { class: 'btn', style: 'margin-top:6px', onclick: () => { cx.clearRect(0, 0, W, H); st.dirty = false; typed.value = ''; } }, ['Effacer'])]),
      el('label', { class: 'pe-keep' }, [keep, el('span', {}, [el('b', {}, ['Enregistrer cette signature sur cet appareil']), el('br'), el('small', {}, ['Facultatif. Par défaut, rien n’est gardé : la signature disparaît à la fermeture.'])])])]);
    let dlgBtn;
    const r = await dialog({
      title: 'Signature', width: 600, body, onOpen: () => { dlgBtn = $('.dlg-f .btn.primary'); },
      buttons: [{ label: 'Annuler', value: false }, { label: 'Placer sur la page', primary: true, value: true, onClick: () => { if (!st.useSaved && !st.dirty && st.tab !== 1) { P.toast('Dessinez d’abord votre signature.'); return false; } if (st.tab === 1 && !typed.value.trim() && !st.useSaved) { P.toast('Tapez votre nom.'); return false; } } }]
    });
    if (!r) return;
    let png;
    if (st.useSaved) png = st.useSaved;
    else { const t = trimCanvas(cv); if (!t) return; png = t.toDataURL('image/png'); if (keep.checked) { const l = savedSigs(); l.unshift(png); localStorage.setItem(SIG_KEY, JSON.stringify(l.slice(0, 5))); } }
    const bin = atob(png.split(',')[1]), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const id = P.addAsset(bytes, 'image/png', bmp.width, bmp.height), { p, pt } = viewCenter();
    const w = Math.min(170, p.w * .4), h = w * bmp.height / bmp.width;
    const a = A.add({ type: 'image', page: p.index, asset: id, sig: true, w, h, x: clamp(pt.x - w / 2, 0, p.w - w), y: clamp(pt.y - h / 2, 0, p.h - h) });
    P.history.commit('Ajouter une signature'); P.select([a.id], false);
  }
  P.signatureDialog = signatureDialog;
})();
