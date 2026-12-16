#!/usr/bin/env node
/* =====================================================================
   Plume — nomenclature des composants (SBOM, V9-27)
   Produit un SBOM CycloneDX 1.5 (JSON) : bibliothèques embarquées (vendor/),
   polices, données OCR, icônes, et paquets npm distribués avec l'application
   de bureau (desktop/package-lock.json : Electron et dépendances non « dev »).
   Joint à chaque version publiée (workflow de compilation sur étiquette).

   node outils/sbom.js                      → écrit le SBOM sur la sortie standard
   node outils/sbom.js --sortie dist/x.json → écrit le fichier
   node outils/sbom.js --check              → vérifie que tout vendor/ est répertorié
   SOURCE_DATE_EPOCH (secondes) fixe la date : sortie reproductible.
   ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const lire = rel => fs.readFileSync(path.join(root, rel));
const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');
const existe = rel => fs.existsSync(path.join(root, rel));

/* Bibliothèques de vendor/ : nom, licence (SPDX), éditeur, site, version lue dans le fichier si possible.
   Un fichier ou dossier de vendor/ absent de cette liste fait échouer --check. */
const BIBLIOTHEQUES = [
  { chemin: 'vendor/qr-reader', nom: 'jsqr', licence: 'Apache-2.0', auteur: 'Cozmo et contributeurs', site: 'https://github.com/cozmo/jsQR', fichier: 'vendor/qr-reader/jsQR.js' },
  { chemin: 'vendor/qr-transfer', nom: 'qrcode-generator', licence: 'MIT', auteur: 'Kazuhiko Arase et contributeurs', site: 'https://github.com/kazuhikoarase/qrcode-generator', fichier: 'vendor/qr-transfer/qrcode.js' },
  { chemin: 'vendor/pdf-cert', nom: 'node-forge', licence: 'BSD-3-Clause', auteur: 'Digital Bazaar et contributeurs', site: 'https://github.com/digitalbazaar/forge', fichier: 'vendor/pdf-cert/forge.min.js' },
  { chemin: 'vendor/jszip.min.js', nom: 'jszip', licence: 'MIT OR GPL-3.0-or-later', auteur: 'Stuart Knightley et contributeurs', site: 'https://stuk.github.io/jszip/', version: /JSZip v(\d+\.\d+\.\d+)/ },
  { chemin: 'vendor/pdf-lib.min.js', nom: 'pdf-lib', licence: 'MIT', auteur: 'Andrew Dillon et contributeurs', site: 'https://pdf-lib.js.org/' },
  { chemin: 'vendor/fontkit.umd.min.js', nom: '@pdf-lib/fontkit', licence: 'MIT', auteur: 'Devon Govett et contributeurs', site: 'https://github.com/foliojs/fontkit' },
  { chemin: 'vendor/html2canvas.min.js', nom: 'html2canvas', licence: 'MIT', auteur: 'Niklas von Hertzen', site: 'https://html2canvas.hertzen.com', version: /html2canvas (\d+\.\d+\.\d+)/ },
  { chemin: 'vendor/jspdf.umd.min.js', nom: 'jspdf', licence: 'MIT', auteur: 'James Hall et contributeurs', site: 'https://github.com/parallax/jsPDF', version: /Version (\d+\.\d+\.\d+)/ },
  { chemin: 'vendor/pdfjs', nom: 'pdfjs-dist', licence: 'Apache-2.0', auteur: 'Mozilla et contributeurs', site: 'https://mozilla.github.io/pdf.js/', fichier: 'vendor/pdfjs/pdf.min.mjs', version: /const \w+="(\d+\.\d+\.\d+)"/ },
  { chemin: 'vendor/tesseract', nom: 'tesseract.js', licence: 'Apache-2.0', auteur: 'Jerome Wu, Kevin Kwok, Guillermo Webster et contributeurs', site: 'https://github.com/naptha/tesseract.js', fichier: 'vendor/tesseract/tesseract.min.js', version: /"(\d+\.\d+\.\d+)"/ }
];
const DONNEES = [
  { fichier: 'vendor/tesseract/fra.traineddata.gz', nom: 'tessdata_fast-fra', desc: 'Données de reconnaissance du texte (OCR) : français' },
  { fichier: 'vendor/tesseract/eng.traineddata.gz', nom: 'tessdata_fast-eng', desc: 'Données de reconnaissance du texte (OCR) : anglais' },
  { fichier: 'vendor/tesseract/nld.traineddata.gz', nom: 'tessdata_fast-nld', desc: 'Données de reconnaissance du texte (OCR) : néerlandais' },
  { fichier: 'vendor/tesseract/deu.traineddata.gz', nom: 'tessdata_fast-deu', desc: 'Données de reconnaissance du texte (OCR) : allemand' }
];
const COEUR_OCR = ['vendor/tesseract/tesseract-core-lstm.wasm.js', 'vendor/tesseract/tesseract-core-simd-lstm.wasm.js'];
// fichiers de licence : pas des composants
const IGNORER = /LICENSE|^fonts$/i;

