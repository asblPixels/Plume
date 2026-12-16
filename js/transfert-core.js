/* Direct, serverless, one-file WebRTC transport. */
(function (g) {
  'use strict';

  const MAX = 32 * 1024 * 1024,
    CHUNK = 16384,
    SIGNAL = 16384;

  const enc = new TextEncoder();

  const hex = (b) => Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, '0')).join('');

  const hash = async (b) => hex(await crypto.subtle.digest('SHA-256', b));

  const nameOK = (n) =>
    typeof n === 'string' &&
    n.length > 0 &&
    n.length <= 180 &&
    !/[\\/\x00-\x1f\x7f]/.test(n) &&
    /\.(pdf|docx|docm|odt|rtf|txt|csv|md|png|jpe?g|webp)$/i.test(n);

  function encode(o) {
    return btoa(unescape(encodeURIComponent(JSON.stringify(o))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function decode(s) {
    if (typeof s !== 'string' || s.length > 22000 || !/^[A-Za-z0-9_-]+$/.test(s))
      throw Error('Signal invalide');
    let raw = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    if (raw.length > SIGNAL) throw Error('Signal trop long');
    let o = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(
        Uint8Array.from(raw, (c) => c.charCodeAt(0)),
      ),
    );
    if (
      !o ||
      !['offer', 'answer'].includes(o.sender) ||
      o.v !== 1 ||
      !['offer', 'answer'].includes(o.type) ||
      (typeof o.id !== 'string' || !/^[a-f0-9]{32}$/.test(o.id)) ||
      !Number.isSafeInteger(o.exp) ||
      o.exp < Date.now() ||
      o.exp > Date.now() + 330000 ||
      typeof o.sdp !== 'string' ||
      o.sdp.length > 14000
    )
      throw Error('Signal expiré ou invalide');
    return o;
  }

  function create(cb = {}) {
    let pc,
      dc,
      offer,
      answer,
      local = false,
      remote = false,
      dead = false,
      used = false,
      role = null,
      accepted = false,
      ended = false,
      queued = 0,
      queuedBytes = 0,
      outFile,
      inMeta,
      parts = [],
      received = 0,
      timers = new Set(),
      aborters = new Set();

    const emit = (n, v) => {
      if (typeof cb[n] === 'function') cb[n](v);
    };

    function cancel() {
      if (dead) return;
      dead = true;
      for (const abort of aborters) abort(Error('Annulé'));
      aborters.clear();
      for (const t of timers) clearTimeout(t);
      timers.clear();
      parts = [];
      outFile = null;
      inMeta = null;
      if (dc) dc.close();
      if (pc) pc.close();
      emit('onstate', 'closed');
    }

    function fail(e) {
      emit('onerror', e.message || String(e));
      cancel();
    }

    function timer(fn, ms) {
      if (dead) throw Error('Session fermée');
      let t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
      return t;
    }

    function send(o) {
      if (!dc || dc.readyState !== 'open') throw Error('Connexion indisponible');
      dc.send(JSON.stringify(o));
    }

    function ready() {
      return local && remote;
    }

    function setup() {
      if (pc) throw Error('Session déjà utilisée');
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.onicecandidateerror = () => {};
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')
          fail(Error('Connexion interrompue'));
      };
      pc.ondatachannel = (e) => {
        if (dc || e.channel.label !== 'plume') {
          e.channel.close();
          return;
        }
        channel(e.channel);
      };
    }

    function channel(c) {
      dc = c;
      dc.binaryType = 'arraybuffer';
      dc.onopen = () => emit('onstate', 'connected');
      dc.onclose = () => cancel();
      dc.onerror = () => fail(Error('Canal interrompu'));
      let chain = Promise.resolve();
      dc.onmessage = (e) => {
        if (dead) return;
        const size = typeof e.data === 'string' ? e.data.length : e.data.byteLength;
        if (++queued > 1024 || (queuedBytes += size) > 2 * 1024 * 1024) {
          fail(Error('File de réception saturée'));
          return;
        }
        chain = chain
          .then(() => message(e.data))
          .catch(fail)
          .finally(() => {
            queued--;
            queuedBytes -= size;
          });
      };
    }

    async function message(data) {
      if (dead) return;
      if (typeof data !== 'string') {
        if (
          ended ||
          !ready() ||
          !inMeta ||
          !inMeta.accepted ||
          !(data instanceof ArrayBuffer) ||
          data.byteLength !== Math.min(CHUNK, inMeta.size - received) ||
          data.byteLength === 0 ||
          received + data.byteLength > inMeta.size
        )
          throw Error('Données refusées');
        parts.push(data);
        received += data.byteLength;
        return;
      }
      if (data.length > 2048) throw Error('Message trop long');
      const m = JSON.parse(data);
      if (m.t === 'confirm') {
        if (remote) throw Error('Confirmation répétée');
        remote = true;
        if (ready()) emit('onstate', 'verified');
        return;
      }
      if (!ready()) throw Error('Confirmation requise');
      if (m.t === 'meta') {
        if (
          role !== 'receive' ||
          used ||
          !nameOK(m.name) ||
          !Number.isSafeInteger(m.size) ||
          m.size < 1 ||
          m.size > MAX ||
          typeof m.hash !== 'string' ||
          !/^[a-f0-9]{64}$/.test(m.hash)
        )
          throw Error('Fichier refusé');
        used = true;
        inMeta = {
          name: m.name,
          size: m.size,
          hash: m.hash,
          type: 'application/octet-stream',
          accepted: false,
        };
        emit('onofferfile', { name: m.name, size: m.size, type: inMeta.type });
      } else if (m.t === 'accept') {
        if (!outFile || accepted) throw Error('Acceptation inattendue');
        accepted = true;
        await transmit();
      } else if (m.t === 'reject') {
        cancel();
      } else if (m.t === 'end') {
        if (ended || !inMeta || !inMeta.accepted || received !== inMeta.size)
          throw Error('Fichier incomplet');
        ended = true;
        let blob = new Blob(parts, { type: inMeta.type });
        if ((await hash(await blob.arrayBuffer())) !== inMeta.hash)
          throw Error('Empreinte incorrecte');
        parts = [];
        send({ t: 'received' });
        emit('onfile', { name: inMeta.name, type: inMeta.type, blob });
        emit('onstate', 'complete');
      } else if (m.t === 'received') {
        if (role !== 'send' || !accepted || ended) throw Error('Accusé inattendu');
        ended = true;
        emit('onstate', 'complete');
      } else throw Error('Message inconnu');
    }

    async function gather() {
      if (pc.iceGatheringState === 'complete') return;
      await new Promise((resolve, reject) => {
        aborters.add(reject);
        let t = timer(() => {
          aborters.delete(reject);
          reject(Error('Collecte réseau expirée'));
        }, 5000);
        pc.addEventListener('icegatheringstatechange', () => {
          if (pc.iceGatheringState === 'complete') {
            clearTimeout(t);
            timers.delete(t);
            aborters.delete(reject);
            resolve();
          }
        });
      });
    }

    async function sas() {
      let h = await hash(enc.encode(JSON.stringify([offer, answer])));
      emit('onsas', String(parseInt(h.slice(0, 12), 16) % 1000000).padStart(6, '0'));
    }

    async function transmit() {
      const f = outFile;
      outFile = null;
      emit('onstate', 'transferring');
      for (let p = 0; p < f.size; p += CHUNK) {
        const waitStart = Date.now();
        while (dc.bufferedAmount > 262144) {
          if (Date.now() - waitStart > 20000) throw Error('Envoi bloqué');
          await new Promise((r) => setTimeout(r, 20));
          if (dead) throw Error('Annulé');
        }
        if (dead) throw Error('Annulé');
        dc.send(await f.slice(p, p + CHUNK).arrayBuffer());
      }
      send({ t: 'end' });
    }
    return {
      async makeOffer({ sender = 'offer' } = {}) {
        if (!['offer', 'answer'].includes(sender)) throw Error('Rôle invalide');
        setup();
        channel(pc.createDataChannel('plume'));
        await pc.setLocalDescription(await pc.createOffer());
        await gather();
        offer = {
          v: 1,
          sender,
          type: 'offer',
          id: hex(crypto.getRandomValues(new Uint8Array(16))),
          exp: Date.now() + 300000,
          sdp: pc.localDescription.sdp,
        };
        role = sender === 'offer' ? 'send' : 'receive';
        emit('onrole', role);
        timer(() => fail(Error('Session expirée')), Math.min(300000, offer.exp - Date.now()));
        return encode(offer);
      },
      async acceptOffer(s) {
        offer = decode(s);
        if (offer.type !== 'offer') throw Error('Offre attendue');
        setup();
        role = offer.sender === 'offer' ? 'receive' : 'send';
        emit('onrole', role);
        timer(() => fail(Error('Session expirée')), Math.min(300000, offer.exp - Date.now()));
        await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gather();
        answer = {
          v: 1,
          sender: offer.sender,
          type: 'answer',
          id: offer.id,
          exp: offer.exp,
          sdp: pc.localDescription.sdp,
        };
        await sas();
        return encode(answer);
      },
      async acceptAnswer(s) {
        answer = decode(s);
        if (
          !offer ||
          answer.type !== 'answer' ||
          answer.id !== offer.id ||
          answer.exp !== offer.exp ||
          answer.sender !== offer.sender
        )
          throw Error('Session incorrecte');
        timer(() => {
          if (!dc || dc.readyState !== 'open') fail(Error('Délai de connexion dépassé'));
        }, 20000);
        await pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
        await sas();
      },
      confirm() {
        if (local || !offer || !answer) throw Error('Code indisponible');
        send({ t: 'confirm' });
        local = true;
        if (ready()) emit('onstate', 'verified');
      },
      async sendFile(f) {
        if (
          role !== 'send' ||
          !ready() ||
          used ||
          !(f instanceof Blob) ||
          !nameOK(f.name) ||
          f.size < 1 ||
          f.size > MAX
        )
          throw Error('Fichier refusé');
        used = true;
        outFile = f;
        send({ t: 'meta', name: f.name, size: f.size, hash: await hash(await f.arrayBuffer()) });
      },
      acceptFile(ok) {
        if (!inMeta || inMeta.accepted) throw Error('Aucun fichier');
        if (!ok) {
          send({ t: 'reject' });
          cancel();
          return;
        }
        inMeta.accepted = true;
        send({ t: 'accept' });
      },
      cancel,
    };
  }
  g.PlumeTransferCore = Object.freeze({ create, MAX_FILE_SIZE: MAX, CHUNK_SIZE: CHUNK });
})(window);
