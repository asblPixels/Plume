'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Langue = require('../js/langue.js');

// Vérifier tous les nœuds de texte du gabarit À propos, y compris les trois éditions.
const source = fs.readFileSync(path.join(__dirname, '../js/backstage.js'), 'utf8');
const about = source.slice(source.indexOf("case 'about':"), source.indexOf('/* ---------- Boîtes de dialogue'));
const template = about.slice(about.indexOf('html: `') + 7, about.lastIndexOf('`'));
const constants = new Set(["Pixel's ASBL", '— Boussu', 'Mehdy Sghaiar', 'Stéphane Quain', 'info@asblpixels.be', 'asblpixels.be', 'facebook.com/asblpixels', 'asblpixels.github.io/Plume', 'github.com/asblPixels/Plume']);
for (const [code, heading] of [['nl','Dankwoord'],['de','Danksagung'],['en','Acknowledgements']]) {
  test('À propos : toutes les chaînes et éditions disponibles en ' + code, () => {
    Langue.preparer(require('../lang/' + code + '.json'));
    for (const edition of ['application installée sur cet ordinateur','application mobile','version Online (navigateur)']) {
      const rendered = template.replace('${htmlEsc(App.VERSION)}','10.0.0').replace('${edition}',edition);
      const texts = rendered.split(/<[^>]*>/).map(s => s.trim()).filter(s => /[A-Za-zÀ-ÿ]{2}/.test(s));
      assert.ok(texts.length > 50);
      const missing = texts.filter(s => !constants.has(s) && Langue.cle(s) == null);
      assert.deepEqual(missing, [], edition);
    }
    // Une traduction par motif peut être identique en anglais et en allemand.
    const version = code === 'nl' ? 'Versie 10.0.0' : 'Version 10.0.0';
    assert.equal(Langue.cle('Version 10.0.0'), version);
    assert.equal(Langue.t('Version 10.0.0'), version);
    assert.equal(Langue.cle('Phrase française volontairement absente du dictionnaire'), null);
    assert.equal(Langue.t('Remerciements'), heading);
    assert.equal(Langue.t('asblpixels.be'), 'asblpixels.be');
  });
}
