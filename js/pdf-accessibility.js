/* Précontrôle local : indices structurels seulement, sans certification PDF/UA ou PDF/A. */
'use strict';
(function (root) {
  function scan(doc, L) {
    const get = (d, k) => (d instanceof L.PDFDict ? d.lookup(L.PDFName.of(k)) : undefined);
    const str = (v) =>
      v instanceof L.PDFString || v instanceof L.PDFHexString ? v.decodeText() : '';
    const tree = get(doc.catalog, 'StructTreeRoot'),
      map = get(tree, 'RoleMap');
    const pageMap = new Map(doc.getPages().map((page, index) => [page.node, index + 1]));
    const seen = new Set(),
      details = [],
      nodes = [];
    let partial = false,
      budget = 20000;
    function walk(n, depth) {
      if (!n) return;
      if (--budget < 0 || depth > 200) {
        partial = true;
        return;
      }
      if (seen.has(n)) {
        partial = true;
        return;
      }
      if (!(n instanceof L.PDFDict) && !(n instanceof L.PDFArray)) return;
      seen.add(n);
      if (n instanceof L.PDFArray) {
        for (let i = 0; i < n.size(); i++) {
          if (budget <= 0) {
            partial = true;
            break;
          }
          walk(n.lookup(i), depth + 1);
        }
        return;
      }
      const role = get(n, 'S');
      if (role instanceof L.PDFName) {
        nodes.push(n);
        let resolved = role,
          count = 0;
        const roles = new Set();
        while (resolved instanceof L.PDFName) {
          if (roles.has(resolved.toString()) || ++count > 64) {
            partial = true;
            break;
          }
          roles.add(resolved.toString());
          const next = map instanceof L.PDFDict ? map.lookup(resolved) : undefined;
          if (!next) break;
          resolved = next;
        }
        if (resolved instanceof L.PDFName && resolved.toString() === '/Figure') {
          const pg = get(n, 'Pg');
          const page = pageMap.get(pg) || null;
          details.push({
            id: details.length,
            alt: str(get(n, 'Alt')),
            actualText: str(get(n, 'ActualText')),
            role: role.decodeText(),
            page,
            node: n,
          });
        }
      }
      walk(get(n, 'K'), depth + 1);
    }
    walk(tree, 0);
    return { details, elements: nodes.length, partial };
  }
  function isSigned(doc, L) {
    return doc.context
      .enumerateIndirectObjects()
      .some(
        ([, object]) =>
          object instanceof L.PDFDict &&
          (object.has(L.PDFName.of('ByteRange')) ||
            object.get(L.PDFName.of('Type')) === L.PDFName.of('Sig')),
      );
  }
  function mutate(doc, patch, library) {
    const L = library || root.PDFLib;
    const fail = (message) => {
      throw new Error(message);
    };
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) fail('Correction invalide.');
    for (const key of Object.keys(patch))
      if (!['title', 'language', 'alternatives'].includes(key))
        fail('Champ de correction inconnu.');
    if (isSigned(doc, L)) fail('Un PDF signé ne peut pas être corrigé.');
    if ('title' in patch && (typeof patch.title !== 'string' || patch.title.length > 4096))
      fail('Titre invalide.');
    if ('language' in patch) {
      if (
        typeof patch.language !== 'string' ||
        patch.language.length > 63 ||
        !/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(patch.language)
      )
        fail('Langue BCP 47 invalide.');
      try {
        Intl.getCanonicalLocales(patch.language);
      } catch (_) {
        fail('Langue BCP 47 invalide.');
      }
    }
    const state = scan(doc, L),
      edits = [],
      ids = new Set();
    let alternativeBytes = 0;
    if ('alternatives' in patch) {
      if (!Array.isArray(patch.alternatives) || patch.alternatives.length > 20000)
        fail('Alternatives invalides.');
      if (state.partial && patch.alternatives.length)
        fail('Structure partielle : correction des alternatives impossible.');
      for (const entry of patch.alternatives) {
        if (
          !entry ||
          Object.keys(entry).some((k) => !['id', 'alt'].includes(k)) ||
          !Number.isInteger(entry.id) ||
          !state.details[entry.id] ||
          ids.has(entry.id) ||
          typeof entry.alt !== 'string' ||
          entry.alt.length > 65536
        )
          fail('Alternative ou identifiant invalide.');
        alternativeBytes += entry.alt.length * 2;
        if (alternativeBytes > 1024 * 1024) fail('Alternatives supérieures à 1 Mo.');
        ids.add(entry.id);
        edits.push([state.details[entry.id].node, L.PDFHexString.fromText(entry.alt)]);
      }
    }
    const title = 'title' in patch ? L.PDFHexString.fromText(patch.title) : null;
    const lang = 'language' in patch ? L.PDFHexString.fromText(patch.language) : null;
    if (title) doc.setTitle(patch.title);
    if (lang) doc.catalog.set(L.PDFName.of('Lang'), lang);
    for (const [node, alt] of edits) node.set(L.PDFName.of('Alt'), alt);
    return doc;
  }
  async function inspect(bytes, library) {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > 128 * 1024 * 1024)
      throw new Error('PDF invalide ou supérieur à 128 Mo.');
    const L = library || root.PDFLib;
    const doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
    const checks = [];
    const add = (id, status, message) => checks.push({ id, status, message });
    const get = (dict, key) =>
      dict instanceof L.PDFDict ? dict.lookup(L.PDFName.of(key)) : undefined;
    const str = (value) =>
      value instanceof L.PDFString || value instanceof L.PDFHexString
        ? value.decodeText().trim()
        : '';
    const title = (doc.getTitle() || '').trim();
    add(
      'title',
      title ? 'pass' : 'warning',
      title ? 'Titre renseigné.' : 'Titre du document absent.',
    );
    const language = str(get(doc.catalog, 'Lang'));
    add(
      'language',
      language ? 'pass' : 'warning',
      language ? 'Langue déclarée : ' + language : 'Langue principale absente.',
    );
    const marked = get(get(doc.catalog, 'MarkInfo'), 'Marked');
    add(
      'marked',
      marked === L.PDFBool.True ? 'pass' : 'warning',
      marked === L.PDFBool.True ? 'Document déclaré balisé.' : 'Document non déclaré balisé.',
    );
    const tree = get(doc.catalog, 'StructTreeRoot');
    const state = scan(doc, L);
    const elements = state.elements,
      figures = state.details.length;
    const missingAlt = state.details.filter((f) => !f.alt.trim() && !f.actualText.trim()).length;
    const truncated = state.partial;
    add(
      'structure',
      elements ? 'pass' : 'warning',
      elements
        ? elements + ' éléments de structure détectés.'
        : 'Aucun élément de structure détecté.',
    );
    add(
      'figure-alt',
      missingAlt ? 'warning' : figures ? 'pass' : 'unknown',
      missingAlt
        ? missingAlt + ' figure(s) balisée(s) sans Alt ni ActualText.'
        : figures
          ? 'Alternative présente pour les figures balisées inspectées.'
          : 'Aucune figure balisée détectée ; les images non balisées ne sont pas évaluées.',
    );
    if (truncated) add('limits', 'warning', 'Parcours de structure limité ; analyse partielle.');
    return {
      checks,
      title,
      language,
      signed: isSigned(doc, L),
      elements,
      figures,
      missingAlt,
      figureDetails: state.details.map(({ node, ...detail }) => detail),
      partial: truncated,
      disclaimer:
        'Précontrôle indicatif, sans certification PDF/UA ou PDF/A. Vérifier manuellement l’ordre de lecture, la pertinence des alternatives, les contrastes et les contenus non balisés.',
    };
  }
  const api = { inspect, mutate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PdfAccessibility = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
