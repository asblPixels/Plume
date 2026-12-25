'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { pathToFileURL } = require('url');
const { filesFromArgv } = require('../launch-files');

test('fichiers de lancement : chemins et adresses file:// des gestionnaires de fichiers Linux', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-lancement-'));
  try {
    const doc = path.join(dir, 'Mon rapport été 100%.docx');
    const image = path.join(dir, 'photo.exe');
    for (const f of [doc, image]) fs.writeFileSync(f, 'x');
    const url = pathToFileURL(doc).href;
    assert.deepEqual(filesFromArgv(['plume', doc]), [doc]);
    assert.deepEqual(filesFromArgv(['plume', '--drapeau', url]), [doc]);
    for (const refuse of [pathToFileURL(image).href, url.replace('Mon', 'Absent'), 'https://exemple.be/a.docx', 'file:///%zz.docx', 'file:///a%2Fb.docx', 'file://serveur/a.docx'])
      assert.deepEqual(filesFromArgv(['plume', refuse]), [], refuse);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