function version(b) {
  if (!b.version) return undefined;
  const m = b.version.exec(lire(b.fichier || b.chemin).toString('latin1'));
  return m ? m[1] : undefined;
}
const licence = spdx => /\s(OR|AND)\s/.test(spdx) ? [{ expression: spdx }] : [{ license: { id: spdx } }];

function composants() {
  const out = [];
  for (const b of BIBLIOTHEQUES) {
    const f = b.fichier || b.chemin, v = version(b);
    const c = {
      type: 'library', 'bom-ref': 'vendor:' + b.nom, name: b.nom, ...(v ? { version: v } : {}),
      author: b.auteur, licenses: licence(b.licence),
      purl: 'pkg:npm/' + b.nom.replace('@', '%40') + (v ? '@' + v : ''),
      hashes: [{ alg: 'SHA-256', content: sha256(lire(f)) }],
      externalReferences: [{ type: 'website', url: b.site }],
      properties: [{ name: 'plume:emplacement', value: b.chemin }]
    };
    out.push(c);
  }
  // cœur WebAssembly de Tesseract (tesseract.js-core)
  const coeur = COEUR_OCR.filter(existe);
  if (coeur.length) out.push({
    type: 'library', 'bom-ref': 'vendor:tesseract.js-core', name: 'tesseract.js-core', author: 'Jerome Wu et contributeurs (Tesseract OCR : Google et communauté)',
    licenses: licence('Apache-2.0'), purl: 'pkg:npm/tesseract.js-core',
    hashes: [{ alg: 'SHA-256', content: sha256(lire(coeur[0])) }],
    externalReferences: [{ type: 'website', url: 'https://github.com/naptha/tesseract.js-core' }],
    properties: coeur.map(f => ({ name: 'plume:emplacement', value: f }))
  });
  for (const d of DONNEES.filter(d => existe(d.fichier))) out.push({
    type: 'data', 'bom-ref': 'data:' + d.nom, name: d.nom, description: d.desc, licenses: licence('Apache-2.0'),
    hashes: [{ alg: 'SHA-256', content: sha256(lire(d.fichier)) }],
    externalReferences: [{ type: 'website', url: 'https://github.com/tesseract-ocr/tessdata_fast' }],
    properties: [{ name: 'plume:emplacement', value: d.fichier }]
  });
  // polices : une entrée par famille (fichiers woff2 et ttf), licence OFL dans vendor/fonts/licences/
  const familles = new Map();
  const ajouter = (fam, rel) => { if (!familles.has(fam)) familles.set(fam, []); familles.get(fam).push(rel); };
  for (const f of fs.readdirSync(path.join(root, 'vendor/fonts')).filter(f => f.endsWith('.woff2'))) ajouter(f.replace(/-(latin|regular).*$/, ''), 'vendor/fonts/' + f);
  for (const fam of [...familles.keys()].sort()) {
    const fichiers = familles.get(fam).sort();
    const lic = `vendor/fonts/licences/${fam}-OFL.txt`;
    out.push({
      type: 'file', 'bom-ref': 'police:' + fam, name: 'police ' + fam, licenses: licence('OFL-1.1'),
      hashes: [{ alg: 'SHA-256', content: sha256(Buffer.concat(fichiers.map(lire))) }],
      properties: [...fichiers.map(f => ({ name: 'plume:emplacement', value: f })), ...(existe(lic) ? [{ name: 'plume:licence', value: lic }] : [])]
    });
  }
  if (existe('vendor/fonts/ttf')) {
    const ttf = fs.readdirSync(path.join(root, 'vendor/fonts/ttf')).filter(f => /\.ttf$/i.test(f)).sort();
    if (ttf.length) out.push({ type: 'file', 'bom-ref': 'polices:ttf', name: 'polices TTF incorporées aux PDF', licenses: licence('OFL-1.1'),
      hashes: [{ alg: 'SHA-256', content: sha256(Buffer.concat(ttf.map(f => lire('vendor/fonts/ttf/' + f)))) }],
      properties: ttf.map(f => ({ name: 'plume:emplacement', value: 'vendor/fonts/ttf/' + f })) });
  }
  out.push({ type: 'file', 'bom-ref': 'icones:lucide', name: 'tracés d’icônes Lucide', author: 'Lucide Contributors', licenses: licence('ISC'),
    hashes: [{ alg: 'SHA-256', content: sha256(lire('js/icons.js')) }], externalReferences: [{ type: 'website', url: 'https://lucide.dev' }],
    properties: [{ name: 'plume:emplacement', value: 'js/icons.js' }] });
  // Composant facultatif Windows ; empreintes des fichiers officiels épinglés,
  // extraits sans modification par prepare-qpdf.js. DLL Microsoft exclues.
  out.push({ type: 'application', 'bom-ref': 'windows:qpdf', name: 'qpdf', version: '12.2.0',
    author: 'Jay Berkenbilt, Manfred Holger et contributeurs', licenses: licence('Apache-2.0'),
    hashes: [{ alg: 'SHA-256', content: '0e3f88691dae68291cd025cf6f5dfab6e19e0c9d48135c4130025cc3b69d3a2d' }],
    externalReferences: [{type: 'distribution', url: 'https://github.com/qpdf/qpdf/releases/download/v12.2.0/qpdf-12.2.0-msvc64.zip'}],
    properties: [{name:'plume:plateforme',value:'Windows x64, composant facultatif'},
      {name:'plume:empreinte-qpdf30.dll',value:'41a3c881e8223dbe914f0d404a84c67525544992d2915025aa46ab9e34e88190'},
      {name:'plume:licence',value:'desktop/third-party/qpdf/LICENSE.txt'}] });
  // application de bureau : paquets npm distribués (Electron et dépendances hors outils de compilation)
  out.push(...paquetsBureau());
  return out;
}

