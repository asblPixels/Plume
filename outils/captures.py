"""Données entièrement fictives : aucun vrai document ne doit apparaître. Génère les captures d'écran du README (docs/captures/). Usage : python3 outils/captures.py (serveur http.server 8765 requis)"""
import asyncio, base64, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'captures'); os.makedirs(OUT, exist_ok=True)
URL = 'http://localhost:8765/'
TMP = '/tmp/cap'

def demo_pdf():
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    from reportlab.lib import colors
    p = f'{TMP}/convention.pdf'; c = canvas.Canvas(p, pagesize=A4)
    for n in (1, 2, 3):
        c.setFillColor(colors.HexColor('#185ABD')); c.rect(0, 780, 595, 62, fill=1, stroke=0)
        c.setFillColor(colors.white); c.setFont('Helvetica-Bold', 22); c.drawString(50, 804, "Convention de partenariat")
        c.setFillColor(colors.black); c.setFont('Helvetica', 12)
        if n == 1:
            c.drawString(50, 740, "Entre l'association Les Ateliers du Lac, 12 rue de l'Exemple, 1000 Ville,")
            c.drawString(50, 722, "et l'école des Tilleuls, représentée par sa direction.")
            c.setFont('Helvetica-Bold', 14); c.drawString(50, 680, "Article 1 — Objet")
            c.setFont('Helvetica', 12)
            for i, t in enumerate(["La présente convention fixe les modalités d'un accompagnement numérique", "des élèves et de l'équipe éducative durant l'année scolaire 2026-2027.", "Il comprend des ateliers, un soutien technique et la mise à disposition d'outils libres."]):
                c.drawString(50, 658 - i * 18, t)
            c.setFont('Helvetica-Bold', 14); c.drawString(50, 560, "Article 2 — Durée")
            c.setFont('Helvetica', 12); c.drawString(50, 538, "La convention est conclue pour douze mois à compter de sa signature.")
            c.drawString(50, 440, "Numéro de dossier : EX-0000-0000")
            c.drawString(50, 200, "Fait à Ville, le 1er décembre 2026.")
            c.line(50, 150, 250, 150); c.line(330, 150, 530, 150)
            c.setFont('Helvetica', 10); c.drawString(50, 136, "Pour l'association"); c.drawString(330, 136, "Pour l'école")
        else:
            c.drawString(50, 740, f"Annexe {n-1} — Contenu de la page {n}."); c.drawString(50, 720, "Texte d'exemple pour illustrer la navigation entre les pages.")
        c.showPage()
    c.save(); return p

RICH = """<h1>Rapport d'activité 2026</h1><p>Les Ateliers du Lac — association d'exemple, données fictives.</p>
<h2>Faits marquants</h2><p>Cette année, <b>plus de 120 personnes</b> ont été accompagnées à domicile et dans deux écoles. Les ateliers d'initiation, les permanences et le soutien aux familles ont permis de réduire la fracture numérique <i>tout en gardant la maîtrise des appareils</i>.</p>
<ul><li>Ateliers d'initiation aux outils libres</li><li>Visites à domicile et dépannage accompagné</li><li>Formation des enseignants</li></ul>
<h2>Chiffres clés</h2><table data-borders="all"><tbody><tr data-header="1"><td><p>Action</p></td><td><p>2025</p></td><td><p>2026</p></td></tr><tr><td><p>Visites à domicile</p></td><td><p>48</p></td><td><p>96</p></td></tr><tr><td><p>Ateliers en école</p></td><td><p>12</p></td><td><p>31</p></td></tr><tr><td><p>Élèves accompagnés</p></td><td><p>140</p></td><td><p>320</p></td></tr></tbody></table><p><br></p>"""

