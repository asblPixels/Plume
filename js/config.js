/* =====================================================================
   Plume — configuration centrale de l'établissement (application de bureau)
   V9-16 plume-config.json impose copie de secours, mises à jour, dossier
         d'enregistrement et modèles (lu par desktop/config.js) ;
   V9-18 en-tête, logo et courriers de l'établissement ;
   V9-19 mode kiosque (espace public numérique) : session d'invité.
   En ligne (navigateur, téléphone) : aucune configuration, rien ne change.
   ===================================================================== */
'use strict';

const Config = {
  data: null,
  /** Lit la configuration de l'application de bureau (absente en ligne : ignorée sans bruit). */
  async charger() {
    const f = window.plumeDesktop && window.plumeDesktop.config;
    if (typeof f !== 'function') return this.definir(null);
    try { return this.definir(await f()); } catch (e) { console.warn('Configuration centrale illisible :', e); return this.definir(null); }
  },
  definir(c) {
    this.data = c && typeof c === 'object' ? c : null;
    document.documentElement.toggleAttribute('data-kiosque', this.kiosque());
    this.badgeInvite();
    if (this.data && this.data.erreurs && this.data.erreurs.length) console.warn('plume-config.json :', this.data.erreurs.join(' ; '));
    return this.data;
  },
  impose(k) { return !!(this.data && this.data[k] !== undefined && this.data[k] !== null); },
  get(k) { return this.data ? this.data[k] : undefined; },
  kiosque() { return !!(this.data && this.data.kiosque); },
  copieImposee() { return this.kiosque() || this.impose('copieDeSecours'); },
  etablissement() { return (this.data && this.data.etablissement) || null; },
  modeles() { return (this.data && Array.isArray(this.data.modeles) && this.data.modeles) || []; },
  NOTE: 'Réglé par votre établissement.',

  /* ---------- V9-18 Modèles d'établissement ---------- */
  /** En-tête de l'établissement (logo, nom, adresse, contact) en HTML de document */
  enTete() {
    const e = this.etablissement();
    if (!e) return '';
    const contact = [e.telephone, e.email, e.site].filter(Boolean).map(htmlEsc).join(' · ');
    const logo = e.logo ? `<img src="${htmlEsc(e.logo)}" alt="Logo" style="height:56px;width:auto;float:left;margin-right:12px">` : '';
    return `<p>${logo}${e.nom ? `<b>${htmlEsc(e.nom)}</b>` : ''}${e.adresse ? '<br>' + htmlEsc(e.adresse).replace(/\n/g, '<br>') : ''}${contact ? '<br><span style="font-size:9pt">' + contact + '</span>' : ''}</p>`;
  },
  piedDePage() { const e = this.etablissement(); return e && e.pied ? `<p style="text-align:center;font-size:9pt">${htmlEsc(e.pied).replace(/\n/g, '<br>')}</p>` : ''; },
  /** Nouveau courrier avec l'en-tête de l'établissement */
  courrierEnTete() {
    const e = this.etablissement() || {};
    const date = new Date().toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
    return App.newDoc({
      name: 'Courrier ' + (e.nom || 'établissement'), header: this.enTete(), footer: this.piedDePage(),
      html: `<p><br></p><p style="margin-left:240pt"><b>Destinataire</b><br>Nom Prénom<br>Rue, numéro<br>Code postal Localité</p><p><br></p>` +
        `<p style="text-align:right">Le ${date}</p><p><br></p><p><b>Objet :</b> objet du courrier</p><p><br></p><p>Madame, Monsieur,</p>` +
        `<p style="text-align:justify">Rédigez ici votre courrier.</p><p><br></p><p style="margin-left:240pt">${htmlEsc(e.nom || 'Signature')}</p>`
    });
  },
  /** Nouveau document à partir d'un modèle distribué : le modèle lui-même n'est jamais modifié */
  async ouvrirModele(i) {
    const m = this.modeles()[i];
    if (!m || !m.data) return false;
    const ok = await App.openFile(new File([m.data], m.fichier || (m.nom + '.docx')));
    if (ok !== true) return false;
    App.nouveau = true; App.fileHandle = null; App.desktopPath = null;
    if (!Formats.SAVABLE.has(App.format) || /^(dotx|dotm|ott)$/.test(App.format)) App.format = 'docx';
    $('#docTitle').value = m.nom; document.title = m.nom + ' — Plume';
    return true;
  },
  /** Bloc « Votre établissement » du menu Fichier (accueil et Nouveau) ; null s'il n'y a rien à proposer */
  bloc() {
    const e = this.etablissement(), ms = this.modeles();
    if (!e && !ms.length) return null;
    const g = el('div', { class: 'bs-actions bs-etab' });
    if (e) g.append(el('button', { class: 'bs-card', 'data-etab': 'courrier', 'data-tip': 'Nouveau courrier avec le logo, le nom et l’adresse de votre établissement en en-tête.', onclick: () => { Backstage.close(); this.courrierEnTete(); } },
      [el('span', { class: 'bs-ico' }, [icon('file-text', 'lg')]), el('b', {}, ['Courrier à en-tête']), el('span', { class: 'bs-desc' }, [e.nom || 'En-tête de l’établissement'])]));
    ms.forEach((m, i) => g.append(el('button', { class: 'bs-card', 'data-etab': 'modele', 'data-tip': 'Nouveau document à partir du modèle « ' + m.nom + ' » fourni par votre établissement. Le modèle n’est pas modifié.', onclick: () => { Backstage.close(); this.ouvrirModele(i); } },
      [el('span', { class: 'bs-ico' }, [icon('file-plus', 'lg')]), el('b', {}, [m.nom]), el('span', { class: 'bs-desc' }, [m.description || 'Modèle de l’établissement'])])));
    return el('section', { class: 'bs-etab-bloc', 'aria-label': 'Modèles de votre établissement' }, [el('h2', {}, [e && e.nom ? 'Modèles — ' + e.nom : 'Modèles de votre établissement']), g]);
  },

  /* ---------- V9-19 Mode kiosque (espace public numérique) ---------- */
  TEXTE_INVITE: 'Session d’invité : rien n’est gardé sur cet ordinateur. À la fermeture de Plume, tout est effacé. Enregistrez votre travail sur une clé USB ou envoyez-le par e-mail.',
  /** Repère permanent dans la barre d'état : la personne sait que rien ne sera gardé */
  badgeInvite() {
    const old = document.getElementById('sbInvite');
    if (!this.kiosque()) { if (old) old.remove(); return; }
    if (old) return;
    const sb = document.getElementById('statusbar'), grow = sb && sb.querySelector('.grow');
    if (!sb) return;
    const b = el('button', { class: 'sb', id: 'sbInvite', 'data-tip': this.TEXTE_INVITE, 'data-tip-title': 'Session d’invité',
      onclick: () => dialog({ title: 'Session d’invité', width: 520, body: el('p', {}, [this.TEXTE_INVITE]) }) }, [icon('users'), ' Session d’invité']);
    sb.insertBefore(b, grow || null);
  },
  /** Bandeau de l'accueil en mode kiosque (remplace le réglage de copie de secours) */
  bandeauInvite() {
    return el('div', { class: 'bs-privacy bs-invite', role: 'status' }, [icon('users'), el('span', {}, [el('b', {}, ['Session d’invité']), ' — ', this.TEXTE_INVITE.replace(/^Session d’invité : /, '')])]);
  },

  /* ---------- Préférences : ce qui est imposé ---------- */
  blocPrefs() {
    if (!this.data) return null;
    const d = this.data, li = [];
    if (this.kiosque()) li.push('Session d’invité (espace public numérique) : rien n’est gardé, tout est effacé à la fermeture.');
    if (this.impose('copieDeSecours')) li.push('Copie de secours : ' + (d.copieDeSecours ? 'activée.' : 'désactivée, rien n’est gardé.'));
    if (this.impose('misesAJour')) li.push('Mises à jour : ' + (d.misesAJour === 'auto' ? 'automatiques.' : 'manuelles.'));
    if (this.impose('dossier')) li.push('Dossier d’enregistrement : ' + (Prefs.DOSSIERS[d.dossier] || d.dossier) + '.');
    if (d.dossiersAutorises) li.push('Enregistrement permis seulement dans : ' + d.dossiersAutorises.join(', ') + '.');
    if (this.modeles().length) li.push(this.modeles().length + ' modèle(s) de l’établissement dans Fichier › Nouveau.');
    return el('section', { class: 'pref-bloc', id: 'prefEtab' }, [
      el('h2', {}, ['Réglages de votre établissement']),
      el('p', { class: 'pref-aide' }, ['Ces réglages viennent du fichier plume-config.json installé par votre établissement. Ils ne peuvent pas être changés ici.']),
      el('ul', {}, li.map(t => el('li', {}, [t]))),
      d.erreurs && d.erreurs.length ? el('p', { class: 'pref-aide pref-erreur' }, ['Ignoré dans le fichier : ' + d.erreurs.join(' ; ')]) : null
    ]);
  }
};
window.Config = Config;
