/* Kairos — server delle chiavi (Cloudflare Worker)
   Tiene le chiavi API dei servizi a pagamento come "secret" di Cloudflare e inoltra le richieste dell'app
   aggiungendo la chiave giusta: le chiavi non arrivano mai nel browser e non stanno nel codice pubblico.

   Richieste:   GET  /config                → quali servizi hanno una chiave + impostazioni predefinite per l'app
                ANY  /<servizio>/<percorso>   → inoltrata a https://<api del servizio>/<percorso>
                GET  /search?q=…&n=6          → ricerca web per l'agente di Kairos (Brave o Tavily se hanno la chiave,
                                                altrimenti DuckDuckGo, gratis e senza chiave)
                GET  /read?url=…              → testo leggibile di una pagina web (per leggere i risultati)
                WS   /link?room=…             → canale in tempo reale tra Kairos (dialogo e riunione): una "stanza"
                                                (Durable Object ROOMS, classe KairosRoom) inoltra i messaggi di
                                                ognuno a tutti gli altri. Senza room: stanza della stessa rete
                                                (stesso indirizzo IPv4, o stesso prefisso /64 in IPv6)

   Protezioni:  - solo i siti in ALLOWED_ORIGINS (es. https://tuonome.github.io)
                - solo i percorsi che servono a Kairos (niente gestione account, file, cancellazioni…)
                - limite di richieste al minuto per indirizzo IP
                - facoltativi: password (ACCESS_PASSWORD) e limite giornaliero per servizio (KV "USAGE" + DAILY_LIMIT) */

const SERVICES = {
  openai:     { origin: 'https://api.openai.com',                    secret: 'OPENAI_API_KEY',     auth: (k) => ({ authorization: `Bearer ${k}` }), paths: /^\/v1\/(chat\/completions|responses|models)(\/|$)/ },
  anthropic:  { origin: 'https://api.anthropic.com',                 secret: 'ANTHROPIC_API_KEY',  auth: (k) => ({ 'x-api-key': k }),              paths: /^\/v1\/(messages|models)(\/|$)/ },
  gemini:     { origin: 'https://generativelanguage.googleapis.com', secret: 'GEMINI_API_KEY',     auth: (k) => ({ 'x-goog-api-key': k }),         paths: /^\/v1(beta)?\/models(\/|$)/ },
  openrouter: { origin: 'https://openrouter.ai',                     secret: 'OPENROUTER_API_KEY', auth: (k) => ({ authorization: `Bearer ${k}` }), paths: /^\/api\/v1\/(chat\/completions|models)(\/|$)/ },
  groq:       { origin: 'https://api.groq.com',                      secret: 'GROQ_API_KEY',       auth: (k) => ({ authorization: `Bearer ${k}` }), paths: /^\/openai\/v1\/(chat\/completions|models)(\/|$)/ },
  mistral:    { origin: 'https://api.mistral.ai',                    secret: 'MISTRAL_API_KEY',    auth: (k) => ({ authorization: `Bearer ${k}` }), paths: /^\/v1\/(chat\/completions|models)(\/|$)/ },
  cartesia:   { origin: 'https://api.cartesia.ai',                   secret: 'CARTESIA_API_KEY',   auth: (k) => ({ 'x-api-key': k }),              paths: /^\/(tts\/(sse|bytes)|voices\/?)$/ },
  elevenlabs: { origin: 'https://api.elevenlabs.io',                 secret: 'ELEVENLABS_API_KEY', auth: (k) => ({ 'xi-api-key': k }),             paths: /^\/v1\/(text-to-speech\/[^/]+(\/stream)?(\/with-timestamps)?|voices|user\/subscription)$/ },
  audd:       { origin: 'https://api.audd.io',                       secret: 'AUDD_API_TOKEN',     query: 'api_token',                             paths: /^\/$/ },
  tomtom:     { origin: 'https://api.tomtom.com',                    secret: 'TOMTOM_API_KEY',     query: 'key',                                   paths: /^\/(routing\/1\/calculateRoute\/[^/]+\/json|search\/2\/(search|geocode|reverseGeocode)\/[^/]+\.json|traffic\/services\/5\/incidentDetails)$/ }
};
// intestazioni che l'app può passare al servizio (tutto il resto, chiavi comprese, viene scartato)
const PASS_HEADERS = ['content-type', 'accept', 'anthropic-version', 'anthropic-beta', 'anthropic-dangerous-direct-browser-access', 'cartesia-version', 'http-referer', 'x-title'];
// impostazioni predefinite per chi apre l'app la prima volta: variabile del Worker → impostazione dell'app
const DEFAULTS = { DEFAULT_PRESET: 'preset', DEFAULT_MODEL: 'model', DEFAULT_ENGINE: 'engine', DEFAULT_CARTESIA_VOICE: 'caVoice', DEFAULT_CARTESIA_MODEL: 'caModel', DEFAULT_ELEVEN_VOICE: 'elVoice', DEFAULT_GEMINI_VOICE: 'gmVoice', DEFAULT_PERSONALITY: 'personality' };

