'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/backstage.js'), 'utf8');
test('À propos présente uniquement des informations utilisateur, sans requête de notes internes', async () => {
  for (const [platform, edition] of [['desktop', 'application installée sur cet ordinateur'], ['mobile', 'application mobile'], ['online', 'version Online (navigateur)']]) {
    const fragments = [];
    let fetched = false;
    const native = {on: platform === 'mobile'};
    const context = vm.createContext({
      App: { VERSION: '8.3.4' }, Native: native,
      window: {plumeDesktop: platform === 'desktop' ? {} : null, Native: native},
      document: {documentElement: {dataset: {theme: 'light'}}},
      htmlEsc: String,
      el(tag, attrs, children) { return {tag, html: attrs.html || '', children}; },
      main: {append(...nodes) { fragments.push(...nodes); }},
      fetch() { fetched = true; throw Error('Aucune requête nécessaire'); },
    });
    vm.runInContext(source, context);
    await vm.runInContext("Backstage.render('about', main)", context);
    const html = fragments.map(n => n.html).join('');
    for (const text of ['Version 8.3.4', edition, 'Bien démarrer', 'Ce que propose Plume', 'Remerciements', 'Pixel’s ASBL', 'info@asblpixels.be', 'Droits d’utilisation', 'Composants libres']) assert.ok(html.includes(text), text);
    for (const text of ['about-news', 'notes-de-version', 'Périmètre de validation', 'PDS Dictée', 'PR #', 'feuille-de-route', 'AGENT_MAP']) assert.ok(!html.includes(text), text);
    assert.equal(fetched, false);
  }
});
