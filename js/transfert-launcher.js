/* Point d’entrée léger. Les moteurs QR et réseau ne chargent qu’à la demande. */
'use strict';
window.TransfertLauncher = (() => {
  let loading,
    pending = null;
  if (location.hash.startsWith('#echanger=')) {
    try {
      const value = location.hash.slice('#echanger='.length);
      if (value.length > 23000) throw new Error('Lien trop long.');
      pending = decodeURIComponent(value);
    } catch {
      pending = '';
    }
    // Les données de connexion ne restent ni dans l’adresse ni dans l’historique.
    history.replaceState(null, '', location.pathname + location.search);
  }
  const load = (src) =>
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('Chargement du transfert impossible. Réessayez.'));
      };
      document.head.append(script);
    });
  async function ouvrir(signal) {
    try {
      if (!loading)
        loading = (async () => {
          if (!document.querySelector('link[data-plume-transfer]')) {
            const css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = 'css/transfert.css';
            css.dataset.plumeTransfer = '1';
            document.head.append(css);
          }
          // Les trois bibliothèques sont indépendantes. Attendre la fin de chaque
          // chargement avant d'autoriser une nouvelle tentative après un échec.
          const dependencies = [];
          if (!window.qrcode) dependencies.push(load('vendor/qr-transfer/qrcode.js'));
          if (!window.jsQR) dependencies.push(load('vendor/qr-reader/jsQR.js'));
          if (!window.PlumeTransferCore) dependencies.push(load('js/transfert-core.js'));
          const results = await Promise.allSettled(dependencies);
          const failure = results.find(result => result.status === 'rejected');
          if (failure) throw failure.reason;
          if (!window.Transfert) await load('js/transfert.js');
        })().catch((error) => {
          loading = null;
          throw error;
        });
      await loading;
      if (signal === '')
        throw new Error(
          'Le lien de connexion est invalide. Créez un nouveau QR sur le premier appareil.',
        );
      await Transfert.ouvrir(signal);
    } catch (error) {
      toast(htmlEsc(error.message), 6500);
    }
  }
  return {
    ouvrir,
    hasPending: () => pending !== null,
    async startPending() {
      if (pending === null) return;
      const signal = pending;
      pending = null;
      await ouvrir(signal);
    },
  };
})();
