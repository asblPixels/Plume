/* =====================================================================
   Plume — bibliothèque de courriers belges (feuille de route V9-01)
   CPAS, mutuelle, ONEM, SPF Finances, commune, propriétaire, énergie, école.
   Les modèles sont des données (pas de code) : une copie est embarquée ici,
   une version plus récente peut être lue sur le site de Plume
   (js/modeles-courriers.json), sans nouvelle version de l'application.
   Le texte des modèles est toujours échappé : aucun HTML venu du réseau.
   Syntaxe : {champ} est remplacé par la valeur saisie ; [[ … {champ} … ]]
   disparaît entièrement si un des champs qu'il contient est vide.
   ===================================================================== */
(function (root) {
  'use strict';
  // COPIE EMBARQUÉE — identique à js/modeles-courriers.json (vérifié par tests/courriers-be.test.js)
  const EMBARQUE = /*DEBUT*/{
   "version": 1,
   "courriers": [
    {
     "id": "cpas-aide",
     "organisme": "CPAS",
     "nom": "Demande d’aide au CPAS",
     "fichier": "Demande-CPAS",
     "desc": "Revenu d’intégration, aide sociale, aide pour une facture.",
     "dest": "CPAS de {commune}\nService social",
     "champs": [
      {
       "k": "commune",
       "l": "Commune de votre CPAS",
       "ph": "Boussu"
      },
      {
       "k": "niss",
       "l": "Numéro de registre national (au dos de la carte d’identité)"
      },
      {
       "k": "aide",
       "l": "Quelle aide demandez-vous ?",
       "ph": "le revenu d’intégration sociale"
      },
      {
       "k": "situation",
       "l": "Votre situation, en quelques phrases",
       "multi": true
      }
     ],
     "objet": "Demande d’aide[[ — n° national {niss}]]",
     "corps": [
      "Je me permets de m’adresser à vous afin de solliciter {aide}.",
      "{situation}",
      "Je me tiens à votre disposition pour un rendez-vous avec une assistante sociale et pour vous transmettre tous les documents utiles (composition de ménage, extraits de compte, preuves de revenus).",
      "Je vous remercie de bien vouloir m’indiquer la suite réservée à ma demande."
     ]
    },
    {
     "id": "mutuelle-bim",
     "organisme": "Mutuelle",
     "nom": "Mutuelle : intervention majorée (BIM)",
     "fichier": "Demande-BIM",
     "desc": "Demander de meilleurs remboursements quand les revenus sont faibles.",
     "champs": [
      {
       "k": "dest",
       "l": "Votre mutuelle (nom et adresse)",
       "multi": true
      },
      {
       "k": "affilie",
       "l": "Numéro d’affilié ou de registre national"
      },
      {
       "k": "situation",
       "l": "Votre situation (revenus, ménage…)",
       "multi": true
      }
     ],
     "objet": "Demande d’intervention majorée[[ — affilié n° {affilie}]]",
     "corps": [
      "Je souhaite bénéficier de l’intervention majorée (statut BIM) pour les soins de santé.",
      "{situation}",
      "Je vous remercie de m’envoyer le formulaire de déclaration sur l’honneur et la liste des documents à fournir."
     ]
    },
    {
     "id": "onem-report",
     "organisme": "ONEM",
     "nom": "ONEM : report d’un rendez-vous",
     "fichier": "Lettre-ONEM",
     "desc": "Prévenir que vous ne pouvez pas venir à une convocation.",
     "dest": "Office national de l’Emploi (ONEM)\nBureau de {bureau}",
     "champs": [
      {
       "k": "bureau",
       "l": "Bureau du chômage (ville)",
       "ph": "Mons"
      },
      {
       "k": "niss",
       "l": "Numéro de registre national"
      },
      {
       "k": "date",
       "l": "Date du rendez-vous prévu"
      },
      {
       "k": "raison",
       "l": "Pourquoi vous ne pouvez pas venir",
       "multi": true
      }
     ],
     "objet": "Demande de report de l’entretien du {date}[[ — n° national {niss}]]",
     "corps": [
      "J’ai bien reçu votre convocation pour un entretien le {date}.",
      "Malheureusement, je ne pourrai pas m’y présenter pour la raison suivante : {raison}",
      "Je joins à ce courrier la preuve de cet empêchement et vous prie de bien vouloir me proposer une nouvelle date."
     ]
    },
    {
     "id": "spf-delai",
     "organisme": "SPF Finances",
     "nom": "Impôts : demande de plan de paiement",
     "fichier": "Plan-paiement-impots",
     "desc": "Payer ses impôts en plusieurs fois (SPF Finances).",
     "dest": "SPF Finances\nCentre Perception de {centre}",
     "champs": [
      {
       "k": "centre",
       "l": "Centre de perception (indiqué sur l’avertissement-extrait de rôle)"
      },
      {
       "k": "article",
       "l": "Numéro d’article ou référence de l’avertissement"
      },
      {
       "k": "montant",
       "l": "Montant à payer"
      },
      {
       "k": "proposition",
       "l": "Votre proposition (ex. : 100 € par mois)"
      },
      {
       "k": "situation",
       "l": "Pourquoi vous ne pouvez pas tout payer en une fois",
       "multi": true
      }
     ],
     "objet": "Demande de plan de paiement[[ — article {article}]]",
     "corps": [
      "J’ai bien reçu l’avertissement-extrait de rôle[[ portant sur un montant de {montant}]].",
      "{situation}",
      "Je vous demande donc de m’accorder un plan de paiement[[ de {proposition}]], et de ne pas appliquer de frais de recouvrement tant que je respecte ce plan.",
      "Je vous remercie pour votre compréhension."
     ]
    },
    {
     "id": "commune-adresse",
     "organisme": "Commune",
     "nom": "Commune : changement d’adresse",
     "fichier": "Changement-adresse",
     "desc": "Déclarer votre nouvelle adresse au service population.",
     "dest": "Administration communale de {commune}\nService population",
     "champs": [
      {
       "k": "commune",
       "l": "Votre nouvelle commune",
       "ph": "Boussu"
      },
      {
       "k": "ancienne",
       "l": "Votre ancienne adresse",
       "multi": true
      },
      {
       "k": "date",
       "l": "Date du déménagement"
      },
      {
       "k": "personnes",
       "l": "Personnes qui déménagent avec vous (une par ligne)",
       "multi": true
      }
     ],
     "objet": "Déclaration de changement d’adresse",
     "corps": [
      "Je vous informe que je me suis installé(e) à l’adresse indiquée ci-dessus[[ depuis le {date}]].",
      "[[Mon ancienne adresse était : {ancienne}]]",
      "[[Les personnes suivantes déménagent avec moi : {personnes}]]",
      "Je reste à votre disposition pour la visite de l’agent de quartier et vous remercie de bien vouloir enregistrer ce changement."
     ]
    },
    {
     "id": "proprio-reparations",
     "organisme": "Propriétaire",
     "nom": "Propriétaire : demande de réparations",
     "fichier": "Reparations-logement",
     "desc": "Signaler un problème dans le logement (humidité, chauffage…).",
     "champs": [
      {
       "k": "dest",
       "l": "Votre propriétaire (nom et adresse)",
       "multi": true
      },
      {
       "k": "probleme",
       "l": "Le problème, en quelques phrases",
       "multi": true
      },
      {
       "k": "depuis",
       "l": "Depuis quand ?",
       "ph": "le 1er novembre"
      }
     ],
     "objet": "Demande de réparations dans le logement",
     "corps": [
      "Je vous écris au sujet du logement que je loue chez vous.",
      "{probleme}[[ Ce problème existe depuis {depuis}.]]",
      "Ces réparations sont à la charge du propriétaire. Je vous demande donc de faire le nécessaire dans un délai raisonnable, et au plus tard dans les trente jours.",
      "Je vous remercie de me prévenir de la date de passage de l’entreprise."
     ]
    },
    {
     "id": "proprio-garantie",
     "organisme": "Propriétaire",
     "nom": "Propriétaire : rendre la garantie locative",
     "fichier": "Garantie-locative",
     "desc": "Demander la libération de la garantie après le départ.",
     "champs": [
      {
       "k": "dest",
       "l": "Votre ancien propriétaire (nom et adresse)",
       "multi": true
      },
      {
       "k": "logement",
       "l": "Adresse du logement quitté"
      },
      {
       "k": "date",
       "l": "Date de l’état des lieux de sortie"
      },
      {
       "k": "compte",
       "l": "Votre numéro de compte (IBAN)"
      }
     ],
     "objet": "Libération de la garantie locative",
     "corps": [
      "J’ai quitté le logement situé {logement}[[ ; l’état des lieux de sortie a eu lieu le {date}]].",
      "Je vous demande de bien vouloir signer l’accord de libération de la garantie locative, afin qu’elle me soit remboursée[[ sur le compte {compte}]].",
      "Je vous remercie de me répondre dans les quinze jours."
     ]
    },
    {
     "id": "energie-plan",
     "organisme": "Énergie",
     "nom": "Énergie : demande de plan de paiement",
     "fichier": "Plan-paiement-energie",
     "desc": "Payer une facture de gaz, d’électricité ou d’eau en plusieurs fois.",
     "champs": [
      {
       "k": "dest",
       "l": "Votre fournisseur (nom et adresse)",
       "multi": true
      },
      {
       "k": "client",
       "l": "Numéro de client"
      },
      {
       "k": "facture",
       "l": "Numéro ou date de la facture"
      },
      {
       "k": "montant",
       "l": "Montant de la facture"
      },
      {
       "k": "proposition",
       "l": "Votre proposition (ex. : 50 € par mois)"
      }
     ],
     "objet": "Demande de plan de paiement[[ — client n° {client}]]",
     "corps": [
      "J’ai bien reçu votre facture[[ {facture}]][[ d’un montant de {montant}]].",
      "Ma situation ne me permet pas de la payer en une seule fois. Je vous demande donc un plan de paiement raisonnable[[ : {proposition}]].",
      "Si nécessaire, je demanderai aussi l’aide du CPAS de ma commune.",
      "Je vous remercie de me confirmer votre accord par écrit."
     ]
    },
    {
     "id": "ecole-absence",
     "organisme": "École",
     "nom": "École : justifier une absence",
     "fichier": "Absence-ecole",
     "desc": "Mot d’excuse pour l’absence de votre enfant.",
     "dest": "Direction de l’école {ecole}",
     "champs": [
      {
       "k": "ecole",
       "l": "Nom de l’école"
      },
      {
       "k": "enfant",
       "l": "Prénom et nom de l’enfant"
      },
      {
       "k": "classe",
       "l": "Classe"
      },
      {
       "k": "dates",
       "l": "Dates d’absence",
       "ph": "du 4 au 6 décembre"
      },
      {
       "k": "raison",
       "l": "Raison de l’absence",
       "ph": "maladie"
      }
     ],
     "objet": "Absence de {enfant}[[ ({classe})]]",
     "corps": [
      "Je vous informe que mon enfant {enfant}[[, élève en {classe},]] a été absent(e) {dates}[[ pour la raison suivante : {raison}]].",
      "Si l’absence dépasse trois jours, le certificat médical est joint à ce courrier.",
      "Je vous remercie de bien vouloir excuser cette absence."
     ]
    }
   ]
  }/*FIN*/;
  const CLE_CACHE = 'plume-courriers-be';
  const FICHIER = 'js/modeles-courriers.json';

  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const vide = v => !String(v == null ? '' : v).trim();

  /** Remplace {champ} ; retire les blocs [[ … ]] dont un champ est vide. Renvoie du texte brut. */
  function remplir(modele, valeurs) {
    const v = valeurs || {};
    const sansBlocs = String(modele || '').replace(/\[\[([\s\S]*?)\]\]/g, (m, bloc) => {
      const champs = [...bloc.matchAll(/\{(\w+)\}/g)].map(x => x[1]);
      return champs.some(k => vide(v[k])) ? '' : bloc;
    });
    return sansBlocs.replace(/\{(\w+)\}/g, (m, k) => String(v[k] == null ? '' : v[k]).trim());
  }
  /** Texte brut → HTML sûr (retours à la ligne conservés) */
  const enHtml = t => esc(t).replace(/\n/g, '<br>');

  /** Un modèle est-il utilisable ? (données venues du réseau : on vérifie tout) */
  function valide(d) {
    const txt = x => typeof x === 'string' && x.length < 4000;
    return !!d && txt(d.id) && /^[\w-]{2,60}$/.test(d.id) && txt(d.nom) && txt(d.fichier) && txt(d.objet) &&
      (d.desc == null || txt(d.desc)) && (d.dest == null || txt(d.dest)) && (d.organisme == null || txt(d.organisme)) &&
      Array.isArray(d.corps) && d.corps.length > 0 && d.corps.every(txt) &&
      Array.isArray(d.champs) && d.champs.every(c => c && txt(c.k) && /^\w+$/.test(c.k) && txt(c.l) && (c.ph == null || txt(c.ph)));
  }
  /** Bibliothèque complète valide : { version, courriers } ; sinon null */
  function nettoyer(lib) {
    if (!lib || typeof lib !== 'object' || !Number.isFinite(lib.version) || !Array.isArray(lib.courriers)) return null;
    const courriers = lib.courriers.filter(valide);
    return courriers.length ? { version: lib.version, courriers } : null;
  }
  /** Garde la bibliothèque la plus récente parmi plusieurs sources (embarquée, cache, site) */
  function plusRecente(...libs) {
    return libs.map(nettoyer).filter(Boolean).reduce((a, b) => (!a || b.version > a.version ? b : a), null);
  }

  /** Corps HTML de la lettre (sans l'en-tête expéditeur / destinataire, ajouté par Modeles.lettre) */
  function corpsHtml(def, v) {
    return def.corps.map(p => remplir(p, v)).filter(p => p.trim())
      .map(p => `<p style="text-align:justify">${enHtml(p)}</p>`).join('');
  }
  /** Modèle au format de js/modeles.js : { id, nom, fichier, desc, champs, html(v) } */
  function versModele(def, lettre) {
    const EXP = [{ k: 'nom', l: 'Vos prénom et nom' }, { k: 'adresse', l: 'Votre adresse (rue, code postal, localité)', multi: true }];
    const LIEU = { k: 'lieu', l: 'Ville où vous écrivez', ph: 'Boussu' };
    const propres = def.champs.map(c => ({ k: c.k, l: c.l, multi: !!c.multi, ph: c.ph || '' }));
    const aDest = def.dest != null || propres.some(c => c.k === 'dest');
    const champs = [...EXP, ...(aDest ? [] : [{ k: 'dest', l: 'Destinataire (nom et adresse)', multi: true }]), ...propres.filter(c => c.k !== 'lieu'), LIEU]
      .filter((c, i, t) => t.findIndex(x => x.k === c.k) === i);
    return {
      id: 'be-' + def.id, nom: def.nom, fichier: def.fichier, desc: def.desc || '', organisme: def.organisme || 'Autres', champs, belge: true,
      html: v => {
        const val = { ...v };
        if (def.dest != null) val.dest = remplir(def.dest, val);
        return lettre(val, remplir(def.objet, val), corpsHtml(def, val));
      }
    };
  }

  let courante = nettoyer(EMBARQUE);
  /** Lit le cache puis, si permis, le site de Plume ; garde toujours la version la plus récente. */
  async function charger({ url, delai = 5000, reseau = true } = {}) {
    let cache = null;
    try { cache = JSON.parse(root.localStorage.getItem(CLE_CACHE) || 'null'); } catch (e) { cache = null; }
    courante = plusRecente(courante, EMBARQUE, cache);
    if (!reseau || typeof fetch !== 'function') return courante;
    // Plume en ligne : le fichier du site lui-même (toujours le plus récent) ;
    // applications installées (bureau, téléphone) : le même fichier, lu sur le site de Plume
    const A = typeof App !== 'undefined' ? App : root.App;   // App : const globale, absente de window
    const installee = !!(root.plumeDesktop || (root.Native && root.Native.on));
    const cible = url || (installee && A && A.ONLINE ? A.ONLINE : '') + FICHIER;
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const t = setTimeout(() => ctl && ctl.abort(), delai);
      const r = await fetch(cible, { cache: 'no-cache', signal: ctl ? ctl.signal : undefined });
      clearTimeout(t);
      const lib = r.ok ? nettoyer(await r.json()) : null;
      if (lib && lib.version > courante.version) {
        courante = lib;
        try { root.localStorage.setItem(CLE_CACHE, JSON.stringify(lib)); } catch (e) { /* stockage plein */ }
      }
    } catch (e) { /* hors ligne : la copie embarquée ou le cache suffisent */ }
    return courante;
  }
  /** Modèles prêts pour la fenêtre « Écrire une lettre » */
  function modeles(lettre) { return (courante ? courante.courriers : []).map(d => versModele(d, lettre)); }

  const api = { EMBARQUE, FICHIER, remplir, valide, nettoyer, plusRecente, corpsHtml, versModele, charger, modeles, get version() { return courante ? courante.version : 0; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CourriersBE = api;
})(typeof window !== 'undefined' ? window : globalThis);
