/* Plume — écran d'ouverture : un tracé glisse sur la neige et devient l'écriture « Plume » à l'encre dorée.
   Du 1er décembre au 6 janvier : neige, lueur de cheminée et « Joyeuses fêtes ».
   Une fois par session, ~4 s ; un clic ou une touche le passe ; rien si « réduire les animations ». */
(function () {
  let vu = false;
  try { vu = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch (e) {}
  if (vu || !window.requestAnimationFrame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const d = new Date(), h = location.hash;
  const NOEL = h === '#noel' || (h !== '#classique' && (d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)));

  document.body.insertAdjacentHTML('beforeend', '<canvas id="plumeSplash" aria-hidden="true" style="position:fixed;inset:0;'
    + 'width:100vw;height:100vh;z-index:99999;cursor:pointer;transition:opacity .6s ease"></canvas>');
  const cv = document.getElementById('plumeSplash'), ctx = cv.getContext('2d');
  if (!ctx) return cv.remove();

  const DUREE = 4300, FONDU = 3700, TRACE = 1300, ECRIT = 1500;   // tracé, puis écriture
  const SCRIPT = "'Segoe Script','Brush Script MT','Lucida Handwriting','Apple Chancery',cursive";
  const SANS = "-apple-system,'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif";
  const ease = x => 1 - Math.pow(1 - x, 3);
  const rnd = (a, b) => a + Math.random() * (b - a);
  let W, H, F, t0 = 0, fini = false;
  const neige = [];
  for (let i = 0; i < (NOEL ? 160 : 60); i++) neige.push({ x: Math.random(), y: Math.random(), r: rnd(0.6, 2.4), v: rnd(0.02, 0.07), p: rnd(0, 6) });

  function taille() {
    const r = devicePixelRatio || 1;
    W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0);
    F = Math.max(48, Math.min(132, W / 8));                          // taille du mot « Plume »
  }
  taille();

  // Le tracé : une courbe douce sur la neige, du bas gauche jusqu'au début du mot
  const pt = (k, x1) => {
    const x0 = W * 0.08, y0 = H * 0.78, cx = W * 0.25, cy = H * 0.86, x2 = x1, y2 = H * 0.5 + F * 0.15;
    const u = 1 - k;
    return [u * u * x0 + 2 * u * k * cx + k * k * x2, u * u * y0 + 2 * u * k * cy + k * k * y2];
  };

  function plume(x, y, s) {                                          // la plume d'écriture qui suit le tracé
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.9); ctx.scale(s, s);
    ctx.fillStyle = '#F6F1E7'; ctx.strokeStyle = 'rgba(160,140,110,.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(10, -30, 22, -70, 18, -110);
    ctx.bezierCurveTo(4, -80, -10, -40, 0, 0); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1, -6); ctx.quadraticCurveTo(10, -55, 17, -105); ctx.stroke();
    ctx.restore();
  }

  function image(now) {
    if (fini) return;
    if (!t0) t0 = now;
    const t = now - t0;
    // Fond : nuit d'hiver vers une lueur chaude (cheminée à Noël)
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, NOEL ? '#0B1A2B' : '#101820'); g.addColorStop(1, NOEL ? '#2B160D' : '#1A1F2A');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (NOEL) {
      const l = ctx.createRadialGradient(W * 0.88, H * 0.85, 0, W * 0.88, H * 0.85, Math.max(W, H) * 0.6);
      l.addColorStop(0, 'rgba(255,150,60,' + (0.32 + 0.05 * Math.sin(t / 160)) + ')'); l.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = l; ctx.fillRect(0, 0, W, H);
    }
    // Neige qui tombe et tapis de neige
    ctx.fillStyle = '#fff';
    for (const f of neige) {
      const y = ((f.y + t * f.v / 1000) % 1.05 + 1.05) % 1.05 - 0.02;
      ctx.globalAlpha = 0.3 + f.r / 5; ctx.beginPath();
      ctx.arc((f.x + Math.sin(t / 1000 + f.p) * 0.01) * W, y * H, f.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const sol = ctx.createLinearGradient(0, H * 0.72, 0, H);
    sol.addColorStop(0, 'rgba(235,242,250,.95)'); sol.addColorStop(1, 'rgba(205,220,236,.95)');
    ctx.fillStyle = sol; ctx.beginPath(); ctx.moveTo(0, H * 0.76);
    ctx.bezierCurveTo(W * 0.2, H * 0.7, W * 0.45, H * 0.82, W * 0.7, H * 0.78); ctx.bezierCurveTo(W * 0.85, H * 0.76, W, H * 0.8, W, H * 0.8);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    // Mesure du mot, centré
    ctx.font = 'normal ' + Math.round(F) + 'px ' + SCRIPT;
    const mw = ctx.measureText('Plume').width, x1 = (W - mw) / 2, yb = H * 0.5 + F * 0.3;
    // 1. Le tracé dans la neige
    const kt = ease(Math.min(1, t / TRACE));
    ctx.strokeStyle = NOEL ? 'rgba(212,175,95,.9)' : 'rgba(130,160,190,.9)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 60 * kt; i++) { const [x, y] = pt(i / 60, x1); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    // 2. L'écriture du mot, révélée de gauche à droite comme à la plume
    const ke = Math.min(1, Math.max(0, (t - TRACE + 150) / ECRIT));
    let xp, yp;
    if (ke > 0) {
      const dore = ctx.createLinearGradient(x1, yb - F, x1 + mw, yb);
      dore.addColorStop(0, '#F7E3A3'); dore.addColorStop(0.5, '#E2B755'); dore.addColorStop(1, '#F7E3A3');
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x1 + mw * ke + 2, H); ctx.clip();
      ctx.shadowColor = 'rgba(226,183,85,.45)'; ctx.shadowBlur = F * 0.25;
      ctx.fillStyle = dore; ctx.textBaseline = 'alphabetic'; ctx.fillText('Plume', x1, yb);
      ctx.restore();
      xp = x1 + mw * ke; yp = yb - F * (0.25 + 0.25 * Math.sin(ke * Math.PI * 5));
    } else { [xp, yp] = pt(kt, x1); }
    if (t < TRACE + ECRIT + 300) plume(xp, yp, F / 110);
    // 3. Sous-titres
    const ks = Math.min(1, Math.max(0, (t - TRACE - ECRIT + 200) / 600));
    if (ks > 0) {
      ctx.globalAlpha = ks; ctx.textAlign = 'center';
      ctx.font = '500 ' + Math.round(F * 0.2) + 'px ' + SANS; ctx.fillStyle = NOEL ? '#F2C66D' : '#BFD3E6';
      ctx.fillText(NOEL ? 'Joyeuses fêtes · Pixel\'s ASBL' : 'Pixel\'s ASBL', W / 2, yb + F * 0.55 + (1 - ks) * 10);
      ctx.font = '400 ' + Math.round(F * 0.16) + 'px ' + SANS; ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.fillText('Écrire, modifier, signer — Word et PDF, gratuitement', W / 2, yb + F * 0.85 + (1 - ks) * 10);
      ctx.textAlign = 'start'; ctx.globalAlpha = 1;
    }
    if (t >= FONDU && cv.style.opacity !== '0') cv.style.opacity = '0';
    if (t >= DUREE) return fin();
    requestAnimationFrame(image);
  }
  function fin() {
    if (fini) return; fini = true;
    cv.style.opacity = '0'; setTimeout(() => cv.remove(), 620);
    removeEventListener('keydown', fin); removeEventListener('resize', taille);
  }
  cv.addEventListener('click', fin); addEventListener('keydown', fin); addEventListener('resize', taille);
  requestAnimationFrame(image);
})();
