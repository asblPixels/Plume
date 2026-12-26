/* Insertions de l’éditeur (Ed) : sauts, sections, colonnes, champs, notes, table des matières. Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdInsertions = {
  pageBreak() {
    this.focus();
    document.execCommand('insertHTML', false, '<hr class="pl-pagebreak" contenteditable="false"><p><br></p>');
    this.afterCmd();
  },
  columnBreak() {
    this.focus();
    document.execCommand('insertHTML', false, '<hr class="pl-colbreak" contenteditable="false"><p><br></p>');
    this.afterCmd();
  },
  /** Saut de section au curseur : type = 'nextPage' | 'continuous' | 'evenPage' | 'oddPage' */
  sectionBreak(type = 'nextPage') {
    this.focus();
    const i = this.curSectIndex();
    const data = JSON.parse(JSON.stringify(this.sections()[i]));
    delete data.first;
    const id = 'sb' + uid();
    document.execCommand('insertHTML', false, `<hr class="pl-section" contenteditable="false" data-new="${id}" data-sect="${htmlEsc(JSON.stringify(data))}"><p><br></p>`);
    const hr = this.editor.querySelector(`hr[data-new="${id}"]`);
    if (hr) {
      hr.removeAttribute('data-new');
      // un marqueur de section est toujours au premier niveau
      if (hr.parentElement !== this.editor) { let t = hr; while (t.parentElement !== this.editor) t = t.parentElement; t.after(hr); if (!hr.nextElementSibling) hr.after(el('p', { html: '<br>' })); }
      this.updateSect(this.sectIndexOf(hr) + 1, s => { s.type = type; });
    }
    this.afterCmd();
  },
  /** Colonnes de la section du curseur : '1' | '2' | '3' | 'left' | 'right' */
  setColumns(kind) {
    const i = this.curSectIndex();
    this.updateSect(i, s => {
      const sp = U.cmToPx(1.25), cw = s.w - s.ml - s.mr, sep = !!(s.cols && s.cols.sep);
      if (kind === '1') s.cols = { n: 1 };
      else if (kind === '2' || kind === '3') s.cols = { n: +kind, space: sp, eq: true, sep };
      else {
        const a = (cw - sp) / 3, b = cw - sp - a;
        s.cols = { n: 2, space: sp, eq: false, sep, list: kind === 'left' ? [{ w: a, space: sp }, { w: b }] : [{ w: b, space: sp }, { w: a }] };
      }
    });
    this.changed(false);
  },
  toggleColSep() { this.updateSect(this.curSectIndex(), s => { s.cols = Object.assign({ n: 1 }, s.cols, { sep: !(s.cols && s.cols.sep) }); }); this.changed(false); },
  contentWidth() { const s = this.curSect(); return this.colsOf(s)[0].w; },
  insertField(kind) {
    this.focus();
    document.execCommand('insertHTML', false, `<span class="pl-field" contenteditable="false" data-field="${kind}">1</span>&#8203;`);
    this.afterCmd();
    this.relayout();
  },
  /** Élément Office conservé : explication + suppression possible */
  async editFootnote(span) {
    const ta = el('textarea', { rows: 4, style: 'width:100%' });
    ta.value = span.dataset.note || '';
    const r = await dialog({ title: 'Note de bas de page', body: ta, buttons: [{ label: 'Supprimer la note', value: 'del' }, { label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 'ok' }] });
    if (r === 'ok') { span.dataset.note = ta.value; this.changed(false); }
    if (r === 'del') { span.remove(); this.changed(false); }
  },
  async insertFootnote() {
    const ta = el('textarea', { rows: 4, style: 'width:100%', placeholder: 'Texte de la note' });
    const r = await dialog({ title: 'Insérer une note de bas de page', body: ta, buttons: [{ label: 'Annuler', value: null }, { label: 'Insérer', primary: true, value: 'ok' }] });
    if (r !== 'ok') return;
    this.focus();
    document.execCommand('insertHTML', false, `<span class="pl-fn" contenteditable="false" data-note="${htmlEsc(ta.value)}">*</span>&#8203;`);
    this.afterCmd();
  },
  /** Table des matières à partir des titres */
  buildToc() {
    const hs = $$('h1:not(.title),h2,h3', this.editor).filter(h => !h.closest('.pl-toc') && h.textContent.trim());
    hs.forEach((h, i) => { if (!h.id) h.id = '_Toc' + uid(); });
    const lines = hs.map(h => `<div class="toc-line toc-l${h.tagName[1]}" data-target="${h.id}"><span class="txt">${htmlEsc(h.textContent.trim())}</span><span class="dots"></span><span class="pg">1</span></div>`).join('');
    return `<div class="pl-toc" contenteditable="false"><button class="toc-upd" type="button">⟳ Mettre à jour la table</button><div class="toc-title">Table des matières</div>${lines || '<div class="toc-line"><span class="txt">Aucun titre : utilisez les styles Titre 1, 2 ou 3.</span></div>'}</div>`;
  },
  insertToc() {
    const existing = $('.pl-toc', this.editor);
    if (existing) { existing.outerHTML = this.buildToc(); this.changed(false); toast('Table des matières <b>mise à jour</b>'); return; }
    this.insertHTML(this.buildToc() + '<p><br></p>');
  },
};
