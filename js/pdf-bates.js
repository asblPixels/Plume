/* Numérotation Bates : tampon séquentiel ajouté localement, sans toucher au contenu existant. */
'use strict';
(function (root) {
  // [valeur, libellé] ; la valeur sert aussi à valider l'option reçue
  const POSITIONS = [
    ['bas-droite', 'Bas, à droite'],
    ['bas-centre', 'Bas, au centre'],
    ['bas-gauche', 'Bas, à gauche'],
    ['haut-droite', 'Haut, à droite'],
  ];
  const MARGE = 28; // même marge que les autres tampons de Plume

  /** Parse « 1-3, 5 » (ou « toutes ») en indices 0-based, comme l'outil de pages. */
  function parsePages(str, n) {
    const texte = String(str == null ? '' : str).trim().toLowerCase();
    if (!texte || texte === 'toutes' || texte === 'tout') return [...Array(n).keys()];
    const out = new Set();
    for (const part of texte.split(/[,;\s]+/).filter(Boolean)) {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part);
      if (!m) throw new Error(`Plage de pages invalide : « ${part} »`);
      let a = +m[1], b = m[2] ? +m[2] : a;
      if (a > b) [a, b] = [b, a];
      if (a < 1 || b > n) throw new Error(`Les pages vont de 1 à ${n}.`);
      for (let i = a; i <= b; i++) out.add(i - 1);
    }
    return [...out].sort((x, y) => x - y);
  }

  /** Texte d'un tampon : préfixe + numéro complété de zéros. */
  function format(prefixe, numero, chiffres) {
    return String(prefixe) + String(numero).padStart(chiffres, '0');
  }

  function options(opts = {}) {
    const o = { prefixe: '', depart: 1, chiffres: 6, position: 'bas-droite', taille: 10, pages: '', ...opts };
    if (typeof o.prefixe !== 'string' || o.prefixe.length > 32) throw new Error('Le préfixe ne doit pas dépasser 32 caractères.');
    if (!Number.isInteger(o.depart) || o.depart < 0) throw new Error('Le numéro de départ doit être un entier positif ou nul.');
    if (!Number.isInteger(o.chiffres) || o.chiffres < 1 || o.chiffres > 12) throw new Error('Le nombre de chiffres doit être compris entre 1 et 12.');
    if (!POSITIONS.some(([v]) => v === o.position)) throw new Error('Position de tampon inconnue.');
    if (!(o.taille > 0 && o.taille <= 72)) throw new Error('La taille de police doit être comprise entre 0 et 72 pt.');
    return o;
  }

  /**
   * Applique le tampon à un PDFDocument pdf-lib déjà chargé et le retourne.
   * Le numéro suit la position réelle de la page dans le document : une plage 2-3 donne 000002 et 000003.
   */
  async function stamp(doc, opts, L) {
    const o = options(opts);
    const pages = doc.getPages();
    const indices = parsePages(o.pages, pages.length);
    // embedFont est asynchrone dans pdf-lib
    const font = await doc.embedFont(L.StandardFonts.Helvetica);
    // Helvetica standard ne couvre que WinAnsi : refuser plutôt qu'afficher un caractère faux
    try { font.encodeText(format(o.prefixe, o.depart + pages.length - 1, o.chiffres)); }
    catch { throw new Error('Le préfixe contient un caractère non pris en charge par la police standard.'); }
    const [vertical, horizontal] = o.position.split('-');
    for (const i of indices) {
      const page = pages[i];
      const { width, height } = page.getSize();
      const texte = format(o.prefixe, o.depart + i, o.chiffres);
      const largeur = font.widthOfTextAtSize(texte, o.taille);
      const x = horizontal === 'gauche' ? MARGE : horizontal === 'centre' ? (width - largeur) / 2 : width - MARGE - largeur;
      const y = vertical === 'haut' ? height - MARGE - o.taille : MARGE;
      page.drawText(texte, { x, y, size: o.taille, font, color: L.rgb(0, 0, 0) });
    }
    return doc;
  }

  // shortcut: un PDF signé serait invalidé par l'ajout, sans contrôle comme dans pdf-accessibility.js, à ajouter si besoin
  async function stampBytes(bytes, opts, L) {
    const doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
    await stamp(doc, opts, L);
    return doc.save();
  }

  const api = { stamp, stampBytes, format, parsePages, options, POSITIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PdfBates = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
