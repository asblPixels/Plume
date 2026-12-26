'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

function allowed(name) {
  if (/(?:^|[/.])(?:env|pem|pfx|p12|key|bak|sql|map)(?:\.|$)/i.test(name)) return false;
  return /^(?:index\.html|manifest\.webmanifest|Plume_Introduction_FX\.mp4|LICENSE)$/.test(name) ||
    /^css\/.+\.css$/.test(name) || /^js\/.+\.(?:m?js|json)$/.test(name) ||
    /^lang\/.+\.json$/.test(name) || /^icons\/.+\.(?:png|svg|ico)$/.test(name) ||
    /^artwork\/plum-[\w-]+\.png$/.test(name) ||
    /^docs\/.+\.(?:md|html|png|svg|webp)$/.test(name) ||
    /^vendor\/(?:.*\/)?(?:LICENSE|[\w.-]+\.(?:m?js|css|json|wasm|woff2?|ttf|txt|md|traineddata\.gz))$/.test(name);
}

function prepare(root, dest) {
  const read = name => {
    if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(name) ||
        name.split('/').some(s => s.startsWith('.')) ||
        /\.(?:map|pem|key|pfx|p12|env|bak|ps1|cjs|ts|zip)$/i.test(name))
      throw Error('Chemin interdit : ' + name);
    let source = root;
    for (const part of name.split('/')) {
      source = path.join(source, part);
      if (fs.lstatSync(source).isSymbolicLink()) throw Error('Lien interdit : ' + name);
    }
    return fs.readFileSync(source);
  };
  const manifest = read('version.json');
  const { app, files } = JSON.parse(manifest);
  if (app !== 'Plume' || !Array.isArray(files)) throw Error('Manifeste invalide');
  const seen = new Set();
  fs.mkdirSync(dest);
  try {
    for (const f of files) {
      const name = f.path;
      if (typeof name !== 'string' || seen.has(name.toLowerCase()) ||
          !allowed(name))
        throw Error('Fichier hors périmètre ou doublon : ' + name);
      seen.add(name.toLowerCase());
      const bytes = read(name);
      if (bytes.length !== f.size || createHash('sha256').update(bytes).digest('hex') !== f.sha256)
        throw Error('Empreinte invalide : ' + name);
      const target = path.join(dest, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes, { flag: 'wx' });
    }
    for (const required of ['index.html', 'LICENSE', 'js/app.js', 'manifest.webmanifest'])
      if (!files.some(f => f.path === required)) throw Error('Fichier requis absent : ' + required);
    fs.writeFileSync(path.join(dest, 'version.json'), manifest);
    fs.writeFileSync(path.join(dest, 'sw.js'), read('sw.js'));
  } catch (error) {
    fs.rmSync(dest, { recursive: true, force: true });
    throw error;
  }
}
module.exports = prepare;
if (require.main === module) prepare(path.dirname(__dirname), path.join(__dirname, 'dist'));
