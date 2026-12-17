'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { speechDirectory } = require('../dictation-location');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-bundle-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const resources = path.join(root, 'resources');
  const bundle = path.join(resources, 'dictation');
  const user = path.join(root, 'user', 'dictation');
  const write = file => {
    const target = path.join(bundle, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, 'fixture');
    return target;
  };
  return { resources, bundle, user, write };
}

test('Le paquet embarqué complet est choisi pour chacune des quatre langues', t => {
  for (const [platform, binary] of [['win32', 'plume-speech.exe'], ['linux', 'plume-speech'], ['darwin', 'plume-speech']]) {
    const f = fixture(t);
    f.write('runtime/' + binary);
    f.write('runtime/runtime-manifest.json');
    for (const [locale, lang] of [['fr-BE', 'fr'], ['nl-BE', 'nl'], ['en-GB', 'en'], ['de-DE', 'de']]) {
      f.write('models/' + lang + '/conf/model.conf');
      f.write('models/' + lang + '/am/final.mdl');
      f.write('models/' + lang + '/plume-provenance.json');
      assert.equal(speechDirectory(locale, f.user, f.resources, platform), f.bundle);
    }
    assert.equal(speechDirectory('es-ES', f.user, f.resources, platform), f.user);
  }
});

test('Le paquet incomplet ne détourne jamais le moteur utilisateur', t => {
  const f = fixture(t);
  assert.equal(speechDirectory('fr-BE', f.user, f.resources, 'win32'), f.user);
  f.write('runtime/plume-speech.exe');
  f.write('runtime/runtime-manifest.json');
  f.write('models/fr/conf/model.conf');
  f.write('models/fr/am/final.mdl');
  assert.equal(speechDirectory('fr-BE', f.user, f.resources, 'win32'), f.user);
  f.write('models/fr/plume-provenance.json');
  assert.equal(speechDirectory('fr-BE', f.user, f.resources, 'win32'), f.bundle);
  assert.equal(speechDirectory('nl-BE', f.user, f.resources, 'win32'), f.user);
  assert.equal(speechDirectory('fr-BE', f.user, undefined, 'win32'), f.user);
});
