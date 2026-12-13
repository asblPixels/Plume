/* Plume — écran d'ouverture.
   Une feuille apparaît en fondu, « Plume » s'écrit à la main sous la plume du logo, puis la plume s'écarte.
   Sobre, toute l'année. Une fois par session, ~4 s ; un clic ou une touche le passe ; rien si « réduire les animations ». */
(function () {
  let vu = false;
  try { vu = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch (e) {}
  if (vu || !window.requestAnimationFrame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const release = document.querySelector('meta[name=application-version]')?.content || '';
  const versionLabel = /^\d+\.\d+\.\d+$/.test(release) ? 'Version ' + release : '';
  const css = '@font-face{font-family:"Plume Manuscrite";src:url(vendor/fonts/playwrite-fr-moderne-latin-400-normal.woff2) format("woff2");font-display:block}'
    + '#plumeSplash{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;cursor:pointer;overflow:hidden;'
    + 'background:linear-gradient(160deg,#EEF2F6 0%,#DDE4EC 100%);transition:opacity .6s ease;font-family:system-ui,-apple-system,"Segoe UI Variable Display","Segoe UI",sans-serif}'
    + '#plumeSplash .ps-feuille{position:relative;width:min(560px,88vw);aspect-ratio:1.414/1;background:#fff;border-radius:6px;'
    + 'box-shadow:0 1px 2px rgba(16,32,56,.08),0 18px 48px rgba(16,32,56,.14);display:flex;flex-direction:column;align-items:center;justify-content:center;'
    + 'opacity:0;transform:translateY(10px) scale(.985);transition:opacity .8s ease,transform .8s ease}'
    + '#plumeSplash.ps-on .ps-feuille{opacity:1;transform:none}'
    + '#plumeSplash svg.ps-ecriture{width:78%;height:auto;overflow:visible}'
    + '#plumeSplash .ps-texte{font-family:"Plume Manuscrite",cursive;font-size:150px;fill:#14243C}'
    + '#plumeSplash .ps-plume{position:absolute;left:0;top:0;width:90px;height:96px;pointer-events:none;opacity:0;'
    + 'transform-origin:5% 95%;filter:drop-shadow(0 4px 6px rgba(16,32,56,.18));transition:opacity .4s ease}'
    + '#plumeSplash .ps-bas{margin-top:6px;text-align:center;opacity:0;transform:translateY(6px);transition:opacity .6s ease,transform .6s ease}'
    + '#plumeSplash .ps-bas.ps-on{opacity:1;transform:none}'
    + '#plumeSplash .ps-sous{font-size:15px;color:#4A5A70;letter-spacing:.2px}'
    + '#plumeSplash .ps-version{margin-top:6px;font-size:12px;color:#7D8A9C;letter-spacing:1px;text-transform:uppercase}';

  document.body.insertAdjacentHTML('beforeend', '<div id="plumeSplash" aria-hidden="true"><style>' + css + '</style>'
    + '<div class="ps-feuille">'
    + '<svg class="ps-ecriture" viewBox="0 0 600 200"><defs><clipPath id="psClip"><rect id="psMasque" x="0" y="0" width="0" height="200"/></clipPath></defs>'
    + '<text class="ps-texte" x="300" y="150" text-anchor="middle" clip-path="url(#psClip)">Plume</text></svg>'
    + '<svg class="ps-plume" viewBox="110 100 300 320"><defs><linearGradient id="psPl" x2=".3" y2="1"><stop stop-color="#1E4A7A"/><stop offset="1" stop-color="#0C172D"/></linearGradient></defs>'
    + '<path d="M127 382C147 334 148 280 187 239L181 271C196 231 222 201 254 180L248 215C290 158 346 163 382 119C397 190 363 253 309 273L345 266C322 297 282 312 250 314L276 329C227 330 195 349 161 373L126 403L138 377Z" fill="url(#psPl)"/>'
    + '<path d="M139 377C199 292 279 230 345 176C298 230 210 316 139 377Z" fill="#26C9A8"/></svg>'
    + '<div class="ps-bas"><div class="ps-sous">Écrire, modifier, signer — Word et PDF</div>'
    + '<div class="ps-version" id="psVersion">' + versionLabel + '</div></div></div></div>');
  const el = document.getElementById('plumeSplash'), feuille = el.querySelector('.ps-feuille'), svg = el.querySelector('svg'),
    texte = el.querySelector('.ps-texte'), masque = el.querySelector('#psMasque'), plume = el.querySelector('.ps-plume'), bas = el.querySelector('.ps-bas');
  // version en ligne réelle (version.json)
  fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).then(v => {
    const m = /^\d+\.\d+\.\d+$/.exec(v.web || v.version || ''); if (m) document.getElementById('psVersion').textContent = 'Version ' + m[0];
  }).catch(() => {});

  let fini = false, t0 = 0, box = null;
  const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  requestAnimationFrame(() => el.classList.add('ps-on'));
  // écriture : le masque s'ouvre de gauche à droite, la pointe de la plume suit le trait, puis la plume s'écarte
  function image(now) {
    if (fini) return;
    if (!t0) { t0 = now; box = texte.getBBox(); }
    const t = now - t0, ECRIT = 600, DUREE = 1700, ECART = ECRIT + DUREE;
    const p = ease(Math.min(1, Math.max(0, (t - ECRIT) / DUREE)));
    const x = box.x + box.width * p;
    masque.setAttribute('width', String(x + 4));
    const r = svg.getBoundingClientRect(), f = feuille.getBoundingClientRect(), k = r.width / 600;
    const px = r.left - f.left + x * k, py = r.top - f.top + (box.y + box.height * (0.55 + 0.18 * Math.sin(t / 70))) * k;
    if (t < ECART) {
      plume.style.opacity = t > ECRIT - 200 ? '1' : '0';
      plume.style.transform = `translate(${px - 5}px,${py - 91}px) rotate(${-6 + 4 * Math.sin(t / 90)}deg)`;
    } else {
      const q = ease(Math.min(1, (t - ECART) / 700));
      plume.style.transform = `translate(${px - 5 + 90 * q}px,${py - 91 - 70 * q}px) rotate(${-6 + 24 * q}deg)`;
      plume.style.opacity = String(1 - q);
      if (!bas.classList.contains('ps-on')) bas.classList.add('ps-on');
    }
    if (t > 3700 && el.style.opacity !== '0') el.style.opacity = '0';
    if (t > 4300) return fin();
    requestAnimationFrame(image);
  }
  function fin() {
    if (fini) return; fini = true;
    el.style.opacity = '0'; setTimeout(() => el.remove(), 620);
    removeEventListener('keydown', fin);
  }
  el.addEventListener('click', fin); addEventListener('keydown', fin);
  // l'écriture commence quand la police manuscrite est prête (au plus 600 ms d'attente)
  const pret = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('150px "Plume Manuscrite"'), new Promise(r => setTimeout(r, 600))]) : Promise.resolve();
  pret.then(() => requestAnimationFrame(image));
})();
