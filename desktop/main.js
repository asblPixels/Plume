/* =====================================================================
   Plume — application de bureau (Windows, Linux, macOS) via Electron
   - sert l'application web par un protocole interne sécurisé (plume://)
   - ouvre les fichiers passés au lancement (double-clic dans l'Explorateur)
   - enregistre directement sur le disque, export PDF réel
   - module de conversion : utilise LibreOffice s'il est installé
   ===================================================================== */
'use strict';
const { app, BrowserWindow, ipcMain, shell, Menu, dialog, protocol, net, systemPreferences } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');

// Toutes les commandes natives, y compris qpdf, passent par le même contrôle.
const nativeIPC = {
  handle(channel, handler) {
    ipcMain.handle(channel, (event, ...args) => {
      if (!win || win.isDestroyed() || event.sender !== win.webContents ||
          event.senderFrame !== win.webContents.mainFrame ||
          !trustedPlumeURL(event.senderFrame?.url)) {
        throw new Error('Origine IPC non autorisée');
      }
      return handler(event, ...args);
    });
  }
};
const { trustedPlumeURL, validManifest } = require('./security-policy');

const qpdfBinary = path.join(process.resourcesPath, 'qpdf', process.platform === 'win32' ? 'qpdf.exe' : 'qpdf');
nativeIPC.handle('plume:detect-local', (_event, text) => require('./local-translation').detect(text));
nativeIPC.handle('plume:translate-local', (_event, data) => require('./local-translation').translate(data));
require('./qpdf').register(nativeIPC, fs.existsSync(qpdfBinary) ? qpdfBinary : 'qpdf');


// Dictée système Windows : ouvre la saisie vocale au point d'insertion.
// Aucun texte ni argument fourni par le renderer n'est exécuté.
let dictationPending = false;
nativeIPC.handle('plume:dictation-system', async () => {
  if (process.platform !== 'win32' || dictationPending || !win.isFocused()) return false;
  const handle = win.getNativeWindowHandle();
  if (handle.length !== 4 && handle.length !== 8) return false;
  const hwnd = handle.length === 8 ? handle.readBigInt64LE() : BigInt(handle.readInt32LE());
  if (!hwnd) return false;
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  // Win+H ne peut pas être envoyé avec SendKeys : utiliser les touches virtuelles Windows.
  // Le focus peut changer pendant Add-Type. Vérifier la fenêtre juste avant Win+H.
  // Seul le numéro de fenêtre fourni par Electron est interpolé.
  const native = `$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition '
using System;
using System.Runtime.InteropServices;
public static class PlumeKeys {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  public static bool Start(long target) {
    if (GetForegroundWindow().ToInt64() != target) return false;
    keybd_event(91, 0, 0, UIntPtr.Zero);
    keybd_event(72, 0, 0, UIntPtr.Zero);
    keybd_event(72, 0, 2, UIntPtr.Zero);
    keybd_event(91, 0, 2, UIntPtr.Zero);
    return true;
  }
}'
if (-not [PlumeKeys]::Start([long]'${hwnd}')) { exit 1 }`;
  dictationPending = true;
  try {
    return await new Promise(resolve => execFile(powershell,
      ['-NoProfile', '-NonInteractive', '-Command', native],
      { windowsHide: true, timeout: 10000 }, error => resolve(!error)));
  } finally {
    dictationPending = false;
  }
});

