'use strict';
const fs = require('fs');
const { fileURLToPath } = require('url');
const OPENABLE = /\.(docx|docm|dotx|dotm|doc|dot|odt|ott|fodt|rtf|pdf|html?|xhtml|md|markdown|txt|csv|wpd|wps|pages|sxw|stw|abw|zabw|lwp|hwp|wri|xml|epub|cwk|sdw|uot|602|gdoc)$/i;
// Sous Linux, les gestionnaires de fichiers transmettent file:///… (lanceur « %U »).
function chemin(a) {
  if (!/^file:\/\//i.test(a)) return a;
  try { return fileURLToPath(a); } catch { return ''; }   // autre machine ou adresse invalide
}
const filesFromArgv = argv => argv.slice(1).map(chemin).filter(a => OPENABLE.test(a) && fs.existsSync(a));
module.exports = { filesFromArgv };
