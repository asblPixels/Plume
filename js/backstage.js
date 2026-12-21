/* =====================================================================
   Plume — menu Fichier (backstage), modèles et boîtes de dialogue
   ===================================================================== */
'use strict';

const TEMPLATES = {
  blank: { name: 'Document vierge', html: '<p><br></p>' },
  letter: {
    name: 'Lettre', html:
      '<p style="text-align:right">Boussu, le ' + new Date().toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' }) + '</p>' +
      '<p><b>Expéditeur</b><br>Nom Prénom<br>Rue, numéro<br>Code postal Localité</p><p><br></p>' +
      '<p style="margin-left:240pt"><b>Destinataire</b><br>Nom Prénom<br>Rue, numéro<br>Code postal Localité</p><p><br></p>' +
      '<p><b>Objet :</b> objet de votre courrier</p><p><br></p><p>Madame, Monsieur,</p>' +
      '<p style="text-align:justify">Rédigez ici le corps de votre lettre. Présentez la raison de votre courrier dans un premier paragraphe, puis développez vos arguments.</p>' +
      '<p style="text-align:justify">Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.</p><p><br></p><p style="margin-left:240pt">Signature</p>'
  },
  cv: {
    name: 'Curriculum vitae', html:
      '<h1 class="title">Prénom Nom</h1><p class="subtitle">Intitulé du poste recherché</p>' +
      '<p>📍 Ville · ✉ adresse@exemple.be · ☎ 04xx xx xx xx</p>' +
      '<h1>Profil</h1><p>Deux ou trois phrases qui résument vos compétences et ce que vous recherchez.</p>' +
      '<h1>Expérience</h1><h2>Poste — Employeur</h2><p><i>Janvier 2022 – aujourd’hui</i></p><ul><li>Réalisation principale</li><li>Réalisation chiffrée</li></ul>' +
      '<h1>Formation</h1><h2>Diplôme — Établissement</h2><p><i>2018 – 2021</i></p>' +
      '<h1>Compétences</h1><ul><li>Compétence 1</li><li>Compétence 2</li><li>Langues : français (maternel), néerlandais (B1)</li></ul>'
  },
  report: {
    name: 'Rapport', html:
      '<h1 class="title">Titre du rapport</h1><p class="subtitle">Sous-titre ou service — ' + new Date().getFullYear() + '</p>' +
      '<h1>Introduction</h1><p>Présentez le contexte et l’objectif du rapport.</p><h1>Analyse</h1><h2>Premier point</h2><p>Développement.</p>' +
      '<table data-borders="all" style="width:600px"><colgroup><col style="width:300px"><col style="width:300px"></colgroup><tbody><tr data-header="1"><td style="background-color:#DCE8F8"><p><b>Indicateur</b></p></td><td style="background-color:#DCE8F8"><p><b>Valeur</b></p></td></tr><tr><td><p>Exemple</p></td><td><p>42</p></td></tr></tbody></table>' +
      '<h1>Conclusion</h1><p>Résumez les enseignements et les recommandations.</p>'
  },
  minutes: {
    name: 'Compte rendu de réunion', html:
      '<h1 class="title">Compte rendu de réunion</h1><p><b>Date :</b> ' + new Date().toLocaleDateString('fr-BE') + '<br><b>Lieu :</b> <br><b>Présents :</b> <br><b>Excusés :</b> </p>' +
      '<h1>Ordre du jour</h1><ol><li>Point 1</li><li>Point 2</li><li>Divers</li></ol><h1>Décisions</h1><ul><li>Décision prise</li></ul>' +
      '<h1>Actions</h1><table data-borders="all" style="width:600px"><colgroup><col style="width:300px"><col style="width:150px"><col style="width:150px"></colgroup><tbody><tr data-header="1"><td><p><b>Action</b></p></td><td><p><b>Responsable</b></p></td><td><p><b>Échéance</b></p></td></tr><tr><td><p><br></p></td><td><p><br></p></td><td><p><br></p></td></tr></tbody></table>'
  }
};

