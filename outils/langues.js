/* Plume — textes de l'interface et traductions (lang/nl.json, lang/de.json, lang/en.json)
   Les fichiers de langue associent le texte français exact à sa traduction.
   Usage :
     node outils/langues.js --check            liste les textes de l'interface sans traduction (par langue)
     node outils/langues.js --check --prio     idem, seulement ruban, menu Fichier et accueil
     node outils/langues.js --liste            liste tous les textes extraits des sources
   Extraction (approchée) : textes entre guillemets des sources de l'interface (el(...), title:, label:,
   placeholder:, aria-label, info-bulles de js/infobulles.js, libellés du ruban) et de index.html. */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const LANGUES = ['nl', 'de', 'en'];

/* Sources de l'interface. Les modules qui ne produisent que du contenu de document (lecture/écriture de
   fichiers, modèles de lettres) ne sont pas lus : leur texte va dans le document, pas dans l'interface. */
const SOURCES = ['index.html', 'js/ribbon.js', 'js/backstage.js', 'js/app.js', 'js/preferences.js', 'js/infobulles.js', 'js/tools.js',
  'js/util.js', 'js/aide.js', 'js/lecture.js', 'js/pense-bete.js', 'js/classement.js', 'js/comparer.js', 'js/modeles.js', 'js/config.js',
  'js/editor.js', 'js/ilots.js', 'js/publipostage.js', 'js/document-scanner.js', 'js/pdf-editor.js', 'js/pdf-annots.js', 'js/pdf-pages.js',
  'js/pdf-outils.js', 'js/pdf-forms.js', 'js/pdf-ocr.js', 'js/pratiques.js', 'js/native.js', 'js/splash.js', 'js/langue.js', 'js/que-faire.js'];
