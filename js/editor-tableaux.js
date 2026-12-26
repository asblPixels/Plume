/* Tableaux de l’éditeur (Ed) : insertion, lignes, colonnes, fusion, styles, ombrage. Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdTableaux = {
  insertTable(rows, cols) {
    const w = Math.floor(this.contentWidth() / cols);
    let h = `<table data-borders="all" style="width:${w * cols}px"><colgroup>${`<col style="width:${w}px">`.repeat(cols)}</colgroup><tbody>`;
    for (let r = 0; r < rows; r++) h += '<tr>' + '<td><p><br></p></td>'.repeat(cols) + '</tr>';
    h += '</tbody></table><p><br></p>';
    const id = 'tbl' + uid();
    this.insertHTML(h.replace('<table ', `<table data-new="${id}" `));
    // curseur dans la première cellule, comme dans les traitements de texte habituels
    const t = this.editor.querySelector(`table[data-new="${id}"]`);
    if (t) {
      t.removeAttribute('data-new');
      const r = document.createRange(); r.selectNodeContents(t.querySelector('td p') || t.querySelector('td')); r.collapse(true);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); this.lastRange = r;
      this.commit();
    }
  },
  cellCtx() {
    const r = this.lastRange;
    if (!r) return null;
    const n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    const td = n.closest('td,th');
    if (!td || !this.editor.contains(td)) return null;
    const tr = td.parentElement, table = td.closest('table');
    return { td, tr, table, ci: Array.from(tr.cells).indexOf(td), ri: Array.from(table.rows).indexOf(tr) };
  },
  tableOp(op) {
    const c = this.cellCtx();
    if (!c) { toast('Placez d’abord le curseur dans un tableau.'); return; }
    const { td, tr, table, ci } = c;
    const newCell = () => el('td', { html: '<p><br></p>' });
    switch (op) {
      case 'rowAbove': case 'rowBelow': {
        const nr = el('tr');
        let cols = 0; for (const cell of tr.cells) cols += cell.colSpan || 1;
        for (let i = 0; i < cols; i++) nr.append(newCell());
        op === 'rowAbove' ? tr.before(nr) : tr.after(nr);
        break;
      }
      case 'colLeft': case 'colRight': {
        for (const row of table.rows) {
          const ref = row.cells[Math.min(ci, row.cells.length - 1)];
          if (!ref) { row.append(newCell()); continue; }
          op === 'colLeft' ? ref.before(newCell()) : ref.after(newCell());
        }
        this.redistribute(table);
        break;
      }
      case 'delRow': {
        const near = tr.nextElementSibling || tr.previousElementSibling;
        tr.remove();
        if (!table.rows.length) { this._caretAfter(table); table.remove(); }
        else if (near && near.cells[0]) this._caretIn(near.cells[Math.min(ci, near.cells.length - 1)]);
        break;
      }
      case 'delCol':
        for (const row of Array.from(table.rows)) { const cell = row.cells[Math.min(ci, row.cells.length - 1)]; if (cell) cell.remove(); if (!row.cells.length) row.remove(); }
        if (!table.rows.length) { this._caretAfter(table); table.remove(); }
        else { this.redistribute(table); const row = table.rows[Math.min(c.ri, table.rows.length - 1)]; if (row && row.cells.length) this._caretIn(row.cells[Math.min(ci, row.cells.length - 1)]); }
        break;
      case 'delTable': this._caretAfter(table); table.remove(); break;
      case 'mergeRight': {
        const next = tr.cells[ci + 1];
        if (next) { td.colSpan = (td.colSpan || 1) + (next.colSpan || 1); td.append(...next.childNodes); next.remove(); }
        break;
      }
      case 'split': {
        if ((td.colSpan || 1) > 1) { const n = td.colSpan; td.colSpan = 1; for (let i = 1; i < n; i++) td.after(newCell()); }
        break;
      }
      case 'borders': table.dataset.borders = table.dataset.borders === 'none' ? (table.dataset.tblstyle ? 'style' : 'all') : 'none'; delete table.dataset.tbdr; break;
      case 'header': tr.dataset.header ? delete tr.dataset.header : (tr.dataset.header = '1'); break;
      case 'distribute': this.redistribute(table, true); break;
      case 'vtop': case 'vmiddle': case 'vbottom': td.style.verticalAlign = op.slice(1) === 'top' ? '' : op.slice(1); break;
    }
    if (table.isConnected) TableStyles.apply(table);   // bandes, ligne des totaux… suivent la nouvelle structure
    this.changed(false);
    this.onSelection && this.onSelection();
  },
  /** Curseur au début d'une cellule */
  _caretIn(cell) {
    if (!cell) return;
    const r = document.createRange(); r.selectNodeContents(cell.querySelector('p') || cell); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.lastRange = r;
  },
  /** Curseur juste après un élément qui va disparaître (tableau supprimé) */
  _caretAfter(node) {
    let next = node.nextElementSibling;
    if (!next || !/^(P|H[1-6]|LI|BLOCKQUOTE|PRE|DIV)$/.test(next.tagName)) { next = el('p', { html: '<br>' }); node.after(next); }
    const r = document.createRange(); r.selectNodeContents(next); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.lastRange = r;
  },
  redistribute(table) {
    let cols = 0; for (const cell of table.rows[0].cells) cols += cell.colSpan || 1;
    const total = Math.min(this.contentWidth(), table.getBoundingClientRect().width / this.zoom || this.contentWidth());
    const w = Math.floor(total / cols);
    let cg = table.querySelector('colgroup');
    if (!cg) { cg = el('colgroup'); table.prepend(cg); }
    cg.innerHTML = `<col style="width:${w}px">`.repeat(cols);
    table.style.width = w * cols + 'px';
  },
  /** Applique un style de tableau de la galerie ('' : aucun style) */
  setTableStyle(id) {
    const c = this.cellCtx();
    if (!c) { toast('Placez d’abord le curseur dans un tableau.'); return; }
    const T = c.table;
    if (id) {
      T.dataset.tblstyle = id;
      if (T.dataset.look == null) T.dataset.look = TableStyles.DEFAULT_LOOK;
      T.dataset.borders = 'style';
      delete T.dataset.tbdr;
    } else {
      delete T.dataset.tblstyle;
      T.dataset.borders = 'all';
      delete T.dataset.tbdr;
    }
    TableStyles.apply(T);
    this.changed(false);
    this.onSelection && this.onSelection();
  },
  /** Coche / décoche une option de style (ligne d'en-tête, bandes…) */
  setTableLook(key, on) {
    const c = this.cellCtx();
    if (!c) { toast('Placez d’abord le curseur dans un tableau.'); return; }
    const T = c.table;
    const look = TableStyles.parseLook(T.dataset.look);
    look[key] = on === undefined ? !look[key] : !!on;
    T.dataset.look = TableStyles.lookString(look);
    TableStyles.apply(T);
    this.changed(false);
    this.onSelection && this.onSelection();
  },
  cellShade(color) {
    const c = this.cellCtx();
    if (!c) { toast('Placez d’abord le curseur dans un tableau.'); return; }
    c.td.style.backgroundColor = color || '';
    this.changed(false);
  },
};