async def main():
    os.makedirs(TMP, exist_ok=True); pdf = demo_pdf()
    b64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
    async with async_playwright() as p:
        br = await p.chromium.launch(**({'executable_path': '/usr/bin/chromium'} if os.path.exists('/usr/bin/chromium') else {}))
        async def page(w=1440, h=900, dark=False, mobile=False):
            ctx = await br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if not mobile else 3, is_mobile=mobile, has_touch=mobile, color_scheme='dark' if dark else 'light')
            await ctx.add_init_script("localStorage.setItem('plume-guide-vu','1'); sessionStorage.setItem('plume-splash','1'); Object.defineProperty(navigator,'webdriver',{get:()=>false});")
            pg = await ctx.new_page(); await pg.goto(URL); await pg.wait_for_timeout(1500); return pg
        async def openpdf(pg, path, name='convention.pdf'):
            await pg.evaluate("async a=>{const b=Uint8Array.from(atob(a[0]),c=>c.charCodeAt(0));await PdfEd.open(new File([b],a[1],{type:'application/pdf'}));}", [b64(path), name]); await pg.wait_for_timeout(1800)
        async def tab(pg, name):
            await pg.click(f".pe-tab:has-text('{name}')"); await pg.wait_for_timeout(500)
        async def shot(pg, n):
            await pg.mouse.move(1435, 895)
            await pg.wait_for_timeout(250)
            # Cadrages de présentation : commandes utiles et contenu, sans fenêtre entière.
            clips = {
                'plume-editeur': dict(x=300, y=88, width=820, height=670),
                'plume-sombre': dict(x=300, y=88, width=820, height=670),
                'pdf-annoter': dict(x=0, y=46, width=1120, height=690),
                'pdf-pages': dict(x=0, y=46, width=1120, height=690),
                'pdf-outils': dict(x=0, y=46, width=1120, height=690),
                'pdf-formulaires': dict(x=0, y=46, width=1120, height=690),
                'pdf-formulaires-onglet': dict(x=0, y=46, width=1120, height=690),
            }
            await pg.screenshot(path=f'{OUT}/{n}.png', **({'clip': clips[n]} if n in clips else {}))
            print('ok', n)

        pg = await page(); await shot(pg, 'plume-accueil')
        # éditeur de texte
        pg = await page(); await pg.evaluate("document.querySelector('.bs-card, #backstage button') && 0")
        await pg.goto(URL + '?new=1'); await pg.wait_for_timeout(1500)
        await pg.evaluate("h=>{App.closeBackstage&&App.closeBackstage(); Backstage.close&&Backstage.close(); Ed.editor.innerHTML=h; Ed._layout&&Ed._layout();}", RICH); await pg.wait_for_timeout(900)
        await shot(pg, 'plume-editeur')
        await pg.evaluate("App.applyTheme('dark')"); await pg.wait_for_timeout(500); await shot(pg, 'plume-sombre')
        # PDF
        pg = await page(); await pg.evaluate("Backstage.close&&Backstage.close()"); await openpdf(pg, pdf)
        await pg.evaluate("""(()=>{const A=PdfEd.annots;
          A.add({type:'text',page:0,x:330,y:128,w:220,text:'À relire avant signature',color:'#C62828',size:14});
          A.add({type:'rect',page:0,x:44,y:262,w:500,h:62,stroke:'#185ABD',lw:2});
          A.add({type:'marker',page:0,pts:[[50,176],[300,176]],color:'#FFEB3B',lw:16,opacity:.45});
          A.add({type:'stamp',page:0,label:'APPROUVÉ',date:'29/11/2026',color:'#2E7D32',w:150,h:50,x:380,y:560});
          A.add({type:'note',page:0,x:520,y:40,w:20,h:20,text:'Vérifier la durée',author:'Plume',color:'#FFD54F'});
          A.add({type:'redact',page:0,x:46,y:394,w:270,h:22});
          PdfEd.history.commit('démo');})()"""); await pg.wait_for_timeout(700)
        await tab(pg, 'Annoter'); await shot(pg, 'pdf-annoter')
        if '--readme-only' in sys.argv:
            await br.close(); return
        await tab(pg, 'Pages'); await pg.wait_for_timeout(600); await shot(pg, 'pdf-pages')
        await tab(pg, 'Outils'); await shot(pg, 'pdf-outils')
        await tab(pg, 'Formulaires'); await shot(pg, 'pdf-formulaires-onglet')
        pg2 = await page(); await pg2.evaluate("Backstage.close&&Backstage.close()"); await openpdf(pg2, f'{ROOT}/tests/fixtures/pdf/formulaire.pdf', 'formulaire.pdf'); await tab(pg2, 'Formulaires'); await shot(pg2, 'pdf-formulaires')
        # mobile
        pm = await page(390, 844, mobile=True); await shot(pm, 'plume-mobile')
        await br.close()
asyncio.run(main())
