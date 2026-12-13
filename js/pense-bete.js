/* =====================================================================
   Plume — pense-bête des démarches (feuille de route V9-03)
   Les dates limites sont repérées dans le texte du document ouvert
   (mêmes règles que « Explique-moi ce courrier »), gardées dans une liste
   sur cet appareil (sans compte, rien n'est envoyé) et rappelées au
   démarrage de Plume quand l'échéance approche.
   ===================================================================== */
(function (root) {
  'use strict';
  const CLE = 'plume-pense-bete';
  const JOUR = 86400000;
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const Analyse = () => (typeof Courrier !== 'undefined' ? Courrier : root.Courrier) || (typeof require === 'function' ? require('./courrier.js') : null);

  const isoDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dateDe = iso => { const [a, m, j] = String(iso).split('-').map(Number); return new Date(a, m - 1, j); };
  const auJour = d => dateDe(isoDe(d || new Date()));
  /** « 15 janvier 2027 » */
  const enLettres = iso => { const d = dateDe(iso); return `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`; };
  /** Nombre de jours entre aujourd'hui et l'échéance (négatif : en retard) */
  const joursRestants = (iso, aujourdhui) => Math.round((dateDe(iso) - auJour(aujourdhui)) / JOUR);
  function quand(iso, aujourdhui) {
    const n = joursRestants(iso, aujourdhui);
    return n < -1 ? `en retard de ${-n} jours` : n === -1 ? 'en retard d’un jour' : n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`;
  }

  /**
   * Échéances repérées dans un texte : dates limites (« avant le 15/01/2027 »),
   * délais (« dans les 15 jours » → compté à partir d'aujourd'hui) et autres dates à venir.
   * [{ iso, texte, contexte, limite }] ; les dates passées sont ignorées.
   */
  function echeances(texte, aujourdhui = new Date()) {
    const r = Analyse().analyser(texte || ''), auj = auJour(aujourdhui), out = [];
    if (r.vide) return out;
    for (const d of r.dates) if (dateDe(d.iso) >= auj) out.push({ iso: d.iso, texte: d.texte, contexte: d.contexte, limite: !!d.limite });
    for (const dl of r.delais) {
      const iso = isoDe(new Date(auj.getTime() + parseInt(dl, 10) * JOUR));
      if (!out.some(x => x.iso === iso)) out.push({ iso, texte: enLettres(iso), contexte: `Délai de ${dl} à partir d’aujourd’hui (à vérifier : il peut compter depuis la date du courrier).`, limite: true });
    }
    return out.sort((a, b) => (b.limite - a.limite) || a.iso.localeCompare(b.iso));
  }

  /* ---------- Liste gardée sur l'appareil ---------- */
  function lire() { try { const l = JSON.parse(root.localStorage.getItem(CLE) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function ecrire(l) { try { root.localStorage.setItem(CLE, JSON.stringify(l)); } catch (e) { /* stockage indisponible */ } }
  /** Ajoute une démarche (pas de doublon même date + même titre) ; renvoie la liste */
  function ajouter(liste, { iso, titre, doc = '' }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '') || !String(titre || '').trim()) return liste;
    if (liste.some(x => x.iso === iso && x.titre === titre.trim())) return liste;
    return [...liste, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), iso, titre: titre.trim().slice(0, 200), doc: String(doc).slice(0, 120), fait: false }]
      .sort((a, b) => a.iso.localeCompare(b.iso));
  }
  /** Démarches à rappeler : non faites, en retard ou dans les `jours` prochains jours */
  const aRappeler = (liste, aujourdhui = new Date(), jours = 7) => liste.filter(x => !x.fait && joursRestants(x.iso, aujourdhui) <= jours).sort((a, b) => a.iso.localeCompare(b.iso));

  /* ---------- Interface ---------- */
  const nomDoc = () => { try { return App.name(); } catch (e) { return ''; } };
  function ligneDemarche(x, rafraichir) {
    const E = root.el, n = joursRestants(x.iso);
    const coche = E('input', { type: 'checkbox', class: 'pb-fait', 'aria-label': 'Démarche faite', checked: x.fait || null,
      onchange: () => { ecrire(lire().map(y => y.id === x.id ? { ...y, fait: coche.checked } : y)); rafraichir(); } });
    return E('li', { class: 'pb-item' + (x.fait ? ' fait' : n < 0 ? ' retard' : n <= 7 ? ' proche' : '') }, [
      coche,
      E('span', { class: 'pb-txt' }, [E('b', {}, [x.titre]), E('small', {}, [enLettres(x.iso) + ' — ' + (x.fait ? 'fait' : quand(x.iso)) + (x.doc ? ' — ' + x.doc : '')])]),
      E('button', { type: 'button', class: 'tb-btn pb-suppr', 'aria-label': 'Supprimer cette démarche', onclick: () => { ecrire(lire().filter(y => y.id !== x.id)); rafraichir(); } }, [root.icon('trash-2')])
    ]);
  }
  /** Fenêtre « Pense-bête » : échéances du document ouvert + liste gardée + ajout à la main */
  async function ouvrir() {
    const E = root.el, C = Analyse();
    const texte = C && C.texteOuvert ? await C.texteOuvert() : '';
    const trouvees = echeances(texte), doc = nomDoc();
    const liste = E('ul', { class: 'pb-liste' });
    const rafraichir = () => {
      liste.innerHTML = '';
      const l = lire();
      if (!l.length) liste.append(E('li', { class: 'pb-vide' }, ['Aucune démarche pour l’instant.']));
      for (const x of l) liste.append(ligneDemarche(x, rafraichir));
    };
    const detect = E('div', { class: 'pb-detect' });
    if (!trouvees.length) detect.append(E('p', { class: 'pb-note' }, ['Aucune date limite n’a été trouvée dans ce document. Vous pouvez ajouter une démarche à la main ci-dessous.']));
    else {
      const choix = trouvees.map(d => {
        const c = E('input', { type: 'checkbox', checked: d.limite || null, 'aria-label': 'Ajouter cette échéance' });
        const t = E('input', { type: 'text', class: 'pb-titre', value: (doc ? doc + ' : ' : '') + (d.limite ? 'répondre ou payer' : 'date à retenir'), 'aria-label': 'Ce qu’il faut faire' });
        detect.append(E('label', { class: 'pb-trouve' }, [c, E('span', {}, [E('b', {}, [(d.limite ? 'Date limite : ' : 'Date : ') + d.texte]), E('small', {}, [d.contexte])]), t]));
        return { d, c, t };
      });
      detect.append(E('button', { type: 'button', class: 'btn primary pb-ajouter', onclick: () => {
        let l = lire(), n = 0;
        for (const { d, c, t } of choix) if (c.checked) { const avant = l.length; l = ajouter(l, { iso: d.iso, titre: t.value, doc }); n += l.length - avant; }
        ecrire(l); rafraichir(); root.toast(n ? `<b>${n}</b> démarche${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''} au pense-bête.` : 'Rien de nouveau à ajouter.');
      } }, ['Ajouter au pense-bête']));
    }
    const date = E('input', { type: 'date', class: 'pb-date', 'aria-label': 'Date limite' });
    const quoi = E('input', { type: 'text', class: 'pb-quoi', placeholder: 'Ce qu’il faut faire (ex. : renvoyer le formulaire au CPAS)', 'aria-label': 'Ce qu’il faut faire' });
    const main = E('div', { class: 'pb-main' }, [date, quoi, E('button', { type: 'button', class: 'btn pb-ajout-main', onclick: () => {
      const l = ajouter(lire(), { iso: date.value, titre: quoi.value, doc: '' });
      if (l.length === lire().length) { root.toast('Indiquez une date et ce qu’il faut faire.'); return; }
      ecrire(l); quoi.value = ''; rafraichir();
    } }, ['Ajouter'])]);
    rafraichir();
    const r = await root.dialog({ title: 'Pense-bête des démarches', width: 640, body: E('div', { class: 'pense-bete' }, [
      E('h3', {}, ['Dans ce document']), detect,
      E('h3', {}, ['Mes démarches']), liste,
      E('h3', {}, ['Ajouter à la main']), main,
      E('p', { class: 'pb-note', role: 'note' }, ['Liste gardée sur cet appareil seulement, sans compte. Plume vous la rappelle au démarrage quand une date approche. Vérifiez toujours les dates sur le courrier original.'])
    ]), buttons: [root.Agenda ? { label: 'Agenda et téléphone', value: 'agenda' } : null, { label: 'Fermer', primary: true, value: true }].filter(Boolean) });
    if (r === 'agenda') root.Agenda.ouvrir();   // V10-04 : vue calendrier et export .ics
  }
  /** Phrase de rappel (null : rien à rappeler) */
  function phraseRappel(liste, aujourdhui = new Date()) {
    const r = aRappeler(liste, aujourdhui);
    if (!r.length) return null;
    const p = r[0];
    return { n: r.length, html: `Pense-bête : <b>${r.length} démarche${r.length > 1 ? 's' : ''}</b> à faire bientôt. La plus proche : ${esc(p.titre)}, ${esc(enLettres(p.iso))} (${quand(p.iso, aujourdhui)}).` };
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /** Au démarrage : bandeau sous le ruban s'il est libre */
  function rappelDemarrage() {
    const r = phraseRappel(lire());
    const bar = root.document && root.document.getElementById('infoBar');
    if (!r || !bar || !bar.hidden) return r;
    App.infoBar({ icon: 'calendar', html: r.html, action: { label: 'Voir le pense-bête', run: () => { if (root.Backstage) Backstage.close(); ouvrir(); } } });
    return r;
  }
  /** Encadré de l'écran d'accueil (null : rien à rappeler) */
  function encadreAccueil(onOuvrir) {
    const r = phraseRappel(lire());
    if (!r) return null;
    const E = root.el;
    return E('div', { class: 'bs-recup bs-rappel', role: 'status' }, [root.icon('calendar'), E('span', { html: r.html }),
      E('button', { class: 'btn primary', type: 'button', onclick: () => { if (onOuvrir) onOuvrir(); ouvrir(); } }, ['Voir le pense-bête'])]);
  }

  const api = { CLE, echeances, joursRestants, quand, enLettres, ajouter, aRappeler, phraseRappel, lire, ecrire, ouvrir, rappelDemarrage, encadreAccueil };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PenseBete = api;
})(typeof window !== 'undefined' ? window : globalThis);
