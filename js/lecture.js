/* =====================================================================
   Plume — aides à la lecture
   V8-03 Règle de lecture : une bande claire suit la ligne lue (souris ou curseur),
   le reste de la page est légèrement voilé. Aucune modification du document.
   ===================================================================== */
'use strict';

const Lecture = {
  on: false,
  bande: null,
  basculer(force) {
    this.on = typeof force === 'boolean' ? force : !this.on;
    if (this.on && !this.bande) {
      this.bande = el('div', { id: 'regleLecture', 'aria-hidden': 'true' }, [el('div', { class: 'rl-haut' }), el('div', { class: 'rl-ligne' }), el('div', { class: 'rl-bas' })]);
      document.body.append(this.bande);
      this._move = e => this.placer(e.clientY);
      this._caret = () => { const s = getSelection(); if (!s.rangeCount) return; const r = s.getRangeAt(0).getClientRects()[0]; if (r) this.placer(r.top + r.height / 2); };
    }
    if (this.bande) this.bande.hidden = !this.on;
    const zone = $('#sheet') || document;
    if (this.on) { zone.addEventListener('pointermove', this._move); document.addEventListener('keyup', this._caret); this._caret(); }
    else if (this._move) { zone.removeEventListener('pointermove', this._move); document.removeEventListener('keyup', this._caret); }
    if (typeof Ribbon !== 'undefined' && Ribbon.refresh) Ribbon.refresh();
    return this.on;
  },
  /** y : position écran (px) du centre de la ligne lue */
  placer(y) {
    if (!this.bande || !Number.isFinite(y)) return;
    const h = Math.max(30, Math.round(parseFloat(getComputedStyle(Ed.editor).fontSize || '16') * 2.1));
    this.bande.style.setProperty('--rl-y', Math.round(y - h / 2) + 'px');
    this.bande.style.setProperty('--rl-h', h + 'px');
  }
};
window.Lecture = Lecture;