/* ---------- agente di ricerca: cerca sul web e legge le pagine ---------- */
const UA = 'Mozilla/5.0 (compatible; KairosAgent/1.0; +https://github.com/fabb12/kairos)';
const decodeHtml = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
async function searchBrave(q, n, key) {
  const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${n}&search_lang=it&country=IT`, { headers: { 'x-subscription-token': key, accept: 'application/json' } });
  if (!r.ok) throw new Error('Brave ' + r.status);
  const d = await r.json();
  return (d.web?.results || []).map(x => ({ title: decodeHtml(x.title), url: x.url, snippet: decodeHtml(x.description), date: x.age || '' }));
}
async function searchTavily(q, n, key) {
  const r = await fetch('https://api.tavily.com/search', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ query: q, max_results: n, search_depth: 'basic' }) });
  if (!r.ok) throw new Error('Tavily ' + r.status);
  const d = await r.json();
  return (d.results || []).map(x => ({ title: x.title, url: x.url, snippet: x.content || '', text: x.content || '' }));
}
async function searchDdg(q, n) {
  const r = await fetch('https://html.duckduckgo.com/html/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA, 'accept-language': 'it-IT,it;q=0.9' },
    body: 'q=' + encodeURIComponent(q) + '&kl=it-it' });
  if (!r.ok || r.status === 202) throw new Error('DuckDuckGo ' + r.status);
  const html = await r.text(), out = [];
  // DuckDuckGo a volte blocca i server (pagina "anomaly"/captcha): lo segnaliamo, così si passa a Google News
  if (/anomaly-modal|challenge-form|captcha/i.test(html) && !/result__a/.test(html)) throw new Error('DuckDuckGo ha bloccato la richiesta');
  // ogni risultato: il link del titolo e, prima del risultato successivo, il suo estratto
  const parts = html.split(/(?=<a[^>]+class="result__a")/).slice(1);
  for (const part of parts) {
    if (out.length >= n) break;
    const m = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>(?:[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div|td)>)?/.exec(part);
    if (!m) continue;
    let url = m[1].replace(/&amp;/g, '&');
    const u = /[?&]uddg=([^&]+)/.exec(url); if (u) url = decodeURIComponent(u[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    if (!/^https?:\/\//.test(url) || /duckduckgo\.com\/y\.js|ad_provider/.test(url)) continue;
    out.push({ title: decodeHtml(m[2]), url, snippet: decodeHtml(m[3] || '') });
  }
  return out;
}
// Google News (RSS, gratis e senza chiave): ottimo per notizie, risultati, fatti recenti
async function searchNews(q, n) {
  const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=it&gl=IT&ceid=IT:it`, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error('Google News ' + r.status);
  const xml = await r.text(), out = [];
  for (const it of xml.split('<item>').slice(1)) {
    if (out.length >= n) break;
    const tag = (k) => decodeHtml(((new RegExp(`<${k}[^>]*>([\\s\\S]*?)<\\/${k}>`).exec(it) || [])[1] || '').replace(/^<!\[CDATA\[|\]\]>$/g, ''));
    const title = tag('title'), url = tag('link'), src = tag('source'), date = tag('pubDate');
    if (!title || !/^https?:/.test(url)) continue;
    out.push({ title, url, source: src, snippet: `${title}${src ? ' (' + src + ')' : ''}`, text: `${title}${src ? ' — ' + src : ''}${date ? ', ' + date : ''}`, date: date ? new Date(date).toLocaleDateString('it-IT') : '' });
  }
  return out;
}
const NEWSY = /\b(notizi\w*|news|ultim[oaie]|oggi|ieri|stamattina|stasera|domani|risultat\w*|partit\w*|classifica|prezz\w*|quotazion\w*|borsa|elezion\w*|guerra|meteo|morto|mort[ae]|arrestat\w*|annunciat\w*|uscit[oa]|202\d)\b/i;

// solo siti pubblici: niente indirizzi interni
function publicUrl(raw) {
  let u; try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(\d+\.){3}\d+$/.test(h) || h.includes(':')) return null;
  return u;
}
async function readPage(raw) {
  const u = publicUrl(raw); if (!u) throw new Error('indirizzo non permesso');
  const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'text/html,text/plain', 'accept-language': 'it-IT,it;q=0.9' }, redirect: 'follow', cf: { cacheTtl: 600 } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const type = r.headers.get('content-type') || '';
  if (!/text\/html|text\/plain|xhtml/.test(type)) throw new Error('non è una pagina di testo');
  let html = '';
  const reader = r.body.getReader(), dec = new TextDecoder();
  while (html.length < 1500000) { const { done, value } = await reader.read(); if (done) break; html += dec.decode(value, { stream: true }); }
  try { reader.cancel(); } catch {}
  const title = decodeHtml((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || '');
  const body = html.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>|<br\s*\/?>/gi, '\n');
  const text = body.split('\n').map(decodeHtml).filter(l => l.length > 40).join('\n').slice(0, 12000);
  return { title, url: u.href, text };
}

