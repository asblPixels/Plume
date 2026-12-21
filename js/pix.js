/* Pix, la mascotte-assistante de Plume : une astuce à la fois, dans un coin de l'écran.
   Désactivé par défaut : il ne s'affiche que si vous l'activez (Aide › Astuces de Pix). */
'use strict';
const Pix = (() => {
  const CLE = 'plume-pix';
  const ASTUCES = [
    'Ctrl+B met le mot en gras, Ctrl+I en italique, Ctrl+Z annule la dernière action.',
    'Cliquez sur Dicter puis dites « virgule » ou « point » : la dictée reste sur votre appareil.',
    'Révision › Traduire le document : la traduction reste sur votre appareil et l’original n’est pas modifié.',
    'Sélectionnez un passage puis faites un clic droit : « Traduire la sélection ».',
    'Fichier › Enregistrer la copie allégée : un PDF assez léger pour un e-mail.',
    'Alt+Q ouvre la recherche : tapez ce que vous voulez faire, par exemple « marge ».'
  ];
  // Animation douce de Pix (une seule fois, et désactivée si l'utilisateur réduit les animations)
  function animer() {
    if (document.getElementById('pix-style')) return;
    const st = document.createElement('style'); st.id = 'pix-style';
    st.textContent =
      '@keyframes pix-flotte{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}' +
      '@keyframes pix-salue{0%,100%{transform:perspective(320px) rotateY(-14deg) rotate(0)}50%{transform:perspective(320px) rotateY(14deg) rotate(-2deg)}}' +
      '@keyframes pix-cligne{0%,91%,100%{opacity:0}93%,95%{opacity:1}97%{opacity:0}}' +
      '.pix-corps{position:relative;display:inline-block;flex:none;width:64px;height:64px;transform-origin:50% 90%;filter:drop-shadow(2px 4px 3px rgba(0,0,0,.25));animation:pix-salue 6s ease-in-out infinite}' +
      '.pix-img{display:block;width:64px;height:64px;animation:pix-flotte 2.6s ease-in-out infinite}' +
      '.pix-oeil{position:absolute;left:16%;top:16%;width:56%;height:30%;background:#0c1d26;border-radius:4px;opacity:0;animation:pix-cligne 4.5s infinite}' +
      '@media (prefers-reduced-motion: reduce){.pix-corps,.pix-img,.pix-oeil{animation:none}}';
    document.head.append(st);
  }
  // Pix animé (yeux-écran et balancement), réutilisé dans la carte et dans l'accueil
  function visage() {
    animer();
    return el('span', { class: 'pix-corps' }, [el('img', { src: 'artwork/pix.png', alt: 'Pix', class: 'pix-img', width: 64, height: 64 }), el('span', { class: 'pix-oeil', 'aria-hidden': 'true' })]);
  }
  let rang = 0, carte = null, minuteur = null;
  const actif = () => localStorage.getItem(CLE) === 'on';

  function fermer() { carte?.remove(); carte = null; clearTimeout(minuteur); }

  function montrer() {
    fermer();
    animer();
    const t = s => (typeof Langue !== 'undefined' ? Langue.t(s) : s);
    const texte = el('p', { style: { margin: '0 0 10px', lineHeight: '1.4' } }, [t(ASTUCES[rang % ASTUCES.length])]);
    const suivante = el('button', { type: 'button', style: { marginRight: '8px' }, onclick: () => { rang++; montrer(); } }, [t('Astuce suivante')]);
    const desactiver = el('button', { type: 'button', onclick: () => { localStorage.setItem(CLE, 'off'); fermer(); } }, [t('Désactiver Pix')]);
    carte = el('div', { role: 'status', 'aria-live': 'polite', style: {
      position: 'fixed', right: '16px', bottom: '40px', zIndex: 9000, width: '320px', display: 'flex', gap: '12px',
      background: '#fff', color: '#1d2433', border: '1px solid #c9ced8', borderRadius: '10px',
      boxShadow: '0 8px 24px rgba(0,0,0,.2)', padding: '12px', font: 'inherit'
    } }, [
      visage(),
      el('div', {}, [texte, suivante, desactiver])
    ]);
    document.body.append(carte);
  }

  // Accueil de configuration : réglages conseillés, expliqués simplement. Fermable, et au choix à chaque démarrage.
  const ACCUEIL = 'plume-pix-accueil';
  async function accueil() {
    animer();
    const t = s => (typeof Langue !== 'undefined' ? Langue.t(s) : s);
    const p = Prefs.lire();
    const choix = (nom, options, defaut) => el('div', { role: 'radiogroup', 'aria-label': t(nom), style: { margin: '4px 0 12px' } },
      options.map(([v, lib, aide]) => el('label', { style: { display: 'block', margin: '6px 0' } }, [
        el('input', { type: 'radio', name: nom, value: v, ...(v === defaut ? { checked: true } : {}) }), ' ',
        el('b', {}, [t(lib)]), v === defaut ? el('span', { style: { color: '#0b6e4f' } }, [' ' + t('(recommandé)')]) : null,
        el('div', { style: { marginLeft: '24px', color: '#5b6577', fontSize: '0.92em' } }, [t(aide)])
      ])));
    const radios = {
      taille: choix('Taille de l’interface', [['normale', 'Normale', 'La plus compacte, adaptée à la plupart des écrans.'], ['grande', 'Grande', 'Plus facile à lire si vous voyez mal de près.']], p.taille === 'grande' ? 'grande' : 'normale'),
      theme: choix('Couleurs', [['light', 'Fond clair', 'Le plus lisible pour la plupart des personnes.'], ['dark', 'Fond sombre', 'Plus doux pour les yeux le soir.']], document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
      langue: choix('Langue du correcteur et de l’OCR', [['fr-en', 'Français et anglais', 'Correction et reconnaissance de texte dans les deux langues.'], ['fr', 'Français seulement', 'Si vous n’écrivez qu’en français.']], p.langue === 'fr' ? 'fr' : 'fr-en')
    };
    const encore = el('input', { type: 'checkbox', checked: localStorage.getItem(ACCUEIL) !== 'off' });
    const corps = el('div', {}, [
      el('div', { style: { display: 'flex', gap: '14px', alignItems: 'center', marginBottom: '8px' } }, [visage(), el('p', { style: { margin: '0' } }, [t('Bienvenue ! Pix vous propose quelques réglages conseillés. Vous pourrez tout changer plus tard dans Fichier › Options.')])]),
      radios.taille, radios.theme, radios.langue,
      el('label', { style: { display: 'block', marginTop: '8px' } }, [encore, ' ', t('Afficher cet accueil à chaque démarrage')])
    ]);
    await dialog({ title: t('Bienvenue avec Pix'), width: 560, body: corps, buttons: [
      { label: t('Plus tard'), cancel: true, value: null },
      { label: t('Appliquer mes choix'), primary: true, value: 'ok', onClick: () => {
        const v = nom => corps.querySelector(`input[name="${nom}"]:checked`)?.value;
        Prefs.set('taille', v('Taille de l’interface') || 'normale');
        Prefs.set('langue', v('Langue du correcteur et de l’OCR') || 'fr-en');
        const th = v('Couleurs') || 'light';
        localStorage.setItem('plume-theme', th); App.applyTheme(th);
      } }
    ] });
    localStorage.setItem(ACCUEIL, encore.checked ? 'on' : 'off');
  }
  function attendre() { if (document.querySelector('.dlg')) setTimeout(attendre, 1500); else accueil(); }

  return {
    // Aide › Astuces de Pix : active ou désactive l'assistant
    basculer() {
      localStorage.setItem(CLE, actif() ? 'off' : 'on');
      if (actif()) montrer(); else fermer();
    },
    // Au démarrage, seulement si l'utilisateur l'a activé
    demarrer() { if (localStorage.getItem(ACCUEIL) !== 'off') setTimeout(attendre, 3000); else if (actif()) minuteur = setTimeout(montrer, 6000); },
    accueil,
    astuces: ASTUCES
  };
})();
window.addEventListener('load', () => Pix.demarrer());
