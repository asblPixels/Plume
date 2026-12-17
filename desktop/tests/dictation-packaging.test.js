'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const cfg = require('../package.json').build;
test('les trois systèmes embarquent le moteur et ses modèles hors de app.asar', () => {
  for (const os of ['win','linux','mac'])
    assert.ok(cfg[os].extraResources.some(r => r.from === 'vendor/dictation' && r.to === 'dictation' && r.filter.includes('**/*')), os);
});
test('les paquets Linux déclarent les dépendances audio sans retirer les dépendances de base', () => {
  assert.ok(cfg.deb.depends.includes('libportaudio2'));
  assert.ok(cfg.deb.depends.includes('libgtk-3-0'));
  assert.ok(cfg.rpm.depends.includes('libportaudio.so.2()(64bit)'));
  assert.ok(cfg.rpm.depends.includes('gtk3'));
  assert.ok(cfg.snap.stagePackages.includes('libportaudio2'));
  assert.ok(cfg.snap.stagePackages.includes('default'));
  assert.ok(cfg.snap.plugs.includes('audio-record'));
});
test('macOS précise l’usage du microphone', () => {
  assert.match(cfg.mac.extendInfo.NSMicrophoneUsageDescription, /dictée hors ligne/);
});
