/* =====================================================================
   Plume — « Explique-moi ce courrier » (feuille de route V8-02)
   Résumé en langage clair d'un courrier administratif, calculé sur l'appareil :
   aucun texte n'est envoyé. Règles simples et vérifiables (pas d'IA) : qui écrit,
   de quoi il s'agit, ce qu'on vous demande, dates limites, montants, références.
   ===================================================================== */
(function (root) {
  'use strict';
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const ORGANISMES = [
    [/\bCPAS\b|centre public d.action sociale/i, 'le CPAS'],
    [/\bONEM\b|office national de l.emploi/i, 'l’ONEM (chômage)'],
    [/SPF\s*Finances|\bimpôts\b|avertissement[- ]extrait de rôle/i, 'le SPF Finances (impôts)'],
    [/mutualit|mutuelle|\bmutualité|solidaris|partenamut|\bMC\b|helan|\bLM\b|neutrale/i, 'votre mutuelle'],
    [/\bINAMI\b/i, 'l’INAMI'],
    [/\bFOREM\b|\bActiris\b|\bVDAB\b/i, 'le service de l’emploi (Forem, Actiris ou VDAB)'],
    [/\bcommune\b|administration communale|collège communal|\bbourgmestre\b/i, 'la commune'],
    [/\bpolice\b|zone de police|\bamende\b|perception immédiate/i, 'la police'],
    [/\bhuissier/i, 'un huissier de justice'],
    [/\btribunal\b|\bjustice de paix\b|\bgreffe\b/i, 'un tribunal'],
    [/\bécole\b|\bathénée\b|\binstitut\b|\bdirection de l.établissement\b/i, 'l’école'],
    [/\bpropriétaire\b|\bbailleur\b|\bloyer\b|\bbail\b/i, 'le propriétaire (logement)'],
    [/\bEngie\b|\bLuminus\b|\bTotalEnergies\b|\bORES\b|\bRESA\b|\bSWDE\b|\bVivaqua\b|fournisseur d.énergie|électricité|\bgaz\b/i, 'le fournisseur d’énergie ou d’eau'],
    [/\bProximus\b|\bOrange\b|\bTelenet\b|\bVOO\b|\bScarlet\b/i, 'l’opérateur de téléphone ou d’Internet'],
    [/\bbanque\b|\bBelfius\b|\bING\b|\bBNP\b|\bKBC\b|\bCBC\b|\bArgenta\b/i, 'la banque']
  ];
  const TYPES = [
    [/mise en demeure|dernier rappel|huissier|recouvrement/i, 'Mise en demeure ou recouvrement', 'C’est un avertissement sérieux : un paiement ou une réponse est attendu rapidement, sinon des frais ou une procédure peuvent suivre.'],
    [/rappel de paiement|\brappel\b.*\b(facture|paiement)|reste impayée|non payée|n.avons pas reçu (votre|le) paiement/i, 'Rappel de paiement', 'Une facture n’a pas encore été payée.'],
    [/avertissement[- ]extrait de rôle|déclaration (d.impôt|fiscale)|\bimpôt des personnes physiques\b/i, 'Courrier des impôts', 'Il concerne vos impôts : un montant à payer ou à recevoir, ou une déclaration à remplir.'],
    [/convocation|vous êtes (invité|prié)e? de vous présenter|rendez-vous|entretien/i, 'Convocation ou rendez-vous', 'On vous demande de venir à un rendez-vous.'],
    [/\bfacture\b|montant à payer|à payer avant|échéance/i, 'Facture', 'On vous demande de payer un montant.'],
    [/décision|nous avons (le regret|le plaisir) de vous informer|votre demande (a été|est) (acceptée|refusée)|accord|refus/i, 'Décision', 'Il vous informe d’une décision sur votre dossier.'],
    [/attestation|certificat|nous certifions/i, 'Attestation', 'C’est un document officiel qui confirme une situation (à conserver).'],
    [/(document|pièce)s? (manquant|à fournir|à renvoyer)|veuillez (nous )?(fournir|transmettre|renvoyer|compléter)/i, 'Demande de documents', 'On vous demande d’envoyer des documents ou de compléter un formulaire.']
  ];
  const ACTION = /(veuillez|merci de|nous vous (prions|demandons) de|vous devez|il vous (appartient|est demandé) de|nous vous invitons à|vous êtes (prié|invité)e? de|à (renvoyer|compléter|signer|payer|verser|nous faire parvenir))/i;
  const LIMITE = /(avant le|au plus tard|date limite|pour le|d.ici le|endéans|jusqu.au|échéance|à payer le|date d.échéance|ne pas dépasser)/i;

  const norm = t => String(t || '').replace(/\r/g, '').replace(/[ \t ]+/g, ' ');
  const phrases = t => norm(t).replace(/\n+/g, ' \n ').split(/(?<=[.!?])\s+|\n/).map(s => s.trim()).filter(Boolean);
  const court = (s, n = 220) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s;

  function dates(texte) {
    const out = [], vu = new Set();
    const ajoute = (j, m, a, idx) => {
      j = +j; m = +m; a = +a; if (a < 100) a += 2000;
      if (!(j >= 1 && j <= 31 && m >= 1 && m <= 12 && a >= 1990 && a <= 2100)) return;
      const iso = `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
      const avant = texte.slice(Math.max(0, idx - 60), idx), ctx = court(texte.slice(Math.max(0, idx - 80), idx + 40).replace(/\s+/g, ' ').trim(), 140);
      const limite = LIMITE.test(avant);
      if (vu.has(iso)) { if (limite) out.find(d => d.iso === iso).limite = true; return; }
      vu.add(iso); out.push({ iso, texte: `${j} ${MOIS[m - 1]} ${a}`, limite, contexte: ctx });
    };
    let m; const t = norm(texte);
    const re1 = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g;
    while ((m = re1.exec(t))) ajoute(m[1], m[2], m[3], m.index);
    const re2 = new RegExp('\\b(\\d{1,2})(?:er)?\\s+(' + MOIS.join('|') + ')\\s+(\\d{4})\\b', 'gi');
    while ((m = re2.exec(t))) ajoute(m[1], MOIS.indexOf(m[2].toLowerCase()) + 1, m[3], m.index);
    const delais = [];
    const re3 = /\b(?:dans (?:un délai de |les )?|endéans (?:les )?|sous )(\d{1,3}|quinze|huit|trente)\s+jours\b/gi;
    const mots = { huit: 8, quinze: 15, trente: 30 };
    while ((m = re3.exec(t))) delais.push(`${mots[m[1].toLowerCase()] || +m[1]} jours`);
    return { dates: out.sort((a, b) => (b.limite - a.limite) || a.iso.localeCompare(b.iso)), delais: [...new Set(delais)] };
  }

  function montants(t) {
    const out = [], re = /(?:(?:EUR|€)\s*(\d{1,3}(?:[ . ]\d{3})*(?:,\d{2})?|\d+(?:,\d{2})?)|(\d{1,3}(?:[ . ]\d{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s*(?:€|(?:EUR|euros?)\b))/gi;
    let m; while ((m = re.exec(t))) { const v = (m[1] || m[2]).replace(/[ . ]/g, ''); const s = v.includes(',') ? v : v + ',00'; if (!out.includes(s + ' €')) out.push(s + ' €'); }
    return out;
  }

  function analyser(texte) {
    const t = norm(texte), lignes = t.split('\n').map(l => l.trim()).filter(Boolean);
    const r = { type: null, explication: null, expediteur: null, objet: null, actions: [], dates: [], delais: [], montants: [], iban: [], communication: null, references: [], vide: !t.trim() };
    if (r.vide) return r;
    const tete = lignes.slice(0, 12).join('\n');
    const org = ORGANISMES.find(([re]) => re.test(tete)) || ORGANISMES.find(([re]) => re.test(t));
    r.expediteur = org ? org[1] : (lignes[0] && lignes[0].length < 80 ? lignes[0] : null);
    const obj = t.match(/^\s*(?:objet|concerne|concerné|betreft)\s*[:\-]\s*(.+)$/im);
    if (obj) r.objet = court(obj[1].trim(), 160);
    const ty = TYPES.find(([re]) => re.test(t));
    if (ty) { r.type = ty[1]; r.explication = ty[2]; }
    for (const p of phrases(t)) if (ACTION.test(p) && r.actions.length < 4 && !r.actions.includes(court(p))) r.actions.push(court(p));
    Object.assign(r, dates(t));
    r.montants = montants(t);
    r.iban = [...new Set((t.match(/\bBE\d{2}(?:\s?\d{4}){3}\b/g) || []).map(s => s.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim()))];
    const com = t.match(/\+{3}\s*(\d{3}\s*\/\s*\d{4}\s*\/\s*\d{5})\s*\+{3}/);
    if (com) r.communication = '+++' + com[1].replace(/\s/g, '') + '+++';
    const reRef = /(?:réf(?:érence)?\.?|n°\s*de\s*(?:dossier|client|contrat)|numéro\s*de\s*(?:dossier|client|contrat)|dossier\s*n°)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\/.\-]{2,30})/gi;
    let m; while ((m = reRef.exec(t))) if (!r.references.includes(m[1])) r.references.push(m[1]);
    return r;
  }

  // « de » + article : du CPAS, de l’ONEM, de la commune, de votre mutuelle, d’un huissier
  const de = x => /^le /.test(x) ? 'du ' + x.slice(3) : /^les /.test(x) ? 'des ' + x.slice(4) : /^(un|une) /.test(x) ? 'd’' + x : 'de ' + x;
  /** Phrase d'ensemble, en langage clair. */
  function enClair(r) {
    if (r.vide) return 'Ce document ne contient pas de texte lisible. Pour une photo ou un scan, lancez d’abord « Rendre lisible » ou l’OCR.';
    const lim = r.dates.find(d => d.limite);
    const p = [];
    p.push((r.expediteur ? `Ce courrier vient ${de(r.expediteur)}.` : 'L’expéditeur n’a pas été reconnu.') + (r.type ? ` Il s’agit probablement ${/^(Rappel|Courrier)/.test(r.type) ? 'd’un' : 'd’une'} ${r.type.toLowerCase()} : ${r.explication[0].toLowerCase() + r.explication.slice(1)}` : ''));
    if (r.montants.length) p.push(`Montant indiqué : ${r.montants[0]}${r.montants.length > 1 ? ' (d’autres montants figurent aussi dans le courrier)' : ''}.`);
    if (lim) p.push(`Date limite : ${lim.texte}.`);
    else if (r.delais.length) p.push(`Délai indiqué : ${r.delais[0]}.`);
    if (!r.actions.length && !lim && !r.montants.length) p.push('Aucune demande précise n’a été repérée : c’est peut-être un courrier d’information, à conserver.');
    return p.join(' ');
  }

  /* ---------- Fenêtre ---------- */
  function afficher(texte) {
    const r = analyser(texte), E = root.el;
    const ligne = (titre, valeurs) => valeurs && valeurs.length ? E('div', { class: 'cr-ligne' }, [E('h3', {}, [titre]), E('ul', {}, valeurs.map(v => E('li', {}, [v])))]) : null;
    const lim = r.dates.filter(d => d.limite), autres = r.dates.filter(d => !d.limite);
    const corps = E('div', { class: 'courrier' }, [
      E('p', { class: 'cr-clair' }, [enClair(r)]),
      r.vide ? null : E('div', {}, [
        r.objet ? ligne('Objet', [r.objet]) : null,
        ligne('Ce qu’on vous demande', r.actions),
        ligne('À ne pas oublier', [...lim.map(d => 'Date limite : ' + d.texte), ...r.delais.map(d => 'Délai : ' + d)]),
        ligne('Montants', r.montants),
        ligne('Pour payer', [...r.iban.map(i => 'Compte (IBAN) : ' + i), ...(r.communication ? ['Communication structurée : ' + r.communication] : [])]),
        ligne('Références à rappeler', r.references),
        ligne('Autres dates', autres.map(d => d.texte))
      ]),
      E('p', { class: 'cr-avert', role: 'note' }, ['⚠ Résumé automatique, calculé sur cet appareil sans rien envoyer. Il peut se tromper : vérifiez toujours le courrier original avant d’agir.'])
    ]);
    root.dialog({ title: 'Explique-moi ce courrier', body: corps, width: 620 });
    return r;
  }

  /** Texte du document ouvert : éditeur PDF (toutes les pages) ou document Word. */
  async function texteOuvert() {
    const P = typeof PdfEd !== 'undefined' ? PdfEd : root.PdfEd;
    if (P && P.isOpen && P.isOpen() && P.getTextItems && P.pageCount) {
      const n = P.pageCount(), parts = [];
      for (let i = 0; i < n; i++) {
        const items = await P.getTextItems(i); let y = null, l = '';
        for (const it of items) { const yy = it.base != null ? Math.round(it.base) : it.transform ? Math.round(it.transform[5]) : null;  if (y !== null && yy !== null && Math.abs(yy - y) > 2) { parts.push(l); l = ''; } l += (l && !l.endsWith(' ') ? ' ' : '') + it.str; y = yy; }
        parts.push(l);
      }
      return parts.join('\n');
    }
    const E = typeof Ed !== 'undefined' ? Ed : root.Ed, ed = E && E.editor;   // Ed : const globale, absente de window
    return ed ? ed.innerText : '';
  }
  async function ouvrir() { return afficher(await texteOuvert()); }

  const api = { analyser, enClair, afficher, ouvrir, texteOuvert };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Courrier = api;
})(typeof window !== 'undefined' ? window : globalThis);
