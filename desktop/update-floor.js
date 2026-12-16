'use strict';
const fs = require('node:fs');
const { atomicSave } = require('./atomic-save');
const valid = v => typeof v === 'string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v);
function compare(a,b) {
  const x=a.split('.').map(Number), y=b.split('.').map(Number);
  for(let i=0;i<3;i++) if(x[i]!==y[i]) return x[i]-y[i];
  return 0;
}
function readFloor(file, baseline) {
  if(!valid(baseline)) throw Error('Version de référence invalide');
  let value;
  try { value=JSON.parse(fs.readFileSync(file,'utf8')).version; }
  catch(e) { if(e.code==='ENOENT') return baseline; throw e; }
  if(!valid(value)) throw Error('Historique invalide');
  return compare(value,baseline)>0 ? value : baseline;
}
function recordFloor(file, version, baseline) {
  if(!valid(version)) throw Error('Version invalide');
  const floor=readFloor(file,baseline);
  if(compare(version,floor)<0) throw Error('Rétrogradation refusée');
  atomicSave(file,Buffer.from(JSON.stringify({version})));
}
module.exports={readFloor,recordFloor,compare};
