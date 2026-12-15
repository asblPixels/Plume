/* Signatures PDF locales RSA/SHA-256, CMS détaché. node-forge : BSD-3-Clause.
   Ni validation de confiance publique, ni horodatage qualifié, ni exécution de code du PDF. */
(function (root) {
  'use strict';
  const LIMIT=32*1024*1024, CONTAINER=32768;
  const latin=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return s;};
  const bytes=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
  function need(){if(!root.forge||!root.PDFLib)throw new Error('Moteur de signature locale indisponible.');return root.forge;}
  function bounded(data){const b=data instanceof Uint8Array?data:new Uint8Array(data);if(b.length<8||b.length>LIMIT||latin(b.subarray(0,5))!=='%PDF-')throw new Error('PDF invalide ou supérieur à 32 Mo.');return b;}
  function identity(cert){return {name:cert.subject.getField('CN')?.value||'Certificat sans nom usuel',organization:cert.subject.getField('O')?.value||'',issuer:cert.issuer.getField('CN')?.value||'',serial:cert.serialNumber,notBefore:cert.validity.notBefore.toISOString(),notAfter:cert.validity.notAfter.toISOString()};}
  function keyMatch(forge,key,cert){return !!(key?.n&&cert?.publicKey?.n&&key.n.compareTo(cert.publicKey.n)===0&&key.e.compareTo(cert.publicKey.e)===0);}
  function loadIdentity(pkcs12,password){
    const f=need(),data=pkcs12 instanceof Uint8Array?pkcs12:new Uint8Array(pkcs12);
    if(!data.length||data.length>4*1024*1024)throw new Error('Le certificat PKCS#12 doit faire moins de 4 Mo.');
    let p12;
    try{p12=f.pkcs12.pkcs12FromAsn1(f.asn1.fromDer(latin(data)),false,String(password||''));}catch{throw new Error('Certificat ou mot de passe PKCS#12 incorrect.');}
    const keys=[...(p12.getBags({bagType:f.pki.oids.pkcs8ShroudedKeyBag})[f.pki.oids.pkcs8ShroudedKeyBag]||[]),...(p12.getBags({bagType:f.pki.oids.keyBag})[f.pki.oids.keyBag]||[])].map(b=>b.key).filter(Boolean);
    const certs=(p12.getBags({bagType:f.pki.oids.certBag})[f.pki.oids.certBag]||[]).map(b=>b.cert).filter(Boolean);
    for(const key of keys)for(const cert of certs)if(keyMatch(f,key,cert)){
      if(key.n.bitLength()<2048||key.n.bitLength()>8192)throw new Error('Une clé RSA de 2 048 à 8 192 bits est nécessaire.');
      const usage=cert.getExtension('keyUsage');if(usage&&!usage.digitalSignature&&!usage.nonRepudiation)throw new Error('Ce certificat n’autorise pas une signature numérique.');
      const now=new Date();if(now<cert.validity.notBefore||now>cert.validity.notAfter)throw new Error('Ce certificat n’est pas actuellement dans sa période de validité.');
      return {key,cert,chain:certs,identity:identity(cert)};
    }
    throw new Error('Aucune clé privée RSA correspondant au certificat n’a été trouvée.');
  }
  async function sign(data,pkcs12,password,options={}){
    const f=need(),source=bounded(data),signer=loadIdentity(pkcs12,password),L=root.PDFLib;
    try{
      const doc=await L.PDFDocument.load(source,{updateMetadata:false});
      if(!doc.getPageCount())throw new Error('Le document ne contient aucune page.');
      for(const [,object] of doc.context.enumerateIndirectObjects())if(object instanceof L.PDFDict&&(object.has(L.PDFName.of('ByteRange'))||object.get(L.PDFName.of('Type'))===L.PDFName.of('Sig')))throw new Error('Ce document est déjà signé ; la signature incrémentale n’est pas prise en charge.');
      if(doc.getForm().getFields().some(x=>x instanceof L.PDFSignature&&x.acroField.dict.get(L.PDFName.of('V'))))throw new Error('Ce document est déjà signé. La conservation des signatures existantes nécessite une signature incrémentale, non prise en charge ici.');
      const n=L.PDFName.of,ctx=doc.context,date=new Date(),dateStr='D:'+date.toISOString().replace(/[-:TZ.]/g,'').slice(0,14)+'Z';
      const sig=ctx.register(ctx.obj({Type:'Sig',Filter:'Adobe.PPKLite',SubFilter:'adbe.pkcs7.detached',ByteRange:[1111111111,2222222222,3333333333,4444444444],Contents:L.PDFHexString.of('0'.repeat(CONTAINER*2)),M:L.PDFString.of(dateStr),Name:L.PDFHexString.fromText(signer.identity.name),Reason:L.PDFHexString.fromText(String(options.reason||'Document signé dans Plume').slice(0,200))}));
      const form=doc.getForm(),name='PlumeSignature'+Date.now(),field=ctx.register(ctx.obj({Type:'Annot',Subtype:'Widget',FT:'Sig',T:L.PDFHexString.fromText(name),Rect:[0,0,0,0],F:4,V:sig,P:doc.getPage(0).ref}));
      form.acroForm.addField(field);form.acroForm.dict.set(n('SigFlags'),L.PDFNumber.of(3));doc.getPage(0).node.addAnnot(field);
      const output=await doc.save({useObjectStreams:false,updateFieldAppearances:false}),text=latin(output);
      const markers=[...text.matchAll(/\/ByteRange\s*\[\s*1111111111\s+2222222222\s+3333333333\s+4444444444\s*\]/g)];
      const placeholders=[...text.matchAll(new RegExp('/Contents\\s*(<0{'+CONTAINER*2+'}>)','g'))];
      if(markers.length!==1||placeholders.length!==1)throw new Error('Emplacement de signature ambigu : le fichier n’a pas été signé.');
      const token=placeholders[0],start=token.index+token[0].indexOf('<'),end=start+token[1].length;
      const replacement=`/ByteRange [0 ${start} ${end} ${output.length-end}]`;
      if(replacement.length>markers[0][0].length)throw new Error('Le document est trop grand pour le conteneur de signature.');
      output.set(bytes(replacement.padEnd(markers[0][0].length,' ')),markers[0].index);
      const message=latin(output.subarray(0,start))+latin(output.subarray(end));
      const p7=f.pkcs7.createSignedData();p7.content=f.util.createBuffer(message);signer.chain.forEach(c=>p7.addCertificate(c));
      p7.addSigner({key:signer.key,certificate:signer.cert,digestAlgorithm:f.pki.oids.sha256,authenticatedAttributes:[{type:f.pki.oids.contentType,value:f.pki.oids.data},{type:f.pki.oids.messageDigest},{type:f.pki.oids.signingTime,value:date}]});
      p7.sign({detached:true});const signature=f.asn1.toDer(p7.toAsn1()).getBytes();
      if(signature.length>CONTAINER)throw new Error('La chaîne de certificats dépasse le conteneur disponible.');
      output.set(bytes(f.util.bytesToHex(signature).padEnd(CONTAINER*2,'0')),start+1);
      return {bytes:output,identity:signer.identity,algorithm:'RSA/SHA-256',qualified:false,trust:'unknown',warning:'L’identité et la confiance de la chaîne ne sont pas attestées par Plume. Toute modification du PDF invalide cette signature.'};
    }finally{signer.key=null;signer.cert=null;signer.chain=[];}
  }
  function verify(data){
    const f=need(),source=bounded(data),text=latin(source),ranges=[],results=[];
    for(const range of text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)){if(ranges.length>=100)throw new Error('Trop de signatures : contrôle limité à 100 signatures.');ranges.push(range);}
    for(const match of ranges){
      const report={integrity:'unverified',trust:'unknown',qualified:false,modifiedAfter:false};
      try{
        const r=match.slice(1).map(Number);
        if(r.some(x=>!Number.isSafeInteger(x)||x<0)||r[0]!==0||r[1]>=r[2]||r[2]+r[3]>source.length)throw new Error('Plages de signature invalides.');
        report.modifiedAfter=r[2]+r[3]!==source.length;
        if(r[2]-r[1]>256*1024)throw new Error('Conteneur de signature trop volumineux pour ce contrôle.');
        const excluded=latin(source.subarray(r[1],r[2]));if(!/^<[\da-fA-F\s]+>$/.test(excluded))throw new Error('La signature ne couvre pas exactement le contenu du document.');
        const der=f.util.hexToBytes(excluded.slice(1,-1).replace(/\s/g,'')),asn=f.asn1.fromDer(der,{parseAllBytes:false}),p7=f.pkcs7.messageFromAsn1(asn);
        const sd=asn.value[1].value[0],signers=sd.value[sd.value.length-1];if(signers.value.length!==1)throw new Error('Conteneur à plusieurs signataires non pris en charge.');
        const si=signers.value[0].value,attrs=si[3];
        if(f.asn1.derToOid(si[2].value[0].value)!==f.pki.oids.sha256||attrs.tagClass!==f.asn1.Class.CONTEXT_SPECIFIC||attrs.type!==0)throw new Error('Seules les signatures CMS RSA/SHA-256 à attributs signés sont vérifiées ici.');
        const serial=f.util.bytesToHex(si[1].value[1].value).replace(/^00/,'').toLowerCase(),cert=p7.certificates.find(c=>c.serialNumber.replace(/^00/,'').toLowerCase()===serial);
        if(!cert?.publicKey?.n)throw new Error('Certificat RSA signataire introuvable.');
        const content=latin(source.subarray(0,r[1]))+latin(source.subarray(r[2],r[2]+r[3])),digest=f.md.sha256.create().update(content).digest().getBytes();
        const md=attrs.value.find(a=>f.asn1.derToOid(a.value[0].value)===f.pki.oids.messageDigest)?.value[1].value[0].value;
        if(md!==digest){report.integrity='invalid';report.reason='Le contenu signé a été modifié.';results.push(report);continue;}
        const signedSet=f.asn1.create(f.asn1.Class.UNIVERSAL,f.asn1.Type.SET,true,attrs.value),signedDigest=f.md.sha256.create().update(f.asn1.toDer(signedSet).getBytes()).digest().getBytes();
        report.integrity=cert.publicKey.verify(signedDigest,si[5].value)?'valid':'invalid';report.identity=identity(cert);
        const now=new Date();report.currentValidity=now>=cert.validity.notBefore&&now<=cert.validity.notAfter;
        report.reason=report.integrity==='valid'?'Intégrité cryptographique vérifiée ; confiance de chaîne non évaluée.':'Signature cryptographique incorrecte.';
      }catch(e){report.reason=e.message;}
      results.push(report);
    }
    return {signatures:results,none:results.length===0,trust:'unknown',qualified:false};
  }
  root.PdfCertificates={sign,verify,inspectIdentity(data,password){const v=loadIdentity(data,password);const out=v.identity;v.key=null;v.chain=[];return out;}};
})(typeof window !== 'undefined' ? window : globalThis);
