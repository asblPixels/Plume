/* =====================================================================
   Plume — Ressources mesurées (V8-25)
   Limites de taille appliquées AVANT de lire ou décoder un fichier, pour
   qu'un ordinateur modeste (4 Go de mémoire) ne se bloque jamais :
   - fichier à ouvrir : refusé au-delà de LIMITES.fichierMo, message clair ;
   - image : dimensions lues dans l'en-tête (sans décoder), refus au-delà de
     LIMITES.imageMpx, réduction à LIMITES.imageCote pixels au-delà.
   Corpus et mesures : tests/fixtures/generer_gros.py, tests/ressources.py.
   ===================================================================== */
const Ressources = (() => {
  'use strict';
  const LIMITES = {
    fichierMo: 400,     // au-delà : ouverture refusée (plusieurs copies en mémoire pendant le traitement)
    imageMpx: 100,      // au-delà : image refusée (le décodage seul prendrait plus de 400 Mo)
    imageCote: 4000     // au-delà : image réduite à 4000 pixels de côté (≈ 340 ppp sur une page A4)
  };
  const mo = n => (n / 1048576 >= 10 ? Math.round(n / 1048576) : (n / 1048576).toFixed(1).replace('.', ',')) + ' Mo';
  const erreur = (msg) => Object.assign(new Error(msg.replace(/<[^>]+>/g, '')), { userMessage: msg });

  /** Refuse un fichier trop lourd avant toute lecture (lève une erreur avec userMessage) */
  function verifierFichier(file) {
    if (file && file.size > LIMITES.fichierMo * 1048576)
      throw erreur(`<b>${htmlEsc(file.name || 'Ce fichier')}</b> pèse ${mo(file.size)}. Plume ouvre les fichiers jusqu’à ${LIMITES.fichierMo} Mo, pour ne pas bloquer l’ordinateur.<br><br>Découpez-le d’abord (par exemple en plusieurs PDF) ou réduisez ses images.`);
  }

  /** Dimensions d'une image lues dans son en-tête (PNG, JPEG, GIF, WebP, BMP), sans la décoder ; null si inconnu */
  async function dimensions(blob) {
    const b = new Uint8Array(await blob.slice(0, 256 * 1024).arrayBuffer()), dv = new DataView(b.buffer);
    const n = b.length;
    if (n > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return { w: dv.getUint32(16), h: dv.getUint32(20) };
    if (n > 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { w: dv.getUint16(6, true), h: dv.getUint16(8, true) };
    if (n > 26 && b[0] === 0x42 && b[1] === 0x4D) return { w: Math.abs(dv.getInt32(18, true)), h: Math.abs(dv.getInt32(22, true)) };
    if (n > 30 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) {   // RIFF…WEBP
      const t = String.fromCharCode(b[12], b[13], b[14], b[15]);
      if (t === 'VP8X') return { w: 1 + (b[24] | b[25] << 8 | b[26] << 16), h: 1 + (b[27] | b[28] << 8 | b[29] << 16) };
      if (t === 'VP8 ') return { w: dv.getUint16(26, true) & 0x3FFF, h: dv.getUint16(28, true) & 0x3FFF };
      if (t === 'VP8L') { const v = dv.getUint32(21, true); return { w: (v & 0x3FFF) + 1, h: ((v >> 14) & 0x3FFF) + 1 }; }
    }
    if (n > 4 && b[0] === 0xFF && b[1] === 0xD8) {
      let i = 2;
      while (i + 9 < n) {
        if (b[i] !== 0xFF) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { w: dv.getUint16(i + 7), h: dv.getUint16(i + 5) };
        if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7) || m === 0xFF) { i += m === 0xFF ? 1 : 2; continue; }
        i += 2 + dv.getUint16(i + 2);
      }
    }
    return null;
  }

  /**
   * Prépare une image avant insertion : refus si trop grande, réduction si plus de LIMITES.imageCote pixels.
   * → { blob, w, h, reduite: bool, avant: {w,h} | null }. Lève une erreur (userMessage) en cas de refus.
   */
  async function preparerImage(blob, opts = {}) {
    const cote = opts.cote || LIMITES.imageCote;
    const d = await dimensions(blob);
    if (d && d.w * d.h > LIMITES.imageMpx * 1e6)
      throw erreur(`Cette image est trop grande : ${d.w} × ${d.h} pixels (${Math.round(d.w * d.h / 1e6)} mégapixels). Plume accepte jusqu’à ${LIMITES.imageMpx} mégapixels, pour ne pas bloquer l’ordinateur.<br><br>Réduisez-la d’abord (par exemple avec l’outil Photos de Windows : « Redimensionner »).`);
    if (!d || Math.max(d.w, d.h) <= cote) return { blob, w: d ? d.w : 0, h: d ? d.h : 0, reduite: false, avant: null };
    const k = cote / Math.max(d.w, d.h), w = Math.max(1, Math.round(d.w * k)), h = Math.max(1, Math.round(d.h * k));
    const bmp = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', imageOrientation: 'from-image' });
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    cv.getContext('2d').drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const png = /png|gif|webp|bmp/.test(blob.type || '') && !/jpe?g/.test(blob.type || '');
    const out = await new Promise(r => cv.toBlob(r, png ? 'image/png' : 'image/jpeg', .9));
    cv.width = cv.height = 0;
    return { blob: out, w, h, reduite: true, avant: d };
  }
  const messageReduite = r => `Image très grande (${r.avant.w} × ${r.avant.h} pixels) : réduite à ${r.w} × ${r.h} pour garder Plume fluide. La qualité reste suffisante pour l’impression.`;

  return { LIMITES, verifierFichier, dimensions, preparerImage, messageReduite, mo };
})();
if (typeof window !== 'undefined') window.Ressources = Ressources;
