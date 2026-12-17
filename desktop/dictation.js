'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const readline = require('node:readline');

// Script constant. La langue passe par l'environnement, jamais par le code.
// System.Speech utilise les modèles installés sur le PC, sans fichier audio.
const script = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$engine = $null
$failure = 'engine'
function Publish($kind, $value) {
  $line = ConvertTo-Json -Compress -InputObject @{kind=$kind;value=$value}
  [Console]::WriteLine($line)
  [Console]::Out.Flush()
}
try {
  Add-Type -AssemblyName System.Speech
  $installed = @([System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers())
  $lang = $env:PLUME_SPEECH_LANG
  $model = $installed | Where-Object { $_.Culture.Name -eq $lang } | Select-Object -First 1
  if (!$model) {
    $prefix = $lang.Split('-')[0]
    $model = $installed | Where-Object { $_.Culture.TwoLetterISOLanguageName -eq $prefix } | Select-Object -First 1
  }
  if (!$model) { Publish 'error' 'language'; return }
  $engine = [System.Speech.Recognition.SpeechRecognitionEngine]::new($model)
  $engine.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
  $failure = 'microphone'
  $engine.SetInputToDefaultAudioDevice()
  Publish 'ready' $model.Culture.Name
  $idle = [Diagnostics.Stopwatch]::StartNew()
  while ($idle.Elapsed.TotalSeconds -lt 45) {
    $result = $engine.Recognize([TimeSpan]::FromSeconds(5))
    if ($result -and $result.Text) {
      Publish 'text' $result.Text
      $idle.Restart()
    }
  }
  Publish 'end' 'silence'
} catch {
  Publish 'error' $failure
} finally {
  if ($engine) { $engine.Dispose() }
}
`;

function localeOf(lang) {
  return typeof lang === 'string' && /^[a-z]{2}(-[a-z]{2})?$/i.test(lang) ? lang : 'fr-BE';
}

function start(lang, emit, launch = spawn) {
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32',
    'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return startProcess(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
    { PLUME_SPEECH_LANG: localeOf(lang) }, emit, launch);
}

// Vosk est prioritaire lorsque son environnement et son modèle sont installés.
// Les chemins sont déterminés par le processus principal, jamais par le document.
function startOffline(lang, emit, directory, launch = spawn, platform = process.platform) {
  const language = localeOf(lang).split('-')[0].toLowerCase();
  const python = platform === 'win32' ? path.join(directory, 'venv', 'Scripts', 'python.exe')
    : path.join(directory, 'venv', 'bin', 'python');
  const model = path.join(directory, 'models', language);
  const supported = ['fr', 'nl', 'en', 'de'].includes(language);
  const runtime = path.join(directory, 'runtime', platform === 'win32' ? 'plume-speech.exe' : 'plume-speech');
  const nativeInstalled = fs.existsSync(runtime);
  const installed = nativeInstalled || fs.existsSync(python);
  if (supported && installed && fs.existsSync(path.join(model, 'conf', 'model.conf'))) {
    const env = { PLUME_SPEECH_LANG: language, PLUME_SPEECH_MODEL: model };
    if (nativeInstalled) return startProcess(runtime, [], env, emit, launch, 60000);
    let source;
    try { source = fs.readFileSync(path.join(__dirname, 'dictation-vosk.py'), 'utf8'); }
    catch { emit({ kind: 'error', value: 'offline' }); return () => {}; }
    return startProcess(python, ['-I', '-u', '-c', source],
      env, emit, launch, 60000);
  }
  if (platform === 'win32') return start(lang, emit, launch);
  emit({ kind: 'error', value: installed ? 'language' : 'offline' });
  return () => {};
}

function startProcess(exe, args, env, emit, launch, timeout = 20000) {
  let child;
  try {
    child = launch(exe, args, {
      windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, ...env }
    });
  } catch {
    emit({ kind: 'error', value: 'engine' });
    return () => {};
  }
  const lines = readline.createInterface({ input: child.stdout });
  let closed = false, ready = false;
  const watchdog = setTimeout(() => finish('error', 'timeout'), timeout);
  function finish(kind = 'end', value = 'stop') {
    if (closed) return;
    closed = true;
    clearTimeout(watchdog);
    lines.close();
    if (child.exitCode === null && !child.killed) child.kill();
    emit({ kind, value });
  }
  lines.on('error', () => finish('error', 'engine'));
  child.stdout.on('error', () => finish('error', 'engine'));
  child.once('error', () => finish('error', 'engine'));
  child.once('close', () => finish('error', 'engine'));
  lines.on('line', line => {
    if (closed) return;
    let message;
    try { message = JSON.parse(line); } catch { return finish('error', 'engine'); }
    const { kind, value } = message || {};
    if (typeof value !== 'string' || value.length > 8192) return finish('error', 'engine');
    if (kind === 'error' || kind === 'end') return finish(kind, value);
    if (kind === 'ready' && !ready) {
      ready = true;
      clearTimeout(watchdog);
    } else if (kind !== 'text' || !ready) return finish('error', 'engine');
    emit({ kind, value });
  });
  return () => finish();
}

module.exports = { start, startOffline };
