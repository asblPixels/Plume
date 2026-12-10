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
  const api={geometry,rectify,adjust};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ScannerImage=api;
})(typeof window!=='undefined'?window:globalThis);
