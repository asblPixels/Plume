"""V9-11 Lecture facilitée : syllabes colorées, espacement réglable, règle de lecture d'une ou trois lignes,
police adaptée à la dyslexie au choix. Affichage seulement : l'export garde la mise en forme du document.

Usage : python3 tests/lecture_facilitee.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

DOCX_XML = """(async () => { const b = await App.buildDocx(); const z = await JSZip.loadAsync(b); return await z.file('word/document.xml').async('string'); })()"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900})
        await ctx.add_init_script("sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1000)

        print('— Découpage en syllabes')
        cas = {'chocolat': 'cho·co·lat', 'maison': 'mai·son', 'table': 'ta·ble', 'montre': 'mon·tre', 'pomme': 'pom·me',
               'école': 'é·co·le', 'quatre': 'qua·tre', 'parti': 'par·ti', 'Guitare': 'Gui·ta·re', 'le': 'le', 'rugby': 'rug·by'}
        r = await ev("c => Object.fromEntries(Object.keys(c).map(m => [m, Lecture.syllabes(m).join('·')]))", cas)
        for m, att in cas.items():
            check(r[m] == att, f'{m} → {r[m]} (attendu {att})')

        print('— Ruban : onglet Affichage')
        await ev("Ribbon.select('affichage')")
        for c in ['lectureFacile', 'readingRuler', 'syllabes']:
            check(await ev(f"!!document.querySelector('#ribbon [data-cmd={c}]') && !!TIPS_CMD['{c}']"), f'bouton « {c} » présent, avec infobulle')

        await ev("""Ed.editor.innerHTML = '<p style="font-family:Calibri">Le chocolat de maman est délicieux.</p><p>Une deuxième ligne pour lire.</p>'; Ed.relayout && Ed.relayout()""")
        await pg.wait_for_timeout(300)
        xml0 = await ev(DOCX_XML)

        print('— Fenêtre « Lecture facilitée »')
        await pg.click('#ribbon [data-cmd=lectureFacile]'); await pg.wait_for_timeout(200)
        check(await ev("!!document.querySelector('.lf-dlg')"), 'la fenêtre s’ouvre')
        tips = await ev("[...document.querySelectorAll('.lf-dlg .pref-opt')].every(b => b.dataset.tip)")
        check(tips, 'chaque choix a une infobulle')
        await pg.click('.lf-dlg [data-lf=police][data-val=OpenDyslexic]'); await pg.wait_for_timeout(200)
        f = await ev("getComputedStyle(Ed.editor.querySelector('p')).fontFamily")
        check('OpenDyslexic' in f, 'police OpenDyslexic appliquée à l’affichage : ' + f)
        await pg.click('.lf-dlg [data-lf=espacement][data-val=tres-large]'); await pg.wait_for_timeout(200)
        ls = await ev("getComputedStyle(Ed.editor.querySelector('p')).letterSpacing")
        check(ls not in ('normal', '0px'), 'espacement très large appliqué : ' + ls)
        await pg.click('#lfSyllabes'); await pg.wait_for_timeout(200)
        n = await ev("[CSS.highlights.get('lf-syl-a')?.size || 0, CSS.highlights.get('lf-syl-b')?.size || 0]")
        check(n[0] > 5 and n[1] > 3, f'syllabes colorées (bleu {n[0]}, rouge {n[1]})')
        check(await ev("Ed.editor.innerHTML.includes('Le chocolat de maman')") and await ev("!Ed.editor.querySelector('span')"), 'le texte du document n’est pas modifié')
        await pg.click('#lfRegle'); await pg.wait_for_timeout(100)
        await ev("Lecture.placer(300)")
        h1 = await ev("parseFloat(regleLecture.style.getPropertyValue('--rl-h'))")
        await pg.click('.lf-dlg [data-lf=hauteur][data-val=\"3\"]'); await pg.wait_for_timeout(100)
        await ev("Lecture.placer(300)")
        h3 = await ev("parseFloat(regleLecture.style.getPropertyValue('--rl-h'))")
        check(Lecture_on := await ev("Lecture.on"), 'règle de lecture activée depuis la fenêtre')
        check(h3 > h1 * 2, f'règle de trois lignes plus haute ({h1:.0f} → {h3:.0f} px)')
        await ev("document.querySelectorAll('.dlg-back').forEach(d => d.remove())")
        check(await ev("document.querySelector('#ribbon [data-cmd=syllabes]').getAttribute('aria-pressed')") == 'true', 'bouton « Syllabes colorées » enfoncé')

        print('— Export : la mise en forme du document est gardée')
        xml = await ev(DOCX_XML)
        check('OpenDyslexic' not in xml, 'le .docx ne contient pas la police d’affichage')
        check('w:spacing w:val' not in xml, 'le .docx ne contient pas l’espacement d’affichage')
        check(xml == xml0, 'le .docx est identique à celui exporté sans lecture facilitée')
        check(await ev("!document.documentElement.classList.contains('lf-pause')") and 'OpenDyslexic' in await ev("getComputedStyle(Ed.editor.querySelector('p')).fontFamily"), 'après l’export, l’affichage adapté revient')

        print('— Mémorisé sur l’appareil')
        await pg.goto(BASE + '/?new=1'); await pg.wait_for_timeout(1000)
        await ev("""Ed.editor.innerHTML = '<p>Bonjour tout le monde</p>'"""); await pg.wait_for_timeout(500)
        st = await ev("({ f: getComputedStyle(Ed.editor.querySelector('p')).fontFamily, n: CSS.highlights.get('lf-syl-a')?.size || 0 })")
        check('OpenDyslexic' in st['f'] and st['n'] > 0, 'police et syllabes retrouvées au démarrage suivant')
        await ev("void Lecture.fenetre()"); await pg.wait_for_timeout(150)
        await pg.click('.dlg .btn:has-text("Tout désactiver")', timeout=5000); await pg.wait_for_timeout(200)
        st = await ev("({ f: getComputedStyle(Ed.editor.querySelector('p')).fontFamily, n: CSS.highlights.get('lf-syl-a')?.size || 0, esp: document.documentElement.dataset.lfEsp || '' })")
        check('OpenDyslexic' not in st['f'] and st['n'] == 0 and not st['esp'], '« Tout désactiver » rend l’affichage d’origine')
        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)'); sys.exit(1 if fail else 0)

asyncio.run(main())
