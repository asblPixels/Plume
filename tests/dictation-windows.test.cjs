'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Exécuter le vrai gestionnaire IPC sans lancer Electron ni envoyer de touches.
const source = fs.readFileSync(path.join(__dirname, '../desktop/main.js'), 'utf8');
const registration = source.slice(source.indexOf('const nativeIPC ='), source.indexOf('const BUNDLED_DIR'));

function setup({ platform = 'win32', focused = true, handle = Buffer.from([42, 0, 0, 0]) } = {}) {
  const calls = [];
  const mainFrame = { url: 'plume://app/index.html' };
  const sender = { mainFrame };
  const win = { webContents: sender, isDestroyed: () => false, isFocused: () => focused,
    getNativeWindowHandle: () => handle };
  const handlers = new Map();
  vm.runInNewContext(registration, {
    win, fs, path, process: { platform, env: {}, resourcesPath: __dirname },
    require: name => name === './qpdf' ? { register() {} } : { trustedPlumeURL: url => url === mainFrame.url },
    ipcMain: { handle: (name, fn) => handlers.set(name, fn) },
    execFile: (exe, args, options, done) => calls.push({ exe, args, options, done })
  });
  const invoke = (frame = mainFrame) => handlers.get('plume:dictation-system')(
    { sender, senderFrame: frame }, 'ARGUMENT_IGNORE');
  return { calls, invoke };
}

test('Refuser une iframe même de même origine', () => {
  const { calls, invoke } = setup();
  assert.throws(() => invoke({ url: 'plume://app/index.html' }), /IPC/);
  assert.equal(calls.length, 0);
});

test('Aucun lancement hors Windows, sans focus ou sans fenêtre valide', async () => {
  for (const options of [{ platform: 'linux' }, { focused: false }, { handle: Buffer.alloc(8) }, { handle: Buffer.alloc(2) }]) {
    const { calls, invoke } = setup(options);
    assert.equal(await invoke(), false);
    assert.equal(calls.length, 0);
  }
});

test('Conserver le HWND 64 bits et contrôler la cible avant les touches', async () => {
  const handle = Buffer.alloc(8);
  handle.writeBigInt64LE(9007199254740993n);
  const { calls, invoke } = setup({ handle });
  const pending = invoke();
  const script = calls[0].args.at(-1);
  assert.ok(script.includes("Start([long]'9007199254740993')"));
  assert.ok(!script.includes('ARGUMENT_IGNORE'));
  assert.match(script, /if \(GetForegroundWindow\(\).ToInt64\(\) != target\) return false;\s+keybd_event\(91/);
  assert.ok(script.includes("$ErrorActionPreference = 'Stop'"));
  assert.equal(calls[0].options.timeout, 10000);
  calls[0].done(null);
  assert.equal(await pending, true);
});

test('Bloquer les appels simultanés et permettre un nouvel essai après échec', async () => {
  const { calls, invoke } = setup();
  const first = invoke();
  assert.equal(await invoke(), false);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args.at(-1).includes("Start([long]'42')"));
  calls[0].done(new Error('PowerShell exit 1'));
  assert.equal(await first, false);
  const second = invoke();
  calls[1].done(null);
  assert.equal(await second, true);
});
