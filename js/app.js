/* =====================================================================
   Plume — application : fichiers, enregistrement, affichage, raccourcis
   ===================================================================== */
'use strict';

const App = {
  VERSION: '10.2.1',
  docId: null, fileHandle: null, dirty: false,

  async init() {
    hydrateIcons();
    Tips.init();
    Ed.init();
    Ribbon.build();
    Aide.equiper();
    Mini.init();
    Track.init();
    Native.init();
    CustomFonts.init();
    AutoCorrect.init();
    this.initTheme();
    this.initStatus();
    await Config.charger();   // V9-16 configuration de l'établissement (bureau) ; en ligne : rien
    Prefs.appliquer();
    Lecture.init();
    if (Prefs.get('effacerEnQuittant')) Prefs.effacerTraces();   // fenêtre fermée sans « Quitter » la dernière fois
    this.initCmdSearch();
    this.initNav();
    this.initKeys();
    this.initRuler();
    Ed.onSelection = debounce(() => { Ribbon.refresh(); this.updateStatus(); }, 60);
    Ed.onChange = () => { if (Ed.source) Ed.source.translationOriginal = false; this.dirty = true; this._pristine = false; this.setSaveState('Modifié'); this.autosave(); this.navRefresh(); };
    Ed.onHistory = () => Ribbon.refresh();
    Ed.onLayout = () => { this.fitWide(); Watermark.render(); Captions.renumber(); this.updateStatus(); Ed.placeHandle && Ed.placeHandle(); this.drawRuler(); Comments.highlight(); Revisions.colorize(); };
    Ed.onOpenFile = f => this.openFile(f);
    $('#docTitle').addEventListener('change', () => { this.dirty = true; this._pristine = false; this.setSaveState('Modifié'); this.autosave(); document.title = this.name() + ' — Plume'; });
    $('#fileInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) this.fileInputCb(f); });
    $('#exitReading').addEventListener('click', () => this.setReading(false));
    $('#themeBtn').addEventListener('click', () => this.toggleTheme());
    $('#quitBtn').addEventListener('click', () => this.requestQuit());

    // Sources d'ouverture externes : application de bureau, téléphone, application installée.
    // Pendant le démarrage, les fichiers reçus sont mis en attente : le premier s'ouvre
    // directement, sans document vierge intermédiaire ni écran d'accueil.
    this._booting = true; this._bootQueue = [];
    const desk = window.plumeDesktop;
    if (desk) {
      document.documentElement.classList.add('desktop');
      desk.onOpenFile(f => this.openExternal({ file: new File([f.data], f.name), path: f.path }));
      if (desk.onQuitRequested) desk.onQuitRequested(() => this.requestQuit());
    }
    if ('launchQueue' in window) {
      launchQueue.setConsumer(async p => {
        if (!p.files || !p.files.length) return;
        const h = p.files[0];
        try { this.openExternal({ file: await h.getFile(), handle: h }); } catch (e) { console.error(e); }
      });
    }
    this.initQuit();
    this.initDrop();
    try { await Store.setKV('lastDoc', null); } catch { /* stockage indisponible */ }

    // Démarrage : jamais le dernier document (ordinateurs partagés, écoles). Si un fichier a été
    // demandé (double-clic, « Ouvrir avec », paramètre de lancement), il s'ouvre directement ;
    // sinon page blanche et écran d'accueil (document vierge ou ouverture d'un fichier).
    const first = await this.waitLaunch();
    this._booting = false;
    const rest = this._bootQueue.splice(0);
    let opened = false;
    if (first) opened = (await this.openFile(first.file, first.handle || null, first.path || null, first.opts || {})) === true;
    if (!this.docId) await this.newDoc('blank', true);
    if (rest.length) toast(`Un seul document à la fois : <b>${htmlEsc(first.file.name)}</b> est ouvert.`, 5000);
    const quiet = new URLSearchParams(location.search).has('new') || navigator.webdriver;
    if (!opened && !quiet && !(window.PdfEd && PdfEd.isOpen())) Backstage.open('home');
    // copie de secours d'un document resté non enregistré (coupure, plantage, onglet fermé) : proposée, jamais rouverte d'office
    if (this.keepLocal()) {
      const lost = (await Store.listDocs().catch(() => [])).find(d => d.unsaved && d.id !== this.docId);
      if (lost) this.infoBar({ icon: 'save', html: `<b>${htmlEsc(lost.name || 'Un document')}</b> n’avait pas été enregistré. Plume en a gardé une copie sur cet appareil.`, action: { label: 'Le récupérer', run: () => { Backstage.close(); this.openStored(lost.id); } } });
    }

    // V9-03 : démarches dont l'échéance approche (liste gardée sur cet appareil)
    if (window.PenseBete) PenseBete.rappelDemarrage();
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.plumeDesktop && !(window.Native && Native.on)) navigator.serviceWorker.register('sw.js').catch(() => { });
    this.initUpdates();
    // V9-01 : courriers belges ; une bibliothèque plus récente peut venir du site (sauf mises à jour manuelles)
    if (window.CourriersBE) CourriersBE.charger({ reseau: Prefs.get('maj') !== 'manuel' });
    window.addEventListener('pagehide', () => { if (Prefs.get('effacerEnQuittant')) Prefs.effacerTraces(); });
    window.addEventListener('beforeunload', e => {
      if (this._quitAllowed) return;
      const pdfDirty = window.PdfEd && PdfEd.isDirty();
      const dirty = (window.DocumentScanner && DocumentScanner.hasUnsaved()) || pdfDirty || (this.dirty && !(this.savedLocally && this.keepLocal()));
      if (!dirty) return;
      e.preventDefault(); e.returnValue = '';
      // ancienne application de bureau (sans fermeture pilotée) : la fenêtre refuse de se fermer
      // sans rien dire ; Plume affiche alors sa propre question.
      if (window.plumeDesktop && !window.plumeDesktop.quit) setTimeout(() => this.requestQuit(), 0);
    });
    Ed.editor.focus();
    try { performance.mark('plume-editeur-pret'); } catch { }   // V9-28 temps de démarrage (tests/temps_demarrage.py)
    // première visite : d'abord le choix de la copie de secours (expliqué une fois), puis le guide
    if (!navigator.webdriver && !window.TransfertLauncher?.hasPending()) setTimeout(async () => {
      if (!localStorage.getItem('plume-memoire-vu')) await this.backupDialog(true);
      if (!localStorage.getItem('plume-guide-vu')) { localStorage.setItem('plume-guide-vu', '1'); Aide.visite(); }
    }, 600);
    // petits écrans : la page s'adapte à la largeur
    if ($('#canvas').clientWidth < (Ed.sheetW || Ed.page.w) + 40) this.fitWidth();
    if (window.TransfertLauncher) void TransfertLauncher.startPending();
  },

  /** Tableaux plus larges que la page : réduits à l'affichage seulement (le fichier garde ses largeurs) */
  fitWide() {
    // documents à plusieurs sections : chaque page a sa propre largeur, gérée par la mise en page
    if (Ed.sections && Ed.sections().length > 1) { $$('table[style*="zoom"]', Ed.editor).forEach(t => t.style.zoom = ''); return; }
    const cs = getComputedStyle(Ed.editor), er = Ed.editor.getBoundingClientRect();
    const right = er.right - (parseFloat(cs.paddingRight) || 0) - (parseFloat(cs.borderRightWidth) || 0);
    let changed = false;
    for (const t of Ed.editor.querySelectorAll('table')) {
      if (t.parentElement.closest('table')) continue;
      const z0 = parseFloat(t.style.zoom) || 1;
      const r = t.getBoundingClientRect();
      const natural = r.width / z0, avail = right - r.left;
      const z = natural > avail + 1 && avail > 50 ? Math.max(0.3, Math.floor(avail / natural * 1000) / 1000) : 1;
      if (Math.abs(z - z0) > 0.002) { t.style.zoom = z === 1 ? '' : String(z); changed = true; }
    }
    if (changed && Ed.relayout) Ed.relayout();
  },

  /* ---------- Mises à jour : toutes les versions de Plume restent à jour ---------- */
  RELEASES: 'https://github.com/asblPixels/Plume/releases/latest',
  ONLINE: 'https://asblpixels.github.io/Plume/',
  API_LATEST: 'https://api.github.com/repos/asblPixels/Plume/releases/latest',
  updateBar(html, actions) {
    $('#updateBar') && $('#updateBar').remove();
    const bar = el('div', { id: 'updateBar', role: 'status' }, [el('span', { html })]);
    for (const [label, fn, primary] of actions) bar.append(el('button', { class: primary ? 'primary' : '', onclick: fn }, [label]));
    bar.append(el('button', { class: 'x', title: 'Plus tard', onclick: () => bar.remove() }, ['×']));
    document.body.append(bar);
  },
  /** V8-09 L'application de bureau lit le choix au démarrage, avant la page : on lui transmet. */
  syncUpdatePref() {
    const u = window.plumeDesktop && window.plumeDesktop.update;
    if (u && u.auto) u.auto(Prefs.get('maj') !== 'manuel').catch(() => { });
  },
  /** « Mettre à jour maintenant » (Fichier › Préférences) */
  async checkUpdatesNow(btn) {
    if (btn) btn.disabled = true;
    try {
      const u = window.plumeDesktop && window.plumeDesktop.update;
      const r = u && u.check ? await u.check() : (window.Native && Native.on) ? await this.checkNative() : 'a-jour';
      if (r === 'a-jour') toast('Vous avez la dernière version de Plume (' + htmlEsc(this.VERSION) + ').');
      else if (r === 'erreur') toast('Vérification impossible : vérifiez la connexion à Internet, puis réessayez.');
      else if (r === 'pret') { const st = u ? await u.state().catch(() => null) : null; toast('<b>Plume ' + htmlEsc((st && st.available) || '') + '</b> est prêt : redémarrez Plume pour l’utiliser.'); }
    } finally { if (btn) btn.disabled = false; }
  },
  /** Téléphone / tablette : dernière release publiée ; la barre de mise à jour n'apparaît que si le fichier existe vraiment. */
  async checkNative() {
    const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
    try {
      const r = await fetch(this.API_LATEST, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
      const rel = r.ok ? await r.json() : null;
      if (!rel || !rel.tag_name) return 'erreur';
      const v = String(rel.tag_name).replace(/^v/, '');
      if (!newer(v, this.VERSION)) return 'a-jour';
      const apk = (rel.assets || []).find(a => /\.apk$/i.test(a.name));
      const url = Native.platform === 'android' && apk ? apk.browser_download_url : (rel.html_url || this.RELEASES);
      const label = Native.platform === 'android' && apk ? 'Mettre à jour' : 'Voir la nouvelle version';
      this.updateBar(`Nouvelle version <b>Plume ${htmlEsc(v)}</b> disponible.`, [[label, () => Native.openExternal(url), true]]);
      return 'disponible';
    } catch { return 'erreur'; }
  },
  initUpdates() {
    // application de bureau : la mise à jour est téléchargée en arrière-plan, appliquée au redémarrage
    if (window.plumeDesktop && window.plumeDesktop.update) {
      const ready = v => this.updateBar(`<b>Plume ${htmlEsc(v)}</b> est prêt : redémarrez pour profiter des nouveautés.`, [['Redémarrer', async () => { if (this.dirty) { const ok = await new Promise(r => dialog({ title: 'Redémarrer Plume', body: '<p>Le document n’est pas enregistré. Redémarrer quand même ?</p>', buttons: [{ label: 'Annuler', onClick: () => r(false) }, { label: 'Redémarrer', primary: true, onClick: () => r(true) }] })); if (!ok) return; } this.dirty = false; window.plumeDesktop.update.restart(); }, true]]);
      window.plumeDesktop.update.onReady(ready);
      window.plumeDesktop.update.state().then(st => { if (st && st.ready) ready(st.available); }).catch(() => { });
      this.syncUpdatePref();
      return;
    }
    // téléphone / tablette (APK, iPhone) : la version en ligne est toujours la plus récente
    // on se base sur la dernière release publiée : la mise à jour n'est proposée que si le fichier existe vraiment
    if (window.Native && Native.on) {
      if (Prefs.get('maj') !== 'manuel') this.checkNative();
      return;
    }
    // navigateur / application installée depuis le navigateur : le service worker se met à jour seul
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      let shown = false, had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!had) { had = true; return; }   // première installation : rien de nouveau
        if (shown) return; shown = true;
        if (!this.dirty && $('#backstage').classList.contains('open')) { location.reload(); return; }
        this.updateBar('Une nouvelle version de <b>Plume</b> est disponible.', [['Recharger', () => { if (this.dirty) { dialog({ title: 'Recharger Plume', body: '<p>Enregistrez d’abord votre document : il serait perdu au rechargement.</p>', buttons: [{ label: 'OK', primary: true }] }); return; } location.reload(); }, true]]);
      });
      navigator.serviceWorker.getRegistration().then(r => r && setInterval(() => r.update().catch(() => { }), 30 * 60 * 1000)).catch(() => { });
    }
  },

  name() { return ($('#docTitle').value || 'Document').trim(); },

  /* ---------- Démarrage : fichier demandé au lancement ---------- */
  /** Attend le fichier éventuellement demandé au lancement (bureau, téléphone, application installée) */
  async waitLaunch() {
    const desk = window.plumeDesktop;
    if (desk && desk.takeLaunchFiles) {
      try {
        const files = await desk.takeLaunchFiles();
        for (const f of files || []) this._bootQueue.push({ file: new File([f.data], f.name), path: f.path });
      } catch (e) { console.warn('Fichiers de lancement indisponibles', e); }
    } else if (desk) {
      // ancienne application de bureau : les fichiers arrivent à la fin du chargement de la page
      await new Promise(r => { const go = () => setTimeout(r, 400); if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true }); });
    }
    if (window.Native && Native.on) { const f = await Native.launchFile(); if (f) this._bootQueue.unshift(f); }
    // application installée depuis le navigateur, ouverte par un double-clic (file_handlers → ?ouvrir)
    const params = new URLSearchParams(location.search);
    if ('launchQueue' in window && params.has('ouvrir')) {
      const t0 = Date.now();
      while (!this._bootQueue.length && Date.now() - t0 < 2000) await new Promise(r => setTimeout(r, 25));
      params.delete('ouvrir');
      try { history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash); } catch { }
    }
    return this._bootQueue.shift() || null;
  },
  /** Ouverture demandée par le système (double-clic, « Ouvrir avec », glisser-déposer…) */
  openExternal(item) {
    if (!item || !item.file) return;
    if (this._booting) { this._bootQueue.push(item); return; }
    return this.openFile(item.file, item.handle || null, item.path || null, item.opts || {});
  },
  /** Glisser-déposer d'un fichier n'importe où dans la fenêtre (accueil, ruban, marges…) :
      Plume l'ouvre lui-même au lieu de laisser le navigateur l'afficher dans un nouvel onglet */
  initDrop() {
    const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
    window.addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    window.addEventListener('drop', e => {
      if (!hasFiles(e) || e.defaultPrevented) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files || []);
      const doc = files.find(f => !f.type.startsWith('image/'));
      if (doc) { this.openExternal({ file: doc }); return; }
      if (files.length && !(window.PdfEd && PdfEd.isOpen())) { files.forEach(f => Ed.insertImageFile(f)); }
    });
  },

  /** Le document en cours contient-il des modifications qui seraient perdues ? */
  hasUnsaved() {
    if (window.PdfEd && PdfEd.isDirty()) return true;
    return !!this.dirty;
  },
  /** Avant de remplacer ou fermer le document : propose d'enregistrer (comme Word).
      Renvoie true si l'on peut continuer. */
  async confirmDiscard(why = 'continuer') {
    if (window.PdfEd && PdfEd.isOpen() && PdfEd.isDirty()) {
      if (!(await PdfEd.requestClose())) return false;
    }
    if (!this.dirty) return true;
    // copie de secours activée : rien n'est perdu, le document reste dans « Récents »
    if (this.keepLocal() && why !== 'quitter') { await this.flushAutosave(); return true; }
    const r = await dialog({
      title: why === 'quitter' ? 'Quitter Plume' : 'Enregistrer les modifications ?',
      body: `<p style="line-height:1.55">Voulez-vous enregistrer les modifications apportées à <b>${htmlEsc(this.name())}</b> ?</p><p style="color:var(--ui-fg-2);line-height:1.55">Sans enregistrement, elles seront perdues.</p>`,
      buttons: [
        { label: 'Annuler', value: 'cancel' },
        { label: 'Ne pas enregistrer', value: 'discard' },
        { label: why === 'quitter' ? 'Enregistrer et quitter' : 'Enregistrer', value: 'save', primary: true }
      ]
    });
    if (!r || r === 'cancel') return false;
    if (r === 'save') {
      await this.save();
      // enregistrement annulé ou en échec : on ne perd rien
      if (this.dirty) return false;
    }
    if (r === 'discard') { this.dirty = false; this.setSaveState(''); if (this.keepLocal()) await this.flushAutosave(true); }
    return true;
  },

  /* ---------- Fermeture partagée : Windows, Linux, macOS et Android ---------- */
  /** Plume peut-il fermer lui-même sa fenêtre sur cette plateforme ? */
  canQuit() {
    if (window.plumeDesktop) return true;
    if (window.Native && Native.on) return Native.canExit();
    // application installée depuis le navigateur (fenêtre autonome) : window.close() est autorisé
    try { return matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)').matches; } catch { return false; }
  },
  /** Masque « Quitter » là où c'est impossible (onglet de navigateur, iPhone) : pas de bouton mort */
  initQuit() {
    const apply = () => {
      const ok = this.canQuit();
      document.documentElement.classList.toggle('no-quit', !ok);
      const b = $('#quitBtn'); if (b) b.hidden = !ok;
      if (CMD.quit) CMD.quit.hidden = !ok;
    };
    apply();
    try { matchMedia('(display-mode: standalone)').addEventListener('change', apply); } catch { }
  },
  async requestQuit() {
    if (this._closing || !this.canQuit()) return;
    this._closing = true;
    try {
      if (window.DocumentScanner && !DocumentScanner.requestClose()) return;
      if (!(await this.confirmDiscard('quitter'))) return;
      await Prefs.enQuittant();
      this._quitAllowed = true;
      const desk = window.plumeDesktop;
      if (desk && desk.quit) {
        if (!(await desk.quit().catch(() => false))) this._quitAllowed = false;
      } else if (desk) {
        window.close();   // ancienne application de bureau
      } else if (window.Native && Native.on) {
        if (!(await Native.exit())) { this._quitAllowed = false; toast('Fermez Plume avec le bouton d’accueil ou des applications récentes de votre téléphone.', 5000); }
      } else {
        window.close();
        // si le navigateur refuse, on le dit simplement
        setTimeout(() => { if (!window.closed) { this._quitAllowed = false; toast('Fermez cette fenêtre avec la croix de votre navigateur.', 5000); } }, 400);
      }
    } finally {
      this._closing = false;
    }
  },

  /* ---------- Documents ---------- */
  async newDoc(tpl = 'blank', silent) {
    // la page blanche du démarrage, encore intacte, sert directement (pas de « Document2 » inutile)
    if (!silent && tpl === 'blank' && this._pristine && !this.dirty && !(window.PdfEd && PdfEd.isOpen())) { Ed.focus(); return true; }
    if (!silent && !(await this.confirmDiscard('nouveau'))) return false;
    if (!silent && window.PdfEd && PdfEd.isOpen()) PdfEd.forceClose();
    const author = await this.user();
    const t = typeof tpl === 'object' ? tpl : TEMPLATES[tpl] || TEMPLATES.blank;   // objet : courrier rempli (js/modeles.js)
    this.docId = uid(); this.fileHandle = null; this.desktopPath = null; this.format = 'docx'; Ed.source = null;
    this.nouveau = true; this.avecPdf = false; this.pdfHandle = null;
    this.infoBar(null);
    $('#docTitle').value = tpl === 'blank' ? this.nextDocName() : t.name;
    Ed.load({ html: t.html, header: t.header || '', footer: t.footer || '', props: { author, created: new Date().toISOString() } });
    this.afterOpen();
    this.dirty = false; this.savedLocally = false; this._pristine = tpl === 'blank';
    this.setSaveState('');
    return true;
  },
  nextDocName() { this._n = (this._n || 0) + 1; return 'Document' + this._n; },
  afterOpen() {
    document.title = this.name() + ' — Plume';
    $('#canvas').scrollTop = 0;
    this.navRefresh(); this.drawRuler(); Ribbon.refresh(); this.updateStatus();
  },
  async openStored(id, silent) {
    if (id !== this.docId && !silent && !(await this.confirmDiscard('ouvrir'))) return false;
    const d = await Store.getDoc(id).catch(() => null);
    if (!d) return false;
    this._pristine = false;
    this.docId = d.id; this.fileHandle = null; this.desktopPath = null; this.format = d.format || 'docx';
    this.nouveau = false; this.avecPdf = false; this.pdfHandle = null;
    Ed.source = d.source ? { zip: await JSZip.loadAsync(d.source), bytes: d.source } : null;
    this.macroBar();
    $('#docTitle').value = d.name;
    Ed.load({ html: await Ed.hydrateImages(d.html), header: await Ed.hydrateImages(d.header || ''), footer: await Ed.hydrateImages(d.footer || ''), page: d.page, settings: d.settings, props: d.props });
    this.afterOpen();
    this.dirty = !!d.unsaved; this.savedLocally = true;   // copie récupérée : toujours pas enregistrée dans un fichier
    this.setSaveState('Copie de secours', d.updated || Date.now());
    if (!silent) toast(`<b>${htmlEsc(d.name)}</b> ouvert`);
    return true;
  },
  openPicker() {
    // un sélecteur unique accepte tous les formats (Word, OpenDocument, RTF, PDF, texte…)
    const fi = $('#fileInput');
    fi.accept = Formats.ACCEPT;
    this.fileInputCb = f => this.openFile(f);
    if (window.showOpenFilePicker && !window.plumeDesktop) {
      showOpenFilePicker({ excludeAcceptAllOption: false, types: [{ description: 'Tous les documents', accept: { 'application/octet-stream': Formats.ALL_EXT.map(e => '.' + e) } }] })
        .then(async ([h]) => this.openFile(await h.getFile(), h)).catch(e => { if (e.name !== 'AbortError') fi.click(); });
      return;
    }
    fi.click();
  },
  /** Le fichier est-il un PDF ? (extension ou signature %PDF) */
  async isPdf(file) {
    if (/\.pdf$/i.test(file.name)) return true;
    try { return (await file.slice(0, 5).text()).startsWith('%PDF'); } catch { return false; }
  },
  /** Ouverture d'un PDF : modifier le PDF (éditeur Plume PDF) ou le convertir en document texte */
  openPdfPicker() {
    const fi = $('#fileInput');
    fi.accept = '.pdf,application/pdf';
    this.fileInputCb = f => this.openFile(f, null, null, { pdfMode: 'edit' });
    if (window.showOpenFilePicker && !window.plumeDesktop) {
      showOpenFilePicker({ types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] })
        .then(async ([h]) => this.openFile(await h.getFile(), h, null, { pdfMode: 'edit' })).catch(e => { if (e.name !== 'AbortError') fi.click(); });
      return;
    }
    fi.click();
  },
  /** Ouvre un fichier ; renvoie true s'il a été ouvert */
  async openFile(file, handle = null, desktopPath = null, opts = {}) {
    if (this._opening) { toast('Ouverture déjà en cours…'); return false; }
    this._opening = true;
    try { return await this._openFile(file, handle, desktopPath, opts); }
    finally { this._opening = false; }
  },
  async _openFile(file, handle, desktopPath, opts) {
    // V8-25 : fichier trop lourd refusé avant toute lecture
    try { if (window.Ressources) Ressources.verifierFichier(file); }
    catch (e) { dialog({ title: 'Fichier trop volumineux', body: `<p style="line-height:1.55">${e.userMessage}</p>`, buttons: [{ label: 'OK', primary: true }] }); return false; }
    // V10-05 : images, e-mails et archives s'affichent dans la visionneuse (le document ouvert reste intact)
    if (window.Visionneuse && Visionneuse.genre(file.name)) { if ($('#backstage').classList.contains('open')) Backstage.close(); return Visionneuse.ouvrir(file); }
    if (await this.isPdf(file)) {
      let mode = opts.pdfMode;
      if (!mode) {
        mode = await dialog({
          title: 'Ouvrir le PDF', width: 560,
          body: `<p style="line-height:1.55"><b>${htmlEsc(file.name)}</b></p><p style="line-height:1.55;color:var(--ui-fg-2)">Que voulez-vous faire ? <b>Modifier le PDF</b> garde la mise en page exacte : vous pouvez annoter, signer, remplir, masquer et corriger le texte. <b>Convertir en document texte</b> récupère seulement le texte pour le retravailler comme un document Plume.</p>`,
          buttons: [{ label: 'Annuler', value: null }, { label: 'Convertir en document texte', value: 'convert' }, { label: 'Modifier le PDF', primary: true, value: 'edit' }]
        });
        if (!mode) return false;
        opts = { ...opts, pdfMode: mode };
      }
      if (mode === 'edit') {
        // le document texte en cours reste derrière l'éditeur PDF : rien n'est perdu
        if ($('#backstage').classList.contains('open')) Backstage.close();
        return (await PdfEd.open(file, { handle, path: desktopPath })) !== false;
      }
    }
    if (window.PdfEd && PdfEd.isOpen() && !(await PdfEd.requestClose())) return false;
    if (!(await this.confirmDiscard('ouvrir'))) return false;
    if ($('#backstage').classList.contains('open')) Backstage.close();
    const base = file.name.replace(/\.[^.]+$/, '');
    try {
      this.setSaveState('Ouverture…');
      let r = await Formats.open(file, { registerImage: b => Ed.registerImage(b) });
      // V8-30 : un seul parcours PDF. « Convertir en document texte » convertit vraiment ;
      // tout autre PDF (aperçu d'un ancien format) s'ouvre dans l'éditeur Plume PDF.
      if (r.pdfBytes && opts.pdfMode === 'convert') {
        r = { ...(await Formats.importPdf(r.pdfBytes)), format: 'docx', notice: 'PDF converti en document texte : la mise en page d’origine est simplifiée. Il sera enregistré dans le format de votre choix.' };
        handle = null; desktopPath = null;   // ne jamais réécrire le PDF d'origine avec un document texte
      } else if (r.pdfBytes) {
        this.setSaveState('');
        return (await PdfEd.open(new File([r.pdfBytes], base + '.pdf', { type: 'application/pdf' }), {})) !== false;
      }
      this._pristine = false;
      Ed.source = r.source ? { zip: r.source, bytes: r.bytes || null } : null;
      this.docId = uid();
      this.format = r.format || 'docx'; this.nouveau = false; this.avecPdf = false; this.pdfHandle = null;
      // Ctrl+S réécrit le fichier d'origine seulement si son format est réinscriptible sans perte
      const writable = Formats.SAVABLE.has(this.format) || (this.format === 'doc' && window.plumeDesktop);
      this.fileHandle = writable ? handle : null;
      this.desktopPath = writable ? desktopPath : null;
      $('#docTitle').value = base;
      const s = r.settings || {};
      Ed.load({
        html: r.html, header: r.header || '', footer: r.footer || '', page: r.page, props: r.props,
        settings: { fontCss: s.fontCss, size: s.size, lineHeight: s.lineHeight, after: s.after, before: s.before, color: s.color, heading: '#2F5496', tableStyles: s.tableStyles || {}, normalDefs: s.normalDefs || TableStyles.PLUME_NORMAL_DEFS.slice() }
      });
      this.afterOpen();
      if (this.format === 'docx' && Ed.source?.bytes) Ed.source.translationOriginal = true;
      this.dirty = false; this.savedLocally = false;
      this.setSaveState('');
      await this.flushAutosave(true);
      toast(`<b>${htmlEsc(file.name)}</b> ouvert`);
      // bandeau d'information permanent (macros, contenu partiel d'un ancien .doc…)
      if (!this.macroBar()) this.infoBar(r.partial ? { icon: 'info', html: r.notice } : null);
      if (r.notice && !r.partial) setTimeout(() => toast(r.notice, 7000), 2700);
      return true;
    } catch (e) {
      console.error(e);
      this.setSaveState(this.dirty ? 'Modifié' : '');
      dialog({ title: 'Impossible d’ouvrir le fichier', body: e.userMessage ? `<p style="line-height:1.55">${e.userMessage}</p>` : `<p>${htmlEsc(file.name)} n’a pas pu être lu.</p><p style="color:var(--ui-fg-2)">${htmlEsc(e.message || String(e))}</p>`, buttons: [{ label: 'OK', primary: true }] });
      return false;
    }
  },

  /* ---------- Enregistrement et export ---------- */
  exportCtx() {
    Ed.props.title = Ed.props.title || this.name();
    return { editor: Ed.editor, headerEl: Ed.headerEl(), footerEl: Ed.footerEl(), page: Ed.page, props: Ed.props, settings: Ed.settings, source: Ed.source ? Ed.source.zip : null };
  },
  async buildDocx() { return (typeof Lecture !== 'undefined' ? Lecture : { sansAffichage: f => f() }).sansAffichage(() => Ed.withCleanDom(() => DocxExport.exportDocx(this.exportCtx()))); },
  fileName(ext) { return this.name().replace(/[\\/:*?"<>|]/g, '_') + '.' + ext; },
  /** Le document ouvert contient-il des macros VBA (conservées, exécution locale limitée) ? */
  hasMacros() { return !!(Ed.source && DocxExport.hasMacros(Ed.source.zip)); },
  /** Bandeau d'information sous le ruban (null : masqué) */
  infoBar(info) {
    const bar = $('#infoBar');
    if (!bar) return;
    if (!info) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.innerHTML = '';
    bar.append(icon(info.icon || 'info'), el('span', { class: 'ib-text', html: info.html }), el('button', { class: 'ib-close', title: 'Fermer', onclick: () => this.infoBar(null) }, [icon('x')]));
    if (info.action) bar.insertBefore(el('button', {
      type: 'button', class: 'ib-action', onclick: info.action.run
    }, info.action.label), bar.lastElementChild);
    bar.hidden = false;
  },
  async showMacros() {
    const zip = Ed.source?.zip;
    if (!zip || !this.hasMacros()) return;
    const docId = this.docId;
    const selection = Ed.lastRange?.cloneRange();
    const body = el('div');
    const choices = [];
    try {
      const project = zip.file(/(^|\/)vbaProject\.bin$/i)[0];
      const bytes = await project.async('uint8array');
      const stream = LegacyDoc.readCfb(bytes, new Set(['PROJECT'])).PROJECT;
      if (!stream) throw new Error('Flux PROJECT absent.');
      const projectText = new TextDecoder('windows-1252').decode(stream).split(/^\[/m)[0];
      const modules = [...projectText.matchAll(/^(Module|Class|BaseClass|Document)=([^\r\n]+)/gm)];
      if (modules.length) {
        const types = { Module: 'Module', Class: 'Classe', BaseClass: 'Formulaire', Document: 'Objet Word' };
        body.append(el('p', {}, 'Composants du projet VBA'), el('ul', {}, modules.map(([, type, name]) =>
          el('li', {}, types[type] + ' · ' + name.split('/&H')[0]))));
      } else body.append(el('p', {}, 'Le projet ne déclare aucun composant lisible.'));
      try {
        const standard = new Set(modules.filter(([, type]) => type === 'Module').map(([,,name]) => name.toLowerCase()));
        for (const module of VbaProject.readSources(bytes)) {
          if (module.source != null && standard.has(module.name.toLowerCase())) {
            for (const name of module.procedures) {
              if (choices.length >= 100) break;
              choices.push({ name, module: module.name, source: module.source });
            }
          }
          const code = module.source == null
            ? el('p', {}, 'Source indisponible pour ce module.')
            : el('pre', { 'data-pas-traduire': true, style: 'white-space:pre-wrap;overflow-wrap:anywhere;max-height:18rem;overflow:auto' }, module.source);
          const procedures = module.procedures.length
            ? el('p', {}, 'Procédures : ' + module.procedures.join(', ')) : null;
          body.append(el('details', {}, [el('summary', {}, module.name), procedures, code]));
        }
      } catch {
        body.append(el('p', {}, 'La source VBA de ce projet ne peut pas être lue dans Plume.'));
      }
    } catch (err) {
      console.warn('Projet VBA illisible', err);
      body.append(el('p', {}, 'La liste des composants VBA est indisponible pour ce fichier.'));
    }
    if (this.docId !== docId) return;
    let planned = null;
    const available = !!selection && choices.length > 0;
    if (available) {
      const status = el('p', { role: 'status' });
      const preview = el('textarea', { readonly: true, rows: 5, 'aria-label': 'Aperçu du texte à insérer', style: 'width:100%;resize:vertical' });
      const choose = el('select', { 'aria-label': 'Choisir une macro', onchange: () => {
        planned = null; preview.value = ''; status.textContent = '';
        if (!choose.value) return;
        const choice = choices[Number(choose.value) - 1];
        if (!choice) return;
        try {
          planned = VbaProject.planTextMacro(choice.source, choice.name);
          preview.value = planned;
          status.textContent = 'Cette macro insère uniquement le texte affiché ci-dessous.';
        } catch {
          status.textContent = 'Macro non prise en charge par Plume.';
        }
      } }, [el('option', { value: '' }, 'Choisir une macro'), ...choices.map((choice, i) =>
        el('option', { value: String(i + 1), 'data-pas-traduire': true }, choice.module + ' · ' + choice.name))]);
      body.prepend(el('h3', {}, 'Exécuter une macro de rédaction'),
        el('p', {}, 'Aucune macro ne démarre seule. Lisez le résultat avant de l’insérer à la place du texte sélectionné ou au curseur.'),
        choose, status, preview);
    } else body.prepend(el('p', {}, choices.length ? 'Placez le curseur dans le document pour exécuter une macro de rédaction.' : 'Aucune macro de rédaction disponible.'));
    const bridge = window.plumeDesktop;
    const wordAvailable = bridge?.platform === 'win32' && bridge.openInWord;
    const filePath = this.desktopPath;
    const canOpen = wordAvailable && /\.(docm|dotm)$/i.test(filePath || '') && !this.dirty;
    body.append(el('p', {}, canOpen
      ? 'Dans Word, Alt+F11 affiche le code VBA et Alt+F8 ouvre la liste des macros exécutables.'
      : wordAvailable
        ? 'Enregistrez le document sur le disque en .docm ou .dotm, puis rouvrez ce panneau.'
        : 'Pour les macros avancées, utilisez Microsoft Word sur ordinateur.'));
    const buttons = [{ label: 'Fermer', value: false }];
    if (available) buttons.unshift({ label: 'Insérer le résultat de la macro', value: 'run', onClick: () => planned !== null });
    if (canOpen) buttons.push({ label: 'Ouvrir dans Word', value: 'word' });
    const open = await dialog({ title: 'Macros VBA', body, buttons });
    if (this.docId !== docId || Ed.source?.zip !== zip) return;
    if (open === 'run') {
      if (planned === null || !selection?.commonAncestorContainer.isConnected) return;
      Ed.lastRange = selection;
      Ed.insertPlainText(planned);
      toast('Résultat de la macro inséré.');
      return;
    }
    if (open !== 'word' || this.desktopPath !== filePath || this.dirty) return;
    try {
      await bridge.openInWord(filePath);
    } catch (err) {
      toast('Impossible d’ouvrir Word pour ce document. Enregistrez une copie puis réessayez. <i>' + htmlEsc(err.message || String(err)) + '</i>', 6500);
    }
  },
  macroBar() {
    const on = this.hasMacros();
    if (on) this.infoBar({ icon: 'lock', html: '<b>Macros VBA</b> — Enregistrez en <b>.docm</b> ou <b>.dotm</b> pour conserver le projet.', action: { label: 'Consulter les macros', run: () => this.showMacros() } });
    else this.infoBar(null);
    return on;
  },
  /** Ctrl+S : même format que le fichier ouvert s'il est réinscriptible, sinon .docx.
      Nouveau document jamais enregistré : format choisi dans les Préférences (Word, PDF ou les deux, V8-06). */
  async save(asNew = false) {
    const pdfMode = false;
    if (!pdfMode && !asNew && this.nouveau && !this.desktopPath && !this.fileHandle && typeof Prefs !== 'undefined') {
      const pref = Prefs.get('format');
      if (pref === 'pdf') return this.saveAs('pdf', true);
      if (pref === 'docx+pdf') { this.avecPdf = true; return this.saveAs('docx', true); }
    }
    const fmt = pdfMode ? 'pdf' :
      (!asNew && (Formats.SAVABLE.has(this.format) || (this.format === 'doc' && window.plumeDesktop))) ? this.format : 'docx';
    return this.saveAs(fmt, asNew);
  },
  /** Formats proposés dans « Enregistrer sous » : le format demandé d'abord, puis tous les autres. */
  formatsSortie(fmt, pdfMode) {
    if (pdfMode) return ['pdf'];
    const tous = Object.entries(Formats.EXPORT).filter(([k, f]) => !(f.macros && !this.hasMacros())).map(([k]) => k);
    return [fmt, ...tous.filter(k => k !== fmt)].filter(k => Formats.EXPORT[k]);
  },
  /** Choix du fichier et du format : fenêtre du système (bureau, Chrome/Edge) ou fenêtre Plume (téléchargement). */
  async choisirCible(fmt, pdfMode) {
    const liste = this.formatsSortie(fmt, pdfMode), E = Formats.EXPORT;
    const deNom = (nom, defaut) => { const x = Formats.extOf(nom); return liste.includes(x) ? x : defaut; };
    if (window.plumeDesktop && window.plumeDesktop.saveDialog) {
      const path = await window.plumeDesktop.saveDialog(this.fileName(fmt), fmt, E[fmt].label, {
        dossier: typeof Prefs !== 'undefined' ? Prefs.get('dossier') : 'documents', compagnon: this.avecPdf ? 'pdf' : '',
        formats: liste.map(k => ({ name: E[k].label, ext: k })) });
      return path ? { path, fmt: deNom(path, fmt) } : null;
    }
    if (window.showSaveFilePicker) {
      try {
        const handle = await showSaveFilePicker({ suggestedName: this.fileName(fmt), excludeAcceptAllOption: true, types: liste.map(k => ({ description: E[k].label, accept: { [E[k].mime]: ['.' + k] } })) });
        return { handle, fmt: deNom(handle.name, fmt) };
      } catch (e) {
        if (e.name === 'AbortError') return null;
        // Accès système bloqué (activation expirée, contexte restreint) :
        // demander un téléchargement dans la fenêtre Plume, sans perdre le travail.
        if (!['SecurityError', 'NotAllowedError'].includes(e.name)) throw e;
      }
    }
    const nom = el('input', { id: 'enregNom', value: this.name(), style: 'width:100%' });
    const type = el('select', { id: 'enregType', style: 'width:100%' }, liste.map(k => el('option', { value: k }, [E[k].label])));
    const desc = el('p', { style: 'color:var(--ui-fg-2);margin:6px 0 0;line-height:1.45' });
    const maj = () => { desc.textContent = E[type.value].desc; }; type.addEventListener('change', maj); maj();
    const body = el('div', {}, [el('label', { style: 'display:block;margin-bottom:4px' }, ['Nom du fichier']), nom,
      el('label', { style: 'display:block;margin:12px 0 4px' }, ['Type']), type, desc]);
    const r = await dialog({ title: 'Enregistrer sous', body, buttons: [{ label: 'Annuler', value: null }, { label: 'Enregistrer', primary: true, value: 1 }] });
    return r ? { fmt: type.value, nom: (nom.value.trim() || this.name()).replace(/[\\/:*?"<>|]/g, '_') } : null;
  },
  async saveAs(fmt = 'docx', asNew = true) {
    // macros : un .docx ou .dotx ne peut pas les contenir → avertissement et choix
    if ((fmt === 'docx' || fmt === 'dotx') && this.hasMacros()) {
      const keep = fmt === 'dotx' ? 'dotm' : 'docm';
      const r = await dialog({
        title: 'Ce document contient des macros',
        body: `<p style="line-height:1.55">Le format <b>.${fmt}</b> ne peut pas contenir de macros : elles seront <b>retirées</b> du fichier enregistré (le document d’origine n’est pas modifié).</p><p style="line-height:1.55;color:var(--ui-fg-2)">Pour les conserver, enregistrez en <b>.${keep}</b>. Plume ne lance aucune macro automatiquement.</p>`,
        buttons: [{ label: 'Annuler', value: null }, { label: `Enregistrer en .${keep}`, value: keep }, { label: `Enregistrer en .${fmt} sans macros`, primary: true, value: fmt }]
      });
      if (!r) return;
      if (r !== fmt) { fmt = r; asNew = true; }
    }
    // Fenêtre « Enregistrer sous » : tous les formats de sortie dans la liste « Type », comme Word (Ctrl+S, disquette, F12)
    const pdfMode = false;
    const reecrire = !asNew && ((this.desktopPath && window.plumeDesktop) || this.fileHandle);
    let cible = null;
    try {
      if (!reecrire) {
        cible = await this.choisirCible(fmt, pdfMode);
        if (!cible) { this.setSaveState('Modifié'); return; }
        if (cible.fmt !== fmt && (cible.fmt === 'docx' || cible.fmt === 'dotx') && this.hasMacros()) {
          const r = await dialog({ title: 'Ce document contient des macros', body: `<p style="line-height:1.55">Le format <b>.${cible.fmt}</b> ne peut pas contenir de macros : elles seront <b>retirées</b> du fichier enregistré.</p>`,
            buttons: [{ label: 'Annuler', value: null }, { label: `Enregistrer en .${cible.fmt} sans macros`, primary: true, value: 1 }] });
          if (!r) { this.setSaveState('Modifié'); return; }
        }
        fmt = cible.fmt;
      }
      this.setSaveState('Enregistrement…');
      if (fmt === 'pdf' && !(window.plumeDesktop && window.plumeDesktop.printToPdf)) this.setSaveState('Création du PDF…');
      // PDF vectoriel (application de bureau) : rendu d'impression ; PDF direct : pages affichées telles quelles
      const vector = fmt === 'pdf' && !pdfMode && window.plumeDesktop && window.plumeDesktop.printToPdf;
      if (vector) this.preparePrint();
      const blob = await Formats.build(fmt, this.exportCtx());
      if (vector) this.endPrint();
      let fname = this.fileName(fmt);
      if (reecrire && this.desktopPath && window.plumeDesktop) {
        await window.plumeDesktop.writeFile(this.desktopPath, await blob.arrayBuffer());
      } else if (reecrire) {
        const w = await this.fileHandle.createWritable(); await w.write(blob); await w.close();
      } else if (cible.path) {
        await window.plumeDesktop.writeFile(cible.path, await blob.arrayBuffer());
        fname = cible.path.split(/[\\/]/).pop();
        if (Formats.SAVABLE.has(fmt) || fmt === 'doc') { this.desktopPath = cible.path; this.fileHandle = null; this.format = fmt; $('#docTitle').value = fname.replace(/\.[^.]+$/, ''); }
      } else if (cible.handle) {
        const w = await cible.handle.createWritable(); await w.write(blob); await w.close();
        fname = cible.handle.name;
        if (Formats.SAVABLE.has(fmt)) { this.fileHandle = cible.handle; this.desktopPath = null; this.format = fmt; $('#docTitle').value = fname.replace(/\.[^.]+$/, ''); }
      } else { if (cible.nom) fname = cible.nom + '.' + fmt; await downloadBlob(blob, fname); }
      if (Formats.SAVABLE.has(fmt)) this.nouveau = false;
      const pdfAussi = this.avecPdf && fmt !== 'pdf' ? await this.ecrirePdfCompagnon() : null;
      this.dirty = false;
      await this.flushAutosave(true);
      this.setSaveState('Enregistré', Date.now());
      // conseil discret, une fois par session, selon le choix fait au départ (rien à recocher)
      if (pdfAussi) toast(`<b>${htmlEsc(fname)}</b> et <b>${htmlEsc(pdfAussi)}</b> enregistrés`);
      else if (this._conseilVu) toast(`<b>${htmlEsc(fname)}</b> enregistré`);
      else {
        this._conseilVu = true;
        toast(`<b>${htmlEsc(fname)}</b> enregistré. ` + (this.keepLocal()
          ? 'Une copie de secours reste aussi sur cet appareil.'
          : 'Ordinateur partagé : emportez ce fichier (clé USB, e-mail) — rien n’est gardé ici.'), 7000);
      }
    } catch (e) {
      console.error(e);
      this.endPrint && this.endPrint();
      this.setSaveState('Erreur');
      if (e.userMessage) dialog({ title: 'Export impossible', body: `<p style="line-height:1.55">${e.userMessage}</p>`, buttons: [{ label: 'OK', primary: true }] });
      else toast('Le document n’a pas pu être enregistré. Vérifiez l’espace disponible et réessayez, votre travail est toujours à l’écran. <i>' + htmlEsc(e.message || e) + '</i>', 7000);
    }
  },
  /** « Word et PDF » : le PDF suit le document Word, à côté de lui (même nom). Renvoie le nom du PDF, ou null si la personne annule. */
  async ecrirePdfCompagnon() {
    const vector = window.plumeDesktop && window.plumeDesktop.printToPdf;
    if (vector) this.preparePrint();
    let blob;
    try { blob = await Formats.build('pdf', this.exportCtx()); } finally { if (vector) this.endPrint(); }
    const fname = this.fileName('pdf');
    if (this.desktopPath && window.plumeDesktop) {
      const p = this.desktopPath.replace(/\.[^.\\/]+$/, '') + '.pdf';
      await window.plumeDesktop.writeFile(p, await blob.arrayBuffer());
      return p.split(/[\\/]/).pop();
    }
    if (this.pdfHandle) { const w = await this.pdfHandle.createWritable(); await w.write(blob); await w.close(); return this.pdfHandle.name; }
    if (window.showSaveFilePicker && this.fileHandle) {
      try {
        const h = await showSaveFilePicker({ suggestedName: fname, types: [{ description: 'PDF (.pdf)', accept: { 'application/pdf': ['.pdf'] } }] });
        const w = await h.createWritable(); await w.write(blob); await w.close();
        this.pdfHandle = h; return h.name;
      } catch (e) {
        if (e.name === 'AbortError') { this.avecPdf = false; return null; }
        if (!['SecurityError', 'NotAllowedError'].includes(e.name)) throw e;
      }
    }
    await downloadBlob(blob, fname);
    return fname;
  },
  autosave: debounce(function () { App.flushAutosave(); }, 1500),
  async flushAutosave(force) {
    if (!this.docId) return;
    // En mode PDF, la source et ses modifications restent en mémoire : aucune
    // copie de secours simplifiée susceptible de détruire la mise en page.
    // mode confidentiel (par défaut) : rien n'est écrit sur l'appareil
    if (!this.keepLocal()) { this.savedLocally = false; return; }
    try {
      const st = await Ed.getState();
      await Store.putDoc({ id: this.docId, name: this.name(), ...st, format: this.format || 'docx', source: Ed.source ? Ed.source.bytes : null, updated: Date.now(), unsaved: !!this.dirty });
      this.savedLocally = true;
      if (window.Classement) Classement.noter(this.docId, Ed.editor.textContent);   // V9-04 : dossier proposé d'après le contenu
      if (!force) this.setSaveState('Copie de secours', Date.now());
    } catch (e) { console.warn('Autosauvegarde impossible', e); this.savedLocally = false; }
  },
  /** Bouton « Envoyer » : un PDF propre, bien nommé (« Lettre-mutuelle-2026-12-11.pdf »), prêt à joindre */
  sendName() {
    const base = this.name().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'Document';
    return `${base}-${new Date().toISOString().slice(0, 10)}.pdf`;
  },
  async send() {
    if (window.PdfEd && PdfEd.isOpen()) { toast('Pour un PDF ouvert, utilisez <b>Partager</b> dans l’onglet PDF.'); return; }
    const name = this.sendName();
    try {
      this.setSaveState('Création du PDF…');
      const vector = window.plumeDesktop && window.plumeDesktop.printToPdf;
      if (vector) this.preparePrint();
      let blob;
      try { blob = await Formats.build('pdf', this.exportCtx()); }
      finally { if (vector) this.endPrint(); }
      const file = new File([blob], name, { type: 'application/pdf' });
      this.setSaveState(this.dirty ? 'Modifié' : '');
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        try { await navigator.share({ files: [file], title: name }); toast(`<b>${htmlEsc(name)}</b> transmis à l’application choisie.`); return; }
        catch (e) { if (e.name === 'AbortError') return; }
      }
      await downloadBlob(blob, name);
      toast(`<b>${htmlEsc(name)}</b> est prêt : joignez-le à votre e-mail (il se trouve dans vos Téléchargements).`, 6000);
    } catch (e) {
      console.error(e); this.setSaveState('Erreur');
      toast('Création du PDF impossible : ' + htmlEsc(e.message || e), 6000);
    }
  },
  /** Historique lisible : « Revenir à 14 h 32 » */
  historyDialog() {
    if (Ed._typingTimer) Ed.commit();
    const h = Ed.history, list = el('div', { class: 'hist-list' });
    const heure = t => t ? new Date(t).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(':', ' h ').replace(/:(\d\d)$/, ' min $1 s') : 'Ouverture';
    const mots = s => { const d = el('div', { html: s.html }); const n = (d.textContent.match(/\S+/g) || []).length; return n + (n > 1 ? ' mots' : ' mot'); };
    for (let i = h.length - 1; i >= 0; i--) {
      const cur = i === Ed.hIndex;
      list.append(el('button', { type: 'button', class: 'hist-item' + (cur ? ' on' : ''), title: cur ? 'État actuel du document.' : 'Remet le document dans cet état (vous pourrez rétablir ensuite).', onclick: ev => { Ed.goTo(i); ev.currentTarget.closest('.dlg').querySelector('.dlg-h button').click(); toast('Document remis à l’état de ' + heure(h[i].t) + '. <b>Rétablir</b> (Ctrl+Y) annule ce retour.'); } },
        [el('b', {}, [i === 0 ? 'Ouverture du document' : (cur ? 'Maintenant — ' : 'Revenir à ') + heure(h[i].t)]), el('span', {}, [mots(h[i])])]));
    }
    if (!h.length) list.append(el('p', {}, ['Aucune modification pour l’instant.']));
    dialog({ title: 'Historique des modifications', body: el('div', {}, [el('p', { class: 'mdl-intro' }, ['Choisissez un moment pour y revenir. Rien n’est perdu : vous pouvez ensuite rétablir.']), list]), width: 460, buttons: [{ label: 'Fermer', primary: true }] });
  },
  /** État d'enregistrement de la barre de titre ; avec « at », « ✓ Enregistré il y a 10 s », tenu à jour */
  setSaveState(t, at) {
    const s = $('#saveState');
    clearTimeout(this._saveTick);
    s.classList.toggle('save-ok', !!at);
    if (!at) { s.textContent = t ? '• ' + t : ''; return; }
    const ago = Math.round((Date.now() - at) / 1000);
    s.textContent = '✓ ' + t + ' ' + (ago < 5 ? 'à l’instant' : ago < 60 ? `il y a ${ago} s` : ago < 3600 ? `il y a ${Math.floor(ago / 60)} min` : 'à ' + new Date(at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }));
    this._saveTick = setTimeout(() => this.setSaveState(t, at), ago < 60 ? 5000 : 30000);
  },

  /** Prépare la page pour l'impression / le PDF (marges, en-têtes, sans décalages d'écran) */
  preparePrint() {
    const ph = $('#printHeader'), pf = $('#printFooter');
    ph.innerHTML = Ed.headerHTML; pf.innerHTML = Ed.footerHTML;
    ph.style.top = '0'; pf.style.bottom = '0';
    let st = $('#printPage');
    if (!st) { st = el('style', { id: 'printPage' }); document.head.append(st); }
    const cm = v => U.pxToCm(v).toFixed(2) + 'cm';
    const page = p => `size: ${cm(p.w)} ${cm(p.h)}; margin: ${cm(p.mt)} ${cm(p.mr)} ${cm(p.mb)} ${cm(p.ml)};`;
    // une page nommée par section : tailles et orientations différentes à l'impression
    const secs = Ed.sections();
    let css = `@page { ${page(secs[0])} }\n`;
    if (secs.length > 1) {
      secs.forEach((s, i) => { css += `@page plsec${i} { ${page(s)} }\n`; });
      let si = 0;
      Array.from(Ed.editor.children).forEach((b, k) => { css += `#editor > :nth-child(${k + 1}){page:plsec${si}}\n`; if (b.matches('hr.pl-section')) si++; });
    }
    st.textContent = css + '@media print { .print-hf .pl-field[data-field="page"]{display:none} }';
    Ed.stripArtifacts();
    Ed._clean = 1;
    this._push = $('#pushStyle').textContent; $('#pushStyle').textContent = '';
    this.preparePrintComments();
  },
  /** Impression avec les commentaires (numérotés, listés en fin de document) ou sans (document final) */
  preparePrintComments() {
    let box = $('#printComments');
    if (!box) { box = el('div', { id: 'printComments' }); document.body.append(box); }
    box.innerHTML = '';
    document.body.classList.toggle('print-markup', !!this.printMarkup);
    document.body.classList.toggle('print-clean', !this.printMarkup);
    if (!this.printMarkup) { if (window.CSS && CSS.highlights) { CSS.highlights.delete('plume-comment'); CSS.highlights.delete('plume-comment-done'); } return; }
    const list = Comments.list();
    if (!list.length) return;
    box.append(el('h2', {}, ['Commentaires']));
    list.forEach((c, i) => {
      const ref = Comments.ref(c.cid); if (ref) ref.dataset.n = i + 1;
      const line = (x, reply, n) => el('div', { class: 'pc' + (reply ? ' reply' : '') }, [el('b', {}, [n]), el('b', {}, [(x.author || 'Anonyme') + ' :']), x.text, ' ', el('span', { class: 'st' }, [x.date && !isNaN(Date.parse(x.date)) ? '(' + fmtDate(Date.parse(x.date)) + ')' : ''])]);
      box.append(line(c, false, `[${i + 1}]${c.done ? ' (résolu)' : ''}`));
      c.replies.forEach(r => box.append(line(r, true, '↳')));
    });
  },
  endPrint() {
    if (this._push !== undefined) { $('#pushStyle').textContent = this._push; this._push = undefined; Ed._clean = 0; Ed._layout(); }
    document.body.classList.remove('print-markup', 'print-clean');
    $$('.pl-cref[data-n]', Ed.editor).forEach(r => r.removeAttribute('data-n'));
    Comments.highlight();
  },
  print() {
    if (Native.on) { dialog({ title: 'Imprimer', body: '<p style="line-height:1.55">Sur téléphone ou tablette, créez un <b>PDF</b> puis utilisez le bouton <b>Partager</b> pour l’envoyer à une imprimante ou à une autre application.</p>', buttons: [{ label: 'Créer le PDF', primary: true, onClick: () => { App.saveAs('pdf'); } }, { label: 'Fermer' }] }); return; }
    this.preparePrint();
    setTimeout(() => { window.print(); this.endPrint(); }, 50);
  },
  async htmlDocument() {
    const st = await Ed.getState();
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="generator" content="Plume"><title>${htmlEsc(this.name())}</title><style>body{font-family:${Ed.settings.fontCss};font-size:${Ed.settings.size}pt;line-height:${Ed.settings.lineHeight};max-width:${Math.round(Ed.contentWidth())}px;margin:40px auto;padding:0 20px}p{margin:0 0 ${Ed.settings.after}pt}table{border-collapse:collapse}td,th{border:1px solid #000;padding:2px 7px;vertical-align:top}table[data-borders=none] td{border:0}img{max-width:100%;height:auto}h1,h2,h3{color:${Ed.settings.heading}}.pl-pagebreak,.pl-section{border:0;page-break-after:always}.pl-colbreak{border:0}.pl-toc .toc-upd{display:none}.toc-line{display:flex}.toc-line .dots{flex:1;border-bottom:1px dotted #777;margin:0 4px 4px}.pl-del{text-decoration:line-through;color:#B42318}.pl-ins{text-decoration:underline;color:#1F6F43}.pl-island-box{display:inline-block;border:1px solid #ddd}</style></head><body>${st.header ? `<header>${st.header}</header>` : ''}${st.html}${st.footer ? `<footer>${st.footer}</footer>` : ''}</body></html>`;
  },
  exportHtml() { return this.saveAs('html'); },
  exportTxt() { return this.saveAs('txt'); },

  /* ---------- Insertion ---------- */
  pickImage() {
    const fi = $('#fileInput');
    fi.accept = 'image/*';
    this.fileInputCb = f => Ed.insertImageFile(f);
    fi.click();
  },
  insertCover() {
    const html = `<h1 class="title" style="margin-top:180pt">Titre du document</h1><p class="subtitle">Sous-titre</p><p><br></p><p style="margin-top:220pt">${htmlEsc(Ed.props.author || 'Auteur')}<br>${new Date().toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' })}</p><hr class="pl-pagebreak" contenteditable="false">`;
    Ed.editor.insertAdjacentHTML('afterbegin', html);
    Ed.changed(false);
    $('#canvas').scrollTop = 0;
  },
  editHF(which) {
    const card = Ed.pagesLayer.children[Ed.caretPage()] || Ed.pagesLayer.firstElementChild;
    const h = card.querySelector('.' + which);
    h.focus();
    const r = document.createRange(); r.selectNodeContents(h); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    Ed.lastRange = r;
    card.scrollIntoView({ block: which === 'header' ? 'start' : 'end' });
    toast(which === 'header' ? 'Tapez votre <b>en-tête</b> : il se répète sur toutes les pages' : 'Tapez votre <b>pied de page</b> : il se répète sur toutes les pages');
  },
  async pageNumber() {
    const r = await dialog({ title: 'Numéro de page', body: '<p>Où placer le numéro de page ?</p>', buttons: [{ label: 'Haut de page', value: 'header' }, { label: 'Bas de page — centré', value: 'fc', primary: true }, { label: 'Bas — « Page X sur Y »', value: 'fxy' }] });
    if (!r) return;
    const f = k => `<span class="pl-field" contenteditable="false" data-field="${k}">1</span>`;
    if (r === 'header') Ed.headerHTML += `<p style="text-align:right">${f('page')}</p>`;
    if (r === 'fc') Ed.footerHTML += `<p style="text-align:center">${f('page')}</p>`;
    if (r === 'fxy') Ed.footerHTML += `<p style="text-align:center">Page ${f('page')} sur ${f('numpages')}</p>`;
    Array.from(Ed.pagesLayer.children).forEach((c, i) => Ed.fillHF(c, i));
    Ed.changed(false);
  },

  /* ---------- Mise en page ---------- */
  /* Mise en page : s'applique à la section du curseur (tout le document s'il n'y en a qu'une) */
  setMargins([t, r, b, l]) { Ed.updateSect(Ed.curSectIndex(), p => Object.assign(p, { mt: U.cmToPx(t), mr: U.cmToPx(r), mb: U.cmToPx(b), ml: U.cmToPx(l) })); this.pageChanged(); },
  setOrientation(o) {
    Ed.updateSect(Ed.curSectIndex(), p => { if ((o === 'landscape') !== (p.w > p.h)) [p.w, p.h] = [p.h, p.w]; });
    this.pageChanged();
  },
  setSize(k) {
    const [w, h] = PAGE_SIZES[k];
    Ed.updateSect(Ed.curSectIndex(), p => { const land = p.w > p.h; p.w = U.cmToPx(land ? h : w); p.h = U.cmToPx(land ? w : h); });
    this.pageChanged();
  },
  setColumns(k) { Ed.setColumns(k); this.drawRuler(); },
  pageChanged() { Ed._layout(); Ed.changed(false); this.drawRuler(); },
  setLang(code, label) {
    Ed.editor.lang = code;
    $('#sbLang').textContent = label || code;
    toast('Langue de vérification : <b>' + htmlEsc(label || code) + '</b>');
  },

  /* ---------- Affichage ---------- */
  initTheme() {
    const saved = localStorage.getItem('plume-theme');
    const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    this.applyTheme(dark ? 'dark' : 'light');
  },
  applyTheme(t) {
    document.documentElement.dataset.theme = t;
    const b = $('#themeBtn'); b.innerHTML = ''; b.append(icon(t === 'dark' ? 'sun' : 'moon'));
    Ribbon.refresh && $('#fontName') && Ribbon.refresh();
  },
  toggleTheme() {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('plume-theme', t); this.applyTheme(t);
  },
  setZoom(z) {
    z = Math.max(0.25, Math.min(3, Math.round(z * 100) / 100));
    Ed.zoom = z;
    $('#zoomBox').style.zoom = z;
    $('#zoomRange').value = Math.round(z * 100);
    $('#zoomPct').textContent = Math.round(z * 100) + ' %';
    Ed.placeHandle && Ed.placeHandle();
    this.drawRuler();
  },
  fitWidth() { this.setZoom(($('#canvas').clientWidth - 40) / (Ed.sheetW || Ed.page.w)); },
  fitPage() { const g = Ed.caretGeom(), pg = (Ed.pages || Ed.defaultPages())[Ed.caretPage()] || Ed.page; this.setZoom(Math.min(($('#canvas').clientHeight - 50) / pg.h, ($('#canvas').clientWidth - 40) / Math.max(g.w, Ed.sheetW || g.w))); },
  setReading(on) {
    document.body.classList.toggle('reading', on);
    Ed.editor.contentEditable = on ? 'false' : 'true';
    $$('.hf').forEach(h => h.contentEditable = on ? 'false' : 'true');
    $('#sbRead').classList.toggle('on', on); $('#sbPrint').classList.toggle('on', !on);
    if (on) this.fitWidth(); else this.setZoom(1);
  },
  speak() {
    if (!('speechSynthesis' in window)) { toast('La lecture à voix haute n’est pas disponible sur cet appareil.'); return; }
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); toast('Lecture arrêtée'); return; }
    const r = Ed.lastRange;
    const text = r && !r.collapsed ? r.toString() : Ed.editor.innerText;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = Ed.editor.lang || 'fr-BE';
    speechSynthesis.speak(u);
    toast('Lecture en cours — cliquez à nouveau sur <b>Lecture à voix haute</b> pour arrêter');
  },

  /* ---------- Barre d'état ---------- */
  initStatus() {
    $('#zoomRange').addEventListener('input', e => this.setZoom(e.target.value / 100));
    $('#zoomIn').addEventListener('click', () => this.setZoom(Ed.zoom + 0.1));
    $('#zoomOut').addEventListener('click', () => this.setZoom(Ed.zoom - 0.1));
    $('#zoomPct').addEventListener('click', () => this.setZoom(1));
    $('#sbWords').addEventListener('click', () => Dialogs.stats());
    $('#sbLang').addEventListener('click', e => Menus.open('langs', e.currentTarget));
    $('#sbRead').addEventListener('click', () => this.setReading(true));
    $('#sbPrint').addEventListener('click', () => this.setReading(false));
    $('#sbPage').addEventListener('click', async () => {
      const inp = el('input', { type: 'number', min: 1, max: Ed.pageCount, value: Ed.caretPage() + 1 });
      const r = await dialog({ title: 'Atteindre la page', body: el('div', { class: 'fld' }, [el('label', {}, ['Numéro de page']), inp]), buttons: [{ label: 'Annuler', value: null }, { label: 'Atteindre', primary: true, value: 'ok' }] });
      if (r === 'ok') { const c = Ed.pagesLayer.children[Math.max(0, Math.min(Ed.pageCount, +inp.value) - 1)]; c && c.scrollIntoView({ block: 'start' }); }
    });
    // pincer / Ctrl+molette pour zoomer
    $('#canvas').addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); this.setZoom(Ed.zoom * (e.deltaY < 0 ? 1.1 : 0.9)); } }, { passive: false });
  },
  updateStatus: debounce(function () {
    $('#sbPage').textContent = `Page ${Ed.caretPage() + 1} sur ${Ed.pageCount}`;
    const sw = Ed.selectionWords();
    const w = Ed.stats().words;
    $('#sbWords').textContent = sw != null ? `${sw} sur ${w} mots` : `${w} mot${w > 1 ? 's' : ''}`;
  }, 120),

  /* ---------- Règle ---------- */
  initRuler() {
    $('#canvas').addEventListener('scroll', () => this.drawRuler());
    window.addEventListener('resize', () => this.drawRuler());
  },
  drawRuler() {
    const ruler = $('#ruler'); if (!ruler || document.body.classList.contains('no-ruler')) return;
    const s = Ed.sheet.getBoundingClientRect(), w = $('#rulerWrap').getBoundingClientRect();
    const z = Ed.zoom, g = Ed.caretGeom(), si = Ed.curSectIndex();
    const p = { w: g.w, ml: g.ml, mr: g.mr };
    ruler.style.left = ((s.left - w.left) / uiZoom() + g.x * z) + 'px';
    ruler.style.width = p.w * z + 'px';
    ruler.innerHTML = '';
    ruler.append(el('div', { class: 'rm', style: `left:0;width:${p.ml * z}px` }), el('div', { class: 'rm', style: `right:0;width:${p.mr * z}px` }));
    const cmPx = U.PX_PER_CM * z;
    for (let i = -Math.floor(p.ml / U.PX_PER_CM * 4); i <= (p.w - p.ml) / U.PX_PER_CM * 4; i++) {
      const x = p.ml * z + i * cmPx / 4;
      if (x < 0 || x > p.w * z) continue;
      if (i % 4 === 0 && i !== 0) ruler.append(el('span', { class: 'num', style: `left:${x}px` }, [String(Math.abs(i / 4))]));
      else ruler.append(el('span', { class: 'tick', style: `left:${x}px;height:${i % 2 === 0 ? 6 : 3}px` }));
    }
    const handle = side => {
      const h = el('div', { class: 'handle', title: side === 'l' ? 'Marge gauche' : 'Marge droite', style: `left:${side === 'l' ? p.ml * z : (p.w - p.mr) * z}px` });
      h.addEventListener('pointerdown', e => {
        e.preventDefault(); h.setPointerCapture(e.pointerId);
        const startX = e.clientX, start = side === 'l' ? p.ml : p.mr;
        const move = ev => {
          const d = (ev.clientX - startX) / (z * uiZoom()) * (side === 'l' ? 1 : -1);
          const v = Math.max(U.cmToPx(0.5), Math.min(p.w / 2 - 20, start + d));
          if (side === 'l') p.ml = v; else p.mr = v;
          h.style.left = (side === 'l' ? p.ml * z : (p.w - p.mr) * z) + 'px';
        };
        const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); Ed.updateSect(si, sp => { sp.ml = p.ml; sp.mr = p.mr; }); this.pageChanged(); };
        h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
      });
      return h;
    };
    ruler.append(handle('l'), handle('r'));
  },

  /* ---------- Volet de navigation ---------- */
  initNav() {
    $('#npClose').addEventListener('click', () => this.toggleNav(false));
    $$('.np-tabs button').forEach(b => b.addEventListener('click', () => { this.navTab = b.dataset.np; this.navRefresh(); }));
    $('#npFind').addEventListener('input', debounce(() => { this.navTab = 'results'; this.navRefresh(); }, 200));
    $('#npFind').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.findNext(); } if (e.key === 'Escape') { Ed.showMatches([]); Ed.focus(); } });
    this.navTab = 'titles';
  },
  toggleNav(force) {
    const on = force !== undefined ? force : !document.body.classList.contains('nav-open');
    document.body.classList.toggle('nav-open', on);
    if (!on) Ed.showMatches([]);
    this.navRefresh(); Ribbon.refresh(); setTimeout(() => this.drawRuler(), 0);
  },
  openNav(tab) {
    this.toggleNav(true);
    this.navTab = tab;
    const r = Ed.lastRange;
    if (tab === 'results' && r && !r.collapsed && r.toString().length < 80) $('#npFind').value = r.toString();
    $('#npFind').focus(); $('#npFind').select();
    this.navRefresh();
  },
  findNext() {
    const ranges = this.navMatches || [];
    if (!ranges.length) return;
    this.navIdx = ((this.navIdx ?? -1) + 1) % ranges.length;
    Ed.showMatches(ranges, this.navIdx); Ed.selectRange(ranges[this.navIdx]);
  },
  navRefresh: debounce(function () {
    if (!document.body.classList.contains('nav-open')) return;
    const body = $('#npBody'); body.innerHTML = '';
    $$('.np-tabs button').forEach(b => b.classList.toggle('on', b.dataset.np === App.navTab));
    if (App.navTab === 'titles') {
      const hs = $$('h1,h2,h3,h4,h5,h6', Ed.editor).filter(h => h.textContent.trim() && !h.closest('.pl-toc'));
      if (!hs.length) body.append(el('div', { class: 'np-empty' }, ['Aucun titre. Appliquez les styles « Titre 1 », « Titre 2 »… pour structurer votre document : ils apparaîtront ici.']));
      hs.forEach(h => body.append(el('button', { class: 'np-item l' + h.tagName[1], onclick: () => { h.scrollIntoView({ block: 'start' }); const r = document.createRange(); r.selectNodeContents(h); r.collapse(true); Ed.selectRange(r); } }, [h.textContent.trim()])));
    } else if (App.navTab === 'comments') {
      Comments.renderPane(body);
    } else {
      const q = $('#npFind').value;
      const ranges = Ed.find(q);
      App.navMatches = ranges; App.navIdx = -1;
      if (!q) { body.append(el('div', { class: 'np-empty' }, ['Tapez un mot à rechercher. Entrée = résultat suivant.'])); return; }
      body.append(el('div', { class: 'np-empty', style: 'padding:4px 8px' }, [`${ranges.length} résultat${ranges.length > 1 ? 's' : ''}`]));
      ranges.slice(0, 200).forEach((r, i) => {
        const t = r.startContainer.textContent;
        const a = Math.max(0, r.startOffset - 30);
        const snippet = el('span');
        snippet.append((a > 0 ? '…' : '') + t.slice(a, r.startOffset), el('mark', {}, [r.toString()]), r.endContainer === r.startContainer ? t.slice(r.endOffset, r.endOffset + 40) + '…' : '…');
        body.append(el('button', { class: 'np-item', style: 'white-space:normal', onclick: () => { App.navIdx = i; Ed.showMatches(ranges, i); Ed.selectRange(r); } }, [snippet]));
      });
    }
  }, 150),

  /* ---------- Recherche de commandes (Alt+Q) ---------- */
  initCmdSearch() { QueFaire.init(); },   // « Que voulez-vous faire ? » : js/que-faire.js

  /* ---------- Raccourcis clavier ---------- */
  initKeys() {
    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const inField = e.target.closest && e.target.closest('input,textarea,select') && !e.target.closest('#editor');
      const run = id => { e.preventDefault(); CMD[id].run(); };
      if (e.altKey && k === 'q') { e.preventDefault(); QueFaire.focus(); return; }
      if (mod && !e.shiftKey && !e.altKey && k === 'q') { e.preventDefault(); this.requestQuit(); return; }
      if (e.key === 'F12') return run('saveAs');
      if (e.key === 'F11') return run('fullscreen');
      if (e.key === 'F7') return run('spell');
      if (mod && e.key === 'F1') { e.preventDefault(); document.body.classList.toggle('ribbon-collapsed'); return; }
      if (!mod) return;
      // une fenêtre de dialogue est ouverte : ses champs gardent leurs raccourcis habituels
      if (document.querySelector('.dlg-back')) return;
      if (k === 's') return run('save');
      if (k === 'o') return run('open');
      if (k === 'n' && !e.shiftKey && !e.altKey) return run('new');
      if (k === 'p' && e.shiftKey) return run('exportPdf');
      if (k === 'p') return run('print');
      if (inField) return;
      if (k === 'z' && !e.shiftKey) return run('undo');
      if (k === 'y' || (k === 'z' && e.shiftKey)) return run('redo');
      // variantes avec Maj / Alt d'abord : sinon Ctrl+Maj+E centrerait au lieu d'activer le suivi
      if (e.altKey && k === 'f') return run('footnote');
      if (e.altKey && k === 'm') return run('comment');
      if (e.altKey && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) return run('style:h' + e.code.slice(-1));   // aussi en AZERTY
      if (e.shiftKey && k === 'e') return run('track');
      if (e.shiftKey && k === 'n') return run('style:p');
      if (e.shiftKey && k === 'l') return run('bullets');
      if (e.altKey) return;
      if (k === 'f') return run('find');
      if (k === 'h') return run('replace');
      if (k === 'k') return run('link');
      if (k === 'b' && !e.shiftKey) return run('bold');
      if (k === 'i' && !e.shiftKey) return run('italic');
      if (k === 'u' && !e.shiftKey) return run('underline');
      if (k === 'e') return run('center');
      if (k === 'l') return run('left');
      if (k === 'r') return run('right');
      if (k === 'j') return run('justify');
      if (k === 'd') return run('fontDlg');
      if (k === 'enter') return run(e.shiftKey ? 'colBreak' : 'pageBreak');
      if (k === ' ') return run('clear');
      if (e.key === '>' || (e.shiftKey && e.key === '.')) return run('grow');
      if (e.key === '<' || (e.shiftKey && e.key === ',')) return run('shrink');
      if (e.key === '=' || e.key === '+') return run(e.shiftKey ? 'sup' : 'sub');
      if (e.key === '*') return run('marks');
    });
  },

  async user() { return localStorage.getItem('plume-user') || sessionStorage.getItem('plume-user') || ''; },
  setUser(n) { (this.keepLocal() ? localStorage : sessionStorage).setItem('plume-user', n || ''); },
  /** Copie de secours des documents sur l'appareil. Sans choix explicite : activée dans l'application installée
      (ordinateur ou téléphone personnel), désactivée dans le navigateur (Plume Online, écoles, ordinateurs partagés). */
  keepLocal() {
    if (typeof Config !== 'undefined' && Config.kiosque()) return false;   // V9-19 session d'invité : rien n'est gardé
    if (typeof Config !== 'undefined' && Config.impose('copieDeSecours')) return !!Config.get('copieDeSecours');
    try { const v = localStorage.getItem('plume-memoire'); return v ? v === 'on' : this.personalDevice(); } catch { return false; }
  },
  /** Explication de la copie de secours et choix en un clic (au premier lancement, et depuis l'accueil) */
  async backupDialog(first) {
    if (typeof Config !== 'undefined' && Config.copieImposee()) {
      try { localStorage.setItem('plume-memoire-vu', '1'); } catch { }
      if (!first) await dialog({ title: 'Copie de secours de vos documents', width: 520, body: el('p', {}, [(this.keepLocal() ? 'La copie de secours est activée' : 'Rien n’est gardé sur cet appareil') + ' : ce réglage est choisi par votre établissement.']) });
      return null;
    }
    let explicit = null; try { explicit = localStorage.getItem('plume-memoire'); } catch { }
    const perso = this.personalDevice(), on = this.keepLocal();
    const li = (ic, t) => el('li', {}, [icon(ic), el('span', { html: t })]);
    const body = el('div', { class: 'backup-dlg' }, [
      el('p', { class: 'backup-lead' }, ['Pendant que vous travaillez, Plume peut garder automatiquement une copie de vos documents sur cet appareil.']),
      el('ul', {}, [
        li('check', '<b>Rien n’est perdu</b> en cas de coupure de courant, de plantage ou de fermeture par erreur : Plume vous propose de reprendre votre travail.'),
        li('lock', '<b>La copie reste sur cet appareil.</b> Elle n’est jamais envoyée sur internet.'),
        li('save', '<b>Elle ne remplace pas l’enregistrement.</b> Pour garder un fichier ou l’envoyer, utilisez <b>Enregistrer</b> (Ctrl+S).')
      ]),
      el('div', { class: 'backup-reco' }, [
        el('p', {}, [el('b', {}, ['Ordinateur ou téléphone personnel : ']), 'activez la copie de secours.']),
        el('p', {}, [el('b', {}, ['Ordinateur partagé (école, bibliothèque, espace public numérique) : ']), 'ne gardez rien, pour que la personne suivante ne voie pas vos documents.'])
      ]),
      el('p', { class: 'backup-now' }, [first && !explicit ? (perso ? 'Réglage proposé pour cette application installée : activée.' : 'Dans le navigateur, Plume ne garde rien par défaut.') : 'Actuellement : ' + (on ? 'activée.' : 'désactivée, rien n’est gardé.'), ' Vous pourrez changer ce choix à tout moment depuis l’accueil.'])
    ]);
    const r = await dialog({
      title: 'Copie de secours de vos documents', body, width: 560,
      buttons: [
        { label: 'Ordinateur partagé : ne rien garder', value: 'off', primary: !on },
        { label: 'Ordinateur personnel : activer', value: 'on', primary: on }
      ]
    });
    try { localStorage.setItem('plume-memoire-vu', '1'); } catch { }
    // fermer la fenêtre sans choisir garde le réglage en vigueur
    if (r === 'on' || r === 'off') { if ((r === 'on') !== on || !explicit) await this.setKeepLocal(r === 'on'); return r; }
    return null;
  },
  // shortcut: « appareil personnel » = application installée ; un poste d'école avec l'application installée se règle par la case de l'accueil
  personalDevice() { return !!(window.plumeDesktop || (window.Native && Native.on)); },
  async setKeepLocal(on) {
    if (typeof Config !== 'undefined' && Config.copieImposee()) return;
    try { localStorage.setItem('plume-memoire', on ? 'on' : 'off'); } catch { }
    if (on) { await this.flushAutosave(true); toast('Copie de secours <b>activée</b> sur cet appareil.'); }
    else { await this.purgeLocal(); toast('Mode confidentiel : <b>rien n’est gardé</b> sur cet appareil.'); }
  },
  /** Efface toutes les copies de documents gardées sur l'appareil */
  async purgeLocal() {
    try {
      for (const d of await Store.listDocs()) await Store.delDoc(d.id);
      await Store.setKV('lastDoc', null);
      localStorage.removeItem('plume-user');
      indexedDB.deleteDatabase('plume-scanner');   // V8-14 pages de scanner gardées
    } catch { /* stockage indisponible */ }
  }
};

