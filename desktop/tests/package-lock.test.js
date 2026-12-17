'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const lock = require('../package-lock.json');
const pkg = require('../package.json');

test('le verrou npm correspond aux dépendances de bureau', () => {
  assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
  assert.equal(lock.packages[''].version, pkg.version);
});

test('la version de chaque archive npm correspond à la métadonnée verrouillée', () => {
  for (const [name, entry] of Object.entries(lock.packages)) {
    if (!entry.resolved?.startsWith('https://registry.npmjs.org/')) continue;
    const url = new URL(entry.resolved);
    assert.ok(url.pathname.endsWith(`-${entry.version}.tgz`),
      `${name} : ${entry.version} ne correspond pas à ${entry.resolved}`);
    assert.match(entry.integrity, /^sha512-/);
  }
});
