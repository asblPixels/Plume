/* =====================================================================
   Plume — aide intégrée (feuille de route V8-04)
   - un « ? » par groupe du ruban : explique chaque bouton du groupe
     (textes des infobulles) et « Montrer » le fait clignoter à sa place ;
   - visite guidée en quatre étapes à la première ouverture (et Aide › Visite guidée).
   ===================================================================== */
'use strict';

const Aide = {
  /* ---------- « ? » d'un groupe du ruban ---------- */
  groupe(grp) {
    const nom = (grp.querySelector('.rgroup-label') || {}).firstChild?.textContent || 'ce groupe';
    const boutons = [...grp.querySelectorAll('.rgroup-body button, .rgroup-body select, .rgroup-body input, button.launcher')];
    const vus = new Set(), lignes = [];
    for (const b of boutons) {
      const t = typeof Tips !== 'undefined' ? Tips.resolve(b) : null;
      if (!t || !t.desc) continue;
      const cle = (t.title || '') + t.desc; if (vus.has(cle) || lignes.length >= 24) continue; vus.add(cle);
      lignes.push(el('li', { class: 'aide-item' }, [
        el('div', {}, [el('b', {}, [t.title || Tips.labelOf(b)]), t.kbd ? el('kbd', {}, [t.kbd]) : null, el('br'), el('span', {}, [t.desc])]),
        el('button', { class: 'btn aide-montrer', type: 'button', onclick: () => { document.querySelectorAll('.dlg-back').forEach(d => d.remove()); this.montrer(b); } }, ['Montrer'])
      ]));
    }
    dialog({ title: 'Aide : ' + nom, width: 560, body: el('div', { class: 'aide-groupe' }, [
      el('p', { class: 'pref-aide' }, ['Chaque bouton de ce groupe, et à quoi il sert. « Montrer » le fait clignoter à sa place.']),
      el('ul', {}, lignes)
    ]) });
    return lignes.length;
  },
  /** Mini-animation : le bouton clignote trois fois, puis son infobulle s'affiche. */
  montrer(b) {
    if (!b) return;
    b.scrollIntoView({ block: 'nearest', inline: 'center' });
    b.classList.remove('aide-flash'); void b.offsetWidth; b.classList.add('aide-flash');
    setTimeout(() => { b.classList.remove('aide-flash'); if (typeof Tips !== 'undefined' && Tips.show) Tips.show(b, 'keyboard'); }, 1500);
  },
  /** Ajoute le « ? » à chaque groupe du ruban (appelé après la construction du ruban). */
  equiper(root = document) {
    // F1 (comme Office) : aide du groupe survolé ou du bouton qui a le focus ; ailleurs, la visite guidée
    if (!this._f1) {
      this._f1 = true;
      document.addEventListener('pointerover', e => { const g = e.target.closest && e.target.closest('#ribbon .rgroup'); if (g) this._survol = g; });
      document.addEventListener('keydown', e => {
        if (e.key !== 'F1' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.dlg-back, #visite')) return;
        e.preventDefault();
        const g = (document.activeElement && document.activeElement.closest('#ribbon .rgroup')) || (this._survol && this._survol.matches(':hover') ? this._survol : null);
        if (g) this.groupe(g); else this.visite();
      });
    }
    root.querySelectorAll('#ribbon .rgroup').forEach(g => {
      if (g.querySelector('.rgroup-aide')) return;
      g.append(el('button', { class: 'rgroup-aide', type: 'button', 'aria-label': 'Aide sur ce groupe', onmousedown: e => e.preventDefault(), onclick: () => this.groupe(g) }, ['?']));
    });
  },

  /* ---------- Visite guidée (4 étapes) ---------- */
  ETAPES: [
    { sel: '#tabbar .tab.file', titre: 'Fichier', texte: 'Ouvrir un document, l’enregistrer (Ctrl+S), l’imprimer ou l’envoyer en PDF : tout commence ici.' },
    { sel: '#ribbon', titre: 'Le ruban', texte: 'Les onglets rangent les outils : Accueil pour la mise en forme, Insertion pour les images et tableaux… Survolez un bouton pour savoir à quoi il sert ; le bouton « ? » d’un groupe explique tous ses boutons.' },
    { sel: '#cmdSearchWrap', titre: 'Rechercher une commande', texte: 'Vous ne trouvez pas un outil ? Tapez ce que vous voulez faire ici, par exemple « tableau » ou « marge » (Alt+Q).' },
    { sel: '#tabbar .tab[data-tab=aide]', titre: 'Aide', texte: 'Cette visite, le guide complet, les raccourcis et les nouveautés sont toujours dans l’onglet Aide. Bonne écriture !' }
  ],
  visite(i = 0) {
    this.fermerVisite();
    const e = this.ETAPES[i], cible = e && document.querySelector(e.sel);
    if (!e) return;
    if (!cible || !cible.getClientRects().length) return this.visite(i + 1);
    const r = cible.getBoundingClientRect(), n = this.ETAPES.length;
    const spot = el('div', { class: 'visite-spot', style: `left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px` });
    const fin = i === n - 1;
    const bulle = el('div', { class: 'visite-bulle', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Visite guidée, étape ' + (i + 1) + ' sur ' + n }, [
      el('div', { class: 'visite-num' }, ['Étape ' + (i + 1) + ' sur ' + n]),
      el('h3', {}, [e.titre]), el('p', {}, [e.texte]),
      el('div', { class: 'visite-btns' }, [
        fin ? null : el('button', { class: 'btn', type: 'button', id: 'visitePasser', onclick: () => this.fermerVisite() }, ['Passer']),
        i > 0 ? el('button', { class: 'btn', type: 'button', id: 'visitePrec', onclick: () => this.visite(i - 1) }, ['Précédent']) : null,
        fin ? el('button', { class: 'btn', type: 'button', id: 'visiteGuide', onclick: () => { this.fermerVisite(); Guide.open(); } }, ['Guide complet']) : null,
        el('button', { class: 'btn primary', type: 'button', id: 'visiteSuiv', onclick: () => fin ? this.fermerVisite() : this.visite(i + 1) }, [fin ? 'Terminer' : 'Suivant'])
      ])
    ]);
    const voile = el('div', { id: 'visite' }, [spot, bulle]);
    document.body.append(voile);
    // bulle sous la cible si la place le permet, sinon au-dessus ; jamais hors de l'écran
    const bw = Math.min(360, innerWidth - 24); bulle.style.width = bw + 'px';
    const bh = bulle.offsetHeight, dessous = r.bottom + 14 + bh < innerHeight;
    bulle.style.left = Math.max(12, Math.min(innerWidth - bw - 12, r.left)) + 'px';
    bulle.style.top = (dessous ? r.bottom + 14 : Math.max(12, r.top - bh - 14)) + 'px';
    this._esc = ev => { if (ev.key === 'Escape') this.fermerVisite(); };
    document.addEventListener('keydown', this._esc);
    $('#visiteSuiv').focus();
  },
  fermerVisite() {
    const v = document.getElementById('visite'); if (v) v.remove();
    if (this._esc) document.removeEventListener('keydown', this._esc);
  }
};
window.Aide = Aide;
