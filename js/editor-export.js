/* Export et sauvegarde de l’éditeur (Ed) : état du document, nettoyage des artefacts, HTML propre, exécution sur un document propre. Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdExport = {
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
};
