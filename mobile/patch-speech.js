/* Installe le pont vocal natif dans les projets Capacitor générés (idempotent). */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sources = path.join(__dirname, 'speech');
const read = p => fs.readFileSync(p, 'utf8');
const write = (p, value) => fs.writeFileSync(p, value);
const replaceRequired = (s, re, value) => {
  if (!re.test(s)) throw Error('Structure Capacitor inattendue : ' + re);
  return s.replace(re, value);
};

function android(root) {
  const main = path.join(root, 'android/app/src/main');
  const mf = path.join(main, 'AndroidManifest.xml');
  let xml = read(mf);
  if (!xml.includes('android.permission.RECORD_AUDIO'))
    xml = replaceRequired(xml, /<\/manifest>/, '    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n</manifest>');
  if (!xml.includes('android.speech.RecognitionService')) {
    const intent = '<intent><action android:name="android.speech.RecognitionService" /></intent>';
    xml = xml.includes('</queries>') ? xml.replace('</queries>', intent + '</queries>') :
      replaceRequired(xml, /<\/manifest>/, '    <queries>' + intent + '</queries>\n</manifest>');
  }
  write(mf, xml);
  const pkg = path.join(main, 'java/be/asblpixels/plume');
  fs.copyFileSync(path.join(sources, 'PlumeSpeechPlugin.java'), path.join(pkg, 'PlumeSpeechPlugin.java'));
  const activity = path.join(pkg, 'MainActivity.java');
  let java = read(activity);
  if (!java.includes('registerPlugin(PlumeSpeechPlugin.class)')) {
    // Le template Capacitor 6 génère une classe vide ; ne jamais écraser une classe personnalisée.
    java = replaceRequired(java, /public class MainActivity extends BridgeActivity\s*\{\s*\}/,
      'public class MainActivity extends BridgeActivity {\n    @Override public void onCreate(android.os.Bundle state) {\n' +
      '        registerPlugin(PlumeSpeechPlugin.class);\n        super.onCreate(state);\n    }\n}');
    write(activity, java);
  }
}

function ios(root) {
  const app = path.join(root, 'ios/App/App');
  const delegate = path.join(app, 'AppDelegate.swift');
  let swift = read(delegate);
  const start = '// PLUME-SPEECH-BEGIN', end = '// PLUME-SPEECH-END';
  const block = start + '\n' + read(path.join(sources, 'PlumeSpeechPlugin.swift')) + '\n' + end;
  if (swift.includes(start)) {
    const from = swift.indexOf(start), to = swift.indexOf(end, from);
    if (to < 0) throw Error('Bloc Swift incomplet');
    swift = swift.slice(0, from) + block + swift.slice(to + end.length);
  } else swift += '\n\n' + block + '\n';
  write(delegate, swift);
  const storyboard = path.join(app, 'Base.lproj/Main.storyboard');
  let xml = read(storyboard);
  if (!xml.includes('customClass="PlumeBridgeViewController"')) {
    xml = replaceRequired(xml, /customClass="CAPBridgeViewController"\s+customModule="Capacitor"/,
      'customClass="PlumeBridgeViewController" customModule="App" customModuleProvider="target"');
    write(storyboard, xml);
  }
  const info = path.join(app, 'Info.plist');
  let plist = read(info);
  for (const [key, description] of [
    ['NSMicrophoneUsageDescription', 'Plume utilise le microphone pour la dictée locale.'],
    ['NSSpeechRecognitionUsageDescription', 'Plume reconnaît la parole sur cet appareil sans envoyer votre audio sur Internet.']
  ]) {
    if (!plist.includes('<key>' + key + '</key>'))
      plist = replaceRequired(plist, /<\/dict>\s*<\/plist>/,
        '\t<key>' + key + '</key>\n\t<string>' + description + '</string>\n</dict>\n</plist>');
  }
  write(info, plist);
}
module.exports = { android, ios };
if (require.main === module) {
  const target = process.argv[2];
  if (!['android', 'ios'].includes(target)) throw Error('Usage : node patch-speech.js android|ios');
  module.exports[target](__dirname);
}
