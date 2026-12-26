/* Statistiques de l’éditeur (Ed) : mots, caractères, paragraphes, pages, mots de la sélection. Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdStatistiques = {
  stats() {
    const text = this.editor.innerText || '';
    const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length;
    return {
      words, chars: text.replace(/\n/g, '').length, charsNoSpace: text.replace(/\s/g, '').length,
      paras: $$('p,h1,h2,h3,h4,h5,h6,li', this.editor).filter(p => p.textContent.trim()).length,
      lines: Math.max(0, text.split('\n').filter(l => l.trim()).length - this.editor.querySelectorAll('span[data-pl-artifact]').length), pages: this.pageCount
    };
  },
  selectionWords() {
    const r = this.lastRange;
    if (!r || r.collapsed) return null;
    return (r.toString().match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length;
  }
};