/* Priorité : ruban, menu Fichier (barre latérale, Accueil, Nouveau, Ouvrir) et barre d'état */
const PRIO = ['js/ribbon.js', 'index.html', 'js/langue.js'];
const PRIO_BACKSTAGE = /^\s*(const nav = |for \(const \[id, l, ic\] of|.*bs-(home|hero|title|sub|recent|rec|new|open|card|tpl|empty|side|back|cta|start)|.*'(home|new|open)'\s*:)/;

/* Textes qui ne se traduisent pas : polices, unités, raccourcis, noms propres, formats */
const IGNORE = [/^(Calibri|Aptos|Arial|Cambria|Georgia|Times New Roman|Verdana|Segoe UI|Trebuchet MS|Tahoma|Garamond|Courier New|Consolas|Comic Sans MS|Comic Neue|Liberation (Sans|Serif)|DejaVu Sans|Noto Sans|Open Sans|Roboto|Marelle|Borel|Playwrite FR (Moderne|Trad)|Andika|OpenDyslexic|Atkinson Hyperlegible|Lexend|Aptos Display|Calibri Light)$/,
  /^(Plume|Plume Online|Pixel's ASBL|PDF|Word|Excel|OCR|CSV|ZIP|HTML|RTF|ODT|DOCX?|A[3-6]|B5|Lettre US|Legal|Ctrl|Alt|Maj|Échap|Entrée|Tab|F\d+|OK|Microsoft Word|LibreOffice|GitHub|MIT|Lucide|Tesseract|NVDA|Android|iOS|Windows|macOS|Linux|Electron|Capacitor)$/,
  /^(Ctrl|Alt|Maj|Cmd)\+/, /^(Français|Nederlands|Deutsch|English)$/, /^(Enter|Escape|Backspace|Delete|Tab|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Home|End|PageUp|PageDown)$/, /^\w{1,3}\. \w{1,3}\. \w{1,4}\.$/, /^[A-Z]{1,4}\d*$/, /^[\d\s.,:%×x+−-]+(pt|cm|mm|px|%)?$/, /^https?:/, /^[A-Z][a-z]+[A-Z]\w*$/ /* camelCase */];

const lettre = /[A-Za-zÀ-ÿ]/;
function interfaceText(s) {
  s = s.trim();
  if (s.length < 2 || !lettre.test(s)) return false;
  if (/[<>{}=;\\]|\$\{|^\.|^#|^\w+\(|=>|&&|\|\|/.test(s)) return false;       // code, HTML, sélecteurs
  if (/^[a-z0-9_-]+$/.test(s)) return false;                                      // identifiants, icônes, classes
  if (/^[a-z][\w-]*(\s+[a-z][\w-]*)*$/.test(s) && !/[àâçéèêëîïôûùüÿœ’']/.test(s) && !/\s\w+\s/.test(s)) return false;   // listes de classes
  if (/^(application|image|text|font)\/|^\*?\.\w+(,\s*\.\w+)*$|\.(js|json|css|svg|png|md|html|docx|pdf)$/.test(s)) return false;
  if (!/^[A-ZÀ-Ý«“0-9(]/.test(s) && !/\s/.test(s)) return false;
  if (IGNORE.some(r => r.test(s))) return false;
  return true;
}

/** Textes entre guillemets (simples, doubles) d'une ligne de code */
function literals(line) {
  const out = [];
  const re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g;
  let m;
  while ((m = re.exec(line))) out.push((m[1] != null ? m[1] : m[2]).replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n'));
  return out;
}

/** Textes de l'interface d'un fichier source */
function extraire(rel, filtreLigne) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf8');
  const res = new Set();
  if (rel.endsWith('.html')) {
    const body = txt.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<head>[\s\S]*?<\/head>/, '');
    for (const m of body.matchAll(/>([^<>]+)</g)) if (interfaceText(m[1])) res.add(m[1].trim());
    for (const m of body.matchAll(/\b(?:title|placeholder|aria-label|alt)="([^"]+)"/g)) if (interfaceText(m[1])) res.add(m[1].trim());
    return [...res];
  }
  let commentaire = false;
  for (const line of txt.split('\n')) {
    const l = line.trim();
    if (commentaire) { if (l.includes('*/')) commentaire = false; continue; }
    if (l.startsWith('/*') && !l.includes('*/')) { commentaire = true; continue; }
    if (l.startsWith('//') || l.startsWith('*') || l.startsWith('/*')) continue;
    if (filtreLigne && !filtreLigne(line)) continue;
    // contextes du code : arguments de commandes, éléments, attributs, info-bulles
    const code = line.replace(/\/\/[^'"]*$/, '');
    for (const s of literals(code)) {
      if (/^\s*(document\.|\$\(|\$\$\(|querySelector|closest|matches)/.test(s)) continue;
      if (interfaceText(s)) res.add(s.trim());
    }
  }
  // sélecteurs CSS passés à querySelector / matches / closest : on les retire
  return [...res].filter(s => !new RegExp(`(querySelector(All)?|closest|matches|\\$\\$?)\\(['"]${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(txt));
}

function tous(prio) {
  const res = new Set();
  const liste = prio ? PRIO : SOURCES;
  for (const f of liste) if (fs.existsSync(path.join(root, f))) extraire(f).forEach(s => res.add(s));
  if (prio) extraire('js/backstage.js', l => PRIO_BACKSTAGE.test(l)).forEach(s => res.add(s));
  return [...res].sort((a, b) => a.localeCompare(b, 'fr'));
}

function table(code) { return JSON.parse(fs.readFileSync(path.join(root, 'lang', code + '.json'), 'utf8')); }

/** Traduction d'un texte avec les règles de js/langue.js (raccourci entre parenthèses, ponctuation finale, motifs) */
const Langue = require('../js/langue.js');
function traduit(tab, s) {
  if (Langue.tab !== tab) Langue.preparer(tab);
  return Langue.t(s) !== s || (tab[s] != null && tab[s] !== '');
}

function manquants(code, prio) {
  const tab = table(code);
  return tous(prio).filter(s => !traduit(tab, s));
}

module.exports = { extraire, tous, manquants, table, traduit, LANGUES, interfaceText };

if (require.main === module) {
  const args = process.argv.slice(2), prio = args.includes('--prio');
  if (args.includes('--liste')) { console.log(tous(prio).join('\n')); process.exit(0); }
  if (args.includes('--check')) {
    let total = 0;
    const n = tous(prio).length;
    for (const code of LANGUES) {
      const m = manquants(code, prio);
      total += m.length;
      console.log(`\n== ${code} : ${n - m.length}/${n} textes traduits, ${m.length} sans traduction`);
      if (!args.includes('--resume')) m.forEach(s => console.log('  ' + JSON.stringify(s)));
    }
    process.exit(prio && total ? 1 : 0);
  }
  console.log('Usage : node outils/langues.js --check [--prio] [--resume] | --liste [--prio]');
}
