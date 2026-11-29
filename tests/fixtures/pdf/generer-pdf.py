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

for f in (simple, signets, formulaire, scanne, protege, formats, images_tableaux, accents): f()
for n in sorted(os.listdir(D)):
    if n.endswith('.pdf'): print(n, os.path.getsize(P(n)))
