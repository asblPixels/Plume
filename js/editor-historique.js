/* Historique de l’éditeur (Ed) : instantanés, annuler, rétablir, aller à un instantané. Méthodes ajoutées à Ed par editor.js ; l’état (history, hIndex) reste dans Ed. */
'use strict';
const EdHistorique = {
  snapshot() {
    return { html: this.cleanHTML(), header: this.headerHTML, footer: this.footerHTML, sel: this.saveSel(), t: Date.now() };
  },
  commit() {
    clearTimeout(this._typingTimer); this._typingTimer = null;
    const s = this.snapshot();
    const cur = this.history[this.hIndex];
    if (cur && cur.html === s.html && cur.header === s.header && cur.footer === s.footer) { cur.sel = s.sel; return; }
    this.history = this.history.slice(0, this.hIndex + 1);
    this.history.push(s);
    if (this.history.length > 300) this.history.shift();
    this.hIndex = this.history.length - 1;
    this.onHistory && this.onHistory();
  },
  undo() {
    if (this._typingTimer) this.commit();
    if (this.hIndex <= 0) return;
    this.hIndex--; this.applySnap(this.history[this.hIndex]);
  },
  redo() {
    if (this.hIndex >= this.history.length - 1) return;
    this.hIndex++; this.applySnap(this.history[this.hIndex]);
  },
  applySnap(s) {
    this.editor.innerHTML = s.html;
    this.headerHTML = s.header; this.footerHTML = s.footer;
    Array.from(this.pagesLayer.children).forEach((c, i) => this.fillHF(c, i));
    this.restoreSel(s.sel);
    this.relayout();
    this.onChange && this.onChange();
    this.onHistory && this.onHistory();
  },
  /** Revenir à un instantané précis de l'historique (« Revenir à 14 h 32 ») ; Rétablir reste possible */
  goTo(i) {
    if (this._typingTimer) this.commit();
    if (i < 0 || i >= this.history.length || i === this.hIndex) return;
    this.hIndex = i; this.applySnap(this.history[i]);
  },
  canUndo() { return this.hIndex > 0 || !!this._typingTimer; },
  canRedo() { return this.hIndex < this.history.length - 1; },
};
