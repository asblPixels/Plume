"""Génère les sources SVG originales de l’icône Plume, sans dépendance de police."""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1] / 'icons'

def icon(maskable=False):
    background = '<rect width="512" height="512" fill="url(#bg)"/>' if maskable else '<rect x="16" y="16" width="480" height="480" rx="112" fill="url(#bg)"/>'
    transform = 'translate(256 256) scale(.8) translate(-256 -256)' if maskable else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Plume : une plume d’écriture">
<title>Plume</title>
<defs>
<linearGradient id="bg" x2="1" y2="1"><stop stop-color="#183E68"/><stop offset="1" stop-color="#0C172D"/></linearGradient>
<linearGradient id="feather" x2=".3" y2="1"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#C3DFEF"/></linearGradient>
</defs>
{background}
<g transform="{transform}">
<path d="M127 382C147 334 148 280 187 239L181 271C196 231 222 201 254 180L248 215C290 158 346 163 382 119C397 190 363 253 309 273L345 266C322 297 282 312 250 314L276 329C227 330 195 349 161 373L126 403L138 377Z" fill="url(#feather)"/>
<path d="M139 377C199 292 279 230 345 176C298 230 210 316 139 377Z" fill="#38DFC1"/>
</g>
</svg>'''

if __name__ == '__main__':
    for name, maskable in [('favicon.svg', False), ('maskable.svg', True)]:
        (ROOT / name).write_text(icon(maskable), encoding='utf-8')

    # Même symbole pour le ruban, l’accueil, À propos et l’atelier PDF.
    import re
    page = ROOT.parent / 'index.html'
    source = icon(False)
    inner = source[source.index('<defs>'):source.rindex('</svg>')]
    inner = inner.replace('"bg"', '"plumeIconBg"').replace('#bg', '#plumeIconBg').replace('"feather"', '"plumeIconFeather"').replace('#feather', '#plumeIconFeather')
    symbol = '<symbol id="plume-logo" viewBox="0 0 512 512">' + inner + '</symbol>'
    text = re.sub(r'<symbol id="plume-logo".*?</symbol>', lambda _: symbol, page.read_text(), flags=re.S)
    page.write_text(text)
