"""Visuels NSIS sobres, sans version incrustée. Dépendance de génération : Pillow.
Usage : python outils/installer_artwork.py (police DejaVu Sans requise).
Les BMP RGB 24 bits produits sont distribués avec les sources de l’installeur.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
ROOT = Path(__file__).resolve().parents[1]
FONT = Path('/usr/share/fonts/truetype/dejavu')
logo = Image.open(ROOT / 'icons/icon-512.png').convert('RGBA')
out = ROOT / 'desktop/installer'

def font(size, bold=False):
    return ImageFont.truetype(str(FONT / ('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')), size)

def centered(draw, text, y, size, color, width=164, bold=False):
    f = font(size, bold)
    box = draw.textbbox((0, 0), text, font=f)
    draw.text(((width - box[2]) / 2, y), text, font=f, fill=color)

side = Image.new('RGB', (164, 314))
d = ImageDraw.Draw(side)
for y in range(314):
    t = y / 313
    d.line((0, y, 163, y), fill=tuple(round(a * (1-t) + b*t) for a,b in zip((22, 49, 79), (10, 20, 36))))
mark = logo.resize((108, 108), Image.Resampling.LANCZOS)
side.paste(mark, (28, 54), mark)
centered(d, 'Plume', 176, 27, '#FFFFFF', bold=True)
centered(d, 'Vos documents.', 222, 11, '#C0D4E5')
centered(d, 'Simplement.', 239, 11, '#C0D4E5')
centered(d, "Pixel’s ASBL", 284, 9, '#83ADCA')
side.save(out / 'plume-sidebar.bmp')
header = Image.new('RGB', (150, 57), '#FFFFFF')
mark = logo.resize((40, 40), Image.Resampling.LANCZOS)
header.paste(mark, (5, 8), mark)
d = ImageDraw.Draw(header)
d.text((53, 16), 'Plume', font=font(22, True), fill='#143250')
header.save(out / 'plume-header.bmp')
