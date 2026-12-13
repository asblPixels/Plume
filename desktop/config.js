/* =====================================================================
   Plume — configuration centrale d'un établissement (V9-16, V9-18, V9-19)
   Un fichier plume-config.json, posé par l'administrateur à côté de Plume
   (dossier d'installation) ou dans un dossier commun de l'ordinateur, impose :
   copie de secours, mises à jour, dossier d'enregistrement, modèles et en-tête
   de l'établissement, mode kiosque (espace public numérique).
   Module sans Electron : testé par desktop/tests/config.test.js.
   ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

const NOM = 'plume-config.json';
const MAX_MODELE = 10 * 1024 * 1024;   // 10 Mo par modèle
const MAX_LOGO = 2 * 1024 * 1024;      // 2 Mo pour le logo
const MAX_MODELES = 40;
const MOTS_DOSSIER = new Set(['documents', 'bureau', 'dernier']);
const EXT_MODELE = /\.(docx|dotx|odt|ott|rtf|html?|md|txt)$/i;
const LOGO_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

/** Emplacements cherchés, du plus précis au plus général. Le premier fichier trouvé est utilisé. */
function emplacements({ env = process.env, execPath = process.execPath, resourcesPath = process.resourcesPath, platform = process.platform } = {}) {
  const l = [];
  if (env.PLUME_CONFIG) l.push(path.resolve(env.PLUME_CONFIG));
  if (env.APPIMAGE) l.push(path.join(path.dirname(env.APPIMAGE), NOM));        // AppImage : à côté du fichier .AppImage
  if (execPath) l.push(path.join(path.dirname(execPath), NOM));                 // à côté de Plume.exe (dossier d'installation)
  if (resourcesPath) l.push(path.join(resourcesPath, NOM));
  if (platform === 'win32') { if (env.ProgramData) l.push(path.join(env.ProgramData, 'Plume', NOM)); }
  else if (platform === 'darwin') l.push(path.join('/Library/Application Support/Plume', NOM));
  else l.push(path.join('/etc/plume', NOM));
  return [...new Set(l)];
}

const texte = (v, max = 300) => typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '';

/** Vérifie et complète la configuration brute ; dir = dossier du fichier (chemins relatifs). */
function normaliser(brut, dir) {
  const c = {}, erreurs = [];
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return { config: null, erreurs: ['le fichier doit contenir un objet JSON { … }'] };
  const res = p => path.isAbsolute(p) ? path.normalize(p) : path.resolve(dir, p);
  if ('copieDeSecours' in brut) {
    if (typeof brut.copieDeSecours === 'boolean') c.copieDeSecours = brut.copieDeSecours;
    else erreurs.push('copieDeSecours : true ou false');
  }
  if ('misesAJour' in brut) {
    if (brut.misesAJour === 'auto' || brut.misesAJour === 'manuel') c.misesAJour = brut.misesAJour;
    else erreurs.push('misesAJour : "auto" ou "manuel"');
  }
  if ('dossier' in brut) {
    const d = texte(brut.dossier, 1000);
    if (MOTS_DOSSIER.has(d)) c.dossier = d;
    else if (d && path.isAbsolute(d)) c.dossier = path.normalize(d);
    else erreurs.push('dossier : "documents", "bureau", "dernier" ou un chemin complet');
  }
  if ('kiosque' in brut) {
    if (typeof brut.kiosque === 'boolean') c.kiosque = brut.kiosque;
    else erreurs.push('kiosque : true ou false');
  }
  if ('dossiersAutorises' in brut) {
    const l = Array.isArray(brut.dossiersAutorises) ? brut.dossiersAutorises.map(d => texte(d, 1000)).filter(d => d && path.isAbsolute(d)).map(d => path.normalize(d)) : [];
    if (l.length) c.dossiersAutorises = l; else erreurs.push('dossiersAutorises : liste de chemins complets');
  }
  // kiosque : rien n'est gardé, quoi que dise le reste du fichier
  if (c.kiosque) c.copieDeSecours = false;
  if (brut.etablissement && typeof brut.etablissement === 'object') {
    const e = brut.etablissement, etab = {};
    for (const k of ['nom', 'adresse', 'telephone', 'email', 'site', 'pied']) { const v = texte(e[k], k === 'adresse' || k === 'pied' ? 600 : 200); if (v) etab[k] = v; }
    if (texte(e.logo, 1000)) etab.logoFichier = res(texte(e.logo, 1000));
    if (Object.keys(etab).length) c.etablissement = etab;
  }
  if ('modeles' in brut) {
    if (!Array.isArray(brut.modeles)) erreurs.push('modeles : liste de { "nom", "fichier" }');
    else {
      c.modeles = [];
      for (const m of brut.modeles.slice(0, MAX_MODELES)) {
        const nom = texte(m && m.nom, 120), f = texte(m && m.fichier, 1000);
        if (!nom || !f || !EXT_MODELE.test(f)) { erreurs.push('modèle ignoré : ' + (nom || f || '?') + ' (nom et fichier .docx, .odt, .rtf… attendus)'); continue; }
        c.modeles.push({ nom, description: texte(m.description, 300), chemin: res(f) });
      }
    }
  }
  return { config: c, erreurs };
}

