/* Plume — écran d'ouverture.
   Sur fond de marque, une feuille apparaît en fondu ; la plume écrit « Plume » à l'encre (bord adouci, pointe sur la ligne),
   termine d'un trait sous le mot, puis se relève et s'écarte. Promesse de marque ensuite.
   Une fois par session, ~4,5 s ; un clic ou une touche le passe ; rien si « réduire les animations ». */
(function () {
  let vu = false;
  try { vu = sessionStorage.getItem('plume-splash') === '1'; sessionStorage.setItem('plume-splash', '1'); } catch (e) {}
  if (vu || !window.requestAnimationFrame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const release = document.querySelector('meta[name=application-version]')?.content || '';
  const NAVY = '#0F1E36', TEAL = '#1FC7A5';
  const css = '@font-face{font-family:"Plume Manuscrite";src:url(vendor/fonts/playwrite-fr-moderne-latin-400-normal.woff2) format("woff2");font-display:block}'
    + '#plumeSplash{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;cursor:pointer;overflow:hidden;'
    + 'background:radial-gradient(120% 90% at 50% 40%,#1B3C66 0%,#0F2140 48%,#081224 100%);transition:opacity .6s ease;'
    + 'font-family:system-ui,-apple-system,"Segoe UI Variable Display","Segoe UI",sans-serif}'
    + '#plumeSplash .ps-feuille{position:relative;overflow:hidden;width:min(600px,90vw);padding:44px 40px 34px;box-sizing:border-box;background:#FDFDFC;border-radius:10px;'
    + 'box-shadow:0 2px 4px rgba(0,0,0,.18),0 30px 80px rgba(0,0,0,.45);display:flex;flex-direction:column;align-items:center;'
    + 'opacity:0;transform:translateY(14px);transition:opacity .9s ease,transform .9s cubic-bezier(.2,.7,.2,1)}'
    + '#plumeSplash.ps-on .ps-feuille{opacity:1;transform:none}'
    + '#plumeSplash svg.ps-ecriture{display:block;width:100%;height:auto;overflow:visible}'
    + '#plumeSplash .ps-texte{font-family:"Plume Manuscrite",cursive;font-size:132px;fill:' + NAVY + '}'
    + '#plumeSplash .ps-trait{fill:none;stroke:' + TEAL + ';stroke-width:5;stroke-linecap:round}'
    + '#plumeSplash .ps-plume{position:absolute;left:0;top:0;width:84px;height:90px;pointer-events:none;opacity:0;'
    + 'transform-origin:5% 95%;filter:drop-shadow(0 5px 6px rgba(15,30,54,.22));will-change:transform,opacity}'
    + '#plumeSplash .ps-bas{margin-top:14px;text-align:center;opacity:0;transform:translateY(8px);transition:opacity .7s ease,transform .7s ease}'
    + '#plumeSplash .ps-bas.ps-on{opacity:1;transform:none}'
    + '#plumeSplash .ps-promesse{font-size:21px;font-weight:650;color:' + NAVY + ';letter-spacing:-.2px}'
    + '#plumeSplash .ps-sous{margin-top:6px;font-size:14px;color:#55657A}'
    + '#plumeSplash .ps-sous b{color:#0E8F76;font-weight:600}'
    + '#plumeSplash .ps-pied{position:absolute;bottom:22px;left:0;right:0;text-align:center;font-size:12px;letter-spacing:1.2px;'
    + 'text-transform:uppercase;color:rgba(219,232,245,.6);opacity:0;transition:opacity .8s ease .3s}'
    + '#plumeSplash.ps-on .ps-pied{opacity:1}';

  document.body.insertAdjacentHTML('beforeend', '<div id="plumeSplash" aria-hidden="true"><style>' + css + '</style>'
    + '<div class="ps-feuille">'
    + '<svg class="ps-ecriture" viewBox="0 0 600 200"><defs>'
    + '<linearGradient id="psEncre" gradientUnits="userSpaceOnUse" x1="0" x2="40" y1="0" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>'
    + '<mask id="psMasque" maskUnits="userSpaceOnUse" x="-50" y="-50" width="700" height="320"><rect x="-50" y="-50" width="700" height="320" fill="url(#psEncre)"/></mask></defs>'
    + '<text class="ps-texte" x="300" y="150" text-anchor="middle" mask="url(#psMasque)">Plume</text>'
    + '<path class="ps-trait" d="M0 0"/></svg>'
    + '<svg class="ps-plume" viewBox="110 100 300 320"><defs><linearGradient id="psPl" x2=".3" y2="1"><stop stop-color="#24507F"/><stop offset="1" stop-color="#0C172D"/></linearGradient></defs>'
    + '<path d="M127 382C147 334 148 280 187 239L181 271C196 231 222 201 254 180L248 215C290 158 346 163 382 119C397 190 363 253 309 273L345 266C322 297 282 312 250 314L276 329C227 330 195 349 161 373L126 403L138 377Z" fill="url(#psPl)"/>'
    + '<path d="M139 377C199 292 279 230 345 176C298 230 210 316 139 377Z" fill="' + TEAL + '"/></svg>'
    + '<div class="ps-bas"><div class="ps-promesse">Vos documents, simplement.</div>'
    + '<div class="ps-sous"><b>Word, PDF et scanner</b> · gratuit, sans compte, vos fichiers restent chez vous</div></div></div>'
    + '<div class="ps-pied" id="psVersion">Pixel’s ASBL' + (/^\d+\.\d+\.\d+$/.test(release) ? ' · Version ' + release : '') + '</div></div>');
  const el = document.getElementById('plumeSplash'), feuille = el.querySelector('.ps-feuille'), svg = el.querySelector('.ps-ecriture'),
    texte = el.querySelector('.ps-texte'), encre = el.querySelector('#psEncre'), trait = el.querySelector('.ps-trait'),
    plume = el.querySelector('.ps-plume'), bas = el.querySelector('.ps-bas');
  fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).then(v => {
    const m = /^\d+\.\d+\.\d+$/.exec(v.web || v.version || ''); if (m) document.getElementById('psVersion').textContent = 'Pixel’s ASBL · Version ' + m[0];
  }).catch(() => {});

  let fini = false, t0 = 0, box = null, long = 0;
  const lisse = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const borne = x => Math.min(1, Math.max(0, x));
  requestAnimationFrame(() => el.classList.add('ps-on'));
  // positionne la pointe de la plume (coin bas-gauche du dessin) sur un point du SVG d'écriture
  function pointe(x, y, angle, op, dx = 0, dy = 0) {
    const r = svg.getBoundingClientRect(), f = feuille.getBoundingClientRect(), k = r.width / 600;
    plume.style.transform = `translate(${r.left - f.left + x * k - 4 + dx}px,${r.top - f.top + y * k - 86 + dy}px) rotate(${angle}deg)`;
    plume.style.opacity = String(op);
  }
  function image(now) {
    if (fini) return;
    if (!t0) {
      t0 = now; box = texte.getBBox();
            // geste final : depuis la fin du « e », un trait revient sous le mot (ligne de base = 150)
      const g = box.x + 8, d = box.x + box.width - 6;
      trait.setAttribute('d', `M${d} 150 C ${d + 26} 164, ${d - 40} 178, ${(g + d) / 2} 176 S ${g + 20} 172, ${g} 180`);
      long = trait.getTotalLength(); trait.style.strokeDasharray = long; trait.style.strokeDashoffset = long;
    }
    const t = now - t0, DEBUT = 700, ECRIT = 1600, TRAIT = 520, FIN_TRAIT = DEBUT + ECRIT + TRAIT;
    // 1. écriture : l'encre s'étale derrière la pointe (bord adouci), la pointe reste sur la ligne d'écriture
    const p = lisse(borne((t - DEBUT) / ECRIT));
    const x = box.x - 6 + (box.width + 2) * p;
    encre.setAttribute('x1', String(x - 6)); encre.setAttribute('x2', String(x + 4));
    const yEcrit = 150 - 34 + Math.sin(t / 55) * 26;
    if (t < DEBUT + ECRIT) pointe(x, yEcrit, -4 + 5 * Math.sin(t / 80), borne((t - DEBUT + 250) / 250));
    // 2. geste final sous le mot, d'un seul trait
    else if (t < FIN_TRAIT) {
      const q = lisse(borne((t - DEBUT - ECRIT) / TRAIT)), pt = trait.getPointAtLength(long * q);
      trait.style.strokeDashoffset = String(long * (1 - q));
      pointe(pt.x, pt.y, -4, 1);
    } else {
      // 3. la plume se relève et s'écarte en douceur, la promesse apparaît
      trait.style.strokeDashoffset = '0';
      const q = lisse(borne((t - FIN_TRAIT) / 650)), pt = trait.getPointAtLength(long);
      pointe(pt.x, pt.y, -4 - 26 * q, 1 - q, -70 * q, 24 * q);
      bas.classList.add('ps-on');
    }
    if (t > 4100 && el.style.opacity !== '0') el.style.opacity = '0';
    if (t > 4700) return fin();
    requestAnimationFrame(image);
  }
  function fin() {
    if (fini) return; fini = true;
    el.style.opacity = '0'; setTimeout(() => el.remove(), 620);
    removeEventListener('keydown', fin);
  }
  el.addEventListener('click', fin); addEventListener('keydown', fin);
  // l'écriture commence quand la police manuscrite est prête (au plus 600 ms d'attente)
  const pret = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('132px "Plume Manuscrite"'), new Promise(r => setTimeout(r, 600))]) : Promise.resolve();
  pret.then(() => requestAnimationFrame(image));
})();
