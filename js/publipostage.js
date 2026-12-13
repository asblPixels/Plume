/* =====================================================================
   Plume — publipostage : fonctions sans interface (feuille de route V9-05)
   Lecture de la liste (CSV ou texte tabulé), champs tapés dans le texte
   (« {Nom} » ou « «Nom» »), noms des fichiers produits. L'interface
   (onglet Publipostage) est dans js/tools.js (Merge).
   ===================================================================== */
(function (root) {
  'use strict';
  /** Liste CSV : séparateur deviné (; , ou tabulation), guillemets gérés ; { cols, rows } ou null */
  function lireCsv(texte) {
    const lignes = String(texte || '').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    if (lignes.length < 2) return null;
    const l0 = lignes[0];
    const sep = l0.includes('\t') ? '\t' : (l0.split(';').length > l0.split(',').length ? ';' : ',');
    const couper = l => {
      const o = []; let c = '', q = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (q) { if (ch === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
        else if (ch === '"') q = true; else if (ch === sep) { o.push(c); c = ''; } else c += ch;
      }
      o.push(c); return o.map(x => x.trim());
    };
    const cols = couper(l0);
    return { cols, rows: lignes.slice(1).map(couper).map(r => cols.map((x, k) => r[k] || '')) };
  }
  const plat = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  /** Colonne correspondant à un nom de champ (majuscules et accents ignorés) ; -1 si aucune */
  const colonne = (cols, nom) => cols.findIndex(c => plat(c) === plat(nom));
  /**
   * Champs tapés dans un texte : {Nom} ou «Nom» (avec ou sans espaces insécables).
   * Seuls les noms qui existent dans la liste sont retenus. [{ index, longueur, col }]
   */
  function champsDansTexte(texte, cols) {
    const out = [], re = /\{\s*([^{}\n]{1,60}?)\s*\}|«[\s  ]*([^«»\n]{1,60}?)[\s  ]*»/g;
    let m;
    while ((m = re.exec(texte))) {
      const k = colonne(cols, m[1] || m[2]);
      if (k >= 0) out.push({ index: m.index, longueur: m[0].length, col: cols[k] });
    }
    return out;
  }
  /** Remplace les champs tapés par les valeurs d'une ligne */
  function remplirTexte(texte, cols, row) {
    let out = '', pos = 0;
    for (const c of champsDansTexte(texte, cols)) { out += texte.slice(pos, c.index) + (row[colonne(cols, c.col)] || ''); pos = c.index + c.longueur; }
    return out + texte.slice(pos);
  }
  /** Nom de fichier pour un destinataire : « Lettre - Dupont Ana.docx », sans doublon */
  function nomFichier(base, cols, row, deja, ext = 'docx') {
    const k = ['nom', 'name', 'prenom'].map(n => colonne(cols, n)).find(i => i >= 0);
    const qui = [k >= 0 ? row[k] : '', ...(colonne(cols, 'prenom') >= 0 && k !== colonne(cols, 'prenom') ? [row[colonne(cols, 'prenom')]] : [])].filter(Boolean).join(' ') || row.find(v => v && v.trim()) || '';
    const propre = s => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80);
    let n = propre(base) + (qui ? ' - ' + propre(qui) : ''), i = 2, nom = n + '.' + ext;
    while (deja.has(nom.toLowerCase())) nom = `${n} (${i++}).${ext}`;
    deja.add(nom.toLowerCase());
    return nom;
  }

  const api = { lireCsv, colonne, champsDansTexte, remplirTexte, nomFichier };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Publipostage = api;
})(typeof window !== 'undefined' ? window : globalThis);
