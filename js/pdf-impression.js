/* Contrôle d'impression : score indicatif 0-100 à partir d'un document pdf-lib, sans rendu ni RIP. */
'use strict';
(function (root) {
  // Pénalité maximale par contrôle : « erreur » la retire en entier, « alerte » à moitié.
  const PENALITES = { polices: 25, images: 20, metadonnees: 5, chiffrement: 30, dimensions: 10 };
  // Résolution effective : sous 150 ppi le rendu se dégrade, sous 72 ppi il est nettement flou.
  const PPI_ALERTE = 150, PPI_ERREUR = 72;
  // Format de page en points (1/72 in) : hors de cette plage, l'impression est peu fiable ou hors norme PDF.
  const DIM_MIN = 36, DIM_MAX = 14400;
  // Plafonds pour un PDF pathologique : au-delà, le contrôle est marqué incomplet au lieu de bloquer.
  const BUDGET_JETONS = 2000000, PROFONDEUR_MAX = 4;
  const COURRIEL = /[^\s@]+@[^\s@]+\.[^\s@]+/, CHEMIN = /(\/home\/|\/Users\/|[A-Za-z]:\\)/;
  const IDENTITE = [1, 0, 0, 1, 0, 0];
  const PENALITE_STATUT = { ok: 0, alerte: 0.5, erreur: 1 };

  function analyser(doc, L) {
    const { PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream } = L;
    const N = PDFName.of, ctx = doc.context;
    const brut = v => (v === undefined ? undefined : ctx.lookup(v));
    const dict = v => { const o = brut(v); return o instanceof PDFDict ? o : null; };
    const nombre = v => { const o = brut(v); return o && typeof o.asNumber === 'function' ? o.asNumber() : NaN; };
    const elements = v => { const o = brut(v); return o instanceof PDFArray ? Array.from({ length: o.size() }, (_, i) => o.get(i)) : []; };
    const texte = bytes => new TextDecoder('latin1').decode(bytes);
    // Multiplication de matrices PDF [a b c d e f] : m puis ctm.
    const mul = (m, c) => [
      m[0] * c[0] + m[1] * c[2], m[0] * c[1] + m[1] * c[3],
      m[2] * c[0] + m[3] * c[2], m[2] * c[1] + m[3] * c[3],
      m[4] * c[0] + m[5] * c[2] + c[4], m[4] * c[1] + m[5] * c[3] + c[5],
    ];
    // Les attributs de ressources peuvent être hérités des nœuds parents de l'arbre des pages.
    const herite = (node, cle) => {
      let n = node;
      for (let i = 0; n && i < 32; i++) {
        const v = n.get(N(cle));
        if (v !== undefined) return v;
        n = dict(n.get(N('Parent')));
      }
      return undefined;
    };
    const etat = { jetons: BUDGET_JETONS, epuise: false, pages: new Set() };
    const sortie = { polices: new Map(), images: [] };
    const ressourcesVues = new Set(), formesVues = new Set();

    // shortcut: copie locale de policesNonIncorporees (non exportée par pdf-outils.js), quand améliorer : l'exporter via P.outils et la réutiliser ici.
    function scannerPolices(res, page) {
      if (ressourcesVues.has(res)) return;
      ressourcesVues.add(res);
      const fonts = dict(res.get(N('Font')));
      if (!fonts) return;
      for (const [, v] of fonts.entries()) {
        const f = dict(v);
        if (!f) continue;
        const st = f.get(N('Subtype'))?.toString();
        if (st === '/Type3') continue;
        const desc = st === '/Type0' ? dict(elements(f.get(N('DescendantFonts')))[0]) : f;
        const fd = desc && dict(desc.get(N('FontDescriptor')));
        const incorpore = !!fd && ['FontFile', 'FontFile2', 'FontFile3'].some(k => fd.get(N(k)) !== undefined);
        if (incorpore) continue;
        const nom = (f.get(N('BaseFont'))?.toString() || '/?').slice(1).replace(/^[A-Z]{6}\+/, '');
        if (!sortie.polices.has(nom)) sortie.polices.set(nom, new Set());
        sortie.polices.get(nom).add(page);
      }
    }

    // Contenu décodé d'une page (Contents peut être un tableau) ou d'une forme (le flux lui-même) ; un flux illisible lève une erreur, rattrapée par l'appelant.
    const decoder = s => texte(decodePDFRawStream(s).decode());
    function contenuPage(node) {
      const raw = node.get(N('Contents'));
      const refs = elements(raw);
      const liste = refs.length ? refs : [raw];
      return liste.map(r => brut(r)).filter(s => s instanceof PDFRawStream).map(decoder).join('\n');
    }

    // Une seule passe par flux : pile d'opérandes, q/Q/cm pour la matrice, Do pour les images et formes.
    // shortcut: tokenisation par regex (chaînes retirées, images en ligne BI/ID et matrice /Matrix des formes ignorées), quand améliorer : PDF avec images en ligne ou formes transformées.
    function parcourir(src, res, ctm0, profondeur, page) {
      scannerPolices(res, page);
      const sansChaines = src.replace(/\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]*>/g, ' ');
      const pile = [], pileGraphe = [];
      let ctm = ctm0;
      for (const [jeton] of sansChaines.matchAll(/\/[^\s/[\]<>(){}%]*|[-+]?(?:\d+\.?\d*|\.\d+)|[A-Za-z][A-Za-z0-9*'"]*|[[\]{}]/g)) {
        if (--etat.jetons < 0) { etat.epuise = true; return; }
        if (/^[-+.\d/]/.test(jeton)) { pile.push(jeton); continue; }
        if (/^[A-Za-z]/.test(jeton)) {
          if (jeton === 'q') pileGraphe.push(ctm);
          else if (jeton === 'Q') { if (pileGraphe.length) ctm = pileGraphe.pop(); }
          else if (jeton === 'cm') {
            const n = pile.slice(-6).map(Number);
            if (n.length === 6 && n.every(Number.isFinite)) ctm = mul(n, ctm);
          } else if (jeton === 'Do') {
            const nom = pile[pile.length - 1];
            if (typeof nom === 'string' && nom.startsWith('/')) usage(res, nom.slice(1), ctm, profondeur, page);
          }
        }
        pile.length = 0;
      }
    }

    function usage(res, nom, ctm, profondeur, page) {
      const xo = dict(res.get(N('XObject')));
      const s = xo && brut(xo.get(N(nom)));
      if (!(s instanceof PDFRawStream)) return;
      const sub = s.dict.get(N('Subtype'))?.toString();
      if (sub === '/Image') {
        const w = Math.hypot(ctm[0], ctm[1]), h = Math.hypot(ctm[2], ctm[3]);
        const pw = nombre(s.dict.get(N('Width'))), ph = nombre(s.dict.get(N('Height')));
        if (!(w > 0 && h > 0 && pw > 0 && ph > 0)) return;
        const ppi = Math.min(pw / (w / 72), ph / (h / 72));
        sortie.images.push({ page, nom, ppi });
        return;
      }
      if (sub === '/Form' && profondeur < PROFONDEUR_MAX && !formesVues.has(s)) {
        formesVues.add(s);
        const resF = dict(s.dict.get(N('Resources'))) || res;
        parcourir(decoder(s), resF, ctm, profondeur + 1, page);
      }
    }

    // shortcut: annotations et apparences non analysées, quand améliorer : ajouter Annots comme dans pdf-outils.js.
    const pages = doc.getPages();
    const tailles = new Map();
    const pagesIncompletes = [];
    pages.forEach((page, i) => {
      const numero = i + 1;
      const { width, height } = page.getSize();
      const cle = `${Math.round(Math.min(width, height))}x${Math.round(Math.max(width, height))}`;
      if (!tailles.has(cle)) tailles.set(cle, { pages: [], min: Math.min(width, height), max: Math.max(width, height) });
      tailles.get(cle).pages.push(numero);
      try {
        const res = dict(herite(page.node, 'Resources'));
        if (!res) return;
        parcourir(contenuPage(page.node), res, IDENTITE, 0, numero);
      } catch (e) {
        pagesIncompletes.push(numero);
      }
    });
    const partiel = pagesIncompletes.length > 0 || etat.epuise;

    const controles = [];
    const ajouter = (cle, nom, fn) => {
      try {
        controles.push({ cle, ...fn() });
      } catch (e) {
        controles.push({ cle, nom, statut: 'alerte', detail: 'Contrôle incomplet ; résultat indicatif.' });
      }
    };
    const pagesTriees = s => [...s].sort((a, b) => a - b);

    ajouter('polices', 'Polices incorporées', () => {
      if (sortie.polices.size === 0) return { nom: 'Polices incorporées', statut: 'ok', detail: 'Toutes les polices utilisées sont incorporées, ou aucune police n’est utilisée.' };
      const noms = [...sortie.polices.keys()].sort();
      const pagesConcernees = new Set([...sortie.polices.values()].flatMap(s => [...s]));
      return { nom: 'Polices incorporées', statut: 'erreur', detail: `Non incorporées : ${noms.join(', ')}. L’imprimante ou le RIP peut les remplacer et modifier la mise en page.`, pages: pagesTriees(pagesConcernees) };
    });

    ajouter('images', 'Résolution des images', () => {
      if (sortie.images.length === 0) {
        const detail = pagesIncompletes.length ? 'Aucune image mesurée ; analyse partielle.' : 'Aucune image mesurée sur les pages.';
        return { nom: 'Résolution des images', statut: pagesIncompletes.length ? 'alerte' : 'ok', detail };
      }
      const basses = sortie.images.filter(i => i.ppi < PPI_ALERTE);
      const pire = Math.round(Math.min(...sortie.images.map(i => i.ppi)));
      const incomplet = pagesIncompletes.length > 0;
      if (basses.length === 0) {
        return { nom: 'Résolution des images', statut: incomplet ? 'alerte' : 'ok', detail: `${sortie.images.length} image(s) mesurée(s), toutes à ${PPI_ALERTE} ppi ou plus.${incomplet ? ' Analyse partielle.' : ''}` };
      }
      return {
        nom: 'Résolution des images',
        statut: pire < PPI_ERREUR ? 'erreur' : 'alerte',
        detail: `${basses.length} image(s) sous ${PPI_ALERTE} ppi (minimum ${pire} ppi).${incomplet ? ' Analyse partielle.' : ''}`,
        pages: pagesTriees(new Set(basses.map(i => i.page))),
      };
    });

    ajouter('metadonnees', 'Métadonnées', () => {
      const champs = { Titre: doc.getTitle(), Auteur: doc.getAuthor(), Créateur: doc.getCreator(), Producteur: doc.getProducer(), 'Mots-clés': doc.getKeywords(), Sujet: doc.getSubject() };
      const sensibles = Object.entries(champs).filter(([, v]) => v && (COURRIEL.test(v) || CHEMIN.test(v))).map(([k]) => k);
      if (sensibles.length) return { nom: 'Métadonnées', statut: 'erreur', detail: `Adresse courriel ou chemin de fichier dans : ${sensibles.join(', ')}.` };
      if (champs.Auteur) return { nom: 'Métadonnées', statut: 'alerte', detail: 'Le champ Auteur est renseigné et voyage avec le fichier.' };
      return { nom: 'Métadonnées', statut: 'ok', detail: 'Aucune métadonnée personnelle détectée dans les champs courants.' };
    });

    ajouter('chiffrement', 'Chiffrement', () => {
      if (ctx.trailerInfo.Encrypt) return { nom: 'Chiffrement', statut: 'erreur', detail: 'Le PDF est chiffré : de nombreux pilotes et RIP le refusent ou demandent un mot de passe.' };
      return { nom: 'Chiffrement', statut: 'ok', detail: 'Le fichier n’est pas chiffré.' };
    });

    ajouter('dimensions', 'Dimensions des pages', () => {
      if (pages.length === 0) return { nom: 'Dimensions des pages', statut: 'alerte', detail: 'Aucune page.' };
      const hors = [];
      for (const t of tailles.values()) if (t.min < DIM_MIN || t.max > DIM_MAX) hors.push(...t.pages);
      if (hors.length) return { nom: 'Dimensions des pages', statut: 'erreur', detail: `Format hors plage (${DIM_MIN} à ${DIM_MAX} pt).`, pages: pagesTriees(hors) };
      if (tailles.size > 1) {
        const majoritaire = [...tailles.values()].sort((a, b) => b.pages.length - a.pages.length)[0];
        const ecart = pages.map((_, i) => i + 1).filter(p => !majoritaire.pages.includes(p));
        return { nom: 'Dimensions des pages', statut: 'alerte', detail: `${tailles.size} formats de page différents : vérifier le réglage d’impression.`, pages: ecart };
      }
      return { nom: 'Dimensions des pages', statut: 'ok', detail: 'Toutes les pages ont le même format.' };
    });

    const perte = controles.reduce((s, c) => s + PENALITES[c.cle] * PENALITE_STATUT[c.statut], 0);
    const score = Math.max(0, Math.min(100, Math.round(100 - perte)));
    const resultat = controles.map(({ cle, ...c }) => c);
    return { score, controles: resultat, partiel };
  }

  const api = { analyser, PENALITES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PdfImpression = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
