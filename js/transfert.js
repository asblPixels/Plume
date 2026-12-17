/* Guided ephemeral local transfer. No application document is opened automatically. */
(function () {
  'use strict';
  let active;
  const BASE = 'https://asblpixels.github.io/Plume/#echanger=';
  function createQR(link) {
    function generate(version) {
      const qr = window.qrcode(version, 'L');
      qr.addData(link);
      qr.make();
      return qr;
    }
    const qr = generate(0);
    // Le lecteur embarqué ne relit pas la version QR 23 (109 modules).
    // Passer à la taille suivante sans modifier les données ni le lecteur tiers.
    return qr.getModuleCount() === 109 ? generate(24) : qr;
  }

  window.Transfert = {
    createQR,
    ouvrir: async function (signal) {
      if (active) active();
      const box = document.createElement('dialog');
      box.className = 'plume-transfert';
      const title = document.createElement('h2');
      title.textContent = 'Échanger entre deux appareils';
      const hint = document.createElement('p');
      hint.textContent =
        'Connectez les deux appareils au même réseau Wi-Fi. Le QR expire en 5 minutes. Après réception, enregistrez votre copie avant de fermer. Aucun serveur ne reçoit vos documents.';
      const body = document.createElement('div'),
        status = document.createElement('p');
      status.setAttribute('role', 'status');
      const close = document.createElement('button');
      close.textContent = 'Fermer';
      box.append(title, hint, body, status, close);
      document.body.append(box);
      let stream,
        timer,
        scanTimer,
        core,
        ended = false,
        role,
        channelReady = false,
        confirmButton,
        complete = false,
        failed = false;
      const urls = new Set();
      function stopCamera() {
        clearTimeout(scanTimer);
        if (stream) stream.getTracks().forEach((t) => t.stop());
        stream = null;
        body.querySelectorAll('video').forEach(video=>{video.pause();video.srcObject=null;video.remove();});
      }
      function cleanup() {
        if (ended) return;
        ended = true;
        stopCamera();
        clearTimeout(timer);
        core?.cancel();
        qrCanvas.width = qrCanvas.height = 0;
        urls.forEach((u) => URL.revokeObjectURL(u));
        box.remove();
        document.removeEventListener('visibilitychange', hidden);
        window.removeEventListener('pagehide', cleanup);
        if (active === cleanup) active = null;
      }
      active = cleanup;
      close.onclick = cleanup;
      box.addEventListener('cancel', (e) => {
        e.preventDefault();
        cleanup();
      });
      const hidden = () => {
        if (document.hidden) stopCamera();
      };
      document.addEventListener('visibilitychange', hidden);
      window.addEventListener('pagehide', cleanup);
      timer = setTimeout(() => {
        if (complete) {
          core?.cancel();
          return;
        }
        cleanup();
      }, 300000);
      box.showModal();
      function say(s) {
        status.textContent = s;
      }
      function button(label, fn, primary) {
        const b = document.createElement('button');
        b.textContent = label;
        b.className = primary ? 'transfer-primary' : '';
        b.onclick = async () => {
          b.disabled = true;
          try {
            await fn();
          } catch (e) {
            say(e.message || 'Échange impossible. Recommencez.');
          } finally {
            b.disabled = false;
          }
        };
        return b;
      }
      function stage(text) {
        stopCamera();
        body.replaceChildren();
        const p = document.createElement('p');
        p.textContent = text;
        body.append(p);
      }
      function parse(raw) {
        const s = raw.trim();
        if (s.startsWith(BASE)) return decodeURIComponent(s.slice(BASE.length));
        if (s.includes('://')) throw Error('Utilisez un lien officiel Plume.');
        return s;
      }
      function code(value) {
        const link = BASE + encodeURIComponent(value);
        const qr = document.createElement('div');
        qr.className = 'transfer-qr';
        try {
          const q = createQR(link);
          qr.innerHTML = q.createSvgTag({
            cellSize: 3,
            margin: 12,
          });
          body.append(qr);
          const zoom = button('Agrandir le QR', () => {
            const enlarged = qr.classList.toggle('is-enlarged');
            zoom.textContent = enlarged ? 'Réduire le QR' : 'Agrandir le QR';
          });
          zoom.className = 'transfer-zoom';
          body.append(zoom);
        } catch (e) {
          say(
            'Ce code est trop grand pour un QR. Utilisez Copier le lien et collez-le dans Options avancées sur l’autre appareil.',
          );
        }
        const copy = document.createElement('details');
        const summary = document.createElement('summary');summary.textContent='Afficher le lien à copier';
        const field = document.createElement('textarea');field.readOnly=true;field.value=link;field.setAttribute('aria-label','Lien temporaire de connexion');
        copy.append(summary,field);body.append(copy);
        body.append(button('Copier le lien', async()=>{
          if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(link);
          else {copy.open=true;field.focus();field.select();}
        }));
      }
      function input(onCode) {
        const details = document.createElement('details'),
          summary = document.createElement('summary');
        summary.textContent = 'Options avancées · coller un code ou un lien';
        const area = document.createElement('textarea');
        area.setAttribute('aria-label', 'Code ou lien d’échange Plume');
        details.append(
          summary,
          area,
          button('Utiliser ce code', () => onCode(parse(area.value))),
        );
        body.append(details);
      }
      const qrCanvas = document.createElement('canvas');
      async function detectQr(source, width, height) {
        if (!width || !height || !window.jsQR) return null;
        const scale = Math.min(1, 960 / Math.max(width, height));
        qrCanvas.width = Math.max(1, Math.round(width * scale));
        qrCanvas.height = Math.max(1, Math.round(height * scale));
        const ctx = qrCanvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, qrCanvas.width, qrCanvas.height);
        const frame = ctx.getImageData(0, 0, qrCanvas.width, qrCanvas.height);
        return (
          jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })?.data ||
          null
        );
      }
      async function scan(onCode) {
        stopCamera();
        const captured = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (ended || document.hidden) {
          captured.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = captured;
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.srcObject = stream;
        body.append(v);
        await v.play();
        async function tick() {
          if (!stream || ended) return;
          try {
            const value = await detectQr(v, v.videoWidth, v.videoHeight);
            if (value) {
              stopCamera();
              v.remove();
              await onCode(parse(value));
              return;
            }
          } catch {
            say('QR illisible. Essayez de nouveau ou importez son image.');
          }
          scanTimer = setTimeout(tick, 400);
        }
        void tick();
      }
      function readAnswer(onCode) {
        body.append(button('Scanner le QR de l’autre appareil', () => scan(onCode), true));
        const image = document.createElement('input');
        image.type = 'file';
        image.accept = 'image/png,image/jpeg,image/webp';
        image.setAttribute('aria-label', 'Image du QR de connexion');
        image.onchange = async () => {
          const file = image.files[0];
          image.value = '';
          if (!file) return;
          let bitmap;
          try {
            if (file.size > 10 * 1024 * 1024) throw Error('Image du QR supérieure à 10 Mo.');
            const dimensions = await Ressources.dimensions(file);
            if (
              !dimensions ||
              dimensions.w < 1 ||
              dimensions.h < 1 ||
              dimensions.w * dimensions.h > 12000000
            )
              throw Error('Image du QR invalide ou supérieure à 12 mégapixels.');
            bitmap = await createImageBitmap(file);
            if (ended) return;
            const value = await detectQr(bitmap, bitmap.width, bitmap.height);
            if (!value) throw Error('Aucun QR Plume trouvé dans cette image.');
            await onCode(parse(value));
          } catch (error) {
            say(error.message);
          } finally {
            bitmap?.close();
            qrCanvas.width = qrCanvas.height = 0;
          }
        };
        const label = document.createElement('label');
        label.textContent = 'Ou choisir une image du QR';
        label.append(image);
        body.append(label);
        input(onCode);
      }
      function connected() {
        if (role === 'receive') {
          stage('Connexion vérifiée. Attendez le document envoyé par l’autre appareil.');
          return;
        }
        stage(
          'Connexion vérifiée. Choisissez un document à envoyer. L’autre appareil doit l’accepter avant le transfert.',
        );
        const files = document.createElement('input');
        files.type = 'file';
        files.multiple = false;
        files.accept = '.pdf,.docx,.docm,.odt,.rtf,.txt,.csv,.md,.png,.jpg,.jpeg,.webp';
        files.setAttribute('aria-label', 'Document à envoyer (32 Mio maximum)');
        body.append(
          files,
          button(
            'Envoyer le document choisi',
            () =>
              Array.from(files.files).reduce(
                (p, f) => p.then(() => core.sendFile(f)),
                Promise.resolve(),
              ),
            true,
          ),
        );
      }
      try {
        core = window.PlumeTransferCore.create({
          onrole: (r) => {
            role = r;
          },
          onstate: (s) => {
            const messages = {
              connected: 'Les deux appareils sont connectés. Comparez les six chiffres.',
              verified: 'Connexion vérifiée.',
              transferring: 'Transfert en cours…',
              complete: 'Transfert terminé.',
              closed: 'Échange terminé.',
            };
            if (s === 'complete') {
              complete = true;
              if (role === 'send')
                stage(
                  'Le document a été reçu et vérifié. L’autre appareil doit encore enregistrer sa copie.',
                );
              else say('Document reçu et vérifié. Enregistrez votre copie avant de fermer.');
              return;
            }
            if ((s === 'closed' && failed) || complete) return;
            say(messages[s] || 'Connexion en cours…');
            if (s === 'connected') {
              channelReady = true;
              if (confirmButton) confirmButton.disabled = false;
            }
            if (s === 'verified') connected();
          },
          onerror: (e) => {
            failed = true;
            say(
              (e.message || String(e)) +
                ' Vérifiez le même réseau Wi-Fi, puis fermez et recommencez. Le partage habituel reste disponible.',
            );
          },
          onsas: (digits) => {
            stopCamera();
            const sas = document.createElement('section');
            const explanation = document.createElement('p');
            explanation.textContent =
              'Comparez ce nombre sur les deux appareils. Confirmez uniquement si les six chiffres sont identiques.';
            sas.append(explanation);
            const n = document.createElement('strong');
            n.className = 'transfer-sas';
            n.textContent = String(digits);
            confirmButton = button('Les six chiffres sont identiques', () => core.confirm(), true);
            confirmButton.disabled = !channelReady;
            sas.append(n, confirmButton);
            body.append(sas);
          },
          onofferfile: (f) => {
            const row = document.createElement('div');
            row.textContent = f.name + ' · ' + Math.ceil(f.size / 1024) + ' Ko ';
            const decide = async (accept) => {
              row.querySelectorAll('button').forEach((b) => (b.disabled = true));
              await core.acceptFile(accept);
              row.replaceChildren(
                document.createTextNode(
                  accept ? 'Document accepté. Réception en cours…' : 'Document refusé.',
                ),
              );
            };
            row.append(
              button('Accepter', () => decide(true)),
              button('Refuser', () => decide(false)),
            );
            body.append(row);
          },
          onfile: (f) => {
            const url = URL.createObjectURL(f.blob);
            urls.add(url);
            const a = document.createElement('a');
            a.href = url;
            a.download = f.name;
            a.textContent = 'Enregistrer le fichier vérifié : ' + f.name;
            body.append(a);
          },
        });
        if (signal) {
          stage('Sur le premier appareil, scannez ce QR de réponse pour terminer la connexion.');
          code(await core.acceptOffer(signal));
        } else {
          stage('Commencez sur cet appareil, puis scannez son QR avec le téléphone.');
          const begin = async (sender) => {
            role = sender === 'offer' ? 'send' : 'receive';
            const offer = await core.makeOffer({
              sender,
            });
            stage(
              'Scannez ce QR avec le téléphone. Puis, ici, scannez le QR de réponse affiché sur le téléphone.',
            );
            code(offer);
            readAnswer((value) => core.acceptAnswer(value));
          };
          body.append(
            button('Envoyer un document', () => begin('offer'), true),
            button('Recevoir un document', () => begin('answer')),
          );
        }
      } catch (e) {
        say(e.message || 'Échange indisponible.');
      }
    },
  };
})();
