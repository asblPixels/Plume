/* Traduction locale, aperçu et export texte séparés. */
'use strict';
const Traduction = (() => {
  const langs = { fr: ['Français','fra'], nl: ['Nederlands','nld'], en: ['English','eng'], de: ['Deutsch','deu'] };
  const labels = {
    fr: ['Traduire le document','Langue du texte','Langue de traduction','Traduire','Fermer','Télécharger la traduction (.txt)','Le document original ne sera pas modifié.','Traduction en cours…','Moteur local indisponible, langue non installée ou texte illisible.','Masquages non appliqués : appliquez-les avant de traduire.','OCR local si nécessaire','Certaines pages sans texte lisible ont été ignorées.'],
    nl: ['Document vertalen','Brontaal','Doeltaal','Vertalen','Sluiten','Vertaling downloaden (.txt)','Het origineel blijft ongewijzigd.','Bezig met vertalen…','Lokale vertaler niet beschikbaar, taal niet geïnstalleerd of tekst onleesbaar.','Pas de redacties toe vóór het vertalen.','Lokale OCR indien nodig','Pagina’s zonder leesbare tekst zijn overgeslagen.'],
    en: ['Translate document','Source language','Target language','Translate','Close','Download translation (.txt)','The original document is not changed.','Translating…','Local translator unavailable, language not installed or unreadable text.','Apply pending redactions before translating.','Local OCR when needed','Pages without readable text were skipped.'],
    de: ['Dokument übersetzen','Ausgangssprache','Zielsprache','Übersetzen','Schließen','Übersetzung herunterladen (.txt)','Das Original bleibt unverändert.','Übersetzung läuft…','Lokale Übersetzung nicht verfügbar, Sprache fehlt oder Text ist unlesbar.','Schwärzungen vor dem Übersetzen anwenden.','Lokale OCR bei Bedarf','Seiten ohne lesbaren Text wurden übersprungen.']
  };
  function chunks(s) {
    // Limit requests without cutting a UTF-16 surrogate pair.
    const result = [];
    while (s.length > 2000) {
      let i = Math.max(s.lastIndexOf('\n', 2000), s.lastIndexOf(' ', 2000));
      if (i < 1000) i = 2000 - Number(/[\uD800-\uDBFF]/.test(s[1999]));
      result.push(s.slice(0, i)); s = s.slice(i).trimStart();
    }
    if (s.trim()) result.push(s);
    return result;
  }
  let tesseractLoading;
  const blocks = new Set('article div section h1 h2 h3 h4 h5 h6 p blockquote table caption thead tbody tfoot tr th td ul ol li pre'.split(' '));
  const drop = new Set(['script','style','iframe','object','embed','template','svg','input','button','textarea','img']);
  function captureLayout(editor) {
    const targets = [], fragment = document.createElement('div');
    function copy(from, to) {
      let pending = '';
      function flush() {
        if (!pending.trim()) { pending=''; return; }
        const leaf = document.createTextNode('');
        targets.push([leaf,pending.trim()]); to.append(leaf); pending='';
      }
      for (const n of from.childNodes) {
        if (n.nodeType === 3) { pending += n.nodeValue; continue; }
        if (n.nodeType !== 1 || n.hasAttribute('data-pl-artifact') || n.hidden) continue;
        const tag = n.tagName.toLowerCase();
        if (drop.has(tag)) continue;
        if (tag === 'br') { pending += '\n'; continue; }
        if (!blocks.has(tag)) { pending += n.textContent || ''; continue; }
        flush();
        const item = document.createElement(tag);
        for (const attr of ['rowspan','colspan','start']) {
          if ((tag === 'th' || tag === 'td' || (tag === 'ol' && attr === 'start')) &&
              /^\d{1,4}$/.test(n.getAttribute(attr) || '')) item.setAttribute(attr,n.getAttribute(attr));
        }
        for (const style of ['width','textAlign','verticalAlign','fontWeight','fontStyle','color','backgroundColor']) {
          const value = n.style?.[style] || '';
          if (value && !/[()\\;]/.test(value)) item.style[style] = value;
        }
        if (tag === 'table') { item.style.borderCollapse='collapse'; item.style.margin='0.5em 0'; }
        if (tag === 'th' || tag === 'td') { item.style.border='1px solid #888'; item.style.padding='0.35em'; }
        to.append(item); copy(n,item);
      }
      flush();
    }
    copy(editor,fragment);
    return {fragment,targets};
  }
  const wordNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  async function translateDocx(bytes, convert, check) {
    const zip = await JSZip.loadAsync(bytes);
    const files = Object.keys(zip.files);
    if (files.some(p => /(?:^|\/)(?:vbaProject\.bin|_xmlsignatures\/)/i.test(p))) throw new Error('layout');
    const paths = files.filter(p => /^word\/(?:document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(p));
    if (!paths.includes('word/document.xml')) throw new Error('layout');
    const xml = new XMLSerializer();
    for (const path of paths) {
      check();
      const doc = new DOMParser().parseFromString(await zip.file(path).async('string'),'application/xml');
      if (doc.getElementsByTagNameNS('*','parsererror').length) throw new Error('layout');
      let changed = false;
      for (const p of doc.getElementsByTagNameNS(wordNS,'p')) {
        // Field data and deleted text must not be sent to the translator.
        let skip = false;
        for (let a=p.parentElement; a; a=a.parentElement) if (a.namespaceURI===wordNS && ['del','moveFrom','fldSimple'].includes(a.localName)) skip=true;
        if (skip) continue;
        async function runs(parent) {
          let group=[], style='', depth=0;
          async function flush() {
            const nodes=group; group=[];
            const original=nodes.map(t=>t.textContent).join('');
            if (!/\p{L}/u.test(original)) return;
            check();
            const result=await convert(original.trim());
            if (!result || original.trim()===result) return;
            nodes[0].textContent=original.match(/^\s*/)[0]+result+original.match(/\s*$/)[0];
            nodes[0].setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
            for (const rest of nodes.slice(1)) rest.textContent='';
            changed=true;
          }
          for (const child of parent.children) {
            if (child.namespaceURI!==wordNS) { await flush(); continue; }
            if (child.localName!=='r') {
              await flush();
              if (!depth && ['hyperlink','ins','moveTo'].includes(child.localName)) await runs(child);
              continue;
            }
            const elements=[...child.children];
            const fld=elements.find(n=>n.localName==='fldChar');
            if (fld) {
              await flush();
              const type=fld.getAttributeNS(wordNS,'fldCharType');
              if (type==='begin') depth++;
              if (type==='end') depth=Math.max(0,depth-1);
              continue;
            }
            if (depth || elements.some(n=>!['rPr','t'].includes(n.localName))) { await flush(); continue; }
            const props=elements.find(n=>n.localName==='rPr');
            const key=props ? xml.serializeToString(props) : '';
            if (key!==style) await flush();
            style=key; group.push(...elements.filter(n=>n.localName==='t'&&n.namespaceURI===wordNS));
          }
          await flush();
        }
        await runs(p);
      }
      if (changed) zip.file(path,xml.serializeToString(doc));
    }
    check();
    return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});
  }
  async function ensureOcr() {
    if (window.Tesseract) return;
    if (!tesseractLoading) tesseractLoading = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = 'vendor/tesseract/tesseract.min.js';
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error('OCR unavailable')); };
      document.head.append(script);
    }).catch(e => { tesseractLoading = null; throw e; });
    await tesseractLoading;
  }
  async function pdfText(pdf, source, useOcr, check, t) {
    if (pdf.pendingRedactions?.()) throw new Error(t[9]);
    const pages = [...pdf.state.pages], doc = pdf.state.doc;
    let skipped = 0;
    async function* read() {
      for (let i=0; i<pages.length; i++) {
        check();
        if (pdf.state.doc !== doc || pdf.state.pages[i] !== pages[i] || pdf.pendingRedactions?.())
          throw new Error(t[9]);
        const page = pages[i], data = await page.pdf.getTextContent();
        let text = data.items.map(x => (x.str || '') + (x.hasEOL ? '\n' : ' ')).join('').trim();
        if (!text && useOcr) {
          await ensureOcr();
          check();
          const scale = Math.min(2, Math.sqrt(12000000 / Math.max(1,page.w * page.h)));
          const canvas = await pdf.renderPageToCanvas(i, scale, { background:'#fff' });
          try { text = (await PdfOcr.recognize(canvas, {lang:source === 'auto' ? 'fra+eng+nld+deu' : langs[source][1]})).text.trim(); }
          finally { canvas.width = canvas.height = 0; }
        }
        check();
        if (pdf.state.doc !== doc || pdf.pendingRedactions?.()) throw new Error(t[9]);
        if (text) yield [i+1, text]; else skipped++;
      }
    }
    return {read:read(), skipped:() => skipped};
  }
  async function open(pdf = null, opts = {}) {
    const t = labels[document.documentElement.dataset.langueUi] || labels.fr;
    const word = !pdf && !opts.selection && typeof App !== 'undefined' && typeof Ed !== 'undefined' && App.format === 'docx' && !App.hasMacros();
    const select = (name, value) => {
      const input = el('select', {'aria-label':name}, Object.entries(langs).map(([v,n]) => el('option',{value:v},[n[0]])));
      input.value = value; return input;
    };
    const source = select(t[1], 'fr'), target = select(t[2], 'nl'), ocr = el('input',{type:'checkbox',checked:true});
    const ui = document.documentElement.dataset.langueUi;
    const auto = ({fr:'Auto',nl:'Automatisch',en:'Automatic',de:'Automatisch'})[ui] || 'Auto';
    const unsure = ({fr:'Langue source incertaine : choisissez-la dans les options.',nl:'Brontaal onzeker: kies deze in de opties.',en:'Source language uncertain: choose it in the options.',de:'Ausgangssprache unklar: Bitte in den Optionen wählen.'})[ui] || 'Langue source incertaine : choisissez-la dans les options.';
    source.append(el('option',{value:'auto'},[auto])); source.value = 'auto';
    const status = el('p',{role:'status'});
    const output = el('textarea',{readonly:true,rows:18,'aria-label':t[0],style:{width:'100%'}});
    const advanced = el('details',{},[el('summary',{},[t[1]]),el('label',{},[t[1]+' ',source])]);
    if (pdf) advanced.append(el('label',{},[ocr,' '+t[10]]));
    const controls = el('div',{},[el('label',{},[t[2]+' ',target]),advanced]);
    const styled = el('div',{hidden:true,role:'region','aria-label':t[0],style:{maxHeight:'55vh',overflow:'auto',whiteSpace:'pre-wrap',padding:'.5em'}});
    const body = el('div',{},[el('p',{},[t[6]]),controls,status,output,styled]);
    let busy = false, translator = null, detector = null, closed = false, ready = false, wordCopy = null, wordName = '';
    const check = () => { if (closed) throw new Error('cancelled'); };
    await dialog({title:t[0],body,width:740,buttons:[
      {label:t[3],primary:true,keepOpen:true,onClick:async () => {
        if (busy) return;
        busy = true; ready = false; wordCopy = null; output.value = ''; styled.replaceChildren(); styled.hidden = true; output.hidden = false; status.textContent = t[7];
        const from = source.value, to = target.value;
        try {
          if (pdf?.pendingRedactions?.()) throw new Error(t[9]);
          const local = window.plumeDesktop;
          let activeSource = '';
          if (from === 'auto' && !local?.detectLocal && window.LanguageDetector)
            detector = await window.LanguageDetector.create();
          if (from !== 'auto' && from !== to && !local?.translateLocal && window.Translator) {
            translator = await window.Translator.create({sourceLanguage:from,targetLanguage:to});
            activeSource = from;
          }
          async function identify(text) {
            if (from !== 'auto') return from;
            if ((text.match(/\p{L}/gu)||[]).length < 16) throw new Error(unsure);
            const sample = chunks(text)[0];
            if (local?.detectLocal) return await local.detectLocal(sample);
            if (!detector) throw new Error(unsure);
            const [best, next] = await detector.detect(sample);
            return best && best.confidence >= .75 && (!next || best.confidence-next.confidence >= .12) ?
              best.detectedLanguage?.split('-')[0] : null;
          }
          async function translate(text, actual) {
            if (actual === to) return text;
            if (local?.translateLocal) return local.translateLocal({text,source:actual,target:to});
            if (!window.Translator) throw new Error('unavailable');
            if (actual !== activeSource) {
              translator?.destroy?.(); translator = null;
              translator = await window.Translator.create({sourceLanguage:actual,targetLanguage:to});
              activeSource = actual;
            }
            return translator.translate(text);
          }
          const editor = pdf || opts.selection ? null : document.querySelector('#editor');
          const whole = opts.selection ? opts.selection.trim() : editor?.innerText.trim() || '';
          if (word && whole) {
            const actual=await identify(whole);
            if (!Object.hasOwn(langs,actual)) throw new Error(unsure);
            wordName=App.fileName('docx').replace(/\.docx$/i,'')+'-'+to+'.docx';
            const original=Ed.source;
            const bytes=original?.translationOriginal ? original.bytes : await (await App.buildDocx()).arrayBuffer();
            wordCopy=await translateDocx(bytes,async text=>{
              const parts=[];
              for (const part of chunks(text)) { check(); parts.push(await translate(part,actual)); }
              return parts.join(' ');
            },check);
            const view=await DocxImport.importDocx(await wordCopy.arrayBuffer());
            const preview=document.createElement('div');
            preview.innerHTML=Ed.sanitizeStored(view.html);
            preview.style.fontFamily=view.settings.fontCss;
            if (view.settings.size) preview.style.fontSize=view.settings.size+'pt';
            styled.append(preview); styled.hidden=false; output.hidden=true;
            status.textContent=''; ready=true; return;
          }
          const layout = editor?.childNodes ? captureLayout(editor) : null;
          const documentLanguage = layout && whole ? await identify(whole) : null;
          const raw = pdf ? await pdfText(pdf,from,ocr.checked,check,t) :
            {read:layout ? layout.targets.map(([leaf,text])=>[0,text,leaf]) : [[0,whole]], skipped:()=>0};
          const lines = [];
          for await (const [page,text,leaf] of raw.read) {
            check(); if(!text.trim()) continue;
            const actual = layout ? documentLanguage : await identify(text), parts = [];
            if (!Object.hasOwn(langs,actual)) throw new Error(unsure);
            for (const piece of chunks(text)) { check(); parts.push(await translate(piece,actual)); }
            if (parts.length) { const result=parts.join('\n\n'); if(leaf) leaf.nodeValue=result; lines.push((page ? '['+page+']\n' : '')+result); }
          }
          check();
          if (!lines.length) throw new Error('empty');
          output.value = lines.join('\n\n');
          if (layout) { styled.append(layout.fragment); styled.hidden=false; output.hidden=true; }
          ready = true;
          status.textContent = raw.skipped() ? t[11] : '';
        } catch(e) { if (!closed) {
          if (e.message === unsure) { advanced.open = true; source.focus(); }
          status.textContent = [t[9],unsure].includes(e.message) ? e.message : t[8];
        } }
        finally { translator?.destroy?.(); translator = null; detector?.destroy?.(); detector = null; busy = false; }
      }},
      {label:t[5].replace('.txt',pdf ? '.txt' : word ? '.docx' : '.html'),keepOpen:true,onClick:() => {
        if (!ready || busy) return;
        const rich = !pdf && !styled.hidden;
        const data = rich ? '<!doctype html><meta charset="utf-8"><title>Plume</title>'+styled.innerHTML : output.value;
        const url = URL.createObjectURL(wordCopy || new Blob([data], {type:rich?'text/html;charset=utf-8':'text/plain;charset=utf-8'}));
        const link = el('a',{href:url,download:wordCopy ? wordName : rich ? 'Plume-traduction.html' : 'Plume-traduction.txt'});
        document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url),1000);
      }},
      {label:t[4],cancel:true,value:null}
    ]});
    closed = true; translator?.destroy?.(); translator = null; detector?.destroy?.(); detector = null;
  }
  if (typeof PdfEd !== 'undefined') PdfEd.registerCommand({id:'po.translate',label:'Traduire le document',icon:'book-open',tab:'tools',group:'Reconnaissance',order:2,run:()=>open(PdfEd)});
  /* Clic droit sur une sélection dans le texte : « Traduire la sélection » */
  const menuLabels = { fr: 'Traduire la sélection', nl: 'Selectie vertalen', en: 'Translate selection', de: 'Auswahl übersetzen' };
  document.addEventListener('contextmenu', e => {
    const editor = document.querySelector('#editor');
    const sel = window.getSelection();
    if (!editor || !editor.contains(e.target) || !sel || sel.isCollapsed || !editor.contains(sel.anchorNode)) return;
    const text = sel.toString().trim();
    if (!text) return;
    e.preventDefault();
    document.querySelectorAll('.ctx-trad').forEach(m => m.remove());
    const label = menuLabels[document.documentElement.dataset.langueUi] || menuLabels.fr;
    const menu = el('div', { class: 'ctx-trad', role: 'menu', style: {
      position: 'fixed', left: e.clientX + 'px', top: e.clientY + 'px', zIndex: 10000, background: '#fff', color: '#1d2433',
      border: '1px solid #c9ced8', borderRadius: '8px', boxShadow: '0 6px 18px rgba(0,0,0,.18)', padding: '4px', minWidth: '180px'
    } }, [el('button', { type: 'button', role: 'menuitem', style: {
      display: 'block', width: '100%', textAlign: 'left', border: 0, background: 'transparent', padding: '8px 12px', font: 'inherit', cursor: 'pointer', borderRadius: '6px'
    }, onclick: () => { menu.remove(); open(null, { selection: text }); } }, [label])]);
    document.body.append(menu);
    const close = ev => { if (!menu.contains(ev.target)) { menu.remove(); document.removeEventListener('pointerdown', close, true); } };
    setTimeout(() => document.addEventListener('pointerdown', close, true), 0);
  });
  return {open};
})();
