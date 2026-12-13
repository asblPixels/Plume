/* Plume — écran d'ouverture.
   Du 1er décembre au 6 janvier : quelques flocons discrets, sans accessoire sur le logo.
   Apparition et disparition douces, identité visuelle préservée.
   Une fois par session, ~4 s ; un clic ou une touche le passe ; rien si « réduire les animations ». */
(function () {
  const d = new Date(), h = location.hash;
  const NOEL = h === '#noel' || (h !== '#classique' && (d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)));
  if (NOEL) document.documentElement.classList.add('noel');

  let vu = false;
  try { vu = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch (e) {}
  if (vu || !window.requestAnimationFrame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const release = document.querySelector('meta[name=application-version]')?.content || '';
  const versionLabel = /^\d+\.\d+\.\d+$/.test(release) ? 'V ' + release : 'Chargement…';
  const TEAL = '#26EFC5';
  const logo = '<img src="icons/favicon.svg" class="ps-logo" alt="" aria-hidden="true">';
  const css = '#plumeSplash{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;cursor:pointer;overflow:hidden;'
    + 'background:radial-gradient(60% 60% at 50% 45%,#12233F 0%,#0A0F16 55%,#05070A 100%);transition:opacity .6s ease;font-family:system-ui,-apple-system,"Segoe UI Variable Display","Segoe UI",sans-serif}'
    + '#plumeSplash canvas{position:absolute;inset:0;width:100%;height:100%}'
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

  document.body.insertAdjacentHTML('beforeend', '<div id="plumeSplash" aria-hidden="true"><style>' + css + '</style><canvas></canvas>'
    + '<div class="ps-centre"><div class="ps-boite">' + logo + '</div>'
    + '<div class="ps-nom">Plume</div>'
    + '<div class="ps-ruban" id="psVersion">' + versionLabel + '</div>'
    + '<div class="ps-sous">' + (NOEL ? 'Joyeuses fêtes · ' : '') + '<b>Écrire, modifier, signer</b> — Word et PDF, gratuitement</div></div></div>');
  const el = document.getElementById('plumeSplash'), cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  // Version réelle lue dans version.json (V majeure.mineure)
  fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).then(v => {
    const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.web || v.version || ''); const r = document.getElementById('psVersion');
    if (m && r) r.textContent = 'V ' + m[1] + '.' + m[2] + '.' + m[3];
  }).catch(() => {});

  // Particules légères ; aucun décor ne recouvre le logo.
  const rnd = (a, b) => a + Math.random() * (b - a);
  let W, H, t0 = 0, fini = false, flocons = [];
  function taille() { const r = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0); }
  taille();
  for (let i = 0; i < (NOEL ? 32 : 12); i++) flocons.push({ x: Math.random(), y: Math.random(), r: rnd(0.7, 2.4), v: rnd(0.02, 0.06), p: rnd(0, 6) });
  function image(now) {
    if (fini) return;
    if (!t0) t0 = now;
    const t = now - t0;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const f of flocons) {
      const y = ((f.y + t * f.v / 1000) % 1.05 + 1.05) % 1.05 - 0.02;
      ctx.globalAlpha = 0.25 + f.r / 5; ctx.beginPath();
      ctx.arc((f.x + Math.sin(t / 1000 + f.p) * 0.012) * W, y * H, f.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (t > 3600 && el.style.opacity !== '0') el.style.opacity = '0';
    if (t > 4200) return fin();
    requestAnimationFrame(image);
  }
  function fin() {
    if (fini) return; fini = true;
    el.style.opacity = '0'; setTimeout(() => el.remove(), 620);
    removeEventListener('keydown', fin); removeEventListener('resize', taille);
  }
  el.addEventListener('click', fin); addEventListener('keydown', fin); addEventListener('resize', taille);
  requestAnimationFrame(image);
})();