const Backstage = {
  open(section = 'home') {
    const bs = $('#backstage');
    this.section = section;
    bs.innerHTML = '';
    const side = el('div', { class: 'bs-side' });
    const main = el('div', { class: 'bs-main' });
    // même ordre que Word : Accueil, Nouveau, Ouvrir | Informations, Enregistrer, Enregistrer sous, Imprimer, Partager, Exporter | Options
    const nav = [['home', 'Accueil', 'feather'], ['new', 'Nouveau', 'file-plus'], ['open', 'Ouvrir', 'folder-open'], ['info', 'Informations', 'info'],
      ['save', 'Enregistrer', 'save'], ['saveas', 'Enregistrer sous', 'download'], ['print', 'Imprimer', 'printer'], ['share', 'Partager', 'send'], ['export', 'Exporter', 'file-down']];
    side.append(el('button', { class: 'bs-back', onclick: () => this.close(), title: 'Retour au document (Échap)' }, [icon('arrow-left'), el('span', { class: 't' }, ['Retour'])]));
    for (const [id, l, ic] of nav) {
      if (id === 'quit' && !App.canQuit()) continue;   // pas de bouton mort (onglet de navigateur, iPhone)
      if (id === 'info') side.append(el('div', { class: 'bs-sep' }));
      side.append(el('button', { class: section === id ? 'on' : '', 'data-bs': id, onclick: () => this.go(id) }, [icon(ic), el('span', { class: 't' }, [l])]));
    }
    side.append(el('div', { class: 'sp' }));
    for (const [id, l, ic] of [['learn', 'Découvrir Plume', 'book-open'], ['prefs', 'Options', 'sliders-horizontal'], ['about', 'À propos', 'sparkles'], ['quit', 'Quitter Plume', 'x']]) {
      if (id === 'quit' && !App.canQuit()) continue;   // pas de bouton mort (onglet de navigateur, iPhone)
      side.append(el('button', { class: section === id ? 'on' : '', 'data-bs': id, onclick: () => this.go(id) }, [icon(ic), el('span', { class: 't' }, [l])]));
    }
    bs.append(side, main);
    bs.classList.add('open');
    this.render(section, main);
    this._esc = e => { if (e.key === 'Escape') this.close(); };
    document.addEventListener('keydown', this._esc);
  },
  go(id) {
    if (id === 'save') { this.close(); App.save(); return; }
    if (id === 'print') { this.close(); App.print(); return; }
    if (id === 'saveas') { this.close(); App.save(true); return; }
    if (id === 'share') { this.close(); App.send(); return; }
    if (id === 'quit') { this.close(); App.requestQuit(); return; }
    this.open(id);
  },
  close() { $('#backstage').classList.remove('open'); document.removeEventListener('keydown', this._esc); Ed.focus(); },

  tplGrid(max = 0) {
    const g = el('div', { class: 'tpl-grid' + (max ? ' tpl-ligne' : '') });
    for (const [k, t] of Object.entries(TEMPLATES).slice(0, max || undefined)) {
      const th = el('div', { class: 'thumb' }, [el('div', { class: 'np-tpl', html: t.html })]);
      g.append(el('button', { class: 'tpl', onclick: () => { this.close(); App.newDoc(k); } }, [th, t.name]));
    }
    return g;
  },
  epingles() { try { return JSON.parse(localStorage.getItem('plume-epingles') || '[]'); } catch (e) { return []; } },
  /** Récents / Épinglés façon Word : onglets (ou titre, page Ouvrir), recherche, emplacement, date, épingle.
   *  box.vue('recents' | 'epingles') change de vue (colonne d'emplacements de la page Ouvrir). */
  async fichiers(limit = 12, { vue = 'recents', onglets = true } = {}) {
    const box = el('section', { class: 'bs-fichiers', 'aria-label': 'Documents' });
    const tabs = el('div', { class: 'bs-onglets', role: 'tablist' });
    const titre = el('h2', { class: 'bs-fichiers-titre' });
    const champ = el('input', { type: 'search', class: 'bs-recherche', placeholder: 'Rechercher', 'aria-label': 'Rechercher un document récent' });
    const zone = el('div');
    const dessiner = async () => {
      const liste = await this.recent(limit, { epingles: vue === 'epingles', filtre: champ.value.trim().toLowerCase(), onChange: dessiner });
      zone.replaceChildren(liste);
      for (const b of tabs.children) { const on = b.dataset.vue === vue; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
      titre.textContent = vue === 'epingles' ? 'Documents épinglés' : 'Documents récents';
    };
    for (const [v, l] of [['recents', 'Récents'], ['epingles', 'Épinglés']]) tabs.append(el('button', { type: 'button', role: 'tab', 'data-vue': v, onclick: () => { vue = v; dessiner(); } }, [l]));
    champ.addEventListener('input', dessiner);
    box.append(el('div', { class: 'bs-fichiers-tete' }, [onglets ? tabs : titre, el('label', { class: 'bs-recherche-wrap' }, [icon('search'), champ])]), zone);
    box.vue = v => { vue = v; return dessiner(); };
    await dessiner();
    return box;
  },
  async recent(limit = 20, { epingles = false, filtre = '', onChange = null } = {}) {
    const list = el('div', { class: 'recent-list' });
    const pins = this.epingles();
    let docs = await Store.listDocs().catch(() => []);
    docs = docs.filter(d => (!epingles || pins.includes(d.id)) && (!filtre || (d.name || '').toLowerCase().includes(filtre)));
    docs.sort((a, b) => (pins.includes(b.id) - pins.includes(a.id)) || (b.updated - a.updated));
    docs = docs.slice(0, limit);
    if (!docs.length) list.append(el('div', { class: 'np-empty' }, [epingles ? 'Aucun document épinglé. Survolez un document récent et cliquez sur l’épingle pour le garder en haut de la liste.' : filtre ? 'Aucun document ne correspond à cette recherche.' : 'Aucun document récent sur cet appareil.']));
    else list.append(el('div', { class: 'rec rec-tete', 'aria-hidden': 'true' }, [icon('file-text', 'cale'), el('span', { class: 'rec-nom' }, ['Nom']), el('span', { class: 'meta' }, ['Date de modification']), el('span', { class: 'pin cale' }, [icon('pin')]), el('span', { class: 'del cale' }, [icon('trash-2')])]));   // cales invisibles : colonnes alignées sur les lignes
    for (const d of docs) {
      const epingle = pins.includes(d.id);
      const row = el('button', { class: 'rec', 'data-id': d.id, onclick: () => { this.close(); App.openStored(d.id); } }, [icon('file-text'),
        el('span', { class: 'rec-nom' }, [el('b', {}, [d.name || 'Sans titre']), el('small', {}, ['Sur cet appareil'])]), window.Classement ? Classement.etiquette(d.id, d.name) : null, el('span', { class: 'meta' }, [fmtDate(d.updated)])]);
      const pin = el('span', { class: 'pin' + (epingle ? ' on' : ''), role: 'button', tabindex: '0', title: epingle ? 'Détacher de la liste' : 'Épingler en haut de la liste', 'aria-pressed': epingle, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); } },
        onclick: async e => { e.stopPropagation(); const p = this.epingles(), i = p.indexOf(d.id); if (i >= 0) p.splice(i, 1); else p.unshift(d.id); localStorage.setItem('plume-epingles', JSON.stringify(p.slice(0, 50)));
          if (!onChange) { this.open(this.section || 'home'); return; }
          const retour = e.detail === 0;   // clavier : garder le focus sur l'épingle
          await onChange();
          const pinEl = retour && document.querySelector('#backstage .rec[data-id="' + CSS.escape(String(d.id)) + '"] .pin');
          if (pinEl) pinEl.focus(); } }, [icon('pin')]);
      row.append(pin);
      const del = el('span', { class: 'del', title: 'Retirer de la liste', onclick: async e => { e.stopPropagation(); if (d.id === App.docId) { toast('Document ouvert : impossible de le retirer'); return; } await Store.delDoc(d.id); if (window.Classement) Classement.oublier(d.id); row.remove(); } }, [icon('trash-2')]);
      row.append(del);
      list.append(row);
    }
    return list;
  },

  /** Mode confidentiel : réglage visible sur l'accueil */
  privacyBox() {
    if (Config.kiosque()) return Config.bandeauInvite();   // V9-19 espace public numérique
    // le choix est fait une fois (fenêtre au premier lancement) ; ici, simple rappel + « Modifier »
    const on = App.keepLocal();
    return el('div', { class: 'bs-privacy', role: 'status' }, [icon(on ? 'save' : 'lock'), el('span', {}, [
      el('b', {}, ['Copie de secours : ' + (on ? 'activée' : 'désactivée')]), ' — ',
      on ? 'votre travail est protégé sur cet appareil.' : 'rien n’est gardé sur cet appareil (ordinateur partagé).',
      Config.copieImposee() ? ' ' + Config.NOTE : '']),
      Config.copieImposee() ? null : el('button', { type: 'button', class: 'btn bs-privacy-mod', onclick: async () => { if (await App.backupDialog(false)) this.open('home'); } }, ['Modifier'])]);
  },

  async render(id, main) {
    switch (id) {
      case 'home':
        main.append(el('h1', {}, [new Date().getHours() >= 18 ? 'Bonsoir' : 'Bonjour']), el('p', { class: 'bs-sub' }, ['Que souhaitez-vous faire aujourd’hui ?']),
          el('div', { style: { display: 'flex', gap: '12px', alignItems: 'center', margin: '4px 0 16px' } }, [el('img', { src: 'artwork/plum-merci.png', alt: 'Plum vous remercie', width: 110, height: 110, style: { borderRadius: '12px', objectFit: 'cover', flex: 'none' } }), el('p', { style: { margin: '0', color: 'var(--ui-fg-2)' } }, ['Merci d’avoir choisi Plume ! Il est créé et maintenu par Pixel’s ASBL, une association locale de Boussu.'])]),
          QueFaire.accueil(),   // V8-22 : « Que voulez-vous faire ? » et tâches courantes à un clic
          // trois gros boutons pour débuter ; le reste en dessous, plus discret
          el('div', { class: 'bs-actions bs-trois' }, [
            el('button', { class: 'bs-card bs-big', 'data-act': 'write-letter', onclick: () => { this.close(); Modeles.choisir(); } }, [el('span', { class: 'bs-ico' }, [icon('file-text', 'lg')]), el('b', {}, ['Rédiger']), el('span', { class: 'bs-desc' }, ['Réclamation, résiliation, attestation, CV… Vous remplissez des cases, Plume met en page.'])]),
            el('button', { class: 'bs-card bs-big bs-card-pdf', 'data-act': 'edit-pdf', onclick: () => { this.close(); App.openPdfPicker(); } }, [el('span', { class: 'bs-ico' }, [icon('pe-stamp', 'lg')]), el('b', {}, ['Modifier un PDF']), el('span', { class: 'bs-desc' }, ['Remplir, signer, annoter, réduire ou assembler un PDF.'])]),
            el('button', { class: 'bs-card bs-big', 'data-act': 'scan-document', onclick: () => DocumentScanner.open() }, [el('span', { class: 'bs-ico' }, [icon('document-scanner', 'lg')]), el('b', {}, ['Scanner un papier']), el('span', { class: 'bs-desc' }, ['Photographier une ou plusieurs pages et obtenir un PDF.'])])
          ]),
          el('div', { class: 'bs-actions bs-autres' }, [
            el('button', { class: 'bs-card bs-card-new', onclick: () => { this.close(); App.newDoc('blank'); } }, [el('span', { class: 'bs-ico' }, [icon('file-plus', 'lg')]), el('b', {}, ['Document vierge']), el('span', { class: 'bs-desc' }, ['Une page blanche, prête à écrire.'])]),
            el('button', { class: 'bs-card bs-card-open', onclick: () => { this.close(); App.openPicker(); } }, [el('span', { class: 'bs-ico' }, [icon('folder-open', 'lg')]), el('b', {}, ['Ouvrir un fichier…']), el('span', { class: 'bs-desc' }, ['Word, OpenDocument, PDF, texte… depuis l’ordinateur ou une clé USB.'])]),
            el('button', { class: 'bs-card', 'data-act': 'transfer-document', title: 'Échange un document entre deux appareils sur le même réseau, avec confirmation et sans serveur de fichiers.', onclick: () => TransfertLauncher.ouvrir() }, [el('span', { class: 'bs-ico' }, [icon('send', 'lg')]), el('b', {}, ['Échanger entre deux appareils']), el('span', { class: 'bs-desc' }, ['QR de connexion, consentement et copie vérifiée.'])]),
            window.Carnet ? el('button', { class: 'bs-card bs-card-carnet', onclick: () => Carnet.ouvrir() }, [el('span', { class: 'bs-ico' }, [icon('notebook-pen', 'lg')]), el('b', {}, ['Carnet de notes']), el('span', { class: 'bs-desc' }, ['Notes rapides et listes à cocher, rangées par dossier.'])]) : null
          ]),
          el('div', { class: 'bs-titre-ligne' }, [el('h2', {}, ['Nouveau']), el('button', { type: 'button', class: 'bs-lien', onclick: () => this.go('new') }, ['Plus de modèles', icon('arrow-right')])]),
          this.tplGrid(6));
        const etab = Config.bloc();   // V9-18 modèles de l'établissement
        if (etab) main.append(etab);
        const docs = await Store.listDocs().catch(() => []);
        const lost = App.keepLocal() && docs.find(d => d.unsaved && d.id !== App.docId);
        if (lost) main.insertBefore(el('div', { class: 'bs-recup', role: 'status' }, [icon('save'), el('span', {}, [el('b', {}, [lost.name || 'Un document']), ' n’avait pas été enregistré. Plume en a gardé une copie sur cet appareil.']),
          el('button', { class: 'btn primary', title: 'Rouvre la copie de secours de ce document.', onclick: () => { this.close(); App.openStored(lost.id); } }, ['Le récupérer'])]), main.children[2]);
        const rappel = window.PenseBete && PenseBete.encadreAccueil(() => this.close());
        if (rappel) main.insertBefore(rappel, main.children[2]);
        if (App.keepLocal()) main.append(await this.fichiers(8));
        else if (docs.length) main.append(el('h2', {}, ['Copies gardées sur cet appareil par une version précédente']), await this.recent(8),
          el('button', { class: 'btn', onclick: async () => { await App.purgeLocal(); toast('Copies effacées de cet appareil.'); this.open('home'); } }, [icon('trash-2'), ' Tout effacer de cet appareil']));
        main.append(
          el('div', { class: 'learn-home' }, [
            el('div', {}, [el('b', {}, ['Premiers pas avec Plume']), el('p', {}, ['Découvrez en six étapes où écrire, insérer un tableau, mettre en page et enregistrer un document Word.'])]),
            el('button', { class: 'btn primary', onclick: () => this.go('learn') }, ['Découvrir Plume'])
          ]),
          this.privacyBox()
        );
        break;
      case 'learn': {
        const groups = [
          { n: '1', title: 'Écrire et mettre en forme', where: 'Accueil', details: 'Police, taille, gras, alignement, listes et styles de titres.', action: () => { this.close(); Ribbon.select && Ribbon.select('accueil'); } },
          { n: '2', title: 'Ajouter des éléments', where: 'Insertion', details: 'Tableaux, images, liens, numéros de page et zones de texte.', action: () => { this.close(); Ribbon.select && Ribbon.select('insertion'); } },
          { n: '3', title: 'Organiser les pages', where: 'Mise en page', details: 'Marges, portrait ou paysage, colonnes et sauts de section.', action: () => { this.close(); Ribbon.select && Ribbon.select('miseenpage'); } },
          { n: '4', title: 'Relire et commenter', where: 'Révision', details: 'Orthographe, commentaires et suivi des modifications.', action: () => { this.close(); Ribbon.select && Ribbon.select('revision'); } },
          { n: '5', title: 'Enregistrer ou partager', where: 'Fichier → Enregistrer / Exporter', details: 'Conserver un document Word (.docx), créer un PDF ou imprimer.', action: () => this.go('export') },
          { n: '6', title: 'Retrouver une fonction', where: 'Rechercher une commande (Alt+Q)', details: 'Tapez simplement « tableau », « marge » ou « commentaire ».', action: () => { this.close(); $('#cmdSearch').focus(); } }
        ];
        main.append(
          el('h1', {}, ['Découvrir Plume']),
          el('p', { class: 'learn-intro' }, ['Six repères simples pour écrire, présenter et partager vos documents. Choisissez une étape pour retrouver l’outil.']),
          el('div', { class: 'learn-steps' }, groups.map(g =>
            el('button', { class: 'learn-step', onclick: g.action, title: 'Voir où se trouve cette fonction' }, [
              el('span', { class: 'learn-number' }, [g.n]),
              el('span', { class: 'learn-copy' }, [
                el('b', {}, [g.title]),
                el('span', { class: 'learn-where' }, ['Où ? ' + g.where]),
                el('span', {}, [g.details])
              ]),
              icon('arrow-right')
            ])
          )),
          el('h2', {}, ['Essayer sans risque']),
          el('p', {}, ['Créez un document vierge, écrivez une phrase, appliquez un titre, puis enregistrez en .docx. Tout fonctionne localement, même hors ligne.']),
          el('button', { class: 'btn primary', onclick: () => { this.close(); App.newDoc('blank'); } }, ['Commencer un document'])
        );
        break;
      }
      case 'new': main.append(el('h1', {}, ['Nouveau']), Config.bloc() || '', this.tplGrid()); break;
      case 'prefs': Prefs.ecran(main); break;
      case 'open': {
        // façon Word : emplacements à gauche, liste des fichiers (avec recherche et épingles) à droite
        const fic = await this.fichiers(50, { onglets: false });
        const lieux = el('nav', { class: 'bs-lieux', 'aria-label': 'Emplacements' });
        const lieu = (ic, t, sous, attrs, onclick) => el('button', Object.assign({ type: 'button', class: 'bs-lieu', onclick }, attrs),
          [el('span', { class: 'bs-lieu-ico' }, [icon(ic)]), el('span', { class: 'bs-lieu-t' }, [el('b', {}, [t]), sous ? el('small', {}, [sous]) : null])]);
        const choisir = async v => {
          await fic.vue(v);
          for (const b of lieux.querySelectorAll('[data-vue]')) { const on = b.dataset.vue === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
        };
        lieux.append(
          lieu('clock', 'Récents', '', { 'data-vue': 'recents', 'aria-pressed': 'true' }, () => choisir('recents')),
          lieu('pin', 'Épinglés', '', { 'data-vue': 'epingles', 'aria-pressed': 'false' }, () => choisir('epingles')),
          el('div', { class: 'bs-lieux-titre' }, ['Autres emplacements']),
          lieu('folder-open', 'Parcourir…', 'Cet appareil, clé USB, téléphone', { 'data-act': 'browse' }, () => { this.close(); App.openPicker(); }),
          lieu('pe-stamp', 'Un PDF à modifier', 'Remplir, signer, annoter', { 'data-act': 'open-pdf' }, () => { this.close(); App.openPdfPicker(); }),
          lieu('document-scanner', 'Un papier à scanner', 'Téléphone ou webcam, en PDF', { 'data-act': 'open-scan' }, () => DocumentScanner.open()));
        lieux.querySelector('[data-vue=recents]').classList.add('on');
        main.append(el('h1', {}, ['Ouvrir']), el('div', { class: 'bs-ouvrir' }, [lieux, fic]));
        if (!App.keepLocal()) main.append(el('p', { class: 'bs-ouvrir-note' }, [icon('lock'), 'Copie de secours désactivée : Plume ne garde pas de liste de documents sur cet appareil. Utilisez « Parcourir… » pour ouvrir un fichier.']));
        break;
      }
      case 'info': {
        const s = Ed.stats();
        const t = el('table', { class: 'props' });
        const row = (l, v) => t.append(el('tr', {}, [el('td', {}, [l]), el('td', {}, [v])]));
        const title = el('input', { value: Ed.props.title || '' }); title.addEventListener('change', () => { Ed.props.title = title.value; Ed.changed(false); });
        const author = el('input', { value: Ed.props.author || '' }); author.addEventListener('change', () => { Ed.props.author = author.value; App.setUser(author.value); Ed.changed(false); });
        row('Titre', title); row('Auteur', author);
        if (window.Classement && App.docId) row('Dossier', Classement.etiquette(App.docId, App.name()));
        row('Pages', String(s.pages)); row('Mots', String(s.words)); row('Caractères', String(s.chars));
        row('Format de page', `${U.pxToCm(Ed.page.w).toFixed(1)} × ${U.pxToCm(Ed.page.h).toFixed(1)} cm`);
        row('Enregistrement', App.fileHandle || App.desktopPath ? 'Fichier sur l’appareil (Ctrl+S réenregistre)' : App.keepLocal() ? 'Copie de secours automatique sur cet appareil ; enregistrez un fichier pour le garder' : 'Rien n’est gardé sur l’appareil : enregistrez le fichier (ordinateur ou clé USB)');
        main.append(el('h1', {}, ['Informations']), el('h2', {}, [App.name()]), t);
        break;
      }
      case 'export': {
        const icons = { docm: 'file-text', dotx: 'file-text', dotm: 'file-text', docx: 'file-text', odt: 'file-text', pdf: 'printer', rtf: 'file', doc: 'file', html: 'file-down', md: 'file-down', txt: 'file' };
        const grid = el('div', { class: 'bs-actions' });
        for (const [k, f] of Object.entries(Formats.EXPORT)) {
          if (f.desktop && !window.plumeDesktop) continue;
          if (f.macros && !App.hasMacros()) continue;   // .docm / .dotm : seulement si le document d'origine a des macros
          grid.append(el('button', { class: 'bs-card', onclick: () => { this.close(); App.saveAs(k); } }, [icon(icons[k] || 'file', 'lg'), el('b', {}, [f.label]), el('span', {}, [f.desc])]));
        }
        main.append(el('h1', {}, ['Exporter / Télécharger']), grid);
        break;
      }
      case 'about': {
        // version : celle du code réellement chargé (App.VERSION, tenue à jour par outils/set-version.js)
        const edition = window.plumeDesktop ? 'application installée sur cet ordinateur' : (window.Native && Native.on) ? 'application mobile' : 'version Online (navigateur)';
        main.append(el('h1', {}, ['À propos de Plume']), el('div', { class: 'about',
          html: `<div style="display:flex;gap:18px;align-items:center;margin-bottom:18px"><svg viewBox="0 0 512 512" width="72" height="72"><use href="#plume-logo"/></svg>
          <div><img src="icons/plume-wordmark-${document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'}.svg" alt="Plume" height="34" style="display:block;margin-bottom:6px"><div style="color:var(--ui-fg-2)">Traitement de texte et atelier PDF de <b>Pixel's ASBL</b> — Boussu</div><div class="about-version"><b>Version ${htmlEsc(App.VERSION)}</b> · ${edition}</div></div></div>
          <p style="line-height:1.6">Contact : <a href="mailto:info@asblpixels.be">info@asblpixels.be</a> · <a href="https://asblpixels.be" target="_blank" rel="noopener">asblpixels.be</a> · <a href="https://facebook.com/asblpixels" target="_blank" rel="noopener">facebook.com/asblpixels</a> · Sources officielles : <a href="https://asblpixels.github.io/Plume/" target="_blank" rel="noopener">asblpixels.github.io/Plume</a> et <a href="https://github.com/asblPixels/Plume" target="_blank" rel="noopener">github.com/asblPixels/Plume</a></p>

          <div style="display:flex;gap:16px;align-items:center;margin:18px 0"><img src="artwork/plum.jpg" alt="Plum" width="120" height="120" style="border-radius:12px;flex:none"><p style="line-height:1.6;margin:0">Je suis Plum, la mascotte de Plume. Pixel’s ASBL m’a imaginé pour accompagner vos documents avec bienveillance : je vous guide, je ne vous dérange pas.</p></div><p style="line-height:1.6">Plume est un traitement de texte et un atelier PDF indépendants, gratuits, sans publicité ni compte obligatoire. Pixel’s ASBL aide chacun à devenir autonome dans ses démarches et ses documents.</p>

          <h2>Bien démarrer</h2>
          <ol style="line-height:1.7">
          <li>Dans <b>Accueil</b>, choisissez <b>Rédiger</b>, <b>Document vierge</b>, <b>Ouvrir un fichier…</b>, <b>Modifier un PDF</b> ou <b>Scanner un papier</b>.</li>
          <li>Utilisez <b>Que voulez-vous faire ?</b> (Alt+Q) pour retrouver une action : « signer », « réduire », « Word », « scanner »…</li>
          <li>Pour dicter, placez le curseur dans le document et utilisez le bouton de dictée. Parlez, puis arrêtez la dictée lorsque vous avez terminé. La dictée locale nécessite le moteur et la langue disponibles sur votre appareil.</li>
          <li>Avec un PDF ouvert, choisissez l’action souhaitée (modifier, annoter, remplir, signer, organiser les pages) puis <b>Enregistrer</b>. Pour numériser, photographiez ou importez les pages, vérifiez le cadrage puis créez le PDF.</li>
          <li><b>Ctrl+S</b> (ou Enregistrer) conserve votre travail. Retrouvez vos documents récents depuis Accueil. Pour obtenir de l’aide, ouvrez <b>Découvrir Plume</b> dans le menu Fichier.</li>
          </ol>

          <h2>Ce que propose Plume</h2>
          <ul style="line-height:1.7">
          <li><b>Écrire et mettre en page :</b> modèles de courriers, CV, tableaux, images, styles, correction, commentaires, suivi des modifications et publipostage.</li>
          <li><b>Ouvrir, enregistrer et convertir :</b> Word, OpenDocument, PDF, RTF, texte et autres formats pris en charge selon le document.</li>
          <li><b>Atelier PDF :</b> retoucher, annoter, remplir, signer, fusionner, séparer, réorganiser, compresser, protéger et exporter les documents.</li>
          <li><b>Scanner et reconnaître le texte :</b> caméra, webcam ou import d’images, cadrage, redressement et OCR local.</li>
          <li><b>Dictée et lecture :</b> dictée locale en français, néerlandais, anglais et allemand selon les langues et moteurs disponibles, lecture à voix haute, options de lisibilité et d’accessibilité.</li>
          <li><b>Organisation et confidentialité :</b> documents récents et épinglés, carnet, agenda, échanges sur le réseau local, sauvegardes et récupération. Le traitement local ne nécessite pas de compte.</li>
          </ul>
          <p>Plume est proposé en ligne et sur Windows, Linux, macOS, Android et iOS selon les publications. Téléchargez toujours votre édition depuis les sources officielles.</p>

          <h2>Remerciements</h2>
          <ul style="line-height:1.7"><li><b>Mehdy Sghaiar</b> — Président-Directeur de Pixel’s ASBL, à l’origine du projet.</li><li><b>Stéphane Quain</b> — Administrateur de Pixel’s ASBL, pour sa contribution à Plume.</li><li>Les auteurs des logiciels libres et toutes les personnes qui utilisent Plume, partagent leur expérience et contribuent à son amélioration. Merci !</li></ul>

          <h2>Droits d’utilisation</h2>
          <ul style="line-height:1.7">
          <li><b>Utilisation gratuite</b> pour tous : particuliers, écoles, associations, entreprises. Pixel’s ASBL ne vend pas Plume : si l’on vous a fait payer le logiciel lui-même, ce paiement n’a pas été perçu par Pixel’s ASBL.</li>
          <li><b>Code source sous licence MIT</b> © 2026 Pixel’s ASBL. Cette licence permet de copier, modifier et redistribuer le code, y compris commercialement, <b>à condition de conserver l’avis de droit d’auteur et le texte de la licence</b>. Toute copie qui les retire enfreint la licence.</li>
          <li><b>Nom, logo et identité visuelle</b> : « Plume », la plume et le logotype restent la propriété de Pixel’s ASBL et ne sont pas couverts par la licence MIT. Une copie, modifiée ou non, ne peut pas se présenter comme Plume officiel ni utiliser ce nom ou ce logo sans accord écrit.</li>
          <li><b>Contrefaçon et piratage</b> : se faire passer pour Pixel’s ASBL, diffuser une version altérée (logiciel espion, publicité, code malveillant) sous le nom Plume, ou retirer les mentions de droit d’auteur peut faire l’objet de poursuites. Téléchargez Plume uniquement depuis les sources officielles ci-dessus.</li>
          <li><b>Vos documents vous appartiennent</b> : Plume ne revendique aucun droit sur ce que vous créez et n’envoie pas vos documents à Pixel’s ASBL.</li>
          <li><b>Copies de sécurité</b> : conservez toujours une copie de vos documents importants (clé USB, autre disque). La copie de secours de Plume et le cache du navigateur ne remplacent pas une sauvegarde.</li>
          <li><b>Sans garantie</b> : Plume est fourni « tel quel ». Dans les limites permises par la loi, Pixel’s ASBL ne peut être tenue responsable d’une perte de données, d’un document mal converti ou d’un dommage lié à l’utilisation du logiciel. Vérifiez vos documents officiels avant de les envoyer.</li>
          </ul>
          <p><a href="https://github.com/asblPixels/Plume/blob/main/LICENSE" target="_blank" rel="noopener">Texte complet de la licence</a> · <a href="docs/mentions-legales.html" target="_blank" rel="noopener">Mentions légales, données et conditions d’utilisation</a> · <a href="docs/licence-et-credits.md" target="_blank" rel="noopener">Crédits et licences détaillés</a></p>

          <h2>Éditeur</h2><p>Asbl Pixel's · ASBL · Rue Alfred Dendal 56, 7300 Boussu, Belgique · BCE 1013.334.947 · TVA BE1013334947.</p>

          <h2>Composants libres</h2><ul style="line-height:1.7"><li>pdf-lib et fontkit — MIT, Andrew Dillon, Devon Govett et contributeurs.</li><li>PDF.js — Apache 2.0 (Mozilla et contributeurs).</li><li>Tesseract.js, Tesseract OCR et données de langues — Apache 2.0.</li><li>JSZip, jsPDF et html2canvas — MIT.</li><li>node-forge — BSD-3-Clause, Digital Bazaar et contributeurs (signature PDF locale).</li><li>qrcode-generator — MIT, Kazuhiko Arase et contributeurs (QR de connexion).</li><li>jsQR — Apache 2.0, Cozmo et contributeurs (lecture locale des QR).</li><li>Electron et Chromium — application de bureau ; qpdf (facultatif) — Apache 2.0.</li><li>Vosk, ses modèles et les systèmes de reconnaissance locale ; Capacitor — éditions mobiles.</li><li>Polices Marelle (Ministère de l’Éducation nationale, L. Bourcellier, J. Fabreguettes, R. Wagner), Borel (R. Wagner), Playwrite FR, Andika, OpenDyslexic, Comic Neue, Atkinson Hyperlegible, Lexend, Outfit — SIL Open Font License 1.1.</li><li>Tracés d’icônes Lucide — ISC, restylés pour Plume.</li></ul>
          <p style="color:var(--ui-fg-2);font-size:12px">Microsoft Word et Office 365 sont des marques de Microsoft Corporation. Plume est un logiciel indépendant, sans lien avec Microsoft.</p>`
        }));
        break;
      }
    }
  }
};

