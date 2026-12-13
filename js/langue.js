/* =====================================================================
   Plume — langue de l'interface (V9-08) : français, néerlandais, allemand, anglais
   Le français reste la langue des sources. Les fichiers lang/nl.json, lang/de.json
   et lang/en.json associent le texte français exact à sa traduction.
   Si une autre langue est choisie, les textes de l'interface (nœuds texte, title,
   placeholder, aria-label, alt, data-tip) sont traduits au démarrage, puis à chaque
   ajout (MutationObserver). Le contenu du document n'est jamais touché : zone
   d'édition, en-têtes et pieds, notes, pages PDF, champs de saisie.
   Choix dans Fichier › Options (gardé sur l'appareil) ; sinon langue du navigateur
   (nl, de ou en), sinon français. Un réglage explicite prime.
   Outil : node outils/langues.js --check (textes sans traduction).
   ===================================================================== */
'use strict';

const Langue = {
  KEY: 'plume-langue',
  NOMS: { fr: 'Français', nl: 'Nederlands', de: 'Deutsch', en: 'English' },
  ATTRS: ['title', 'placeholder', 'aria-label', 'alt', 'data-tip', 'data-tip-title', 'data-tip-src'],
  /* zones de contenu : jamais traduites */
  /* .about-news : notes de version lues dans docs/, en français */
  SKIP: '#editor, #pagesLayer, #notesArea, .hf, #printHeader, #printFooter, .pe-pages, .pe-scroll, .pe-page, #npBody .np-item, .np-tpl, [contenteditable="true"], textarea, script, style, svg, #docTitle, .about-news, [data-pas-traduire]',
  AIDE: { auto: 'Suit la langue de votre navigateur ou de votre ordinateur (néerlandais, allemand ou anglais), sinon le français.',
    fr: 'Affiche les menus, les boutons et les fenêtres de Plume en français.', nl: 'Affiche les menus, les boutons et les fenêtres de Plume en néerlandais.',
    de: 'Affiche les menus, les boutons et les fenêtres de Plume en allemand.', en: 'Affiche les menus, les boutons et les fenêtres de Plume en anglais.' },
  code: 'fr', tab: null, rev: null, motifs: [], obs: null,
  orig: new WeakMap(), ecrit: new WeakMap(), origA: new WeakMap(),

  /** Langue réglée explicitement ('' si automatique) */
  reglee() { try { const v = localStorage.getItem(this.KEY) || ''; return this.NOMS[v] ? v : ''; } catch { return ''; } },
  /** Langue du navigateur si Plume la connaît (nl, de, en), sinon français.
      Navigateur automatisé sans écran (tests) : français, sauf réglage explicite. */
  auto() {
    if (/HeadlessChrome/.test(navigator.userAgent || '')) return 'fr';
    const l = String(navigator.language || 'fr').slice(0, 2).toLowerCase();
    return ['nl', 'de', 'en'].includes(l) ? l : 'fr';
  },
  choisie() { return this.reglee() || this.auto(); },

  async init() {
    await this.charger(this.choisie());
  },
  /** Change la langue (code, ou '' pour automatique) et la garde sur l'appareil */
  async choisir(code) {
    try { if (code) localStorage.setItem(this.KEY, code); else localStorage.removeItem(this.KEY); } catch { /* réglage pour cette session */ }
    await this.charger(code || this.auto());
  },
  async charger(code) {
    let tab = null;
    if (code !== 'fr') {
      try {
        const r = await fetch('lang/' + code + '.json', { cache: 'no-cache' });
        if (!r.ok) throw new Error(r.status);
        tab = await r.json();
      } catch (e) { console.warn(`Plume : lang/${code}.json indisponible`, e); code = 'fr'; }
    }
    this.code = code;
    this.preparer(tab);
    document.documentElement.dataset.langueUi = code;
    this.tout(document.body);
    if (tab) this.observer(); else if (this.obs) { this.obs.disconnect(); this.obs = null; }
    document.dispatchEvent(new CustomEvent('plume-langue', { detail: code }));
  },
  preparer(tab) {
    this.tab = tab; this.rev = null; this.motifs = [];
    if (!tab) return;
    this.rev = {};
    for (const [fr, tr] of Object.entries(tab)) {
      if (!tr) continue;
      if (this.rev[tr] == null) this.rev[tr] = fr;
      if (/\{[1-9a-c]\}/.test(fr)) this.motifs.push([this.motif(fr), tr, fr, this.motif(tr)]);
    }
  },

  /** Motif « Page {1} sur {2} », « Onglet {a} » : {1}…{9} = nombre, {a}…{c} = texte */
  motif(s) {
    return new RegExp('^' + s.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{([1-9])\}/g, '(?<v$1>\\d[\\d .,]*?)').replace(/\{([a-c])\}/g, '(?<v$1>.+?)') + '$');
  },
  remplir(modele, x, trad) { return modele.replace(/\{([1-9a-c])\}/g, (_, i) => { const v = x.groups['v' + i]; return v == null ? '' : /[a-c]/.test(i) ? trad(v) : v; }); },

  /* ---------- Traduction d'un texte ---------- */
  /** Texte français → langue choisie (inchangé si inconnu) */
  t(s) {
    if (!this.tab || !s || typeof s !== 'string') return s;
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m[2] || !/[A-Za-zÀ-ÿ]/.test(m[2])) return s;
    const r = this.cle(m[2]);
    return r == null ? s : m[1] + r + m[3];
  },
  cle(c) {
    const T = this.tab;
    if (T[c]) return T[c];
    // raccourci clavier entre parenthèses : « Quitter Plume (Ctrl+Q) »
    let m = c.match(/^(.*?)\s*\(([^()]*(?:Ctrl|Alt|Maj|F\d+|Échap)[^()]*)\)$/);
    if (m) { const r = this.cle(m[1]); if (r != null) return r + ' (' + this.kbd(m[2]) + ')'; }
    // ponctuation finale : « Police… », « Nom : »
    m = c.match(/^(.*?)(\s*:|…|\.\.\.)$/);
    if (m && T[m[1]]) return T[m[1]] + (m[2].trim() === ':' ? ':' : m[2]);
    // motifs avec valeurs : « Page {1} sur {2} »
    for (const [re, tr] of this.motifs) {
      const x = c.match(re);
      if (x) return this.remplir(tr, x, v => this.cle(v) || v);
    }
    return null;
  },
  /** Raccourci : Maj → Shift, Échap → Esc… (touches présentes dans la table) */
  kbd(k) { return k.split(/(\+|\s+ou\s+|,\s*)/).map(p => (this.tab[p] || p)).join(''); },
  /** Texte traduit → texte français d'origine (info-bulles : les textes sont rangés en français) */
  fr(s) {
    if (!this.rev || !s || typeof s !== 'string') return s;
    const c = s.trim();
    if (this.rev[c] != null) return this.rev[c];
    const m = c.match(/^(.*?)\s*\(([^()]+)\)$/);
    if (m && this.rev[m[1]] != null) {
      const k = m[2].split(/(\+)/).map(p => { const f = this.rev[p]; return f != null && /^(Maj|Échap|Entrée|Espace|Suppr|Retour arrière|ou)$/.test(f) ? f : p; }).join('');
      return this.rev[m[1]] + ' (' + k + ')';
    }
    for (const [, , fr, re] of this.motifs) {
      const x = c.match(re);
      if (x) return this.remplir(fr, x, v => this.fr(v));
    }
    return s;
  },

  /* ---------- Traduction du DOM ---------- */
  exclu(e) { return !!(e && e.closest && e.closest(this.SKIP)); },
  texte(n) {
    const cur = n.nodeValue;
    let src = cur;
    if (this.ecrit.get(n) === cur && this.orig.has(n)) src = this.orig.get(n); else this.orig.set(n, src = this.fr(cur));   // texte déjà traduit recopié : on retrouve le français
    const out = this.t(src);
    this.ecrit.set(n, out);
    if (out !== cur) n.nodeValue = out;
  },
  attr(e, a) {
    const cur = e.getAttribute(a);
    if (cur == null) return;
    let o = this.origA.get(e);
    if (!o) { o = {}; this.origA.set(e, o); }
    let src = cur;
    if (o['=' + a] === cur && o[a] != null) src = o[a]; else o[a] = src = this.fr(cur);
    const out = this.t(src);
    o['=' + a] = out;
    if (out !== cur) e.setAttribute(a, out);
  },
  element(e) {
    for (const a of this.ATTRS) if (e.hasAttribute(a)) this.attr(e, a);
  },
  /** Traduit (ou remet en français) tout un sous-arbre */
  tout(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (!this.exclu(root.parentElement)) this.texte(root); return; }
    if (root.nodeType !== 1 || this.exclu(root)) return;
    this.element(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.nodeType === 1 && n.matches(this.SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    let n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) this.texte(n); else this.element(n); }
  },
  observer() {
    if (this.obs) return;
    this.obs = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.isConnected) this.tout(n); });
        else if (m.type === 'characterData') { if (!this.exclu(m.target.parentElement)) this.texte(m.target); }
        else if (m.type === 'attributes' && !this.exclu(m.target)) this.attr(m.target, m.attributeName);
      }
    });
    this.obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: this.ATTRS });
  },

  /* ---------- Fichier › Options ---------- */
  bloc() {
    const actuel = this.reglee();
    const opts = [['', 'Automatique (langue du navigateur)'], ...Object.entries(this.NOMS)];
    return el('section', { class: 'pref-bloc', id: 'prefLangueUi' }, [
      el('h2', {}, ['Langue de l’interface']),
      el('p', { class: 'pref-aide' }, ['Langue des menus, des boutons et des fenêtres de Plume. Vos documents ne sont pas traduits.']),
      el('div', { class: 'pref-choix', role: 'radiogroup', 'aria-label': 'Langue de l’interface' }, opts.map(([k, lib]) => el('button', {
        class: 'pref-opt' + (k === actuel ? ' on' : ''), role: 'radio', 'aria-checked': String(k === actuel), 'data-langue': k || 'auto',
        'data-tip': this.AIDE[k || 'auto'],
        onclick: async e => {
          const b = e.currentTarget;
          b.parentNode.querySelectorAll('.pref-opt').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
          await this.choisir(k);
        }
      }, [k ? el('span', { 'data-pas-traduire': '' }, [lib]) : lib])))   // « Français », « Nederlands »… restent dans leur langue
    ]);
  }
};
if (typeof module !== 'undefined' && module.exports) module.exports = Langue;   // outils/langues.js, tests node
else {
  window.Langue = Langue;
  /* Info-bulles : les textes sont rangés par libellé français ; on retrouve le libellé d'origine. */
  if (typeof Tips !== 'undefined') {
    const vis = Tips.visibleText, lab = Tips.labelOf;
    Tips.visibleText = function (e) { return Langue.fr(vis.call(this, e)); };
    Tips.labelOf = function (e) { return Langue.fr(lab.call(this, e)); };
  }
  Langue.init();
}
