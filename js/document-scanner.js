/* Scanner documentaire local — Plume 5.5. Aucun téléversement. */
'use strict';
window.DocumentScanner = (() => {
  const MAX_PAGES = 25, MAX_BYTES = 20 * 1024 * 1024, MAX_EDGE = 2200;
  const MAX_WORK_BYTES = 80 * 1024 * 1024;
  let active = null;
  window.ICONS['document-scanner'] = '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M8 5 10 2h4l2 3"/><circle cx="12" cy="12" r="4"/>';
  /* V8-14 Reprise d'une numérisation interrompue : seulement si la personne l'accepte (case cochée),
     pages gardées 24 h dans le navigateur (IndexedDB), effacées dès que le PDF est terminé ou sur demande. */
  const SESSION_TTL = 24 * 3600 * 1000, GARDER = 'plume-scan-garder';
  const sessionDb = () => new Promise((ok, ko) => { const r = indexedDB.open('plume-scanner', 1); r.onupgradeneeded = () => r.result.createObjectStore('session'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  async function sessionOp(mode, fn) { const db = await sessionDb(); try { return await new Promise((ok, ko) => { const tx = db.transaction('session', mode), st = tx.objectStore('session'), r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => ko(tx.error); }); } finally { db.close(); } }
  const session = {
    async lire() { try { const s = await sessionOp('readonly', st => st.get('derniere')); if (!s || !Array.isArray(s.pages) || !s.pages.length) return null; if (Date.now() - s.t > SESSION_TTL) { await this.effacer(); return null; } return s; } catch { return null; } },
    async garder(pages, nom) { try { await sessionOp('readwrite', st => st.put({ t: Date.now(), pages, nom }, 'derniere')); } catch { /* stockage indisponible : rien n'est gardé */ } },
    async effacer() { try { await sessionOp('readwrite', st => st.delete('derniere')); } catch { } }
  };
  const node = (tag, text, props = {}) => Object.assign(document.createElement(tag), props, text == null ? {} : { textContent: text });
  // Dimensions contrôlées avant le décodage pour éviter les images démesurées.
  async function dimensions(file) {
    if (!file.size || file.size > MAX_BYTES) throw new Error('Choisissez une image JPEG ou PNG de moins de 20 Mo.');
    const data = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
    const v = new DataView(data.buffer);
    let w, h;
    if (data.length >= 24 && [137,80,78,71,13,10,26,10].every((x,i) => data[i] === x)) {
      w = v.getUint32(16); h = v.getUint32(20);
    } else if (data[0] === 255 && data[1] === 216) {
      let i = 2;
      while (i + 4 < data.length) {
        if (data[i++] !== 255) break;
        while (data[i] === 255) i++;
        const m = data[i++];
        if (m === 217 || m === 218) break;
        if (m === 1 || (m >= 208 && m <= 215)) continue;
        if (i + 2 > data.length) break;
        const len = v.getUint16(i);
        if (len < 2 || i + len > data.length) break;
        if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m) && len >= 7) {
          h = v.getUint16(i + 3); w = v.getUint16(i + 5); break;
        }
        i += len;
      }
    }
    if (!w || !h || w > 20000 || h > 20000 || w * h > 60000000) throw new Error('Image non prise en charge ou trop grande. Utilisez un JPEG ou PNG de 60 mégapixels maximum.');
    return { w, h };
  }
  const jpeg = (canvas, quality=.88) => new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Conversion de la photo impossible.')), 'image/jpeg', quality));
  async function normalize(file) {
    await dimensions(file);
    // Garder le ratio après application de l’orientation EXIF du téléphone.
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_EDGE / Math.max(image.width,image.height));
    const c = document.createElement('canvas'); c.width = Math.max(1,Math.round(image.width*scale)); c.height = Math.max(1,Math.round(image.height*scale));
    try { const ctx=c.getContext('2d');ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image, 0, 0, c.width, c.height); return await jpeg(c); }
    finally { image.close(); c.width = c.height = 1; }
  }
  function open() {
    if (active) { active.focus(); return; }
    const dlg = node('dialog', null, {className:'scanner-dialog', ariaLabel:'Scanner un document'});
    dlg.setAttribute('aria-labelledby', 'scanner-title');
    const heading = node('h1', 'Scanner un document', {id:'scanner-title'});
    const help = node('p', '1. Photographiez ou importez. 2. Recadrez chaque page. 3. Créez votre PDF pour le modifier, le télécharger ou le partager.');
    const status = node('p', 'Les photos sont traitées uniquement sur cet appareil.', {role:'status'});
    const tools = node('div', null, {className:'scanner-toolbar'}), edits = node('div', null, {className:'scanner-toolbar'});
    const pages = node('div', null, {className:'scanner-pages'});
    const canvas = node('canvas', null, {className:'scanner-preview', tabIndex:0});
    canvas.setAttribute('aria-label', 'Aperçu de la page. Faites glisser pour sélectionner un recadrage, puis choisissez Recadrer.');
    const video = node('video', null, {autoplay:true, muted:true, playsInline:true, hidden:true});
    video.setAttribute('playsinline', '');
    help.id='scanner-help';dlg.setAttribute('aria-describedby',help.id);
    const gallery = node('input', null, {type:'file', accept:'image/jpeg,image/png', multiple:true, hidden:true});
    const cameraFile = node('input', null, {type:'file', accept:'image/jpeg,image/png', hidden:true}); cameraFile.setAttribute('capture', 'environment');
    const name = node('input', null, {value:'Document numérisé', maxLength:100, id:'scanner-name'});
    const label = node('label', 'Nom du PDF ', {htmlFor:'scanner-name'}); label.append(name);
    let undo = [], redo = [], urls = [], sources = new WeakMap();
    let items = [], selected = 0, bitmap = null, stream = null, cameraPending = false, closed = false, busy = false, file = null, selection = null, dragging = null, generation = 0, cameraGeneration = 0, cancelled = false, perspective = false, corners = [];
    const buttons = [];
    function snapshot() { return { items: items.slice(), selected }; }
    function remember() { undo.push(snapshot()); if (undo.length > 8) undo.shift(); redo = []; }
    function budget(next) {
      const unique = new Set([...items,...next,...undo.flatMap(x=>x.items),...redo.flatMap(x=>x.items)]);
      for (const b of [...unique]) unique.add(sources.get(b)||b);
      if ([...unique].reduce((n,b)=>n+b.size,0)>MAX_WORK_BYTES) throw new Error('Mémoire de travail limitée à 80 Mo. Enregistrez le PDF et commencez un autre document.');
    }
    function revokePreviews() { urls.forEach(url=>URL.revokeObjectURL(url)); urls=[]; }
    const cropControls = node('fieldset', null, {className:'scanner-crop'});
    cropControls.append(node('legend','Recadrage précis — en pourcentage de l’image'));
    const cropInputs = {};
    for (const [key,label,value] of [['x','Gauche',0],['y','Haut',0],['w','Largeur',100],['h','Hauteur',100]]) {
      const id='scanner-crop-'+key, input=node('input',null,{id,type:'number',min:0,max:100,step:1,value});
      const labelNode=node('label',label+' ',{htmlFor:id});labelNode.append(input);cropControls.append(labelNode);cropInputs[key]=input;
      input.oninput=()=>{
        const x=+cropInputs.x.value,y=+cropInputs.y.value,w=+cropInputs.w.value,h=+cropInputs.h.value;
        if ([x,y,w,h].every(Number.isFinite) && x>=0 && y>=0 && w>0 && h>0 && x+w<=100 && y+h<=100) {
          selection={x:x*canvas.width/100,y:y*canvas.height/100,w:w*canvas.width/100,h:h*canvas.height/100};draw();
        } else { selection=null;draw();status.textContent='Le cadrage doit rester dans l’image : gauche + largeur et haut + hauteur ne doivent pas dépasser 100 %.'; }
      };
    }

    const perspectiveControls=node('fieldset',null,{className:'scanner-perspective',hidden:true});
    perspectiveControls.append(node('legend','Perspective : placez les quatre coins du document'));
    const cornerInputs=[];
    for(const [i,label] of ['Haut gauche','Haut droit','Bas droit','Bas gauche'].entries()) {
      const row=node('div',null,{className:'scanner-corner'});row.append(node('b',(i+1)+'. '+label));
      const pair={};
      for(const axis of ['x','y']) {
        const input=node('input',null,{type:'number',min:0,max:100,step:.1,id:'scanner-corner-'+i+'-'+axis});
        const lab=node('label',axis.toUpperCase()+' % ',{htmlFor:input.id});lab.append(input);row.append(lab);pair[axis]=input;
        input.oninput=()=>{corners[i][axis]=Math.max(0,Math.min(100,+input.value||0));draw();};
      }
      cornerInputs.push(pair);perspectiveControls.append(row);
    }
    function syncCorners(){corners.forEach((p,i)=>{for(const axis of ['x','y'])cornerInputs[i][axis].value=Math.round(p[axis]*10)/10;});}
    function resetPerspective(){perspective=false;perspectiveControls.hidden=true;perspectiveButton.setAttribute('aria-pressed','false');}
    const toneControls=node('fieldset',null,{className:'scanner-tones'});toneControls.append(node('legend','Lisibilité de la photo'));
    const tones={};
    for(const [key,text,min,max,value] of [['brightness','Luminosité',-50,50,0],['contrast','Contraste',50,180,100]]) {
      const id='scanner-'+key,input=node('input',null,{type:'range',min,max,value,id}),label=node('label',text+' ',{htmlFor:id}),valueNode=node('output',String(value));
      valueNode.htmlFor=id;label.append(input,valueNode);toneControls.append(label);tones[key]=input;
      input.oninput=()=>{valueNode.value=input.value;invalidate();draw();};
    }
    function drawSource(ctx,...args){
      ctx.drawImage(bitmap,...args);
      if(+tones.brightness.value!==0||+tones.contrast.value!==100){
        const pixels=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height);
        ScannerImage.adjust(pixels,+tones.brightness.value,+tones.contrast.value);ctx.putImageData(pixels,0,0);
      }
    }
    function checkCancelled(){if(cancelled){const e=new Error('Traitement annulé. Les photos de travail sont conservées.');e.name='AbortError';throw e;}}
    function button(container, text, fn) { const b = node('button', text, {type:'button'}); b.onclick = () => Promise.resolve().then(fn).catch(e => {status.textContent = e.message || String(e);}); container.append(b); buttons.push(b); return b; }
    function stopCamera() { cameraGeneration++; if (stream) stream.getTracks().forEach(t => { t.onended=null; t.stop(); }); stream = null; video.srcObject = null; video.hidden = true; capture.hidden = true; if (typeof autoLabel !== 'undefined') { autoLabel.hidden = true; clearTimeout(autoTimer); } if (typeof cameraButton !== 'undefined') cameraButton.textContent = 'Activer la caméra / webcam'; if (typeof torchButton !== 'undefined') { torch = false; torchButton.hidden = true; torchButton.textContent = 'Allumer le flash'; torchButton.setAttribute('aria-pressed','false'); } }
    function invalidate() { file = null; share.disabled = download.disabled = edit.disabled = ocrEdit.disabled = true; garderPlusTard(); }
    let garderTimer = null;
    function garderPlusTard() { clearTimeout(garderTimer); garderTimer = setTimeout(() => { if (closed || !keepBox.checked) return; if (items.length) session.garder(items.slice(), name.value); else session.effacer(); }, 400); }
    function lock(value) { busy = value; buttons.forEach(b => b.disabled = value); name.disabled = value;
      cancelButton.hidden=!value;cancelButton.disabled=!value;
      paper.disabled=quality.disabled=value;
      for(const i of [...Object.values(tones),...cornerInputs.flatMap(p=>Object.values(p))])i.disabled=value||!items.length;
      for(const input of Object.values(cropInputs)) input.disabled=value||!items.length;
      if (!value) {
        edits.querySelectorAll('button').forEach(b=>b.disabled=!items.length);
        undoButton.disabled=!undo.length;redoButton.disabled=!redo.length;
        perspectiveApply.disabled=!perspective||!items.length;
        originalButton.disabled=!items.length||sources.get(items[selected])===items[selected];
        beforeButton.disabled=selected===0;afterButton.disabled=selected>=items.length-1;
        share.disabled = download.disabled = edit.disabled = ocrEdit.disabled = !file;
      } }
    async function task(fn) { if (busy || closed) return; cancelled=false;lock(true); try { await fn(); } catch(e){if(e.name!=='AbortError')throw e;await show();status.textContent=e.message;} finally { if (!closed) lock(false); } }
    function release() { closed = true; clearTimeout(garderTimer); session.effacer();   // PDF terminé ou fermeture confirmée : rien n'est gardé
    generation++; stopCamera(); bitmap?.close(); bitmap = null; items = []; undo=[];redo=[];revokePreviews();file = null; dlg.remove(); active = null; document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', stopCamera); }
    function visibility() { if (document.hidden) stopCamera(); }
    function close() { if (busy) { cancelled=true;status.textContent = 'Annulation demandée. Les photos seront conservées.'; return false; } if (items.length && !confirm('Fermer le scanner ? Les pages non enregistrées seront perdues.')) return false; dlg.close(); release(); return true; }
    // Scan express : caméra + flash + photo automatique + redressement, puis un clic pour enregistrer le PDF
    let express=false,torch=false;
    const expressButton=button(tools,'⚡ Scan express',()=>{express=true;autoBox.checked=true;finish.hidden=false;status.textContent='Scan express : posez la page à plat et ne bougez plus, Plume prend la photo tout seul.';if(stream){autoStart();if(torchCapable())setTorch(true);return;}return startCamera();});
    expressButton.className='scanner-express';expressButton.title='Photo automatique, redressement automatique et PDF enregistré en un clic';
    const finish=button(tools,'Terminer et enregistrer le PDF',()=>task(async()=>{
      if(!items.length)throw new Error('Aucune page pour l’instant : posez le document devant la caméra.');
      stopCamera();if(perspective)resetPerspective();
      if(name.value==='Document numérisé')name.value='Scan '+new Date().toLocaleString('fr-BE',{dateStyle:'short',timeStyle:'short'}).replace(/[/:]/g,'-');
      await buildPdf();
      const desk=window.plumeDesktop;
      if(desk&&desk.saveScan){   // Windows : directement dans Documents\Plume
        const saved=await desk.saveScan(file.name,new Uint8Array(await file.arrayBuffer()));
        session.effacer();
        showFolder.hidden=false;showFolder.onclick=()=>desk.showInFolder(saved);
        status.textContent='PDF enregistré dans Documents › Plume : '+saved.split(/[\\/]/).pop()+'. Vous pouvez aussi le modifier dans Plume ou le partager.';
        return;
      }
      await downloadBlob(file,file.name);session.effacer();
      status.textContent='PDF enregistré : '+file.name+'. Vous pouvez aussi le modifier dans Plume ou le partager.';
    }));finish.hidden=true;finish.className='scanner-express';
    const showFolder=button(tools,'Ouvrir le dossier',()=>{});showFolder.hidden=true;
    const torchCapable=()=>{try{return !!stream?.getVideoTracks()[0]?.getCapabilities?.().torch;}catch{return false;}};
    async function setTorch(on){const t=stream?.getVideoTracks()[0];if(!t)return;try{await t.applyConstraints({advanced:[{torch:on}]});torch=on;torchButton.setAttribute('aria-pressed',String(on));torchButton.textContent=on?'Éteindre le flash':'Allumer le flash';}catch{status.textContent='Flash indisponible sur cette caméra.';}}
    const torchButton=button(tools,'Allumer le flash',()=>setTorch(!torch));torchButton.hidden=true;torchButton.setAttribute('aria-pressed','false');
    button(tools, 'Importer des photos', () => gallery.click());
    button(tools, 'Photo au smartphone', () => cameraFile.click());
    const cancelButton=button(tools,'Annuler le traitement',()=>{cancelled=true;status.textContent='Annulation demandée…';});cancelButton.hidden=true;
    const cameras=node('select',null,{hidden:true});cameras.setAttribute('aria-label','Choisir la caméra');tools.append(cameras);
    async function startCamera(deviceId) {
      if (stream && !deviceId) { stopCamera(); return; }
      if (cameraPending) return;
      if (!navigator.mediaDevices?.getUserMedia) { status.textContent = 'Caméra indisponible ici. Utilisez Photo au smartphone ou importez vos images.'; return; }
      stopCamera();const token=++cameraGeneration;cameraPending=true;cameras.disabled=true;
      try {
        const incoming=await navigator.mediaDevices.getUserMedia({video:{...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:'environment'}}),width:{ideal:1920},height:{ideal:1080}},audio:false});
        if(closed||document.hidden||token!==cameraGeneration){incoming.getTracks().forEach(t=>t.stop());return;}
        stream=incoming;video.srcObject=stream;video.hidden=false;await video.play();capture.hidden=false;autoLabel.hidden=false;if(autoBox.checked)autoStart();cameraButton.textContent='Arrêter la caméra';
        const track=incoming.getVideoTracks()[0];torchButton.hidden=!torchCapable();if(express&&torchCapable())setTorch(true);track.onended=()=>{stopCamera();status.textContent='La caméra a été interrompue. Réactivez-la ou importez une photo.';};
        try{const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');cameras.replaceChildren(...devices.map((d,i)=>node('option',d.label||'Caméra '+(i+1),{value:d.deviceId})));cameras.value=track.getSettings().deviceId||'';cameras.hidden=devices.length<2;}catch{}
        if(!express)status.textContent='Cadrez le document à plat, sous une lumière uniforme, puis prenez la photo.';
      }catch{stopCamera();status.textContent='Caméra refusée ou indisponible. Autorisez-la dans le navigateur ou importez une photo.';}
      finally{cameraPending=false;cameras.disabled=false;}
    }
    const cameraButton=button(tools,'Activer la caméra / webcam',()=>startCamera());
    cameras.onchange=()=>startCamera(cameras.value);
    const capture = button(tools, 'Prendre la photo', () => task(async () => {
      if (!stream || !video.videoWidth) throw new Error('Attendez que la caméra soit prête.');
      if (items.length >= MAX_PAGES) throw new Error('Limite de 25 pages atteinte.');
      const c = document.createElement('canvas'), scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth,video.videoHeight));
      c.width = Math.round(video.videoWidth * scale); c.height = Math.round(video.videoHeight * scale);
      try { c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); const photo=await jpeg(c);checkCancelled();budget([...items,photo]);remember();sources.set(photo,photo);items.push(photo); selected = items.length - 1; invalidate(); await show();
        if(express){const auto=proposeCorners();if(auto){corners=auto;perspective=true;await transform('perspective');}status.textContent=items.length+' page(s) prête(s). Tournez la page pour la suivante, ou Terminer et enregistrer le PDF.';}
        else suggestPerspective(true); }
      finally { c.width = c.height = 1; }
    })); capture.hidden = true;
    // Photo automatique (facultative) : déclenche quand l'image est immobile, nette et qu'une feuille est visible.
    // Après une photo, il faut un mouvement (page tournée) avant la suivante : mode dossier.
    // shortcut: seuils (mouvement 2,5 / 12, netteté 80 % du pic récent) choisis sans recette matérielle, à calibrer sur webcams et téléphones réels (V6-02).
    const autoBox = node('input', null, {type:'checkbox', id:'scanner-auto', checked:true}), autoLabel = node('label', ' Photo automatique quand l’image est nette', {htmlFor:'scanner-auto', title:'Plume prend la photo tout seul quand le document est immobile et net. Tournez la page pour la suivante.'});
    autoLabel.prepend(autoBox); autoLabel.className='scanner-auto'; autoLabel.hidden = true; tools.append(autoLabel);
    let autoTimer = null, autoPrev = null, autoCalm = 0, autoPeak = 0, autoArmed = true;
    function autoStart() { clearTimeout(autoTimer); autoPrev = null; autoCalm = 0; autoPeak = 0; autoArmed = true; autoTick(); }
    function autoTick() {
      if (!stream || !autoBox.checked || closed) return;
      if (!busy && video.videoWidth) {
        const c = document.createElement('canvas'), k = 160 / Math.max(video.videoWidth, video.videoHeight);
        c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
        const ctx = c.getContext('2d'); ctx.drawImage(video, 0, 0, c.width, c.height);
        const img = ctx.getImageData(0, 0, c.width, c.height), g = ScannerImage.grayGrid(img), m = ScannerImage.motion(autoPrev, g), sh = ScannerImage.sharpness(g);
        autoPrev = g; autoPeak = Math.max(autoPeak * .98, sh);
        // seuils tolérants : une main qui tient un téléphone n'est jamais parfaitement immobile
        if (m > 15 && m !== Infinity) autoArmed = true;
        autoCalm = m < 6 ? autoCalm + 1 : 0;
        if (autoArmed && autoCalm === 2) status.textContent = 'Ne bougez plus… la photo va être prise.';
        // feuille détectée : photo après 1 s immobile ; sinon (feuille qui remplit l'écran, table claire) après 2 s
        if (autoArmed && sh >= autoPeak * .7 && (autoCalm >= 8 || (autoCalm >= 4 && ScannerImage.detectCorners(img)))) {
          autoArmed = false; autoCalm = 0;
          capture.click(); status.textContent = 'Photo prise automatiquement. Tournez la page pour la suivante, ou décochez la photo automatique.';
        }
      }
      autoTimer = setTimeout(autoTick, 250);
    }
    autoBox.onchange = () => { clearTimeout(autoTimer); if (autoBox.checked) { status.textContent = 'Photo automatique : posez le document à plat et tenez l’appareil immobile.'; autoStart(); } };
    async function importFiles(input) {
      const files = [...input.files]; input.value = '';
      await task(async () => {
        const errors = [];
        for (const [index,f] of files.entries()) {
          checkCancelled();status.textContent='Import de la photo '+(index+1)+' / '+files.length+'…';
          if (items.length >= MAX_PAGES) { errors.push('Limite de 25 pages atteinte.'); break; }
          try { const image = await normalize(f); if (closed) return;checkCancelled(); budget([...items,image]);remember();sources.set(image,image);items.push(image); selected = items.length-1; invalidate(); }
          catch (e) { if(e.name==='AbortError')throw e;errors.push(f.name + ' : ' + e.message); }
        }
        await show(); status.textContent = errors.length ? errors.join(' — ') : items.length + ' page(s) importée(s). Sélectionnez une zone pour recadrer.';
      });
    }
    gallery.onchange = () => importFiles(gallery).catch(e => {status.textContent=e.message;}); cameraFile.onchange = () => importFiles(cameraFile).catch(e => {status.textContent=e.message;});
    function draw() {
      const ctx = canvas.getContext('2d'); ctx.clearRect(0,0,canvas.width,canvas.height);
      if (bitmap) drawSource(ctx,0,0,canvas.width,canvas.height);
      if(perspective&&corners.length===4){
        const pts=corners.map(p=>({x:p.x*canvas.width/100,y:p.y*canvas.height/100}));ctx.strokeStyle='#087766';ctx.lineWidth=3;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();
        for(const [i,p]of pts.entries()){ctx.fillStyle='#087766';ctx.beginPath();ctx.arc(p.x,p.y,15,0,Math.PI*2);ctx.fill();ctx.fillStyle='#FFFFFF';ctx.font='bold 17px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i+1),p.x,p.y);}
      }
      if (selection&&!perspective) { ctx.strokeStyle = '#00856a'; ctx.lineWidth = 3; ctx.setLineDash([6,3]); ctx.strokeRect(selection.x,selection.y,selection.w,selection.h); ctx.setLineDash([]); }
    }
    async function show() {
      const token = ++generation; bitmap?.close(); bitmap = null; selection = null;resetPerspective();
      tones.brightness.value=0;tones.contrast.value=100;toneControls.querySelectorAll('output').forEach((o,i)=>o.value=i?'100':'0');
      revokePreviews();pages.replaceChildren();
      cropInputs.x.value=cropInputs.y.value=0;cropInputs.w.value=cropInputs.h.value=100;
      const plusieurs=items.some((x,i)=>i&&debuts.has(x));let docN=0;
      items.forEach((blob,i) => {if(!i||debuts.has(blob))docN++;const b = node('button',null,{type:'button'}),url=URL.createObjectURL(blob);urls.push(url);b.append(node('img',null,{src:url,alt:'',loading:'lazy'}),node('span','Page '+(i+1)+(plusieurs?' · Doc '+docN:'')));if(i&&debuts.has(blob))b.classList.add('scanner-debut'); b.setAttribute('aria-pressed',String(i===selected)); b.onclick=()=>task(async()=>{selected=i; await show();}); pages.append(b);});
      if (!items.length) { canvas.width=700; canvas.height=250; draw(); return; }
      const image = await createImageBitmap(items[selected]);
      if (closed || token!==generation) { image.close(); return; }
      bitmap=image; const scale=Math.min(1,1000/Math.max(image.width,image.height)); canvas.width=Math.round(image.width*scale); canvas.height=Math.round(image.height*scale); draw();
    }
    function point(e) {const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))};}
    canvas.onpointerdown=e=>{if(!bitmap||busy)return; if(perspective){const p=point(e);dragging={corner:corners.map((c,i)=>({i,d:Math.hypot(c.x*canvas.width/100-p.x,c.y*canvas.height/100-p.y)})).sort((a,b)=>a.d-b.d)[0].i};}else dragging=point(e);canvas.setPointerCapture(e.pointerId);};
    canvas.onpointermove=e=>{if(!dragging)return;const p=point(e);if(perspective){corners[dragging.corner]={x:100*p.x/canvas.width,y:100*p.y/canvas.height};syncCorners();draw();return;}selection={x:Math.min(p.x,dragging.x),y:Math.min(p.y,dragging.y),w:Math.abs(p.x-dragging.x),h:Math.abs(p.y-dragging.y)};for(const k of ['x','y','w','h'])cropInputs[k].value=Math.round(100*selection[k]/(['x','w'].includes(k)?canvas.width:canvas.height));draw();};
    canvas.onpointerup=canvas.onpointercancel=()=>{dragging=null;};
    async function transform(kind) {
      if (!bitmap) throw new Error('Ajoutez une photo avant de modifier une page.');
      if (kind==='crop' && (!selection || selection.w<12 || selection.h<12)) throw new Error('Faites glisser sur l’image pour sélectionner une zone assez grande.');
      const c=document.createElement('canvas'), ctx=c.getContext('2d');
      try {
        if(kind==='perspective'){
          c.width=bitmap.width;c.height=bitmap.height;drawSource(ctx,0,0);
          const source=ctx.getImageData(0,0,c.width,c.height),points=corners.map(p=>({x:p.x*(bitmap.width-1)/100,y:p.y*(bitmap.height-1)/100}));
          const corrected=await ScannerImage.rectify(source,points,{cancelled:()=>cancelled,progress:n=>{status.textContent='Redressement : '+Math.round(n*100)+' %';}});
          c.width=corrected.width;c.height=corrected.height;ctx.putImageData(new ImageData(corrected.data,corrected.width,corrected.height),0,0);
        }
        else if(kind==='tone'){c.width=bitmap.width;c.height=bitmap.height;drawSource(ctx,0,0);}
        else if(kind==='rotate'||kind==='rotateleft'){c.width=bitmap.height;c.height=bitmap.width;if(kind==='rotateleft'){ctx.translate(0,c.height);ctx.rotate(-Math.PI/2);}else{ctx.translate(c.width,0);ctx.rotate(Math.PI/2);}drawSource(ctx,0,0);}
        else if(kind==='crop'){const s=bitmap.width/canvas.width; c.width=Math.round(selection.w*s);c.height=Math.round(selection.h*s);drawSource(ctx,selection.x*s,selection.y*s,selection.w*s,selection.h*s,0,0,c.width,c.height);}
        else if(kind==='clean'){c.width=bitmap.width;c.height=bitmap.height;drawSource(ctx,0,0);const data=ctx.getImageData(0,0,c.width,c.height);ScannerImage.clean(data.data,c.width,c.height);ctx.putImageData(data,0,0);}
        else {c.width=bitmap.width;c.height=bitmap.height;drawSource(ctx,0,0);const data=ctx.getImageData(0,0,c.width,c.height);for(let i=0;i<data.data.length;i+=4){let v=Math.round(.299*data.data[i]+.587*data.data[i+1]+.114*data.data[i+2]);if(kind==='bw')v=v>160?255:0;data.data[i]=data.data[i+1]=data.data[i+2]=v;}ctx.putImageData(data,0,0);}
        const next=await jpeg(c);checkCancelled();budget(items.map((b,i)=>i===selected?next:b));remember();sources.set(next,sources.get(items[selected])||items[selected]);if(debuts.has(items[selected]))debuts.add(next);items[selected]=next; invalidate(); await show();
      } finally {c.width=c.height=1;}
    }
    button(edits,'90° horaire ↻',()=>task(()=>transform('rotate')));
    button(edits,'90° antihoraire ↺',()=>task(()=>transform('rotateleft')));
    const undoButton=button(edits,'Annuler la retouche',()=>task(async()=>{if(!undo.length){status.textContent='Aucune retouche à annuler.';return;}redo.push(snapshot());const previous=undo.pop();items=previous.items;selected=previous.selected;invalidate();await show();}));
    const redoButton=button(edits,'Rétablir la retouche',()=>task(async()=>{if(!redo.length)return;undo.push(snapshot());const next=redo.pop();items=next.items;selected=next.selected;invalidate();await show();}));
    const originalButton=button(edits,'Photo originale',()=>task(async()=>{if(!items.length)return;const original=sources.get(items[selected]);if(original&&original!==items[selected]){remember();items[selected]=original;invalidate();await show();}}));
    const perspectiveButton=button(edits,'Régler la perspective',()=>{
      perspective=!perspective;perspectiveControls.hidden=!perspective;perspectiveButton.setAttribute('aria-pressed',String(perspective));
      if(perspective){const auto=proposeCorners();corners=auto||[{x:5,y:5},{x:95,y:5},{x:95,y:95},{x:5,y:95}];syncCorners();status.textContent=auto?'Bords détectés automatiquement : vérifiez les quatre coins, puis appliquez le redressement.':'Bords non détectés : placez les quatre coins sur le document, puis appliquez le redressement.';}
      perspectiveApply.disabled=!perspective;draw();
    });perspectiveButton.setAttribute('aria-pressed','false');
    // Coins proposés localement, en pourcentage de la photo ; null si la feuille n'est pas trouvée
    function proposeCorners(){
      if(!bitmap)return null;
      const c=document.createElement('canvas'),k=Math.min(1,320/Math.max(bitmap.width,bitmap.height));
      c.width=Math.max(2,Math.round(bitmap.width*k));c.height=Math.max(2,Math.round(bitmap.height*k));
      try{const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0,c.width,c.height);const pts=ScannerImage.detectCorners(ctx.getImageData(0,0,c.width,c.height));return pts&&pts.map(p=>({x:100*p.x/(c.width-1),y:100*p.y/(c.height-1)}));}
      finally{c.width=c.height=1;}
    }
    // après une photo : si une feuille est trouvée, les coins sont montrés ; rien n'est appliqué sans « Appliquer le redressement »
    function suggestPerspective(quiet){const auto=proposeCorners();if(!auto)return;corners=auto;perspective=true;perspectiveControls.hidden=false;perspectiveButton.setAttribute('aria-pressed','true');perspectiveApply.disabled=false;syncCorners();draw();if(!quiet||!autoBox.checked)status.textContent='Bords détectés : vérifiez les coins, puis Appliquer le redressement.';}
    const perspectiveApply=button(edits,'Appliquer le redressement',()=>task(async()=>{if(!perspective)throw new Error('Choisissez d’abord Régler la perspective.');await transform('perspective');}));
    button(edits,'Appliquer les réglages',()=>task(()=>transform('tone')));
    button(edits,'Recadrer la sélection',()=>task(()=>transform('crop')));
    button(edits,'Niveaux de gris',()=>task(()=>transform('gray')));
    button(edits,'Noir et blanc',()=>task(()=>transform('bw')));
    const beforeButton=button(edits,'Déplacer la page avant',()=>task(async()=>{if(selected>0){remember();[items[selected-1],items[selected]]=[items[selected],items[selected-1]];selected--;invalidate();await show();}}));
    const afterButton=button(edits,'Déplacer la page après',()=>task(async()=>{if(selected<items.length-1){remember();[items[selected+1],items[selected]]=[items[selected],items[selected+1]];selected++;invalidate();await show();}}));
    const debutButton=button(edits,'Nouveau document à partir de cette page',()=>task(async()=>{if(!selected){status.textContent='La première page commence toujours le premier document.';return;}const b=items[selected];if(debuts.has(b))debuts.delete(b);else debuts.add(b);invalidate();await show();status.textContent=lots().length+' document(s) dans ce lot.';}));debutButton.id='scanner-debut';
    const rectoVerso=button(edits,'Recto-verso : remettre dans l’ordre',()=>task(async()=>{
      if(items.length<2||items.length%2)throw new Error('Scannez d’abord tous les rectos, puis tous les versos (du dernier au premier) : il faut un nombre pair de pages.');
      remember();const n=items.length/2,rectos=items.slice(0,n),versos=items.slice(n).reverse();items=rectos.flatMap((r,i)=>[r,versos[i]]);selected=0;invalidate();await show();status.textContent='Pages remises dans l’ordre : recto 1, verso 1, recto 2…';}));rectoVerso.id='scanner-rectoverso';
    button(edits,'Supprimer la page',()=>task(async()=>{if(!items.length)return;remember();items.splice(selected,1);selected=Math.max(0,Math.min(selected,items.length-1));invalidate();await show();}));
    const output=node('div',null,{className:'scanner-toolbar'});
    const pdfSettings=node('div',null,{className:'scanner-pdf-settings'}),paper=node('select',null,{id:'scanner-paper'}),quality=node('select',null,{id:'scanner-quality'});
    paper.append(node('option','A4',{value:'a4'}),node('option','Lettre',{value:'letter'}));
    quality.append(node('option','Équilibré — détails conservés',{value:'balanced'}),node('option','Compact — fichier allégé, moins de détails',{value:'compact'}));
    for(const [text,input]of [['Format du PDF',paper],['Qualité du PDF',quality]]){const label=node('label',text+' ',{htmlFor:input.id});label.append(input);pdfSettings.append(label);input.onchange=()=>{invalidate();if(input===quality&&quality.value==='compact')status.textContent='Le mode Compact réduit les images à 1 600 pixels : vérifiez la lisibilité avant envoi.';};}
    async function imageForPdf(blob){
      if(quality.value!=='compact')return blob;
      const image=await createImageBitmap(blob),c=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(image.width,image.height));
      c.width=Math.max(1,Math.round(image.width*scale));c.height=Math.max(1,Math.round(image.height*scale));
      try{c.getContext('2d').drawImage(image,0,0,c.width,c.height);return await jpeg(c,.72);}finally{image.close();c.width=c.height=1;}
    }
    async function buildPdf(){
      if(!items.length)throw new Error('Ajoutez au moins une photo.');
      if(perspective)throw new Error('Appliquez le redressement ou quittez le réglage de perspective avant de créer le PDF.');
      if(+tones.brightness.value!==0||+tones.contrast.value!==100)await transform('tone');
      file=await pdfDe(items,nomPropre());status.textContent='PDF prêt. Ouvrez-le dans Plume pour annoter ou lancer l’OCR depuis Outils.';
    }
    const nomPropre=()=>(name.value.trim()||'Document numérisé').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/\.pdf$/i,'');
    async function pdfDe(pages,nom){
      checkCancelled();const doc=await PDFLib.PDFDocument.create();
      for(let i=0;i<pages.length;i++){
        checkCancelled();status.textContent='Création du PDF : page '+(i+1)+' / '+pages.length;
        const blob=await imageForPdf(pages[i]);checkCancelled();const img=await doc.embedJpg(await blob.arrayBuffer());
        const landscape=img.width>img.height,portrait=paper.value==='letter'?[612,792]:[595.28,841.89],size=landscape?[portrait[1],portrait[0]]:portrait;
        const p=doc.addPage(size),scale=Math.min((size[0]-24)/img.width,(size[1]-24)/img.height),w=img.width*scale,h=img.height*scale;
        p.drawImage(img,{x:(size[0]-w)/2,y:(size[1]-h)/2,width:w,height:h});
      }
      const bytes=await doc.save();checkCancelled();return new File([bytes],nom+'.pdf',{type:'application/pdf'});
    }
    /* V8-13 Lots : documents séparés (début marqué sur une page), recto-verso, un PDF par document */
    const debuts=new Set();
    const lots=()=>{const out=[];items.forEach((b,i)=>{if(!i||debuts.has(b))out.push([]);out[out.length-1].push(b);});return out;};
    // V8-01 « Rendre lisible » : chaque page redressée si ses bords sont trouvés, passée en noir et blanc net, puis PDF et reconnaissance du texte
    const readable=button(output,'✨ Rendre lisible (redresser, nettoyer, reconnaître le texte)',()=>task(async()=>{
      if(!items.length)throw new Error('Ajoutez d’abord une photo.');
      for(let i=0;i<items.length;i++){selected=i;await show();const auto=proposeCorners();if(auto){corners=auto;await transform('perspective');}await transform('clean');status.textContent='Page '+(i+1)+' sur '+items.length+' rendue lisible.';}
      perspective=false;perspectiveControls.hidden=true;await buildPdf();
    }).then(()=>{if(file&&!busy)return openOcr();}));readable.classList.add('primary');readable.id='scanner-readable';
    button(output,'Créer le PDF',()=>task(buildPdf));
    const parDoc=button(output,'Un PDF par document',()=>task(async()=>{
      const l=lots();if(l.length<2)throw new Error('Marquez d’abord le début de chaque document avec « Nouveau document à partir de cette page ».');
      if(perspective)throw new Error('Appliquez le redressement ou quittez le réglage de perspective avant de créer le PDF.');
      const base=nomPropre(),fichiers=[];for(let i=0;i<l.length;i++)fichiers.push(await pdfDe(l[i],base+' - '+(i+1)));
      const desk=window.plumeDesktop;
      if(desk&&desk.saveScan){const noms=[];for(const f of fichiers)noms.push(await desk.saveScan(f.name,new Uint8Array(await f.arrayBuffer())));session.effacer();showFolder.hidden=false;showFolder.onclick=()=>desk.showInFolder(noms[0]);status.textContent=fichiers.length+' PDF enregistrés dans Documents › Plume : '+fichiers.map(f=>f.name).join(', ')+'.';return;}
      const zip=new JSZip();for(const f of fichiers)zip.file(f.name,f);
      await downloadBlob(await zip.generateAsync({type:'blob'}),base+'.zip');session.effacer();
      status.textContent=fichiers.length+' PDF ('+fichiers.map(f=>f.name).join(', ')+') réunis dans '+base+'.zip.';}));parDoc.id='scanner-pardoc';
    const edit=button(output,'Modifier dans Plume',async()=>{if(!file)return;stopCamera();dlg.close();try{const opened=await App.openFile(file,null,null,{pdfMode:'edit'});if(opened===false){dlg.showModal();return;}release();}catch(e){dlg.showModal();throw e;}});
    const ocrEdit=button(output,'Modifier et reconnaître le texte',()=>openOcr());
    async function openOcr(){if(!file)return;stopCamera();dlg.close();try{const opened=await App.openFile(file,null,null,{pdfMode:'edit'});if(opened===false){dlg.showModal();return;}release();await PdfEd.commands.get('po.ocr').run();}catch(e){if(!closed)dlg.showModal();throw e;}}
    const download=button(output,'Télécharger le PDF',async()=>{if(!file)return;await downloadBlob(file,file.name);session.effacer();});
    const share=button(output,'Partager / Envoyer',async()=>{
      if(!file)return;
      if(!navigator.canShare?.({files:[file]})||!navigator.share){status.textContent='Le partage de fichiers n’est pas disponible ici. Téléchargez le PDF, puis joignez-le à votre message.';return;}
      try{await navigator.share({files:[file],title:file.name});status.textContent='Partage pris en charge par votre appareil. Plume ne confirme pas la réception du document.';}catch(e){if(e.name!=='AbortError')throw e;}
    });
    name.oninput=invalidate;
    button(output,'Fermer le scanner',close);
    dlg.oncancel=e=>{e.preventDefault();close();};
    const workspace=node('div',null,{className:'scanner-workspace'}),sheet=node('div',null,{className:'scanner-sheet'}),footer=node('div',null,{className:'scanner-footer'});
    sheet.append(canvas,cropControls,perspectiveControls,toneControls);workspace.append(pages,sheet,edits);footer.append(label,pdfSettings,output,status);
    // V8-14 consentement et reprise
    const keepBox = node('input', null, {type:'checkbox', id:'scanner-keep', checked: localStorage.getItem(GARDER) === '1'});
    const keepLabel = node('label', ' Garder les pages 24 h si le scanner se ferme par erreur', {htmlFor:'scanner-keep', className:'scanner-keep', title:'Les photos restent sur cet appareil, jamais envoyées. Elles sont effacées dès que le PDF est terminé, ou avec « Effacer ».'});
    keepLabel.prepend(keepBox); tools.append(keepLabel);
    keepBox.onchange = () => { try { localStorage.setItem(GARDER, keepBox.checked ? '1' : '0'); } catch { } if (keepBox.checked) garderPlusTard(); else session.effacer(); };
    const resume = node('div', null, {className:'scanner-resume', hidden:true}); resume.setAttribute('role','region'); resume.setAttribute('aria-label','Numérisation interrompue');
    session.lire().then(s => {
      if (!s || closed || items.length) return;
      const h = Math.max(1, Math.round((Date.now() - s.t) / 3600000));
      resume.textContent = `${s.pages.length} page(s) d’une numérisation interrompue (il y a moins de ${h} h) sont gardées sur cet appareil. `;
      const reprendre = node('button', 'Reprendre', {type:'button', className:'primary', id:'scanner-reprendre'}), effacer = node('button', 'Effacer', {type:'button', id:'scanner-effacer'});
      reprendre.onclick = () => task(async () => { items = s.pages.slice(); for (const b of items) sources.set(b, b); selected = 0; if (s.nom) name.value = s.nom; keepBox.checked = true; resume.hidden = true; invalidate(); await show(); status.textContent = items.length + ' page(s) reprises.'; });
      effacer.onclick = async () => { await session.effacer(); resume.hidden = true; status.textContent = 'Pages gardées effacées.'; };
      resume.append(reprendre, ' ', effacer); resume.hidden = false;
    });
    dlg.append(heading,help,resume,tools,gallery,cameraFile,video,workspace,footer);document.body.append(dlg);dlg.scannerRequestClose=close;dlg.scannerHasPages=()=>items.length>0;active=dlg;dlg.showModal();invalidate();lock(false);
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',stopCamera);
  }
  return {open, isOpen:()=>!!active, hasUnsaved:()=>!!active?.scannerHasPages(), requestClose:()=>!active||active.scannerRequestClose()};
})();
