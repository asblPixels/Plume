qpdf 12.2.0 Windows x64 MSVC distribution

Archive: https://github.com/qpdf/qpdf/releases/download/v12.2.0/qpdf-12.2.0-msvc64.zip
SHA256: 7cf812816e7d688e6d782fb7c060ee18613e6366568f6de4819bfa7db7a05cbc
Checksum source: https://github.com/qpdf/qpdf/releases/download/v12.2.0/qpdf-12.2.0.sha256
License and notice: https://github.com/qpdf/qpdf/tree/v12.2.0 (LICENSE.txt, NOTICE.md).
Only qpdf.exe and qpdf30.dll are redistributed. Microsoft runtime DLLs from
upstream are deliberately excluded because their redistribution requires a
separate license grant to the publisher.

Prerequisite: Microsoft Visual C++ 2015–2022 Redistributable (x64), installed
through Microsoft's official installer: https://aka.ms/vs/17/release/vc_redist.x64.exe
This optional component is unavailable when its runtime prerequisite is missing.
The Windows CI smoke check uses the runtime already installed on the runner;
it does not establish that the package runs on a clean Windows installation.

Run `npm run prepare-qpdf` in desktop on Windows x64 before packaging.
The build verifies the pinned archive before selecting the qpdf executable and qpdf library only.
No runtime download or system installation is performed.

SHA-256 of selected upstream files (unchanged):
- `qpdf.exe`: `0e3f88691dae68291cd025cf6f5dfab6e19e0c9d48135c4130025cc3b69d3a2d`
- `qpdf30.dll`: `41a3c881e8223dbe914f0d404a84c67525544992d2915025aa46ab9e34e88190`
