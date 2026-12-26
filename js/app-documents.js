/* Documents de Plume (App) : nouveau document, ouverture (Word, PDF, texte, fichiers enregistrés), sélecteurs de fichiers. Méthodes ajoutées à App par app.js. */
'use strict';
const AppDocuments = {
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
};