/** Markdown minimal → HTML (titres, listes, gras, italique, liens) */
function mdToHtml(md) {
  const inline = s => htmlEsc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/`(.+?)`/g, '<span style="font-family:monospace">$1</span>').replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>');
  let out = '', list = null;
  for (const line of md.split(/\r?\n/)) {
    const h = line.match(/^(#{1,6})\s+(.*)/), ul = line.match(/^\s*[-*+]\s+(.*)/), ol = line.match(/^\s*\d+[.)]\s+(.*)/);
    const want = ul ? 'ul' : ol ? 'ol' : null;
    if (list && want !== list) { out += `</${list}>`; list = null; }
    if (want && !list) { out += `<${want}>`; list = want; }
    if (h) out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
    else if (want) out += `<li>${inline((ul || ol)[1])}</li>`;
    else if (line.trim()) out += `<p>${inline(line)}</p>`;
  }
  if (list) out += `</${list}>`;
  return out || '<p><br></p>';
}

window.addEventListener('DOMContentLoaded', () => App.init().finally(() => document.getElementById('plumeSplash')?.remove()));
App.openBackstage = s => Backstage.open(s);

/* =====================================================================
   Commentaires et suivi des modifications
   ===================================================================== */
const Comments = {
  expanded: new Set(),       // fils résolus dépliés dans le volet
  refs() { return $$('.pl-cref', Ed.editor); },
  ref(cid) { return Ed.editor.querySelector(`.pl-cref[data-cid="${CSS.escape(cid)}"]`); },
  data(r) { return { cid: r.dataset.cid, author: r.dataset.author, initials: r.dataset.initials, date: r.dataset.date, text: r.dataset.text || '', parent: r.dataset.parent || null, done: r.dataset.done === '1' }; },
  /** Fils de discussion : commentaires racines (dans l'ordre du document) et leurs réponses */
  list() {
    const all = this.refs();
    const ids = new Set(all.map(r => r.dataset.cid));
    const roots = all.filter(r => !r.dataset.parent || !ids.has(r.dataset.parent));
    return roots.map(r => ({ ...this.data(r), parent: null, replies: all.filter(x => x.dataset.parent === r.dataset.cid && x !== r).map(x => this.data(x)).map((x, i) => [x, i]).sort((a, b) => (Date.parse(a[0].date) || 0) - (Date.parse(b[0].date) || 0) || a[1] - b[1]).map(x => x[0]) }));
  },
  rootOf(cid) { const r = this.ref(cid); return r && r.dataset.parent && this.ref(r.dataset.parent) ? r.dataset.parent : cid; },
  author() { return localStorage.getItem('plume-user') || sessionStorage.getItem('plume-user') || Ed.props.author || 'Utilisateur Plume'; },
  initials(a) { return a.split(/\s+/).map(w => w[0] || '').join('').slice(0, 3).toUpperCase(); },
  stamp() { return new Date().toISOString().replace(/\.\d+Z$/, 'Z'); },
  range(cid) {
    const a = Ed.editor.querySelector(`.pl-cstart[data-cid="${CSS.escape(cid)}"]`);
    const b = Ed.editor.querySelector(`.pl-cend[data-cid="${CSS.escape(cid)}"]`);
    if (!a || !b) return null;
    const r = document.createRange(); r.setStartAfter(a); r.setEndBefore(b); return r;
  },
  highlight() {
    if (!window.CSS || !CSS.highlights) return;
    const open = [], done = [];
    for (const c of this.list()) { const r = this.range(c.cid); if (r) (c.done ? done : open).push(r); }
    if (open.length) CSS.highlights.set('plume-comment', new Highlight(...open)); else CSS.highlights.delete('plume-comment');
    if (done.length) CSS.highlights.set('plume-comment-done', new Highlight(...done)); else CSS.highlights.delete('plume-comment-done');
  },
  async ask(title, value = '') {
    const ta = el('textarea', { rows: 4, style: 'width:100%', placeholder: 'Votre commentaire' }); ta.value = value;
    const res = await dialog({ title, body: ta, onOpen: () => ta.focus(), buttons: [{ label: 'Annuler', value: null }, { label: 'Publier', primary: true, value: 'ok' }] });
    return res === 'ok' && ta.value.trim() ? ta.value.trim() : null;
  },
  newRef(text, extra = {}) {
    const author = this.author();
    return el('span', { class: 'pl-cref', contenteditable: 'false', 'data-cid': 'c' + uid(), 'data-author': author, 'data-initials': this.initials(author), 'data-date': this.stamp(), 'data-text': text, ...extra });
  },
  async add(text) {
    Ed.syncSel();
    const r = Ed.lastRange;
    if (!r || r.collapsed || !Ed.editor.contains(r.commonAncestorContainer)) { toast('Sélectionnez d’abord le texte à commenter'); return; }
    if (text == null) text = await this.ask('Nouveau commentaire');
    if (!text) return;
    const ref = this.newRef(text);
    const cid = ref.dataset.cid;
    const end = r.cloneRange(); end.collapse(false);
    end.insertNode(ref);
    end.insertNode(el('span', { class: 'pl-cend', 'data-cid': cid }));
    const start = r.cloneRange(); start.collapse(true);
    start.insertNode(el('span', { class: 'pl-cstart', 'data-cid': cid }));
    Ed.changed(false);
    App.openNav('comments');
    return cid;
  },
  /** Répond à un fil : la réponse partage l'ancrage du commentaire racine (comme Word) */
  async reply(cid, text) {
    const root = this.rootOf(cid), rr = this.ref(root);
    if (!rr) return;
    if (text == null) text = await this.ask('Répondre à ' + (rr.dataset.author || 'ce commentaire'));
    if (!text) return;
    const ref = this.newRef(text, { 'data-parent': root });
    const thread = this.refs().filter(x => x === rr || x.dataset.parent === root);
    thread[thread.length - 1].after(ref);
    Ed.changed(false); App.navRefresh();
    return ref.dataset.cid;
  },
  /** Résout ou rouvre un fil */
  resolve(cid, done) {
    const rr = this.ref(this.rootOf(cid));
    if (!rr) return;
    if (done === undefined) done = rr.dataset.done !== '1';
    if (done) rr.dataset.done = '1'; else delete rr.dataset.done;
    this.expanded.delete(rr.dataset.cid);
    Ed.changed(false); this.highlight(); App.navRefresh();
  },
  goto(cid) {
    cid = this.rootOf(cid);
    const r = this.range(cid) || (() => { const x = document.createRange(); const ref = this.ref(cid); if (!ref) return null; x.selectNode(ref); return x; })();
    if (r) Ed.selectRange(r);
    this.current = cid;
    $$('#npBody .np-thread').forEach(t => t.classList.toggle('cur', t.dataset.cid === cid));
  },
  /** Commentaire précédent / suivant par rapport au curseur */
  move(dir) {
    const list = this.list();
    if (!list.length) { toast('Aucun commentaire dans ce document'); return; }
    const anchor = c => Ed.editor.querySelector(`.pl-cstart[data-cid="${CSS.escape(c.cid)}"]`) || this.ref(c.cid);
    Ed.syncSel();
    const cur = Ed.lastRange;
    let idx = list.findIndex(c => c.cid === this.current);
    if (cur && Ed.editor.contains(cur.commonAncestorContainer)) {
      const pos = c => { const r = document.createRange(); r.setStartBefore(anchor(c)); return r.compareBoundaryPoints(Range.START_TO_START, cur); };
      if (dir > 0) { const i = list.findIndex(c => pos(c) > 0 && c.cid !== this.current); idx = i >= 0 ? i : 0; }
      else { let i = -1; list.forEach((c, k) => { if (pos(c) < 0 && c.cid !== this.current) i = k; }); idx = i >= 0 ? i : list.length - 1; }
    } else idx = (idx + dir + list.length) % list.length;
    App.openNav('comments');
    this.goto(list[idx].cid);
    return list[idx].cid;
  },
  async edit(cid) {
    const ref = this.ref(cid);
    if (!ref) return;
    const t = await this.ask('Modifier le commentaire', ref.dataset.text || '');
    if (t) { ref.dataset.text = t; Ed.changed(false); App.navRefresh(); }
  },
  /** Supprime un commentaire ; pour un commentaire racine, tout le fil (réponses comprises) */
  remove(cid) {
    const ref = this.ref(cid);
    if (ref && ref.dataset.parent && this.ref(ref.dataset.parent)) ref.remove();
    else {
      $$('.pl-cref', Ed.editor).filter(x => x.dataset.parent === cid).forEach(x => x.remove());
      $$(`[data-cid="${CSS.escape(cid)}"]`, Ed.editor).forEach(n => n.remove());
    }
    Ed.changed(false); this.highlight(); App.navRefresh();
  },
  removeAll() { $$('.pl-cref,.pl-cstart,.pl-cend', Ed.editor).forEach(n => n.remove()); Ed.changed(false); this.highlight(); App.navRefresh(); toast('Tous les commentaires ont été supprimés'); },
  /** Volet des commentaires : fils de discussion */
  renderPane(body) {
    const list = this.list();
    const head = el('div', { class: 'np-cbar' }, [
      el('button', { title: 'Commentaire précédent', onclick: () => this.move(-1) }, [icon('chevron-left'), 'Précédent']),
      el('button', { title: 'Commentaire suivant', onclick: () => this.move(1) }, ['Suivant', icon('chevron-right')]),
      el('button', { title: 'Nouveau commentaire', onclick: () => this.add() }, [icon('message-square-plus'), 'Nouveau'])]);
    body.append(head);
    if (!list.length) { body.append(el('div', { class: 'np-empty' }, ['Aucun commentaire. Sélectionnez du texte puis Révision → Nouveau commentaire.'])); return; }
    const card = (c, reply) => el('div', { class: 'np-comment' + (reply ? ' reply' : ''), 'data-cid': c.cid }, [
      el('div', { class: 'who' }, [el('span', { class: 'av', style: { background: Revisions.color(c.author) } }, [c.initials || this.initials(c.author || '?')]), el('span', { class: 'nm' }, [c.author || 'Anonyme']), el('span', { class: 'when' }, [c.date && !isNaN(Date.parse(c.date)) ? fmtDate(Date.parse(c.date)) : ''])]),
      el('div', { class: 'txt' }, [c.text]),
      el('div', { class: 'acts small' }, [el('button', { onclick: () => this.edit(c.cid) }, ['Modifier']), reply ? el('button', { onclick: () => this.remove(c.cid) }, ['Supprimer']) : null])]);
    for (const c of list) {
      const open = !c.done || this.expanded.has(c.cid);
      const th = el('div', { class: 'np-thread' + (c.done ? ' done' : '') + (open ? '' : ' folded') + (this.current === c.cid ? ' cur' : ''), 'data-cid': c.cid, onclick: e => {
        if (e.target.closest('button')) return;
        if (c.done && e.target.closest('.np-fold')) { if (this.expanded.has(c.cid)) this.expanded.delete(c.cid); else this.expanded.add(c.cid); App.navRefresh(); return; }
        this.goto(c.cid);
      } });
      if (c.done) th.append(el('div', { class: 'np-fold', title: open ? 'Replier' : 'Déplier' }, [icon(open ? 'chevron-down' : 'chevron-right'), 'Résolu', c.replies.length ? ` · ${c.replies.length} réponse${c.replies.length > 1 ? 's' : ''}` : '']));
      th.append(card(c, false));
      if (c.replies.length) th.append(el('div', { class: 'np-replies' }, c.replies.map(r => card(r, true))));
      th.append(el('div', { class: 'acts' }, [
        c.done ? null : el('button', { onclick: () => this.reply(c.cid) }, ['Répondre']),
        el('button', { onclick: () => this.resolve(c.cid) }, [c.done ? 'Rouvrir' : 'Résoudre']),
        el('button', { onclick: () => this.remove(c.cid) }, ['Supprimer le fil'])]));
      body.append(th);
    }
  }
};

/* ---------- Révisions : affichage, navigation, acceptation / refus ---------- */
const Revisions = {
  view: 'all',             // all = toutes les marques, simple = marques simples, none = aucune marque, original
  PALETTE: ['#C0392B', '#1E63B5', '#1F7A3E', '#8E44AD', '#B9770E', '#0E7C86', '#C2185B', '#5D4037'],
  SEL: '.pl-ins,.pl-del,.pl-fmt,[data-pins-author],[data-pdel-author]',
  roots() { return [Ed.editor, ...$$('.hf', Ed.pagesLayer)]; },
  /** Révisions (dans l'ordre du document) : {el, kind} — kind = ins, del, fmt, pins, pdel */
  items(root = Ed.editor) {
    const out = [];
    for (const e of $$(this.SEL, root)) {
      if (e.classList.contains('pl-ins')) out.push({ el: e, kind: 'ins' });
      else if (e.classList.contains('pl-del')) out.push({ el: e, kind: 'del' });
      else if (e.classList.contains('pl-fmt')) out.push({ el: e, kind: 'fmt' });
      if (e.dataset.pinsAuthor != null) out.push({ el: e, kind: 'pins' });
      if (e.dataset.pdelAuthor != null) out.push({ el: e, kind: 'pdel' });
    }
    // une marque de paragraphe se trouve en fin de bloc : tri par position réelle
    if (out.some(x => /^p/.test(x.kind))) {
      const pos = out.map(x => this.startOf(x));
      const idx = out.map((x, i) => i).sort((a, b) => pos[a].compareBoundaryPoints(Range.START_TO_START, pos[b]) || a - b);
      return idx.map(i => out[i]);
    }
    return out;
  },
  count() { return this.roots().reduce((n, r) => n + this.items(r).length, 0); },
  authorOf(it) { return it.kind === 'pins' ? it.el.dataset.pinsAuthor : it.kind === 'pdel' ? it.el.dataset.pdelAuthor : it.el.dataset.author; },
  /** Couleur stable par auteur (ordre d'apparition dans le document) */
  authors() {
    const a = [];
    for (const r of this.roots()) for (const it of this.items(r)) { const n = this.authorOf(it) || ''; if (!a.includes(n)) a.push(n); }
    for (const c of Comments.refs()) if (!a.includes(c.dataset.author || '')) a.push(c.dataset.author || '');
    return a;
  },
  color(author) { const a = this.authors(); const i = a.indexOf(author || ''); return this.PALETTE[(i < 0 ? a.length : i) % this.PALETTE.length]; },
  colorize() {
    const a = this.authors();
    for (const r of this.roots()) for (const it of this.items(r)) {
      const v = String(a.indexOf(this.authorOf(it) || '') % this.PALETTE.length);
      const k = it.kind === 'pins' || it.kind === 'pdel' ? 'data-' + it.kind + '-rc' : 'data-rc';
      if (it.el.getAttribute(k) !== v) it.el.setAttribute(k, v);
    }
  },
  /** Accepte ou refuse une révision */
  resolveItem(it, accept) {
    const e = it.el;
    if (!e.isConnected) return;
    const unwrap = () => { e.removeAttribute('contenteditable'); e.replaceWith(...e.childNodes); };
    switch (it.kind) {
      case 'ins': if (accept) unwrap(); else e.remove(); break;
      case 'del': if (accept) e.remove(); else unwrap(); break;
      case 'fmt':
        if (!accept) {
          // on rétablit l'ancienne mise en forme en rejouant les commandes nécessaires
          let old = {}; try { old = JSON.parse(e.dataset.old || '{}'); } catch { }
          const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode();
          const cur = t ? Track.oldFormat(t) : null;
          if (cur) {
            const r = document.createRange(); r.selectNodeContents(e);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r);
            document.execCommand('styleWithCSS', false, true);
            if (cur.b !== !!old.b) document.execCommand('bold');
            if (cur.i !== !!old.i) document.execCommand('italic');
            if (cur.u !== !!old.u) document.execCommand('underline');
            if (cur.strike !== !!old.strike) document.execCommand('strikeThrough');
          }
        }
        // la marque peut porter elle-même du style (posé par le navigateur) : on ne garde alors que le style
        if (e.isConnected) {
          if (e.getAttribute('style')) { e.removeAttribute('class'); for (const k of ['data-author', 'data-date', 'data-old', 'data-rc']) e.removeAttribute(k); }
          else unwrap();
        }
        break;
      case 'pins':
        if (accept) { e.removeAttribute('data-pins-author'); e.removeAttribute('data-pins-date'); e.removeAttribute('data-pins-rc'); }
        else Track.join(e);
        break;
      case 'pdel':
        if (accept) Track.join(e);
        else { e.removeAttribute('data-pdel-author'); e.removeAttribute('data-pdel-date'); e.removeAttribute('data-pdel-rc'); }
        break;
    }
  },
  afterChange() {
    const h = Ed.headerEl(), f = Ed.footerEl();
    if (h) Ed.headerHTML = h.innerHTML; if (f) Ed.footerHTML = f.innerHTML;
    Ed.editor.normalize();
    Track.tidy();
    Ed.changed(false);
  },
  apply(accept) {
    let n = 0;
    for (const root of this.roots()) {
      // texte d'abord, marques de paragraphe ensuite (les fusions déplacent du contenu)
      const its = this.items(root);
      for (const it of its.filter(x => !/^p/.test(x.kind))) { this.resolveItem(it, accept); n++; }
      for (const it of its.filter(x => /^p/.test(x.kind)).reverse()) { this.resolveItem(it, accept); n++; }
    }
    this.afterChange();
    toast(n ? `${n} modification(s) ${accept ? 'acceptée(s)' : 'refusée(s)'}` : 'Aucune modification suivie dans ce document');
    return n;
  },
  /** Position de départ d'une révision (une marque de paragraphe est située en fin de bloc) */
  startOf(it) {
    const r = document.createRange();
    if (/^p/.test(it.kind)) { r.selectNodeContents(it.el); r.collapse(false); } else r.setStartBefore(it.el);
    return r;
  },
  selectItem(it) {
    const r = document.createRange();
    if (/^p/.test(it.kind)) { r.selectNodeContents(it.el); r.collapse(false); } else r.selectNode(it.el);
    Ed.selectRange(r);
    this.cur = it;
  },
  /** Révisions touchées par la sélection (ou contenant le curseur) */
  atSelection() {
    Ed.syncSel();
    const r = Ed.lastRange;
    if (!r || !Ed.editor.contains(r.commonAncestorContainer)) return [];
    const its = this.items();
    if (!r.collapsed) return its.filter(it => /^p/.test(it.kind) ? Track.crossedBlocks(r).includes(it.el) || (r.intersectsNode(it.el) && r.comparePoint(it.el, it.el.childNodes.length) === 0) : r.intersectsNode(it.el) && r.toString().length > 0 && !(r.compareBoundaryPoints(Range.START_TO_END, this.startOf(it)) <= 0));
    const n = r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer;
    return its.filter(it => !/^p/.test(it.kind) && it.el.contains(n));
  },
  /** Révision suivante / précédente par rapport au curseur */
  move(dir) {
    const its = this.items();
    if (!its.length) { toast('Aucune modification suivie dans ce document'); return null; }
    Ed.syncSel();
    const cur = Ed.lastRange && Ed.editor.contains(Ed.lastRange.commonAncestorContainer) ? Ed.lastRange : null;
    let it;
    if (!cur) it = dir > 0 ? its[0] : its[its.length - 1];
    else if (dir > 0) {
      const ref = cur.cloneRange(); ref.collapse(false);
      it = its.find(x => x !== this.cur && this.startOf(x).compareBoundaryPoints(Range.START_TO_START, ref) >= 0 && !(this.cur && this.cur.el === x.el && this.cur.kind === x.kind)) || its[0];
    } else {
      const ref = cur.cloneRange(); ref.collapse(true);
      const before = its.filter(x => this.startOf(x).compareBoundaryPoints(Range.START_TO_START, ref) < 0 && !(this.cur && this.cur.el === x.el && this.cur.kind === x.kind));
      it = before[before.length - 1] || its[its.length - 1];
    }
    this.selectItem(it);
    return it;
  },
  /** Accepte / refuse la révision sélectionnée puis passe à la suivante */
  current(accept) {
    let its = this.atSelection();
    if (!its.length) { const it = this.move(1); if (!it) return 0; its = [it]; }
    const end = document.createTextNode('');
    const last = its[its.length - 1];
    if (/^p/.test(last.kind)) last.el.append(end); else last.el.after(end);
    for (const it of its.filter(x => !/^p/.test(x.kind))) this.resolveItem(it, accept);
    for (const it of its.filter(x => /^p/.test(x.kind)).reverse()) this.resolveItem(it, accept);
    if (end.isConnected) { const r = document.createRange(); r.setStartAfter(end); r.collapse(true); end.remove(); Ed.selectRange(r); }
    this.cur = null;
    this.afterChange();
    if (this.items().length) this.move(1);
    return its.length;
  },
  setView(v) {
    this.view = v;
    for (const k of ['simple', 'none', 'original']) document.body.classList.toggle('rv-' + k, v === k);
    document.body.classList.toggle('final-view', v === 'none');
    Ribbon.refresh();
  }
};
