#!/usr/bin/env python3
"""Génère les PDF de test de Plume (reportlab + Pillow + pypdf). Usage : python3 generer-pdf.py"""
import io, os
from reportlab.lib.pagesizes import A4, letter, landscape
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Image as RLImage, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter

D = os.path.dirname(os.path.abspath(__file__))
P = lambda n: os.path.join(D, n)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'

def simple():
    c = canvas.Canvas(P('texte-simple.pdf'), pagesize=A4); c.setTitle('Texte simple')
    c.setFont('Helvetica-Bold', 20); c.drawString(72, 760, 'Texte simple')
    c.setFont('Helvetica', 12)
    for i, l in enumerate(['Ceci est un PDF de test contenant une seule page.', 'Plume doit pouvoir en extraire et modifier le texte.', 'Ligne trois : 1234567890.']):
        c.drawString(72, 720 - 18 * i, l)
    c.save()

def signets():
    c = canvas.Canvas(P('signets-liens.pdf'), pagesize=A4); c.setTitle('Signets et liens')
    for i in range(1, 13):
        k = 'p%d' % i
        c.bookmarkPage(k); c.addOutlineEntry('Chapitre %d' % i, k, level=0)
        if i % 3 == 0: c.addOutlineEntry('Section %d.1' % i, k, level=1)
        c.setFont('Helvetica-Bold', 22); c.drawString(72, 760, 'Chapitre %d' % i)
        c.setFont('Helvetica', 12); c.drawString(72, 720, 'Contenu de la page %d sur 12.' % i)
        c.setFillColor(colors.blue)
        c.drawString(72, 680, 'Aller au chapitre %d' % (i % 12 + 1)); c.linkRect('', 'p%d' % (i % 12 + 1), (72, 676, 230, 692), relative=0)
        c.drawString(72, 650, 'https://www.asblpixels.be'); c.linkURL('https://www.asblpixels.be', (72, 646, 230, 662), relative=0)
        c.setFillColor(colors.black); c.showPage()
    c.showOutline(); c.save()

def formulaire():
    c = canvas.Canvas(P('formulaire.pdf'), pagesize=A4); c.setTitle('Formulaire AcroForm')
    f = c.acroForm; c.setFont('Helvetica-Bold', 16); c.drawString(72, 780, "Formulaire d'inscription")
    c.setFont('Helvetica', 11)
    c.drawString(72, 740, 'Nom :'); f.textfield(name='nom', x=160, y=730, width=250, height=20, value='Dupont', borderStyle='inset')
    c.drawString(72, 705, 'Prénom :'); f.textfield(name='prenom', x=160, y=695, width=250, height=20, borderStyle='inset')
    c.drawString(72, 670, 'Remarques :'); f.textfield(name='remarques', x=160, y=620, width=250, height=60, fieldFlags='multiline', borderStyle='inset')
    c.drawString(72, 590, "J'accepte :"); f.checkbox(name='accepte', x=160, y=587, size=16, checked=True)
    c.drawString(72, 565, 'Newsletter :'); f.checkbox(name='newsletter', x=160, y=562, size=16)
    c.drawString(72, 535, 'Statut :')
    for i, (v, t) in enumerate([('membre', 'Membre'), ('benevole', 'Bénévole'), ('visiteur', 'Visiteur')]):
        f.radio(name='statut', value=v, x=160 + i * 100, y=532, size=16, selected=(v == 'membre'))
        c.drawString(182 + i * 100, 536, t)
    c.drawString(72, 500, 'Commune :')
    f.choice(name='commune', value='Boussu', options=['Boussu', 'Mons', 'Quaregnon', 'Saint-Ghislain'], x=160, y=490, width=150, height=20, fieldFlags='combo')
    c.save()

def scanne():
    img = Image.new('L', (1240, 1754), 255); d = ImageDraw.Draw(img)
    d.text((120, 150), 'Document scanné', font=ImageFont.truetype(FONT, 64), fill=0)
    ft = ImageFont.truetype(FONT, 36)
    for i, l in enumerate(['Cette page est une image sans couche de texte.', "L'OCR de Plume doit retrouver : été, à Mons, 2024.", 'Facture n° 12345 — Montant : 150,00 €']):
        d.text((120, 300 + i * 70), l, font=ft, fill=0)
    buf = io.BytesIO(); img.save(buf, 'JPEG', quality=60); buf.seek(0)
    from reportlab.lib.utils import ImageReader
    c = canvas.Canvas(P('scanne.pdf'), pagesize=A4); c.drawImage(ImageReader(buf), 0, 0, *A4); c.save()

