/* Polices non incorporées par page (pages, formulaires XObject, apparences d'annotations).
   Source unique pour pdf-outils.js et pdf-impression.js. */
'use strict';
(function (root) {
  function policesNonIncorporees(doc, L) {
    const { PDFName, PDFDict, PDFArray, PDFRawStream } = L, N = PDFName.of, ctx = doc.context;
    const trouvees = new Map();
    const ajouter = (nom, page) => {
      if (!trouvees.has(nom)) trouvees.set(nom, new Set());
      trouvees.get(nom).add(page);
    };
    const parcourir = (page) => {
      // une page par passe : les ressources partagées entre pages restent comptées pour chacune
      const vus = new Set();
      const res = r => {
        const d = ctx.lookupMaybe(r, PDFDict);
        if (!d || vus.has(d)) return;
        vus.add(d);
        const fonts = d.lookupMaybe(N('Font'), PDFDict);
        if (fonts) for (const [, v] of fonts.entries()) {
          const f = ctx.lookupMaybe(v, PDFDict);
          if (!f) continue;
          const st = f.lookup(N('Subtype'))?.toString();
          if (st === '/Type3') continue;
          let desc = f;
          if (st === '/Type0') {
            const df = f.lookupMaybe(N('DescendantFonts'), PDFArray);
            desc = df ? ctx.lookupMaybe(df.get(0), PDFDict) : null;
          }
          const fd = desc && desc.lookupMaybe(N('FontDescriptor'), PDFDict);
          if (!fd || !['FontFile', 'FontFile2', 'FontFile3'].some(k => fd.get(N(k))))
            ajouter((f.lookup(N('BaseFont'))?.toString() || '/?').slice(1).replace(/^[A-Z]{6}\+/, ''), page);
        }
        const xo = d.lookupMaybe(N('XObject'), PDFDict);
        if (xo) for (const [, v] of xo.entries()) {
          const s = ctx.lookup(v);
          if (s instanceof PDFRawStream && s.dict.lookup(N('Subtype'))?.toString() === '/Form') res(s.dict.get(N('Resources')));
        }
      };
      return res;
    };
    doc.getPages().forEach((pg, i) => {
      const res = parcourir(i + 1);
      res(pg.node.get(N('Resources')));
      const an = pg.node.lookupMaybe(N('Annots'), PDFArray);
      if (an) for (let k = 0; k < an.size(); k++) {
        const a = ctx.lookupMaybe(an.get(k), PDFDict);
        const ap = a && a.lookupMaybe(N('AP'), PDFDict);
        const n = ap && ctx.lookup(ap.get(N('N')));
        if (n instanceof PDFRawStream) res(n.dict.get(N('Resources')));
      }
    });
    return [...trouvees].map(([nom, pages]) => ({ nom, pages: [...pages].sort((a, b) => a - b) })).sort((a, b) => a.nom.localeCompare(b.nom));
  }

  const api = { policesNonIncorporees };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PdfPolices = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
