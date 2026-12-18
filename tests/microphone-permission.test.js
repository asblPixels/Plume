'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const text = fs.readFileSync(path.join(root, 'js/tools.js'), 'utf8');
const code = text.slice(text.indexOf('const Dictation ='),text.indexOf('/* ---------- Légendes ---------- */'));
function dictation(window, navigator={}) {
  const ctx = {window, navigator};
  vm.runInNewContext(code + '\nthis.dictation = Dictation;', ctx);
  return ctx.dictation;
}
test('configuration bureau et mobile : permission seulement, jamais une dictée', async () => {
  let calls=0;
  const rejectStart=()=>{throw Error('démarrage interdit')};
  assert.equal(await dictation({plumeDesktop:{speech:{permission:async()=>{calls++;return true},start:rejectStart}}}).configureMicrophone(),true);
  assert.equal(await dictation({Native:{on:true,configureMicrophone:async()=>{calls++;return true},speech:rejectStart}}).configureMicrophone(),true);
  assert.equal(await dictation({Native:{on:true,configureMicrophone:async()=>false}}).configureMicrophone(),false);
  assert.equal(calls,2);
});
test('navigateur : toutes les pistes sont fermées aussitôt ; refus géré', async () => {
  let stopped=0;
  const d=dictation({}, {mediaDevices:{getUserMedia:async opts=>{
    assert.equal(opts.audio,true);
    return {getTracks:()=>[{stop(){stopped++}},{stop(){stopped++}}]};
  }}});
  assert.equal(await d.configureMicrophone(),true);
  assert.equal(stopped,2);
  assert.equal(await dictation({}, {mediaDevices:{getUserMedia:async()=>{throw Error('refus')}}}).configureMicrophone(),false);
  d.rec={}; assert.equal(await d.configureMicrophone(),false); assert.equal(stopped,2);
});
test('pont mobile : autorisation indépendante du démarrage', async () => {
  let calls=0;
  const window={Capacitor:{isNativePlatform:()=>true, Plugins:{PlumeSpeech:{
    configureMicrophone:async()=>{calls++;return {granted:true}},
    start:()=>{throw Error('démarrage interdit')}
  }}}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'js/native.js'),'utf8'),{window});
  assert.equal(await window.Native.configureMicrophone(),true);
  assert.equal(calls,1);
});
