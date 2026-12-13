/* Présentation locale de Plume : vidéo au démarrage, sans bloquer l’application. */
(function () {
  'use strict';
  let seen = false;
  try { seen = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch {}
  if (seen || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const previous = document.activeElement, timers = new Set();
  let finished = false, fallback = false, loading;
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const root = document.createElement('div'); root.id = 'plumeSplash'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Présentation de Plume');
  root.innerHTML = '<style>' +
    '#plumeSplash{position:fixed;inset:0;z-index:99999;background:#07101c;display:grid;place-items:center;opacity:1;transition:opacity .4s ease;font-family:system-ui,sans-serif;color:white}' +
    '#plumeSplash video{width:100%;height:100%;object-fit:contain;position:absolute;inset:0;opacity:0;transition:opacity .3s ease}' +
    '#plumeSplash .ps-fallback{display:grid;justify-items:center;gap:14px;text-align:center;padding:24px}' +
    '#plumeSplash .ps-fallback img{width:112px;height:112px}#plumeSplash .ps-fallback strong{font-size:clamp(36px,7vw,64px)}' +
    '#plumeSplash .ps-actions{position:absolute;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;gap:10px}' +
    '#plumeSplash button{min-height:44px;padding:10px 18px;border:1px solid #9db8d3;border-radius:10px;background:#102338;color:white;font:inherit;cursor:pointer}' +
    '#plumeSplash button:focus-visible{outline:3px solid #39dfc2;outline-offset:3px}#plumeSplash [hidden]{display:none!important}' +
    '</style><div class="ps-fallback"><img src="icons/favicon.svg" alt=""><strong>Plume</strong><span id="psVersion"></span></div>' +
    '<video muted playsinline preload="auto" aria-hidden="true"></video><div class="ps-actions"><button type="button" class="ps-sound" hidden aria-pressed="false">Activer le son</button><button type="button" class="ps-skip">Passer la présentation</button></div>';
  document.body.append(root);
  const video = root.querySelector('video'), cover = root.querySelector('.ps-fallback'), sound = root.querySelector('.ps-sound'), skip = root.querySelector('.ps-skip');
  const version = document.querySelector('meta[name=application-version]')?.content || '';
  root.querySelector('#psVersion').textContent = /^\d+\.\d+\.\d+$/.test(version) ? 'V ' + version : '';
  video.muted = true; video.defaultMuted = true; video.playsInline = true; video.setAttribute('webkit-playsinline', '');

  function finish() {
    if (finished) return;
    finished = true; timers.forEach(clearTimeout); timers.clear();
    document.removeEventListener('keydown', keys, true); document.removeEventListener('focusin', keepFocus, true);
    video.pause(); video.removeAttribute('src'); video.load(); root.style.opacity = '0'; root.style.pointerEvents = 'none'; root.setAttribute('aria-hidden', 'true');
    setTimeout(() => root.remove(), 420);
    const modal = [...document.querySelectorAll('.dlg-back .dlg, dialog[open]')].at(-1);
    const target = modal?.querySelector('button.primary,button,input,select,textarea') || (previous?.isConnected && previous !== document.body ? previous : document.getElementById('editor')); target?.focus();
  }
  function staticFallback() {
    if (finished || fallback) return;
    fallback = true; clearTimeout(loading); video.pause(); video.hidden = true; sound.hidden = true; cover.hidden = false;
    later(finish, 1800);
  }
  function keys(e) {
    if (finished) return;
    if (e.key === 'Escape' || ((e.key === 'Enter' || e.key === ' ') && e.target.tagName !== 'BUTTON')) { e.preventDefault(); e.stopPropagation(); finish(); }
    else if (e.key === 'Tab') {
      const controls = [...root.querySelectorAll('button')].filter(b => !b.hidden), first = controls[0], last = controls.at(-1);
      if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  }
  function keepFocus(e) { if (!finished && !root.contains(e.target)) skip.focus(); }
  skip.onclick = finish;
  sound.onclick = () => { video.muted = !video.muted; sound.textContent = video.muted ? 'Activer le son' : 'Couper le son'; sound.setAttribute('aria-pressed', String(!video.muted)); };
  root.addEventListener('click', e => { if (e.target === root || e.target === video) finish(); });
  document.addEventListener('keydown', keys, true); document.addEventListener('focusin', keepFocus, true);
  video.addEventListener('playing', () => { if (finished || fallback) return; clearTimeout(loading); cover.hidden = true; video.style.opacity = '1'; sound.hidden = false; });
  video.addEventListener('ended', finish); video.addEventListener('error', staticFallback);
  loading = later(staticFallback, 5000); later(finish, 15000);
  skip.focus(); video.src = 'Plume_Introduction_FX.mp4';
  try { const playing = video.play(); if (playing?.catch) playing.catch(staticFallback); } catch { staticFallback(); }
})();
