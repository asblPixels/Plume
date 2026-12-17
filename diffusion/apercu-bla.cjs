'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const pkg = path.join(__dirname, 'node_modules', 'bla-agents');
const metadata = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
if (metadata.name !== 'bla-agents' || metadata.version !== '3.10.12')
  throw Error('Version locale de BLA inattendue');
const bin = typeof metadata.bin === 'string' ? metadata.bin : metadata.bin.bla || metadata.bin['bla-agents'];
const cli = path.resolve(pkg, bin);
if (!cli.startsWith(pkg + path.sep)) throw Error('Chemin CLI invalide');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-preview-'));
try {
  require('./preparer.cjs')(path.dirname(__dirname), path.join(tmp, 'dist'));
  execFileSync(process.execPath, [cli, 'harden', '.', '--dry-run'], {
    cwd: tmp, timeout: 60000, stdio: ['ignore', 'inherit', 'inherit'],
    env: { PATH: process.env.PATH, HOME: tmp, USERPROFILE: tmp, SystemRoot: process.env.SystemRoot }
  });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