// la "rete" di un indirizzo: IPv4 intero (dietro lo stesso router è lo stesso), IPv6 i primi 64 bit (la rete di casa)
function netOf(ip) {
  if (!ip.includes(':')) return ip;
  const [a, b = ''] = ip.split('::'), head = a ? a.split(':') : [], tail = b ? b.split(':') : [];
  const full = [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail];
  return full.slice(0, 4).map(h => (parseInt(h, 16) || 0).toString(16)).join(':') + '::/64';
}

/* La stanza: tiene le connessioni dei Kairos e inoltra ogni messaggio a tutti gli altri. Non salva niente.
   Usa le WebSocket "in letargo" (hibernation): tra un messaggio e l'altro non consuma tempo di calcolo. */
export class KairosRoom {
  constructor(state) { this.state = state; }
  async fetch(request) {
    if (this.state.getWebSockets().length >= 12) return new Response('stanza piena', { status: 429 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    this.peers();
    return new Response(null, { status: 101, webSocket: client });
  }
  // quanti Kairos ci sono nella stanza (lo mando a tutti quando qualcuno entra o esce)
  peers(gone) {
    const all = this.state.getWebSockets().filter(w => w !== gone), msg = JSON.stringify({ sys: 'peers', n: all.length });
    for (const w of all) try { w.send(msg); } catch {}
  }
  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 8000) return;
    if (msg === 'ping') { try { ws.send('pong'); } catch {} return; }
    for (const w of this.state.getWebSockets()) if (w !== ws) try { w.send(msg); } catch {}
  }
  webSocketClose(ws, code) { try { ws.close(code === 1005 ? 1000 : code, 'ciao'); } catch {} this.peers(ws); }
  webSocketError(ws) { this.peers(ws); }
}

const hits = new Map();   // limite al minuto per IP (per istanza del Worker: un freno, non una garanzia)

