/* =====================================================================
   Plume — classement automatique des documents (feuille de route V9-04)
   Un dossier (Santé, Logement, Impôts, École…) est proposé à partir des
   mots du document, calculé sur l'appareil. La proposition est affichée
   dans les documents récents et reste toujours modifiable : un choix de
   l'utilisateur n'est jamais remplacé par une nouvelle proposition.
   ===================================================================== */
(function (root) {
  'use strict';
  const CLE = 'plume-classement';
  // mots-clés sans accents, en minuscules ; un mot compte une fois par occurrence
  const DOSSIERS = [
    ['Santé', ['mutuelle', 'mutualite', 'inami', 'medecin', 'docteur', 'hopital', 'clinique', 'pharmacie', 'ordonnance', 'certificat medical', 'soins', 'kine', 'dentiste', 'incapacite de travail', 'remboursement de soins', 'solidaris', 'partenamut', 'helan']],
    ['Logement', ['loyer', 'bail', 'proprietaire', 'locataire', 'garantie locative', 'logement', 'etat des lieux', 'appartement', 'agence immobiliere', 'syndic', 'charges locatives', 'societe de logement']],
    ['Impôts', ['spf finances', 'impot', 'impots', 'avertissement-extrait de role', 'extrait de role', 'precompte', 'tax on web', 'myminfin', 'declaration fiscale', 'exercice d imposition', 'revenus imposables']],
    ['École', ['ecole', 'eleve', 'enseignant', 'institutrice', 'instituteur', 'en classe', 'bulletin', 'athenee', 'direction de l etablissement', 'reunion de parents', 'excursion', 'journal de classe', 'inscription scolaire', 'cantine']],
    ['Travail', ['onem', 'forem', 'actiris', 'vdab', 'chomage', 'employeur', 'contrat de travail', 'fiche de paie', 'salaire', 'preavis', 'licenciement', 'candidature', 'curriculum', 'entretien d embauche', 'interim', 'capac', 'c4']],
    ['Énergie', ['electricite', 'gaz', 'engie', 'luminus', 'totalenergies', 'ores', 'resa', 'compteur', 'kwh', 'fournisseur d energie', 'swde', 'vivaqua', 'releve d index', 'acompte', 'chauffage', 'mazout']],
    ['Banque', ['banque', 'compte bancaire', 'iban', 'extrait de compte', 'belfius', 'ing', 'bnp', 'kbc', 'argenta', 'credit', 'pret', 'virement', 'domiciliation']],
    ['Assurances', ['assurance', 'police d assurance', 'sinistre', 'franchise', 'prime d assurance', 'ethias', 'ag insurance', 'axa', 'responsabilite civile', 'omnium']],
    ['Administration', ['commune', 'administration communale', 'cpas', 'service population', 'carte d identite', 'composition de menage', 'registre national', 'bourgmestre', 'permis', 'urbanisme', 'police', 'amende', 'huissier', 'tribunal']]
  ];
  const NOMS = DOSSIERS.map(d => d[0]);
  const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`-]/g, ' ').replace(/\s+/g, ' ');
  const reMots = DOSSIERS.map(([nom, mots]) => [nom, new RegExp('\\b(?:' + mots.map(m => m.replace(/-/g, ' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')s?\\b', 'g')]);

  /** Scores de chaque dossier pour ce texte : [{ dossier, score }] triés */
  function scores(texte) {
    const t = plat(String(texte || '').slice(0, 40000));
    const tete = plat(String(texte || '').slice(0, 600));   // l'en-tête (expéditeur, objet) compte double
    return reMots.map(([dossier, re]) => ({ dossier, score: (t.match(re) || []).length + (tete.match(re) || []).length }))
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  }
  /** Dossier proposé, ou null si le texte ne permet pas de choisir (au moins 2 indices, nettement devant) */
  function proposer(texte) {
    const s = scores(texte);
    if (!s.length || s[0].score < 2) return null;
    if (s[1] && s[1].score === s[0].score) return null;
    return s[0].dossier;
  }

  /* ---------- Choix gardés sur l'appareil : { idDocument: { dossier, manuel } } ---------- */
  function lire() { try { const o = JSON.parse(root.localStorage.getItem(CLE) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function ecrire(o) { try { root.localStorage.setItem(CLE, JSON.stringify(o)); } catch (e) { /* stockage indisponible */ } }
  const de = id => lire()[id] || null;
  /** Après chaque copie de secours : nouvelle proposition, sauf si l'utilisateur a choisi lui-même */
  function noter(id, texte) {
    if (!id) return null;
    const o = lire();
    if (o[id] && o[id].manuel) return o[id];
    const d = proposer(texte);
    if (d) o[id] = { dossier: d, manuel: false }; else delete o[id];
    ecrire(o);
    return o[id] || null;
  }
  /** Choix de l'utilisateur (dossier vide : « aucun dossier », gardé tel quel) */
  function choisir(id, dossier) {
    const o = lire();
    o[id] = { dossier: dossier || '', manuel: true };
    ecrire(o);
    return o[id];
  }
  function oublier(id) { const o = lire(); delete o[id]; ecrire(o); }

  /* ---------- Interface ---------- */
  /** Fenêtre de choix du dossier ; renvoie le dossier choisi ('' = aucun) ou null (annulé) */
  async function demander(id, nomDoc) {
    const E = root.el, cur = de(id);
    let choix = null;
    const liste = E('div', { class: 'cl-choix', role: 'radiogroup', 'aria-label': 'Dossier' });
    for (const n of [...NOMS, '']) liste.append(E('button', { type: 'button', class: 'cl-opt' + ((cur ? cur.dossier : null) === n ? ' on' : ''), 'data-dossier': n, role: 'radio', 'aria-checked': String((cur ? cur.dossier : null) === n),
      onclick: ev => { choix = n; ev.currentTarget.closest('.dlg').querySelector('.dlg-h button').click(); } }, [n || 'Aucun dossier']));
    await root.dialog({ title: 'Classer « ' + (nomDoc || 'Sans titre') + ' »', width: 520, body: E('div', {}, [
      E('p', { class: 'pb-note' }, [cur && !cur.manuel ? `Plume propose « ${cur.dossier} » d’après le contenu du document. Choisissez un autre dossier si besoin.` : 'Choisissez le dossier de ce document.']), liste]),
    buttons: [{ label: 'Annuler', value: null }] });
    if (choix === null) return null;
    choisir(id, choix);
    return choix;
  }
  /** Étiquette affichée dans une ligne des documents récents */
  function etiquette(id, nomDoc) {
    const E = root.el, c = de(id);
    const txt = c && c.dossier ? c.dossier : 'Classer';
    return E('span', { class: 'rec-dossier' + (c && c.dossier ? (c.manuel ? ' manuel' : ' propose') : ' vide'), role: 'button', tabindex: '0', 'data-dossier': c ? c.dossier : '',
      'aria-label': c && c.dossier ? `Dossier ${c.dossier}${c.manuel ? '' : ' (proposé par Plume)'} : modifier` : 'Classer ce document dans un dossier',
      onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); } },
      onclick: async e => { e.stopPropagation(); const moi = e.currentTarget; if (await demander(id, nomDoc) !== null && moi.isConnected) moi.replaceWith(etiquette(id, nomDoc)); } }, [root.icon('folder-open'), txt]);
  }

  const api = { CLE, DOSSIERS, NOMS, scores, proposer, lire, de, noter, choisir, oublier, demander, etiquette };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Classement = api;
})(typeof window !== 'undefined' ? window : globalThis);
