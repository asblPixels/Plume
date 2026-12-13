/* =====================================================================
   Plume — aides à la lecture
   V8-03 Règle de lecture : une bande claire suit la ligne lue (souris ou curseur),
   le reste de la page est légèrement voilé. Aucune modification du document.
   V9-11 Lecture facilitée : police adaptée (dyslexie), espacement réglable,
   syllabes colorées, règle de lecture d'une ou trois lignes.
   Tout est de l'affichage seul : le fichier enregistré, exporté ou imprimé
   garde sa propre mise en forme (pause pendant les exports et l'impression).
   ===================================================================== */
'use strict';

const Lecture = {
  on: false,
  bande: null,
  KEY: 'plume-lecture',
  DEFAUT: { police: '', espacement: 'normal', syllabes: false, hauteur: 1 },
  POLICES: {
    '': ['Police du document', 'Le document garde sa police.'],
    OpenDyslexic: ['OpenDyslexic', 'Lettres lestées en bas, pensées pour les lecteurs dyslexiques.'],
    Andika: ['Andika', 'Lettres simples et bien distinctes, pour les débutants en lecture.'],
    'Atkinson Hyperlegible': ['Atkinson Hyperlegible', 'Caractères très différenciés, pour la malvoyance.'],
    Lexend: ['Lexend', 'Police large et aérée, conçue pour lire plus facilement.']
  },
  ESPACEMENTS: {
    normal: ['Normal', 'Espacement d’origine du document.'],
    large: ['Large', 'Un peu plus d’espace entre les lettres, les mots et les lignes.'],
    'tres-large': ['Très large', 'Beaucoup d’espace entre les lettres, les mots et les lignes.']
  },

  /* ---------- Réglages (gardés sur l'appareil) ---------- */
  reglages() {
    let v = {};
    try { v = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { v = {}; }
    const r = Object.assign({}, this.DEFAUT, v);
    if (!(r.police in this.POLICES)) r.police = '';
    if (!this.ESPACEMENTS[r.espacement]) r.espacement = 'normal';
    r.syllabes = !!r.syllabes; r.hauteur = r.hauteur === 3 ? 3 : 1;
    return r;
  },
  regler(k, v) {
    const r = this.reglages(); r[k] = v;
    try { localStorage.setItem(this.KEY, JSON.stringify(r)); } catch { /* réglage pour cette session */ }
    this._r = r;
    this.appliquer();
  },
  /** Applique police, espacement et syllabes (au démarrage et à chaque changement) */
  appliquer() {
    const r = this._r || this.reglages(), h = document.documentElement;
    if (r.police) { h.dataset.lfPolice = ''; h.style.setProperty('--lf-police', `"${r.police}", sans-serif`); }
    else { delete h.dataset.lfPolice; h.style.removeProperty('--lf-police'); }
    if (r.espacement !== 'normal') h.dataset.lfEsp = r.espacement; else delete h.dataset.lfEsp;
    this.colorer(r.syllabes);
    if (this.bande && this.on) this._caret && this._caret();
    if (typeof Ed !== 'undefined' && Ed.relayout) Ed.relayout();
    if (typeof Ribbon !== 'undefined' && Ribbon.refresh) Ribbon.refresh();
  },
  init() {
    this._r = this.reglages();
    // impression : le papier garde la mise en forme du document
    addEventListener('beforeprint', () => this._suspendre(true));
    addEventListener('afterprint', () => this._suspendre(false));
    if (this._r.police || this._r.espacement !== 'normal' || this._r.syllabes) this.appliquer();
  },
  actif() { const r = this._r || this.reglages(); return !!(r.police || r.espacement !== 'normal' || r.syllabes); },
  _pause: 0,
  _suspendre(on) {
    this._pause += on ? 1 : -1;
    if (this._pause < 0) this._pause = 0;
    const p = this._pause > 0;
    if (document.documentElement.classList.contains('lf-pause') === p) return;
    document.documentElement.classList.toggle('lf-pause', p);
    if (this.actif() && typeof Ed !== 'undefined' && Ed._layout) Ed._layout();   // pagination recalculée tout de suite
  },
  /** Exécute fn (export) avec l'affichage d'origine du document */
  async sansAffichage(fn) {
    if (!this.actif()) return fn();
    this._suspendre(true);
    try { return await fn(); } finally { this._suspendre(false); }
  },

  /* ---------- Syllabes colorées (CSS Custom Highlight : le texte n'est pas modifié) ---------- */
  VOY: 'aeiouyàâäéèêëîïôöùûüœæ',
  /** Découpe un mot en syllabes écrites (règles scolaires du français) : « chocolat » → cho·co·lat */
  syllabes(mot) {
    const m = String(mot), low = m.toLowerCase(), V = c => this.VOY.includes(c);
    if (m.length < 3) return [m];
    // unités : digrammes consonantiques indissociables (ch, ph, th, gn, qu, gu devant e/i)
    const u = [];
    for (let i = 0; i < low.length;) {
      const d = low.slice(i, i + 2);
      if (/^(ch|ph|th|gn)$/.test(d) || (d === 'qu' && i + 2 < low.length) || (d === 'gu' && /[eéèêiî]/.test(low[i + 2] || ''))) { u.push({ s: i, n: 2, v: false }); i += 2; }
      else { u.push({ s: i, n: 1, v: V(low[i]) }); i += 1; }
    }
    // noyaux vocaliques (voyelles consécutives regroupées)
    const noy = [];
    for (let i = 0; i < u.length; i++) if (u[i].v && (i === 0 || !u[i - 1].v)) noy.push(i);
    if (noy.length < 2) return [m];
    const coupes = [];
    const INSEP = /^[bcdfgkptv][lr]$|^(ch|ph|th)[lr]$/;
    const txt = k => low.slice(u[k].s, u[k].s + u[k].n);
    for (let j = 1; j < noy.length; j++) {
      let fin = noy[j - 1]; while (fin + 1 < u.length && u[fin + 1].v) fin++;   // dernière voyelle du noyau précédent
      const c = []; for (let k = fin + 1; k < noy[j]; k++) c.push(k);
      let cut;
      if (c.length <= 1) cut = c.length ? c[0] : noy[j];
      else if (INSEP.test(txt(c[c.length - 2]) + txt(c[c.length - 1]))) cut = c[c.length - 2];
      else cut = c[c.length - 1];
      coupes.push(u[cut].s);
    }
    const out = []; let a = 0;
    for (const p of coupes) { if (p > a) { out.push(m.slice(a, p)); a = p; } }
    out.push(m.slice(a));
    return out;
  },
  MAX_MOTS: 30000,
  colorer(on) {
    const H = window.CSS && CSS.highlights;
    if (!on) { if (H) { H.delete('lf-syl-a'); H.delete('lf-syl-b'); } if (this._obs) { this._obs.disconnect(); this._obs = null; } return true; }
    if (!H || typeof Highlight === 'undefined') return false;
    const ed = typeof Ed !== 'undefined' && Ed.editor;
    if (!ed) return false;
    if (!this._obs) {
      const relancer = debounce(() => { if (this.reglages().syllabes) this.colorer(true); }, 250);
      this._obs = new MutationObserver(m => { if (m.some(x => !x.target.closest || !x.target.closest('[data-pl-artifact]'))) relancer(); });
      this._obs.observe(ed, { characterData: true, childList: true, subtree: true });
    }
    const a = new Highlight(), b = new Highlight();
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && n.parentElement.closest('[data-pl-artifact],style,script') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let n, mots = 0;
    const re = /\p{L}+/gu;
    while ((n = w.nextNode()) && mots < this.MAX_MOTS) {
      const t = n.data; let mm;
      re.lastIndex = 0;
      while ((mm = re.exec(t)) && mots < this.MAX_MOTS) {
        mots++;
        let pos = mm.index, k = 0;
        for (const s of this.syllabes(mm[0])) {
          const r = new Range(); r.setStart(n, pos); r.setEnd(n, pos + s.length);
          (k++ % 2 ? b : a).add(r); pos += s.length;
        }
      }
    }
    H.set('lf-syl-a', a); H.set('lf-syl-b', b);
    return true;
  },
  basculerSyllabes() {
    const on = !this.reglages().syllabes;
    if (on && !(window.CSS && CSS.highlights)) { toast('Les syllabes colorées ne sont pas disponibles dans ce navigateur.'); return false; }
    this.regler('syllabes', on);
    toast(on ? 'Syllabes colorées : <b>activées</b> (affichage seulement).' : 'Syllabes colorées : <b>désactivées</b>.');
    return on;
  },

  /* ---------- Fenêtre « Lecture facilitée » ---------- */
  fenetre() {
    const r = this.reglages();
    const choix = (nom, cle, options) => el('div', { class: 'pref-choix', role: 'radiogroup', 'aria-label': nom },
      Object.entries(options).map(([k, [lib, aide]]) => el('button', {
        type: 'button', class: 'pref-opt' + (k === String(r[cle]) ? ' on' : ''), role: 'radio', 'aria-checked': String(k === String(r[cle])),
        'data-lf': cle, 'data-val': k, 'data-tip': aide, 'data-tip-title': lib, style: cle === 'police' && k ? { fontFamily: `"${k}", sans-serif` } : null,
        onclick: e => {
          this.regler(cle, cle === 'hauteur' ? Number(k) : k);
          e.currentTarget.parentNode.querySelectorAll('.pref-opt').forEach(x => { const on = x === e.currentTarget; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
        }
      }, [lib])));
    const syl = el('input', { type: 'checkbox', id: 'lfSyllabes', checked: r.syllabes, onchange: e => { if (this.basculerSyllabes() !== e.target.checked) e.target.checked = this.reglages().syllabes; } });
    const regle = el('input', { type: 'checkbox', id: 'lfRegle', checked: this.on, onchange: e => this.basculer(e.target.checked) });
    const body = el('div', { class: 'lf-dlg' }, [
      el('p', { class: 'pref-aide' }, ['Change seulement l’affichage à l’écran : le fichier enregistré, imprimé ou exporté garde sa mise en forme.']),
      el('h3', {}, ['Police d’affichage']), choix('Police d’affichage', 'police', this.POLICES),
      el('h3', {}, ['Espacement']), choix('Espacement', 'espacement', this.ESPACEMENTS),
      el('h3', {}, ['Aides']),
      el('label', { class: 'pref-check' }, [syl, el('span', {}, [el('b', {}, ['Syllabes colorées']), ' — une syllabe sur deux en bleu, l’autre en rouge.'])]),
      el('label', { class: 'pref-check' }, [regle, el('span', {}, [el('b', {}, ['Règle de lecture']), ' — une bande suit la ligne lue, le reste est voilé.'])]),
      choix('Hauteur de la règle', 'hauteur', { 1: ['Une ligne', 'La bande claire montre une seule ligne.'], 3: ['Trois lignes', 'La bande claire montre la ligne lue et ses voisines.'] })
    ]);
    return dialog({ title: 'Lecture facilitée', body, width: 600, buttons: [
      { label: 'Tout désactiver', onClick: () => { try { localStorage.removeItem(this.KEY); } catch { } this._r = null; this.basculer(false); this.appliquer(); toast('Lecture facilitée désactivée.'); } },
      { label: 'Fermer', primary: true }] });
  },

  /* ---------- Règle de lecture ---------- */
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
    const lh = parseFloat(getComputedStyle(Ed.editor).fontSize || '16') * 2.1;
    const h = Math.max(30, Math.round(lh * (this.reglages().hauteur === 3 ? 2.6 : 1)));
    this._y = y;
    this.bande.style.setProperty('--rl-y', Math.round(y - h / 2) + 'px');
    this.bande.style.setProperty('--rl-h', h + 'px');
  }
};
window.Lecture = Lecture;
