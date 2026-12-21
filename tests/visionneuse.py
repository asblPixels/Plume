"""V10-05 visionneuse universelle dans l'interface : images (PNG, TIFF), e-mails .eml (HTML assaini
dans un cadre isolé, pièces jointes ouvrables) et .msg Outlook, archives .zip (liste, ouverture d'un
fichier contenu), « Convertir en PDF », branchement sur l'ouverture de fichiers (Formats).
La logique elle-même : tests/visionneuse.test.js.

Usage : python3 tests/visionneuse.py   (serveur Plume sur PLUME_URL, par défaut http://localhost:8765)
"""
import asyncio, base64, os, subprocess, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('PLUME_URL', 'http://localhost:8765')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ICI = os.path.dirname(os.path.abspath(__file__))
ok = fail = 0
def check(c, m):
    global ok, fail
    print(('  ok   ' if c else '  ÉCHEC ') + m); ok += bool(c); fail += (not c)

EML = '\r\n'.join([
    'From: =?utf-8?Q?Service_soci=C3=A9t=C3=A9?= <info@exemple.be>',
    'To: Ana Dupont <ana@exemple.be>',
    'Subject: =?utf-8?Q?Votre_dossier_compl=C3=A9t=C3=A9?=',
    'Date: Wed, 18 Nov 2026 10:30:00 +0100',
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="ext"',
    '',
    '--ext',
    'Content-Type: text/html; charset=utf-8',
    '',
    '<p onclick="alert(1)">Bonjour, voici <b>le résumé</b>.</p><script>parent.PIRATE=1</script>'
    '<img src="https://traceur.exemple.com/pixel.gif"><iframe src="https://exemple.com"></iframe>',
    '--ext',
    'Content-Type: text/plain; name="liste.txt"',
    'Content-Disposition: attachment; filename="liste.txt"',
    'Content-Transfer-Encoding: base64',
    '',
    base64.b64encode('Carte d’identité\nFiche de paie\n'.encode()).decode(),
    '--ext--', ''])