const BUNDLED_DIR = path.join(__dirname, 'app');
const localSpeech = require('./dictation');
const { speechDirectory } = require('./dictation-location');
let stopSpeech = null, requestingSpeech = false, microphoneAllowed = false, speechCancelled = false;
async function authorizeSpeechMicrophone(owner) {
  if (!microphoneAllowed) {
    const choice = await dialog.showMessageBox(owner, {
      type: 'question', buttons: ['Autoriser', 'Annuler'], cancelId: 1, defaultId: 1,
      message: 'Autoriser Plume à utiliser le micro pour la dictée locale ?',
      detail: 'Autorisation valable jusqu’à la fermeture de Plume. Aucun enregistrement ne démarre pendant la configuration.'
    });
    if (choice.response !== 0) return false;
  }
  // Vérifier l’autorisation du système sans ouvrir le flux audio.
  if (process.platform === 'darwin') {
    if (!await systemPreferences.askForMediaAccess('microphone')) return false;
  } else if (process.platform === 'win32') {
    const status = systemPreferences.getMediaAccessStatus('microphone');
    if (status === 'denied' || status === 'restricted') return false;
  }
  microphoneAllowed = true;
  return true;
}
nativeIPC.handle('plume:speech-permission', async () => {
  const owner = win;
  if (!owner.isFocused() || stopSpeech || requestingSpeech || dictationPending) return false;
  requestingSpeech = true;
  try { return await authorizeSpeechMicrophone(owner); }
  finally { requestingSpeech = false; }
});
nativeIPC.handle('plume:speech-stop', () => { speechCancelled = true; stopSpeech?.(); });
nativeIPC.handle('plume:speech-start', async (event, language) => {
  const owner = win;
  const frame = event.senderFrame;
  if (!['win32', 'linux', 'darwin'].includes(process.platform) || !owner.isFocused() || stopSpeech || requestingSpeech || dictationPending)
    return false;
  requestingSpeech = true;
  speechCancelled = false;
  try {
    if (!await authorizeSpeechMicrophone(owner)) return false;
    if (speechCancelled || owner.isDestroyed() || owner !== win || !owner.isFocused() ||
        frame !== owner.webContents.mainFrame || !trustedPlumeURL(frame.url)) return false;
    let ended = false;
    const stop = localSpeech.startOffline(language, message => {
      if (message.kind === 'end' || message.kind === 'error') { ended = true; stopSpeech = null; }
      if (!owner.isDestroyed() && !owner.webContents.isDestroyed() &&
          owner.webContents.mainFrame === frame && trustedPlumeURL(frame.url))
        owner.webContents.send('plume:speech-event', message);
    }, speechDirectory(language, path.join(app.getPath('userData'), 'dictation'),
      app.isPackaged ? process.resourcesPath : undefined));
    if (!ended) stopSpeech = stop;
    return true;
  } finally { requestingSpeech = false; }
});


/* ---------- V9-16 Configuration centrale (plume-config.json de l'établissement) ----------
   Lue une fois au démarrage ; elle prime sur les préférences de la personne. */
const Config = require('./config');
const CENTRALE = Config.charger();
const CONF = (CENTRALE && CENTRALE.config) || {};
if (CENTRALE) console.log('Configuration centrale :', CENTRALE.fichier, CENTRALE.erreurs.length ? CENTRALE.erreurs.join(' ; ') : '');
let confPage = null;
nativeIPC.handle('plume:config', () => {
  if (!CENTRALE) return null;
  if (!confPage) confPage = Config.pourPage(CENTRALE);
  return confPage;
});

/* ---------- Mises à jour automatiques de l'application ----------
   La version en ligne (GitHub Pages) publie version.json : liste des fichiers avec empreintes.
   Si elle est plus récente, ses fichiers sont téléchargés et vérifiés dans le dossier de
   l'utilisateur, puis utilisés au lancement suivant. L'installation d'origine n'est jamais modifiée. */
const UPDATE_URL = (process.env.PLUME_UPDATE_URL || 'https://asblpixels.github.io/Plume/').replace(/\/?$/, '/');
const UPDATE_DIR = path.join(app.getPath('userData'), 'mise-a-jour');
const crypto = require('crypto');
const { saveScan } = require('./scan-save');
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
const readVer = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8')).version; } catch { return '0'; } };
const BUNDLED_VERSION = readVer(BUNDLED_DIR);
const { verifyManifestSignature } = require('./update-signature');
// Clé publique à provisionner dans le code natif avant publication.
const UPDATE_PUBLIC_KEY = require('./update-trust-key');
const { readBounded, downloadVerified, hashFile } = require('./update-download');
const { readFloor, recordFloor } = require('./update-floor');
const FLOOR_FILE = path.join(UPDATE_DIR, 'version-max.json');