/** Lit le premier plume-config.json trouvé. Renvoie null s'il n'y en a pas. */
function charger(opts = {}) {
  for (const fichier of emplacements(opts)) {
    let txt;
    try { txt = fs.readFileSync(fichier, 'utf8'); } catch { continue; }
    let brut;
    try { brut = JSON.parse(txt.replace(/^﻿/, '')); }
    catch (e) { return { fichier, config: {}, erreurs: ['JSON illisible : ' + e.message] }; }
    const { config, erreurs } = normaliser(brut, path.dirname(fichier));
    return { fichier, config: config || {}, erreurs };
  }
  return null;
}

const lireBorne = (p, max) => { const st = fs.statSync(p); if (!st.isFile() || st.size > max) throw new Error('fichier trop grand ou absent'); return fs.readFileSync(p); };

/** Ce que la page reçoit : réglages imposés, en-tête (logo en data:), modèles (octets). Jamais de chemin de modèle. */
function pourPage(ch) {
  if (!ch) return null;
  const c = ch.config, out = { erreurs: ch.erreurs.slice() };
  for (const k of ['copieDeSecours', 'misesAJour', 'dossier', 'kiosque', 'dossiersAutorises']) if (k in c) out[k] = c[k];
  if (c.etablissement) {
    const { logoFichier, ...etab } = c.etablissement;
    if (logoFichier) {
      const mime = LOGO_MIME[path.extname(logoFichier).toLowerCase()];
      try { if (!mime) throw new Error('format refusé (PNG, JPEG, GIF ou WebP)'); etab.logo = `data:${mime};base64,` + lireBorne(logoFichier, MAX_LOGO).toString('base64'); }
      catch (e) { out.erreurs.push('logo : ' + e.message); }
    }
    out.etablissement = etab;
  }
  if (c.modeles) {
    out.modeles = [];
    for (const m of c.modeles) {
      try {
        const b = lireBorne(m.chemin, MAX_MODELE);
        out.modeles.push({ nom: m.nom, description: m.description, fichier: path.basename(m.chemin), data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
      } catch (e) { out.erreurs.push('modèle « ' + m.nom + ' » : ' + e.message); }
    }
  }
  return out;
}

/** Mode kiosque : un enregistrement doit rester dans un des dossiers autorisés (s'il y en a). */
function cheminAutorise(p, racines) {
  if (!racines || !racines.length) return true;
  const cible = path.resolve(String(p || ''));
  const casse = process.platform === 'win32' ? s => s.toLowerCase() : s => s;
  return racines.some(r => { const base = path.resolve(r); const rel = path.relative(casse(base), casse(cible)); return rel && !rel.startsWith('..') && !path.isAbsolute(rel); });
}

module.exports = { NOM, emplacements, normaliser, charger, pourPage, cheminAutorise };
