import manifest from '../version.json' with { type: 'json' };

// Liste embarquée à la compilation. Un fichier ajouté au stockage ne devient pas public.
const published = new Set(['/sw.js', '/version.json', ...manifest.files.map(f => '/' + f.path)]);

// Ce service ne reçoit que des fichiers publics. Aucun accès à GitHub à l'exécution.
const crawlers = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User',
  'Claude-SearchBot', 'CCBot', 'Bytespider', 'Amazonbot', 'Applebot-Extended',
  'Google-Extended', 'PerplexityBot', 'Perplexity-User', 'cohere-ai',
  'meta-externalagent', 'meta-externalfetcher', 'Diffbot', 'anthropic-ai'
];
const agents = new RegExp('(?:^|[^a-z0-9])(?:' + crawlers.join('|') + ')(?=$|[^a-z0-9])', 'i');
const robots = crawlers.map(name => 'User-agent: ' + name).join('\n') + '\nDisallow: /\n';

function deny(status, headers = {}) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export default {
  async fetch(request, env) {
    if (!['GET', 'HEAD'].includes(request.method)) return deny(405, { Allow: 'GET, HEAD' });
    const url = new URL(request.url);
    if (url.pathname === '/robots.txt') {
      return new Response(request.method === 'HEAD' ? null : robots, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
    if (agents.test(request.headers.get('User-Agent') || '')) return deny(403);
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip && !(await env.PLUME_LIMIT.limit({ key: ip })).success)
      return deny(429, { 'Retry-After': '60' });
    if (url.pathname === '/') url.pathname = '/index.html';
    if (!published.has(url.pathname)) return deny(404);
    // Le navigateur traite les options de lancement. Aucun paramètre ne sert à choisir le fichier.
    url.search = '';
    return env.ASSETS.fetch(new Request(url, request));
  }
};
