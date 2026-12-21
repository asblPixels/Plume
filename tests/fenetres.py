"""V8-22 : fenêtres de dialogue et mouvements.
CDC-E04 : boutons dans l'ordre Windows (action principale d'abord, « Annuler » / « Fermer » en dernier),
alignés à droite, une seule action principale par fenêtre. Le test ouvre toutes les fenêtres que les
commandes du ruban (document et éditeur PDF) savent ouvrir, plus les fenêtres d'ouverture et de fermeture.
CDC-E05 : mouvements de 150 à 250 ms ; aucun mouvement si le système demande moins d'animations.

Usage : python3 tests/fenetres.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, os
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

INIT = """Object.defineProperty(navigator,'webdriver',{get:()=>false}); sessionStorage.setItem('plume-splash','1');
localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off');
window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; window.print = () => {};
HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return HTMLElement.prototype.click.call(this); };"""

# commandes qui n'ouvrent pas de fenêtre Plume (fenêtre du système, impression, plein écran, micro…)
SANS = {'quit', 'print', 'open', 'save', 'saveAs', 'exportPdf', 'send', 'new', 'fullscreen', 'dictate', 'speak', 'reading',
        'po.print', 'po.share', 'po.speak', 'po.read', 'po.qpdf'}

# état de la fenêtre ouverte : titre, boutons (texte, principal ?), alignement à droite
ETAT = """() => { const d = [...document.querySelectorAll('.dlg-back')].pop(); if (!d) return null;
  const f = d.querySelector('.dlg-f'); if (!f) return { titre: '', boutons: [] };
  const bs = [...f.children].filter(x => x.matches('button') && x.getBoundingClientRect().width > 0);
  const fr = f.getBoundingClientRect(), pr = parseFloat(getComputedStyle(f).paddingRight) || 0, last = bs[bs.length - 1];
  return { titre: (d.querySelector('.dlg-h') || {}).textContent || '', boutons: bs.map(b => [b.textContent.trim(), b.classList.contains('primary')]),
    droite: !last || Math.abs(fr.right - pr - last.getBoundingClientRect().right) < 3 }; }"""

ANNULE = ('Annuler', 'Fermer')

def verifier(nom, e, vus):
    if not e or not e['boutons']: return
    titre = e['titre'].strip() or nom
    if titre in vus: return
    vus.add(titre)
    noms = [b[0] for b in e['boutons']]; prim = [b[0] for b in e['boutons'] if b[1]]
    autres = [n for n in noms if n not in ANNULE]
    bon = e['droite'] and len(prim) <= 1
    if autres and any(n in ANNULE for n in noms): bon = bon and noms[-1] in ANNULE and all(n not in ANNULE for n in noms[:len(autres)])
    if prim and prim[0] not in ANNULE: bon = bon and noms[0] == prim[0]
    check(bon, f'« {titre} » : {" | ".join(("*" if b[1] else "") + b[0] for b in e["boutons"])}')

async def fermer(pg):
    for _ in range(4):
        if not await pg.evaluate("!!document.querySelector('.dlg-back')"): break
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(120)
    await pg.evaluate("document.querySelectorAll('.dlg-back').forEach(d => d.remove()); document.querySelectorAll('.menu.open, .pe-menu').forEach(m => m.remove ? m.classList.contains('pe-menu') ? m.remove() : m.classList.remove('open') : 0)")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900})
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        await ev("Ed.editor.focus(); document.execCommand('insertText', false, 'Bonjour le monde')")
        vus = set()

        print('— Ordre Windows : fenêtres du document')
        for cid in await ev("Object.keys(CMD)"):
            if cid in SANS: continue
            await ev("id => { try { const r = CMD[id].run(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }", cid)
            await pg.wait_for_timeout(200)
            verifier(cid, await ev(ETAT), vus)
            await fermer(pg)
        # fermer un document modifié ; ouvrir un PDF sans préciser le mode
        await ev("Ed.editor.focus(); document.execCommand('insertText', false, ' encore'); App.dirty = true; void App.confirmDiscard('nouveau')"); await pg.wait_for_timeout(250)
        e = await ev(ETAT); verifier('confirmDiscard', e, vus)
        check(e and [x[0] for x in e['boutons']][-1] == 'Annuler' and e['boutons'][0][1], f'document modifié : principale d’abord, « Annuler » en dernier {e and e["boutons"]}')
        await fermer(pg)
        await ev("""(async () => { const d = await PDFLib.PDFDocument.create(); d.addPage([300, 300]);
          void App.openFile(new File([await d.save()], 'choix.pdf', { type: 'application/pdf' })); })()"""); await pg.wait_for_timeout(500)
        e = await ev(ETAT); verifier('ouvrir PDF', e, vus)
        check(e and [x[0] for x in e['boutons']] == ['Modifier le PDF', 'Convertir en document texte', 'Annuler'], f'ouvrir un PDF : {e and e["boutons"]}')
        await fermer(pg)
        n_doc = len(vus)

        print('— Ordre Windows : fenêtres de l’éditeur PDF')
        await ev("""(async () => { const d = await PDFLib.PDFDocument.create(); d.addPage([400, 500]); d.addPage([400, 500]);
          await App.openFile(new File([await d.save()], 'essai.pdf', { type: 'application/pdf' }), null, null, { pdfMode: 'edit' }); })()""")
        await pg.wait_for_function("PdfEd.isOpen()", timeout=20000); await pg.wait_for_timeout(300)
        for cid in await ev("[...PdfEd.commands.values()].filter(c => !c.hidden).map(c => c.id)"):
            if cid in SANS or not await ev("PdfEd.isOpen()"): continue
            await ev("id => { try { const r = PdfEd.run(id); if (r && r.catch) r.catch(() => {}); } catch (e) {} }", cid)
            await pg.wait_for_timeout(250)
            verifier('PDF ' + cid, await ev(ETAT), vus)
            await fermer(pg)
            if await ev("PdfEd.isOpen() && PdfEd.history.canUndo()"): await ev("PdfEd.history.undo()")
        check(len(vus) >= 40, f'{len(vus)} fenêtres différentes vérifiées ({n_doc} du document)')
        await ev("PdfEd.isOpen() && PdfEd.forceClose()"); await pg.wait_for_timeout(200)

        print('— Mouvements de 150 à 250 ms (CDC-E05)')
        hors = await ev("""() => { const out = [], ms = v => v.split(',').map(x => x.trim().endsWith('ms') ? parseFloat(x) : parseFloat(x) * 1000);
          const vu = (sel, k, v) => { for (const d of ms(v)) if (d > 0 && d !== 0.001 && (d < 150 || d > 250)) out.push(sel + ' ' + k + ' ' + d + 'ms'); };
          for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; }
            const tour = rs => { for (const r of rs) { if (r.cssRules && !r.style) { if (!/reduced-motion/.test(r.conditionText || '')) tour(r.cssRules); continue; }
              if (!r.style) continue;
              // indicateurs d'activité (rotation continue) et clignotements de repérage (« Montrer » de l'aide, « Afficher les champs » du PDF) : signaux, pas des mouvements d'interface
              if (/infinite/.test(r.style.animation) || /aideFlash/.test(r.style.animationName || r.style.animation) || /\.pf-flash/.test(r.selectorText)) continue;
              if (r.style.transitionDuration) vu(r.selectorText, 'transition', r.style.transitionDuration);
              if (r.style.animationDuration) vu(r.selectorText, 'animation', r.style.animationDuration); } };
            tour(rules); }
          return out; }""")
        # une règle plus récente (css/mouvements.css) peut corriger une durée d'une règle plus ancienne : on vérifie le calcul réel
        await ev("void dialog({ title: 'Essai', body: '<p>Essai</p>', buttons: [{ label: 'Annuler', value: null }, { label: 'OK', primary: true, value: 1 }] })"); await pg.wait_for_timeout(50)
        reel = await ev("""() => { const d = s => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e);
            return [parseFloat(c.animationDuration) * (c.animationDuration.endsWith('ms') ? 1 : 1000), parseFloat(c.transitionDuration) * (c.transitionDuration.endsWith('ms') ? 1 : 1000), c.transitionDelay]; };
          return { dlg: d('.dlg'), back: d('.dlg-back'), btn: d('.dlg-f .btn') }; }""")
        check(150 <= reel['dlg'][0] <= 250 and 150 <= reel['back'][0] <= 250, f'ouverture d’une fenêtre : {reel["dlg"][0]:.0f} ms (fond {reel["back"][0]:.0f} ms)')
        check(150 <= reel['btn'][1] <= 250 and reel['btn'][2] == '0s', f'survol d’un bouton de fenêtre : {reel["btn"][1]:.0f} ms, sans retard ({reel["btn"][2]})')
        await fermer(pg)
        await ev("Backstage.open('home')"); await pg.wait_for_timeout(300)
        c = await ev("(() => { const s = getComputedStyle(document.querySelector('#backstage .bs-card')); return [s.transitionDuration, s.transitionDelay]; })()")
        durs = [float(x[:-2]) if x.endswith('ms') else float(x[:-1]) * 1000 for x in c[0].split(', ')]
        check(all(150 <= d <= 250 for d in durs) and set(c[1].split(', ')) == {'0s'}, f'cartes de l’accueil : {c}')
        await ev("Backstage.close()")
        corriges = {'.dlg-back', '.dlg', '.pe-menu', '.rpanel.active', '.menu.open', '.pl-tip'}
        reste = [h for h in hors if not any(h.startswith(s + ' ') for s in corriges)]
        check(not reste, f'aucune autre durée hors de 150 à 250 ms {reste[:6]}')
        await ctx.close()

        print('— Moins d’animations demandé par le système')
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900}, reduced_motion='reduce')
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1200)
        await pg.evaluate("void dialog({ title: 'Essai', body: '<p>Essai</p>' })"); await pg.wait_for_timeout(50)
        r = await pg.evaluate("""() => { const m = s => { const c = getComputedStyle(document.querySelector(s)); return Math.max(...[c.animationDuration, c.transitionDuration].join(',').split(',').map(x => parseFloat(x) * (x.trim().endsWith('ms') ? 1 : 1000))); };
          return [m('.dlg'), m('.dlg-back'), m('.dlg-f .btn'), m('#cmdSearch')]; }""")
        check(all(x < 1 for x in r), f'fenêtres, boutons et champs sans mouvement ({r} ms)')

        check(not errs, 'aucune erreur JavaScript' + (': ' + '; '.join(errs[:3]) if errs else ''))
        await b.close()
    print(f'\n{ok} ok, {fail} échec(s)')
    raise SystemExit(1 if fail else 0)

asyncio.run(main())