function cors(origin) {
  return { 'access-control-allow-origin': origin || '*', 'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': '*', 'access-control-max-age': '86400', vary: 'Origin' };
}
const json = (data, status, origin) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors(origin) } });
function sameText(a, b) {   // confronto a tempo costante
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
function rateOk(ip, perMin) {
  const now = Date.now(), h = hits.get(ip) || [];
  const recent = h.filter(t => now - t < 60000);
  if (recent.length >= perMin) { hits.set(ip, recent); return false; }
  recent.push(now); hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return true;
}
async function dailyOk(env, svc) {
  const limit = +(env[`DAILY_LIMIT_${svc.toUpperCase()}`] || env.DAILY_LIMIT || 0);
  if (!limit || !env.USAGE) return true;
  const key = `${new Date().toISOString().slice(0, 10)}:${svc}`;
  const n = +(await env.USAGE.get(key)) || 0;
  if (n >= limit) return false;
  await env.USAGE.put(key, String(n + 1), { expirationTtl: 3 * 86400 });
  return true;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
    const okOrigin = !allowed.length || allowed.includes('*') || allowed.includes(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: okOrigin ? 204 : 403, headers: okOrigin ? cors(origin) : {} });
    if (!okOrigin) return json({ error: 'sito non autorizzato' }, 403, '');
    // le WebSocket del browser non possono avere intestazioni: per /link la password arriva nell'indirizzo
    const pass = request.headers.get('x-kairos-pass') || (url.pathname === '/link' ? url.searchParams.get('p') : '');
    if (env.ACCESS_PASSWORD && !sameText(pass, env.ACCESS_PASSWORD)) return json({ error: 'password del server mancante o sbagliata' }, 401, origin);

    if (url.pathname === '/' || url.pathname === '/config') {
      const defaults = {};
      for (const [envName, setting] of Object.entries(DEFAULTS)) if (env[envName]) defaults[setting] = env[envName];
      return json({ services: Object.keys(SERVICES).filter(s => env[SERVICES[s].secret]), defaults, password: !!env.ACCESS_PASSWORD, agent: env.BRAVE_API_KEY ? 'Brave' : env.TAVILY_API_KEY ? 'Tavily' : 'DuckDuckGo', link: !!env.ROOMS }, 200, origin);
    }

    // canale tra Kairos: la connessione passa alla stanza (un Durable Object per stanza)
    if (url.pathname === '/link') {
      if ((request.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return json({ error: 'qui serve una WebSocket' }, 426, origin);
      if (!env.ROOMS) return json({ error: 'canale tra Kairos non attivo: manca il Durable Object ROOMS (vedi worker/README.md)' }, 501, origin);
      const ip = request.headers.get('cf-connecting-ip') || 'x';
      if (!rateOk(ip + ':link', 30)) return json({ error: 'troppe richieste, riprova tra un minuto' }, 429, origin);
      const code = (url.searchParams.get('room') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
      const room = code ? 'codice:' + code : 'rete:' + netOf(ip);
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
    }

    // agente di ricerca (non usa le chiavi dei servizi a pagamento, salvo Brave/Tavily se impostate)
    if (url.pathname === '/search' || url.pathname === '/read') {
      const ip = request.headers.get('cf-connecting-ip') || 'x';
      if (!rateOk(ip + ':agent', +(env.RATE_PER_MINUTE || 120))) return json({ error: 'troppe richieste, riprova tra un minuto' }, 429, origin);
      if (!(await dailyOk(env, 'agent'))) return json({ error: 'limite giornaliero delle ricerche raggiunto' }, 429, origin);
      try {
        if (url.pathname === '/read') return json(await readPage(url.searchParams.get('url') || ''), 200, origin);
        const q = (url.searchParams.get('q') || '').slice(0, 200), n = Math.min(10, +url.searchParams.get('n') || 6);
        if (!q) return json({ error: 'manca la domanda' }, 400, origin);
        let results = [], engine = '';
        const errors = [];
        // per notizie e fatti recenti Google News prima; poi Brave/Tavily (se hanno la chiave), DuckDuckGo e di nuovo Google News come ripiego
        const chain = [['Brave', env.BRAVE_API_KEY && (() => searchBrave(q, n, env.BRAVE_API_KEY))], ['Tavily', env.TAVILY_API_KEY && (() => searchTavily(q, n, env.TAVILY_API_KEY))],
          ['DuckDuckGo', () => searchDdg(q, n)], ['Google News', () => searchNews(q, n)]];
        if (NEWSY.test(q) && !env.BRAVE_API_KEY && !env.TAVILY_API_KEY) chain.unshift(chain.pop());
        for (const [name, fn] of chain) {
          if (!fn) continue;
          try { results = await fn(); engine = name; if (results.length) break; errors.push(name + ': nessun risultato'); }
          catch (err) { errors.push(name + ': ' + err.message); }
        }
        return json({ engine: results.length ? engine : '', results, errors }, 200, origin);
      } catch (err) { return json({ error: err.message }, 502, origin); }
    }

    const m = url.pathname.match(/^\/([a-z]+)(\/.*)?$/);
    const svc = m && SERVICES[m[1]] ? m[1] : '';
    const S = SERVICES[svc], key = S && env[S.secret];
    if (!S) return json({ error: 'servizio sconosciuto' }, 404, origin);
    if (!key) return json({ error: `il server non ha la chiave di ${svc}` }, 404, origin);
    const path = m[2] || '/';
    if (!['GET', 'POST'].includes(request.method) || !S.paths.test(path)) return json({ error: 'richiesta non permessa' }, 403, origin);

    const ip = request.headers.get('cf-connecting-ip') || 'x';
    if (!rateOk(ip + ':' + svc, +(env.RATE_PER_MINUTE || 120))) return json({ error: 'troppe richieste, riprova tra un minuto' }, 429, origin);
    if (!(await dailyOk(env, svc))) return json({ error: `limite giornaliero di ${svc} raggiunto` }, 429, origin);

    const target = new URL(S.origin + path + url.search);
    if (S.query) target.searchParams.set(S.query, key);
    const headers = new Headers();
    for (const h of PASS_HEADERS) { const v = request.headers.get(h); if (v) headers.set(h, v); }
    if (S.auth) for (const [k, v] of Object.entries(S.auth(key))) headers.set(k, v);

    let upstream;
    try {
      upstream = await fetch(target, { method: request.method, headers, body: request.method === 'POST' ? request.body : undefined });
    } catch (err) {
      return json({ error: `${svc} non raggiungibile` }, 502, origin);
    }
    const out = new Headers(cors(origin));
    for (const h of ['content-type', 'cache-control', 'retry-after']) { const v = upstream.headers.get(h); if (v) out.set(h, v); }
    // limiti al minuto (token e richieste rimasti): l'app li mostra in Impostazioni → Consumi e voce
    const lim = [];
    upstream.headers.forEach((v, k) => { if (/ratelimit/i.test(k)) { out.set(k, v); lim.push(k); } });
    if (lim.length) out.set('access-control-expose-headers', lim.join(', '));
    return new Response(upstream.body, { status: upstream.status, headers: out });
  }
};