// Validation commune au téléchargement et au démarrage.

const intact = dir => {
  try {
    const bytes = fs.readFileSync(path.join(dir, 'version.json'));
    if (UPDATE_PUBLIC_KEY && !verifyManifestSignature(bytes, fs.readFileSync(path.join(dir, 'version.json.sig'), 'utf8').trim(), UPDATE_PUBLIC_KEY)) return false;
    const manifest = JSON.parse(bytes.toString('utf8'));
    return validManifest(manifest) && manifest.files.every(f => {
      const file = path.join(dir, f.path);
      const st = fs.lstatSync(file);
      return st.isFile() && st.size === f.size &&
        hashFile(file) === f.sha256;
    });
  } catch { return false; }
};
// dossier servi : la mise à jour téléchargée si elle est complète et plus récente que l'installation
const { activateUpdate } = require('./update-activation');
const APP_DIR = activateUpdate({
  root: UPDATE_DIR, bundled: BUNDLED_DIR, intact, readVer, cmpVer,
  onError: err => console.error('Activation différée impossible :', err.message)
});
let updateState = { current: readVer(APP_DIR), available: null, ready: false };
/* V8-09 Mises à jour automatiques (par défaut) ou manuelles : choix gardé dans le dossier de l'utilisateur,
   lu ici au démarrage, avant que la page soit chargée. */
const UPDATE_PREF = path.join(app.getPath('userData'), 'mises-a-jour.json');
const autoUpdates = () => { if (CONF.misesAJour) return CONF.misesAJour === 'auto'; try { return JSON.parse(fs.readFileSync(UPDATE_PREF, 'utf8')).auto !== false; } catch { return true; } };
let checking = null;
const checkOnce = () => checking || (checking = checkUpdate().finally(() => { checking = null; }));

