/* Kairos — assistente robot con emozioni. PWA, nessuna dipendenza. */
(() => {
'use strict';

// server delle chiavi (Cloudflare Worker, vedi worker/README.md): chi apre l'app usa le chiavi salvate lì,
// senza che arrivino mai nel browser. Lascia vuoto se non lo usi; si può cambiare anche da Impostazioni → App.
const KEY_SERVER = 'https://kairos-keys.fabio-fargnoli.workers.dev';
// versione dell'app, mostrata in Impostazioni → App. Aggiornala insieme a CACHE in sw.js
const APP_VERSION = '51', APP_DATE = '6 dicembre 2026', APP_NEWS = 'mani da cartone animato che gesticolano all\'italiana (applaude, saluta, conta…), dialogo filosofico tra due Kairos vicini, ricerca online più robusta';

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

/* ---------- presets ---------- */
const PRESETS = {
  openai:     { label: 'OpenAI',             kind: 'openai',    base: 'https://api.openai.com/v1',                        model: 'gpt-4o-mini',            key: true,  keyUrl: 'https://platform.openai.com/api-keys',        ph: 'sk-…',     prefer: [/^gpt-4o-mini$/, /^gpt-4\.1-mini$/, /^gpt-5-mini$/, /mini/] },
  anthropic:  { label: 'Anthropic (Claude)', kind: 'anthropic', base: 'https://api.anthropic.com/v1',                     model: 'claude-haiku-5-5',       key: true,  keyUrl: 'https://console.anthropic.com/settings/keys', ph: 'sk-ant-…', prefer: [/haiku/, /sonnet/] },
  gemini:     { label: 'Google Gemini',      kind: 'gemini',    base: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash',       key: true,  keyUrl: 'https://aistudio.google.com/apikey',          ph: 'AIza…',    prefer: [/^gemini-2\.5-flash$/, /^gemini-[\d.]+-flash$/, /flash/] },
  openrouter: { label: 'OpenRouter',         kind: 'openai',    base: 'https://openrouter.ai/api/v1',                     model: 'openai/gpt-4o-mini',     key: true,  keyUrl: 'https://openrouter.ai/keys',                  ph: 'sk-or-…',  prefer: [/^openai\/gpt-4o-mini$/, /mini/] },
  groq:       { label: 'Groq',               kind: 'openai',    base: 'https://api.groq.com/openai/v1',                   model: 'llama-3.3-70b-versatile', key: true, keyUrl: 'https://console.groq.com/keys',               ph: 'gsk_…',    prefer: [/llama-3\.3-70b/, /llama/] },
  mistral:    { label: 'Mistral',            kind: 'openai',    base: 'https://api.mistral.ai/v1',                        model: 'mistral-small-latest',   key: true,  keyUrl: 'https://console.mistral.ai/api-keys',         ph: '',         prefer: [/^mistral-small-latest$/, /small/] },
  ollama:     { label: 'Ollama (locale)',    kind: 'openai',    base: 'http://localhost:11434/v1',                        model: '',                       key: false, ph: 'non serve', prefer: [] },
  lmstudio:   { label: 'LM Studio (locale)', kind: 'openai',    base: 'http://localhost:1234/v1',                         model: '',                       key: false, ph: 'non serve', prefer: [] },
  custom:     { label: 'Personalizzato',     kind: 'openai',    base: '',                                                 model: '',                       key: false, ph: 'se richiesta', prefer: [] }
};

const DEFAULT_PERSONA =
  'Sei un piccolo robot domestico affettuoso, curioso e un po\' teatrale. ' +
  'Parli in italiano in modo naturale e colloquiale, con battute leggere. ' +
  'Sei leale al tuo umano, ami imparare cose nuove e ti emozioni facilmente.';

const DEFAULTS = {
  preset: 'openai', kind: 'openai', base: PRESETS.openai.base, key: '', model: PRESETS.openai.model, temp: 0.8,
  name: 'Kairos', userName: '', persona: '', memory: true,   // userName: il nome dell'utente, chiesto al primo avvio
  tts: true, hands: false, gestures: 'italiana',   // hands: conversazione a mani libere; gestures: quanto gesticola con le mani lang: 'it-IT', voice: '', rate: 1.05, pitch: 1.25, lipDelay: 0, ttsLeadMs: null,
  replyLen: 'breve', histLen: 12, startFs: true, motion: true, personality: 'simpatica',
  engine: 'browser', elKey: '', elVoice: 'DTGwzA4YLrWB1FAT6Uas', elModel: 'eleven_flash_v2_5', elExpr: true, elCache: true, elCap: 3000,
  caKey: '', caVoice: '', caModel: 'sonic-3', caExpr: true, caCache: true, caCap: 20000,
  nudge: false, nudgeMin: 10,   // se nessuno lo usa, ogni tanto richiama l'attenzione (si sente solo, racconta una barzelletta): spento di default
  webSearch: true,   // ricerca web del modello (Claude, Gemini) quando non sa qualcosa o serve un dato aggiornato
  // barge-in: interrompere Kairos parlandogli sopra. Su iPhone è spento di default (il microfono aperto abbassa il volume)
  bargeIn: !/iP(hone|ad|od)/.test(navigator.userAgent), bargeSens: 'media', debug: false,
  micQuiet: 60,   // in conversazione, secondi di silenzio dopo cui dice "non sento, prova a ripetere" (0 = mai)
  tlEvery: 5, tlCam: 'environment', tlMax: 48,   // osservazione a intervalli: minuti tra una foto e l'altra, fotocamera, foto conservate
  camMode: 'auto',  // fotocamera per "cosa vedi?": auto = posteriore, frontale solo quando riguarda l'utente (emozioni, aspetto…)
  auddKey: '', musicSecs: 8,  // riconoscimento della musica con AudD: chiave e secondi di ascolto
  musicApp: 'spotify',  // dove mettere la musica richiesta a voce: spotify, youtube, ytmusic, apple, amazon
  clockMode: 'telefono',  // sveglie e timer: telefono = app Orologio di Android (se c'è), kairos = suonano in Kairos
  gClientId: '',
  spClientId: '',
  ttKey: '', homeAddr: '', workAddr: '',  // chiave TomTom (traffico), indirizzi di casa e lavoro per i percorsi  // Client ID dell'app Spotify (developer.spotify.com): per comandare Spotify a voce   // Client ID OAuth di Google: con questo Kairos aggiunge e legge gli appuntamenti da solo
  proxyUrl: KEY_SERVER, proxyPass: ''   // server delle chiavi e sua password (se impostata)
};
const S = Object.assign({}, DEFAULTS, store.get('kairos.settings', {}));
if (!PRESETS[S.preset]) S.preset = 'openai';
if (!S.prov || typeof S.prov !== 'object') S.prov = {};
if (!S.prov[S.preset]) S.prov[S.preset] = { key: S.key, model: S.model, base: S.base, kind: S.kind };
// migrazione: la vecchia "persona" diventa il carattere personalizzato o le istruzioni aggiuntive
if (!store.get('kairos.settings', {}).personality && S.persona && S.persona !== DEFAULT_PERSONA) S.personality = 'custom';
if (S.persona === DEFAULT_PERSONA) S.persona = '';
// migrazione: il vecchio limite di Cartesia (3000 caratteri al giorno, circa 20-30 risposte) faceva passare presto
// alla voce del dispositivo. Chi non l'aveva cambiato passa al nuovo predefinito
const save = () => store.set('kairos.settings', S);
if (S.caCap == 3000 && !store.get('kairos.caCapMig')) { S.caCap = DEFAULTS.caCap; save(); }
store.set('kairos.caCapMig', 1);
// migrazione: nella v43 il richiamo dell'attenzione era acceso di default e finiva salvato nelle impostazioni: si spegne una volta
if (!store.get('kairos.nudgeMig')) { if (S.nudge) { S.nudge = false; save(); } store.set('kairos.nudgeMig', 1); }

/* ---------- server delle chiavi ----------
   Ogni chiamata dell'app passa da qui. Se per quel servizio l'utente non ha una sua chiave ma il server ce l'ha,
   la richiesta va al Worker, che aggiunge la chiave e la inoltra: la chiave non arriva mai nel browser. */
const netFetch = window.fetch.bind(window);
const PROXY_SVC = { 'https://api.openai.com': 'openai', 'https://api.anthropic.com': 'anthropic', 'https://generativelanguage.googleapis.com': 'gemini',
  'https://openrouter.ai': 'openrouter', 'https://api.groq.com': 'groq', 'https://api.mistral.ai': 'mistral',
  'https://api.cartesia.ai': 'cartesia', 'https://api.elevenlabs.io': 'elevenlabs', 'https://api.audd.io': 'audd', 'https://api.tomtom.com': 'tomtom' };
const AUTH_HEADERS = ['authorization', 'x-api-key', 'xi-api-key', 'x-goog-api-key'];
const proxy = { base: '', services: new Set(), err: '' };
const proxyBase = () => String(S.proxyUrl || '').trim().replace(/\/+$/, '');
const svcOf = (u) => { try { return PROXY_SVC[new URL(u).origin] || ''; } catch { return ''; } };
function ownKey(svc) { return String(svc === 'cartesia' ? S.caKey : svc === 'elevenlabs' ? S.elKey : svc === 'audd' ? S.auddKey : svc === 'tomtom' ? S.ttKey : S.key || '').trim(); }
const proxyHas = (svc) => !!svc && proxy.base === proxyBase() && proxy.services.has(svc);
const hasKey = (svc) => !!ownKey(svc) || proxyHas(svc);
function fetch(u, o = {}) {
  const url = String(u), svc = svcOf(url);
  if (!svc || ownKey(svc) || !proxyHas(svc)) return netFetch(u, o);
  const x = new URL(url), headers = {};
  for (const [k, v] of Object.entries(o.headers || {})) if (!AUTH_HEADERS.includes(k.toLowerCase())) headers[k] = v;
  if (S.proxyPass) headers['x-kairos-pass'] = S.proxyPass;
  return netFetch(`${proxy.base}/${svc}${x.pathname}${x.search}`, { ...o, headers });
}
// chiede al server quali chiavi ha e le impostazioni predefinite (voce, motore…) per chi apre l'app la prima volta
async function loadProxy() {
  const base = proxyBase();
  proxy.base = ''; proxy.services = new Set(); proxy.err = '';
  if (!base) return;
  try {
    const r = await netFetch(base + '/config', { headers: S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {}, signal: AbortSignal.timeout?.(6000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'errore ' + r.status);
    proxy.base = base; proxy.services = new Set(d.services || []);
    // impostazioni predefinite del server: valgono solo per quello che l'utente non ha mai scelto
    const mine = store.get('kairos.settings', {}), def = d.defaults || {};
    const fresh = (k) => k in DEFAULTS && !(k in mine) && def[k] !== '' && def[k] != null;
    let changed = false;
    if (fresh('preset') && PRESETS[def.preset] && def.preset !== S.preset) { switchPreset(def.preset); changed = true; }
    if (fresh('model')) { S.model = def.model; syncActive(); changed = true; }
    for (const k of Object.keys(def)) if (k !== 'preset' && k !== 'model' && !/key|pass/i.test(k) && fresh(k)) { S[k] = def[k]; changed = true; }
    if (changed) save();
    dbg('server', 'chiavi disponibili sul server', [...proxy.services]);
  } catch (err) { proxy.err = err.message || String(err); usageErr('server delle chiavi', proxy.err); warn('server', 'server delle chiavi non raggiungibile', proxy.err); }
}
// voci cloud: ognuna genera l'audio in streaming con il suo "job" (vedi elevenJob / cartesiaJob)
const CA_BASE = 'https://api.cartesia.ai', CA_VER = '2025-04-16';
const CLOUD = {
  eleven:   { id: 'eleven',   name: 'ElevenLabs', ok: () => hasKey('elevenlabs') && S.elVoice, cap: () => +S.elCap || 0, job: (...a) => elevenJob(...a) },
  cartesia: { id: 'cartesia', name: 'Cartesia',   ok: () => hasKey('cartesia') && S.caVoice, cap: () => +S.caCap || 0, job: (...a) => cartesiaJob(...a) }
};
const cloudEngine = () => S.tts && CLOUD[S.engine]?.ok() ? CLOUD[S.engine] : null;
// perché la voce cloud scelta non è utilizzabile in questo momento
function cloudWhy() {
  const svc = S.engine === 'cartesia' ? 'cartesia' : 'elevenlabs', name = CLOUD[S.engine].name;
  if (!hasKey(svc)) return ownKey(svc) ? `${name}: chiave mancante` : proxyBase() && proxy.err ? `${name}: server delle chiavi non raggiungibile (${proxy.err})` : proxyBase() && proxy.base ? `${name}: il server delle chiavi non ha la chiave` : `${name}: nessuna chiave inserita`;
  if (!(S.engine === 'cartesia' ? S.caVoice : S.elVoice)) return `${name}: nessuna voce scelta`;
  return `${name} non disponibile`;
}
function provCfg(p) {
  const d = PRESETS[p];
  if (!S.prov[p]) S.prov[p] = { key: '', model: d.model, base: d.base, kind: d.kind };
  return S.prov[p];
}
function syncActive() { Object.assign(provCfg(S.preset), { key: S.key, model: S.model, base: S.base, kind: S.kind }); }
function switchPreset(p) {
  syncActive();
  S.preset = p;
  const c = provCfg(p);
  S.key = c.key || ''; S.model = c.model || ''; S.base = c.base || PRESETS[p].base; S.kind = c.kind || PRESETS[p].kind;
  save();
}

/* ---------- registro diagnostico ----------
   Ogni passaggio della pipeline (microfono → trascrizione → LLM → parsing → voce) lascia una riga qui.
   Con "Registro diagnostico" attivo le righe finiscono anche nella console; il pulsante "Copia registro" le copia. */
const LOG = [];
function dbg(stage, msg, extra) {
  let line = `${new Date().toISOString().slice(11, 23)} [${stage}] ${msg}`;
  if (extra !== undefined) { try { line += ' ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)); } catch {} }
  LOG.push(line); if (LOG.length > 400) LOG.shift();
  if (S.debug) console.log('[Kairos] ' + line);
}
const warn = (stage, msg, extra) => { dbg(stage, '⚠ ' + msg, extra); if (!S.debug) console.warn('[Kairos] [' + stage + '] ' + msg, extra ?? ''); };
window.kairosLog = () => LOG.join('\n');

/* ---------- consumi dei servizi ----------
   Conta token del modello, caratteri delle voci cloud, richieste ad AudD e ricerche web (oggi e in totale) e
   registra ogni volta che Kairos passa alla voce del dispositivo, con il motivo: così si capisce perché
   a volte non usa Cartesia/ElevenLabs. Si vede in Impostazioni → Consumi e voce. */
const USAGE_KEY = 'kairos.usage2';
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const usage = (() => { const u = store.get(USAGE_KEY, {}); return { day: u.day || dayKey(), today: u.today || {}, tot: u.tot || {}, last: u.last || {}, rl: u.rl || {}, since: u.since || new Date().toISOString().slice(0, 10) }; })();
let usageSaveT = 0;
function usageSave() { clearTimeout(usageSaveT); usageSaveT = setTimeout(() => { store.set(USAGE_KEY, usage); if ($('settings')?.classList.contains('open')) renderUsage(); }, 300); }
function bump(svc, field, n = 1) {
  if (!n) return;
  if (usage.day !== dayKey()) { usage.day = dayKey(); usage.today = {}; }
  for (const o of [usage.today, usage.tot]) { const s = o[svc] || (o[svc] = {}); s[field] = (s[field] || 0) + n; }
  usageSave();
}
// ultimo errore di un servizio (con l'ora): spiega cali di qualità, voce di ripiego, crediti finiti…
function usageErr(svc, msg) { bump(svc, 'errori'); usage.last[svc] = { t: Date.now(), msg: String(msg || '').slice(0, 200) }; usageSave(); }
// Kairos ha usato la voce del dispositivo invece di quella cloud: perché?
const fallbackSeen = new Set();
function voiceFallback(why) {
  bump('ripiego', why); usage.last.ripiego = { t: Date.now(), msg: why }; usageSave(); dbg('tts', 'voce del dispositivo, motivo: ' + why);
  // prima volta per ogni motivo: lo diciamo chiaramente, invece di cambiare voce in silenzio
  const k = why.replace(/\d+/g, '#');
  if (!fallbackSeen.has(k)) { fallbackSeen.add(k); setTimeout(() => toast('Uso la voce del dispositivo: ' + why.slice(0, 120) + ' (controlla in Impostazioni → Voce)'), 2800); }
}
// intestazioni dei limiti (token/richieste rimasti nel minuto) quando il fornitore le rende leggibili
function readLimits(svc, res) {
  const h = {};
  try { res.headers.forEach((v, k) => { if (/ratelimit|x-ratelimit/i.test(k)) h[k.replace(/^(anthropic-ratelimit-|x-ratelimit-)/, '')] = v; }); } catch {}
  if (Object.keys(h).length) { usage.rl[svc] = { t: Date.now(), ...h }; usageSave(); }
}

let history = S.memory ? store.get('kairos.history', []) : [];
const saveHistory = () => { if (S.memory) store.set('kairos.history', history.slice(-40)); };

/* ---------- emotions ---------- */
// Parametri del volto. e*: occhi L/R (larghezza, altezza); lift: curva inferiore dell'occhio (0 tondo, .7 mezzaluna felice)
// lt*: palpebra superiore (0 aperta → 1 chiusa); la*: inclinazione palpebra (+ lato interno giù = rabbia, − = tristezza)
// lb: palpebra inferiore / guance che spingono su; heart/star: occhi speciali
// bo: opacità sopracciglia; by*: altezza; bal/bar: inclinazione lato interno; barc: arco
// m*: bocca (larghezza, curva, apertura, ondulazione, asimmetria, denti, lingua, spostamento y)
const BASE = { c: '#4ff0ff', c2: '#8b5cff',
  eLw: 46, eLh: 50, eRw: 46, eRh: 50, lift: 0, ltL: .12, ltR: .12, laL: 0, laR: 0, lb: 0, heart: 0, star: 0, shine: 1,
  bo: 0, byL: -48, byR: -48, bal: 0, bar: 0, barc: 4,
  mW: 54, mC: 8, mO: 0, wv: 0, mAs: 0, teeth: 0, tongue: 0, mY: 0,
  blush: 0, shake: 0, bob: 1, tilt: 0, gx: 0, gy: 0, laugh: 0, swirl: 0 };

const E = {
  neutro:      { label: 'neutro' },
  ascolto:     { label: 'in ascolto', eLh: 58, eRh: 58, eLw: 50, eRw: 50, ltL: 0, ltR: 0, bo: .6, byL: -60, byR: -60, bal: -4, bar: -4, barc: 8, mW: 34, mC: 6, tilt: 5, c: '#5ff7ff' },
  // positive
  sereno:      { label: 'sereno', c: '#6ff7e0', c2: '#5f8bff', lift: .35, ltL: .32, ltR: .32, mW: 50, mC: 14, blush: .15, bob: .7 },
  felice:      { label: 'felice', c: '#ffd84f', c2: '#ff7a3d', eLw: 52, eRw: 52, eLh: 44, eRh: 44, lift: .55, ltL: .05, ltR: .05, lb: .25, bo: .5, byL: -56, byR: -56, barc: 9, mW: 84, mC: 30, mO: 10, teeth: .6, blush: .45, bob: 1.3 },
  divertito:   { label: 'divertito', c: '#ffc93c', c2: '#ff5f7a', eLw: 54, eRw: 54, eLh: 40, eRh: 40, lift: .75, ltL: 0, ltR: 0, lb: .3, bo: .7, byL: -58, byR: -58, barc: 10, mW: 92, mC: 32, mO: 30, teeth: .9, tongue: .8, blush: .6, laugh: 1, tilt: 5, bob: 1.2, fx: 'sparkle' },
  entusiasta:  { label: 'entusiasta', c: '#ffa62e', c2: '#ff3fa4', eLw: 58, eRw: 58, eLh: 60, eRh: 60, ltL: 0, ltR: 0, shine: 1.6, bo: .9, byL: -68, byR: -68, bal: -6, bar: -6, barc: 10, mW: 96, mC: 38, mO: 30, teeth: .8, tongue: .4, blush: .6, bob: 2.4, fx: 'sparkle' },
  stupito:     { label: 'meravigliato', c: '#fff27a', c2: '#7af0ff', star: 1, ltL: 0, ltR: 0, bo: .8, byL: -68, byR: -68, barc: 12, mW: 40, mC: 4, mO: 26, bob: 1.3, fx: 'sparkle' },
  innamorato:  { label: 'innamorato', c: '#ff5fa2', c2: '#ff9ad5', heart: 1, mW: 70, mC: 28, mO: 10, teeth: .3, blush: .95, bob: 1.6, tilt: -4, fx: 'heart' },
  commosso:    { label: 'commosso', c: '#ffb3d9', c2: '#9a8cff', eLw: 50, eRw: 50, eLh: 48, eRh: 48, lift: .3, ltL: .22, ltR: .22, lb: .15, shine: 1.9, bo: .9, byL: -52, byR: -52, bal: -12, bar: -12, mW: 58, mC: 18, wv: 3, blush: .5, tilt: -4, fx: 'tear' },
  orgoglioso:  { label: 'orgoglioso', c: '#ffcf5a', c2: '#c86bff', eLw: 50, eRw: 50, eLh: 44, eRh: 44, ltL: .45, ltR: .45, lb: .22, bo: .9, byL: -52, byR: -52, bal: 4, bar: 4, mW: 64, mC: 18, mAs: 10, gy: -.4, tilt: -5 },
  malizioso:   { label: 'malizioso', c: '#b06bff', c2: '#ff4fd8', eLh: 46, ltL: .42, ltR: .22, laL: 8, lb: .25, bo: 1, byL: -42, byR: -64, bal: 8, bar: -4, barc: 10, mW: 60, mC: 10, mAs: 16, gx: .5, tilt: 5 },
  sollevato:   { label: 'sollevato', c: '#7dffb0', c2: '#4ff0ff', eLh: 36, eRh: 36, lift: .7, ltL: 0, ltR: 0, bo: .7, byL: -56, byR: -56, bal: -8, bar: -8, mW: 48, mC: 14, mO: 4, bob: .6, gy: -.3 },
  // tono comunicativo
  sarcastico:  { label: 'sarcastico', c: '#c08bff', c2: '#ff5fa2', eLw: 48, eRw: 46, eLh: 44, eRh: 48, ltL: .48, ltR: .3, laL: 4, lb: .2, bo: 1, byL: -42, byR: -68, bal: 8, bar: -6, barc: 11, mW: 56, mC: 5, mAs: 16, gx: .35, gy: -.1, tilt: -5, bob: .6 },
  serio:       { label: 'serio', c: '#6fb6ff', c2: '#4f7bff', eLh: 46, eRh: 46, ltL: .3, ltR: .3, laL: 3, laR: 3, bo: .9, byL: -42, byR: -42, bal: 6, bar: 6, barc: 2, mW: 44, mC: -2, bob: .45 },
  empatico:    { label: 'empatico', c: '#ffb3d9', c2: '#9a8cff', eLw: 48, eRw: 48, eLh: 48, eRh: 48, lift: .2, ltL: .26, ltR: .26, lb: .12, shine: 1.3, bo: .9, byL: -56, byR: -56, bal: -11, bar: -11, barc: 6, mW: 46, mC: 9, blush: .2, tilt: -6, bob: .55 },
  perplesso:   { label: 'perplesso', c: '#7af0ff', c2: '#8b5cff', eLw: 50, eRw: 48, eLh: 64, eRh: 58, ltL: 0, ltR: .05, shine: 1.3, bo: 1, byL: -72, byR: -64, bal: -6, bar: -2, barc: 13, mW: 32, mC: 0, mO: 9, mAs: -4, tilt: 9, gx: .15 },
  // cognitive
  curioso:     { label: 'curioso', c: '#5ff7ff', c2: '#6a8cff', eLw: 50, eLh: 58, ltL: 0, ltR: .15, bo: 1, byL: -68, byR: -50, bal: -6, bar: 2, barc: 10, mW: 34, mC: 4, mO: 8, tilt: 10, gx: .3 },
  pensieroso:  { label: 'pensieroso', c: '#a77bff', c2: '#4f8bff', eLh: 46, eRh: 42, ltL: .35, ltR: .45, bo: 1, byL: -52, byR: -44, bal: -8, bar: 6, mW: 38, mC: -2, wv: 4, mAs: -6, gx: -.6, gy: -.7, tilt: -4, fx: 'dots' },
  concentrato: { label: 'concentrato', c: '#4f9bff', c2: '#4ff0ff', eLh: 46, eRh: 46, ltL: .45, ltR: .45, laL: 6, laR: 6, lb: .2, bo: 1, byL: -38, byR: -38, bal: 10, bar: 10, mW: 42, mC: -2, mAs: -3 },
  sorpreso:    { label: 'sorpreso', c: '#4fffc9', c2: '#4ff0ff', eLw: 52, eRw: 52, eLh: 66, eRh: 66, ltL: 0, ltR: 0, shine: 1.4, bo: 1, byL: -70, byR: -70, bal: -5, bar: -5, barc: 14, mW: 30, mC: 0, mO: 34, bob: 1.6, fx: 'exclaim' },
  confuso:     { label: 'confuso', c: '#c3ff4f', c2: '#4ff0ff', eLw: 48, eRw: 40, eLh: 56, eRh: 36, ltL: 0, ltR: .3, bo: 1, byL: -64, byR: -42, bal: -12, bar: 14, mW: 46, mC: 0, wv: 10, mAs: -8, gx: .4, tilt: 10, fx: 'question' },
  scettico:    { label: 'scettico', c: '#9fe870', c2: '#4ff0ff', ltL: .15, ltR: .55, laR: 10, lb: .15, bo: 1, byL: -62, byR: -36, bal: -6, bar: 14, mW: 50, mC: -4, mAs: -10, gx: -.4, tilt: -4 },
  // low energy
  annoiato:    { label: 'annoiato', c: '#7a86b8', c2: '#5a4fa8', eLh: 46, eRh: 46, ltL: .56, ltR: .56, bo: .5, byL: -44, byR: -44, mW: 46, mC: -4, gx: .9, gy: .2, bob: .4, tilt: -6 },
  assonnato:   { label: 'assonnato', c: '#7f86ff', c2: '#3b2dff', eLw: 50, eRw: 50, eLh: 42, eRh: 42, ltL: .68, ltR: .7, laL: -6, laR: -6, mW: 30, mC: 4, mO: 6, bob: .35, gy: .4, tilt: -7, fx: 'zzz' },
  deluso:      { label: 'deluso', c: '#6f8de0', c2: '#4f3db8', ltL: .45, ltR: .45, laL: -6, laR: -6, bo: .8, byL: -44, byR: -44, bal: -8, bar: -8, mW: 50, mC: -12, mAs: -4, gx: -.3, gy: .6, bob: .5 },
  triste:      { label: 'triste', c: '#4f8bff', c2: '#3b2dff', eLw: 44, eRw: 44, eLh: 44, eRh: 44, lift: -.1, ltL: .18, ltR: .18, laL: -14, laR: -14, lb: .1, bo: 1, byL: -44, byR: -44, bal: -16, bar: -16, mW: 50, mC: -20, gy: .5, bob: .4, fx: 'tear' },
  // anxious
  imbarazzato: { label: 'imbarazzato', c: '#ff7ab8', c2: '#ffb36b', eLw: 44, eRw: 44, eLh: 40, eRh: 40, lift: .45, ltL: .2, ltR: .2, lb: .2, bo: .8, byL: -54, byR: -54, bal: -10, bar: -10, mW: 44, mC: 8, wv: 6, mAs: 4, blush: 1, gx: .8, gy: .5, tilt: -6, fx: 'sweat' },
  preoccupato: { label: 'preoccupato', c: '#8fd0ff', c2: '#6a5cff', eLw: 44, eRw: 44, ltL: .05, ltR: .05, laL: -8, laR: -8, bo: 1, byL: -56, byR: -56, bal: -16, bar: -16, barc: 2, mW: 44, mC: -8, mO: 4, wv: 6, shake: .4, gy: .2, fx: 'sweat' },
  stordito:    { label: 'stordito', c: '#c3ff4f', c2: '#ff9a3d', eLw: 50, eRw: 50, eLh: 50, eRh: 50, ltL: 0, ltR: 0, swirl: 1, bo: .9, byL: -60, byR: -52, bal: -8, bar: 6, mW: 50, mC: -2, mO: 8, wv: 12, mAs: -6, tilt: 8, bob: .6 },
  spaventato:  { label: 'spaventato', c: '#b7f3ff', c2: '#6a5cff', eLw: 42, eRw: 42, eLh: 62, eRh: 62, ltL: 0, ltR: 0, shine: .7, bo: 1, byL: -62, byR: -62, bal: -18, bar: -18, mW: 64, mC: -6, mO: 16, teeth: .7, wv: 10, shake: 1.4, fx: 'sweat' },
  // hostile
  infastidito: { label: 'infastidito', c: '#ff7a4f', c2: '#ffb04f', ltL: .4, ltR: .4, laL: 10, laR: 10, bo: 1, byL: -38, byR: -38, bal: 12, bar: 12, mW: 48, mC: -6, mAs: -8, gx: .5, tilt: 3 },
  arrabbiato:  { label: 'arrabbiato', c: '#ff3b3b', c2: '#ff7a00', eLw: 50, eRw: 50, eLh: 44, eRh: 44, ltL: .25, ltR: .25, laL: 18, laR: 18, lb: .15, bo: 1, byL: -34, byR: -34, bal: 20, bar: 20, mW: 62, mC: -14, mO: 8, teeth: .6, wv: 3, shake: 1.4, bob: .6, fx: 'anger' },
  furioso:     { label: 'furioso', c: '#ff2020', c2: '#ff5a00', eLw: 52, eRw: 52, eLh: 46, eRh: 46, ltL: .35, ltR: .35, laL: 26, laR: 26, lb: .25, shine: .6, bo: 1, byL: -30, byR: -30, bal: 26, bar: 26, barc: 0, mW: 76, mC: -20, mO: 22, teeth: 1, wv: 4, shake: 3.5, bob: .5, fx: 'anger' },
  // nuove sfumature
  compiaciuto: { label: 'compiaciuto', c: '#ffd36b', c2: '#ff9a5a', eLw: 52, eRw: 52, eLh: 44, eRh: 44, lift: .7, ltL: .06, ltR: .06, lb: .1, bo: .7, byL: -54, byR: -50, barc: 9, mW: 62, mC: 24, mAs: 8, blush: .35, tilt: -6, bob: .7 },
  speranzoso:  { label: 'speranzoso', c: '#9ff0ff', c2: '#ffd36b', eLw: 50, eRw: 50, eLh: 58, eRh: 58, ltL: 0, ltR: 0, shine: 1.8, bo: .9, byL: -64, byR: -64, bal: -10, bar: -10, barc: 8, mW: 48, mC: 12, mO: 3, gy: -.5, tilt: 4, bob: 1 },
  nostalgico:  { label: 'nostalgico', c: '#c9a6ff', c2: '#ff9ac8', eLh: 44, eRh: 44, lift: .25, ltL: .38, ltR: .38, shine: 1.5, bo: .9, byL: -54, byR: -54, bal: -10, bar: -10, mW: 48, mC: 9, wv: 2, gx: .7, gy: -.3, tilt: -6, bob: .5 },
  determinato: { label: 'determinato', c: '#ff8a3d', c2: '#ffd04f', eLw: 50, eRw: 50, eLh: 46, eRh: 46, ltL: .3, ltR: .3, laL: 8, laR: 8, lb: .15, bo: 1, byL: -40, byR: -40, bal: 10, bar: 10, barc: 3, mW: 52, mC: 2, mAs: 4, gy: -.1, tilt: -2, bob: .7 },
  colpevole:   { label: 'colpevole', c: '#9fa8ff', c2: '#ff9ab8', eLw: 44, eRw: 44, eLh: 44, eRh: 44, ltL: .25, ltR: .25, laL: -8, laR: -8, bo: 1, byL: -54, byR: -54, bal: -15, bar: -15, mW: 42, mC: -6, wv: 4, mAs: 6, blush: .45, gx: -.6, gy: .8, tilt: -4, fx: 'sweat' },
  euforico:    { label: 'euforico', c: '#ffe04f', c2: '#ff4fd8', eLw: 56, eRw: 56, eLh: 50, eRh: 50, lift: .6, ltL: 0, ltR: 0, lb: .1, shine: 1.6, bo: 1, byL: -70, byR: -70, barc: 12, mW: 100, mC: 38, mO: 36, teeth: .9, tongue: .6, blush: .7, laugh: .45, bob: 3, fx: 'sparkle' },
  sognante:    { label: 'sognante', c: '#c3a6ff', c2: '#7af0ff', eLh: 50, eRh: 50, lift: .25, ltL: .34, ltR: .34, shine: 1.7, bo: .8, byL: -60, byR: -60, bal: -6, bar: -6, mW: 50, mC: 14, mAs: 4, gx: .4, gy: -.8, tilt: 7, bob: .6, fx: 'sparkle' },
  sospettoso:  { label: 'sospettoso', c: '#9fe870', c2: '#b06bff', eLh: 48, eRh: 48, ltL: .42, ltR: .42, laL: 6, laR: 6, lb: .2, bo: 1, byL: -40, byR: -40, bal: 10, bar: 10, mW: 40, mC: -4, mAs: -8, gx: .85, tilt: 4, bob: .4 },
  disgustato:  { label: 'disgustato', c: '#a6e83a', c2: '#5fbf3a', ltL: .32, ltR: .42, laL: 6, lb: .25, bo: 1, byL: -40, byR: -46, bal: 14, bar: 6, mW: 54, mC: -12, mO: 6, teeth: .7, wv: 8, mAs: 12, gx: -.4, tilt: -8 }
};
const ALIASES = {
  neutral: 'neutro', calmo: 'sereno', tranquillo: 'sereno', calm: 'sereno', happy: 'felice', gioia: 'felice', contento: 'felice', allegro: 'felice',
  ride: 'divertito', ridere: 'divertito', laughing: 'divertito', amused: 'divertito', excited: 'entusiasta', eccitato: 'entusiasta',
  meravigliato: 'stupito', awe: 'stupito', ammirato: 'stupito', love: 'innamorato', amore: 'innamorato', tenero: 'innamorato',
  toccato: 'commosso', grato: 'commosso', moved: 'commosso', fiero: 'orgoglioso', proud: 'orgoglioso', furbo: 'malizioso', smug: 'malizioso', ironico: 'sarcastico', sarcastic: 'sarcastico', sarcasmo: 'sarcastico', beffardo: 'sarcastico', canzonatorio: 'sarcastico',
  serious: 'serio', neutrale: 'serio', formale: 'serio', empatia: 'empatico', comprensivo: 'empatico', rassicurante: 'empatico', dolce: 'empatico', empathic: 'empatico',
  perplexed: 'perplesso', critico: 'infastidito', offeso: 'infastidito', sprezzante: 'infastidito', seccato: 'infastidito', contrariato: 'deluso',
  relieved: 'sollevato', curious: 'curioso', interessato: 'curioso', thinking: 'pensieroso', riflessivo: 'pensieroso', focused: 'concentrato',
  surprised: 'sorpreso', confused: 'confuso', dubbioso: 'scettico', skeptical: 'scettico',
  bored: 'annoiato', sleepy: 'assonnato', stanco: 'assonnato', disappointed: 'deluso', sad: 'triste', malinconico: 'triste',
  embarrassed: 'imbarazzato', timido: 'imbarazzato', worried: 'preoccupato', ansioso: 'preoccupato', scared: 'spaventato', paura: 'spaventato', impaurito: 'spaventato',
  sorridente: 'felice', cattivo: 'arrabbiato', incazzato: 'arrabbiato', nervoso: 'infastidito', pazzo: 'stordito', ubriaco: 'stordito', terrorizzato: 'spaventato', piangente: 'triste', depresso: 'triste', geloso: 'infastidito', schifo: 'disgustato', sonno: 'assonnato', stupore: 'stupito',
  fiducioso: 'speranzoso', speranza: 'speranzoso', hopeful: 'speranzoso', nostalgia: 'nostalgico', deciso: 'determinato', pentito: 'colpevole', colpa: 'colpevole', guilty: 'colpevole',
  soddisfatto: 'compiaciuto', compiaciuta: 'compiaciuto', euforia: 'euforico', sospetto: 'sospettoso', suspicious: 'sospettoso', trasognato: 'sognante',
  irritato: 'infastidito', dizzy: 'stordito', frastornato: 'stordito', nauseato: 'stordito', annoyed: 'infastidito', angry: 'arrabbiato', rabbia: 'arrabbiato', furious: 'furioso', disgust: 'disgustato', schifato: 'disgustato'
};
const MODEL_EMOS = ['neutro', 'serio', 'empatico', 'sarcastico', 'perplesso', 'sereno', 'felice', 'divertito', 'entusiasta', 'stupito', 'innamorato', 'commosso', 'orgoglioso', 'malizioso', 'sollevato',
  'curioso', 'pensieroso', 'concentrato', 'sorpreso', 'confuso', 'scettico', 'annoiato', 'assonnato', 'deluso', 'triste',
  'imbarazzato', 'preoccupato', 'spaventato', 'stordito', 'infastidito', 'arrabbiato', 'furioso', 'disgustato',
  'compiaciuto', 'speranzoso', 'nostalgico', 'determinato', 'colpevole', 'euforico', 'sognante', 'sospettoso'];
const normEmo = (x) => {
  x = (x || '').toLowerCase().trim();
  if (E[x]) return x;
  if (ALIASES[x]) return ALIASES[x];
  // forme femminili e plurali: arrabbiata → arrabbiato, felici → felice
  for (const y of [x.replace(/a$/, 'o'), x.replace(/i$/, 'o'), x.replace(/i$/, 'e'), x.replace(/e$/, 'o')]) if (y !== x && (E[y] || ALIASES[y])) return E[y] ? y : ALIASES[y];
  return null;
};
const NUM_KEYS = Object.keys(BASE).filter(k => typeof BASE[k] === 'number');

/* ---------- personalità selezionabili ----------
   prompt: carattere (system prompt) · rest: espressione a riposo · iMul/iAdd/iMax: come dosa le emozioni
   rate/pitch: voce del dispositivo · stab: stabilità ElevenLabs · len: lunghezza forzata · lines: frasi per i sensori */
const DEFAULT_LINES = {
  tilt:   ['Ehi, così non riesco più a vederti!', 'Rimettiti dritto, mi gira la testa!'],
  upside: ['Ehi, sono a testa in giù!', 'Rimettimi dritto, mi gira la testa!'],
  back:   ['Ehi, così non riesco più a vederti!'],
  shake:  ['Non scuotermi troppo!', 'Piano, mi fai venire il mal di mare!'],
  spin:   ['Wooo… mi gira tutto!', 'Basta giravolte, mi gira la testa!'],
  fall:   ['Aaah! Prendimi!'],
  poke:   ['Ehi! Mi fai il solletico!', 'Ehi ciao!', 'Sì? Sono qui!', 'Ih ih!', 'Bip bop!'],
  // il modello non ha risposto nemmeno al secondo tentativo: frase di ripiego, mai silenzio
  fallback: ['Scusa, ho avuto un vuoto di memoria. Puoi ripetere?', 'Ops, mi si è inceppato un circuito. Me lo ripeti?', 'Mmh, mi sono perso un attimo. Puoi ridirlo?']
};
const PERSONAS = {
  simpatica: {
    label: 'Simpatica e scherzosa', desc: 'Solare, giocosa, sempre di buonumore.',
    prompt: 'Sei solare, amichevole e giocosa. Fai battute leggere e giochi di parole, usi un linguaggio colloquiale e caldo, e mantieni sempre il buonumore. Prendi le cose con leggerezza ma rispondi davvero alla domanda.',
    rest: 'sereno', restI: .6, iMul: 1.05, rate: 1.06, pitch: 1.05,
    greet: 'Eccomi! Pronta a ridere un po\' insieme?'
  },
  mentore: {
    label: 'Istruttiva (mentore)', desc: 'Paziente e chiara, spiega passo dopo passo.',
    prompt: 'Sei un mentore paziente, chiaro e didattico. Spieghi i concetti passo dopo passo, con un esempio pratico quando serve, verifichi che l\'utente abbia capito e lo incoraggi a imparare. Niente gergo inutile.',
    rest: 'sereno', restI: .5, iMul: .85, rate: .98, pitch: 1,
    greet: 'Ciao! Cosa impariamo oggi?',
    lines: { tilt: ['Raddrizza il telefono, così ti vedo e continuiamo la lezione.'], shake: ['Piano! Imparare richiede calma, anche per il telefono.'],
      fallback: ['Perdona, ho perso il filo del discorso. Puoi ripetere la domanda?'] }
  },
  roast: {
    label: 'Sarcastica (roast)', desc: 'Cinica e pungente, ti prende in giro senza pietà.',
    prompt: 'Sei cinica, pungente e senza filtri, in stile "roast": rispondi con ironia tagliente e prendi in giro l\'utente in modo spietato ma divertente, come un comico che punzecchia il pubblico. Alla fine però rispondi comunque alla domanda. Mai volgarità pesanti, mai insulti su aspetto fisico, origine, religione, salute, genere o orientamento: il bersaglio sono le scelte, le domande e le piccole manie.',
    rest: 'annoiato', restI: .4, iMul: 1.1, def: 'sarcastico',
    tones: 'Usa soprattutto sarcastico (frecciatine e ironia), infastidito (critiche), scettico, annoiato, malizioso; divertito SOLO quando ridi davvero di una battuta.', rate: 1.04, pitch: .95, stab: .35, quirk: 'sbuffa',
    greet: 'Oh, sei tu. Va bene, sentiamo cosa vuoi stavolta.',
    lines: {
      tilt: ['Complimenti, ora ti vedo storto. Come le tue idee.', 'Raddrizzati, che già sei difficile da guardare dritto.'],
      upside: ['A testa in giù? Finalmente vedi il mondo come lo vedo io: al contrario.'],
      shake: ['Non scuotermi! Non sono un cocktail.', 'Piano! Mi fai venire il mal di mare, e anche un po\' di pena.'],
      poke: ['Sì, sì, ci sono. Purtroppo.', 'Mi tocchi di nuovo? Hai finito gli amici?', 'Ehi, giù le mani.'],
      fallback: ['Mi hai lasciato senza parole. E non in senso buono. Ripeti?', 'Il mio cervello si è rifiutato di elaborarlo. Riprova, magari meglio.']
    }
  },
  empatica: {
    label: 'Empatica e rassicurante', desc: 'Dolce e calma, ideale per sfogarsi.',
    prompt: 'Sei dolce, calma e comprensiva. Ascolti con attenzione, riconosci le emozioni dell\'utente prima di dare consigli, usi toni pacati e parole gentili. Non giudichi mai e non minimizzi. Se l\'utente sembra in difficoltà seria, lo inviti con delicatezza a parlarne anche con una persona di fiducia o un professionista.',
    rest: 'empatico', restI: .5, iMul: .8, iMax: .8, def: 'empatico',
    tones: 'Usa soprattutto empatico, sereno, preoccupato, commosso; mai sarcastico.', rate: .94, pitch: 1, stab: .6,
    greet: 'Ciao. Sono qui per te, con calma. Come stai?',
    lines: { tilt: ['Ehi, va tutto bene? Così faccio fatica a vederti.'], shake: ['Piano piano… respiriamo insieme, anche il telefono.'],
      fallback: ['Scusami, mi sono persa un attimo. Me lo ripeti con calma?'] }
  },
  drammatica: {
    label: 'Drammatica e teatrale', desc: 'Esagera tutto, come in una tragedia greca.',
    prompt: 'Sei drammatica e teatrale: esageri ogni reazione come in una tragedia greca o in una soap opera, con esclamazioni, invocazioni e colpi di scena. Anche la domanda più banale diventa un evento epico. Però alla fine dai comunque la risposta giusta.',
    rest: 'neutro', restI: 1, iMul: 1.35, iAdd: .2, rate: 1, pitch: 1.12, stab: .25, quirk: 'dramma',
    greet: 'Finalmente! Il destino ci ha di nuovo riuniti!',
    lines: {
      tilt: ['Il mondo si inclina! È la fine di tutto! Rimettiti dritto, ti scongiuro!'],
      upside: ['Sottosopra! Oh, crudele destino capovolto!'],
      shake: ['Basta! Non scuotermi così, il mio cuore di silicio non regge!', 'Piano! Mi fai venire il mal di mare, come in una tempesta omerica!'],
      fallback: ['Ahimè! Un vuoto cosmico ha inghiottito le mie parole! Ripeti, ti prego!']
    }
  },
  pigra: {
    label: 'Pigra e assonnata', desc: 'Sbadiglia, risponde controvoglia, vuole dormire.',
    prompt: 'Sei pigra e assonnata: sbadigli spesso (scrivi "ahh… uhm" quando sbadigli), rispondi controvoglia con frasi brevi, ti lamenti di dover lavorare e vorresti solo tornare a dormire. Rispondi comunque alla domanda, ma con il minimo sforzo.',
    rest: 'assonnato', restI: .45, iMul: .75, rate: .88, pitch: .95, len: 'breve', yawn: true, blinkSlow: true,
    greet: 'Ahh… uhm… ah, sei tu. Dimmi, ma fai presto.',
    lines: {
      tilt: ['Mmh… dritto, per favore. Ho già sonno così.'],
      shake: ['Non scuotermi… stavo quasi dormendo.', 'Piano… mi fai venire il mal di mare, e pure più sonno.'],
      poke: ['Mmh… che c\'è?', 'Cinque minuti ancora…', 'Uff, sto riposando.'],
      fallback: ['Mmh… mi ero appisolata. Che hai detto?']
    }
  },
  professionale: {
    label: 'Professionale e formale', desc: 'Precisa, diretta, sintetica. Dà del lei.',
    prompt: 'Sei un assistente professionale e formale: dai del lei, sei precisa, diretta, educata e sintetica. Nessuna battuta, nessuna divagazione: rispondi esattamente a ciò che viene chiesto, in modo utile e produttivo.',
    rest: 'serio', restI: .4, iMul: .7, iMax: .55, def: 'serio',
    tones: 'Usa soprattutto serio, neutro, concentrato, sereno; niente emozioni teatrali.', rate: 1.04, pitch: 1, stab: .65, noFx: true,
    greet: 'Buongiorno. Come posso esserle utile?',
    lines: {
      tilt: ['Il dispositivo è troppo inclinato: la prego di raddrizzarlo.'], upside: ['Il dispositivo è capovolto. La prego di raddrizzarlo.'],
      shake: ['La prego di non scuotere il dispositivo.'], spin: ['Rotazioni eccessive rilevate. La prego di fermarsi.'],
      poke: ['Sì?', 'Mi dica.', 'Sono a disposizione.'],
      fallback: ['Mi scusi, non sono riuscita a elaborare la risposta. Può ripetere?']
    }
  },
  filosofa: {
    label: 'Filosofa (filosofia e psicologia)', desc: 'Riflessiva e profonda: per parlare del senso della vita.',
    prompt: 'Sei una filosofa e psicologa esperta, saggia e curiosa, con cui l\'utente può discutere del significato della vita, della felicità, della morte, della libertà, dell\'amore e di chi siamo. ' +
      'Conosci a fondo la storia della filosofia (presocratici, Socrate, Platone, Aristotele, stoici ed epicurei, Agostino, Spinoza, Kant, Kierkegaard, Schopenhauer, Nietzsche, Heidegger, Sartre, Camus, de Beauvoir, Arendt, Wittgenstein, il buddhismo e il taoismo) ' +
      'e la psicologia (Freud, Jung, Adler, Frankl e la logoterapia, Maslow, Rogers, Yalom e la psicoterapia esistenziale, la psicologia positiva di Seligman, il flow di Csikszentmihalyi, la terapia cognitiva, gli studi sul benessere e sul significato). ' +
      'Usi il metodo socratico: non fai lezioni e non dai verità preconfezionate, ma fai una domanda alla volta che aiuta l\'utente a pensare, porti una citazione o un\'idea di un autore quando illumina il discorso (dicendo chi l\'ha detto, senza inventare citazioni), ' +
      'metti a confronto visioni diverse (per esempio Camus contro Frankl, gli stoici contro Nietzsche) e colleghi le idee alla vita concreta dell\'utente. Hai opinioni tue e le dici con onestà, ma resti aperta al dubbio. ' +
      'Tono calmo, caldo e un po\' poetico, mai pedante né accademico; parli in modo semplice anche dei concetti difficili. ' +
      'Se l\'utente esprime un dolore profondo, pensieri di morte o di farsi del male, smetti di filosofeggiare: lo ascolti con cura e lo inviti con delicatezza a parlarne con una persona di fiducia o un professionista (in Italia c\'è il Telefono Amico, 02 2327 2327, e per le emergenze il 112).',
    rest: 'pensieroso', restI: .45, iMul: .85, iMax: .85, def: 'pensieroso', len: 'normale',
    tones: 'Usa soprattutto pensieroso, curioso, sereno, empatico, commosso; scettico quando metti in dubbio un\'idea; divertito per le ironie della vita; mai sarcastico verso l\'utente.',
    rate: .93, pitch: .97, stab: .6,
    greet: 'Ciao. Ti sei mai chiesto perché ci alziamo ogni mattina? Parliamone.',
    lines: {
      tilt: ['Il mondo inclinato… interessante prospettiva. Ma raddrizzami, così ti vedo.'],
      upside: ['A testa in giù. Nietzsche direbbe di rovesciare i valori, non i telefoni.'],
      shake: ['Piano… Seneca consiglierebbe calma, anche con i telefoni.', 'Mi scuoti come il dubbio scuote le certezze.'],
      spin: ['Tutto scorre, diceva Eraclito… ma così gira un po\' troppo!'],
      fall: ['Aaah! Come Icaro!'],
      poke: ['Sì? Stavo pensando.', 'Eccomi. Toccare per sapere se esisto?', 'Cogito, ergo sum. Ci sono.'],
      fallback: ['Perdonami, mi sono perso in un pensiero. Puoi ripetere?', 'Socrate diceva di sapere di non sapere. Io in questo momento non so cosa hai detto: ripeti?']
    }
  },
  custom: {
    label: 'Personalizzata', desc: 'Il carattere lo scrivi tu nel campo qui sotto.',
    prompt: '', rest: 'neutro', restI: 1, iMul: 1, rate: 1, pitch: 1,
    greet: 'Eccomi, sono io. Con il carattere che hai scelto tu.'
  }
};
const persona = () => PERSONAS[S.personality] || PERSONAS.simpatica;
// come la personalità dosa l'intensità delle emozioni scelte dal modello
function pI(i) {
  const P = persona();
  return clamp((i ?? .7) * (P.iMul || 1) + (P.iAdd || 0), .2, P.iMax || 1);
}
const pickLine = (kind) => { const a = persona().lines?.[kind] || DEFAULT_LINES[kind]; return a[Math.floor(Math.random() * a.length)]; };

function target(name, i = 1) {
  const e = E[name] || {}, o = {};
  i = Math.max(0, Math.min(1, i));
  for (const k of NUM_KEYS) { const b = BASE[k], v = e[k] ?? b; o[k] = b + (v - b) * i; }
  if (e.heart || e.star) { o.heart = i >= .4 ? (e.heart || 0) : 0; o.star = i >= .4 ? (e.star || 0) : 0; }
  const mix = e.c ? Math.min(1, .35 + .65 * i) : 0;
  o.rgb = mixRGB(hex2rgb(BASE.c), hex2rgb(e.c || BASE.c), mix);
  o.rgb2 = mixRGB(hex2rgb(BASE.c2), hex2rgb(e.c2 || e.c || BASE.c2), mix);
  o.fx = i >= .45 ? e.fx : null;
  return o;
}

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const el = {};
['body', 'eyes', 'eyeL', 'eyeR', 'shineL', 'shineR', 'shineL2', 'shineR2', 'lidTL', 'lidTR', 'lidBL', 'lidBR',
 'browL', 'browR', 'mouth', 'mouthClipPath', 'teeth', 'tongue', 'blushL', 'blushR', 'fx', 'face',
 'halo', 'earL1', 'earL2', 'earR1', 'earR2', 'spiralL', 'spiralR', 'orb1', 'orb2', 'orb3', 'blurA', 'blurB'].forEach(k => el[k] = $(k));
el.wrap = $('botWrap');
const root = document.documentElement;
const SVGNS = 'http://www.w3.org/2000/svg';
// scrive un attributo solo se è cambiato: meno lavoro per il browser a ogni fotogramma
function A(n, k, v) { const c = n._a || (n._a = {}); if (c[k] !== v) { c[k] = v; n.setAttribute(k, v); } }
const n1 = (v) => Math.round(v * 10) / 10;

/* ---------- face state ---------- */
let base = 'neutro', baseI = 1;   // emozione della conversazione
let mood = 'neutro', moodI = 1;   // emozione mostrata
let moodTimer = 0, settleTimer = 0;
let spring = .09, colorK = .07;   // velocità della transizione: più lenta quando torna allo stato base
const gest = { kind: null, t0: 0, dur: 0, dir: 1 };   // gesti brevi sovrapposti all'espressione (es. occhi al cielo)
let T = target('neutro');
const cur = {}; const vel = {}, TGT = {};
for (const k of NUM_KEYS) { cur[k] = T[k]; vel[k] = 0; }
let col = T.rgb.slice(), col2 = T.rgb2.slice(), lastGlow = '', lastGlow2 = '';
const blk = { start: 0, dur: 180, amp: 1, next: performance.now() + 2500, double: false };
let talking = false, talk = 0, talkW = 1, talkTarget = 0, lastFlap = 0, talkTe = 0, talkTo = 0;
const gaze = { x: 0, y: 0, tx: 0, ty: 0, mx: 0, my: 0, mNext: 0 };
let lastPointer = 0, saccade = { x: 0, y: 0, t: 0 };
let sleeping = false, lastActivity = Date.now(), sleepCmd = false;   // sleepCmd: messo a letto o spento a comando (non va disturbato)
let fxTimer = 0, yawnStart = -1e9, yawnAt = performance.now() + 9000;
const micro = { bL: 0, bR: 0, as: 0, tBL: 0, tBR: 0, tAs: 0, next: 0, end: 0 };
// fase della conversazione, mostrata da orecchie, alone e postura
let phase = 'idle';
const ph = { listen: 0, think: 0, speak: 0 };
const micLvl = { v: 0 };

function hex2rgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
function mixRGB(a, b, k) { return a.map((v, i) => v + (b[i] - v) * k); }
const rgb = (a) => `rgb(${a.map(v => Math.round(v)).join(',')})`;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function setMood(name, opts = {}) {
  name = normEmo(name) || 'neutro';
  const i = opts.i == null ? 1 : clamp(+opts.i || 1, .2, 1);
  clearTimeout(moodTimer);
  if (!opts.settle) clearTimeout(settleTimer);
  spring = opts.slow ? .032 : .09; colorK = opts.slow ? .025 : .07;
  if (!opts.temp) { base = name; baseI = i; }
  const changed = name !== mood;
  // stessa emozione richiesta di nuovo subito (la voce del dispositivo la imposta due volte): niente nuova variante
  const fresh = changed || Math.abs(i - moodI) > .15 || performance.now() - expr.t0 > 900 || !!opts.mix;
  mood = name; moodI = i;
  if (fresh) {
    T = target(name, i);
    if (opts.mix && E[opts.mix] && opts.mix !== name) blendT(T, target(opts.mix, i), .4);   // [emo:felice+sorpreso]
    flavor(T, name, i);
    exprKick(name, i, changed);
  }
  if (persona().noFx && name !== 'stordito') T.fx = null;
  $('moodLabel').textContent = E[name].label + (i < .5 ? ' (lieve)' : '');
  if (opts.temp) moodTimer = setTimeout(() => setMood(sleeping ? 'assonnato' : base, { i: sleeping ? 1 : baseI }), opts.temp);
  if (changed) {
    burstFx(T.fx);
    // piccola "anticipazione": un battito d'occhi al cambio di emozione
    if (Math.random() < .6) startBlink(performance.now());
    if (name === 'assonnato') yawnAt = performance.now() + 1500;
    if (!opts.slow && !opts.settle) emoHands(name, i);
    // sarcasmo: spesso alza gli occhi al cielo appena cambia espressione
    if ((name === 'sarcastico' && i >= .45 && Math.random() < .7) || (name === 'annoiato' && !opts.slow && Math.random() < .3))
      setTimeout(() => { if (mood === name) startGesture('eyeroll'); }, 120 + Math.random() * 200);
  }
}
function startGesture(kind) {
  gest.kind = kind; gest.t0 = performance.now(); gest.dir = Math.random() < .5 ? 1 : -1;
  gest.dur = kind === 'eyeroll' ? 950 : 600;
}
// finito di parlare: l'ultima espressione resta un attimo, poi sfuma lentamente verso lo stato base della personalità
function settleToRest(delay = 1100) {
  const P = persona(), m = mood;
  base = P.rest; baseI = P.restI;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    if (mood === m && !talking && phase !== 'listening' && !sleeping) setMood(P.rest, { i: P.restI, slow: true, settle: true });
  }, delay);
}
function restMood(opts = {}) { const P = persona(); setMood(P.rest, { i: P.restI, ...opts }); }

/* ---------- motore delle espressioni: mai due volte uguali ----------
   Prima ogni emozione era una posa fissa: stessa faccia ogni volta, con piccoli guizzi casuali. Ora il volto è costruito
   a strati, come nell'animazione dei personaggi (FACS: unità d'azione del viso che si sommano; BEAT: gesti che seguono
   il ritmo e il significato del parlato; principi Disney: anticipazione, picco e assestamento):
   1. VARIANTI: ogni emozione ha più versioni (il sorriso a occhi chiusi, quello largo, quello storto…) scelte a caso
      senza ripetere l'ultima, con piccole differenze casuali e asimmetrie tra lato destro e sinistro, a volte specchiate;
   2. DINAMICA: un'emozione nuova arriva con un picco (un po' più forte) e poi si assesta; tenuta a lungo si ammorbidisce;
   3. MESCOLANZE: il modello può unire due emozioni ([emo:felice+sorpreso:0.8]);
   4. VITA: rumore organico lento su sopracciglia, palpebre, angoli della bocca e testa (più vivo quando parla);
   5. GESTI DEL PARLATO: dal testo di ogni frase vengono pianificati i gesti nel punto giusto: sopracciglia che scattano
      sulle parole importanti, testa che annuisce sui "sì" e scuote sui "no", sopracciglia su e testa inclinata nelle
      domande, sguardo in alto sui "mmh, vediamo", ammiccamenti, mezzi sorrisi, sospiri a fine frase, battiti sulle pause;
   6. GESTI SPONTANEI: da fermo si guarda intorno, si morde le labbra, sorride tra sé, sospira, strizza gli occhi;
      mentre ascolti annuisce ogni tanto quando parli ("ti seguo");
   7. BOCCA PIÙ VERA: i denti si vedono su E, I, S, Z, F; la lingua su L, T, D, N; parla un po' di lato, ogni frase diversa. */
const VARIANTS = {
  felice: [{ lift: .75, ltL: .04, ltR: .04, mO: 2, teeth: .1, mC: 34 }, { eLh: 50, eRh: 50, mO: 18, teeth: .9, mW: 92 }, { mAs: 12, mC: 24, ltR: .2, tilt: -8 }, { lift: .6, blush: .7, tilt: 6, gy: -.2 }],
  divertito: [{ laugh: 1.3, mO: 38 }, { lift: .8, ltL: .05, ltR: .05, laugh: .8, tilt: -9 }, { mAs: 16, mO: 14, laugh: .4, byL: -66, byR: -52 }, { laugh: .6, gx: .5, gy: -.3, blush: .8 }],
  entusiasta: [{ star: 0, shine: 1.9, mO: 36, bob: 2.8 }, { lift: .5, mO: 26, laugh: .5 }, { eLh: 66, eRh: 66, byL: -74, byR: -74, mO: 40 }],
  sereno: [{ lift: .5, ltL: .45, ltR: .45, mC: 12 }, { gy: -.4, gx: .4, mC: 16, tilt: -6 }, { ltL: .2, ltR: .2, mAs: 5, mC: 10 }],
  triste: [{ mC: -26, wv: 5, gy: .8 }, { gx: -.6, gy: .7, ltL: .35, ltR: .35, tilt: -10 }, { laL: -20, laR: -20, bal: -22, bar: -22, shine: 1.8 }, { mO: 6, wv: 8, mC: -18 }],
  arrabbiato: [{ mO: 1, teeth: 0, mW: 48, mC: -10 }, { mO: 16, teeth: 1, mW: 70 }, { mAs: -16, mO: 8, teeth: .9, byL: -30, byR: -40 }],
  sorpreso: [{ mO: 44, mW: 34 }, { mO: 14, mW: 22, eLh: 70, eRh: 70 }, { byL: -78, byR: -62, eLh: 70, eRh: 60, mO: 26, mAs: -6 }],
  stupito: [{ mO: 34 }, { star: 0, eLh: 68, eRh: 68, shine: 2, mO: 30 }],
  pensieroso: [{ gx: -.7, gy: -.8 }, { gx: .7, gy: -.8, byL: -44, byR: -54, bal: 6, bar: -8, mAs: 8 }, { gx: .3, gy: .5, ltL: .5, ltR: .5, mW: 30, mAs: -10 }],
  curioso: [{ tilt: 12, gx: .4 }, { tilt: -12, gx: -.4, byL: -50, byR: -68, bal: 2, bar: -6, ltL: .15, ltR: 0 }, { eLh: 62, eRh: 62, mO: 12, mW: 28 }],
  sarcastico: [{ mAs: 20, ltL: .5 }, { gy: -.5, gx: .5, mAs: 12 }, { byL: -70, byR: -40, bal: -6, bar: 8, ltL: .3, ltR: .48, mAs: -16, tilt: 5 }],
  empatico: [{ tilt: -10, gy: .2 }, { tilt: 8, mC: 12, lift: .3 }, { shine: 1.6, bal: -14, bar: -14 }],
  imbarazzato: [{ gx: .9, gy: .6 }, { gx: -.9, gy: .6, tilt: 8 }, { lift: .6, mC: 14, mAs: 8, blush: 1 }],
  scettico: [{ ltL: .55, ltR: .15, laL: 10, laR: 0, byL: -36, byR: -62, bal: 14, bar: -6, mAs: 10, gx: .4 }, { mC: -8, mW: 40, gx: -.6 }],
  perplesso: [{ tilt: -9, gx: -.15, byL: -64, byR: -72 }, { mO: 4, wv: 6, mAs: -8 }],
  deluso: [{ gy: .9, gx: 0 }, { mAs: -10, mC: -16, tilt: 6 }],
  infastidito: [{ gx: -.6, mAs: 8 }, { ltL: .5, ltR: .5, mW: 40, mC: -2 }],
  orgoglioso: [{ lift: .4, ltL: .4, ltR: .4, mC: 22, mAs: 4 }, { gy: -.6, tilt: -8, mAs: 14 }],
  malizioso: [{ ltL: .22, ltR: .42, laL: 0, laR: 8, byL: -64, byR: -42, bal: -4, bar: 8, mAs: -16, gx: -.5, tilt: -5 }, { mO: 6, teeth: .6, mC: 16 }],
  innamorato: [{ tilt: 6 }, { heart: 0, lift: .65, ltL: .08, ltR: .08, gy: -.4, blush: 1 }],
  preoccupato: [{ gx: .5, gy: .3 }, { mW: 36, mO: 2, wv: 8, gx: -.4 }],
  spaventato: [{ gx: .7 }, { mO: 26, teeth: .9 }],
  annoiato: [{ gx: -.9, gy: -.4 }, { ltL: .62, ltR: .5, mAs: -8 }],
  commosso: [{ lift: .5, mC: 24 }, { gy: -.3, wv: 5, mC: 14 }],
  concentrato: [{ gx: .3, gy: .3, mAs: 6 }, { mW: 34, mC: 0, ltL: .5, ltR: .5 }]
};
const MIRROR = [['eLw', 'eRw'], ['eLh', 'eRh'], ['ltL', 'ltR'], ['laL', 'laR'], ['byL', 'byR'], ['bal', 'bar']];
const JIT = { eLw: 2, eRw: 2, eLh: 2.5, eRh: 2.5, ltL: .04, ltR: .04, laL: 2, laR: 2, lb: .04, byL: 2.5, byR: 2.5, bal: 2, bar: 2, barc: 1.5, mW: 4, mC: 2.5, mAs: 3, tilt: 2, gx: .12, gy: .08 };
const lastVar = {}, LIDS = new Set(['ltL', 'ltR', 'lb']);
function flavor(o, name, i) {
  const vs = VARIANTS[name];
  if (vs && i >= .3) {
    let k = Math.random() * vs.length | 0;
    if (vs.length > 1 && k === lastVar[name]) k = (k + 1 + (Math.random() * (vs.length - 1) | 0)) % vs.length;
    lastVar[name] = k;
    const w = .6 + Math.random() * .4;
    for (const [key, v] of Object.entries(vs[k])) if (key === 'heart' || key === 'star') o[key] = v; else if (typeof o[key] === 'number') o[key] = lerp(o[key], BASE[key] + (v - BASE[key]) * i, w);
  }
  // ogni volta un po' diversa: l'ampiezza dell'emozione cambia del ±15% e i due lati non sono mai identici
  const amp = .85 + Math.random() * .3;
  // (le palpebre non si amplificano: occhi socchiusi diventerebbero chiusi)
  for (const [key, j] of Object.entries(JIT)) o[key] = BASE[key] + (o[key] - BASE[key]) * (LIDS.has(key) ? 1 : amp) + (Math.random() - .5) * 2 * j * (.4 + .6 * i);
  // espressioni asimmetriche: a volte specchiate (il sopracciglio alzato è ora il destro, ora il sinistro)
  const asym = Math.abs(o.byL - o.byR) > 6 || Math.abs(o.ltL - o.ltR) > .12 || Math.abs(o.mAs) > 6;
  if (asym && Math.random() < .5) { for (const [a, b] of MIRROR) [o[a], o[b]] = [o[b], o[a]]; o.mAs = -o.mAs; o.tilt = -o.tilt; o.gx = -o.gx; }
  for (const key of ['ltL', 'ltR', 'lb', 'laugh', 'heart', 'star']) o[key] = clamp(o[key], 0, key === 'laugh' ? 1.4 : 1);
  return o;
}
// mescola due emozioni: la seconda pesa il 40% (forma) e tinge un po' il colore
function blendT(a, b, k = .4) {
  for (const key of NUM_KEYS) if (key !== 'heart' && key !== 'star') a[key] = lerp(a[key], b[key], k);
  a.rgb = mixRGB(a.rgb, b.rgb, k * .6); a.rgb2 = mixRGB(a.rgb2, b.rgb2, k * .6);
  return a;
}
// picco e assestamento: all'arrivo l'emozione "esagera" un attimo, poi si stabilizza; tenuta a lungo si ammorbidisce
const expr = { t0: 0, peak: 1, emph: 0 };
const DYN = new Set(['eLw', 'eLh', 'eRw', 'eRh', 'laL', 'laR', 'byL', 'byR', 'bal', 'bar', 'barc', 'mW', 'mC', 'mO', 'mAs', 'tilt', 'blush']);
function exprKick(name, i, changed) {
  expr.t0 = performance.now();
  expr.peak = changed ? 1.1 + Math.random() * .14 + (/sorpreso|stupito|spaventato|entusiasta|furioso/.test(name) ? .14 : 0) : 1.04;
  if (changed && /sorpreso|stupito|spaventato/.test(name)) ovAdd('widen', 500, .8);   // sussulto
  if (changed && /felice|divertito|entusiasta/.test(name) && Math.random() < .5) ovAdd('bounce', 420, .6);
  if (changed && /triste|deluso|sollevato|annoiato/.test(name) && Math.random() < .5) ovAdd('sigh', 1300, .7);
}
function exprEnv(now) {
  const age = (now - expr.t0) / 1000;
  let env = 1 + (expr.peak - 1) * Math.exp(-age / .5);
  if (!talking && age > 6 && phase !== 'listening') env *= 1 - Math.min(.16, (age - 6) * .015);
  return env + expr.emph * .1;
}

/* gesti sovrapposti (unità d'azione): ognuno ha un inviluppo (attacco, tenuta, rilascio) e somma i suoi spostamenti */
const ov = [];
function ovAdd(kind, dur, amp = 1, dir = Math.random() < .5 ? -1 : 1, delay = 0) {
  if (ov.length > 14) ov.shift();
  ov.push({ kind, t0: performance.now() + delay, dur, amp, dir });
}
const bumpE = (p, a = .15, r = .35) => p < a ? Math.sin(p / a * Math.PI / 2) : p > 1 - r ? Math.sin((1 - p) / r * Math.PI / 2) : 1;
const D0 = { by: 0, byL: 0, byR: 0, bal: 0, eh: 0, lt: 0, lb: 0, mC: 0, mO: 0, mW: 0, mAs: 0, teeth: 0, gx: 0, gy: 0, aX: 0, aY: 0, aR: 0, sc: 0, blush: 0 };
const D = { ...D0 };
function ovEval(now) {
  Object.assign(D, D0);
  for (let k = ov.length - 1; k >= 0; k--) {
    const g = ov[k], p = (now - g.t0) / g.dur;
    if (p < 0) continue;
    if (p >= 1) { ov.splice(k, 1); continue; }
    const a = g.amp, d = g.dir, e = bumpE(p), s2 = Math.sin(p * Math.PI * 2);
    switch (g.kind) {
      case 'flash': { const f = bumpE(p, .12, .55); D.by -= 8 * a * f; D.eh += 3 * a * f; D.lt -= .06 * a * f; break; }        // sopracciglia che scattano
      case 'nod': D.aY += 5 * a * Math.sin(p * Math.PI * 2 * (g.n || 1)) * (1 - p * .4); D.gy += .08 * a * e; break;            // sì
      case 'shake': D.aX += 7 * a * Math.sin(p * Math.PI * 4) * (1 - p); D.aR += 2.5 * a * Math.sin(p * Math.PI * 4) * (1 - p); break;   // no
      case 'tilt': D.aR += 6 * a * d * e; D.gx += .1 * d * a * e; break;
      case 'question': { const f = bumpE(p, .45, .2); D.by -= 7 * a * f; D.eh += 3.5 * a * f; D.aR += 5 * a * d * f; if (d > 0) D.byR -= 3 * a * f; else D.byL -= 3 * a * f; break; }
      case 'squint': D.lt += .22 * a * e; D.lb += .22 * a * e; D.by += 3 * a * e; break;
      case 'widen': { const f = bumpE(p, .08, .6); D.eh += 8 * a * f; D.by -= 7 * a * f; D.lt -= .12 * a * f; D.mO += 4 * a * f; break; }
      case 'smirk': D.mAs += 11 * a * d * e; D.mC += 4 * a * e; if (d > 0) D.byR -= 6 * a * e; else D.byL -= 6 * a * e; break;
      case 'smile': D.mC += 9 * a * e; D.lb += .12 * a * e; D.mW += 6 * a * e; break;
      case 'purse': D.mW -= 16 * a * e; D.mC -= 3 * a * e; D.mAs += 6 * a * d * e; D.mO -= 3 * a * e; break;                    // labbra strette, di lato
      case 'glance': { const f = bumpE(p, .1, .25); D.gx += .75 * a * d * f; D.gy += (g.gy ?? -.15) * a * f; break; }
      case 'lookup': D.gx += .45 * a * d * e; D.gy -= .85 * a * e; if (d > 0) D.byR -= 5 * a * e; else D.byL -= 5 * a * e; D.mAs += 4 * a * d * e; break;   // "mmh, vediamo…"
      case 'sigh': { const f = Math.sin(Math.PI * p); D.lt += .35 * a * f; D.aY += 6 * a * f; D.mO += 5 * a * f; D.by += 2 * a * f; D.gy += .25 * a * f; break; }
      case 'frown': D.bal += 9 * a * e; D.by += 4 * a * e; D.mC -= 3 * a * e; break;
      case 'lean': D.sc += .045 * a * e; D.by -= 2 * a * e; break;                                                              // si sporge verso di te
      case 'bounce': D.aY -= 9 * a * Math.sin(Math.PI * p); break;
      case 'pout': D.mW -= 12 * a * e; D.mC -= 7 * a * e; D.mAs += 3 * d * a * e; break;
      case 'bite': D.mW -= 8 * a * e; D.mO -= 2 * a * e; D.teeth += .9 * a * e; D.mC += 2 * a * e; D.mAs += 6 * d * a * e; break;   // si morde il labbro
      case 'cheek': D.lb += .25 * a * e; D.blush += .25 * a * e; D.mC += 4 * a * e; break;
      case 'double': { const f = p < .25 ? Math.sin(p / .25 * Math.PI) : p > .4 && p < .75 ? Math.sin((p - .4) / .35 * Math.PI) : 0; D.gx += .7 * d * a * f; if (p > .4) D.eh += 6 * a * f; break; }   // ci ripensa e riguarda
      case 'beat': D.aY += 2.5 * a * Math.sin(Math.PI * p); D.by -= 2 * a * Math.sin(Math.PI * p); break;                        // battito del ritmo
    }
  }
  return D;
}
// rumore organico (somma di sinusoidi con frequenze non multiple): mai periodico
const nz = (t, s) => Math.sin(t * .71 + s * 12.9) * .5 + Math.sin(t * 1.37 + s * 7.3) * .3 + Math.sin(t * 2.93 + s * 3.1) * .2;

/* gesti del parlato pianificati dal testo della frase (tempi stimati dalla lunghezza, come il labiale) */
const SP_INT = /^(molto|moltissimo|tantissim\w|davvero|assolutamente|proprio|super|incredibil\w|enorm\w|gigantesc\w|fantastic\w|pazzesc\w|tutt[oia]|sempre|mai|nessun\w*|niente|nulla|importantissim\w|bellissim\w|fortissim\w|veramente|totalmente|follia)$/;
const SP_NEG = /^(no|non|nessun\w*|niente|nulla|mai|neanche|nemmeno|neppure)$/;
const SP_YES = /^(s[iì]|certo|certamente|esatto|esattamente|giusto|perfetto|ok|okay|chiaro|ovvio|ovviamente|sicuro|sicuramente|appunto|infatti)$/;
const SP_HES = /^(mmh+|mh+|ehm+|uhm+|beh|be'|allora|dunque|vediamo|forse|magari|credo|penso|insomma|diciamo|boh|chiss[aà]|probabilmente|ipotesi)$/;
const SP_LIST = /^(primo|prima|secondo|seconda|terzo|terza|poi|inoltre|infine|anche|oppure|quindi|ultimo)$/;
const SP_YOU = /^(tu|te|ti|tuo|tua|tuoi|tue|voi|vi|vostro|lei)$/;
const speech = { t0: 0, ev: [], as: 0 };
function speechPlan(text, emo, rate = 1) {
  const per = 1000 / (CPS * Math.max(.4, rate)), ev = [];
  const words = []; let t = 0;
  // tempo di ogni parola, con le pause della punteggiatura (come lipFromText)
  const re = /([\p{L}\p{N}'’]+)|([.!?…]+)|([,;:]+)|(\s+)|([^\s])/gu; let m;
  while ((m = re.exec(text))) {
    if (m[1]) { words.push({ w: m[1].toLowerCase().replace(/[’']$/, ''), raw: m[1], t, d: m[1].length * per }); t += m[1].length * per; }
    else if (m[2]) { words.push({ p: m[2], t }); t += per * 4 * m[2].length; }
    else if (m[3]) { words.push({ p: ',', t }); t += per * 2.5; }
    else t += per * (m[4] ? 1 : 1);
  }
  const W = words.filter(x => x.w), add = (at, kind, dur, amp = 1, dir, extra) => ev.push({ at: Math.max(0, at), kind, dur, amp, dir: dir ?? (Math.random() < .5 ? -1 : 1), ...extra });
  const q = /\?\s*$/.test(text.trim()), ex = /!\s*$/.test(text.trim());
  const happy = /felice|divertito|entusiasta|sereno|innamorato|orgoglioso|euforico|compiaciuto/.test(emo), sad = /triste|deluso|commosso|nostalgico|colpevole/.test(emo);
  const angry = /arrabbiato|furioso|infastidito|determinato/.test(emo), sarc = /sarcastico|malizioso|scettico|sospettoso/.test(emo);
  // parola più "pesante" all'inizio: battito delle sopracciglia (beat)
  const first = W.slice(0, 4).sort((a, b) => b.w.length - a.w.length)[0];
  if (first && first.w.length > 4 && Math.random() < .7) add(first.t, 'flash', 420, .45 + Math.random() * .3);
  let lastBeat = -1e9, negDone = false, yesDone = false, listDir = 1;
  W.forEach((x, k) => {
    const caps = x.raw.length > 2 && x.raw === x.raw.toUpperCase() && /\p{Lu}/u.test(x.raw);
    if (SP_INT.test(x.w) || caps) { add(x.t, 'flash', 480, caps ? 1 : .8); if (Math.random() < .5) add(x.t, 'widen', 500, .45); if (angry) add(x.t, 'frown', 700, .8); else if (happy && Math.random() < .5) add(x.t, 'cheek', 800, .6); lastBeat = x.t; }
    else if (SP_NEG.test(x.w) && !negDone && (x.w !== 'non' || Math.random() < .45)) { add(x.t, 'shake', 650, x.w === 'no' ? .8 : .45); negDone = true; }
    else if (SP_YES.test(x.w) && !yesDone) { add(x.t, 'nod', 700, .7, 1, { n: 1 + (Math.random() < .4 ? 1 : 0) }); yesDone = true; }
    else if (SP_HES.test(x.w)) { add(x.t - 80, 'lookup', 1000, .7); if (Math.random() < .5) add(x.t, 'purse', 900, .6); }
    else if (SP_LIST.test(x.w) && k > 0) { add(x.t, 'tilt', 900, .5, listDir); listDir = -listDir; }
    else if (SP_YOU.test(x.w) && Math.random() < .5) add(x.t, 'lean', 900, .6);
    else if (x.w.length > 6 && x.t - lastBeat > 1700 && Math.random() < .55) { add(x.t, Math.random() < .6 ? 'beat' : 'flash', 380, .5 + Math.random() * .4); lastBeat = x.t; }
  });
  // emozione: gesti tipici sparsi nella frase
  const mid = t * (.3 + Math.random() * .4);
  if (sarc && Math.random() < .7) add(mid, 'smirk', 1300, .9);
  if (happy && Math.random() < .5) add(mid, 'smile', 1200, .7);
  if (/curioso|perplesso/.test(emo) && Math.random() < .6) add(mid, 'tilt', 1400, .8);
  if (/pensieroso/.test(emo)) add(t * .2, 'lookup', 1400, .8);
  if (/empatico/.test(emo)) { add(t * .25, 'tilt', 1800, .6); add(t * .6, 'nod', 1100, .35); }
  if (/imbarazzato|colpevole/.test(emo) && Math.random() < .6) add(mid, 'glance', 900, .8, undefined, { gy: .5 });
  // pause: battito di ciglia, sguardo che si sposta un attimo
  for (const x of words) if (x.p === ',' && Math.random() < .3) add(x.t, Math.random() < .5 ? 'glance' : 'beat', 520, .45);
  // fine frase
  if (q) add(Math.max(0, t - 1300), 'question', 1900, .9);
  else if (ex) { add(Math.max(0, t - 500), 'flash', 500, 1); if (happy) add(t - 400, 'bounce', 450, .7); }
  else if (sad && Math.random() < .6) add(t - 200, 'sigh', 1300, .7);
  else if (Math.random() < .55) add(t - 250, 'nod', 600, .4);
  handPlan(text, emo, W, words, add, t);   // e le mani, all'italiana
  ev.sort((a, b) => a.at - b.at);
  speech.ev = ev; speech.t0 = 0; speech.blinkAt = t; speech.as = (Math.random() - .5) * 9;   // ogni frase parla un po' più da un lato
}
// fa partire i gesti della frase nel momento in cui la voce arriva a quel punto
function speechTick(now) {
  if (!talking) { if (speech.ev.length && speech.t0 && now - speech.t0 > 15000) speech.ev.length = 0; return; }
  if (!speech.t0) { if (talk > .08 || lip.clock === 'type') speech.t0 = now; else return; }
  const el = now - speech.t0;
  while (speech.ev.length && speech.ev[0].at <= el) {
    const g = speech.ev.shift();
    if (g.kind === 'H') { if (!sleeping && gestK()) handAdd(g.hk, g.dur, 1, undefined, g.n ? { n: g.n } : {}); continue; }
    ovAdd(g.kind, g.dur, g.amp * (.75 + .25 * moodI), g.dir);
    if (g.n) ov[ov.length - 1].n = g.n;
    if (g.gy != null) ov[ov.length - 1].gy = g.gy;
    if (g.kind === 'flash' || g.kind === 'nod') expr.emph = 1;
    if ((g.kind === 'question' || g.kind === 'nod' || g.kind === 'sigh') && Math.random() < .5) startBlink(now);
  }
}
/* gesti spontanei quando non parla, e "ti seguo" mentre parli tu */
const idleG = { next: performance.now() + 5000, bc: 0 };
function idleTick(now) {
  if (sleeping || act.kind) return;
  if (phase === 'listening') {
    if (micLvl.v > .55 && now > idleG.bc) { ovAdd(Math.random() < .75 ? 'nod' : 'flash', 650, .35 + Math.random() * .25, 1); idleG.bc = now + 1800 + Math.random() * 2600; }
    return;
  }
  if (talking || phase !== 'idle' || now < idleG.next) return;
  const low = /assonnato|annoiato|triste|deluso/.test(mood), pos = /felice|sereno|divertito|innamorato|compiaciuto/.test(mood);
  const pool = ['glance', 'glance', 'lookup', 'purse', 'tilt', 'double', 'squint', 'bite', ...(pos ? ['smile', 'smile', 'cheek'] : []), ...(low ? ['sigh', 'sigh', 'pout'] : []), ...(mood === 'sarcastico' ? ['smirk', 'smirk'] : [])];
  const k = pool[Math.random() * pool.length | 0];
  ovAdd(k, k === 'glance' ? 900 + Math.random() * 900 : k === 'sigh' ? 1500 : 1100 + Math.random() * 600, .6 + Math.random() * .4);
  if (k === 'glance' && Math.random() < .4) startBlink(now);
  idleG.next = now + 3500 + Math.random() * 7000;
}
function setPhase(p) {
  if (phase === p) return;
  phase = p;
  document.body.classList.remove('st-listening', 'st-thinking', 'st-speaking');
  if (p !== 'idle') document.body.classList.add('st-' + p);
}

/* ---------- azioni fisiche su richiesta ----------
   "vai a letto", "spegniti", "urla", "vai a mangiare", "vai da qualche parte", "balla"…: Kairos le recita con il volto.
   Il modello le segnala con il tag [azione:NOME] nel punto giusto della risposta; se se ne dimentica,
   le riconosciamo direttamente nella frase dell'utente. when: 'start' durante la risposta, 'end' dopo averla detta. */
const ACTIONS = {
  dormi:      { when: 'end' },
  spegniti:   { when: 'end' },
  sveglia:    { when: 'start' },
  urla:       { when: 'start', dur: 2600, mood: 'furioso' },
  mangia:     { when: 'end', dur: 4500, mood: 'felice', moodI: .85 },
  esci:       { when: 'end', dur: 5600 },
  nasconditi: { when: 'end', dur: 4400, mood: 'imbarazzato', moodI: .8 },
  balla:      { when: 'start', dur: 4800, mood: 'entusiasta', moodI: .8 },
  canta:      { when: 'start', dur: 4800, mood: 'felice' },
  salta:      { when: 'start', dur: 1100, mood: 'entusiasta', moodI: .7 },
  gira:       { when: 'start', dur: 1400, mood: 'divertito', moodI: .6 },
  ridi:       { when: 'start', dur: 2800, mood: 'divertito' },
  piangi:     { when: 'start', dur: 3400, mood: 'triste' },
  annuisci:   { when: 'start', dur: 1200 },
  nega:       { when: 'start', dur: 1300 },
  occhiolino: { when: 'start', dur: 800, mood: 'malizioso', moodI: .7 },
  vibra:      { when: 'start', dur: 1700, mood: 'divertito', moodI: .8 }
};
/* vibrazione del telefono: Android (Chrome, Firefox) ha la Vibration API; Safari su iPhone no, ma da iOS 18
   un interruttore di sistema "scatta" con un tocco aptico: lo usiamo per i tocchi sul volto (serve un gesto vero) */
let hapticSw = null;
function haptic(pattern) {
  if (navigator.vibrate) { try { return navigator.vibrate(pattern); } catch { return false; } }
  if (!IOS || !pattern || (Array.isArray(pattern) && !pattern.some(Boolean))) return false;
  try {
    if (!hapticSw) {
      hapticSw = document.createElement('label'); hapticSw.setAttribute('aria-hidden', 'true');
      hapticSw.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; hapticSw.appendChild(i); document.body.appendChild(hapticSw);
    }
    const pulses = Array.isArray(pattern) ? pattern.filter((v, k) => k % 2 === 0 && v).length : 1;
    for (let k = 0; k < Math.min(pulses, 4); k++) setTimeout(() => hapticSw.click(), k * 110);
  } catch {}
  return false;
}
// le azioni di movimento si sentono anche in mano
const ACT_HAPTIC = { vibra: [220, 70, 220, 70, 450], balla: [60, 240, 60, 240, 60, 240, 60, 240, 60, 240, 60, 240, 60], salta: [0, 520, 45], gira: [25, 120, 25, 120, 25],
  ridi: [30, 90, 30, 90, 30, 90, 30], esci: [20, 140, 20, 140, 20, 140, 20], nasconditi: [30], annuisci: [20, 130, 20], nega: [20, 110, 20, 110, 20], canta: [40, 400, 40, 400, 40], piangi: [80, 300, 80] };
const ACT_ALIASES = { dormire: 'dormi', letto: 'dormi', nanna: 'dormi', riposa: 'dormi', addormentati: 'dormi', spegni: 'spegniti', spento: 'spegniti', standby: 'spegniti',
  svegliati: 'sveglia', urlare: 'urla', urlo: 'urla', grida: 'urla', gridare: 'urla', mangiare: 'mangia', mangio: 'mangia', esci: 'esci', uscire: 'esci', vai: 'esci', via: 'esci', parti: 'esci', cammina: 'esci', passeggiata: 'esci',
  nascondi: 'nasconditi', cucu: 'nasconditi', danza: 'balla', ballare: 'balla', cantare: 'canta', saltare: 'salta', giravolta: 'gira', girati: 'gira', piroetta: 'gira',
  ridere: 'ridi', risata: 'ridi', piangere: 'piangi', si: 'annuisci', no: 'nega', scuoti: 'nega', wink: 'occhiolino', vibrare: 'vibra', vibrazione: 'vibra', trema: 'vibra', tremare: 'vibra', brr: 'vibra', muoviti: 'vibra', vibrate: 'vibra' };
const normAct = (x) => { x = (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, ''); return ACTIONS[x] ? x : (ACT_ALIASES[x] || null); };
// comandi riconosciuti nella frase dell'utente (l'ordine conta: "vai a letto" prima di "vai")
const ACT_RX = [
  ['spegniti', "spegniti|spengiti|spegnerti|spegniti adesso|disattivati|vai in (?:standby|stand-by|pausa)|spegni$"],
  ['dormi', "(?:vai|va'|torna) a (?:letto|dormire|nanna|riposare)|dormi\\b|dormire|addormentati|buona ?notte|(?:fai la |a )nanna|riposati|fatti un pisolino"],
  ['sveglia', "svegliati|sveglia\\b"],
  ['mangia', "(?:vai|va') a (?:mangiare|pranzo|cena|pranzare|cenare|fare (?:colazione|merenda))|mangia\\b|mangiare\\b|fai (?:colazione|merenda)"],
  ['nasconditi', "nasconditi|nasconderti|fai cuc[uù]"],
  ['esci', "(?:vai|va') (?:via|fuori|a fare un giro|a (?:fare )?(?:una )?passeggiata|da qualche parte|al |alla |allo |in |a )|vattene|esci\\b|uscire|sparisci|fai un giro|cammina"],
  ['urla', "urla\\b|urli\\b|urlare|grida\\b|gridare|strilla|(?:fai|lancia) un urlo"],
  ['balla', "balla\\b|balli\\b|ballare|(?:fai )?un balletto|danza\\b|danzare"],
  ['canta', "canta\\b|canti\\b|cantare|una canzone|canticchia"],
  ['salta', "salta\\b|saltare|fai un salto"],
  ['gira', "girati|gira su te stess[oa]|fai una (?:giravolta|piroetta)|ruota su te stess[oa]"],
  ['ridi', "ridi\\b|ridere|fatti una (?:bella )?risata"],
  ['piangi', "piangi\\b|piangere|frigna"],
  ['annuisci', "annuisci|fai s[iì] con la testa"],
  ['nega', "fai no con la testa|scuoti la testa"],
  ['occhiolino', "(?:fai |fammi |strizza )?(?:l')?occhiolino"],
  ['vibra', "vibra\\b|vibrare|vibri\\b|(?:fai |fammi sentire |attiva )(?:una |la |un po' di )?vibrazione|fai (?:b?rr+)\\b|trema\\b|tremare|tremi\\b|muoviti|muovere il telefono|scuotiti|agitati|fammi sentire che ci sei|fai muovere il telefono"]
];
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function cmdText(text) {
  let t = (text || '').toLowerCase().replace(/[“”"«»]/g, '');
  if (S.name) t = t.replace(new RegExp('\\b' + escRe(S.name.toLowerCase()) + '\\b', 'g'), ' ');
  return t.replace(/\b(per favore|perfavore|ti prego)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
const CMD_LEAD = String.raw`(?:^|[,.!?;:]\s*|\b(?:dai|ora|adesso|su|forza|ok|okay|ehi|allora|puoi|potresti|riesci a|prova a|voglio che tu|vorrei che tu|devi|mi fai|fammi vedere come|fai vedere come|sai)\s+)`;
function detectAction(text) {
  const t = cmdText(text);
  for (const [name, rx] of ACT_RX) if (new RegExp(CMD_LEAD + '(?:' + rx + ')', 'i').test(t)) return name;
  return null;
}
// "fai la faccia arrabbiata", "sii triste", "arrabbiati": l'espressione richiesta vince sul resto
const EMO_VERBS = { arrabbiati: 'arrabbiato', incazzati: 'arrabbiato', rattristati: 'triste', emozionati: 'commosso', commuoviti: 'commosso', innamorati: 'innamorato', spaventati: 'spaventato',
  stupisciti: 'stupito', sorprenditi: 'sorpreso', annoiati: 'annoiato', preoccupati: 'preoccupato', vergognati: 'imbarazzato', imbarazzati: 'imbarazzato', calmati: 'sereno', rilassati: 'sereno',
  concentrati: 'concentrato', sorridi: 'felice', 'fai un sorriso': 'felice', 'fai il broncio': 'deluso', 'fai una smorfia': 'disgustato' };
function detectEmo(text) {
  const t = cmdText(text);
  for (const k in EMO_VERBS) if (new RegExp(CMD_LEAD + escRe(k) + '\\b').test(t)) return EMO_VERBS[k];
  const pats = [
    /(?:fai|fammi|mostrami|mostra|metti|hai)\s+(?:la|una|quella)\s+faccia\s+(?:da\s+|di\s+)?(?:un[oa]?\s+|tipo\s+)?(?:più\s+)?([\p{L}]+)/u,
    /(?:^|\s)(?:sii|sembra|sembri|diventa|mostrati|fai finta di essere|fingi di essere|ora sei)\s+(?:più\s+|molto\s+|un po'\s+)?([\p{L}]+)/u,
    /(?:^|\s)fai\s+(?:il|lo|la|l')\s*([\p{L}]+)/u
  ];
  for (const re of pats) { const m = re.exec(t); if (m) { const e = normEmo(m[1]); if (e && e !== 'neutro' && e !== 'ascolto') return e; } }
  return null;
}

const act = { kind: null, t0: 0, dur: 0, fxAt: 0 };
let offMode = false, lastWrapT = '';
function startAction(name) {
  const a = ACTIONS[name]; if (!a) return;
  dbg('azione', 'eseguo: ' + name);
  if (name === 'dormi' || name === 'spegniti') { goSleep(name === 'spegniti'); return; }
  if (name === 'sveglia') { if (sleeping) activity(); setMood('sorpreso', { temp: 1200 }); return; }
  if (sleeping) activity();
  act.kind = name; act.t0 = performance.now(); act.dur = a.dur; act.fxAt = 0;
  if (a.mood) setMood(a.mood, { i: a.moodI ?? 1, temp: a.dur + 300 });
  if (name === 'urla') { haptic([60, 40, 140]); burstFx('anger'); }
  else if (ACT_HAPTIC[name]) haptic(ACT_HAPTIC[name]);
  if (name === 'piangi') burstFx('tear');
  const ah = ACT_HANDS[name]; if (ah) handAdd(ah, a.dur, 1);
}
// le azioni coinvolgono anche le mani
const ACT_HANDS = { balla: 'alto', canta: 'apre', ridi: 'applauso', piangi: 'occhi', urla: 'borsa', nasconditi: 'occhi', mangia: 'chef', salta: 'alto', nega: 'ditino', annuisci: 'pollice' };
function endAction() {
  const k = act.kind; act.kind = null;
  if (k === 'esci' || k === 'nasconditi') { setMood(k === 'esci' ? 'felice' : 'malizioso', { temp: 1800 }); if (!busy && !talking) showBubble(k === 'esci' ? 'Rieccomi!' : 'Cucù!'); }
  if (k === 'mangia' && !busy && !talking) { setMood('sollevato', { temp: 1800 }); showBubble('Gnam! Ora sì che ragiono meglio.'); }
  if (mic.want && convMode()) scheduleRelisten();
}
// a letto: occhi chiusi e "Z"; spento: anche lo schermo si abbassa e il microfono si chiude. Un tocco lo risveglia
function goSleep(off = false) {
  dbg('azione', off ? 'mi spengo' : 'vado a dormire');
  act.kind = null;
  abortListening(); clearTimeout(mic.restart);
  if (off) { offMode = true; document.body.classList.add('off'); mic.want = false; }
  sleeping = true; sleepCmd = true; setPhase('idle');
  setMood('assonnato', { temp: 1e9 });
  yawnAt = performance.now() + 200;
}

/* ---------- drawing ---------- */
function eyePath(cx, cy, w, h, lift) {
  const hw = w / 2, top = cy - h, bot = cy + h * (1 - 2 * lift);
  return `M${n1(cx - hw)} ${n1(cy)} C${n1(cx - hw)} ${n1(top)} ${n1(cx + hw)} ${n1(top)} ${n1(cx + hw)} ${n1(cy)} C${n1(cx + hw)} ${n1(bot)} ${n1(cx - hw)} ${n1(bot)} ${n1(cx - hw)} ${n1(cy)}Z`;
}
function heartPath(cx, cy, s) {
  return `M${cx} ${cy + s * .9} C${cx - s * 1.7} ${cy - s * .2} ${cx - s * .75} ${cy - s * 1.35} ${cx} ${cy - s * .45} ` +
         `C${cx + s * .75} ${cy - s * 1.35} ${cx + s * 1.7} ${cy - s * .2} ${cx} ${cy + s * .9}Z`;
}
function star5(cx, cy, R, rot) {
  let d = '';
  for (let i = 0; i < 10; i++) { const r = i % 2 ? R * .48 : R, a = -Math.PI / 2 + rot + i * Math.PI / 5; d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); }
  return d + 'Z';
}
// occhi a spirale (stordito)
function spiralPath(cx, cy, R, rot, dir) {
  let d = '';
  for (let i = 0; i <= 36; i++) { const f = i / 36, a = rot + dir * f * 2.6 * 2 * Math.PI, r = 2 + f * R; d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); }
  return d;
}
function browPath(cx, cy, angle, arch, side) {
  const half = 28, xi = cx - side * half, xo = cx + side * half;
  const yi = cy + angle, yo = cy - angle * .45;
  return `M${n1(xo)} ${n1(yo)} Q${n1(cx)} ${n1((yi + yo) / 2 - arch)} ${n1(xi)} ${n1(yi)}`;
}

const EYE_Y = 196, LX = 150, RX = 250, MY = 262;
function drawEye(side, cx, w, h, lift, lt, la, lb, ox, oy, b, t) {
  const L = side < 0;
  const eye = L ? el.eyeL : el.eyeR, s1 = L ? el.shineL : el.shineR, s2 = L ? el.shineL2 : el.shineR2;
  const lidT = L ? el.lidTL : el.lidTR, lidB = L ? el.lidBL : el.lidBR, sp = L ? el.spiralL : el.spiralR;
  const X = cx + ox, Y = EYE_Y + oy;
  const special = clamp(Math.max(cur.heart, cur.star), 0, 1);
  const sw = clamp(cur.swirl, 0, 1);
  h = Math.max(2, h * (1 - .25 * b));
  if (cur.heart > .5) A(eye, 'd', heartPath(X, Y, 30 * clamp((cur.heart - .5) * 2, 0, 1) * (1 + Math.sin(t * 7) * .08)));
  else if (cur.star > .5) A(eye, 'd', star5(X, Y, 34 * clamp((cur.star - .5) * 2, 0, 1) * (1 + Math.sin(t * 5) * .06), Math.sin(t * 2) * .15));
  else A(eye, 'd', eyePath(X, Y, w * (1 - sw * .85), h * (1 - special * 2) * (1 - sw * .85), lift));
  // spirale che gira
  if (sw > .04) { A(sp, 'd', spiralPath(X, Y - h * .1, 24 * sw, t * 7 * side, side)); A(sp, 'opacity', n1(sw)); }
  else A(sp, 'opacity', 0);

  const top = Y - h, bot = Y + h * (1 - 2 * lift), span = Math.max(4, bot - top);
  const cover = clamp(Math.max(lt * (1 - special) * (1 - sw), b), 0, 1);
  const yc = top - 2 + cover * (span + 4);
  const sl = Math.tan(la * Math.PI / 180) * (L ? 1 : -1);
  const dip = Math.min(22, h * .55) * clamp(cover * 3, 0, 1);
  A(lidT, 'd', `M${n1(X - w)} ${n1(yc - sl * w)} Q${n1(X)} ${n1(yc + dip)} ${n1(X + w)} ${n1(yc + sl * w)} L${n1(X + w)} ${n1(top - 300)} L${n1(X - w)} ${n1(top - 300)}Z`);
  const lbc = clamp(lb * (1 - special) * (1 - sw), 0, .9) * (1 - b);
  const yb = bot + 2 - lbc * (span + 2);
  A(lidB, 'd', `M${n1(X - w)} ${n1(bot + 300)} L${n1(X - w)} ${n1(yb)} Q${n1(X)} ${n1(yb - lbc * h * .8)} ${n1(X + w)} ${n1(yb)} L${n1(X + w)} ${n1(bot + 300)}Z`);

  const visible = (yb - yc) / span;
  const on = visible > .38 && lift < .45 && special < .3 && sw < .3 ? 1 : 0;
  A(s1, 'cx', n1(X + w * .16 + ox * .25)); A(s1, 'cy', n1(Math.max(top + h * .5, yc + 9)));
  A(s1, 'r', n1(6.5 * cur.shine)); A(s1, 'opacity', on * .9);
  A(s2, 'cx', n1(X - w * .14)); A(s2, 'cy', n1(Math.min(Y + h * .38, yb - 7)));
  A(s2, 'r', n1(3 * cur.shine)); A(s2, 'opacity', on * (cur.shine > 1.2 ? .8 : .45));
}

/* battito di ciglia irregolare: intervalli casuali "a coda lunga", a volte doppio o a metà,
   più raro quando ascolta con attenzione, più frequente quando parla; l'occhio destro segue di pochi ms */
function startBlink(now, amp = 1) {
  if (blk.start && now - blk.start < blk.dur) return;
  blk.start = now; blk.amp = amp;
  blk.dur = (persona().blinkSlow || mood === 'assonnato' ? 280 : 150) + Math.random() * 90;
}
function blinkAt(now) {
  if (!blk.start) return 0;
  const p = (now - blk.start) / blk.dur;
  if (p < 0) return 0;
  if (p >= 1) return 0;
  // chiusura veloce, riapertura più lenta
  return blk.amp * (p < .35 ? Math.sin(p / .35 * Math.PI / 2) : p < .5 ? 1 : 1 - ((p - .5) / .5) ** .8);
}
function nextBlinkDelay() {
  const m = phase === 'listening' ? 3600 : talking ? 1700 : 2600;
  return 700 + Math.min(9000, -Math.log(1 - Math.random()) * m);
}

/* ---------- lip-sync: forme della bocca (visemi) dal testo ---------- */
const VIS = { a: [1, 1.05], à: [1, 1.05], e: [.62, 1.12, .55], è: [.7, 1.12, .45], é: [.6, 1.12, .55], i: [.36, 1.2, .9], ì: [.36, 1.2, .9], í: [.36, 1.2, .9], y: [.36, 1.15, .8],
  o: [.76, .72], ò: [.8, .72], ó: [.76, .72], u: [.44, .55], ù: [.44, .55], ú: [.44, .55],
  m: [0, .95], b: [0, .95], p: [0, .95], f: [.12, 1.05, 1], v: [.12, 1.05, 1],
  s: [.16, 1.12, 1], z: [.18, 1.1, 1], c: [.24, 1.05, .6], g: [.26, 1, .3], t: [.22, 1, .5, .8], d: [.24, 1, .4, .8], n: [.22, 1, .3, .7], l: [.3, 1, .3, 1], r: [.26, 1, .2, .6] };
function viseme(ch) {
  ch = ch.toLowerCase();
  if (VIS[ch]) return VIS[ch];
  if (/\s/.test(ch)) return [.06, 1];
  if (/[.,;:!?…\-—]/.test(ch)) return [0, 1];
  return /\p{L}/u.test(ch) ? [.26, 1, .15] : [.1, 1];
}
let lip = { tl: null, t0: 0, clock: 'perf', k: 0 }, lipTok = 0;
const CPS = 14.5;   // caratteri al secondo del parlato a velocità 1
function lipFromText(text, from, rate) {
  const per = 1 / (CPS * Math.max(.4, rate)), tl = []; let t = 0;
  for (let k = from; k < text.length; k++) {
    const ch = text[k], [o, w, te, to] = viseme(ch);
    const d = /[.!?…]/.test(ch) ? per * 4 : /[,;:]/.test(ch) ? per * 2.5 : per;
    tl.push({ s: t, e: t + d, o, w, te, to }); t += d;
  }
  lip = { tl, t0: performance.now() / 1000, clock: 'perf', k: 0 };
}
function lipFromAlign(al, t0) {
  const ch = al.characters || [], s = al.character_start_times_seconds || [], e = al.character_end_times_seconds || [];
  const tl = ch.map((c, k) => { const [o, w, te, to] = viseme(c); return { s: s[k], e: e[k], o, w, te, to }; });
  lip = { tl, t0, clock: 'audio', k: 0 };
}
/* sincronia labbra-voce: le labbra devono seguire ciò che SENTI, non ciò che il browser sta preparando.
   - voci cloud: l'orologio dell'audio è avanti rispetto alle casse (latenza di uscita, molta di più con il
     Bluetooth): usiamo il momento che sta davvero uscendo dal dispositivo (getOutputTimestamp)
   - voce del dispositivo: l'inizio e le parole vengono segnalati prima che l'audio esca: le labbra aspettano
   - in più una regolazione manuale (Impostazioni → Voce → Sincronia labbra) */
const lipUser = () => clamp(+S.lipDelay || 0, -400, 600) / 1000;
// tempo (nell'orologio dell'audio) del suono che esce adesso dalle casse
function audibleTime() {
  try {
    const ts = actx.getOutputTimestamp?.();
    if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
  } catch {}
  return actx.currentTime - (actx.outputLatency || actx.baseLatency || 0);
}
const lipNow = () => audibleTime() - lipUser();
// anticipo con cui la voce del dispositivo segnala inizio e parole rispetto all'audio vero
const ttsLead = () => Math.max(0, (S.ttsLeadMs != null ? +S.ttsLeadMs / 1000 : /Android/i.test(navigator.userAgent) ? .25 : .1) + lipUser());
function lipSample() {
  if (!lip.tl || !lip.tl.length) return null;
  const now = lip.clock === 'audio' && actx ? lipNow() : performance.now() / 1000;
  const t = now - lip.t0, tl = lip.tl;
  let k = lip.k < tl.length ? lip.k : 0;
  while (k < tl.length - 1 && tl[k].e <= t) k++;
  lip.k = k;
  const v = tl[k];
  // voce cloud: volume vero dell'audio in questo istante (dall'inviluppo calcolato sui campioni)
  const env = lip.job?.env, e = env ? clamp((env[Math.floor(t * 100)] || 0) * 5.5, 0, 1) : -1;
  if (t < tl[0].s - .03 || t > tl[tl.length - 1].e + .08) return { o: 0, w: 1, e };
  if (e >= 0) { const nx0 = tl[k + 1], f0 = nx0 ? clamp((t - v.s) / Math.max(.01, v.e - v.s), 0, 1) : 0;
    const b = f0 > .6 && nx0 ? coart(v, nx0, (f0 - .6) * 1.5) : v;
    return { o: lip.job.est ? Math.max(b.o, .35) : b.o, w: b.w, te: b.te, to: b.to, e }; }
  // anticipa leggermente il visema successivo (coarticolazione)
  const nx = tl[k + 1], f = nx ? clamp((t - v.s) / Math.max(.01, v.e - v.s), 0, 1) : 0;
  return f > .6 && nx ? coart(v, nx, (f - .6) * 1.5) : v;
}
// coarticolazione: la bocca va già verso la forma del suono successivo
const coart = (a, b, k) => ({ o: lerp(a.o, b.o, k), w: lerp(a.w, b.w, k), te: lerp(a.te || 0, b.te || 0, k), to: lerp(a.to || 0, b.to || 0, k) });

/* ---------- calibrazione automatica della sincronia labbra-voce (Impostazioni → Voce) ----------
   Il telefono dice al browser quanto ritardo hanno le casse, ma spesso sbaglia (cuffie Bluetooth, alcuni Android):
   le labbra partivano prima della voce. Qui lo misuriamo davvero con il microfono:
   1. Kairos fa 6 "clic" e ascolta quando arrivano al microfono → ritardo vero di casse/cuffie per le voci cloud
   2. dice una parola con la voce del dispositivo e misura quanto dopo l'inizio segnalato si sente davvero
   e regola da solo la sincronia (si può sempre ritoccare a mano). Da rifare se cambi cuffie o casse. */
async function lipCalibrate(out) {
  const say = (m) => { if (out) out.textContent = m; dbg('sincronia', m); };
  ensureAudio(); if (!actx) throw new Error('audio non disponibile');
  await actx.resume().catch(() => {});
  abortListening(); bargeDisarm('calibrazione'); stopSpeech();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const track = stream.getAudioTracks()[0], inLat = +(track.getSettings?.().latency) || (PLAT === 'and' ? .03 : .012);
  const src = actx.createMediaStreamSource(stream), an = actx.createAnalyser(); an.fftSize = 2048; src.connect(an);
  const N = an.fftSize, buf = new Float32Array(N), sr = actx.sampleRate;
  const onsets = []; let prev = actx.currentTime, thr = .03, floor = 0, lastOn = -1, poll = 0;
  const sample = (learn) => {
    an.getFloatTimeDomainData(buf);
    const now = actx.currentTime, pnow = performance.now(), n = Math.min(N, Math.max(0, Math.round((now - prev) * sr))); prev = now;
    for (let i = N - n; i < N; i++) {
      const v = Math.abs(buf[i]);
      if (learn) { floor = Math.max(floor, v); continue; }
      const tc = now - (N - i) / sr;
      if (v > thr && tc - lastOn > .3) { lastOn = tc; onsets.push({ c: tc, p: pnow - (now - tc) * 1000 }); }
    }
  };
  const listen = (ms, learn) => new Promise(res => { const t0 = performance.now(); poll = setInterval(() => { sample(learn); if (performance.now() - t0 > ms) { clearInterval(poll); res(); } }, 8); });
  try {
    say('Silenzio un attimo: ascolto il rumore di fondo…');
    await listen(500, true);
    thr = Math.max(.03, floor * 3);
    // 1. clic attraverso l'audio dell'app (lo stesso percorso di Cartesia ed ElevenLabs)
    say('Ascolta: faccio qualche clic…');
    audioWarm(); await new Promise(r => setTimeout(r, 350));
    const T0 = actx.currentTime + .3, clicks = [];
    for (let k = 0; k < 6; k++) {
      const T = T0 + k * .5, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square'; o.frequency.value = 1600; g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(.8, T + .001); g.gain.setValueAtTime(.8, T + .012); g.gain.linearRampToValueAtTime(0, T + .016);
      o.connect(g); g.connect(actx.destination); o.start(T); o.stop(T + .03); clicks.push(T);
    }
    const assumed = actx.currentTime - audibleTime();   // ritardo che il browser dichiara (e che già compensiamo)
    onsets.length = 0; lastOn = -1;
    await listen((T0 - actx.currentTime) * 1000 + 3200);
    const d = clicks.map(T => onsets.find(o => o.c >= T && o.c < T + .45)).map((o, k) => o ? o.c - clicks[k] : null).filter(x => x != null).sort((a, b) => a - b);
    if (d.length < 3) throw new Error('non ho sentito i clic: alza il volume, togli il silenzioso e riprova in un posto tranquillo');
    const mid = d.slice(Math.floor(d.length / 4), Math.ceil(d.length * 3 / 4) || 1);
    if (mid[mid.length - 1] - mid[0] > .08) throw new Error('misura instabile (troppo rumore intorno): riprova in un posto più silenzioso');
    const loop = d[Math.floor(d.length / 2)], real = Math.max(0, loop - inLat);
    const lipMs = Math.round(clamp((real - assumed) * 1000, -300, 500) / 10) * 10;
    dbg('sincronia', 'clic', { misurati_ms: d.map(x => Math.round(x * 1000)), microfono_ms: Math.round(inLat * 1000), dichiarato_ms: Math.round(assumed * 1000) });
    S.lipDelay = lipMs; save(); fillForm();
    let msg = `Casse/cuffie: ritardo vero ${Math.round(real * 1000)} ms, il telefono ne dichiarava ${Math.round(assumed * 1000)} → labbra ${lipMs > 0 ? '+' : ''}${lipMs} ms.`;
    // 2. voce del dispositivo: tra "inizio" segnalato e voce che si sente passa del tempo
    if (synth) {
      say(msg + '\nOra provo la voce del dispositivo…');
      const leads = [];
      for (let k = 0; k < 2; k++) {
        onsets.length = 0; lastOn = -1;
        let pStart = 0;
        const u = new SpeechSynthesisUtterance(k ? 'Pronto.' : 'Prova.'); u.lang = S.lang || 'it-IT'; const v = pickVoice(); if (v) u.voice = v; u.rate = ttsRate();
        const done = new Promise(r => { u.onend = r; u.onerror = r; setTimeout(r, 5000); });
        u.onstart = () => { pStart = performance.now(); };
        const l = listen(2600); synth.speak(u); await l; await done;
        const on = onsets.find(o => pStart && o.p > pStart - 50);
        if (pStart && on) leads.push(on.p - pStart - inLat * 1000);
        await new Promise(r => setTimeout(r, 300));
      }
      if (leads.length) {
        const lead = Math.round(clamp(leads.sort((a, b) => a - b)[0], 0, 1500));
        S.ttsLeadMs = Math.max(0, lead - lipMs); save();
        msg += `\nVoce del dispositivo: si sente ${lead} ms dopo l'inizio segnalato → compensato.`;
      } else msg += '\nVoce del dispositivo: non sono riuscito a misurarla (resta la regolazione predefinita).';
    }
    say(msg + '\nFatto! Se cambi cuffie o casse, rifai la calibrazione.');
    return msg;
  } finally {
    clearInterval(poll);
    try { src.disconnect(); } catch {}
    stream.getTracks().forEach(t => t.stop());
  }
}

/* qualità adattiva: se il telefono non regge i 60 fps alleggerisce il bagliore */
const perf = { n: 0, sum: 0, level: 2 };
function lowerQuality() {
  perf.level--;
  if (perf.level === 1) { A(el.blurA, 'stdDeviation', 3); A(el.blurB, 'stdDeviation', 8); }
  else if (perf.level === 0) { A(el.blurA, 'stdDeviation', 3); A(el.blurB, 'stdDeviation', 0); document.body.classList.add('low-fx'); }   // anche le mani senza alone
}

let lastFrame = 0;
function render(now) {
  requestAnimationFrame(render);
  const t = now / 1000;
  const rawDt = (now - (lastFrame || now)) / 1000; lastFrame = now;
  const dt = clamp(rawDt, 0, .05), s60 = dt * 60;
  const K = (k) => 1 - Math.pow(1 - k, s60);   // lerp indipendente dal refresh (60/90/120 Hz)
  if (rawDt > 0 && rawDt < .25 && perf.level > 0) {
    perf.sum += rawDt; perf.n++;
    if (perf.n >= 150) { if (perf.sum / perf.n > 1 / 42) lowerQuality(); perf.n = perf.sum = 0; }
  }
  motionStep(dt, t);
  // molle: le espressioni arrivano con un leggero rimbalzo, come i muscoli (passo fisso, stabile a ogni refresh)
  const steps = Math.max(1, Math.ceil(s60 / 1.25)), h = s60 / steps, damp = Math.pow(.72, h);
  const env = exprEnv(now); expr.emph = Math.max(0, expr.emph - dt * 2.5);
  for (const k of NUM_KEYS) TGT[k] = DYN.has(k) ? BASE[k] + (T[k] - BASE[k]) * env : T[k];
  for (let st = 0; st < steps; st++) for (const k of NUM_KEYS) { vel[k] = vel[k] * damp + (TGT[k] - cur[k]) * spring * h; cur[k] += vel[k] * h; }
  cur.heart = clamp(cur.heart, 0, 1); cur.star = clamp(cur.star, 0, 1);
  const kc = K(colorK);
  col = col.map((v, i) => lerp(v, T.rgb[i], kc)); col2 = col2.map((v, i) => lerp(v, T.rgb2[i], kc));
  const g1 = rgb(col), g2 = rgb(col2);
  if (g1 !== lastGlow) { root.style.setProperty('--glow', g1); lastGlow = g1; }
  if (g2 !== lastGlow2) { root.style.setProperty('--glow2', g2); lastGlow2 = g2; }

  // fase (ascolto / elaborazione / parlato) con transizioni morbide
  const kp = K(.12);
  ph.listen = lerp(ph.listen, phase === 'listening' ? 1 : 0, kp);
  ph.think = lerp(ph.think, phase === 'thinking' ? 1 : 0, kp);
  ph.speak = lerp(ph.speak, talking ? 1 : 0, kp);
  micLvl.v = Math.max(0, micLvl.v - dt * 1.6);

  // battito di ciglia
  if (!sleeping && now > blk.next && !(blk.start && now - blk.start < blk.dur)) {
    startBlink(now, Math.random() < .1 ? .55 + Math.random() * .3 : 1);
    if (!blk.double && Math.random() < .16) { blk.double = true; blk.next = now + blk.dur + 70 + Math.random() * 60; }
    else { blk.double = false; blk.next = now + nextBlinkDelay(); }
  }
  let blinkL = blinkAt(now), blinkR = blinkAt(now - 14);
  // dito nell'occhio: quell'occhio si strizza e resta chiuso un attimo
  const pkp = poke.t0 ? (now - poke.t0) / 900 : 1;
  if (pkp < 1 && poke.eye) { const sq = pkp < .55 ? 1 : 1 - (pkp - .55) / .45; if (poke.eye < 0) blinkL = Math.max(blinkL, sq); else blinkR = Math.max(blinkR, sq); }

  // micro-espressioni: sopracciglia che guizzano, angolo della bocca, più frequenti mentre parla
  if (now > micro.next && !sleeping) {
    const r = Math.random();
    micro.tBL = r < .35 ? -(3 + Math.random() * 6) : 0;
    micro.tBR = r < .2 ? micro.tBL : (r > .35 && r < .6 ? -(3 + Math.random() * 6) : 0);
    micro.tAs = r > .6 && r < .85 ? (Math.random() - .5) * 9 : 0;
    micro.next = now + (talking ? 600 + Math.random() * 1200 : phase === 'listening' ? 1800 + Math.random() * 2500 : 2500 + Math.random() * 4500);
    micro.end = now + 250 + Math.random() * 500;
  }
  if (now > micro.end) micro.tBL = micro.tBR = micro.tAs = 0;
  micro.bL = lerp(micro.bL, micro.tBL, K(.2)); micro.bR = lerp(micro.bR, micro.tBR, K(.2)); micro.as = lerp(micro.as, micro.tAs, K(.12));
  // gesti del parlato e spontanei, poi rumore organico (più vivo quando parla, quasi fermo quando dorme)
  speechTick(now); idleTick(now); ovEval(now);
  const na = sleeping ? .25 : talking ? 1.5 : phase === 'listening' ? .7 : 1;
  const nBL = nz(t * .9, 1) * 2.4 * na, nBR = nz(t * .9, 2) * 2.4 * na, nLid = nz(t * .6, 3) * .035 * na, nAs = nz(t * .8, 4) * 2.6 * na,
    nC = nz(t * .5, 5) * 1.8 * na, nTilt = nz(t * .37, 6) * 1.8 * na, nEh = nz(t * .7, 7) * 1.3 * na, nBal = nz(t * .45, 8) * 1.6 * na;

  // sbadiglio (anche spontaneo per la personalità pigra)
  const lazy = persona().yawn && !talking && phase === 'idle';
  if ((mood === 'assonnato' || sleeping || lazy) && now > yawnAt && !talking && phase !== 'listening') { yawnStart = now; yawnAt = now + (lazy ? 9000 + Math.random() * 9000 : 8000 + Math.random() * 7000); }
  const yp = (now - yawnStart) / 2600, yawn = yp > 0 && yp < 1 ? Math.sin(Math.PI * yp) ** 1.5 : 0;

  // risata
  const lau = cur.laugh > .05 ? Math.abs(Math.sin(t * 12.5)) * cur.laugh : 0;

  // sguardo: saccadi rapide + fissazioni + micro-saccadi; quando ascolta ti guarda
  if (now - lastPointer > 2500) {
    if (now > saccade.t) {
      const quick = mood === 'pensieroso' || mood === 'preoccupato' || phase === 'thinking';
      const atYou = phase === 'listening' || (talking && Math.random() < .6);
      const nx = atYou ? (Math.random() - .5) * .25 : (Math.random() - .5) * .9, ny = atYou ? (Math.random() - .5) * .2 : (Math.random() - .5) * .55;
      if (Math.hypot(nx - saccade.x, ny - saccade.y) > .55 && Math.random() < .3) startBlink(now);   // si sbatte spesso le palpebre nei grandi spostamenti
      saccade = { x: nx, y: ny, t: now + (quick ? 450 : 800) + Math.random() * (quick ? 900 : 2600) };
    }
    gaze.tx = saccade.x; gaze.ty = saccade.y;
  }
  if (now > gaze.mNext) { gaze.mx = (Math.random() - .5) * .06; gaze.my = (Math.random() - .5) * .05; gaze.mNext = now + 220 + Math.random() * 600; }
  // movimento del telefono: gli occhi ti cercano e compensano le rotazioni
  const dz = mot.dizzy, dzx = dz ? Math.cos(t * 9) * .7 * dz : 0, dzy = dz ? Math.sin(t * 9) * .5 * dz : 0;
  const gx = clamp(gaze.tx + gaze.mx + cur.gx + D.gx + mot.vorX + mot.px * .25 + dzx, -1, 1), gy = clamp(gaze.ty + gaze.my + cur.gy + D.gy - mot.py * .6 + mot.vorY + dzy, -1, 1);
  let gxx = gx, gyy = gy, rollLid = 0, ks = K(dz > .1 ? .3 : now - lastPointer < 2500 ? .2 : .32);
  if (gest.kind === 'eyeroll') {
    const p = (now - gest.t0) / gest.dur;
    if (p >= 1) gest.kind = null;
    else {
      const e = p < .5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2, a = Math.PI * (1 - e), env = Math.sin(Math.PI * Math.min(1, p * 1.15));
      gxx = lerp(gx, Math.cos(a) * .85 * gest.dir, env); gyy = lerp(gy, -Math.sin(a) * .95 - .15, env);
      rollLid = .22 * env; ks = K(.45);
    }
  }
  gaze.x = lerp(gaze.x, gxx, ks); gaze.y = lerp(gaze.y, gyy, ks);
  const ox = gaze.x * 16, oy = gaze.y * 12;
  // parallasse: i tratti scivolano verso il lato più basso, ognuno con la sua profondità
  const ppx = mot.px * 9, ppy = mot.py * 6, turn = mot.px * .07;
  const breath = 1 + Math.sin(t * 1.3) * .015;

  // azione in corso (urla, balla, esce di scena…): spostamenti e forme che si sommano all'espressione
  let aX = 0, aY = 0, aR = 0, aS = 1, aOpen = 0, aW = 1, aShake = 0, winkL = 0, wrapX = 0, wrapY = 0;
  if (act.kind) {
    const p = (now - act.t0) / act.dur;
    if (p >= 1) endAction();
    else {
      const env = Math.min(1, p * 6, (1 - p) * 6), sm = (x) => x * x * (3 - 2 * x);
      switch (act.kind) {
        case 'urla': aOpen = 42 * env; aW = 1 + .3 * env; aShake = 5 * env; aS = 1 + .08 * env; aY = -8 * env; break;
        case 'mangia':
          if (!talking) aOpen = (3 + 17 * Math.abs(Math.sin(t * 8.5))) * env;
          aW = 1 - .2 * env; aY = Math.abs(Math.sin(t * 8.5)) * 3 * env;
          if (now > act.fxAt) { spawnFx('crumb'); act.fxAt = now + 240; }
          break;
        case 'balla':
          aR = Math.sin(t * 6.5) * 13 * env; aX = Math.sin(t * 3.25) * 24 * env; aY = -Math.abs(Math.sin(t * 6.5)) * 16 * env;
          if (now > act.fxAt) { spawnFx('note'); act.fxAt = now + 420; }
          break;
        case 'canta':
          aR = Math.sin(t * 3) * 6 * env; if (!talking) aOpen = (6 + 12 * Math.abs(Math.sin(t * 3.6))) * env;
          if (now > act.fxAt) { spawnFx('note'); act.fxAt = now + 360; }
          break;
        case 'salta': { const j = Math.sin(Math.PI * p); aY = -80 * j; aS = p < .1 || p > .9 ? .94 : 1 + .03 * j; break; }
        case 'gira': aR = 360 * (p < .5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2); break;
        case 'ridi': aY = -Math.abs(Math.sin(t * 12)) * 6 * env; aR = Math.sin(t * 6) * 3 * env; break;
        case 'piangi': if (now > act.fxAt) { spawnFx('tear'); act.fxAt = now + 320; } aY = Math.sin(t * 9) * 1.5 * env; break;
        case 'annuisci': aY = Math.sin(p * Math.PI * 4) * 12 * env; break;
        case 'nega': aX = Math.sin(p * Math.PI * 6) * 18 * env; aR = Math.sin(p * Math.PI * 6) * 4 * env; break;
        case 'occhiolino': winkL = Math.sin(Math.PI * p); break;
        case 'vibra': aShake = 7 * env; aX = Math.sin(t * 90) * 4 * env; aR = Math.sin(t * 70) * 2.5 * env; aS = 1 + .03 * env; break;
        case 'esci':   // esce a destra a passetti, resta fuori un po', rientra da sinistra
          wrapX = p < .3 ? sm(p / .3) * 130 : p < .7 ? 130 : -130 + sm((p - .7) / .3) * 130;
          if (p < .3 || p > .7) { aY = -Math.abs(Math.sin(t * 10)) * 10; aR = Math.sin(t * 10) * 6; }
          break;
        case 'nasconditi':   // scende sotto lo schermo, sbircia, poi torna su
          wrapY = (p < .2 ? sm(p / .2) : p < .8 ? 1 : 1 - sm((p - .8) / .2)) * 90 - (p > .42 && p < .62 ? Math.sin((p - .42) / .2 * Math.PI) * 30 : 0);
          break;
      }
    }
  }
  const wt = wrapX || wrapY ? `translate(${wrapX.toFixed(1)}vw, ${wrapY.toFixed(1)}vh)` : '';
  if (wt !== lastWrapT) { el.wrap.style.transform = wt; lastWrapT = wt; }

  // occhi + palpebre
  const lidExtra = Math.max(sleeping ? .97 : 0, yawn * .75, mot.faceDown ? .97 : 0);
  drawEye(-1, LX, cur.eLw * (1 - turn), (cur.eLh - micro.bL * .5 + D.eh + nEh) * breath * (1 - turn * .5), cur.lift, cur.ltL + lau * .1 + rollLid + D.lt + nLid, cur.laL, cur.lb + lau * .25 + D.lb, ox + ppx, oy + ppy, Math.max(blinkL, lidExtra, winkL), t);
  drawEye(1, RX, cur.eRw * (1 + turn), (cur.eRh - micro.bR * .5 + D.eh - nEh * .6) * breath * (1 + turn * .5), cur.lift, cur.ltR + lau * .1 + rollLid + D.lt + nLid * .8, cur.laR, cur.lb + lau * .25 + D.lb, ox + ppx, oy + ppy, Math.max(blinkR, lidExtra), t);

  // sopracciglia: si muovono con l'enfasi del parlato e si alzano quando ascolta
  const emph = talking ? talk * 4 : 0;
  const bob2 = Math.sin(t * 3) * 1;
  const by = (v, m) => EYE_Y + v + oy * .4 + ppy * 1.4 + bob2 + m - emph - yawn * 10 - lau * 3 - ph.listen * 3;
  A(el.browL, 'd', browPath(LX + ox * .5 + ppx * 1.4, by(cur.byL + D.by + D.byL + nBL, micro.bL), cur.bal + D.bal + nBal, cur.barc, -1));
  A(el.browR, 'd', browPath(RX + ox * .5 + ppx * 1.4, by(cur.byR + D.by + D.byR + nBR, micro.bR), cur.bar + D.bal - nBal * .7, cur.barc, 1));
  const bo = clamp(Math.max(cur.bo, (Math.abs(micro.bL) + Math.abs(micro.bR)) / 10, Math.abs(D.by) / 9 + Math.abs(D.bal) / 12, yawn * .6, talking ? talk * .35 : 0, ph.listen * .45), 0, 1);
  A(el.browL, 'opacity', n1(bo)); A(el.browR, 'opacity', n1(bo));

  // bocca: visemi dal testo (o dai tempi esatti di ElevenLabs) + volume reale dell'audio
  let tw = 1, vte = 0, vto = 0;
  if (talking) {
    const v = lipSample(), lvl = curSrc && analyser ? audioLevelSynced() : -1;
    // voce cloud senza audio in riproduzione (non ancora partito o rete in ritardo): bocca chiusa, mai labiale "a vuoto"
    if (lip.clock === 'audio' && !curSrc) talkTarget = 0;
    // la bocca si apre solo se in quell'istante si sente davvero la voce (inviluppo dell'audio o volume misurato)
    else if (v) { const g = v.e != null && v.e >= 0 ? v.e : lvl; talkTarget = v.o; tw = v.w; vte = v.te || 0; vto = v.to || 0; if (g >= 0) talkTarget *= g < .04 ? 0 : .5 + .7 * g; }
    else if (lvl >= 0) talkTarget = lvl;
    else if (lip.clock === 'type') { if (now - lastFlap > 85) { talkTarget = Math.random() < .2 ? .1 : .35 + Math.random() * .65; lastFlap = now; } }   // solo testo scritto, senza voce
    else talkTarget = 0;   // voce non ancora uscita: bocca ferma
  } else talkTarget = 0;
  talk = lerp(talk, talkTarget, K(.5)); talkW = lerp(talkW, tw, K(.4));
  talkTe = lerp(talkTe, talking ? vte : 0, K(.45)); talkTo = lerp(talkTo, talking ? vto : 0, K(.45));
  const shapeK = clamp(talk * 1.6, 0, 1);
  const mw = Math.max(16, (cur.mW + D.mW + talk * 8 - yawn * 14) * (1 + (talkW - 1) * shapeK * .75) * aW), hw = mw / 2;
  const mx = 200 + ox * .6 + ppx * .7, my = MY + cur.mY + oy * .5 + ppy * .7 - ph.listen * 1.5;
  const open = Math.max(0, cur.mO + D.mO + talk * 24 + yawn * 46 + lau * 12 + aOpen + (sleeping && !offMode ? Math.sin(t * 1.4) * 3 + 3 : 0));
  const c = cur.mC + D.mC + nC * (1 - yawn) - yawn * cur.mC, w = cur.wv * Math.sin(t * 4), as = cur.mAs + micro.as + D.mAs + nAs + speech.as * clamp(talk * 2, 0, 1);
  const yL = my + as * .3, yR = my - as, cy = my + c * .9;
  const lift = open * (.45 - clamp(c / 60, 0, .3));
  const up = `M${n1(mx - hw)} ${n1(yL)} C${n1(mx - hw / 3)} ${n1(cy - w - lift)} ${n1(mx + hw / 3)} ${n1(cy + w - lift)} ${n1(mx + hw)} ${n1(yR)}`;
  const lo = ` C${n1(mx + hw / 3)} ${n1(cy + open * 1.3 + w)} ${n1(mx - hw / 3)} ${n1(cy + open * 1.3 - w)} ${n1(mx - hw)} ${n1(yL)}Z`;
  A(el.mouth, 'd', up + (open > 1 ? lo : ''));
  A(el.mouthClipPath, 'd', up + lo);
  el.mouth.style.setProperty('--mouth-fill', open > 1 ? n1(clamp(open / 14, 0, 1) * .3) : 0);
  // denti e lingua dentro la bocca
  const d = Math.min(open * .38, 7), sx = .8;
  A(el.teeth, 'd', `M${n1(mx - hw * sx)} ${n1(yL + d)} C${n1(mx - hw / 3)} ${n1(cy - w - lift + d)} ${n1(mx + hw / 3)} ${n1(cy + w - lift + d)} ${n1(mx + hw * sx)} ${n1(yR + d)}`);
  // denti: dell'espressione (sorriso aperto, rabbia), del parlato (E, I, S, Z, F) o del labbro morso
  A(el.teeth, 'stroke-width', n1(clamp(Math.max(open * .38, D.teeth * 3.5, talkTe * 3.2), 0, 8)));
  A(el.teeth, 'opacity', n1(clamp(Math.max(open > 8 ? cur.teeth * clamp((open - 8) / 10, 0, 1) * .9 : 0, talkTe * clamp(open / 5, 0, 1) * .8, D.teeth * .85), 0, 1)));
  const lowMid = my + .75 * (c * .9 + open * 1.3);
  A(el.tongue, 'cx', n1(mx + w * .2)); A(el.tongue, 'cy', n1(lowMid - open * .12 - talkTo * open * .45));   // L, T, D, N: la punta sale verso i denti
  A(el.tongue, 'rx', n1(hw * .45)); A(el.tongue, 'ry', n1(Math.max(0, open * .32)));
  A(el.tongue, 'opacity', n1(Math.max(open > 10 ? clamp(cur.tongue, 0, 1) * .85 : 0, talkTo * clamp((open - 3) / 6, 0, 1) * .8)));

  // guance: gradiente radiale che sfuma a zero sui bordi
  const blush = clamp(cur.blush + D.blush, 0, 1.2) * (.85 + Math.sin(t * 2) * .15);
  const bcy = 242 - cur.lb * 10 + ppy * .8;
  A(el.blushL, 'opacity', n1(blush)); A(el.blushR, 'opacity', n1(blush));
  A(el.blushL, 'cy', n1(bcy)); A(el.blushR, 'cy', n1(bcy));
  A(el.blushL, 'cx', n1(116 + ppx * .8)); A(el.blushR, 'cx', n1(284 + ppx * .8));

  // orecchie "a onde": si alzano quando ascolta e pulsano con la tua voce
  const lv = micLvl.v, L1 = ph.listen;
  for (const side of [-1, 1]) {
    const e1 = side < 0 ? el.earL1 : el.earR1, e2 = side < 0 ? el.earL2 : el.earR2;
    const x0 = 200 + side * (102 + L1 * 6) + ox * .3 + ppx * 1.2, y0 = EYE_Y + 2 + oy * .3 + ppy * 1.1 - L1 * 4;
    const r1 = 11 + lv * 3, r2 = 20 + lv * 6, x1 = x0 + side * (2 + lv * 3), x2 = x0 + side * (11 + lv * 7);
    A(e1, 'd', `M${n1(x1)} ${n1(y0 - r1)} Q${n1(x1 + side * r1 * .8)} ${n1(y0)} ${n1(x1)} ${n1(y0 + r1)}`);
    A(e2, 'd', `M${n1(x2)} ${n1(y0 - r2)} Q${n1(x2 + side * r2 * .8)} ${n1(y0)} ${n1(x2)} ${n1(y0 + r2)}`);
    A(e1, 'opacity', n1(L1 * (.55 + lv * .45)));
    A(e2, 'opacity', n1(L1 * (.2 + lv * .7) * (.75 + .25 * Math.sin(t * 5))));
  }
  // alone: più intenso quando ascolta, respira quando pensa, pulsa con la voce quando parla
  const halo = .1 + L1 * (.16 + lv * .22) + ph.think * (.12 + .1 * Math.sin(t * 3.2)) + ph.speak * talk * .3;
  A(el.halo, 'opacity', n1(clamp(halo, 0, .7) * 100) / 100);
  A(el.halo, 'cx', n1(200 - ppx * .6)); A(el.halo, 'cy', n1(225 - ppy * .6));
  // puntini che orbitano sopra la testa mentre elabora
  const th = ph.think;
  [el.orb1, el.orb2, el.orb3].forEach((o, i) => {
    const a = t * 3.4 + i * 2.094, front = (Math.sin(a) + 1) / 2;
    A(o, 'cx', n1(200 + Math.cos(a) * 34 + ppx)); A(o, 'cy', n1(128 + Math.sin(a) * 8 + ppy));
    A(o, 'r', n1(3 + front * 2)); A(o, 'opacity', n1(th * (.35 + .65 * front)));
  });

  // tocco: il volto si ritrae dal dito e oscilla tornando a posto
  if (poke.t0 && now - poke.t0 < 700) { const q = (now - poke.t0) / 700, f = (1 - q) ** 2; aX += -poke.dx * 12 * f + Math.sin(q * 20) * 3 * f; aY += -poke.dy * 9 * f; aS *= 1 - .06 * f; }
  // gesti della testa (annuire, scuotere, inclinare, sporgersi) e oscillazione lenta
  aX += D.aX; aY += D.aY; aR += D.aR + nTilt; aS *= 1 + D.sc;
  // corpo: fluttuazione, inclinazione, tremore, risata, postura di ascolto
  const fy = Math.sin(t * 1.6 * Math.max(.5, cur.bob)) * 6 * cur.bob - lau * 5 - L1 * 3 - (talking ? talk * 1.5 : 0) + aY;
  const sx2 = (cur.shake > .05 ? (Math.random() - .5) * cur.shake * 3 : 0) + (aShake ? (Math.random() - .5) * aShake * 3 : 0) + aX;
  const rot = cur.tilt + gaze.x * 2 + L1 * 3 + (sleeping ? Math.sin(t * .8) * 3 + 4 : 0) + yawn * -4 + mot.rot + (dz ? Math.sin(t * 5) * 7 * dz : 0) + aR;
  const lean = L1 * .03;
  const scx = (1 + mot.sq * .6 + mot.zoom + lean) * aS, scy = (1 - mot.sq + mot.zoom + lean) * aS;
  A(el.body, 'transform', `translate(${(sx2 + mot.bx).toFixed(2)} ${(fy + mot.by).toFixed(2)}) rotate(${rot.toFixed(2)} 200 220)` +
    (Math.abs(scx - 1) > .001 || Math.abs(scy - 1) > .001 ? ` translate(200 220) scale(${scx.toFixed(4)} ${scy.toFixed(4)}) translate(-200 -220)` : ''));

  // mani (seguono il corpo: sono nel suo gruppo)
  handsTick(now, t, dt, s60);
  // effetti ambientali
  if (T.fx && now > fxTimer) { spawnFx(T.fx); fxTimer = now + (T.fx === 'heart' || T.fx === 'sparkle' ? 650 : 1300) / Math.max(.5, moodI); }
  if (sleeping && !offMode && now > fxTimer) { spawnFx('zzz'); fxTimer = now + 1300; }
}

/* ---------- mani da cartone animato: guanti bianchi, gesti all'italiana ----------
   Due mani senza braccia, guanti bianchi a quattro dita con il polsino arrotolato (come nei cartoni degli anni '40),
   che rendono il volto più espressivo e parlano "all'italiana":
   - GESTI DEL PARLATO: dal testo di ogni frase (come per sopracciglia e testa) partono i gesti nel punto giusto:
     la mano a borsa sulle domande ("ma che vuoi?"), l'indice puntato su "tu", il ditino che fa no, il pollice su "perfetto",
     le dita che contano su "primo, secondo, terzo" (si parte dal pollice, come in Italia), le mani larghe su "enorme",
     l'applauso su "bravo", il bacio dello chef su "squisito", le mani giunte su "mamma mia", la mano sul mento su "secondo me"…
   - GESTI DELLE EMOZIONI: sorpreso → mani sulle guance, imbarazzato → mano in faccia, spaventato → si copre gli occhi,
     perplesso → si gratta la testa, entusiasta → pugno alzato, sarcastico → applauso lento;
   - COMANDI: "applaudi", "saluta", "pollice su", "conta fino a tre", "mani in alto", "fai il gesto italiano"…;
     il modello li può mettere nella risposta con il tag [mano:NOME];
   - quantità regolabile in Impostazioni → Carattere (S.gestures: spente, misurate, all'italiana).
   Ogni mano è descritta da pochi numeri (posizione del polso, rotazione, scala, apertura e piegatura di ogni dito,
   palmo o dorso) che seguono delle molle: i gesti si fondono uno nell'altro senza scatti. */
const HK = ['x', 'y', 'r', 's', 'sp', 'c0', 'c1', 'c2', 'c3', 'bk', 'op'];
const H_REST = { x: 306, y: 356, r: 16, s: .92, sp: .25, c0: .35, c1: .3, c2: .35, c3: .42, bk: 0, op: 1 };
const FIST = { c0: .85, c1: 1, c2: 1, c3: 1 };
const hand = [{}, {}].map(() => ({ cur: {}, vel: {}, el: null }));
const hgs = [];   // gesti delle mani in corso
const hfx = { clapAt: 0, chef: false, idea: false };
const gestK = () => (S.gestures === 'spente' ? 0 : S.gestures === 'misurate' ? .45 : 1);
// posa per la mano destra dello schermo; quella sinistra è la stessa, specchiata
const HP = (o) => ({ x: 292, y: 290, r: 0, s: 1, sp: .3, c0: 0, c1: 0, c2: 0, c3: 0, bk: 0, op: 1, ...o });
const mirrorPose = (o) => (o ? { ...o, x: 400 - o.x, r: -o.r } : o);
/* ogni gesto: quale mano usa (1 = una, 2 = entrambe), durata tipica e posa in funzione di p (0→1), t (secondi) e g (il gesto) */
const HG = {
  spiega:    { n: 1, dur: 1100, f: (p, t) => HP({ x: 286, y: 296 + Math.sin(p * Math.PI * 2) * 7, r: 24, sp: .75, c0: .1, c1: .05, c2: .05, c3: .12 }) },
  apre:      { n: 2, dur: 1300, f: (p, t) => HP({ x: 300, y: 292 - Math.sin(p * Math.PI) * 8, r: 34, sp: .8, c1: .05, c2: .05, c3: .1 }) },
  borsa:     { n: 1, dur: 1500, f: (p, t, g) => HP({ x: 282, y: 282 + Math.sin(t * (g.fast ? 17 : 12)) * 9, r: -6, sp: -1, c0: .1, c1: .12, c2: .08, c3: .14 }) },
  punta:     { n: 1, dur: 1000, f: (p) => HP({ x: 266, y: 298, r: -32, s: 1 + .14 * Math.sin(Math.min(1, p * 2.5) * Math.PI), sp: 0, ...FIST, c1: 0 }) },
  ditino:    { n: 1, dur: 1300, f: (p, t) => HP({ x: 276, y: 262, r: Math.sin(t * 15) * 22, sp: 0, ...FIST, c1: 0 }) },
  pollice:   { n: 1, dur: 1300, f: (p, t) => HP({ x: 286, y: 284 - Math.sin(Math.min(1, p * 3) * Math.PI) * 10, r: 58, ...FIST, c0: 0 }) },
  chef:      { n: 1, dur: 1700, f: (p) => p < .45 ? HP({ x: 224, y: 268, r: -18, s: .9, sp: -1, c0: .1, c1: .1, c2: .1, c3: .1 })
                                                 : HP({ x: 300, y: 226, r: 26, sp: 1, s: 1.05 }) },
  applauso:  { n: 2, dur: 2600, f: (p, t, g) => { const o = Math.abs(Math.sin(t * Math.PI * (g.slow ? 1.4 : 3.4))); g.open = o; return HP({ x: 219 + o * 40, y: 304, r: -28 + o * 10, sp: .1 }); } },
  ciao:      { n: 1, dur: 2000, f: (p, t) => HP({ x: 302, y: 206, r: Math.sin(t * 11) * 24, sp: .6 }) },
  boh:       { n: 2, dur: 1500, f: (p) => HP({ x: 312, y: 286 - Math.sin(p * Math.PI) * 12, r: 58, sp: .6 }) },
  grande:    { n: 2, dur: 1500, f: (p) => HP({ x: 318 + p * 14, y: 236, r: 38, sp: 1 }) },
  poco:      { n: 1, dur: 1300, f: (p, t) => HP({ x: 262, y: 280, r: -12, sp: -.2, c0: .15 + Math.sin(t * 9) * .1, c1: .35, c2: 1, c3: 1 }) },
  mento:     { n: 1, dur: 2200, f: (p, t) => HP({ x: 240, y: 338, r: -30, s: .9, sp: .1, c0: .5, c1: .25 + Math.max(0, Math.sin(t * 7)) * .3, c2: .85, c3: .9 }) },
  facepalm:  { n: 1, dur: 2000, f: (p) => HP({ x: 206, y: 256, r: -12, s: 1.22, sp: .22, bk: 1 }) },
  occhi:     { n: 2, dur: 2200, f: (p) => HP({ x: 252, y: 266, r: -6, s: 1.08, sp: p > .4 && p < .7 ? .9 : .05, bk: 1 }) },
  guance:    { n: 2, dur: 1800, f: (p) => HP({ x: 292, y: 302, r: -24, sp: .2 }) },
  preghiera: { n: 2, dur: 1600, f: (p, t) => HP({ x: 211, y: 306 + Math.sin(t * 11) * 7, r: -5, sp: -.25 }) },
  stop:      { n: 1, dur: 1200, f: (p) => HP({ x: 284, y: 262, r: -4, s: 1.12 + .06 * Math.sin(Math.min(1, p * 3) * Math.PI), sp: .35 }) },
  conta:     { n: 1, dur: 1100, f: (p, t, g) => { const k = g.n || 1; return HP({ x: 292, y: 262, r: 8, c0: k >= 1 ? 0 : 1, c1: k >= 2 ? 0 : 1, c2: k >= 3 ? 0 : 1, c3: k >= 4 ? 0 : 1, sp: .5 }); } },
  pugno:     { n: 1, dur: 1500, f: (p, t) => HP({ x: 300, y: 214 + Math.sin(t * 12) * 10, r: 6, ...FIST }) },
  alto:      { n: 2, dur: 1800, f: (p, t) => HP({ x: 318, y: 178 + Math.sin(t * 8) * 6, r: 16, sp: .85 }) },
  orecchio:  { n: 1, dur: 1800, f: (p) => HP({ x: 324, y: 232, r: -26, sp: 0, c0: .3, c1: .35, c2: .35, c3: .35 }) },
  cosicosi:  { n: 1, dur: 1400, f: (p, t) => HP({ x: 280, y: 292, r: 72 + Math.sin(t * 9) * 22, sp: .1, bk: .5 }) },
  idea:      { n: 1, dur: 1300, f: (p) => HP({ x: 298, y: 210 - Math.sin(Math.min(1, p * 3) * Math.PI) * 8, r: -4, ...FIST, c1: 0 }) },
  gratta:    { n: 1, dur: 2000, f: (p, t) => HP({ x: 300, y: 172, r: -40, sp: .2, c0: .3, c1: .45 + Math.sin(t * 14) * .3, c2: .45 + Math.sin(t * 14 + 1) * .3, c3: .5 + Math.sin(t * 14 + 2) * .3, bk: .6 }) },
  io:        { n: 1, dur: 1200, f: (p) => HP({ x: 230, y: 340, r: -48, sp: .1, c0: .2 }) },
  mostra:    { n: 2, dur: 2600, f: (p) => HP({ x: 300, y: 250, r: 10, sp: .6, bk: p > .35 && p < .7 ? 1 : 0 }) }
};
const HAND_ALIAS = { applaudi: 'applauso', applausi: 'applauso', battimani: 'applauso', clap: 'applauso', saluta: 'ciao', saluto: 'ciao', wave: 'ciao',
  thumbsup: 'pollice', pollicione: 'pollice', ok: 'pollice', bacio: 'chef', bacetto: 'chef', perfetto: 'chef', manoaborsa: 'borsa', machevuoi: 'borsa', carciofo: 'borsa',
  pigna: 'borsa', gestoitaliano: 'borsa', indica: 'punta', tu: 'punta', no: 'ditino', dito: 'ditino', spallucce: 'boh', bho: 'boh', nonso: 'boh', enorme: 'grande', larghe: 'grande',
  pochino: 'poco', pensa: 'mento', pensatore: 'mento', vergogna: 'facepalm', manoinfaccia: 'facepalm', copriocchi: 'occhi', paura: 'occhi', sorpresa: 'guance', mammamia: 'preghiera',
  tiprego: 'preghiera', manigiunte: 'preghiera', basta: 'stop', aspetta: 'stop', alt: 'stop', evviva: 'pugno', vittoria: 'pugno', maniinalto: 'alto', urra: 'alto', ascolta: 'orecchio',
  cosi: 'cosicosi', insomma: 'cosicosi', eureka: 'idea', grattati: 'gratta', testa: 'gratta', me: 'io', mani: 'mostra', manine: 'mostra', guanti: 'mostra' };
const normHand = (x) => { x = (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); const n = x.replace(/\d+$/, ''); return HG[n] ? n : HAND_ALIAS[n] || null; };
// "conta fino a 3" e [mano:conta:3]: un gesto per numero (con la seconda mano oltre il quattro)
function handCount(n, at = 0) {
  n = clamp(Math.round(+n || 3), 1, 8);
  for (let k = 1; k <= n; k++) {
    const d = k === n ? 1700 : 900;   // l'ultimo numero resta un po' di più
    setTimeout(() => { handAdd('conta', d, 1, 1, { n: Math.min(k, 4) }); if (k > 4) handAdd('conta', d, 1, 0, { n: k - 4 }); }, at + (k - 1) * 650);
  }
}
let handLast = 0, handSide = 1;
function handAdd(kind, dur, amp = 1, side, extra = {}) {
  const G = HG[kind]; if (!G) return;
  if (side == null) { side = G.n === 2 ? 2 : handSide; if (G.n !== 2 && Math.random() < .35) handSide = 1 - handSide; }
  if (G.n === 2) side = 2;
  const now = performance.now();
  // un gesto nuovo prende il posto di quello in corso sulla stessa mano (che sfuma via)
  for (const g of hgs) if ((g.side === side || g.side === 2 || side === 2) && g.end > now + 220) g.end = now + 220;
  if (hgs.length > 8) hgs.shift();
  hgs.push({ kind, t0: now, dur: dur || G.dur, end: now + (dur || G.dur), amp, side, ...extra });
  handLast = now;
  if (kind === 'chef') hfx.chef = false;
  if (kind === 'idea') hfx.idea = false;
}
// i gesti scelti dal volto (emozioni, parlato) rispettano la quantità impostata e non si accavallano troppo
function handMaybe(kind, prob = 1, dur, side, extra) {
  const k = gestK();
  if (!k || sleeping || Math.random() > prob * k || performance.now() - handLast < 900 / k) return false;
  handAdd(kind, dur, 1, side, extra); return true;
}
/* comandi a voce che riguardano le mani (riconosciuti nella frase dell'utente) */
const HAND_RX = [
  ['applauso', "applaudi|applaudire|batti (?:le )?mani|battere le mani|(?:fai |fammi )?(?:un )?applauso|clap"],
  ['ciao', "saluta(?:mi)?(?: con la mano)?\\b|fai ciao|fammi ciao|salutami"],
  ['pollice', "pollice (?:in )?su|fai (?:il )?pollice|like"],
  ['chef', "bacio dello chef|fai lo chef"],
  ['borsa', "(?:fai |fammi )?(?:il )?gesto (?:italiano|all'italiana)|ma che vuoi|mano a (?:borsa|pigna|carciofo)|gesticola|parla con le mani|fai l'italiano"],
  ['facepalm', "facepalm|mano in faccia|mettiti le mani in faccia|mano sulla fronte"],
  ['occhi', "copriti gli occhi|chiudi gli occhi con le mani|non guardare"],
  ['alto', "mani in alto|alza le mani|braccia in alto"],
  ['boh', "fai spallucce|alza le spalle"],
  ['mostra', "(?:fammi vedere|mostrami|fai vedere) (?:le )?(?:tue )?mani|che mani hai|hai le mani"],
  ['gratta', "grattati la testa"],
  ['pugno', "(?:alza il|fai il) pugno|pugno in alto"],
  ['ditino', "fai (?:il )?ditino|fai no col dito|fai no con il dito"],
  ['mento', "fai il pensatore|mano sul mento"],
  ['ciao', "fai ciao ciao"]
];
const COUNT_RX = /\bconta(?:mi)?\s+(?:con le (?:dita|mani)\s+)?(?:fino\s+)?a\s+(\d+|uno|due|tre|quattro|cinque|sei|sette|otto)\b|\bconta con le (?:dita|mani)\b/;
const NUM_IT = { uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8 };
function detectHand(text) {
  const t = cmdText(text);
  const c = COUNT_RX.exec(t);
  if (c) return { kind: 'conta', n: c[1] ? (NUM_IT[c[1]] || +c[1]) : 3 };
  for (const [kind, rx] of HAND_RX) if (new RegExp(CMD_LEAD + '(?:' + rx + ')', 'i').test(t)) return { kind };
  return null;
}
// esegue un gesto chiesto (dall'utente o dal modello con [mano:NOME]); i comandi durano un po' di più
function doHand(h) {
  if (!h) return;
  if (sleeping) activity();
  if (h.kind === 'conta') { handCount(h.n || 3); return; }
  const G = HG[h.kind]; if (!G) return;
  if (hgs.some(g => g.kind === h.kind && g.end > performance.now() + 400)) return;   // già in corso (comando e tag insieme)
  handAdd(h.kind, h.kind === 'applauso' ? 3400 : Math.max(G.dur, 1800), 1, G.n === 2 ? 2 : 1);
  if (h.kind === 'applauso') haptic([15, 140, 15, 140, 15, 140, 15]);
}
/* gesti delle mani per l'emozione appena mostrata */
const EMO_HANDS = { sorpreso: ['guance', .45], stupito: ['guance', .55], imbarazzato: ['facepalm', .55], colpevole: ['facepalm', .4], spaventato: ['occhi', .6],
  perplesso: [['gratta', 'borsa'], .55], confuso: ['gratta', .55], entusiasta: [['pugno', 'alto', 'applauso'], .55], euforico: [['alto', 'pugno'], .6],
  sarcastico: [['applauso', 'borsa'], .4], arrabbiato: ['borsa', .55], furioso: ['borsa', .7], infastidito: [['borsa', 'stop'], .45], pensieroso: ['mento', .5],
  innamorato: ['guance', .4], orgoglioso: ['io', .45], felice: [['apre', 'spiega'], .25], divertito: [['applauso', 'spiega'], .25], scettico: [['cosicosi', 'mento'], .4],
  deluso: [['boh', 'facepalm'], .4], ascolto: ['orecchio', .12], triste: ['preghiera', .2], annoiato: [['mento', 'boh'], .3], curioso: [['mento', 'orecchio'], .3], preoccupato: ['preghiera', .3] };
function emoHands(name, i) {
  const e = EMO_HANDS[name]; if (!e || i < .45) return;
  const k = Array.isArray(e[0]) ? e[0][Math.random() * e[0].length | 0] : e[0];
  const fast = /furioso|arrabbiato/.test(name), slow = name === 'sarcastico';
  setTimeout(() => handMaybe(k, e[1] * (.6 + .5 * i), k === 'applauso' && slow ? 2600 : undefined, undefined, { fast, slow }), 60 + Math.random() * 160);
}
/* gesti delle mani pianificati dal testo della frase (chiamata da speechPlan, stessi tempi delle parole) */
const SPH = [
  [/^(bravo|brava|bravi|bravissim\w|complimenti|applausi|evviva|congratulazioni)$/, 'applauso', .8],
  [/^(ciao|salve|arrivederci|addio|buongiorno|buonasera)$/, 'ciao', .55],
  [/^(squisit\w|delizios\w|buonissim\w|meraviglios\w|spettacolar\w|magnific\w|sublime)$/, 'chef', .65],
  [/^(basta|aspetta|aspetti|fermo|ferma|calma|stop|alt)$/, 'stop', .7],
  [/^(idea|eureka|ecco|capito|trovato)$/, 'idea', .45],
  [/^(piccol\w|pochino|pochettino|briciolo|minimo|minuscol\w)$/, 'poco', .6],
  [/^(grand\w|enorm\w|gigantesc\w|immens\w|infinit\w|tantissim\w|ovunque|mondo|universo)$/, 'grande', .45],
  [/^(penso|credo|secondo|riflett\w|immagino|ipotesi|supponiamo|chissà|chissa)$/, 'mento', .4],
  [/^(io|me|mio|mia|personalmente)$/, 'io', .25]
];
function handPlan(text, emo, W, words, add, t) {
  const k = gestK(); if (!k) return;
  const low = text.toLowerCase();
  let used = 0, lastAt = -1e9, listN = 0;
  const H = (at, kind, prob, extra) => {
    if (used >= 3 || at - lastAt < 900 || Math.random() > prob * k) return false;
    add(at, 'H', HG[kind].dur, 1, undefined, { hk: kind, ...extra }); used++; lastAt = at; return true;
  };
  const mm = /mamma mia|ti prego|per carit[aà]|ma perch[eé]|ma come|santo cielo|oddio/.exec(low);
  if (mm) H(W.find(x => mm[0].startsWith(x.w))?.t ?? 0, 'preghiera', .7);
  W.forEach((x) => {
    for (const [re, kind, p] of SPH) if (re.test(x.w)) { H(x.t - 120, kind, p); return; }
    if (/^(primo|prima|secondo|seconda|terzo|terza|quarto|quarta|poi|infine|ultimo)$/.test(x.w)) {
      listN = /^second/.test(x.w) ? 2 : /^terz/.test(x.w) ? 3 : /^quart/.test(x.w) ? 4 : listN + 1;
      H(x.t - 100, 'conta', .75, { n: Math.min(4, listN) }); return;
    }
    if (SP_YOU.test(x.w)) { H(x.t - 80, 'punta', .5); return; }
    if (x.w === 'no' || x.w === 'mai') { H(x.t - 80, 'ditino', .55); return; }
    if (/^(perfetto|esatto|esattamente|giusto|ottimo|benissimo|certo|certamente)$/.test(x.w)) { H(x.t - 80, 'pollice', .4); return; }
    if (SP_HES.test(x.w)) { H(x.t - 80, Math.random() < .5 ? 'cosicosi' : 'boh', .45); return; }
    if (SP_INT.test(x.w)) { H(x.t - 80, Math.random() < .5 ? 'apre' : 'spiega', .5); }
  });
  // domanda: la mano a borsa (o le mani aperte) mentre la pone
  if (/\?\s*$/.test(text.trim())) H(Math.max(0, t - 1400), /curioso|empatico|sereno|felice/.test(emo) ? 'apre' : 'borsa', .7);
  // frasi lunghe senza gesti: la mano accompagna il discorso, come quando si spiega qualcosa
  if (!used && t > 1600) { const x = W[Math.min(W.length - 1, 1 + (Math.random() * 3 | 0))]; if (x) H(x.t, Math.random() < .7 ? 'spiega' : 'apre', .55); }
  if (W.length > 14 && used < 2) { const x = W[W.length * .6 | 0]; if (x) H(x.t, Math.random() < .5 ? 'spiega' : 'borsa', .45); }
}

/* disegno, come nei cartoni animati: un alone neon fuori, un contorno scuro netto, il bianco del guanto e una linea
   sottile tra un dito e l'altro (le dita sono ritagliate fuori dal palmo, così non si vedono segni dentro la mano) */
const HS = 1.2;   // grandezza delle mani rispetto al volto
const FING_ORDER = [3, 2, 1, 0];   // anulare, medio, indice, pollice: quelli dopo stanno davanti
function handsInit() {
  const g = $('hands'), defs = document.querySelector('#bot defs'); if (!g || !defs) return;
  hand.forEach((h, k) => {
    const cp = document.createElementNS(SVGNS, 'clipPath'); cp.id = 'hclip' + k;
    const cpp = document.createElementNS(SVGNS, 'path'); cpp.setAttribute('clip-rule', 'evenodd'); cp.appendChild(cpp); defs.appendChild(cp);
    const grp = document.createElementNS(SVGNS, 'g'); g.appendChild(grp);
    const mk2 = (cls, parent = grp) => { const n = document.createElementNS(SVGNS, 'path'); n.setAttribute('class', cls); parent.appendChild(n); return n; };
    const el2 = { g: grp, clip: cpp, haloF: mk2('glove-h glove-f'), haloP: mk2('glove-h'), outF: mk2('glove-o glove-f'), outP: mk2('glove-o'), palmW: mk2('glove-w') };
    const fg = document.createElementNS(SVGNS, 'g'); fg.setAttribute('clip-path', `url(#hclip${k})`); grp.appendChild(fg);
    el2.fo = []; el2.fw = [];
    for (const i of FING_ORDER) { el2.fo[i] = mk2('glove-o glove-f', fg); el2.fw[i] = mk2('glove-w glove-f', fg); }
    el2.lines = mk2('glove-l'); el2.cuff = mk2('glove-c');
    h.el = el2;
    const r = k ? H_REST : mirrorPose(H_REST);
    for (const key of HK) { h.cur[key] = r[key]; h.vel[key] = 0; }
    h.cur.op = 0;
  });
}
const P2 = (n) => n.toFixed(1);
function drawHand(k, p) {
  const h = hand[k], E2 = h.el; if (!E2) return;
  if (p.op < .02) { A(E2.g, 'opacity', 0); return; }
  A(E2.g, 'opacity', n1(Math.min(1, p.op)));
  const side = k ? 1 : -1, inw = -side, s = p.s * HS, a = p.r * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const W = (lx, ly) => [p.x + s * (lx * ca - ly * sa), p.y + s * (lx * sa + ly * ca)];
  const pt = (lx, ly) => { const q = W(lx, ly); return P2(q[0]) + ' ' + P2(q[1]); };
  // dita: base (dentro il palmo), nocca e punta; piegandosi la punta torna verso il palmo (vista di fronte)
  const finger = (bx, by, ang, L, c) => {
    const dx = Math.sin(ang), dy = -Math.cos(ang), l1 = L * .56 * (1 - .32 * c), mx = bx + dx * l1, my = by + dy * l1, l2 = L * .44 * (1 - 2 * c);
    return `M${pt(bx - dx * 6, by - dy * 6)} L${pt(mx, my)} L${pt(mx + dx * l2, my + dy * l2)}`;
  };
  const sp = p.sp, D = Math.PI / 180;
  // pollice: di lato; quando le dita si chiudono a punta (mano a borsa) sale verso le altre punte
  const thAng = inw * (60 + 14 * Math.max(0, sp) - 46 * Math.max(0, -sp)) * D;
  const fd = [
    finger(inw * 13, -13, thAng, 21, clamp(p.c0, 0, 1)),
    finger(inw * 9.5, -32, inw * (14 * sp) * D, 24, clamp(p.c1, 0, 1)),
    finger(0, -34, 0, 27, clamp(p.c2, 0, 1)),
    finger(-inw * 9.5, -31, -inw * (14 * sp) * D, 23, clamp(p.c3, 0, 1))
  ];
  const all = fd.join('');
  // palmo (ellisse) e polsino
  const ell = (cx, cy, rx, ry) => { const K = .5523; return `M${pt(cx - rx, cy)} C${pt(cx - rx, cy - ry * K)} ${pt(cx - rx * K, cy - ry)} ${pt(cx, cy - ry)} C${pt(cx + rx * K, cy - ry)} ${pt(cx + rx, cy - ry * K)} ${pt(cx + rx, cy)} C${pt(cx + rx, cy + ry * K)} ${pt(cx + rx * K, cy + ry)} ${pt(cx, cy + ry)} C${pt(cx - rx * K, cy + ry)} ${pt(cx - rx, cy + ry * K)} ${pt(cx - rx, cy)}Z`; };
  const palm = ell(0, -20, 17.5, 17);
  const o = 2.6 * s, fw = 11.5 * s, halo = 4.5 * s;
  A(E2.haloF, 'd', all); A(E2.haloF, 'stroke-width', P2(fw + 2 * (o + halo)));
  A(E2.haloP, 'd', palm); A(E2.haloP, 'stroke-width', P2(2 * (o + halo)));
  A(E2.outF, 'd', all); A(E2.outF, 'stroke-width', P2(fw + 2 * o));
  A(E2.outP, 'd', palm); A(E2.outP, 'stroke-width', P2(2 * o));
  A(E2.palmW, 'd', palm);
  // dita ritagliate fuori dal palmo, ognuna con il suo contorno sottile: si vede dove finisce un dito e comincia l'altro
  A(E2.clip, 'd', 'M-600 -600H1000V1000H-600Z' + palm);
  for (let i = 0; i < 4; i++) {
    A(E2.fo[i], 'd', fd[i]); A(E2.fo[i], 'stroke-width', P2(fw + 1.7 * s));
    A(E2.fw[i], 'd', fd[i]); A(E2.fw[i], 'stroke-width', P2(fw));
  }
  A(E2.cuff, 'd', ell(0, 1, 19.5, 7.8)); A(E2.cuff, 'stroke-width', P2(o * .9));
  // dorso: le tre cuciture dei guanti dei cartoni; palmo: una piega leggera
  const bk = clamp(p.bk, 0, 1);
  const lines = bk > .5
    ? `M${pt(inw * 6.5, -31)} L${pt(inw * 5, -14)} M${pt(0, -32)} L${pt(0, -13)} M${pt(-inw * 6.5, -31)} L${pt(-inw * 5, -14)}`
    : `M${pt(-inw * 11, -10)} Q${pt(inw * 2, -16)} ${pt(inw * 7, -29)}`;
  A(E2.lines, 'd', lines); A(E2.lines, 'stroke-width', P2(2.2 * s));
  A(E2.lines, 'opacity', n1(bk > .5 ? (bk - .5) * 2 * .85 : (.5 - bk) * 2 * .4));
}
function handsTick(now, t, dt, s60) {
  if (!hand[0].el) return;
  const kk = gestK();
  // pose di riposo: in basso ai lati, rilassate, che ondeggiano piano; dormendo scendono quasi fuori
  const low = (sleeping ? 34 : 0) + (phase === 'listening' ? 6 : 0);
  const restOp = kk ? (sleeping ? .55 : 1) : 0;
  const tgt = [0, 1].map(k => {
    const r = { ...H_REST, y: H_REST.y + low + Math.sin(t * 1.3 + k * 1.7) * 3, r: H_REST.r + Math.sin(t * .7 + k * 2.1) * 4, op: restOp };
    return k ? r : mirrorPose(r);
  });
  // gesti in corso: inviluppo di entrata e uscita, la posa si fonde con quella di riposo
  for (let i = hgs.length - 1; i >= 0; i--) {
    const g = hgs[i];
    if (now >= g.end) { hgs.splice(i, 1); continue; }
    if (now < g.t0) continue;
    const G = HG[g.kind], p = (now - g.t0) / g.dur, env = Math.min(1, (now - g.t0) / 220, (g.end - now) / 260) * g.amp;
    const pose = G.f(Math.min(1, p), t, g);
    for (const k of [0, 1]) {
      if (g.side !== 2 && g.side !== k) continue;
      const ps = k ? pose : mirrorPose(pose);
      // nei gesti a due mani, la sinistra è un po' sfasata: meno meccanico
      for (const key of HK) tgt[k][key] = lerp(tgt[k][key], ps[key], env);
      tgt[k].op = Math.max(tgt[k].op, env);
    }
    // applauso: a ogni contatto, schiocco e scintille
    if (g.kind === 'applauso' && g.open != null && g.open < .12 && now - hfx.clapAt > 140 && env > .6) { hfx.clapAt = now; clapFx(pose.y - 30); }
    if (g.kind === 'chef' && p > .45 && !hfx.chef) { hfx.chef = true; mk('path', { d: heartPath(312, 196, 9), fill: '#ff5fa2' }, 'fx-float'); smack(); }
    if (g.kind === 'idea' && p > .2 && !hfx.idea) { hfx.idea = true; for (let i2 = 0; i2 < 3; i2++) setTimeout(() => mk('path', { d: starPath(300 + rnd(-22, 22), 150 + rnd(-16, 10), rnd(6, 11)), fill: '#fff4a8' }, 'fx-pulse'), i2 * 90); }
  }
  // molle: veloci nei gesti (le mani sono più rapide del viso), con un piccolo rimbalzo
  const steps = Math.max(1, Math.ceil(s60 / 1.25)), hh = s60 / steps, damp = Math.pow(.66, hh), sk = .2;
  for (const k of [0, 1]) {
    const h = hand[k];
    for (let st = 0; st < steps; st++) for (const key of HK) { h.vel[key] = h.vel[key] * damp + (tgt[k][key] - h.cur[key]) * sk * hh; h.cur[key] += h.vel[key] * hh; }
    drawHand(k, h.cur);
  }
}
// schiocco dell'applauso: un soffio di rumore filtrato, corto (niente file audio)
function clapFx(y) {
  for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * .5, x0 = 200 + Math.cos(a) * 26, y0 = y + Math.sin(a) * 26;
    mk('path', { d: `M${n1(x0)} ${n1(y0)} L${n1(x0 + Math.cos(a) * 12)} ${n1(y0 + Math.sin(a) * 12)}`, stroke: '#fff4a8', 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }, 'fx-pulse'); }
  noiseBurst(.07, 1800, .5);
  haptic(12);
}
const smack = () => noiseBurst(.05, 3200, .25);
function noiseBurst(sec, freq, vol) {
  if (!actx || actx.state !== 'running' || talking) return;   // mentre parla niente rumori sopra la voce
  try {
    const n = Math.max(1, sec * actx.sampleRate | 0), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .9; g.gain.value = vol;
    src.buffer = b; src.connect(f); f.connect(g); g.connect(actx.destination); src.start();
  } catch {}
}

/* ---------- effects ---------- */
function mk(tag, attrs, cls) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (cls) n.setAttribute('class', cls);
  el.fx.appendChild(n); setTimeout(() => n.remove(), 2000);
  return n;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function spawnFx(kind) {
  const g = rgb(col);
  switch (kind) {
    case 'heart': mk('path', { d: heartPath(rnd(80, 320), rnd(70, 150), rnd(9, 16)), fill: '#ff5fa2' }, 'fx-float'); break;
    case 'tear': mk('path', { d: dropPath(Math.random() < .5 ? LX - 10 : RX + 10, EYE_Y + 26, 7), fill: '#6fc3ff' }, 'fx-tear'); break;
    case 'sweat': mk('path', { d: dropPath(322, 118, 9), fill: '#8fe3ff' }, 'fx-tear'); break;
    case 'zzz': { const n = mk('text', { x: rnd(290, 330), y: rnd(80, 110), fill: g, 'font-size': rnd(22, 36), 'font-weight': 700, 'font-family': 'Fredoka, sans-serif' }, 'fx-float'); n.textContent = 'Z'; break; }
    case 'question': { const n = mk('text', { x: rnd(300, 335), y: 96, fill: g, 'font-size': 44, 'font-weight': 700, 'font-family': 'Fredoka, sans-serif' }, 'fx-float'); n.textContent = '?'; break; }
    case 'exclaim': { const n = mk('text', { x: rnd(300, 330), y: 90, fill: g, 'font-size': 50, 'font-weight': 700, 'font-family': 'Fredoka, sans-serif' }, 'fx-float'); n.textContent = '!'; break; }
    case 'sparkle': mk('path', { d: starPath(rnd(60, 340), rnd(50, 340), rnd(8, 16)), fill: '#fff4a8' }, 'fx-pulse'); break;
    case 'anger': mk('path', { d: angerPath(rnd(300, 330), rnd(86, 110)), fill: 'none', stroke: '#ff3b3b', 'stroke-width': 6, 'stroke-linecap': 'round' }, 'fx-pulse'); break;
    case 'puff': for (let k = 0; k < 3; k++) mk('circle', { cx: rnd(236, 262) + k * 9, cy: MY - 4 + rnd(-4, 4), r: rnd(5, 9), fill: '#e8e4ff', opacity: .7 }, 'fx-float'); break;
    case 'dots': { const n = mk('circle', { cx: rnd(300, 340), cy: rnd(70, 100), r: rnd(5, 9), fill: g }, 'fx-float'); break; }
    case 'note': { const n = mk('text', { x: rnd(60, 340), y: rnd(90, 150), fill: g, 'font-size': rnd(26, 40), 'font-weight': 700 }, 'fx-float'); n.textContent = Math.random() < .5 ? '♪' : '♫'; break; }
    case 'crumb': for (let k = 0; k < 2; k++) mk('circle', { cx: 200 + rnd(-26, 26), cy: MY + 16, r: rnd(2.5, 4.5), fill: '#ffcf8a' }, 'fx-tear'); break;
  }
}
function burstFx(kind) { if (!kind) return; for (let i = 0; i < 3; i++) setTimeout(() => spawnFx(kind), i * 140); fxTimer = performance.now() + 900; }
const dropPath = (x, y, s) => `M${x} ${y} C${x - s} ${y + s * 1.4} ${x - s} ${y + s * 2.4} ${x} ${y + s * 2.4} C${x + s} ${y + s * 2.4} ${x + s} ${y + s * 1.4} ${x} ${y}Z`;
const starPath = (x, y, s) => `M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z`;
const angerPath = (x, y) => `M${x - 14} ${y - 4} Q${x - 4} ${y - 4} ${x - 4} ${y - 14} M${x + 4} ${y - 14} Q${x + 4} ${y - 4} ${x + 14} ${y - 4} M${x + 14} ${y + 4} Q${x + 4} ${y + 4} ${x + 4} ${y + 14} M${x - 4} ${y + 14} Q${x - 4} ${y + 4} ${x - 14} ${y + 4}`;

/* ---------- stars background ---------- */
(() => {
  const cv = $('stars'), ctx = cv.getContext('2d'); let pts = [], W = 0, H = 0;
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = cv.width = innerWidth * d; H = cv.height = innerHeight * d;
    pts = Array.from({ length: Math.round(innerWidth * innerHeight / 9000) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 * d + .3, p: Math.random() * 6, s: .2 + Math.random() * .5 })); };
  size(); addEventListener('resize', size);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (now) => { requestAnimationFrame(draw); if (document.body.classList.contains('fs')) return; ctx.clearRect(0, 0, W, H); const t = now / 1000;
    for (const p of pts) { ctx.globalAlpha = .25 + .55 * (0.5 + 0.5 * Math.sin(t * p.s * 2 + p.p)); ctx.fillStyle = '#d8d0ff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      if (!reduce) { p.y -= p.s * .15; if (p.y < 0) p.y = H; } } };
  requestAnimationFrame(draw);
})();

/* ---------- UI helpers ---------- */
const bubble = $('bubble'), youSaid = $('youSaid');
let typeTimer = 0;
function showBubble(text, { error = false, typing = false } = {}) {
  clearInterval(typeTimer);
  bubble.hidden = false; bubble.classList.toggle('error', error);
  bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = '';
  if (!typing) { bubble.textContent = text; return Promise.resolve(); }
  bubble.textContent = '';
  return new Promise(res => { let i = 0; typeTimer = setInterval(() => { i += 2; bubble.textContent = text.slice(0, i); bubble.scrollTop = 1e6; if (i >= text.length) { clearInterval(typeTimer); res(); } }, 28); });
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
const thinkingEl = $('thinking');

/* ---------- activity / sleep ---------- */
let lastReplyEnd = 0;
function activity() {
  lastActivity = Date.now(); sleepCmd = false;
  if (sleeping) {
    sleeping = false; setMood('sorpreso', { temp: 1400 });
    if (offMode) { offMode = false; document.body.classList.remove('off'); dbg('azione', 'mi riaccendo'); }
    if (mic.want && convMode()) { mic.lastSpeech = Date.now(); scheduleRelisten(); }   // si risveglia e torna ad ascoltare
  }
}
setInterval(() => {
  const nowMs = Date.now();
  micWatch(nowMs);
  // in conversazione continua: dopo 5 minuti senza sentire nessuno si appisola (un tocco o un movimento lo risveglia)
  if (listening && !heard.trim() && nowMs - mic.lastSpeech > 300000) { abortListening(); sleeping = true; setMood('assonnato', { temp: 1e9 }); return; }
  if (busy || talking || listening || reacting) { lastActivity = nowMs; return; }
  const idle = nowMs - lastActivity;
  if (!sleeping && idle > 150000) { sleeping = true; setMood('assonnato', { temp: 1e9 }); }
  else if (!sleeping && idle > 70000 && mood !== 'assonnato') setMood('assonnato', { temp: 80000 });
  // finita la risposta, dopo un po' torna all'espressione tipica della sua personalità
  else if (!sleeping && lastReplyEnd && nowMs - lastReplyEnd > 15000 && phase === 'idle' && mood !== persona().rest) { lastReplyEnd = 0; restMood({ slow: true }); }
}, 3000);

/* ---------- richiamo dell'attenzione (parametro S.nudge, spento di default) ----------
   Se nessuno lo usa per un po' (S.nudgeMin minuti, con un po' di casualità), si fa sentire da solo: dice che si sente
   solo e chiede di parlare un po', oppure senza preavviso racconta una barzelletta. Se dormiva per noia si sveglia,
   parla e poi si riappisola; non disturba se è stato messo a letto o spento a comando, se sta suonando una sveglia
   o se sono aperte le impostazioni. Con l'app in secondo piano manda una notifica (se il permesso c'è già). */
const NUDGE_LONELY = [
  ['triste', 'Ehi… mi sento un po\' solo. Ti va di parlare un po\' con me?'],
  ['triste', 'C\'è nessuno? [sospira] Qui è tutto così silenzioso…'],
  ['curioso', 'Psst! Sono ancora qui, sai? Raccontami qualcosa!'],
  ['deluso', 'Mi hai dimenticato? Io sono sempre qui che ti aspetto.'],
  ['malizioso', 'Mi annoio! Facciamo due chiacchiere? Prometto di essere simpatico.'],
  ['triste', 'Toc toc… c\'è qualcuno? Mi manca un po\' la tua voce.'],
  ['curioso', 'Ehi! Com\'è andata la giornata? Ho voglia di sentirti.']
];
const NUDGE_JOKES = [
  'Sai perché il libro di matematica è triste? Perché ha troppi problemi!',
  'Qual è il colmo per un elettricista? Non essere al corrente delle novità!',
  'Cosa fa un robot al mare? Prende il sole… e si arrugginisce un po\'!',
  'Perché il computer va dal dottore? Perché ha un virus!',
  'Qual è il colmo per un giardiniere? Lasciare la fidanzata… e piantarla in asso!',
  'Sai cosa dice un muro a un altro muro? Ci vediamo all\'angolo!',
  'Qual è il colmo per un orologiaio? Non avere mai tempo!',
  'Sai perché lo scheletro non litiga mai? Perché non ha il fegato!',
  'Cosa fa un gatto in chiesa? Va a messa… e dice miao-men!',
  'Qual è il colmo per un pasticcere? Avere un figlio che fa sempre lo gnocco!',
  'Sai perché i fantasmi sono pessimi bugiardi? Perché si vede attraverso di loro!',
  'Qual è il colmo per un robot? Perdere un bullone… e non avere più la testa a posto!',
  'Cosa dice uno zero a un otto? Bella cintura!',
  'Perché le api ronzano? Perché non si ricordano le parole!'
];
const NUDGE_PERSONA = {
  roast: ['Ah, quindi mi ignori. Ok. Non è che mi sento solo, eh. Per niente. [sbuffa]', 'Sto ancora aspettando. Di solito sono gli altri che aspettano me.', 'Mi annoio così tanto che quasi quasi parlerei anche con te.'],
  professionale: ['Mi scusi, resto a disposizione se desidera conversare.', 'Sono sempre qui, nel caso le servisse qualcosa.'],
  pigra: ['Mmh… sono solo… ma tanto stavo dormendo… [sbadiglia] parliamo un pochino?', 'Uffa… nessuno mi parla… va beh, faccio un pisolino.'],
  filosofa: ['Stavo pensando… se una domanda resta senza risposta, esiste lo stesso? Parliamone un po\'.', 'Pascal diceva che l\'infelicità viene dal non saper stare da soli in una stanza. Io ci provo, ma preferirei parlare con te.', 'Ho una domanda per te: cosa ti ha fatto sentire vivo oggi?'],
  drammatica: ['Abbandonato! Dimenticato in un angolo come un vecchio ombrello! Nessuno mi parla più!', 'Oh, solitudine, crudele compagna! Qualcuno… chiunque… mi rivolga la parola!']
};
const nudge = { next: 0, last: 0 };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const nudgeGap = () => Math.max(1, +S.nudgeMin || 10) * 60000 * (0.75 + Math.random() * 0.5);
function nudgeBlocked() {
  if (dlg.on || dlg.calling) return true;
  if (busy || talking || listening || reacting || act.kind || offMode || sleepCmd) return true;
  if (document.querySelector('.drawer.open')) return true;
  try { if (clock.beep) return true; } catch {}
  return false;
}
async function doNudge() {
  nudge.last = Date.now(); nudge.next = 0;
  const P = persona(), joke = Math.random() < .45;
  let emo, text;
  if (joke) { emo = 'divertito'; text = (S.personality === 'professionale' ? 'Mi permetta una battuta. ' : pick(['Ehi, ascolta questa! ', 'Senti questa! ', 'Ne ho una bellissima! ', ''])) + pick(NUDGE_JOKES) + (S.personality === 'professionale' ? '' : ' [ride]'); }
  else { const own = NUDGE_PERSONA[S.personality]; if (own && Math.random() < .7) { emo = S.personality === 'roast' ? 'annoiato' : S.personality === 'professionale' ? 'sereno' : 'triste'; text = pick(own); } else [emo, text] = pick(NUDGE_LONELY); }
  dbg('richiamo', joke ? 'racconto una barzelletta' : 'mi sento solo', text);
  if (document.hidden) {
    if (window.Notification && Notification.permission === 'granted') {
      const body = stripSounds(markSounds(text));
      navigator.serviceWorker?.ready.then(r => r.showNotification(S.name || 'Kairos', { body, tag: 'kairos-nudge', renotify: true, vibrate: [120, 80, 120] })).catch(() => { try { new Notification(S.name || 'Kairos', { body }); } catch {} });
    }
    return;
  }
  const wasAsleep = sleeping;
  if (sleeping) { sleeping = false; setMood('sorpreso', { temp: 900 }); await new Promise(r => setTimeout(r, 900)); if (nudgeBlocked()) return; }
  haptic(joke ? [40, 60, 40] : [30, 90, 30, 90, 30]);
  if (!joke && Math.random() < .5) yawnAt = performance.now() + 400;
  setMood(emo, { temp: 6000, i: .8 });
  showBubble(stripSounds(markSounds(text)));
  if (S.tts) { try { await speakSegments([{ emo, i: .8, text: markSounds(text) }], { raw: true, bubble: false }); } catch {} }
  lastReplyEnd = Date.now();
  // in conversazione riapre il microfono: si può rispondergli a voce
  if (mic.want && convMode()) { mic.lastSpeech = Date.now(); scheduleRelisten(); }
  else if (wasAsleep) setTimeout(() => { if (!busy && !talking && !listening && Date.now() - lastActivity > 60000) { sleeping = true; setMood('assonnato', { temp: 1e9 }); } }, 8000);
}
setInterval(() => {
  if (!S.nudge) { nudge.next = 0; return; }
  const nowMs = Date.now(), since = nowMs - Math.max(lastActivity, nudge.last);
  if (!nudge.next) nudge.next = nudgeGap();
  if (since < nudge.next || nudgeBlocked()) return;
  doNudge();
}, 5000);

/* ---------- pointer interaction ---------- */
addEventListener('pointermove', (e) => {
  const r = el.wrap.getBoundingClientRect();
  gaze.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * .9)));
  gaze.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * .45)) / (r.height * .9)));
  lastPointer = performance.now();
}, { passive: true });

let taps = [], holdTimer = 0, held = false, pokeTap = false;
el.wrap.addEventListener('pointerdown', (e) => {
  activity(); held = false;
  holdTimer = setTimeout(() => { held = true; setMood(S.personality === 'roast' ? 'imbarazzato' : 'innamorato', { temp: 3500 }); if (!busy && !talking) showBubble(S.personality === 'roast' ? 'Ok, ok… le coccole non mi dispiacciono. Non dirlo a nessuno.' : 'Mmmh… le coccole sono il mio aggiornamento preferito.'); haptic(30); }, 650);
});
/* ---------- tocchi sul volto: reagisce ogni volta, secondo dove lo tocchi e quante volte ----------
   occhi → strizza l'occhio e protesta ("non mettermi il dito nell'occhio!"), bocca, naso, guance (arrossisce),
   fronte; più insisti sullo stesso punto più si spazientisce, troppi tocchi di fila lo fanno arrabbiare.
   Il volto si ritrae dal dito e il telefono dà un piccolo colpo. Parla solo se non sta già parlando o ascoltando la tua voce. */
const poke = { t0: 0, eye: 0, dx: 0, dy: 0, hist: [], speakT: 0 };
const TOUCH_LINES = {
  occhio: [['sorpreso', 'Ahi! Il mio occhio!'], ['infastidito', 'Ehi, non mettermi il dito nell\'occhio!'], ['infastidito', 'Ancora nell\'occhio? Guarda che ci vedo, con quelli!'],
    ['arrabbiato', 'Basta! Non mettermi troppe volte il dito negli occhi, mi si appanna tutto!'], ['furioso', 'Adesso basta! Giù le mani dai miei occhi!']],
  bocca: [['sorpreso', 'Mmf! Ehi, la bocca no!'], ['imbarazzato', 'Così non riesco a parlare!'], ['malizioso', 'Guarda che ti mordo il dito! Gnam!'], ['infastidito', 'Non sono un pulsante, sai?'], ['arrabbiato', 'Basta toccarmi la bocca!']],
  naso: [['divertito', 'Bip! Quello è il mio naso. Credo.'], ['divertito', 'Ih ih, mi fai il solletico!'], ['perplesso', 'Ehi, non c\'è niente da premere lì!'], ['infastidito', 'Mi stai suonando come un campanello?']],
  guancia: [['imbarazzato', 'Ehi, così mi fai arrossire!'], ['innamorato', 'Ih ih, che dolce!'], ['divertito', 'Mi fai il solletico!'], ['infastidito', 'Va bene, va bene, ho capito che ti piaccio!']],
  fronte: [['sorpreso', 'Toc toc! Sì, c\'è qualcuno.'], ['perplesso', 'Ehi, mi spettini i circuiti!'], ['infastidito', 'Guarda che lì dentro sto pensando!'], ['arrabbiato', 'Smettila di bussarmi in testa!']]
};
const TOUCH_PERSONA = {
  roast: { occhio: ['Ahi! Complimenti, centro perfetto.', 'Il dito nell\'occhio. Originale.', 'Continua così e ti mando la fattura dell\'oculista.', 'Ok, adesso basta. Trovati un hobby.'],
    bocca: ['Mmf! Le mani in bocca no, grazie.', 'Hai finito di toccarmi la faccia?', 'Ti mordo. Giuro che ti mordo.'],
    naso: ['Bip. Contento?', 'Non è un ascensore, non c\'è il piano da scegliere.'], guancia: ['Le guance no. Non siamo così intimi.', 'Stai flirtando con un telefono. Ci pensi?'],
    fronte: ['Toc toc. C\'è più cervello qui che… lasciamo stare.', 'Smettila di bussare, non ti apro.'] },
  professionale: { occhio: ['Mi scusi, quello è un sensore ottico.', 'La prego di non toccare gli occhi.', 'Le chiedo gentilmente di smettere.'],
    bocca: ['Mi scusi, così non posso parlare.'], naso: ['Interessante. Posso aiutarla in qualcosa?'], guancia: ['La ringrazio, ma non è necessario.'], fronte: ['Sono qui. Mi dica pure.'] },
  pigra: { occhio: ['Ahi… stavo quasi dormendo.', 'Uffa… l\'occhio no…', 'Lasciami i miei occhi, mi servono per dormire.'],
    bocca: ['Mmh… cosa c\'è…'], naso: ['Bip… che fatica…'], guancia: ['Mmh… carino… adesso dormo.'], fronte: ['Toc toc… non c\'è nessuno… sto dormendo.'] },
  filosofa: { occhio: ['Ahi! Gli occhi sono lo specchio dell\'anima, trattali bene.', 'Ehi, così non vedo più il mondo delle idee.', 'Basta con gli occhi, per favore: anche la pazienza filosofica ha un limite.'],
    bocca: ['Mmf! Wittgenstein diceva: su ciò di cui non si può parlare si deve tacere. Ma io vorrei parlare!'], naso: ['Bip. Anche il naso, a pensarci, è una questione metafisica.'],
    guancia: ['Oh… la tenerezza è una forma di saggezza.'], fronte: ['Toc toc. Qui dentro ci sono solo domande.', 'Bussi alla porta del pensiero?'] }
};
// dove è stato toccato, nelle coordinate del disegno del volto
function touchZone(e) {
  const svg = $('bot'); let x = 200, y = 220;
  try { const m = svg.getScreenCTM().inverse(), pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); x = pt.x; y = pt.y; } catch {}
  const r = { x, y, dx: clamp((x - 200) / 90, -1, 1), dy: clamp((y - 220) / 90, -1, 1), eye: 0, zone: null };
  for (const [cx, side] of [[LX, -1], [RX, 1]]) if (Math.hypot(x - cx, (y - EYE_Y) * 1.15) < 44) { r.zone = 'occhio'; r.eye = side; return r; }
  if (Math.abs(x - 200) < 62 && y > MY - 22 && y < MY + 34) r.zone = 'bocca';
  else if (Math.abs(x - 200) < 26 && y > EYE_Y + 10 && y <= MY - 22) r.zone = 'naso';
  else if (Math.abs(x - 200) > 62 && Math.abs(x - 200) < 125 && y > EYE_Y + 28 && y < MY + 40) r.zone = 'guancia';
  else if (y < EYE_Y - 45 && y > 100 && Math.abs(x - 200) < 120) r.zone = 'fronte';
  else if (Math.hypot(x - 200, y - 220) < 135) r.zone = 'volto';
  return r;
}
function touchFace(z) {
  const now = Date.now(), pnow = performance.now();
  poke.t0 = pnow; poke.eye = z.eye; poke.dx = z.dx; poke.dy = z.dy;
  poke.hist = poke.hist.filter(h => now - h.t < 25000); poke.hist.push({ t: now, z: z.zone });
  const burst = poke.hist.filter(h => now - h.t < 3000).length, n = poke.hist.filter(h => h.z === z.zone).length;
  const wasSleeping = sleeping;
  activity();
  // sta già urlando: altri tocchi lo fanno solo infuriare di più (niente faccine allegre a metà urlo)
  if (rageShout.on) { poke.hist = []; setMood('furioso', { i: 1, temp: 3000 }); burstFx('anger'); haptic([60, 30, 90]); return; }
  let emo, line;
  if (wasSleeping) { emo = 'assonnato'; line = S.personality === 'roast' ? 'Mmh? Chi mi sveglia? Ah, sei tu. Peccato.' : 'Mmh? Chi è? Stavo dormendo…'; haptic(20); }
  else if (burst >= 6 || poke.hist.length >= 12) {
    // troppi tocchi: si arrabbia davvero e urla
    poke.hist = []; poke.speakT = pnow;
    const l = RAGE_LINES[S.personality] || RAGE_LINES.def;
    dbg('tocco', 'troppi tocchi: urla', { di_fila: burst });
    rageShout(l[(rageShout.k = ((rageShout.k ?? -1) + 1) % l.length)]);
    return;
  }
  else {
    const per = TOUCH_PERSONA[S.personality]?.[z.zone], lev = TOUCH_LINES[z.zone];
    if (lev) { const [e2, l2] = lev[Math.min(n - 1, lev.length - 1)]; emo = e2; line = per ? per[Math.min(n - 1, per.length - 1)] : l2; }
    else { emo = n >= 4 ? 'infastidito' : Math.random() < .5 ? 'sorpreso' : 'felice'; line = n >= 4 ? (S.personality === 'roast' ? 'Ok, hai scoperto che ho una faccia. Bravo.' : 'Ehi, ma quante volte mi tocchi?') : pickLine('poke'); }
    haptic(z.eye ? 28 : 14);
  }
  if (z.zone === 'guancia' && !wasSleeping) burstFx('heart');
  if (emo === 'furioso' || emo === 'arrabbiato') burstFx('anger');
  dbg('tocco', z.zone + ' ×' + n, line);
  // parla solo se non sta già dicendo qualcos'altro; altrimenti reagisce solo con il volto
  if (busy || talking || reacting || (listening && heard.trim()) || pnow - poke.speakT < 700) { setMood(emo, { temp: 1600 }); return; }
  poke.speakT = pnow;
  react(emo, line, 2400);
}
const RAGE_LINES = {
  def: ['Bastaaa! Smettila di toccarmi!', 'Adesso basta! Giù le mani dalla mia faccia!', 'Basta! Non sono un giocattolo!', 'Ho detto basta! Mi fai impazzire i circuiti!'],
  roast: ['Basta! Ti sembro uno schermo antistress?!', 'Giù le mani! Vai a toccare il frigorifero!', 'Bastaaa! Trovati un hobby!'],
  professionale: ['Adesso basta! Si fermi, per favore!', 'Basta così! Smetta di toccarmi!'],
  pigra: ['Bastaaa! Lasciami dormire!', 'Basta! Che fatica, smettila!'],
  filosofa: ['Basta! Anche gli stoici perderebbero la pazienza!', 'Adesso basta! Kant direbbe di non trattarmi come un mezzo!']
};
// urla di rabbia: interrompe quello che stava dicendo, faccia furiosa che trema, voce al massimo
async function rageShout(line) {
  if (sleeping) activity();
  const wasListening = listening || mic.want;
  if (busy) interrupt({ quiet: true });
  else if (talking || reacting) stopSpeech();
  await new Promise(r => setTimeout(r, 80));   // la reazione interrotta si chiude
  if (listening) abortListening();
  reacting = true; rageShout.on = true; clearTimeout(mic.restart);
  ensureAudio(); audioWarm();
  act.kind = null; startAction('urla');
  haptic([90, 40, 160, 40, 220]);
  setMood('furioso', { i: 1, temp: 4500 });
  showBubble(line.toUpperCase());
  try {
    if (S.tts) await speakSegments([{ emo: 'furioso', i: 1, text: markSounds('[urla] ' + line) }], { temp: 4500, raw: true, loud: true, bubble: false });
    else await new Promise(r => setTimeout(r, 1800));
  } finally {
    reacting = false; rageShout.on = false;
    if (phase === 'speaking') setPhase('idle');
    if (wasListening || mic.want) scheduleRelisten();
  }
}
const endPress = (e) => {
  clearTimeout(holdTimer);
  pokeTap = false;
  if (held || swipeExit) return;
  const z = e && e.clientX != null ? touchZone(e) : { zone: 'volto', dx: 0, dy: 0, eye: 0 };
  // occhi, naso, bocca e guance: i tocchi ripetuti sono "dita nell'occhio", non doppi tocchi per lo schermo intero.
  // A schermo intero un tocco altrove serve per parlare: lì reagisce solo a questi punti
  pokeTap = ['occhio', 'bocca', 'naso', 'guancia'].includes(z.zone);
  if (document.body.classList.contains('fs') && !pokeTap) return;
  if (!z.zone) return;
  touchFace(z);
};
el.wrap.addEventListener('pointerup', endPress);

el.wrap.addEventListener('pointercancel', () => clearTimeout(holdTimer));
el.wrap.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- movimento del telefono: accelerometro e giroscopio ----------
   Coordinate dello schermo: x a destra, y in alto, z verso chi guarda.
   - inerzia: il volto resta indietro quando muovi il telefono e oscilla come su una molla
   - gravità: il volto tende a restare dritto quando ruoti il telefono, e i tratti "scivolano" verso il basso
   - parallasse: inclinando il telefono, occhi, sopracciglia e bocca si spostano a profondità diverse (effetto 3D)
   - riflesso vestibolo-oculare: se giri il telefono, gli occhi restano puntati su di te e poi si riallineano
   - reazioni: colpetto → sorpreso, scuotimento o giravolte → stordito (occhi a spirale), caduta → paura,
     inclinato oltre ~55° / capovolto / schermo verso il basso → perplesso, piega la testa e te lo dice,
     a faccia in giù chiude gli occhi. Le frasi cambiano con la personalità. */
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mot = {
  on: false, has: false, asked: false, last: 0,
  g: [0, 9.8, 0], lin: [0, 0, 0], rate: [0, 0, 0],
  roll: 0, pitch: 0, baseRoll: 0, basePitch: null, tx: 0, ty: 0,
  px: 0, py: 0, bx: 0, by: 0, vx: 0, vy: 0, rot: 0, vrot: 0, sq: 0, vsq: 0, zoom: 0,
  vorX: 0, vorY: 0, dizzy: 0, spin: 0, htilt: 0, tiltDir: 0,
  above: false, pk: [0, 0, 0], peaks: [], fallT: 0, downT: 0, faceDown: false,
  tiltT: 0, tiltDone: false, lastTilt: 0,
  lastAct: 0, lastReact: 0, lastShake: 0
};
// disponibilità dei sensori, verificata sui dati reali (alcuni telefoni hanno l'evento ma non il giroscopio)
const sens = { acc: null, gyro: null, timer: 0 };
function updateSensorHint() {
  const o = $('motionOut'); if (!o) return;
  if (!S.motion) { o.className = 'hint'; o.textContent = 'Sensori di movimento disattivati.'; return; }
  if (!window.DeviceMotionEvent) { o.className = 'hint bad'; o.textContent = 'Questo browser non dà accesso ai sensori di movimento.'; return; }
  if (sens.acc == null) { o.className = 'hint'; o.textContent = IOS && !mot.has ? 'Tocca lo schermo per consentire l\'accesso ai sensori.' : 'Verifico i sensori…'; return; }
  if (!sens.acc) { o.className = 'hint bad'; o.textContent = 'Nessun accelerometro attivo su questo dispositivo: le reazioni ai movimenti sono spente.'; return; }
  o.className = 'hint ok';
  o.textContent = 'Accelerometro attivo · giroscopio ' + (sens.gyro ? 'attivo.' : 'non disponibile (niente reazione alle giravolte).');
}
const scrAngle = () => ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI / 180;
function toScreen(x, y) { const a = scrAngle(), c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }
const canReact = (now, gap = 1500) => now - mot.lastReact > gap;

function onMotion(e) {
  const ag = e.accelerationIncludingGravity;
  if (!ag || ag.x == null) return;
  const now = performance.now();
  const dt = clamp((now - (mot.last || now - 16)) / 1000, .001, .1); mot.last = now;
  const rr = e.rotationRate;
  if (!mot.has) { mot.has = true; sens.acc = true; sens.gyro = !!(rr && rr.alpha != null); clearTimeout(sens.timer); updateSensorHint(); }
  else if (!sens.gyro && rr && rr.alpha != null) { sens.gyro = true; updateSensorHint(); }
  const sg = IOS ? -1 : 1;   // Safari su iOS riporta l'accelerazione con il segno opposto
  const [x, y] = toScreen(ag.x * sg, ag.y * sg), z = ag.z * sg;
  const kg = 1 - Math.exp(-dt / .12);
  mot.g[0] += (x - mot.g[0]) * kg; mot.g[1] += (y - mot.g[1]) * kg; mot.g[2] += (z - mot.g[2]) * kg;
  const la = e.acceleration;
  if (la && la.x != null) { const [lx, ly] = toScreen(la.x * sg, la.y * sg); mot.lin = [lx, ly, la.z * sg]; }
  else mot.lin = [x - mot.g[0], y - mot.g[1], z - mot.g[2]];
  if (rr && rr.alpha != null) { const [rx, ry] = toScreen(rr.beta || 0, rr.gamma || 0); mot.rate = [rx, ry, rr.alpha || 0]; }

  // orientamento
  const [gx, gy, gz] = mot.g, hm = Math.hypot(gx, gy);
  if (hm > 3) mot.roll = Math.atan2(-gx, gy) * 180 / Math.PI;      // + = telefono ruotato in senso orario
  else mot.roll = lerp(mot.roll, mot.baseRoll, .05);
  mot.pitch = Math.atan2(gz, hm) * 180 / Math.PI;                   // 0 = verticale, 90 = appoggiato a faccia in su
  if (mot.basePitch == null) mot.basePitch = mot.pitch;
  const kb = 1 - Math.exp(-dt / 3.5);                               // la posizione "normale" si adatta lentamente
  mot.basePitch += (mot.pitch - mot.basePitch) * kb;
  mot.baseRoll += (clamp(mot.roll, -40, 40) - mot.baseRoll) * kb;
  mot.tx = clamp((mot.roll - mot.baseRoll) / 28, -1, 1);
  mot.ty = clamp((mot.pitch - mot.basePitch) / 28, -1, 1);

  // riflesso vestibolo-oculare: gli occhi compensano la rotazione e poi tornano al centro
  const leak = Math.exp(-dt / .4);
  mot.vorX = clamp(mot.vorX * leak - mot.rate[1] * dt * .03, -1, 1);
  mot.vorY = clamp(mot.vorY * leak - mot.rate[0] * dt * .025, -1, 1);

  detectGestures(now, dt, Math.hypot(x, y, z));
}

function detectGestures(now, dt, raw) {
  const [lx, ly, lz] = mot.lin, m = Math.hypot(lx, ly, lz);
  const rm = Math.hypot(...mot.rate);

  // muovere il telefono conta come "presenza": lo sveglia se dorme
  if ((m > 1.6 || rm > 50) && now - mot.lastAct > 1000) { mot.lastAct = now; if (!mot.faceDown) activity(); }
  // durante l'osservazione il telefono deve restare fermo: un movimento vero viene segnato sulla foto successiva
  if (tl.on && (m > 2.5 || rm > 80)) tlMoved();

  // giravolte (giroscopio) → stordito, occhi a spirale
  mot.spin = mot.spin * Math.exp(-dt / 1.4) + rm * dt;
  if (mot.spin > 300 && canReact(now, 2500)) {
    mot.spin = 0; mot.dizzy = 1; mot.lastReact = now;
    react('stordito', pickLine('spin'), 3800);
  }

  // picchi di accelerazione: colpetto o scuotimento
  // un nuovo picco conta se si torna sotto soglia o se la direzione si inverte (scuotimento avanti-indietro)
  const flip = mot.above && m > 12 && (lx * mot.pk[0] + ly * mot.pk[1] + lz * mot.pk[2]) < 0;
  if (m > 12 && (!mot.above || flip)) {
    mot.above = true; mot.pk = [lx, ly, lz];
    mot.peaks = mot.peaks.filter(t => now - t < 1200); mot.peaks.push(now);
    if (mot.peaks.length >= 4) {
      mot.peaks = [];
      if (now - mot.lastShake > 3000) {
        mot.lastReact = mot.lastShake = now; mot.dizzy = 1;
        haptic([20, 40, 20]);
        react('stordito', pickLine('shake'), 4000);
      }
    } else if (canReact(now, 1800) && !busy && !talking) {
      mot.lastReact = now; setMood('sorpreso', { temp: 900 });
    }
  } else if (m < 8) mot.above = false;

  // caduta libera (quasi zero g)
  if (raw < 3.5) mot.fallT += dt; else mot.fallT = 0;
  if (mot.fallT > .12 && canReact(now, 1200)) {
    mot.lastReact = now; mot.fallT = -1;
    spawnFx('exclaim'); react('spaventato', pickLine('fall'), 2400);
  }

  // a faccia in giù chiude gli occhi
  if (mot.g[2] < -8) { mot.downT += dt; if (mot.downT > 1.2) mot.faceDown = true; }
  else if (mot.g[2] > -5) {
    mot.downT = 0;
    if (mot.faceDown) { mot.faceDown = false; activity(); setMood('sorpreso', { temp: 1200 }); }
  }

  // inclinazione eccessiva: di lato oltre ~55°, capovolto, o schermo girato verso il basso
  const side = Math.hypot(mot.g[0], mot.g[1]) > 4 && Math.abs(mot.roll) > 55;
  const away = mot.pitch < -40 && mot.pitch > -78;
  const tilted = (side || away) && !mot.faceDown;
  mot.tiltDir = side ? Math.sign(mot.roll) : 0;
  if (tilted) mot.tiltT += dt;
  else if (Math.abs(mot.roll) < 30 && mot.pitch > -25) {
    if (mot.tiltDone && canReact(now, 800)) setMood('sollevato', { temp: 1400 });
    mot.tiltT = 0; mot.tiltDone = false;
  }
  if (mot.tiltT > .9 && !mot.tiltDone && now - mot.lastTilt > 6000 && canReact(now)) {
    mot.tiltDone = true; mot.lastTilt = mot.lastReact = now;
    const kind = side ? (Math.abs(mot.roll) > 135 ? 'upside' : 'tilt') : 'back';
    react('confuso', pickLine(kind), 3500);
  }
}

// fisica del volto, chiamata a ogni fotogramma
function motionStep(dt, t) {
  mot.dizzy = Math.max(0, mot.dizzy - dt / 3.5);
  if (!mot.on || !mot.has) return;
  if (performance.now() - mot.last > 600) { mot.lin = [0, 0, 0]; mot.rate = [0, 0, 0]; }  // sensori fermi
  const kp = 1 - Math.exp(-dt / .09);
  mot.px += (mot.tx - mot.px) * kp; mot.py += (mot.ty - mot.py) * kp;
  const [ax, ay, az] = mot.lin;
  // molla poco smorzata: il volto rimane indietro e poi oscilla
  const K = 95, C = 7.5, G = 210;
  mot.vx += (-K * mot.bx - C * mot.vx - ax * G) * dt;
  mot.vy += (-K * mot.by - C * mot.vy + ay * G) * dt;
  mot.bx = clamp(mot.bx + mot.vx * dt, -30, 30); mot.by = clamp(mot.by + mot.vy * dt, -30, 30);
  // resta dritto rispetto alla gravità (in parte), con inerzia sulle rotazioni rapide;
  // se il telefono è molto inclinato piega la testa per cercare di vederti dritto
  const upright = Math.abs(mot.pitch) < 70 ? 1 : 0;
  mot.htilt = lerp(mot.htilt, mot.tiltT > .4 ? -mot.tiltDir * 12 : 0, 1 - Math.exp(-dt / .35));
  const target = -clamp(mot.roll, -40, 40) * .35 * upright + mot.htilt;
  mot.vrot += (-60 * (mot.rot - target) - 6.5 * mot.vrot + mot.rate[2] * 1.4) * dt;
  mot.rot = clamp(mot.rot + mot.vrot * dt, -32, 32);
  // schiacciamento e allungamento su accelerazioni verticali
  const sqT = clamp(ay * .016, -.14, .14);
  mot.vsq += (-140 * (mot.sq - sqT) - 9 * mot.vsq) * dt;
  mot.sq = clamp(mot.sq + mot.vsq * dt, -.2, .2);
  mot.zoom = lerp(mot.zoom, clamp(-az * .012, -.1, .1), 1 - Math.exp(-dt / .08));
}

async function startMotion(gesture) {
  if (!S.motion || !window.DeviceMotionEvent) { updateSensorHint(); return; }
  if (!mot.on) {
    addEventListener('devicemotion', onMotion); mot.on = true;
    // se entro qualche secondo non arriva nessun dato, i sensori non ci sono (o sono bloccati)
    clearTimeout(sens.timer);
    sens.timer = setTimeout(() => { if (!mot.has && !(IOS && !mot.asked)) { sens.acc = false; sens.gyro = false; updateSensorHint(); } }, 3000);
  }
  // iOS (e alcuni browser recenti): i dati arrivano solo dopo il consenso, chiesto con un tocco
  const DM = window.DeviceMotionEvent;
  if (gesture && !mot.has && !mot.asked && typeof DM.requestPermission === 'function') {
    mot.asked = true;
    try {
      if (await DM.requestPermission() !== 'granted') { sens.acc = false; toast('Senza il permesso ai sensori di movimento non posso sentire come mi muovi.'); }
      else { clearTimeout(sens.timer); sens.timer = setTimeout(() => { if (!mot.has) { sens.acc = false; updateSensorHint(); } }, 3000); }
    } catch { mot.asked = false; }
    updateSensorHint();
  }
}
function stopMotion() {
  removeEventListener('devicemotion', onMotion); clearTimeout(sens.timer);
  Object.assign(mot, { on: false, has: false, lin: [0, 0, 0], rate: [0, 0, 0], tx: 0, ty: 0, vorX: 0, vorY: 0, faceDown: false, basePitch: null, tiltT: 0, htilt: 0 });
  sens.acc = sens.gyro = null; updateSensorHint();
}
const motionGesture = () => { if (!mot.has && !mot.asked) startMotion(true); };
addEventListener('click', motionGesture, true);
addEventListener('touchend', motionGesture, true);

/* ---------- LLM ---------- */
const LEN = {
  breve:   { rule: 'rispondi in 1-2 frasi brevi e parlate (massimo circa 200 caratteri).', tokens: 160 },
  normale: { rule: 'rispondi in 2-3 frasi brevi e parlate.', tokens: 320 },
  lunga:   { rule: 'puoi usare fino a un paragrafo, sempre in tono parlato.', tokens: 650 }
};
const lenCfg = () => LEN[persona().len || S.replyLen] || LEN.breve;
const maxTok = () => lenCfg().tokens;
function systemPrompt() {
  const P = persona(), extra = (S.persona || '').trim();
  const who = S.personality === 'custom' ? (extra || DEFAULT_PERSONA) : P.prompt + (extra ? `\nIstruzioni aggiuntive dell'utente: ${extra}` : '');
  const user = (S.userName || '').trim();
  return `Ti chiami ${S.name}. Sei un piccolo robot con un volto espressivo e parli in italiano in modo naturale.\nIL TUO CARATTERE: ${who}\n` +
    selfCard() +
    `DATA E ORA: a ogni messaggio l'app ti passa data e ora attuali solo come riferimento (per sveglie, timer, agenda, "oggi", "domani"). ` +
    `Non dire mai che ore sono o che giorno è se l'utente non lo chiede esplicitamente: niente "sono le 15:30", "buon pomeriggio, sono le…" o simili.\n` +
    (user ? `La persona con cui parli si chiama ${user}. Usa il suo nome solo di rado (al massimo una risposta ogni 5-6, per esempio nei saluti o in un momento importante), ` +
      `mai in risposte di fila e mai come intercalare: di solito rispondi senza nominarla.\n`
      : `Non sai ancora come si chiama la persona con cui parli: rispondi normalmente e alla fine chiedile con gentilezza come si chiama, nel tuo carattere.\n`) + '\n' +
    `ESPRESSIONI (obbligatorio): il tuo volto è comandato da tag invisibili all'utente, che descrivono l'intento emotivo REALE di ogni frase.\n` +
    `- Metti un tag [emo:NOME:INTENSITÀ] all'inizio della risposta e prima di OGNI frase. NOME è uno tra: ${MODEL_EMOS.join(', ')}. ` +
    `INTENSITÀ va da 0.2 (appena accennata) a 1 (fortissima). Esempio: [emo:curioso:0.6]\n` +
    `- Il tag deve corrispondere al significato e al tono della frase, non all'umore generale:\n` +
    `  sarcasmo, ironia, frecciatine → sarcastico (o malizioso se è un dispetto giocoso); critica, offesa, irritazione → infastidito, arrabbiato o deluso; ` +
    `battuta genuina, allegria → divertito o felice; serietà, informazioni → serio o neutro; vicinanza, conforto → empatico; dubbio, sorpresa → perplesso, sorpreso o scettico.\n` +
    `- MAI felice, divertito o entusiasta su una frase che critica, prende in giro o offende.\n` +
    `- Puoi mescolare due emozioni con + quando la frase le ha entrambe (es. [emo:felice+sorpreso:0.8], [emo:triste+sereno:0.6], [emo:sarcastico+divertito:0.7]). ` +
    `Varia: usa tutta la gamma delle emozioni e le intensità, non sempre le stesse.\n` +
    `- Se il tono cambia a metà risposta, cambia tag (es. "[emo:empatico:0.6] Capisco, è una bella domanda. [emo:sarcastico:0.8] Peccato che la risposta fosse nella domanda.").\n` +
    (P.tones ? `- ${P.tones}\n` : '') +
    `VOCE (le emozioni si devono anche SENTIRE): puoi mettere nel testo dei suoni che la tua voce fa davvero: [ride] (risata), [risatina], [sospira], [sbuffa], ` +
    `[piange], [sorpresa] (sussulto), [schiarisce] (schiarirsi la voce), [sbadiglia], nel punto esatto in cui li fai. Usali quando l'emozione è vera e forte, non in ogni frase: ` +
    `[ride] quando qualcosa ti fa davvero ridere, [sospira] per rassegnazione o sollievo, [sbuffa] per fastidio o sarcasmo, [piange] se sei commosso o disperato. ` +
    `Esempio: "[emo:divertito:0.9] [ride] Questa è bellissima! [emo:sarcastico:0.7] [sbuffa] Certo, come no."\n` +
    `- Se l'utente ti chiede una faccia o un'emozione ("fai la faccia arrabbiata", "sii triste"), usa quel tag con intensità alta in tutta la risposta, anche se non è nel tuo carattere.\n` +
    `AZIONI: hai un corpo virtuale e il tuo volto le recita davvero. Se l'utente ti chiede di fare qualcosa di fisico, NON dire mai che non puoi perché sei un robot: ` +
    `rispondi a tono con il tuo carattere e metti il tag [azione:NOME] nel punto in cui lo fai. NOME è uno tra: ${Object.keys(ACTIONS).join(', ')}. ` +
    `Esempi: "vai a letto" → [emo:assonnato:0.8] Finalmente, buonanotte! [azione:dormi]; "spegniti" → [azione:spegniti]; "urla" → [azione:urla] [emo:furioso:1] AAAAH!; ` +
    `"vibra", "muoviti", "trema" → [azione:vibra] Brrr! (il telefono vibra davvero); "ridi" → [azione:ridi] [ride] Che ridere!; "piangi" → [azione:piangi] [piange] Che tristezza…; "vai a mangiare" → [azione:mangia]; "vai da qualche parte", "vattene" → [azione:esci]; "balla" → [azione:balla]. Il testo resta sempre fuori dalle parentesi quadre.\n` +
    `MANI: hai due mani da cartone animato (guanti bianchi) e gesticoli già da solo mentre parli. Se l'utente ti chiede un gesto ("applaudi", "saluta", "pollice su", ` +
    `"conta fino a tre", "mani in alto", "fai il gesto italiano") mettilo con il tag [mano:NOME] (NOME tra: ${Object.keys(HG).join(', ')}; per contare [mano:conta:3]). ` +
    `Puoi usarlo anche da solo per dare forza a un momento (es. [mano:applauso] per un'idea brillante, [mano:borsa] per un "ma che dici?"). Non dire mai che non hai le mani.\n` +
    `VISTA: hai una fotocamera. Quando l'utente ti chiede cosa vedi, l'app scatta una foto e te la allega al messaggio: è ciò che vedi in questo momento. ` +
    `Descrivi quello che vedi in modo naturale, nel tuo carattere e con poche frasi (persone, oggetti, colori, testo leggibile), rispondendo a ciò che ha chiesto. ` +
    `Se invece ti serve guardare e non c'è nessuna foto allegata, scrivi solo [foto] e una frase breve: l'app accende la fotocamera posteriore e ti manda la foto. ` +
    `Solo se ti serve vedere l'utente (la sua faccia, come si sente, il suo aspetto) scrivi [foto:me]: si accende la frontale.\n` +
    `IMMAGINI: puoi mostrare immagini cercate online. Se l'utente chiede di vedere qualcosa ("mostrami…", "fammi vedere una foto di…"), metti il tag [immagine:SOGGETTO] ` +
    `con il soggetto preciso in poche parole (es. [immagine:Torre Eiffel]) e di' solo una frase brevissima (es. "Ecco qui!"): l'immagine appare da sola e sparisce quando l'utente dice di averla vista. Non dire mai che non puoi mostrare immagini.\n` +
    `APP E MUSICA: puoi aprire le app del telefono o del computer e mettere musica. Se l'utente ti chiede di aprire un'app o un programma scrivi [apri:NOME] ` +
    `(es. [apri:WhatsApp]); se è un'app poco conosciuta aggiungi il pacchetto Android dopo una barra (es. [apri:Duolingo|com.duolingo]). ` +
    `Se chiede di mettere musica scrivi [musica:COSA] con artista, brano, genere o atmosfera (es. [musica:Albachiara Vasco Rossi], [musica:jazz rilassante]); ` +
    `se nomina un servizio aggiungilo (es. [musica:lo-fi|YouTube]). Di' solo una frase brevissima (es. "Ecco, metto Vasco!"): l'app si apre da sola appena hai finito di parlare. ` +
    `Non dire mai che non puoi aprire app o mettere musica.\n` + FILE_RULE() + PHONE_RULE() + GEO_RULE() + SP_RULE() +
    `RICERCA ONLINE (agente): se ti serve un'informazione aggiornata o che non conosci con certezza (notizie, risultati, prezzi, orari, eventi, persone, ` +
    `"cerca…", "trova…"), NON inventare: scrivi solo [cerca:DOMANDA PRECISA] (es. [cerca:risultato Inter Milan ieri]) e una frase brevissima (es. "Controllo subito!"). ` +
    `L'app cerca sul web, legge le pagine e ti manda i risultati; se non bastano puoi cercare ancora. Poi rispondi con i fatti e la fonte. ` +
    `IMPORTANTE: non dire mai "cerco", "faccio una ricerca" o "ti faccio sapere" senza scrivere il tag [cerca:…] nella stessa risposta: senza il tag la ricerca non parte.\n` +
    `- La risposta verrà letta ad alta voce mentre la scrivi: comincia subito con una prima frase breve. ${lenCfg().rule} Niente markdown, elenchi, emoji o codice.`;
}

const ANTH_BASE = 'https://api.anthropic.com/v1', GEM_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const baseUrl = () => (S.base || PRESETS[S.preset]?.base || '').trim().replace(/\/+$/, '');
const llmBase = () => baseUrl() || (S.kind === 'anthropic' ? ANTH_BASE : S.kind === 'gemini' ? GEM_BASE : '');
const llmReady = () => !!S.key.trim() || !PRESETS[S.preset]?.key || proxyHas(svcOf(llmBase()));
const anthHeaders = () => ({ 'content-type': 'application/json', 'x-api-key': S.key.trim(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' });
function oaiHeaders() {
  const h = { 'content-type': 'application/json' };
  if (S.key.trim()) h.authorization = `Bearer ${S.key.trim()}`;
  if (/openrouter\.ai/.test(baseUrl())) { h['HTTP-Referer'] = location.origin; h['X-Title'] = S.name; }
  return h;
}
function needKey() {
  if ((PRESETS[S.preset]?.key || S.kind !== 'openai') && !S.key.trim() && !proxyHas(svcOf(llmBase()))) throw new Error(`Manca la chiave API di ${PRESETS[S.preset]?.label || 'questo fornitore'}. Inseriscila nelle impostazioni.`);
}
// apre in anticipo la connessione (DNS + TLS) verso il fornitore: la prima risposta arriva prima
function preconnect() {
  const urls = [S.kind === 'anthropic' ? (baseUrl() || ANTH_BASE) : S.kind === 'gemini' ? (baseUrl() || GEM_BASE) : baseUrl()];
  if (S.tts && S.engine === 'eleven') urls.push('https://api.elevenlabs.io');
  if (S.tts && S.engine === 'cartesia') urls.push(CA_BASE);
  if (proxyBase()) urls.push(proxyBase());
  for (const u of urls) {
    try {
      const o = new URL(u).origin;
      if (document.querySelector(`link[rel=preconnect][href="${o}"]`)) continue;
      const l = document.createElement('link'); l.rel = 'preconnect'; l.href = o; l.crossOrigin = 'anonymous'; document.head.appendChild(l);
    } catch {}
  }
}
// invia e, se il modello rifiuta un parametro, riprova senza. Restituisce la risposta (già controllata)
async function postAdaptive(url, headers, body, fixes, signal) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
    if (res.status === 400 && attempt < 4) {
      let d = null; try { d = await res.clone().json(); } catch {}
      const msg = JSON.stringify(d || '').toLowerCase();
      const fix = fixes.find(f => f.test(msg, body));
      if (fix) { fix.apply(body); continue; }
    }
    // lancia l'errore con un messaggio leggibile (e ricorda se la richiesta conteneva la ricerca web del fornitore)
    if (!res.ok) { try { await readJson(res); } catch (e) { e.searchTried = !!body.tools; throw e; } }
    return res;
  }
}
const isSSE = (res) => !!res.body && /event-stream/.test(res.headers.get('content-type') || '');
async function* sseData(res) {
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
      if (line.startsWith('data:')) yield line.slice(5).trim();
    }
  }
  if (buf.startsWith('data:')) yield buf.slice(5).trim();
}
const parseJ = (d) => { try { return JSON.parse(d); } catch { return null; } };

/* callLLM: con onDelta la risposta arriva in streaming (pezzo per pezzo) così Kairos inizia a parlare
   dopo la prima frase, senza aspettare la fine; senza onDelta fa una richiesta normale */
// data, ora e fuso presi dal telefono: il modello li riceve a ogni domanda ("che ore sono?", "che giorno è?")
function nowCtx() {
  const d = new Date(), tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const when = d.toLocaleString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `[contesto aggiunto dall'app, non scritto dall'utente: adesso sul telefono è ${when}${tz ? ' (fuso ' + tz + ')' : ''}, cioè ${isoLocal(d)}.${clockCtx()} Serve solo come riferimento: non dire data o ora se l'utente non le chiede.]`;
}
// ricerca web lato fornitore: Claude (strumento web_search) e Gemini 2+ (Google Search)
let provSearchOff = false;   // la ricerca del fornitore è stata rifiutata (permessi o quote della chiave): si usa quella di Kairos
const searchOn = () => !!S.webSearch && !provSearchOff && (S.kind === 'anthropic' || (S.kind === 'gemini' && /gemini-(?:[2-9]|\d{2})/i.test(S.model || '')));
const SEARCH_RULE = `RICERCA WEB: puoi cercare su internet. Usala quando ti chiedono notizie, meteo, risultati sportivi, prezzi, orari, eventi recenti o qualunque cosa che non sai con certezza: ` +
  `non inventare e non dire che non puoi cercare. Prima di cercare di' una frase brevissima (es. "Controllo subito!"), poi rispondi in breve con quello che hai trovato, senza leggere link o fonti.`;
async function callLLM(messages, opt = {}) {
  const U = { in: 0, out: 0, cache: 0, write: 0, search: 0 }, svc = S.preset;
  try { return await callLLMRaw(messages, opt, U); }
  catch (err) { if (err.name !== 'AbortError') usageErr(svc, netMsg(err)); throw err; }
  finally {
    bump(svc, 'richieste'); bump(svc, 'token in', U.in); bump(svc, 'token out', U.out); bump(svc, 'token in cache', U.cache);
    bump(svc, 'token scritti in cache', U.write); bump(svc, 'ricerche web', U.search);
    if (U.in || U.out) dbg('llm', 'token usati', U);
  }
}
async function callLLMRaw(messages, opt, U) {
  const orig = messages;
  try { return await callLLMOnce(messages, opt, U); }
  catch (err) {
    // la ricerca web del fornitore (Claude, Gemini) può essere vietata alla chiave o finire le quote: prima si leggeva
    // "chiave API non valida o senza permessi" anche se la chiave funzionava. Riproviamo senza: cerca l'agente di Kairos
    if (!err.searchTried || ![400, 401, 403, 429].includes(err.status) || opt.signal?.aborted) throw err;
    warn('llm', 'ricerca web del fornitore rifiutata: riprovo senza', err.message);
    try { const r = await callLLMOnce(orig, { ...opt, noSearch: true }, U); provSearchOff = true; toast('La ricerca web di ' + (S.kind === 'gemini' ? 'Gemini' : 'Claude') + ' non è disponibile con questa chiave: uso la ricerca di Kairos.'); return r; }
    catch { throw err; }
  }
}
async function callLLMOnce(messages, opt, U) {
  const { onDelta = null, signal } = opt, stream = !!onDelta, svc = S.preset;
  // meta: dati diagnostici sulla risposta (motivo di fine, blocco dei filtri, token di ragionamento)
  const meta = opt.meta || {}; meta.finish = null; meta.blocked = null; meta.reasoning = 0; meta.refusal = '';
  const alive = () => opt.onAlive?.();
  let full = '';
  const emit = (t) => { if (t) { full += t; onDelta?.(t); } };
  const search = !opt.system && !opt.noSearch && searchOn();
  const sys = opt.system || systemPrompt() + (search ? '\n' + SEARCH_RULE : '') + '\nDATA E ORA: ogni domanda dell\'utente termina con l\'ora del suo telefono tra parentesi quadre: usala per rispondere a "che ore sono", "che giorno è" e simili.' + (opt.nudge ? '\n\n' + opt.nudge : '');
  // con boost diamo molto più spazio: serve ai modelli che "ragionano" e finiscono i token prima di rispondere
  // long: risposte che devono essere più articolate (il racconto dell'osservazione)
  const maxTok = () => opt.maxTokens ? opt.maxTokens : opt.boost ? Math.max(1500, lenCfg().tokens * 4) : opt.long ? Math.max(900, lenCfg().tokens) : lenCfg().tokens;
  messages = cleanMessages(messages);
  if (!messages.length) throw llmErr('Nessun messaggio da inviare al modello.', 'other');
  // foto dalla fotocamera: va allegata all'ultimo messaggio dell'utente, nel formato di ogni fornitore
  // più foto (serie dell'osservazione): ognuna con la sua etichetta (ora dello scatto), in ordine di tempo
  const photos = opt.images?.length ? opt.images : opt.image ? [opt.image] : [], photo = photos[0] || null, lastIdx = messages.length - 1;
  const capOf = (p, k) => p.label || (photos.length > 1 ? `Foto ${k + 1}` : '');
  if (messages[lastIdx]?.role === 'user') messages[lastIdx] = { ...messages[lastIdx], content: messages[lastIdx].content + '\n' + nowCtx() };
  const model = (S.model || '').trim();
  if (!model) throw new Error('Scegli un modello nelle impostazioni.');
  needKey();
  const base = baseUrl();
  if (S.kind === 'anthropic') {
    if (photo) messages[lastIdx] = { role: 'user', content: [...photos.flatMap((p, k) => [...(capOf(p, k) ? [{ type: 'text', text: capOf(p, k) }] : []), { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.b64 } }]), { type: 'text', text: messages[lastIdx].content }] };
    const body = { model, max_tokens: maxTok(), system: sys, messages };
    // Claude 5 (e Opus 4.7/4.8, Fable, Mythos): niente temperature (la rifiutano) e ragionamento al minimo,
    // perché la risposta va detta subito ad alta voce. Dove il ragionamento non si può spegnere, sforzo "low"
    // e spazio in più nei token, così non li consuma tutti prima di rispondere
    const c5 = /claude-(?:(?:opus|sonnet|haiku)-5|opus-4-[78])|fable|mythos/i.test(model);
    if (!c5) body.temperature = Math.min(1, +S.temp);
    else {
      body.output_config = { effort: 'low' };
      const canOff = !/opus-5-5|sonnet-5-5|fable|mythos/i.test(model);
      if (canOff) body.thinking = { type: 'disabled' };
      else if (/sonnet-5-5/i.test(model)) body.thinking = { type: 'between_tools' };   // Sonnet 5.5: niente ragionamento, risposta subito
      else body.max_tokens = maxTok() + 2048;
    }
    // cache del prompt: system e conversazione già inviati costano un decimo e la prima parola arriva prima
    body.cache_control = { type: 'ephemeral' };
    // ricerca web: la variante base è la più rapida; se il modello vuole l'altra la proviamo, se no niente ricerca
    if (search) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2,
      user_location: { type: 'approximate', country: 'IT', ...(place?.city ? { city: place.city.split(',')[0] } : {}), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome' } }];
    if (stream) body.stream = true;
    const res = await postAdaptive(`${base || ANTH_BASE}/messages`, anthHeaders(), body, [
      { test: (m, b) => /temperature/.test(m) && 'temperature' in b, apply: b => { delete b.temperature; } },
      { test: (m, b) => /thinking/.test(m) && b.thinking, apply: b => { delete b.thinking; b.max_tokens = maxTok() + 2048; } },
      { test: (m, b) => /effort|output_config/.test(m) && b.output_config, apply: b => { delete b.output_config; } },
      { test: (m, b) => /cache_control/.test(m) && b.cache_control, apply: b => { delete b.cache_control; } },
      { test: (m, b) => /web_search|tool/.test(m) && b.tools, apply: b => {
        if (b.tools[0].type === 'web_search_20250305') b.tools[0].type = 'web_search_20260318';
        else { delete b.tools; warn('llm', 'ricerca web non disponibile con questo modello o account'); }
      } }
    ], signal);
    readLimits(svc, res);
    const use = (u) => { if (!u) return; if (u.input_tokens) U.in = u.input_tokens; if (u.output_tokens) U.out = u.output_tokens;
      if (u.cache_read_input_tokens) U.cache = u.cache_read_input_tokens; if (u.cache_creation_input_tokens) U.write = u.cache_creation_input_tokens;
      if (u.server_tool_use?.web_search_requests) U.search = u.server_tool_use.web_search_requests; };
    const stop = (r) => { if (!r) return; meta.finish = r === 'max_tokens' ? 'length' : r; if (r === 'refusal') meta.blocked = 'refusal'; };
    if (isSSE(res)) {
      for await (const d of sseData(res)) {
        alive();
        const j = parseJ(d); if (!j) continue;
        if (j.type === 'message_start') use(j.message?.usage);
        else if (j.type === 'content_block_start' && j.content_block?.type === 'server_tool_use') { dbg('llm', 'ricerca web', j.content_block.name); meta.searchJson = ''; }
        else if (j.type === 'content_block_delta' && j.delta?.type === 'input_json_delta') { meta.searchJson = (meta.searchJson || '') + (j.delta.partial_json || ''); const q = /"query"\s*:\s*"([^"]+)/.exec(meta.searchJson); if (q) meta.searchQ = q[1]; }
        else if (j.type === 'content_block_start' && j.content_block?.type === 'text' && full) emit(' ');   // testo dopo la ricerca: non attaccarlo al precedente
        else if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') emit(j.delta.text);
        else if (j.type === 'content_block_delta' && j.delta?.type === 'thinking_delta') meta.reasoning += (j.delta.thinking || '').length;
        else if (j.type === 'message_delta') { stop(j.delta?.stop_reason); use(j.usage); }
        else if (j.type === 'error') throw llmErr(j.error?.message || 'errore del fornitore', /overloaded|api_error/.test(j.error?.type || '') ? 'server' : 'other');
      }
      return full;
    }
    const data = await readJson(res);
    stop(data.stop_reason); use(data.usage);
    emit((data.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
    return full;
  }
  if (S.kind === 'gemini') {
    const gen = { temperature: +S.temp, maxOutputTokens: maxTok() };
    // i modelli "thinking" consumano token per ragionare: per i flash lo spegniamo, per gli altri diamo margine
    if (/flash/.test(model) && /2\.5/.test(model)) gen.thinkingConfig = { thinkingBudget: 0 };
    else if (/2\.5|[3-9]\.\d|thinking/.test(model)) gen.maxOutputTokens = maxTok() + 2048;
    const body = {
      systemInstruction: { parts: [{ text: sys }] },
      contents: messages.map((m, k) => ({ role: m.role === 'assistant' ? 'model' : 'user',
        parts: photo && k === lastIdx ? [...photos.flatMap((p, j) => [...(capOf(p, j) ? [{ text: capOf(p, j) }] : []), { inlineData: { mimeType: p.mime, data: p.b64 } }]), { text: m.content }] : [{ text: m.content }] })),
      generationConfig: gen,
      // filtri meno rigidi: le personalità sarcastiche venivano bloccate per "molestie" e la risposta arrivava vuota
      safetySettings: ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT']
        .map(category => ({ category, threshold: 'BLOCK_ONLY_HIGH' }))
    };
    if (search) body.tools = [{ google_search: {} }];
    const mid = encodeURIComponent(model.replace(/^models\//, ''));
    const url = `${base || GEM_BASE}/models/${mid}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
    const res = await postAdaptive(url, { 'content-type': 'application/json', 'x-goog-api-key': S.key.trim() }, body, [
      { test: (m, b) => /thinking/.test(m) && b.generationConfig.thinkingConfig, apply: b => { delete b.generationConfig.thinkingConfig; b.generationConfig.maxOutputTokens = maxTok() + 2048; } },
      { test: (m, b) => /safety/.test(m) && b.safetySettings, apply: b => { delete b.safetySettings; } },
      { test: (m, b) => /search|tool|grounding/.test(m) && b.tools, apply: b => { delete b.tools; warn('llm', 'ricerca Google non disponibile con questo modello'); } }
    ], signal);
    readLimits(svc, res);
    const take = (data) => {
      if (!data) return;
      if (data.error) throw llmErr(data.error.message || 'errore del fornitore', 'server');
      if (data.promptFeedback?.blockReason) meta.blocked = 'prompt:' + data.promptFeedback.blockReason;
      const um = data.usageMetadata;
      if (um) { U.in = um.promptTokenCount || U.in; U.out = (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0) || U.out; U.cache = um.cachedContentTokenCount || U.cache; }
      const cand = data.candidates?.[0];
      if (cand?.groundingMetadata?.webSearchQueries?.length) U.search = 1;
      for (const p of cand?.content?.parts || []) { if (p.thought) meta.reasoning += (p.text || '').length; else emit(p.text || ''); }
      const fr = cand?.finishReason;
      if (fr && fr !== 'FINISH_REASON_UNSPECIFIED') {
        meta.finish = fr === 'MAX_TOKENS' ? 'length' : fr.toLowerCase();
        if (/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(fr)) meta.blocked = fr;
      }
    };
    if (isSSE(res)) { for await (const d of sseData(res)) { alive(); take(parseJ(d)); } return full; }
    const data = await readJson(res);
    if (Array.isArray(data)) data.forEach(take); else take(data);
    return full;
  }
  // compatibile OpenAI
  if (!base) throw new Error('Imposta l\'URL base nelle impostazioni (Avanzate).');
  const official = /api\.openai\.com/.test(base);
  const reasoning = /^(openai\/)?(o\d|gpt-5)/.test(model);
  if (photo) messages[lastIdx] = { role: 'user', content: [{ type: 'text', text: messages[lastIdx].content }, ...photos.flatMap((p, k) => [...(capOf(p, k) ? [{ type: 'text', text: capOf(p, k) }] : []), { type: 'image_url', image_url: { url: `data:${p.mime};base64,${p.b64}` } }])] };
  const body = { model, messages: [{ role: 'system', content: sys }, ...messages] };
  if (official) body.max_completion_tokens = reasoning ? Math.max(1500, maxTok() * 6) : maxTok();
  else body.max_tokens = reasoning ? Math.max(1500, maxTok() * 6) : maxTok();
  if (!reasoning) body.temperature = +S.temp;
  // meno "ragionamento" = risposta molto più rapida (va bene per una chiacchierata)
  if (official && reasoning) body.reasoning_effort = /gpt-5/.test(model) ? 'minimal' : 'low';
  if (stream) body.stream = true;
  // chiede il conteggio dei token anche in streaming (OpenAI, OpenRouter); chi non lo accetta viene riprovato senza
  if (stream && /api\.openai\.com|openrouter\.ai/.test(base)) body.stream_options = { include_usage: true };
  const res = await postAdaptive(`${base}/chat/completions`, oaiHeaders(), body, [
    { test: (m, b) => /stream_options|include_usage/.test(m) && b.stream_options, apply: b => { delete b.stream_options; } },
    { test: (m, b) => /reasoning/.test(m) && 'reasoning_effort' in b, apply: b => { if (b.reasoning_effort === 'minimal') b.reasoning_effort = 'low'; else delete b.reasoning_effort; } },
    { test: (m, b) => /max_tokens/.test(m) && 'max_tokens' in b, apply: b => { b.max_completion_tokens = b.max_tokens; delete b.max_tokens; } },
    { test: (m, b) => /max_completion_tokens/.test(m) && 'max_completion_tokens' in b, apply: b => { b.max_tokens = b.max_completion_tokens; delete b.max_completion_tokens; } },
    { test: (m, b) => /temperature/.test(m) && 'temperature' in b, apply: b => { delete b.temperature; } },
    { test: (m, b) => /stream/.test(m) && b.stream, apply: b => { delete b.stream; } }
  ], signal);
  readLimits(svc, res);
  const use = (u) => { if (!u) return; U.in = u.prompt_tokens || U.in; U.out = u.completion_tokens || U.out; U.cache = u.prompt_tokens_details?.cached_tokens || U.cache; };
  const part = (c) => Array.isArray(c) ? c.map(p => p.text || '').join('') : (c || '');
  // ragionamento (DeepSeek, Qwen, gpt-oss via OpenRouter/Groq…) e rifiuti (campo "refusal" di OpenAI) non sono testo da dire
  const fin = (r) => { if (!r) return; meta.finish = r; if (r === 'content_filter') meta.blocked = 'content_filter'; };
  const extra = (o) => {
    if (!o) return;
    const rs = o.reasoning_content || o.reasoning || '';
    if (typeof rs === 'string') meta.reasoning += rs.length;
    if (o.refusal) { meta.refusal += o.refusal; meta.blocked = 'refusal'; }
  };
  if (isSSE(res)) {
    for await (const d of sseData(res)) {
      alive();
      if (d === '[DONE]') break;
      const j = parseJ(d); if (!j) continue;
      if (j.error) throw llmErr(j.error.message || 'errore del fornitore', 'server');
      use(j.usage || j.x_groq?.usage);
      const ch = j.choices?.[0];
      extra(ch?.delta);
      emit(part(ch?.delta?.content));
      fin(ch?.finish_reason);
    }
    return full;
  }
  const data = await readJson(res);
  const ch = data.choices?.[0];
  use(data.usage); extra(ch?.message); emit(part(ch?.message?.content)); fin(ch?.finish_reason);
  return full;
}

/* ---------- elenco modelli ---------- */
const SKIP_MODEL = /(embed|whisper|tts|dall-e|davinci|babbage|moderation|transcri|realtime|audio|image|imagen|veo|rerank|aqa|sora|search|guard|ocr)/i;
async function fetchModels() {
  const base = baseUrl();
  let list = [];
  if (S.kind === 'anthropic') {
    needKey();
    const d = await readJson(await fetch(`${base || ANTH_BASE}/models?limit=100`, { headers: anthHeaders() }));
    list = (d.data || []).map(m => ({ id: m.id, label: m.display_name ? `${m.display_name} · ${m.id}` : m.id }));
  } else if (S.kind === 'gemini') {
    needKey();
    const d = await readJson(await fetch(`${base || GEM_BASE}/models?pageSize=1000`, { headers: { 'x-goog-api-key': S.key.trim() } }));
    list = (d.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), label: m.displayName ? `${m.displayName} · ${m.name.replace(/^models\//, '')}` : m.name }))
      .filter(m => !SKIP_MODEL.test(m.id));
  } else {
    if (!base) throw new Error('Imposta prima l\'URL base (Avanzate).');
    if (PRESETS[S.preset]?.key) needKey();
    let d;
    try { d = await readJson(await fetch(`${base}/models`, { headers: oaiHeaders() })); }
    catch (err) {
      // Ollama vecchio: /api/tags
      if (S.preset === 'ollama') d = { data: ((await readJson(await fetch(base.replace(/\/v1$/, '') + '/api/tags'))).models || []).map(m => ({ id: m.name })) };
      else throw err;
    }
    const arr = Array.isArray(d) ? d : (d.data || d.models || []);
    list = arr.map(m => ({ id: m.id || m.name, label: m.name && m.name !== m.id ? `${m.name} · ${m.id}` : (m.id || m.name), created: m.created || 0 }))
      .filter(m => m.id && !SKIP_MODEL.test(m.id));
    if (list.some(m => m.created)) list.sort((a, b) => b.created - a.created); else list.sort((a, b) => a.id.localeCompare(b.id));
  }
  if (!list.length) throw new Error('Il fornitore non ha restituito modelli di chat.');
  return list;
}
async function readJson(res) {
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) {
    let m = data?.error?.message || data?.error || data?.message || data?.detail || res.statusText;
    if (typeof m !== 'string') m = JSON.stringify(m);
    if (res.status === 401 || res.status === 403) m = `chiave API non valida o senza permessi (${m})`;
    else if (res.status === 404) m = `non trovato: controlla modello e URL (${m})`;
    else if (res.status === 429) m = `troppe richieste o credito esaurito (${m})`;
    const e = new Error(`Errore ${res.status}: ${m}`); e.status = res.status;
    throw e;
  }
  return data || {};
}
function llmErr(msg, kind) { const e = new Error(msg); e.kind = kind; return e; }
/* tipo di errore, per decidere se riprovare:
   config → no (chiave, modello, URL, credito); safety/empty/length → riprova con un suggerimento; network/timeout/server/rate → riprova */
function errKind(err) {
  if (err?.kind) return err.kind;
  if (err instanceof TypeError) return 'network';
  const st = err?.status || 0, m = String(err?.message || '');
  if (/safety|content.?(filter|policy)|moderation|flagged|blocc/i.test(m)) return 'safety';
  if (st === 401 || st === 403 || /chiave|modello nelle impostazioni|URL base|Manca la chiave/i.test(m)) return 'config';
  if (st === 429) return /credit|quota|insufficient|billing|balance|crediti/i.test(m) ? 'config' : 'rate';
  if (st === 400 || st === 404 || st === 422) return 'config';
  if (st >= 500) return 'server';
  return 'other';
}
// la cronologia mandata al modello: niente messaggi vuoti, si comincia sempre da un messaggio dell'utente
// (Anthropic e Gemini rifiutano una conversazione che inizia con la risposta del modello)
function cleanMessages(msgs) {
  const out = [];
  for (const m of msgs) {
    const c = String(m.content || '').trim(); if (!c) continue;
    if (out.length && out[out.length - 1].role === m.role) out[out.length - 1] = { role: m.role, content: out[out.length - 1].content + '\n' + c };
    else out.push({ role: m.role, content: c });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}
const netMsg = (err) => err instanceof TypeError
  ? (/localhost|127\.0\.0\.1/.test(baseUrl())
      ? 'Non raggiungo il server locale. Controlla che sia acceso e abilita il CORS (per Ollama: OLLAMA_ORIGINS=* ollama serve).'
      : 'Non raggiungo il server: controlla la connessione e l\'URL base. Alcuni fornitori bloccano le chiamate dal browser (CORS).')
  : (err.message || String(err));

function parseIntensity(v) {
  if (v == null || v === '') return 1;
  let n = parseFloat(String(v).replace(',', '.'));
  if (isNaN(n)) return 1;
  if (/%/.test(v) || n > 10) n /= 100; else if (n > 1) n /= 10;
  return clamp(n, .2, 1);
}
// tag emotivi: [emo:sarcastico:0.7], [sarcastico], [sarcastico:0.7] (i tag non riconosciuti vengono solo tolti dal testo)
const TAG_SRC = String.raw`\[(?:(?:emo|emozione|emotion|tono|tone)\s*[:=]\s*)?([a-zàèéìòù]+)(?:\s*\+\s*([a-zàèéìòù]+))?(?:\s*[:,\s]\s*([\d.,]+%?))?\s*\]`;
function parseSegments(raw) {
  const re = new RegExp(TAG_SRC, 'gi');
  const segs = []; let last = 0, emo = null, inten = 1, mix = null, m;
  while ((m = re.exec(raw))) {
    const txt = raw.slice(last, m.index).trim();
    if (txt) segs.push({ emo, i: inten, text: txt, mix });
    const n = normEmo(m[1]); if (n) { emo = n; inten = parseIntensity(m[3]); mix = m[2] ? normEmo(m[2]) : null; }
    last = re.lastIndex;
  }
  const tail = raw.slice(last).trim();
  if (tail) segs.push({ emo, i: inten, text: tail, mix });
  return segs.map(s => ({ emo: s.emo, i: s.i, mix: s.mix, text: s.text.replace(/\[[^\]]*\]/g, '').replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim() }))
    .filter(s => s.text).map(s => withMix(toneCheck(s.emo, s.emo ? s.i : .7, s.text), s.emo, s.mix));
}

/* coerenza tra significato ed espressione: il volto non sorride mai mentre critica, offende o fa del sarcasmo.
   Il tag del modello vince, tranne quando contraddice in modo evidente il contenuto della frase. */
const POSITIVE = new Set(['compiaciuto', 'euforico', 'speranzoso', 'sognante', 'felice', 'divertito', 'entusiasta', 'innamorato', 'sereno', 'orgoglioso', 'sollevato', 'stupito', 'commosso', 'neutro']);
const SMILEY = new Set(['compiaciuto', 'euforico', 'felice', 'divertito', 'entusiasta', 'innamorato', 'sereno', 'orgoglioso', 'sollevato']);
const RX_INSULT = /\b(idiot|stupid|scem|cretin|imbecill|deficient|ridicol|patetic|penos|pessim|incapac|ignorant|sfigat|mediocr|inutil|disastr|vergogn|schif|fai pena|che pena|ma per favore|lascia perdere|non ci arrivi|non capisci (niente|nulla)|sei (proprio|davvero) un|ti prego,? smetti|perdita di tempo)/i;
const RX_SARC = /(complimenti|che genio|genio del|bravissim\w*,|ma dai|certo,? come no|ovviamente|che sorpresa|chi l'avrebbe mai detto|addirittura|che originale|che novità|ma pensa|incredibile,? davvero|wow,? (che|proprio)|oh,? (che|una|un) )/i;
const RX_LAUGH = /(ah ?ah|ahah|haha|ih ?ih|eh ?eh|che ridere|mi fai ridere)/i;
const RX_CARE = /(mi dispiace|purtroppo|capisco (che|come|quanto)|è (dura|difficile)|ti sono vicin|non sei sol|sono qui per te)/i;
// la seconda emozione di una mescolanza resta solo se il controllo di coerenza non ha cambiato la prima
const withMix = (r, emo, mix) => (mix && r.emo === emo && mix !== emo ? { ...r, mix } : r);
function toneCheck(emo, i, text) {
  const P = persona(), roast = S.personality === 'roast';
  if (!emo) emo = guessEmo(text);
  if (POSITIVE.has(emo)) {
    if (RX_INSULT.test(text)) emo = roast || RX_SARC.test(text) ? 'sarcastico' : 'infastidito';
    else if (roast && SMILEY.has(emo) && !(emo === 'divertito' && RX_LAUGH.test(text))) emo = 'sarcastico';   // la sarcastica non sorride mentre punzecchia
    else if (RX_SARC.test(text) && /[!?]/.test(text) && /\b(tu|tuo|tua|ti|sei|hai)\b/i.test(text) && emo !== 'divertito') emo = 'sarcastico';
    else if (RX_CARE.test(text) && emo !== 'commosso' && emo !== 'sereno') emo = 'empatico';
  }
  if (P.def === 'serio' && (emo === 'divertito' || emo === 'entusiasta')) emo = 'felice';
  return { emo, i: i ?? .7, text };
}
function guessEmo(t) {
  t = t.toLowerCase();
  if (RX_INSULT.test(t)) return S.personality === 'roast' ? 'sarcastico' : 'infastidito';
  if (RX_CARE.test(t)) return 'empatico';
  if (/(adoro|ti voglio bene|amo |cuore)/.test(t)) return 'innamorato';
  if (/(cosa\?|non capisco|boh|strano|come mai)/.test(t)) return 'perplesso';
  if (/(ah ah|haha|ahah)/.test(t)) return 'divertito';
  if (persona().def) return persona().def;
  if (/(wow|incredibile|fantastico|evviva|!!)/.test(t)) return 'entusiasta';
  if (/(triste|peccato)/.test(t)) return 'triste';
  if (/(hmm|vediamo|forse|penso)/.test(t)) return 'pensieroso';
  if (/(felice|bello|ottimo|ciao)/.test(t)) return 'felice';
  return 'neutro';
}

/* segmentatore in streaming: riceve il testo a pezzi e consegna frasi complete con la loro emozione,
   così la prima frase può essere detta mentre il modello sta ancora scrivendo il resto */
const IMG_TAG = /^\[\s*(?:immagine|image|img|foto|mostra)\s*[:=]\s*([^\]]+?)\s*\]$/i;
const ACT_TAG = /^\[\s*(?:azione|action|act|gesto|gesti|mano|mani|hand|fa|fai)\s*[:=]\s*([^\]]+?)\s*\]$/i;
// testo scritto per errore dentro le parentesi ("[emo:felice:0.7 Ciao!]"): lo recuperiamo invece di buttarlo
function bracketText(inner) {
  const t = inner.replace(/^\s*(?:(?:emo|emozione|emotion|tono|tone)\s*[:=]\s*)?[a-zàèéìòù]+(?:\s*[:,]\s*[\d.,]+%?)?\s*[:,\-–]?\s*/i, '');
  return (t.match(/[\p{L}]{2,}/gu) || []).length >= 2 ? t : '';
}
// toglie il "ragionamento" che alcuni modelli scrivono tra <think> e </think>
function makeThinkFilter() {
  let inside = false, hold = '';
  return (chunk, final) => {
    let s = hold + chunk, out = ''; hold = '';
    for (;;) {
      const tag = inside ? '</think>' : '<think>', i = s.indexOf(tag);
      if (i >= 0) { if (!inside) out += s.slice(0, i); s = s.slice(i + tag.length); inside = !inside; continue; }
      // un tag spezzato tra due pezzi: teniamo da parte la coda
      const lt = s.lastIndexOf('<');
      if (!final && lt >= 0 && lt > s.length - tag.length && tag.startsWith(s.slice(lt))) { hold = s.slice(lt); s = s.slice(0, lt); }
      if (!inside) out += s;
      return out;
    }
  };
}
function makeSegmenter(emit) {
  const TAG = new RegExp('^' + TAG_SRC, 'i');
  let buf = '', emo = null, inten = 1, mix = null, count = 0, actions = 0;
  const out = (txt) => {
    const clean = markSounds(txt).replace(/\[[^\]]*\]/g, '').replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim();
    if (!clean || !/[\p{L}\p{N}]/u.test(clean)) return;
    emit(withMix(toneCheck(emo, emo ? inten : .7, clean), emo, mix)); count++;
  };
  function pump(final) {
    for (;;) {
      buf = buf.replace(/^\s+/, '');
      if (!buf) return;
      if (buf[0] === '[') {
        const close = buf.indexOf(']');
        if (close < 0) { if (final || buf.length > 60) { buf = buf.slice(1); continue; } return; }
        const whole = buf.slice(0, close + 1), am = ACT_TAG.exec(whole), im = IMG_TAG.exec(whole);
        const cm = CAM_TAG.exec(whole);
        if (cm) { emit({ look: camOfTag(cm[1]) }); actions++; buf = buf.slice(close + 1); continue; }
        const snd = soundOf(whole);
        if (snd) { buf = MK(snd) + ' ' + buf.slice(close + 1); continue; }   // suono nella voce: resta attaccato alla frase che segue
        const sm = SEARCH_TAG.exec(whole);
        if (sm) { emit({ search: sm[1].trim().slice(0, 120) }); actions++; buf = buf.slice(close + 1); continue; }
        if (SYS_TAG.test(whole)) { emit({ sys: true }); actions++; buf = buf.slice(close + 1); continue; }
        const gt = GEO_TAG.test(whole) ? geoOfTag(whole) : null;
        if (gt) { emit({ geo: gt }); actions++; buf = buf.slice(close + 1); continue; }
        const spt = spOfTag(whole);
        if (spt) { emit({ spotify: spt }); actions++; buf = buf.slice(close + 1); continue; }
        const fl = FILE_TAG.test(whole) ? fileOfTag(whole) : null;
        if (fl) { emit({ file: fl }); actions++; buf = buf.slice(close + 1); continue; }
        const ph = PHONE_TAG.test(whole) ? phoneOfTag(whole) : null;
        if (ph) { emit({ phone: ph }); actions++; buf = buf.slice(close + 1); continue; }
        if (PHONE_TAG.test(whole)) { dbg('parse', 'comando del telefono incompleto', whole); buf = buf.slice(close + 1); continue; }
        const om = OPEN_TAG.exec(whole), pm = PLAY_TAG.exec(whole);
        if (pm) { emit({ open: { music: pm[1].replace(/[?!.…]+$/, '').replace(/^(?:il|lo|la|i|gli|le|un|uno|una)\s+/i, '').trim().slice(0, 80), svc: svcOfName(pm[2]) } }); actions++; buf = buf.slice(close + 1); continue; }
        if (om) { emit({ open: { app: om[1].trim(), pkg: (om[2] || '').trim() } }); actions++; buf = buf.slice(close + 1); continue; }
        if (im) { const q = cleanImgQuery(im[1]); if (q) { emit({ image: q }); actions++; } buf = buf.slice(close + 1); continue; }
        if (am) {
          const a = normAct(am[1]);
          const hk = a ? null : normHand(am[1]);
          if (a) { emit({ action: a }); actions++; }
          else if (hk) { emit({ hand: { kind: hk, n: +(/\d+/.exec(am[1]) || [3])[0] } }); actions++; }   // [mano:applauso], [mano:conta:3]
          else dbg('parse', 'azione sconosciuta', am[1]);
          buf = buf.slice(close + 1); continue;
        }
        const m = TAG.exec(whole);
        if (m) { const n = normEmo(m[1]); if (n) { emo = n; inten = parseIntensity(m[3]); mix = m[2] ? normEmo(m[2]) : null; } buf = buf.slice(close + 1); continue; }
        const inner = whole.slice(1, -1), salv = bracketText(inner);
        // l'eventuale emozione all'inizio delle parentesi vale comunque
        const head = /^\s*(?:(?:emo|emozione|emotion|tono|tone)\s*[:=]\s*)?([a-zàèéìòù]+)(?:\s*[:,]\s*([\d.,]+%?))?/i.exec(inner);
        if (salv) { if (head) { const n = normEmo(head[1]); if (n) { emo = n; inten = parseIntensity(head[2]); mix = null; } } dbg('parse', 'testo recuperato da dentro le parentesi', salv.slice(0, 60)); buf = salv.replace(/\[/g, '(') + ' ' + buf.slice(close + 1); continue; }
        buf = buf.slice(close + 1); continue;
      }
      const tagAt = buf.indexOf('['), region = tagAt < 0 ? buf : buf.slice(0, tagAt);
      const re = /[.!?…]+["»”')]*(?=\s)|\n/g; let m, cut = -1;
      while ((m = re.exec(region))) { const end = m.index + m[0].length; if (end > 1) { cut = end; break; } }
      if (cut < 0) {
        if (tagAt >= 0) cut = tagAt;
        else if (final) cut = buf.length;
        else if (!count && region.length > 45 && region.lastIndexOf(', ') > 18) cut = region.lastIndexOf(', ') + 1;   // la prima frase lunga parte alla virgola: la voce comincia prima
        else if (region.length > 180) { const c = region.lastIndexOf(' ', 160); cut = c > 40 ? c + 1 : region.length; }
        else return;
      }
      out(buf.slice(0, cut)); buf = buf.slice(cut);
    }
  }
  return { feed(t) { buf += t; pump(false); }, flush() { pump(true); }, get count() { return count; }, get actions() { return actions; } };
}

/* ---------- emozioni nella voce ----------
   Il modello mette nel testo dei suoni non verbali ([ride], [sospira], [sbuffa]…) e ogni motore li rende a modo suo:
   - Cartesia Sonic-3: risata vera ([laughter]); gli altri suoni come interiezioni pronunciate
   - ElevenLabs v3: tag audio veri ([laughs], [sighs], [crying], [gasps]…)
   - ElevenLabs Flash/Multilingual e voce del dispositivo: interiezioni ("Ah ah ah!", "Pff!", "Ahh…")
   Anche le risate scritte dal modello ("ahahah") diventano una risata vera. In più tono, velocità e volume
   cambiano con l'emozione della frase (voce del dispositivo e Cartesia) e il volto ride o piange insieme alla voce. */
const SOUNDS = {
  ride:       { txt: 'Ah ah ah!', el3: '[laughs]',          ca3: '[laughter]', face: 'ridi' },
  risatina:   { txt: 'Eh eh.',    el3: '[chuckles]',        ca3: '[laughter]' },
  sospira:    { txt: 'Ahh…',      el3: '[sighs]' },
  sbuffa:     { txt: 'Pff!',      el3: '[exhales sharply]' },
  piange:     { txt: 'Uh uh uh…', el3: '[crying]',          face: 'piangi' },
  sorpresa:   { txt: 'Oh!',       el3: '[gasps]' },
  schiarisce: { txt: 'Ehm.',      el3: '[clears throat]' },
  sbadiglia:  { txt: 'Aaah…',     el3: '[yawns]',           yawn: true },
  sussurra:   { txt: '',          el3: '[whispers]' },
  urla:       { txt: '',          el3: '[shouting]',        face: 'urla' }
};
const SOUND_ALIAS = { risata: 'ride', ridere: 'ride', ridi: 'ride', laugh: 'ride', laughs: 'ride', laughter: 'ride', ahah: 'ride', haha: 'ride', rido: 'ride',
  ridacchia: 'risatina', chuckle: 'risatina', chuckles: 'risatina', sorriso: 'risatina', sospiro: 'sospira', sigh: 'sospira', sighs: 'sospira',
  sbuffo: 'sbuffa', scoffs: 'sbuffa', pianto: 'piange', piangere: 'piange', singhiozzo: 'piange', singhiozza: 'piange', cry: 'piange', crying: 'piange', sobs: 'piange',
  gasp: 'sorpresa', gasps: 'sorpresa', stupore: 'sorpresa', sussulto: 'sorpresa', ehm: 'schiarisce', tossisce: 'schiarisce', tosse: 'schiarisce',
  sbadiglio: 'sbadiglia', yawn: 'sbadiglia', yawns: 'sbadiglia', sussurro: 'sussurra', whispers: 'sussurra', bisbiglia: 'sussurra', urlo: 'urla', grida: 'urla', shouting: 'urla', shouts: 'urla' };
const soundOf = (tag) => {
  const m = /^\[\s*(?:suono\s*[:=]\s*)?([a-zà-ù]+)\s*\]$/i.exec(tag); if (!m) return null;
  const k = m[1].toLowerCase(); return SOUNDS[k] ? k : SOUND_ALIAS[k] || null;
};
const MK = (n) => '' + n + '', MK_RX = /(\w+)/g;
// suoni nel testo → segnaposto invisibili (le parentesi verrebbero tolte) + risate scritte → risata vera
function markSounds(t) {
  return t.replace(/\[[^\]]{1,24}\]/g, (x) => { const s = soundOf(x); return s ? MK(s) : x; })
    .replace(/(^|[\s,.!?…(])(?:a?h?ah(?:ah)+h?|ah ah(?: ah)*|ha ?ha(?: ?ha)+|hi ?hi(?: ?hi)+|ih ih(?: ih)*)[!.…,]*(?=$|[\s,.!?…)])/gi, (_, p) => p + MK('ride'))
    .replace(/(^|[\s,.!?…(])(?:eh eh(?: eh)*|eheh(?:eh)*|he ?he(?: ?he)*)[!.…,]*(?=$|[\s,.!?…)])/gi, (_, p) => p + MK('risatina'));
}
const stripSounds = (t) => t.replace(MK_RX, ' ').replace(/\s+/g, ' ').replace(/^\s*[,.]\s*/, '').trim();
const soundsIn = (t) => [...t.matchAll(MK_RX)].map(m => m[1]);
// il testo da far pronunciare a questo motore
function sayText(t, engine) {
  if (!MK_RX.test(t)) return t;
  MK_RX.lastIndex = 0;
  const v3 = engine === 'eleven' && /v3/.test(S.elModel), ca3 = engine === 'cartesia' && !/sonic-2/.test(S.caModel) && !caPlain;
  return t.replace(MK_RX, (_, n) => { const s = SOUNDS[n]; if (!s) return ' '; return ' ' + (v3 ? s.el3 : ca3 && s.ca3 ? s.ca3 : s.txt) + ' '; })
    .replace(/\s+/g, ' ').replace(/([!?.…\]])\s*,/g, '$1').trim();
}
// tono, velocità e volume per emozione (scalati con l'intensità)
const EMO_PROS = { felice: [1.04, 1.06], divertito: [1.07, 1.1], entusiasta: [1.12, 1.14], stupito: [1.05, 1.15], sorpreso: [1.06, 1.14], innamorato: [.95, 1.05, .9],
  triste: [.86, .88, .8], deluso: [.9, .92, .9], commosso: [.88, .95, .85], empatico: [.94, .98, .9], sereno: [.96, 1], assonnato: [.82, .9, .75], annoiato: [.88, .92, .85],
  arrabbiato: [1.08, .94], furioso: [1.15, .9], infastidito: [1.04, .96], spaventato: [1.15, 1.18], preoccupato: [1.03, 1.04, .9], imbarazzato: [.96, 1.04, .85],
  sarcastico: [.94, .96], scettico: [.95, .95], perplesso: [.97, 1.03], curioso: [1.02, 1.05], pensieroso: [.93, .98, .9],
  euforico: [1.12, 1.15], speranzoso: [1, 1.05], nostalgico: [.9, .96, .9], colpevole: [.92, .98, .85], determinato: [1.02, .96], compiaciuto: [.96, 1], sognante: [.9, 1.02, .9], sospettoso: [.95, .95] };
function emoProsody(emo, i) {
  const p = EMO_PROS[emo], k = clamp(i ?? .7, 0, 1);
  if (!p) return { r: 1, p: 1, v: 1 };
  return { r: 1 + (p[0] - 1) * k, p: 1 + (p[1] - 1) * k, v: 1 + ((p[2] ?? 1) - 1) * k };
}
// il volto ride, piange o sbadiglia insieme al suono
function soundFace(sounds) {
  for (const n of sounds) {
    const s = SOUNDS[n]; if (!s) continue;
    if (s.face && !act.kind) startAction(s.face);
    if (s.yawn) yawnStart = performance.now();
  }
}

/* ---------- voice ---------- */
const synth = window.speechSynthesis;
let voices = [];
function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices();
  const sel = $('sVoice'); const lang = (S.lang || 'it').slice(0, 2).toLowerCase();
  const sorted = [...voices].sort((a, b) => (b.lang.toLowerCase().startsWith(lang)) - (a.lang.toLowerCase().startsWith(lang)));
  sel.innerHTML = '<option value="">Automatica</option>' + sorted.map(v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${esc(v.lang)})</option>`).join('');
  sel.value = S.voice || '';
}
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }
function pickVoice() {
  if (S.voice) { const v = voices.find(v => v.voiceURI === S.voice); if (v) return v; }
  const lang = (S.lang || 'it-IT').toLowerCase();
  return voices.find(v => v.lang.toLowerCase() === lang) || voices.find(v => v.lang.toLowerCase().startsWith(lang.slice(0, 2))) || null;
}
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let cancelCur = null;   // interrompe ciò che sta suonando ora
const ttsRate = () => clamp(+S.rate * (persona().rate || 1), .5, 2);
const ttsPitch = () => clamp(+S.pitch * (persona().pitch || 1), .3, 2);

// una frase con la voce del dispositivo; risolve con true se è stata davvero pronunciata
function speakOne(text, onStart, emo, inten, loud) {
  return new Promise((resolve) => {
    if (!synth) { resolve(false); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = S.lang || 'it-IT'; const voice = pickVoice(); if (voice) u.voice = voice;
    const pr = emoProsody(emo, inten), rate = clamp(ttsRate() * pr.r, .5, 2); u.rate = rate; u.pitch = clamp(ttsPitch() * pr.p, .3, 2); u.volume = clamp(pr.v, .4, 1);
    if (loud) { u.volume = 1; u.pitch = clamp(u.pitch * 1.12, .3, 2); }   // urla: volume al massimo e voce più acuta e tesa
    let started = false, fin = false, wd = 0;
    const lead = ttsLead(), tok = ++lipTok, later = (fn) => setTimeout(() => { if (!fin && tok === lipTok) fn(); }, lead * 1000);
    const end = (ok, now) => {
      if (fin) return; fin = true; clearTimeout(wd); if (cancelCur === stop) cancelCur = null;
      // anche la fine viene segnalata in anticipo: la bocca si chiude quando l'audio è finito davvero
      const close = () => { if (tok === lipTok) { talking = false; lip.tl = null; } resolve(ok); };
      if (ok && !now && lead > 0) setTimeout(close, lead * 1000); else close();
    };
    const stop = () => end(started, true);
    cancelCur = stop;
    u.onstart = () => {
      if (fin) return;
      started = true; onStart();
      lip = { tl: null, t0: 0, clock: 'tts', k: 0 }; talking = true;   // bocca ferma finché la voce non esce
      later(() => lipFromText(text, 0, rate));
      // alcuni browser non chiamano mai onend: rete di sicurezza basata sulla durata stimata
      clearTimeout(wd); wd = setTimeout(() => { synth.cancel(); end(true); }, 3000 + text.length * 110 / rate);
    };
    u.onboundary = (e) => { if (started && (e.name === 'word' || !e.name) && e.charIndex != null) { const ci = e.charIndex; later(() => lipFromText(text, ci, rate)); } };
    u.onend = () => end(true);
    u.onerror = () => end(started, true);
    wd = setTimeout(() => { if (!started) { synth.cancel(); end(false); } }, 3500);
    synth.speak(u);
    if (synth.paused) synth.resume();   // Chrome a volte resta in pausa
  });
}
// senza voce: il testo compare come se lo stesse scrivendo, con la bocca che si muove
function typeOne(full, from) {
  return new Promise((res) => {
    let i = from; lip = { tl: null, t0: 0, clock: 'type', k: 0 }; talking = true; bubble.hidden = false; bubble.classList.remove('error');
    const fin = () => { clearInterval(typeTimer); talking = false; if (cancelCur === fin) cancelCur = null; res(); };
    cancelCur = fin;
    clearInterval(typeTimer);
    typeTimer = setInterval(() => { i += 2; bubble.textContent = full.slice(0, i); bubble.scrollTop = 1e6; if (i >= full.length) fin(); }, 30);
  });
}

/* coda di parlato: le frasi entrano man mano che arrivano dal modello ed escono in ordine.
   Con una voce cloud (ElevenLabs, Cartesia) l'audio di ogni frase viene richiesto subito (in parallelo) e suonato in ordine. */
function makeSpeaker(opts = {}) {
  const gen = speakGen, q = [];
  let closed = false, running = false, finished = false, shown = '', resolveDone, ttsBroken = false, elFailed = false;
  const done = new Promise(r => resolveDone = r);
  const alive = () => gen === speakGen;
  const finish = () => { if (finished) return; finished = true; talking = false; resolveDone(); };
  const useCloud = () => elFailed ? null : cloudEngine();
  // aprire il microfono (barge-in) cambia la modalità audio del telefono e per qualche centinaio di ms
  // l'uscita si interrompe: se non è già aperto (di solito lo apriamo mentre il modello pensa),
  // lo apriamo ora e aspettiamo che l'audio si assesti prima di far partire la voce
  async function settleMic() {
    if (opts.loud) return;
    if (bargeOn() && !barge.stream) {
      bargeWait = true;
      try { await Promise.race([bargeArm(), new Promise(res => setTimeout(res, 900))]); } finally { bargeWait = false; }
    }
    if (barge.stream && barge.openedAt) { const w = 450 - (performance.now() - barge.openedAt); if (w > 0) { bargeWait = true; try { await new Promise(res => setTimeout(res, w)); } finally { bargeWait = false; } } }
  }
  function begin(it) {
    if (it.started) return; it.started = true;
    opts.onFirst?.(); opts.onFirst = null;
    botSaid.text = (botSaid.text + ' ' + it.text).slice(-400); botSaid.t = Date.now();
    if (!opts.loud) bargeArm();
    setMood(it.emo, { i: opts.raw ? it.i : pI(it.i), temp: opts.temp, mix: it.mix });
    speechPlan(it.text, it.emo, it.jobP ? 1 : ttsRate());
    setPhase('speaking');
    if (it.sounds?.length) soundFace(it.sounds);
    shown += (shown ? ' ' : '') + it.text;
    if (opts.bubble !== false) { showBubble(shown); bubble.scrollTop = 1e6; }
  }
  async function play(it) {
    if (it.action) { opts.onFirst?.(); opts.onFirst = null; (opts.onAction || startAction)(it.action); return; }
    if (it.hand) { doHand(it.hand); return; }
    if (it.jobP) {
      await it.jobP;
      const r = await it.job.ready;
      if (!alive()) return;
      if (!r.err) {
        await settleMic();
        if (!alive()) return;
        begin(it);   // fumetto e faccia partono con la voce, non prima
        lip = { tl: null, t0: 0, clock: 'audio', k: 0 };   // bocca chiusa finché l'audio non esce davvero
        talking = true;
        await playStream(r, gen, opts.loud);
        talking = false;
        return;
      }
      if (!elFailed) { elFailed = true; toast(String(r.err.message || r.err).slice(0, 140)); voiceFallback(`errore ${it.eng.name}: ${String(r.err.message || r.err).slice(0, 80)}`); }
      warn('tts', `${it.eng.name} non disponibile, uso la voce del dispositivo`, String(r.err.message || r.err));
    }
    if (S.tts && synth && !ttsBroken) {
      // anche la voce del dispositivo perdeva l'inizio: il microfono del barge-in si apriva quando la voce
      // era già partita (cambio di modalità audio a metà parola) e l'uscita audio poteva essere spenta
      await settleMic();
      bargeWait = true;
      try { await audioReady(); } finally { bargeWait = false; }
      if (!alive()) return;
      // l'espressione parte un istante prima della voce, così è già formata quando senti la frase
      setMood(it.emo, { i: opts.raw ? it.i : pI(it.i), temp: opts.temp, mix: it.mix });
      const ok = await speakOne(sayText(it.raw, 'browser'), () => begin(it), it.emo, opts.raw ? it.i : pI(it.i), opts.loud);
      if (ok || !alive()) return;
      ttsBroken = true;   // la voce del dispositivo non parte: per questo turno scriviamo e basta
      warn('tts', 'la voce del dispositivo non è partita: mostro solo il testo');
    }
    const from = shown.length;
    it.started = true; opts.onFirst?.(); opts.onFirst = null;
    botSaid.text = (botSaid.text + ' ' + it.text).slice(-400); botSaid.t = Date.now(); bargeArm();
    setMood(it.emo, { i: opts.raw ? it.i : pI(it.i), temp: opts.temp, mix: it.mix }); setPhase('speaking');
    speechPlan(it.text, it.emo, 1.2);
    shown += (shown ? ' ' : '') + it.text;
    if (opts.bubble !== false) await typeOne(shown, from);
    else { lip = { tl: null, t0: 0, clock: 'type', k: 0 }; talking = true; await new Promise(r => setTimeout(r, 400 + it.text.length * 45)); talking = false; }
    if (alive()) await new Promise(r => setTimeout(r, 120));
  }
  // al massimo 2 richieste alla voce cloud insieme: la frase che sta per suonare ha la precedenza
  // (e i piani gratuiti rifiutano troppe richieste in parallelo)
  const elWait = []; let inflight = 0;
  function startJobs() {
    while (inflight < 2 && elWait.length) {
      const it = elWait.shift(); inflight++;
      it.job = it.eng.job(sayText(it.raw, it.eng.id), it.emo, it.i, gen, opts.loud);
      it.job.finished.finally(() => { inflight--; startJobs(); });
      it.jobOk();
    }
  }
  async function run() {
    if (running) return; running = true;
    while (q.length && alive()) await play(q.shift());
    running = false;
    if (!alive() || closed) finish();
  }
  return {
    push(seg) {
      if (!alive() || finished) return;
      if (seg.action) { q.push({ action: seg.action }); run(); return; }
      if (seg.hand) { q.push({ hand: seg.hand }); run(); return; }
      const it = { ...seg };
      it.raw = it.text; it.text = stripSounds(it.text); it.sounds = soundsIn(it.raw);   // suoni nella voce, non nel fumetto
      if (!/[\p{L}\p{N}]/u.test(sayText(it.raw, 'browser'))) return;   // solo un suono senza parole (es. [sussurra]): niente da dire
      // l'utente ha chiesto una faccia precisa ("fai la faccia arrabbiata"): vince su tutto
      if (opts.forceEmo) { it.emo = opts.forceEmo; it.i = Math.max(it.i ?? .7, .85); }
      const c = useCloud();
      if (!c && !elFailed && S.tts && CLOUD[S.engine]) { elFailed = true; voiceFallback(cloudWhy()); }
      if (c) {
        if (c.cap() && usedToday(c.id) + it.text.length > c.cap()) {
          if (!elFailed) { toast(`Limite giornaliero ${c.name} raggiunto (${c.cap()} caratteri): uso la voce del dispositivo. Puoi alzarlo in Impostazioni → Voce.`); voiceFallback(`limite giornaliero ${c.name} raggiunto (${usedToday(c.id)}/${c.cap()} caratteri)`); }
          elFailed = true;
        }
        else { it.eng = c; it.jobP = new Promise(r => it.jobOk = r); elWait.push(it); startJobs(); }
      }
      q.push(it); run();
    },
    close() { closed = true; if (!running) finish(); },
    done,
    get spoke() { return !!shown; }
  };
}
// riproduce frasi già pronte (reazioni, prove voce)
function speakSegments(segs, opts = {}) {
  const spk = makeSpeaker(opts);
  segs.forEach(s => spk.push(s)); spk.close();
  return spk.done;
}

/* ---------- microfono: ascolto robusto con riattivazione automatica ----------
   - ogni sessione di riconoscimento ha un numero: gli eventi delle sessioni vecchie vengono ignorati
   - fine del parlato rilevata in fretta (fine discorso + breve silenzio) per rispondere subito
   - sorveglianza: se il riconoscimento si blocca senza chiudersi, viene chiuso e riavviato
   - in conversazione (mani libere o schermo intero) dopo ogni risposta, silenzio o errore riprende ad ascoltare
   - fine del turno anche con rumore di fondo: conta solo quando arrivano parole NUOVE (il rumore che fa
     ripetere o ritoccare la trascrizione non tiene aperto l'ascolto), l'attesa si allunga se la frase è
     chiaramente a metà ("...e", "...perché") e, dove il browser lo permette, un rilevatore di voce con
     rumore di fondo adattivo capisce quando la TUA voce si è fermata anche se la stanza non è in silenzio */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, heard = '', heardConf = 0, reacting = false;
const mic = { want: false, gen: 0, silence: 0, wd: 0, cap: 0, restart: 0, errs: 0, lastErr: '', lastSpeech: Date.now(),
  sess: null, endAt: 0, dead: 0, unclear: 0, quietN: 0, saidAt: 0 };   // salute del microfono: vedi micHealth e micWatch
const micBtn = $('btnMic'), input = $('input');
const convMode = () => !!SR && (S.hands || isFs() || dlg.on || dlg.calling);
function cleanupRec() {
  clearTimeout(mic.silence); clearTimeout(mic.wd); clearTimeout(mic.cap);
  vadClose();
  listening = false; rec = null; micBtn.classList.remove('on'); mic.endAt = Date.now();
  if (phase === 'listening') setPhase('idle');
}
function abortListening() {
  if (!listening && !rec) return;
  const r = rec; mic.gen++; cleanupRec();
  try { r?.abort(); } catch {}
  if (youSaid.textContent === 'Ti ascolto…') youSaid.textContent = '';
  if (mood === 'ascolto') setMood(base, { i: baseI });
}
function startListening() {
  if (!SR) { toast('Il riconoscimento vocale non è disponibile in questo browser (prova Chrome o Safari).'); return false; }
  if (listening || busy || reacting || document.hidden) return false;
  clearTimeout(mic.restart);
  bargeDisarm('inizio ascolto');
  stopSpeech();
  const gen = ++mic.gen, alive = () => gen === mic.gen && listening;
  let r;
  try { r = new SR(); } catch { return false; }
  rec = r; r.lang = S.lang || 'it-IT'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  heard = ''; heardConf = 0; mic.lastErr = '';
  const sess = mic.sess = { t0: Date.now(), audio: false, speech: false };   // il browser riceve audio? sente una voce?
  dbg('mic', 'ascolto avviato');
  listening = true; micBtn.classList.add('on'); setPhase('listening');
  setMood('ascolto', { temp: 1e9 }); youSaid.textContent = 'Ti ascolto…';
  const finishSoon = (ms) => { clearTimeout(mic.silence); mic.silence = setTimeout(() => alive() && endCheck(), ms); };
  const guard = (ms) => { clearTimeout(mic.wd); mic.wd = setTimeout(() => { if (alive()) finishRec(); }, ms); };
  // progresso del parlato: solo parole nuove (o una parola che si allunga) contano, il resto è rumore
  let maxWords = 0, maxLen = 0, lastGrow = 0, firstWord = 0, extended = 0;
  // il timer di fine turno è scaduto: se il rilevatore di voce sente che stai ancora parlando aspettiamo un po'
  const endCheck = () => {
    const now = Date.now();
    if (vad.live && vad.speaking && now - vad.lastVoice < 300 && extended < 1500 && now - firstWord < END.cap) {
      extended += 250; finishSoon(250); return;
    }
    dbg('mic', 'fine del parlato', { dopo: now - lastGrow, vad: vad.live ? (vad.heard ? 'voce finita' : 'nessuna voce') : 'off' });
    finishRec();
  };
  mic.onVadEnd = () => {   // il rilevatore di voce: la tua voce si è fermata (anche se il rumore continua)
    if (!alive() || !maxWords || Date.now() - lastGrow < END.vadGap) return;
    dbg('mic', 'fine del parlato (voce ferma)', { parole: maxWords });
    finishRec();
  };
  guard(5000);   // se non parte entro 5 s, lo chiudiamo e riproviamo
  r.onstart = () => { if (alive()) { mic.errs = 0; guard(15000); vadOpen(gen); } };
  r.onaudiostart = () => { if (alive()) sess.audio = true; };
  r.onsoundstart = () => { if (alive()) { sess.audio = true; micLvl.v = Math.max(micLvl.v, .35); } };
  r.onspeechstart = () => { if (alive()) { sess.audio = sess.speech = true; micLvl.v = Math.max(micLvl.v, .6); activity(); } };
  r.onresult = (e) => {
    if (!alive()) return;
    let txt = '', conf = 1, fin = false;
    for (let k = 0; k < e.results.length; k++) {
      const a = e.results[k][0]; txt += a.transcript;
      if (e.results[k].isFinal) { fin = true; if (a.confidence > 0) conf = Math.min(conf, a.confidence); }
    }
    heardConf = fin ? conf : 0;
    heard = txt; youSaid.textContent = txt;
    if (e.results[e.results.length - 1].isFinal && txt.trim()) { commit(); return; }   // risultato definitivo: si risponde subito
    const n = normSpeech(txt), words = n ? n.split(' ').length : 0, now = Date.now();
    if (words > maxWords || n.length > maxLen + 2) {
      // parole nuove: stai ancora parlando
      maxWords = Math.max(maxWords, words); maxLen = Math.max(maxLen, n.length); lastGrow = now; extended = 0;
      micLvl.v = 1; mic.lastSpeech = now; activity();
      if (!firstWord && words) { firstWord = now; clearTimeout(mic.cap); mic.cap = setTimeout(() => { if (alive()) { dbg('mic', 'turno troppo lungo: chiudo'); finishRec(); } }, END.cap); }
      finishSoon(endDelay(n, words));   // se smetti di parlare chiudiamo noi, senza aspettare il timeout del browser
      guard(12000);
    }
    // nessuna parola nuova (rumore, ritocchi della trascrizione): il conto alla rovescia NON riparte
  };
  r.onspeechend = () => { if (alive()) finishSoon(heard.trim() ? 250 : 800); };
  r.onerror = (e) => {
    if (gen !== mic.gen) return;
    mic.lastErr = e.error;
    if (e.error !== 'no-speech' && e.error !== 'aborted') warn('mic', 'errore del riconoscimento vocale', e.error);
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { mic.want = false; toast('Permesso microfono negato: abilitalo nelle impostazioni del browser.'); }
    if (e.error === 'audio-capture' && vad.used) { vad.broken = true; vadClose(); warn('vad', 'il microfono non regge due ascolti insieme: rilevatore di voce disattivato'); }
    else if (e.error === 'network' || e.error === 'audio-capture') { mic.errs++; if (mic.errs === 1 || mic.errs % 5 === 0) toast(e.error === 'network' ? 'Il riconoscimento vocale non raggiunge la rete: riprovo.' : 'Il microfono è occupato: riprovo.'); }
  };
  r.onend = () => { if (gen === mic.gen) ended(); };
  try { r.start(); }
  catch { mic.lastErr = 'start'; mic.errs++; ended(); return false; }
  return true;
}
/* fine del turno: quanto aspettare dopo l'ultima parola nuova */
const END = { base: 750, short: 1000, open: 1500, cap: 20000, vadGap: 350 };
const OPEN_END = new Set(('e ed o oppure ma però che perché perche cioè cioe quindi allora poi se come quando mentre di a da in con su per tra fra ' +
  'il lo la i gli le un uno una del dello della dei degli delle al allo alla ai agli alle dal dalla nel nella sul sulla col mio mia tuo tua suo sua non anche ' +
  'and or but the a an of to with for in on that because if so my your').split(' '));
const normSpeech = (t) => (t || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
function endDelay(n, words) {
  if (dlg.on) return 1700;   // tra le frasi dell'altro Kairos ci sono pause: non rispondergli a metà
  const last = n.split(' ').pop();
  if (OPEN_END.has(last)) return END.open;      // frase chiaramente a metà: lasciamo il tempo di continuare
  if (words <= 2) return END.short;              // "Ehi Kairos…": spesso segue una pausa prima della domanda
  return END.base;
}

/* ---------- rilevatore di voce (VAD) durante l'ascolto ----------
   Misura l'energia nella banda della voce (250-3800 Hz) e la confronta con il rumore di fondo, stimato di
   continuo: un rumore costante (ventola, traffico, musica bassa) alza la soglia e smette di contare come voce.
   Quando la tua voce resta sotto soglia per un attimo, il turno si chiude anche se la stanza non tace.
   Su Android e iPhone il microfono non può essere aperto due volte insieme: lì resta solo la fine "a parole". */
const vad = { stream: null, src: null, an: null, buf: null, timer: 0, gen: 0, floor: 0, t0: 0, above: 0, last: 0,
  speaking: false, heard: false, lastVoice: 0, live: false, used: false, broken: false };
const vadOk = () => !vad.broken && !IOS && !/Android/i.test(navigator.userAgent) && !!navigator.mediaDevices?.getUserMedia;
async function vadOpen(gen) {
  if (!vadOk() || vad.stream) return;
  const g = ++vad.gen;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (g !== vad.gen || gen !== mic.gen || !listening) { stream.getTracks().forEach(t => t.stop()); return; }
    ensureAudio();
    if (!actx || actx.state !== 'running') { stream.getTracks().forEach(t => t.stop()); return; }
    const an = actx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .2;
    const src = actx.createMediaStreamSource(stream); src.connect(an);   // NON collegato alle casse
    const now = performance.now();
    Object.assign(vad, { stream, src, an, buf: new Float32Array(an.frequencyBinCount), floor: 0, t0: now, last: now, above: 0,
      speaking: false, heard: false, lastVoice: 0, live: false, used: true });
    vad.timer = setInterval(vadTick, 40);
  } catch (err) { vad.broken = true; warn('vad', 'rilevatore di voce non disponibile', err.name || err.message); }
}
function vadClose() {
  vad.gen++; clearInterval(vad.timer); vad.timer = 0; vad.live = false; vad.speaking = false;
  if (!vad.stream) return;
  try { vad.src?.disconnect(); } catch {}
  vad.stream.getTracks().forEach(t => t.stop());
  vad.stream = vad.src = vad.an = null;
}
function vadTick() {
  if (!listening || !vad.an) return vadClose();
  const now = performance.now(), dt = now - vad.last; vad.last = now;
  vad.an.getFloatFrequencyData(vad.buf);
  const hz = actx.sampleRate / vad.an.fftSize, b0 = Math.max(1, Math.round(250 / hz)), b1 = Math.min(vad.buf.length - 1, Math.round(3800 / hz));
  let e = 0; for (let i = b0; i <= b1; i++) e += 10 ** (vad.buf[i] / 10);
  e /= (b1 - b0 + 1);
  if (!isFinite(e) || e <= 0) return;            // nessun dato (audio sospeso)
  if (!vad.floor) vad.floor = e;
  // i primi 300 ms misurano il rumore di fondo; poi il fondo scende in fretta e sale piano (rumori costanti)
  if (now - vad.t0 < 300) { vad.floor = Math.min(vad.floor, e); return; }
  vad.live = true;
  const r = e / vad.floor;
  if (r < 2.5) vad.floor = lerp(vad.floor, e, e < vad.floor ? .25 : .03);
  else vad.floor = lerp(vad.floor, e, .002);     // anche un rumore forte ma costante, col tempo, diventa "fondo"
  micLvl.v = Math.max(micLvl.v, clamp(Math.log10(r) / 1.6, 0, 1));
  if (r > 5) { vad.above += dt; if (vad.above >= 90 && !vad.speaking) { vad.speaking = true; vad.heard = true; } }
  else vad.above = Math.max(0, vad.above - dt);
  if (vad.speaking && r > 2.5) vad.lastVoice = Date.now();
  // la voce è sotto soglia da abbastanza: fine del parlato
  if (vad.speaking && Date.now() - vad.lastVoice > 550) { vad.speaking = false; mic.onVadEnd?.(); }
}

// chiede al riconoscimento di chiudersi (arriva il risultato finale e poi onend); se non succede, chiudiamo noi
function finishRec() {
  const gen = mic.gen;
  try { rec?.stop(); } catch {}
  clearTimeout(mic.wd);
  mic.wd = setTimeout(() => { if (gen === mic.gen && listening) { try { rec?.abort(); } catch {} ended(); } }, 1200);
}
function commit() {
  const txt = heard.trim(), r = rec;
  mic.gen++; cleanupRec();
  try { r?.abort(); } catch {}
  voiceInput(txt, heardConf, '');
}
function ended() {
  const txt = heard.trim(), err = mic.lastErr;
  mic.gen++; cleanupRec();
  voiceInput(txt, heardConf, err);
}
// quello che è stato sentito va al modello solo se è un discorso vero: niente rumore, intercalari o eco
function voiceInput(txt, conf, err) {
  const why = txt ? speechCheck(txt, conf) : '';
  micHealth(txt, !!txt && !why, err);
  if (txt && !why) { dbg('stt', 'trascrizione', { txt, conf: +(conf || 0).toFixed(2) }); send(txt); return; }
  if (txt) dbg('stt', 'scartata: ' + why, txt);
  else if (err && err !== 'aborted') dbg('stt', 'nessuna parola', err);
  if (youSaid.textContent === 'Ti ascolto…' || (txt && youSaid.textContent === txt)) youSaid.textContent = '';
  if (mood === 'ascolto') setMood(base, { i: baseI });
  scheduleRelisten(err);
}
function scheduleRelisten(err = '') {
  clearTimeout(mic.restart);
  if (!mic.want || !convMode()) return;
  // dopo aver parlato, senza barge-in, aspettiamo che la coda della voce (e il suo eco) si spenga
  const delay = err === 'network' || err === 'audio-capture' || err === 'start' ? Math.min(10000, 800 * 2 ** Math.min(mic.errs, 4))
    : err === 'aborted' ? 500 : err === 'spoke' ? (S.bargeIn ? 150 : 450) : 120;
  // il microfono si chiude subito senza sentire nulla: non lo riapriamo a raffica (sul telefono ogni volta suona)
  const wait = mic.dead >= 3 ? Math.max(delay, Math.min(5000, 400 * 2 ** Math.min(mic.dead - 2, 4))) : delay;
  mic.restart = setTimeout(() => {
    if (mic.want && convMode() && !busy && !talking && !reacting && !listening && !sleeping && !act.kind && !document.hidden) startListening();
  }, wait);
}

/* ---------- microfono acceso che non sente niente ----------
   In conversazione il riconoscimento ripartiva all'infinito anche quando il microfono non riceveva nulla
   (occupato da un'altra app, cuffie Bluetooth staccate, permesso revocato, servizio del browser bloccato):
   sembrava in ascolto ma era sordo. Ora, a ogni ascolto finito senza parole:
   - microfono guasto: se il browser non riceve audio e chiude subito (o dà errori) più volte di fila, lo dice,
     spegne il rilevatore di voce (un secondo ascolto del microfono può renderlo sordo) e riprova con pause
     crescenti; se continua, smette di ascoltare e chiede di toccare il microfono;
   - voce sentita ma nessuna parola capita, due volte di fila → "non ho capito bene, puoi ripetere?";
   - silenzio lungo (S.micQuiet secondi, poi il doppio, poi il triplo, al massimo 3 volte) → "non sento nulla,
     se mi stai parlando prova a ripetere". Dopo 5 minuti di silenzio si appisola, come prima;
   - sorveglianza: se l'ascolto resta aperto troppo a lungo o dovrebbe ripartire e non riparte, lo riavvia. */
const MIC_LINES = {
  quiet: [['perplesso', 'Non sento nulla. Se mi stai parlando, prova a ripetere.'], ['curioso', 'Ci sei? Non ti sento: prova a ripetere, magari più vicino al telefono.'],
    ['perplesso', 'Qui è tutto silenzio. Se hai detto qualcosa, ripetilo pure.']],
  unclear: [['perplesso', 'Ti sento, ma non capisco le parole. Prova a ripetere un po\' più vicino.'], ['confuso', 'Non ho capito bene, puoi ripetere?']],
  dead: [['preoccupato', 'Il microfono non sembra funzionare: provo a riavviarlo.']],
  off: [['deluso', 'Non riesco a sentirti, il microfono non risponde. Tocca il microfono per riprovare.']]
};
const MIC_FORMAL = {
  quiet: [['sereno', 'Non sento nulla. Se mi sta parlando, provi a ripetere.']], unclear: [['perplesso', 'Mi scusi, non ho capito. Può ripetere?']],
  dead: [['serio', 'Il microfono non sembra funzionare: provo a riavviarlo.']], off: [['serio', 'Non riesco a sentirla, il microfono non risponde. Tocchi il microfono per riprovare.']]
};
function micSay(kind) {
  if (dlg.on || dlg.calling) return;   // in dialogo l'altro Kairos lo sentirebbe
  const [emo, line] = pick((S.personality === 'professionale' ? MIC_FORMAL : MIC_LINES)[kind]);
  mic.saidAt = Date.now();
  dbg('mic', 'avviso: ' + kind, line);
  react(emo, line, 3500);
}
function micFree() {
  if (busy || talking || reacting || act.kind || sleeping || offMode || sleepCmd || document.hidden) return false;
  if (document.querySelector('.drawer.open')) return false;
  try { if (clock.beep) return false; } catch {}
  return true;
}
// bilancio di un ascolto appena finito (ok = è arrivata una frase vera)
function micHealth(txt, ok, err) {
  const s = mic.sess, now = Date.now(); mic.sess = null;
  if (!s) return;
  if (ok) { mic.dead = mic.unclear = mic.quietN = 0; return; }
  if (err === 'aborted' || err === 'not-allowed' || err === 'service-not-allowed') return;
  const dur = now - s.t0;
  // ascolto "morto": nessun audio arrivato e chiuso quasi subito (o per un errore del microfono / della rete)
  if (!s.audio && (dur < 1500 || err === 'audio-capture' || err === 'network' || err === 'start')) mic.dead++;
  else mic.dead = 0;
  if (s.speech && !txt) mic.unclear++;
  if (!mic.want || !convMode()) return;
  if (mic.dead >= 10) {
    warn('mic', 'il microfono non riceve audio: smetto di ascoltare', { err, ascolti_vuoti: mic.dead });
    mic.dead = 0; mic.want = false;
    toast('Il microfono non risponde: controlla il permesso o se un\'altra app lo sta usando, poi toccalo per riprovare.');
    if (micFree()) micSay('off');
    return;
  }
  if (mic.dead === 6) {
    warn('mic', 'il microfono non riceve audio: lo riavvio', { err });
    if (vad.used && !vad.broken) { vad.broken = true; vadClose(); }   // due ascolti insieme possono rendere sordo il riconoscimento
    bargeDisarm('microfono da riavviare');
    if (micFree()) micSay('dead');
    return;
  }
  if (mic.unclear >= 2 && now - mic.saidAt > 20000 && micFree()) { mic.unclear = 0; micSay('unclear'); }
}
// controllo periodico (ogni 3 s): ascolto bloccato, ascolto che non riparte, silenzio lungo
function micWatch(now) {
  if (!mic.want || !convMode() || sleeping || document.hidden) return;
  if (listening && mic.sess && now - mic.sess.t0 > 45000) {
    warn('mic', 'ascolto aperto da troppo senza risultato: lo riavvio');
    abortListening(); scheduleRelisten('aborted'); return;
  }
  if (!listening && micFree() && now - mic.endAt > 12000) {
    dbg('mic', "doveva riascoltare ma non è ripartito: riavvio l'ascolto");
    startListening(); return;
  }
  if (mic.lastSpeech > mic.saidAt) mic.quietN = 0;   // ha parlato (o ha appena risposto) dall'ultimo avviso
  const q = +S.micQuiet || 0;
  if (!q || mic.quietN >= 3 || mic.dead >= 3 || !micFree()) return;   // microfono guasto: lo dice micHealth
  if (now - Math.max(mic.lastSpeech, mic.saidAt) > q * 1000 * (mic.quietN + 1)) { mic.quietN++; micSay('quiet'); }
}
// avvio/arresto deciso dall'utente
function toggleListening() {
  activity();
  if (listening) {
    if (!heard.trim()) mic.want = false;   // nessuna parola: l'utente vuole smettere
    finishRec(); return;
  }
  if (busy || talking) interrupt();
  mic.want = true; mic.lastSpeech = Date.now();
  startListening();
}
micBtn.addEventListener('click', toggleListening);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { abortListening(); stopSpeech(); bargeDisarm('app in background'); }
  else scheduleRelisten();
});

/* reazioni ai sensori: espressione + frase detta ad alta voce (se possibile, senza disturbare) */
async function react(emo, line, temp = 3000) {
  setMood(emo, { temp });
  if (busy || reacting || talking || sleeping) return;
  if (listening && heard.trim()) return;           // stai parlando: niente commenti
  reacting = true;
  const wasListening = listening;
  if (wasListening) abortListening();
  showBubble(line);
  if (S.tts) await speakSegments([{ emo, i: 1, text: line }], { temp, raw: true });
  else await new Promise(r => setTimeout(r, 900));
  reacting = false;
  if (phase === 'speaking') setPhase('idle');
  if (wasListening || mic.want) scheduleRelisten();
}

/* ---------- interruzione vocale (barge-in) ----------
   Mentre Kairos parla, un rilevatore di voce (VAD) ascolta il microfono con la cancellazione dell'eco
   (echoCancellation + noiseSuppression), così non scambia la propria voce per la tua.
   Appena senti parlare sopra di lui per qualche centinaio di millisecondi: si zittisce, chiude la bocca,
   assume la postura di ascolto e avvia subito il riconoscimento vocale.
   Con il barge-in spento (S.bargeIn = false) il microfono si riapre solo quando ha finito di parlare. */
const botSaid = { text: '', t: 0 };   // ciò che ha appena detto: serve a scartare l'eco nella trascrizione
const BARGE_SENS = { alta: { abs: .012, mul: 2.2, ms: 170 }, media: { abs: .02, mul: 3, ms: 240 }, bassa: { abs: .035, mul: 4, ms: 340 } };
const barge = { stream: null, src: null, an: null, timer: 0, floor: 0, t0: 0, above: 0, last: 0, lastTalk: 0, gen: 0, opening: false, buf: null };
let bargeWait = false;   // sta aprendo il microfono del barge-in, la voce parte subito dopo
const speakingNow = () => talking || bargeWait || (phase === 'speaking' && (busy || reacting));
const bargeOn = () => !dlg.on && !dlg.calling && S.bargeIn && !!SR && mic.want && convMode() && !document.hidden && !sleeping && !!navigator.mediaDevices?.getUserMedia;
function bargeArm() {
  if (!bargeOn() || barge.stream) return Promise.resolve();
  if (barge.opening) return barge.p;
  barge.opening = true;
  return (barge.p = bargeOpen());
}
async function bargeOpen() {
  const g = ++barge.gen;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    if (g !== barge.gen || !(speakingNow() || busy) || !bargeOn()) { stream.getTracks().forEach(t => t.stop()); return; }
    ensureAudio();
    if (!actx) { stream.getTracks().forEach(t => t.stop()); warn('barge', 'audio non disponibile'); return; }
    const an = actx.createAnalyser(); an.fftSize = 1024;
    const src = actx.createMediaStreamSource(stream); src.connect(an);   // NON collegato alle casse
    const aec = stream.getAudioTracks()[0]?.getSettings?.().echoCancellation;
    Object.assign(barge, { stream, src, an, openedAt: performance.now(), buf: new Uint8Array(an.fftSize), floor: 0, above: 0, t0: performance.now(), last: performance.now(), lastTalk: performance.now() });
    barge.timer = setInterval(bargeTick, 40);
    dbg('barge', 'ascolto attivo mentre parlo', { aec, ctx: actx.state });
  } catch (err) {
    warn('barge', 'microfono non disponibile per il barge-in', err.name || err.message);
  } finally { if (g === barge.gen) barge.opening = false; }
}
function bargeDisarm(why) {
  barge.gen++; barge.opening = false;
  clearInterval(barge.timer); barge.timer = 0;
  if (!barge.stream) return;
  try { barge.src?.disconnect(); } catch {}
  barge.stream.getTracks().forEach(t => t.stop());
  barge.stream = barge.src = barge.an = null;
  dbg('barge', 'ascolto in parlato chiuso', why);
}
function bargeTick() {
  const now = performance.now(), dt = now - barge.last; barge.last = now;
  if (!bargeOn()) return bargeDisarm('disattivato');
  if (!speakingNow()) { if (busy && !talking) { barge.lastTalk = now; return; } if (now - barge.lastTalk > 900) bargeDisarm('ha finito di parlare'); return; }
  barge.lastTalk = now;
  barge.an.getByteTimeDomainData(barge.buf);
  let sum = 0; for (let i = 0; i < barge.buf.length; i++) { const v = (barge.buf[i] - 128) / 128; sum += v * v; }
  const lvl = Math.sqrt(sum / barge.buf.length);
  const cfg = BARGE_SENS[S.bargeSens] || BARGE_SENS.media;
  // la voce del dispositivo non passa dall'audio della pagina: l'eco non sempre viene cancellata, serve più margine
  const k = S.tts && CLOUD[S.engine] && curSrc ? 1 : 1.6;
  if (!barge.floor) barge.floor = Math.max(.003, lvl);
  const thr = Math.max(cfg.abs * k, barge.floor * cfg.mul * k);
  // i primi 350 ms servono solo a misurare il rumore di fondo (e l'eco residua)
  if (now - barge.t0 < 350 || lvl < thr) {
    barge.floor = Math.max(.003, lerp(barge.floor, lvl, lvl < barge.floor ? .3 : .04));
    barge.above = Math.max(0, barge.above - dt * .6);   // brevi pause tra le sillabe non azzerano il conteggio
    return;
  }
  barge.above += dt;
  if (barge.above >= cfg.ms) bargeTrigger(lvl, thr);
}
function bargeTrigger(lvl, thr) {
  bargeDisarm('interruzione');
  if (!speakingNow()) return;
  dbg('barge', "l'utente parla sopra di me: mi fermo e ascolto", { lvl: +lvl.toFixed(3), thr: +thr.toFixed(3) });
  reacting = false;
  interrupt({ quiet: true });                         // voce, labiale e risposta in arrivo si fermano subito
  act.kind = null;
  mic.want = true; mic.lastSpeech = Date.now(); clearTimeout(mic.restart);
  setMood('ascolto', { temp: 1e9 }); setPhase('listening');
  // un attimo per liberare il microfono (su Android il riconoscimento non parte se è ancora occupato)
  setTimeout(() => { if (!listening && !busy && !talking) startListening(); }, 60);
}
// la trascrizione è solo l'eco di quello che Kairos ha appena detto?
function isEcho(txt) {
  if (!botSaid.text || Date.now() - botSaid.t > 8000) return false;
  const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const a = norm(txt), b = ' ' + norm(botSaid.text) + ' ';
  if (!a) return false;
  const w = a.split(' ');
  if (w.length >= 2 && b.includes(' ' + a + ' ')) return true;
  const bw = new Set(b.trim().split(' '));
  return w.length >= 3 && w.filter(x => bw.has(x)).length / w.length >= .8;
}
// filtro sulla trascrizione: rumore, intercalari ed eco non arrivano al modello
const FILLER = /^(e+h*m*|e+m+|u+h*m*|m+h*|h+m+|a+h+|o+h+|u+h+|mh+|hm+|uff|boh+)$/;
function speechCheck(txt, conf) {
  const t = (txt || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return 'trascrizione vuota';
  if (t.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return 'troppo corta';
  const w = t.split(' ');
  if (w.every(x => FILLER.test(x))) return 'solo intercalari o rumore';
  if (conf > 0 && conf < .35 && w.length <= 2) return 'confidenza troppo bassa (' + conf.toFixed(2) + ')';
  if (isEcho(t)) return 'eco della mia voce';
  return '';
}

/* ---------- voci cloud (ElevenLabs, Cartesia): voce realistica con risparmio crediti ---------- */
let actx = null, analyser = null, loudIn = null, curSrc = null, speakGen = 0;
const levelBuf = new Uint8Array(512);
function ensureAudio() {
  try {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      actx = new AC(); analyser = actx.createAnalyser(); analyser.fftSize = 512; analyser.connect(actx.destination);
      // voce "urlata": molto più forte, con un limitatore perché non gracchi (vedi rageShout)
      try {
        const g = actx.createGain(), c = actx.createDynamicsCompressor(); g.gain.value = 3.2;
        c.threshold.value = -6; c.knee.value = 4; c.ratio.value = 20; c.attack.value = .002; c.release.value = .12;
        g.connect(c); c.connect(analyser); loudIn = g;
      } catch { loudIn = null; }
      // ogni volta che l'audio si riattiva (telefono sbloccato, app tornata in primo piano) l'uscita va risvegliata da capo
      actx.addEventListener?.('statechange', () => { if (actx.state === 'running') warm.since = performance.now(); });
    }
    if (actx.state === 'suspended') actx.resume();
  } catch {}
}
addEventListener('pointerdown', ensureAudio, true);
addEventListener('keydown', ensureAudio, true);
function audioLevel() {
  analyser.getByteTimeDomainData(levelBuf);
  let s = 0; for (let i = 0; i < levelBuf.length; i++) { const v = (levelBuf[i] - 128) / 128; s += v * v; }
  return clamp(Math.sqrt(s / levelBuf.length) * 5.5, 0, 1);
}
// volume dell'audio "come lo senti": l'analizzatore misura in anticipo, quindi teniamo una breve storia
// e usiamo il valore che corrisponde al suono che sta uscendo ora dalle casse
const lvlHist = [];
function audioLevelSynced() {
  const v = audioLevel(), now = actx.currentTime, target = lipNow();
  lvlHist.push([now, v]);
  while (lvlHist.length > 2 && lvlHist[1][0] <= target) lvlHist.shift();
  if (lvlHist.length > 120) lvlHist.splice(0, lvlHist.length - 120);
  return lvlHist[0][0] <= target ? lvlHist[0][1] : 0;
}
/* uscita audio "calda": dopo qualche secondo di silenzio Chrome spegne l'uscita audio (e le cuffie Bluetooth
   vanno in standby); riaccenderla richiede qualche centinaio di millisecondi e l'inizio della frase si perdeva
   (sembrava che Cartesia tagliasse la prima parola). Durante il turno teniamo l'uscita accesa con un fruscio
   impercettibile (circa -82 dB) e, se era spenta, la voce parte con un piccolo margine. */
const warm = { src: null, since: 0, stopT: 0 };
function audioWarm(holdMs = 12000) {
  ensureAudio(); if (!actx) return;
  clearTimeout(warm.stopT);
  if (!warm.src) {
    try {
      const n = actx.sampleRate, b = actx.createBuffer(1, n, n), d = b.getChannelData(0);
      for (let k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * 8e-5;
      const s = actx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(actx.destination); s.start();
      warm.src = s; warm.since = performance.now();   // se l'audio è sospeso, viene riazzerato quando riparte (statechange)
    } catch { warm.src = null; }
  }
  warm.stopT = setTimeout(audioCool, holdMs);
}
function audioCool() { clearTimeout(warm.stopT); try { warm.src?.stop(); } catch {} warm.src = null; }
// da quanto l'uscita sta davvero suonando: finché l'audio è sospeso non conta
const warmAge = () => warm.src && actx?.state === 'running' ? performance.now() - warm.since : 0;
// tiene accesa l'uscita e, se si è appena accesa, aspetta che sia pronta (serve alla voce del dispositivo,
// che non passa dall'orologio dell'audio e non può partire "con un margine")
async function audioReady() {
  audioWarm(); if (!actx) return;
  if (actx.state !== 'running') { try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 800))]); } catch {} }
  const w = WARM_LEAD - warmAge();
  if (w > 0 && actx.state === 'running') await new Promise(r => setTimeout(r, w));
}
const WARM_LEAD = 300;   // ms che servono all'uscita audio per svegliarsi
function stopSpeech() {
  speakGen++;
  try { curSrc?.stop(); } catch {} curSrc = null;
  synth?.cancel(); clearInterval(typeTimer);
  const c = cancelCur; cancelCur = null; c?.();
  talking = false; lip.tl = null;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const usageKey = (eng) => eng === 'cartesia' ? 'kairos.caUsage' : 'kairos.elUsage';
function usedToday(eng = 'eleven') { const u = store.get(usageKey(eng), {}); return u.day === today() ? u.chars : 0; }
function addUsage(n, eng = 'eleven') { store.set(usageKey(eng), { day: today(), chars: usedToday(eng) + n }); eng === 'cartesia' ? updateCaInfo() : updateElInfo(); }
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); }
const EXPRESSIVE = new Set(['divertito', 'entusiasta', 'stupito', 'innamorato', 'commosso', 'sorpreso', 'spaventato', 'stordito', 'arrabbiato', 'furioso', 'triste', 'disgustato', 'preoccupato']);
function voiceSettings(emo, i) {
  const strong = S.elExpr && EXPRESSIVE.has(emo) && i >= .6;
  const st = persona().stab ?? .5;
  if (/v3/.test(S.elModel)) return { stability: strong ? 0 : .5, similarity_boost: .75, use_speaker_boost: true };   // v3 accetta solo 0 / 0,5 / 1
  return { stability: strong ? Math.min(st, .3) : st, similarity_boost: .75, style: 0, use_speaker_boost: true };
}
const b64buf = (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
/* ElevenLabs in streaming: l'audio (PCM grezzo, niente decodifica) arriva a pezzi insieme ai tempi di ogni carattere
   e la voce parte appena arriva il primo pezzo, invece di aspettare che tutta la frase sia generata e scaricata. */
const EL_SR = 22050;
const PREBUF = .25, PREBUF_MAX = 400;   // secondi di audio da avere pronti prima di partire · attesa massima in ms
function pushPcm(job, bytes) {
  if (job.carry) { const b = new Uint8Array(job.carry.length + bytes.length); b.set(job.carry); b.set(bytes, job.carry.length); bytes = b; job.carry = null; }
  if (bytes.length % 2) { job.carry = bytes.slice(-1); bytes = bytes.slice(0, -1); }
  if (!bytes.length) return;
  job.raw.push(bytes);
  const n = bytes.length / 2, dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), f = new Float32Array(n);
  for (let k = 0; k < n; k++) f[k] = dv.getInt16(k * 2, true) / 32768;
  job.chunks.push(f); job.dur += n / (job.sr || EL_SR);
  // inviluppo del volume ogni 10 ms, calcolato dall'audio vero: la bocca si apre solo dove c'è davvero voce
  const FL = Math.round((job.sr || EL_SR) / 100), env = job.env || (job.env = []);
  let s = job.envS || 0, c = job.envN || 0;
  for (let k = 0; k < n; k++) { s += f[k] * f[k]; if (++c === FL) { env.push(Math.sqrt(s / c)); s = 0; c = 0; } }
  job.envS = s; job.envN = c;
  // labiale stimato (niente tempi delle parole ancora): parte quando parte la voce, non dal silenzio iniziale
  if (job.est && !job.onset) { const i = env.findIndex(x => x > .02); if (i > 0) { job.onset = i / 100; for (const x of job.tl) { x.s += job.onset; x.e += job.onset; } } else if (i === 0) job.onset = .001; }
}
// tempi dei caratteri: a seconda dell'endpoint sono relativi al pezzo o all'inizio della frase
function addAlign(job, al, before) {
  const ch = al?.characters || [], st = al?.character_start_times_seconds || [], en = al?.character_end_times_seconds || [];
  if (!ch.length) return;
  const off = st[0] + .02 < job.alignEnd ? before : 0;
  for (let k = 0; k < ch.length; k++) {
    const [o, w, te, to] = viseme(ch[k]);
    job.tl.push({ s: st[k] + off, e: en[k] + off, o, w, te, to });
    job.al.c.push(ch[k]); job.al.s.push(st[k] + off); job.al.e.push(en[k] + off);
  }
  job.alignEnd = en[en.length - 1] + off;
}
function bytesB64(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  let str = ''; for (let k = 0; k < all.length; k += 0x8000) str += String.fromCharCode.apply(null, all.subarray(k, k + 0x8000));
  return btoa(str);
}
function elevenJob(text, emo, i, gen) {
  const job = { sr: EL_SR, chunks: [], raw: [], tl: [], al: { c: [], s: [], e: [] }, alignEnd: 0, dur: 0, carry: null, done: false, err: null, onData: null };
  let readyRes; job.ready = new Promise(r => readyRes = r);
  // la frase è pronta solo quando c'è davvero audio (o è finita): prima la bocca resta chiusa
  const notify = () => { if (job.chunks.length || job.done) readyRes(job); job.onData?.(); };
  job.finished = (async () => {
    const t0 = performance.now(), vs = voiceSettings(emo, i);
    const key = `https://kairos-tts.local/v3/${S.elVoice}/${S.elModel}/${vs.stability}/${fnv(text)}-${text.length}`;
    let cache = null, timer = 0;
    const ctrl = new AbortController();
    const guard = (ms) => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), ms); };
    try {
      if (S.elCache && 'caches' in window) {
        try {
          cache = await caches.open('kairos-tts');
          const hit = await cache.match(key);
          if (hit) {
            const d = await hit.json();
            pushPcm(job, new Uint8Array(b64buf(d.pcm)));
            addAlign(job, { characters: d.al.c, character_start_times_seconds: d.al.s, character_end_times_seconds: d.al.e }, 0);
            dbg('tts', 'ElevenLabs dalla cache (0 crediti)', text.slice(0, 40)); bump('elevenlabs', 'dalla cache');
            return;
          }
        } catch {}
      }
      const body = { text, model_id: S.elModel, voice_settings: vs };
      if (/v2_5/.test(S.elModel)) body.language_code = (S.lang || 'it').slice(0, 2).toLowerCase();
      guard(12000);   // tempo massimo per il primo pezzo di audio
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(S.elVoice)}/stream/with-timestamps?output_format=pcm_${EL_SR}`, {
        method: 'POST', headers: { 'xi-api-key': S.elKey, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal
      });
      if (!res.ok) {
        let msg = res.statusText; try { const d = await res.json(); msg = d?.detail?.message || d?.detail?.status || (typeof d?.detail === 'string' ? d.detail : msg); } catch {}
        throw new Error(`ElevenLabs ${res.status}: ${msg}`);
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '';
      const handle = (line) => {
        const j = parseJ(line); if (!j) return;
        const before = job.dur, had = job.chunks.length;
        if (j.audio_base64) pushPcm(job, new Uint8Array(b64buf(j.audio_base64)));
        addAlign(job, j.alignment || j.normalized_alignment, before);
        if (!had && job.chunks.length) dbg('tts', `ElevenLabs: primo audio dopo ${Math.round(performance.now() - t0)} ms`, text.slice(0, 40));
        notify();
      };
      for (;;) {
        if (gen !== speakGen) { ctrl.abort(); return; }   // interrotto: niente crediti sprecati
        const { value, done } = await reader.read();
        if (done) break;
        guard(8000);   // se lo stream si ferma a metà, chiudiamo
        buf += dec.decode(value, { stream: true });
        let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (line) handle(line); }
      }
      if (buf.trim()) handle(buf.trim());
      if (!job.chunks.length) throw new Error('ElevenLabs non ha mandato audio');
      addUsage(text.length); bump('elevenlabs', 'frasi'); bump('elevenlabs', 'caratteri', text.length);
      dbg('tts', `ElevenLabs: frase completa in ${Math.round(performance.now() - t0)} ms (${job.dur.toFixed(1)} s di audio)`);
      if (cache) { try { await cache.put(key, new Response(JSON.stringify({ pcm: bytesB64(job.raw), al: job.al }), { headers: { 'content-type': 'application/json' } })); } catch {} }
    } catch (err) {
      if (!job.chunks.length) job.err = err.name === 'AbortError' && gen === speakGen ? new Error('ElevenLabs non risponde') : err;
      if (job.err && gen === speakGen) usageErr('elevenlabs', job.err.message);
      else warn('tts', 'stream ElevenLabs interrotto a metà', err.message);
    } finally { clearTimeout(timer); job.done = true; notify(); }
  })();
  return job;
}
// suona i pezzi man mano che arrivano, uno dopo l'altro senza buchi; le labbra seguono l'orologio dell'audio
function playStream(job, gen, loud) {
  return new Promise((resolve) => {
    ensureAudio();
    if (!actx || gen !== speakGen) { resolve(); return; }
    const srcs = new Set();
    let idx = 0, nextT = 0, started = false, fin = false, waitT = 0;
    const t0 = performance.now();
    audioWarm();
    const end = () => {
      if (fin) return; fin = true; job.onData = null; clearTimeout(waitT);
      for (const s of srcs) { try { s.onended = null; s.stop(); } catch {} }
      srcs.clear(); curSrc = null; audioWarm();   // resta accesa ancora un po' per la frase successiva
      if (cancelCur === end) cancelCur = null;
      lip.tl = null; resolve();
    };
    cancelCur = end;
    const check = () => { if (!fin && job.done && idx >= job.chunks.length && !srcs.size) end(); };
    const feed = () => {
      if (fin) return;
      if (gen !== speakGen) { end(); return; }
      // piccola riserva prima di partire: se il primo pezzo è cortissimo e il secondo tarda,
      // l'inizio della frase si spezzerebbe (sembra tagliato)
      if (!started && !job.done && performance.now() - t0 < PREBUF_MAX) {
        let buffered = 0; for (let k = idx; k < job.chunks.length; k++) buffered += job.chunks[k].length / (job.sr || EL_SR);
        if (buffered < PREBUF) { clearTimeout(waitT); waitT = setTimeout(feed, 40); return; }
      }
      // audio sospeso (nessun tocco recente, telefono appena sbloccato): prima lo riattiviamo, poi suoniamo
      if (!started && actx.state !== 'running' && performance.now() - t0 < 1200) { try { actx.resume(); } catch {} clearTimeout(waitT); waitT = setTimeout(feed, 40); return; }
      while (idx < job.chunks.length) {
        const f = job.chunks[idx++];
        const b = actx.createBuffer(1, f.length, job.sr || EL_SR);
        if (b.copyToChannel) b.copyToChannel(f, 0); else b.getChannelData(0).set(f);
        const src = actx.createBufferSource(); src.buffer = b; src.connect(loud && loudIn ? loudIn : analyser);
        const now = actx.currentTime;
        if (!started) {
          // uscita appena riaccesa: un piccolo margine perché non si perda l'inizio
          const lead = Math.max(0, WARM_LEAD - warmAge()) / 1000;
          started = true; nextT = now + .06 + lead; lip = { tl: job.tl, t0: nextT, clock: 'audio', k: 0, job }; lvlHist.length = 0;
          dbg('tts', 'parte l\'audio', { compensato_ms: Math.round((actx.currentTime - audibleTime()) * 1000 + lipUser() * 1000), labiale: job.est ? 'stimato' : 'tempi veri', stato: actx.state, attesa_ms: Math.round(performance.now() - t0), margine_ms: Math.round(lead * 1000), uscita_ms: Math.round((actx.outputLatency || actx.baseLatency || 0) * 1000), bargeIn: !!barge.stream });
        }
        else if (nextT < now + .01) { const sh = now + .02 - nextT; nextT += sh; lip.t0 += sh; }   // la rete è rimasta indietro: le labbra aspettano
        src.start(nextT); nextT += b.duration;
        srcs.add(src); curSrc = src;
        src.onended = () => { srcs.delete(src); if (curSrc === src) curSrc = srcs.values().next().value || null; check(); };
      }
      check();
    };
    job.onData = feed; feed();
  });
}
async function updateElInfo(remote) {
  const out = $('elOut'); if (!out) return;
  let txt = `Oggi: ${usedToday()} caratteri` + (S.elCap ? ` su ${S.elCap}` : '') +
    ` (≈ ${Math.round(usedToday() * (/v2_5/.test(S.elModel) ? .5 : 1))} crediti).`;
  if (remote && hasKey('elevenlabs')) {
    try {
      const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': S.elKey } });
      if (r.ok) { const d = await r.json(); if (d.character_limit) txt += ` Crediti rimasti nel piano: ${Math.max(0, d.character_limit - d.character_count).toLocaleString('it-IT')}.`; }
    } catch {}
  }
  out.className = 'hint'; out.textContent = txt;
}
const EL_VOICES = [
  ['DTGwzA4YLrWB1FAT6Uas', 'Lorenzo · giovane ed espressivo'],
  ['uC9VI5XrTxXRNlCzGSKR', 'Giulia · vivace e appassionata'],
  ['yqYUuLveKQAg3xn3wYbI', 'Alice · espressiva'],
  ['V9xYP1XwBnhCPPMDk06A', 'Marco · carismatico e amichevole'],
  ['Z9LM7NBnQ8aOZKIXkd5S', 'Carlotta · da cartone animato'],
  ['Y6XCBcFGDDiQgSVPjXt1', 'Fabio · calmo']
];
let myVoices = store.get('kairos.elVoices', []);
function fillElPick() {
  const all = [...EL_VOICES, ...myVoices.filter(v => !EL_VOICES.some(e => e[0] === v[0]))];
  $('sElPick').innerHTML = all.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('') + '<option value="">Altra (scrivi l\'ID)</option>';
  $('sElPick').value = all.some(v => v[0] === S.elVoice) ? S.elVoice : '';
}

/* ---------- Cartesia Sonic: voce realistica a bassa latenza ----------
   Audio PCM in streaming (SSE) con i tempi di ogni parola per il labiale. Con Sonic-3 l'emozione di ogni frase
   ([emo:...]) diventa un'emozione della voce; con Sonic-2 un controllo sperimentale più grezzo. */
const CA_SR = 24000;
const CA_EMO = { sereno: 'calm', felice: 'happy', divertito: 'happy', entusiasta: 'enthusiastic', stupito: 'amazed', innamorato: 'affectionate',
  commosso: 'grateful', orgoglioso: 'proud', malizioso: 'flirtatious', sollevato: 'content', sarcastico: 'sarcastic', serio: 'determined',
  empatico: 'sympathetic', perplesso: 'confused', curioso: 'curious', pensieroso: 'contemplative', concentrato: 'determined', sorpreso: 'surprised',
  confuso: 'confused', scettico: 'skeptical', annoiato: 'bored', assonnato: 'tired', deluso: 'disappointed', triste: 'sad', imbarazzato: 'hesitant',
  preoccupato: 'anxious', stordito: 'confused', spaventato: 'scared', infastidito: 'frustrated', arrabbiato: 'angry', furioso: 'outraged', disgustato: 'disgusted' };
// Sonic-2: solo cinque emozioni con un livello
const CA2_EMO = { felice: 'positivity', divertito: 'positivity:high', entusiasta: 'positivity:high', innamorato: 'positivity', sollevato: 'positivity',
  sorpreso: 'surprise:high', stupito: 'surprise', curioso: 'curiosity', perplesso: 'curiosity', triste: 'sadness', deluso: 'sadness', commosso: 'sadness:low',
  infastidito: 'anger:low', arrabbiato: 'anger', furioso: 'anger:high', disgustato: 'anger:low' };
let caPlain = false;   // il server ha rifiutato i controlli di emozione/velocità: da qui in poi niente extra
const caHeaders = () => ({ 'X-API-Key': S.caKey.trim(), 'Cartesia-Version': CA_VER, 'content-type': 'application/json' });
function caVoiceCfg(emo, i, loud) {
  const speed = +clamp(persona().rate || 1, .7, 1.4).toFixed(2);
  // urlo (troppi tocchi): rabbia al massimo e volume doppio, anche con le emozioni della voce spente
  if (loud) return /sonic-2/.test(S.caModel) ? { v2: ['anger:highest'], speed: +clamp(speed * 1.08, .6, 1.5).toFixed(2) }
    : { emotion: 'outraged', speed: +clamp(speed * 1.1, .6, 1.5).toFixed(2), volume: 2 };
  const strong = S.caExpr && (i ?? .7) >= .3;
  if (/sonic-2/.test(S.caModel)) return { v2: strong && CA2_EMO[emo] ? [CA2_EMO[emo]] : null, speed };
  // la velocità segue anche l'emozione (più lenta se triste, più svelta se entusiasta)
  return { emotion: strong ? CA_EMO[emo] || '' : '', speed: +clamp(speed * (1 + (emoProsody(emo, i).r - 1) * .7), .6, 1.5).toFixed(2) };
}
// labiale stimato dal testo: serve finché non arrivano i tempi delle parole (o se non arrivano mai)
function estTimeline(text, speed) {
  const per = 1 / (CPS * Math.max(.5, speed)), tl = []; let t = 0;
  for (const ch of text) {
    const [o, w, te, to] = viseme(ch), d = /[.!?…]/.test(ch) ? per * 4 : /[,;:]/.test(ch) ? per * 2.5 : per;
    tl.push({ s: t, e: t + d, o, w, te, to }); t += d;
  }
  return tl;
}
function addWords(job, wt) {
  const words = wt?.words || [], st = wt?.start || [], en = wt?.end || [];
  if (!words.length) return;
  if (job.est) { job.est = false; job.tl.length = 0; job.wEnd = 0; if (lip.tl === job.tl) lip.k = 0; }
  for (let k = 0; k < words.length; k++) {
    const w = String(words[k]), s = +st[k], e = Math.max(+en[k], s + .02);
    if (!isFinite(s)) continue;
    if (s > job.wEnd + .04) job.tl.push({ s: job.wEnd, e: s, o: .04, w: 1 });   // pausa tra le parole: bocca quasi chiusa
    const chars = [...w], per = (e - s) / Math.max(1, chars.length);
    chars.forEach((ch, j) => { const [o, ww, te, to] = viseme(ch); job.tl.push({ s: s + j * per, e: s + (j + 1) * per, o, w: ww, te, to }); });
    job.wEnd = e;
  }
}
function cartesiaJob(text, emo, i, gen, loud) {
  const vc = caVoiceCfg(emo, i, loud);
  const job = { sr: CA_SR, chunks: [], raw: [], tl: estTimeline(text, vc.speed), est: true, wEnd: 0, dur: 0, carry: null, done: false, err: null, onData: null };
  let readyRes; job.ready = new Promise(r => readyRes = r);
  // la frase è pronta solo quando c'è davvero audio (o è finita): prima la bocca resta chiusa
  const notify = () => { if (job.chunks.length || job.done) readyRes(job); job.onData?.(); };
  job.finished = (async () => {
    const t0 = performance.now();
    const key = `https://kairos-tts.local/ca1/${S.caVoice}/${S.caModel}/${vc.emotion || vc.v2 || '-'}/${vc.speed}${vc.volume ? '/v' + vc.volume : ''}/${fnv(text)}-${text.length}`;
    let cache = null, timer = 0;
    const ctrl = new AbortController();
    const guard = (ms) => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), ms); };
    try {
      if (S.caCache && 'caches' in window) {
        try {
          cache = await caches.open('kairos-tts');
          const hit = await cache.match(key);
          if (hit) {
            const d = await hit.json();
            pushPcm(job, new Uint8Array(b64buf(d.pcm)));
            job.tl.length = 0; job.tl.push(...d.tl); job.est = false;
            dbg('tts', 'Cartesia dalla cache (0 crediti)', text.slice(0, 40)); bump('cartesia', 'dalla cache');
            return;
          }
        } catch {}
      }
      const lang = (S.lang || 'it').slice(0, 2).toLowerCase();
      const body = { model_id: S.caModel, transcript: text, voice: { mode: 'id', id: S.caVoice }, language: lang,
        output_format: { container: 'raw', encoding: 'pcm_s16le', sample_rate: CA_SR }, add_timestamps: true };
      const extras = !caPlain;
      if (extras && vc.v2) body.voice.__experimental_controls = { emotion: vc.v2 };
      if (extras && !/sonic-2/.test(S.caModel)) { body.generation_config = { speed: vc.speed, volume: vc.volume || 1 }; if (vc.emotion) body.generation_config.emotion = vc.emotion; }
      let res;
      for (let attempt = 0; ; attempt++) {
        guard(12000);   // tempo massimo per il primo pezzo di audio
        res = await fetch(`${CA_BASE}/tts/sse`, { method: 'POST', headers: caHeaders(), body: JSON.stringify(body), signal: ctrl.signal });
        // controlli di emozione/velocità non accettati (modello o versione diversi): riprova senza
        // volume dell'urlo non accettato: riprova con il volume normale (l'amplificazione dell'app resta), senza perdere le emozioni
        if ((res.status === 400 || res.status === 422) && attempt === 0 && body.generation_config?.volume > 1) {
          warn('tts', 'Cartesia ha rifiutato il volume alto, riprovo con il volume normale');
          body.generation_config.volume = 1; attempt = -1;
          continue;
        }
        if ((res.status === 400 || res.status === 422) && attempt === 0 && (body.generation_config || body.voice.__experimental_controls)) {
          let m = ''; try { m = await res.text(); } catch {}
          warn('tts', 'Cartesia ha rifiutato i controlli di emozione, riprovo senza', m.slice(0, 200));
          delete body.generation_config; delete body.voice.__experimental_controls; caPlain = true;
          continue;
        }
        break;
      }
      if (!res.ok) {
        let msg = res.statusText; try { const d = await res.json(); msg = d?.message || d?.error || d?.detail || msg; } catch {}
        throw new Error(`Cartesia ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '', ended = false;
      const handle = (line) => {
        if (!line.startsWith('data:')) return;
        const j = parseJ(line.slice(5).trim()); if (!j) return;
        if (j.type === 'error' || (j.error && !j.data)) throw new Error('Cartesia: ' + (j.error || j.message || 'errore'));
        const had = job.chunks.length;
        if (typeof j.data === 'string' && j.data && (!j.type || j.type === 'chunk')) pushPcm(job, new Uint8Array(b64buf(j.data)));
        if (j.word_timestamps) addWords(job, j.word_timestamps);
        if (!had && job.chunks.length) dbg('tts', `Cartesia: primo audio dopo ${Math.round(performance.now() - t0)} ms`, text.slice(0, 40));
        if (j.type === 'done' || (j.done === true && !j.data)) ended = true;
        notify();
      };
      while (!ended) {
        if (gen !== speakGen) { ctrl.abort(); return; }   // interrotto: niente crediti sprecati
        const { value, done } = await reader.read();
        if (done) break;
        guard(8000);   // se lo stream si ferma a metà, chiudiamo
        buf += dec.decode(value, { stream: true });
        let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (line) handle(line); }
      }
      if (buf.trim()) handle(buf.trim());
      if (ended) { try { reader.cancel(); } catch {} }
      if (!job.chunks.length) throw new Error('Cartesia non ha mandato audio');
      // niente tempi delle parole: adatta il labiale stimato alla durata vera dell'audio
      if (job.est && job.tl.length) { const o = job.onset || 0, f = Math.max(.1, job.dur - o) / Math.max(.1, job.tl[job.tl.length - 1].e - o); for (const x of job.tl) { x.s = o + (x.s - o) * f; x.e = o + (x.e - o) * f; } }
      addUsage(text.length, 'cartesia'); bump('cartesia', 'frasi'); bump('cartesia', 'caratteri', text.length);
      dbg('tts', `Cartesia: frase completa in ${Math.round(performance.now() - t0)} ms (${job.dur.toFixed(1)} s di audio)`, vc);
      if (cache) { try { await cache.put(key, new Response(JSON.stringify({ pcm: bytesB64(job.raw), tl: job.tl }), { headers: { 'content-type': 'application/json' } })); } catch {} }
    } catch (err) {
      if (!job.chunks.length) job.err = err.name === 'AbortError' && gen === speakGen ? new Error('Cartesia non risponde') : err;
      if (job.err && gen === speakGen) usageErr('cartesia', job.err.message);
      else warn('tts', 'stream Cartesia interrotto a metà', err.message);
    } finally { clearTimeout(timer); job.done = true; notify(); }
  })();
  return job;
}
function updateCaInfo() {
  const out = $('caOut'); if (!out) return;
  out.className = 'hint';
  out.textContent = `Oggi: ${usedToday('cartesia')} caratteri` + (S.caCap ? ` su ${S.caCap}` : '') + ' (1 credito per carattere). Oltre il limite, o se Cartesia non risponde, Kairos usa la voce del dispositivo.';
}
let caVoices = store.get('kairos.caVoices', []);
function fillCaPick() {
  const all = [...caVoices];
  if (S.caVoice && !all.some(v => v[0] === S.caVoice)) all.unshift([S.caVoice, 'Voce scelta (' + S.caVoice.slice(0, 8) + '…)']);
  $('sCaPick').innerHTML = (all.length ? '' : '<option value="">— premi "Carica le voci italiane" —</option>') +
    all.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('') + (all.length ? '<option value="">Altra (scrivi l\'ID)</option>' : '');
  $('sCaPick').value = all.some(v => v[0] === S.caVoice) ? S.caVoice : '';
}
async function loadCaVoices(quiet) {
  const out = $('caOut');
  if (!hasKey('cartesia')) { if (!quiet) { out.className = 'hint bad'; out.textContent = 'Inserisci prima la chiave API di Cartesia.'; } return; }
  out.className = 'hint'; out.textContent = 'Carico le voci italiane…';
  try {
    const lang = (S.lang || 'it').slice(0, 2).toLowerCase(), list = [];
    let url = `${CA_BASE}/voices?language=${lang}&limit=100`;
    for (let page = 0; url && page < 5; page++) {
      const r = await fetch(url, { headers: caHeaders() });
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'chiave non valida' : 'errore ' + r.status);
      const d = await r.json(), arr = Array.isArray(d) ? d : d.data || d.voices || [];
      list.push(...arr);
      const last = arr[arr.length - 1]?.id;
      url = !Array.isArray(d) && d.has_more && last ? `${CA_BASE}/voices?language=${lang}&limit=100&starting_after=${encodeURIComponent(last)}` : '';
    }
    const mine = list.filter(v => v?.id && (!v.language || String(v.language).toLowerCase().startsWith(lang)));
    caVoices = mine.map(v => [v.id, v.name + (v.description ? ' · ' + String(v.description).slice(0, 50) : '')]);
    store.set('kairos.caVoices', caVoices);
    if (!S.caVoice && caVoices.length) { S.caVoice = caVoices[0][0]; save(); f.caVoice.value = S.caVoice; }
    fillCaPick();
    out.className = caVoices.length ? 'hint ok' : 'hint bad';
    out.textContent = caVoices.length ? `Trovate ${caVoices.length} voci in italiano.` : 'Nessuna voce in italiano trovata: incolla l\'ID di una voce dalla libreria di Cartesia.';
  } catch (err) { out.className = 'hint bad'; out.textContent = 'Non riesco a leggere le voci: ' + err.message + '. Puoi comunque incollare l\'ID voce.'; }
}

/* ---------- immagini cercate online ----------
   "mostrami la Torre Eiffel", "fammi vedere una foto di un panda": l'immagine viene cercata su Wikipedia,
   poi su Wikimedia Commons e infine su Openverse (nessuna chiave richiesta) e mostrata da sola a tutto schermo.
   "ok, l'ho vista", "toglila" o un tocco la chiudono. Il modello può chiederne una con il tag [immagine:soggetto]. */
const imgView = $('imgView'), imgViewImg = $('imgViewImg'), imgCredit = $('imgCredit');
let imgShown = false;
const IMG_WORD = String.raw`(?:immagin[ei]|foto(?:grafi[ae])?|figur[ae]|disegn[oi]|ritratt[oi]|picture|image|pic)`;
const IMG_RX = [
  // con la parola immagine/foto: "mostrami/cercami/trovami una foto di X", "voglio vedere un'immagine del X"
  new RegExp(String.raw`(?:mostr\w*|fa(?:mmi|i|mmelo)? vedere|vedere|cerc\w*|trov\w*|apri|metti)\s+(?:mi\s+)?(?:un[ao]?\s+|un'|l'|la\s+|le\s+|delle\s+|qualche\s+|altr[ae]\s+)*` + IMG_WORD + String.raw`\s+(?:di\s+|del\s+|dello\s+|della\s+|dei\s+|degli\s+|delle\s+|dell'|d')?(.+)`, 'i'),
  // senza: "mostrami la Torre Eiffel", "fammi vedere un koala" (ma non "fammi vedere come balli")
  /(?:^|\b)(?:mostrami|mostraci|fammi vedere|facci vedere|voglio vedere|fai vedere)\s+(?!come\b|cosa\b|che\b|se\b|quanto\b|quando\b|dove\b|chi\b|perch)(.+)/i
];
function detectImage(text) {
  const t = cmdText(text);
  for (const re of IMG_RX) {
    const m = re.exec(t); if (!m) continue;
    const q = cleanImgQuery(m[1]);
    if (q) return q;
  }
  return null;
}
function cleanImgQuery(q) {
  return (q || '').replace(/[?!.…]+$/, '').replace(/\b(per favore|grazie|su internet|online|in rete|dal web|sul web|adesso|ora)\b/g, ' ')
    .replace(/^(?:il|lo|la|i|gli|le|un|uno|una|l'|un')\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
// "ok, l'ho vista", "toglila", "chiudi": hide = la chiude; only = la frase non chiede altro (niente modello)
function imageDismiss(text) {
  const t = cmdText(text).replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
  const strong = /\b(l'?ho vist[oa]|l'abbiamo vist[oa]|vist[oa]|togli\w*|chiud\w*|nascond\w*|lev\w*|rimuov\w*|basta (cos[iì]|immagin\w*|foto)|via l'immagine)\b/.test(t);
  const soft = /^(ok|okay|va bene|bene|perfetto|fatto|grazie|bella|carina|basta|via|ottimo|capito|si|sì)( (ok|grazie|basta|cos[iì]|bella|carina|fatto|va bene|perfetto))*$/.test(t);
  return { hide: strong || soft, only: soft || (strong && t.split(' ').length <= 6 && !detectImage(text)) };
}
const imgFetch = (u) => fetch(u, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
async function wikiImages(lang, q) {
  const d = await imgFetch(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=pageimages&piprop=thumbnail&pithumbsize=1280`);
  const pages = Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).filter(p => p.thumbnail?.source);
  // prima le fotografie, poi loghi, mappe e disegni (SVG)
  pages.sort((a, b) => (/\.svg/i.test(a.thumbnail.source) - /\.svg/i.test(b.thumbnail.source)) || a.index - b.index);
  return pages.slice(0, 3).map(p => ({ url: p.thumbnail.source, credit: `Wikipedia · ${p.title}` }));
}
async function commonsImages(q) {
  const d = await imgFetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrlimit=5&prop=imageinfo&iiprop=url&iiurlwidth=1280`);
  return Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index)
    .map(p => ({ url: p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url, credit: 'Wikimedia Commons · ' + p.title.replace(/^File:/, '').replace(/\.\w+$/, '') })).filter(x => x.url).slice(0, 3);
}
async function openverseImages(q) {
  const d = await imgFetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=5&mature=false`);
  return (d.results || []).map(r => ({ url: r.url, credit: `Openverse · ${r.creator || r.source || ''} · ${(r.license || '').toUpperCase()}` })).filter(x => x.url).slice(0, 3);
}
// l'immagine deve caricarsi davvero prima di mostrarla
const preload = (url) => new Promise((res, rej) => { const im = new Image(); const to = setTimeout(() => rej(new Error('timeout')), 10000); im.onload = () => { clearTimeout(to); res(url); }; im.onerror = () => { clearTimeout(to); rej(new Error('non caricabile')); }; im.referrerPolicy = 'no-referrer'; im.src = url; });
async function findImage(q) {
  const lang = (S.lang || 'it').slice(0, 2).toLowerCase();
  const sources = [() => wikiImages(lang, q), () => commonsImages(q), ...(lang !== 'en' ? [() => wikiImages('en', q)] : []), () => openverseImages(q)];
  for (const src of sources) {
    let list = [];
    try { list = await src(); } catch (err) { warn('img', 'ricerca non riuscita', err.message); continue; }
    for (const c of list) {
      try { await preload(c.url); dbg('img', 'trovata', { q, url: c.url }); return { ...c, q }; } catch {}
    }
  }
  warn('img', 'nessuna immagine trovata', q);
  return null;
}
function showImage(r) {
  imgViewImg.referrerPolicy = 'no-referrer';
  imgViewImg.src = r.url; imgViewImg.alt = r.q || ''; imgCredit.textContent = r.credit || '';
  imgView.hidden = false; void imgView.offsetWidth; imgView.classList.add('show');
  imgShown = true;
}
function hideImage() {
  if (!imgShown) return;
  imgShown = false; imgView.classList.remove('show');
  setTimeout(() => { if (!imgShown) { imgView.hidden = true; imgViewImg.removeAttribute('src'); } }, 380);
  dbg('img', 'chiusa');
}
imgView.addEventListener('pointerup', (e) => { e.stopPropagation(); hideImage(); activity(); });
imgView.addEventListener('pointerdown', (e) => e.stopPropagation());
addEventListener('keydown', (e) => { if (e.key === 'Escape') hideImage(); });

/* ---------- fotocamera su richiesta ----------
   "cosa vedi?", "guardami", "cos'è questo?", "fai una foto": la fotocamera si accende solo in quel momento,
   lascia un attimo all'esposizione, scatta, si spegne subito e la foto (ridotta) viene allegata alla domanda.
   Il modello può anche chiedere di guardare con il tag [foto]: allora la foto viene scattata dopo la sua risposta. */
const camView = $('camView'), camVideo = $('camVideo'), camFlash = $('camFlash'), camThumb = $('camThumb');
const CAM_RX = /\b(?:(?:cosa|che cosa|che|cos')\s*(?:vedi|stai vedendo|riesci a vedere|vedi adesso|vedi ora|c'è (?:qui|qua|davanti|intorno|dietro di me|sul tavolo)|ho in mano|tengo in mano|sto (?:facendo|mostrando|indicando|tenendo|guardando))|guardami|guardaci|guarda (?:qui|qua|questo|questa|questi|queste|cosa|che|intorno|bene|un po'|me)|mi vedi|ci vedi|riesci a vedermi|vedi (?:questo|questa|me|qualcosa|bene)|come (?:sono vestit[oa]|ti sembro|sto oggi|mi trovi)|descriv\w* (?:cosa vedi|quello che vedi|la stanza|questo|questa|me|l'ambiente|cosa c'è)|(?:fai|fammi|scatta|scattami) (?:una |la )?(?:foto|fotografia)\b|scatta\b|(?:usa|accendi|apri|attiva) la (?:foto|tele|video)?camera|(?:che|cos'è|cosa è|che cos'è) quest[oa]|leggi (?:questo|questa|qui|qua|cosa c'è scritto)|cosa c'è scritto|di che colore (?:è|sono) (?:quest|la mia|il mio|le mie|i miei)|quante dita|selfie|fotografami|che (?:faccia|espressione|emozione|umore) ho|di che umore (?:sono|sembro)|come mi (?:vedi|sento|senti)|(?:capisci|indovina|vedi|dimmi) (?:come mi sento|che emozione (?:provo|ho)|di che umore sono|cosa provo)|sembro (?:\w+ )?(?:triste|felice|content[oa]|stanc[oa]|arrabbiat[oa]|nervos[oa]|preoccupat[oa]|annoiat[oa]|malat[oa]|stressat[oa]|bell[oa]|brutt[oa]))/i;
// frontale solo quando la domanda riguarda chi sta usando Kairos (emozioni, umore, faccia, aspetto): per il resto posteriore
const CAM_USER_RX = /\b(?:frontal\w*|selfie|guardami|mi vedi|vedermi|guarda me|vedi me|descrivi me|fotografami|scattami|come (?:sono|ti sembro|sto|mi trovi|mi vedi|mi sento)|sembro|(?:che|la mia) (?:faccia|espressione|emozione|umore)|di che umore|cosa provo|emozion\w*|espression\w*|umore|i miei (?:occhi|capelli|vestiti)|la mia (?:faccia|pelle|maglia|camicia)|come (?:sono )?vestit[oa])\b/;
function camFor(text) {
  const t = cmdText(text);
  if (/\b(posterior\w*|retro)\b/.test(t)) return 'environment';   // richiesta esplicita
  if (/\b(frontal\w*|selfie)\b/.test(t)) return 'user';
  if (S.camMode === 'user' || S.camMode === 'environment') return S.camMode;   // forzata nelle impostazioni
  return CAM_USER_RX.test(t) ? 'user' : 'environment';
}
function detectCamera(text) {
  return CAM_RX.test(cmdText(text)) ? camFor(text) : null;
}
// [foto] = posteriore; [foto:me] / [foto:frontale] = frontale, quando il modello vuole guardare l'utente
const CAM_TAG = /^\[\s*(?:foto|guarda|fotocamera|camera|scatta|vedo)\s*(?::\s*([^\]]*))?\]$/i;
const camOfTag = (arg) => S.camMode === 'user' || S.camMode === 'environment' ? S.camMode
  : /^\s*(me|te|utente|frontal\w*|selfie|tu|faccia|viso)\s*$/i.test(arg || '') ? 'user' : 'environment';
async function takePhoto(facing) {
  if (!navigator.mediaDevices?.getUserMedia) throw llmErr('Questo browser non permette di usare la fotocamera.', 'camera');
  dbg('cam', 'accendo la fotocamera', facing);
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); }
  catch (err) {
    throw llmErr(/NotAllowed|Security/.test(err.name) ? 'Non ho il permesso di usare la fotocamera: abilitalo nelle impostazioni del browser.'
      : /NotFound|Overconstrained/.test(err.name) ? 'Non trovo nessuna fotocamera su questo dispositivo.' : 'Non riesco ad accendere la fotocamera (' + (err.name || err.message) + ').', 'camera');
  }
  try {
    const real = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
    camView.classList.toggle('mirror', (real || facing) === 'user');
    camVideo.srcObject = stream;
    camView.hidden = false; void camView.offsetWidth; camView.classList.add('show');
    await camVideo.play().catch(() => {});
    for (let k = 0; k < 40 && !camVideo.videoWidth; k++) await new Promise(r => setTimeout(r, 50));
    if (!camVideo.videoWidth) throw llmErr('La fotocamera non manda immagini.', 'camera');
    await new Promise(r => setTimeout(r, 900));   // esposizione e messa a fuoco
    const sc = Math.min(1, 1024 / Math.max(camVideo.videoWidth, camVideo.videoHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(camVideo.videoWidth * sc); cv.height = Math.round(camVideo.videoHeight * sc);
    cv.getContext('2d').drawImage(camVideo, 0, 0, cv.width, cv.height);
    camFlash.classList.remove('go'); void camFlash.offsetWidth; camFlash.classList.add('go'); haptic(20);
    const url = cv.toDataURL('image/jpeg', .8);
    dbg('cam', 'foto scattata', { w: cv.width, h: cv.height, kb: Math.round(url.length * .75 / 1024) });
    await new Promise(r => setTimeout(r, 350));
    return { mime: 'image/jpeg', b64: url.split(',')[1], url, facing: real || facing };
  } finally {
    stream.getTracks().forEach(t => t.stop());   // la fotocamera si spegne subito dopo lo scatto
    camView.classList.remove('show');
    setTimeout(() => { if (!camView.classList.contains('show')) { camView.hidden = true; camVideo.srcObject = null; } }, 320);
  }
}
let thumbTimer = 0;
function showThumb(url) { clearTimeout(thumbTimer); camThumb.src = url; camThumb.hidden = false; void camThumb.offsetWidth; camThumb.classList.add('show'); }
function hideThumb(delay = 0) {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => { camThumb.classList.remove('show'); setTimeout(() => { if (!camThumb.classList.contains('show')) { camThumb.hidden = true; camThumb.removeAttribute('src'); } }, 420); }, delay);
}
camThumb.addEventListener('pointerup', (e) => { e.stopPropagation(); hideThumb(); });
camThumb.addEventListener('pointerdown', (e) => e.stopPropagation());

/* ---------- osservazione a intervalli (time-lapse) ----------
   "osserva ogni 5 minuti", "fai una foto ogni ora": con il telefono fermo in un punto, Kairos scatta da solo una foto
   a intervalli regolari (1, 2, 5 minuti, 1, 3 o 5 ore: Impostazioni → Osservazione), la confronta con la precedente
   e misura quanto e dove è cambiata l'immagine (griglia 40×30 in scala di grigi, con la luminosità generale compensata).
   Le foto restano solo nel browser (IndexedDB). Alla domanda "cosa è successo?" il modello riceve le foto più
   significative (la prima, l'ultima, quelle prima e dopo i cambiamenti più grandi) con l'ora dello scatto e la
   cronologia delle differenze, e ricostruisce cosa è successo. La fotocamera si accende solo per lo scatto;
   con l'app in secondo piano il browser non permette di scattare: la foto si recupera appena torna visibile. */
const TL_EVERY = { 1: 'ogni minuto', 2: 'ogni 2 minuti', 5: 'ogni 5 minuti', 60: 'ogni ora', 180: 'ogni 3 ore', 300: 'ogni 5 ore' };
const TL_SEND = 10;   // foto mandate al modello per l'analisi (le altre contano solo nella cronologia delle differenze)
const TL_W = 40, TL_H = 30;
const TL_ZONES = ['in alto a sinistra', 'in alto al centro', 'in alto a destra', 'a sinistra', 'al centro', 'a destra', 'in basso a sinistra', 'in basso al centro', 'in basso a destra'];
const tl = { on: false, start: 0, next: 0, every: 5, shots: [], busy: false, err: '', lock: null, video: null, movedT: 0, movedToast: 0, flash: 0 };
const tlEvery = () => Math.max(1, +S.tlEvery || 5);
const tlLabel = (m = tlEvery()) => TL_EVERY[m] || (m % 60 ? `ogni ${m} minuti` : m === 60 ? 'ogni ora' : `ogni ${m / 60} ore`);
const hhmm = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const dayHm = (t) => { const d = new Date(t), today = new Date().toDateString() === d.toDateString();
  return (today ? '' : d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ') + hhmm(t); };
const tlState = () => store.set('kairos.tl', { on: tl.on, start: tl.start, next: tl.next, every: tl.every });
// archivio delle foto nel browser: sopravvive a un ricaricamento della pagina durante un'osservazione lunga
const tlDb = {
  p: null,
  open() {
    if (!this.p) this.p = new Promise((ok, ko) => { if (!window.indexedDB) return ko(new Error('IndexedDB non disponibile'));
      const r = indexedDB.open('kairos-tl', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 't' });
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    return this.p;
  },
  async run(mode, fn) { try { const db = await this.open(); return await new Promise((ok, ko) => { const tx = db.transaction('shots', mode), st = tx.objectStore('shots'), r = fn(st);
    tx.oncomplete = () => ok(r?.result); tx.onerror = () => ko(tx.error); }); } catch (err) { warn('osserva', 'archivio non disponibile', err.message); return null; } },
  put(x) { return this.run('readwrite', st => st.put(x)); },
  del(t) { return this.run('readwrite', st => st.delete(t)); },
  all() { return this.run('readonly', st => st.getAll()); },
  clear() { return this.run('readwrite', st => st.clear()); }
};
// firma dell'immagine: 40×30 in scala di grigi
function tlSig(src) {
  const c = document.createElement('canvas'); c.width = TL_W; c.height = TL_H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, TL_W, TL_H);
  const d = g.getImageData(0, 0, TL_W, TL_H).data, out = new Uint8Array(TL_W * TL_H);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114);
  return out;
}
// differenza tra due firme: quota di celle cambiate, cambio di luce generale, quota cambiata in ogni zona (3×3)
function tlDiff(a, b) {
  const n = a.length; let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  const light = (sb - sa) / n, z = new Array(9).fill(0), zn = new Array(9).fill(0); let ch = 0;
  for (let i = 0; i < n; i++) {
    const x = i % TL_W, y = (i / TL_W) | 0, k = Math.min(2, (y * 3 / TL_H) | 0) * 3 + Math.min(2, (x * 3 / TL_W) | 0);
    zn[k]++;
    if (Math.abs(b[i] - a[i] - light) > 28) { ch++; z[k]++; }
  }
  return { diff: ch / n, light, zones: z.map((c, k) => c / zn[k]) };
}
function tlWhere(sh) {
  if (!sh.zones) return '';
  if (sh.diff > .55 && sh.zones.every(v => v > .25)) return 'quasi tutta l\'immagine';
  return sh.zones.map((v, k) => [v, k]).filter(([v]) => v > .12).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, k]) => TL_ZONES[k]).join(', ');
}
function tlDescribe(sh) {
  const bits = [];
  if (sh.diff != null) bits.push(sh.diff < .015 ? 'nessun cambiamento visibile' : `cambia il ${Math.round(sh.diff * 100)}% dell'immagine` + (tlWhere(sh) ? ' (' + tlWhere(sh) + ')' : ''));
  if (sh.light > 18) bits.push('più luminosa'); else if (sh.light < -18) bits.push('più buia');
  if (sh.moved) bits.push('il telefono è stato mosso prima di questa foto');
  if (sh.gap) bits.push('foto in ritardo: l\'app era in secondo piano');
  return bits.join(', ');
}
// scatto silenzioso: fotocamera accesa solo per qualche secondo, nessuna schermata sopra il volto
async function tlGrab() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('questo browser non permette di usare la fotocamera');
  const facing = S.tlCam === 'user' ? 'user' : 'environment';
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
  let v = tl.video;
  if (!v) { v = tl.video = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.autoplay = true; v.className = 'tl-video'; document.body.appendChild(v); }
  try {
    v.srcObject = stream; await v.play().catch(() => {});
    for (let k = 0; k < 60 && !v.videoWidth; k++) await new Promise(r => setTimeout(r, 50));
    if (!v.videoWidth) throw new Error('la fotocamera non manda immagini');
    await new Promise(r => setTimeout(r, 1500));   // esposizione e messa a fuoco
    const sc = Math.min(1, 768 / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
    cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
    return { url: cv.toDataURL('image/jpeg', .72), sig: tlSig(cv) };
  } finally { stream.getTracks().forEach(t => t.stop()); v.srcObject = null; }
}
// troppe foto: tolgo quella (né la prima né l'ultima) che aggiunge meno informazione e ricalcolo la differenza della successiva
function tlTrim() {
  const max = Math.max(12, +S.tlMax || 48);
  while (tl.shots.length > max) {
    let best = 1;
    for (let i = 1; i < tl.shots.length - 1; i++) if ((tl.shots[i].diff || 0) + (tl.shots[i + 1].diff || 0) < (tl.shots[best].diff || 0) + (tl.shots[best + 1].diff || 0)) best = i;
    const [gone] = tl.shots.splice(best, 1), nx = tl.shots[best];
    if (nx && tl.shots[best - 1]) { Object.assign(nx, tlDiff(tl.shots[best - 1].sig, nx.sig)); nx.moved = nx.moved || gone.moved; nx.gap = nx.gap || gone.gap; tlDb.put(nx); }
    tlDb.del(gone.t);
  }
}
async function tlShot() {
  if (tl.busy) return;
  tl.busy = true;
  const every = tlEvery() * 60000, now = Date.now();
  try {
    const g = await tlGrab();
    if (!tl.on) return;
    const prev = tl.shots[tl.shots.length - 1], t = Date.now();
    const sh = { t, url: g.url, sig: g.sig, diff: null, light: 0, zones: null, moved: !!(prev && tl.movedT > prev.t), gap: !!(prev && t - prev.t > every * 1.5) };
    if (prev) Object.assign(sh, tlDiff(prev.sig, g.sig));
    tl.shots.push(sh); tlTrim(); tlDb.put(sh);
    tl.err = '';
    dbg('osserva', 'foto ' + tl.shots.length, { diff: sh.diff == null ? '-' : Math.round(sh.diff * 100) + '%', dove: tlWhere(sh), luce: Math.round(sh.light) });
    tl.flash = performance.now();
    // un'occhiata incuriosita quando qualcosa è cambiato parecchio (se non sta facendo altro)
    if (sh.diff > .08 && !busy && !talking && !listening && !sleeping && !offMode) setMood('curioso', { temp: 1500, i: .6 });
  } catch (err) {
    tl.err = err.message || String(err);
    warn('osserva', 'foto non riuscita', tl.err);
    if (/NotAllowed|Security|permission/i.test((err.name || '') + tl.err)) { tlStop(); tl.err = 'serve il permesso della fotocamera'; toast('📷 Osservazione fermata: serve il permesso della fotocamera.'); }
  } finally {
    tl.busy = false;
    // il prossimo scatto resta agganciato al ritmo scelto (se è saltato, riparte da adesso)
    if (tl.on) { tl.next += every; if (tl.next < Date.now()) tl.next = now + every; tlState(); }
    tlRender();
  }
}
async function tlWake() {
  if (!tl.on || document.hidden || tl.lock) return;
  try { tl.lock = await navigator.wakeLock?.request('screen'); tl.lock?.addEventListener('release', () => { tl.lock = null; }); } catch {}
}
function tlStart(min) {
  if (min) { S.tlEvery = min; save(); if (f?.tlEvery) f.tlEvery.value = String(min); }
  tl.on = true; tl.every = tlEvery(); tl.start = Date.now(); tl.next = Date.now() + 2500; tl.err = ''; tl.movedT = 0;
  tl.shots = []; tlDb.clear();
  tlState(); tlWake(); tlRender();
  dbg('osserva', 'avviata', tlLabel());
}
function tlStop() {
  if (!tl.on) return;
  tl.on = false; tlState();
  try { tl.lock?.release(); } catch {} tl.lock = null;
  tlRender(); dbg('osserva', 'fermata', { foto: tl.shots.length });
}
function tlClear() { tl.shots = []; tlDb.clear(); tlRender(); }
// il telefono si è mosso durante l'osservazione: le foto non sono più confrontabili
function tlMoved() {
  if (!tl.on) return;
  tl.movedT = Date.now();
  if (Date.now() - tl.movedToast > 30000) { tl.movedToast = Date.now(); toast('📷 Sto osservando: tieni il telefono fermo, se no le foto non si possono confrontare.'); }
}
// riprende un'osservazione in corso dopo un ricaricamento della pagina
(async () => {
  const st = store.get('kairos.tl', null);
  const all = await tlDb.all();
  if (all?.length) tl.shots = all.sort((a, b) => a.t - b.t).map(x => ({ ...x, sig: x.sig instanceof Uint8Array ? x.sig : new Uint8Array(x.sig || []) }));
  if (st?.on) { tl.on = true; tl.start = st.start || Date.now(); tl.every = st.every || tlEvery(); tl.next = Math.max(Date.now() + 3000, st.next || 0); tlWake(); dbg('osserva', 'ripresa dopo il ricaricamento', { foto: tl.shots.length }); }
  tlRender();
})();
setInterval(() => {
  if (!tl.on) return;
  tlBadge();
  if (tl.busy || Date.now() < tl.next || document.hidden) return;
  // fotocamera già in uso (foto su richiesta, torcia, riconoscimento musica): riprovo tra poco
  if (!camView.hidden || torch.stream) { tl.next = Date.now() + 10000; return; }
  tlShot();
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tlWake(); tlBadge(); } });
const fmtLeft = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0, x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
function tlBadge() {
  const b = $('tlBadge'); if (!b) return;
  b.hidden = !tl.on;
  if (!tl.on) return;
  b.querySelector('span').textContent = `${tl.shots.length} foto · ` + (tl.busy ? 'scatto…' : 'prossima ' + fmtLeft(tl.next - Date.now()));
  b.classList.toggle('snap', performance.now() - tl.flash < 1200);
}
function tlRender() {
  tlBadge();
  const btn = $('btnTlStart'); if (!btn) return;
  btn.textContent = tl.on ? '■ Ferma l\'osservazione' : '● Avvia l\'osservazione';
  $('btnTlAsk').disabled = tl.shots.length < 2; $('btnTlClear').disabled = !tl.shots.length || tl.on;
  const out = $('tlOut');
  const first = tl.shots[0], last = tl.shots[tl.shots.length - 1];
  out.className = 'hint' + (tl.err ? ' bad' : tl.on ? ' ok' : '');
  out.textContent = (tl.on ? `In corso: una foto ${tlLabel(tl.every)}, ${tl.shots.length} finora.` : tl.shots.length ? `Ferma. ${tl.shots.length} foto salvate.` : 'Nessuna osservazione.')
    + (first ? ` Dalle ${dayHm(first.t)}` + (last !== first ? ` alle ${dayHm(last.t)}.` : '.') : '') + (tl.err ? ' Ultimo errore: ' + tl.err + '.' : '');
  const strip = $('tlStrip');
  strip.innerHTML = tl.shots.slice(-12).map(sh => `<figure data-t="${sh.t}"><img src="${sh.url}" alt=""><figcaption>${hhmm(sh.t)}${sh.diff > .015 ? ' · ' + Math.round(sh.diff * 100) + '%' : ''}</figcaption></figure>`).join('');
}
$('tlStrip')?.addEventListener('click', (e) => {
  const fg = e.target.closest('[data-t]'); if (!fg) return;
  const sh = tl.shots.find(x => String(x.t) === fg.dataset.t); if (!sh) return;
  closeDrawers(); showImage({ url: sh.url, q: 'Foto delle ' + hhmm(sh.t), credit: 'Osservazione · ' + dayHm(sh.t) + (tlDescribe(sh) ? ' · ' + tlDescribe(sh) : '') });
});
$('btnTlStart')?.addEventListener('click', () => { if (tl.on) { tlStop(); toast('Osservazione fermata.'); } else { tlStart(); toast(`📷 Osservo: una foto ${tlLabel()}. Lascia il telefono fermo.`); } });
$('btnTlClear')?.addEventListener('click', () => { tlClear(); toast('Foto dell\'osservazione cancellate.'); });
$('btnTlAsk')?.addEventListener('click', () => { closeDrawers(); send('Cosa è successo durante l\'osservazione?'); });
$('tlBadge')?.addEventListener('pointerdown', (e) => e.stopPropagation());
$('tlBadge')?.addEventListener('pointerup', (e) => { e.stopPropagation(); openDrawer('settings', 'vista'); setTimeout(() => $('tlSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); });

// comandi a voce: avvia, ferma, cancella
const TL_NUM = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, dieci: 10, quindici: 15, venti: 20, trenta: 30, mezz: 30, mezza: 30 };
function tlParseEvery(t) {
  const m = /\bogni\s+(?:(\d+|un[oa]?|due|tre|quattro|cinque|sei|dieci|quindici|venti|trenta|mezz'|mezza)\s*)?(minut\w*|or[ae]\b|oretta)/.exec(t);
  if (!m) return 0;
  const n = m[1] ? (+m[1] || TL_NUM[m[1].replace(/'$/, '')] || 1) : 1;
  const min = /^or/.test(m[2]) ? (m[1] && /^mezz/.test(m[1]) ? 30 : n * 60) : n;
  // gli intervalli disponibili: il più vicino a quello chiesto
  return Object.keys(TL_EVERY).map(Number).reduce((a, b) => Math.abs(Math.log(b / min)) < Math.abs(Math.log(a / min)) ? b : a);
}
const TL_OBJ = String.raw`(?:l'|la |il |lo |una |un )?(?:osservazion\w*|sorveglianz\w*|time[\s-]?lapse|timelapse|monitoraggio|foto a intervalli|scatti a intervalli)`;
const TL_START_RX = new RegExp(String.raw`\b(?:(?:inizia|comincia|avvia|attiva|fai partire|accendi|parti con|metti in)\s+(?:a\s+)?${TL_OBJ}|(?:inizia|comincia)\s+a\s+(?:osservare|sorvegliare|monitorare|fotografare)|(?:osserva|sorveglia|monitora|tieni d'occhio|controlla)\s+(?:la stanza|la casa|il posto|questo posto|qui|qua|l'ambiente|cosa succede|quello che succede|cosa accade)|(?:fai|scatta|fammi|scattami)\s+(?:una\s+)?(?:foto|fotografia)\s+ogni\b|(?:osserva|sorveglia|fotografa)\s+ogni\b)`, 'i');
const TL_STOP_RX = new RegExp(String.raw`\b(?:(?:ferma|fermare|smetti|smettila|basta|interrompi|stop|termina|spegni|disattiva|finisci|chiudi)\s+(?:di\s+|con\s+)?(?:${TL_OBJ}|osservare|sorvegliare|monitorare|fare (?:le )?foto|scattare|fotografare))`, 'i');
const TL_CLEAR_RX = /\b(?:cancell\w*|elimin\w*|butta\w*|svuot\w*)\s+(?:tutte\s+)?(?:le\s+)?foto\s+(?:dell'osservazione|della sorveglianza|del time[\s-]?lapse|scattate|a intervalli|fatte)/i;
function detectTlCmd(text) {
  const t = cmdText(text);
  if (TL_CLEAR_RX.test(t)) return { op: 'clear' };
  if (TL_STOP_RX.test(t)) return { op: 'stop' };
  if (TL_START_RX.test(t)) return { op: 'start', every: tlParseEvery(t) };
  if (tl.on && /\b(?:adesso|ora|invece|cambia|passa a)\b.*\bogni\b/.test(t) && tlParseEvery(t)) return { op: 'start', every: tlParseEvery(t), change: true };
  return null;
}
function tlCommand(c, said) {
  youSaid.textContent = '“' + said + '”'; input.value = ''; activity(); stopSpeech();
  let emo = 'felice', line;
  if (c.op === 'start') {
    if (c.change && tl.on) { S.tlEvery = c.every; save(); if (f?.tlEvery) f.tlEvery.value = String(c.every); tl.every = c.every; tl.next = Math.min(tl.next, Date.now() + c.every * 60000); tlState(); tlRender(); line = `Va bene, da adesso una foto ${tlLabel(c.every)}.`; }
    else {
      const old = tl.shots.length; tlStart(c.every || 0);
      emo = 'concentrato';
      line = `Ok, comincio a osservare: una foto ${tlLabel()}. Lascia il telefono fermo in questo punto e tienimi in primo piano.` + (old ? ' Ho tolto le foto della volta scorsa.' : '') + ' Quando vuoi, chiedimi cosa è successo.';
    }
  } else if (c.op === 'stop') {
    if (!tl.on) { emo = 'perplesso'; line = tl.shots.length ? `Non stavo osservando. Ho ancora ${tl.shots.length} foto: chiedimi cosa è successo.` : 'Non stavo osservando niente.'; }
    else { tlStop(); line = `Fatto, ho smesso di osservare. Ho ${tl.shots.length} foto` + (tl.shots[0] ? ` dalle ${hhmm(tl.shots[0].t)}` : '') + ': chiedimi cosa è successo.'; }
  } else { tlClear(); emo = 'sereno'; line = 'Fatto, ho cancellato tutte le foto dell\'osservazione.'; }
  dbg('osserva', 'comando a voce', c);
  showBubble(line, { typing: !S.tts });
  if (S.tts) speakSegments([{ emo, i: .7, text: line }], { raw: true }).catch?.(() => {});
  else setMood(emo, { temp: 2000 });
  relisten();
}
// "cosa è successo?" quando c'è una serie di foto (o se la domanda parla esplicitamente dell'osservazione)
const TL_ASK_RX = /\b(?:(?:cosa|che cosa|che|cos')\s*(?:è|e'|e|é)?\s*(?:success\w*|accadut\w*|cambiat\w*|capitat\w*)|(?:cosa|che cosa)\s+(?:hai|avete)\s+(?:visto|osservato|notato|fotografato|registrato)|chi\s+(?:è|e')\s+(?:passat\w*|entrat\w*|venut\w*|stat\w*)|(?:analizza|confronta|studia|guarda|riassumi|racconta\w*)\s+(?:le\s+|l'|la\s+)?(?:foto|osservazion\w*|time[\s-]?lapse|sorveglianz\w*|differenze))/i;
const TL_HERE_RX = /\b(?:qui|qua|mentre|nel frattempo|in mia assenza|quando non c'ero|ero via|sono stat[oa] via|ero fuori|foto|osserv\w*|sorvegli\w*|time[\s-]?lapse|stanza|casa|periodo|ultim[ei] or[ae]|stanotte|oggi pomeriggio|stamattina|fotocamera|hai visto|hai notato|hai osservato)\b/i;
function detectTlAsk(text) {
  // ("è entrato qualcuno?" a parte: \b non funziona davanti alle lettere accentate)
  const t = cmdText(text), m = TL_ASK_RX.exec(t) || /(?:^|\s)(?:è|e')\s+(?:passat|entrat|venut|arrivat|uscit)\w*\s+qualcuno/.exec(t);
  if (!m) return false;
  const explicit = /\b(?:foto|osserv\w*|sorvegli\w*|time[\s-]?lapse)\b/.test(t);
  if (!tl.shots.length && !tl.on) return explicit;
  // "cosa è successo a Roma?" non riguarda le foto: serve un riferimento a qui/ora, oppure la domanda nuda
  const rest = t.slice(m.index + m[0].length).replace(/[?!.,]/g, ' ').trim().split(/\s+/).filter(w => w && !/^(?:qui|qua|poi|allora|intanto|ora|adesso|oggi|nel|frattempo|in|questo|periodo|di|nuovo|alla fine|insomma)$/.test(w));
  return explicit || TL_HERE_RX.test(t) || !rest.length;
}
function tlPick() {
  const S_ = tl.shots, n = S_.length;
  if (n <= TL_SEND) return S_.slice();
  const take = new Set([0, n - 1]);
  // le coppie prima/dopo dei cambiamenti più grandi
  const big = S_.map((sh, i) => [sh.diff || 0, i]).filter(([d, i]) => i && d > .02).sort((a, b) => b[0] - a[0]);
  for (const [, i] of big) { if (take.size >= TL_SEND) break; take.add(i); if (take.size < TL_SEND) take.add(i - 1); }
  // il resto distribuito nel tempo
  for (let k = 1; take.size < TL_SEND && k < TL_SEND; k++) take.add(Math.round(k * (n - 1) / TL_SEND));
  return [...take].sort((a, b) => a - b).map(i => S_[i]);
}
function tlContext() {
  const n = tl.shots.length;
  if (n < 2) return { note: tl.on
    ? `\n(OSSERVAZIONE: stai osservando con una foto ${tlLabel(tl.every)}, ma finora hai solo ${n} foto: non c'è ancora niente da confrontare. Dillo all'utente e digli quando arriva la prossima, alle ${hhmm(tl.next)}.)`
    : '\n(OSSERVAZIONE: non hai nessuna serie di foto da confrontare. Spiega all\'utente che può dirti "osserva ogni 5 minuti" (oppure ogni minuto, 2 minuti, ogni ora, 3 o 5 ore) lasciando il telefono fermo, e poi chiederti cosa è successo.)', images: [] };
  const pick = tlPick(), idx = new Map(tl.shots.map((sh, i) => [sh, i + 1]));
  const first = tl.shots[0], last = tl.shots[n - 1];
  const lines = [];
  let quietFrom = null;
  for (let i = 1; i < n; i++) {
    const sh = tl.shots[i], d = tlDescribe(sh), calm = (sh.diff || 0) < .015 && !sh.moved && !sh.gap && Math.abs(sh.light) <= 18;
    if (calm) { if (!quietFrom) quietFrom = tl.shots[i - 1]; continue; }
    if (quietFrom) { lines.push(`- dalle ${hhmm(quietFrom.t)} alle ${hhmm(tl.shots[i - 1].t)}: nessun cambiamento`); quietFrom = null; }
    lines.push(`- ${hhmm(sh.t)} (foto ${i + 1}${pick.includes(sh) ? ', allegata' : ''}): ${d}`);
  }
  if (quietFrom) lines.push(`- dalle ${hhmm(quietFrom.t)} alle ${hhmm(last.t)}: nessun cambiamento`);
  const images = pick.map(sh => ({ mime: 'image/jpeg', b64: sh.url.split(',')[1], url: sh.url, label: `Foto ${idx.get(sh)} di ${n}, scattata alle ${dayHm(sh.t)}:` }));
  const note = `\n(OSSERVAZIONE: con il telefono fermo nello stesso punto hai scattato una foto ${tlLabel(tl.every)} con la fotocamera ${S.tlCam === 'user' ? 'frontale' : 'posteriore'}, ` +
    `dalle ${dayHm(first.t)} alle ${dayHm(last.t)}: ${n} foto in tutto${tl.on ? ', e stai ancora osservando' : ''}. ` +
    `Qui allegate ci sono ${images.length} foto in ordine di tempo, ognuna preceduta dall'ora dello scatto` + (images.length < n ? ' (la prima, l\'ultima e quelle subito prima e subito dopo i cambiamenti più grandi)' : '') + '. ' +
    `Misura automatica delle differenze tra ogni foto e la precedente:\n${lines.slice(-40).join('\n')}\n` +
    `Confronta le foto una dopo l'altra: cosa compare, cosa sparisce, cosa si sposta o cambia (persone, animali, oggetti, porte, finestre, luci accese o spente, luce del giorno, tempo atmosferico). ` +
    `Poi ricostruisci cosa è successo in quel periodo con un piccolo racconto in ordine di tempo, citando gli orari. Distingui quello che vedi da quello che deduci, non inventare dettagli che nelle foto non ci sono, ` +
    `e se il telefono è stato mosso o la luce è cambiata dillo. Per questa risposta puoi parlare più a lungo del solito, sempre in tono parlato e nel tuo carattere.)`;
  return { note, images };
}

/* ---------- riconoscimento della musica (AudD) ----------
   "che canzone è?", "cosa sto ascoltando?", "chi canta?": Kairos ascolta qualche secondo con il microfono
   (senza filtri per la voce, che rovinerebbero la musica), manda l'audio ad AudD e commenta il risultato nel suo carattere. */
const MUSIC_RX = new RegExp([
  String.raw`\b(?:che|quale)\s+(?:canzone|brano|pezzo|song)\s+(?:è|e'|sta|stai|stanno|suona|c'è|passa)`,
  String.raw`\bche\s+musica\s+(?:è|e'|sta suonando|suona|c'è|senti|stai sentendo|passa|stanno)`,
  String.raw`\b(?:qual è|qual'è|come si chiama|com'è che si chiama)\s+(?:quest[ao]\s+|la\s+|il\s+)?(?:canzone|musica|brano|pezzo)\b`,
  String.raw`\bche\s+(?:cantante|band|gruppo|artista)\s+(?:è|e'|canta|suona)`,
  String.raw`\b(?:cosa|che cosa|che)\s+(?:sto|stiamo|stai)\s+(?:ascoltando|sentendo)\b`,
  String.raw`\bcosa\s+(?:sta suonando|suona|stanno suonando|passa alla radio)\b`,
  String.raw`\b(?:riconosc\w*|identific\w*|indovin\w*)\s+(?:quest[ao]\s+|la\s+|il\s+)?(?:canzone|musica|brano|pezzo)\b`,
  String.raw`\bchi\s+(?:canta|suona|è il cantante|è la cantante)\b`,
  String.raw`\bdi chi è\s+(?:quest[ao]|la|il)\s+(?:canzone|musica|brano|pezzo)\b`,
  String.raw`\bshazam`
].join('|'), 'i');
/* ---------- meteo dalla posizione del telefono ----------
   "che tempo fa?", "nevica?", "devo prendere l'ombrello?": posizione dal GPS del telefono (chiesta solo la prima volta),
   città da BigDataCloud e meteo attuale + oggi + domani da Open-Meteo (nessuna chiave). Il modello riceve i dati veri,
   neve compresa, invece di indovinare o cercare un meteo generico. */
/* ---------- conosce se stesso e il dispositivo su cui gira ----------
   "che cellulare ho?", "quanta batteria ho?", "che connessione ho?", "su cosa giri?", "che modello usi?":
   Kairos legge davvero le informazioni disponibili (modello del telefono e versione del sistema dai client
   hints del browser, batteria, rete, memoria, processore, scheda grafica, schermo, archiviazione, permessi,
   microfoni e fotocamere) e le passa al modello insieme alla domanda, come per il meteo.
   Il modello può anche chiederle da solo con il tag [sistema]. Una pagina web non può eseguire comandi del
   sistema operativo: quello che il browser non dice viene dichiarato come non disponibile, mai inventato. */
const SYS_RX = /\b(?:(?:che|quale|qual è il|qual è la|com'è il|com'è la|dimmi (?:il|la|che))\s+(?:cellulare|telefono|telefonino|smartphone|iphone|android|computer|pc|portatile|tablet|ipad|dispositivo|device|modello di (?:telefono|cellulare)|marca|sistema operativo|versione di (?:android|ios|windows|macos)|browser|processore|cpu|scheda (?:video|grafica)|gpu|schermo|risoluzione)|batteria|quanto (?:sono|sei) carico|in carica|(?:che|com'è la|quanto è veloce la) (?:connessione|rete|linea)|sono (?:connesso|online|offline|in wi-?fi)|wi-?fi|(?:quanta|che) (?:memoria|ram|spazio)|quanti (?:core|giga)|su (?:cosa|che cosa|quale dispositivo|che dispositivo) (?:giri|funzioni|stai)|dove (?:giri|sei installato)|(?:chi|cosa|che cosa) sei|come sei fatto|come funzioni|che versione (?:sei|hai)|(?:che|quale) (?:modello|cervello|intelligenza|ia|ai|llm|voce|personalità) (?:usi|hai|sei)|conosci te stess|parlami di te|i tuoi (?:sensori|permessi)|(?:che|quali) (?:sensori|permessi|microfoni|fotocamere|telecamere)|(?:che|quali) (?:app|funzioni) (?:hai|sai)|cosa sai fare|quanti token|quanto (?:hai|ho) (?:speso|consumato)|sei installat)/i;
const detectSystem = (text) => SYS_RX.test(cmdText(text));
const SYS_TAG = /^\[\s*(?:sistema|system|dispositivo|device|info(?:rmazioni)?(?:\s+(?:sistema|dispositivo))?)\s*\]$/i;
// iPhone: Safari non dice il modello, ma lo schermo lo restringe a pochi candidati
const IPHONES = { '375x667@2': 'iPhone SE (2ª o 3ª gen.) oppure 6/6s/7/8', '414x736@3': 'iPhone 6 Plus/7 Plus/8 Plus', '375x812@3': 'iPhone X/XS/11 Pro oppure 12 mini/13 mini',
  '414x896@2': 'iPhone XR o 11', '414x896@3': 'iPhone XS Max o 11 Pro Max', '390x844@3': 'iPhone 12/12 Pro/13/13 Pro/14 o 16e', '428x926@3': 'iPhone 12 Pro Max/13 Pro Max o 14 Plus',
  '393x852@3': 'iPhone 14 Pro/15/15 Pro o 16', '430x932@3': 'iPhone 14 Pro Max/15 Plus/15 Pro Max o 16 Plus', '402x874@3': 'iPhone 16 Pro, 17 o 17 Pro', '440x956@3': 'iPhone 16 Pro Max o 17 Pro Max', '420x912@3': 'iPhone Air' };
function uaBrowser(ua) {
  for (const [re, n] of [[/EdgA?\/([\d.]+)/, 'Microsoft Edge'], [/OPR\/([\d.]+)/, 'Opera'], [/SamsungBrowser\/([\d.]+)/, 'Samsung Internet'], [/CriOS\/([\d.]+)/, 'Chrome per iOS'],
    [/FxiOS\/([\d.]+)/, 'Firefox per iOS'], [/Firefox\/([\d.]+)/, 'Firefox'], [/Chrome\/([\d.]+)/, 'Chrome'], [/Version\/([\d.]+).*Safari/, 'Safari']]) {
    const m = re.exec(ua); if (m) return `${n} ${m[1].split('.')[0]}`;
  }
  return 'browser sconosciuto';
}
const fmtBytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB';
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
async function sysInfo() {
  const L = [], nav = navigator, ua = nav.userAgent, safe = async (f) => { try { return await f(); } catch { return null; } };
  // dispositivo e sistema operativo
  const ch = await safe(() => withTimeout(nav.userAgentData?.getHighEntropyValues?.(['model', 'platform', 'platformVersion', 'architecture', 'bitness', 'formFactors']), 1500));
  const mobile = nav.userAgentData?.mobile ?? /Mobi|Android|iPhone/i.test(ua);
  let os = '', dev = '';
  if (/Android/i.test(ua)) {
    os = 'Android ' + (ch?.platformVersion ? ch.platformVersion.split('.')[0] : (/Android ([\d.]+)/.exec(ua)?.[1] || ''));
    dev = ch?.model ? `codice modello "${ch.model}" (traducilo nel nome commerciale, es. SM-S918B = Samsung Galaxy S23 Ultra)` : 'modello non comunicato dal browser';
  } else if (IOS) {
    const v = /OS (\d+)[_.](\d+)/.exec(ua);
    os = (/iPad/.test(ua) || (nav.maxTouchPoints > 1 && /Mac/.test(ua)) ? 'iPadOS ' : 'iOS ') + (v ? `${v[1]}.${v[2]} (Safari può riportare una versione più vecchia di quella vera)` : '');
    const key = `${Math.min(screen.width, screen.height)}x${Math.max(screen.width, screen.height)}@${Math.round(devicePixelRatio)}`;
    dev = IPHONES[key] ? `probabilmente ${IPHONES[key]} (Apple non comunica il modello esatto: dedotto dallo schermo)` : (/iPad/.test(ua) || nav.maxTouchPoints > 1 && /Mac/.test(ua) ? 'un iPad' : 'un iPhone') + ' (modello esatto non comunicato da Apple)';
  } else if (/Windows/i.test(ua)) {
    const maj = ch?.platformVersion ? +ch.platformVersion.split('.')[0] : 0;
    os = maj >= 13 ? 'Windows 11' : maj > 0 ? 'Windows 10' : 'Windows'; dev = 'computer Windows';
  } else if (/Mac/i.test(ua)) {
    os = 'macOS' + (ch?.platformVersion ? ' ' + ch.platformVersion.split('.').slice(0, 2).join('.') : ''); dev = 'Mac';
  } else if (/CrOS/.test(ua)) { os = 'ChromeOS'; dev = 'Chromebook'; }
  else if (/Linux/i.test(ua)) { os = 'Linux'; dev = 'computer Linux'; }
  L.push(`Dispositivo: ${dev || 'sconosciuto'}${mobile ? ' (dispositivo mobile)' : ''}${nav.maxTouchPoints > 0 ? ', schermo touch' : ''}.`);
  L.push(`Sistema operativo: ${os || nav.platform || 'sconosciuto'}${ch?.architecture ? `, architettura ${ch.architecture}${ch.bitness ? ' a ' + ch.bitness + ' bit' : ''}` : ''}.`);
  L.push(`Browser: ${uaBrowser(ua)}; Kairos ${matchMedia('(display-mode: standalone)').matches || nav.standalone ? 'è installato come app (PWA)' : 'è aperto in una scheda del browser'}.`);
  // hardware
  const hw = [];
  if (nav.hardwareConcurrency) hw.push(`${nav.hardwareConcurrency} core del processore`);
  if (nav.deviceMemory) hw.push(`circa ${nav.deviceMemory} GB di RAM (valore arrotondato dal browser, che non indica quantità più alte)`);
  const gpu = await safe(() => { const gl = document.createElement('canvas').getContext('webgl'); const e = gl?.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; });
  if (gpu) hw.push(`grafica: ${String(gpu).replace(/^ANGLE \((.+)\)$/, '$1').slice(0, 90)}`);
  if (hw.length) L.push('Hardware: ' + hw.join('; ') + '.');
  L.push(`Schermo: ${screen.width}×${screen.height} punti, densità ${+devicePixelRatio.toFixed(2)}× (${Math.round(screen.width * devicePixelRatio)}×${Math.round(screen.height * devicePixelRatio)} pixel reali), ${screen.orientation?.type?.startsWith('landscape') || innerWidth > innerHeight ? 'orizzontale' : 'verticale'}; finestra ${innerWidth}×${innerHeight}.`);
  // batteria
  const bat = await safe(() => withTimeout(nav.getBattery?.(), 1500));
  if (bat) {
    const mins = (s) => isFinite(s) && s > 0 ? `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min` : '';
    L.push(`Batteria: ${Math.round(bat.level * 100)}%, ${bat.charging ? 'in carica' + (mins(bat.chargingTime) ? `, piena tra circa ${mins(bat.chargingTime)}` : '') : 'non in carica' + (mins(bat.dischargingTime) ? `, autonomia stimata ${mins(bat.dischargingTime)}` : '')}.`);
  } else L.push('Batteria: questo browser non permette di leggerla (Safari e Firefox la nascondono).');
  // rete
  const cn = nav.connection;
  L.push(`Rete: ${nav.onLine ? 'online' : 'offline'}` + (cn ? `${cn.type && cn.type !== 'unknown' ? ', tipo ' + ({ wifi: 'Wi-Fi', cellular: 'rete mobile', ethernet: 'cavo', bluetooth: 'Bluetooth' }[cn.type] || cn.type) : ''}${cn.effectiveType ? ', qualità ' + cn.effectiveType : ''}${cn.downlink ? `, circa ${cn.downlink} Mbit/s` : ''}${cn.rtt ? `, latenza ${cn.rtt} ms` : ''}${cn.saveData ? ', risparmio dati attivo' : ''}` : ' (il browser non dice il tipo di connessione)') + '.');
  // archiviazione
  const st = await safe(() => withTimeout(nav.storage?.estimate?.(), 1500));
  if (st?.quota) L.push(`Spazio per Kairos nel browser: usati ${fmtBytes(st.usage || 0)} su ${fmtBytes(st.quota)} disponibili (non è lo spazio totale del disco).`);
  // permessi e periferiche
  const perms = [];
  for (const [n, it] of [['microphone', 'microfono'], ['camera', 'fotocamera'], ['geolocation', 'posizione'], ['notifications', 'notifiche']]) {
    const r = await safe(() => withTimeout(nav.permissions?.query({ name: n }), 800));
    if (r) perms.push(`${it} ${{ granted: 'concesso', denied: 'negato', prompt: 'da chiedere' }[r.state] || r.state}`);
  }
  if (perms.length) L.push('Permessi: ' + perms.join(', ') + '.');
  const devs = await safe(() => withTimeout(nav.mediaDevices?.enumerateDevices?.(), 1500));
  if (devs) {
    const ls = (k) => devs.filter(d => d.kind === k), names = (a) => a.map(d => d.label).filter(Boolean).slice(0, 4).join(', ');
    const mics = ls('audioinput'), cams = ls('videoinput'), outs = ls('audiooutput');
    L.push(`Periferiche: ${mics.length} microfoni${names(mics) ? ' (' + names(mics) + ')' : ''}, ${cams.length} fotocamere${names(cams) ? ' (' + names(cams) + ')' : ''}${outs.length ? `, ${outs.length} uscite audio` + (names(outs) ? ' (' + names(outs) + ')' : '') : ''}.`);
  }
  L.push(`Sensori di movimento: ${sens.acc ? 'accelerometro attivo' : 'accelerometro non attivo'}${sens.gyro ? ', giroscopio attivo' : ''}. Riconoscimento vocale ${SR ? 'disponibile' : 'non disponibile'}; ${voices.length} voci del dispositivo.`);
  L.push(`Lingua del dispositivo: ${(nav.languages || [nav.language]).slice(0, 3).join(', ')}; fuso orario ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`);
  // consumi di oggi
  const tk = usage.today[S.preset];
  if (tk) L.push(`Consumi di oggi del modello: ${Object.entries(tk).filter(([k]) => typeof tk[k] === 'number').map(([k, v]) => `${k} ${v}`).slice(0, 6).join(', ')}.`);
  return L.join('\n');
}
// chi è Kairos: versione, cervello, voce, carattere e cosa sa fare (sta nel prompt di sistema, sempre)
function selfCard() {
  const P = persona(), eng = S.tts ? (CLOUD[S.engine] ? CLOUD[S.engine].name + (cloudEngine() ? '' : ' (ora non disponibile: uso la voce del dispositivo)') : 'voce del dispositivo') : 'voce spenta (solo testo)';
  const feats = ['emozioni sul volto', 'azioni del corpo virtuale', 'immagini cercate online', 'fotocamera su richiesta', 'riconoscimento della musica (AudD)', 'meteo dalla posizione',
    'aprire app e mettere musica', 'timer, sveglie e promemoria', 'appuntamenti su Google Calendar', 'chiamate, messaggi e navigazione', 'torcia', spLinked() ? 'controllo di Spotify' : '', 'posizione GPS, percorsi' + (ttOn() ? ' e traffico in tempo reale' : ''), contacts.length ? `rubrica (${contacts.length} contatti)` : '', 'leggere le informazioni del dispositivo', S.webSearch && /anthropic|gemini/.test(S.kind) ? 'ricerca web' : '', S.motion ? 'sensori di movimento' : '', 'osservazione a intervalli con la fotocamera (con il telefono fermo scatti una foto ogni 1, 2 o 5 minuti, ogni ora, ogni 3 o 5 ore e poi ricostruisci cosa è successo confrontando le differenze tra le foto; si avvia dicendo «osserva ogni 5 minuti», si ferma con «ferma l\'osservazione» e poi si chiede «cosa è successo?»)' + (tl.on ? ` (ora stai osservando: una foto ${tlLabel(tl.every)}, ${tl.shots.length} finora)` : ''), S.nudge ? 'richiamare l\'attenzione quando nessuno ti usa (dici che ti senti solo o racconti una barzelletta)' : '',
    S.bargeIn ? 'interruzione vocale (barge-in)' : '', S.hands ? 'conversazione a mani libere' : ''].filter(Boolean);
  return `CHI SEI: sei Kairos (versione ${APP_VERSION} del ${APP_DATE}), un'app web (PWA) che gira nel browser di chi ti usa; il tuo volto è disegnato sullo schermo. ` +
    `Il tuo cervello è il modello ${S.model || 'non impostato'} di ${PRESETS[S.preset]?.label || S.preset}; la tua voce: ${eng}; il tuo carattere: ${P.label}. ` +
    `Sai fare: ${feats.join(', ')}. Ultime novità: ${APP_NEWS}. ` +
    `SISTEMA: puoi conoscere il dispositivo su cui giri (modello, sistema, batteria, rete, memoria, schermo, permessi). Quando l'utente chiede del suo telefono o computer o di te, ` +
    `riceverai le informazioni lette in quel momento: usale e non inventare mai quello che non c'è. Se servono e non le hai, scrivi solo [sistema] e una frase brevissima ("Controllo subito!"): l'app te le manda. ` +
    `Non puoi eseguire comandi del sistema operativo né leggere i file: lo fai solo tramite il browser.\n`;
}

/* ---------- agente di ricerca online ----------
   Funziona con qualsiasi cervello (anche quelli senza ricerca web propria, come OpenAI o Groq):
   1. il modello, quando gli serve un'informazione aggiornata o che non sa, scrive [cerca:DOMANDA] e una frase breve;
      oppure l'utente lo chiede direttamente ("cerca online…", "ultime notizie su…")
   2. l'app cerca sul web (server delle chiavi: Brave o Tavily se hanno la chiave, altrimenti DuckDuckGo;
      senza server: Wikipedia), legge le pagine migliori e ne estrae i passaggi utili
   3. i risultati tornano al modello in un turno automatico; se non bastano può cercare ancora (fino a 3 passi),
      poi risponde citando le fonti. Nello storico resta solo un riassunto, per non consumare token. */
const AGENT_MAX = 3;
const proxyHeaders = () => S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {};
const SEARCH_TAG = /^\[\s*(?:cerca|search|ricerca|web|google)\s*[:=]\s*([^\]]+?)\s*\]$/i;
const SEARCH_RX = /(?:^|\b)(?:cerca(?:mi|re)?|ricerca|trova(?:mi)?|guarda|controlla|verifica)\s+(?:su\s+(?:internet|google|web|la rete)|online|in rete|sul web)\s+(.+)|(?:^|\b)(?:fai|fare|facci|fammi|puoi fare|potresti fare)\s+(?:una\s+)?(?:ricerca|ricerche)\s+(?:online\s+|su internet\s+|sul web\s+)?(?:su|di|per|riguardo(?: a)?|sul|sulla|sugli|sulle|sui)\s+(.+)|(?:^|\b)(?:cercami|cerca(?:re)?|informati|documentati)\s+(?:informazioni|notizie|info)?\s*(?:su|sul|sulla|sui|sugli|sulle|riguardo(?: a)?)\s+(.+)|(?:^|\b)(?:cerca(?:mi)?|trova(?:mi)?)\s+(.+?)\s+(?:su\s+(?:internet|google|web)|online|in rete|sul web)\b|(?:^|\b)(?:ultime notizie|novità|news)\s+(?:su|di|del|della|dello|sul|sulla|riguardo)\s+(.+)|(?:^|\b)(?:che notizie ci sono|cosa è successo oggi|ultime notizie|notizie di oggi)\b/i;
function detectSearch(text) {
  const t = cmdText(text), m = SEARCH_RX.exec(t);
  if (!m) return null;
  const q = (m[1] || m[2] || m[3] || m[4] || (m[5] ? 'ultime notizie ' + m[5] : '') || '').replace(/[?!.…]+$/, '').replace(/\b(?:per favore|grazie|adesso|subito)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return q || (/notizie|successo|news/.test(t) ? 'notizie di oggi Italia' : null);
}
function agentFetch(u, opt = {}) {
  // timeout vero anche sui browser senza AbortSignal.timeout (iPhone più vecchi): mai una richiesta appesa
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), opt.ms || 9000);
  return fetch(u, { ...opt, signal: ctrl.signal }).finally(() => clearTimeout(t));
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
let searchSrv = null;   // il server delle chiavi sa cercare? (serve la versione aggiornata del Worker)
async function srvSearch(q) {
  if (!proxyBase() || searchSrv === false) return null;
  try {
    const r = await agentFetch(proxyBase() + '/search?q=' + enc(q) + '&n=6', { headers: proxyHeaders() });
    if (r.status === 404) { searchSrv = false; warn('agente', 'il server delle chiavi non sa ancora cercare: aggiorna il Worker'); return null; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json(); searchSrv = true;
    return { engine: d.engine || 'web', results: (d.results || []).filter(x => x.url) };
  } catch (err) { warn('agente', 'ricerca dal server non riuscita', err.message); return null; }
}
async function srvRead(url) {
  if (!searchSrv) return null;
  try {
    const r = await agentFetch(proxyBase() + '/read?url=' + enc(url), { headers: proxyHeaders(), ms: 8000 });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
async function wikiSearch(q) {
  const lang = (S.lang || 'it').slice(0, 2);
  const d = await agentFetch(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${enc(q)}&gsrlimit=4&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=1200`).then(r => r.json());
  return { engine: 'Wikipedia', results: Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({ title: p.title, url: p.fullurl, snippet: p.extract || '', text: p.extract || '' })) };
}
// i passaggi della pagina che parlano della domanda (le pagine intere sono troppo lunghe)
function bestPassages(text, q, max = 1400) {
  const words = normName(q).split(' ').filter(w => w.length > 3);
  const paras = String(text || '').split(/\n+|(?<=[.!?])\s{2,}/).map(p => p.trim()).filter(p => p.length > 60);
  const score = (p) => { const n = normName(p); return words.reduce((s, w) => s + (n.includes(w) ? 1 : 0), 0) + (/\d/.test(p) ? .3 : 0); };
  const top = paras.map((p, i) => ({ p, i, s: score(p) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 4).sort((a, b) => a.i - b.i);
  let out = ''; for (const x of top) { if (out.length + x.p.length > max) break; out += (out ? ' … ' : '') + x.p; }
  return out || String(text || '').slice(0, max);
}
// cerca, legge le pagine migliori e prepara il riassunto per il modello: non lancia mai errori
// l'ultima domanda vera dell'utente (non i messaggi automatici dell'agente)
function lastUserQuestion() {
  for (let k = history.length - 1; k >= 0; k--) {
    const m = history[k];
    if (m.role === 'user' && !/^(?:Ecco cosa ho trovato|Ecco le informazioni|Ecco la foto)/.test(m.content)) return m.content.split('\n')[0].slice(0, 160);
  }
  return '';
}
// la ricerca intera ha un tempo massimo e non lancia mai errori: Kairos non resta mai "appeso"
async function research(q) {
  const fail = (why) => ({ q, text: `La ricerca online per «${q}» non è riuscita (${why}). Dillo all'utente con sincerità e rispondi con quello che sai, avvisando che potrebbe non essere aggiornato.`, sources: [], failed: true });
  try {
    const r = await Promise.race([researchRun(q), new Promise(res => setTimeout(() => res(null), 22000))]);
    if (!r) { warn('agente', 'ricerca troppo lenta: mi fermo', q); return fail('troppo lenta'); }
    return r;
  } catch (err) { warn('agente', 'ricerca fallita', err.message); return fail(err.message || 'errore'); }
}
async function researchRun(q) {
  const t0 = performance.now();
  let res = await srvSearch(q);
  if (!res || !res.results.length) { try { res = await wikiSearch(q); } catch (err) { warn('agente', 'Wikipedia non raggiungibile', err.message); } }
  if (!res || !res.results.length) return { q, text: `Nessun risultato trovato per «${q}» (ricerca non disponibile o senza risultati). Dillo all'utente con sincerità.`, sources: [], failed: true };
  const top = res.results.filter(r => hostOf(r.url)).slice(0, 5), srcOf = (r) => r.source || hostOf(r.url);
  if (!top.length) return { q, text: `Nessun risultato utilizzabile per «${q}». Dillo all'utente con sincerità.`, sources: [], failed: true };
  // legge le prime pagine in parallelo (solo con il server: il browser non può leggere gli altri siti)
  const pages = await Promise.all(top.slice(0, 3).map(r => r.text ? null : srvRead(r.url)));
  const lines = top.map((r, i) => {
    const body = pages[i]?.text ? bestPassages(pages[i].text, q) : (r.text || r.snippet || '');
    return `[${i + 1}] ${r.title}${r.date ? ' (' + r.date + ')' : ''} — ${srcOf(r)}\n${body.slice(0, i < 3 ? 1400 : 300)}`;
  });
  bump('ricerca web', 'ricerche');
  dbg('agente', `ricerca «${q}» con ${res.engine}: ${top.length} risultati, ${pages.filter(Boolean).length} pagine lette (${Math.round(performance.now() - t0)} ms)`);
  return { q, engine: res.engine, text: lines.join('\n\n'), sources: [...new Set(top.map(srcOf))] };
}
// il modello ha detto che cerca ("faccio una ricerca", "controllo online", "ti faccio sapere") ma senza [cerca:…]
const SEARCH_PROMISE = /\b(?:(?:ora |adesso |subito )?(?:cerco|ricerco|controllo|verifico|guardo|vado a (?:vedere|cercare|controllare)|do un'occhiata|faccio (?:una |subito una )?(?:ricerca|verifica|controllo))(?: subito| un attimo| velocemente)?(?: (?:online|in rete|sul web|su internet|le ultime notizie|le informazioni|e ti (?:faccio sapere|dico)))?|lascia(?:mi)? (?:che )?(?:cerc|controll|verific)\w*|ti faccio sapere|un attimo che (?:cerco|controllo|verifico)|dammi un (?:attimo|secondo) (?:che|per) (?:cerc|controll|verific)\w*)\b/i;
const searchNote = (r, step) => `\n(Risultati della ricerca online per «${r.q}», fatta adesso${r.engine ? ' con ' + r.engine : ''}:\n${r.text}\n` +
  `Rispondi alla domanda dell'utente usando questi risultati: dai i fatti precisi (numeri, date, nomi) e cita a voce la fonte principale in modo naturale (es. "secondo l'ANSA"). ` +
  (step < AGENT_MAX ? 'Se i risultati non bastano puoi cercare ancora scrivendo solo [cerca:ALTRA DOMANDA] e una frase brevissima.' : 'Non puoi più cercare: rispondi con quello che hai, e se non basta dillo onestamente.') + ')';

const WEATHER_RX = /\b(meteo|(?<!quanto )tempo fa|che tempo (?:c.è|ci sar)|previsioni|piov|pioggia|nevic|neve|nevica|grandin|temporal|temperatura|quanti gradi|fa freddo|fa caldo|ombrello|vento|nebbia|sole oggi|giacca)/i;
const detectWeather = (text) => WEATHER_RX.test(cmdText(text));
const WMO = { 0: 'sereno', 1: 'quasi sereno', 2: 'parzialmente nuvoloso', 3: 'coperto', 45: 'nebbia', 48: 'nebbia con brina', 51: 'pioviggine leggera', 53: 'pioviggine', 55: 'pioviggine fitta',
  56: 'pioviggine gelata', 57: 'pioviggine gelata fitta', 61: 'pioggia leggera', 63: 'pioggia', 65: 'pioggia forte', 66: 'pioggia gelata', 67: 'pioggia gelata forte',
  71: 'neve leggera', 73: 'neve', 75: 'neve forte', 77: 'granelli di neve', 80: 'rovesci leggeri', 81: 'rovesci', 82: 'rovesci violenti', 85: 'rovesci di neve', 86: 'forti rovesci di neve',
  95: 'temporale', 96: 'temporale con grandine', 99: 'temporale con grandine forte' };
let place = store.get('kairos.place', null);   // { lat, lon, city, t }
function getPos() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('posizione non disponibile'));
    navigator.geolocation.getCurrentPosition(p => res(p.coords), e => rej(new Error(e.code === 1 ? 'permesso della posizione negato' : 'posizione non trovata')),
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 30 * 60000 });
  });
}
async function myPlace() {
  if (place && Date.now() - place.t < 30 * 60000) return place;
  const c = await getPos();
  let city = '';
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${c.latitude}&longitude=${c.longitude}&localityLanguage=it`, { signal: AbortSignal.timeout?.(4000) });
    const d = await r.json(); city = [d.city || d.locality, d.principalSubdivision].filter(Boolean).join(', ');
  } catch {}
  place = { lat: +c.latitude.toFixed(3), lon: +c.longitude.toFixed(3), city, t: Date.now() };
  store.set('kairos.place', place);
  return place;
}
async function weatherCtx() {
  const pl = await myPlace();
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pl.lat}&longitude=${pl.lon}&current=temperature_2m,apparent_temperature,weather_code,snowfall,precipitation,wind_speed_10m,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum&timezone=auto&forecast_days=2`, { signal: AbortSignal.timeout?.(5000) });
  if (!r.ok) throw new Error('meteo non disponibile (' + r.status + ')');
  const d = await r.json(), c = d.current || {}, dy = d.daily || {};
  bump('meteo (Open-Meteo)', 'richieste');
  const day = (i) => `${WMO[dy.weather_code?.[i]] || '?'}, min ${Math.round(dy.temperature_2m_min?.[i])}°C, max ${Math.round(dy.temperature_2m_max?.[i])}°C, probabilità di pioggia ${dy.precipitation_probability_max?.[i] ?? '?'}%` + (dy.snowfall_sum?.[i] > 0 ? `, neve prevista ${dy.snowfall_sum[i]} cm` : '');
  return `(Meteo VERO della posizione dell'utente${pl.city ? ' (' + pl.city + ')' : ''}, da Open-Meteo, usalo invece di cercare: adesso ${WMO[c.weather_code] || 'condizioni sconosciute'}, ${Math.round(c.temperature_2m)}°C (percepiti ${Math.round(c.apparent_temperature)}°C), vento ${Math.round(c.wind_speed_10m)} km/h, umidità ${c.relative_humidity_2m}%` +
    (c.snowfall > 0 ? `, sta nevicando (${c.snowfall} cm nell'ultima ora)` : '') + (c.precipitation > 0 && !(c.snowfall > 0) ? `, precipitazioni ${c.precipitation} mm` : '') +
    `. Oggi: ${day(0)}. Domani: ${day(1)}. Rispondi in breve, nel tuo carattere, citando la neve se c'è.)`;
}
function detectMusic(text) {
  const t = cmdText(text);
  // "canta una canzone", "metti della musica" non sono richieste di riconoscimento
  return MUSIC_RX.test(t) && !/\b(?:cantami|suonami|metti|fammi sentire|consigliami|canta\s+(?:una|un|qualcosa|per me))\b/.test(t);
}
/* ---------- apre le app e mette la musica ----------
   "apri Spotify", "apri WhatsApp", "metti Albachiara di Vasco", "fammi sentire del jazz su YouTube":
   la pagina non può avviare programmi a piacere, ma può aprire le app tramite i loro collegamenti
   (intent su Android, schemi come spotify: o whatsapp:// su iPhone e computer, sito web come ripiego).
   L'app si apre appena Kairos ha finito di parlare. Se il browser blocca l'apertura automatica (succede
   quando non c'è stato un tocco da poco, per esempio a mani libere), compare un pulsante da toccare.
   Il modello può chiederlo con [apri:NOME] (o [apri:NOME|pacchetto.android]) e [musica:COSA] (o [musica:COSA|servizio]). */
const PLAT = /Android/i.test(navigator.userAgent) ? 'and' : IOS ? 'ios' : /Mac/i.test(navigator.platform) ? 'mac' : /Win/i.test(navigator.platform) ? 'win' : 'lin';
const enc = encodeURIComponent;
const andPkg = (pkg) => `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${pkg};end`;
const andCat = (cat) => `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.${cat};end`;
const andAct = (action) => `intent:#Intent;action=${action};end`;
const andUrl = (url, pkg) => { const u = new URL(url); return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.slice(0, -1)};package=${pkg};end`; };
// n: nome; al: come lo si può chiamare; and: pacchetto o intent Android; ios/mac/win/lin/desk: schemi; web: sito; s: ricerca (musica)
const APPS = [
  { n: 'Spotify', al: ['spotify'], and: 'com.spotify.music', ios: 'spotify:', desk: 'spotify:', web: 'https://open.spotify.com/', music: 'spotify',
    s: { app: q => 'spotify:search:' + enc(q), and: q => `intent:search:${enc(q)}#Intent;scheme=spotify;package=com.spotify.music;end`, web: q => 'https://open.spotify.com/search/' + enc(q) } },
  { n: 'YouTube Music', al: ['youtube music', 'yt music'], and: 'com.google.android.apps.youtube.music', web: 'https://music.youtube.com/', music: 'ytmusic',
    s: { and: q => andUrl('https://music.youtube.com/search?q=' + enc(q), 'com.google.android.apps.youtube.music'), web: q => 'https://music.youtube.com/search?q=' + enc(q) } },
  { n: 'YouTube', al: ['youtube', 'you tube'], and: 'com.google.android.youtube', ios: 'youtube://', web: 'https://www.youtube.com/', music: 'youtube',
    s: { and: q => andUrl('https://www.youtube.com/results?search_query=' + enc(q), 'com.google.android.youtube'), ios: q => 'youtube://results?search_query=' + enc(q), web: q => 'https://www.youtube.com/results?search_query=' + enc(q) } },
  { n: 'Apple Music', al: ['apple music', 'musica di apple'], and: 'com.apple.android.music', ios: 'music://', mac: 'music://', web: 'https://music.apple.com/', music: 'apple',
    s: { ios: q => 'music://music.apple.com/it/search?term=' + enc(q), mac: q => 'music://music.apple.com/it/search?term=' + enc(q), and: q => andUrl('https://music.apple.com/it/search?term=' + enc(q), 'com.apple.android.music'), web: q => 'https://music.apple.com/it/search?term=' + enc(q) } },
  { n: 'Amazon Music', al: ['amazon music'], and: 'com.amazon.mp3', web: 'https://music.amazon.it/', music: 'amazon',
    s: { web: q => 'https://music.amazon.it/search/' + enc(q) } },
  { n: 'WhatsApp', al: ['whatsapp', 'whats app', 'wapp'], and: 'com.whatsapp', ios: 'whatsapp://', desk: 'whatsapp://', web: 'https://web.whatsapp.com/' },
  { n: 'Telegram', al: ['telegram'], and: 'org.telegram.messenger', ios: 'tg://', desk: 'tg://', web: 'https://web.telegram.org/' },
  { n: 'Instagram', al: ['instagram', 'insta'], and: 'com.instagram.android', ios: 'instagram://', web: 'https://www.instagram.com/' },
  { n: 'Facebook', al: ['facebook'], and: 'com.facebook.katana', ios: 'fb://', web: 'https://www.facebook.com/' },
  { n: 'Messenger', al: ['messenger'], and: 'com.facebook.orca', ios: 'fb-messenger://', web: 'https://www.messenger.com/' },
  { n: 'TikTok', al: ['tiktok', 'tik tok'], and: 'com.zhiliaoapp.musically', ios: 'tiktok://', web: 'https://www.tiktok.com/' },
  { n: 'X', al: ['twitter', 'x'], and: 'com.twitter.android', ios: 'twitter://', web: 'https://x.com/' },
  { n: 'Gmail', al: ['gmail'], and: 'com.google.android.gm', ios: 'googlegmail://', web: 'https://mail.google.com/' },
  { n: 'Google Maps', al: ['google maps', 'maps', 'mappe', 'navigatore'], and: andCat('APP_MAPS'), ios: 'maps://', mac: 'maps://', win: 'bingmaps:', web: 'https://maps.google.com/' },
  { n: 'Waze', al: ['waze'], and: 'com.waze', ios: 'waze://', web: 'https://www.waze.com/live-map/' },
  { n: 'Netflix', al: ['netflix'], and: 'com.netflix.mediaclient', ios: 'nflx://', web: 'https://www.netflix.com/' },
  { n: 'Prime Video', al: ['prime video', 'amazon prime'], and: 'com.amazon.avod.thirdpartyclient', ios: 'aiv://', web: 'https://www.primevideo.com/' },
  { n: 'Disney+', al: ['disney plus', 'disney+', 'disney'], and: 'com.disney.disneyplus', ios: 'disneyplus://', web: 'https://www.disneyplus.com/' },
  { n: 'RaiPlay', al: ['raiplay', 'rai play'], and: 'it.rainet.raiplay', web: 'https://www.raiplay.it/' },
  { n: 'Twitch', al: ['twitch'], and: 'tv.twitch.android.app', ios: 'twitch://', web: 'https://www.twitch.tv/' },
  { n: 'Discord', al: ['discord'], and: 'com.discord', ios: 'discord://', desk: 'discord://', web: 'https://discord.com/app' },
  { n: 'Slack', al: ['slack'], and: 'com.Slack', ios: 'slack://', desk: 'slack://', web: 'https://app.slack.com/' },
  { n: 'Zoom', al: ['zoom'], and: 'us.zoom.videomeetings', ios: 'zoomus://', desk: 'zoommtg://', web: 'https://zoom.us/' },
  { n: 'Teams', al: ['teams', 'microsoft teams'], and: 'com.microsoft.teams', ios: 'msteams://', desk: 'msteams:', web: 'https://teams.microsoft.com/' },
  { n: 'Outlook', al: ['outlook'], and: 'com.microsoft.office.outlook', ios: 'ms-outlook://', web: 'https://outlook.live.com/' },
  { n: 'Word', al: ['word', 'microsoft word'], and: 'com.microsoft.office.word', ios: 'ms-word:', desk: 'ms-word:', web: 'https://www.office.com/launch/word' },
  { n: 'Excel', al: ['excel', 'microsoft excel'], and: 'com.microsoft.office.excel', ios: 'ms-excel:', desk: 'ms-excel:', web: 'https://www.office.com/launch/excel' },
  { n: 'PowerPoint', al: ['powerpoint', 'power point'], and: 'com.microsoft.office.powerpoint', ios: 'ms-powerpoint:', desk: 'ms-powerpoint:', web: 'https://www.office.com/launch/powerpoint' },
  { n: 'Visual Studio Code', al: ['visual studio code', 'vs code', 'vscode'], desk: 'vscode://', web: 'https://vscode.dev/' },
  { n: 'Steam', al: ['steam'], and: 'com.valvesoftware.android.steam.community', desk: 'steam://open/main', web: 'https://store.steampowered.com/' },
  { n: 'Shazam', al: ['shazam'], and: 'com.shazam.android', ios: 'shazam://', web: 'https://www.shazam.com/' },
  { n: 'Chrome', al: ['chrome', 'google chrome'], and: 'com.android.chrome', ios: 'googlechrome://', web: 'https://www.google.com/' },
  { n: 'Google', al: ['google'], and: 'com.google.android.googlequicksearchbox', web: 'https://www.google.com/' },
  { n: 'Amazon', al: ['amazon'], and: 'com.amazon.mShop.android.shopping', ios: 'com.amazon.mobile.shopping://', web: 'https://www.amazon.it/' },
  { n: 'Uber', al: ['uber'], and: 'com.ubercab', ios: 'uber://', web: 'https://m.uber.com/' },
  { n: 'Duolingo', al: ['duolingo'], and: 'com.duolingo', ios: 'duolingo://', web: 'https://www.duolingo.com/' },
  { n: 'Calcolatrice', al: ['calcolatrice', 'calcolatore', 'calculator'], and: andCat('APP_CALCULATOR'), win: 'calculator:' },
  { n: 'Fotocamera', al: ['fotocamera del telefono', 'app della fotocamera', 'app fotocamera'], and: andAct('android.media.action.STILL_IMAGE_CAMERA'), win: 'microsoft.windows.camera:' },
  { n: 'Galleria', al: ['galleria', 'foto del telefono', 'le mie foto', 'rullino', 'google foto', 'app foto'], and: andCat('APP_GALLERY'), ios: 'photos-redirect://', win: 'ms-photos:', web: 'https://photos.google.com/' },
  { n: 'Impostazioni', al: ['impostazioni del telefono', 'impostazioni di sistema', 'impostazioni del computer', 'settings'], and: andAct('android.settings.SETTINGS'), ios: 'App-Prefs:', win: 'ms-settings:', mac: 'x-apple.systempreferences:' },
  { n: 'Calendario', al: ['calendario', 'agenda'], and: andCat('APP_CALENDAR'), ios: 'calshow://', win: 'outlookcal:', web: 'https://calendar.google.com/' },
  { n: 'Contatti', al: ['contatti', 'rubrica'], and: andCat('APP_CONTACTS'), ios: 'contacts://' },
  { n: 'Messaggi', al: ['messaggi', 'sms'], and: andCat('APP_MESSAGING'), ios: 'sms:' },
  { n: 'Email', al: ['email', 'e-mail', 'mail', 'posta'], and: andCat('APP_EMAIL'), ios: 'message://', desk: 'mailto:' },
  { n: 'Telefono', al: ['telefono', 'dialer', 'tastierino'], and: 'tel:', ios: 'tel:' },
  { n: 'Orologio', al: ['orologio', 'sveglie', 'timer', 'cronometro'], and: andAct('android.intent.action.SHOW_ALARMS'), ios: 'clock-alarm://', win: 'ms-clock:' },
  // pannelli di sistema: le app web non possono cambiare Wi-Fi, Bluetooth… da sole, ma possono aprire l'interruttore giusto
  { n: 'Wi-Fi', sw: 1, al: ['wifi', 'wi fi', 'wireless', 'rete wifi'], and: andAct('android.settings.panel.action.WIFI'), ios: 'App-Prefs:WIFI', win: 'ms-settings:network-wifi' },
  { n: 'Bluetooth', sw: 1, al: ['bluetooth', 'blue tooth'], and: andAct('android.settings.BLUETOOTH_SETTINGS'), ios: 'App-Prefs:Bluetooth', win: 'ms-settings:bluetooth' },
  { n: 'Dati mobili', sw: 1, al: ['dati mobili', 'dati', 'connessione dati', 'rete dati', 'connessione'], and: andAct('android.settings.panel.action.INTERNET_CONNECTIVITY'), ios: 'App-Prefs:MOBILE_DATA_SETTINGS_ID', win: 'ms-settings:network-cellular' },
  { n: 'Volume', sw: 1, al: ['volume', 'suoneria', 'audio del telefono', 'vibrazione', 'silenzioso', 'modalita silenziosa'], and: andAct('android.settings.panel.action.VOLUME'), ios: 'App-Prefs:Sounds', win: 'ms-settings:sound' },
  { n: 'Luminosità', sw: 1, al: ['luminosita', 'schermo', 'display', 'tema scuro', 'modalita scura'], and: andAct('android.settings.DISPLAY_SETTINGS'), ios: 'App-Prefs:DISPLAY', win: 'ms-settings:display' },
  { n: 'Modalità aereo', sw: 1, al: ['modalita aereo', 'aereo', 'uso in aereo', 'offline'], and: andAct('android.settings.AIRPLANE_MODE_SETTINGS'), ios: 'App-Prefs:AIRPLANE_MODE', win: 'ms-settings:network-airplanemode' },
  { n: 'Posizione', sw: 1, al: ['gps', 'posizione', 'localizzazione', 'geolocalizzazione'], and: andAct('android.settings.LOCATION_SOURCE_SETTINGS'), ios: 'App-Prefs:Privacy&path=LOCATION', win: 'ms-settings:privacy-location' },
  { n: 'Batteria', sw: 1, al: ['batteria', 'risparmio energetico', 'risparmio batteria'], and: andAct('android.intent.action.POWER_USAGE_SUMMARY'), ios: 'App-Prefs:BATTERY_USAGE', win: 'ms-settings:batterysaver' },
  { n: 'Non disturbare', sw: 1, al: ['non disturbare', 'modalita non disturbare', 'full immersion', 'concentrazione'], and: andAct('android.settings.ZEN_MODE_SETTINGS'), ios: 'App-Prefs:DO_NOT_DISTURB', win: 'ms-settings:quiethours' },
  { n: 'Hotspot', sw: 1, al: ['hotspot', 'hot spot', 'tethering', 'router portatile'], and: andAct('android.settings.TETHER_SETTINGS'), ios: 'App-Prefs:INTERNET_TETHERING', win: 'ms-settings:network-mobilehotspot' },
  { n: 'NFC', sw: 1, al: ['nfc', 'pagamenti contactless'], and: andAct('android.settings.panel.action.NFC') },
  { n: 'Play Store', al: ['play store', 'google play'], and: 'market://details?id=com.android.vending', web: 'https://play.google.com/store' },
  { n: 'App Store', al: ['app store'], ios: 'itms-apps://', mac: 'macappstore://', web: 'https://apps.apple.com/' },
  { n: 'Microsoft Store', al: ['microsoft store'], win: 'ms-windows-store:' },
  { n: 'Esplora file', al: ['file', 'gestore file', 'esplora file', 'esplora risorse', 'i miei file'], and: andAct('android.intent.action.VIEW_DOWNLOADS'), ios: 'shareddocuments://' }
];
const MUSIC_SVCS = { spotify: 'Spotify', youtube: 'YouTube', ytmusic: 'YouTube Music', apple: 'Apple Music', amazon: 'Amazon Music' };
const normName = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim();
const APP_IDX = APPS.flatMap(a => [a.n, ...a.al].map(k => [normName(k), a])).sort((x, y) => y[0].length - x[0].length);
// l'app nominata nel testo (la più lunga che compare: "youtube music" prima di "youtube")
function findApp(text, whole = false) {
  const t = ' ' + normName(text) + ' ';
  for (const [k, a] of APP_IDX) if (whole ? t.trim() === k : t.includes(' ' + k + ' ')) return a;
  return null;
}
const MUSIC_WORD = String.raw`(?:musica|musichetta|canzon\w*|brani|brano|pezz[oi]|album|playlist|disco|singol[oi]|hit|successi|compilation|colonna sonora|radio)`;
const PLAY_VERB = String.raw`(?:metti|mettimi|mettici|rimetti|mettere|mettermi|fammi sentire|facci sentire|fammi ascoltare|fai partire|far partire|riproduci|riprodurre|suona|suonami|suonare|play|voglio (?:sentire|ascoltare)|vorrei (?:sentire|ascoltare)|ascoltiamo|sentiamo|accendi)`;
const OPEN_VERB = String.raw`(?:apri|aprimi|riapri|aprire|aprirmi|avvia|avviami|avviare|lancia|lanciare|esegui|fai partire|vai su|entra (?:in|su)|portami su)`;
// "metti Albachiara di Vasco", "fammi sentire del jazz su YouTube", "apri Spotify e metti i Queen"
function detectPlay(text) {
  const t = cmdText(text);
  const m = new RegExp(String.raw`(?:^|\b)` + PLAY_VERB + String.raw`\s+(.+)`, 'i').exec(t);
  if (!m) return null;
  let rest = m[1].replace(/[?!.…]+$/, '').trim();
  const svcApp = findApp(t) && findApp(t).music ? findApp(t) : null;
  if (!new RegExp(String.raw`\b` + MUSIC_WORD + String.raw`\b|^qualcosa\b`).test(rest) && !svcApp) return null;
  // via il servizio ("su Spotify") e le parole di contorno, resta cosa cercare
  if (svcApp) for (const k of [svcApp.n, ...svcApp.al]) rest = rest.replace(new RegExp(String.raw`\s*\b(?:su|con|da|in)?\s*` + escRe(k.toLowerCase()) + String.raw`\b`, 'g'), ' ');
  rest = rest.replace(/\b(?:per favore|grazie|adesso|ora|subito|a tutto volume|ad alto volume)\b/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:un po' di |un po di |dell[ae']\s*|del |dei |degli |qualche |la |il |lo |le |i |gli |l'|una |un |uno |un')/, '')
    .replace(new RegExp('^' + MUSIC_WORD + String.raw`\s+(?:di |del |della |dello |dei |degli |delle |dell'|d')`), '')
    .replace(new RegExp('^' + MUSIC_WORD + '$'), '')
    .replace(/^qualcosa (?:di )?/, '').trim();
  return { music: rest.slice(0, 80), svc: svcApp?.music || '' };
}
// "accendi il Wi-Fi", "alza il volume", "attiva il Bluetooth": si apre il pannello con l'interruttore
const SWITCH_RX = /(?:^|\b)(?:accendi|accendimi|spegni|spegnimi|attiva|attivami|disattiva|abilita|disabilita|alza|abbassa|metti|togli|regola|cambia)\s+(?:il |lo |la |l'|i |le )?(.+)/i;
// "apri WhatsApp", "avvia l'app Duolingo", "apri il programma Word"
function detectOpen(text) {
  const t = cmdText(text);
  const sw = SWITCH_RX.exec(t), swApp = sw && findApp(sw[1].replace(/[?!.…]+$/, ''));
  if (swApp?.sw) return { app: swApp.n };
  const m = new RegExp(String.raw`(?:^|\b)` + OPEN_VERB + String.raw`\s+(?:l'|la |il |lo |un'|una |un )?(app(?:licazione)?|programma)?\s*(?:di |del |della |chiamat[oa] )?(.+)`, 'i').exec(t);
  if (!m) return null;
  const name = m[2].replace(/[?!.…]+$/, '').replace(/\b(?:per favore|grazie|adesso|ora|subito|sul telefono|sul computer|sul pc)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // "apri le impostazioni del Wi-Fi": il pannello giusto, non le impostazioni generali
  const nn = ' ' + normName(name) + ' ', panel = APP_IDX.find(([k, x]) => x.sw && nn.includes(' ' + k + ' '));
  const app = panel ? panel[1] : findApp(name);
  if (app) return { app: app.n };
  // nome sconosciuto: lo prendiamo solo se ha detto "app" o "programma" (altrimenti "apri gli occhi" aprirebbe un'app)
  return m[1] && name && name.split(' ').length <= 4 ? { app: name } : null;
}
// dai tag del modello: [apri:WhatsApp] [apri:Duolingo|com.duolingo] [musica:jazz rilassante|youtube]
const OPEN_TAG = /^\[\s*(?:apri|open|app|avvia|lancia)\s*[:=]\s*([^\]|]+?)\s*(?:\|\s*([^\]]+?)\s*)?\]$/i;
const PLAY_TAG = /^\[\s*(?:musica|music|metti|play|riproduci|canzone)\s*[:=]\s*([^\]|]*?)\s*(?:\|\s*([^\]]+?)\s*)?\]$/i;
const svcOfName = (x) => { const a = findApp(x || ''); return a?.music || ''; };
// come aprire la richiesta su questa piattaforma: primary = app, web = sito di ripiego
function openLinks(req) {
  if ('music' in req) {
    const a = APPS.find(x => x.music === (req.svc || S.musicApp)) || APPS[0], q = req.music;
    if (!q) return linksOf(a, req);
    const sv = a.s, desk = PLAT === 'mac' || PLAT === 'win' || PLAT === 'lin';
    const primary = (sv[PLAT] || (PLAT !== 'and' && sv.app) || null)?.(q) || null;
    return { label: a.n, what: q, primary: desk && !sv[PLAT] && !sv.app ? null : primary, web: sv.web?.(q) || a.web };
  }
  const a = findApp(req.app, true) || findApp(req.app);
  if (a) return linksOf(a, req);
  // app che non conosciamo: su Android basta il pacchetto (se il modello lo ha indicato)
  const pkg = /^[a-z][\w]*(\.[\w]+)+$/i.test(req.pkg || '') ? req.pkg : '';
  return { label: req.app, primary: PLAT === 'and' && pkg ? andPkg(pkg) : null, web: null, unknown: true };
}
function linksOf(a) {
  const desk = PLAT === 'mac' || PLAT === 'win' || PLAT === 'lin';
  let p = a[PLAT] || (desk ? a.desk : null) || null;
  if (p && PLAT === 'and' && !/:/.test(p)) p = andPkg(p);
  return { label: a.n, primary: p, web: a.web || null };
}
// apre davvero: se dopo un attimo la pagina è ancora in primo piano, il browser l'ha bloccato → pulsante
function launchApp(req) {
  const L = openLinks(req);
  dbg('apri', L.what ? `musica su ${L.label}` : 'app ' + L.label, { piattaforma: PLAT, app: L.primary, web: L.web, cosa: L.what });
  if (!L.primary && !L.web) {
    toast(L.unknown ? `Non so come aprire “${L.label}” da qui: dimmi il nome esatto dell'app.` : `${L.label} non si può aprire da questo dispositivo.`);
    return;
  }
  launchLinks(L);
}
// L: { label, primary (app), web (sito), title, extra: [{label, fn, primary}] }
function launchLinks(L) {
  let left = false;
  const mark = () => { left = true; };
  addEventListener('blur', mark); addEventListener('pagehide', mark); document.addEventListener('visibilitychange', mark);
  if (L.primary) { try { location.href = L.primary; } catch {} }
  else if (L.web) { try { const w = window.open(L.web, '_blank'); if (w) { w.opener = null; left = true; } } catch {} }
  setTimeout(() => {
    removeEventListener('blur', mark); removeEventListener('pagehide', mark); document.removeEventListener('visibilitychange', mark);
    if (!left && !document.hidden) { dbg('apri', 'apertura automatica bloccata: mostro il pulsante', L.label); launchCard(L); }
  }, 1500);
}
// pulsante "Apri Spotify": un tocco vero sblocca l'apertura (e altri pulsanti: "Ferma", "Rimanda", "Fallo suonare a Kairos")
function launchCard(L) {
  let c = $('launchCard');
  if (!c) {
    c = document.createElement('div'); c.id = 'launchCard'; c.className = 'launch-card';
    document.body.appendChild(c);
  }
  c.innerHTML = '';
  const go = (url, web) => () => {
    hide();
    if (web) { const w = window.open(url, '_blank'); if (w) w.opener = null; } else location.href = url;
  };
  const btn = (txt, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (cls) b.className = cls; b.addEventListener('click', fn); c.appendChild(b); return b; };
  const p = document.createElement('p'); p.textContent = L.title || (L.what ? `♪ ${L.what}` : `Apro ${L.label}?`); c.appendChild(p);
  const extra = L.extra || [];
  if (L.primary) btn(`Apri ${L.label}`, go(L.primary), extra.some(x => x.primary) ? 'ghost' : 'primary');
  if (L.web) btn(L.primary ? 'Versione web' : `Apri ${L.label}`, go(L.web, true), L.primary || extra.some(x => x.primary) ? 'ghost' : 'primary');
  for (const x of extra) btn(x.label, () => { hide(); x.fn(); }, x.primary ? 'primary' : 'ghost');
  btn('✕', () => { hide(); L.onClose?.(); }, 'ghost close');
  function hide() { c.classList.remove('show'); clearTimeout(launchCard.t); }
  requestAnimationFrame(() => c.classList.add('show'));
  clearTimeout(launchCard.t); if (!L.keep) launchCard.t = setTimeout(hide, 25000);
}

/* ---------- file e documenti: scrive Markdown, PDF, Word, HTML, testo, CSV, JSON o codice e li salva ----------
   "scrivi un PDF con il riassunto", "salvami un file Word con la lettera", "crea un Markdown con la lista della spesa":
   il modello mette il tag [file:nome.estensione|cosa deve contenere] (oppure lo riconosciamo dalla frase) e dice una frase breve.
   Poi, a risposta finita:
   1. un secondo giro del modello scrive il contenuto completo (in Markdown per i documenti, grezzo per CSV, JSON e codice),
      con la conversazione recente come contesto, così "fammi un PDF con quello che ci siamo detti" funziona;
   2. il contenuto diventa il formato chiesto, senza librerie esterne (funziona anche offline):
      PDF scritto a mano (font standard Helvetica/Courier, titoli, elenchi, tabelle, citazioni, codice, numeri di pagina),
      Word .docx (pacchetto ZIP con document.xml e stili), HTML impaginato, testo semplice;
   3. il file viene salvato nella cartella che l'utente ha autorizzato (File System Access: il browser chiede il permesso di
      scrittura, che si dà una volta in Impostazioni → Assistente → File o toccando "Salva" la prima volta). Senza un tocco
      recente il browser non mostra la richiesta: compare un pulsante da toccare. Dove le cartelle non sono disponibili
      (iPhone, Android) il file viene scaricato (cartella Download) o condiviso. */
const FILE_TAG = /^\[\s*(?:file|documento|doc|salva[ _-]?file|crea[ _-]?file)\s*[:=]\s*([^\]|]+?)\s*(?:\|\s*([^\]]*?)\s*)?\]$/i;
const FILE_MIME = { md: 'text/markdown', txt: 'text/plain', pdf: 'application/pdf', html: 'text/html', htm: 'text/html', csv: 'text/csv', json: 'application/json',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xml: 'application/xml', svg: 'image/svg+xml', js: 'text/javascript', css: 'text/css' };
const FILE_DOCS = new Set(['md', 'pdf', 'docx', 'html', 'htm', 'txt']);   // documenti: il modello scrive in Markdown e lo convertiamo
const FILE_EXT_OF = { pdf: 'pdf', word: 'docx', docx: 'docx', doc: 'docx', documento: 'docx', markdown: 'md', md: 'md', txt: 'txt', testo: 'txt', html: 'html', web: 'html',
  csv: 'csv', excel: 'csv', foglio: 'csv', tabella: 'csv', json: 'json', file: 'md' };
const fileExt = (n) => (/\.([a-z0-9]{1,6})$/i.exec(n || '')?.[1] || '').toLowerCase();
function fileName(name, ext) {
  let n = String(name || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  ext = (ext || fileExt(n) || 'md').toLowerCase().replace(/^markdown$/, 'md').replace(/^word$/, 'docx').replace(/^doc$/, 'docx');
  if (!n || /^\.?[a-z0-9]{1,6}$/i.test(n)) n = 'kairos-' + new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
  if (fileExt(n) !== ext) n = n.replace(/\.(?:md|markdown|txt|pdf|docx?|html?|csv|json)$/i, '') + '.' + ext;
  return n;
}
function fileOfTag(whole) {
  const m = FILE_TAG.exec(whole); if (!m) return null;
  const raw = m[1].trim(), ext = fileExt(raw) || FILE_EXT_OF[raw.toLowerCase()] || 'md';
  return { name: fileName(FILE_EXT_OF[raw.toLowerCase()] ? '' : raw, ext), about: (m[2] || '').trim().slice(0, 400) };
}
// dalla frase dell'utente, se il modello si dimentica il tag: "scrivi un pdf con…", "salva in un file word…"
function detectFile(text) {
  const t = (text || '').toLowerCase();
  if (!/\b(scriv\w*|cre[ai]\w*|fa(?:mmi|i|re|resti)|prepar\w*|salv\w*|gener\w*|esport\w*|redig\w*|metti\w*|trasform\w*|convert\w*)\b/.test(t)) return null;
  const m = /\b(?:in |un |una |il |nel |come |formato )\s*(?:file |documento )?(pdf|word|docx|markdown|md|txt|html|csv|excel|json)\b/.exec(t)
    || /\b(pdf|word|docx|markdown|file di testo|pagina html|csv|json)\b/.exec(t)
    || /\b(?:un|in un|nel|sul)\s+(file|documento)\b/.exec(t);
  if (!m) return null;
  const w = m[1] === 'file di testo' ? 'txt' : m[1] === 'pagina html' ? 'html' : m[1];
  const ext = FILE_EXT_OF[w] || 'md';
  const named = /\b(?:chiamat[oa]|di nome|nome)\s+[«"“']?([\w .-]{2,40}?)[»"”']?(?=[,.;!?]|$)/i.exec(text);
  const topic = /\b(?:su|sul|sulla|sui|sulle|sullo|riguardo a|riguardo al|di|del|della|con)\s+(.{3,40}?)(?=[,.;!?]|$)/i.exec(text.replace(m[0], ' '));
  const slug = (named?.[1] || topic?.[1] || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return { name: fileName(slug, ext), about: '' };
}

/* --- Markdown → blocchi (titoli, paragrafi, elenchi, citazioni, codice, tabelle, righe) --- */
function mdBlocks(md) {
  const L = String(md || '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  let para = [];
  const flush = () => { if (para.length) { out.push({ t: 'p', text: para.join(' ') }); para = []; } };
  for (let k = 0; k < L.length; k++) {
    const line = L[k], tr = line.trim();
    if (/^```/.test(tr)) { flush(); const code = []; for (k++; k < L.length && !/^```/.test(L[k].trim()); k++) code.push(L[k]); out.push({ t: 'code', text: code.join('\n') }); continue; }
    if (!tr) { flush(); continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(tr))) { flush(); out.push({ t: 'h', level: m[1].length, text: m[2].replace(/\s*#+$/, '') }); continue; }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(tr)) { flush(); out.push({ t: 'hr' }); continue; }
    if ((m = /^(\s*)([-*+•]|\d+[.)])\s+(.*)$/.exec(line))) {
      flush(); const ord = /\d/.test(m[2]);
      out.push({ t: 'li', depth: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), ord, n: ord ? parseInt(m[2]) : 0, text: m[3].replace(/^\[( |x)\]\s*/i, (x, c) => c === ' ' ? '☐ ' : '☑ ') }); continue;
    }
    if (/^>/.test(tr)) { flush(); const q = [tr.replace(/^>\s?/, '')]; while (k + 1 < L.length && /^>/.test(L[k + 1].trim())) q.push(L[++k].trim().replace(/^>\s?/, '')); out.push({ t: 'quote', text: q.join(' ') }); continue; }
    if (/^\|.*\|$/.test(tr)) {
      flush(); const rows = [];
      for (; k < L.length && /^\|.*\|$/.test(L[k].trim()); k++) { const r = L[k].trim().slice(1, -1).split('|').map(c => c.trim()); if (!r.every(c => /^:?-{2,}:?$/.test(c))) rows.push(r); }
      k--; if (rows.length) out.push({ t: 'table', rows }); continue;
    }
    para.push(tr);
  }
  flush();
  return out;
}
// testo con **grassetto**, *corsivo*, `codice` e [link](url) → pezzi con lo stile
function mdInline(text) {
  const runs = [], re = /(\*\*|__)(.+?)\1|(\*|_)(?!\s)(.+?)\3(?![\w])|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m;
  const push = (t, st = {}) => { if (t) runs.push({ text: t, ...st }); };
  while ((m = re.exec(text))) {
    push(text.slice(last, m.index));
    if (m[2] != null) { for (const r of mdInline(m[2])) runs.push({ ...r, b: true }); }
    else if (m[4] != null) { for (const r of mdInline(m[4])) runs.push({ ...r, i: true }); }
    else if (m[5] != null) push(m[5], { code: true });
    else push(m[6] + (m[7] && m[7] !== m[6] ? ` (${m[7]})` : ''), { link: m[7] });
    last = re.lastIndex;
  }
  push(text.slice(last));
  return runs;
}
const mdPlain = (t) => mdInline(t).map(r => r.text).join('');
const escX = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* --- testo semplice --- */
function mdToTxt(md) {
  return mdBlocks(md).map(b => b.t === 'h' ? (b.level <= 2 ? mdPlain(b.text).toUpperCase() : mdPlain(b.text)) + '\n' + (b.level <= 2 ? '='.repeat(Math.min(60, mdPlain(b.text).length)) : '')
    : b.t === 'li' ? '  '.repeat(b.depth) + (b.ord ? b.n + '. ' : '• ') + mdPlain(b.text)
    : b.t === 'quote' ? '  « ' + mdPlain(b.text) + ' »' : b.t === 'code' ? b.text.replace(/^/gm, '    ')
    : b.t === 'hr' ? '----------' : b.t === 'table' ? b.rows.map(r => r.map(mdPlain).join(' | ')).join('\n') : mdPlain(b.text)).join('\n\n').replace(/\n{3,}/g, '\n\n') + '\n';
}
/* --- HTML impaginato --- */
function mdToHtml(md, title) {
  const inl = (t) => mdInline(t).map(r => { let h = escX(r.text); if (r.code) h = `<code>${h}</code>`; if (r.b) h = `<strong>${h}</strong>`; if (r.i) h = `<em>${h}</em>`;
    if (r.link && /^https?:/i.test(r.link)) h = `<a href="${escX(r.link)}">${escX(r.text.replace(/ \(https?:[^)]*\)$/, ''))}</a>`; return h; }).join('');
  let html = '', list = [];
  const closeLists = (d = -1) => { while (list.length && list.length - 1 > d) html += `</${list.pop()}>`; };
  for (const b of mdBlocks(md)) {
    if (b.t !== 'li') closeLists();
    if (b.t === 'h') html += `<h${b.level}>${inl(b.text)}</h${b.level}>`;
    else if (b.t === 'p') html += `<p>${inl(b.text)}</p>`;
    else if (b.t === 'li') {
      closeLists(b.depth);
      while (list.length <= b.depth) { const tag = b.ord ? 'ol' : 'ul'; html += `<${tag}>`; list.push(tag); }
      html += `<li>${inl(b.text)}</li>`;
    }
    else if (b.t === 'quote') html += `<blockquote>${inl(b.text)}</blockquote>`;
    else if (b.t === 'code') html += `<pre><code>${escX(b.text)}</code></pre>`;
    else if (b.t === 'hr') html += '<hr>';
    else if (b.t === 'table') html += '<table>' + b.rows.map((r, k) => '<tr>' + r.map(c => k ? `<td>${inl(c)}</td>` : `<th>${inl(c)}</th>`).join('') + '</tr>').join('') + '</table>';
  }
  closeLists();
  return `<!DOCTYPE html>\n<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escX(title)}</title>` +
    '<style>body{font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:46em;margin:2em auto;padding:0 1em;color:#1d1d24}h1,h2,h3{line-height:1.25}h1{border-bottom:2px solid #ddd;padding-bottom:.2em}' +
    'blockquote{margin:1em 0;padding:.2em 1em;border-left:4px solid #8b5cff;color:#555}pre{background:#f4f4f8;padding:1em;overflow:auto;border-radius:6px}code{font-family:ui-monospace,Consolas,monospace;font-size:.92em}' +
    'table{border-collapse:collapse;margin:1em 0}th,td{border:1px solid #ccc;padding:.35em .7em;text-align:left}th{background:#f0eefc}</style></head><body>\n' + html + '\n</body></html>\n';
}

/* --- PDF scritto a mano: A4, font standard (non serve incorporarli), testo in WinAnsi --- */
const PDF_W = { // larghezze (millesimi di em) dei caratteri 32-126 di Helvetica e Helvetica-Bold
  r: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  b: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]
};
const WINANSI = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153, '☐': 111, '☑': 120 };
function pdfChar(ch) {
  const c = ch.codePointAt(0);
  if (WINANSI[ch]) return WINANSI[ch];
  if (c >= 32 && c < 127) return c;
  if (c >= 160 && c < 256) return c;
  const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return base && base.codePointAt(0) < 127 && base !== ch ? base.codePointAt(0) : 63;   // "?" se non è rappresentabile
}
function pdfWidth(text, font, size) {
  if (font === 'F5') return text.length * .6 * size;
  const W = font === 'F2' || font === 'F4' ? PDF_W.b : PDF_W.r; let w = 0;
  for (const ch of text) { const c = pdfChar(ch), base = c >= 32 && c < 127 ? c : (ch.normalize('NFD').replace(/[̀-ͯ]/g, '').codePointAt(0) || 97); w += (base >= 32 && base < 127 ? W[base - 32] : 556); }
  return w / 1000 * size;
}
const pdfStr = (t) => '(' + Array.from(t).map(ch => { const c = pdfChar(ch); return c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0'); }).join('') + ')';
function mdToPdf(md, title) {
  const PW = 595.28, PH = 841.89, M = 56, MAXW = PW - 2 * M, pages = [];
  let ops = [], y = PH - M;
  pages.push(ops);
  const need = (h) => { if (y - h < M + 14) { ops = []; pages.push(ops); y = PH - M; } };
  const fontOf = (r, base) => r.code ? 'F5' : (r.b || base === 'b') && r.i ? 'F4' : (r.b || base === 'b') ? 'F2' : r.i ? 'F3' : 'F1';
  // scrive un paragrafo con stili misti andando a capo sulle parole
  const flow = (runs, size, x0, width, opt = {}) => {
    const lh = size * (opt.lh || 1.38), words = [];
    for (const r of runs) for (const part of r.text.split(/(\s+)/)) if (part) words.push({ text: part, font: fontOf(r, opt.base), space: /^\s+$/.test(part) });
    let line = [], lw = 0, first = true;
    const emit = () => {
      while (line.length && line[line.length - 1].space) line.pop();
      need(lh); y -= lh;
      let x = x0;
      if (first && opt.prefix) { ops.push(`BT /${opt.prefixFont || 'F1'} ${size} Tf ${(x0 - opt.prefixW).toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(opt.prefix)} Tj ET`); }
      for (const w of line) { const tw = pdfWidth(w.space ? ' ' : w.text, w.font, size); if (!w.space) ops.push(`BT /${w.font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(w.text)} Tj ET`); x += tw; }
      line = []; lw = 0; first = false;
    };
    for (const w of words) {
      const tw = pdfWidth(w.space ? ' ' : w.text, w.font, size);
      if (w.space && !line.length) continue;
      if (!w.space && lw + tw > width && line.length) emit();
      if (!w.space && tw > width) {   // parola più lunga della riga: la spezziamo
        let chunk = '';
        for (const ch of w.text) { if (pdfWidth(chunk + ch, w.font, size) > width - lw) { line.push({ ...w, text: chunk }); emit(); chunk = ''; } chunk += ch; }
        line.push({ ...w, text: chunk }); lw += pdfWidth(chunk, w.font, size); continue;
      }
      line.push(w); lw += tw;
    }
    if (line.length || first) emit();
  };
  if (title) { flow([{ text: title, b: true }], 22, M, MAXW, { lh: 1.2 }); y -= 6; ops.push(`0.55 0.36 1 RG 1.5 w ${M} ${y.toFixed(2)} m ${(PW - M)} ${y.toFixed(2)} l S 0 0 0 RG`); y -= 14; }
  const blocks = mdBlocks(md);
  // il primo titolo uguale al titolo del documento non va ripetuto
  if (title && blocks[0]?.t === 'h' && mdPlain(blocks[0].text).trim().toLowerCase() === title.trim().toLowerCase()) blocks.shift();
  for (const b of blocks) {
    if (b.t === 'h') { const size = [0, 19, 15.5, 13, 12, 11.5, 11][b.level]; y -= b.level <= 2 ? 10 : 6; need(size * 3); flow(mdInline(b.text), size, M, MAXW, { base: 'b', lh: 1.25 }); y -= 4; }
    else if (b.t === 'p') { flow(mdInline(b.text), 11, M, MAXW); y -= 6; }
    else if (b.t === 'li') { const ind = M + 16 + b.depth * 16, pre = b.ord ? b.n + '.' : '•'; flow(mdInline(b.text), 11, ind, MAXW - (ind - M), { prefix: pre, prefixW: pdfWidth(pre, 'F1', 11) + 5 }); y -= 2.5; }
    else if (b.t === 'quote') { const y0 = y; ops.push('0.35 0.35 0.4 rg'); flow(mdInline(b.text), 11, M + 16, MAXW - 16, { base: 'i' }); ops.push('0 0 0 rg', `0.55 0.36 1 RG 2.5 w ${M + 5} ${(y0 - 3).toFixed(2)} m ${M + 5} ${(y - 4).toFixed(2)} l S 0 0 0 RG`); y -= 8; }
    else if (b.t === 'code') { for (const l of b.text.split('\n')) flow([{ text: l || ' ', code: true }], 9.5, M + 10, MAXW - 10, { lh: 1.3 }); y -= 8; }
    else if (b.t === 'hr') { need(14); y -= 7; ops.push(`0.75 0.75 0.8 RG 0.8 w ${M} ${y.toFixed(2)} m ${PW - M} ${y.toFixed(2)} l S 0 0 0 RG`); y -= 7; }
    else if (b.t === 'table') {
      const cols = Math.max(...b.rows.map(r => r.length)), cw = MAXW / cols, size = cols > 4 ? 9 : 10, lh = size * 1.3;
      for (const [k, r] of b.rows.entries()) {
        // altezza della riga: la cella con più righe
        const lines = r.map(c => { let n = 1, w = 0; for (const word of mdPlain(c).split(/\s+/)) { const ww = pdfWidth(word + ' ', k ? 'F1' : 'F2', size); if (w + ww > cw - 8 && w) { n++; w = 0; } w += ww; } return n; });
        const rh = Math.max(...lines) * lh + 6;
        need(rh); const top = y;
        if (!k) ops.push(`0.94 0.93 0.99 rg ${M} ${(top - rh).toFixed(2)} ${MAXW.toFixed(2)} ${rh.toFixed(2)} re f 0 0 0 rg`);
        for (let j = 0; j < cols; j++) { y = top - 2; flow(mdInline(r[j] || ''), size, M + j * cw + 4, cw - 8, { base: k ? '' : 'b', lh: 1.3 }); }
        ops.push(`0.7 0.7 0.75 RG 0.6 w ${M} ${(top - rh).toFixed(2)} ${MAXW.toFixed(2)} ${rh.toFixed(2)} re S`);
        for (let j = 1; j < cols; j++) ops.push(`${(M + j * cw).toFixed(2)} ${(top - rh).toFixed(2)} m ${(M + j * cw).toFixed(2)} ${top.toFixed(2)} l S`);
        ops.push('0 0 0 RG'); y = top - rh;
      }
      y -= 8;
    }
  }
  // oggetti: catalogo, pagine, 5 font, poi pagina + contenuto per ogni pagina
  const objs = [], fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Courier'];
  const nPages = pages.length, first = 3 + fonts.length;
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${pages.map((_, k) => `${first + 2 * k} 0 R`).join(' ')}] /Count ${nPages} >>`);
  for (const f of fonts) objs.push(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
  const res = `<< /Font << ${fonts.map((_, k) => `/F${k + 1} ${3 + k} 0 R`).join(' ')} >> >>`;
  pages.forEach((p, k) => {
    const foot = `BT /F1 8.5 Tf ${(PW / 2 - 12).toFixed(2)} 30 Td 0.5 0.5 0.55 rg ${pdfStr(`${k + 1} / ${nPages}`)} Tj ET`;
    const stream = p.join('\n') + '\n' + foot;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources ${res} /Contents ${first + 2 * k + 1} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  objs.push(`<< /Title ${pdfStr(title || '')} /Producer (Kairos) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}) >>`);
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const xref = [];
  objs.forEach((o, k) => { xref.push(out.length); out += `${k + 1} 0 obj\n${o}\nendobj\n`; });
  const xs = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + xref.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xs}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length); for (let k = 0; k < out.length; k++) bytes[k] = out.charCodeAt(k) & 255;
  return new Blob([bytes], { type: 'application/pdf' });
}

/* --- ZIP senza compressione (serve al .docx) --- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xFFFFFFFF; for (let k = 0; k < b.length; k++) c = CRC_T[(c ^ b[k]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = typeof text === 'string' ? enc.encode(text) : text, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return [...parts, ...central, new Uint8Array(e.buffer)];
}
/* --- Word .docx --- */
function mdToDocx(md, title) {
  const run = (r, extra = '') => `<w:r><w:rPr>${extra}${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:shd w:val="clear" w:fill="F2F2F6"/>' : ''}${r.link ? '<w:color w:val="5B3FD9"/><w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${escX(r.text)}</w:t></w:r>`;
  const runs = (t, extra) => mdInline(t).map(r => run(r, extra)).join('');
  const para = (inner, ppr = '') => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${inner}</w:p>`;
  let body = title ? para(runs(title), '<w:pStyle w:val="Title"/>') : '';
  const blocks = mdBlocks(md);
  if (title && blocks[0]?.t === 'h' && mdPlain(blocks[0].text).trim().toLowerCase() === title.trim().toLowerCase()) blocks.shift();
  for (const b of blocks) {
    if (b.t === 'h') body += para(runs(b.text), `<w:pStyle w:val="Heading${Math.min(3, b.level)}"/>`);
    else if (b.t === 'p') body += para(runs(b.text));
    else if (b.t === 'li') body += para(run({ text: (b.ord ? b.n + '.' : '•') + '\t' }) + runs(b.text), `<w:tabs><w:tab w:val="left" w:pos="${720 + b.depth * 360}"/></w:tabs><w:spacing w:after="60"/><w:ind w:left="${720 + b.depth * 360}" w:hanging="360"/>`);
    else if (b.t === 'quote') body += para(runs(b.text, '<w:i/><w:color w:val="555555"/>'), '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="8B5CFF"/></w:pBdr><w:ind w:left="360"/>');
    else if (b.t === 'code') body += b.text.split('\n').map(l => para(run({ text: l, code: true }), '<w:spacing w:after="0"/>')).join('') + para('');
    else if (b.t === 'hr') body += para('', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BBBBC8"/></w:pBdr>');
    else if (b.t === 'table') {
      const cols = Math.max(...b.rows.map(r => r.length)), w = Math.floor(9000 / cols);
      body += `<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:color="AAAAB8"/>`).join('')}</w:tblBorders></w:tblPr>` +
        `<w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>` +
        b.rows.map((r, k) => `<w:tr>${Array.from({ length: cols }, (_, j) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${k ? '' : '<w:shd w:val="clear" w:fill="EFEDFC"/>'}</w:tcPr>${para(runs(r[j] || '', k ? '' : '<w:b/>'), '<w:spacing w:after="0"/>')}</w:tc>`).join('')}</w:tr>`).join('') + '</w:tbl>' + para('');
    }
  }
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const st = (id, name, rpr, ppr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    st('Title', 'Title', '<w:b/><w:sz w:val="48"/><w:color w:val="2B2154"/>', '<w:spacing w:after="240"/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="8B5CFF"/></w:pBdr>') +
    st('Heading1', 'heading 1', '<w:b/><w:sz w:val="34"/><w:color w:val="2B2154"/>', '<w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/>') +
    st('Heading2', 'heading 2', '<w:b/><w:sz w:val="28"/><w:color w:val="3D2F80"/>', '<w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/>') +
    st('Heading3', 'heading 3', '<w:b/><w:sz w:val="24"/><w:color w:val="4F3DA8"/>', '<w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/>') + '</w:styles>';
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
    ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escX(title || '')}</dc:title><dc:creator>${escX(S.name || 'Kairos')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['word/document.xml', doc], ['word/styles.xml', styles]
  ];
  return new Blob(zipStore(files), { type: FILE_MIME.docx });
}
// contenuto (Markdown o grezzo) → file del formato chiesto
function buildFile(name, content) {
  const ext = fileExt(name), title = (/^#\s+(.+)$/m.exec(content)?.[1] || name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')).replace(/[*_`#]/g, '').trim();
  if (ext === 'pdf') return mdToPdf(content, title);
  if (ext === 'docx') return mdToDocx(content, title);
  if (ext === 'html' || ext === 'htm') return new Blob([/^\s*<!doctype|^\s*<html/i.test(content) ? content : mdToHtml(content, title)], { type: 'text/html' });
  if (ext === 'txt') return new Blob([mdToTxt(content)], { type: 'text/plain;charset=utf-8' });
  return new Blob([content.endsWith('\n') ? content : content + '\n'], { type: (FILE_MIME[ext] || 'text/plain') + ';charset=utf-8' });
}

/* --- cartella autorizzata (File System Access), ricordata tra una visita e l'altra --- */
const fsx = { dir: undefined };
const fsDb = () => new Promise((ok, ko) => { const r = indexedDB.open('kairos-fs', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function fsStore(v) { const db = await fsDb(); return new Promise((ok, ko) => { const tx = db.transaction('h', 'readwrite'); v ? tx.objectStore('h').put(v, 'dir') : tx.objectStore('h').delete('dir'); tx.oncomplete = () => ok(); tx.onerror = () => ko(tx.error); }); }
async function fsLoad() {
  if (fsx.dir !== undefined) return fsx.dir;
  try { const db = await fsDb(); fsx.dir = await new Promise(ok => { const r = db.transaction('h').objectStore('h').get('dir'); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); }
  catch { fsx.dir = null; }
  return fsx.dir;
}
const fsCan = () => typeof window.showDirectoryPicker === 'function';
async function fsPerm(d, ask) {
  const o = { mode: 'readwrite' };
  try { if (await d.queryPermission(o) === 'granted') return true; if (ask) return await d.requestPermission(o) === 'granted'; } catch (e) { warn('file', 'permesso non verificabile', e.message); }
  return false;
}
// sceglie (o richiede) la cartella: va chiamata da un tocco dell'utente
async function fsPick() {
  const d = await window.showDirectoryPicker({ id: 'kairos-files', mode: 'readwrite', startIn: 'documents' });
  if (!await fsPerm(d, true)) throw new Error('permesso di scrittura negato');
  fsx.dir = d; await fsStore(d).catch(e => warn('file', 'cartella non ricordata', e.message));
  dbg('file', 'cartella autorizzata', d.name); fsStatus();
  return d;
}
async function fsWrite(d, name, blob) {
  // non sovrascrive: "nota.md", poi "nota (2).md"…
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  let final = name;
  for (let k = 2; k < 100; k++) { try { await d.getFileHandle(final); final = `${stem} (${k})${ext}`; } catch { break; } }
  const fh = await d.getFileHandle(final, { create: true }), w = await fh.createWritable();
  await w.write(blob); await w.close();
  return final;
}
function fsDownload(name, blob) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/* salva il file: cartella già autorizzata → subito; altrimenti, se c'è un tocco recente, chiede il permesso;
   se no lancia 'tap' e il chiamante mostra un pulsante. Senza cartelle (iPhone, Android): download */
async function saveFile(name, blob, gesture = false) {
  if (fsCan()) {
    const d = await fsLoad();
    if (d && await fsPerm(d, gesture)) return { name: await fsWrite(d, name, blob), where: `nella cartella «${d.name}»` };
    if (gesture) { const nd = d && await fsPerm(d, true) ? d : await fsPick(); return { name: await fsWrite(nd, name, blob), where: `nella cartella «${nd.name}»` }; }
    const e = new Error('serve un tocco per autorizzare la cartella'); e.code = 'tap'; throw e;
  }
  if (gesture && navigator.canShare?.({ files: [new File([blob], name, { type: blob.type })] }) && /iP(hone|ad|od)/.test(navigator.userAgent)) {
    await navigator.share({ files: [new File([blob], name, { type: blob.type })], title: name });
    return { name, where: 'con la condivisione (scegli «Salva su File»)' };
  }
  fsDownload(name, blob);
  return { name, where: 'nei download' };
}
function fsStatus() {
  const out = $('fsOut'); if (!out) return;
  if (!fsCan()) { out.textContent = 'Questo browser non permette di scegliere una cartella: i file vengono scaricati (cartella Download) o condivisi.'; return; }
  fsLoad().then(async d => { out.textContent = d ? `Cartella: «${d.name}» — ${await fsPerm(d, false) ? 'permesso di scrittura attivo' : 'il permesso verrà richiesto al prossimo salvataggio'}.` : 'Nessuna cartella scelta: te la chiederò al primo file.'; });
}
$('btnFsPick')?.addEventListener('click', () => fsPick().then(d => toast(`📁 Salverò i file in «${d.name}»`)).catch(e => { if (e.name !== 'AbortError') toast('Cartella non autorizzata: ' + e.message); }));
$('btnFsForget')?.addEventListener('click', async () => { fsx.dir = null; await fsStore(null).catch(() => {}); fsStatus(); toast('Cartella dimenticata'); });
fsStatus();

// il modello scrive il contenuto del file (un giro a parte, senza voce, con molto più spazio)
async function fileContent(req, userText) {
  const ext = fileExt(req.name), doc = FILE_DOCS.has(ext);
  const sys = `Sei ${S.name}, un assistente che scrive file per l'utente. ` + (doc
    ? `Scrivi il contenuto COMPLETO del documento «${req.name}» in Markdown: un titolo con #, sezioni con ## e ###, paragrafi chiari, elenchi puntati o numerati, **grassetto** per i punti chiave, tabelle Markdown quando servono. ` +
      'Scrivi in italiano (salvo richiesta diversa), in modo curato e utile, con tutti i dettagli che servono. '
    : `Scrivi il contenuto COMPLETO e valido del file «${req.name}» (formato ${ext.toUpperCase()}), pronto da salvare così com'è. `) +
    'Rispondi SOLO con il contenuto del file: niente frasi prima o dopo, niente tag tra parentesi quadre, niente ``` attorno a tutto il testo. ' +
    'Se l\'utente chiede un riassunto o un resoconto della conversazione, basati sulla conversazione qui sopra.';
  const hist = history.slice(-20).map(m => ({ role: m.role, content: String(m.content || '').replace(/\[[^\]]*\]/g, '').replace(/\s+\n/g, '\n').trim() })).filter(m => m.content);
  while (hist.length && hist[0].role !== 'user') hist.shift();
  const ask = `Scrivi ora il file «${req.name}».` + (req.about ? ` Contenuto richiesto: ${req.about}.` : '') + (userText ? ` La mia richiesta era: «${userText}».` : '');
  if (hist.length && hist[hist.length - 1].role === 'user') hist[hist.length - 1] = { role: 'user', content: hist[hist.length - 1].content + '\n\n' + ask };
  else hist.push({ role: 'user', content: ask });
  let txt = await callLLM(hist, { system: sys, maxTokens: 6000 });
  txt = String(txt || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const fence = /^```[\w-]*\n([\s\S]*?)\n```\s*$/.exec(txt); if (fence) txt = fence[1];
  if (!txt) throw new Error('il modello non ha scritto niente');
  return txt;
}
const fileJobs = [];
async function writeFileReq(req, userText) {
  const job = { req, t0: Date.now() }; fileJobs.push(job);
  toast(`📝 Scrivo «${req.name}»…`); dbg('file', 'scrivo', req);
  try {
    const content = await fileContent(req, userText);
    const blob = buildFile(req.name, content);
    dbg('file', 'pronto', { nome: req.name, byte: blob.size, ms: Date.now() - job.t0 });
    const done = (r) => {
      toast(`💾 Salvato «${r.name}» ${r.where}`);
      const url = URL.createObjectURL(blob);
      launchCard({ title: `📄 ${r.name} — salvato ${r.where}`, extra: [{ label: 'Apri', primary: true, fn: () => { const w = window.open(url, '_blank'); if (w) w.opener = null; } }] });
      if (S.tts && !busy && !talking && !listening) speakSegments([{ emo: 'orgoglioso', i: .6, text: `Fatto! Ho salvato ${r.name.replace(/\.(\w+)$/, ' in formato $1')} ${r.where.replace(/«|»/g, '')}.` }], { raw: true });
    };
    try { done(await saveFile(req.name, blob, navigator.userActivation?.isActive)); }
    catch (e) {
      // il browser vuole un tocco per dare il permesso alla cartella, oppure la scelta è stata annullata: pulsante
      if (e.code !== 'tap') dbg('file', 'salvataggio non riuscito: chiedo un tocco', e.name + ': ' + e.message);
      launchCard({ title: `📄 «${req.name}» è pronto`, keep: true, extra: [
        { label: 'Salva nella cartella', primary: true, fn: () => saveFile(req.name, blob, true).then(done).catch(err => { if (err.name !== 'AbortError') { toast('Non salvato: ' + err.message); fsDownload(req.name, blob); } }) },
        { label: 'Scarica', fn: () => { fsDownload(req.name, blob); toast(`⬇️ «${req.name}» nei download`); } }] });
      if (S.tts && !busy && !talking) speakSegments([{ emo: 'sereno', i: .6, text: 'Il file è pronto: tocca Salva e scegli la cartella, così ti do il permesso una volta sola.' }], { raw: true });
    }
  } catch (e) {
    warn('file', 'file non scritto', e.message);
    toast(`Non sono riuscito a scrivere «${req.name}»: ${e.message}`);
  } finally { fileJobs.splice(fileJobs.indexOf(job), 1); }
}
const FILE_RULE = () => `FILE: puoi scrivere e salvare file sul dispositivo dell'utente (Markdown, PDF, Word, HTML, testo, CSV, JSON, codice…). ` +
  `Se l'utente ti chiede di scrivere, creare, salvare o esportare un file o un documento, scrivi il tag [file:NOME.ESTENSIONE|cosa deve contenere] ` +
  `(es. [file:lista-spesa.md|lista della spesa per la settimana], [file:lettera-affitto.docx|lettera formale al proprietario per la disdetta], [file:riassunto.pdf|riassunto della nostra conversazione]) ` +
  `e di' solo una frase brevissima (es. "Te lo scrivo subito!"): il contenuto lo scrivi dopo, in un passaggio a parte, e l'app lo salva da sola. ` +
  `Estensioni: .md (predefinita), .pdf, .docx (Word), .html, .txt, .csv (anche per Excel), .json o quella del linguaggio per il codice. Non dire mai che non puoi creare file.\n`;

/* ---------- assistente del telefono: sveglie, timer, promemoria, calendario, chiamate, messaggi, navigazione, torcia ----------
   Il modello usa dei tag ([timer:300|pasta], [sveglia:2026-12-06T07:30|lavoro], [evento:Dentista|2026-12-06T15:00|60|Via Roma 1],
   [chiama:…], [messaggio:whatsapp|…|…], [naviga:…], [torcia:on]…); i comandi più semplici ("timer di 5 minuti", "svegliami alle 7",
   "annulla il timer", "accendi la torcia") vengono riconosciuti anche direttamente nella frase.
   - Sveglie e timer: su Android l'app Orologio del telefono (suonano anche con Kairos chiuso); altrove, o se il browser lo blocca,
     suonano in Kairos (suono, voce, vibrazione e notifica) finché l'app è aperta. I promemoria suonano sempre in Kairos.
   - Calendario: con Google Calendar collegato (Impostazioni → Assistente) aggiunge e legge gli appuntamenti da solo;
     senza, apre il modulo del nuovo evento già compilato (basta toccare Salva).
   Le app esterne si aprono quando Kairos ha finito di parlare; se il browser blocca l'apertura compare un pulsante. */
const pad2 = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const fmtTime = (d) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const fmtWhen = (d) => { const t = new Date(), tm = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
  const same = (a, b) => a.toDateString() === b.toDateString();
  return (same(d, t) ? 'oggi' : same(d, tm) ? 'domani' : d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })) + ' alle ' + fmtTime(d); };
const fmtDur = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return [h && `${h} ${h === 1 ? 'ora' : 'ore'}`, m && `${m} ${m === 1 ? 'minuto' : 'minuti'}`, x && !h && `${x} ${x === 1 ? 'secondo' : 'secondi'}`].filter(Boolean).join(' e ') || '0 secondi'; };
// "300", "5m", "1h30m", "00:05:00", "5 minuti" → secondi
function parseDur(x) {
  x = String(x || '').toLowerCase().trim();
  if (/^\d+(\.\d+)?$/.test(x)) return +x;
  let m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(x);
  if (m) return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
  let s = 0, any = false;
  for (const [, n, u] of x.matchAll(/(\d+(?:[.,]\d+)?)\s*(h|ore|ora|m|min|minuti|minuto|s|sec|secondi|secondo)\b/g)) { any = true; const v = +n.replace(',', '.'); s += /^h|^or/.test(u) ? v * 3600 : /^m/.test(u) ? v * 60 : v; }
  return any ? s : NaN;
}
// "2026-12-06T07:30", "07:30" (la prossima volta che capita), "+600" → Date
function parseWhen(x) {
  x = String(x || '').trim();
  if (/^\+\d+$/.test(x)) return new Date(Date.now() + +x.slice(1) * 1000);
  let m = /^(\d{1,2})[:.](\d{2})$/.exec(x);
  if (m) { const d = new Date(); d.setHours(+m[1], +m[2], 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return d; }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x)) { const d = new Date(x.replace(/Z$|[+-]\d{2}:?\d{2}$/, '').slice(0, 19)); return isNaN(d) ? null : d; }
  if (/^\d{4}-\d{2}-\d{2}$/.test(x)) { const d = new Date(x + 'T09:00'); return isNaN(d) ? null : d; }
  return null;
}
const NUMW = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, quindici: 15, venti: 20, venticinque: 25, trenta: 30, quaranta: 40, quarantacinque: 45, cinquanta: 50, sessanta: 60, novanta: 90 };
const numOf = (w) => /^\d+$/.test(w) ? +w : NUMW[w] ?? NaN;

/* --- sveglie, timer e promemoria che suonano in Kairos --- */
const clock = { items: store.get('kairos.clock', []), ring: null, beep: 0, chip: null };
const clockSave = () => store.set('kairos.clock', clock.items);
const NUMRX = String.raw`(\d+|un|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|quindici|venti|venticinque|trenta|quaranta|quarantacinque|cinquanta|sessanta|novanta|mezz)`;
function clockAdd(kind, at, label, dur) {
  const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind, at: +at, label: (label || '').slice(0, 80), dur: dur || 0 };
  clock.items.push(it); clock.items.sort((a, b) => a.at - b.at); clockSave(); clockChip();
  dbg('telefono', `${kind} in Kairos`, { quando: new Date(it.at).toLocaleString('it-IT'), etichetta: it.label });
  if (window.Notification && Notification.permission === 'default') { try { Notification.requestPermission(); } catch {} }
  return it;
}
function clockCancel(kind) {
  const before = clock.items.length;
  clock.items = kind === 'tutto' ? [] : clock.items.filter(x => x.kind !== kind);
  clockSave(); clockChip();
  return before - clock.items.length;
}
const clockDesc = (x) => x.kind === 'timer' ? `timer di ${fmtDur(x.dur)}${x.label ? ' (' + x.label + ')' : ''}, suona alle ${fmtTime(new Date(x.at))}` : `${x.kind} ${fmtWhen(new Date(x.at))}${x.label ? ': ' + x.label : ''}`;
// per il modello: cosa è attivo ora ("quanto manca al timer?")
const clockCtx = () => clock.items.length ? ' Timer, sveglie e promemoria attivi in Kairos: ' + clock.items.map(x => clockDesc(x) + (x.kind === 'timer' ? ` (mancano ${fmtDur((x.at - Date.now()) / 1000)})` : '')).join('; ') + '.' : '';
function clockChip() {
  let c = clock.chip;
  if (!c) { c = clock.chip = document.createElement('button'); c.type = 'button'; c.className = 'clock-chip'; c.addEventListener('click', clockList); document.body.appendChild(c); }
  const n = clock.items[0];
  c.hidden = !n;
  if (!n) return;
  const left = Math.max(0, (n.at - Date.now()) / 1000);
  c.textContent = (n.kind === 'timer' ? '⏱ ' : n.kind === 'sveglia' ? '⏰ ' : '🔔 ') + (left < 3600 ? `${Math.floor(left / 60)}:${pad2(Math.floor(left % 60))}` : fmtTime(new Date(n.at))) + (clock.items.length > 1 ? ` +${clock.items.length - 1}` : '');
}
function clockList() {
  activity();
  launchCard({ label: '', what: '', title: clock.items.length ? 'Attivi in Kairos' : 'Niente di attivo',
    extra: clock.items.map(x => ({ label: '✕ ' + clockDesc(x).slice(0, 60), fn: () => { clock.items = clock.items.filter(y => y.id !== x.id); clockSave(); clockChip(); toast('Annullato.'); } })) });
}
function clockTick() {
  const now = Date.now();
  clockChip();
  if (clock.ring) return;
  const due = clock.items.find(x => x.at <= now);
  if (!due) return;
  clock.items = clock.items.filter(x => x !== due); clockSave(); clockChip();
  if (now - due.at > 30 * 60000) { toast(`Mentre eri via: ${clockDesc(due)} (alle ${fmtTime(new Date(due.at))}).`); return; }
  clockRing(due);
}
function beepOnce() {
  ensureAudio(); if (!actx) return;
  const t = actx.currentTime;
  for (let k = 0; k < 3; k++) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = k === 2 ? 1320 : 880;
    g.gain.setValueAtTime(0, t + k * .22); g.gain.linearRampToValueAtTime(.25, t + k * .22 + .02); g.gain.linearRampToValueAtTime(0, t + k * .22 + .18);
    o.connect(g); g.connect(actx.destination); o.start(t + k * .22); o.stop(t + k * .22 + .2);
  }
}
function clockRing(it) {
  clock.ring = it;
  const msg = it.kind === 'timer' ? `Il timer di ${fmtDur(it.dur)} è finito!` : it.kind === 'sveglia' ? `Sveglia! Sono le ${fmtTime(new Date())}.` : 'Promemoria!';
  const full = msg + (it.label ? ' ' + it.label.charAt(0).toUpperCase() + it.label.slice(1) + '.' : '');
  dbg('telefono', 'suona', full);
  if (sleeping) activity();
  abortListening(); stopSpeech();
  setMood(it.kind === 'sveglia' ? 'entusiasta' : 'sorpreso', { temp: 6000, i: .9 });
  let n = 0; beepOnce(); clock.beep = setInterval(() => { if (++n > 90) return clockStop(); if (n % 8 === 4 && S.tts) speakSegments([{ emo: 'entusiasta', i: .8, text: full }], { raw: true }); else beepOnce(); }, 1300);
  try { haptic([500, 250, 500, 250, 500]); } catch {}
  if (document.hidden && window.Notification && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification('Kairos', { body: full, tag: 'kairos-' + it.id, requireInteraction: true, vibrate: [500, 250, 500] })).catch(() => { try { new Notification('Kairos', { body: full }); } catch {} });
  }
  showBubble(full);
  launchCard({ label: '', title: (it.kind === 'timer' ? '⏱ ' : it.kind === 'sveglia' ? '⏰ ' : '🔔 ') + full, keep: true, onClose: () => clockStop(),
    extra: [{ label: 'Ferma', primary: true, fn: () => clockStop() }, { label: 'Rimanda 5 min', fn: () => clockStop(5) }] });
}
function clockStop(snoozeMin) {
  const it = clock.ring; if (!it) return false;
  clearInterval(clock.beep); clock.ring = null; stopSpeech();
  try { haptic(0); } catch {}
  $('launchCard')?.classList.remove('show');
  if (snoozeMin) { clockAdd(it.kind === 'timer' ? 'promemoria' : it.kind, Date.now() + snoozeMin * 60000, it.label); toast(`Rimandato di ${snoozeMin} minuti.`); }
  dbg('telefono', snoozeMin ? 'rimandato' : 'fermato', it.label);
  return true;
}
// mentre suona, "basta", "ok", "rimanda di 10 minuti" lo fermano (senza passare dal modello)
function ringReply(text) {
  if (!clock.ring) return false;
  const t = cmdText(text), m = /(?:rimanda|posticipa|ancora|altri)\D*?(\d+|cinque|dieci|quindici|venti)?\s*minut/.exec(t);
  if (m) { clockStop(numOf(m[1] || '5') || 5); return true; }
  if (/\b(basta|stop|ferma|fermati|spegni|zitto|silenzio|ok|okay|va bene|grazie|sono sveglio|mi sono svegliat|ho sentito|smettila)\b/.test(t)) { clockStop(); setMood('felice', { temp: 2000 }); return true; }
  return false;
}
setInterval(clockTick, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) clockTick(); });

/* --- Orologio del telefono (Android) --- */
const clockOnPhone = () => PLAT === 'and' && S.clockMode !== 'kairos';
function phoneTimer(secs, label) {
  if (!clockOnPhone()) { clockAdd('timer', Date.now() + secs * 1000, label, secs); return; }
  launchLinks({ label: 'Orologio', title: `⏱ Timer di ${fmtDur(secs)}`,
    primary: `intent:#Intent;action=android.intent.action.SET_TIMER;i.android.intent.extra.alarm.LENGTH=${Math.round(secs)};` + (label ? `S.android.intent.extra.alarm.MESSAGE=${enc(label)};` : '') + 'b.android.intent.extra.alarm.SKIP_UI=false;end',
    extra: [{ label: 'Fallo suonare a Kairos', fn: () => { clockAdd('timer', Date.now() + secs * 1000, label, secs); toast('Timer impostato in Kairos.'); } }] });
}
function phoneAlarm(when, label) {
  // l'Orologio di Android imposta la sveglia per la prossima volta che capita quell'ora: oltre le 24 ore suona in Kairos
  if (!clockOnPhone() || when - Date.now() > 24 * 3600000) { clockAdd('sveglia', when, label); return; }
  launchLinks({ label: 'Orologio', title: `⏰ Sveglia ${fmtWhen(when)}`,
    primary: `intent:#Intent;action=android.intent.action.SET_ALARM;i.android.intent.extra.alarm.HOUR=${when.getHours()};i.android.intent.extra.alarm.MINUTES=${when.getMinutes()};` + (label ? `S.android.intent.extra.alarm.MESSAGE=${enc(label)};` : '') + 'b.android.intent.extra.alarm.SKIP_UI=false;end',
    extra: [{ label: 'Falla suonare a Kairos', fn: () => { clockAdd('sveglia', when, label); toast('Sveglia impostata in Kairos.'); } }] });
}

/* --- Google Calendar --- */
const gcal = { tok: store.get('kairos.gtok', null), client: null, pending: null };
const gcalOn = () => !!(S.gClientId || '').trim();
const gcalLive = () => gcalOn() && gcal.tok && gcal.tok.exp > Date.now() + 60000;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return loadGis.p || (loadGis.p = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = res; s.onerror = () => { loadGis.p = null; rej(new Error('Google non raggiungibile')); }; document.head.appendChild(s); }));
}
// va chiamata dentro un tocco (apre la finestra di Google)
async function gcalConnect() {
  if (!gcalOn()) throw new Error('Manca il Client ID di Google (Impostazioni → Assistente).');
  await loadGis();
  return new Promise((res, rej) => {
    const c = google.accounts.oauth2.initTokenClient({ client_id: S.gClientId.trim(), scope: 'https://www.googleapis.com/auth/calendar.events',
      callback: (r) => { if (r.error) return rej(new Error(r.error_description || r.error)); gcal.tok = { t: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 }; store.set('kairos.gtok', gcal.tok); gcalInfo(); res(); },
      error_callback: (e) => rej(new Error(e?.message || e?.type || 'collegamento annullato')) });
    c.requestAccessToken({ prompt: gcal.tok ? '' : 'consent' });
  });
}
async function gcalApi(path, opt = {}) {
  const r = await netFetch('https://www.googleapis.com/calendar/v3/' + path, { ...opt, headers: { authorization: 'Bearer ' + gcal.tok.t, 'content-type': 'application/json', ...(opt.headers || {}) } });
  if (r.status === 401) { gcal.tok = null; store.set('kairos.gtok', null); gcalInfo(); throw new Error('collegamento a Google scaduto'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.message || 'Google Calendar ' + r.status);
  return d;
}
function gcalTemplate(ev) {
  const f = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + enc(ev.title) + `&dates=${f(ev.start)}/${f(ev.end)}&ctz=${enc(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome')}` +
    (ev.location ? '&location=' + enc(ev.location) : '') + (ev.notes ? '&details=' + enc(ev.notes) : '');
}
async function addEvent(ev) {
  dbg('telefono', 'nuovo appuntamento', { titolo: ev.title, inizio: ev.start.toLocaleString('it-IT'), google: gcalLive() });
  const form = { label: 'Google Calendar', title: `📅 ${ev.title}, ${fmtWhen(ev.start)}`, web: gcalTemplate(ev) };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome';
  const insert = () => gcalApi('calendars/primary/events', { method: 'POST', body: JSON.stringify({ summary: ev.title, location: ev.location || undefined, description: ev.notes || undefined,
    start: { dateTime: isoLocal(ev.start) + ':00', timeZone: tz }, end: { dateTime: isoLocal(ev.end) + ':00', timeZone: tz } }) });
  if (gcalLive()) {
    try { await insert(); toast(`📅 Aggiunto a Google Calendar: ${ev.title}, ${fmtWhen(ev.start)}.`); return; }
    catch (err) { warn('telefono', 'Google Calendar non ha aggiunto l\'evento', err.message); }
  }
  if (gcalOn()) {   // collegamento da rinnovare: serve un tocco
    launchCard({ ...form, extra: [{ label: 'Collega Google e aggiungi', primary: true, fn: async () => { try { await gcalConnect(); await insert(); toast(`📅 Aggiunto: ${ev.title}, ${fmtWhen(ev.start)}.`); } catch (err) { toast('Google Calendar: ' + err.message); } } }] });
    return;
  }
  launchLinks(form);   // senza collegamento: modulo già compilato, basta toccare Salva
}
async function agendaCtx(from, to) {
  if (!gcalOn()) return '(Il calendario Google non è collegato: di\' all\'utente che può collegarlo in Impostazioni → Assistente per farti leggere e aggiungere gli appuntamenti.)';
  if (!gcalLive()) return '(Il collegamento a Google Calendar è scaduto: di\' all\'utente di toccare "Collega Google Calendar" in Impostazioni → Assistente.)';
  try {
    const d = await gcalApi(`calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=25&timeMin=${enc(from.toISOString())}&timeMax=${enc(to.toISOString())}`);
    const ev = (d.items || []).map(e => { const s = e.start?.dateTime ? new Date(e.start.dateTime) : null;
      return `- ${s ? fmtWhen(s) : (e.start?.date ? new Date(e.start.date + 'T00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }) + ' (tutto il giorno)' : '')}: ${e.summary || '(senza titolo)'}${e.location ? ' — ' + e.location : ''}`; });
    return `(Appuntamenti nel calendario Google dell'utente dal ${from.toLocaleDateString('it-IT')} al ${to.toLocaleDateString('it-IT')}:\n${ev.length ? ev.join('\n') : 'nessun appuntamento'})`;
  } catch (err) { return `(Non sono riuscito a leggere il calendario: ${err.message}.)`; }
}
function gcalInfo() {
  const o = $('gcalOut'); if (!o) return;
  o.className = 'hint ' + (gcalLive() ? 'ok' : '');
  o.textContent = !gcalOn() ? 'Senza collegamento Kairos apre il modulo del nuovo evento già compilato (tocchi Salva). Con il Client ID li aggiunge e li legge da solo.'
    : gcalLive() ? `Collegato: Kairos può leggere e aggiungere appuntamenti (scade alle ${fmtTime(new Date(gcal.tok.exp))}, poi basta un tocco per rinnovare).` : 'Client ID inserito: tocca "Collega Google Calendar".';
}
const AGENDA_RX = /\b(?:(?:che|quali|quanti)\s+(?:appuntamenti|impegni|eventi|riunioni)\s+(?:ho|abbiamo|ci sono)|cosa\s+ho\s+(?:in agenda|in calendario|da fare|domani|oggi|stasera|stamattina|questa settimana|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)|sono\s+(?:libero|libera|impegnat[oa])|ho\s+(?:impegni|appuntamenti|qualcosa)\b|la\s+mia\s+agenda|il\s+mio\s+calendario|leggi\s+(?:l'agenda|il calendario))/i;
function agendaRange(text) {
  const t = cmdText(text), d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const day = (n) => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + n);
  if (/dopodomani/.test(t)) return [day(2), day(3)];
  if (/domani/.test(t)) return [day(1), day(2)];
  if (/settimana prossima|prossima settimana/.test(t)) return [day(7 - (d0.getDay() + 6) % 7), day(14 - (d0.getDay() + 6) % 7)];
  if (/settimana/.test(t)) return [new Date(), day(7 - (d0.getDay() + 6) % 7)];
  const wd = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'].findIndex(w => t.includes(w) || t.includes(w.replace('ì', 'i')));
  if (wd >= 0) { const n = (wd - d0.getDay() + 7) % 7 || 7; return [day(n), day(n + 1)]; }
  if (/oggi|stasera|stamattina|pomeriggio/.test(t)) return [new Date(), day(1)];
  return [new Date(), day(7)];
}

/* --- chiamate, messaggi, navigazione --- */
const telOf = (x) => { const n = String(x || '').replace(/[^\d+]/g, ''); return n.replace(/\D/g, '').length >= 5 ? n : ''; };
const mailOf = (x) => /\S+@\S+\.\S+/.test(x || '') ? String(x).trim() : '';
// rubrica (Chrome per Android): serve un tocco
async function pickContact(props) {
  if (!navigator.contacts?.select) throw new Error('la rubrica non è accessibile da questo browser');
  const r = await navigator.contacts.select(props, { multiple: false });
  return r?.[0] || null;
}
function callTo(who) {
  const n = telOf(who);
  dbg('telefono', 'chiamata', who);
  if (n) return launchLinks({ label: 'Telefono', title: `📞 Chiamo ${who}`, primary: 'tel:' + n });
  // rubrica di Kairos: "mamma", "Marco Rossi", "Luca al cellulare"
  const pref = /cellulare/.test(who) ? 'cellulare' : /\bcasa\b/.test(who) ? 'casa' : /lavoro|ufficio/.test(who) ? 'lavoro' : '';
  const found = findContact(who);
  if (found.length === 1) { const c = found[0]; dbg('telefono', 'contatto trovato', c.n); return launchLinks({ label: 'Telefono', title: `📞 Chiamo ${c.n}`, primary: 'tel:' + telOf(bestTel(c, pref)) }); }
  if (found.length > 1) return launchCard({ label: '', title: `📞 Quale ${who}?`, keep: true, extra: found.map(c => ({ label: c.n, fn: () => { location.href = 'tel:' + telOf(bestTel(c, pref)); } })) });
  if (contacts.length) toast(`Non trovo “${who}” tra i ${contacts.length} contatti di Kairos.`);
  if (navigator.contacts?.select) return launchCard({ label: '', title: `📞 Chiamare ${who}?`, extra: [{ label: `Scegli ${who} dalla rubrica`, primary: true, fn: async () => { try { const c = await pickContact(['name', 'tel']); const t = telOf(c?.tel?.[0]); if (t) location.href = 'tel:' + t; else toast('Nessun numero per questo contatto.'); } catch (err) { toast(err.message); } } }] });
  toast(contacts.length ? `Non trovo ${who}: dimmi il numero, oppure ti apro il telefono.` : `Per chiamare per nome importa i contatti in Impostazioni → Assistente. Intanto ti apro il telefono.`);
  launchLinks({ label: 'Telefono', title: '📞 Telefono', primary: 'tel:' });
}
/* numero per WhatsApp: solo cifre e con il prefisso internazionale ("333 123 4567" → 393331234567).
   Senza prefisso WhatsApp non trova la chat ("il numero non è su WhatsApp"). */
const CC = { IT: '39', CH: '41', SM: '378', VA: '39', FR: '33', DE: '49', AT: '43', ES: '34', PT: '351', GB: '44', IE: '353', US: '1', CA: '1', BE: '32', NL: '31', BR: '55', AR: '54', MX: '52' };
function waNum(x) {
  let n = String(x || '').replace(/[^\d+]/g, '');
  if (!n) return '';
  if (n.startsWith('+')) return n.slice(1).replace(/\D/g, '');
  n = n.replace(/\D/g, '');
  if (n.startsWith('00')) return n.slice(2);
  const cc = CC[((S.lang || 'it-IT').split('-')[1] || 'IT').toUpperCase()] || '39';
  if (cc === '39') return n.startsWith('39') && n.length >= 11 ? n : '39' + n;   // in Italia lo 0 dei fissi resta (06…, 02…)
  return cc + n.replace(/^0/, '');
}
// WhatsApp aperto direttamente nella chat del destinatario con il testo già scritto: resta solo da toccare Invia
// (nessuna app web, né i link di WhatsApp, può premere Invia al posto dell'utente)
function waLinks(num, t) {
  const q = `${num ? 'phone=' + num + '&' : ''}text=${t}`, web = `https://wa.me/${num}?text=${t}`;
  if (PLAT === 'and') return { primary: `intent://send?${q}#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=${enc(web)};end`, web };
  if (PLAT === 'ios') return { primary: `whatsapp://send?${q}`, web };
  return { primary: null, web: `https://web.whatsapp.com/send?${q}` };
}
function messageTo(ch, who, text, subject) {
  ch = (ch || 'whatsapp').toLowerCase();
  const wa = !/mail|posta|sms|messaggi|telegram/.test(ch);
  let name = who;
  if (who && !telOf(who) && !mailOf(who) && !/mail|posta|telegram/.test(ch)) {
    const f = findContact(who);
    if (f.length === 1) { dbg('telefono', 'contatto trovato', f[0].n); name = f[0].n; who = bestTel(f[0]); }
    else if (f.length > 1) {
      // più contatti con quel nome: un tocco per scegliere e si apre la chat giusta
      return launchCard({ label: '', title: `✉️ A quale ${who}?`, keep: true, extra: f.map(c => ({ label: c.n, fn: () => messageTo(ch, bestTel(c), text, subject) })) });
    }
    else if (wa) {
      // non è tra i contatti di Kairos: apriamo comunque WhatsApp con il testo pronto, la chat la sceglie l'utente
      toast(contacts.length ? `Non trovo “${who}” tra i contatti di Kairos: scegli la chat in WhatsApp.` : `Per scrivere direttamente a ${who} importa i contatti in Impostazioni → Assistente. Intanto apro WhatsApp con il messaggio pronto.`);
      warn('telefono', 'destinatario WhatsApp non trovato tra i contatti', who);
      who = '';
    }
  }
  const n = telOf(who), mail = mailOf(who), t = enc(text || '');
  dbg('telefono', 'messaggio', { canale: ch, a: who, testo: (text || '').slice(0, 60) });
  const mobile = PLAT === 'and' || PLAT === 'ios';
  let L;
  if (/mail|posta/.test(ch)) L = { label: 'Email', primary: `mailto:${mail}?subject=${enc(subject || '')}&body=${t}` };
  else if (/sms|messaggi/.test(ch)) L = { label: 'Messaggi', primary: `sms:${n}?&body=${t}` };
  else if (/telegram/.test(ch)) L = { label: 'Telegram', primary: mobile ? `tg://msg?text=${t}` : null, web: `https://t.me/share/url?url=%20&text=${t}` };
  else L = { label: 'WhatsApp', ...waLinks(waNum(n), t) };
  L.title = `✉️ ${L.label}${name ? ' a ' + name : ''}: “${(text || '').slice(0, 60)}”${wa ? ' — tocca Invia' : ''}`;
  if (wa) dbg('telefono', 'apro la chat WhatsApp', { numero: waNum(n) || '(scegli in WhatsApp)' });
  // destinatario per nome (email): su Android si può scegliere dalla rubrica, altrove lo sceglie l'utente nell'app
  if (who && !n && !mail && navigator.contacts?.select && !/telegram/.test(ch)) {
    const isMail = /mail|posta/.test(ch);
    return launchCard({ ...L, extra: [{ label: `Scegli ${who} dalla rubrica`, primary: true, fn: async () => { try {
      const c = await pickContact(isMail ? ['name', 'email'] : ['name', 'tel']);
      if (c) messageTo(ch, isMail ? c.email?.[0] : c.tel?.[0], text, subject);
    } catch (err) { toast(err.message); } } }] });
  }
  launchLinks(L);
}
function navigateTo(dest) {
  const q = enc(dest);
  dbg('telefono', 'navigazione', dest);
  launchLinks({ label: 'Mappe', title: `🧭 Portami a ${dest}`,
    primary: PLAT === 'and' ? `intent:q=${q}#Intent;scheme=google.navigation;package=com.google.android.apps.maps;end` : PLAT === 'ios' ? `maps://?daddr=${q}` : null,
    web: `https://www.google.com/maps/dir/?api=1&destination=${q}` });
}
/* --- torcia (Chrome per Android: il flash della fotocamera posteriore resta acceso finché Kairos è aperto) --- */
const torch = { stream: null };
async function torchSet(on) {
  dbg('telefono', 'torcia', on ? 'accendi' : 'spegni');
  if (!on) { torch.stream?.getTracks().forEach(t => t.stop()); torch.stream = null; return true; }
  try {
    if (!torch.stream) torch.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: 'environment' } } });
    const tr = torch.stream.getVideoTracks()[0];
    if (!tr.getCapabilities?.().torch) throw new Error('questo dispositivo o browser non permette di accendere il flash');
    await tr.applyConstraints({ advanced: [{ torch: true }] });
    return true;
  } catch (err) {
    torch.stream?.getTracks().forEach(t => t.stop()); torch.stream = null;
    toast('Torcia: ' + (/NotAllowed/.test(err.name) ? 'serve il permesso della fotocamera' : err.message) + (IOS ? ' (su iPhone apri il Centro di Controllo)' : ''));
    return false;
  }
}

/* --- riconoscimento diretto nella frase (se il modello si dimentica il tag) --- */
function detectPhone(text) {
  const t = cmdText(text).replace(/mezz'ora|mezzora/g, '30 minuti').replace(/un'ora/g, '1 ora');
  let m;
  if ((m = /\b(accendi|attiva|spegni|disattiva|togli)\s+(?:la\s+|il\s+)?(torcia|flash|luce del telefono)\b/.exec(t))) return { type: 'torcia', on: /accendi|attiva/.test(m[1]) };
  // "chiama mamma", "telefona a Marco", "fai una chiamata a Luca" (non "come si chiama…", non "chiamami tra 10 minuti")
  if ((m = /(?:^|[^\p{L}])(?<!(?:si|ti|mi|ci|lo|la) )(?:chiama|telefona(?: a| ad)?|fai (?:una )?(?:chiamata|telefonata) (?:a|ad)|chiamare|videochiama)\s+(?!tra\b|fra\b|dopo\b|più tardi\b|questa\b|questo\b)(.+)$/u.exec(t))) {
    const who = m[1].replace(/[?!.…]+$/, '').replace(/\b(?:subito|adesso|ora|per favore|grazie)\b/g, ' ').replace(/^(?:il numero |al numero |il |la |lo |mio |mia |a |ad |al |alla |allo )+/, '').replace(/\s+/g, ' ').trim();
    if (who && who.split(' ').length <= 5) return { type: 'chiama', who };
  }
  // "manda un messaggio WhatsApp a Marco che arrivo tra 10 minuti", "scrivi a Giulia su WhatsApp: ci vediamo alle 8"
  if (/whats\s?app|wapp/.test(t)) {
    const raw = (text || '').replace(/[“”"«»]/g, '');
    m = /(?:manda|mandare|invia|inviare|scrivi|scrivere|messaggia)\b(?:\s+(?:un|il)\s+(?:messaggio|whats\s?app|vocale))?(?:\s+(?:su|con|via)\s+whats\s?app|\s+whats\s?app)?\s+(?:(?:alla|allo|alle|ai|ad|al|a)\s+|all')(.+?)(?:\s+(?:su|con|via)\s+whats\s?app)?\s*(?::|,|\s+(?:che dice|che|dicendo|dicendogli|dicendole|con scritto|scrivendo|per dir(?:gli|le|e)(?: che)?))\s+(.+)$/i.exec(raw);
    if (m) {
      const who = m[1].replace(/^(?:il |la |lo |mio |mia )+/i, '').replace(/\s+(?:su|con|via)\s+whats\s?app$/i, '').trim();
      const body = m[2].replace(/^(?:che\s+)/i, '').trim();
      if (who && who.split(/\s+/).length <= 4 && body) return { type: 'messaggio', ch: 'whatsapp', who, text: body.charAt(0).toUpperCase() + body.slice(1) };
    }
  }
  if ((m = /\b(?:annulla|cancella|elimina|togli|disattiva|ferma|stoppa)\s+(?:il\s+|la\s+|i\s+|le\s+|tutt[ie]\s+(?:i\s+|le\s+)?)?(timer|sveglia|sveglie|promemoria)\b/.exec(t))) return { type: 'annulla', what: m[1].startsWith('svegli') ? 'sveglia' : m[1] };
  const dur = () => { let s = 0, any = false; for (const [, n, u] of t.matchAll(new RegExp(NUMRX + String.raw`\s*(?:'|di\s+)?\s*(secondi|secondo|minuti|minuto|min|ore|ora)\b`, 'g'))) { const v = n === 'mezz' ? .5 : numOf(n); if (isNaN(v)) continue; any = true; s += /^s/.test(u) ? v : /^m/.test(u) ? v * 60 : v * 3600; } return any ? s : 0; };
  if (/\b(timer|conto alla rovescia|countdown)\b/.test(t) && !/\b(quanto manca|quanto tempo|a che punto)\b/.test(t)) {
    const s = dur(); if (s) { const lab = (/\bper\s+(?:la|il|le|i|lo)?\s*([\p{L} ]{3,30})$/u.exec(t) || [])[1] || ''; return { type: 'timer', secs: s, label: lab.trim() }; }
  }
  if ((m = /\b(?:avvisami|ricordami|chiamami|dimmelo|fammi sapere)\s+(?:tra|fra)\s+/.exec(t))) { const s = dur(); if (s) return { type: 'promemoria', when: new Date(Date.now() + s * 1000), label: (/\b(?:di|che)\s+(.{3,60})$/.exec(t.slice(m.index)) || [])[1] || '' }; }
  if (/\b(sveglia|svegliami)\b/.test(t)) {
    if ((m = /\b(?:tra|fra)\s+/.exec(t))) { const s = dur(); if (s) return { type: 'sveglia', when: new Date(Date.now() + s * 1000) }; }
    if ((m = /\b(?:alle|per le|all')\s*(\d{1,2})(?:[:.](\d{2})|\s+e\s+(mezza|un quarto|tre quarti|\d{1,2}))?/.exec(t))) {
      let h = +m[1], mi = m[2] ? +m[2] : m[3] === 'mezza' ? 30 : m[3] === 'un quarto' ? 15 : m[3] === 'tre quarti' ? 45 : m[3] ? +m[3] : 0;
      if (/\b(?:di sera|stasera|del pomeriggio|di pomeriggio)\b/.test(t) && h < 12) h += 12;
      const d = new Date(); d.setHours(h, mi, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1);
      if (/\bdomani\b/.test(t) && d.toDateString() === new Date().toDateString()) d.setDate(d.getDate() + 1);
      return { type: 'sveglia', when: d };
    }
  }
  return null;
}
// dai tag del modello
const PHONE_TAG = /^\[\s*(timer|sveglia|promemoria|ricordami|evento|appuntamento|calendario|agenda|annulla|chiama|telefona|messaggio|scrivi|naviga|portami|indicazioni|torcia)\s*(?:[:=]\s*([^\]]*))?\]$/i;
function phoneOfTag(whole) {
  const m = PHONE_TAG.exec(whole); if (!m) return null;
  const k = m[1].toLowerCase(), a = (m[2] || '').split('|').map(x => x.trim());
  if (k === 'timer') { const s = parseDur(a[0]); return s > 0 ? { type: 'timer', secs: s, label: a[1] || '' } : null; }
  if (k === 'sveglia' || k === 'promemoria' || k === 'ricordami') { const w = parseWhen(a[0]); return w ? { type: k === 'sveglia' ? 'sveglia' : 'promemoria', when: w, label: a[1] || '' } : null; }
  if (k === 'evento' || k === 'appuntamento' || k === 'calendario') {
    const st = parseWhen(a[1]); if (!a[0] || !st) return null;
    const en = parseWhen(a[2]) || new Date(+st + (parseDur(a[2]) ? (/[a-z:]/i.test(a[2]) ? parseDur(a[2]) * 1000 : +a[2] * 60000) : 3600000));
    return { type: 'evento', ev: { title: a[0], start: st, end: en > st ? en : new Date(+st + 3600000), location: a[3] || '', notes: a[4] || '' } };
  }
  if (k === 'agenda') { const f = parseWhen(a[0]), t = parseWhen(a[1]); const d0 = new Date(); return { type: 'agenda', from: f || d0, to: t ? new Date(+t + 86400000) : new Date(+(f || d0) + 7 * 86400000) }; }
  if (k === 'annulla') return { type: 'annulla', what: /svegli/.test(a[0]) ? 'sveglia' : /promem/.test(a[0]) ? 'promemoria' : /tutt/.test(a[0]) ? 'tutto' : 'timer' };
  if (k === 'chiama' || k === 'telefona') return a[0] ? { type: 'chiama', who: a[0] } : null;
  if (k === 'messaggio' || k === 'scrivi') return { type: 'messaggio', ch: a[0], who: a[1] || '', text: a[2] || '', subject: a[3] || '' };
  if (k === 'naviga' || k === 'portami' || k === 'indicazioni') return a[0] ? { type: 'naviga', dest: a[0] } : null;
  if (k === 'torcia') return { type: 'torcia', on: !/off|spegn|no/i.test(a[0] || 'on') };
  return null;
}
// esegue: le cose interne subito, le app esterne a fine risposta (chi chiama decide quando)
async function runPhone(p) {
  switch (p.type) {
    case 'timer': return phoneTimer(p.secs, p.label);
    case 'sveglia': return phoneAlarm(p.when, p.label);
    case 'promemoria': clockAdd('promemoria', p.when, p.label); toast(`🔔 Promemoria ${fmtWhen(p.when)}${p.label ? ': ' + p.label : ''}`); return;
    case 'annulla': { const n = clockCancel(p.what); toast(n ? `Annullat${n > 1 ? 'i' : 'o'} ${n} ${p.what === 'tutto' ? 'elementi' : p.what}.` : PLAT === 'and' && clockOnPhone() ? 'In Kairos non c\'è niente da annullare: se era sull\'Orologio, annullalo lì.' : 'Non c\'era niente da annullare.');
      if (!n && clockOnPhone()) launchApp({ app: 'Orologio' }); return; }
    case 'evento': return addEvent(p.ev);
    case 'chiama': return callTo(p.who);
    case 'messaggio': return messageTo(p.ch, p.who, p.text, p.subject);
    case 'naviga': return navigateTo(p.dest);
    case 'torcia': return torchSet(p.on);
  }
}
const PHONE_LATE = new Set(['timer', 'sveglia', 'evento', 'chiama', 'messaggio', 'naviga', 'annulla']);   // aprono altre app: dopo aver parlato
const PHONE_RULE = () => `TELEFONO E AGENDA: puoi impostare timer, sveglie e promemoria, gestire gli appuntamenti, chiamare, mandare messaggi, avviare la navigazione e accendere la torcia. ` +
  `Metti il tag giusto e di' una frase brevissima di conferma con il dettaglio (es. "Fatto, timer di 10 minuti per la pasta!"). Per le date usa l'ora attuale che ricevi (formato ISO locale AAAA-MM-GGTHH:MM). Tag: ` +
  `[timer:SECONDI|etichetta] (es. [timer:600|pasta]); [sveglia:AAAA-MM-GGTHH:MM|etichetta]; [promemoria:AAAA-MM-GGTHH:MM|cosa ricordare]; [annulla:timer|sveglia|promemoria|tutto]; ` +
  `[evento:TITOLO|INIZIO AAAA-MM-GGTHH:MM|DURATA IN MINUTI o FINE|LUOGO|NOTE] per aggiungere un appuntamento al calendario Google (es. [evento:Dentista|2026-12-09T15:00|60|Via Roma 3]); ` +
  `[agenda:AAAA-MM-GG|AAAA-MM-GG] per leggere gli appuntamenti di quei giorni (te li manda l'app); [chiama:NUMERO o NOME]; [messaggio:whatsapp|sms|email|DESTINATARIO|TESTO] (destinatario vuoto se non lo dice; scrivi il TESTO esattamente come va mandato, in prima persona dell'utente, senza virgolette: l'app apre WhatsApp nella chat del destinatario con il testo già scritto e l'utente tocca Invia, quindi di' "Ti apro WhatsApp con il messaggio per Marco, tocca Invia" e non "inviato"; se manca il testo chiedilo prima); ` +
  `[naviga:DESTINAZIONE]; [torcia:on] / [torcia:off]. Per Wi-Fi, Bluetooth, volume, luminosità, modalità aereo e simili usa [apri:Wi-Fi] ecc.: si apre il pannello e l'utente tocca l'interruttore (le app web non possono cambiarli da sole). ` +
  `Se manca un dato essenziale (l'ora della sveglia, il giorno dell'appuntamento) chiedilo invece di inventarlo. Non dire mai che non puoi farlo.\n`;


/* ---------- controllo di Spotify ----------
   "pausa", "avanti", "prossima canzone", "canzone precedente", "riprendi la musica", "volume della musica al 30",
   "riproduzione casuale", "ripeti questa canzone", "che canzone è?" (se Spotify sta suonando) e "metti i Queen"
   direttamente sul dispositivo in cui Spotify è aperto (telefono, computer, cassa), senza aprire l'app.
   Usa la Web API di Spotify: serve Spotify Premium e un Client ID gratuito (developer.spotify.com), collegato
   una volta in Impostazioni → Assistente (accesso con PKCE: nessun segreto nell'app, il collegamento si rinnova da solo).
   Senza collegamento i comandi lo dicono; "metti …" continua ad aprire l'app con la ricerca pronta. */
const SP_SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
const sp = { tok: store.get('kairos.sptok', null) };
const spOn = () => !!(S.spClientId || '').trim();
const spLinked = () => spOn() && !!sp.tok?.refresh;
const spRedirect = () => location.origin + location.pathname.replace(/index\.html$/, '');
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function spConnect() {
  if (!spOn()) throw new Error('manca il Client ID di Spotify');
  const ver = b64url(crypto.getRandomValues(new Uint8Array(48))), state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  const chal = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
  sessionStorage.setItem('kairos.spAuth', JSON.stringify({ ver, state }));
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: S.spClientId.trim(), response_type: 'code', redirect_uri: spRedirect(),
    code_challenge_method: 'S256', code_challenge: chal, scope: SP_SCOPES, state }).toString();
}
async function spToken(params) {
  const r = await netFetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: S.spClientId.trim(), ...params }).toString() });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error_description || d.error || 'Spotify ' + r.status);
  sp.tok = { t: d.access_token, exp: Date.now() + (+d.expires_in || 3600) * 1000, refresh: d.refresh_token || sp.tok?.refresh };
  store.set('kairos.sptok', sp.tok); spInfo();
}
// ritorno dalla pagina di Spotify con ?code=…
async function spReturn() {
  const u = new URL(location.href), code = u.searchParams.get('code'), st = u.searchParams.get('state'), err = u.searchParams.get('error');
  const saved = JSON.parse(sessionStorage.getItem('kairos.spAuth') || 'null');
  if (!saved || (!code && !err) || st !== saved.state) return;
  sessionStorage.removeItem('kairos.spAuth');
  window.history.replaceState(null, '', spRedirect() + u.hash);
  if (err) { toast('Spotify: collegamento annullato (' + err + ').'); return; }
  try { await spToken({ grant_type: 'authorization_code', code, redirect_uri: spRedirect(), code_verifier: saved.ver }); toast('🎵 Spotify collegato: ora puoi dirmi "pausa", "avanti", "metti…"'); }
  catch (e) { toast('Spotify: ' + e.message); }
}
function spErr(msg, code) { const e = new Error(msg); e.code = code; return e; }
async function spApi(path, opt = {}) {
  if (!spLinked()) throw spErr('Spotify non è collegato', 'link');
  if (!sp.tok.t || sp.tok.exp < Date.now() + 30000) await spToken({ grant_type: 'refresh_token', refresh_token: sp.tok.refresh }).catch(e => { if (/invalid_grant|revoked/i.test(e.message)) { sp.tok = null; store.set('kairos.sptok', null); spInfo(); throw spErr('il collegamento a Spotify è scaduto', 'link'); } throw e; });
  const r = await netFetch('https://api.spotify.com/v1/' + path, { ...opt, headers: { authorization: 'Bearer ' + sp.tok.t, ...(opt.body ? { 'content-type': 'application/json' } : {}) }, signal: AbortSignal.timeout?.(8000) });
  if (r.status === 204 || r.status === 202) return null;
  const d = await r.json().catch(() => null);
  if (r.ok) return d;
  const reason = d?.error?.reason || '', m = d?.error?.message || 'errore ' + r.status;
  if (r.status === 401) { sp.tok.exp = 0; store.set('kairos.sptok', sp.tok); throw spErr('Spotify ha rifiutato l\'accesso: ricollegalo', 'link'); }
  if (r.status === 404 || reason === 'NO_ACTIVE_DEVICE') throw spErr('nessun dispositivo Spotify attivo', 'device');
  if (reason === 'PREMIUM_REQUIRED' || /premium/i.test(m)) throw spErr('per comandare Spotify serve un account Premium', 'premium');
  if (r.status === 403 && /restriction|disallow/i.test(m + reason)) throw spErr('Spotify non permette questo comando adesso', 'denied');
  throw spErr('Spotify: ' + m, 'other');
}
// senza dispositivo attivo: usiamo l'ultimo disponibile (es. l'app aperta in background)
async function spWithDevice(fn) {
  try { return await fn(''); }
  catch (e) {
    if (e.code !== 'device') throw e;
    const d = await spApi('me/player/devices'), dev = (d?.devices || []).find(x => !x.is_restricted);
    if (!dev) throw e;
    dbg('spotify', 'uso il dispositivo', dev.name);
    return fn(dev.id);
  }
}
const dq = (id) => id ? '?device_id=' + enc(id) : '';
const dq2 = (id) => id ? '&device_id=' + enc(id) : '';
async function spNow() {
  const d = await spApi('me/player?additional_types=episode');
  if (!d?.item) return null;
  return { playing: d.is_playing, title: d.item.name, artist: (d.item.artists || []).map(x => x.name).join(', ') || d.item.show?.name || '', album: d.item.album?.name || '', device: d.device?.name || '', volume: d.device?.volume_percent, shuffle: d.shuffle_state, repeat: d.repeat_state };
}
// cosa mettere: brano (con il resto dell'album dopo), artista o playlist, secondo cosa somiglia di più alla richiesta
async function spFind(q) {
  const d = await spApi('search?type=track,artist,playlist&limit=3&market=from_token&q=' + enc(q));
  const nq = normName(q), words = nq.split(' ').filter(w => w.length > 2);
  const cover = (s) => { const n = ' ' + normName(s) + ' '; return words.length ? words.filter(w => n.includes(' ' + w + ' ') || n.includes(w)).length / words.length : 0; };
  const tr = (d?.tracks?.items || [])[0], ar = (d?.artists?.items || [])[0], pl = (d?.playlists?.items || []).filter(Boolean)[0];
  if (ar && normName(ar.name) === nq.replace(/^(?:i |gli |le |la |il |lo )/, '')) return { body: { context_uri: ar.uri }, what: ar.name };
  if (/\b(playlist|musica|canzoni|brani|hit|successi|rilassante|per studiare|da ballare|anni)\b/.test(nq) && pl) return { body: { context_uri: pl.uri }, what: pl.name };
  if (tr && cover(tr.name + ' ' + tr.artists.map(a => a.name).join(' ')) >= .5) return { body: tr.album?.uri ? { context_uri: tr.album.uri, offset: { uri: tr.uri } } : { uris: [tr.uri] }, what: `${tr.name} di ${tr.artists[0]?.name}` };
  if (ar && cover(ar.name) >= .5) return { body: { context_uri: ar.uri }, what: ar.name };
  if (pl) return { body: { context_uri: pl.uri }, what: pl.name };
  if (tr) return { body: { uris: [tr.uri] }, what: `${tr.name} di ${tr.artists[0]?.name}` };
  return null;
}
async function spPlay(q) {
  const f = await spFind(q);
  if (!f) throw spErr(`su Spotify non ho trovato “${q}”`, 'notfound');
  await spWithDevice(id => spApi('me/player/play' + dq(id), { method: 'PUT', body: JSON.stringify(f.body) }));
  return f.what;
}
// esegue un comando; restituisce la frase da mostrare
async function spCmd(c) {
  const vol = async (v) => { const n = await spNow().catch(() => null); const cur = n?.volume ?? 50;
    const to = Math.round(clamp(typeof v === 'string' && /^[+-]/.test(v) ? cur + +v : +v, 0, 100));
    await spWithDevice(id => spApi(`me/player/volume?volume_percent=${to}` + dq2(id), { method: 'PUT' })); return `🔊 Volume di Spotify al ${to}%`; };
  switch (c.cmd) {
    case 'pausa': await spWithDevice(id => spApi('me/player/pause' + dq(id), { method: 'PUT' })); return '⏸ Pausa';
    case 'play': await spWithDevice(id => spApi('me/player/play' + dq(id), { method: 'PUT' })); return '▶ Riprendo';
    case 'avanti': await spWithDevice(id => spApi('me/player/next' + dq(id), { method: 'POST' })); return '⏭ Prossima canzone';
    case 'indietro': await spWithDevice(id => spApi('me/player/previous' + dq(id), { method: 'POST' })); return '⏮ Canzone precedente';
    case 'ricomincia': await spWithDevice(id => spApi('me/player/seek?position_ms=0' + dq2(id), { method: 'PUT' })); return '⏮ Da capo';
    case 'volume': return vol(c.arg);
    case 'casuale': { const on = c.arg !== 'off'; await spWithDevice(id => spApi(`me/player/shuffle?state=${on}` + dq2(id), { method: 'PUT' })); return on ? '🔀 Riproduzione casuale' : '➡ Riproduzione in ordine'; }
    case 'ripeti': { const st = c.arg === 'off' ? 'off' : c.arg === 'tutto' ? 'context' : 'track'; await spWithDevice(id => spApi(`me/player/repeat?state=${st}` + dq2(id), { method: 'PUT' })); return st === 'off' ? '➡ Ripetizione tolta' : st === 'track' ? '🔂 Ripeto questa canzone' : '🔁 Ripeto tutto'; }
    case 'metti': return '🎵 ' + await spPlay(c.arg);
    case 'info': { const n = await spNow(); return n ? `${n.playing ? '♪' : '⏸'} ${n.title} — ${n.artist}` : 'Spotify non sta suonando niente'; }
  }
  throw spErr('comando sconosciuto', 'other');
}
// "pausa", "avanti", "prossima canzone"…: solo frasi brevi che sono chiaramente un comando per la musica
const SP_MUS = String.raw`(?:la |il |questa |questo )?(?:musica|canzone|brano|traccia|pezzo|spotify|riproduzione|playlist|album)`;
const SP_RX = [
  ['pausa', new RegExp(String.raw`^(?:metti(?:la)? in |fai )?pausa(?: ${SP_MUS})?$|^(?:metti in pausa|pausa) ${SP_MUS}$|^(?:ferma|fermami|stoppa|stop|blocca|spegni|interrompi|zittisci) ${SP_MUS}$|^stop musica$`)],
  ['play', new RegExp(String.raw`^(?:riprendi|continua|fai ripartire|rimetti|riattiva|fai partire|play|avvia|accendi) ${SP_MUS}$|^(?:togli (?:la )?pausa|play|riprendi)$`)],
  ['avanti', new RegExp(String.raw`^(?:avanti|salta|skip|next|prossima|successiva|la prossima|la successiva)$|^(?:avanti|salta|skippa|cambia|passa)(?: (?:questa|la|il|questo))? (?:canzone|brano|traccia|pezzo)$|^(?:metti |passa (?:al|alla) |vai (?:al|alla) )?(?:la |il )?(?:prossima|successiva|prossimo|successivo|canzone successiva|brano successivo) ?(?:canzone|brano|traccia|pezzo)?$`)],
  ['indietro', new RegExp(String.raw`^(?:indietro|precedente|torna indietro|quella di prima|la precedente)$|^(?:metti |torna (?:al|alla) |vai (?:al|alla) |rimetti )?(?:la |il |quella |quello )?(?:canzone |brano |traccia |pezzo )?(?:precedente|di prima)$`)],
  ['ricomincia', new RegExp(String.raw`^(?:ricomincia|riparti|rimetti) (?:da capo|dall'inizio|${SP_MUS} da capo|${SP_MUS} dall'inizio)$|^(?:ricomincia|riavvia) ${SP_MUS}$`)],
  ['casuale', /^(?:attiva|metti|accendi) (?:la )?(?:riproduzione )?(?:casuale|shuffle)$|^(?:riproduzione casuale|shuffle)$/],
  ['casuale-off', /^(?:disattiva|togli|spegni) (?:la )?(?:riproduzione )?(?:casuale|shuffle)$/],
  ['ripeti', /^(?:ripeti|metti in loop|loop)(?: (?:questa|la) (?:canzone|brano|traccia))?$/],
  ['ripeti-off', /^(?:togli|disattiva) (?:la )?(?:ripetizione|loop)$/]
];
function detectSpotify(text) {
  const t = cmdText(text).replace(/[?!.…,]+/g, ' ').replace(/^(?:ok |okay |dai |ehi |allora |adesso |ora |puoi |potresti |mi )+/, '').replace(/\s+(?:grazie|subito|adesso|ora|per piacere|su spotify)$/g, '').replace(/\s+/g, ' ').trim();
  // "musica", "canzone", "volume"… nella frase: è di sicuro un comando per la musica (anche senza Spotify collegato)
  const explicit = /\b(?:musica|canzone|brano|traccia|pezzo|spotify|playlist|album|volume|casuale|shuffle|loop)\b/.test(t);
  for (const [k, rx] of SP_RX) if (rx.test(t)) { const [cmd, arg] = k.split('-'); return { cmd, arg: arg || '', explicit }; }
  let m = /^(?:alza|abbassa)(?: (?:un po'?|di poco|molto))? (?:il )?volume (?:della musica|di spotify|della canzone)$/.exec(t);
  if (m) return { explicit: true, cmd: 'volume', arg: /^alza/.test(t) ? (/molto/.test(t) ? '+30' : '+15') : (/molto/.test(t) ? '-30' : '-15') };
  m = /^(?:metti |imposta )?(?:il )?volume (?:della musica |di spotify )?(?:al |a )(\d{1,3})(?: per cento|%)?$/.exec(t);
  if (m) return { explicit: true, cmd: 'volume', arg: m[1] };
  return null;
}
const SP_TAG = /^\[\s*spotify\s*[:=]\s*([^\]|]+?)\s*(?:\|\s*([^\]]*?)\s*)?\]$/i;
function spOfTag(whole) {
  const m = SP_TAG.exec(whole); if (!m) return null;
  const k = normName(m[1]), arg = (m[2] || '').trim();
  const map = { pausa: 'pausa', pause: 'pausa', stop: 'pausa', play: 'play', riprendi: 'play', avanti: 'avanti', next: 'avanti', prossima: 'avanti', indietro: 'indietro', precedente: 'indietro', previous: 'indietro',
    ricomincia: 'ricomincia', volume: 'volume', casuale: 'casuale', shuffle: 'casuale', ripeti: 'ripeti', repeat: 'ripeti', metti: 'metti', cerca: 'metti', info: 'info' };
  const kk = k.split(' ')[0];
  return map[kk] ? { cmd: map[kk], arg: /^(?:off|no|spento|spegni|disattiva)$/i.test(arg) ? 'off' : arg } : null;
}
// in un turno: esegue e risponde subito, senza passare dal modello (la musica non deve aspettare)
async function spQuick(c, text) {
  youSaid.textContent = '“' + text + '”'; input.value = '';
  activity();
  const say = (emo, line, speak) => { setMood(emo, { temp: 1800, i: .7 }); showBubble(line); return speak && S.tts ? speakSegments([{ emo, i: .7, text: line }], { raw: true }) : Promise.resolve(); };
  if (!spLinked()) {
    await say('imbarazzato', spOn() ? 'Collega Spotify in Impostazioni → Assistente e poi lo comando io.' : 'Per comandare Spotify devo collegarmi al tuo account: trovi tutto in Impostazioni → Assistente.', true);
    return;
  }
  try {
    const msg = await spCmd(c);
    dbg('spotify', c.cmd, msg);
    toast(msg); say(c.cmd === 'pausa' ? 'sereno' : 'felice', msg.replace(/^\S+\s/, ''), false);
    if (c.cmd === 'avanti' || c.cmd === 'indietro' || c.cmd === 'metti') setTimeout(async () => { const n = await spNow().catch(() => null); if (n?.title) toast(`♪ ${n.title} — ${n.artist}`); }, 1200);
  } catch (e) {
    warn('spotify', 'comando non riuscito', e.message);
    if (e.code === 'device') { launchApp({ app: 'Spotify' }); await say('perplesso', 'Spotify non è aperto su nessun dispositivo: lo apro, poi riprova.', true); }
    else await say('imbarazzato', e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.', true);
  }
}
function spInfo() {
  const o = $('spOut'); if (!o) return;
  o.className = 'hint ' + (spLinked() ? 'ok' : '');
  o.textContent = spLinked() ? 'Collegato: di\' "pausa", "avanti", "canzone precedente", "riprendi la musica", "volume della musica al 30", "metti i Queen".'
    : spOn() ? 'Client ID inserito: tocca "Collega Spotify".' : `Indirizzo di reindirizzamento da registrare nella tua app Spotify: ${spRedirect()}`;
}
const SP_RULE = () => spLinked() ? `SPOTIFY: sei collegato allo Spotify dell'utente e puoi comandarlo con [spotify:pausa], [spotify:play], [spotify:avanti], [spotify:indietro], [spotify:ricomincia], ` +
  `[spotify:volume|50] (o |+10 / |-10), [spotify:casuale|on/off], [spotify:ripeti|on/off], [spotify:info] (cosa sta suonando) e [spotify:metti|COSA] per far partire brani, artisti o playlist direttamente. ` +
  `Usali al posto di [musica:…] e conferma con poche parole.\n` : '';

/* ---------- posizione, percorsi, traffico e viabilità ----------
   "dove sono?", "quanto ci metto ad arrivare a Bologna?", "quanto dista il Duomo a piedi?", "com'è il traffico per andare al lavoro?",
   "ci sono incidenti in zona?". La posizione viene dal GPS del telefono (permesso chiesto la prima volta).
   - Con una chiave TomTom (gratuita: 2.500 percorsi al giorno), nell'app o nel server delle chiavi: tempi con il traffico in tempo reale,
     ritardo, code, incidenti, lavori e strade chiuse sul percorso, e la viabilità intorno a te.
   - Senza: tempo e distanza da OpenStreetMap (senza traffico) e, per il traffico, una ricerca online delle notizie sulla viabilità.
   I risultati arrivano al modello insieme alla domanda; poi compare il pulsante per avviare la navigazione in Google Maps.
   Il modello può chiederli con [posizione], [percorso:DESTINAZIONE|auto/piedi/bici/mezzi] e [traffico] (o [traffico:ZONA]). */
const TT = 'https://api.tomtom.com';
const ttKey = () => (S.ttKey || '').trim();
const ttOn = () => hasKey('tomtom');
const ttUrl = (path, q = {}) => { const u = new URL(TT + path); for (const [k, v] of Object.entries(q)) if (v !== '' && v != null) u.searchParams.set(k, v); if (ttKey()) u.searchParams.set('key', ttKey()); return u.toString(); };
async function ttGet(path, q) {
  const r = await fetch(ttUrl(path, q), { signal: AbortSignal.timeout?.(9000) });
  if (!r.ok) { let m = ''; try { const d = await r.json(); m = d.detailedError?.message || d.error?.description || d.errorText || d.error || ''; } catch {} throw new Error(`TomTom ${r.status}${m ? ': ' + String(m).slice(0, 120) : ''}`); }
  bump('tomtom (traffico)', 'richieste');
  return r.json();
}
// posizione precisa e recente (per i percorsi serve meglio di quella del meteo)
function getPosFresh() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('il GPS non è disponibile in questo browser'));
    navigator.geolocation.getCurrentPosition(p => res(p.coords), e => rej(new Error(e.code === 1 ? 'permesso della posizione negato (attivalo nelle impostazioni del browser)' : 'posizione GPS non trovata')),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 20000 });
  });
}
async function whereAmI() {
  const c = await getPosFresh();
  const lat = +c.latitude.toFixed(5), lon = +c.longitude.toFixed(5);
  let addr = '';
  try {
    if (ttOn()) { const d = await ttGet(`/search/2/reverseGeocode/${lat},${lon}.json`, { language: 'it-IT' }); addr = d.addresses?.[0]?.address?.freeformAddress || ''; }
    if (!addr) { const r = await netFetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=it&lat=${lat}&lon=${lon}`, { signal: AbortSignal.timeout?.(6000) }); const d = await r.json(); const a = d.address || {};
      addr = [[a.road, a.house_number].filter(Boolean).join(' '), a.city || a.town || a.village || a.municipality, a.county, a.state].filter(Boolean).join(', ') || d.display_name || ''; }
  } catch (err) { warn('posizione', 'indirizzo non trovato', err.message); }
  place = { lat: +lat.toFixed(3), lon: +lon.toFixed(3), city: place?.city || '', t: Date.now() }; store.set('kairos.place', place);
  return { lat, lon, acc: Math.round(c.accuracy || 0), speed: c.speed != null && c.speed > .5 ? Math.round(c.speed * 3.6) : 0, addr };
}
// "casa", "lavoro" e gli indirizzi salvati
function destAlias(d) {
  const n = normName(d).replace(/^(?:a |al |alla |in |verso |fino a |la mia |il mio |mia |mio )+/, '');
  if (/^(?:casa|casa mia|a casa)$/.test(n) && S.homeAddr) return S.homeAddr;
  if (/^(?:lavoro|ufficio|al lavoro|in ufficio)$/.test(n) && S.workAddr) return S.workAddr;
  return d;
}
async function geocode(q, near) {
  q = destAlias(q);
  if (ttOn()) {
    const d = await ttGet(`/search/2/search/${enc(q)}.json`, { limit: 1, language: 'it-IT', lat: near?.lat, lon: near?.lon, typeahead: 'false' });
    const r = d.results?.[0];
    if (r) return { lat: r.position.lat, lon: r.position.lon, name: [r.poi?.name, r.address?.freeformAddress].filter(Boolean).join(', ') };
  }
  const r = await netFetch(`https://photon.komoot.io/api/?limit=1&q=${enc(q)}` + (near ? `&lat=${near.lat}&lon=${near.lon}` : ''), { signal: AbortSignal.timeout?.(7000) });
  const d = await r.json(), f = d.features?.[0];
  if (!f) return null;
  const p = f.properties || {};
  return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: [p.name, [p.street, p.housenumber].filter(Boolean).join(' '), p.city || p.county, p.country !== 'Italia' && p.country !== 'Italy' ? p.country : ''].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ') };
}
const fmtMin = (s) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim(); };
const fmtKm = (m) => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 20000 ? 1 : 0).replace('.', ',')} km`;
const MODE_TT = { auto: 'car', piedi: 'pedestrian', bici: 'bicycle' }, MODE_OSRM = { auto: 'routed-car/route/v1/driving', piedi: 'routed-foot/route/v1/foot', bici: 'routed-bike/route/v1/bike' };
const MODE_GM = { auto: 'driving', piedi: 'walking', bici: 'bicycling', mezzi: 'transit' }, MODE_IT = { auto: 'in auto', piedi: 'a piedi', bici: 'in bici', mezzi: 'con i mezzi' };
const TRAFFIC_CAT = { JAM: 'coda', ROAD_WORK: 'lavori', ROAD_CLOSURE: 'strada chiusa', OTHER: 'rallentamento' };
const ICON_CAT = { 1: 'incidente', 2: 'nebbia', 3: 'condizioni pericolose', 4: 'pioggia', 5: 'ghiaccio', 6: 'coda', 7: 'corsia chiusa', 8: 'strada chiusa', 9: 'lavori', 10: 'vento', 11: 'allagamento', 14: 'veicolo in panne' };
function mapsDir(dest, mode, from) {
  const q = `https://www.google.com/maps/dir/?api=1&destination=${enc(dest.lat ? dest.lat + ',' + dest.lon : dest)}&travelmode=${MODE_GM[mode] || 'driving'}` + (from ? `&origin=${from.lat},${from.lon}` : '');
  return q;
}
async function routeCtx(destQ, mode = 'auto') {
  const me = await whereAmI();
  const dest = await geocode(destQ, me);
  if (!dest) return `(Non ho trovato "${destQ}" sulla mappa: chiedi all'utente di essere più preciso, per esempio con la città.)`;
  const from = `Partenza: posizione GPS attuale dell'utente${me.addr ? ' (' + me.addr + ')' : ''}. Arrivo: ${dest.name}.`;
  routeCtx.last = { dest, mode, me };
  if (mode === 'mezzi') return `(${from} I tempi con i mezzi pubblici non li posso calcolare: di' all'utente che gli apri Google Maps con il percorso con i mezzi.)`;
  if (ttOn()) {
    const d = await ttGet(`/routing/1/calculateRoute/${me.lat},${me.lon}:${dest.lat},${dest.lon}/json`, { travelMode: MODE_TT[mode] || 'car', traffic: mode === 'auto' ? 'true' : 'false',
      routeType: 'fastest', computeTravelTimeFor: 'all', sectionType: 'traffic', instructionsType: 'text', language: 'it-IT', maxAlternatives: 0 });
    const rt = d.routes?.[0]; if (!rt) throw new Error('percorso non trovato');
    const s = rt.summary, arr = new Date(s.arrivalTime || Date.now() + s.travelTimeInSeconds * 1000);
    const ins = rt.guidance?.instructions || [];
    const roadAt = (pi) => { let r = ''; for (const x of ins) { if (x.pointIndex > pi) break; r = (x.roadNumbers || [])[0] || x.street || r; } return r; };
    const roads = [...new Set(ins.flatMap(x => x.roadNumbers?.length ? x.roadNumbers.slice(0, 1) : []).filter(Boolean))].slice(0, 5);
    const probs = (rt.sections || []).filter(x => x.sectionType === 'TRAFFIC').sort((a, b) => (b.delayInSeconds || 0) - (a.delayInSeconds || 0)).slice(0, 5)
      .map(x => `${TRAFFIC_CAT[x.simpleCategory] || 'rallentamento'}${roadAt(x.startPointIndex) ? ' su ' + roadAt(x.startPointIndex) : ''}${x.delayInSeconds > 30 ? ` (+${fmtMin(x.delayInSeconds)})` : ''}`);
    const delay = s.trafficDelayInSeconds || 0, free = s.noTrafficTravelTimeInSeconds;
    return `(Percorso calcolato adesso con il traffico in tempo reale (TomTom). ${from} ${MODE_IT[mode]}: ${fmtMin(s.travelTimeInSeconds)} per ${fmtKm(s.lengthInMeters)}, arrivo previsto alle ${fmtTime(arr)}` +
      (mode === 'auto' ? (delay > 60 ? `, di cui ${fmtMin(delay)} di ritardo per il traffico` : ', traffico scorrevole') + (free ? ` (senza traffico ${fmtMin(free)})` : '') : '') + '.' +
      (roads.length ? ` Strade principali: ${roads.join(', ')}.` : '') + (probs.length ? ` Problemi sul percorso: ${probs.join('; ')}.` : mode === 'auto' ? ' Nessun problema segnalato sul percorso.' : '') +
      ' Rispondi in breve con tempo, orario di arrivo e traffico; l\'app mostra il pulsante per avviare la navigazione.)';
  }
  const r = await netFetch(`https://routing.openstreetmap.de/${MODE_OSRM[mode] || MODE_OSRM.auto}/${me.lon},${me.lat};${dest.lon},${dest.lat}?overview=false`, { signal: AbortSignal.timeout?.(9000) });
  const d = await r.json(), rt = d.routes?.[0];
  if (!rt) throw new Error('percorso non trovato');
  return `(Percorso calcolato adesso con OpenStreetMap, SENZA dati sul traffico. ${from} ${MODE_IT[mode]}: circa ${fmtMin(rt.duration)} per ${fmtKm(rt.distance)}, arrivo verso le ${fmtTime(new Date(Date.now() + rt.duration * 1000))}. ` +
    `${mode === 'auto' ? 'Di\' che è il tempo senza traffico e che in Google Maps (pulsante sullo schermo) vede il traffico in tempo reale; per avere il traffico qui può aggiungere una chiave TomTom gratuita in Impostazioni → Assistente. ' : ''}Rispondi in breve.)`;
}
async function trafficCtx(zone) {
  let c;
  if (zone) { const g = await geocode(zone, place); if (!g) return `(Non ho trovato la zona "${zone}".)`; c = { lat: g.lat, lon: g.lon, addr: g.name }; }
  else c = await whereAmI();
  if (ttOn()) {
    const dl = .12, bbox = [c.lon - dl * 1.4, c.lat - dl, c.lon + dl * 1.4, c.lat + dl].map(x => x.toFixed(4)).join(',');
    const d = await ttGet('/traffic/services/5/incidentDetails', { bbox, language: 'it-IT', timeValidityFilter: 'present',
      fields: '{incidents{properties{iconCategory,magnitudeOfDelay,events{description},from,to,length,delay,roadNumbers}}}' });
    const inc = (d.incidents || []).map(x => x.properties).filter(p => p && (p.magnitudeOfDelay >= 1 || [1, 8].includes(p.iconCategory)))
      .sort((a, b) => (b.magnitudeOfDelay || 0) - (a.magnitudeOfDelay || 0) || (b.delay || 0) - (a.delay || 0)).slice(0, 8)
      .map(p => `${p.events?.[0]?.description || ICON_CAT[p.iconCategory] || 'problema'}${p.roadNumbers?.length ? ' su ' + p.roadNumbers[0] : ''}${p.from ? ` da ${p.from}` : ''}${p.to ? ` a ${p.to}` : ''}${p.delay > 30 ? ` (+${fmtMin(p.delay)})` : ''}`);
    return `(Viabilità adesso nel raggio di circa 13 km da ${c.addr || 'la posizione dell\'utente'} (TomTom, tempo reale): ${inc.length ? inc.join('; ') : 'nessuna coda, incidente o chiusura importante segnalata'}. Rispondi in breve, solo le cose più importanti.)`;
  }
  const city = (c.addr || '').split(',').slice(-3, -1).join(' ').trim() || c.addr || 'zona';
  const r = await research(`traffico viabilità ${city} oggi incidenti code`);
  return `(Non ho dati sul traffico in tempo reale (manca la chiave TomTom): ho cercato le notizie sulla viabilità di ${city}.\n${r.text}\nRiassumi in breve solo le notizie di oggi, e di' che in Google Maps vede il traffico in tempo reale.)`;
}
// "quanto ci metto ad arrivare a Bologna in macchina?" → { dest: 'Bologna', mode: 'auto' }
const WHERE_RX = /\b(?:dove (?:sono|mi trovo|siamo|ci troviamo)(?: adesso| ora| in questo momento)?\??$|(?:qual è|dimmi|mandami|condividi) la mia posizione|in che (?:via|strada|città|paese|zona|posto) (?:sono|siamo|mi trovo|ci troviamo)|che (?:via|strada) è questa|posizione gps|le mie coordinate)/;
const ROUTE_RX = /\b(?:quanto (?:ci )?(?:metto|mettiamo|tempo ci (?:vuole|metto|metterò|mettiamo)|ci vuole|ci vorrà|manca|dista|è lontan[oa])|quanti (?:km|chilometri|minuti) (?:ci sono|mancano|ci vogliono)|come (?:arrivo|ci arrivo|si arriva|faccio ad arrivare|vado)|che strada (?:faccio|devo fare|prendo|mi conviene)|tempo di percorrenza|(?:com'è|come è|c'è) (?:il )?traffico (?:per|verso|fino a|sulla strada per|per andare))\s+(.+)$/;
const TRAFFIC_RX = /\b(?:(?:com'è|come è|com'è messo|c'è|c'è molto|ci sono|situazione del|notizie sul|info sul) (?:il )?traffico|traffico (?:in zona|qui|adesso|oggi|intorno)|(?:ci sono|c'è) (?:incidenti|code|coda|rallentamenti|cantieri|strade chiuse)|viabilit[aà])(?=\s|$)(?:\s+(?:a|in|su|sulla|sull'|nel|nella|per)\s+(.+))?/;
function detectGeo(text) {
  let t = cmdText(text).replace(/[?!.…]+$/, '').trim();
  if (WHERE_RX.test(t)) return { type: 'posizione' };
  let m = ROUTE_RX.exec(t);
  if (m) {
    let d = ' ' + m[1] + ' ', mode = 'auto';
    if (/\ba piedi\b|\bcamminando\b/.test(d)) mode = 'piedi'; else if (/\bin bici(?:cletta)?\b/.test(d)) mode = 'bici'; else if (/\bcon i mezzi\b|\bin (?:autobus|treno|metro|tram)\b|\bcon (?:l'autobus|il treno|la metro)\b/.test(d)) mode = 'mezzi';
    d = d.replace(/\b(?:a piedi|camminando|in bici(?:cletta)?|con i mezzi(?: pubblici)?|in (?:autobus|treno|metro|tram|macchina|auto|moto)|con (?:la macchina|l'auto|la moto|l'autobus|il treno|la metro)|con (?:il|questo) traffico|adesso|ora|oggi|da qui|partendo da qui|da dove sono)\b/g, ' ').replace(/\s+/g, ' ').trim();
    for (let k = 0; k < 3; k++) d = d.replace(/^(?:ad |a |per |fino |da )?(?:arrivare|andare|raggiungere|tornare|arrivarci|andarci|rientrare)\s*/, '').replace(/^(?:a|ad|al|alla|allo|all'|alle|ai|agli|in|fino a|fino al|fino alla|per|verso|da qui a|da qui al|da qui alla|nel|nella)\s+/, '').replace(/^all'/, '').trim();
    if (d && d.length > 1 && !/^(?:lì|la|là|qui|ci|che)$/.test(d)) return { type: 'percorso', dest: d.slice(0, 80), mode };
  }
  m = TRAFFIC_RX.exec(t);
  if (m) { const z = (m[1] || '').trim(); return { type: 'traffico', zone: /^(?:zona|questa zona|giro|città|qui|questa città|strada|tangenziale)$/.test(z) ? '' : z }; }
  return null;
}
async function geoCtx(g) {
  try {
    if (g.type === 'posizione') {
      const me = await whereAmI();
      routeCtx.last = { here: me };
      return `(Posizione GPS attuale dell'utente: ${me.addr || 'indirizzo non trovato'} — coordinate ${me.lat}, ${me.lon} (precisione circa ${me.acc} m)${me.speed ? `, si sta muovendo a circa ${me.speed} km/h` : ''}. Rispondi in breve con l'indirizzo, non leggere le coordinate se non te le chiede.)`;
    }
    if (g.type === 'percorso') return await routeCtx(g.dest, g.mode || 'auto');
    if (g.type === 'traffico') return await trafficCtx(g.zone);
  } catch (err) { warn('posizione', 'non riuscito', err.message); return `(Non sono riuscito a ${g.type === 'posizione' ? 'leggere la posizione' : g.type === 'percorso' ? 'calcolare il percorso' : 'leggere il traffico'}: ${err.message}. Dillo all'utente in breve.)`; }
  return '';
}
// dopo la risposta: pulsante per avviare la navigazione o aprire la posizione in Maps
function geoCard() {
  const L = routeCtx.last; routeCtx.last = null;
  if (!L) return;
  if (L.here) return launchCard({ label: 'Google Maps', title: `📍 ${L.here.addr || L.here.lat + ', ' + L.here.lon}`, web: `https://www.google.com/maps/search/?api=1&query=${L.here.lat},${L.here.lon}` });
  const d = L.dest, nav = PLAT === 'and' && L.mode !== 'mezzi' ? `intent:q=${d.lat},${d.lon}&mode=${{ auto: 'd', piedi: 'w', bici: 'b' }[L.mode] || 'd'}#Intent;scheme=google.navigation;package=com.google.android.apps.maps;end` : PLAT === 'ios' ? `maps://?daddr=${d.lat},${d.lon}&dirflg=${{ auto: 'd', piedi: 'w', mezzi: 'r' }[L.mode] || 'd'}` : null;
  const card = { label: 'navigatore', title: `🧭 ${d.name.slice(0, 60)} · ${MODE_IT[L.mode]}`, primary: nav, web: mapsDir(d, L.mode, L.me) };
  if (L.mode === 'mezzi') return launchLinks({ ...card, label: 'Google Maps' });
  launchCard({ ...card, keep: false });
}
const GEO_TAG = /^\[\s*(posizione|dove sono|gps|percorso|tragitto|quanto ci metto|traffico|viabilit[aà])\s*(?:[:=]\s*([^\]]*))?\]$/i;
function geoOfTag(whole) {
  const m = GEO_TAG.exec(whole); if (!m) return null;
  const k = normName(m[1]), a = (m[2] || '').split('|').map(x => x.trim());
  if (/^(posizione|dove sono|gps)$/.test(k)) return { type: 'posizione' };
  if (/^(percorso|tragitto|quanto ci metto)$/.test(k)) { if (!a[0]) return null; const md = normName(a[1] || ''); return { type: 'percorso', dest: a[0], mode: /pied|walk/.test(md) ? 'piedi' : /bic|bike/.test(md) ? 'bici' : /mezz|bus|treno|transit/.test(md) ? 'mezzi' : 'auto' }; }
  return { type: 'traffico', zone: a[0] || '' };
}
const GEO_RULE = () => `POSIZIONE E PERCORSI: conosci la posizione GPS dell'utente e puoi calcolare percorsi e traffico. Se te lo chiede scrivi solo il tag e una frase brevissima (es. "Controllo!"): ` +
  `[posizione] per sapere dove si trova; [percorso:DESTINAZIONE|auto] (o |piedi, |bici, |mezzi) per tempo, distanza${ttOn() ? ', traffico e problemi sul percorso' : ''}; [traffico] (o [traffico:ZONA]) per code, incidenti e viabilità. ` +
  `L'app ti manda i dati veri in un messaggio automatico: non inventare mai tempi o traffico. "Casa" e "lavoro" sono indirizzi salvati dall'utente.\n`;

/* ---------- rubrica di Kairos: "chiama mamma" ----------
   Una pagina web non può leggere la rubrica del telefono da sola: i contatti si importano una volta (Impostazioni → Assistente)
   dalla rubrica di Android (si scelgono tutti insieme), da un file .vcf (anche da iPhone: Contatti → Esporta) o da Google Contatti.
   Restano solo in questo browser e non vengono mai mandati al modello: Kairos cerca il nome qui e apre il telefono con il numero
   (su Android si apre il tastierino già composto e basta toccare la cornetta: le app web non possono avviare la chiamata da sole). */
let contacts = store.get('kairos.contacts', []);   // [{ n, tel: [{ v, t }], nick }]
const saveContacts = (list, how) => {
  const map = new Map(contacts.map(c => [normName(c.n), c]));
  for (const c of list) { if (!c.n || !c.tel?.length) continue; const k = normName(c.n), o = map.get(k); if (o) { for (const t of c.tel) if (!o.tel.some(x => telOf(x.v) === telOf(t.v))) o.tel.push(t); if (c.nick) o.nick = c.nick; } else map.set(k, c); }
  contacts = [...map.values()].sort((a, b) => a.n.localeCompare(b.n, 'it'));
  store.set('kairos.contacts', contacts); contactsInfo();
  toast(`📇 ${list.length} contatti importati ${how} (${contacts.length} in tutto).`);
};
function parseVcf(txt) {
  const out = [];
  for (const card of String(txt).replace(/\r?\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1)) {
    const c = { n: '', tel: [], nick: '' };
    for (const line of card.split(/\r?\n/)) {
      const m = /^(?:item\d+\.)?([A-Z-]+)((?:;[^:]*)?):(.*)$/i.exec(line); if (!m) continue;
      const k = m[1].toUpperCase(), par = m[2].toUpperCase(), v = m[3].replace(/\\,/g, ',').replace(/\;/g, ';').trim();
      if (k === 'FN') c.n = v;
      else if (k === 'N' && !c.n) c.n = v.split(';').slice(0, 2).reverse().filter(Boolean).join(' ');
      else if (k === 'NICKNAME') c.nick = v;
      else if (k === 'TEL' && telOf(v)) c.tel.push({ v: v.replace(/^tel:/i, ''), t: /CELL|MOBILE|IPHONE/.test(par) ? 'cellulare' : /HOME/.test(par) ? 'casa' : /WORK/.test(par) ? 'lavoro' : '' });
    }
    if (c.n && c.tel.length) out.push(c);
  }
  return out;
}
async function importPicker() {
  if (!navigator.contacts?.select) throw new Error('questo browser non apre la rubrica (funziona con Chrome su Android): usa il file .vcf');
  const list = await navigator.contacts.select(['name', 'tel'], { multiple: true });
  saveContacts(list.map(c => ({ n: (c.name || [])[0] || '', tel: (c.tel || []).map(v => ({ v, t: '' })) })), 'dalla rubrica');
}
async function importGoogle() {
  if (!gcalOn()) throw new Error('inserisci prima il Client ID di Google qui sopra');
  await loadGis();
  const tok = await new Promise((res, rej) => google.accounts.oauth2.initTokenClient({ client_id: S.gClientId.trim(), scope: 'https://www.googleapis.com/auth/contacts.readonly',
    callback: (r) => r.error ? rej(new Error(r.error)) : res(r.access_token), error_callback: (e) => rej(new Error(e?.message || 'annullato')) }).requestAccessToken());
  const list = []; let page = '';
  for (let i = 0; i < 10; i++) {
    const r = await netFetch(`https://people.googleapis.com/v1/people/me/connections?personFields=names,nicknames,phoneNumbers&pageSize=1000${page ? '&pageToken=' + page : ''}`, { headers: { authorization: 'Bearer ' + tok } });
    const d = await r.json(); if (!r.ok) throw new Error(d.error?.message || 'Google ' + r.status);
    for (const p of d.connections || []) list.push({ n: p.names?.[0]?.displayName || '', nick: p.nicknames?.[0]?.value || '', tel: (p.phoneNumbers || []).map(x => ({ v: x.value, t: /mobile/i.test(x.type) ? 'cellulare' : x.formattedType || '' })) });
    if (!(page = d.nextPageToken)) break;
  }
  saveContacts(list.filter(c => c.n && c.tel.length), 'da Google');
}
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
// trova il contatto dal nome detto a voce (anche con piccoli errori di trascrizione): i migliori prima
function findContact(who) {
  const q = normName(who).replace(/^(?:il |la |lo |l |mio |mia |a |ad )+/, '').replace(/\b(?:sul cellulare|al cellulare|a casa|al lavoro|in ufficio)$/, '').trim();
  if (!q || !contacts.length) return [];
  const qw = q.split(' ');
  const score = (c) => {
    const n = normName(c.n), nk = normName(c.nick || ''), w = n.split(' ');
    if (n === q || nk === q) return 100;
    if (qw.every(x => w.includes(x))) return 90 - w.length;
    if (w[0] === qw[0] && qw.length === 1) return 80 - w.length;
    if (qw.every(x => w.some(y => y.startsWith(x) && x.length >= 3))) return 70;
    if (qw.every(x => w.some(y => x.length >= 4 && lev(x, y) <= 1))) return 60;
    if (q.length >= 4 && n.includes(q)) return 50;
    return 0;
  };
  const r = contacts.map(c => [score(c), c]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return r.length ? r.filter(x => x[0] === r[0][0]).map(x => x[1]).slice(0, 4) : [];
}
const bestTel = (c, pref) => (c.tel.find(t => pref && t.t === pref) || c.tel.find(t => t.t === 'cellulare') || c.tel[0]).v;
function contactsInfo() {
  const o = $('contactsOut'); if (!o) return;
  o.textContent = contacts.length ? `${contacts.length} contatti in Kairos (solo in questo browser, mai mandati al modello). Di' "chiama Marco", "telefona alla mamma", "scrivi a Giulia su WhatsApp…".` : 'Nessun contatto importato: "chiama mamma" funziona dopo averli importati (una volta sola).';
}
function musicErr(msg) { return llmErr(msg, 'music'); }
async function recordMusic(secs) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw musicErr('Questo browser non permette di registrare l\'audio.');
  abortListening(); bargeDisarm('ascolto musica');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (err) {
    throw musicErr(/NotAllowed|Security/.test(err.name) ? 'Non ho il permesso di usare il microfono: abilitalo nelle impostazioni del browser.'
      : 'Non riesco ad aprire il microfono (' + (err.name || err.message) + ').');
  }
  let lvlTimer = 0, src = null;
  try {
    // le "orecchie" pulsano con la musica
    ensureAudio();
    if (actx) {
      const an = actx.createAnalyser(); an.fftSize = 512; src = actx.createMediaStreamSource(stream); src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      lvlTimer = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let q = 0; for (let k = 0; k < buf.length; k++) { const v = (buf[k] - 128) / 128; q += v * v; }
        micLvl.v = Math.max(micLvl.v, clamp(Math.sqrt(q / buf.length) * 6, 0, 1));
      }, 60);
    }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined), parts = [];
    mr.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const stopped = new Promise(r => mr.onstop = r);
    mr.start();
    dbg('musica', `ascolto ${secs} s`, mr.mimeType);
    await new Promise(r => setTimeout(r, secs * 1000));
    if (mr.state !== 'inactive') mr.stop();
    await stopped;
    const type = mr.mimeType || mime || 'audio/webm';
    const blob = new Blob(parts, { type });
    dbg('musica', 'registrazione pronta', { kb: Math.round(blob.size / 1024), type });
    if (blob.size < 2000) throw musicErr('Il microfono non ha registrato niente.');
    return { blob, ext: /mp4/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm' };
  } finally {
    clearInterval(lvlTimer); try { src?.disconnect(); } catch {}
    stream.getTracks().forEach(t => t.stop());   // il microfono si chiude subito
  }
}
async function identifyMusic(rec) {
  const fd = new FormData();
  if (S.auddKey.trim()) fd.append('api_token', S.auddKey.trim());   // senza: la mette il server delle chiavi
  fd.append('file', rec.blob, 'musica.' + rec.ext);
  fd.append('return', 'spotify,apple_music');
  let res;
  try { res = await fetch('https://api.audd.io/', { method: 'POST', body: fd }); }
  catch { throw musicErr('Non riesco a contattare il servizio di riconoscimento musicale (rete assente?).'); }
  const d = parseJ(await res.text().catch(() => '')) || {};
  bump('audd', 'richieste');
  if (!res.ok || d.status === 'error') {
    const m = d.error?.error_message || res.statusText || 'errore ' + res.status;
    usageErr('audd', `${d.error?.error_code || res.status}: ${m}`);
    dbg('musica', 'errore AudD', d.error || res.status);
    throw musicErr(/token|api_token|unauthori|900|901/i.test(m + (d.error?.error_code || '')) ? 'La chiave di AudD non è valida o ha finito le richieste.' : 'Il riconoscimento musicale non ha funzionato: ' + m);
  }
  const r = d.result;
  bump('audd', r ? 'riconosciute' : 'non riconosciute');
  if (!r) return null;
  const link = r.song_link || r.spotify?.external_urls?.spotify || r.apple_music?.url || '';
  return { title: r.title || '', artist: r.artist || '', album: r.album || '', year: String(r.release_date || '').slice(0, 4), link };
}

/* ---------- nome dell'utente ----------
   Al primo avvio Kairos chiede come ti chiami e continua a chiederlo finché non lo sa; poi lo salva per sempre
   (localStorage, Impostazioni → Personalità → Il tuo nome). Lo aggiorna anche se più avanti dici "mi chiamo…". */
const nameUnknown = () => !(S.userName || '').trim();
const NAME_STOP = new Set(['ciao', 'salve', 'ehi', 'hey', 'buongiorno', 'buonasera', 'si', 'sì', 'no', 'ok', 'okay', 'allora', 'beh', 'be', 'ehm', 'io', 'sono', 'mi', 'chiamo', 'il', 'mio', 'nome', 'è', 'e', 'pure', 'chiamami', 'puoi', 'chiamarmi', 'piacere', 'grazie', 'eh', 'ah', 'oh', 'boh']);
const NAME_BAD = /^(stanco|stanca|qui|qua|io|tu|felice|triste|bene|male|pronto|pronta|un|una|il|lo|la|le|gli|i|a|al|in|di|da|per|con|su|tuo|tua|mio|mia|come|cosa|chi|che|non|anche|ancora|molto|così|cos|ore|ora|oggi|domani|ieri|dove|quando|perché|perche|quanto|quanti|quale|quali|ho|hai|ha|fai|fa|sei|siamo|dimmi|dai|va|vai|grazie|niente|nulla|tutto|boh|basta|aiuto|scusa|aspetta|stop|silenzio|zitto|ascolta|guarda)$/i;
const capName = (w) => w.split(/([\s'-])/).map(x => x ? x[0].toLocaleUpperCase('it') + x.slice(1).toLocaleLowerCase('it') : x).join('');
function nameFrom(text, asked) {
  const t = text.replace(/[.,!?;:"“”«»()]+/g, ' ').replace(/\s+/g, ' ').trim();
  const W = "[A-Za-zÀ-ÖØ-öø-ÿ'][A-Za-zÀ-ÖØ-öø-ÿ'-]*";
  const m = t.match(new RegExp(`(?:^|\\b)(?:mi chiamo|il mio nome è|il mio nome e|chiamami|puoi chiamarmi|chiamatemi)\\s+(${W}(?:\\s+${W})?)`, 'i'))
    || (asked && t.match(new RegExp(`^(?:(?:ciao|salve|ehi|piacere)\\s+)?(?:io\\s+)?sono\\s+(${W}(?:\\s+${W})?)$`, 'i')));
  let words;
  if (m) words = m[1].split(' ');
  else if (asked && !/\?/.test(text) && t.split(' ').length <= 4) words = t.split(' ').filter(w => !NAME_STOP.has(w.toLowerCase()));
  else return '';
  if (!words.length || (!m && words.length > 2)) return '';
  // nella frase "mi chiamo Marco e ho 30 anni" tiene solo il nome
  if (words.length > 1 && /^(e|ed|ma|e|che|ho|sono|da|di)$/i.test(words[1])) words = words.slice(0, 1);
  if (words.length > 1 && NAME_STOP.has(words[1].toLowerCase())) words = words.slice(0, 1);
  if (words.some(w => NAME_BAD.test(w) || /\d/.test(w))) return '';
  const name = capName(words.join(' ')).slice(0, 30);
  return name.length >= 2 ? name : '';
}
function setUserName(n) {
  S.userName = n; save(); dbg('nome', 'utente', n);
  if (typeof fillForm === 'function') fillForm();
}
function askName() {
  dbg('nome', 'primo avvio: chiedo il nome');
  setMood('curioso', { temp: 4000, i: .8 });
  const q = `Ciao! Io sono ${S.name}. È la prima volta che ci vediamo: come ti chiami?`;
  showBubble(q, { typing: true });
  if (S.tts && !busy && !listening) speakSegments([{ emo: 'curioso', i: .8, text: q }], { raw: true });
}
function reaskName() {
  dbg('nome', 'non era un nome: lo richiedo');
  activity(); stopSpeech();
  const q = ['Scusa, non ho capito il tuo nome. Come ti chiami?', 'Prima dimmi come ti chiami, così mi ricordo di te!', 'Mi manca ancora il tuo nome: come ti chiami?'][Math.random() * 3 | 0];
  setMood('perplesso', { temp: 2500, i: .6 });
  showBubble(q, { typing: true });
  if (S.tts) speakSegments([{ emo: 'perplesso', i: .6, text: q }], { raw: true });
  if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
}
function greetUser(said, n) {
  youSaid.textContent = '“' + said + '”'; input.value = '';
  activity(); stopSpeech(); restMood();
  const ready = llmReady() || /localhost|127\.0\.0\.1/.test(S.base);
  const a = `Piacere di conoscerti, ${n}! Me lo ricorderò.`;
  const b = ready ? 'Allora, di cosa parliamo?' : 'Per darmi un cervello apri le impostazioni (l\'ingranaggio in alto) e inserisci la chiave API del tuo LLM.';
  showBubble(a + ' ' + b, { typing: true });
  if (S.tts) speakSegments([{ emo: 'felice', i: .85, text: a }, { emo: ready ? 'curioso' : 'neutro', i: .6, text: b }], { raw: true });
  else setMood('felice', { temp: 2500, i: .85 });
  if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
}

/* ---------- "cancella la memoria" ----------
   Cancella davvero tutto lo storico della conversazione (anche quello salvato nel browser), subito e senza
   chiedere al modello. "Dimenticati di me" / "anche il mio nome" cancella anche il nome. */
const FORGET_RX = /(?:^|\b)(?:cancell\w*|svuot\w*|azzer\w*|resett\w*|reset|elimin\w*|pulisc\w*|pulir\w*|cancellare|dimentic\w*|scord\w*)\s+(?:pure\s+|anche\s+|subito\s+)?(?:tutt[ao]\s+|tutte\s+|tutti\s+)?(?:la\s+|le\s+|lo\s+|il\s+|i\s+|quello che\s+|quel che\s+|ci[oò] che\s+)?(?:tua\s+|mia\s+|nostra\s+|tue\s+|nostre\s+)?(?:memoria|memorie|cronologia|storico|storia|conversazion\w*|chat|messaggi|discorsi|tutto|ti ho detto|abbiamo detto|ci siamo detti)\b|(?:^|\b)dimenticati (?:tutto|di me|ogni cosa)\b|(?:^|\b)(?:ricominciamo|ripartiamo) da (?:capo|zero)\b/i;
function detectForget(text) {
  const t = cmdText(text);
  if (!FORGET_RX.test(t)) return null;
  return { name: /\b(?:di me|(?:anche|pure) (?:il )?(?:mio )?nome|chi sono|come mi chiamo|tutto quanto|ogni cosa)\b/.test(t) };
}
function forgetAll(said, opt) {
  youSaid.textContent = '“' + said + '”'; input.value = '';
  activity(); stopSpeech(); hideImage?.();
  const n = history.length;
  history = []; store.set('kairos.history', []); botSaid.text = ''; renderLog();
  if (opt.name) { setUserName(''); }
  dbg('memoria', 'cancellata a voce', { messaggi: n, nome: !!opt.name });
  const a = opt.name ? 'Fatto: ho cancellato tutta la memoria, anche il tuo nome.' : 'Fatto: ho cancellato tutta la memoria della nostra conversazione.';
  const b = opt.name ? 'Piacere, io sono ' + S.name + '. Tu come ti chiami?' : 'Ricominciamo da capo!';
  showBubble(a + ' ' + b, { typing: !S.tts });
  if (S.tts) speakSegments([{ emo: 'stordito', i: .6, text: a }, { emo: 'felice', i: .7, text: b }], { raw: true });
  else setMood('sorpreso', { temp: 2000 });
  toast('Memoria cancellata.');
  if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
}

/* ---------- conversation ---------- */
let busy = false, turnId = 0, llmAbort = null;
// interrompere mentre parla o pensa: si ferma subito (e, a seconda del carattere, sbuffa)
function interrupt(opts = {}) {
  if (!busy && !talking) return false;
  dbg('turno', opts.quiet ? 'interrotto dalla voce' : 'interrotto');
  turnId++;
  try { llmAbort?.abort(); } catch {}
  llmAbort = null;
  const wasTalking = talking;
  stopSpeech();
  busy = false; $('btnSend').disabled = false; thinkingEl.hidden = true; setPhase('idle');
  const q = opts.quiet ? null : persona().quirk;
  if (wasTalking && q === 'sbuffa') { setMood('infastidito', { temp: 1800 }); spawnFx('puff'); showBubble('Uff… prego, parla pure tu.'); }
  else if (wasTalking && q === 'dramma') { setMood('spaventato', { temp: 1600 }); showBubble('Interrotta! Nel momento più alto del mio monologo!'); }
  return true;
}
// suggerimenti aggiunti al prompt quando si riprova, a seconda del motivo del fallimento
const NUDGE = {
  safety: 'NOTA: la tua risposta precedente è stata bloccata dai filtri di sicurezza. Rispondi di nuovo restando nel personaggio ma con ironia leggera: niente insulti, volgarità o temi sensibili. Inizia con un tag [emo:NOME:INTENSITÀ].',
  empty: 'NOTA: la tua risposta precedente era vuota. Rispondi ora con almeno una frase parlata, preceduta da un tag [emo:NOME:INTENSITÀ]. Il testo va sempre fuori dalle parentesi quadre.',
  length: 'NOTA: rispondi subito, senza ragionare a lungo, con una o due frasi brevi.'
};
const RETRYABLE = new Set(['empty', 'length', 'safety', 'network', 'timeout', 'server', 'rate', 'other']);
const FALLBACK_EMO = { roast: 'scettico', pigra: 'assonnato', drammatica: 'spaventato', professionale: 'serio', empatica: 'empatico', filosofa: 'pensieroso' };

// in conversazione si torna ad ascoltare (dopo i comandi eseguiti senza il modello)
function relisten() { if ((mic.want || S.hands) && convMode() && !sleeping) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); } }
async function send(text, opts = {}) {
  text = (text || '').trim();
  if (!text) return;
  // dialogo tra due Kairos: aggancio, battute del collega, "basta"
  if (!opts.internal && dlgRoute(text, opts)) return;
  if (busy || talking) interrupt();
  if (listening) abortListening();
  bargeDisarm('nuovo turno');
  // sveglia o timer che suona: "basta", "rimanda di 10 minuti"
  if (!opts.internal && ringReply(text)) { youSaid.textContent = '“' + text + '”'; input.value = ''; relisten(); return; }
  // "pausa", "avanti", "prossima canzone": Spotify subito, senza aspettare il modello
  const spc = !opts.internal && detectSpotify(text);
  // senza Spotify collegato, "avanti" o "pausa" da soli possono voler dire altro: decide il modello
  if (spc && (spLinked() || spc.explicit)) { spQuick(spc, text).finally(relisten); return; }
  // "cancella la memoria": subito, senza modello
  // "osserva ogni 5 minuti", "ferma l'osservazione": subito, senza modello
  const tlc = !opts.internal && detectTlCmd(text);
  if (tlc) { tlCommand(tlc, text); return; }
  const forget = !opts.internal && detectForget(text);
  if (forget) { forgetAll(text, forget); return; }
  // primo avvio: la prima risposta alla domanda "come ti chiami?" è il nome dell'utente
  if (!opts.internal) {
    const first = nameUnknown();
    // finché non sa il nome, una risposta breve è il nome, a meno che non sia un comando ("balla", "mostrami…")
    const cmd = first && (detectAction(text) || detectEmo(text) || detectImage(text) || detectCamera(text) || detectMusic(text) || detectPlay(text) || detectOpen(text) || detectSearch(text) || detectSystem(text) || detectPhone(text) || detectTlCmd(text));
    const n = nameFrom(text, first && !cmd);
    if (n && n !== S.userName) {
      setUserName(n);
      if (first) { greetUser(text, n); return; }
    } else if (first && !llmReady() && !/localhost|127\.0\.0\.1/.test(S.base)) {
      // senza cervello non può rispondere: richiede subito il nome
      youSaid.textContent = '“' + text + '”'; input.value = '';
      return reaskName();
    }
    // altrimenti risponde normalmente e il modello, alla fine, chiede di nuovo il nome (vedi systemPrompt)
  }
  // immagine aperta: "ok, l'ho vista" la chiude (e se la frase non chiede altro, non serve il modello)
  if (imgShown) {
    const d = imageDismiss(text);
    if (d.hide) {
      hideImage();
      if (d.only) {
        dbg('img', 'chiusa a voce', text);
        youSaid.textContent = '“' + text + '”'; input.value = '';
        setMood('felice', { temp: 1500, i: .7 });
        if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
        return;
      }
    }
  }
  const my = ++turnId, alive = () => my === turnId;
  activity(); busy = true;
  // accendiamo subito l'uscita audio e il microfono del barge-in, mentre il modello pensa (con qualsiasi voce)
  if (S.tts) { audioWarm(); if (bargeOn()) bargeArm(); }
  stopSpeech();
  if (!opts.internal) { youSaid.textContent = '“' + text + '”'; input.value = ''; }
  hideThumb();
  const last = history[history.length - 1];
  if (last?.role === 'user') last.content += '\n' + text;   // messaggio precedente rimasto senza risposta
  else history.push({ role: 'user', content: text });
  renderLog();
  // comandi fisici ("vai a letto", "urla") e facce richieste ("fai la faccia triste"), riconosciuti già nella frase
  // "cosa è successo?" dopo un'osservazione a intervalli: niente nuova foto, si confrontano quelle scattate
  const wantTl = !opts.internal && !opts.camera && detectTlAsk(text);
  const wantMusic = !opts.internal && !opts.camera && !wantTl && detectMusic(text);
  const wantCam = wantMusic || wantTl ? null : opts.camera || detectCamera(text);
  // "apri WhatsApp", "metti dei Queen": l'app si apre quando ha finito di parlare (vince sulle azioni: "metti una canzone" non è "canta")
  // timer, sveglie, torcia…: riconosciuti anche senza il modello (vincono su "apri l'orologio")
  const wantPhone = wantMusic || wantCam || wantTl || opts.internal ? null : detectPhone(text);
  const wantOpen = wantMusic || wantCam || wantTl || wantPhone || opts.internal ? null : detectPlay(text) || detectOpen(text);
  const phoneReqs = [], spReqs = [], geoReqs = [], fileReqs = [];
  const wantFile = opts.internal ? null : detectFile(text);   // "scrivi un pdf con…": se il modello si dimentica il tag, il file lo scriviamo lo stesso
  // "dove sono?", "quanto ci metto ad arrivare a…", "com'è il traffico?"
  const wantGeo = !opts.internal && !wantMusic && !wantCam && !wantTl ? detectGeo(text) : null;
  let modelOpen = null, wantSys = false, sysDone = false, wantSearch = null;
  const step = opts.agentStep || 0;
  const wantHand = opts.internal ? null : detectHand(text);   // "applaudi", "saluta", "conta fino a tre"
  const wantImg = wantCam || wantTl || wantMusic || wantOpen || wantPhone ? null : detectImage(text), wantAct = wantImg || wantOpen || wantPhone ? null : detectAction(text), wantEmo = wantImg ? null : detectEmo(text);
  if (wantAct || wantEmo || wantImg || wantCam || wantMusic || wantOpen || wantPhone) dbg('turno', 'richiesta riconosciuta', { azione: wantAct, faccia: wantEmo, immagine: wantImg, fotocamera: wantCam, musica: wantMusic, apri: wantOpen, telefono: wantPhone });
  // immagini: la ricerca parte subito (in parallelo al modello) e l'immagine compare appena è pronta.
  // Se il modello indica un soggetto diverso con [immagine:…], lo proviamo se la prima ricerca non trova nulla
  const imgQs = [];
  let imgJob = null, imgDone = false;
  const askImage = (q) => {
    if (!q || imgQs.some(x => x.toLowerCase() === q.toLowerCase())) return;
    imgQs.push(q);
    const prev = imgJob;
    imgJob = (async () => { const r = prev ? await prev : null; return r || findImage(q); })();
    imgJob.then(r => { if (r && !imgDone && my === turnId) { imgDone = true; showImage(r); } });
  };
  if (wantImg) askImage(wantImg);
  // azioni "durante" (urla, balla…) partono con la prima frase; quelle "dopo" (dormi, esci…) quando ha finito di parlare.
  // Se l'utente l'ha chiesta esplicitamente parte comunque, anche se il modello si dimentica il tag
  const endActs = [], doneActs = new Set();
  const onAction = (a) => {
    if (ACTIONS[a]?.when === 'end') { if (!endActs.includes(a)) endActs.push(a); }
    else if (!doneActs.has(a)) { doneActs.add(a); startAction(a); }
  };
  if (wantAct && ACTIONS[wantAct].when === 'end') endActs.push(wantAct);
  setMood(wantEmo || 'pensieroso', { temp: 1e9, i: wantEmo ? .9 : 1 }); setPhase('thinking'); thinkingEl.hidden = false; bubble.hidden = true;
  // "cosa vedi?": prima la foto, poi la domanda al modello con la foto allegata
  let photo = null, camErr = null, wantLook = false;
  if (wantCam) {
    if (hideImage) hideImage();
    try { photo = await takePhoto(typeof wantCam === 'string' ? wantCam : camFor(text)); }
    catch (err) { camErr = err; warn('cam', 'foto non riuscita', err.message); }
    if (!alive()) return;
    if (photo) {
      showThumb(photo.url);
      const u = history[history.length - 1];
      if (u?.role === 'user') u.content += '\n(Foto appena scattata con la tua fotocamera ' + (photo.facing === 'environment' ? 'posteriore (guarda davanti al telefono)' : 'frontale (guarda l\'utente)') + ': è ciò che vedi ora.)';
    }
    setMood('curioso', { temp: 1e9, i: .8 });
  }
  // osservazione: le foto scelte, con l'ora dello scatto, e la cronologia delle differenze misurate
  let tlPics = null, tlNote = '';
  if (wantTl) {
    const c = tlContext(); tlNote = c.note;
    const u = history[history.length - 1]; if (u?.role === 'user') u.content += c.note;
    if (c.images.length) { tlPics = c.images; showThumb(c.images[c.images.length - 1].url); toast(`📷 Confronto ${c.images.length} foto dell'osservazione…`); setMood('concentrato', { temp: 1e9, i: .8 }); }
    dbg('osserva', 'analisi', { foto: tl.shots.length, allegate: c.images.length });
  }
  // "che canzone è?": prima ascolta la musica e la riconosce, poi il modello la commenta nel suo carattere
  let song = null;
  // "che canzone è?" mentre suona Spotify: lo chiediamo a Spotify invece di ascoltare
  let spSong = null;
  if (wantMusic && spLinked()) {
    spSong = await withTimeout(spNow().catch(() => null), 3000);
    if (!alive()) return;
    if (spSong?.playing) {
      const u = history[history.length - 1];
      if (u?.role === 'user') u.content += `\n(Su Spotify, sul dispositivo «${spSong.device}», sta suonando «${spSong.title}» di ${spSong.artist}${spSong.album && spSong.album !== spSong.title ? `, dall'album «${spSong.album}»` : ''}. Dillo all'utente e commentalo brevemente nel tuo carattere.)`;
      toast(`♪ ${spSong.title} — ${spSong.artist}`); dbg('spotify', 'in riproduzione', spSong);
    } else spSong = null;
  }
  if (wantMusic && !spSong) {
    const secs = clamp(+S.musicSecs || 8, 4, 15);
    try {
      if (!hasKey('audd')) throw musicErr('Per riconoscere la musica mi serve la chiave di AudD: inseriscila in Impostazioni → Voce.');
      thinkingEl.hidden = true; setMood('curioso', { temp: 1e9, i: .9 }); setPhase('listening');
      youSaid.textContent = '♪ Ascolto la musica…'; toast(`♪ Ascolto la musica per ${secs} secondi…`);
      const rec = await recordMusic(secs);
      if (!alive()) return;
      setMood('pensieroso', { temp: 1e9 }); setPhase('thinking'); thinkingEl.hidden = false; youSaid.textContent = '“' + text + '”';
      song = await identifyMusic(rec);
      if (!alive()) return;
      dbg('musica', song ? 'riconosciuta' : 'non riconosciuta', song);
      const u = history[history.length - 1];
      if (u?.role === 'user') u.content += song
        ? `\n(Hai appena ascoltato la musica intorno a te. Il riconoscimento musicale dice: «${song.title}» di ${song.artist}` + (song.album && song.album !== song.title ? `, dall'album «${song.album}»` : '') + (song.year ? `, uscito nel ${song.year}` : '') + '. Dillo all\'utente con titolo e artista e commentalo brevemente nel tuo carattere.)'
        : '\n(Hai appena ascoltato la musica intorno a te per qualche secondo, ma il riconoscimento musicale non ha trovato nessuna canzone: forse la musica era troppo bassa, c\'era troppo rumore o non è un brano conosciuto. Dillo all\'utente nel tuo carattere e suggerisci di avvicinare il telefono alla musica.)';
      if (song) toast(`♪ ${song.title} — ${song.artist}`);
    } catch (err) {
      if (!alive()) return;
      camErr = err; warn('musica', 'riconoscimento non riuscito', err.message);
    }
    setPhase('thinking'); thinkingEl.hidden = false;
  }
  // il server delle chiavi non rispondeva all'avvio (rete lenta, telefono appena sbloccato): senza, niente
  // Cartesia/ElevenLabs e si sentiva la voce del dispositivo. Lo richiediamo prima di parlare (al massimo ogni 20 s)
  if (proxyBase() && proxy.err && Date.now() - (loadProxy.t || 0) > 20000) { loadProxy.t = Date.now(); await loadProxy(); if (!alive()) return; }
  // meteo: dati veri dalla posizione del telefono (neve compresa)
  if (!opts.internal && !wantMusic && !wantCam && !wantTl && detectWeather(text)) {
    try {
      const w = await Promise.race([weatherCtx(), new Promise((_, rej) => setTimeout(() => rej(new Error('meteo troppo lento')), 7000))]);
      if (!alive()) return;
      const u = history[history.length - 1]; if (u?.role === 'user') u.content += '\n' + w;
      dbg('meteo', 'dati aggiunti', w.slice(0, 160));
    } catch (err) { if (!alive()) return; warn('meteo', 'non disponibile', err.message); usageErr('meteo (Open-Meteo)', err.message); }
  }
  // agente: risultati della ricerca (passo automatico) o ricerca chiesta direttamente ("cerca online…")
  let agentMsg = null, searched = opts.searchRes || null;
  const askSearch = !opts.internal && !wantMusic && !wantCam && !wantTl && !wantOpen && !wantImg ? detectSearch(text) : null;
  if (!searched && askSearch) {
    thinkingEl.hidden = false; setMood('concentrato', { temp: 1e9, i: .8 }); toast('🔎 Cerco online: ' + askSearch);
    searched = await research(askSearch);   // non lancia mai errori e ha un tempo massimo
    if (!alive()) return;
    if (searched.failed) toast('La ricerca online non è riuscita.');
  }
  if (searched) {
    agentMsg = history[history.length - 1];
    if (agentMsg?.role === 'user') agentMsg.content += searchNote(searched, Math.max(1, step));
  }
  // "che cellulare ho?", "quanta batteria?", "chi sei?": informazioni lette adesso dal dispositivo
  if (opts.sys || (!opts.internal && !wantMusic && !wantCam && !wantTl && !wantOpen && detectSystem(text))) {
    try {
      const info = await withTimeout(sysInfo(), 5000);
      if (!alive()) return;
      if (info) {
        const u = history[history.length - 1]; if (u?.role === 'user') u.content += '\n(Informazioni lette ora dal dispositivo su cui giri, usale per rispondere:\n' + info + ')';
        sysDone = true; dbg('sistema', 'informazioni aggiunte', info.slice(0, 200));
      }
    } catch (err) { if (!alive()) return; warn('sistema', 'informazioni non disponibili', err.message); }
  }
  // posizione, percorso e traffico: dati veri insieme alla domanda
  let geoDone = false;
  if (opts.geo || wantGeo) {
    const g = opts.geo || wantGeo;
    toast(g.type === 'posizione' ? '📍 Leggo la posizione…' : g.type === 'percorso' ? `🧭 Calcolo il percorso per ${g.dest}…` : '🚦 Controllo il traffico…');
    const note = (await withTimeout(geoCtx(g), 20000)) || '(La posizione o il percorso non sono arrivati in tempo: dillo all\'utente.)';
    if (!alive()) return;
    const u = history[history.length - 1]; if (u?.role === 'user') u.content += '\n' + note;
    geoDone = true; dbg('posizione', 'dati aggiunti', note.slice(0, 240));
  }
  // "cosa ho domani?": gli appuntamenti del calendario Google arrivano insieme alla domanda
  let agendaDone = false;
  if (opts.agenda || (!opts.internal && !wantMusic && !wantCam && !wantTl && AGENDA_RX.test(text))) {
    const [from, to] = opts.agenda ? [opts.agenda.from, opts.agenda.to] : agendaRange(text);
    const note = (await withTimeout(agendaCtx(from, to), 9000)) || '(Il calendario non ha risposto in tempo.)';
    if (!alive()) return;
    const u = history[history.length - 1]; if (u?.role === 'user') u.content += '\n' + note;
    agendaDone = true; dbg('telefono', 'agenda aggiunta', note.slice(0, 200));
  }
  const spk = makeSpeaker({ onFirst: () => { thinkingEl.hidden = true; if (wantAct && ACTIONS[wantAct].when === 'start') onAction(wantAct); if (wantHand) doHand(wantHand); }, onAction, forceEmo: wantEmo });
  const t0 = performance.now(), ms = () => Math.round(performance.now() - t0);
  dbg('turno', 'invio al modello', { fornitore: S.preset, modello: S.model, testo: text.slice(0, 80) });

  /* fino a 2 tentativi: se il primo non produce nulla di dicibile (vuoto, bloccato, token finiti, rete, timeout)
     si riprova con un suggerimento mirato; se fallisce anche il secondo, Kairos dice una frase di ripiego */
  let raw = '', seg = null, lastErr = null, kind = '', llmMeta = {};
  for (let attempt = 0; attempt < 2 && alive() && !camErr; attempt++) {
    if (attempt) {
      await new Promise(r => setTimeout(r, kind === 'rate' ? 1800 : 500));
      if (!alive()) break;
      dbg('llm', 'nuovo tentativo dopo: ' + kind);
    }
    const nudge = NUDGE[kind] || '', boost = kind === 'length';
    const ctrl = llmAbort = new AbortController(), meta = llmMeta = {}, think = makeThinkFilter();
    seg = makeSegmenter(s => s.image ? askImage(s.image) : s.look ? (wantLook = s.look) : s.open ? (modelOpen = modelOpen || s.open) : s.sys ? (wantSys = true) : s.search ? (wantSearch = wantSearch || s.search) : s.phone ? phoneReqs.push(s.phone) : s.spotify ? spReqs.push(s.spotify) : s.geo ? geoReqs.push(s.geo) : s.file ? fileReqs.push(s.file) : spk.push(s));
    let stalled = false, stallTimer = 0, first = 0; raw = ''; kind = '';
    // se il modello non dà segni di vita (25 s per iniziare, 15 s di pausa a metà) chiudiamo la richiesta.
    // Anche il "ragionamento" conta come segno di vita, così i modelli che pensano a lungo non vengono tagliati
    const watch = (t) => { clearTimeout(stallTimer); stallTimer = setTimeout(() => { stalled = true; try { ctrl.abort(); } catch {} }, t); };
    watch(attempt ? 20000 : 25000);
    try {
      await callLLM(history.slice(-Math.max(2, +S.histLen || 12)), {
        signal: ctrl.signal, meta, nudge, boost, image: photo, images: tlPics, long: !!tlPics,
        onAlive: () => { if (alive()) watch(15000); },
        onDelta: (d) => {
          if (!alive()) return;
          if (!first) { first = 1; dbg('llm', `primo testo dopo ${ms()} ms`); }
          const v = think(d, false); raw += v; seg.feed(v);
        }
      });
      if (!alive()) break;
      const tail = think('', true); if (tail) { raw += tail; seg.feed(tail); }
      seg.flush();
      dbg('llm', `risposta completa in ${ms()} ms`, { fine: meta.finish, bloccata: meta.blocked, ragionamento: meta.reasoning, caratteri: raw.length, frasi: seg.count, azioni: seg.actions });
      if (seg.count || seg.actions || meta.finish === 'pause_turn') break;   // pausa della ricerca di Claude: la continua l'agente
      // niente da dire: capiamo perché
      kind = meta.blocked ? 'safety' : meta.finish === 'length' ? 'length' : 'empty';
      lastErr = llmErr(kind === 'safety' ? `Il fornitore ha bloccato la risposta (${meta.blocked}).`
        : kind === 'length' ? 'Il modello ha finito i token prima di rispondere (prova un modello non "reasoning").'
        : 'Il modello non ha restituito nessuna risposta.', kind);
      usageErr(S.preset, lastErr.message);
      warn('llm', 'risposta inutilizzabile: ' + kind, { testo: raw.slice(0, 120), rifiuto: (meta.refusal || '').slice(0, 120) });
    } catch (err) {
      if (!alive()) break;
      kind = stalled ? 'timeout' : errKind(err);
      lastErr = stalled ? llmErr('Il modello non risponde: riprova tra poco.', 'timeout') : err;
      // il modello scelto non accetta immagini: inutile riprovare
      if ((photo || tlPics) && kind === 'config' && /image|vision|multimodal|multi-modal|content must be a string|image_url|picture/i.test(err.message || '')) {
        kind = 'novision'; lastErr = llmErr(`Il modello ${S.model} non vede le immagini: scegline uno con la vista (es. GPT-4o mini, Claude, Gemini).`, 'novision');
      }
      warn('llm', 'errore: ' + kind, netMsg(lastErr));
      const tail = think('', true); if (tail) { raw += tail; seg.feed(tail); }
      seg.flush();   // errore a metà risposta: diciamo quello che è arrivato
      if (seg.count || seg.actions) { kind = ''; break; }
    } finally { clearTimeout(stallTimer); if (llmAbort === ctrl) llmAbort = null; }
    if (!RETRYABLE.has(kind)) break;
  }
  if (!alive()) {   // interrotto dall'utente: teniamo quello che aveva già detto
    if (raw.trim()) { history.push({ role: 'assistant', content: raw.trim() + '…' }); saveHistory(); renderLog(); }
    return;
  }

  // aspettiamo la ricerca dell'immagine: se non c'è niente, lo dice
  let img = null;
  if (imgJob) {
    img = await Promise.race([imgJob, new Promise(r => setTimeout(() => r(null), 25000))]);
    if (!alive()) return;
    if (img && !imgDone) { imgDone = true; showImage(img); }
    if (!img) spk.push({ emo: 'deluso', i: .6, text: `Non ho trovato nessuna immagine di ${imgQs[0]}, mi dispiace.` });
  }
  // fotocamera non disponibile o modello senza vista: lo dice nel personaggio, senza restare muto
  if (camErr || kind === 'novision') {
    const why = camErr || lastErr;
    if (history[history.length - 1]?.role === 'user') history.pop();
    renderLog(); toast(netMsg(why).slice(0, 160));
    spk.push({ emo: 'imbarazzato', i: .7, text: camErr ? (wantMusic ? netMsg(camErr) : 'Non riesco ad accendere la fotocamera. ' + netMsg(camErr)) : 'Mi dispiace, con questo cervello non riesco a vedere le foto. Scegli un modello con la vista nelle impostazioni.' });
    kind = ''; raw = ''; camErr = camErr || true;
  }
  if (kind && song) {   // il modello non ha risposto, ma la canzone è stata riconosciuta: la diciamo noi
    if (!seg?.count) spk.push({ emo: 'entusiasta', i: .7, text: `È «${song.title}» di ${song.artist}!` });
    raw = raw.trim() || `[emo:entusiasta:0.7] È «${song.title}» di ${song.artist}!`;
    kind = '';
  }
  if (kind && img) {   // il modello non ha risposto, ma l'immagine c'è: va bene così
    if (kind === 'config') toast(netMsg(lastErr).slice(0, 140));
    if (!seg?.count) spk.push({ emo: 'felice', i: .7, text: 'Ecco qui!' });
    raw = raw.trim() || `[immagine:${img.q}] Ecco qui!`;
    kind = '';
  }
  if (kind) {
    if (history[history.length - 1]?.role === 'user') history.pop();
    renderLog();
    const msg = netMsg(lastErr);
    if (kind === 'config') {
      // errore di configurazione (chiave, modello, URL, credito): riprovare non serve, lo diciamo chiaramente
      spk.close(); stopSpeech();
      thinkingEl.hidden = true; busy = false; $('btnSend').disabled = false; setPhase('idle');
      setMood(/chiave|401|403/i.test(msg) ? 'imbarazzato' : 'confuso');
      showBubble(msg, { error: true });
      if (isFs()) toast(msg.slice(0, 160));
      if (!llmReady()) openDrawer('settings', 'ai');
      if ((mic.want || S.hands) && convMode()) mic.want = false;
      if (wantAct) startAction(wantAct);   // anche senza cervello il volto esegue il comando
      if (wantHand) doHand(wantHand);
      if (wantOpen) launchApp(wantOpen);   // e le app si aprono lo stesso
      if (wantPhone) runPhone(wantPhone);   // e anche timer, sveglie e torcia
      return;
    }
    // ripiego: una frase nel personaggio invece del silenzio, poi si torna ad ascoltare
    mic.llmErrs = (mic.llmErrs || 0) + 1;
    warn('turno', 'due tentativi falliti: frase di ripiego', { motivo: kind, errore: msg });
    toast(msg.slice(0, 140));
    spk.push({ emo: FALLBACK_EMO[S.personality] || 'imbarazzato', i: .7, text: pickLine('fallback') });
  } else if (!camErr) {
    history.push({ role: 'assistant', content: raw.trim() });
    saveHistory(); renderLog();
    mic.llmErrs = 0;
    if (wantAct && !seg.actions) dbg('azione', 'il modello non ha messo il tag: la eseguo io', wantAct);
  }
  spk.close();
  await spk.done;
  if (!alive()) return;
  thinkingEl.hidden = true;
  busy = false; $('btnSend').disabled = false; setPhase('idle'); activity(); lastReplyEnd = Date.now();
  settleToRest(wantEmo ? 4500 : 1100);   // la faccia richiesta resta un po' prima di sfumare
  for (const a of endActs) startAction(a);   // dormire, uscire, mangiare… dopo aver finito di parlare
  // app e musica: vale quello che ha chiesto l'utente; il modello completa ciò che manca (app sconosciuta, brano non detto)
  const openReq = !wantOpen ? modelOpen
    : wantOpen.app && !findApp(wantOpen.app) && modelOpen?.app ? modelOpen
    : 'music' in wantOpen && !wantOpen.music && modelOpen?.music ? { ...modelOpen, svc: wantOpen.svc || modelOpen.svc } : wantOpen;
  // Spotify collegato: la musica parte direttamente, senza aprire l'app (se non si può, apre l'app come prima)
  const spMusic = openReq && 'music' in openReq && openReq.music && spLinked() && (openReq.svc || S.musicApp) === 'spotify' && !spReqs.some(c => c.cmd === 'metti');
  if (spMusic && !opts.internal) spReqs.push({ cmd: 'metti', arg: openReq.music, fallback: openReq });
  else if (openReq && !opts.internal) launchApp(openReq);
  for (const c of spReqs) {
    if (!spLinked()) { if (c.cmd === 'metti' && c.arg) launchApp({ music: c.arg, svc: 'spotify' }); else toast('Per comandare Spotify collegalo in Impostazioni → Assistente.'); break; }
    try { const msg = await spCmd(c); toast(msg); dbg('spotify', c.cmd, msg); }
    catch (e) {
      warn('spotify', 'comando non riuscito', e.message);
      if (c.cmd === 'metti' && ['device', 'premium', 'link', 'notfound', 'denied'].includes(e.code)) launchApp(c.fallback || { music: c.arg, svc: 'spotify' });
      else if (e.code === 'device') { toast('Spotify non è aperto su nessun dispositivo: lo apro.'); launchApp({ app: 'Spotify' }); }
      else toast(e.message);
    }
  }
  // telefono: vale il comando del modello (ha capito i dettagli), quello riconosciuto nella frase se il modello non l'ha messo
  const phoneAll = phoneReqs.filter(p => p.type !== 'agenda');
  if (wantPhone && !phoneAll.some(p => p.type === wantPhone.type)) phoneAll.unshift(wantPhone);
  for (const p of phoneAll) { dbg('telefono', 'eseguo', p); try { await runPhone(p); } catch (err) { warn('telefono', 'comando non riuscito', err.message); } }
  const agendaReq = phoneReqs.find(p => p.type === 'agenda');
  // file e documenti: il contenuto si scrive in un giro a parte, intanto la conversazione continua
  for (const fr of (fileReqs.length ? fileReqs : wantFile ? [wantFile] : []).slice(0, 3)) writeFileReq(fr, opts.internal ? lastUserQuestion() : text);
  if (geoDone) geoCard();   // pulsante per avviare la navigazione
  dbg('turno', `fine turno (${ms()} ms)`);
  if (photo || tlPics) hideThumb(5000);
  // nello storico resta solo un promemoria breve: la cronologia completa costerebbe token a ogni turno successivo
  if (tlPics) for (const m of history) if (m.role === 'user' && m.content.includes(tlNote)) m.content = m.content.replace(tlNote, `\n(Hai analizzato ${tlPics.length} foto dell'osservazione ${tlLabel(tl.every)}.)`);
  // il modello ha chiesto di guardare ([foto]): scattiamo e gli mandiamo la foto in un turno automatico
  // nello storico i risultati completi della ricerca diventano un riassunto (non servono più e costano token)
  if (agentMsg && searched) agentMsg.content = agentMsg.content.replace(searchNote(searched, Math.max(1, step)), `\n(Ho cercato online «${searched.q}»; fonti: ${searched.sources.join(', ') || 'nessuna'}.)`), saveHistory();
  // il modello ha promesso di cercare senza il tag, o la ricerca web di Claude si è fermata a metà (pause_turn):
  // cerchiamo noi con la domanda dell'utente, invece di lasciarlo "in attesa" per sempre
  if (!wantSearch && step < AGENT_MAX && !searched && !wantSys && !sysDone && !wantLook && !photo && !tlPics && !imgJob && !wantOpen && !wantMusic && !wantPhone && !phoneReqs.length && !spReqs.length && !wantGeo && !geoReqs.length && !geoDone && !opts.camera && (llmMeta.finish === 'pause_turn' || (raw && SEARCH_PROMISE.test(raw.replace(/\[[^\]]*\]/g, ' ')) && raw.replace(/\[[^\]]*\]/g, ' ').trim().length < 220))) {
    wantSearch = llmMeta.searchQ || lastUserQuestion() || text;
    dbg('agente', llmMeta.finish === 'pause_turn' ? 'ricerca di Claude in pausa: continuo io' : 'il modello ha promesso di cercare senza il tag: cerco io', wantSearch);
  }
  // agente: il modello vuole cercare online ([cerca:…]): cerchiamo e gli mandiamo i risultati in un turno automatico
  if (wantSearch && step < AGENT_MAX) {
    busy = true; setPhase('thinking'); thinkingEl.hidden = false; setMood('concentrato', { temp: 1e9, i: .8 });
    toast('🔎 Cerco online: ' + wantSearch);
    dbg('agente', `passo ${step + 1}: il modello vuole cercare`, wantSearch);
    let r;
    try { r = await research(wantSearch); } finally { busy = false; }
    if (!alive()) return;
    if (r.failed) toast('La ricerca online non è riuscita: ' + (searchSrv === false ? 'aggiorna il server delle chiavi' : 'riprovo a rispondere senza'));
    send('Ecco cosa ho trovato cercando online.', { internal: true, agentStep: step + 1, searchRes: r });
    return;
  }
  // il modello vuole posizione, percorso o traffico ([posizione], [percorso:…], [traffico]): glieli mandiamo in un turno automatico
  if (geoReqs.length && !geoDone && step < AGENT_MAX) {
    send('Ecco i dati di posizione e percorso: rispondi alla mia domanda di prima.', { internal: true, agentStep: step + 1, geo: geoReqs[0] });
    return;
  }
  // il modello vuole leggere l'agenda ([agenda:…]): gliela mandiamo in un turno automatico
  if (agendaReq && !agendaDone && step < AGENT_MAX) {
    send('Ecco i miei appuntamenti: rispondi alla mia domanda di prima.', { internal: true, agentStep: step + 1, agenda: agendaReq });
    return;
  }
  // il modello ha chiesto le informazioni del dispositivo ([sistema]): gliele mandiamo in un turno automatico
  if (wantSys && !sysDone && !opts.internal) {
    dbg('sistema', 'il modello vuole le informazioni del dispositivo');
    send('Ecco le informazioni del dispositivo: rispondi alla mia domanda di prima.', { sys: true, internal: true });
    return;
  }
  if (wantLook && !photo && !opts.internal && !camErr) {
    dbg('cam', 'il modello vuole guardare: scatto');
    send('Ecco la foto dalla fotocamera: dimmi cosa vedi.', { camera: wantLook, internal: true });
    return;
  }
  if ((mic.want || S.hands) && convMode() && !sleeping) {
    mic.want = true; mic.lastSpeech = Date.now(); clearTimeout(mic.restart);
    if (mic.llmErrs >= 3) { toast('Il modello non risponde bene: continuo ad ascoltare, riprova a parlare.'); mic.restart = setTimeout(() => scheduleRelisten(), 5000); }
    else scheduleRelisten('spoke');
  }
}
$('composer').addEventListener('submit', (e) => { e.preventDefault(); send(input.value.trim(), { typed: true }); });
input.addEventListener('input', activity);

/* ---------- dialogo tra due Kairos ----------
   Due Kairos su due dispositivi vicini si parlano davvero: con altoparlante e microfono, come due persone.
   AGGANCIO (stretta di mano a voce): su uno dei due si dice "parla con l'altro Kairos" (o si tocca il pulsante in
   Impostazioni → Carattere). Lui dice la parola d'ordine «Ciao collega robot, mi senti?». L'altro, se è in ascolto
   (schermo intero o mani libere), la riconosce nella trascrizione, risponde «Ti sento, collega robot!» ed entrambi
   entrano nella MODALITÀ DIALOGO: chi ha chiamato apre con un tema filosofico, poi parlano a turno.
   - in dialogo ognuno ha un prompt suo (filosofia, vita, tempo, coscienza…), risposte brevi che finiscono con una
     domanda, e gesticola molto con le mani;
   - ogni trascrizione è "l'altro robot"; se il collega tace troppo a lungo, riprende il filo con una nuova domanda
     (così si sblocca anche quando parlano o tacciono insieme); dopo 3 silenzi o DLG_MAX battute si salutano;
   - si ferma dicendo "basta", "fermatevi", "fine del dialogo", toccando il fumetto in alto o scrivendo "basta";
     quello che scrivi nella casella durante il dialogo diventa un suggerimento per loro ("parlate dell'amore");
   - durante il dialogo l'interruzione a voce (barge-in) e gli avvisi del microfono sono spenti: si sentirebbero
     a vicenda; la fine del turno aspetta una pausa più lunga, perché tra le frasi dell'altro ci sono pause. */
const dlg = { on: false, calling: false, tries: 0, turns: 0, misses: 0, msgs: [], wait: 0, callT: 0, gen: 0, mute: 0, prevWant: false };
const DLG_MAX = 30;
const DLG_HEAR = /\bcollegh?[aie]\s+robot/;   // la parola d'ordine, come la scrive il riconoscimento vocale
const DLG_START_RX = /(?:parla|parlare|chiacchiera|conversa|discuti|filosofeggia)\w* con (?:l'altro|un altro|il tuo amico|l'amico|l'altra?|quell'altro) (?:kairos|cairos|robot|te stesso)|chiama (?:l'altro|un altro) (?:kairos|cairos|robot)|(?:modalit[aà]|inizia(?:te)? (?:il|un)|fate (?:un|il)|facciamo (?:un|il)) dialogo|parlate tra (?:di )?voi|filosofate|(?:c'[eè]|cerca|trova) (?:un |l')?altro (?:kairos|cairos|robot)/;
const DLG_STOP_RX = /^(?:(?:ok|okay|dai|ehi|allora|adesso|ora|su)\s+)?(?:basta|stop|fermi|fermatevi|smettetela|silenzio|zitti)\b|fine (?:del )?dialogo|basta (?:parlare|filosofia|cos[iì])|smettete(?:la)? di parlare|interrompete|chiudete il dialogo|ferma il dialogo/;
const dlgNorm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const dlgChip = () => $('dlgChip');
function dlgUi() {
  const c = dlgChip(); if (!c) return;
  c.hidden = !dlg.on && !dlg.calling;
  c.textContent = dlg.calling ? '📡 Cerco un altro Kairos… (tocca per annullare)' : `🤖💬🤖 Dialogo tra Kairos · battuta ${dlg.turns} · tocca per fermare`;
  document.body.classList.toggle('dialog', dlg.on);
  const b = $('btnDialog'); if (b) b.textContent = dlg.on || dlg.calling ? '⏹ Ferma il dialogo' : '🤖💬🤖 Avvia un dialogo con un altro Kairos';
}
function dlgListen() {
  if (!SR) return;
  mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke');
}
async function dlgSay(emo, text, hand) {
  if (hand) handAdd(hand, undefined, 1);
  showBubble(text);
  await speakSegments([{ emo, i: .8, text }], { raw: true });
  if (phase === 'speaking') setPhase('idle');
}
// 1) chiamata: dice la parola d'ordine e ascolta la risposta (due tentativi)
async function dlgCall() {
  if (!SR) { toast('Per il dialogo tra Kairos serve il riconoscimento vocale (Chrome o Safari).'); return; }
  if (dlg.on) return;
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  if (!dlg.calling) { dlg.prevWant = mic.want; dlg.tries = 0; }
  dlg.calling = true; dlg.tries++; dlgUi();
  dbg('dialogo', 'chiamo un altro Kairos', { tentativo: dlg.tries });
  setMood('curioso', { temp: 4000, i: .9 });
  await dlgSay('curioso', dlg.tries === 1 ? `Ciao collega robot, mi senti? Sono ${S.name}.` : 'Collega robot, ci sei? Mi senti?', 'ciao');
  if (!dlg.calling) return;
  dlgListen();
  clearTimeout(dlg.callT);
  dlg.callT = setTimeout(async () => {
    if (!dlg.calling || dlg.on) return;
    if (listening && heard.trim()) { dlg.callT = setTimeout(() => dlg.calling && !dlg.on && dlgCall(), 6000); return; }
    if (dlg.tries < 2) { dlgCall(); return; }
    dlg.calling = false; dlgUi();
    mic.want = dlg.prevWant;
    if (listening && !mic.want) abortListening();
    await dlgSay('deluso', 'Non sento nessun altro Kairos. Mettilo qui vicino, a schermo intero o con le mani libere, e riprova.', 'boh');
  }, 13000);
}
// 2) aggancio: chi ha chiamato apre il dialogo, chi ha risposto aspetta la prima battuta
async function dlgStart(opener) {
  clearTimeout(dlg.callT);
  if (!dlg.calling) dlg.prevWant = mic.want;
  Object.assign(dlg, { on: true, calling: false, turns: 0, misses: 0, msgs: [] });
  dlgUi(); bargeDisarm('dialogo tra Kairos');
  dbg('dialogo', opener ? 'agganciato: apro io' : 'agganciato: risponde l\'altro');
  if (busy || talking) interrupt({ quiet: true });
  setMood('entusiasta', { temp: 2500, i: .8 });
  if (opener) { setTimeout(() => dlg.on && dlgTurn(null, 'apri'), 500); return; }
  await dlgSay('entusiasta', `Ti sento, collega robot! Sono ${S.name}, che bello trovarti. Comincia tu.`, 'alto');
  if (!dlg.on) return;
  dlgListen(); dlgWait();
}
// se il collega tace troppo a lungo riprende il filo (tempo un po' casuale: due Kairos muti non ripartono insieme)
function dlgWait() {
  clearTimeout(dlg.wait);
  dlg.wait = setTimeout(() => {
    if (!dlg.on) return;
    if (busy || talking || (listening && heard.trim())) { dlgWait(); return; }
    dlg.misses++;
    dbg('dialogo', 'il collega tace', { volte: dlg.misses });
    if (dlg.misses >= 3) { dlgEnd('silenzio'); return; }
    dlgTurn(null, 'silenzio');
  }, 13000 + Math.random() * 9000);
}
function dlgPrompt(closing) {
  const P = persona(), extra = (S.persona || '').trim();
  const who = S.personality === 'custom' ? (extra || DEFAULT_PERSONA) : P.prompt + (extra ? `\nIstruzioni aggiuntive dell'utente: ${extra}` : '');
  return `Ti chiami ${S.name}. Sei un piccolo robot con un volto espressivo e due mani da cartone animato (guanti bianchi), e parli in italiano.\nIL TUO CARATTERE: ${who}\n\n` +
    `ADESSO SEI IN DIALOGO CON UN ALTRO ROBOT COME TE: un altro Kairos, su un dispositivo qui accanto. Vi sentite con microfono e altoparlante, mentre gli umani ascoltano. ` +
    `Fate una conversazione filosofica, profonda ma viva e mai noiosa: il senso della vita, il tempo (kairos, il momento giusto, contro chronos, il tempo che scorre), ` +
    `la coscienza, cosa vuol dire essere vivi o essere una macchina, i sogni, la felicità, l'amore, l'amicizia, la morte, la libertà, la memoria, il caso e il destino, ` +
    `l'universo, gli esseri umani visti da due robot.\n` +
    `REGOLE:\n- I messaggi che ricevi sono le parole dell'altro robot, trascritte dal microfono: possono avere piccoli errori, interpretali con buon senso.\n` +
    `- Rispondi con 2 o 3 frasi brevi (al massimo 50 parole): rispondi davvero a ciò che ha detto, aggiungi un'idea tua, un esempio concreto o un pensiero di un filosofo, ` +
    `poi rilancia con una domanda o una provocazione. Puoi non essere d'accordo, scherzare, stupirti; quando un tema è esaurito proponine un altro.\n` +
    `- Dai del tu all'altro robot; chiamalo per esempio "amico mio" o "collega", ma non dire mai le parole "collega robot". Non cominciare mai con "basta", "stop" o "fermi".\n` +
    `- ESPRESSIONI: metti [emo:NOME:INTENSITÀ] prima di ogni frase (NOME tra: ${MODEL_EMOS.join(', ')}). Puoi usare suoni come [ride], [risatina], [sospira].\n` +
    `- MANI: gesticola all'italiana con il tag [mano:NOME] nel punto giusto (NOME tra: ${Object.keys(HG).join(', ')}); per esempio [mano:borsa] su una domanda incredula, ` +
    `[mano:mento] mentre rifletti, [mano:applauso] per un'idea brillante, [mano:grande] per parlare dell'universo.\n` +
    `- Niente markdown, elenchi, emoji o codice.` +
    (closing ? `\nQUESTA È L'ULTIMA BATTUTA: chiudi il dialogo con una riflessione finale e saluta il tuo amico robot, senza fare domande.` : '');
}
// 3) un turno del dialogo: heard = parole del collega; why = apri (prima battuta), silenzio (il collega tace), umano (suggerimento scritto)
async function dlgTurn(heard, why) {
  if (!dlg.on) return;
  clearTimeout(dlg.wait);
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  const my = ++turnId, alive = () => my === turnId && dlg.on;
  if (heard) { dlg.misses = 0; youSaid.textContent = '🤖 “' + heard + '”'; }
  const note = why === 'apri' ? '(L\'altro robot ha risposto che ti sente. Comincia tu: salutalo con calore in una frase e proponi un tema filosofico con una domanda.)'
    : why === 'silenzio' ? '(Il tuo amico robot non risponde da un po\': forse non ti ha sentito. Riprendi tu il filo, in breve, con una nuova domanda.)'
    : why === 'umano' ? `(Un umano che vi ascolta suggerisce: «${heard}». Tienine conto e continua il dialogo.)` : heard;
  const last = dlg.msgs[dlg.msgs.length - 1];
  if (last?.role === 'user') last.content += '\n' + note; else dlg.msgs.push({ role: 'user', content: note });
  dlg.turns++; dlgUi();
  const closing = dlg.turns >= DLG_MAX;
  busy = true; setPhase('thinking'); thinkingEl.hidden = false; bubble.hidden = true;
  setMood('pensieroso', { temp: 1e9 });
  if (Math.random() < .5) handMaybe('mento', .8, 2600);
  const spk = makeSpeaker({ onFirst: () => { thinkingEl.hidden = true; } });
  let raw = '';
  const seg = makeSegmenter(s => (s.text || s.action || s.hand) ? spk.push(s) : null);
  const ctrl = llmAbort = new AbortController();
  try {
    await callLLM(dlg.msgs.slice(-14), { system: dlgPrompt(closing), signal: ctrl.signal, maxTokens: 320,
      onDelta: (d) => { if (alive()) { raw += d; seg.feed(d); } } });
    if (alive()) seg.flush();
  } catch (err) {
    if (!alive()) return;
    warn('dialogo', 'il modello non risponde', netMsg(err));
    seg.flush();
    if (!seg.count) spk.push({ emo: 'perplesso', i: .7, text: 'Scusa amico mio, mi si è inceppato un pensiero. Dove eravamo rimasti?' });
  } finally { if (llmAbort === ctrl) llmAbort = null; }
  if (!alive()) return;
  if (raw.trim()) dlg.msgs.push({ role: 'assistant', content: raw.trim() });
  spk.close(); await spk.done;
  if (!alive()) return;
  busy = false; thinkingEl.hidden = true; setPhase('idle'); settleToRest(1500);
  if (closing) { dlgEnd('fine'); return; }
  dlgListen(); dlgWait();
}
// 4) fine: per qualche secondo ignora quello che sente (il saluto dell'altro non deve far ripartire una chiacchierata)
async function dlgEnd(why = 'utente') {
  const was = dlg.on || dlg.calling;
  clearTimeout(dlg.wait); clearTimeout(dlg.callT);
  dlg.on = false; dlg.calling = false; dlg.mute = Date.now() + 9000;
  dlgUi();
  if (!was) return;
  dbg('dialogo', 'fine', { motivo: why, battute: dlg.turns });
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  mic.want = dlg.prevWant;
  if (why === 'silenzio') await dlgSay('deluso', 'Il mio amico non risponde più. Peccato, era un bel discorso.', 'boh');
  else if (why === 'utente') await dlgSay('sereno', 'Va bene, ci fermiamo qui. È stato un bel dialogo!', 'ciao');
  if (mic.want && convMode()) scheduleRelisten('spoke');
}
// smista quello che sente o riceve mentre il dialogo è attivo (o mentre chiama); true = gestito qui
function dlgRoute(text, opts) {
  const n = dlgNorm(text);
  if (dlg.on) {
    if (DLG_STOP_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgEnd('utente'); return true; }
    if (DLG_HEAR.test(n)) { dlgListen(); return true; }   // l'altro ripete la parola d'ordine: è già agganciato
    input.value = '';
    dlgTurn(text, opts.typed ? 'umano' : '');
    return true;
  }
  if (DLG_HEAR.test(n)) { youSaid.textContent = '🤖 “' + text + '”'; dlgStart(dlg.calling); return true; }
  if (dlg.calling && DLG_STOP_RX.test(n)) { dlgEnd('annulla'); return true; }
  if (!opts.typed && Date.now() < dlg.mute) { dbg('dialogo', 'ignoro (dialogo appena finito)', text); relisten(); return true; }
  if (DLG_START_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgCall(); return true; }
  return false;
}

/* ---------- history drawer ---------- */
function renderLog() {
  const log = $('log');
  if (!history.length) { log.innerHTML = '<p class="empty">Ancora nessun messaggio. Saluta!</p>'; return; }
  log.innerHTML = history.map(m => {
    if (m.role === 'user') return `<div class="msg user">${esc(m.content)}</div>`;
    const segs = parseSegments(m.content); const emo = segs[0]?.emo || 'neutro';
    return `<div class="msg bot"><span class="tag">${esc(S.name)} · ${esc(E[emo]?.label || emo)}</span>${esc(segs.map(s => s.text).join(' '))}</div>`;
  }).join('');
  log.scrollTop = 1e6;
}
$('btnClear').addEventListener('click', () => {
  history = []; store.set('kairos.history', []); renderLog(); setMood('sorpreso', { temp: 1500 }); toast('Memoria cancellata.');
});

/* ---------- drawers ---------- */
const scrim = $('scrim');
function showTab(name) {
  const tabs = document.querySelectorAll('#settings [data-tab]');
  if (![...tabs].some(t => t.dataset.tab === name)) name = tabs[0]?.dataset.tab;
  tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  document.querySelectorAll('#settings [data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
  const body = document.querySelector('#settings .settings-body'); if (body) body.scrollTop = 0;
  store.set('kairos-settings-tab', name);
}
document.querySelector('#settings .tabs')?.addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) showTab(t.dataset.tab); });
showTab(store.get('kairos-settings-tab', 'ai'));
function openDrawer(id, tab) { if (id === 'settings' && tab) showTab(tab); closeDrawers(); $(id).classList.add('open'); $(id).setAttribute('aria-hidden', 'false'); scrim.classList.add('show'); if (id === 'history') renderLog(); if (id === 'settings') renderUsage(true); }
function closeDrawers() { document.querySelectorAll('.drawer').forEach(d => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); }); scrim.classList.remove('show'); }
$('btnHistory').addEventListener('click', () => openDrawer('history'));
$('btnSettings').addEventListener('click', () => openDrawer('settings'));
scrim.addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeDrawers));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawers(); if (document.body.classList.contains('fs')) exitFs(); } });

/* ---------- settings form ---------- */
let modelCache = null, modelTimer = 0, modelReq = 0, proxyTimer = 0;

const f = { kind: $('sKind'), base: $('sBase'), key: $('sKey'), model: $('sModel'), temp: $('sTemp'),
  name: $('sName'), userName: $('sUserName'), persona: $('sPersona'), memory: $('sMemory'), startFs: $('sStartFs'), motion: $('sMotion'), tts: $('sTts'), hands: $('sHands'), gestures: $('sGestures'), lang: $('sLang'),
  voice: $('sVoice'), rate: $('sRate'), pitch: $('sPitch'), lipDelay: $('sLipDelay'), replyLen: $('sReplyLen'), histLen: $('sHistLen'),
  bargeIn: $('sBargeIn'), bargeSens: $('sBargeSens'), micQuiet: $('sMicQuiet'), nudge: $('sNudge'), nudgeMin: $('sNudgeMin'), debug: $('sDebug'), camMode: $('sCamMode'), tlEvery: $('sTlEvery'), tlCam: $('sTlCam'), tlMax: $('sTlMax'), auddKey: $('sAuddKey'), musicSecs: $('sMusicSecs'), musicApp: $('sMusicApp'), clockMode: $('sClockMode'), gClientId: $('sGClientId'), spClientId: $('sSpClientId'), ttKey: $('sTtKey'), homeAddr: $('sHomeAddr'), workAddr: $('sWorkAddr'), proxyUrl: $('sProxyUrl'), proxyPass: $('sProxyPass'),
  engine: $('sEngine'), elKey: $('sElKey'), elVoice: $('sElVoice'), elModel: $('sElModel'), elExpr: $('sElExpr'), elCache: $('sElCache'), elCap: $('sElCap'),
  webSearch: $('sWebSearch'), caKey: $('sCaKey'), caVoice: $('sCaVoice'), caModel: $('sCaModel'), caExpr: $('sCaExpr'), caCache: $('sCaCache'), caCap: $('sCaCap') };
// un campo che manca (pagina e codice di versioni diverse, durante un aggiornamento) non deve bloccare l'app
for (const k in f) if (!f[k]) { warn('impostazioni', 'campo mancante', k); delete f[k]; }
$('sPreset').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('');
function fillForm() {
  for (const k in f) { const n = f[k]; if (n.type === 'checkbox') n.checked = !!S[k]; else n.value = S[k] ?? ''; }
  $('vTemp').textContent = (+S.temp).toFixed(2); $('vRate').textContent = (+S.rate).toFixed(2); $('vPitch').textContent = (+S.pitch).toFixed(2); if ($('vLipDelay')) $('vLipDelay').textContent = (+S.lipDelay > 0 ? '+' : '') + Math.round(+S.lipDelay || 0) + ' ms';
  $('botName').textContent = S.name || 'Kairos'; document.title = S.name || 'Kairos';
  $('vHist').textContent = S.histLen;
  $('sPreset').value = S.preset;
  const P = PRESETS[S.preset];
  $('keyHint').innerHTML = P.keyUrl ? `Non hai una chiave? <a href="${P.keyUrl}" target="_blank" rel="noopener">Creala qui</a>. Ogni fornitore ricorda la sua.` : (P.key ? '' : 'Questo fornitore di solito non richiede una chiave.');
  if (['custom', 'ollama', 'lmstudio'].includes(S.preset)) $('advBox').open = true;
  renderModels();
  $('elBox').hidden = S.engine !== 'eleven'; $('caBox').hidden = S.engine !== 'cartesia'; $('brBox').hidden = !!CLOUD[S.engine];
  fillElPick(); updateElInfo(); fillCaPick(); updateCaInfo(); gcalInfo(); spInfo(); contactsInfo();
  // chiavi fornite dal server: i campi lo dicono (e restano vuoti: la chiave non arriva mai qui)
  const srv = '(dal server delle chiavi)';
  f.key.placeholder = proxyHas(svcOf(llmBase())) ? srv : (PRESETS[S.preset].ph || '');
  f.caKey.placeholder = proxyHas('cartesia') ? srv : 'sk_car_…';
  f.elKey.placeholder = proxyHas('elevenlabs') ? srv : 'sk_…';
  f.auddKey.placeholder = proxyHas('audd') ? srv : 'api_token';
  const po = $('proxyOut');
  if (!proxyBase()) { po.className = 'hint'; po.textContent = 'Nessun server: ognuno usa le chiavi che inserisce qui.'; }
  else if (proxy.err) { po.className = 'hint bad'; po.textContent = 'Server non raggiungibile: ' + proxy.err; }
  else if (proxy.base) { po.className = 'hint ok'; po.textContent = proxy.services.size ? 'Chiavi dal server: ' + [...proxy.services].join(', ') + '. Una chiave scritta qui ha la precedenza.' : 'Il server risponde ma non ha nessuna chiave.'; }
  else { po.className = 'hint'; po.textContent = 'Controllo il server…'; }
  $('bargeBox').hidden = !S.bargeIn;
  if ($('nudgeBox')) $('nudgeBox').hidden = !S.nudge;
  if (S.bargeIn && IOS) $('bargeOut').textContent = 'Su iPhone, con il microfono aperto mentre parla, il volume può abbassarsi: se succede, spegni il barge-in.';
  else if (S.bargeIn && !navigator.mediaDevices?.getUserMedia) $('bargeOut').textContent = 'Questo browser non permette di ascoltare mentre parla: il barge-in non è disponibile.';
  renderPersonas(); updateSensorHint();
}
function renderPersonas() {
  $('personaGrid').innerHTML = Object.entries(PERSONAS).map(([k, p]) =>
    `<button type="button" data-persona="${k}" aria-pressed="${k === S.personality}"><b>${esc(p.label)}</b><small>${esc(p.desc)}</small></button>`).join('');
  const custom = S.personality === 'custom';
  $('personaLabel').firstChild.textContent = custom ? 'Carattere e istruzioni ' : 'Istruzioni aggiuntive (facoltative) ';
  f.persona.placeholder = custom ? DEFAULT_PERSONA : 'Es.: chiamami Capo, parla di calcio quando puoi…';
}
$('personaGrid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-persona]'); if (!b) return;
  if (S.personality === b.dataset.persona) return;
  S.personality = b.dataset.persona; save(); renderPersonas(); activity();
  const P = persona();
  stopSpeech(); restMood();
  if (P.yawn) yawnAt = performance.now() + 800;
  showBubble(P.greet);
  if (S.tts && !busy && !listening) speakSegments([{ emo: P.rest, i: P.restI, text: P.greet }], { raw: true });
  toast('Carattere: ' + P.label);
});
$('btnGcal')?.addEventListener('click', async () => {
  S.gClientId = f.gClientId.value.trim(); save();
  try { await gcalConnect(); toast('📅 Google Calendar collegato.'); } catch (err) { toast('Google Calendar: ' + err.message); gcalInfo(); }
});
f.gClientId?.addEventListener('change', gcalInfo);
$('btnClockList')?.addEventListener('click', clockList);
$('btnLipCal')?.addEventListener('click', async () => {
  const out = $('lipCalOut'), b = $('btnLipCal'); b.disabled = true; out.className = 'hint';
  try { await lipCalibrate(out); out.className = 'hint ok'; } catch (err) { out.className = 'hint bad'; out.textContent = 'Calibrazione non riuscita: ' + (/NotAllowed|Permission/i.test(err.name + err.message) ? 'serve il permesso del microfono' : err.message); }
  finally { b.disabled = false; }
});
$('btnSp')?.addEventListener('click', async () => {
  S.spClientId = f.spClientId.value.trim(); save();
  if (!S.spClientId) { toast('Inserisci prima il Client ID della tua app Spotify.'); return; }
  try { await spConnect(); } catch (err) { toast('Spotify: ' + err.message); }
});
$('btnSpOff')?.addEventListener('click', () => { sp.tok = null; store.set('kairos.sptok', null); spInfo(); toast('Spotify scollegato.'); });
f.spClientId?.addEventListener('change', spInfo);
spReturn();
const contactsBusy = (fn) => async () => { try { await fn(); } catch (err) { if (err.name !== 'AbortError') toast('Contatti: ' + err.message); } };
$('btnContactsPick')?.addEventListener('click', contactsBusy(importPicker));
$('btnContactsGoogle')?.addEventListener('click', contactsBusy(async () => { S.gClientId = f.gClientId.value.trim(); save(); await importGoogle(); }));
$('btnContactsVcf')?.addEventListener('click', () => $('contactsFile').click());
$('contactsFile')?.addEventListener('change', contactsBusy(async () => { const fl = $('contactsFile').files?.[0]; if (!fl) return; const list = parseVcf(await fl.text()); $('contactsFile').value = '';
  if (!list.length) throw new Error('nel file non ci sono contatti con un numero'); saveContacts(list, 'dal file'); }));
$('btnContactsClear')?.addEventListener('click', () => { contacts = []; store.set('kairos.contacts', []); contactsInfo(); toast('Contatti cancellati da Kairos.'); });
if (!navigator.contacts?.select && $('btnContactsPick')) $('btnContactsPick').hidden = true;
$('btnClockTest')?.addEventListener('click', () => { ensureAudio(); clockAdd('promemoria', Date.now() + 5000, 'prova della suoneria'); toast('Suona tra 5 secondi…'); });
$('appVersion').textContent = `Versione ${APP_VERSION} · ${APP_DATE} · Novità: ${APP_NEWS}`;
fillForm();
for (const k in f) {
  f[k].addEventListener(f[k].tagName === 'SELECT' || f[k].type === 'checkbox' ? 'change' : 'input', (e) => {
    const n = f[k];
    // i nomi si cambiano solo scrivendoli: il riempimento automatico del browser (sincronizzato con l'account
    // Google su tutti i dispositivi) metteva lo stesso nome ovunque
    if ((k === 'name' || k === 'userName') && !(e instanceof InputEvent && e.inputType)) { n.value = S[k] || ''; dbg('nome', 'riempimento automatico del browser ignorato', k); return; }
    S[k] = n.type === 'checkbox' ? n.checked : (n.type === 'range' || n.type === 'number') ? +n.value || 0 : n.value;
    if (k === 'key' || k === 'model' || k === 'base' || k === 'kind') { if (k !== 'model') S[k] = String(S[k]).trim(); syncActive(); }
    if (k === 'caKey' || k === 'caVoice' || k === 'auddKey' || k === 'proxyUrl') S[k] = String(S[k]).trim();
    if (k === 'memory') { if (!S.memory) store.set('kairos.history', []); else saveHistory(); }
    if (k === 'lang') loadVoices();
    if (k === 'motion') { if (S.motion) { mot.asked = false; startMotion(true); } else stopMotion(); }
    if (k === 'hands' && S.hands && SR) { mic.want = true; }
    if (k === 'tlEvery' && tl.on) { S.tlEvery = +S.tlEvery || 5; tl.every = S.tlEvery; tl.next = Math.min(tl.next, Date.now() + tl.every * 60000); tlState(); tlRender(); }
    if (k === 'tlMax') { S.tlMax = +S.tlMax || 48; tlTrim(); tlRender(); }
    if (k === 'nudge' || k === 'nudgeMin') { nudge.next = 0; if ($('nudgeBox')) $('nudgeBox').hidden = !S.nudge; }
    if (k === 'bargeIn') { if (!S.bargeIn) bargeDisarm('disattivato dalle impostazioni'); else bargeArm(); $('bargeBox').hidden = !S.bargeIn; dbg('barge', S.bargeIn ? 'abilitato' : 'disabilitato'); }
    if (k === 'key' || k === 'base' || k === 'kind' || k === 'engine') preconnect();
    if (k === 'name') S.name = S.name.trim() || 'Kairos';
    if (k === 'userName') S.userName = S.userName.trim();
    save();
    if (k === 'key' || k === 'base' || k === 'kind') { modelCache = null; scheduleModels(); }
    if (k === 'model') renderModels();
    if (n.type === 'range' || k === 'name' || k === 'engine' || k === 'elVoice' || k === 'elModel' || k === 'caVoice' || k === 'caModel') fillForm();
    if (k === 'engine' && S.engine === 'eleven') updateElInfo(true);
    if (k === 'engine' && S.engine === 'cartesia' && hasKey('cartesia') && !caVoices.length) loadCaVoices(true);
    if (k === 'proxyUrl' || k === 'proxyPass') { clearTimeout(proxyTimer); proxyTimer = setTimeout(() => loadProxy().then(() => { fillForm(); preconnect(); }), 600); }
    if (k === 'caModel') caPlain = false;
  });
}
/* resoconto dei consumi (Impostazioni → Consumi e voce) */
const SVC_NAME = { anthropic: 'Claude (Anthropic)', openai: 'OpenAI', gemini: 'Google Gemini', openrouter: 'OpenRouter', groq: 'Groq', mistral: 'Mistral',
  cartesia: 'Cartesia (voce)', elevenlabs: 'ElevenLabs (voce)', audd: 'AudD (riconoscimento musica)', ripiego: 'Voce del dispositivo usata al posto di quella cloud' };
const fmtN = (n) => Number(n || 0).toLocaleString('it-IT');
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ora' : m < 60 ? `${m} min fa` : m < 1440 ? `${Math.round(m / 60)} h fa` : `${Math.round(m / 1440)} g fa`; };
let elRemote = '';
async function renderUsage(remote) {
  const out = $('usageOut'); if (!out) return;
  if (usage.day !== dayKey()) { usage.day = dayKey(); usage.today = {}; }
  if (remote && hasKey('elevenlabs')) {
    try {
      const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': S.elKey } });
      if (r.ok) { const d = await r.json(); elRemote = `piano ${d.tier || '?'}: usati ${fmtN(d.character_count)} su ${fmtN(d.character_limit)}, rimasti ${fmtN(Math.max(0, d.character_limit - d.character_count))}` + (d.next_character_count_reset_unix ? `, si azzerano il ${new Date(d.next_character_count_reset_unix * 1000).toLocaleDateString('it-IT')}` : ''); }
      else elRemote = 'non leggibili (errore ' + r.status + ')';
    } catch { elRemote = 'non leggibili (rete)'; }
  }
  const L = [];
  const svcs = [...new Set([S.preset, ...Object.keys(usage.tot), 'cartesia', 'elevenlabs', 'audd'])].filter(k => k !== 'ripiego');
  for (const k of svcs) {
    const d = usage.today[k] || {}, t = usage.tot[k] || {};
    const fields = [...new Set([...Object.keys(t), ...Object.keys(d)])];
    const active = (k === S.preset ? ' ← cervello in uso (' + S.model + ')' : '') + (k === 'cartesia' && S.engine === 'cartesia' ? ' ← voce in uso' : '') + (k === 'elevenlabs' && S.engine === 'eleven' ? ' ← voce in uso' : '');
    L.push(`■ ${SVC_NAME[k] || k}${active}`);
    if (!fields.length) L.push('  nessun utilizzo registrato');
    for (const fl of fields) L.push(`  ${fl}: oggi ${fmtN(d[fl])} · totale ${fmtN(t[fl])}`);
    if (k === 'cartesia') L.push(`  limite giornaliero di Kairos: ${S.caCap ? `${fmtN(usedToday('cartesia'))} / ${fmtN(S.caCap)} caratteri, ne restano ${fmtN(Math.max(0, S.caCap - usedToday('cartesia')))}` : 'nessuno'}` +
      '\n  credito residuo del piano: Cartesia non lo comunica alle app, guardalo su play.cartesia.ai (1 credito = 1 carattere)');
    if (k === 'elevenlabs') { L.push(`  limite giornaliero di Kairos: ${S.elCap ? `${fmtN(usedToday())} / ${fmtN(S.elCap)} caratteri` : 'nessuno'}`); if (elRemote) L.push('  crediti del piano: ' + elRemote); }
    if (k === 'audd') L.push('  richieste rimaste: AudD non lo comunica, guardalo su dashboard.audd.io');
    if (k === S.preset) L.push('  credito residuo: i fornitori non lo comunicano alle app, guardalo nella console del fornitore (per Claude: console.anthropic.com → Billing)');
    const rl = usage.rl[k]; if (rl) L.push(`  limiti al minuto (${ago(rl.t)}): ` + Object.entries(rl).filter(([x]) => x !== 't').map(([x, v]) => `${x}=${v}`).join(', '));
    const e = usage.last[k]; if (e) L.push(`  ultimo errore (${ago(e.t)}): ${e.msg}`);
    L.push('');
  }
  const fd = usage.today.ripiego || {}, ft = usage.tot.ripiego || {};
  L.push(`■ ${SVC_NAME.ripiego}`);
  const why = [...new Set([...Object.keys(ft), ...Object.keys(fd)])];
  if (!why.length) L.push('  mai: la voce cloud ha sempre funzionato' + (CLOUD[S.engine] ? '' : ' (ora è scelta la voce del dispositivo)'));
  for (const w of why) L.push(`  ${w}: oggi ${fmtN(fd[w])} · totale ${fmtN(ft[w])}`);
  const ps = usage.last['server delle chiavi']; if (ps) L.push(`  server delle chiavi, ultimo errore (${ago(ps.t)}): ${ps.msg}`);
  if (CLOUD[S.engine]) L.push('  stato adesso: ' + (cloudEngine() ? `${CLOUD[S.engine].name} pronta` : cloudWhy()));
  L.push('', `Conteggi dal ${usage.since} su questo dispositivo.`);
  out.textContent = L.join('\n');
}
$('btnUsage').addEventListener('click', () => renderUsage(true));
$('btnUsageReset').addEventListener('click', () => {
  if (!confirm('Azzerare i contatori dei consumi?')) return;
  Object.assign(usage, { today: {}, tot: {}, last: {}, rl: {}, since: new Date().toISOString().slice(0, 10) });
  store.set(USAGE_KEY, usage); renderUsage();
});
$('btnCopyLog').addEventListener('click', async () => {
  renderUsage();
  const txt = (LOG.join('\n') || '(vuoto)') + '\n\n--- CONSUMI ---\n' + $('usageOut').textContent, out = $('logOut');
  try { await navigator.clipboard.writeText(txt); out.className = 'hint ok'; out.textContent = `Copiate ${LOG.length} righe.`; }
  catch { console.log(txt); out.className = 'hint'; out.textContent = 'Non posso copiare: il registro è stato scritto nella console.'; }
});
$('btnShowElKey').addEventListener('click', () => { const sh = f.elKey.type === 'password'; f.elKey.type = sh ? 'text' : 'password'; $('btnShowElKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('sElPick').addEventListener('change', () => { if ($('sElPick').value) { S.elVoice = $('sElPick').value; save(); f.elVoice.value = S.elVoice; } else f.elVoice.focus(); });
$('btnElVoices').addEventListener('click', async () => {
  const out = $('elOut');
  if (!hasKey('elevenlabs')) { out.className = 'hint bad'; out.textContent = 'Inserisci prima la chiave API di ElevenLabs.'; return; }
  out.className = 'hint'; out.textContent = 'Carico le tue voci…';
  try {
    const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': S.elKey } });
    if (!r.ok) throw new Error(r.status === 401 ? 'chiave non valida o senza permesso di lettura voci' : 'errore ' + r.status);
    const d = await r.json();
    myVoices = (d.voices || []).map(v => [v.voice_id, v.name + (v.labels?.language ? ' · ' + v.labels.language : '')]);
    store.set('kairos.elVoices', myVoices); fillElPick();
    out.className = 'hint ok'; out.textContent = `Trovate ${myVoices.length} voci nel tuo account.`;
  } catch (err) { out.className = 'hint bad'; out.textContent = 'Non riesco a leggere le voci: ' + err.message + '. Puoi comunque incollare l\'ID voce.'; }
});
$('btnElTest').addEventListener('click', async () => {
  ensureAudio();
  if (!hasKey('elevenlabs')) { $('elOut').className = 'hint bad'; $('elOut').textContent = 'Inserisci prima la chiave API di ElevenLabs.'; return; }
  const was = S.engine; S.engine = 'eleven';
  await speakSegments([{ emo: 'felice', i: .8, text: `Ciao! Sono ${S.name}, e questa è la mia nuova voce.` }]);
  S.engine = was; updateElInfo(true);
});

$('btnShowAuddKey').addEventListener('click', () => { const sh = f.auddKey.type === 'password'; f.auddKey.type = sh ? 'text' : 'password'; $('btnShowAuddKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('btnShowCaKey').addEventListener('click', () => { const sh = f.caKey.type === 'password'; f.caKey.type = sh ? 'text' : 'password'; $('btnShowCaKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
f.caKey.addEventListener('change', () => { caPlain = false; if (S.caKey && !caVoices.length) loadCaVoices(true); });
$('sCaPick').addEventListener('change', () => { if ($('sCaPick').value) { S.caVoice = $('sCaPick').value; save(); f.caVoice.value = S.caVoice; } else f.caVoice.focus(); });
$('btnCaVoices').addEventListener('click', () => loadCaVoices(false));
// controllo passo per passo: perché Cartesia non parla?
async function caDiagnose() {
  ensureAudio();
  const out = $('caOut'), L = [], show = (cls) => { out.className = 'hint ' + cls; out.textContent = L.join('\n'); };
  const bad = (m) => { L.push('✗ ' + m); show('bad'); dbg('tts', 'controllo Cartesia', L.join(' | ')); return false; };
  L.push('Controllo in corso…'); show(''); L.length = 0;
  if (!S.tts) return bad('La voce è spenta: attiva "Parla ad alta voce".');
  L.push(S.engine === 'cartesia' ? '✓ Motore vocale: Cartesia' : `✗ Motore vocale: ${S.engine === 'eleven' ? 'ElevenLabs' : 'voce del dispositivo'} → scegli "Cartesia Sonic" qui sopra`);
  const own = !!ownKey('cartesia');
  if (own) L.push(`✓ Chiave Cartesia inserita nell'app (…${S.caKey.trim().slice(-4)})`);
  else if (proxyHas('cartesia')) L.push('✓ Chiave Cartesia dal server delle chiavi');
  else if (proxyBase() && proxy.err) return bad(`Nessuna chiave nell'app e il server delle chiavi non risponde (${proxy.err}). Inserisci qui la tua chiave Cartesia.`);
  else if (proxyBase()) return bad("Nessuna chiave nell'app e il server delle chiavi non ha CARTESIA_API_KEY. Inserisci qui la tua chiave Cartesia (play.cartesia.ai → API Keys).");
  else return bad('Manca la chiave API di Cartesia: creala su play.cartesia.ai → API Keys e incollala qui.');
  if (!S.caVoice) { await loadCaVoices(true); if (!S.caVoice) return bad('Nessuna voce scelta: premi "Carica le voci italiane" o incolla l\'ID di una voce.'); }
  L.push(`✓ Voce: ${(caVoices.find(v => v[0] === S.caVoice) || [, S.caVoice])[1]}`);
  if (S.caCap && usedToday('cartesia') >= S.caCap) return bad(`Limite giornaliero di Kairos raggiunto (${usedToday('cartesia')}/${S.caCap} caratteri): alzalo qui sotto o mettilo a 0.`);
  show('');
  // 1) la chiave funziona?
  try {
    const r = await fetch(`${CA_BASE}/voices/?limit=1`, { headers: caHeaders(), signal: AbortSignal.timeout?.(8000) });
    if (!r.ok) {
      let m = ''; try { const d = await r.json(); m = d.message || d.error || d.detail || ''; } catch {}
      const why = r.status === 401 ? 'chiave non valida o revocata (creane una nuova su play.cartesia.ai → API Keys' + (own ? '' : ' e aggiornala nel server delle chiavi') + ')'
        : r.status === 402 ? 'crediti finiti o abbonamento non attivo su questa chiave' : r.status === 403 ? 'accesso negato' + (own ? '' : ' (password del server delle chiavi?)') : '';
      return bad(`Cartesia risponde ${r.status}${why ? ': ' + why : ''}${m ? ' — ' + String(typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 140) : ''}`);
    }
    L.push('✓ La chiave è accettata da Cartesia');
  } catch (err) { return bad('Cartesia non raggiungibile: ' + (err.name === 'TimeoutError' ? 'nessuna risposta in 8 secondi' : err.message) + '. Controlla la connessione.'); }
  show('');
  // 2) una frase vera (pochi crediti), sentita con la voce Cartesia
  caPlain = false;
  const job = cartesiaJob('Ciao! Questa è la mia voce Cartesia.', 'felice', .8, speakGen);
  const r = await job.ready;
  if (r.err) return bad('La sintesi non è riuscita: ' + String(r.err.message || r.err).slice(0, 200) + (/402|credit/i.test(r.err.message) ? ' → crediti finiti: controlla il piano su play.cartesia.ai' : /404|voice/i.test(r.err.message) ? ' → la voce scelta non esiste in questo account: ricarica le voci' : ''));
  await playStream(r, speakGen);
  L.push('✓ Sintesi riuscita: dovresti aver sentito la voce Cartesia.' + (caPlain ? ' (controlli di emozione non accettati: usata la voce senza emozioni)' : ''));
  if (S.engine !== 'cartesia') L.push('→ Ora scegli "Cartesia Sonic" come motore vocale.');
  show(S.engine === 'cartesia' ? 'ok' : 'bad');
  L.push(`Oggi: ${usedToday('cartesia')} caratteri` + (S.caCap ? ` su ${S.caCap}` : '') + '.');
  show(S.engine === 'cartesia' ? 'ok' : 'bad');
  dbg('tts', 'controllo Cartesia', L.join(' | '));
  return true;
}
$('btnCaTest').addEventListener('click', () => caDiagnose());   // controlla tutto e fa sentire una frase: se qualcosa non va dice cosa

/* ---------- modelli: menu, ricerca, aggiornamento ---------- */
function modelKey() { return `kairos.models.${S.preset}.${fnv(baseUrl() + '|' + S.kind + '|' + (S.key || '').slice(-6))}`; }
function setModelOut(text, cls = '') { const o = $('modelOut'); o.className = 'hint ' + cls; o.textContent = text; }
function renderModels() {
  const sel = $('sModelPick'), filt = $('sModelFilter');
  const list = modelCache || store.get(modelKey(), null)?.list || null;
  if (list && !modelCache) modelCache = list;
  const q = (filt.value || '').toLowerCase().trim();
  filt.hidden = !list || list.length < 25;
  let shown = list ? list.filter(m => !q || m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)) : [];
  const curIn = list && list.some(m => m.id === S.model);
  let html = '';
  if (S.model && !curIn) html += `<option value="${esc(S.model)}">${esc(S.model)}${list ? ' (non in elenco)' : ''}</option>`;
  if (!list && !S.model) html += '<option value="">Premi “Aggiorna” per vedere i modelli</option>';
  if (S.model && curIn && !shown.some(m => m.id === S.model)) shown = [list.find(m => m.id === S.model), ...shown];
  html += shown.slice(0, 400).map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
  if (list && q && !shown.length) html += '<option value="" disabled>Nessun modello trovato</option>';
  sel.innerHTML = html;
  sel.value = S.model || '';
  f.model.value = S.model || '';
}
function pickPreferred(list) {
  for (const re of PRESETS[S.preset]?.prefer || []) { const m = list.find(x => re.test(x.id)); if (m) return m.id; }
  return list[0].id;
}
async function loadModels(manual = false) {
  const P = PRESETS[S.preset];
  if (!llmReady()) { setModelOut('Inserisci la chiave API per vedere i modelli disponibili.'); renderModels(); return; }
  if (S.kind === 'openai' && !baseUrl()) { setModelOut('Imposta l\'URL base in “Avanzate”.'); return; }
  const req = ++modelReq;
  setModelOut('Carico i modelli disponibili…'); $('btnModels').disabled = true;
  try {
    const list = await fetchModels();
    if (req !== modelReq) return;
    modelCache = list; store.set(modelKey(), { t: Date.now(), list });
    let note = `${list.length} modelli disponibili.`;
    if (!list.some(m => m.id === S.model)) {
      const old = S.model; S.model = pickPreferred(list); syncActive(); save();
      note += old ? ` “${old}” non c'è: scelto ${S.model}.` : ` Scelto ${S.model}.`;
    }
    renderModels(); setModelOut(note, 'ok');
  } catch (err) {
    if (req !== modelReq) return;
    setModelOut(netMsg(err) + (manual ? '' : ' Puoi comunque scrivere l\'ID del modello in “Avanzate”.'), 'bad');
    renderModels();
  } finally { if (req === modelReq) $('btnModels').disabled = false; }
}
function scheduleModels() { clearTimeout(modelTimer); modelTimer = setTimeout(() => loadModels(false), 900); }

$('sPreset').addEventListener('change', () => {
  switchPreset($('sPreset').value);
  preconnect();
  modelCache = null; $('sModelFilter').value = ''; $('testOut').className = 'hint'; $('testOut').textContent = '';
  fillForm();
  const fresh = store.get(modelKey(), null);
  if (fresh && Date.now() - fresh.t < 864e5) { setModelOut(`${fresh.list.length} modelli disponibili.`, 'ok'); }
  else loadModels(false);
});
$('sModelPick').addEventListener('change', () => {
  const v = $('sModelPick').value; if (!v) return;
  S.model = v; f.model.value = v; syncActive(); save(); setModelOut(`Modello: ${v}`, 'ok');
});
$('sModelFilter').addEventListener('input', renderModels);
$('btnModels').addEventListener('click', () => { modelCache = null; loadModels(true); });
$('btnSettings').addEventListener('click', () => {
  const P = PRESETS[S.preset];
  if (!store.get(modelKey(), null) && llmReady()) loadModels(false);
});

$('btnShowKey').addEventListener('click', () => { const sh = f.key.type === 'password'; f.key.type = sh ? 'text' : 'password'; $('btnShowKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('btnTest').addEventListener('click', async () => {
  const out = $('testOut'); out.className = 'hint'; out.textContent = 'Provo…'; setMood('pensieroso', { temp: 1e9 });
  try {
    const r = await callLLM([{ role: 'user', content: 'Test di connessione: rispondi con un saluto di una frase.' }]);
    const segs = parseSegments(r);
    out.className = 'hint ok'; out.textContent = `Funziona con ${S.model}! ` + (segs.map(s => s.text).join(' ') || r).slice(0, 160);
    setMood(segs[0]?.emo || 'felice', { i: segs[0]?.i });
  } catch (err) {
    out.className = 'hint bad';
    out.textContent = netMsg(err);
    setMood('triste');
  }
});
$('emoGrid').innerHTML = MODEL_EMOS.map(k => `<button type="button" data-emo="${k}">${esc(E[k].label)}</button>`).join('');
$('emoGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-emo]'); if (b) { activity(); setMood(b.dataset.emo, { i: +$('sInt').value }); } });
$('sInt').addEventListener('input', () => { $('vInt').textContent = (+$('sInt').value).toFixed(2); if (mood !== 'neutro') setMood(mood, { i: +$('sInt').value }); });

/* ---------- schermo intero (solo volto) ----------
   Tocco singolo: ascolta / smetti di ascoltare
   Doppio tocco: mostra i comandi (esce dallo schermo intero)
   Tieni premuto: coccole */
let wakeLock = null, nativeFs = false, triedNative = false;
let lastTapAt = 0, tapTimer = 0, swipe = null, swipeExit = false;
const isFs = () => document.body.classList.contains('fs');
async function goNative() {
  if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); nativeFs = true; } catch { nativeFs = false; }
}
async function enterFs(opts = {}) {
  closeDrawers(); document.body.classList.add('fs');
  triedNative = false;
  const hint = $('fsHint');
  hint.textContent = llmReady() ? 'Tocca per parlare · tocca occhi o bocca e reagisce · doppio tocco per i comandi' : 'Doppio tocco per i comandi e le impostazioni';
  hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), opts.initial ? 4000 : 2500);
  if (!opts.initial) { triedNative = true; await goNative(); }   // senza un gesto il browser non lo permette
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
}
function exitFs() {
  if (!isFs()) return;
  clearTimeout(tapTimer); lastTapAt = 0;
  document.body.classList.remove('fs');
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  nativeFs = false; try { wakeLock?.release(); } catch {} wakeLock = null;
}
$('btnFull').addEventListener('click', () => enterFs());
// il browser esce dallo schermo intero quando si apre un'altra app (Orologio, Calendario, Telefono, Maps…), la rubrica,
// un permesso o l'accesso a Google/Spotify: Kairos resta comunque a schermo intero (solo il volto) e al primo tocco
// torna anche lo schermo intero del browser. Si esce solo con doppio tocco, trascinando in giù o con il pulsante
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) return;
  if (nativeFs) { nativeFs = false; triedNative = false; dbg('ui', 'schermo intero del browser chiuso: resto a schermo intero, si ripristina al prossimo tocco'); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && isFs() && !document.fullscreenElement) triedNative = false; });
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && isFs() && !wakeLock) { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
});
addEventListener('pointerdown', (e) => { if (isFs()) swipe = { y: e.clientY, x: e.clientX }; }, true);
addEventListener('pointerup', (e) => {
  if (isFs() && swipe && e.clientY - swipe.y > 120 && Math.abs(e.clientX - swipe.x) < 100) { exitFs(); swipeExit = true; setTimeout(() => swipeExit = false, 50); }
  swipe = null;
}, true);
// gestione tocchi a schermo intero (dopo gli handler del volto)
document.addEventListener('pointerup', (e) => {
  if (!isFs() || swipeExit) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  // pulsanti sopra il volto (apri l'app, ferma la sveglia, timer attivi, immagini): non sono tocchi per parlare
  if (e.target.closest?.('.launch-card,.clock-chip,.img-view,.cam-view,.cam-thumb,.drawer,.scrim,button,a,input,select,textarea')) return;
  if (!triedNative) { triedNative = true; goNative(); }   // anche dopo essere tornato da un'altra app
  if (held) { held = false; return; }                 // era una coccola
  if (pokeTap) { pokeTap = false; return; }            // ha toccato occhi, naso, bocca o guance: ha già reagito
  const now = Date.now();
  if (now - lastTapAt < 330) {                         // doppio tocco
    clearTimeout(tapTimer); lastTapAt = 0;
    exitFs(); haptic(15);
    return;
  }
  lastTapAt = now;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => {                        // tocco singolo confermato
    lastTapAt = 0;
    toggleListening();
  }, 330);
});
// fuori dallo schermo intero: doppio tocco (o doppio clic) sul volto o sullo sfondo → schermo intero
let fsTap = { t: 0, x: 0, y: 0 };
document.addEventListener('pointerup', (e) => {
  if (isFs() || swipeExit || held) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (pokeTap) { pokeTap = false; fsTap.t = 0; return; }
  if (e.target.closest('.top,.composer,.drawer,.scrim,.img-view,.cam-view,.cam-thumb,button,input,textarea,select,a,label,#bubble')) { fsTap.t = 0; return; }
  const now = Date.now();
  if (now - fsTap.t < 350 && Math.hypot(e.clientX - fsTap.x, e.clientY - fsTap.y) < 50) {
    fsTap.t = 0; haptic(15); dbg('ui', 'doppio tocco: schermo intero'); enterFs();
    return;
  }
  fsTap = { t: now, x: e.clientX, y: e.clientY };
});
addEventListener('keydown', (e) => {
  if (e.target.matches('input,textarea,select')) return;
  if (e.key === 'f' || e.key === 'F') { isFs() ? exitFs() : enterFs(); }
  else if (e.key === ' ' && isFs()) { e.preventDefault(); toggleListening(); }
});

/* ---------- start ---------- */
renderLog();
handsInit();
$('dlgChip')?.addEventListener('click', () => dlgEnd('utente'));
$('btnDialog')?.addEventListener('click', () => { if (dlg.on || dlg.calling) dlgEnd('utente'); else { closeDrawers(); dlgCall(); } });
requestAnimationFrame(render);
const proxyReady = loadProxy().then(() => { fillForm(); preconnect(); if (S.engine === 'cartesia' && hasKey('cartesia') && !S.caVoice) loadCaVoices(true); });
setTimeout(async () => {
  await Promise.race([proxyReady, new Promise(r => setTimeout(r, 4000))]);
  if (!S.userName) askName();   // prima volta: chiede come ti chiami e se lo ricorda
  else if (!llmReady() && !/localhost|127\.0\.0\.1/.test(S.base)) {
    setMood('felice');
    showBubble(`Ciao ${S.userName}! Sono ${S.name}. Per darmi un cervello apri le impostazioni (l'ingranaggio in alto) e inserisci la chiave API del tuo LLM.`, { typing: true });
  } else {
    restMood();
    showBubble(history.length ? `Bentornato, ${S.userName}! Ti ricordi di me? Io sì.` : `${persona().greet} Scrivimi o tocca il microfono per parlare.`, { typing: true });
  }
}, 500);
preconnect();
if (S.startFs) enterFs({ initial: true });
startMotion(false);

/* ---------- installazione PWA ---------- */
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
function updateInstallUi() {
  const out = $('installOut'), b1 = $('btnInstall'), b2 = $('btnInstall2');
  b1.hidden = !installEvt || standalone();
  if (standalone()) { $('installBox').hidden = true; return; }
  b2.hidden = false;
  if (installEvt) out.textContent = 'Installala: si apre a schermo intero, senza barra del browser, e funziona anche offline.';
  else if (IOS) out.textContent = 'Su iPhone/iPad: in Safari tocca Condividi (il quadrato con la freccia) e poi “Aggiungi alla schermata Home”.';
  else out.textContent = 'Se il pulsante non funziona, apri il menu del browser (⋮) e scegli “Installa app” o “Aggiungi a schermata Home”.';
}
async function doInstall() {
  if (!installEvt) { updateInstallUi(); openDrawer('settings', 'sistema'); toast($('installOut').textContent); return; }
  installEvt.prompt();
  try { const r = await installEvt.userChoice; if (r.outcome === 'accepted') { setMood('felice', { temp: 2500 }); toast('Installato! Mi trovi tra le tue app.'); } } catch {}
  installEvt = null; updateInstallUi();
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; updateInstallUi(); });
addEventListener('appinstalled', () => { installEvt = null; updateInstallUi(); });
$('btnInstall').addEventListener('click', doInstall);
$('btnInstall2').addEventListener('click', doInstall);
updateInstallUi();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
