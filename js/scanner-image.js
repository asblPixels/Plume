/* Géométrie du scanner : fonctions locales, sans dépendance ni accès réseau. */
(function (root) {
  'use strict';
  function validate(points, width, height) {
    if (!Array.isArray(points) || points.length !== 4 || !Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2 || width * height > 16000000) throw new Error('Dimensions de redressement invalides.');
    if (points.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.y < 0 || p.x > width - 1 || p.y > height - 1)) throw new Error('Les quatre coins doivent rester dans la photo.');
    let area = 0;
    for (let i=0;i<4;i++) {
      const a=points[i],b=points[(i+1)%4],c=points[(i+2)%4];
      if ((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<=.01) throw new Error('Placez les coins dans l’ordre : haut gauche, haut droit, bas droit, bas gauche, sans croisement.');
      if (Math.hypot(b.x-a.x,b.y-a.y)<8) throw new Error('Les coins sont trop rapprochés.');
      area+=a.x*b.y-b.x*a.y;
    }
    if (area/2 < width*height*.005) throw new Error('La zone à redresser est trop petite.');
  }
  function geometry(points, width, height) {
    validate(points,width,height);
    const [p0,p1,p2,p3]=points;
    const dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x;
    const dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y;
    let g=0,h=0;
    if (Math.abs(dx3)+Math.abs(dy3)>.000001) {
      const den=dx1*dy2-dx2*dy1;
      if (Math.abs(den)<.000001) throw new Error('Perspective trop aplatie pour être corrigée.');
      g=(dx3*dy2-dx2*dy3)/den;h=(dx1*dy3-dx3*dy1)/den;
    }
    const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+h*p3.x,c=p0.x;
    const d=p1.y-p0.y+g*p1.y,e=p3.y-p0.y+h*p3.y,f=p0.y;
    const w=Math.max(Math.hypot(p1.x-p0.x,p1.y-p0.y),Math.hypot(p2.x-p3.x,p2.y-p3.y));
    const ht=Math.max(Math.hypot(p3.x-p0.x,p3.y-p0.y),Math.hypot(p2.x-p1.x,p2.y-p1.y));
    const scale=Math.min(1,2200/Math.max(w,ht));
    return {width:Math.max(2,Math.round(w*scale)),height:Math.max(2,Math.round(ht*scale)),map(u,v){const q=g*u+h*v+1;return {x:(a*u+b*v+c)/q,y:(d*u+e*v+f)/q};}};
  }
  async function rectify(image, points, options={}) {
    const model=geometry(points,image.width,image.height);
    if (!image.data || image.data.length !== image.width*image.height*4) throw new Error('Image de redressement incomplète.');
    const output=new Uint8ClampedArray(model.width*model.height*4);
    const check=()=>{if(options.cancelled?.()) {const e=new Error('Traitement annulé : la photo est conservée.');e.name='AbortError';throw e;}};
    check();
    for(let y=0;y<model.height;y++) {
      if(y%32===0){check();options.progress?.(y/model.height);await new Promise(resolve=>setTimeout(resolve,0));}
      for(let x=0;x<model.width;x++) {
        const p=model.map(x/(model.width-1),y/(model.height-1));
        const sx=Math.max(0,Math.min(image.width-1,p.x)),sy=Math.max(0,Math.min(image.height-1,p.y));
        const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(image.width-1,x0+1),y1=Math.min(image.height-1,y0+1),fx=sx-x0,fy=sy-y0;
        const i00=(y0*image.width+x0)*4,i10=(y0*image.width+x1)*4,i01=(y1*image.width+x0)*4,i11=(y1*image.width+x1)*4,at=(y*model.width+x)*4;
        for(let k=0;k<4;k++) output[at+k]=(image.data[i00+k]*(1-fx)+image.data[i10+k]*fx)*(1-fy)+(image.data[i01+k]*(1-fx)+image.data[i11+k]*fx)*fy;
      }
    }
    check();options.progress?.(1);return {width:model.width,height:model.height,data:output};
  }
  // Traitement sRGB explicite : fonctionne aussi sans CanvasRenderingContext2D.filter.
  function adjust(image, brightness, contrast) {
    if (!Number.isFinite(brightness)||brightness< -50||brightness>50||!Number.isFinite(contrast)||contrast<50||contrast>180||!image.data||image.data.length!==image.width*image.height*4) throw new Error('Réglages de luminosité ou contraste invalides.');
    const gain=1+brightness/100,factor=contrast/100;
    for(let i=0;i<image.data.length;i+=4)for(let k=0;k<3;k++)image.data[i+k]=(image.data[i+k]*gain-127.5)*factor+127.5;
    return image;
  }
  // Luminance sur une grille réduite (≤ max points par côté) : rapide, suffisant pour l'analyse
  function grayGrid(image, max=160) {
    const step=Math.max(1,Math.ceil(Math.max(image.width,image.height)/max)),w=Math.floor(image.width/step),h=Math.floor(image.height/step),g=new Float32Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((y*step)*image.width+x*step)*4;g[y*w+x]=.299*image.data[i]+.587*image.data[i+1]+.114*image.data[i+2];}
    return {w,h,step,g};
  }
  function otsu(g) {
    const hist=new Float64Array(256);for(const v of g)hist[Math.min(255,v|0)]++;
    let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
    let wB=0,sB=0,best=0,t=128;
    for(let i=0;i<256;i++){wB+=hist[i];if(!wB)continue;const wF=g.length-wB;if(!wF)break;sB+=i*hist[i];const d=sB/wB-(sum-sB)/wF,v=wB*wF*d*d;if(v>best){best=v;t=i;}}
    return t;
  }
  /* Proposition des quatre coins d'une feuille claire sur un fond plus sombre (null si incertain).
     shortcut: seuil global + plus grande zone claire ; un fond clair ou très encombré n'est pas détecté,
     l'utilisateur place alors les coins lui-même (correction manuelle toujours disponible). */
  function detectCorners(image) {
    const {w,h,step,g}=grayGrid(image),t=otsu(g),seen=new Uint8Array(w*h);
    let lo=0,hi=0;for(const v of g)v>t?hi+=v:lo+=v;
    let best=null;
    for(let s=0;s<w*h;s++){
      if(seen[s]||g[s]<=t)continue;
      const comp=[s];seen[s]=1;
      for(let k=0;k<comp.length;k++){const i=comp[k],x=i%w,y=(i/w)|0;for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(!seen[j]&&g[j]>t){seen[j]=1;comp.push(j);}}}
      if(!best||comp.length>best.length)best=comp;
    }
    if(!best||best.length<w*h*.12||best.length>w*h*.97)return null;
    let tl,tr,br,bl,a=Infinity,b=-Infinity,c=-Infinity,d=Infinity;
    for(const i of best){const x=i%w,y=(i/w)|0;if(x+y<a){a=x+y;tl={x,y};}if(x-y>b){b=x-y;tr={x,y};}if(x+y>c){c=x+y;br={x,y};}if(x-y<d){d=x-y;bl={x,y};}}
    const pts=[tl,tr,br,bl].map(p=>({x:Math.min(image.width-1,p.x*step),y:Math.min(image.height-1,p.y*step)}));
    try{validate(pts,image.width,image.height);}catch{return null;}
    return pts;
  }
  // Netteté : énergie moyenne du laplacien (plus haut = plus net) ; mouvement : écart moyen entre deux grilles
  function sharpness(grid) {
    const {w,h,g}=grid;let e=0,n=0;
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,l=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w];e+=l*l;n++;}
    return n?e/n:0;
  }
  function motion(a,b) { if(!a||!b||a.g.length!==b.g.length)return Infinity;let s=0;for(let i=0;i<a.g.length;i++)s+=Math.abs(a.g[i]-b.g[i]);return s/a.g.length; }
  /* V8-01 Noir et blanc net : seuil adaptatif (moyenne locale, image intégrale) ; ombres et éclairage inégal
     ne noircissent plus la page. data : RGBA (modifié en place). */
  function clean(data,w,h) {
    if(!data||data.length!==w*h*4) throw new Error('Image invalide.');
    const g=new Float64Array(w*h),I=new Float64Array((w+1)*(h+1)),r=Math.max(8,Math.round(Math.max(w,h)/32));
    for(let i=0;i<w*h;i++)g[i]=.299*data[4*i]+.587*data[4*i+1]+.114*data[4*i+2];
    for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=g[y*w+x];I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+row;}}
    for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
      for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),n=(x1-x0)*(y1-y0);
        const m=(I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0])/n,i=y*w+x;
        const v=g[i]<m*.85&&g[i]<215?0:255;data[4*i]=data[4*i+1]=data[4*i+2]=v;data[4*i+3]=255;}}
    return data;
  }
  const api={geometry,rectify,adjust,grayGrid,detectCorners,sharpness,motion,clean};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ScannerImage=api;
})(typeof window!=='undefined'?window:globalThis);
