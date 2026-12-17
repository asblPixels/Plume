'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

async function dictate(locale, recognized, values) {
  const source = fs.readFileSync(path.join(__dirname, '../../js/tools.js'), 'utf8');
  const section = source.split('/* ---------- Dictée ---------- */')[1].split('/* ---------- Légendes ---------- */')[0];
  const inserted = [];
  const root = { isContentEditable: true, contains: () => true };
  const status = { setAttribute() {}, style: {}, remove() {} };
  const noop = () => {};
  const context = {
    Ed: { focus: noop, activeRoot: () => root, editor: { lang: locale }, range: () => ({ collapsed: true }), afterCmd: noop },
    App: { docId: 1 }, Ribbon: { refresh: noop }, toast: noop,
    window: { addEventListener: noop, removeEventListener: noop },
    document: { activeElement: {}, hasFocus: () => true, createElement: () => status,
      addEventListener: noop, removeEventListener: noop,
      body: { append: noop, classList: { add: noop, remove: noop } },
      execCommand: (command, _, value) => { inserted.push(command === 'insertParagraph' ? '\n' : value); return true; } }
  };
  let listener;
  context.speech = { listen: fn => { listener = fn; return noop; }, start: async () => true, stop: async () => {} };
  await vm.runInNewContext(section + '\nDictation.local(speech)', context);
  listener({ kind: 'ready', value: recognized });
  for (const value of values) listener({ kind: 'text', value });
  return inserted;
}

test('La dictée locale conserve les commandes et la typographie françaises', async () => {
  assert.deepEqual(await dictate('fr-BE', 'fr-FR', ['Bonjour', 'deux points', 'point-virgule', 'points de suspension', "point d'exclamation", 'nouvelle ligne', 'Suite']), ['Bonjour', ' :', ' ;', '…', ' !', '\n', 'Suite']);
});

test('Les commandes suivent la langue du modèle vocal néerlandais', async () => {
  assert.deepEqual(await dictate('nl-BE', 'nl-NL', ['Hallo', 'dubbele punt', 'komma', 'puntkomma', 'vraagteken', 'uitroepteken', 'beletselteken', 'punt', 'nieuwe alinea', 'Verder']), ['Hallo', ':', ',', ';', '?', '!', '…', '.', '\n', 'Verder']);
});

test('Les commandes anglaises fonctionnent sans remplacer les phrases ordinaires', async () => {
  assert.deepEqual(await dictate('en-GB', 'en-US', ['Hello', 'comma', 'a period of time', 'point final', 'QUESTION MARK?', 'full stop', 'period', 'colon', 'semicolon', 'exclamation mark', 'ellipsis', 'new line', 'Next']), ['Hello', ',', ' a period of time', ' point final', '?', '.', '.', ':', ';', '!', '…', '\n', 'Next']);
});

test('Les commandes allemandes fonctionnent avec la ponctuation locale', async () => {
  assert.deepEqual(await dictate('de-DE', 'de-DE', ['Hallo', 'Komma', 'Doppelpunkt', 'Semikolon', 'Fragezeichen', 'Ausrufezeichen', 'Auslassungspunkte', 'Punkt', 'neue Zeile', 'Weiter']), ['Hallo', ',', ':', ';', '?', '!', '…', '.', '\n', 'Weiter']);
});

test('Une langue sans commandes conserve le texte reconnu', async () => {
  assert.deepEqual(await dictate('fr-BE', 'es-ES', ['point', 'virgule', 'period', 'new line']), ['point', ' virgule', ' period', ' new line']);
});
