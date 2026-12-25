/* Recherche d'un terme dans plusieurs PDF : logique pure, le texte par page est fourni par l'appelant. */
'use strict';
(function (root) {
  const LETTRE_OU_CHIFFRE = '[\\p{L}\\p{N}_]';
  const CONTEXTE_PAR_DEFAUT = 60;

  function echapper(terme) {
    return terme.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function motif(terme, opts) {
    const corps = echapper(terme);
    const cadre = opts.motEntier ? `(?<!${LETTRE_OU_CHIFFRE})${corps}(?!${LETTRE_OU_CHIFFRE})` : corps;
    return new RegExp(cadre, opts.casse ? 'gu' : 'giu');
  }

  function extrait(texte, debut, fin, contexte) {
    const avant = texte.slice(Math.max(0, debut - contexte), debut);
    const apres = texte.slice(fin, fin + contexte);
    const pre = debut - contexte > 0 ? '…' : '';
    const post = fin + contexte < texte.length ? '…' : '';
    return (pre + avant + texte.slice(debut, fin) + apres + post).trim();
  }

  // Le texte est normalisé (espaces et retours à la ligne) pour qu'un terme de plusieurs mots soit trouvé même coupé en fin de ligne.
  async function lirePages(source) {
    const pages = typeof source === 'function' ? await source() : source;
    if (!Array.isArray(pages)) throw new TypeError('Texte des pages indisponible.');
    return pages.map((texte) => String(texte ?? '').replace(/\s+/g, ' '));
  }

  function estProtege(erreur) {
    return !!erreur && (erreur.name === 'PasswordException' || erreur.protege === true);
  }

  // shortcut: extrait et correspondances sans gestion des ligatures ni de la normalisation des accents, quand améliorer : si des PDF avec caractères décomposés donnent des résultats manquants.
  async function rechercherDansDossier(fichiers, terme, options = {}) {
    const opts = {
      casse: !!options.casse,
      motEntier: !!options.motEntier,
      contexte: Number.isInteger(options.contexte) && options.contexte >= 0 ? options.contexte : CONTEXTE_PAR_DEFAUT,
    };
    const cible = String(terme ?? '').replace(/\s+/g, ' ').trim();
    const resultats = [], fichiersSortie = [];
    let total = 0;
    if (!cible) return { resultats, total, fichiers: fichiersSortie, signales: [] };
    const re = motif(cible, opts);

    for (const f of fichiers || []) {
      const nom = String((f && f.nom) || '');
      let pages;
      try {
        pages = await lirePages(f && f.pages);
      } catch (e) {
        const protege = estProtege(e);
        fichiersSortie.push({
          fichier: nom,
          statut: protege ? 'protege' : 'erreur',
          pages: 0,
          occurrences: 0,
          message: protege ? 'PDF protégé par mot de passe : non lu.' : 'Lecture impossible : ' + ((e && e.message) || 'erreur inconnue') + '.',
        });
        continue;
      }
      let occurrences = 0;
      pages.forEach((texte, i) => {
        if (!texte.trim()) return;
        re.lastIndex = 0;
        let n = 0, premier = null, m;
        while ((m = re.exec(texte)) !== null) {
          n++;
          if (premier === null) premier = extrait(texte, m.index, m.index + m[0].length, opts.contexte);
        }
        if (n) {
          occurrences += n;
          resultats.push({ fichier: nom, page: i + 1, extrait: premier, occurrences: n });
        }
      });
      total += occurrences;
      const vides = pages.filter((t) => !t.trim()).length;
      const sansTexte = pages.length === 0 || vides === pages.length;
      fichiersSortie.push({
        fichier: nom,
        statut: sansTexte ? 'sans-texte' : 'ok',
        pages: pages.length,
        occurrences,
        message: sansTexte ? 'Aucun texte extractible : PDF numérisé, utiliser la reconnaissance de caractères.' : '',
      });
    }
    return { resultats, total, fichiers: fichiersSortie, signales: fichiersSortie.filter((f) => f.statut !== 'ok') };
  }

  const api = { rechercherDansDossier };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PdfRechercheDossier = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
