"""Régressions de l’installeur : encodage français et visuels NSIS permanents."""
from pathlib import Path
import struct
import unittest
ROOT = Path(__file__).resolve().parents[1]

class InstallerTests(unittest.TestCase):
    def test_explicit_utf8(self):
        script = (ROOT / 'desktop/installer/plume.nsi').read_bytes()
        self.assertTrue(script.startswith(b'\xef\xbb\xbf'))
        text = script.decode('utf-8-sig')
        self.assertIn('Modèle Word', text)
        self.assertIn('/INPUTCHARSET UTF8', (ROOT / '.github/workflows/build.yml').read_text())

    def test_no_obsolete_branding(self):
        text = (ROOT / 'desktop/installer/plume.nsi').read_text(encoding='utf-8-sig')
        self.assertNotIn('noel-', text)
        self.assertNotIn('Joyeuses fêtes', text)
        self.assertIn('Installation de Plume ${VERSION}', text)
        self.assertNotIn('!define VERSION "', text)

    def test_no_forced_close(self):
        text = (ROOT / 'desktop/installer/plume.nsi').read_text(encoding='utf-8-sig')
        self.assertNotRegex(text, r'taskkill[^\n]*/F')
        self.assertIn('Call AttendreFermeturePlume', text)
        self.assertIn('Call un.AttendreFermeturePlume', text)

    def test_optional_pdf_component(self):
        script = (ROOT / 'desktop/installer/plume.nsi').read_text(encoding='utf-8-sig')
        self.assertIn('MUI_PAGE_COMPONENTS', script)
        self.assertIn('SectionIn RO', script)
        self.assertIn('File /r /x qpdf', script)
        self.assertIn('SecQpdf', script)

    def test_windows_distribution_is_installer_only(self):
        workflow = (ROOT / '.github/workflows/build.yml').read_text()
        self.assertNotIn('x64-portable.zip', workflow)
        self.assertNotIn('Compress-Archive -Path dist\\win-unpacked', workflow)
        self.assertIn('Plume-Setup-$v-x64.exe', workflow)

    def test_bitmaps_are_nsis_rgb24(self):
        for name, dimensions in [('plume-sidebar.bmp', (164, 314)), ('plume-header.bmp', (150, 57))]:
            with self.subTest(name=name):
                raw = (ROOT / 'desktop/installer' / name).read_bytes()
                self.assertEqual(raw[:2], b'BM')
                self.assertEqual(struct.unpack_from('<ii', raw, 18), dimensions)
                self.assertEqual(struct.unpack_from('<H', raw, 28)[0], 24)

if __name__ == '__main__':
    unittest.main()
