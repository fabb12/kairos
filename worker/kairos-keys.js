/* Kairos — server delle chiavi (Cloudflare Worker)
   Tiene le chiavi API dei servizi a pagamento come "secret" di Cloudflare e inoltra le richieste dell'app
   aggiungendo la chiave giusta: le chiavi non arrivano mai nel browser e non stanno nel codice pubblico.

   Richieste:   GET  /config                → quali servizi hanno una chiave + impostazioni predefinite per l'app
                ANY  /<servizio>/<percorso>   → inoltrata a https://<api del servizio>/<percorso>
                GET  /search?q=…&n=6          → ricerca web per l'agente di Kairos (Brave o Tavily se hanno la chiave,
                                                più Bing, DuckDuckGo, Google News e Wikipedia, gratis e in parallelo)
                GET  /read?url=…              → testo leggibile di una pagina web (per leggere i risultati)
                GET  /cover?q=…&media=movie   → copertine e locandine (film, album, libri, serie) da iTunes, Deezer e Wikipedia
                WS   /link?room=…             → canale in tempo reale tra Kairos (dialogo e riunione): una "stanza"
                                                (Durable Object ROOMS, classe KairosRoom) inoltra i messaggi di
                                                ognuno a tutti gli altri. Senza room: stanza della stessa rete
                                                (stesso indirizzo IPv4, o stesso prefisso /64 in IPv6)
                WS   /live?id=…[&role=host&k=…] → diretta di un simposio (Durable Object LIVE, classe KairosLive):
                                                il regista scrive, chi ha il link guarda (pagina diretta.html)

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

/* ---------- agente di ricerca: cerca sul web e legge le pagine ----------
   Un solo motore gratuito non basta: dai server di Cloudflare DuckDuckGo spesso blocca (202, 522) e Google News
   risponde "troppe richieste" (429, 503). Per questo i motori gratuiti partono tutti insieme, ognuno con un
   tempo massimo, e i risultati si uniscono (senza doppioni): basta che ne risponda uno. Brave e Tavily, se hanno
   la chiave, vengono prima. Le ricerche riuscite restano in memoria qualche minuto. */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BOT_UA = 'KairosAgent/1.1 (https://github.com/fabb12/kairos)';   // Wikipedia chiede un nome riconoscibile
