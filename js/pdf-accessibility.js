/* Précontrôle local : indices structurels seulement, sans certification PDF/UA ou PDF/A. */
'use strict';
(function (root) {
  async function inspect(bytes, library) {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > 128 * 1024 * 1024) throw new Error('PDF invalide ou supérieur à 128 Mo.');
    const L = library || root.PDFLib;
    const doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
    const checks = [];
    const add = (id, status, message) => checks.push({ id, status, message });
    const get = (dict, key) => dict instanceof L.PDFDict ? dict.lookup(L.PDFName.of(key)) : undefined;
    const str = value => value instanceof L.PDFString || value instanceof L.PDFHexString ? value.decodeText().trim() : '';
    const title = (doc.getTitle() || '').trim();
    add('title', title ? 'pass' : 'warning', title ? 'Titre renseigné.' : 'Titre du document absent.');
    const language = str(get(doc.catalog, 'Lang'));
    add('language', language ? 'pass' : 'warning', language ? 'Langue déclarée : ' + language : 'Langue principale absente.');
    const marked = get(get(doc.catalog, 'MarkInfo'), 'Marked');
    add('marked', marked === L.PDFBool.True ? 'pass' : 'warning', marked === L.PDFBool.True ? 'Document déclaré balisé.' : 'Document non déclaré balisé.');
    const tree = get(doc.catalog, 'StructTreeRoot');
    let elements = 0, figures = 0, missingAlt = 0, truncated = false;
    const seen = new Set();
    function walk(node, depth) {
      if (!node) return;
      if (depth > 200 || seen.size > 20000) { truncated = true; return; }
      if (seen.has(node)) return;
      seen.add(node);
      if (node instanceof L.PDFArray) { for (let i = 0; i < node.size(); i++) walk(node.lookup(i), depth + 1); return; }
      if (!(node instanceof L.PDFDict)) return;
      const role = get(node, 'S');
      if (role instanceof L.PDFName) {
        elements++;
        let resolved = role;
        const map = get(tree, 'RoleMap');
        const roles = new Set();
        while (resolved instanceof L.PDFName && !roles.has(resolved.toString())) {
          roles.add(resolved.toString());
          const mapped = map instanceof L.PDFDict ? map.lookup(resolved) : undefined;
          if (!mapped) break;
          resolved = mapped;
        }
        if (resolved instanceof L.PDFName && resolved.toString() === '/Figure') {
          figures++;
          if (!str(get(node, 'Alt')) && !str(get(node, 'ActualText'))) missingAlt++;
        }
      }
      walk(get(node, 'K'), depth + 1);
    }
    walk(tree, 0);
    add('structure', elements ? 'pass' : 'warning', elements ? elements + ' éléments de structure détectés.' : 'Aucun élément de structure détecté.');
    add('figure-alt', missingAlt ? 'warning' : figures ? 'pass' : 'unknown', missingAlt ? missingAlt + ' figure(s) balisée(s) sans Alt ni ActualText.' : figures ? 'Alternative présente pour les figures balisées inspectées.' : 'Aucune figure balisée détectée ; les images non balisées ne sont pas évaluées.');
    if (truncated) add('limits', 'warning', 'Parcours de structure limité ; analyse partielle.');
    return { checks, title, language, elements, figures, missingAlt, partial: truncated,
      disclaimer: 'Précontrôle indicatif, sans certification PDF/UA ou PDF/A. Vérifier manuellement l’ordre de lecture, la pertinence des alternatives, les contrastes et les contenus non balisés.' };
  }
  const api = { inspect };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PdfAccessibility = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
