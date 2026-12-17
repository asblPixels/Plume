'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../js/preferences.js'),'utf8');
test('les quatre habillages sont indépendants du contenu et du thème, mémorisés et réversibles', () => {
  let prefs = JSON.stringify({taille:'grande',langue:'nl'});
  const root = {dataset:{theme:'dark'},style:{setProperty(){}},toggleAttribute(){}};
  const window = {};
  vm.runInNewContext(source,{window,document:{documentElement:root,getElementById(){return null;}},
    localStorage:{getItem(){return prefs;},setItem(k,v){prefs=v;}}});
  const P=window.Prefs;
  assert.equal(P.get('habillage'),'office');
  assert.deepEqual(Object.keys(P.HABILLAGES),['office','libreoffice','openoffice','pixels']);
  for(const skin of Object.keys(P.HABILLAGES)){
    P.set('habillage',skin);
    assert.equal(root.dataset.habillage,skin);
    assert.equal(JSON.parse(prefs).habillage,skin);
    assert.equal(P.get('taille'),'grande');
    assert.equal(P.get('langue'),'nl');
    assert.equal(root.dataset.theme,'dark');
  }
  prefs=JSON.stringify({...JSON.parse(prefs),habillage:'inconnu'});
  P.appliquer('habillage');
  assert.equal(root.dataset.habillage,'office');
});