const ENGINE_MS = 6500;
const tfetch = (u, opt = {}, ms = ENGINE_MS) => fetch(u, { ...opt, signal: AbortSignal.timeout(ms) });
const decodeHtml = (s) => String(s || '').replace(/^<!\[CDATA\[|\]\]>$/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/\s+/g, ' ').trim();
const fmtDate = (d) => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('it-IT'); };
// gli elementi di un feed RSS (Google News, Bing)
function rssItems(xml) {
  return xml.split(/<item>/).slice(1).map(it => {
    const tag = (k) => decodeHtml(decodeHtml(((new RegExp(`<${k}[^>]*>([\\s\\S]*?)<\\/${k}>`, 'i').exec(it) || [])[1] || '')));
    return { title: tag('title'), link: tag('link'), desc: tag('description'), date: tag('pubDate'), source: tag('source') || tag('News:Source') };
  });
}
async function searchBrave(q, n, key) {
  const r = await tfetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${n}&search_lang=it&country=IT`, { headers: { 'x-subscription-token': key, accept: 'application/json' } });
  if (!r.ok) throw new Error('Brave ' + r.status);
  const d = await r.json();
  return (d.web?.results || []).map(x => ({ title: decodeHtml(x.title), url: x.url, snippet: decodeHtml(x.description), date: x.age || '' }));
}
async function searchTavily(q, n, key) {
  const r = await tfetch('https://api.tavily.com/search', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ query: q, max_results: n, search_depth: 'basic' }) });
  if (!r.ok) throw new Error('Tavily ' + r.status);
  const d = await r.json();
  return (d.results || []).map(x => ({ title: x.title, url: x.url, snippet: x.content || '', text: x.content || '' }));
}
// Bing: il formato RSS è pensato per i programmi e non ha captcha
async function searchBing(q, n) {
  const r = await tfetch(`https://www.bing.com/search?format=rss&q=${encodeURIComponent(q)}&setlang=it-IT&cc=IT&mkt=it-IT&count=${n}`, { headers: { 'user-agent': UA, 'accept-language': 'it-IT,it;q=0.9' } });
  if (!r.ok) throw new Error('Bing ' + r.status);
  return rssItems(await r.text()).filter(x => x.title && /^https?:/.test(x.link)).slice(0, n)
    .map(x => ({ title: x.title, url: x.link, snippet: x.desc, date: fmtDate(x.date) }));
}
async function searchBingNews(q, n) {
  const r = await tfetch(`https://www.bing.com/news/search?format=rss&q=${encodeURIComponent(q)}&setlang=it-IT&cc=IT&mkt=it-IT`, { headers: { 'user-agent': UA, 'accept-language': 'it-IT,it;q=0.9' } });
  if (!r.ok) throw new Error('Bing News ' + r.status);
  return rssItems(await r.text()).map(x => {
    // i link passano da bing.com/news/apiclick.aspx?…&url=<indirizzo vero>
    let url = x.link; const m = /[?&]url=([^&]+)/i.exec(url); if (m) { try { url = decodeURIComponent(m[1]); } catch {} }
    return { title: x.title, url, source: x.source, snippet: x.desc, date: fmtDate(x.date) };
  }).filter(x => x.title && /^https?:/.test(x.url)).slice(0, n);
}
function ddgUrl(raw) {
  let url = raw.replace(/&amp;/g, '&');
  const u = /[?&]uddg=([^&]+)/.exec(url); if (u) url = decodeURIComponent(u[1]);
  if (url.startsWith('//')) url = 'https:' + url;
  return /^https?:\/\//.test(url) && !/duckduckgo\.com\/y\.js|ad_provider|ad_domain/.test(url) ? url : '';
}
async function searchDdg(q, n) {
  const head = { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA, 'accept-language': 'it-IT,it;q=0.9' };
  let r = await tfetch('https://html.duckduckgo.com/html/', { method: 'POST', headers: head, body: 'q=' + encodeURIComponent(q) + '&kl=it-it' }, 5000);
  let html = r.ok && r.status !== 202 ? await r.text() : '';
  const out = [];
  if (/result__a/.test(html)) {
    for (const part of html.split(/(?=<a[^>]+class="result__a")/).slice(1)) {
      if (out.length >= n) break;
      const m = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>(?:[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div|td)>)?/.exec(part);
      const url = m && ddgUrl(m[1]); if (url) out.push({ title: decodeHtml(m[2]), url, snippet: decodeHtml(m[3] || '') });
    }
    return out;
  }
  // la versione "lite" a volte risponde quando l'altra blocca
  r = await tfetch('https://lite.duckduckgo.com/lite/', { method: 'POST', headers: head, body: 'q=' + encodeURIComponent(q) + '&kl=it-it' }, 4000);
  html = r.ok && r.status !== 202 ? await r.text() : '';
  for (const part of html.split(/(?=<a[^>]+class=['"]result-link['"])/).slice(1)) {
    if (out.length >= n) break;
    const m = /<a[^>]+href=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>(?:[\s\S]*?class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>)?/.exec(part);
    const url = m && ddgUrl(m[1]); if (url) out.push({ title: decodeHtml(m[2]), url, snippet: decodeHtml(m[3] || '') });
  }
  if (!out.length) throw new Error('DuckDuckGo ha bloccato la richiesta (' + r.status + ')');
  return out;
}
// Google News (RSS, gratis e senza chiave): ottimo per notizie, risultati, fatti recenti
async function searchNews(q, n) {
  const r = await tfetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=it&gl=IT&ceid=IT:it`, { headers: { 'user-agent': UA } }, 8000);
  if (!r.ok) throw new Error('Google News ' + r.status);
  return rssItems(await r.text()).filter(x => x.title && /^https?:/.test(x.link)).slice(0, n).map(x => ({ title: x.title, url: x.link, source: x.source,
    snippet: `${x.title}${x.source ? ' (' + x.source + ')' : ''}`, text: `${x.title}${x.source ? ' — ' + x.source : ''}${x.date ? ', ' + x.date : ''}`, date: fmtDate(x.date) }));
}
// Wikipedia: sempre raggiungibile, utile per persone, luoghi, opere (non per le notizie del giorno)
async function searchWiki(q, n) {
  const r = await tfetch(`https://it.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=${Math.min(n, 3)}&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=1200`, { headers: { 'user-agent': BOT_UA } });
  if (!r.ok) throw new Error('Wikipedia ' + r.status);
  const d = await r.json();
  return Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({ title: p.title + ' — Wikipedia', url: p.fullurl, source: 'Wikipedia', snippet: p.extract || '', text: p.extract || '' }));
}
const NEWSY = /\b(notizi\w*|news|ultim[oaie]|nuov[oaie]|recent\w*|attual\w*|oggi|ieri|stamattina|stasera|domani|settimana|risultat\w*|partit\w*|classifica|prezz\w*|quotazion\w*|borsa|elezion\w*|guerra|meteo|morto|mort[ae]|arrestat\w*|annunciat\w*|uscit[oaie]|esce|escono|uscir\w*|in uscita|al cinema|202\d)\b/i;
// un risultato serve solo se contiene almeno una parola importante della domanda (Bing a volte risponde con pagine a caso)
const STOP = new Set('qual quale quali quando quanto quanti quante dove come cosa chi che sono stato stata della delle dello degli nella nelle negli sulla sulle sugli dalla dalle dagli alla alle agli questo questa quello quella ultimo ultima ultimi ultime nuovo nuova nuovi nuove oggi ieri adesso ancora sempre anche molto più fatto fare'.split(' '));
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
const keyWords = (q) => [...new Set(norm(q).split(/\s+/).filter(w => w.length > 3 && !STOP.has(w)))];
const relevant = (x, words) => { if (!words.length) return true; const t = norm(x.title + ' ' + x.snippet + ' ' + x.url); return words.some(w => t.includes(w.slice(0, Math.max(4, w.length - 2)))); };
const urlKey = (u) => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, ''); } catch { return u; } };
const recent = new Map();   // ricerche riuscite degli ultimi minuti (per isolato del Worker): meno richieste ai motori
async function webSearch(q, n, env) {
  const ck = q.toLowerCase() + '|' + n, hit = recent.get(ck);
  if (hit && Date.now() - hit.t < 10 * 60000) return { ...hit.d, cached: true };
  const errors = [], lists = [];
  const words = keyWords(q);
  const run = async (name, fn) => { try { const all = await fn(), r = all.filter(x => relevant(x, words)); if (r.length) lists.push([name, r]); else errors.push(name + (all.length ? ': risultati non pertinenti' : ': nessun risultato')); } catch (err) { errors.push(name + ': ' + (err.name === 'TimeoutError' ? 'troppo lento' : err.message)); } };
  // 1. i motori con la chiave (più affidabili), uno dopo l'altro
  if (env.BRAVE_API_KEY) await run('Brave', () => searchBrave(q, n, env.BRAVE_API_KEY));
  if (!lists.length && env.TAVILY_API_KEY) await run('Tavily', () => searchTavily(q, n, env.TAVILY_API_KEY));
  const newsy = NEWSY.test(q);
  // 2. i motori gratuiti, tutti insieme (con la chiave solo quelli delle notizie, se la domanda è d'attualità)
  const free = lists.length ? (newsy ? [['Bing News', searchBingNews], ['Google News', searchNews]] : [])
    : [['Bing', searchBing], ['Bing News', searchBingNews], ['DuckDuckGo', searchDdg], ['Google News', searchNews], ['Wikipedia', searchWiki]];
  await Promise.all(free.map(([name, fn]) => run(name, () => fn(q, n))));
  // 3. si uniscono a turno (il primo di ogni motore, poi il secondo…), le notizie prima se la domanda è d'attualità
  const order = newsy ? ['Brave', 'Tavily', 'Bing News', 'Google News', 'Bing', 'DuckDuckGo', 'Wikipedia'] : ['Brave', 'Tavily', 'Bing', 'DuckDuckGo', 'Wikipedia', 'Bing News', 'Google News'];
  lists.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  const seen = new Set(), results = [], used = new Set(), max = Math.max(n, 8);
  for (let i = 0; results.length < max && lists.some(([, r]) => i < r.length); i++)
    for (const [name, r] of lists) {
      const x = r[i]; if (!x || results.length >= max) continue;
      const k = urlKey(x.url); if (seen.has(k)) continue;
      seen.add(k); used.add(name); results.push({ ...x, engine: name });
    }
  const d = { engine: [...used].join(' + '), results, errors };
  if (results.length) { recent.set(ck, { t: Date.now(), d }); if (recent.size > 80) recent.delete(recent.keys().next().value); }
  return d;
}

