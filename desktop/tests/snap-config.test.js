const { test } = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('../package.json');

test('Snap V10: permissions explicites, uniques et microphone local', () => {
  const { plugs, stagePackages, confinement } = build.snap;
  assert.equal(confinement, 'strict');
  assert.ok(!plugs.includes('default'), 'Pas de fusion implicite des permissions');
  assert.equal(new Set(plugs).size, plugs.length, 'Permissions Snap en double');
  for (const plug of ['desktop', 'home', 'audio-record', 'audio-playback', 'removable-media', 'cups-control']) {
    assert.ok(plugs.includes(plug), `Permission Snap absente : ${plug}`);
  }
  assert.ok(stagePackages.includes('libportaudio2'), 'PortAudio absent');
});
