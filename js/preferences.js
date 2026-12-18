/* =====================================================================
   Plume — préférences grand public (feuille de route V8)
   V8-05  taille de l'interface : normale, grande, très grande ;
   V8-07  langue unique pour l'OCR et le correcteur, mémorisée ;
   V8-08  ordinateur partagé : effacer documents récents, copies et nom en quittant ;
   V8-03  mode école : grande taille, police scolaire, règle de lecture, réglages verrouillés ;
   V8-09  mises à jour automatiques ou manuelles (« Mettre à jour maintenant », comme Office).
   Les réglages restent sur l'appareil (localStorage), jamais envoyés.
   ===================================================================== */
'use strict';

const Prefs = {
  KEY: 'plume-prefs',
  DEFAUT: { habillage: 'office', taille: 'normale', langue: 'fr-en', effacerEnQuittant: false, format: 'docx', dossier: 'documents', maj: 'auto', ecole: false, ecoleCode: '' },

  /* Habillages indépendants du contenu et du thème clair/sombre. */
  HABILLAGES: { office: 'Microsoft Word / Office', libreoffice: 'LibreOffice', openoffice: 'OpenOffice', pixels: 'Pixel’s' },

  /* Taille : zoom de toute l'interface, comme le zoom du navigateur (la mise en page s'adapte à l'espace restant). */
  TAILLES: { normale: ['Normale', 1], grande: ['Grande', 1.15], 'tres-grande': ['Très grande', 1.3] },

  /* Langue : code du correcteur (attribut lang du document) et langues de l'OCR (Tesseract). */
  LANGUES: {
    fr: { nom: 'Français', correcteur: 'fr-BE', ocr: 'fra' },
    en: { nom: 'Anglais', correcteur: 'en-GB', ocr: 'eng' },
    'fr-en': { nom: 'Français et anglais', correcteur: 'fr-BE', ocr: 'fra+eng' },
    nl: { nom: 'Néerlandais', correcteur: 'nl-BE', ocr: 'nld' },
    'fr-nl': { nom: 'Français et néerlandais', correcteur: 'fr-BE', ocr: 'fra+nld' },
    de: { nom: 'Allemand', correcteur: 'de-BE', ocr: 'deu' }
  },

  /* V8-06 Enregistrement d'un nouveau document : format (Word, PDF ou les deux) et dossier proposé (application de bureau). */
  FORMATS: { docx: 'Word (.docx)', pdf: 'PDF', 'docx+pdf': 'Word et PDF' },
  DOSSIERS: { documents: 'Documents', bureau: 'Bureau', dernier: 'Dernier dossier utilisé' },
  MAJ: { auto: 'Automatiques (recommandé)', manuel: 'Manuelles' },

  lire() {
    let v = {};
    try { v = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { v = {}; }
    const p = Object.assign({}, this.DEFAUT, v);
    if (!Object.hasOwn(this.HABILLAGES, p.habillage)) p.habillage = this.DEFAUT.habillage;
    if (!this.TAILLES[p.taille]) p.taille = this.DEFAUT.taille;
    if (!this.LANGUES[p.langue]) p.langue = this.DEFAUT.langue;
    p.effacerEnQuittant = !!p.effacerEnQuittant;
    if (!this.FORMATS[p.format]) p.format = this.DEFAUT.format;
    if (!this.DOSSIERS[p.dossier]) p.dossier = this.DEFAUT.dossier;
    if (!this.MAJ[p.maj]) p.maj = this.DEFAUT.maj;
    p.ecole = !!p.ecole; p.ecoleCode = /^\d{4}$/.test(p.ecoleCode) ? p.ecoleCode : '';
    // V9-16 configuration centrale (application de bureau) : elle prime sur les choix faits ici
    if (typeof Config !== 'undefined' && Config.data) {
      if (Config.impose('misesAJour')) p.maj = Config.get('misesAJour');
      if (Config.impose('dossier') && this.DOSSIERS[Config.get('dossier')]) p.dossier = Config.get('dossier');
      if (Config.kiosque()) p.effacerEnQuittant = true;
    }
    return p;
  },
  get(k) { return this.lire()[k]; },
  /** Réglage imposé par la configuration de l'établissement (non modifiable) */
  impose(k) {
    if (typeof Config === 'undefined' || !Config.data) return false;
    return k === 'maj' ? Config.impose('misesAJour') : k === 'dossier' ? Config.impose('dossier') : k === 'effacerEnQuittant' ? Config.kiosque() : false;
  },
  set(k, val) {
    if (this.impose(k)) return;
    const p = this.lire();
    p[k] = val;
    try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch { /* stockage indisponible : réglage pour cette session */ }
    this._session = p;
    this.appliquer(k);
  },

  /* ---------- Application ---------- */
  appliquer(seul) {
    const p = this.lire();
    if (!seul || seul === 'habillage') document.documentElement.dataset.habillage = p.habillage;
    if (!seul || seul === 'taille' || seul === 'ecole') {
      const taille = p.ecole && p.taille === 'normale' ? 'grande' : p.taille;   // mode école : au moins « grande »
      const z = this.TAILLES[taille][1];
      document.documentElement.dataset.taille = taille;
      document.documentElement.toggleAttribute('data-ecole', p.ecole);
      document.documentElement.style.zoom = z === 1 ? '' : String(z);
      // les unités vh/vw ne tiennent pas compte du zoom : les hauteurs maximales des fenêtres et menus divisent par --uiz
      document.documentElement.style.setProperty('--uiz', String(z));
      if (seul && typeof App !== 'undefined' && App.fitWide) setTimeout(() => { App.fitWide(); Ed.onLayout && Ed.onLayout(); }, 30);
    }
    if (!seul || seul === 'langue') {
      const l = this.LANGUES[p.langue];
      if (typeof Ed !== 'undefined' && Ed.editor) Ed.editor.lang = l.correcteur;
      const sb = document.getElementById('sbLang');
      if (sb) sb.textContent = l.nom;
    }
  },
  /** Langues de l'OCR (fra, eng, nld, deu ou une combinaison), proposées par défaut dans l'outil OCR et le scanner. */
  ocr() { return this.LANGUES[this.get('langue')].ocr; },

  /* ---------- Ordinateur partagé ---------- */
  /** Efface ce que Plume garde sur l'appareil : documents récents, copies de secours, nom d'auteur. */
  async effacerTraces() {
    if (typeof App !== 'undefined' && App.purgeLocal) await App.purgeLocal();
    try { sessionStorage.removeItem('plume-user'); } catch { }
  },
  /** Appelé en quittant Plume (bouton Quitter, fermeture de la fenêtre). */
  async enQuittant() {
    if (this.get('effacerEnQuittant')) await this.effacerTraces();
  },

  /* ---------- Écran « Préférences » du menu Fichier ---------- */
  ecran(main) {
    const p = this.lire();
    if (p.ecole) return this.ecranEcole(main, p);
    const choix = (nom, options, actuel, onchange, verrou) => el('div', { class: 'pref-choix', role: 'radiogroup', 'aria-label': nom, 'aria-disabled': verrou ? 'true' : null },
      Object.entries(options).map(([k, lib]) => el('button', {
        class: 'pref-opt' + (k === actuel ? ' on' : ''), role: 'radio', 'aria-checked': String(k === actuel), 'data-pref': k, disabled: !!verrou,
        onclick: e => { onchange(k); e.currentTarget.parentNode.querySelectorAll('.pref-opt').forEach(b => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); }
      }, [lib])));
    const tailles = Object.fromEntries(Object.entries(this.TAILLES).map(([k, [n]]) => [k, n]));
    const langues = Object.fromEntries(Object.entries(this.LANGUES).map(([k, l]) => [k, l.nom]));
    const etab = el('small', { class: 'pref-impose' }, [Config.NOTE]);
    const dossierImpose = this.impose('dossier') && !this.DOSSIERS[Config.get('dossier')];
    const quitter = el('input', { type: 'checkbox', id: 'prefEffacer', checked: p.effacerEnQuittant, disabled: this.impose('effacerEnQuittant'),
      onchange: e => { this.set('effacerEnQuittant', e.target.checked); toast(e.target.checked ? 'Plume effacera vos traces <b>en quittant</b>.' : 'Plume ne les effacera plus en quittant.'); } });
    main.append(
      el('h1', {}, ['Préférences']),
      Config.blocPrefs(),
      el('section', { class: 'pref-bloc' }, [
        el('h2', {}, ['Habillage']),
        el('p', { class: 'pref-aide' }, ['Choisissez vos repères visuels. Les commandes et les documents restent identiques. Les styles bureautiques sont des interprétations propres à Plume.']),
        choix('Habillage', this.HABILLAGES, p.habillage, k => this.set('habillage', k))
      ]),
      el('section', { class: 'pref-bloc' }, [
        el('h2', {}, ['Taille de l’interface']),
        el('p', { class: 'pref-aide' }, ['Agrandit les boutons, les menus et les fenêtres. Le document garde son propre zoom.']),
        choix('Taille de l’interface', tailles, p.taille, k => this.set('taille', k))
      ]),
      typeof Langue !== 'undefined' ? Langue.bloc() : null,   // V9-08 langue de l'interface
      el('section', { class: 'pref-bloc' }, [
        el('h2', {}, ['Langue de vos documents']),
        el('p', { class: 'pref-aide' }, ['Utilisée par le correcteur d’orthographe et par la reconnaissance du texte (OCR) des scans et des PDF.']),
        choix('Langue de vos documents', langues, p.langue, k => { this.set('langue', k); toast('Langue : <b>' + htmlEsc(this.LANGUES[k].nom) + '</b>'); }),
        el('p', { class: 'pref-aide' }, ['Autorisez le microphone avant votre première dictée. La lecture à voix haute ne nécessite pas le micro.']),
        el('button', { type: 'button', class: 'btn', id: 'prefMicrophone', 'data-tip': 'Demander l’autorisation du microphone sans démarrer la dictée.', onclick: async e => {
          const button = e.currentTarget;
          button.disabled = true;
          try {
            const granted = await Dictation.configureMicrophone();
            toast(granted ? 'Autorisation du microphone accordée. Aucune dictée démarrée.' : 'Microphone non autorisé ou indisponible. Vérifiez les permissions de votre appareil.', 8000);
          } finally { button.disabled = false; }
        } }, ['Autoriser le microphone'])
      ]),
      el('section', { class: 'pref-bloc' }, [
        el('h2', {}, ['Enregistrement']),
        el('p', { class: 'pref-aide' }, ['Format proposé quand vous enregistrez un nouveau document (Ctrl+S). « Word et PDF » crée les deux fichiers côte à côte : un à modifier, un à envoyer.']),
        choix('Format d’enregistrement', this.FORMATS, p.format, k => { this.set('format', k); toast('Nouveaux documents enregistrés en <b>' + htmlEsc(this.FORMATS[k]) + '</b>'); }),
        window.plumeDesktop && window.plumeDesktop.saveDialog
          ? el('div', {}, [el('p', { class: 'pref-aide' }, ['Dossier proposé dans la fenêtre « Enregistrer sous » :']),
            dossierImpose ? el('p', { class: 'pref-aide', id: 'prefDossierImpose' }, [el('b', {}, [Config.get('dossier')])])
              : choix('Dossier d’enregistrement', this.DOSSIERS, p.dossier, k => this.set('dossier', k), this.impose('dossier')),
            this.impose('dossier') ? etab.cloneNode(true) : null])
          : el('p', { class: 'pref-aide' }, ['Dans le navigateur, le dossier est choisi par votre navigateur (souvent « Téléchargements »). L’application Plume pour ordinateur propose Documents, Bureau ou le dernier dossier utilisé.'])
      ]),
      Config.kiosque() ? null : this.blocEcole(),
      this.blocMaj(p),
      el('section', { class: 'pref-bloc' }, [
        el('h2', {}, ['Ordinateur partagé']),
        el('p', { class: 'pref-aide' }, ['École, bibliothèque, espace public numérique : que la personne suivante ne voie pas vos documents.']),
        el('label', { class: 'pref-check' }, [quitter, el('span', {}, [el('b', {}, ['Effacer mes traces en quittant Plume']), el('br'),
          el('small', {}, ['Documents récents, copies de secours et nom d’auteur. Vos fichiers enregistrés ne sont pas touchés.'])])]),
        el('button', { class: 'btn', id: 'prefEffacerMaintenant', onclick: async () => {
          await this.effacerTraces(); toast('Traces effacées : documents récents, copies de secours et nom d’auteur.');
        } }, [icon('trash-2'), ' Effacer maintenant'])
      ]));
  },
  /* ---------- V8-03 Mode école ---------- */
  blocEcole() {
    return el('section', { class: 'pref-bloc' }, [
      el('h2', {}, ['Mode école']),
      el('p', { class: 'pref-aide' }, ['Pour la classe : grands boutons, nouveaux documents en police scolaire Andika 14 pt aux lignes aérées, règle de lecture à portée de main (Affichage). Les réglages sont alors réservés à l’enseignant.']),
      el('button', { class: 'btn', id: 'prefEcoleActiver', onclick: () => this.activerEcole() }, [icon('users'), ' Activer le mode école'])
    ]);
  },
  activerEcole() {
    const code = el('input', { type: 'password', inputmode: 'numeric', maxlength: '4', pattern: '\\d{4}', id: 'prefEcoleCode', placeholder: '4 chiffres (facultatif)', autocomplete: 'off' });
    dialog({ title: 'Activer le mode école', width: 480,
      body: el('div', {}, [el('p', {}, ['Choisissez un code enseignant à 4 chiffres : il sera demandé pour quitter le mode école. Laissez vide pour ne pas mettre de code.']), code]),
      buttons: [{ label: 'Annuler' }, { label: 'Activer', primary: true, onClick: () => {
        const v = code.value.trim();
        if (v && !/^\d{4}$/.test(v)) { toast('Le code doit avoir exactement 4 chiffres.'); return false; }
        this.set('ecoleCode', v); this.set('ecole', true);
        toast('Mode école activé : les nouveaux documents utilisent la police scolaire.');
        if (typeof Backstage !== 'undefined') Backstage.go('prefs');
      } }] });
  },
  ecranEcole(main, p) {
    const code = el('input', { type: 'password', inputmode: 'numeric', maxlength: '4', id: 'prefEcoleQuitterCode', placeholder: 'Code enseignant', autocomplete: 'off' });
    main.append(el('h1', {}, ['Préférences']), el('section', { class: 'pref-bloc pref-ecole-on' }, [
      el('h2', {}, ['Mode école activé']),
      el('p', { class: 'pref-aide' }, ['Les réglages sont réservés à l’enseignant. Les nouveaux documents utilisent la police scolaire Andika ; la règle de lecture est dans l’onglet Affichage.']),
      p.ecoleCode ? code : null,
      el('button', { class: 'btn', id: 'prefEcoleQuitter', onclick: () => {
        if (p.ecoleCode && code.value !== p.ecoleCode) { toast('Code enseignant incorrect.'); code.value = ''; code.focus(); return; }
        this.set('ecole', false); toast('Mode école désactivé.'); if (typeof Backstage !== 'undefined') Backstage.go('prefs');
      } }, [icon('lock'), ' Quitter le mode école'])
    ]));
  },

  /* V8-09 Mises à jour : l'application installée (ordinateur, téléphone) suit ce choix ; la version en ligne se met à jour seule. */
  blocMaj(p) {
    const installee = (window.plumeDesktop && window.plumeDesktop.update && window.plumeDesktop.update.check) || (window.Native && Native.on);
    if (!installee) return el('section', { class: 'pref-bloc' }, [el('h2', {}, ['Mises à jour']),
      el('p', { class: 'pref-aide' }, ['La version en ligne de Plume se met à jour toute seule : vous avez toujours la dernière version.'])]);
    return el('section', { class: 'pref-bloc' }, [
      el('h2', {}, ['Mises à jour']),
      el('p', { class: 'pref-aide' }, ['Automatiques : Plume vérifie à chaque démarrage et prépare la nouvelle version, appliquée au prochain lancement. Manuelles : rien n’est vérifié sans votre accord.']),
      el('div', { class: 'pref-choix', role: 'radiogroup', 'aria-label': 'Mises à jour', 'aria-disabled': this.impose('maj') ? 'true' : null }, Object.entries(this.MAJ).map(([k, lib]) => el('button', {
        class: 'pref-opt' + (k === p.maj ? ' on' : ''), role: 'radio', 'aria-checked': String(k === p.maj), 'data-pref': k, disabled: this.impose('maj'),
        onclick: e => {
          this.set('maj', k); if (typeof App !== 'undefined' && App.syncUpdatePref) App.syncUpdatePref();
          e.currentTarget.parentNode.querySelectorAll('.pref-opt').forEach(b => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
          toast(k === 'auto' ? 'Mises à jour <b>automatiques</b>.' : 'Mises à jour <b>manuelles</b> : utilisez « Mettre à jour maintenant ».');
        }
      }, [lib]))),
      this.impose('maj') ? el('small', { class: 'pref-impose' }, [Config.NOTE]) : null,
      el('button', { class: 'btn', id: 'prefMajMaintenant', onclick: e => App.checkUpdatesNow(e.currentTarget) }, [icon('download'), ' Mettre à jour maintenant'])
    ]);
  }
};
window.Prefs = Prefs;
