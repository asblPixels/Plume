'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scope = 'https://plume.test/Plume/';
const manifest = require('../version.json');
const current = 'plume-' + manifest.version;

function worker(caches) {
  const events = {};
  const self = {
    registration: { scope },
    clients: { claim: async () => {} },
    addEventListener(name, fn) { events[name] = fn; }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'), {
    self, caches, URL, Response, fetch: async () => { throw Error('hors ligne'); }
  });
  return events;
}

test('Préserver les autres applications et le cache de la version courante', async () => {
  const removed = [];
  const events = worker({
    keys: async () => [current, 'plume-0.1.0', 'plume-drafts', 'trame-1.0.0'],
    delete: async key => removed.push(key),
    open: async key => { assert.equal(key, current); return { delete: async url => assert.equal(url, scope + 'Plume_Introduction_FX.mp4') }; }
  });
  let activation;
  events.activate({ waitUntil(p) { activation = p; } });
  await activation;
  assert.deepEqual(removed, ['plume-0.1.0']);
});

test('Limiter les lectures hors ligne au cache actif et au périmètre de Plume', async () => {
  const events = worker({
    async match(request, options) {
      assert.equal(options.cacheName, current);
      return new Response('ok');
    }
  });
  function get(url) {
    let result;
    events.fetch({ request: new Request(url), respondWith(p) { result = p; } });
    return result;
  }
  assert.equal(get('https://plume.test/Trame/index.html'), undefined);
  assert.equal(get('https://autre.test/Plume/index.html'), undefined);
  assert.equal(await (await get(scope + 'index.html')).text(), 'ok');
});

test('Inclure les modules de transfert dans la distribution hors ligne', () => {
  const paths = new Set(manifest.files.map(f => f.path));
  for (const name of ['transfert-core', 'transfert-launcher', 'transfert']) {
    assert.ok(paths.has('js/' + name + '.js'), name);
  }
});

// Les applications installées et le mode hors ligne ne reçoivent que les fichiers du manifeste.
test('Livrer toutes les images d’illustration utilisées par l’application', () => {
  const root = path.join(__dirname, '..');
  const livres = new Set(manifest.files.map(f => f.path));
  const sources = [...livres].filter(p => /^(index\.html|(js|css)\/.*\.(js|css))$/.test(p));
  const images = sources.flatMap(p => fs.readFileSync(path.join(root, p), 'utf8').match(/artwork\/[\w.-]+\.(?:png|jpe?g|svg|webp)/g) || []);
  assert.ok(images.length);
  assert.deepEqual([...new Set(images)].filter(p => !livres.has(p)), []);
});
