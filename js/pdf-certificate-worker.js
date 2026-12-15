/* Traitement cryptographique isolé, sans stockage ni accès au document de l’éditeur.
   Le demandeur peut terminer ce worker : les itérations d’un PKCS#12 non fiable
   ne bloquent jamais le fil de l’interface. */
'use strict';
// La distribution navigateur de forge expose son API sur window.
// Cet alias désigne uniquement le contexte isolé du worker (aucun DOM).
self.window = self;
importScripts('../vendor/pdf-cert/forge.min.js', '../vendor/pdf-lib.min.js', 'pdf-certificates.js');
self.onmessage = async ({ data: request }) => {
  try {
    let result;
    if (request.action === 'verify') result = PdfCertificates.verify(request.args.data);
    else if (request.action === 'sign') result = await PdfCertificates.sign(request.args.data, request.args.pkcs12, request.args.password, request.args.options);
    else throw new Error('Opération de certificat inconnue.');
    self.postMessage({ result }, result.bytes ? [result.bytes.buffer] : []);
  } catch (error) { self.postMessage({ error: String(error.message || error) }); }
};
