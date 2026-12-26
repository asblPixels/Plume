/* Fermeture de Plume (App) : possibilité de quitter selon la plateforme, masquage du bouton, demande de fermeture. Méthodes ajoutées à App par app.js. */
'use strict';
const AppFermeture = {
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
};
