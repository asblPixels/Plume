'use strict';
const assert=require('node:assert/strict');
const {geometry,rectify,adjust}=require('../js/scanner-image');
(async()=>{
 const tone={width:1,height:1,data:new Uint8ClampedArray([100,150,200,7])};adjust(tone,20,100);assert.deepEqual([...tone.data],[120,180,240,7]);assert.throws(()=>adjust(tone,Infinity,100));
 const quad=[{x:10,y:15},{x:90,y:5},{x:80,y:85},{x:20,y:90}],m=geometry(quad,101,101);
 for(const [i,u,v] of [[0,0,0],[1,1,0],[2,1,1],[3,0,1]]){const p=m.map(u,v);assert.ok(Math.abs(p.x-quad[i].x)<1e-8);assert.ok(Math.abs(p.y-quad[i].y)<1e-8);}
 assert.throws(()=>geometry([quad[0],quad[2],quad[1],quad[3]],101,101));
 assert.throws(()=>geometry([{x:-1,y:0},...quad.slice(1)],101,101));
 const data=new Uint8ClampedArray(101*101*4);
 for(let y=0;y<101;y++)for(let x=0;x<101;x++){const i=(y*101+x)*4;data[i]=x;data[i+1]=y;data[i+2]=77;data[i+3]=255;}
 const out=await rectify({width:101,height:101,data},quad);
 const corners=[0,(out.width-1)*4,(out.height*out.width-1)*4,(out.height-1)*out.width*4];
 corners.forEach((at,i)=>{assert.ok(Math.abs(out.data[at]-quad[i].x)<=1);assert.ok(Math.abs(out.data[at+1]-quad[i].y)<=1);assert.equal(out.data[at+2],77);assert.equal(out.data[at+3],255);});
 let cancelled=false;
 await assert.rejects(rectify({width:101,height:101,data},quad,{cancelled:()=>cancelled,progress:()=>{cancelled=true;}}),{name:'AbortError'});
 assert.equal(data[2],77,'La source doit rester inchangée.');
 console.log('OK : perspective projective, échantillonnage, coins invalides, annulation et conservation de la source.');
})().catch(e=>{console.error(e);process.exit(1);});
