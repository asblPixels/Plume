'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('La dictée locale insère les commandes de ponctuation françaises', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../../js/tools.js'), 'utf8');
  const section = source.split('/* ---------- Dictée ---------- */')[1].split('/* ---------- Légendes ---------- */')[0];
  const inserted = [];
  const root = { isContentEditable: true, contains: () => true };
  const status = { setAttribute() {}, style: {}, remove() {} };
  const noop = () => {};
  const context = {
    Ed: { focus: noop, activeRoot: () => root, editor: { lang: 'fr-BE' }, range: () => ({ collapsed: true }), afterCmd: noop },
    App: { docId: 1 }, Ribbon: { refresh: noop }, toast: noop,
    window: { addEventListener: noop, removeEventListener: noop },
    document: { activeElement: {}, hasFocus: () => true, createElement: () => status,
      addEventListener: noop, removeEventListener: noop,
      body: { append: noop, classList: { add: noop, remove: noop } },
      execCommand: (_, __, value) => { inserted.push(value); return true; } }
  };
  let listener;
  context.speech = { listen: fn => { listener = fn; return noop; }, start: async () => true, stop: async () => {} };
  await vm.runInNewContext(section + '\nDictation.local(speech)', context);
  listener({ kind: 'ready', value: 'fr-FR' });
  for (const value of ['Bonjour', 'deux points', 'point-virgule', 'points de suspension', "point d'exclamation"]) listener({ kind: 'text', value });
  assert.deepEqual(inserted, ['Bonjour', ' :', ' ;', '…', ' !']);
});
