/* =====================================================================
   Nettoyage du HTML collé ou ouvert (liste blanche)
   ===================================================================== */
const Sanitize = {
  TAGS: new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'COLGROUP', 'COL', 'A', 'IMG', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SUB', 'SUP', 'SPAN', 'BR', 'BLOCKQUOTE', 'PRE', 'CODE', 'HR', 'DIV', 'FONT', 'MARK']),
  STYLES: ['font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'color', 'background-color', 'text-align', 'margin-left', 'text-indent', 'line-height', 'vertical-align', 'width', 'height', 'list-style-type', 'text-transform', 'letter-spacing', 'font-variant'],
  /** Le HTML contient-il du texte (et pas seulement une image) ? */
  hasText(html) {
    if (!html) return false;
    try { return !!new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/[\s\u00A0\u200B]/g, ''); } catch { return false; }
  },
  /** Listes de Word (paragraphes « MsoListParagraph » + puce dessinée) → vraies listes */
  wordLists(doc) {
    const isItem = p => p.nodeType === 1 && p.tagName === 'P' && /mso-list:\s*l\d+/i.test(p.getAttribute('style') || '');
    for (const p of Array.from(doc.querySelectorAll('p'))) {
      if (!p.isConnected || !isItem(p) || isItem(p.previousElementSibling || {})) continue;
      // suite de paragraphes de liste consécutifs
      const run = [];
      for (let x = p; x && isItem(x); x = x.nextElementSibling) run.push(x);
      const stack = [];
      for (const q of run) {
        const st = q.getAttribute('style') || '';
        const level = +((st.match(/level(\d+)/i) || [])[1] || 1);
        const marks = Array.from(q.querySelectorAll('[style*="mso-list"]')).filter(m => /mso-list:\s*ignore/i.test(m.getAttribute('style')));
        const marker = marks.map(m => m.textContent).join('').trim();
        marks.forEach(m => m.remove());
        const tag = /^[(\[]?([0-9]+|[a-z]{1,3}|[ivxlc]+)[.)\]]/i.test(marker) ? 'OL' : 'UL';
        while (stack.length && stack[stack.length - 1].level > level) stack.pop();
        let cur = stack[stack.length - 1];
        if (!cur || cur.level < level || cur.el.tagName !== tag) {
          if (cur && cur.level === level) stack.pop();
          const L = doc.createElement(tag);
          const parent = stack[stack.length - 1];
          if (parent && parent.el.lastElementChild) parent.el.lastElementChild.append(L); else q.before(L);
          cur = { el: L, level }; stack.push(cur);
        }
        const li = doc.createElement('li');
        li.append(...q.childNodes);
        cur.el.append(li);
        q.remove();
      }
    }
  },
  html(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const body = doc.body;
    try { this.wordLists(doc); } catch (e) { console.warn('Listes Word non converties', e); }
    // Word met les listes dans des paragraphes "MsoListParagraph" : on les garde comme paragraphes
    const walk = node => {
      for (const c of Array.from(node.childNodes)) {
        if (c.nodeType === 8) { c.remove(); continue; }
        if (c.nodeType !== 1) continue;
        if (c.hasAttribute('data-pl-artifact')) { c.remove(); continue; }
        const tag = c.tagName;
        if (['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'XML', 'O:P', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'SVG', 'MATH'].includes(tag) || tag.includes(':')) {
          if (tag === 'O:P' || tag.includes(':')) c.replaceWith(...c.childNodes); else c.remove();
          continue;
        }
        walk(c);
        if (!this.TAGS.has(tag)) { c.replaceWith(...c.childNodes); continue; }
        // <font color face> : lu AVANT le tri des attributs (sinon la couleur collée était perdue)
        const fontAttrs = tag === 'FONT' ? { color: c.getAttribute('color'), face: c.getAttribute('face') } : null;
        // Google Docs enveloppe tout dans <b style="font-weight:normal"> : ce n'est pas du gras
        if ((tag === 'B' || tag === 'STRONG') && /^(normal|[1-5]00)$/.test((c.style.fontWeight || '').trim())) {
          const sp = doc.createElement('span'); sp.setAttribute('style', c.getAttribute('style') || ''); sp.style.fontWeight = '';
          sp.append(...c.childNodes); c.replaceWith(sp);
          const keep = [];
          for (const prop of this.STYLES) { const v = sp.style.getPropertyValue(prop); if (v && !/mso-|expression|url\(/i.test(v)) keep.push(`${prop}:${v}`); }
          if (keep.length) sp.setAttribute('style', keep.join(';')); else sp.removeAttribute('style');
          continue;
        }
        // attributs
        for (const a of Array.from(c.attributes)) {
          const n = a.name.toLowerCase();
          if (n === 'style') {
            const keep = [];
            for (const prop of this.STYLES) { const v = c.style.getPropertyValue(prop); if (v && !/mso-|expression|url\(/i.test(v)) keep.push(`${prop}:${v}`); }
            if (keep.length) c.setAttribute('style', keep.join(';')); else c.removeAttribute('style');
          } else if (n === 'href' && tag === 'A') {
            if (safeUrl(a.value) === null) c.removeAttribute('href');
          } else if (n === 'src' && tag === 'IMG') {
            if (!/^(data:image\/|blob:|https?:)/i.test(a.value)) c.remove();
          } else if (['colspan', 'rowspan', 'start', 'alt', 'width', 'height'].includes(n)) { /* conservé */ }
          else if (n === 'class' && /^(pl-|title$|subtitle$)/.test(a.value)) { /* classes Plume */ }
          else if (/^data-(borders|field|note|x|own|kind|part|cid|author|date|text|initials|pstyle|numid|tblstyle|look|tbdr|band|sect|keepnext|keeplines|widow|pbb)$/.test(n) || n === 'contenteditable' || n === 'id') { /* conservé */ }
          else c.removeAttribute(a.name);
        }
        if (tag === 'FONT') {
          const s = doc.createElement('span');
          if (c.getAttribute('style')) s.setAttribute('style', c.getAttribute('style'));
          if (fontAttrs.color) s.style.color = fontAttrs.color;
          if (fontAttrs.face) s.style.fontFamily = fontAttrs.face;
          s.append(...c.childNodes); c.replaceWith(s);
        }
        if (tag === 'TABLE' && !c.dataset.borders) c.dataset.borders = 'all';
      }
    };
    walk(body);
    return body.innerHTML;
  }
};