// copertine e locandine (film, album, libri, serie): l'archivio di iTunes le ha quasi tutte, gratis e senza chiave.
// Wikipedia non basta: le locandine non sono immagini libere e le sue API normalmente non le restituiscono.
const ITUNES_MEDIA = { movie: 'media=movie&entity=movie', music: 'media=music&entity=album', ebook: 'media=ebook&entity=ebook', tv: 'media=tvShow&entity=tvSeason' };
// Wikipedia con pilicense=any: dà anche le immagini non libere (locandine e copertine nelle pagine dei film e degli album)
async function wikiCovers(lang, q, words) {
  const r = await tfetch(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=1000&pilicense=any`, { headers: { 'user-agent': BOT_UA } });
  if (!r.ok) throw new Error('Wikipedia ' + r.status);
  const d = await r.json();
  return Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index)
    .filter(p => p.thumbnail?.source && !/\.svg/i.test(p.thumbnail.source) && relevant({ title: p.title, snippet: '', url: '' }, words))
    .map(p => ({ url: p.thumbnail.source, title: p.title, by: 'Wikipedia', year: '' }));
}
// Deezer: copertine degli album, gratis e senza chiave
async function deezerCovers(q, words) {
  const r = await tfetch(`https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=6`, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error('Deezer ' + r.status);
  const d = await r.json();
  return (d.data || []).filter(x => x.cover_xl && relevant({ title: x.title + ' ' + (x.artist?.name || ''), snippet: '', url: '' }, words))
    .map(x => ({ url: x.cover_xl, title: x.title, by: x.artist?.name || '', year: '' }));
}
const WIKI_HINT = { movie: ' film', music: ' album', tv: ' serie televisiva', ebook: ' romanzo' }, WIKI_HINT_EN = { movie: ' film', music: ' album', tv: ' TV series', ebook: ' novel' };
async function searchCovers(q, media, errors = []) {
  const words = keyWords(q);
  const tryIt = async (name, fn) => { try { const r = await fn(); if (!r.length) errors.push(name + ': nessun risultato'); return r; } catch (err) { errors.push(name + ': ' + err.message); return []; } };
  // in parallelo: iTunes (spesso limita i server di Cloudflare), Deezer per la musica, Wikipedia in inglese e in italiano
  const [it, dz, en, itw] = await Promise.all([
    tryIt('iTunes', () => itunesCovers(q, media, errors)),
    media === 'music' || !media ? tryIt('Deezer', () => deezerCovers(q, words)) : [],
    tryIt('Wikipedia en', () => wikiCovers('en', q + (WIKI_HINT_EN[media] || ''), words)),
    tryIt('Wikipedia it', () => wikiCovers('it', q + (WIKI_HINT[media] || ''), words))]);
  // prima le pagine che sono proprio il film/album cercato e le immagini che sono locandine o copertine;
  // in fondo elenchi, colonne sonore e pagine di altro tipo
  const MEDIA_W = { movie: /\bfilm\b|\bmovie\b/, music: /\balbum\b/, tv: /\bseri[ea]\b|\bminiserie\b|\btv\b/, ebook: /\bromanzo\b|\bnovel\b|\blibro\b/ };
  const nq = norm(q).replace(/\s+/g, ' ').trim();
  const score = (x) => { const t = norm(x.title).replace(/\s+/g, ' ').trim(), f = decodeURIComponent(x.url).toLowerCase(); let v = 0;
    if (t === nq || t.replace(/ \(.*$/, '') === nq) v += 3;
    if (MEDIA_W[media]?.test(t)) v += 2;
    if (/poster|locandin|cover|copertin|teaser/.test(f)) v += 2;
    if (/^(list of|lista|elenco|filmografia|discografia)\b/.test(t)) v -= 6;
    if (media !== 'music' && /soundtrack|colonna sonora|\bost\b/.test(t + ' ' + f)) v -= 3;
    if (/logo|location|map|mappa|scene/.test(f)) v -= 2;
    return v; };
  const wiki = [...en, ...itw].map((x, i) => ({ x, i, s: score(x) })).sort((a, b) => b.s - a.s || a.i - b.i).map(o => o.x);
  const seen = new Set();
  return [...it, ...dz, ...wiki].filter(x => !seen.has(x.url) && seen.add(x.url)).slice(0, 6);
}
async function itunesCovers(q, media, errors = []) {
  const words = keyWords(q), out = [];
  for (const m of media && ITUNES_MEDIA[media] ? [media] : ['movie', 'music']) {
    for (const country of ['IT', 'US']) {
      try {
        const r = await tfetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=${country}&${ITUNES_MEDIA[m]}&limit=8`, { headers: { 'user-agent': UA } }, 3500);
        if (!r.ok) { errors.push(`iTunes ${m} ${country}: ${r.status}`); if (r.status === 429 || r.status === 403) return out; continue; }
        const d = await r.json();
        if (!d.results?.length) errors.push(`iTunes ${m} ${country}: nessun risultato`);
        for (const x of d.results || []) {
          const name = x.trackName || x.collectionName || '', art = x.artworkUrl100 || x.artworkUrl60;
          if (!art || !relevant({ title: name + ' ' + (x.artistName || ''), snippet: '', url: '' }, words)) continue;
          out.push({ url: art.replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/1000x1000bb.$2'), title: name, by: x.artistName || '', year: (x.releaseDate || '').slice(0, 4), media: m });
        }
      } catch (err) { errors.push(`iTunes ${m} ${country}: ${err.message}`); }
      if (out.length) return out.slice(0, 4);
    }
  }
  return out;
}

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
  // i link di Google News portano a una pagina che reindirizza con JavaScript: non si possono leggere
  if (/(^|\.)news\.google\.com$/.test(u.hostname)) throw new Error('pagina non leggibile');
  const r = await tfetch(u, { headers: { 'user-agent': UA, accept: 'text/html,text/plain', 'accept-language': 'it-IT,it;q=0.9' }, redirect: 'follow', cf: { cacheTtl: 600 } }, 7000);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const type = r.headers.get('content-type') || '';
  if (!/text\/html|text\/plain|xhtml/.test(type)) throw new Error('non è una pagina di testo');
  let html = '';
  const reader = r.body.getReader(), dec = new TextDecoder();
  while (html.length < 1500000) { const { done, value } = await reader.read(); if (done) break; html += dec.decode(value, { stream: true }); }
  try { reader.cancel(); } catch {}
  const title = decodeHtml((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || '');
  // la descrizione della pagina: utile quando il testo vero è caricato con JavaScript
  const meta = decodeHtml((/<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]+content=["']([^"']*)/i.exec(html) || /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:og:)?description["']/i.exec(html) || [])[1] || '');
  const body = html.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>|<br\s*\/?>/gi, '\n');
  let text = body.split('\n').map(decodeHtml).filter(l => l.length > 40).join('\n').slice(0, 12000);
  if (meta && !text.includes(meta.slice(0, 60))) text = meta + '\n' + text;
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

