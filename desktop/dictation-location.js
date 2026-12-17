'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Le paquet installé avec Plume est prioritaire pour la langue demandée.
// Ne jamais mélanger un exécutable d'un dossier et un modèle d'un autre.
function speechDirectory(lang, userDirectory, resourcesDirectory, platform = process.platform) {
  const locale = typeof lang === 'string' && /^[a-z]{2}(-[a-z]{2})?$/i.test(lang) ? lang : 'fr-BE';
  const language = locale.split('-')[0].toLowerCase();
  if (!resourcesDirectory || !['fr', 'nl', 'en', 'de'].includes(language)) return userDirectory;
  const bundled = path.join(resourcesDirectory, 'dictation');
  const required = [
    path.join('runtime', platform === 'win32' ? 'plume-speech.exe' : 'plume-speech'),
    path.join('runtime', 'runtime-manifest.json'),
    path.join('models', language, 'conf', 'model.conf'),
    path.join('models', language, 'am', 'final.mdl'),
    path.join('models', language, 'plume-provenance.json')
  ];
  try {
    if (required.every(file => fs.statSync(path.join(bundled, file), { throwIfNoEntry: false })?.isFile()))
      return bundled;
  } catch { /* ressource absente/inaccessible : conserver le moteur local antérieur */ }
  return userDirectory;
}

module.exports = { speechDirectory };
