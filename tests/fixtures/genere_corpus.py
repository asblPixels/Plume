"""Corpus de test reproductible (V8-29) : documents d'exemple générés, sans aucun fichier externe.
Usage : python3 tests/fixtures/genere_corpus.py   → tests/fixtures/corpus/fmt/
Les tests lisent ce dossier par défaut (variable PLUME_TEST_DIR pour un autre corpus)."""
import io, os, zipfile
from docx import Document
from docx.shared import Pt, RGBColor
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'corpus', 'fmt')
os.makedirs(OUT, exist_ok=True)

def image_png():
    im = Image.new('RGB', (240, 120), '#E8F4F1'); d = ImageDraw.Draw(im)
    d.rectangle((10, 10, 230, 110), outline='#087766', width=4); d.text((70, 52), 'Pixel ASBL', fill='#0F1E36')
    b = io.BytesIO(); im.save(b, 'PNG'); b.seek(0); return b

def docx():
    d = Document()
    d.core_properties.title = 'Rapport complexe'; d.core_properties.author = 'Corpus Plume'
    d.add_heading('Rapport annuel 2026', 1)
    p = d.add_paragraph('Ce rapport présente les activités de l’atelier : '); r = p.add_run('réparation'); r.bold = True
    p.add_run(', '); r = p.add_run('formation'); r.italic = True; p.add_run(' et '); r = p.add_run('récupération de données'); r.underline = True; p.add_run('.')
    r = d.add_paragraph().add_run('Texte en couleur et en 14 pt.'); r.font.size = Pt(14); r.font.color.rgb = RGBColor(0x08, 0x77, 0x66)
    d.add_heading('Activités', 2)
    for t in ['Diagnostic PC et portables', 'Remplacement SSD et RAM', 'Ateliers numériques']: d.add_paragraph(t, style='List Bullet')
    for t in ['Accueil sur rendez-vous', 'Diagnostic 25 €', 'Devis écrit']: d.add_paragraph(t, style='List Number')
    d.add_heading('Chiffres', 2)
    t = d.add_table(rows=4, cols=3); t.style = 'Table Grid'
    for i, row in enumerate([['Service', 'Clients', 'Satisfaction'], ['Réparation', '120', '96 %'], ['Formation', '45', '98 %'], ['Données', '30', '95 %']]):
        for j, v in enumerate(row): t.cell(i, j).text = v
    d.add_heading('Illustration', 2)
    d.add_picture(image_png())
    d.add_paragraph('Caractères spéciaux : « guillemets », l’apostrophe, 50 €, œuvre, — tiret, … points.')
    d.add_page_break()
    d.add_heading('Annexe', 1); d.add_paragraph('Deuxième page du document.')
    d.save(os.path.join(OUT, 'complexe.docx'))

def odt():
    ns = ('xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" '
          'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" '
          'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"')
    content = (f'<?xml version="1.0" encoding="UTF-8"?><office:document-content {ns} office:version="1.2">'
               '<office:automatic-styles><style:style style:name="G" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles>'
               '<office:body><office:text><text:h text:outline-level="1">Rapport annuel 2026</text:h>'
               '<text:p>Activités de l’atelier : <text:span text:style-name="G">réparation</text:span> et formation.</text:p>'
               '<text:list><text:list-item><text:p>Diagnostic</text:p></text:list-item><text:list-item><text:p>Formation</text:p></text:list-item></text:list>'
               '<table:table><table:table-column table:number-columns-repeated="2"/>'
               '<table:table-row><table:table-cell><text:p>Service</text:p></table:table-cell><table:table-cell><text:p>Clients</text:p></table:table-cell></table:table-row>'
               '<table:table-row><table:table-cell><text:p>Réparation</text:p></table:table-cell><table:table-cell><text:p>120</text:p></table:table-cell></table:table-row></table:table>'
               '<text:p>« guillemets », 50 €, œuvre.</text:p></office:text></office:body></office:document-content>')
    manifest = ('<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">'
                '<manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>'
                '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>')
    with zipfile.ZipFile(os.path.join(OUT, 'complexe.odt'), 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype', (2026, 1, 1, 0, 0, 0)), 'application/vnd.oasis.opendocument.text')
        z.writestr(zipfile.ZipInfo('content.xml', (2026, 1, 1, 0, 0, 0)), content, zipfile.ZIP_DEFLATED)
        z.writestr(zipfile.ZipInfo('META-INF/manifest.xml', (2026, 1, 1, 0, 0, 0)), manifest, zipfile.ZIP_DEFLATED)

def textes():
    open(os.path.join(OUT, 'complexe.rtf'), 'w', encoding='ascii').write(
        r'{\rtf1\ansi\ansicpg1252\deff0{\fonttbl{\f0 Arial;}}{\pard\b\fs32 Rapport annuel 2026\b0\par}'
        r'{\pard Activit\'e9s : \b r\'e9paration\b0 , \i formation\i0 .\par}'
        r'\trowd\cellx3000\cellx6000 Service\cell Clients\cell\row\trowd\cellx3000\cellx6000 R\'e9paration\cell 120\cell\row'
        r'{\pard 50 \'80, \'9cuvre.\par}}')
    open(os.path.join(OUT, 'complexe.md'), 'w', encoding='utf-8').write(
        '# Rapport annuel 2026\n\nActivités : **réparation**, *formation*.\n\n- Diagnostic\n- Formation\n\n1. Accueil\n2. Devis\n\n| Service | Clients |\n|---|---|\n| Réparation | 120 |\n\n50 €, œuvre.\n')
    open(os.path.join(OUT, 'complexe.html'), 'w', encoding='utf-8').write(
        '<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>Rapport</title><h1>Rapport annuel 2026</h1>'
        '<p>Activités : <b>réparation</b>, <i>formation</i>.</p><ul><li>Diagnostic</li><li>Formation</li></ul>'
        '<table><tr><td>Service</td><td>Clients</td></tr><tr><td>Réparation</td><td>120</td></tr></table><p>50 €, œuvre.</p></html>')

docx(); odt(); textes()
print('Corpus généré dans', OUT, ':', ', '.join(sorted(os.listdir(OUT))))
