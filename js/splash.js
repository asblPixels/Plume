/* Plume — écran d'ouverture.
   Du 1er décembre au 6 janvier : mode fêtes (bonnet sur le logo, neige, confettis aux
   couleurs de Plume) et une guirlande sous la barre de titre. Le reste de l'année : apparition sobre du logo.
   Une fois par session, ~4 s ; un clic ou une touche le passe ; rien si « réduire les animations ». */
(function () {
  const d = new Date(), h = location.hash;
  const NOEL = h === '#noel' || (h !== '#classique' && (d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)));
  if (NOEL) document.documentElement.classList.add('noel');

  let vu = false;
  try { vu = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch (e) {}
  if (vu || !window.requestAnimationFrame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const TEAL = '#26EFC5', BLEU = '#185ABD', OR = '#F5C542', ROUGE = '#E5383B', VERT = '#2BB673';
  const logo = '<svg viewBox="0 0 512 512" class="ps-logo" aria-hidden="true"><rect x="16" y="16" width="480" height="480" rx="112" fill="#0D1013" stroke="rgba(38,239,197,.35)" stroke-width="6"/>'
    + '<g transform="translate(256 256) scale(0.4 -0.4) translate(-328.5 -351.5)"><path fill="' + TEAL + '" d="M72 0V703H349Q416 703 469.5 676.0Q523 649 554.0 599.5Q585 550 585.0 482.0Q585 414 554.0 364.5Q523 315 469.5 288.0Q416 261 349 261H208V0ZM208 592V372H335Q367 372 393.0 385.0Q419 398 434.0 422.5Q449 447 449 482Q449 516 434.0 541.0Q419 566 393.0 579.0Q367 592 335 592Z"/></g></svg>';
  const bonnet = '<svg viewBox="0 0 120 100" class="ps-bonnet" aria-hidden="true"><path d="M12 78 C30 30 70 6 104 22 C92 34 86 52 84 72 Z" fill="' + ROUGE + '"/>'
    + '<path d="M104 22 C112 30 112 44 106 52" stroke="' + ROUGE + '" stroke-width="10" fill="none" stroke-linecap="round"/>'
    + '<circle cx="106" cy="56" r="11" fill="#fff"/><rect x="4" y="70" width="88" height="20" rx="10" fill="#fff"/></svg>';

  const css = '#plumeSplash{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;cursor:pointer;overflow:hidden;'
    + 'background:radial-gradient(60% 60% at 50% 45%,#12233F 0%,#0A0F16 55%,#05070A 100%);transition:opacity .6s ease;font-family:system-ui,-apple-system,"Segoe UI Variable Display","Segoe UI",sans-serif}'
    + '#plumeSplash canvas{position:absolute;inset:0;width:100%;height:100%}'
    + '#plumeSplash .ps-centre{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center}'
    + '#plumeSplash .ps-boite{position:relative;width:132px;height:132px;animation:psPop .9s cubic-bezier(.2,1.6,.4,1) both}'
    + '#plumeSplash .ps-logo{width:100%;height:100%;filter:drop-shadow(0 0 28px rgba(38,239,197,.45)) drop-shadow(0 10px 30px rgba(24,90,189,.5))}'
    + '#plumeSplash .ps-bonnet{position:absolute;width:100px;top:-44px;right:-42px;transform-origin:45% 80%;animation:psBonnet .8s .7s cubic-bezier(.3,1.5,.5,1) both;filter:drop-shadow(0 4px 6px rgba(0,0,0,.45))}'
    + '#plumeSplash .ps-nom{font-size:64px;font-weight:800;letter-spacing:-1px;color:#fff;margin-top:8px;animation:psMonte .7s .35s ease both;'
    + 'background:linear-gradient(90deg,#fff 0%,#fff 40%,' + TEAL + ' 50%,#fff 60%,#fff 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;'
    + 'animation:psMonte .7s .35s ease both,psReflet 2.2s 1.2s ease-in-out both}'
    + '#plumeSplash .ps-badge{font-size:13px;font-weight:800;letter-spacing:3px;color:' + OR + ';padding:9px 18px;border-radius:999px;'
    + 'border:1.5px solid rgba(245,197,66,.7);background:rgba(245,197,66,.08);box-shadow:0 0 24px rgba(245,197,66,.25);animation:psBadge .6s 1.3s cubic-bezier(.2,1.6,.4,1) both}'
    + '#plumeSplash .ps-ruban{position:relative;margin-top:2px;padding:7px 34px;font-size:15px;font-weight:800;letter-spacing:2px;color:#FFF6D6;'
    + 'background:linear-gradient(180deg,#E5383B,#A4161A);border-top:2px solid ' + OR + ';border-bottom:2px solid ' + OR + ';'
    + 'clip-path:polygon(0 0,100% 0,calc(100% - 14px) 50%,100% 100%,0 100%,14px 50%);text-shadow:0 1px 0 rgba(0,0,0,.35);'
    + 'box-shadow:0 6px 18px rgba(164,22,26,.45);animation:psBadge .6s 1s cubic-bezier(.2,1.6,.4,1) both}'
    + '#plumeSplash .ps-sous{font-size:15px;color:rgba(255,255,255,.72);animation:psMonte .6s 1.7s ease both}'
    + '#plumeSplash .ps-sous b{color:' + TEAL + ';font-weight:600}'
    + '@keyframes psPop{from{opacity:0;transform:scale(.4) rotate(-8deg)}to{opacity:1;transform:none}}'
    + '@keyframes psBonnet{from{opacity:0;transform:translate(30px,-70px) rotate(40deg)}to{opacity:1;transform:rotate(42deg)}}'
    + '@keyframes psMonte{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}'
    + '@keyframes psReflet{from{background-position:100% 0}to{background-position:-50% 0}}'
    + '@keyframes psBadge{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}';

  document.body.insertAdjacentHTML('beforeend', '<div id="plumeSplash" aria-hidden="true"><style>' + css + '</style><canvas></canvas>'
    + '<div class="ps-centre"><div class="ps-boite">' + logo + (NOEL ? bonnet : '') + '</div>'
    + '<div class="ps-nom">Plume</div>'
    + '<div class="ps-ruban" id="psVersion">V 2.0</div>'
    + '<div class="ps-sous">' + (NOEL ? 'Joyeuses fêtes · ' : '') + '<b>Écrire, modifier, signer</b> — Word et PDF, gratuitement</div></div></div>');
  const el = document.getElementById('plumeSplash'), cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  // Version réelle lue dans version.json (V majeure.mineure)
  fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).then(v => {
    const m = /^(\d+)\.(\d+)/.exec(v.version || ''); const r = document.getElementById('psVersion');
    if (m && r) r.textContent = 'V ' + m[1] + '.' + m[2];
  }).catch(() => {});

  // Neige continue + confettis aux couleurs de Plume qui jaillissent avec le badge
  const rnd = (a, b) => a + Math.random() * (b - a);
  const COUL = NOEL ? [TEAL, BLEU, OR, ROUGE, VERT, '#fff'] : [TEAL, BLEU, '#fff'];
  let W, H, t0 = 0, fini = false, flocons = [], confettis = [];
  function taille() { const r = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0); }
  taille();
  for (let i = 0; i < (NOEL ? 150 : 50); i++) flocons.push({ x: Math.random(), y: Math.random(), r: rnd(0.7, 2.4), v: rnd(0.02, 0.06), p: rnd(0, 6) });
  function explosion() {
    for (let i = 0; i < (NOEL ? 160 : 60); i++) {
      const a = rnd(-Math.PI, 0), v = rnd(4, 11);
      confettis.push({ x: W / 2, y: H / 2 + 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, c: COUL[(Math.random() * COUL.length) | 0],
        w: rnd(5, 10), h: rnd(3, 6), rot: rnd(0, 6), vr: rnd(-0.3, 0.3) });
    }
  }
  let boum = false;
  function image(now) {
    if (fini) return;
    if (!t0) t0 = now;
    const t = now - t0;
    if (!boum && t > 1000) { boum = true; explosion(); }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const f of flocons) {
      const y = ((f.y + t * f.v / 1000) % 1.05 + 1.05) % 1.05 - 0.02;
      ctx.globalAlpha = 0.25 + f.r / 5; ctx.beginPath();
      ctx.arc((f.x + Math.sin(t / 1000 + f.p) * 0.012) * W, y * H, f.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const c of confettis) {
      c.vy += 0.18; c.vx *= 0.99; c.x += c.vx; c.y += c.vy; c.rot += c.vr;
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.c; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore();
    }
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
