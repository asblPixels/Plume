'use strict';
const LANG = new Set(['fr', 'nl', 'en', 'de']);
async function local(method, payload, request) {
  const response = await request('http://127.0.0.1:5000/' + method, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok || !response.body) throw new Error('Local translation unavailable');
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 65536) throw new Error('Translation response too large');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
const validText = text => typeof text === 'string' && text.trim() && text.length <= 2000;
async function detect(text, request = fetch) {
  if (!validText(text)) throw new Error('Invalid detection request');
  const rows = await local('detect', {q:text}, request);
  if (!Array.isArray(rows) || rows.length > 100) return null;
  const [first, next] = rows.filter(r => r && typeof r.language === 'string' && Number.isFinite(r.confidence) && r.confidence >= 0 && r.confidence <= 100).sort((a,b)=>b.confidence-a.confidence);
  return first && LANG.has(first.language) && first.confidence >= 75 && (!next || first.confidence-next.confidence >= 12) ? first.language : null;
}
async function translate({ text, source, target } = {}, request = fetch) {
  if (!validText(text) || !LANG.has(source) || !LANG.has(target)) throw new Error('Invalid translation request');
  if (source === target) return text;
  const { translatedText } = await local('translate', {q:text,source,target,format:'text'},request);
  if (typeof translatedText !== 'string' || !translatedText.trim() || translatedText.length > 12000)
    throw new Error('Invalid translation response');
  return translatedText;
}
module.exports = { translate, detect };
