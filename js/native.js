/* =====================================================================
   Plume — intégration mobile (Android / iOS via Capacitor)
   Enregistrement dans les Documents du téléphone + partage, ouverture
   des fichiers reçus d'autres applications (« Ouvrir avec Plume »),
   bouton retour et fermeture de l'application.
   Sans effet dans un navigateur ou dans l'application de bureau.
   ===================================================================== */
'use strict';

// Une session distincte empêche les événements tardifs d'une dictée précédente.
let mobileSpeechSerial = 0;
function mobileSpeech(plugin) {
  const session = Date.now() + '-' + (++mobileSpeechSerial);
  let listener, active = true;
  return {
    listen(emit) {
      listener = Promise.resolve(plugin.addListener('speech', event => {
        if (active && event?.session === session) emit(event);
      }));
      return () => {
        active = false;
        listener.then(handle => handle?.remove()).catch(() => {});
      };
    },
    async start(lang) {
      if (!listener) return false;
      await listener;
      if (!active) return false;
      const result = await plugin.start({ session, lang });
      if (!active) {
        await plugin.stop({ session });
        return false;
      }
      return result?.started === true;
    },
    async stop() { active = false; await plugin.stop({ session }); }
  };
}

const Native = {
  async configureMicrophone() {
    if (!this.on) return false;
    const plugin = this.plugin('PlumeSpeech');
    return (await plugin?.configureMicrophone?.())?.granted === true;
  },
  speech() {
    if (!this.on) return null;
    const plugin = this.plugin('PlumeSpeech');
    return plugin ? mobileSpeech(plugin) : null;
  },
  get on() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); },
  get platform() { return this.on && window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : 'web'; },
  /** Greffon natif : Capacitor.Plugins (injecté par l'application) ou, à défaut, pont direct */
  plugin(name) {
    const C = window.Capacitor;
    if (!C) return null;
    if (C.Plugins && C.Plugins[name]) return C.Plugins[name];
    const known = Array.isArray(C.PluginHeaders) && C.PluginHeaders.some(h => h && h.name === name);
    if (!known || !C.nativePromise) return null;
    // pont minimal (méthodes appelées par Plume uniquement)
    return new Proxy({}, {
      get: (t, m) => m === 'addListener' ? (ev, cb) => C.addListener(name, ev, cb)
        : m === 'then' ? undefined : opts => C.nativePromise(name, String(m), opts || {})
    });
  },
  /** L'application peut-elle être fermée par Plume ? (Android : oui ; iOS l'interdit) */
  canExit() { return this.on && this.platform === 'android' && !!this.plugin('App'); },
  /** Ferme l'application Android ; repli : la mettre en arrière-plan */
  async exit() {
    const A = this.plugin('App');
    const tryCall = async fn => { try { await Promise.race([fn(), new Promise(r => setTimeout(r, 1500))]); return true; } catch (e) { console.warn(e); return false; } };
    if (A && await tryCall(() => A.exitApp())) return true;
    if (navigator.app && navigator.app.exitApp) { try { navigator.app.exitApp(); return true; } catch { } }
    if (A && await tryCall(() => A.minimizeApp())) return true;
    return false;
  },

  /** Ouvre une adresse hors de Plume (navigateur du téléphone) : téléchargement de l'APK, pages web */
  async openExternal(url) {
    if (!/^https:\/\//i.test(String(url))) return;   // seulement des pages web sûres
    const B = this.plugin('Browser');
    if (B) { try { await B.open({ url }); return; } catch (e) { console.warn(e); } }
    // repli : Capacitor confie au système toute navigation vers un autre site
    location.href = url;
  },

  blobToBase64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
  },

  /** Enregistre le fichier dans Documents/Plume puis propose de le partager */
  async save(blob, name) {
    const FS = this.plugin('Filesystem'), Share = this.plugin('Share');
    if (!FS) throw new Error('Enregistrement impossible sur cet appareil : accès aux fichiers indisponible.');
    const data = await this.blobToBase64(blob);
    const path = 'Plume/' + name;
    let uri;
    try {
      const r = await FS.writeFile({ path, data, directory: 'DOCUMENTS', recursive: true });
      uri = r.uri;
    } catch {
      const r = await FS.writeFile({ path, data, directory: 'CACHE', recursive: true });   // repli si l'accès aux Documents est refusé
      uri = r.uri;
    }
    toast(`<b>${htmlEsc(name)}</b> enregistré dans <b>Documents › Plume</b>`, 4000);
    if (Share) { try { await Share.share({ title: name, files: [uri], dialogTitle: 'Envoyer ou enregistrer ailleurs' }); } catch { /* partage annulé */ } }
  },

  /** Extension probable d'après le contenu (les adresses content:// n'ont souvent pas de nom) */
  sniffExt(bytes) {
    const b = bytes.subarray(0, 8), s = String.fromCharCode(...b);
    if (s.startsWith('%PDF')) return 'pdf';
    if (s.startsWith('{\\rtf')) return 'rtf';
    if (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0) return 'doc';
    if (s.startsWith('PK')) {
      const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
      return /application\/vnd\.oasis\.opendocument\.text|content\.xml/.test(head) && !/word\//.test(head) ? 'odt' : 'docx';
    }
    const t = new TextDecoder('utf-8').decode(bytes.subarray(0, 512)).trim().toLowerCase();
    if (t.startsWith('<!doctype html') || t.startsWith('<html')) return 'html';
    return 'txt';
  },

  /** Lit un fichier transmis par une autre application (content:// ou file://) → File */
  async readUrl(url) {
    const FS = this.plugin('Filesystem');
    if (!FS) throw new Error('accès aux fichiers indisponible');
    const r = await FS.readFile({ path: url });
    const bytes = typeof r.data === 'string' ? Uint8Array.from(atob(r.data), c => c.charCodeAt(0)) : new Uint8Array(await r.data.arrayBuffer());
    let name = '';
    try { name = decodeURIComponent(url.split('/').pop().split('?')[0]).split(/[/:]/).pop(); } catch { name = url.split('/').pop(); }
    if (!/\.[a-z0-9]{2,5}$/i.test(name)) name = (name && !/^\d+$/.test(name) ? name : 'Document') + '.' + this.sniffExt(bytes);
    return new File([bytes], name);
  },

  /** Ouvre un fichier transmis par une autre application, une seule fois par demande */
  _seen: new Map(),
  async openUrl(url) {
    if (!url || !/^(content|file):/.test(url)) return;
    // au démarrage, Android peut signaler la même demande deux fois (lancement + appUrlOpen)
    const now = Date.now(), last = this._seen.get(url);
    if (last && now - last < 4000) return;
    this._seen.set(url, now);
    try {
      const file = await this.readUrl(url);
      await App.openExternal({ file });
    } catch (e) { console.error(e); toast('Impossible d’ouvrir ce fichier depuis l’autre application.'); }
  },

  /** Fichier demandé au lancement (« Ouvrir avec Plume » application fermée), ou null */
  async launchFile() {
    const A = this.plugin('App');
    if (!A || !A.getLaunchUrl) return null;
    try {
      const r = await Promise.race([A.getLaunchUrl(), new Promise(res => setTimeout(() => res(null), 2000))]);
      const url = r && r.url;
      if (!url || !/^(content|file):/.test(url)) return null;
      this._seen.set(url, Date.now());
      return { file: await this.readUrl(url) };
    } catch (e) { console.error(e); toast('Impossible d’ouvrir ce fichier depuis l’autre application.'); return null; }
  },

  /** Bouton « retour » Android : ferme d'abord ce qui est ouvert, puis propose de quitter */
  back() {
    if (window.Tips) Tips.hide();
    const d = $$('.dlg-back').pop(); if (d) { d.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return; }
    if (Menus.el) { Menus.close(); return; }
    if ($('#cmdResults.open')) { $('#cmdSearch').blur(); return; }
    if (window.DocumentScanner && DocumentScanner.isOpen()) { DocumentScanner.requestClose(); return; }
    if ($('#backstage.open')) { Backstage.close(); return; }
    if (window.PdfEd && PdfEd.isOpen()) { PdfEd.requestClose(); return; }
    if (document.body.classList.contains('reading')) { App.setReading(false); return; }
    if (document.body.classList.contains('nav-open')) { App.toggleNav(false); return; }
    App.requestQuit();
  },

  init() {
    if (!this.on) return;
    document.documentElement.classList.add('native', 'native-' + this.platform);
    const A = this.plugin('App');
    if (!A) { console.warn('Greffon App de Capacitor absent : ouverture de fichiers et fermeture indisponibles'); return; }
    try {
      A.addListener('appUrlOpen', e => this.openUrl(e && e.url));
      A.addListener('backButton', () => this.back());
    } catch (e) { console.warn(e); }
  }
};
// accessible par window.Native : sans cela, « window.Native && Native.on » restait toujours faux
// (fermeture, enregistrement et mises à jour sur téléphone ne passaient jamais par Capacitor)
window.Native = Native;