async function checkUpdate() {
  try {
    const res = await net.fetch(UPDATE_URL + 'version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return 'erreur';
    const bytes = await readBounded(res, 16 * 1024 * 1024);
    let signature = null;
    if (UPDATE_PUBLIC_KEY) {
      const sig = await net.fetch(UPDATE_URL + 'version.json.sig?t=' + Date.now(), { cache: 'no-store' });
      if (!sig.ok) return 'erreur';
      signature = (await readBounded(sig, 256)).toString('utf8').trim();
      if (!verifyManifestSignature(bytes, signature, UPDATE_PUBLIC_KEY)) return 'erreur';
    }
    const remote = JSON.parse(bytes.toString('utf8'));
    if (!validManifest(remote)) return 'erreur';
    if (UPDATE_PUBLIC_KEY && cmpVer(remote.version, readFloor(FLOOR_FILE, BUNDLED_VERSION)) < 0) return 'erreur';
    if (cmpVer(remote.version, updateState.current) <= 0) return 'a-jour';
    if (updateState.ready && updateState.available === remote.version) return 'pret';
    updateState.available = remote.version;
    const tmp = path.join(UPDATE_DIR, 'telechargement');
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const f of remote.files) {
      if (!/^[\w./-]+$/.test(f.path) || f.path.includes('..')) throw new Error('chemin refusé : ' + f.path);
      const r = await net.fetch(UPDATE_URL + f.path.split('/').map(encodeURIComponent).join('/') + '?v=' + remote.version, { cache: 'no-store' });
      if (!r.ok) throw new Error(f.path + ' : HTTP ' + r.status);
      const dest = path.join(tmp, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      await downloadVerified(r, dest, f);
    }
    fs.writeFileSync(path.join(tmp, 'version.json'), bytes);
    if (signature) fs.writeFileSync(path.join(tmp, 'version.json.sig'), signature);
    const staged = path.join(UPDATE_DIR, 'preparee');
    if (!intact(tmp)) throw Error('Mise à jour invalide');
    if (UPDATE_PUBLIC_KEY) recordFloor(FLOOR_FILE, remote.version, BUNDLED_VERSION);
    fs.rmSync(staged, {recursive:true,force:true});
    fs.renameSync(tmp, staged);
    updateState.ready = true;
    if (win) win.webContents.send('plume:update-ready', remote.version);
    return 'pret';
  } catch (e) {
    console.error('Mise à jour impossible :', e.message || e);
    fs.rmSync(path.join(UPDATE_DIR, 'telechargement'), { recursive: true, force: true });
    return 'erreur';
  }
}
nativeIPC.handle('plume:update-state', () => updateState);
nativeIPC.handle('plume:update-auto', (e, v) => {
  if (typeof v === 'boolean' && !CONF.misesAJour) fs.writeFileSync(UPDATE_PREF, JSON.stringify({ auto: v }));
  return autoUpdates();
});
// « Mettre à jour maintenant » : nouvelle version de Plume (fichiers vérifiés), puis nouvel installateur Windows éventuel
nativeIPC.handle('plume:update-check', async () => {
  const r = await checkOnce();
  const exe = await require('./release-update').checkWindowsRelease({ app, net, dialog, shell, getWindow: () => win }).catch(() => false);
  return exe ? 'installateur' : r;
});
nativeIPC.handle('plume:update-restart', () => { app.relaunch(); app.exit(0); });
const OPENABLE = /\.(docx|docm|dotx|dotm|doc|dot|odt|ott|fodt|rtf|pdf|html?|xhtml|md|markdown|txt|csv|wpd|wps|pages|sxw|stw|abw|zabw|lwp|hwp|wri|xml|epub|cwk|sdw|uot|602|gdoc)$/i;

let win = null;
// Fichiers reçus avant que la page soit prête : gardés jusqu'à ce qu'elle les réclame
// (plume:launch-files). Ainsi le document demandé s'ouvre directement, sans document vierge.
const pending = [];
// Chemins où la page a le droit d'écrire : fichiers ouverts par l'utilisateur ou choisis dans « Enregistrer sous ».
// Une page compromise ne peut donc pas écrire ailleurs sur le disque (ex. dossier Démarrage).
const writable = new Set();
const allowWrite = p => writable.add(path.resolve(p));
let rendererReady = false;
let allowClose = false;

protocol.registerSchemesAsPrivileged([{ scheme: 'plume', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const filesFromArgv = argv => argv.slice(1).filter(a => OPENABLE.test(a) && fs.existsSync(a));

function sendFile(p) {
  try {
    const data = fs.readFileSync(p);
    allowWrite(p);
    const payload = { name: path.basename(p), path: p, data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
    if (win && rendererReady && !win.webContents.isLoading()) win.webContents.send('plume:open-file', payload);
    else pending.push(payload);
  } catch (e) { console.error('Ouverture impossible :', p, e); }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 360, minHeight: 480,
    title: 'Plume', backgroundColor: '#0D1013', show: false,
    icon: path.join(APP_DIR, 'icons', 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  Menu.setApplicationMenu(null);   // le ruban de Plume remplace la barre de menus
  const ses = win.webContents.session;
  // Electron accorde tout par défaut : on n'autorise que ce dont Plume se sert (caméra du scanner, presse-papiers, plein écran)
  const ALLOWED = new Set(['media', 'clipboard-sanitized-write', 'clipboard-read', 'fullscreen']);
  const fromPlume = trustedPlumeURL;
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(ALLOWED.has(perm) && fromPlume(details.requestingUrl || wc.getURL())));
  ses.setPermissionCheckHandler((wc, perm, origin) => ALLOWED.has(perm) && fromPlume(origin));
  const langs = ['fr', 'fr-FR', 'fr-BE', 'nl', 'en-GB'].filter(l => ses.availableSpellCheckerLanguages.includes(l));
  if (langs.length) ses.setSpellCheckerLanguages(langs.slice(0, 3));
  // V9-19 kiosque : chaque session démarre vide (même après une coupure de courant)
  if (CONF.kiosque) { effacerSession().finally(() => win.loadURL('plume://app/index.html')); try { fs.rmSync(DERNIER_DOSSIER, { force: true }); } catch { } }
  else win.loadURL('plume://app/index.html');
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // rechargement de la page : elle redemandera ses fichiers
  win.on('blur', () => stopSpeech?.());
  win.on('closed', () => stopSpeech?.());
  win.webContents.on('did-start-loading', () => { stopSpeech?.(); rendererReady = false; });
  // Fermeture (croix, Alt+F4) : Plume demande d'abord d'enregistrer les modifications
  win.on('close', e => {
    if (allowClose || !rendererReady || win.webContents.isCrashed() || win.webContents.isLoading()) return;
    e.preventDefault();
    win.webContents.send('plume:quit-requested');
  });
  win.webContents.on('will-attach-webview', e => e.preventDefault());
  win.webContents.on('render-process-gone', () => { stopSpeech?.(); allowClose = true; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!trustedPlumeURL(url)) { e.preventDefault(); if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); } });
  // menu contextuel : suggestions orthographiques + copier/coller
  win.webContents.on('context-menu', (e, params) => {
    const items = [];
    for (const s of params.dictionarySuggestions.slice(0, 6)) items.push({ label: s, click: () => win.webContents.replaceMisspelling(s) });
    if (params.misspelledWord) items.push({ label: 'Ajouter au dictionnaire', click: () => ses.addWordToSpellCheckerDictionary(params.misspelledWord) }, { type: 'separator' });
    items.push({ label: 'Couper', role: 'cut', enabled: params.editFlags.canCut }, { label: 'Copier', role: 'copy', enabled: params.editFlags.canCopy }, { label: 'Coller', role: 'paste', enabled: params.editFlags.canPaste }, { type: 'separator' }, { label: 'Tout sélectionner', role: 'selectAll' });
    Menu.buildFromTemplate(items).popup();
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (e, argv) => {
    filesFromArgv(argv).forEach(sendFile);
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.on('open-file', (e, p) => { e.preventDefault(); sendFile(p); });   // macOS
// Pilotage par agents : opt-in (PLUME_AGENT_CONTROL=1). Jeton et port dans userData, droits 0600.
async function lancerDansFenetre(id) {
  if (!win || win.isDestroyed() || !rendererReady) throw new Error('fenêtre non prête');
  const ok = await win.webContents.executeJavaScript(`(() => { const c = CMD[${JSON.stringify(id)}]; if (!c) return false; c.run(); return true; })()`);
  if (!ok) throw new Error('commande inconnue');
  return { lancee: id };
}
function demarrerCanalAgents() {
  const jeton = crypto.randomBytes(32).toString('hex');
  const serveur = require('./agent-channel').creerCanal({ jeton, lancerCommande: lancerDansFenetre });
  const fichiers = ['agent-control.token', 'agent-connection.json'].map(f => path.join(app.getPath('userData'), f));
  serveur.listen(0, '127.0.0.1', () => {
    fs.writeFileSync(fichiers[0], jeton, { mode: 0o600 });
    fs.writeFileSync(fichiers[1], JSON.stringify({ port: serveur.address().port }), { mode: 0o600 });
  });
  app.on('will-quit', () => { serveur.close(); fichiers.forEach(f => fs.rmSync(f, { force: true })); });
}

  app.whenReady().then(() => {
    if (process.env.PLUME_AGENT_CONTROL === '1') demarrerCanalAgents();
    protocol.handle('plume', req => {
      const u = new URL(req.url);
      if (!trustedPlumeURL(req.url)) return new Response('Interdit', { status: 403 });
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const file = path.normalize(path.join(APP_DIR, rel));
      if (file !== APP_DIR && !file.startsWith(APP_DIR + path.sep)) return new Response('Interdit', { status: 403 });
      return net.fetch(pathToFileURL(file).toString());
    });
    createWindow();
    filesFromArgv(process.argv).forEach(sendFile);
    if (!process.env.PLUME_NO_UPDATE && autoUpdates()) {
      setTimeout(checkOnce, 4000);
      setTimeout(() => require('./release-update').checkWindowsRelease({
        app, net, dialog, shell, getWindow: () => win
      }).catch(e => console.warn('Notification de mise à jour Windows :', e.message)), 5000);
    }
  });
  app.on('window-all-closed', () => app.quit());
  // V9-19 kiosque : à la fermeture, tout ce que Plume a gardé (copies, récents, réglages, cache) est effacé
  let efface = false;
  app.on('before-quit', e => {
    if (!CONF.kiosque || efface) return;
    e.preventDefault();
    effacerSession().finally(() => { efface = true; app.quit(); });
  });
}

/* ---------- Démarrage et fermeture ---------- */
function effacerSession() {
  const { session } = require('electron');
  const ses = session.defaultSession;
  try { fs.rmSync(DERNIER_DOSSIER, { force: true }); } catch { }
  return Promise.all([ses.clearStorageData(), ses.clearCache()]).catch(e => console.error('Effacement de la session :', e));
}
// La page est prête : elle reçoit d'un coup les fichiers demandés au lancement
nativeIPC.handle('plume:launch-files', () => { rendererReady = true; return pending.splice(0); });
// La page a confirmé la fermeture (modifications enregistrées ou abandonnées)
nativeIPC.handle('plume:quit', () => { allowClose = true; setTimeout(() => app.quit(), 0); return true; });

/* ---------- Fichiers ---------- */
nativeIPC.handle('plume:write-file', async (e, { path: p, data } = {}) => {
  if (typeof p !== 'string' || !writable.has(path.resolve(p))) throw new Error('Emplacement non autorisé : choisissez-le avec « Enregistrer sous ».');
  require('./atomic-save').atomicSave(p, data);
  return true;
});
// Dossier proposé (Préférences, V8-06) : Documents, Bureau ou le dernier dossier utilisé (mémorisé sur l'appareil)
const DERNIER_DOSSIER = path.join(app.getPath('userData'), 'dernier-dossier.txt');
function dossierPropose(choix) {
  // dossier imposé par l'établissement : un chemin complet, ou documents / bureau / dernier
  if (CONF.dossier && path.isAbsolute(CONF.dossier)) { try { if (fs.statSync(CONF.dossier).isDirectory()) return CONF.dossier; } catch { /* dossier absent : repli */ } }
  else if (CONF.dossier) choix = CONF.dossier;
  if (choix === 'bureau') return app.getPath('desktop');
  if (choix === 'dernier') {
    try { const d = fs.readFileSync(DERNIER_DOSSIER, 'utf8').trim(); if (d && fs.statSync(d).isDirectory()) return d; } catch { /* aucun dossier mémorisé */ }
  }
  return app.getPath('documents');
}
nativeIPC.handle('plume:save-dialog', async (e, { name, ext, label, dossier, compagnon, formats } = {}) => {
  // liste « Type » : tous les formats de sortie proposés par Plume (extensions courtes uniquement)
  const types = (Array.isArray(formats) ? formats : [{ name: label, ext }]).filter(f => f && /^[a-z0-9]{1,5}$/.test(f.ext)).slice(0, 20).map(f => ({ name: String(f.name || f.ext).slice(0, 80), extensions: [f.ext] }));
  const r = await dialog.showSaveDialog(win, { title: 'Enregistrer sous', defaultPath: path.join(dossierPropose(dossier), path.basename(String(name || 'document'))), filters: types.length ? types : [{ name: 'Document', extensions: ['docx'] }] });
  if (r.canceled || !r.filePath) return null;
  // V9-19 kiosque : l'enregistrement reste dans les dossiers autorisés par l'établissement
  if (!Config.cheminAutorise(r.filePath, CONF.dossiersAutorises)) {
    await dialog.showMessageBox(win, { type: 'warning', title: 'Dossier non autorisé', message: 'Sur cet ordinateur, enregistrez dans : ' + CONF.dossiersAutorises.join(' ou ') + '.', buttons: ['OK'] });
    return null;
  }
  allowWrite(r.filePath);
  // « Word et PDF » : le PDF du même nom, dans le même dossier, est autorisé avec le document choisi
  if (compagnon === 'pdf') allowWrite(r.filePath.replace(/\.[^.\\/]+$/, '') + '.pdf');
  if (!CONF.kiosque) try { fs.writeFileSync(DERNIER_DOSSIER, path.dirname(r.filePath)); } catch { /* mémorisation facultative */ }
  return r.filePath;
});
// Scan express : PDF enregistré directement dans Documents\Plume, sans fenêtre « Enregistrer sous »
const savedScans = new Set();
nativeIPC.handle('plume:save-scan', (e, { name, data } = {}) => {
  const p = saveScan(path.join(CONF.dossier && path.isAbsolute(CONF.dossier) && fs.existsSync(CONF.dossier) ? CONF.dossier : app.getPath('documents'), 'Plume'), name, data);
  savedScans.add(p); allowWrite(p);
  return p;
});
nativeIPC.handle('plume:show-in-folder', (e, p) => { if (!savedScans.has(p)) return false; shell.showItemInFolder(p); return true; });
nativeIPC.handle('plume:print-pdf', async () => {
  const data = await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, generateDocumentOutline: true });
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
});

/* ---------- Module de conversion (LibreOffice) ---------- */
function findSoffice() {
  const cands = process.platform === 'win32'
    ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:\\Program Files', 'C:\\Program Files (x86)'].filter(Boolean).flatMap(d => [path.join(d, 'LibreOffice', 'program', 'soffice.exe'), path.join(d, 'OpenOffice 4', 'program', 'soffice.exe')])
    : process.platform === 'darwin' ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
      : ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice', '/opt/libreoffice/program/soffice', '/snap/bin/libreoffice', '/var/lib/flatpak/exports/bin/org.libreoffice.LibreOffice'];
  return cands.find(p => { try { return fs.existsSync(p); } catch { return false; } }) || null;
}
nativeIPC.handle('plume:converter-available', () => !!findSoffice());
const CONVERT_TO = new Set(['docx', 'doc', 'odt', 'pdf', 'rtf', 'html', 'txt']);
const CONVERT_LIMIT = 256 * 1024 * 1024;
let conversionActive = false;
nativeIPC.handle('plume:convert', async (e, { data, from, to } = {}) => {
  const soffice = findSoffice();
  if (!soffice || !CONVERT_TO.has(to)) return null;
  if (typeof from !== 'string' || !/^[a-z0-9]{1,12}$/i.test(from) ||
      !(data instanceof ArrayBuffer || ArrayBuffer.isView(data)) ||
      !data.byteLength || data.byteLength > CONVERT_LIMIT) throw new Error('Document de conversion invalide ou trop volumineux');
  if (conversionActive) throw new Error('Une conversion est déjà en cours');
  conversionActive = true;
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-'));
    const output = path.join(dir, 'sortie');
    fs.mkdirSync(output);
    const input = path.join(dir, 'document.' + from.toLowerCase());
    fs.writeFileSync(input, Buffer.from(data instanceof ArrayBuffer ? data : new Uint8Array(data.buffer, data.byteOffset, data.byteLength)), { mode: 0o600 });
    const filter = { docx: 'docx:MS Word 2007 XML', doc: 'doc:MS Word 97' }[to] || to;
    const profile = pathToFileURL(path.join(dir, 'profil')).toString();
    await new Promise((resolve, reject) => execFile(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--nologo', '--convert-to', filter, '--outdir', output, input], { timeout: 180000, maxBuffer: 2 * 1024 * 1024, windowsHide: true }, err => err ? reject(err) : resolve()));
    const out = path.join(output, 'document.' + to);
    if (!fs.existsSync(out)) return null;
    const st = fs.lstatSync(out);
    if (!st.isFile() || st.size > CONVERT_LIMIT) throw new Error('Sortie de conversion invalide ou trop volumineuse');
    const buf = fs.readFileSync(out);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  } catch (err) { console.error('Conversion échouée', err); return null; }
  finally {
    try { if (dir) fs.rmSync(dir, { recursive: true, force: true }); } catch { }
    conversionActive = false;
  }
});
