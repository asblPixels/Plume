/* Logo de démarrage : uniquement pendant l’initialisation, sans média ni attente. */
(function () {
  'use strict';
  let seen = false;
  try { seen = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch {}
  if (seen || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const root = document.createElement('div');
  root.id = 'plumeSplash';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-label', 'Démarrage de Plume');
  root.innerHTML = '<style>' +
    '#plumeSplash{position:fixed;inset:0;z-index:99999;background:#0D1013;display:grid;place-content:center;justify-items:center;gap:12px;color:#E8ECF0;font:500 14px system-ui,sans-serif;pointer-events:none}' +
    '#plumeSplash img{width:96px;height:96px}' +
    '</style><img src="icons/favicon.svg" alt="Plume" width="96" height="96"><span id="psVersion"></span>';
  const version = document.querySelector('meta[name=application-version]')?.content || '';
  root.querySelector('#psVersion').textContent = /^\d+\.\d+\.\d+$/.test(version) ? version : '';
  document.body.append(root);
})();
