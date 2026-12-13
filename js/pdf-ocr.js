/* Plume — OCR 100 % local (Tesseract.js, Apache 2.0, vendor/tesseract/).
   PdfOcr.recognize(canvas, {lang:'fra+eng', onProgress}) -> {text, words:[{text,x,y,w,h,conf}]} */
(function (global) {
  'use strict';
  var BASE = 'vendor/tesseract/';
  var workers = {};
  var queue = Promise.resolve();   // une instance réutilisée par combinaison de langues

  function url(p) { return new URL(BASE + p, document.baseURI).href; }

  function getWorker(lang, onProgress) {
    var w = workers[lang];
    if (!w) {
      w = workers[lang] = { progress: null, promise: null };
      w.promise = global.Tesseract.createWorker(lang, 1, {
        workerPath: url('worker.min.js'),
        corePath: new URL(BASE, document.baseURI).href.replace(/\/$/, ''),
        langPath: new URL(BASE, document.baseURI).href.replace(/\/$/, ''),
        gzip: true,
        cacheMethod: 'none',
        workerBlobURL: false,
        logger: function (m) { if (w.progress && m && m.status === 'recognizing text') w.progress(m.progress); }
      }).catch(function (e) { delete workers[lang]; throw e; });
    }
    w.progress = onProgress || null;
    return w.promise;
  }

  async function recognizeNow(canvas, opts) {
    opts = opts || {};
    if (!global.Tesseract) throw new Error('Tesseract.js non chargé (vendor/tesseract/tesseract.min.js)');
    var lang = opts.lang || 'fra+eng';
    if (!/^(fra|eng|nld|deu)(\+(fra|eng|nld|deu)){0,2}$/.test(lang)) throw new Error('Langue OCR indisponible : choisissez le français, l’anglais, le néerlandais ou l’allemand.');
    if (!canvas || !canvas.width || !canvas.height) throw new Error('La page OCR est vide.');
    var worker = await getWorker(lang, opts.onProgress);
    var res;
    try {
      res = await worker.recognize(canvas, {}, { text: true, blocks: true });
    } finally {
      if (workers[lang]) workers[lang].progress = null;
    }
    var d = res.data, words = [];
    (d.words || []).forEach(push);
    if (!words.length && d.blocks) d.blocks.forEach(function (b) {
      (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) { (l.words || []).forEach(push); }); });
    });
    function push(wd) {
      var b = wd.bbox || {};
      words.push({ text: wd.text, x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0, conf: wd.confidence });
    }
    return { text: d.text || '', words: words };
  }

  function enqueue(action) {
    var result = queue.then(action);
    queue = result.catch(function () {});
    return result;
  }

  function recognize(canvas, opts) {
    return enqueue(function () { return recognizeNow(canvas, opts); });
  }

  async function terminateNow() {
    var ks = Object.keys(workers);
    for (var i = 0; i < ks.length; i++) { try { await (await workers[ks[i]].promise).terminate(); } catch (e) {} }
    workers = {};
  }

  function terminate() {
    return enqueue(terminateNow);
  }

  global.PdfOcr = { recognize: recognize, terminate: terminate };
})(window);
