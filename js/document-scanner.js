/* Scanner documentaire local — préparation de Plume V5. Aucun téléversement. */
'use strict';
window.DocumentScanner = (() => {
  const MAX_PAGES = 25, MAX_BYTES = 20 * 1024 * 1024, MAX_EDGE = 2200;
  let active = null;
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
  const jpeg = canvas => new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Conversion de la photo impossible.')), 'image/jpeg', .88));
  async function normalize(file) {
    const {w,h} = await dimensions(file);
    // Garder le ratio après application de l’orientation EXIF du téléphone.
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_EDGE / Math.max(image.width,image.height));
    const c = document.createElement('canvas'); c.width = Math.max(1,Math.round(image.width*scale)); c.height = Math.max(1,Math.round(image.height*scale));
    try { c.getContext('2d').drawImage(image, 0, 0, c.width, c.height); return await jpeg(c); }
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
    const gallery = node('input', null, {type:'file', accept:'image/jpeg,image/png', multiple:true, hidden:true});
    const cameraFile = node('input', null, {type:'file', accept:'image/jpeg,image/png', hidden:true}); cameraFile.setAttribute('capture', 'environment');
    const name = node('input', null, {value:'Document numérisé', maxLength:100, id:'scanner-name'});
    const label = node('label', 'Nom du PDF ', {htmlFor:'scanner-name'}); label.append(name);
    let items = [], selected = 0, bitmap = null, stream = null, cameraPending = false, closed = false, busy = false, file = null, selection = null, dragging = null, generation = 0;
    const buttons = [];
    function button(container, text, fn) { const b = node('button', text, {type:'button'}); b.onclick = () => Promise.resolve().then(fn).catch(e => {status.textContent = e.message || String(e);}); container.append(b); buttons.push(b); return b; }
    function stopCamera() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; video.hidden = true; capture.hidden = true; }
    function invalidate() { file = null; share.disabled = download.disabled = edit.disabled = true; }
    function lock(value) { busy = value; buttons.forEach(b => b.disabled = value); name.disabled = value; if (!value) { share.disabled = download.disabled = edit.disabled = !file; } }
    async function task(fn) { if (busy || closed) return; lock(true); try { await fn(); } finally { if (!closed) lock(false); } }
    function release() { closed = true; generation++; stopCamera(); bitmap?.close(); bitmap = null; items = []; file = null; dlg.remove(); active = null; document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', stopCamera); }
    function visibility() { if (document.hidden) stopCamera(); }
    function close() { if (busy) { status.textContent = 'Traitement en cours, veuillez patienter avant de fermer.'; return; } if (items.length && !confirm('Fermer le scanner ? Les pages non enregistrées seront perdues.')) return; dlg.close(); release(); }
    button(tools, 'Importer des photos', () => gallery.click());
    button(tools, 'Photo au smartphone', () => cameraFile.click());
    button(tools, 'Activer la caméra / webcam', async () => {
      if (stream) { stopCamera(); return; }
      if (cameraPending) return;
      if (!navigator.mediaDevices?.getUserMedia) { status.textContent = 'Caméra indisponible ici. Utilisez Photo au smartphone ou importez vos images.'; return; }
      cameraPending = true;
      try {
        const incoming = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}, width:{ideal:1920},height:{ideal:1080}}, audio:false});
        if (closed || document.hidden) { incoming.getTracks().forEach(t => t.stop()); return; }
        stream = incoming; video.srcObject = stream; video.hidden = false; await video.play(); capture.hidden = false;
        status.textContent = 'Cadrez le document à plat, sous une lumière uniforme, puis prenez la photo.';
      } catch { stopCamera(); status.textContent = 'Caméra refusée ou indisponible. Autorisez-la dans le navigateur ou importez une photo.'; }
      finally { cameraPending = false; }
    });
    const capture = button(tools, 'Prendre la photo', () => task(async () => {
      if (!stream || !video.videoWidth) throw new Error('Attendez que la caméra soit prête.');
      if (items.length >= MAX_PAGES) throw new Error('Limite de 25 pages atteinte.');
      const c = document.createElement('canvas'), scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth,video.videoHeight));
      c.width = Math.round(video.videoWidth * scale); c.height = Math.round(video.videoHeight * scale);
      try { c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); items.push(await jpeg(c)); selected = items.length - 1; invalidate(); await show(); }
      finally { c.width = c.height = 1; }
    })); capture.hidden = true;
    async function importFiles(input) {
      const files = [...input.files]; input.value = '';
      await task(async () => {
        const errors = [];
        for (const f of files) {
          if (items.length >= MAX_PAGES) { errors.push('Limite de 25 pages atteinte.'); break; }
          try { const image = await normalize(f); if (closed) return; items.push(image); selected = items.length-1; invalidate(); }
          catch (e) { errors.push(f.name + ' : ' + e.message); }
        }
        await show(); status.textContent = errors.length ? errors.join(' — ') : items.length + ' page(s) importée(s). Sélectionnez une zone pour recadrer.';
      });
    }
    gallery.onchange = () => importFiles(gallery).catch(e => {status.textContent=e.message;}); cameraFile.onchange = () => importFiles(cameraFile).catch(e => {status.textContent=e.message;});
    function draw() {
      const ctx = canvas.getContext('2d'); ctx.clearRect(0,0,canvas.width,canvas.height);
      if (bitmap) ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      if (selection) { ctx.strokeStyle = '#00856a'; ctx.lineWidth = 3; ctx.setLineDash([6,3]); ctx.strokeRect(selection.x,selection.y,selection.w,selection.h); ctx.setLineDash([]); }
    }
    async function show() {
      const token = ++generation; bitmap?.close(); bitmap = null; selection = null;
      pages.replaceChildren();
      items.forEach((_,i) => {const b = node('button','Page '+(i+1),{type:'button'}); b.setAttribute('aria-pressed',String(i===selected)); b.onclick=()=>task(async()=>{selected=i; await show();}); pages.append(b);});
      if (!items.length) { canvas.width=700; canvas.height=250; draw(); return; }
      const image = await createImageBitmap(items[selected]);
      if (closed || token!==generation) { image.close(); return; }
      bitmap=image; const scale=Math.min(1,1000/Math.max(image.width,image.height)); canvas.width=Math.round(image.width*scale); canvas.height=Math.round(image.height*scale); draw();
    }
    function point(e) {const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))};}
    canvas.onpointerdown=e=>{if(!bitmap||busy)return; dragging=point(e);canvas.setPointerCapture(e.pointerId);};
    canvas.onpointermove=e=>{if(!dragging)return;const p=point(e);selection={x:Math.min(p.x,dragging.x),y:Math.min(p.y,dragging.y),w:Math.abs(p.x-dragging.x),h:Math.abs(p.y-dragging.y)};draw();};
    canvas.onpointerup=canvas.onpointercancel=()=>{dragging=null;};
    async function transform(kind) {
      if (!bitmap) throw new Error('Ajoutez une photo avant de modifier une page.');
      if (kind==='crop' && (!selection || selection.w<12 || selection.h<12)) throw new Error('Faites glisser sur l’image pour sélectionner une zone assez grande.');
      const c=document.createElement('canvas'), ctx=c.getContext('2d');
      try {
        if(kind==='rotate'){c.width=bitmap.height;c.height=bitmap.width;ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(bitmap,0,0);}
        else if(kind==='crop'){const s=bitmap.width/canvas.width; c.width=Math.round(selection.w*s);c.height=Math.round(selection.h*s);ctx.drawImage(bitmap,selection.x*s,selection.y*s,selection.w*s,selection.h*s,0,0,c.width,c.height);}
        else {c.width=bitmap.width;c.height=bitmap.height;ctx.drawImage(bitmap,0,0);const data=ctx.getImageData(0,0,c.width,c.height);for(let i=0;i<data.data.length;i+=4){let v=Math.round(.299*data.data[i]+.587*data.data[i+1]+.114*data.data[i+2]);if(kind==='bw')v=v>160?255:0;data.data[i]=data.data[i+1]=data.data[i+2]=v;}ctx.putImageData(data,0,0);}
        items[selected]=await jpeg(c); invalidate(); await show();
      } finally {c.width=c.height=1;}
    }
    button(edits,'Tourner de 90°',()=>task(()=>transform('rotate')));
    button(edits,'Recadrer la sélection',()=>task(()=>transform('crop')));
    button(edits,'Niveaux de gris',()=>task(()=>transform('gray')));
    button(edits,'Noir et blanc',()=>task(()=>transform('bw')));
    button(edits,'Page précédente dans le PDF',()=>task(async()=>{if(selected>0){[items[selected-1],items[selected]]=[items[selected],items[selected-1]];selected--;invalidate();await show();}}));
    button(edits,'Page suivante dans le PDF',()=>task(async()=>{if(selected<items.length-1){[items[selected+1],items[selected]]=[items[selected],items[selected+1]];selected++;invalidate();await show();}}));
    button(edits,'Supprimer la page',()=>task(async()=>{if(!items.length)return;items.splice(selected,1);selected=Math.max(0,Math.min(selected,items.length-1));invalidate();await show();}));
    const output=node('div',null,{className:'scanner-toolbar'});
    button(output,'Créer le PDF',()=>task(async()=>{
      if(!items.length)throw new Error('Ajoutez au moins une photo.');
      const doc=await PDFLib.PDFDocument.create();
      for(let i=0;i<items.length;i++){status.textContent='Création du PDF : page '+(i+1)+' / '+items.length;const img=await doc.embedJpg(await items[i].arrayBuffer());const landscape=img.width>img.height;const size=landscape?[841.89,595.28]:[595.28,841.89];const p=doc.addPage(size);const scale=Math.min((size[0]-24)/img.width,(size[1]-24)/img.height);const w=img.width*scale,h=img.height*scale;p.drawImage(img,{x:(size[0]-w)/2,y:(size[1]-h)/2,width:w,height:h});}
      const clean=(name.value.trim()||'Document numérisé').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/\.pdf$/i,'');
      file=new File([await doc.save()],clean+'.pdf',{type:'application/pdf'});status.textContent='PDF prêt. Ouvrez-le dans Plume pour annoter ou lancer l’OCR depuis Outils.';
    }));
    const edit=button(output,'Modifier dans Plume',async()=>{if(!file)return;stopCamera();dlg.close();try{const opened=await App.openFile(file,null,null,{pdfMode:'edit'});if(opened===false){dlg.showModal();return;}release();}catch(e){dlg.showModal();throw e;}});
    const download=button(output,'Télécharger le PDF',()=>{if(file)downloadBlob(file,file.name);});
    const share=button(output,'Partager / Envoyer',async()=>{
      if(!file)return;
      if(!navigator.canShare?.({files:[file]})||!navigator.share){status.textContent='Le partage de fichiers n’est pas disponible ici. Téléchargez le PDF, puis joignez-le à votre message.';return;}
      try{await navigator.share({files:[file],title:file.name});status.textContent='Partage pris en charge par votre appareil. Plume ne confirme pas la réception du document.';}catch(e){if(e.name!=='AbortError')throw e;}
    });
    name.oninput=invalidate;
    button(output,'Fermer le scanner',close);
    dlg.oncancel=e=>{e.preventDefault();close();};
    dlg.append(heading,help,tools,gallery,cameraFile,video,pages,canvas,edits,label,output,status);document.body.append(dlg);active=dlg;dlg.showModal();invalidate();
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',stopCamera);
  }
  return {open};
})();
