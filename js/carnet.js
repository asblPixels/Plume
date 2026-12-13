/* =====================================================================
   Plume — carnet de notes (feuille de route V10-03)
   Notes rapides, listes à cocher, recherche et rangement dans les mêmes
   dossiers que le classement des documents (V9-04). Gardé sur l'appareil
   (IndexedDB) ; une note peut devenir un document Plume.
   ===================================================================== */
(function (root) {
  'use strict';
  const CLE = 'carnet';
  if (root.ICONS) root.ICONS['notebook-pen'] = '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" /> <path d="M2 6h4" /> <path d="M2 10h4" /> <path d="M2 14h4" /> <path d="M2 18h4" /> <path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />';
  const DOSSIERS = () => { const C = (typeof Classement !== 'undefined' ? Classement : root.Classement); return C ? C.NOMS : ['Santé', 'Logement', 'Impôts', 'École', 'Travail', 'Énergie', 'Banque', 'Assurances', 'Administration']; };
  const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- Logique (testée sous node) ---------- */
  const nouvelle = (dossier = '', maintenant = Date.now()) => ({ id: maintenant.toString(36) + Math.random().toString(36).slice(2, 6), titre: '', texte: '', taches: [], dossier, maj: maintenant });
  const titreDe = n => (n.titre || '').trim() || (n.texte || '').trim().split('\n')[0].slice(0, 60) || (n.taches[0] && n.taches[0].t) || 'Note sans titre';
  const vide = n => !(n.titre || '').trim() && !(n.texte || '').trim() && !n.taches.some(t => t.t.trim());
  /** Notes filtrées (dossier : '' = toutes, '-' = sans dossier) et recherchées (tous les mots, sans tenir compte des accents), les plus récentes d'abord */
  function chercher(notes, q = '', dossier = '') {
    const mots = plat(q).split(/\s+/).filter(Boolean);
    return notes.filter(n => !dossier || (dossier === '-' ? !n.dossier : n.dossier === dossier))
      .filter(n => { const t = plat([n.titre, n.texte, ...n.taches.map(x => x.t)].join(' ')); return mots.every(m => t.includes(m)); })
      .sort((a, b) => b.maj - a.maj);
  }
  /** Contenu HTML d'un document Plume pour cette note */
  function versHtml(n) {
    const p = [`<h1>${esc(titreDe(n))}</h1>`];
    if (n.dossier) p.push(`<p><i>Dossier : ${esc(n.dossier)}</i></p>`);
    for (const l of String(n.texte || '').split('\n')) p.push(l.trim() ? `<p>${esc(l)}</p>` : '<p><br></p>');
    for (const t of n.taches.filter(x => x.t.trim())) p.push(`<p>${t.fait ? '☑' : '☐'} ${t.fait ? `<s>${esc(t.t)}</s>` : esc(t.t)}</p>`);
    return p.join('');
  }
  /** Résumé de la liste à cocher : « 2 sur 5 » */
  const avancement = n => { const t = n.taches.filter(x => x.t.trim()); return t.length ? `${t.filter(x => x.fait).length} sur ${t.length}` : ''; };

  /* ---------- Stockage (IndexedDB par Store, sinon mémoire) ---------- */
  let memoire = [];
  const S = () => (typeof Store !== 'undefined' ? Store : null);
  async function lire() {
    if (partage()) return memoire;
    try { const l = await S().getKV(CLE); return Array.isArray(l) ? l : memoire; } catch (e) { return memoire; }
  }
  const partage = () => { try { return !App.keepLocal(); } catch (e) { return false; } };   // ordinateur partagé : rien n'est gardé
  async function ecrire(l) {
    memoire = l;
    if (partage()) return;
    try { await S().setKV(CLE, l); } catch (e) { /* stockage indisponible : la session garde les notes */ }
  }

  /* ---------- Interface ---------- */
  async function ouvrir() {
    const E = root.el;
    let notes = await lire(), cur = null;
    const sauver = root.debounce(() => ecrire(notes), 300);
    const q = E('input', { type: 'search', class: 'cn-cherche', placeholder: 'Rechercher dans les notes', 'aria-label': 'Rechercher dans les notes', oninput: () => liste() });
    const filtre = E('select', { class: 'cn-filtre', 'aria-label': 'Dossier affiché', onchange: () => liste() },
      [E('option', { value: '' }, ['Tous les dossiers']), ...DOSSIERS().map(d => E('option', { value: d }, [d])), E('option', { value: '-' }, ['Sans dossier'])]);
    const ul = E('ul', { class: 'cn-liste', role: 'listbox', 'aria-label': 'Notes' });
    const edit = E('div', { class: 'cn-edit' });
    function liste() {
      ul.innerHTML = '';
      const r = chercher(notes, q.value, filtre.value);
      if (!r.length) ul.append(E('li', { class: 'cn-vide' }, [notes.length ? 'Aucune note trouvée.' : 'Pas encore de note. Cliquez sur « Nouvelle note ».']));
      for (const n of r) ul.append(E('li', { class: 'cn-item' + (cur && cur.id === n.id ? ' on' : ''), role: 'option', tabindex: '0', 'aria-selected': String(!!(cur && cur.id === n.id)), 'data-id': n.id,
        onclick: () => choisir(n), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(n); } } },
      [E('b', {}, [titreDe(n)]), E('small', {}, [[n.dossier, avancement(n), new Date(n.maj).toLocaleDateString('fr-BE')].filter(Boolean).join(' · ')])]));
    }
    const touche = () => { cur.maj = Date.now(); sauver(); liste(); };
    function choisir(n) {
      // une note laissée vide disparaît
      if (cur && cur !== n && vide(cur)) { notes = notes.filter(x => x !== cur); ecrire(notes); }
      cur = n; liste(); editer();
    }
    function ligneTache(t) {
      const c = E('input', { type: 'checkbox', class: 'cn-coche', 'aria-label': 'Fait', checked: t.fait || null, onchange: () => { t.fait = c.checked; li.classList.toggle('fait', t.fait); touche(); } });
      const txt = E('input', { type: 'text', class: 'cn-tache', value: t.t, 'aria-label': 'Élément de la liste', oninput: () => { t.t = txt.value; touche(); },
        onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ajouterTache(); } } });
      const li = E('li', { class: 'cn-t' + (t.fait ? ' fait' : '') }, [c, txt, E('button', { type: 'button', class: 'tb-btn cn-retirer', 'aria-label': 'Retirer cet élément', onclick: () => { cur.taches = cur.taches.filter(x => x !== t); li.remove(); touche(); } }, [root.icon('x')])]);
      return li;
    }
    let taches;
    function ajouterTache() { const t = { t: '', fait: false }; cur.taches.push(t); const li = ligneTache(t); taches.append(li); li.querySelector('.cn-tache').focus(); touche(); }
    function editer() {
      edit.innerHTML = '';
      if (!cur) { edit.append(E('p', { class: 'pb-note cn-aide' }, ['Choisissez une note à gauche ou créez-en une nouvelle. Les notes restent sur cet appareil.'])); return; }
      const titre = E('input', { type: 'text', class: 'cn-titre', value: cur.titre, placeholder: 'Titre', 'aria-label': 'Titre de la note', oninput: () => { cur.titre = titre.value; touche(); } });
      const dos = E('select', { class: 'cn-dossier', 'aria-label': 'Dossier de la note', onchange: () => { cur.dossier = dos.value; touche(); } },
        [E('option', { value: '' }, ['Aucun dossier']), ...DOSSIERS().map(d => E('option', { value: d, selected: cur.dossier === d || null }, [d]))]);
      const texte = E('textarea', { class: 'cn-texte', rows: 7, placeholder: 'Écrivez votre note ici…', 'aria-label': 'Texte de la note', oninput: () => { cur.texte = texte.value; touche(); } });
      texte.value = cur.texte;
      taches = E('ul', { class: 'cn-taches' }, cur.taches.map(ligneTache));
      edit.append(E('div', { class: 'cn-ligne' }, [titre, dos]), texte,
        E('h3', {}, ['Liste à cocher']), taches,
        E('button', { type: 'button', class: 'btn cn-ajout-tache', onclick: ajouterTache }, [root.icon('plus'), 'Ajouter un élément']),
        E('div', { class: 'cn-actions' }, [
          E('button', { type: 'button', class: 'btn cn-document', onclick: async () => {
            await ecrire(notes);
            fermer();
            if (typeof Backstage !== 'undefined') Backstage.close();
            await App.newDoc({ name: titreDe(cur), html: versHtml(cur) });
          } }, [root.icon('file-text'), 'En faire un document']),
          E('button', { type: 'button', class: 'btn cn-suppr', onclick: async () => {
            const ok = await root.dialog({ title: 'Supprimer la note', body: 'Supprimer « ' + esc(titreDe(cur)) + ' » ? Elle sera effacée de cet appareil.', buttons: [{ label: 'Annuler', value: false }, { label: 'Supprimer', primary: true, value: true }] });
            if (!ok) return;
            notes = notes.filter(x => x !== cur); cur = null; await ecrire(notes); liste(); editer();
          } }, [root.icon('trash-2'), 'Supprimer'])]));
    }
    const nouv = E('button', { type: 'button', class: 'btn primary cn-nouvelle', onclick: () => {
      if (cur && vide(cur)) { edit.querySelector('.cn-titre').focus(); return; }
      const n = nouvelle(filtre.value && filtre.value !== '-' ? filtre.value : ''); notes.unshift(n); q.value = ''; choisir(n); edit.querySelector('.cn-titre').focus();
    } }, [root.icon('plus'), 'Nouvelle note']);
    liste(); editer();
    let fermer = () => {};
    await root.dialog({ title: 'Carnet de notes', width: 900, body: E('div', { class: 'carnet' }, [
      E('div', { class: 'cn-gauche' }, [nouv, q, filtre, ul]), edit,
      E('p', { class: 'pb-note cn-note', role: 'note' }, [partage() ? 'Ordinateur partagé : les notes ne sont pas gardées après la fermeture de Plume. Faites-en un document pour les conserver.' : 'Notes gardées sur cet appareil seulement, sans compte. Rien n’est envoyé.'])]),
    onOpen: b => { fermer = () => { const x = b.closest('.dlg').querySelector('.dlg-h button'); if (x) x.click(); }; },
    buttons: [{ label: 'Fermer', value: true }] });   // pas de bouton principal : Entrée sert à écrire, pas à fermer
    if (cur && vide(cur)) notes = notes.filter(x => x !== cur);
    await ecrire(notes);
  }

  const api = { CLE, nouvelle, titreDe, vide, chercher, versHtml, avancement, lire, ecrire, ouvrir };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Carnet = api;
})(typeof window !== 'undefined' ? window : globalThis);
