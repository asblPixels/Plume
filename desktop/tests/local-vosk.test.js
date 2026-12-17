'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const { EventEmitter } = require('node:events');
const { spawnSync } = require('node:child_process');
const { startOffline } = require('../dictation');

function provision(t, platform, languages) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-vosk-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const python = path.join(directory, 'venv', ...(platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
  fs.mkdirSync(path.dirname(python), { recursive: true });
  fs.writeFileSync(python, '');
  for (const lang of languages) {
    const conf = path.join(directory, 'models', lang, 'conf');
    fs.mkdirSync(conf, { recursive: true });
    fs.writeFileSync(path.join(conf, 'model.conf'), '');
  }
  return { directory, python };
}

test('Vosk choisit un modèle local par langue sur les trois systèmes de bureau', t => {
  for (const platform of ['win32', 'linux', 'darwin']) {
    const { directory, python } = provision(t, platform, ['fr', 'nl', 'en', 'de']);
    for (const [locale, lang, phrase] of [
      ['fr-BE', 'fr', 'École à Liège'], ['nl-BE', 'nl', 'Goedemorgen'],
      ['en-GB', 'en', 'Good morning'], ['de-DE', 'de', 'Guten Morgen']
    ]) {
      const events = [];
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.exitCode = null;
      child.kill = () => { child.killed = true; };
      const stop = startOffline(locale, e => events.push(e), directory, (exe, args, opts) => {
        assert.equal(exe, python);
        assert.deepEqual(args.slice(0, 3), ['-I', '-u', '-c']);
        assert.ok(args[3].includes('Model(model_path=model_path)'));
        assert.equal(opts.env.PLUME_SPEECH_LANG, lang);
        assert.equal(opts.env.PLUME_SPEECH_MODEL, path.join(directory, 'models', lang));
        assert.deepEqual(opts.stdio, ['ignore', 'pipe', 'ignore']);
        return child;
      }, platform);
      for (const [kind, value] of [['ready', lang], ['text', phrase]]) child.stdout.write(JSON.stringify({ kind, value }) + '\n');
      stop();
      child.stdout.write(JSON.stringify({ kind: 'text', value: 'retard' }) + '\n');
      assert.deepEqual(events, [{ kind: 'ready', value: lang }, { kind: 'text', value: phrase }, { kind: 'end', value: 'stop' }]);
      assert.equal(child.killed, true);
    }
  }
});

test('Sans modèle compatible, ne lancer aucune reconnaissance distante', t => {
  const { directory } = provision(t, 'linux', ['fr']);
  for (const locale of ['nl-BE', 'es-ES']) {
    const events = [];
    let called = false;
    startOffline(locale, e => events.push(e), directory, () => { called = true; }, 'linux')();
    assert.equal(called, false);
    assert.deepEqual(events, [{ kind: 'error', value: 'language' }]);
  }
});

test('Sans environnement Vosk, Windows conserve son moteur local', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-no-vosk-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let called = false;
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.exitCode = null;
  child.kill = () => { child.killed = true; };
  const events = [];
  const stop = startOffline('fr-BE', e => events.push(e), dir, (exe, args, opts) => {
    called = true;
    assert.equal(path.basename(exe), 'powershell.exe');
    assert.equal(opts.env.PLUME_SPEECH_LANG, 'fr-BE');
    return child;
  }, 'win32');
  stop();
  assert.ok(called);
  assert.deepEqual(events, [{ kind: 'end', value: 'stop' }]);
  let calledOnLinux = false;
  const linuxEvents = [];
  startOffline('fr-BE', e => linuxEvents.push(e), dir, () => { calledOnLinux = true; }, 'linux')();
  assert.equal(calledOnLinux, false);
  assert.deepEqual(linuxEvents, [{ kind: 'error', value: 'offline' }]);
});

test('Worker Python : modèle explicite, données audio simulées et erreurs', t => {
  const script = path.join(__dirname, 'test_dictation_vosk.py');
  let result;
  for (const executable of (process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'])) {
    result = spawnSync(executable, [script], { encoding: 'utf8', timeout: 15000 });
    if (result.error?.code !== 'ENOENT') break;
  }
  if (result.error?.code === 'ENOENT') return t.skip('Interpréteur Python absent');
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + '\n' + result.stderr);
});

test('Le moteur autonome est utilisé sans Python ni commande système', t => {
  for (const platform of ['win32', 'linux', 'darwin']) {
    const { directory, python } = provision(t, platform, ['fr', 'nl', 'en', 'de']);
    fs.unlinkSync(python);
    const runtime = path.join(directory, 'runtime', platform === 'win32' ? 'plume-speech.exe' : 'plume-speech');
    fs.mkdirSync(path.dirname(runtime));
    fs.writeFileSync(runtime, '');
    for (const lang of ['fr', 'nl', 'en', 'de']) {
      const events = [];
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.exitCode = null;
      child.kill = () => { child.killed = true; };
      const stop = startOffline(lang, e => events.push(e), directory, (exe, args, opts) => {
        assert.equal(exe, runtime);
        assert.deepEqual(args, []);
        assert.equal(opts.env.PLUME_SPEECH_MODEL, path.join(directory, 'models', lang));
        assert.equal(opts.env.PLUME_SPEECH_LANG, lang);
        return child;
      }, platform);
      child.stdout.write(JSON.stringify({ kind: 'ready', value: lang }) + '\n');
      stop();
      assert.deepEqual(events, [{ kind: 'ready', value: lang }, { kind: 'end', value: 'stop' }]);
      assert.equal(child.killed, true);
    }
    // Si les deux moteurs sont présents, le runtime reste prioritaire.
    fs.writeFileSync(python, '');
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.exitCode = null;
    child.kill = () => { child.killed = true; };
    let selected;
    const stop = startOffline('fr', () => {}, directory, exe => { selected = exe; return child; }, platform);
    stop();
    assert.equal(selected, runtime);
  }
});
