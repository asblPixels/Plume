'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../js/splash.js'), 'utf8');

function start({seen = false, reduce = false, version = '8.2.0'} = {}) {
  const elements = [], label = {textContent: ''};
  const attributes = {};
  const root = {setAttribute: (k,v) => { attributes[k] = v; }, querySelector: id => {
    assert.equal(id, '#psVersion');
    return label;
  }};
  const sessionStorage = {getItem: () => seen ? '1' : null, setItem: (k,v) => {
    assert.equal(k,'plume-splash'); assert.equal(v,'1');
  }};
  vm.runInNewContext(source, {
    document: {
      createElement: tag => { assert.equal(tag,'div'); return root; },
      querySelector: () => ({content:version}),
      body: {append: e => elements.push(e)}
    },
    sessionStorage, window:{matchMedia: () => ({matches:reduce})},
    setTimeout: () => { throw Error('Aucun délai artificiel au démarrage'); },
    fetch: () => { throw Error('Aucune requête média de démarrage'); }
  });
  return {elements,root,label,attributes};
}

test('logo officiel, version simple, aucun média ni contrôle bloquant', () => {
  const r = start();
  assert.equal(r.elements.length,1);
  assert.equal(r.root.id,'plumeSplash');
  assert.match(r.root.innerHTML,/icons\/favicon\.svg/);
  assert.match(r.root.innerHTML,/pointer-events:none/);
  assert.doesNotMatch(r.root.innerHTML,/<(?:video|audio|button)\b|\.mp4/);
  assert.equal(r.label.textContent,'8.2.0');
  assert.equal(r.attributes.role,'status');
});

test('pas de répétition lors du rechargement, ni de numéro de version invalide', () => {
  assert.equal(start({seen:true}).elements.length,0);
  assert.equal(start({reduce:true}).elements.length,0);
  assert.equal(start({version:'invalide'}).label.textContent,'');
});
