'use strict';
// Notifications de mises à jour natives Windows. Aucun téléchargement ni exécution silencieuse.
const REPO = 'asblPixels/Plume';
const API = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const parseVersion = s => /^\d+\.\d+\.\d+$/.test(s) ? s.split('.').map(Number) : null;
function selectWindowsRelease(release, installed) {
  if (!release || release.draft !== false || release.prerelease !== false) return null;
  const tag = String(release.tag_name || '');
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) return null;
  const version = tag.slice(1), a = parseVersion(version), b = parseVersion(installed);
  if (!a || !b) return null;
  const first = a.findIndex((v,i) => v !== b[i]);
  if (first < 0 || a[first] < b[first]) return null;
  const name = 'Plume-Setup-' + version + '-x64.exe';
  const base = 'https://github.com/' + REPO + '/releases/download/' + tag + '/';
  if (!Array.isArray(release.assets) || !release.assets.some(x => x && x.name === name && x.size > 0 &&
      typeof x.browser_download_url === 'string' && x.browser_download_url.toLowerCase() === (base + name).toLowerCase())) return null;
  return { version, url: 'https://github.com/' + REPO + '/releases/tag/' + tag };
}
async function checkWindowsRelease({app, net, dialog, shell, getWindow}) {
  if (process.platform !== 'win32' || process.arch !== 'x64' || !app.isPackaged) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let release;
  try {
    const res = await net.fetch(API, {signal: controller.signal, cache: 'no-store', headers: {Accept:'application/vnd.github+json'}});
    if (!res.ok) return;
    release = selectWindowsRelease(await res.json(), app.getVersion());
  } catch (e) {
    console.warn('Vérification de la version Windows impossible :', e.message);
    return;
  } finally { clearTimeout(timer); }
  if (!release) return false;
  const win = getWindow();
  if (!win || win.isDestroyed()) return false;
  const result = await dialog.showMessageBox(win, {
    type: 'info', title: 'Mise à jour de Plume',
    message: 'Plume ' + release.version + ' est disponible.',
    detail: 'Une nouvelle version Windows complète est disponible. Vous pouvez télécharger son installateur officiel, enregistrer vos documents puis fermer Plume avant de l’installer. Vos documents ne seront pas fermés automatiquement.',
    buttons: ['Télécharger la mise à jour', 'Plus tard'], defaultId: 0, cancelId: 1, noLink: true
  });
  if (result.response === 0) await shell.openExternal(release.url);
  return true;
}
module.exports = { selectWindowsRelease, checkWindowsRelease };
