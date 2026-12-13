/* Plume — écran d'ouverture.
   La plume, le nom et la version, sans décor : apparition et disparition douces.
   Une fois par session, ~4 s ; un clic ou une touche le passe ; rien si « réduire les animations ». */
(function () {
  let vu = false;
  try { vu = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch (e) {}
  if (vu || !window.requestAnimationFrame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const release = document.querySelector('meta[name=application-version]')?.content || '';
  const versionLabel = /^\d+\.\d+\.\d+$/.test(release) ? 'V ' + release : 'Chargement…';
  const TEAL = '#26EFC5';
  const logo = '<img src="icons/favicon.svg" class="ps-logo" alt="" aria-hidden="true">';
  const css = '#plumeSplash{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;cursor:pointer;overflow:hidden;'
    + 'background:radial-gradient(60% 60% at 50% 45%,#12233F 0%,#0A0F16 55%,#05070A 100%);transition:opacity .6s ease;font-family:system-ui,-apple-system,"Segoe UI Variable Display","Segoe UI",sans-serif}'
        + '#plumeSplash .ps-centre{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center}'
    + '#plumeSplash .ps-boite{position:relative;width:132px;height:132px;animation:psPop .9s ease both}'
    + '#plumeSplash .ps-logo{width:100%;height:100%;filter:drop-shadow(0 0 28px rgba(38,239,197,.45)) drop-shadow(0 10px 30px rgba(24,90,189,.5))}'
    + '#plumeSplash .ps-nom{font-size:64px;font-weight:800;letter-spacing:-1px;color:#fff;margin-top:8px;animation:psMonte .7s .35s ease both;'
    + 'background:linear-gradient(90deg,#fff 0%,#fff 40%,' + TEAL + ' 50%,#fff 60%,#fff 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;'
    + 'animation:psMonte .7s .35s ease both,psReflet 2.2s 1.2s ease-in-out both}'
    + '#plumeSplash .ps-ruban{margin-top:2px;padding:8px 20px;font-size:16px;font-weight:600;letter-spacing:1.5px;color:#DBF5F1;'
    + 'border:1px solid rgba(173,224,234,.25);border-radius:999px;background:rgba(255,255,255,.06);animation:psMonte .7s .7s ease both}'
    + '#plumeSplash .ps-sous{font-size:15px;color:rgba(255,255,255,.72);animation:psMonte .6s 1.7s ease both}'
    + '#plumeSplash .ps-sous b{color:' + TEAL + ';font-weight:600}'
    + '@keyframes psPop{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}'
    + '@keyframes psMonte{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}'
    + '@keyframes psReflet{from{background-position:100% 0}to{background-position:-50% 0}}'
    + '';

  document.body.insertAdjacentHTML('beforeend', '<div id="plumeSplash" aria-hidden="true"><style>' + css + '</style>'
    + '<div class="ps-centre"><div class="ps-boite">' + logo + '</div>'
    + '<div class="ps-nom">Plume</div>'
    + '<div class="ps-ruban" id="psVersion">' + versionLabel + '</div>'
    + '<div class="ps-sous">' + '<b>Écrire, modifier, signer</b> — Word et PDF, gratuitement</div></div></div>');
  const el = document.getElementById('plumeSplash');
  // Version réelle lue dans version.json (V majeure.mineure)
  fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).then(v => {
    const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.web || v.version || ''); const r = document.getElementById('psVersion');
    if (m && r) r.textContent = 'V ' + m[1] + '.' + m[2] + '.' + m[3];
  }).catch(() => {});

  let fini = false;
  const minuteur = [setTimeout(() => { el.style.opacity = '0'; }, 3600), setTimeout(() => fin(), 4200)];
  function fin() {
    if (fini) return; fini = true; minuteur.forEach(clearTimeout);
    el.style.opacity = '0'; setTimeout(() => el.remove(), 620);
    removeEventListener('keydown', fin);
  }
  el.addEventListener('click', fin); addEventListener('keydown', fin);
})();
