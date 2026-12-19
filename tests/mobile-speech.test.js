'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function bridge(plugin) {
  const window = { Capacitor: { isNativePlatform: () => true, Plugins: { PlumeSpeech: plugin } } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/native.js'), 'utf8'), { window });
  return window.Native.speech();
}

test('la session mobile écoute uniquement ses événements et libère son abonnement', async () => {
  let callback, session, removed = 0, stopped;
  const speech = bridge({
    addListener(event, cb) { assert.equal(event, 'speech'); callback = cb; return Promise.resolve({ remove() { removed++; } }); },
    async start(opts) { session = opts.session; assert.equal(opts.lang, 'nl-BE'); return {started: true}; },
    async stop(opts) { stopped = opts.session; }
  });
  const events = [];
  const detach = speech.listen(e => events.push(e.value));
  assert.equal(await speech.start('nl-BE'), true);
  callback({session: 'ancienne', value: 'à ignorer'});
  callback({session, value: 'tekst'});
  detach();
  callback({session, value: 'tardif'});
  await speech.stop();
  assert.deepEqual(events, ['tekst']);
  assert.equal(stopped, session);
  assert.equal(removed, 1);
});

test('annuler avant l’inscription native ne démarre pas le micro', async () => {
  let ready, starts = 0, removed = 0;
  const speech = bridge({
    addListener() { return new Promise(r => { ready = r; }); },
    async start() { starts++; return { started: true }; },
    async stop() {}
  });
  const detach = speech.listen(() => {});
  const start = speech.start('fr-BE');
  detach();
  ready({remove() { removed++; }});
  assert.equal(await start, false);
  assert.equal(starts, 0);
  assert.equal(removed, 1);
});

test('un téléphone dépourvu de module natif ne bascule pas vers le navigateur', async () => {
  const text = fs.readFileSync(path.join(root, 'js/tools.js'), 'utf8');
  const section = text.slice(text.indexOf('const Dictation ='), text.indexOf('/* ---------- Légendes ---------- */'));
  const Native = { on: true, speech: () => null };
  const notices = [];
  const window = { Native };
  Object.defineProperty(window, 'SpeechRecognition', { get() { throw Error('repli réseau interdit'); } });
  const context = { window, Native, toast: msg => notices.push(msg) };
  vm.runInNewContext(section + '\nthis.dictation = Dictation;', context);
  await context.dictation.toggle();
  assert.match(notices[0], /hors ligne/);
});

test('génération Android/iOS idempotente et sans écrasement du contenu existant', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-mobile-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const android = path.join(temp, 'android/app/src/main');
  const pkg = path.join(android, 'java/be/asblpixels/plume');
  const ios = path.join(temp, 'ios/App/App');
  fs.mkdirSync(pkg, {recursive: true});
  fs.mkdirSync(path.join(ios, 'Base.lproj'), {recursive: true});
  fs.writeFileSync(path.join(android, 'AndroidManifest.xml'), '<manifest><application /></manifest>');
  fs.writeFileSync(path.join(pkg, 'MainActivity.java'), 'package be.asblpixels.plume;\npublic class MainActivity extends BridgeActivity {}');
  fs.writeFileSync(path.join(ios, 'AppDelegate.swift'), '// délégué existant\n');
  fs.writeFileSync(path.join(ios, 'Base.lproj/Main.storyboard'), '<viewController customClass="CAPBridgeViewController" customModule="Capacitor"/>');
  fs.writeFileSync(path.join(ios, 'Info.plist'), '<plist><dict><key>Existant</key><true/></dict></plist>');
  const patch = require('../mobile/patch-speech');
  patch.android(temp); patch.ios(temp);
  const files = [path.join(android, 'AndroidManifest.xml'), path.join(pkg, 'MainActivity.java'),
    path.join(ios, 'AppDelegate.swift'), path.join(ios, 'Base.lproj/Main.storyboard'), path.join(ios, 'Info.plist')];
  const snapshot = files.map(f => fs.readFileSync(f, 'utf8'));
  patch.android(temp); patch.ios(temp);
  assert.deepEqual(files.map(f => fs.readFileSync(f, 'utf8')), snapshot);
  assert.match(snapshot[0], /RECORD_AUDIO/);
  assert.match(snapshot[0], /android.speech.RecognitionService/);
  assert.match(snapshot[1], /registerPlugin\(PlumeSpeechPlugin.class\)/);
  assert.match(snapshot[2], /délégué existant/);
  assert.match(snapshot[3], /PlumeBridgeViewController/);
  assert.match(snapshot[4], /NSMicrophoneUsageDescription/);
  assert.match(snapshot[4], /NSSpeechRecognitionUsageDescription/);
});

test('les deux greffons excluent explicitement la reconnaissance distante', () => {
  const java = fs.readFileSync(path.join(root, 'mobile/speech/PlumeSpeechPlugin.java'), 'utf8');
  const swift = fs.readFileSync(path.join(root, 'mobile/speech/PlumeSpeechPlugin.swift'), 'utf8');
  assert.match(java, /createOnDeviceSpeechRecognizer/);
  assert.doesNotMatch(java, /SpeechRecognizer\.createSpeechRecognizer\s*\(/);
  assert.doesNotMatch(java, /triggerModelDownload\s*\(/);
  assert.match(swift, /supportsOnDeviceRecognition/);
  assert.match(swift, /requiresOnDeviceRecognition = true/);
});

test('Android choisit une variante installée de la langue (fr-BE → fr-FR) sans téléchargement', () => {
  const java = fs.readFileSync(path.join(root, 'mobile/speech/PlumeSpeechPlugin.java'), 'utf8');
  assert.match(java, /checkRecognitionSupport/);
  assert.match(java, /getInstalledOnDeviceLanguages/);
  assert.match(java, /"fr-FR", "nl-NL", "en-US", "de-DE"/);
  assert.match(java, /index \+ 1 < locales\.size\(\)/);
});
