/* Images de l’éditeur (Ed) : insertion, sélection et poignée de redimensionnement. Méthodes ajoutées à Ed par editor.js. */
'use strict';
const EdImages = {
  async insertImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    // V8-25 : image démesurée refusée, très grande image réduite (mémoire et taille du fichier)
    if (window.Ressources) {
      let r;
      try { r = await Ressources.preparerImage(file); }
      catch (e) { if (e.userMessage) { dialog({ title: 'Image trop grande', body: `<p style="line-height:1.55">${e.userMessage}</p>`, buttons: [{ label: 'OK', primary: true }] }); return; } throw e; }
      if (r.reduite) { toast(Ressources.messageReduite(r), 6000); file = new File([r.blob], file.name, { type: r.blob.type }); }
    }
    const url = this.registerImage(file);
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { });
    const max = this.contentWidth();
    const w = Math.min(img.naturalWidth || 300, max);
    const h = Math.round(w * (img.naturalHeight || 200) / (img.naturalWidth || 300));
    this.insertHTML(`<img src="${url}" alt="${htmlEsc(file.name.replace(/\.[^.]+$/, ''))}" style="width:${w}px;height:${h}px">`);
  },
  initImageHandle() {
    const hd = $('#imgHandle');
    let img = null, start = null;
    this.selectImage = (i) => {
      $$('img.sel-img', this.editor).forEach(x => x.classList.remove('sel-img'));
      img = i;
      if (!i) { hd.style.display = 'none'; return; }
      i.classList.add('sel-img');
      this.placeHandle();
    };
    this.placeHandle = () => {
      if (!img || !img.isConnected) { hd.style.display = 'none'; return; }
      const r = img.getBoundingClientRect(), s = this.sheet.getBoundingClientRect();
      Object.assign(hd.style, { display: 'block', left: ((r.right - s.left) / this.zoom - 6) + 'px', top: ((r.bottom - s.top) / this.zoom - 6) + 'px' });
    };
    hd.addEventListener('pointerdown', e => {
      if (!img) return;
      e.preventDefault(); hd.setPointerCapture(e.pointerId);
      start = { x: e.clientX, w: img.offsetWidth, ratio: img.offsetHeight / img.offsetWidth };
    });
    hd.addEventListener('pointermove', e => {
      if (!start) return;
      const w = Math.max(16, Math.min(this.contentWidth(), start.w + (e.clientX - start.x) / (this.zoom * uiZoom())));
      img.style.width = Math.round(w) + 'px';
      img.style.height = Math.round(w * start.ratio) + 'px';
      this.placeHandle();
    });
    hd.addEventListener('pointerup', () => { if (start) { start = null; this.changed(false); } });
    this.editor.addEventListener('keydown', () => this.selectImage(null));
  },
};