def protege():
    c = canvas.Canvas(P('protege.pdf'), pagesize=A4); c.setFont('Helvetica', 14)
    c.drawString(72, 760, 'Document protégé : mot de passe « plume ».'); c.save()
    r = PdfReader(P('protege.pdf')); w = PdfWriter(); w.append(r)
    w.encrypt(user_password='plume', owner_password='plume-proprio', algorithm='AES-256')
    with open(P('protege.pdf'), 'wb') as fh: w.write(fh)

def formats():
    c = canvas.Canvas(P('formats-mixtes.pdf'))
    for name, size in [('A4 portrait', A4), ('A4 paysage', landscape(A4)), ('Letter', letter)]:
        c.setPageSize(size); c.setFont('Helvetica-Bold', 24); c.drawString(50, size[1] - 70, name)
        c.setFont('Helvetica', 12); c.drawString(50, size[1] - 100, '%d x %d points' % size); c.showPage()
    c.save()

def images_tableaux():
    im = Image.new('RGB', (600, 300)); d = ImageDraw.Draw(im)
    for x in range(600): d.line([(x, 0), (x, 300)], fill=(38, int(239 - x / 4), 197 - x // 6))
    d.ellipse((220, 70, 380, 230), fill='black'); b = io.BytesIO(); im.save(b, 'PNG'); b.seek(0)
    s = getSampleStyleSheet()
    data = [['Produit', 'Quantité', 'Prix (€)']] + [['Article %d' % i, str(i * 3), '%.2f' % (i * 4.5)] for i in range(1, 9)]
    t = Table(data, colWidths=[200, 100, 100])
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#26EFC5')), ('GRID', (0, 0), (-1, -1), 0.5, colors.grey), ('ALIGN', (1, 0), (-1, -1), 'RIGHT')]))
    SimpleDocTemplate(P('images-tableaux.pdf'), pagesize=A4, title='Images et tableaux').build(
        [Paragraph('Images et tableaux', s['Title']), RLImage(b, 300, 150), Spacer(1, 20), t])

def accents():
    c = canvas.Canvas(P('accents.pdf'), pagesize=A4); c.setTitle('Accents français')
    c.setFont('Helvetica-Bold', 18); c.drawString(72, 770, 'Œuvres complètes — été à Noël')
    c.setFont('Helvetica', 13)
    for i, l in enumerate(['àâäéèêëîïôöùûüç ÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ œ Œ æ Æ ÿ',
                           "L'élève a mangé des crêpes à l'hôtel — « très bon » !",
                           'Prix : 12,50 € · n° 7 · 50 % · “guillemets” ‘simples’ …']):
        c.drawString(72, 730 - 24 * i, l)
    c.save()


# Secrets semés dans sensible.pdf : aucun ne doit survivre au masquage / à l'assainissement / à la protection (tests/pdf_sensible.py)
SECRETS = {
    'masque': 'SECRET-CAVIARDE-1234', 'calque': 'CALQUE-CACHE-5678', 'info': 'INFO-AUTEUR-2468', 'xmp': 'XMP-AUTEUR-7890',
    'piece': 'PIECE-JOINTE-3456', 'piece_annot': 'PIECE-ANNOT-5555', 'script_nomme': 'SCRIPT-NOMME-1357', 'script_ouverture': 'SCRIPT-OUVERTURE-2222',
    'script_page': 'SCRIPT-PAGE-3333', 'script_lien': 'SCRIPT-LIEN-4444', 'script_champ': 'SCRIPT-CHAMP-6060', 'formulaire': 'FORMULAIRE-VALEUR-9012',
    'commentaire': 'COMMENTAIRE-9753', 'signet': 'SIGNET-6666', 'miniature': 'MINIATURE-8080'}

def sensible():
    """PDF « sensible » : texte à caviarder, calque masqué (OCG), formulaire, pièces jointes, XMP, scripts, commentaire, signet."""
    from pypdf.generic import (ArrayObject, DictionaryObject, NameObject, NumberObject, StreamObject, TextStringObject, FloatObject, DecodedStreamObject)
    S = SECRETS
    b = io.BytesIO(); c = canvas.Canvas(b, pagesize=A4, pageCompression=1, invariant=1); c.setTitle('Titre public'); c.setAuthor(S['info'])
    c.setFont('Helvetica-Bold', 18); c.drawString(72, 780, 'Dossier de test confidentiel')
    c.setFont('Helvetica', 12); c.drawString(72, 740, 'Nom du client : Jean Dupont')
    c.drawString(72, 700, 'Numero national : ' + S['masque'])
    c.drawString(72, 660, 'Texte public apres la zone masquee.')
    c.bookmarkPage('p1'); c.addOutlineEntry(S['signet'], 'p1', level=0)
    c.showPage(); c.setFont('Helvetica', 12); c.drawString(72, 780, 'Page deux publique.'); c.drawString(72, 700, 'Votre code :'); c.showPage(); c.showOutline(); c.save()
    r = PdfReader(io.BytesIO(b.getvalue())); w = PdfWriter(clone_from=r)
    reg = w._add_object
    # calque masqué : contenu marqué /OC, éteint par défaut
    ocg = reg(DictionaryObject({NameObject('/Type'): NameObject('/OCG'), NameObject('/Name'): TextStringObject('Calque masque')}))
    w._root_object[NameObject('/OCProperties')] = DictionaryObject({NameObject('/OCGs'): ArrayObject([ocg]),
        NameObject('/D'): DictionaryObject({NameObject('/OFF'): ArrayObject([ocg]), NameObject('/Order'): ArrayObject([ocg])})})
    p0, p1 = w.pages[0], w.pages[1]
    res = p0['/Resources']
    res[NameObject('/Properties')] = DictionaryObject({NameObject('/oc1'): ocg})
    fonts = res['/Font']; fname = list(fonts.keys())[0]
    st = DecodedStreamObject(); st.set_data(('/OC /oc1 BDC BT %s 12 Tf 72 600 Td (%s) Tj ET EMC' % (fname, S['calque'])).encode())
    cont = p0['/Contents']; arr = ArrayObject([cont if not isinstance(cont, ArrayObject) else cont[0], reg(st)])
    p0[NameObject('/Contents')] = arr
    # miniature de page (image) dont les octets contiennent un secret
    th = DecodedStreamObject(); th.set_data(S['miniature'].encode().ljust(48, b' '))
    th.update({NameObject('/Width'): NumberObject(4), NameObject('/Height'): NumberObject(4), NameObject('/ColorSpace'): NameObject('/DeviceRGB'), NameObject('/BitsPerComponent'): NumberObject(8)})
    p0[NameObject('/Thumb')] = reg(th)
    # XMP
    xmp = DecodedStreamObject(); xmp.set_data(('<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
        '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator><rdf:Seq><rdf:li>%s</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>' % S['xmp']).encode())
    xmp.update({NameObject('/Type'): NameObject('/Metadata'), NameObject('/Subtype'): NameObject('/XML')})
    w._root_object[NameObject('/Metadata')] = reg(xmp)
    # pièces jointes : au niveau du document et dans une annotation
    w.add_attachment('piece-secrete.txt', ('Contenu : ' + S['piece']).encode())
    ef = DecodedStreamObject(); ef.set_data(('Annexe : ' + S['piece_annot']).encode()); ef[NameObject('/Type')] = NameObject('/EmbeddedFile')
    fs = DictionaryObject({NameObject('/Type'): NameObject('/Filespec'), NameObject('/F'): TextStringObject('annexe.txt'), NameObject('/EF'): DictionaryObject({NameObject('/F'): reg(ef)})})
    annots = [
        DictionaryObject({NameObject('/Type'): NameObject('/Annot'), NameObject('/Subtype'): NameObject('/FileAttachment'), NameObject('/Rect'): ArrayObject([FloatObject(500), FloatObject(500), FloatObject(520), FloatObject(520)]), NameObject('/FS'): reg(fs), NameObject('/Contents'): TextStringObject('Annexe')}),
        DictionaryObject({NameObject('/Type'): NameObject('/Annot'), NameObject('/Subtype'): NameObject('/Text'), NameObject('/Rect'): ArrayObject([FloatObject(500), FloatObject(400), FloatObject(520), FloatObject(420)]), NameObject('/Contents'): TextStringObject(S['commentaire'])}),
        DictionaryObject({NameObject('/Type'): NameObject('/Annot'), NameObject('/Subtype'): NameObject('/Link'), NameObject('/Rect'): ArrayObject([FloatObject(72), FloatObject(770), FloatObject(300), FloatObject(790)]), NameObject('/Border'): ArrayObject([NumberObject(0), NumberObject(0), NumberObject(0)]),
                          NameObject('/A'): DictionaryObject({NameObject('/S'): NameObject('/JavaScript'), NameObject('/JS'): TextStringObject("app.alert('%s')" % S['script_lien'])})})]
    p1[NameObject('/Annots')] = ArrayObject([reg(a) for a in annots])
    # formulaire : champ texte rempli (avec apparence) et action de calcul
    ap = DecodedStreamObject(); ap.set_data(('/Tx BMC BT /Helv 12 Tf 2 5 Td (%s) Tj ET EMC' % S['formulaire']).encode())
    ap.update({NameObject('/Type'): NameObject('/XObject'), NameObject('/Subtype'): NameObject('/Form'), NameObject('/BBox'): ArrayObject([FloatObject(0), FloatObject(0), FloatObject(250), FloatObject(20)])})
    helv = reg(DictionaryObject({NameObject('/Type'): NameObject('/Font'), NameObject('/Subtype'): NameObject('/Type1'), NameObject('/BaseFont'): NameObject('/Helvetica'), NameObject('/Encoding'): NameObject('/WinAnsiEncoding')}))
    ap[NameObject('/Resources')] = DictionaryObject({NameObject('/Font'): DictionaryObject({NameObject('/Helv'): helv})})
    field = reg(DictionaryObject({NameObject('/Type'): NameObject('/Annot'), NameObject('/Subtype'): NameObject('/Widget'), NameObject('/FT'): NameObject('/Tx'), NameObject('/T'): TextStringObject('code'),
        NameObject('/V'): TextStringObject(S['formulaire']), NameObject('/DA'): TextStringObject('/Helv 12 Tf 0 g'), NameObject('/Rect'): ArrayObject([FloatObject(160), FloatObject(695), FloatObject(410), FloatObject(715)]),
        NameObject('/P'): p1.indirect_reference, NameObject('/AP'): DictionaryObject({NameObject('/N'): reg(ap)}), NameObject('/F'): NumberObject(4),
        NameObject('/AA'): DictionaryObject({NameObject('/K'): DictionaryObject({NameObject('/S'): NameObject('/JavaScript'), NameObject('/JS'): TextStringObject("event.value='%s'" % S['script_champ'])})})}))
    p1['/Annots'].append(field)
    w._root_object[NameObject('/AcroForm')] = DictionaryObject({NameObject('/Fields'): ArrayObject([field]), NameObject('/DA'): TextStringObject('/Helv 0 Tf 0 g'),
        NameObject('/DR'): DictionaryObject({NameObject('/Font'): DictionaryObject({NameObject('/Helv'): helv})})})
    # scripts : nommé, à l'ouverture, à l'affichage de la page
    w.add_js("app.alert('%s');" % S['script_nomme'])
    w._root_object[NameObject('/OpenAction')] = DictionaryObject({NameObject('/S'): NameObject('/JavaScript'), NameObject('/JS'): TextStringObject("app.alert('%s')" % S['script_ouverture'])})
    p0[NameObject('/AA')] = DictionaryObject({NameObject('/O'): DictionaryObject({NameObject('/S'): NameObject('/JavaScript'), NameObject('/JS'): TextStringObject("app.alert('%s')" % S['script_page'])})})
    w.compress_identical_objects() if False else None
    for pg in w.pages: pg.compress_content_streams()
    with open(P('sensible.pdf'), 'wb') as f: w.write(f)

import sys
for f in ([globals()[n] for n in sys.argv[1:]] or (simple, signets, formulaire, scanne, protege, formats, images_tableaux, accents, sensible)): f()
for n in sorted(os.listdir(D)):
    if n.endswith('.pdf'): print(n, os.path.getsize(P(n)))
