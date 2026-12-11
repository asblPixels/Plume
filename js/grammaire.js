/* =====================================================================
   Plume — relecture grammaticale locale, avec une explication par faute
   Règles françaises courantes, choisies pour se tromper rarement.
   shortcut: liste de règles fixe, pas un analyseur grammatical ; un moteur
   complet (LanguageTool hors ligne) reste à étudier comme composant facultatif.
   ===================================================================== */
(function (root) {
  'use strict';
  const L = '\\p{L}';
  // b() : limites de mot qui tiennent compte des lettres accentuées
  const b = s => new RegExp(`(?<![${L}'’-])${s}(?![${L}'’-])`, 'giu');
  // vraie fin de phrase juste avant : pas « etc. », « M. », ni des points de suspension
  const debutPhrase = (text, i) => /[.!?] $/.test(text.slice(Math.max(0, i - 2), i)) && !/(?:\.\.|(?<![\p{L}])(?:etc|cf|ex|p|M|Mme|art|vol)\.) $/u.test(text.slice(Math.max(0, i - 6), i));
  const RULES = [
    { re: /(?<![\p{L}'’-])(\p{L}+)\s+\1(?![\p{L}'’-])/giu, fix: m => m[1], why: 'Mot répété deux fois de suite.', skip: m => /^(nous|vous|ha|si|très|ne)$/i.test(m[1]) },
    { re: b('si (ils?)'), fix: m => 's’' + m[1], why: '« si » devient « s’ » devant « il » ou « ils ».' },
    { re: b('malgré que'), fix: 'bien que', why: '« Malgré que » est déconseillé : écrivez « bien que » (suivi du subjonctif).' },
    { re: b('pallier à'), fix: 'pallier', why: 'On pallie quelque chose (sans « à ») : « pallier un manque ».' },
    { re: b('au jour d’aujourd’hui|au jour d\'aujourd\'hui'), fix: 'aujourd’hui', why: 'Pléonasme : « aujourd’hui » suffit.' },
    { re: b('comme même'), fix: 'quand même', why: 'L’expression s’écrit « quand même ».' },
    { re: b('en faite'), fix: 'en fait', why: 'L’expression s’écrit « en fait » (du nom « un fait »).' },
    { re: b('quelque soi[te]n?t?'), fix: 'quel que soit', why: 'En deux mots : « quel que soit » (« quelle que soit » au féminin).' },
    { re: b('sa (va|fait|marche|suffit)'), fix: m => 'ça ' + m[1], why: '« Ça » (cela) prend une cédille ; « sa » est un possessif (sa maison).' },
    { re: b('(ont|avaient|auraient) étaient'), fix: m => m[1] + ' été', why: 'Après « avoir », on écrit le participe « été ».' },
    { re: b('je vous pris'), fix: 'je vous prie', why: 'Verbe « prier » au présent : « je vous prie ».' },
    { re: b('salutation distinguées'), fix: 'salutations distinguées', why: 'Accord au pluriel : « salutations distinguées ».' },
    { re: b('c’est à dire|c\'est à dire'), fix: 'c’est-à-dire', why: 'L’expression s’écrit avec des traits d’union : « c’est-à-dire ».' },
    { re: b('voir même'), fix: 'voire', why: '« Voire » (et même) s’écrit avec un e ; « voire » suffit, sans « même ».' },
    { re: b('a (partir|cause|côté|propos|condition) d(e|u|es)'), fix: m => `à ${m[1]} d${m[2]}`, why: 'Préposition « à » avec un accent (on ne peut pas dire « avait »).' },
    { re: b('jusqu’a|jusqu\'a'), fix: 'jusqu’à', why: '« Jusqu’à » prend un accent sur le a.' },
    { re: b('grâce a'), fix: 'grâce à', why: '« Grâce à » prend un accent sur le a.' },
    { re: b('a (votre|vos) disposition'), fix: m => `à ${m[1]} disposition`, why: '« À votre disposition » : préposition « à », avec un accent.' },
    { re: / {2,}/g, fix: ' ', why: 'Plusieurs espaces à la suite : une seule suffit.' },
    { re: / +([,.])(?!\d)/g, fix: m => m[1], why: 'Pas d’espace avant une virgule ou un point.' },
    { re: /([,;])(\p{L})/gu, fix: m => m[1] + ' ' + m[2], why: 'Une espace après la virgule ou le point-virgule.' },
    { re: /(?<=[.!?] )\p{Ll}/gu, fix: m => m[0].toUpperCase(), why: 'Une phrase commence par une majuscule.', skip: m => !debutPhrase(m.input, m.index) }
  ];
  // la correction garde la majuscule du début si le texte d'origine en avait une
  const keepCase = (found, fix) => /^\p{Lu}/u.test(found) && !/^\p{Lu}/u.test(fix) ? fix[0].toUpperCase() + fix.slice(1) : fix;
  function check(text) {
    const out = [];
    for (const r of RULES) {
      r.re.lastIndex = 0;
      for (const m of text.matchAll(r.re)) {
        if (r.skip && r.skip(m)) continue;
        const fix = typeof r.fix === 'function' ? r.fix(m) : r.fix;
        if (fix === m[0]) continue;
        // en début de phrase, la correction prend la majuscule
        const debut = debutPhrase(text, m.index);
        out.push({ index: m.index, length: m[0].length, found: m[0], fix: debut ? fix[0].toUpperCase() + fix.slice(1) : keepCase(m[0], fix), why: r.why });
      }
    }
    // une seule remarque par endroit : la première règle l'emporte
    return out.sort((a, c) => a.index - c.index).filter((x, i, a) => !i || x.index >= a[i - 1].index + a[i - 1].length);
  }
  const api = { RULES, check };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---------- Interface : liste des remarques, Corriger / Ignorer ---------- */
  api.open = function () {
    if (typeof Ed === 'undefined') return;
    const items = [];
    const walker = document.createTreeWalker(Ed.editor, NodeFilter.SHOW_TEXT);
    // shortcut: analyse nœud texte par nœud texte ; une faute à cheval sur deux mises en forme n'est pas vue
    for (let n; (n = walker.nextNode());) for (const f of check(n.data)) items.push({ node: n, ...f });
    const list = el('div', { class: 'gram-list' });
    const body = el('div', {}, [el('p', { class: 'mdl-intro' }, [items.length ? `${items.length} remarque(s). Chaque correction s’annule avec Ctrl+Z. Plume ne voit pas toutes les fautes : relisez aussi vous-même.` : 'Aucune faute courante trouvée. Plume ne voit pas toutes les fautes : relisez aussi vous-même.']), list]);
    const select = it => { const r = document.createRange(); r.setStart(it.node, it.index); r.setEnd(it.node, it.index + it.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); it.node.parentElement.scrollIntoView({ block: 'center' }); };
    // corrections de la fin vers le début d'un même nœud : les positions des remarques précédentes restent justes
    const fix = (it, row) => {
      if (it.node.data.substr(it.index, it.length) !== it.found) { toast('Le texte a changé : relancez la vérification.'); return; }
      it.node.replaceData(it.index, it.length, it.fix);
      const delta = it.fix.length - it.length;
      items.forEach(o => { if (o !== it && o.node === it.node && o.index > it.index) o.index += delta; });
      row.remove(); Ed.changed();
    };
    for (const it of items) {
      const row = el('div', { class: 'gram-item' }, [
        el('button', { type: 'button', class: 'gram-txt', title: 'Montre ce passage dans le document.', onclick: () => select(it) }, [el('s', {}, [it.found.trim() || '␣']), ' → ', el('b', {}, [it.fix.trim() || '␣']), el('span', {}, [it.why])]),
        el('button', { type: 'button', class: 'btn primary', title: 'Remplace par la correction proposée.', onclick: () => fix(it, row) }, ['Corriger']),
        el('button', { type: 'button', class: 'btn', title: 'Laisse le texte tel quel.', onclick: () => row.remove() }, ['Ignorer'])
      ]);
      list.append(row);
    }
    dialog({ title: 'Relecture : grammaire et typographie', body, width: 620, buttons: [{ label: 'Fermer', primary: true }] });
  };
  root.Grammaire = api;
})(typeof window !== 'undefined' ? window : globalThis);
