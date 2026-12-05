/* Kairos — server delle chiavi (Cloudflare Worker)
   Tiene le chiavi API dei servizi a pagamento come "secret" di Cloudflare e inoltra le richieste dell'app
   aggiungendo la chiave giusta: le chiavi non arrivano mai nel browser e non stanno nel codice pubblico.

   Richieste:   GET  /config                → quali servizi hanno una chiave + impostazioni predefinite per l'app
                ANY  /<servizio>/<percorso>   → inoltrata a https://<api del servizio>/<percorso>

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
  audd:       { origin: 'https://api.audd.io',                       secret: 'AUDD_API_TOKEN',     query: 'api_token',                             paths: /^\/$/ }
};
// intestazioni che l'app può passare al servizio (tutto il resto, chiavi comprese, viene scartato)
const PASS_HEADERS = ['content-type', 'accept', 'anthropic-version', 'anthropic-beta', 'anthropic-dangerous-direct-browser-access', 'cartesia-version', 'http-referer', 'x-title'];
// impostazioni predefinite per chi apre l'app la prima volta: variabile del Worker → impostazione dell'app
const DEFAULTS = { DEFAULT_PRESET: 'preset', DEFAULT_MODEL: 'model', DEFAULT_ENGINE: 'engine', DEFAULT_CARTESIA_VOICE: 'caVoice', DEFAULT_CARTESIA_MODEL: 'caModel', DEFAULT_ELEVEN_VOICE: 'elVoice', DEFAULT_PERSONALITY: 'personality' };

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
    if (env.ACCESS_PASSWORD && !sameText(request.headers.get('x-kairos-pass'), env.ACCESS_PASSWORD)) return json({ error: 'password del server mancante o sbagliata' }, 401, origin);

    if (url.pathname === '/' || url.pathname === '/config') {
      const defaults = {};
      for (const [envName, setting] of Object.entries(DEFAULTS)) if (env[envName]) defaults[setting] = env[envName];
      return json({ services: Object.keys(SERVICES).filter(s => env[SERVICES[s].secret]), defaults, password: !!env.ACCESS_PASSWORD }, 200, origin);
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
