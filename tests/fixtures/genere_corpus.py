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

# ---- Corpus Word mesurable (V8-21) : un fichier par famille d'éléments, mesuré par tests/fidelite_word.py ----
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm

WORD = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'corpus', 'word')
os.makedirs(WORD, exist_ok=True)

def _fixe_dates(d):
    import datetime
    d.core_properties.created = d.core_properties.modified = datetime.datetime(2026, 1, 1)
    d.core_properties.author = 'Corpus Plume'; d.core_properties.last_modified_by = 'Corpus Plume'

def _champ(par, instr, affiche):
    """Champ complexe Word (fldChar begin/instr/separate/end) avec un résultat affiché."""
    def fc(t):
        r = OxmlElement('w:r'); e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), t); r.append(e); return r
    par._p.append(fc('begin'))
    r = OxmlElement('w:r'); it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve'); it.text = ' %s ' % instr; r.append(it); par._p.append(r)
    par._p.append(fc('separate')); par.add_run(affiche); par._p.append(fc('end'))

def _champ_simple(par, instr, affiche):
    f = OxmlElement('w:fldSimple'); f.set(qn('w:instr'), ' %s ' % instr)
    r = OxmlElement('w:r'); t = OxmlElement('w:t'); t.text = affiche; r.append(t); f.append(r); par._p.append(f)

