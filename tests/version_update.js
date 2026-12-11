'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const setVersion = require('../outils/set-version');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-version-'));
try {
  fs.mkdirSync(path.join(root, 'js')); fs.mkdirSync(path.join(root, 'desktop')); fs.mkdirSync(path.join(root, 'flatpak'));
  const metaPath = path.join(root, 'flatpak/be.asblpixels.Plume.metainfo.xml');
  fs.writeFileSync(metaPath, '<releases>\n    <release version="4.0.1" date="2026-12-10"/>\n  </releases>');
  fs.writeFileSync(path.join(root, 'js/app.js'), "const App={VERSION: '4.0.1'};");
  fs.writeFileSync(path.join(root,'index.html'),'<meta name="application-version" content="4.0.1">');
  const pkg = {version:'4.0.1',dependencies:{example:'4.0.1'}};
  const dep = {version:'4.0.1',resolved:'https://example.invalid/example-4.0.1.tgz',integrity:'unchanged'};
  const lock = {version:'4.0.1',packages:{'':{version:'4.0.1'},'node_modules/example':dep}};
  fs.writeFileSync(path.join(root,'desktop/package.json'),JSON.stringify(pkg));
  fs.writeFileSync(path.join(root,'desktop/package-lock.json'),JSON.stringify(lock));
  setVersion('4.0.2',root);
  const output = JSON.parse(fs.readFileSync(path.join(root,'desktop/package-lock.json')));
  assert.equal(output.version,'4.0.2'); assert.equal(output.packages[''].version,'4.0.2');
  assert.deepEqual(output.packages['node_modules/example'],dep);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'desktop/package.json'))).dependencies,pkg.dependencies);
  assert.match(fs.readFileSync(path.join(root,'js/app.js'),'utf8'), /VERSION: '4\.0\.2'/);
  assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/content="4\.0\.2"/);
  assert.match(fs.readFileSync(metaPath,'utf8'),/<releases>\n    <release version="4\.0\.2" date="\d{4}-\d\d-\d\d"\/>\n    <release version="4\.0\.1"/);
  setVersion('4.0.2',root);
  assert.equal(fs.readFileSync(metaPath,'utf8').split('version="4.0.2"').length, 2);
  assert.throws(()=>setVersion('invalide',root));
  console.log('OK : version de Plume modifiée, versions et URL des dépendances inchangées.');
} finally {fs.rmSync(root,{recursive:true,force:true});}
