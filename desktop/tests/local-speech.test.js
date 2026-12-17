'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { EventEmitter } = require('node:events');
const { start } = require('../dictation');

function fixture(language) {
  const events = [];
  const child = new EventEmitter();
  let options, args;
  child.stdout = new PassThrough();
  child.exitCode = null;
  child.kill = () => { child.killed = true; };
  const stop = start(language, e => events.push(e), (_, a, o) => {
    options = o; args = a;
    return child;
  });
  const send = (kind, value) => child.stdout.write(JSON.stringify({ kind, value }) + '\n');
  return { stop, send, child, events, options, args };
}

test('Livrer le texte accentué une fois et couper le micro à l’arrêt', () => {
  const f = fixture('fr-BE');
  f.send('ready', 'fr-FR');
  f.send('text', 'École à Liège');
  f.stop(); f.stop();
  f.send('text', 'retard');
  f.child.emit('close');
  assert.equal(f.child.killed, true);
  assert.deepEqual(f.events.map(e => e.value), ['fr-FR', 'École à Liège', 'stop']);
});

test('Ne pas interpréter la langue comme du code et refuser le texte prématuré', () => {
  const f = fixture('fr-FR; echo INVALID');
  assert.equal(f.options.env.PLUME_SPEECH_LANG, 'fr-BE');
  assert.ok(!f.args.join(' ').includes('INVALID'));
  f.send('text', 'prématuré');
  assert.deepEqual(f.events, [{ kind: 'error', value: 'engine' }]);
});

test('Propager les pannes et libérer le processus une seule fois', () => {
  for (const reason of ['language', 'microphone', 'engine']) {
    const f = fixture('nl-BE');
    f.send('error', reason);
    f.child.emit('close');
    assert.deepEqual(f.events, [{ kind: 'error', value: reason }]);
    assert.ok(f.child.killed);
  }
});

test('Windows : exécuter System.Speech sans micro avec une langue absente',
  { skip: process.platform !== 'win32', timeout: 30000 }, async () => {
    const event = await new Promise(resolve => start('zz-ZZ', resolve));
    assert.deepEqual(event, { kind: 'error', value: 'language' });
  });

test('Une erreur synchrone de lancement ne laisse pas de session active', () => {
  const events = [];
  const stop = start('fr-BE', e => events.push(e), () => { throw new Error('spawn'); });
  stop();
  assert.deepEqual(events, [{ kind: 'error', value: 'engine' }]);
});

test('Une panne du flux vocal libère la session', () => {
  const f = fixture('fr-BE');
  f.send('ready', 'fr-FR');
  f.child.stdout.emit('error', new Error('pipe'));
  f.stop();
  assert.deepEqual(f.events.map(e => e.value), ['fr-FR', 'engine']);
  assert.ok(f.child.killed);
});

test('Une seconde erreur du flux après arrêt ne provoque pas de crash', () => {
  const f = fixture('fr-BE');
  f.stop();
  f.child.stdout.emit('error', new Error('pipe'));
  f.child.stdout.emit('error', new Error('pipe'));
  assert.deepEqual(f.events, [{ kind: 'end', value: 'stop' }]);
});
