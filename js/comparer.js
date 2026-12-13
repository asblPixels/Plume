/* =====================================================================
   Plume — comparaison de deux documents (feuille de route V9-07)
   Word, OpenDocument, RTF, PDF ou texte : le texte des deux versions est
   comparé mot à mot, sur l'appareil. Les ajouts sont surlignés en vert,
   les suppressions en rouge barré. Le rapport s'enregistre en HTML ou en PDF.
   ===================================================================== */
(function (root) {
  'use strict';
  const LIMITE = 4e6;   // cases du tableau de comparaison (≈ 16 Mo) ; au-delà, comparaison par lignes d'abord

  /** Mots avec leurs espaces : « Bonjour, » « le\n » … ; les retours à la ligne restent des repères */
  const mots = t => String(t || '').replace(/\r/g, '').match(/\n|[^\s]+[^\S\n]*|[^\S\n]+/g) || [];
  const cle = m => (m === '\n' ? '\n' : m.trim() || ' ');

  /** Plus longue sous-suite commune : liste d'opérations [['=', i, j] | ['-', i] | ['+', j]] */
  function lcs(A, B) {
    const n = A.length, m = B.length, T = new Uint32Array((n + 1) * (m + 1)), W = m + 1;
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      T[i * W + j] = A[i] === B[j] ? T[(i + 1) * W + j + 1] + 1 : Math.max(T[(i + 1) * W + j], T[i * W + j + 1]);
    const ops = []; let i = 0, j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { ops.push(['=', i++, j++]); }
      else if (T[(i + 1) * W + j] >= T[i * W + j + 1]) ops.push(['-', i++]);
      else ops.push(['+', j++]);
    }
    while (i < n) ops.push(['-', i++]);
    while (j < m) ops.push(['+', j++]);
    return ops;
  }
  /** Compare deux suites de clés ; au-delà de LIMITE, par lignes puis mot à mot dans les lignes changées */
  function comparerCles(A, B) {
    let d = 0; while (d < A.length && d < B.length && A[d] === B[d]) d++;
    let f = 0; while (f < A.length - d && f < B.length - d && A[A.length - 1 - f] === B[B.length - 1 - f]) f++;
    const a = A.slice(d, A.length - f), b = B.slice(d, B.length - f);
    let milieu;
    if ((a.length + 1) * (b.length + 1) <= LIMITE) milieu = lcs(a, b);
    else {
      // trop long : on aligne d'abord les lignes, puis on compare mot à mot les blocs de lignes différents
      const lignes = s => { const out = [[]]; s.forEach((k, i) => { out[out.length - 1].push(i); if (k === '\n') out.push([]); }); return out.filter(l => l.length); };
      const LA = lignes(a), LB = lignes(b), ka = LA.map(l => l.map(i => a[i]).join('')), kb = LB.map(l => l.map(i => b[i]).join(''));
      const opsL = (ka.length + 1) * (kb.length + 1) <= LIMITE ? lcs(ka, kb) : [...ka.map((x, i) => ['-', i]), ...kb.map((x, j) => ['+', j])];
      milieu = [];
      for (const o of opsL) {
        if (o[0] === '=') LA[o[1]].forEach((ia, k) => milieu.push(['=', ia, LB[o[2]][k]]));
        else if (o[0] === '-') LA[o[1]].forEach(ia => milieu.push(['-', ia]));
        else LB[o[1]].forEach(jb => milieu.push(['+', jb]));
      }
    }
    const ops = [];
    for (let k = 0; k < d; k++) ops.push(['=', k, k]);
    for (const o of milieu) ops.push(o[0] === '=' ? ['=', o[1] + d, o[2] + d] : o[0] === '-' ? ['-', o[1] + d] : ['+', o[1] + d]);
    for (let k = 0; k < f; k++) ops.push(['=', A.length - f + k, B.length - f + k]);
    return ops;
  }

  /**
   * Différences mot à mot entre deux textes : [{ t: '=' | '-' | '+', v: texte }]
   * (morceaux consécutifs regroupés ; un passage remplacé donne « - » puis « + »).
   */
  function diff(avant, apres) {
    const ta = mots(avant), tb = mots(apres);
    const ops = comparerCles(ta.map(cle), tb.map(cle));
    const out = [];
    const pousser = (t, v) => { const d = out[out.length - 1]; if (d && d.t === t) d.v += v; else out.push({ t, v }); };
    // dans un passage modifié, les suppressions passent avant les ajouts (plus lisible)
    let del = '', add = '';
    const vider = () => { if (del) pousser('-', del); if (add) pousser('+', add); del = add = ''; };
    for (const o of ops) {
      if (o[0] === '=') { vider(); pousser('=', tb[o[2]]); }
      else if (o[0] === '-') del += ta[o[1]];
      else add += tb[o[1]];
    }
    vider();
    return out;
  }
  /** Nombre de mots ajoutés et supprimés */
  function stats(d) {
    const n = s => (s.match(/[^\s]+/g) || []).length;
    return { ajouts: d.filter(x => x.t === '+').reduce((s, x) => s + n(x.v), 0), suppressions: d.filter(x => x.t === '-').reduce((s, x) => s + n(x.v), 0), identique: d.every(x => x.t === '=') };
  }

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const STYLE_AJOUT = 'background:#C6EFCE;color:#006100;text-decoration:underline';
  const STYLE_SUPPR = 'background:#FFC7CE;color:#9C0006;text-decoration:line-through';
  /** Différences en HTML : un paragraphe par ligne, ajouts et suppressions colorés (utilisable dans un document Plume) */
  function differencesHtml(d) {
    const lignes = [[]];
    for (const x of d) x.v.split('\n').forEach((morceau, i) => { if (i) lignes.push([]); if (morceau) lignes[lignes.length - 1].push({ t: x.t, v: morceau }); });
    return lignes.map(l => '<p>' + (l.map(x => x.t === '=' ? esc(x.v)
      : `<span class="${x.t === '+' ? 'cmp-ajout' : 'cmp-suppr'}" style="${x.t === '+' ? STYLE_AJOUT : STYLE_SUPPR}">${esc(x.v)}</span>`).join('') || '<br>') + '</p>').join('');
  }
  /** Rapport complet (page HTML autonome) */
  function rapportHtml(d, { avant = 'Document d’origine', apres = 'Document modifié', date = new Date() } = {}) {
    const s = stats(d);
    const quand = date.toLocaleString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const resume = s.identique ? 'Les deux documents ont le même texte.' : `${s.ajouts} mot${s.ajouts > 1 ? 's' : ''} ajouté${s.ajouts > 1 ? 's' : ''}, ${s.suppressions} mot${s.suppressions > 1 ? 's' : ''} supprimé${s.suppressions > 1 ? 's' : ''}.`;
    return `<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><title>Comparaison — ${esc(apres)}</title>
<style>body{font:15px/1.6 Calibri,Arial,sans-serif;max-width:820px;margin:32px auto;padding:0 20px;color:#1b1f24}h1{font-size:22px;margin:0 0 6px}.meta{color:#555;margin:0 0 4px}.legende span{padding:1px 6px;border-radius:3px;margin-right:10px}.texte{margin-top:18px;padding:18px 22px;border:1px solid #d0d7de;border-radius:8px;white-space:normal}</style></head>
<body><h1>Comparaison de documents</h1>
<p class="meta">Avant : <b>${esc(avant)}</b><br>Après : <b>${esc(apres)}</b><br>Rapport créé par Plume le ${esc(quand)}, sur cet appareil.</p>
<p class="meta"><b>${esc(resume)}</b></p>
<p class="legende"><span style="${STYLE_AJOUT}">texte ajouté</span><span style="${STYLE_SUPPR}">texte supprimé</span></p>
<div class="texte">${differencesHtml(d)}</div></body></html>\n`;
  }

  /* ---------- Lecture des fichiers ---------- */
  /** Texte d'un fragment HTML : un retour à la ligne par paragraphe, titre, élément de liste ou ligne de tableau */
  function texteDeHtml(html) {
    const t = root.document.createElement('template');
    t.innerHTML = typeof stripActive === 'function' ? stripActive(html) : html;
    const c = t.content;
    c.querySelectorAll('.pl-pagebreak, .pl-sect, .pl-comment-mark, script, style').forEach(e => e.remove());
    c.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
    c.querySelectorAll('td, th').forEach(e => e.append(' '));
    c.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6, tr, div, blockquote, pre').forEach(e => e.append('\n'));
    return c.textContent.replace(/​/g, '').replace(/[^\S\n]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  /** Texte d'un fichier : Word, OpenDocument, RTF, HTML, PDF, texte… (lu sur l'appareil) */
  async function texteFichier(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['txt', 'text', 'md', 'markdown', 'csv'].includes(ext)) return (await file.text()).replace(/\r/g, '');
    const r = await Formats.open(file, { registerImage: () => '' });
    if (r.pdfBytes) return texteDeHtml((await Formats.importPdf(r.pdfBytes.buffer.slice(r.pdfBytes.byteOffset, r.pdfBytes.byteOffset + r.pdfBytes.byteLength))).html);
    return texteDeHtml(r.html || '');
  }
  const texteOuvert = () => texteDeHtml(Ed.editor.innerHTML);

  /* ---------- Interface ---------- */
  const ACCEPT = '.docx,.docm,.doc,.odt,.rtf,.txt,.md,.html,.htm,.pdf';
  function choixFichier(cls, titre) {
    const E = root.el, input = E('input', { type: 'file', accept: ACCEPT, class: cls + '-input', hidden: true });
    const nom = E('span', { class: 'cmp-nom' }, ['Aucun fichier choisi']);
    const bloc = E('div', { class: 'cmp-choix ' + cls }, [E('b', {}, [titre]), E('div', { class: 'cmp-ligne' }, [
      E('button', { type: 'button', class: 'btn cmp-parcourir', onclick: () => input.click() }, [root.icon('folder-open'), ' Choisir un fichier…']), nom, input])]);
    input.addEventListener('change', () => { nom.textContent = input.files[0] ? input.files[0].name : 'Aucun fichier choisi'; bloc.dispatchEvent(new Event('choisi')); });
    return { bloc, input, nom };
  }
  /** Fenêtre : choisir les deux versions, puis afficher les différences */
  async function ouvrir() {
    const E = root.el;
    const avant = choixFichier('cmp-avant', 'Version d’origine (avant)');
    const apres = choixFichier('cmp-apres', 'Version modifiée (après)');
    const docOuvert = typeof Ed !== 'undefined' && Ed.editor && !(root.PdfEditor && PdfEditor.active);
    const radioDoc = E('input', { type: 'radio', name: 'cmpApres', value: 'doc', class: 'cmp-radio-doc', checked: docOuvert || null, disabled: !docOuvert || null });
    const radioFic = E('input', { type: 'radio', name: 'cmpApres', value: 'fichier', class: 'cmp-radio-fichier', checked: !docOuvert || null });
    apres.bloc.addEventListener('choisi', () => { radioFic.checked = true; });
    const nomOuvert = (() => { try { return App.name(); } catch (e) { return 'Document ouvert'; } })();
    apres.bloc.insertBefore(E('label', { class: 'cmp-opt' }, [radioDoc, ' Le document ouvert : ', E('b', {}, [nomOuvert])]), apres.bloc.children[1]);
    apres.bloc.insertBefore(E('label', { class: 'cmp-opt' }, [radioFic, ' Un autre fichier :']), apres.bloc.children[2]);
    const ok = await root.dialog({ title: 'Comparer deux documents', width: 600, body: E('div', { class: 'comparer' }, [
      E('p', { class: 'pb-note' }, ['Plume compare le texte des deux versions, mot à mot, sur cet appareil : les ajouts sont surlignés en vert, les suppressions en rouge barré. Word, OpenDocument, PDF ou texte.']),
      avant.bloc, apres.bloc]),
    buttons: [{ label: 'Annuler', value: false }, { label: 'Comparer', primary: true, value: true, onClick: () => {
      if (!avant.input.files[0]) { root.toast('Choisissez d’abord la version d’origine.'); return false; }
      if (radioFic.checked && !apres.input.files[0]) { root.toast('Choisissez la version modifiée, ou le document ouvert.'); return false; }
    } }] });
    if (!ok) return null;
    try {
      const fa = avant.input.files[0], fb = radioFic.checked ? apres.input.files[0] : null;
      const [ta, tb] = await Promise.all([texteFichier(fa), fb ? texteFichier(fb) : texteOuvert()]);
      return afficher(ta, tb, { avant: fa.name, apres: fb ? fb.name : nomOuvert });
    } catch (e) {
      console.error(e);
      root.dialog({ title: 'Comparaison impossible', body: `<p>Un des documents n’a pas pu être lu.</p><p style="color:var(--ui-fg-2)">${esc(e.userMessage ? e.userMessage.replace(/<[^>]+>/g, ' ') : e.message || String(e))}</p>`, buttons: [{ label: 'OK', primary: true }] });
      return null;
    }
  }
  /** Fenêtre de résultat + export du rapport */
  function afficher(ta, tb, noms) {
    const E = root.el, d = diff(ta, tb), s = stats(d), nomFichier = 'Comparaison-' + String(noms.apres || 'document').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_');
    const resume = s.identique ? 'Les deux documents ont le même texte.' : `${s.ajouts} mot${s.ajouts > 1 ? 's' : ''} ajouté${s.ajouts > 1 ? 's' : ''}, ${s.suppressions} mot${s.suppressions > 1 ? 's' : ''} supprimé${s.suppressions > 1 ? 's' : ''}.`;
    const corps = E('div', { class: 'comparer-res' }, [
      E('p', { class: 'cmp-resume' }, [E('b', {}, [resume]), E('br'), E('small', {}, [`Avant : ${noms.avant} — Après : ${noms.apres}`])]),
      E('p', { class: 'cmp-legende' }, [E('span', { class: 'cmp-ajout' }, ['texte ajouté']), ' ', E('span', { class: 'cmp-suppr' }, ['texte supprimé'])]),
      E('div', { class: 'cmp-vue', html: differencesHtml(d) })
    ]);
    const rapport = () => rapportHtml(d, noms);
    root.dialog({ title: 'Différences entre les documents', width: 820, body: corps, buttons: [
      { label: 'Rapport HTML', keepOpen: true, onClick: () => { root.downloadBlob(new Blob([rapport()], { type: 'text/html;charset=utf-8' }), nomFichier + '.html'); } },
      { label: 'Rapport PDF', value: 'pdf', onClick: async () => {
        const html = rapport().replace(/^[\s\S]*<body>/, '').replace(/<\/body>[\s\S]*$/, '').replace(/<p class="legende">/, '<p>').replace(/<div class="texte">/, '<div>');
        await App.newDoc({ name: nomFichier, html });
        App.saveAs('pdf');
      } },
      { label: 'Fermer', primary: true, value: true }] });
    return { diff: d, stats: s };
  }

  const api = { mots, diff, stats, differencesHtml, rapportHtml, texteDeHtml, texteFichier, ouvrir, afficher };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Comparer = api;
})(typeof window !== 'undefined' ? window : globalThis);