def _lien(par, url, texte):
    rid = par.part.relate_to(url, 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', is_external=True)
    h = OxmlElement('w:hyperlink'); h.set(qn('r:id'), rid)
    r = OxmlElement('w:r'); t = OxmlElement('w:t'); t.text = texte; r.append(t); h.append(r); par._p.append(h)

def _img(couleur, texte, w=200, h=100):
    im = Image.new('RGB', (w, h), couleur); dr = ImageDraw.Draw(im); dr.text((10, h // 2 - 6), texte, fill='#000000')
    b = io.BytesIO(); im.save(b, 'PNG'); b.seek(0); return b

def word_styles():
    d = Document(); _fixe_dates(d)
    d.add_heading('Guide de l’atelier', 0)
    d.add_heading('Premier niveau', 1); d.add_paragraph('Paragraphe sous un titre de niveau un.')
    d.add_heading('Deuxième niveau', 2); d.add_paragraph('Paragraphe sous un titre de niveau deux.')
    d.add_heading('Troisième niveau', 3); d.add_paragraph('Paragraphe sous un titre de niveau trois.')
    p = d.add_paragraph('Mélange : '); p.add_run('gras').bold = True; p.add_run(', '); p.add_run('italique').italic = True
    p.add_run(', '); r = p.add_run('gras italique'); r.bold = r.italic = True; p.add_run(', '); p.add_run('souligné').underline = True; p.add_run('.')
    p = d.add_paragraph(); r = p.add_run('Texte rouge en 16 points'); r.font.size = Pt(16); r.font.color.rgb = RGBColor(0xC0, 0, 0)
    p = d.add_paragraph('Paragraphe centré.'); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p = d.add_paragraph('Paragraphe aligné à droite.'); p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p = d.add_paragraph('Paragraphe justifié qui doit être assez long pour que la justification se voie sur plusieurs lignes dans le document final.'); p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    d.add_paragraph('Une citation mise en valeur.', style='Quote')
    d.add_paragraph('Une citation intense.', style='Intense Quote')
    p = d.add_paragraph('Retrait de deux centimètres.'); p.paragraph_format.left_indent = Cm(2)
    d.add_heading('Fin du guide', 1); d.add_paragraph('Dernier paragraphe.')
    d.save(os.path.join(WORD, 'styles.docx'))

def word_listes():
    d = Document(); _fixe_dates(d)
    d.add_heading('Listes', 1)
    d.add_paragraph('Liste à puces :')
    for t in ['Pomme', 'Poire', 'Cerise']: d.add_paragraph(t, style='List Bullet')
    d.add_paragraph('Liste numérotée :')
    for t in ['Allumer le PC', 'Ouvrir Plume', 'Écrire la lettre']: d.add_paragraph(t, style='List Number')
    d.add_paragraph('Liste à deux niveaux :')
    d.add_paragraph('Matériel', style='List Bullet'); d.add_paragraph('Écran', style='List Bullet 2'); d.add_paragraph('Clavier', style='List Bullet 2')
    d.add_paragraph('Logiciel', style='List Bullet'); d.add_paragraph('Système', style='List Bullet 2')
    d.add_paragraph('Étapes détaillées :')
    d.add_paragraph('Préparer', style='List Number'); d.add_paragraph('Vérifier le câble', style='List Number 2'); d.add_paragraph('Conclure', style='List Number')
    d.add_paragraph('Fin des listes.')
    d.save(os.path.join(WORD, 'listes.docx'))

def word_sections():
    d = Document(); _fixe_dates(d)
    s = d.sections[0]
    s.header.paragraphs[0].text = 'En-tête de la section portrait'
    fp = s.footer.paragraphs[0]; fp.text = 'Pied de page – page '; _champ(fp, 'PAGE', '1')
    d.add_heading('Section portrait', 1); d.add_paragraph('Texte de la première section, en portrait.')
    s2 = d.add_section(WD_SECTION.NEW_PAGE); s2.orientation = WD_ORIENT.LANDSCAPE; s2.page_width, s2.page_height = s.page_height, s.page_width
    d.add_heading('Section paysage', 1); d.add_paragraph('Texte de la deuxième section, en paysage.')
    s3 = d.add_section(WD_SECTION.NEW_PAGE); s3.orientation = WD_ORIENT.PORTRAIT; s3.page_width, s3.page_height = s.page_width, s.page_height
    d.add_heading('Retour en portrait', 1); d.add_paragraph('Texte de la troisième section.')
    d.save(os.path.join(WORD, 'sections.docx'))

def word_entetes():
    d = Document(); _fixe_dates(d)
    s = d.sections[0]; s.different_first_page_header_footer = True
    s.first_page_header.paragraphs[0].text = 'En-tête de la première page'
    s.first_page_footer.paragraphs[0].text = 'Pied de la première page'
    hp = s.header.paragraphs[0]; hp.text = 'Atelier Pixel – en-tête courant'
    fp = s.footer.paragraphs[0]; fp.text = 'Page '; _champ(fp, 'PAGE', '2'); fp.add_run(' sur '); _champ(fp, 'NUMPAGES', '2')
    d.add_heading('En-têtes et pieds de page', 1); d.add_paragraph('Première page.')
    d.add_page_break(); d.add_paragraph('Deuxième page.')
    d.save(os.path.join(WORD, 'entetes.docx'))

def word_tableaux():
    d = Document(); _fixe_dates(d)
    d.add_heading('Tableaux', 1)
    t = d.add_table(rows=3, cols=3); t.style = 'Table Grid'
    for i, row in enumerate([['Nom', 'Âge', 'Ville'], ['Alice', '34', 'Mons'], ['Bruno', '51', 'Boussu']]):
        for j, v in enumerate(row): t.cell(i, j).text = v
    for c in t.rows[0].cells: c.paragraphs[0].runs[0].bold = True
    d.add_paragraph('Tableau avec cellules fusionnées :')
    t = d.add_table(rows=3, cols=3); t.style = 'Table Grid'
    a = t.cell(0, 0).merge(t.cell(0, 2)); a.text = 'Titre fusionné'
    t.cell(1, 0).text = 'Lundi'; t.cell(1, 1).text = '9 h'; t.cell(1, 2).text = '12 h'
    t.cell(2, 0).text = 'Mardi'; t.cell(2, 1).text = '13 h'; t.cell(2, 2).text = '17 h'
    d.add_paragraph('Tableau avec fusion verticale :')
    t = d.add_table(rows=3, cols=2); t.style = 'Table Grid'
    v = t.cell(0, 0).merge(t.cell(2, 0)); v.text = 'Équipe'
    for i, n in enumerate(['Anne', 'Marc', 'Sofia']): t.cell(i, 1).text = n
    d.add_paragraph('Tableau avec liste dans une cellule :')
    t = d.add_table(rows=1, cols=2); t.style = 'Table Grid'
    t.cell(0, 0).text = 'À faire'
    c = t.cell(0, 1); c.text = 'Acheter du papier'; c.add_paragraph('Imprimer les fiches', style='List Bullet')
    d.add_paragraph('Fin des tableaux.')
    d.save(os.path.join(WORD, 'tableaux.docx'))

def word_champs():
    d = Document(); _fixe_dates(d)
    d.add_heading('Champs et liens', 1)
    p = d.add_paragraph('Date du jour : '); _champ(p, 'DATE \\@ "dd/MM/yyyy"', '01/01/2026')
    p = d.add_paragraph('Auteur : '); _champ_simple(p, 'AUTHOR', 'Corpus Plume')
    p = d.add_paragraph('Site : '); _lien(p, 'https://www.asblpixels.be', 'asblpixels.be')
    p = d.add_paragraph('Nombre de pages : '); _champ(p, 'NUMPAGES', '1')
    p = d.add_paragraph('Titre du document : '); _champ(p, 'TITLE', 'Champs et liens')
    d.add_paragraph('Fin des champs.')
    d.save(os.path.join(WORD, 'champs.docx'))

def word_images():
    d = Document(); _fixe_dates(d)
    d.add_heading('Images', 1)
    d.add_paragraph('Une image seule :'); d.add_picture(_img('#E8F4F1', 'Image un'), width=Cm(6))
    d.add_paragraph('Une deuxième image, plus petite :'); d.add_picture(_img('#FDECC8', 'Image deux', 120, 120), width=Cm(3))
    d.add_paragraph('Une image dans un tableau :')
    t = d.add_table(rows=1, cols=2); t.style = 'Table Grid'
    t.cell(0, 0).text = 'Logo'; t.cell(0, 1).paragraphs[0].add_run().add_picture(_img('#DDE7FF', 'Trois', 90, 60), width=Cm(2))
    d.sections[0].header.paragraphs[0].add_run().add_picture(_img('#FFFFFF', 'En-tête', 80, 30), width=Cm(2))
    d.add_paragraph('Fin des images.')
    d.save(os.path.join(WORD, 'images.docx'))

def word_rapport():
    """Le rapport mixte du corpus général (titres, listes, tableau, image, saut de page)."""
    import shutil
    shutil.copy(os.path.join(OUT, 'complexe.docx'), os.path.join(WORD, 'rapport.docx'))

for f in (word_rapport, word_styles, word_listes, word_sections, word_entetes, word_tableaux, word_champs, word_images): f()
print('Corpus Word généré dans', WORD, ':', ', '.join(sorted(x for x in os.listdir(WORD) if x.endswith('.docx'))))
