/* =====================================================================
   Plume — Documents pratiques : tickets de caisse et factures (feuille de route V8-20)
   Extraction locale, à partir du texte du PDF (ou du texte reconnu par l'OCR) :
   fournisseur, date, numéro, montant total, TVA, IBAN et communication structurée.
   Règles simples et vérifiables (pas d'IA, rien n'est envoyé). Chaque valeur peut
   être corrigée ; les valeurs incertaines sont marquées « à vérifier ».
   Export CSV pour Excel (séparateur « ; », UTF-8 avec BOM), avec une liste gardée
   sur l'appareil pour réunir plusieurs documents dans un même fichier.
   ===================================================================== */
(function (root) {
  'use strict';
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const CHAMPS = [
    ['fournisseur', 'Fournisseur'], ['date', 'Date'], ['numero', 'Numéro'], ['total', 'Montant total (€)'],
    ['tva', 'TVA (€)'], ['iban', 'IBAN'], ['communication', 'Communication structurée']
  ];
  const OBLIGATOIRES = ['fournisseur', 'date', 'total'];
  const CLE_LISTE = 'plume-pratiques-liste';

  const norm = t => String(t || '').replace(/\r/g, '').replace(/[\t  ]/g, ' ').replace(/ {2,}/g, ' ');

  /* ---------- Montants ---------- */
  // « 12,50 », « 1.234,56 », « 1 234,56 », « 12.50 » ; entier seulement s'il est suivi de € / EUR
  const RE_MONTANT = /(?<![\d,./])-?(?:\d{1,3}(?:[. ]\d{3})+|\d+)(?:[,.]\d{2}(?![.,]?\d)|(?=\s*(?:€|EUR\b|euros?\b)))(?!\s*%)/gi;
  function lireMontant(s) {
    s = String(s).replace(/\s/g, '');
    const neg = s.startsWith('-'); if (neg) s = s.slice(1);
    const m = /^(.*?)(?:[,.](\d{2}))?$/.exec(s);
    const v = parseInt(m[1].replace(/[.,]/g, ''), 10) + (m[2] ? +m[2] / 100 : 0);
    return isNaN(v) ? null : (neg ? -v : v);
  }
  function montantsLigne(l) {
    const out = []; let m; RE_MONTANT.lastIndex = 0;
    while ((m = RE_MONTANT.exec(l))) { const v = lireMontant(m[0]); if (v != null) out.push(v); }
    return out;
  }
  const fmtMontant = v => v == null ? '' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(2).replace('.', ',');

  /* ---------- Contrôles (modulo 97) ---------- */
  /** Communication structurée belge : les 10 premiers chiffres modulo 97 (0 → 97) = les 2 derniers. */
  function communicationValide(s) {
    const d = String(s || '').replace(/\D/g, '');
    if (d.length !== 12) return false;
    const r = Number(BigInt(d.slice(0, 10)) % 97n) || 97;
    return r === +d.slice(10);
  }
  function ibanValide(s) {
    const v = String(s || '').replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v)) return false;
    if (v.startsWith('BE') && v.length !== 16) return false;
    const r = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55);
    let reste = 0; for (const c of r) reste = (reste * 10 + +c) % 97;
    return reste === 1;
  }
  const fmtIban = s => s.replace(/\s/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();

  /* ---------- Extraction ---------- */
  const champ = (valeur, verifier, raison) => ({ valeur: valeur == null ? '' : String(valeur), verifier: !!verifier, raison: verifier ? (raison || 'Valeur incertaine : relisez-la sur le document.') : '' });
  const FORME = /\b(S\.?A|S\.?R\.?L|SPRL|SCRL|SC|SCS|SNC|ASBL|A\.S\.B\.L|N\.?V|B\.?V|BVBA|VZW|CVBA|SComm)\b\.?/;
  const NON_NOM = /^(facture|invoice|factuur|ticket|reçu|recu|note|date|le |tél|tel|fax|gsm|www\.|http|e-?mail|caisse|client|n°|no |nr|tva|btw|iban|bic|merci|bienvenue|rue|avenue|chaussée|place|boulevard|\d)/i;

  function fournisseur(lignes) {
    const tete = lignes.slice(0, 12);
    const forme = tete.find(l => FORME.test(l) && !/^(n°|tva|btw)/i.test(l) && l.length <= 70);
    if (forme) return champ(forme.replace(/\s*[-–—|].*$/, '').trim(), false);
    const l = tete.find(x => /[A-Za-zÀ-ÿ]{3}/.test(x) && x.length <= 60 && !NON_NOM.test(x) && !/@|\b\d{4}\s+[A-ZÀ-Ý]/.test(x));
    return champ(l || '', true, l ? 'Le nom du fournisseur a été deviné (première ligne du document).' : 'Fournisseur non trouvé.');
  }

  function dateDoc(t) {
    const trouvees = []; let m;
    const ajoute = (j, mo, a, idx, lg) => {
      j = +j; mo = +mo; a = +a; if (a < 100) a += 2000;
      if (!(j >= 1 && j <= 31 && mo >= 1 && mo <= 12 && a >= 1990 && a <= 2100)) return;
      const avant = t.slice(Math.max(0, idx - 40), idx).toLowerCase();
      trouvees.push({
        idx, valeur: `${String(j).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${a}`,
        echeance: /(échéance|echeance|avant le|au plus tard|payer|expir|livraison|valable)[^\n]*$/.test(avant),
        etiquette: /(date(?: de (?:la )?facture| d.émission| du ticket)?|datum|émise? le|le)\s*[:\-]?\s*$/.test(avant)
      });
    };
    const re1 = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/g;
    while ((m = re1.exec(t))) ajoute(m[1], m[2], m[3], m.index);
    const re2 = new RegExp('\\b(\\d{1,2})(?:er)?\\s+(' + MOIS.join('|') + ')\\s+(\\d{4})\\b', 'gi');
    while ((m = re2.exec(t))) ajoute(m[1], MOIS.indexOf(m[2].toLowerCase()) + 1, m[3], m.index);
    trouvees.sort((a, b) => a.idx - b.idx);
    const etiq = trouvees.find(d => d.etiquette && !d.echeance);
    if (etiq) return champ(etiq.valeur, false);
    const autres = trouvees.filter(d => !d.echeance), distinctes = new Set(autres.map(d => d.valeur));
    if (autres.length) return champ(autres[0].valeur, distinctes.size > 1, 'Plusieurs dates dans le document : vérifiez la date de la facture ou du ticket.');
    if (trouvees.length) return champ(trouvees[0].valeur, true, 'Seule une date d’échéance a été trouvée.');
    return champ('', true, 'Date non trouvée.');
  }

  function numero(t) {
    const VAL = '([A-Z0-9][A-Z0-9\\/\\-.]*\\d[A-Z0-9\\/\\-]*)';
    const fort = [
      new RegExp('(?:facture|invoice|factuur|ticket|reçu|note de crédit|bon)\\s*(?:n[°o]\\.?|nr\\.?|num[ée]ro|#)\\s*[:.]?\\s*' + VAL, 'i'),
      new RegExp('(?:n[°o]\\.?|num[ée]ro)\\s*(?:de\\s*)?(?:la\\s*|du\\s*)?(?:facture|ticket|transaction|reçu)\\s*[:.]?\\s*' + VAL, 'i')
    ];
    for (const re of fort) { const m = re.exec(t); if (m) return champ(m[1].replace(/[.\-\/]+$/, ''), false); }
    const m = new RegExp('(?:facture|ticket|trans(?:action)?|reçu)\\s*[:.]?\\s*' + VAL, 'i').exec(t);
    return m ? champ(m[1].replace(/[.\-\/]+$/, ''), true, 'Numéro deviné : vérifiez-le.') : champ('', false);
  }

  const EXCLU_TOTAL = /(sous[- ]?total|htva|hors\s*tva|h\.?t\.?v?\.?a?\b|excl|\btotal\s+(?:de\s+la\s+)?tva\b|\btotal\s+btw\b|base|rendu|monnaie|économie|remise|articles?\b|nombre)/i;
  const FORT_TOTAL = /(total\s*(?:ttc|tvac|t\.v\.a\.c\.?|à payer|a payer|général|eur\b|€)|net\s*à\s*payer|montant\s*(?:total|à payer|dû)|reste\s*à\s*payer|solde\s*à\s*payer|te\s*betalen|totaal)/i;
  /** Montant d'une ligne étiquetée : dernier montant de la ligne, sinon de la suivante (OCR en colonnes). */
  const montantDe = (lignes, i) => { const a = montantsLigne(lignes[i]); if (a.length) return a[a.length - 1]; const b = lignes[i + 1] ? montantsLigne(lignes[i + 1]) : []; return b.length === 1 ? b[0] : null; };

  function total(lignes) {
    const forts = [], faibles = [];
    lignes.forEach((l, i) => {
      if (EXCLU_TOTAL.test(l) && !FORT_TOTAL.test(l)) return;
      const v = (FORT_TOTAL.test(l) || /\btotal\b|à payer/i.test(l)) ? montantDe(lignes, i) : null;
      if (v == null) return;
      (FORT_TOTAL.test(l) ? forts : faibles).push(v);
    });
    const choisir = (vs, nom) => { const d = [...new Set(vs)]; return d.length === 1 ? champ(fmtMontant(d[0]), false) : champ(fmtMontant(Math.max(...d)), true, `Plusieurs ${nom} différents : vérifiez le montant total.`); };
    if (forts.length) return choisir(forts, 'totaux');
    if (faibles.length) return choisir(faibles, 'totaux');
    const tous = lignes.flatMap(l => /\b(tva|btw)\b/i.test(l) ? [] : montantsLigne(l));
    return tous.length ? champ(fmtMontant(Math.max(...tous)), true, 'Aucune ligne « Total » : le plus grand montant a été pris.') : champ('', true, 'Montant total non trouvé.');
  }

  function tva(lignes) {
    const FORT = /(total\s+(?:de\s+la\s+)?tva\b|montant\s+(?:de\s+la\s+)?tva\b|tva\s*(?:totale|à payer)|total\s+btw|btw[- ]bedrag)/i;
    for (let i = 0; i < lignes.length; i++) if (FORT.test(lignes[i])) { const v = montantDe(lignes, i); if (v != null) return champ(fmtMontant(v), false); }
    const taux = lignes.filter(l => /\b(tva|btw)\b/i.test(l) && /\d+(?:[,.]\d+)?\s*%/.test(l) && !/\bBE\s?0?\d{3}[ .]?\d{3}[ .]?\d{3}\b/i.test(l));
    const parLigne = taux.map(montantsLigne).filter(a => a.length).map(a => Math.min(...a.map(Math.abs)));
    if (!parLigne.length) return champ('', false);
    const s = parLigne.reduce((a, b) => a + b, 0);
    return champ(fmtMontant(Math.round(s * 100) / 100), parLigne.length > 1, 'Plusieurs taux de TVA : les montants ont été additionnés.');
  }
  function htva(lignes) {
    for (let i = 0; i < lignes.length; i++) if (/(total\s*htva|hors\s*tva|total\s*h\.?t\.?|total\s*excl|sous[- ]?total\s*htva)/i.test(lignes[i])) { const v = montantDe(lignes, i); if (v != null) return v; }
    return null;
  }

  function iban(t) {
    const cands = (t.match(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g) || []).filter(s => /^BE/.test(s) || /iban/i.test(t));
    const ok = cands.find(ibanValide);
    if (ok) return champ(fmtIban(ok), false);
    if (cands.length) return champ(fmtIban(cands[0]), true, 'Le contrôle de l’IBAN est incorrect : relisez-le chiffre par chiffre.');
    return champ('', false);
  }

  function communication(t) {
    const m = /(?:\+{3}|\*{3})\s*(\d{3})\s*\/\s*(\d{4})\s*\/\s*(\d{5})\s*(?:\+{3}|\*{3})/.exec(t);
    if (!m) return champ('', false);
    const v = `+++${m[1]}/${m[2]}/${m[3]}+++`;
    return communicationValide(v) ? champ(v, false) : champ(v, true, 'Le chiffre de contrôle de la communication ne correspond pas : relisez-la sur le document.');
  }

  /** Analyse le texte d'un ticket ou d'une facture. Renvoie { vide, champs: { cle: { valeur, verifier, raison } } } */
  function extraire(texte) {
    const t = norm(texte), lignes = t.split('\n').map(l => l.trim()).filter(Boolean);
    const vide = !t.trim();
    const c = {
      fournisseur: vide ? champ('', true, 'Fournisseur non trouvé.') : fournisseur(lignes),
      date: dateDoc(t), numero: numero(t), total: total(lignes), tva: tva(lignes),
      iban: iban(t), communication: communication(t)
    };
    // Cohérence : HTVA + TVA = total → les deux montants sont confirmés
    const h = htva(lignes), tt = lireMontant(c.total.valeur || 'x'), tv = lireMontant(c.tva.valeur || 'x');
    if (h != null && tt != null && tv != null && Math.abs(h + tv - tt) < 0.015) { c.total = champ(c.total.valeur, false); c.tva = champ(c.tva.valeur, false); }
    return { vide, champs: c };
  }

  /* ---------- CSV (Excel belge : « ; », UTF-8 avec BOM) ---------- */
  const COLONNES = [['fichier', 'Fichier'], ...CHAMPS, ['aVerifier', 'À vérifier']];
  function cellule(v) {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = "'" + s;   // pas de formule exécutée par le tableur
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  /** Ligne exportée : la communication sans les « +++ » (sinon Excel croit à une formule) */
  const pourCsv = r => ({ ...r, communication: String(r.communication || '').replace(/^[+*]{3}|[+*]{3}$/g, '') });
  function versCsv(lignes) {
    const out = [COLONNES.map(c => c[1]).join(';')];
    for (const r of lignes) { const x = pourCsv(r); out.push(COLONNES.map(([k]) => cellule(x[k])).join(';')); }
    return '﻿' + out.join('\r\n') + '\r\n';
  }

  /* ---------- Liste gardée sur l'appareil ---------- */
  const store = () => (typeof localStorage !== 'undefined' ? localStorage : null);
  function liste() { try { return JSON.parse(store().getItem(CLE_LISTE) || '[]'); } catch { return []; } }
  function enregistrerListe(l) { try { store().setItem(CLE_LISTE, JSON.stringify(l)); } catch { /* stockage indisponible */ } }

  /* ---------- Fenêtre ---------- */
  function nomFichier() {
    const P = typeof PdfEd !== 'undefined' ? PdfEd : root.PdfEd;
    return (P && P.state && P.state.name) || 'document';
  }
  function afficher(texte, fichier) {
    const E = root.el, r = extraire(texte), entrees = {};
    fichier = fichier || nomFichier();
    const lignes = CHAMPS.map(([k, lab]) => {
      const c = r.champs[k], id = 'pr-' + k;
      const input = E('input', { id, type: 'text', value: c.valeur, class: 'pr-val' + (c.verifier ? ' pr-incertain' : ''), 'data-tip': `Valeur trouvée dans le document. Corrigez-la si elle est fausse.`, 'data-tip-title': lab });
      const badge = E('button', { type: 'button', class: 'pr-verif', hidden: !c.verifier, 'data-tip': c.raison + ' Cliquez pour confirmer la valeur.', 'data-tip-title': 'À vérifier' }, [icon('info'), ' À vérifier']);
      const confirmer = () => { badge.hidden = true; input.classList.remove('pr-incertain'); };
      badge.addEventListener('click', confirmer); input.addEventListener('input', confirmer);
      if (k === 'communication') input.addEventListener('change', () => { if (input.value.trim() && !communicationValide(input.value)) { badge.hidden = false; input.classList.add('pr-incertain'); toast('Communication structurée : le chiffre de contrôle ne correspond pas.'); } });
      if (k === 'iban') input.addEventListener('change', () => { if (input.value.trim() && !ibanValide(input.value)) { badge.hidden = false; input.classList.add('pr-incertain'); toast('IBAN : le contrôle est incorrect.'); } });
      entrees[k] = { input, badge };
      return E('div', { class: 'pr-ligne' }, [E('label', { for: id }, [lab]), input, badge]);
    });
    const valeurs = () => {
      const o = { fichier };
      for (const [k] of CHAMPS) o[k] = entrees[k].input.value.trim();
      o.aVerifier = CHAMPS.filter(([k]) => !entrees[k].badge.hidden).map(c => c[1]).join(', ');
      return o;
    };
    const n = liste().length;
    const inclure = E('input', { type: 'checkbox', id: 'pr-inclure', checked: n > 0, 'data-tip': 'Met dans le même fichier CSV les documents déjà ajoutés à la liste, puis ce document.', 'data-tip-title': 'Inclure la liste' });
    const vider = E('button', { type: 'button', class: 'btn', 'data-tip': 'Retire de la liste tous les documents ajoutés sur cet appareil.', 'data-tip-title': 'Vider la liste', onclick: () => { enregistrerListe([]); infoListe.hidden = true; inclure.checked = false; toast('Liste vidée.'); } }, [icon('trash-2'), ' Vider la liste']);
    const infoListe = E('div', { class: 'pr-liste', hidden: !n }, [E('label', {}, [inclure, ` Exporter aussi les ${n} document(s) de la liste`]), vider]);
    const corps = E('div', { class: 'pratiques' }, [
      r.vide ? E('p', { class: 'pr-avert', role: 'note' }, ['Aucun texte lisible dans ce document. Pour un scan ou une photo, lancez d’abord l’OCR (onglet Outils, « OCR »), ou remplissez les cases vous-même.']) : null,
      E('p', { class: 'pr-intro' }, ['Plume a lu ces informations dans le document, sur cet appareil. Corrigez ce qui est faux. Les cases marquées « À vérifier » sont incertaines : relisez-les sur le document.']),
      E('div', { class: 'pr-grille' }, lignes),
      infoListe
    ]);
    return root.dialog({
      title: 'Ticket ou facture : relever les montants', body: corps, width: 640,
      buttons: [
        { label: 'Annuler', value: null },
        { label: 'Ajouter à la liste', value: 'liste', onClick: () => { const l = liste(); l.push(valeurs()); enregistrerListe(l); toast(`Document ajouté à la liste (${l.length} document(s)). Exportez-la quand vous avez terminé.`, 4000); } },
        { label: 'Exporter en CSV', primary: true, value: 'csv', onClick: () => {
          const rows = (inclure.checked ? liste() : []).concat([valeurs()]);
          const base = rows.length > 1 ? 'tickets-et-factures' : String(fichier).replace(/\.[^.]+$/, '') + '-montants';
          root.downloadBlob(new Blob([versCsv(rows)], { type: 'text/csv;charset=utf-8' }), base + '.csv');
          toast(`Fichier CSV créé (${rows.length} document(s)). Il s’ouvre dans Excel ou LibreOffice.`, 4000);
        } }
      ]
    });
  }
  async function ouvrir() {
    const C = typeof Courrier !== 'undefined' ? Courrier : root.Courrier;
    return afficher(await C.texteOuvert());
  }

  const api = { extraire, communicationValide, ibanValide, lireMontant, versCsv, liste, afficher, ouvrir, CHAMPS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.Pratiques = api;

  /* ---------- Point d'entrée : éditeur PDF, onglet Outils › Reconnaissance ---------- */
  root.ICONS = root.ICONS || {};
  root.ICONS.receipt = '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>';
  const P = root.PdfEd;
  if (P && P.registerCommand) P.registerCommand({ id: 'po.pratique', label: 'Ticket ou facture', icon: 'receipt', tab: 'tools', group: 'Reconnaissance', short: 'Ticket / facture', order: 3,
    enabled: () => P.isOpen(), run: () => ouvrir().catch(e => { console.error(e); toast('Lecture du ticket impossible : ' + htmlEsc(e && e.message || e), 6000); }) });
})(typeof window !== 'undefined' ? window : globalThis);