/* La diretta di un simposio: un Durable Object per link (classe KairosLive).
   Il "regista" (l'app che fa il simposio) entra con role=host e la sua chiave segreta k: la prima volta la chiave si
   lega alla diretta (se ne tiene solo l'impronta SHA-256), poi solo chi la conosce può scrivere. Gli spettatori (la
   pagina diretta.html) entrano con il solo id e possono solo guardare: i loro messaggi, tranne «ping», si scartano.
   La stanza conserva il verbale (titolo, esperti, interventi): chi apre il link a metà vede tutto dall'inizio.
   Tutto si cancella da solo 7 giorni dopo l'ultimo collegamento del regista. */
const LIVE_TTL = 7 * 86400000, LIVE_MAX_VIEW = 300;
const liveKey = (uid) => 'e:' + String(Math.max(0, Math.floor(+uid) || 0)).padStart(7, '0');
async function sha256(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export class KairosLive {
  constructor(state) { this.state = state; }
  async fetch(request) {
    const url = new URL(request.url), st = this.state.storage;
    const host = url.searchParams.get('role') === 'host';
    if (host) {
      const k = url.searchParams.get('k') || '';
      if (k.length < 16) return new Response('chiave del regista mancante', { status: 403 });
      const h = await sha256(k), saved = await st.get('host');
      if (saved && saved !== h) return new Response('chiave del regista sbagliata', { status: 403 });
      if (!saved) await st.put('host', h);
      // un solo regista alla volta: chi entra prende il posto del collegamento precedente
      for (const w of this.state.getWebSockets('host')) try { w.close(4000, 'sostituito'); } catch {}
      await st.setAlarm(Date.now() + LIVE_TTL);
    } else if (this.state.getWebSockets('view').length >= LIVE_MAX_VIEW) return new Response('troppi spettatori', { status: 429 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server, [host ? 'host' : 'view']);
    if (!host) try { server.send(JSON.stringify(await this.snap())); } catch {}
    this.count();
    return new Response(null, { status: 101, webSocket: client });
  }
  async snap() {
    const st = this.state.storage, [meta, list] = await Promise.all([st.get('meta'), st.list({ prefix: 'e:' })]);
    return { t: 'snap', meta: meta || null, entries: [...list.values()], cur: (await st.get('cur')) || null, viewers: this.state.getWebSockets('view').length };
  }
  // spettatori collegati: lo sanno tutti (il regista lo mostra accanto al link)
  count(gone) {
    const n = this.state.getWebSockets('view').filter(w => w !== gone).length, msg = JSON.stringify({ t: 'viewers', n });
    for (const w of this.state.getWebSockets()) if (w !== gone) try { w.send(msg); } catch {}
  }
  send(msg, tag = 'view') { for (const w of this.state.getWebSockets(tag)) try { w.send(msg); } catch {} }
  async webSocketMessage(ws, msg) {
    if (msg === 'ping') { try { ws.send('pong'); } catch {} return; }
    if (typeof msg !== 'string' || msg.length > 65536 || !this.state.getTags(ws).includes('host')) return;
    let m; try { m = JSON.parse(msg); } catch { return; }
    const st = this.state.storage;
    if (m.t === 'reset') { const h = await st.get('host'); await st.deleteAll(); if (h) await st.put('host', h); await st.setAlarm(Date.now() + LIVE_TTL); this.send(JSON.stringify(await this.snap())); return; }
    if (m.t === 'meta' && m.meta && typeof m.meta === 'object') await st.put('meta', m.meta);
    else if (m.t === 'entry' && m.e && typeof m.e === 'object') await st.put(liveKey(m.e.uid), m.e);
    else if (m.t === 'cur') await st.put('cur', { uid: m.uid, i: m.i });
    else return;
    this.send(msg);
  }
  webSocketClose(ws, code) { try { ws.close(code === 1005 ? 1000 : code, 'ciao'); } catch {} this.count(ws); }
  webSocketError(ws) { this.count(ws); }
  async alarm() { for (const w of this.state.getWebSockets()) try { w.close(4001, 'diretta scaduta'); } catch {} await this.state.storage.deleteAll(); }
}

const hits = new Map();   // limite al minuto per IP (per istanza del Worker: un freno, non una garanzia)

/* ---------- archivio dei simposi su GitHub ----------
   L'app manda qui il rapporto PDF e il resoconto in Markdown di ogni simposio concluso; il Worker li salva (un solo commit)
   nel repository GITHUB_REPO, sul ramo GITHUB_BRANCH (predefinito «simposi», creato vuoto la prima volta, così non
   tocca il codice né la pubblicazione su GitHub Pages), nella cartella «simposi». Da qualsiasi dispositivo l'app li
   elenca e li apre; si vedono anche su github.com. Il token (GITHUB_TOKEN, Secret) resta su Cloudflare. */
const ghCfg = (env) => ({ repo: env.GITHUB_REPO || 'fabb12/kairos', branch: env.GITHUB_BRANCH || 'simposi', dir: 'simposi', token: env.GITHUB_TOKEN });
async function gh(cfg, path, opt = {}) {
  const r = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, { method: opt.method || 'GET', body: opt.body ? JSON.stringify(opt.body) : undefined,
    headers: { authorization: `Bearer ${cfg.token}`, accept: opt.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'kairos-keys', ...(opt.body ? { 'content-type': 'application/json' } : {}) } });
  if (opt.raw && r.ok) return r;
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(`GitHub ${r.status}: ${d.message || 'errore'}`); e.status = r.status; throw e; }
  return d;
}
async function ghHead(cfg) {
  try { return (await gh(cfg, `/git/ref/heads/${cfg.branch}`)).object.sha; } catch (e) { if (e.status !== 404) throw e; }
  // il ramo non c'è: si crea vuoto (senza il codice dell'app), con un README
  const tree = await gh(cfg, '/git/trees', { method: 'POST', body: { tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: '# Simposi di Kairos\n\nRapporti PDF e resoconti dei simposi, salvati dall\'app nella cartella `simposi`.\n' }] } });
  const c = await gh(cfg, '/git/commits', { method: 'POST', body: { message: 'Archivio dei simposi di Kairos', tree: tree.sha, parents: [] } });
  await gh(cfg, '/git/refs', { method: 'POST', body: { ref: `refs/heads/${cfg.branch}`, sha: c.sha } });
  return c.sha;
}
const ghName = (n) => /^[\w.-]{1,120}\.(pdf|md)$/.test(String(n || '')) ? String(n) : '';
async function ghSave(cfg, files, message) {
  files = (Array.isArray(files) ? files : []).filter(f => ghName(f?.name) && typeof f.b64 === 'string' && f.b64.length < 12e6).slice(0, 4);
  if (!files.length) throw Object.assign(new Error('nessun file valido'), { status: 400 });
  const head = await ghHead(cfg), base = await gh(cfg, `/git/commits/${head}`), tree = [];
  for (const f of files) {
    const b = await gh(cfg, '/git/blobs', { method: 'POST', body: { content: f.b64, encoding: 'base64' } });
    tree.push({ path: `${cfg.dir}/${f.name}`, mode: '100644', type: 'blob', sha: b.sha });
  }
  const t = await gh(cfg, '/git/trees', { method: 'POST', body: { base_tree: base.tree.sha, tree } });
  const c = await gh(cfg, '/git/commits', { method: 'POST', body: { message: String(message || 'Simposio').slice(0, 200), tree: t.sha, parents: [head] } });
  await gh(cfg, `/git/refs/heads/${cfg.branch}`, { method: 'PATCH', body: { sha: c.sha } });
  return { ok: true, repo: cfg.repo, branch: cfg.branch, url: `https://github.com/${cfg.repo}/tree/${cfg.branch}/${cfg.dir}`, files: files.map(f => f.name) };
}
async function ghList(cfg) {
  const url = `https://github.com/${cfg.repo}/tree/${cfg.branch}/${cfg.dir}`;
  let items;
  try { items = await gh(cfg, `/contents/${cfg.dir}?ref=${encodeURIComponent(cfg.branch)}`); } catch (e) { if (e.status === 404) return { files: [], repo: cfg.repo, branch: cfg.branch, url }; throw e; }
  return { repo: cfg.repo, branch: cfg.branch, url, files: (Array.isArray(items) ? items : []).filter(x => x.type === 'file' && ghName(x.name)).map(x => ({ name: x.name, size: x.size, url: x.html_url })) };
}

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
    // le WebSocket del browser non possono avere intestazioni: per /link e /live la password arriva nell'indirizzo
    const pass = request.headers.get('x-kairos-pass') || (url.pathname === '/link' || url.pathname === '/live' ? url.searchParams.get('p') : '');
    // chi guarda una diretta non ha la password: può solo leggere, e solo la diretta di cui ha il link
    const viewer = url.pathname === '/live' && url.searchParams.get('role') !== 'host';
    if (env.ACCESS_PASSWORD && !viewer && !sameText(pass, env.ACCESS_PASSWORD)) return json({ error: 'password del server mancante o sbagliata' }, 401, origin);

    if (url.pathname === '/' || url.pathname === '/config') {
      const defaults = {};
      for (const [envName, setting] of Object.entries(DEFAULTS)) if (env[envName]) defaults[setting] = env[envName];
      // modello predefinito di ogni fornitore (es. DEFAULT_MODEL_OPENAI = gpt-6.2-sol): l'app lo usa per quel fornitore
      const models = {};
      // e del simposio (DEFAULT_SYMPOSIUM_MODEL_ANTHROPIC = claude-sonnet-5-5…): di solito più capace di quello della chat
      const symModels = {};
      for (const k of Object.keys(env)) {
        const v = typeof env[k] === 'string' ? env[k].trim() : '';
        let m = /^DEFAULT_MODEL_([A-Z]+)$/.exec(k); if (m && v) models[m[1].toLowerCase()] = v;
        m = /^DEFAULT_SYMPOSIUM_MODEL_([A-Z]+)$/.exec(k); if (m && v) symModels[m[1].toLowerCase()] = v;
      }
      if (Object.keys(models).length) defaults.models = models;
      if (Object.keys(symModels).length) defaults.symModels = symModels;
      return json({ services: Object.keys(SERVICES).filter(s => env[SERVICES[s].secret]), defaults, password: !!env.ACCESS_PASSWORD, agent: env.BRAVE_API_KEY ? 'Brave' : env.TAVILY_API_KEY ? 'Tavily' : 'Bing, DuckDuckGo, Google News, Wikipedia', link: !!env.ROOMS, live: !!env.LIVE, github: env.GITHUB_TOKEN ? ghCfg(env).repo : '' }, 200, origin);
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

    // diretta di un simposio: il regista scrive (role=host&k=…), gli spettatori guardano (solo id)
    if (url.pathname === '/live') {
      if ((request.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return json({ error: 'qui serve una WebSocket' }, 426, origin);
      if (!env.LIVE) return json({ error: 'diretta non attiva: manca il Durable Object LIVE (vedi worker/README.md)' }, 501, origin);
      const id = (url.searchParams.get('id') || '').toLowerCase();
      if (!/^[a-z0-9]{10,32}$/.test(id)) return json({ error: 'link della diretta non valido' }, 400, origin);
      const ip = request.headers.get('cf-connecting-ip') || 'x';
      if (!rateOk(ip + ':live', 60)) return json({ error: 'troppe richieste, riprova tra un minuto' }, 429, origin);
      return env.LIVE.get(env.LIVE.idFromName('diretta:' + id)).fetch(request);
    }

    // archivio dei simposi su GitHub: GET elenco, GET ?file=nome il file, POST {files: [{name, b64}], message} salva
    if (url.pathname === '/simposi') {
      if (!env.GITHUB_TOKEN) return json({ error: 'il server non ha GITHUB_TOKEN (vedi worker/README.md)' }, 404, origin);
      const ip = request.headers.get('cf-connecting-ip') || 'x';
      if (!rateOk(ip + ':github', 30)) return json({ error: 'troppe richieste, riprova tra un minuto' }, 429, origin);
      const cfg = ghCfg(env);
      try {
        if (request.method === 'POST') { const b = await request.json().catch(() => ({})); return json(await ghSave(cfg, b.files, b.message), 200, origin); }
        const file = url.searchParams.get('file');
        if (file) {
          if (!ghName(file)) return json({ error: 'nome di file non valido' }, 400, origin);
          const r = await gh(cfg, `/contents/${cfg.dir}/${encodeURIComponent(file)}?ref=${encodeURIComponent(cfg.branch)}`, { raw: true });
          return new Response(r.body, { status: 200, headers: { 'content-type': file.endsWith('.pdf') ? 'application/pdf' : 'text/markdown; charset=utf-8', ...cors(origin) } });
        }
        return json(await ghList(cfg), 200, origin);
      } catch (err) { return json({ error: err.message }, err.status === 400 ? 400 : 502, origin); }
    }

    // agente di ricerca (non usa le chiavi dei servizi a pagamento, salvo Brave/Tavily se impostate)
    if (url.pathname === '/search' || url.pathname === '/read' || url.pathname === '/cover') {
      const ip = request.headers.get('cf-connecting-ip') || 'x';
      if (!rateOk(ip + ':agent', +(env.RATE_PER_MINUTE || 120))) return json({ error: 'troppe richieste, riprova tra un minuto' }, 429, origin);
      if (!(await dailyOk(env, 'agent'))) return json({ error: 'limite giornaliero delle ricerche raggiunto' }, 429, origin);
      try {
        if (url.pathname === '/read') return json(await readPage(url.searchParams.get('url') || ''), 200, origin);
        if (url.pathname === '/cover') { const errors = []; return json({ results: await searchCovers((url.searchParams.get('q') || '').slice(0, 120), url.searchParams.get('media') || '', errors), errors }, 200, origin); }
        const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 200), n = Math.min(10, +url.searchParams.get('n') || 6);
        if (!q) return json({ error: 'manca la domanda' }, 400, origin);
        return json(await webSearch(q, n, env), 200, origin);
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
