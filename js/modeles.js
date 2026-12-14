/* =====================================================================
   Plume — courriers prêts à remplir (grand public)
   On remplit quelques cases, Plume met en page. Rien n'est envoyé :
   le document est créé localement comme n'importe quel nouveau document.
   ===================================================================== */
'use strict';

const Modeles = (() => {
  const today = () => new Date().toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
  const e = s => htmlEsc(String(s || '').trim());
  const lines = s => e(s).replace(/\n/g, '<br>');
  const P = s => `<p style="text-align:justify">${s}</p>`;
  const EXP = [
    { k: 'nom', l: 'Vos prénom et nom' },
    { k: 'adresse', l: 'Votre adresse (rue, code postal, localité)', multi: true }
  ];
  const DEST = [{ k: 'dest', l: 'Destinataire (nom et adresse)', multi: true }];
  // en-tête commun : expéditeur à gauche, destinataire à droite, lieu et date, objet
  const lettre = (v, objet, corps) =>
    `<p><b>${e(v.nom)}</b><br>${lines(v.adresse)}</p><p><br></p>` +
    `<p style="margin-left:240pt">${lines(v.dest)}</p><p><br></p>` +
    `<p style="text-align:right">${e(v.lieu) || 'Boussu'}, le ${today()}</p><p><br></p>` +
    `<p><b>Objet :</b> ${e(objet)}</p><p><br></p><p>Madame, Monsieur,</p>${corps}` +
    P('Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.') +
    `<p><br></p><p style="margin-left:240pt">${e(v.nom)}</p>`;
  const LIEU = { k: 'lieu', l: 'Ville où vous écrivez', ph: 'Boussu' };

  const LIST = [
    {
      id: 'reclamation', nom: 'Lettre de réclamation', fichier: 'Reclamation', desc: 'Un produit, un service ou une facture pose problème.',
      champs: [...EXP, ...DEST, LIEU, { k: 'sujet', l: 'De quoi s’agit-il ? (produit, facture, commande…)' }, { k: 'ref', l: 'Référence (n° de client, de commande ou de facture)' }, { k: 'probleme', l: 'Le problème, en quelques phrases', multi: true }, { k: 'demande', l: 'Ce que vous demandez (remboursement, réparation…)', multi: true }],
      html: v => lettre(v, 'Réclamation — ' + v.sujet + (v.ref ? ' (réf. ' + v.ref + ')' : ''),
        P(`Je me permets de vous écrire au sujet de ${e(v.sujet)}${v.ref ? ' (référence : ' + e(v.ref) + ')' : ''}.`) + P(lines(v.probleme)) +
        P(`En conséquence, je vous demande ${lines(v.demande)}.`) + P('Je vous remercie de me répondre dans un délai de quinze jours.'))
    },
    {
      id: 'resiliation', nom: 'Résiliation d’un contrat', fichier: 'Resiliation', desc: 'Arrêter un abonnement : téléphone, internet, assurance…',
      champs: [...EXP, ...DEST, LIEU, { k: 'contrat', l: 'Quel contrat ? (abonnement internet, assurance…)' }, { k: 'ref', l: 'Numéro de client ou de contrat' }, { k: 'date', l: 'Date de fin souhaitée', ph: 'dès que possible' }],
      html: v => lettre(v, 'Résiliation — ' + v.contrat + (v.ref ? ' (n° ' + v.ref + ')' : ''),
        P(`Par la présente, je vous informe de ma décision de résilier mon contrat « ${e(v.contrat)} »${v.ref ? ', référence ' + e(v.ref) : ''}, avec effet ${e(v.date) || 'dès que possible'}, dans le respect du délai de préavis applicable.`) +
        P('Je vous remercie de m’envoyer une confirmation écrite de cette résiliation ainsi que le décompte final éventuel.'))
    },
    {
      id: 'attestation', nom: 'Attestation sur l’honneur', fichier: 'Attestation', desc: 'Déclarer par écrit qu’une information est exacte.',
      champs: [{ k: 'nom', l: 'Vos prénom et nom' }, { k: 'naissance', l: 'Date de naissance' }, { k: 'adresse', l: 'Votre adresse', multi: true }, LIEU, { k: 'texte', l: 'Ce que vous attestez', multi: true, ph: 'que j’habite à l’adresse ci-dessus depuis le…' }],
      html: v => `<h1 class="title" style="text-align:center">Attestation sur l’honneur</h1><p><br></p>` +
        P(`Je soussigné(e), <b>${e(v.nom)}</b>${v.naissance ? ', né(e) le ' + e(v.naissance) : ''}, domicilié(e) ${lines(v.adresse)},`) +
        P(`atteste sur l’honneur ${lines(v.texte)}.`) +
        P('Je suis informé(e) qu’une fausse déclaration peut entraîner des poursuites.') +
        `<p><br></p><p>Fait à ${e(v.lieu) || 'Boussu'}, le ${today()}.</p><p><br></p><p style="margin-left:240pt">Signature</p>`
    },
    {
      id: 'commune', nom: 'Courrier à la commune', fichier: 'Lettre-commune', desc: 'Demande de document, question, signalement…',
      champs: [...EXP, { k: 'commune', l: 'Quelle commune ?', ph: 'Boussu' }, { k: 'service', l: 'Service (population, urbanisme, travaux…)', ph: 'Service population' }, { k: 'objet', l: 'Objet de votre demande' }, { k: 'texte', l: 'Votre demande, en quelques phrases', multi: true }],
      html: v => lettre({ ...v, lieu: v.commune, dest: `Administration communale de ${v.commune || '…'}\n${v.service || ''}` }, v.objet, P(lines(v.texte)) + P('Je reste à votre disposition pour tout renseignement complémentaire et vous remercie de l’attention portée à ma demande.'))
    },
    {
      id: 'mutuelle', nom: 'Courrier à la mutuelle', fichier: 'Lettre-mutuelle', desc: 'Remboursement, document manquant, changement de situation.',
      champs: [...EXP, { k: 'dest', l: 'Votre mutuelle (nom et adresse)', multi: true }, LIEU, { k: 'niss', l: 'Numéro de registre national ou d’affilié' }, { k: 'objet', l: 'Objet de votre courrier' }, { k: 'texte', l: 'Votre demande, en quelques phrases', multi: true }],
      html: v => lettre(v, v.objet + (v.niss ? ' — n° ' + v.niss : ''), P(lines(v.texte)) + P('Vous trouverez, le cas échéant, les documents justificatifs en annexe.'))
    },
    {
      id: 'cv', nom: 'CV', fichier: 'CV', desc: 'Un CV clair sur une page.',
      champs: [{ k: 'nom', l: 'Vos prénom et nom' }, { k: 'poste', l: 'Poste recherché' }, { k: 'contact', l: 'Ville, e-mail et téléphone' }, { k: 'profil', l: 'Présentez-vous en deux phrases', multi: true }, { k: 'exp', l: 'Expériences (une par ligne)', multi: true }, { k: 'form', l: 'Formations (une par ligne)', multi: true }, { k: 'comp', l: 'Compétences et langues (une par ligne)', multi: true }],
      html: v => {
        const ul = s => '<ul>' + String(s || '').split('\n').filter(x => x.trim()).map(x => `<li>${e(x)}</li>`).join('') + '</ul>';
        return `<h1 class="title">${e(v.nom)}</h1><p class="subtitle">${e(v.poste)}</p><p>${e(v.contact)}</p>` +
          `<h1>Profil</h1><p>${lines(v.profil)}</p><h1>Expérience</h1>${ul(v.exp)}<h1>Formation</h1>${ul(v.form)}<h1>Compétences</h1>${ul(v.comp)}`;
      }
    }
  ];

  /** Choix du courrier, puis formulaire */
  async function choisir() {
    const g = el('div', { class: 'mdl-grid' });
    let choix = null;
    const prendre = (m, ev) => { choix = m; ev.currentTarget.closest('.dlg').querySelector('.dlg-h button').click(); };
    const carte = m => el('button', { class: 'mdl-card', type: 'button', title: m.desc, 'data-modele': m.id, onclick: ev => prendre(m, ev) }, [el('b', {}, [m.nom]), el('span', {}, [m.desc])]);
    for (const m of LIST) g.append(carte(m));
    g.append(el('button', { class: 'mdl-card', type: 'button', title: 'Une lettre libre avec les blocs déjà placés.', onclick: ev => prendre('letter', ev) }, [el('b', {}, ['Lettre libre']), el('span', {}, ['Je préfère écrire moi-même.'])]));
    // V9-01 : démarches belges, regroupées par organisme (bibliothèque mise à jour depuis le site)
    const be = typeof CourriersBE !== 'undefined' ? CourriersBE.modeles(lettre) : [];
    const gBe = el('div', { class: 'mdl-be' });
    for (const org of [...new Set(be.map(m => m.organisme))]) gBe.append(el('h3', { class: 'mdl-org' }, [org]), el('div', { class: 'mdl-grid' }, be.filter(m => m.organisme === org).map(carte)));
    await dialog({ title: 'Écrire une lettre', body: el('div', {}, [el('p', { class: 'mdl-intro' }, ['Choisissez votre courrier. Vous remplissez quelques cases, Plume s’occupe de la mise en page.']), g,
      be.length ? el('h2', { class: 'mdl-titre' }, ['Démarches en Belgique']) : null, be.length ? gBe : null]), buttons: [{ label: 'Annuler', value: null }], width: 760 });
    if (!choix) return false;
    if (choix === 'letter') return App.newDoc('letter');
    return remplir(choix);
  }

  async function remplir(m) {
    const form = el('div', { class: 'mdl-form' });
    const inputs = {};
    for (const c of m.champs) {
      const i = c.multi ? el('textarea', { rows: 3, placeholder: c.ph || '' }) : el('input', { type: 'text', placeholder: c.ph || '' });
      inputs[c.k] = i;
      form.append(el('label', {}, [el('span', {}, [c.l]), i]));
    }
    form.append(el('p', { class: 'mdl-note' }, ['Les cases vides peuvent être complétées ensuite dans le document. Rien n’est envoyé sur internet.']));
    // V8-22 (CDC-P01) : « Créer et enregistrer » écrit et enregistre le courrier en un seul clic
    const ok = await dialog({ title: m.nom, body: form, width: 620, buttons: [{ label: 'Annuler', value: false }, { label: 'Créer et enregistrer', value: 'enregistrer' }, { label: 'Créer mon courrier', primary: true, value: true }] });
    if (!ok) return false;
    const v = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value]));
    const fait = await App.newDoc({ name: m.fichier, html: m.html(v) });
    if (fait && ok === 'enregistrer') await App.save();
    return fait;
  }

  return { LIST, lettre, choisir, remplir };
})();
