/* Remplacement de texte dans un PDF : module pur (sans DOM, testable sous node).
   Couvert :
   - comptage des occurrences d'un terme sur toutes les pages, à partir du texte extrait
     (casse et accents ignorés, comme la recherche de js/pdf-editor.js) ;
   - remplacement réel dans les champs de formulaire texte (valeur /V, apparence régénérée en Helvetica).
   Non couvert :
   - le texte du flux de contenu des pages (opérateurs Tj/TJ). Le réécrire exige les largeurs de glyphes
     de chaque police, le traitement des TJ et des polices composites ; sans cela le texte d'origine reste
     dans le fichier ou la ligne se décale. Ces occurrences sont seulement comptées ;
   - les annotations (FreeText, /Contents) et les champs en lecture seule ou à longueur maximale dépassée,
     signalés dans « ignores » au lieu d'être modifiés. */
'use strict';
(function (root) {
  // Une clé par point de code : longueurs et index restent alignés entre texte et terme
  const cle = c => Array.from(c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())[0] || c;
  const cles = s => Array.from(String(s ?? ''), cle);

  /** Index (en points de code) de chaque occurrence non chevauchante de `terme` dans `texte` */
  function correspondances(texte, terme) {
    const t = cles(texte), q = cles(terme), out = [];
    if (!q.length) return out;
    for (let i = 0; i + q.length <= t.length;) {
      let ok = true;
      for (let j = 0; j < q.length && ok; j++) ok = t[i + j] === q[j];
      if (ok) { out.push(i); i += q.length; } else i++;
    }
    return out;
  }

  /** `pages` : tableau de textes extraits, un par page. Retourne le total et le détail par page (1-based). */
  function compterOccurrences(pages, terme) {
    const parPage = (Array.isArray(pages) ? pages : []).map((t, i) => ({ page: i + 1, count: correspondances(t, terme).length }));
    return { total: parPage.reduce((s, p) => s + p.count, 0), parPage };
  }

  function remplacerTous(texte, terme, nouveau) {
    const cp = Array.from(texte), n = Array.from(terme).length;
    let out = '', dernier = 0;
    for (const i of correspondances(texte, terme)) {
      out += cp.slice(dernier, i).join('') + nouveau;
      dernier = i + n;
    }
    return out + cp.slice(dernier).join('');
  }

  /**
   * Remplace `terme` par `nouveau` dans les champs texte du formulaire.
   * `L` est l'espace de noms pdf-lib (window.PDFLib dans l'application).
   * Retourne { bytes, champs: [{nom, avant, apres}], ignores: [{nom, raison}] } ; bytes d'origine si rien à changer.
   */
  async function remplacerDansChamps(bytes, L, terme, nouveau) {
    if (!Array.from(String(terme ?? '')).length) throw new Error('Le terme à remplacer est vide.');
    const doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
    const champs = [], ignores = [];
    if (!doc.catalog.lookup(L.PDFName.of('AcroForm'))) return { bytes, champs, ignores };
    const form = doc.getForm();
    let police = null;
    for (const fld of form.getFields()) {
      if (!(fld instanceof L.PDFTextField)) continue;
      const avant = fld.getText();
      if (!avant || !correspondances(avant, terme).length) continue;
      const nom = fld.getName();
      if (fld.isReadOnly()) { ignores.push({ nom, raison: 'lecture seule' }); continue; }
      const apres = remplacerTous(avant, terme, String(nouveau ?? ''));
      try { fld.setText(apres); }
      catch (e) { ignores.push({ nom, raison: 'longueur maximale dépassée' }); continue; }
      police = police || await doc.embedFont(L.StandardFonts.Helvetica);
      fld.updateAppearances(police);
      champs.push({ nom, avant, apres });
    }
    if (!champs.length) return { bytes, champs, ignores };
    return { bytes: await doc.save(), champs, ignores };
  }

  const api = { compterOccurrences, correspondances, remplacerDansChamps, remplacerTous };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PdfRemplacement = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
