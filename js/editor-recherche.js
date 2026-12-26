/* Recherche et remplacement de l’éditeur (Ed). Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdRecherche = {
  /* =====================================================================
     Rechercher / remplacer (API Highlight si disponible)
     ===================================================================== */
  find(query, { matchCase = false, wholeWord = false } = {}) {
    const ranges = [];
    if (!query) { this.showMatches([]); return ranges; }
    const nodes = [];
    const w = document.createTreeWalker(this.editor, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('[contenteditable="false"]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let n, full = '', prevBlock = null;
    const map = [];
    const blockOf = t => t.parentElement.closest('p,h1,h2,h3,h4,h5,h6,li,td,th,blockquote,pre,div');
    while ((n = w.nextNode())) {
      const b = blockOf(n);
      if (prevBlock && b !== prevBlock) full += '\n';
      prevBlock = b;
      map.push({ node: n, start: full.length });
      full += n.data;
    }
    const esc = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(wholeWord ? `(?<![\\p{L}\\p{N}_])${esc}(?![\\p{L}\\p{N}_])` : esc, 'gu' + (matchCase ? '' : 'i'));
    const locate = pos => {
      let lo = 0, hi = map.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (map[mid].start <= pos) lo = mid; else hi = mid - 1; }
      return { node: map[lo].node, off: pos - map[lo].start };
    };
    let m;
    while ((m = re.exec(full))) {
      if (!m[0].length) { re.lastIndex++; continue; }
      const a = locate(m.index), b = locate(m.index + m[0].length - 1);
      const r = document.createRange();
      r.setStart(a.node, a.off); r.setEnd(b.node, b.off + 1);
      ranges.push(r);
    }
    this.showMatches(ranges);
    return ranges;
  },
  showMatches(ranges, cur = -1) {
    if (!window.CSS || !CSS.highlights) return;
    CSS.highlights.delete('plume-find'); CSS.highlights.delete('plume-find-cur');
    if (!ranges.length) return;
    CSS.highlights.set('plume-find', new Highlight(...ranges));
    if (cur >= 0 && ranges[cur]) CSS.highlights.set('plume-find-cur', new Highlight(ranges[cur]));
  },
  selectRange(r) {
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.lastRange = r.cloneRange();
    const rect = r.getBoundingClientRect(), c = $('#canvas').getBoundingClientRect();
    if (rect.top < c.top + 40 || rect.bottom > c.bottom - 40) $('#canvas').scrollTop += rect.top - c.top - c.height / 3;
  },
  replaceAll(query, repl, opts) {
    const ranges = this.find(query, opts);
    for (let i = ranges.length - 1; i >= 0; i--) {
      const r = ranges[i];
      r.deleteContents();
      if (repl) r.insertNode(document.createTextNode(repl));
    }
    this.editor.normalize();
    this.showMatches([]);
    this.changed(false);
    return ranges.length;
  },
};
