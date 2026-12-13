"""Corpus « gros fichiers » pour V8-25 (ressources mesurées), généré à la demande (jamais commité : trop lourd).

Usage : python3 tests/fixtures/generer_gros.py <dossier>
Produit dans <dossier> :
  gros-300p.pdf      PDF de 300 pages (texte, titres, dessin vectoriel, une petite image toutes les 10 pages)
  image-8000.png     image 8000 × 8000 (64 mégapixels), dégradé + bruit
  image-8000.jpg     même image en JPEG
  gros-500p.docx     document Word d'environ 500 pages (titres, paragraphes, tableau toutes les 10 pages, saut de page)
  bombe-20000.png    PNG valide de 20000 × 20000 (400 mégapixels) qui ne pèse qu'un peu plus d'1 Mo : doit être refusé
Les fichiers déjà présents et de bonne taille ne sont pas régénérés.
"""
import io, os, random, sys

D = sys.argv[1] if len(sys.argv) > 1 else '.'
os.makedirs(D, exist_ok=True)
P = lambda n: os.path.join(D, n)
random.seed(8025)
MOTS = ('plume document page texte lecture commune Belgique citoyen administration formulaire courrier '
        'demande attestation dossier service public adresse rue numero date signature region bruxelles wallonie').split()
phrase = lambda n: ' '.join(random.choice(MOTS) for _ in range(n)).capitalize() + '.'


def pdf300():
    if os.path.exists(P('gros-300p.pdf')): return
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    from PIL import Image
    im = Image.new('RGB', (200, 120)); im.putdata([(x % 256, y * 2 % 256, 128) for y in range(120) for x in range(200)])
    bi = io.BytesIO(); im.save(bi, 'PNG'); bi.seek(0)
    from reportlab.lib.utils import ImageReader
    ir = ImageReader(bi)
    c = canvas.Canvas(P('gros-300p.pdf'), pagesize=A4, pageCompression=1, invariant=1)
    for n in range(1, 301):
        c.setFont('Helvetica-Bold', 16); c.drawString(72, 790, 'Chapitre %d' % n)
        c.setFont('Helvetica', 10)
        for i in range(55): c.drawString(72, 760 - 12 * i, phrase(14)[:95])
        c.rect(60, 60, 475, 715)
        if n % 10 == 0: c.drawImage(ir, 380, 80, 150, 90)
        c.drawString(290, 40, str(n)); c.showPage()
    c.save()


def image8000():
    from PIL import Image
    if not os.path.exists(P('image-8000.png')):
        # dégradé calculé par bandes, plus un bruit léger : 64 Mpx, PNG de quelques Mo
        g = Image.linear_gradient('L').resize((8000, 8000))
        bruit = Image.effect_noise((8000, 8000), 24)
        im = Image.merge('RGB', (g, g.transpose(Image.Transpose.ROTATE_90), bruit))
        im.save(P('image-8000.png'), optimize=False, compress_level=3)
        im.save(P('image-8000.jpg'), quality=80)


def docx500():
    if os.path.exists(P('gros-500p.docx')): return
    from docx import Document
    from docx.enum.text import WD_BREAK
    d = Document()
    for n in range(1, 501):
        d.add_heading('Section %d' % n, level=1 if n % 10 == 1 else 2)
        for _ in range(6): d.add_paragraph(phrase(60))
        if n % 10 == 0:
            t = d.add_table(rows=4, cols=3); t.style = 'Table Grid'
            for r in t.rows:
                for cl in r.cells: cl.text = phrase(3)
        d.paragraphs[-1].add_run().add_break(WD_BREAK.PAGE)
    d.save(P('gros-500p.docx'))


def bombe():
    if os.path.exists(P('bombe-20000.png')): return
    import struct, zlib
    W = H = 20000
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    z = zlib.compressobj(9); ligne = b'\0' * (1 + 3 * W); data = b''.join(z.compress(ligne) for _ in range(H)) + z.flush()
    with open(P('bombe-20000.png'), 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + chunk(b'IDAT', data) + chunk(b'IEND', b''))


for f in (pdf300, image8000, docx500, bombe): f()
for n in sorted(os.listdir(D)):
    if n.startswith(('gros-', 'image-8000', 'bombe-')): print(n, os.path.getsize(P(n)))
