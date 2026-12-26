/* Saisie de l’éditeur (Ed) : clavier, souris, collage, glisser-déposer, cases à cocher et listes Word. Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdSaisie = {
  toggleWordCheckbox(checkbox) {
    if (this.editor.contentEditable === 'false' || checkbox.getAttribute('aria-disabled') === 'true') return;
    const checked = checkbox.getAttribute('aria-checked') !== 'true';
    const code = checked ? checkbox.dataset.sdtCheckedCode : checkbox.dataset.sdtUncheckedCode;
    const font = checked ? checkbox.dataset.sdtCheckedFont : checkbox.dataset.sdtUncheckedFont;
    const glyph = /^[a-f0-9]{4}$/i.test(code || '') ? String.fromCharCode(parseInt(code, 16)) : (checked ? '☒' : '☐');
    checkbox.setAttribute('aria-checked', String(checked));
    const span = document.createElement('span');
    if (font) span.style.fontFamily = JSON.stringify(font);
    span.textContent = glyph;
    checkbox.replaceChildren(span);
    this.changed(false);
  },
  async chooseWordDropdown(control) {
    if (control.getAttribute('aria-disabled') === 'true' || this.editor.contentEditable === 'false') return;
    const docId = App.docId;
    const choices = JSON.parse(control.dataset.sdtChoices || '[]');
    const select = el('select', { 'aria-label': 'Valeur du champ Word' },
      choices.map(({ value, label }, index) => el('option', { value: String(index) }, label ?? value)));
    const current = choices.findIndex(({ value }) => value === control.dataset.sdtLastValue);
    if (current >= 0) select.selectedIndex = current;
    const confirmed = await dialog({ title: control.dataset.sdtAlias || 'Liste déroulante Word', body: select,
      buttons: [{ label: 'Annuler', value: false }, { label: 'Valider', value: true, primary: true }] });
    const choice = choices[select.selectedIndex];
    if (!confirmed || !choice || docId !== App.docId || !this.editor.contains(control) ||
        this.editor.contentEditable === 'false') return;
    control.dataset.sdtLastValue = choice.value;
    delete control.dataset.sdtPlaceholderText;
    control.textContent = choice.label ?? choice.value;
    this.changed(false);
  },
  onClick(e) {
    const dropdown = e.target.closest('.pl-sdt-dropdown');
    if (dropdown) { e.preventDefault(); this.chooseWordDropdown(dropdown); return; }
    const checkbox = e.target.closest('.pl-sdt-checkbox');
    if (checkbox) { e.preventDefault(); this.toggleWordCheckbox(checkbox); return; }
    if (e.target.tagName === 'IMG') { this.selectImage(e.target); const r = document.createRange(); r.selectNode(e.target); const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.lastRange = r; }
    else this.selectImage(null);
    const isl = e.target.closest('.pl-island');
    if (isl) { if (typeof Ilots !== 'undefined') Ilots.click(isl, e); else this.islandInfo(isl); return; }
    const cref = e.target.closest('.pl-cref');
    if (cref) { App.openNav('comments'); Comments.goto(cref.dataset.cid); return; }
    const fn = e.target.closest('.pl-fn');
    if (fn) this.editFootnote(fn);
    if (e.target.classList.contains('toc-upd')) { e.preventDefault(); this.insertToc(); }
    const a = e.target.closest('a[href]');
    if (a && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const h = safeUrl(a.getAttribute('href'));
      if (!h) return;
      if (h.startsWith('#')) { const t = document.getElementById(h.slice(1)); if (t) t.scrollIntoView({ block: 'center' }); }
      else window.open(h, '_blank', 'noopener');
    }
    const tl = e.target.closest('.toc-line');
    if (tl && tl.dataset.target && (e.ctrlKey || e.metaKey)) { const t = document.getElementById(tl.dataset.target); t && t.scrollIntoView({ block: 'center' }); }
  },

  onKeyDown(e) {
    const dropdown = e.target.closest('.pl-sdt-dropdown');
    if (dropdown && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      this.chooseWordDropdown(dropdown);
      return;
    }
    const checkbox = e.target.closest('.pl-sdt-checkbox');
    if (checkbox) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.toggleWordCheckbox(checkbox);
      }
      return;
    }
    // Effacement près d'un saut de page en milieu de paragraphe : on retire d'abord les artefacts
    if ((e.key === 'Backspace' || e.key === 'Delete') && this.editor.querySelector('span[data-pl-artifact]')) {
      const r = this.range();
      const b = r && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement).closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div,td');
      if (!r || !r.collapsed || (b && b.querySelector('span[data-pl-artifact]'))) { this.stripArtifacts(); this.relayout(); }
    }
    // Tabulation : insère une tabulation (ou change de niveau dans une liste / cellule suivante)
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) {
      const c = this.cellCtx();
      const bl = this.selectedBlocks();
      e.preventDefault();
      if (bl.length && bl[0].tagName === 'LI') { this.exec(e.shiftKey ? 'outdent' : 'indent'); return; }
      if (c) {
        const cells = $$('td,th', c.table);
        let i = cells.indexOf(c.td) + (e.shiftKey ? -1 : 1);
        if (i >= cells.length) { this.tableOp('rowBelow'); i = cells.indexOf(c.td) + 1; }
        const t = $$('td,th', c.table)[Math.max(0, i)];
        if (t) { const r = document.createRange(); r.selectNodeContents(t); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.lastRange = r; }
        return;
      }
      if (!e.shiftKey) { document.execCommand('insertHTML', false, '<span class="pl-tab">\t</span>&#8203;'); this.afterCmd(); }
      return;
    }
    // Supprimer une image sélectionnée
    if ((e.key === 'Delete' || e.key === 'Backspace') && $('img.sel-img', this.editor)) {
      e.preventDefault(); $('img.sel-img', this.editor).remove(); this.selectImage(null); this.changed(false);
    }
  },

  onPaste(e) {
    const cd = e.clipboardData;
    if (!cd) return;
    const files = Array.from(cd.files || []).filter(f => f.type.startsWith('image/'));
    const html = cd.getData('text/html');
    // Word et Excel joignent une image de la sélection au texte : le texte (HTML) passe en premier,
    // l'image seule n'est collée que si le presse-papiers ne contient rien d'autre.
    if (files.length && !Sanitize.hasText(html)) { e.preventDefault(); files.forEach(f => this.insertImageFile(f)); return; }
    if (html) { e.preventDefault(); this.insertCleanHTML(html); return; }
    // texte brut : une ligne = un paragraphe (en suivi des modifications, Track s'en charge)
    const text = cd.getData('text/plain');
    if (text && !(typeof Track !== 'undefined' && Track.on)) { e.preventDefault(); this.insertPlainText(text); }
  },
  /** Insère du HTML collé, nettoyé (Word, Google Docs, pages web) */
  insertCleanHTML(html) {
    const clean = Sanitize.html(html);
    if (!clean.trim()) return;
    this.focus();
    document.execCommand('insertHTML', false, clean);
    if (/data-tblstyle/.test(clean)) TableStyles.applyAll(this.editor);
    this.afterCmd();
  },
  /** Texte brut : une ligne = un paragraphe */
  insertPlainText(t) {
    t = String(t || '').replace(/\r\n?/g, '\n');
    if (!t) return;
    if (!t.includes('\n')) { this.insertText(t); return; }
    this.insertHTML(t.split('\n').map(l => `<p>${htmlEsc(l).replace(/\t/g, '<span class="pl-tab">\t</span>') || '<br>'}</p>`).join(''));
  },
  /** Bouton « Coller » du ruban : texte mis en forme si le navigateur le permet, sinon texte brut */
  async pasteFromClipboard() {
    const cb = navigator.clipboard;
    try {
      if (cb && cb.read) {
        const items = await cb.read();
        for (const it of items) if (it.types.includes('text/html')) {
          const h = await (await it.getType('text/html')).text();
          if (Sanitize.hasText(h)) { this.insertCleanHTML(h); return; }
        }
        for (const it of items) { const t = it.types.find(x => x.startsWith('image/')); if (t) { const b = await it.getType(t); await this.insertImageFile(new File([b], 'image.' + t.split('/')[1], { type: t })); return; } }
        for (const it of items) if (it.types.includes('text/plain')) { this.insertPlainText(await (await it.getType('text/plain')).text()); return; }
        toast('Le presse-papiers est vide.');
        return;
      }
      this.insertPlainText(await cb.readText());
    } catch { toast('Utilisez <b>Ctrl+V</b> pour coller (le navigateur bloque l’accès au presse-papiers).'); }
  },
  onDrop(e) {
    const files = Array.from(e.dataTransfer.files || []);
    if (!files.length) return;
    e.preventDefault();
    const docx = files.find(f => !f.type.startsWith('image/') || /\.(pdf)$/i.test(f.name));
    if (docx && this.onOpenFile) { this.onOpenFile(docx); return; }
    const pos = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    if (pos) { const s = getSelection(); s.removeAllRanges(); s.addRange(pos); this.lastRange = pos; }
    files.filter(f => f.type.startsWith('image/')).forEach(f => this.insertImageFile(f));
  },
};
