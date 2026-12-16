'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const qrcode = require('../vendor/qr-transfer/qrcode.js');
const jsQR = require('../vendor/qr-reader/jsQR.js');
const window = { qrcode };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/transfert.js'), 'utf8'), { window });

function read(qr) {
  const count = qr.getModuleCount();
  const width = (count + 8) * 3;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < count * 3; y++) {
    for (let x = 0; x < count * 3; x++) {
      if (!qr.isDark(Math.floor(y / 3), Math.floor(x / 3))) continue;
      const offset = ((y + 12) * width + x + 12) * 4;
      pixels.fill(0, offset, offset + 3);
    }
  }
  return jsQR(pixels, width, width)?.data;
}

test('Relire le lien complet avant, dans et après la plage QR 23', () => {
  for (const length of [932, 1040, 1110]) {
    const link = 'https://asblpixels.github.io/Plume/#echanger=' + 'Ab12'.repeat(length / 4);
    const qr = window.Transfert.createQR(link);
    if (length === 1040) assert.equal(qr.getModuleCount(), 113);
    assert.equal(read(qr), link);
  }
});
