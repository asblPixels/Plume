'use strict';
// Explicit Windows build step. No downloads occur at application startup.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const VERSION = '12.2.0';
const SHA256 = '7cf812816e7d688e6d782fb7c060ee18613e6366568f6de4819bfa7db7a05cbc';
const URL = `https://github.com/qpdf/qpdf/releases/download/v${VERSION}/qpdf-${VERSION}-msvc64.zip`;
const FILES = ['qpdf.exe', 'qpdf30.dll'];
function verifyArchive(bytes) {
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== SHA256) throw new Error('qpdf archive SHA256 mismatch');
}
async function prepare() {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('qpdf preparation requires Windows x64');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-qpdf-'));
  const destination = path.join(__dirname, 'vendor', 'qpdf');
  try {
    const response = await fetch(URL, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`qpdf download failed: ${response.status}`);
    const chunks = []; let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 64 * 1024 * 1024) throw new Error('qpdf archive exceeds 64 MiB');
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks, size);
    verifyArchive(bytes);
    fs.writeFileSync(path.join(temp, 'archive.zip'), bytes);
    const output = path.join(temp, 'output');
    fs.mkdirSync(output);
    // Extract only exact, flat allowlisted entries. Never trust archive paths.
    const script = `Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($env:PLUME_QPDF_ARCHIVE)
try {
foreach ($name in ($env:PLUME_QPDF_FILES -split ',')) {
$entry = $zip.GetEntry('qpdf-${VERSION}-msvc64/bin/' + $name)
if ($null -eq $entry -or $entry.Length -gt 50000000) { throw 'Invalid qpdf archive entry' }
[IO.Compression.ZipFileExtensions]::ExtractToFile($entry, [IO.Path]::Combine($env:PLUME_QPDF_OUTPUT, $name))
}
} finally { $zip.Dispose() }`;
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      env: { ...process.env, PLUME_QPDF_ARCHIVE: path.join(temp, 'archive.zip'), PLUME_QPDF_OUTPUT: output, PLUME_QPDF_FILES: FILES.join(',') }, stdio: 'inherit'
    });
    fs.cpSync(path.join(__dirname, 'third-party', 'qpdf'), path.join(output, 'licenses'), { recursive: true });
    execFileSync(path.join(output, 'qpdf.exe'), ['--version'], { stdio: 'inherit' });
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.rmSync(destination, { recursive: true, force: true });
    // Le dossier temporaire et le dépôt peuvent être sur C: et D: sur les runners Windows.
    fs.cpSync(output, destination, { recursive: true });
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
if (require.main === module) prepare().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { verifyArchive, VERSION, SHA256, URL, FILES };