/** desktop/package-lock.json : Electron (moteur distribué avec l'application) et tout paquet non « dev » */
function paquetsBureau() {
  let lock;
  try { lock = JSON.parse(lire('desktop/package-lock.json')); } catch { return []; }
  const out = [];
  for (const [cle, p] of Object.entries(lock.packages || {})) {
    if (!cle) continue;
    const nom = cle.replace(/^.*node_modules\//, '');
    if (p.dev && nom !== 'electron') continue;
    const c = { type: nom === 'electron' ? 'framework' : 'library', 'bom-ref': 'npm:' + nom + '@' + p.version, name: nom, version: p.version,
      purl: 'pkg:npm/' + nom.replace('@', '%40') + '@' + p.version, properties: [{ name: 'plume:emplacement', value: 'desktop/' + cle }] };
    if (p.license) c.licenses = licence(p.license);
    const m = /^sha512-(.+)$/.exec(p.integrity || '');
    if (m) c.hashes = [{ alg: 'SHA-512', content: Buffer.from(m[1], 'base64').toString('hex') }];
    if (nom === 'electron') c.description = 'Moteur de l’application de bureau (inclut Chromium et Node.js)';
    out.push(c);
  }
  return out;
}

function sbom() {
  const app = /VERSION:\s*'([^']+)'/.exec(lire('js/app.js').toString())[1];
  const comps = composants();
  const date = process.env.SOURCE_DATE_EPOCH ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000) : new Date();
  // numéro de série stable pour un même contenu (UUID dérivé de l'empreinte)
  const h = sha256(Buffer.from(app + JSON.stringify(comps)));
  const uuid = [h.slice(0, 8), h.slice(8, 12), '5' + h.slice(13, 16), ((parseInt(h[16], 16) & 3) | 8).toString(16) + h.slice(17, 20), h.slice(20, 32)].join('-');
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', serialNumber: 'urn:uuid:' + uuid, version: 1,
    metadata: {
      timestamp: date.toISOString().replace(/\.\d{3}Z$/, 'Z'),
      tools: { components: [{ type: 'application', name: 'outils/sbom.js', author: 'Pixel\'s ASBL' }] },
      component: { type: 'application', 'bom-ref': 'plume', name: 'Plume', version: app, licenses: licence('MIT'),
        supplier: { name: 'Pixel\'s ASBL', url: ['https://github.com/asblPixels/Plume'] }, purl: 'pkg:github/asblPixels/Plume@v' + app }
    },
    components: comps,
    dependencies: [{ ref: 'plume', dependsOn: comps.map(c => c['bom-ref']) }]
  };
}

/** Éléments de vendor/ qui ne figurent pas dans le SBOM */
function nonRepertories() {
  const connus = new Set(BIBLIOTHEQUES.map(b => b.chemin));
  return fs.readdirSync(path.join(root, 'vendor')).filter(f => !IGNORER.test(f) && !connus.has('vendor/' + f)).map(f => 'vendor/' + f);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    const manque = nonRepertories();
    if (manque.length) { console.error('SBOM : composants non répertoriés dans outils/sbom.js : ' + manque.join(', ')); process.exit(1); }
    console.log(`SBOM : ${sbom().components.length} composants, vendor/ entièrement répertorié.`);
  } else {
    const i = args.indexOf('--sortie');
    const txt = JSON.stringify(sbom(), null, 2) + '\n';
    if (i >= 0 && args[i + 1]) { fs.mkdirSync(path.dirname(path.resolve(args[i + 1])), { recursive: true }); fs.writeFileSync(args[i + 1], txt); console.log('SBOM CycloneDX écrit : ' + args[i + 1]); }
    else process.stdout.write(txt);
  }
}
module.exports = { sbom, nonRepertories };
