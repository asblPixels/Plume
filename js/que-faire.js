/* =====================================================================
   Plume — « Que voulez-vous faire ? » (V8-22, CDC-P01 / P03)
   On tape un mot (« réduire », « signer », « Word »…) : Plume propose
   l'action et la lance. Mots simples et synonymes français, sans tenir
   compte des accents ; clavier (flèches, Entrée, Échap) et toucher.
   Le même moteur sert dans la barre du haut (document), sur l'accueil
   (menu Fichier) et dans l'éditeur PDF.
   ===================================================================== */
'use strict';

const QueFaire = (() => {
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const VIDES = new Set(('un une le la les l de des du d en au aux a pour mon ma mes ce cet cette ces je j veux voudrais vouloir comment faire '
    + 'et ou par sur dans avec moi me m mettre il qu que quoi est svp').split(' '));
  const motsDe = s => norm(s).split(' ').filter(Boolean);

  /* ---------- Contexte ---------- */
  const pdfOuvert = () => !!(window.PdfEd && PdfEd.isOpen());
  const accueilOuvert = () => !!document.querySelector('#backstage.open');
  const contexte = () => pdfOuvert() ? 'pdf' : accueilOuvert() ? 'accueil' : 'texte';

  /** Choisit un fichier (fenêtre du système), l'ouvre dans Plume, puis lance « apres » */
  function choisir(accept, opts, apres) {
    const fi = $('#fileInput');
    const ouvrir = async (f, h) => { if (await App.openFile(f, h || null, null, opts) && apres) await apres(); };
    fi.accept = accept;
    App.fileInputCb = f => ouvrir(f);
    if (window.showOpenFilePicker && !window.plumeDesktop) {
      const ext = accept.split(',').filter(x => x.startsWith('.'));
      showOpenFilePicker({ types: [{ description: 'Documents', accept: { 'application/octet-stream': ext } }] })
        .then(async ([h]) => ouvrir(await h.getFile(), h)).catch(e => { if (e.name !== 'AbortError') fi.click(); });
      return;
    }
    fi.click();
  }
  /** Action sur un PDF : celui qui est ouvert, sinon Plume en demande un */
  const surPdf = fn => () => pdfOuvert() ? fn() : choisir('.pdf,application/pdf', { pdfMode: 'edit' }, fn);
  const docTexte = () => Formats.ACCEPT.split(',').filter(x => !/pdf/i.test(x)).join(',');

  /* ---------- Tâches (de partout : accueil, document, PDF) ----------
     mots : synonymes ; cle : mots pour lesquels cette tâche passe en premier ;
     re : tournure qui la désigne (sens d'une conversion) ; cmd : commandes du ruban couvertes (pas de doublon). */
  const TACHES = [
    { id: 'courrier', label: 'Écrire un courrier', icon: 'file-text', mots: 'lettre courrier rediger ecrire reclamation resiliation attestation modele cv candidature plainte demande', cle: 'courrier lettre rediger ecrire',
      run: () => Modeles.choisir() },
    { id: 'vierge', label: 'Nouveau document vierge', icon: 'file-plus', mots: 'nouveau document page blanche vide creer commencer texte', cle: 'nouveau vierge', cmd: ['new'],
      run: () => App.newDoc('blank') },
    { id: 'ouvrir', label: 'Ouvrir un fichier', icon: 'folder-open', mots: 'ouvrir fichier charger importer cle usb document recent', cle: 'ouvrir', cmd: ['open'],
      run: () => App.openPicker() },
    { id: 'enregistrer', label: 'Enregistrer', icon: 'save', mots: 'enregistrer sauver sauvegarder garder conserver', cle: 'enregistrer sauver sauvegarder', cmd: ['save'], kbd: 'Ctrl+S',
      run: () => pdfOuvert() ? PdfEd.run('save') : App.save() },
    { id: 'enregistrerSous', label: 'Enregistrer sous…', icon: 'download', mots: 'enregistrer sous copie autre nom format', cmd: ['saveAs'], kbd: 'F12', re: /\bsous\b|copie|autre nom/,
      run: () => pdfOuvert() ? PdfEd.run('saveAs') : App.save(true) },
    { id: 'imprimer', label: 'Imprimer', icon: 'printer', mots: 'imprimer imprimante impression papier', cle: 'imprimer imprimante impression', cmd: ['print'], kbd: 'Ctrl+P',
      run: () => pdfOuvert() ? PdfEd.run('print') : App.print() },
    { id: 'scanner', label: 'Scanner un papier', icon: 'document-scanner', mots: 'scanner scan numeriser photographier photo camera webcam telephone feuille papier', cle: 'scanner scan numeriser photographier camera', accueil: true,
      run: () => DocumentScanner.open() },
    { id: 'modifierPdf', label: 'Modifier un PDF', icon: 'pe-stamp', mots: 'pdf modifier editer annoter corriger surligner', cle: 'pdf annoter', sauf: 'pdf',
      run: () => App.openPdfPicker() },
    { id: 'signer', label: 'Remplir et signer un PDF', icon: 'pe-sign', mots: 'signer signature parapher remplir formulaire pdf', cle: 'signer signature parapher',
      run: surPdf(() => PdfEd.run('insSign')) },
    { id: 'remplir', label: 'Remplir un formulaire PDF', icon: 'pe-stamp', mots: 'remplir formulaire cases completer champs pdf', cle: 'formulaire remplir',
      run: surPdf(() => toast('Cliquez dans les cases du PDF pour les remplir.')) },
    { id: 'reduire', label: 'Réduire un PDF pour l’e-mail', icon: 'po-compress', mots: 'reduire compresser alleger optimiser taille poids lourd gros mail email courriel pdf', cle: 'reduire compresser alleger lourd', cmd: [],
      run: surPdf(() => PdfEd.run('po.compress')) },
    { id: 'versPdf', label: 'Convertir un document en PDF', icon: 'file-down', mots: 'convertir transformer exporter word docx odt document vers pdf', cmd: ['exportPdf'], kbd: 'Ctrl+Maj+P',
      re: /(word|docx|doc|odt|document|texte|fichier)\b.*\bpdf|(convertir|transformer|exporter|enregistrer|creer|faire) (en |un )?pdf/,
      run: ctx => ctx === 'pdf' ? toast('Ce document est déjà un PDF.') : ctx === 'texte' ? App.saveAs('pdf') : choisir(docTexte(), {}, () => App.saveAs('pdf')) },
    { id: 'versWord', label: 'Convertir un PDF en Word', icon: 'pe-word', mots: 'convertir transformer pdf vers word docx modifiable', cle: 'word docx', re: /pdf\b.*\b(word|docx|modifiable|texte)/,
      run: () => pdfOuvert() ? PdfEd.run('toWord') : choisir('.pdf,application/pdf', { pdfMode: 'convert' }, () => App.saveAs('docx')) },
    { id: 'fusionner', label: 'Assembler plusieurs PDF', icon: 'files', mots: 'fusionner assembler combiner regrouper joindre plusieurs pdf', cle: 'fusionner assembler combiner regrouper',
      run: surPdf(() => PdfEd.run('pages.merge')) },
    { id: 'imagesPdf', label: 'Photos vers PDF', icon: 'image', mots: 'photos images jpg jpeg png vers pdf', cle: 'photos images jpg', re: /(photo|image|jpg|jpeg|png).*pdf/,
      run: () => PdfEd.run('po.img2pdf') },
    { id: 'ocr', label: 'Rendre le texte sélectionnable (OCR)', icon: 'po-scan', mots: 'ocr reconnaitre texte selectionnable copier rechercher scanne', cle: 'ocr selectionnable reconnaitre',
      run: surPdf(() => PdfEd.run('po.ocr')) },
    { id: 'transfert', label: 'Échanger entre deux appareils', icon: 'send', mots: 'transfert transferer telephone smartphone ordinateur qr reseau wifi recevoir document', cle: 'transfert transferer qr smartphone', accueil: true, run: () => TransfertLauncher.ouvrir() },
    { id: 'envoyer', label: 'Envoyer par e-mail', icon: 'send', mots: 'envoyer mail email courriel partager transmettre joindre', cle: 'envoyer partager transmettre', cmd: ['send'],
      run: () => pdfOuvert() ? PdfEd.run('po.share') : App.send() },
    { id: 'proteger', label: 'Protéger un PDF par mot de passe', icon: 'lock', mots: 'proteger mot passe verrouiller securiser chiffrer', cle: 'proteger passe verrouiller',
      run: surPdf(() => PdfEd.run('po.protect')) },
    { id: 'expliquer', label: 'Explique-moi ce courrier', icon: 'messages-square', mots: 'expliquer explique comprendre resumer resume', cle: 'explique expliquer comprendre', cmd: ['explain'],
      run: () => pdfOuvert() ? PdfEd.run('po.explain') : Courrier.ouvrir() },
    { id: 'lire', label: 'Lire à voix haute', icon: 'volume-2', mots: 'lire voix haute ecouter lis', cle: 'voix ecouter', cmd: ['speak'],
      run: () => pdfOuvert() ? PdfEd.run('po.speak') : App.speak() },
    { id: 'options', label: 'Options', icon: 'sliders-horizontal', mots: 'options preferences reglages parametres configurer langue', cle: 'options preferences reglages parametres', accueil: true,
      run: () => Backstage.open('prefs') },
    { id: 'aide', label: 'Découvrir Plume', icon: 'book-open', mots: 'aide guide apprendre tutoriel decouvrir debuter', cle: 'aide guide apprendre', accueil: true,
      run: () => Backstage.open('learn') }
  ];
  const COUVERTES = new Set(TACHES.flatMap(t => t.cmd || []));
  /* mots de tous les jours pour quelques outils PDF au nom technique */
  const SYN_PDF = { 'pages.rotate': 'tourner pivoter rotation page droite', 'pages.rotateleft': 'tourner pivoter rotation page gauche', 'pages.delete': 'supprimer enlever retirer page',
    'pages.extract': 'extraire separer page', 'pages.split': 'diviser couper separer', 'pages.numbers': 'numeroter numero page', 'pages.crop': 'rogner recadrer couper marges',
    'pages.blank': 'ajouter page vide', redact: 'masquer cacher noircir caviarder', whiteout: 'effacer blanc correcteur', text: 'ecrire ajouter texte', note: 'commentaire note',
    'forms.detect': 'cases champs formulaire detecter', 'po.unprotect': 'enlever mot passe deverrouiller', 'po.sanitize': 'nettoyer donnees cachees', markCheck: 'cocher coche' };
  const PDF_COUVERTES = new Set(['save', 'saveAs', 'print', 'toWord', 'insSign', 'po.compress', 'po.ocr', 'po.explain', 'po.speak', 'po.img2pdf', 'po.share', 'po.protect', 'pages.merge']);

  /* ---------- Éléments cherchables selon l'écran ---------- */
  function elements() {
    const ctx = contexte(), out = TACHES.filter(t => t.sauf !== ctx).map(t => ({ ...t, genre: 'tache', texte: motsDe(t.label), syn: motsDe(t.mots), cles: motsDe(t.cle) }));
    if (ctx === 'pdf') {
      for (const c of [...PdfEd.commands.values(), ...PdfEd.tools.values()]) {
        if (c.hidden || PDF_COUVERTES.has(c.id) || (c.enabled && !c.enabled())) continue;
        const onglet = (PdfEd.tabs.find(t => t.id === c.tab) || {}).label || '';
        out.push({ id: 'pdf:' + c.id, label: c.label, icon: c.icon || 'sparkles', kbd: c.kbd, lieu: onglet, genre: 'pdf', texte: motsDe(c.label), syn: motsDe((c.group || '') + ' ' + onglet + ' ' + (SYN_PDF[c.id] || '')), cles: [],
          run: () => c.kind === 'tool' ? PdfEd.setTool(c.id) : PdfEd.run(c.id) });
      }
    } else if (typeof CMD !== 'undefined') {
      for (const c of Object.values(CMD)) {
        if (!c.icon || c.hidden || COUVERTES.has(c.id)) continue;
        out.push({ id: 'cmd:' + c.id, label: c.label, icon: c.icon, kbd: c.kbd, genre: 'cmd', texte: motsDe(c.label), syn: [], cles: [], run: () => { Ed.focus(); c.run(); } });
      }
    }
    return out;
  }

  /* ---------- Correspondance ---------- */
  const prefixe = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
  /** Note d'un mot tapé face à une liste de mots : exact 10, début de mot 8, même racine 5 (« signer » / « signature ») */
  function noteMot(t, liste) {
    let best = 0;
    for (const w of liste) {
      if (w === t) return 10;
      if (w.startsWith(t)) best = Math.max(best, t.length > 1 ? 8 : 5);
      else if (t.length >= 4 && w.length >= 4) { const p = prefixe(t, w); if (p >= 4 && p >= Math.min(t.length, w.length) - 3) best = Math.max(best, 5); }
    }
    return best;
  }
  function note(e, q, toks) {
    let s = 0;
    for (const t of toks) {
      const n = Math.max(noteMot(t, e.texte), noteMot(t, e.syn) * .85);
      s += n ? n + (e.cles.includes(t) ? 5 : 0) : -6;
    }
    if (e.re && e.re.test(q)) s += 12;
    const l = norm(e.label); if (l === q) s += 5; else if (l.startsWith(q)) s += 3;
    return s + (e.genre === 'tache' ? 2 : 0);
  }
  /** Résultats triés pour une requête (vide : les tâches principales) */
  function chercher(requete, max = 8) {
    const q = norm(requete);
    const els = elements();
    if (!q) return els.filter(e => e.genre === 'tache').slice(0, max);
    let toks = q.split(' ').filter(t => !VIDES.has(t));
    if (!toks.length) toks = q.split(' ');
    return els.map(e => ({ e, s: note(e, q, toks) })).filter(x => x.s > 4).sort((a, b) => b.s - a.s).slice(0, max).map(x => x.e);
  }
  /** Lance une action (ferme l'accueil si l'action se passe dans le document) */
  function lancer(e) {
    const ctx = contexte();   // l'écran d'où l'action est demandée (accueil, document ou PDF)
    if (!e.accueil && ctx === 'accueil') Backstage.close();
    try { const r = e.run(ctx); if (r && r.catch) r.catch(err => console.error(err)); } catch (err) { console.error(err); toast('Action impossible ici : ' + htmlEsc(err.message || err)); }
  }

  /* ---------- Champ de recherche (barre du haut, accueil, PDF) ---------- */
  let nId = 0;
  function attacher(inp, res, { avantLancer } = {}) {
    let sel = 0, items = [];
    const id = res.id || (res.id = 'qfRes' + (++nId));
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-controls', id); inp.setAttribute('aria-expanded', 'false');
    res.setAttribute('role', 'listbox'); res.classList.add('cmd-results');
    const fermer = () => { res.classList.remove('open'); inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
    const go = e => { fermer(); inp.value = ''; inp.blur(); if (avantLancer) avantLancer(e); lancer(e); };
    const render = () => {
      items = chercher(inp.value);
      res.textContent = '';
      if (!items.length && inp.value.trim()) res.append(el('div', { class: 'qf-vide' }, ['Aucune action trouvée. Essayez un autre mot, par exemple « PDF » ou « imprimer ».']));
      items.forEach((c, i) => res.append(el('button', { type: 'button', role: 'option', id: id + '-' + i, class: i === sel ? 'sel' : '', 'aria-selected': i === sel ? 'true' : 'false', 'data-qf': c.id,
        onmousedown: ev => ev.preventDefault(), onclick: () => go(c) },
      [icon(c.icon), el('span', { class: 'qf-lab' }, [c.label]), c.lieu ? el('span', { class: 'qf-lieu' }, [c.lieu]) : null, c.kbd ? el('span', { class: 'kbd' }, [c.kbd]) : null])));
      const ouvert = res.childNodes.length > 0;
      res.classList.toggle('open', ouvert); inp.setAttribute('aria-expanded', String(ouvert));
      if (items[sel]) inp.setAttribute('aria-activedescendant', id + '-' + sel);
      const s = res.querySelector('.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
    };
    inp.addEventListener('input', () => { sel = 0; render(); });
    inp.addEventListener('focus', () => { sel = 0; render(); });
    inp.addEventListener('blur', () => setTimeout(fermer, 150));
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[sel]) go(items[sel]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (inp.value) { inp.value = ''; sel = 0; render(); } else { fermer(); inp.blur(); if (contexte() === 'texte') Ed.focus(); } }
    });
  }

  /** Bloc de l'accueil : le champ et quelques tâches courantes, à un clic */
  const RAPIDES = ['signer', 'reduire', 'versPdf', 'versWord'];
  function accueil() {
    const inp = el('input', { type: 'search', id: 'qfAccueil', class: 'qf-champ', placeholder: 'Que voulez-vous faire ? (Alt+Q)', autocomplete: 'off', spellcheck: 'false',
      'data-tip-title': 'Que voulez-vous faire ?', 'data-tip': 'Tapez un mot (« réduire », « signer », « Word », « scanner »…) : Plume trouve l’action ; Entrée la lance.', 'data-tip-kbd': 'Alt+Q' });
    const res = el('div', { class: 'qf-res' });
    attacher(inp, res);
    const puces = RAPIDES.map(k => TACHES.find(t => t.id === k)).map(t => el('button', { type: 'button', class: 'qf-puce', 'data-qf': t.id, 'data-tip-title': t.label, 'data-tip': INFOS[t.id], onclick: () => lancer(t) }, [icon(t.icon), t.label]));
    return el('div', { class: 'qf-accueil' }, [el('div', { class: 'qf-champ-wrap' }, [icon('search'), inp, res]), el('div', { class: 'qf-puces' }, puces)]);
  }
  const INFOS = {
    signer: 'Choisissez un PDF : il s’ouvre avec la fenêtre de signature. Remplissez les cases, placez la signature, enregistrez.',
    reduire: 'Choisissez un PDF : Plume le rend plus léger pour pouvoir l’envoyer par e-mail.',
    versPdf: 'Choisissez un document Word, OpenDocument ou texte : Plume en fait un PDF.',
    versWord: 'Choisissez un PDF : Plume récupère le texte et l’enregistre en document Word modifiable.'
  };

  /** Champ dans la barre de titre de l'éditeur PDF (construite à la première ouverture) */
  function dansPdf() {
    const barre = document.querySelector('#pdfEd .pe-title');
    if (!barre || barre.querySelector('#qfPdf')) return;
    const inp = el('input', { id: 'qfPdf', class: 'qf-champ', placeholder: 'Que voulez-vous faire ? (Alt+Q)', autocomplete: 'off', spellcheck: 'false',
      'data-tip-title': 'Que voulez-vous faire ?', 'data-tip': 'Tapez un mot (« signer », « réduire », « tourner », « Word »…) : Plume trouve l’outil ; Entrée le lance.', 'data-tip-kbd': 'Alt+Q' });
    const res = el('div', { class: 'qf-res' });
    attacher(inp, res);
    const wrap = el('div', { class: 'qf-pdf' }, [icon('search'), inp, res]);
    const grow = barre.querySelector('.pe-grow');
    if (grow) grow.replaceWith(wrap); else barre.append(wrap);
  }

  /** Alt+Q : le champ de l'écran visible */
  function focus() {
    if (pdfOuvert()) { dansPdf(); const i = $('#qfPdf'); if (i) return i.focus(); }
    if (accueilOuvert()) { const i = $('#qfAccueil'); if (i) return i.focus(); }
    $('#cmdSearch').focus();
  }

  function init() {
    const inp = $('#cmdSearch'), res = $('#cmdResults');
    if (inp && res) attacher(inp, res);
    new MutationObserver(() => { if (document.querySelector('#pdfEd .pe-title') && !$('#qfPdf')) dansPdf(); }).observe(document.body, { childList: true });
  }

  return { TACHES, chercher, lancer, attacher, accueil, focus, init, norm };
})();
window.QueFaire = QueFaire;