def msg_b64():
    js = "process.stdout.write(require(%r).msg().toString('base64'))" % os.path.join(ICI, 'fixtures', 'genere_msg.js')
    return subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, service_workers='block')
        # try : le script s'exécute aussi dans le cadre isolé de l'e-mail, sans accès au stockage
        await ctx.add_init_script("try { sessionStorage.setItem('plume-splash','1'); localStorage.setItem('plume-guide-vu','1'); localStorage.setItem('plume-memoire-vu','1'); localStorage.setItem('plume-pix-accueil','off'); } catch (e) {}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(1500)
        # téléchargements interceptés
        await ev("""() => { window.__dl = []; window.downloadBlob = (blob, nom) => blob.arrayBuffer().then(a => window.__dl.push({ nom, n: a.byteLength, debut: new TextDecoder().decode(new Uint8Array(a).slice(0, 5)) })); }""")
        async def fermer():
            await ev("document.querySelectorAll('.dlg').forEach(d => { const x = d.querySelector('.dlg-h button'); if (x) x.click(); })")
            await pg.wait_for_timeout(250)

        print('— Branchement sur l’ouverture de fichiers')
        acc = await ev("Formats.ACCEPT")
        check(all(('.' + e) in acc.split(',') for e in ['jpg', 'png', 'webp', 'gif', 'bmp', 'tiff', 'eml', 'msg', 'zip']), 'le sélecteur « Ouvrir » accepte images, e-mails et archives')
        html_avant = await ev("Ed.editor.innerHTML")

        print('— Image PNG')
        await ev("""async () => { const c = document.createElement('canvas'); c.width = 40; c.height = 20; const x = c.getContext('2d'); x.fillStyle = '#c00'; x.fillRect(0, 0, 40, 20);
          const blob = await new Promise(r => c.toBlob(r, 'image/png')); App.openFile(new File([blob], 'photo.png', { type: 'image/png' })); }""")
        await pg.wait_for_selector('.dlg .visionneuse .vw-img', timeout=5000); await pg.wait_for_timeout(200)
        check('40 × 20' in await ev("document.querySelector('.vw-info').textContent"), 'image affichée avec ses dimensions')
        check(await ev("Ed.editor.innerHTML") == html_avant, 'le document ouvert reste intact')
        await pg.click('.dlg .vw-pdf'); await pg.wait_for_timeout(800)
        dl = await ev("window.__dl.pop()")
        check(dl and dl['nom'] == 'photo.pdf' and dl['debut'] == '%PDF-', 'image convertie en PDF %s' % dl)
        gaps = await ev("Tips.audit(document.querySelector('.dlg'))")
        check(not gaps, 'info-bulles dans la visionneuse %s' % [g['html'][:80] for g in gaps])
        await fermer()

        print('— Image TIFF')
        await ev("""() => { const L = 2, H = 2, px = [255,0,0, 0,255,0, 0,0,255, 255,255,255];
          const b = new Uint8Array(8 + 2 + 9 * 12 + 4 + px.length); const d = new DataView(b.buffer); b[0] = b[1] = 0x49; d.setUint16(2, 42, true); d.setUint32(4, 8, true);
          const tags = [[256,3,1,L],[257,3,1,H],[258,3,1,8],[259,3,1,1],[262,3,1,2],[273,4,1,8+2+9*12+4],[277,3,1,3],[278,3,1,H],[279,4,1,px.length]];
          d.setUint16(8, tags.length, true); tags.forEach(([t, ty, n, v], i) => { const o = 10 + i * 12; d.setUint16(o, t, true); d.setUint16(o + 2, ty, true); d.setUint32(o + 4, n, true); ty === 3 ? d.setUint16(o + 8, v, true) : d.setUint32(o + 8, v, true); });
          b.set(px, 8 + 2 + 9 * 12 + 4); App.openFile(new File([b], 'scan.tiff')); }""")
        await pg.wait_for_selector('.dlg .visionneuse .vw-img', timeout=5000); await pg.wait_for_timeout(200)
        check('TIFF, 2 × 2' in await ev("document.querySelector('.vw-info').textContent"), 'TIFF décodé et affiché')
        await fermer()

        print('— E-mail .eml')
        await ev("t => App.openFile(new File([t], 'courrier.eml'))", EML)
        await pg.wait_for_selector('.dlg .visionneuse .vw-corps', timeout=5000); await pg.wait_for_timeout(300)
        tete = await ev("document.querySelector('.vw-entetes').innerText")
        check('Service société' in tete and 'Votre dossier complété' in tete, 'en-têtes décodés (expéditeur, objet)')
        fr = await ev("(() => { const f = document.querySelector('.vw-corps'); return { sb: f.getAttribute('sandbox'), doc: f.getAttribute('srcdoc') }; })()")
        check(fr['sb'] == '', 'corps HTML dans un cadre isolé (sandbox sans scripts)')
        check('<script' not in fr['doc'] and 'onclick' not in fr['doc'] and '<iframe' not in fr['doc'], 'scripts, cadres et événements retirés')
        check('traceur.exemple.com' not in fr['doc'] and "default-src 'none'" in fr['doc'], 'aucune ressource distante (image espion bloquée, CSP)')
        check(await ev("!!document.querySelector('.vw-bloque')"), 'l’utilisateur est prévenu du blocage')
        check(await ev("window.PIRATE === undefined"), 'le script de l’e-mail ne s’est pas exécuté')
        check(await ev("document.querySelectorAll('.vw-pj').length") == 1, 'pièce jointe listée')
        await pg.click('.dlg .vw-pdf'); await pg.wait_for_timeout(800)
        dl = await ev("window.__dl.pop()")
        check(dl and dl['nom'] == 'courrier.pdf' and dl['debut'] == '%PDF-', 'e-mail converti en PDF')
        await pg.click('.vw-pj .vw-enregistrer'); await pg.wait_for_timeout(300)
        dl = await ev("window.__dl.pop()")
        check(dl and dl['nom'] == 'liste.txt', 'pièce jointe enregistrable')
        await pg.click('.vw-pj .vw-ouvrir'); await pg.wait_for_timeout(1200)
        check(await ev("!document.querySelector('.dlg .visionneuse')") and 'Fiche de paie' in await ev("Ed.editor.innerText"), 'pièce jointe ouverte dans Plume')

        print('— E-mail Outlook .msg')
        await ev("b => App.openFile(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'cpas.msg'))", msg_b64())
        await pg.wait_for_selector('.dlg .visionneuse .vw-entetes', timeout=5000); await pg.wait_for_timeout(200)
        tete = await ev("document.querySelector('.vw-entetes').innerText")
        check('Votre dossier CPAS' in tete and 'social@cpas-boussu.be' in tete, 'sujet et expéditeur lus')
        check('formulaire signé' in await ev("document.querySelector('.vw-texte').textContent"), 'corps texte affiché')
        check(await ev("document.querySelectorAll('.vw-pj').length") == 2, 'deux pièces jointes listées')
        await pg.click('.dlg .vw-doc'); await pg.wait_for_timeout(1000)
        check('formulaire signé' in await ev("Ed.editor.innerText"), '« Ouvrir comme document » reprend l’e-mail dans Plume')

        print('— Archive .zip')
        await ev("""async () => { const z = new JSZip(); z.file('lisez-moi.txt', 'Bonjour depuis l’archive'); z.file('dossier/note.txt', 'note');
          z.file('gros.bin', new Uint8Array(60 * 1024 * 1024), { compression: 'DEFLATE' });
          App.openFile(new File([await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })], 'paquet.zip')); }""")
        await pg.wait_for_selector('.dlg .visionneuse .vw-entree', timeout=15000); await pg.wait_for_timeout(200)
        noms = await ev("[...document.querySelectorAll('.vw-entree b')].map(x => x.textContent)")
        check(sorted(noms) == ['dossier/note.txt', 'gros.bin', 'lisez-moi.txt'], 'contenu de l’archive listé %s' % noms)
        await pg.click('.vw-entree:has-text("gros.bin") .vw-enregistrer'); await pg.wait_for_timeout(800)
        check('trop' in (await ev("(document.querySelectorAll('.dlg')[1] || {}).innerText || ''")), 'fichier trop gros une fois décompressé : refusé (bombe zip)')
        await ev("document.querySelectorAll('.dlg')[1].querySelector('.dlg-h button').click()"); await pg.wait_for_timeout(200)
        await pg.click('.vw-entree:has-text("lisez-moi.txt") .vw-ouvrir'); await pg.wait_for_timeout(1200)
        check('Bonjour depuis l’archive' in await ev("Ed.editor.innerText"), 'fichier de l’archive ouvert dans Plume')

        print('— Fichier endommagé')
        await ev("App.openFile(new File([new Uint8Array([1,2,3])], 'abime.zip'))"); await pg.wait_for_timeout(800)
        check('Impossible' in await ev("document.querySelector('.dlg') ? document.querySelector('.dlg').innerText : ''"), 'erreur expliquée simplement')
        await fermer()

        check(not errs, 'aucune erreur JavaScript %s' % errs)
        await b.close()
    print(f'\n{ok} réussis, {fail} échoués')
    sys.exit(1 if fail else 0)

asyncio.run(main())
