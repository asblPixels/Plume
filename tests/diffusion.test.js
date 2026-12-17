'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const prepare = require('../diffusion/preparer.cjs');

test('Bloquer les robots déclarés et les rafales avant tout accès au stockage', async () => {
  const { default: worker } = await import('../diffusion/worker.mjs');
  const hits = [];
  let allowed = true;
  const env = {
    ASSETS: { fetch(r) { hits.push(r); return new Response('ok'); } },
    PLUME_LIMIT: { limit: async ({ key }) => ({ success: allowed && key === '192.0.2.1' }) }
  };
  const get = (agent, uri = '/', method = 'GET') => worker.fetch(
    new Request('https://plume.example' + uri, { method, headers: {
      'User-Agent': agent, 'CF-Connecting-IP': '192.0.2.1', Range: 'bytes=0-8'
    } }), env);
  for (const ua of ['GPTBot/1.1', 'Mozilla/5.0 (compatible; ClaudeBot/1.0)', 'ccbot', 'Bytespider']) {
    assert.equal((await get(ua, '/js/app.js')).status, 403);
    assert.match(await (await get(ua, '/robots.txt')).text(), /Disallow: \//);
  }
  assert.equal((await get('Firefox', '/', 'POST')).status, 405);
  allowed = false;
  const limited = await get('Firefox');
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '60');
  assert.equal(hits.length, 0);
  allowed = true;
  assert.equal((await get('Firefox', '/?new=1')).status, 200);
  assert.equal(hits[0].url, 'https://plume.example/index.html');
  assert.equal(hits[0].headers.get('Range'), 'bytes=0-8');
  assert.equal((await get('Plume', '/version.json', 'HEAD')).status, 200);
  assert.equal(hits[1].method, 'HEAD');
});

test('Ne publier ni sources de bureau, ni cartes de source, ni fichiers altérés', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-check-'));
  t.after(() => fs.rmSync(root, { force: true, recursive: true }));
  const dest = path.join(root, 'dist');
  fs.mkdirSync(path.join(root, 'js'));
  fs.writeFileSync(path.join(root, 'js/app.js'), 'x');
  for (const name of ['desktop/main.js', 'js/../LICENSE', 'js/app.js.map', 'vendor/save.sql', 'docs/secret.env.json', 'js/key.txt', 'js/.env', 'js/app.js']) {
    fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ app: 'Plume', files: [{ path: name }] }));
    assert.throws(() => prepare(root, dest), /interdit|périmètre|Empreinte invalide/);
    assert.equal(fs.existsSync(dest), false);
  }
});

test('Vérifier la distribution complète depuis le dépôt', t => {
  const source = path.resolve(__dirname, '..');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-dist-'));
  t.after(() => fs.rmSync(tmp, { force: true, recursive: true }));
  const dest = path.join(tmp, 'public');
  prepare(source, dest);
  const files = fs.readdirSync(dest, { recursive: true }).filter(f => fs.statSync(path.join(dest, f)).isFile());
  assert.equal(files.length, require('../version.json').files.length + 2);
  assert.ok(!fs.existsSync(path.join(dest, 'desktop')));
  assert.ok(fs.existsSync(path.join(dest, 'LICENSE')));
  assert.ok(fs.existsSync(path.join(dest, 'sw.js')));
  assert.throws(() => prepare(source, dest), /EEXIST/);
  const verify = require('../diffusion/verifier.cjs');
  verify(source, dest);
  const extra = path.join(dest, 'js', 'copie.js');
  fs.writeFileSync(extra, 'interne');
  assert.throws(() => verify(source, dest), /imprévu/);
  fs.unlinkSync(extra);
  for (const name of ['sw.js', 'version.json', 'js/app.js']) {
    const file = path.join(dest, name);
    const bytes = fs.readFileSync(file);
    const modified = Buffer.from(bytes);
    modified[0] ^= 1;
    fs.writeFileSync(file, modified);
    assert.throws(() => verify(source, dest), /non conforme/);
    fs.writeFileSync(file, bytes);
  }
  fs.unlinkSync(path.join(dest, 'LICENSE'));
  assert.throws(() => verify(source, dest), /absent/);
});

test('Autoriser chaque ressource publiée et refuser le reste avant le stockage', async () => {
  const { default: worker } = await import('../diffusion/worker.mjs');
  const hits = [];
  const env = { ASSETS: { fetch(r) { hits.push(new URL(r.url).pathname); return new Response('ok'); } } };
  const get = name => worker.fetch(new Request('https://plume.example/' + name), env);
  for (const name of ['desktop/main.js', 'tests/diffusion.test.js', 'js/copied.js', 'js/app.js.map',
    '.git/config', 'vendor/backup.zip', 'js%2Fapp.js', 'diffusion/wrangler.json']) {
    assert.equal((await get(name)).status, 404, name);
  }
  assert.equal(hits.length, 0);
  const names = ['version.json', 'sw.js', ...require('../version.json').files.map(f => f.path)];
  for (const name of names) assert.equal((await get(name + '?v=1')).status, 200, name);
  assert.deepEqual(hits, names.map(n => '/' + n));
});
