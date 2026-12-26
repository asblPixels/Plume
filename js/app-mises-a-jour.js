/* Mises à jour de Plume (App) : barre de mise à jour, préférence, vérification manuelle et sur téléphone, démarrage des mises à jour. Méthodes ajoutées à App par app.js. */
'use strict';
const AppMisesAJour = {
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
};
