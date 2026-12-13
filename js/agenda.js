/* =====================================================================
   Plume — agenda des démarches (feuille de route V10-04)
   Vue calendrier du mois des démarches du pense-bête (V9-03), export
   .ics (une démarche ou toutes, rappel la veille) pour l'agenda du
   téléphone, import .ics facultatif. Tout reste sur l'appareil.
   ===================================================================== */
(function (root) {
  'use strict';
  const PB = () => (typeof PenseBete !== 'undefined' ? PenseBete : root.PenseBete) || (typeof require === 'function' ? require('./pense-bete.js') : null);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const JOURS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  const z = n => String(n).padStart(2, '0');
  const isoDe = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;

  /* ---------- iCalendar (RFC 5545) ---------- */
  /** Échappement d'une valeur TEXT : \ ; , et retours à la ligne */
  const echapper = s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  const desechapper = s => String(s).replace(/\\([\\;,nN])/g, (m, c) => (c === 'n' || c === 'N' ? '\n' : c));
  /** Pliage à 75 octets UTF-8 au plus par ligne (suite : CRLF + espace), sans couper un caractère */
  function plier(ligne) {
    const enc = new TextEncoder();
    const out = [];
    let cur = '', n = 0, max = 75;
    for (const ch of ligne) {
      const t = enc.encode(ch).length;
      if (n + t > max) { out.push(cur); cur = ' '; n = 1; max = 75; }
      cur += ch; n += t;
    }
    out.push(cur);
    return out.join('\r\n');
  }
  const dateIcs = iso => String(iso).replace(/-/g, '');
  const lendemain = iso => { const [a, m, j] = iso.split('-').map(Number); return isoDe(new Date(a, m - 1, j + 1)); };
  const horodatage = d => `${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}T${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z`;

  /**
   * Fichier .ics : un VEVENT « journée entière » par démarche, avec un rappel
   * (VALARM) la veille à 9 h. `maintenant` sert au DTSTAMP (tests reproductibles).
   */
  function ics(demarches, maintenant = new Date()) {
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pixel\'s ASBL//Plume//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + echapper('Démarches (Plume)')];
    for (const x of [].concat(demarches || [])) {
      if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x.iso || '')) continue;
      const desc = [x.doc ? 'Document : ' + x.doc : '', 'Démarche notée dans le pense-bête de Plume.'].filter(Boolean).join('\n');
      L.push('BEGIN:VEVENT',
        'UID:' + echapper((x.id || dateIcs(x.iso)) + '@plume.pixels'),
        'DTSTAMP:' + horodatage(maintenant),
        'DTSTART;VALUE=DATE:' + dateIcs(x.iso),
        'DTEND;VALUE=DATE:' + dateIcs(lendemain(x.iso)),
        'SUMMARY:' + echapper(x.titre),
        'DESCRIPTION:' + echapper(desc),
        'TRANSP:TRANSPARENT',
        'STATUS:' + (x.fait ? 'CANCELLED' : 'CONFIRMED'),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + echapper('Demain : ' + x.titre), 'TRIGGER:-PT15H', 'END:VALARM',
        'END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.map(plier).join('\r\n') + '\r\n';
  }

  /** Lecture d'un .ics : [{ iso, titre }] (événements datés ; heure ignorée) */
  function lireIcs(texte) {
    const lignes = String(texte || '').replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const out = [];
    let ev = null;
    for (const l of lignes) {
      if (/^BEGIN:VEVENT$/i.test(l)) { ev = {}; continue; }
      if (/^END:VEVENT$/i.test(l)) { if (ev && ev.iso && ev.titre) out.push(ev); ev = null; continue; }
      if (!ev) continue;
      const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/i.exec(l);
      if (!m) continue;
      const nom = m[1].toUpperCase();
      if (nom === 'DTSTART') { const d = /^(\d{4})(\d{2})(\d{2})/.exec(m[3]); if (d) ev.iso = `${d[1]}-${d[2]}-${d[3]}`; }
      else if (nom === 'SUMMARY') ev.titre = desechapper(m[3]).trim();
      else if (nom === 'BEGIN' && /VALARM/i.test(m[3])) ev.alarme = true;
    }
    return out.map(({ iso, titre }) => ({ iso, titre }));
  }

  /** Grille du mois (semaines du lundi au dimanche) : [[{ iso, dansMois }]] */
  function grille(annee, mois) {
    const premier = new Date(annee, mois, 1);
    const decal = (premier.getDay() + 6) % 7;
    const debut = new Date(annee, mois, 1 - decal);
    const sem = [];
    for (let s = 0; s < 6; s++) {
      const l = [];
      for (let j = 0; j < 7; j++) { const d = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + s * 7 + j); l.push({ iso: isoDe(d), jour: d.getDate(), dansMois: d.getMonth() === mois }); }
      if (s >= 4 && !l.some(c => c.dansMois)) break;
      sem.push(l);
    }
    return sem;
  }

  const nomFichier = x => 'demarche-' + x.iso + '-' + String(x.titre).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40).toLowerCase() + '.ics';
  function telecharger(liste, nom) {
    root.downloadBlob(new Blob([ics(liste)], { type: 'text/calendar;charset=utf-8' }), nom);
  }

  /* ---------- Interface ---------- */
  async function ouvrir() {
    const E = root.el, P = PB();
    const auj = new Date();
    let an = auj.getFullYear(), mo = auj.getMonth(), choisi = isoDe(auj);
    const titre = E('b', { class: 'ag-titre', 'aria-live': 'polite' });
    const table = E('div', { class: 'ag-grille', role: 'grid', 'aria-label': 'Calendrier du mois' });
    const jour = E('div', { class: 'ag-jour' });
    const fichier = E('input', { type: 'file', accept: '.ics,text/calendar', hidden: true, onchange: async () => {
      const f = fichier.files[0]; fichier.value = '';
      if (!f) return;
      if (f.size > 2e6) { root.toast('Fichier trop grand pour un agenda.'); return; }
      const evs = lireIcs(await f.text());
      let l = P.lire(); const avant = l.length;
      for (const e of evs) l = P.ajouter(l, { iso: e.iso, titre: e.titre, doc: f.name });
      P.ecrire(l); rendre();
      root.toast(l.length > avant ? `<b>${l.length - avant}</b> démarche${l.length - avant > 1 ? 's' : ''} importée${l.length - avant > 1 ? 's' : ''}.` : 'Aucune nouvelle date dans ce fichier.');
    } });
    function rendre() {
      const l = P.lire();
      titre.textContent = MOIS[mo].charAt(0).toUpperCase() + MOIS[mo].slice(1) + ' ' + an;
      table.innerHTML = '';
      table.append(E('div', { class: 'ag-sem ag-entete', role: 'row' }, JOURS.map(j => E('span', { role: 'columnheader' }, [j]))));
      for (const s of grille(an, mo)) {
        table.append(E('div', { class: 'ag-sem', role: 'row' }, s.map(c => {
          const ici = l.filter(x => x.iso === c.iso);
          const n = ici.filter(x => !x.fait).length;
          return E('button', { type: 'button', role: 'gridcell', class: 'ag-case' + (c.dansMois ? '' : ' hors') + (c.iso === isoDe(auj) ? ' auj' : '') + (c.iso === choisi ? ' on' : '') + (ici.length ? (n ? ' a-faire' : ' faite') : ''),
            'data-iso': c.iso, 'data-n': ici.length || null, 'aria-label': `${c.jour} ${MOIS[+c.iso.slice(5, 7) - 1]}${ici.length ? ' : ' + ici.length + ' démarche' + (ici.length > 1 ? 's' : '') : ''}`,
            onclick: () => { choisi = c.iso; if (!c.dansMois) { an = +c.iso.slice(0, 4); mo = +c.iso.slice(5, 7) - 1; } rendre(); } },
          [E('span', { class: 'ag-num' }, [String(c.jour)]), ici.length ? E('span', { class: 'ag-pastille' }, [String(ici.length)]) : null]);
        })));
      }
      jour.innerHTML = '';
      const ici = l.filter(x => x.iso === choisi);
      jour.append(E('h3', {}, [P.enLettres(choisi)]));
      if (!ici.length) jour.append(E('p', { class: 'pb-note' }, ['Aucune démarche ce jour-là.']));
      for (const x of ici) jour.append(E('div', { class: 'ag-dem' + (x.fait ? ' fait' : '') }, [
        E('span', {}, [E('b', {}, [x.titre]), E('small', {}, [(x.fait ? 'fait' : P.quand(x.iso)) + (x.doc ? ' — ' + x.doc : '')])]),
        E('button', { type: 'button', class: 'btn ag-export-un', onclick: () => telecharger([x], nomFichier(x)) }, [root.icon('download'), 'Vers mon agenda'])]));
    }
    const nav = (d) => { mo += d; if (mo < 0) { mo = 11; an--; } if (mo > 11) { mo = 0; an++; } rendre(); };
    rendre();
    await root.dialog({ title: 'Agenda des démarches', width: 720, body: E('div', { class: 'agenda' }, [
      E('div', { class: 'ag-barre' }, [
        E('button', { type: 'button', class: 'tb-btn ag-prec', 'aria-label': 'Mois précédent', onclick: () => nav(-1) }, [root.icon('chevron-left')]),
        titre,
        E('button', { type: 'button', class: 'tb-btn ag-suiv', 'aria-label': 'Mois suivant', onclick: () => nav(1) }, [root.icon('chevron-right')]),
        E('button', { type: 'button', class: 'btn ag-aujourdhui', onclick: () => { an = auj.getFullYear(); mo = auj.getMonth(); choisi = isoDe(auj); rendre(); } }, ['Aujourd’hui'])]),
      table, jour,
      E('div', { class: 'ag-actions' }, [
        E('button', { type: 'button', class: 'btn primary ag-export-tout', onclick: () => {
          const l = P.lire().filter(x => !x.fait);
          if (!l.length) { root.toast('Aucune démarche à exporter.'); return; }
          telecharger(l, 'demarches-plume.ics');
        } }, [root.icon('download'), 'Tout envoyer vers mon agenda (.ics)']),
        E('button', { type: 'button', class: 'btn ag-import', onclick: () => fichier.click() }, [root.icon('folder-open'), 'Importer un agenda (.ics)']), fichier]),
      E('p', { class: 'pb-note', role: 'note' }, ['Le fichier .ics s’ouvre dans l’agenda du téléphone ou de l’ordinateur (Google Agenda, Outlook, Calendrier d’Apple). Un rappel est prévu la veille à 9 h. Rien n’est envoyé par Plume.'])
    ]), buttons: [{ label: 'Fermer', primary: true, value: true }] });
  }

  const api = { ics, lireIcs, plier, echapper, grille, nomFichier, ouvrir };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Agenda = api;
})(typeof window !== 'undefined' ? window : globalThis);
