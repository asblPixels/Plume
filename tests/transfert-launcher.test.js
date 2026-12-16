'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Transfert à la demande : chargement parallèle et reprise limitée au module manquant', async () => {
  const scripts = [], errors = [], opened = [];
  const context = {
    location: { hash: '' },
    toast: message => errors.push(message),
    htmlEsc: message => message,
    document: {
      querySelector: () => true,
      createElement: () => ({ remove() {} }),
      head: { append: script => scripts.push(script) }
    }
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/transfert-launcher.js'), 'utf8'), context);
  assert.equal(scripts.length, 0);
  const first = context.TransfertLauncher.ouvrir();
  assert.equal(scripts.length, 3);
  scripts[1].onerror();
  context.qrcode = context.PlumeTransferCore = {};
  scripts[0].onload();
  scripts[2].onload();
  await first;
  assert.equal(errors.length, 1);
  const retry = context.TransfertLauncher.ouvrir('signal');
  assert.equal(scripts.length, 4);
  assert.equal(scripts[3].src, 'vendor/qr-reader/jsQR.js');
  context.jsQR = {};
  scripts[3].onload();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(scripts[4].src, 'js/transfert.js');
  context.Transfert = { ouvrir: signal => opened.push(signal) };
  scripts[4].onload();
  await retry;
  assert.deepEqual(opened, ['signal']);
  assert.equal(errors.length, 1);
});