/* ---------- Boîtes de dialogue ---------- */
const Dialogs = {
  async link() {
    const a = Ed.anchorEl() && Ed.anchorEl().closest('a');
    const sel = Ed.lastRange ? Ed.lastRange.toString() : '';
    const body = el('div', {}, [
      el('div', { class: 'fld' }, [el('label', {}, ['Texte à afficher']), el('input', { type: 'text', id: 'lkText', value: a ? a.textContent : sel })]),
      el('div', { class: 'fld' }, [el('label', {}, ['Adresse']), el('input', { type: 'url', id: 'lkUrl', value: a ? a.getAttribute('href') : 'https://', placeholder: 'https://… ou #signet' })])
    ]);
    const r = await dialog({ title: a ? 'Modifier le lien' : 'Insérer un lien', body, buttons: [...(a ? [{ label: 'Supprimer le lien', value: 'rm' }] : []), { label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 'ok' }] });
    if (r === 'rm' && a) { a.replaceWith(...a.childNodes); Ed.changed(false); return; }
    if (r !== 'ok') return;
    let url = $('#lkUrl', body).value.trim(); const text = $('#lkText', body).value || url;
    if (!url || url === 'https://') return;
    if (/^www\./.test(url)) url = 'https://' + url;
    if (/^[^\s@]+@[^\s@]+$/.test(url)) url = 'mailto:' + url;
    if (/^\s*javascript:/i.test(url)) return;
    if (a) { a.setAttribute('href', url); a.textContent = text; Ed.changed(false); return; }
    Ed.insertHTML(`<a href="${htmlEsc(url)}">${htmlEsc(text)}</a>`);
  },
  async bookmark() {
    const inp = el('input', { type: 'text', placeholder: 'Nom du signet (sans espaces)' });
    const r = await dialog({ title: 'Signet', body: el('div', { class: 'fld' }, [el('label', {}, ['Nom']), inp]), buttons: [{ label: 'Annuler', value: null }, { label: 'Ajouter', primary: true, value: 'ok' }] });
    if (r !== 'ok' || !inp.value.trim()) return;
    Ed.insertHTML(`<span class="pl-anchor" id="${htmlEsc(inp.value.trim().replace(/\s+/g, '_'))}"></span>`);
    toast('Signet ajouté — liez-le avec l’adresse <b>#' + htmlEsc(inp.value.trim().replace(/\s+/g, '_')) + '</b>');
  },
  async table() {
    const body = el('div', {}, [
      el('div', { class: 'fld' }, [el('label', {}, ['Nombre de colonnes']), el('input', { type: 'number', id: 'tc', value: 3, min: 1, max: 63 })]),
      el('div', { class: 'fld' }, [el('label', {}, ['Nombre de lignes']), el('input', { type: 'number', id: 'tr', value: 3, min: 1, max: 500 })])]);
    const r = await dialog({ title: 'Insérer un tableau', body, buttons: [{ label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 'ok' }] });
    if (r === 'ok') Ed.insertTable(Math.max(1, +$('#tr', body).value), Math.max(1, Math.min(63, +$('#tc', body).value)));
  },
  async date() {
    const d = new Date();
    const formats = [
      d.toLocaleDateString('fr-BE'), d.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' }),
      d.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      d.toISOString().slice(0, 10), d.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }),
      d.toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })];
    const sel = el('select', { size: formats.length, style: 'width:100%;height:auto' }, formats.map((f, i) => el('option', { value: f, selected: i === 1 }, [f])));
    const r = await dialog({ title: 'Date et heure', body: sel, buttons: [{ label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 'ok' }] });
    if (r === 'ok') Ed.insertText(sel.value);
  },
  async replace() {
    const body = el('div', {}, [
      el('div', { class: 'fld' }, [el('label', {}, ['Rechercher']), el('input', { type: 'text', id: 'rf', value: Ed.lastRange && !Ed.lastRange.collapsed ? Ed.lastRange.toString().slice(0, 100) : '' })]),
      el('div', { class: 'fld' }, [el('label', {}, ['Remplacer par']), el('input', { type: 'text', id: 'rr' })]),
      el('div', { class: 'checks' }, [el('label', {}, [el('input', { type: 'checkbox', id: 'rc' }), ' Respecter la casse']), el('label', {}, [el('input', { type: 'checkbox', id: 'rw' }), ' Mot entier'])]),
      el('div', { id: 'rinfo', style: 'color:var(--ui-fg-2);margin-top:10px;min-height:18px' })]);
    let idx = -1, ranges = [];
    const opts = () => ({ matchCase: $('#rc', body).checked, wholeWord: $('#rw', body).checked });
    const next = () => {
      ranges = Ed.find($('#rf', body).value, opts());
      if (!ranges.length) { $('#rinfo', body).textContent = 'Aucun résultat.'; return false; }
      idx = (idx + 1) % ranges.length;
      Ed.showMatches(ranges, idx); Ed.selectRange(ranges[idx]);
      $('#rinfo', body).textContent = `Résultat ${idx + 1} sur ${ranges.length}`;
      return false;
    };
    await dialog({
      title: 'Rechercher et remplacer', body, width: 520, buttons: [
        { label: 'Suivant', onClick: next },
        { label: 'Remplacer', onClick: () => { if (ranges[idx]) { Ed.selectRange(ranges[idx]); Ed.exec('insertText', $('#rr', body).value); idx--; } next(); return false; } },
        { label: 'Remplacer tout', onClick: () => { const n = Ed.replaceAll($('#rf', body).value, $('#rr', body).value, opts()); $('#rinfo', body).textContent = `${n} remplacement(s) effectué(s).`; return false; } },
        { label: 'Fermer', primary: true, value: null }]
    });
    Ed.showMatches([]);
  },
  async font() {
    const a = Ed.anchorEl(); const cs = a ? getComputedStyle(a) : null;
    const fam = cs ? cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() : 'Calibri';
    const fontSel = el('select', { id: 'df' }, FONTS.map(f => el('option', { selected: f === fam }, [f])));
    const size = el('input', { type: 'number', id: 'ds', value: Ed.currentFontPt(), step: 0.5, min: 1 });
    const color = el('input', { type: 'color', id: 'dc', value: cs ? rgbToHex(cs.color) || '#000000' : '#000000' });
    const chk = (id, l) => el('label', {}, [el('input', { type: 'checkbox', id }), ' ' + l]);
    const prev = el('div', { class: 'preview' }, ['AaBbCc — Plume']);
    const body = el('div', {}, [
      el('div', { class: 'fld' }, [el('label', {}, ['Police']), fontSel]),
      el('div', { class: 'fld' }, [el('label', {}, ['Taille (pt)']), size]),
      el('div', { class: 'fld' }, [el('label', {}, ['Couleur']), color]),
      el('fieldset', {}, [el('legend', {}, ['Attributs']), el('div', { class: 'checks' }, [chk('db', 'Gras'), chk('di', 'Italique'), chk('du', 'Souligné'), chk('dst', 'Barré'), chk('dsup', 'Exposant'), chk('dsub', 'Indice'), chk('dcaps', 'Majuscules'), chk('dsc', 'Petites majuscules')])]),
      prev]);
    const upd = () => {
      Object.assign(prev.style, {
        fontFamily: DocxImport.cssFont(fontSel.value), fontSize: size.value + 'pt', color: color.value,
        fontWeight: $('#db', body).checked ? 'bold' : 'normal', fontStyle: $('#di', body).checked ? 'italic' : 'normal',
        textDecoration: [$('#du', body).checked && 'underline', $('#dst', body).checked && 'line-through'].filter(Boolean).join(' ') || 'none',
        textTransform: $('#dcaps', body).checked ? 'uppercase' : 'none', fontVariant: $('#dsc', body).checked ? 'small-caps' : 'normal'
      });
    };
    body.addEventListener('input', upd); body.addEventListener('change', upd);
    if (cs) { $('#db', body).checked = parseInt(cs.fontWeight) >= 600; $('#di', body).checked = cs.fontStyle === 'italic'; }
    upd();
    const r = await dialog({ title: 'Police', body, buttons: [{ label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 'ok' }] });
    if (r !== 'ok') return;
    Ed.focus();
    const r0 = Ed.range(); if (!r0 || r0.collapsed) return;
    const s = el('span', { style: prev.getAttribute('style') });
    s.style.removeProperty('display');
    ['alignItems', 'justifyContent', 'height', 'overflow'].forEach(k => s.style[k] = '');
    if (!$('#dsup', body).checked && !$('#dsub', body).checked) s.style.verticalAlign = '';
    try {
      const frag = r0.extractContents();
      let inner = frag;
      if ($('#dsup', body).checked || $('#dsub', body).checked) { const v = el($('#dsup', body).checked ? 'sup' : 'sub'); v.append(frag); inner = v; }
      s.append(inner);
      r0.insertNode(s);
      $$('span', s).forEach(x => ['fontFamily', 'fontSize', 'color', 'fontWeight', 'fontStyle', 'textDecoration'].forEach(k => x.style[k] = ''));
      Ed.cleanupSpans(Ed.activeRoot());
    } catch { }
    Ed.afterCmd();
  },
  async paragraph() {
    const b = Ed.selectedBlocks()[0];
    const cs = b ? getComputedStyle(b) : null;
    const num = (id, v, step = 0.1) => el('input', { type: 'number', id, value: v, step });
    const align = el('select', { id: 'pa' }, [['left', 'Gauche'], ['center', 'Centré'], ['right', 'Droite'], ['justify', 'Justifié']].map(([v, l]) => el('option', { value: v, selected: cs && (cs.textAlign === v || (v === 'left' && cs.textAlign === 'start')) }, [l])));
    const lh = b && b.style.lineHeight && /^[\d.]+$/.test(b.style.lineHeight) ? b.style.lineHeight : String(Ed.settings.lineHeight);
    const fi = cs ? U.pxToCm(parseFloat(cs.textIndent) || 0) : 0;
    const body = el('div', {}, [
      el('div', { class: 'fld' }, [el('label', {}, ['Alignement']), align]),
      el('fieldset', {}, [el('legend', {}, ['Retrait (cm)']),
        el('div', { class: 'fld' }, [el('label', {}, ['Gauche']), num('pl', cs ? U.pxToCm(parseFloat(cs.marginLeft) || 0).toFixed(2) : 0)]),
        el('div', { class: 'fld' }, [el('label', {}, ['Droite']), num('pr', cs ? U.pxToCm(parseFloat(cs.marginRight) || 0).toFixed(2) : 0)]),
        el('div', { class: 'fld' }, [el('label', {}, ['1re ligne (négatif = suspendu)']), num('pf', fi.toFixed(2))])]),
      el('fieldset', {}, [el('legend', {}, ['Espacement']),
        el('div', { class: 'fld' }, [el('label', {}, ['Avant (pt)']), num('pb', cs ? Math.round(U.pxToPt(parseFloat(cs.marginTop) || 0)) : 0, 1)]),
        el('div', { class: 'fld' }, [el('label', {}, ['Après (pt)']), num('pa2', cs ? Math.round(U.pxToPt(parseFloat(cs.marginBottom) || 0)) : 8, 1)]),
        el('div', { class: 'fld' }, [el('label', {}, ['Interligne (multiple)']), num('plh', lh, 0.05)])])]);
    const r = await dialog({ title: 'Paragraphe', body, buttons: [{ label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 'ok' }] });
    if (r !== 'ok') return;
    const cm = v => (parseFloat(v) || 0) * 28.3465;
    Ed.blockStyle(x => {
      x.style.textAlign = align.value === 'left' ? '' : align.value;
      x.style.marginLeft = cm($('#pl', body).value) ? cm($('#pl', body).value).toFixed(1) + 'pt' : '';
      x.style.marginRight = cm($('#pr', body).value) ? cm($('#pr', body).value).toFixed(1) + 'pt' : '';
      x.style.textIndent = cm($('#pf', body).value) ? cm($('#pf', body).value).toFixed(1) + 'pt' : '';
      x.style.marginTop = ($('#pb', body).value || 0) + 'pt';
      x.style.marginBottom = ($('#pa2', body).value || 0) + 'pt';
      x.style.lineHeight = $('#plh', body).value || '';
    });
  },
  async pageSetup() {
    const si = Ed.curSectIndex(), nS = Ed.sections().length;
    const p = Ed.sections()[si], cm = v => U.pxToCm(v).toFixed(2);
    const n = (id, v) => el('input', { type: 'number', id, value: v, step: 0.01, min: 0 });
    const body = el('div', {}, [
      el('fieldset', {}, [el('legend', {}, ['Marges (cm)']),
        el('div', { class: 'fld' }, [el('label', {}, ['Haut']), n('mt', cm(p.mt))]), el('div', { class: 'fld' }, [el('label', {}, ['Bas']), n('mb', cm(p.mb))]),
        el('div', { class: 'fld' }, [el('label', {}, ['Gauche']), n('ml', cm(p.ml))]), el('div', { class: 'fld' }, [el('label', {}, ['Droite']), n('mr', cm(p.mr))]),
        el('div', { class: 'fld' }, [el('label', {}, ['En-tête depuis le bord']), n('mh', cm(p.mh))]), el('div', { class: 'fld' }, [el('label', {}, ['Pied depuis le bord']), n('mf', cm(p.mf))])]),
      el('fieldset', {}, [el('legend', {}, ['Papier (cm)']),
        el('div', { class: 'fld' }, [el('label', {}, ['Largeur']), n('pw', cm(p.w))]), el('div', { class: 'fld' }, [el('label', {}, ['Hauteur']), n('ph', cm(p.h))])]),
      el('fieldset', {}, [el('legend', {}, ['Colonnes']),
        el('div', { class: 'fld' }, [el('label', {}, ['Nombre']), el('input', { type: 'number', id: 'ncol', value: (p.cols && p.cols.n) || 1, min: 1, max: 6, step: 1 })]),
        el('div', { class: 'fld' }, [el('label', {}, ['Espacement (cm)']), n('scol', cm(p.cols && p.cols.space != null ? p.cols.space : U.cmToPx(1.25)))]),
        el('div', { class: 'fld' }, [el('label', {}, ['Ligne séparatrice']), el('input', { type: 'checkbox', id: 'sepcol', checked: !!(p.cols && p.cols.sep) })])]),
      nS > 1 ? el('div', { class: 'fld' }, [el('label', {}, ['Appliquer à']), el('select', { id: 'applyTo' }, [el('option', { value: 'sect' }, [`Cette section (${si + 1} sur ${nS})`]), el('option', { value: 'all' }, ['Tout le document'])])]) : null]);
    const r = await dialog({ title: 'Mise en page', body, buttons: [{ label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 'ok' }] });
    if (r !== 'ok') return;
    const g = id => U.cmToPx(parseFloat($('#' + id, body).value) || 0);
    const nc = Math.max(1, Math.min(6, parseInt($('#ncol', body).value, 10) || 1));
    const apply = sp => {
      Object.assign(sp, { mt: g('mt'), mb: g('mb'), ml: g('ml'), mr: g('mr'), mh: g('mh'), mf: g('mf'), w: Math.max(U.cmToPx(5), g('pw')), h: Math.max(U.cmToPx(5), g('ph')) });
      const same = sp.cols && sp.cols.n === nc && sp.cols.eq === false;
      sp.cols = same ? Object.assign(sp.cols, { space: g('scol'), sep: $('#sepcol', body).checked }) : { n: nc, space: g('scol'), eq: true, sep: $('#sepcol', body).checked };
    };
    const all = $('#applyTo', body) && $('#applyTo', body).value === 'all';
    for (let k = 0; k < nS; k++) if (all || k === si) Ed.updateSect(k, apply);
    App.pageChanged();
  },
  async stats() {
    const s = Ed.stats();
    const sw = Ed.selectionWords();
    const t = el('table', { class: 'stat-table' }, [['Pages', s.pages], ['Mots', s.words], ['Caractères (espaces non compris)', s.charsNoSpace], ['Caractères (espaces compris)', s.chars], ['Paragraphes', s.paras], ['Lignes de texte', s.lines]].concat(sw != null ? [['Mots dans la sélection', sw]] : []).map(([l, v]) => el('tr', {}, [el('td', {}, [l]), el('td', {}, [String(v)])])));
    await dialog({ title: 'Statistiques', body: t, buttons: [{ label: 'Fermer', primary: true }] });
  },
  async shortcuts() {
    const list = Object.values(CMD).filter(c => c.kbd && !c.hidden).map(c => el('tr', {}, [el('td', {}, [c.label]), el('td', { style: 'text-align:right;color:var(--ui-fg-2)' }, [c.kbd])]));
    await dialog({ title: 'Raccourcis clavier', body: el('table', { class: 'stat-table', style: 'width:100%' }, list), buttons: [{ label: 'Fermer', primary: true }] });
  }
};
