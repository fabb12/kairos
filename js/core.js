/* Kairos — Configurazione, archivio locale, fornitori LLM, server delle chiavi, registro diagnostico e consumi.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

// server delle chiavi (Cloudflare Worker, vedi worker/README.md): chi apre l'app usa le chiavi salvate lì,
// senza che arrivino mai nel browser. Lascia vuoto se non lo usi; si può cambiare anche da Impostazioni → Sistema.
const KEY_SERVER = 'https://kairos-keys.fabio-fargnoli.workers.dev';
// versione dell'app, mostrata in Impostazioni → Sistema. Aggiornala insieme a CACHE in sw.js
const APP_VERSION = '128', APP_DATE = '24 dicembre 2026', APP_NEWS = 'Nel simposio le frasi di chi parla si leggono subito e in grande, sotto i volti; toccale per aprire tutta la discussione. Grafica nuova e più semplice, con molte meno scritte. Gli occhi di Kairos sono più profondi ed espressivi. Nel simposio gli esperti parlano chiaro, il resoconto racconta che cosa è successo e la mappa mostra chi si è dato ragione e chi si è scontrato.';
// simposio aperto (js/symposium.js): Kairos non reagisce a tocchi, gesti, tasti e sensori finché resta aperto
const symActive = () => typeof sym !== 'undefined' && !!sym.open;

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
try { localStorage.removeItem('kairos.symLive'); } catch {}   // id e chiave della vecchia diretta del simposio, tolta nella v125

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

// un'icona a linea (i disegni sono in cima a index.html); in un pulsante senza testo ci vuole anche l'aria-label
// un orario che scorre, per innerHTML (solo numeri scritti da noi, mai testo dell'utente)
const cifre = (t) => String(t).replace(/\d+/g, '<span class="cifre">$&</span>');
const ic = (name) => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;

const DEFAULT_PERSONA =
  'Sei un piccolo robot domestico affettuoso, curioso e un po\' teatrale. ' +
  'Parli in italiano in modo naturale e colloquiale, con battute leggere. ' +
  'Sei leale al tuo umano, ami imparare cose nuove e ti emozioni facilmente.';

const DEFAULTS = {
  preset: 'openai', kind: 'openai', base: PRESETS.openai.base, key: '', model: PRESETS.openai.model, temp: 0.8,
  modelPick: {}, modelSrv: {},   // per fornitore: modello scelto a mano (il server non lo cambia) e ultimo predefinito del server
  name: 'Kairos', userName: '', persona: '', memory: true,   // userName: il nome dell'utente, chiesto al primo avvio
  tts: true, hands: false, gestures: 'misurate',   // hands: conversazione a mani libere; gestures: quanto gesticola con le mani
  lang: 'it-IT', voice: '', rate: 1.05, pitch: 1.25, lipDelay: 0, ttsLeadMs: null,
  replyLen: 'breve', histLen: 12, startFs: true, startAsk: true, motion: true, personality: 'simpatica',
  engine: 'browser', elKey: '', elVoice: 'DTGwzA4YLrWB1FAT6Uas', elModel: 'eleven_flash_v2_5', elExpr: true, elCache: true, elCap: 3000,
  caKey: '', caVoice: '', caModel: 'sonic-3', caExpr: true, caCache: true, caCap: 20000,
  gmKey: '', gmVoice: 'Puck', gmModel: 'auto', gmCache: true, gmCap: 0,   // voce Google Gemini (piano gratuito); gmModel 'auto' = il miglior modello TTS disponibile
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
  proxyUrl: KEY_SERVER, proxyPass: '',   // server delle chiavi e sua password (se impostata)
  ghRepo: '', ghToken: '',   // archivio dei simposi su GitHub: repository (vuoto = quello dell'app) e token personale (facoltativo se ce l'ha il server delle chiavi)
  link: true, linkRoom: ''   // dialogo tra Kairos anche in rete (tramite il server delle chiavi) e codice della stanza (vuoto = stessa rete)
};
const S = Object.assign({}, DEFAULTS, store.get('kairos.settings', {}));
// primo avvio (nessuna impostazione salvata, come in un'app appena installata): valgono i predefiniti del server delle chiavi
let firstRun = store.get('kairos.settings', null) == null;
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
// voce predefinita: quella del dispositivo (gratis). Una volta sola ci torna anche chi aveva una voce cloud
// (spesso impostata in automatico dal server delle chiavi); poi resta quella che sceglie l'utente
// (al primo avvio non si salva nulla: altrimenti i predefiniti del server non verrebbero più applicati)
if (!store.get('kairos.engineReset')) { if (!firstRun && S.engine !== 'browser') { S.engine = 'browser'; save(); } store.set('kairos.engineReset', 1); }
store.set('kairos.caCapMig', 1);
// migrazione: nella v43 il richiamo dell'attenzione era acceso di default e finiva salvato nelle impostazioni: si spegne una volta
if (!store.get('kairos.nudgeMig')) { if (S.nudge) { S.nudge = false; save(); } store.set('kairos.nudgeMig', 1); }
// v52: le mani ora escono solo per dare enfasi: chi aveva il vecchio predefinito passa a "misurate"
if (!store.get('kairos.gestMig')) { if (S.gestures === 'italiana') { S.gestures = 'misurate'; save(); } store.set('kairos.gestMig', 1); }

/* ---------- server delle chiavi ----------
   Ogni chiamata dell'app passa da qui. Se per quel servizio l'utente non ha una sua chiave ma il server ce l'ha,
   la richiesta va al Worker, che aggiunge la chiave e la inoltra: la chiave non arriva mai nel browser. */
const netFetch = window.fetch.bind(window);
const PROXY_SVC = { 'https://api.openai.com': 'openai', 'https://api.anthropic.com': 'anthropic', 'https://generativelanguage.googleapis.com': 'gemini',
  'https://openrouter.ai': 'openrouter', 'https://api.groq.com': 'groq', 'https://api.mistral.ai': 'mistral',
  'https://api.cartesia.ai': 'cartesia', 'https://api.elevenlabs.io': 'elevenlabs', 'https://api.audd.io': 'audd', 'https://api.tomtom.com': 'tomtom' };
const AUTH_HEADERS = ['authorization', 'x-api-key', 'xi-api-key', 'x-goog-api-key'];
const proxy = { base: '', services: new Set(), err: '', link: false, github: '' };
const proxyBase = () => String(S.proxyUrl || '').trim().replace(/\/+$/, '');
const svcOf = (u) => { try { return PROXY_SVC[new URL(u).origin] || ''; } catch { return ''; } };
// chiave Gemini per la voce: quella scritta per la voce, se no quella del "cervello" Gemini (anche se ora ne usi un altro)
const gemKey = () => String(S.gmKey || (S.preset === 'gemini' ? S.key : '') || S.prov?.gemini?.key || '').trim();
function ownKey(svc) {
  if (svc === 'gemini') return String(S.preset === 'gemini' ? S.key || '' : gemKey()).trim();
  if (svc === 'cartesia' || svc === 'elevenlabs' || svc === 'audd' || svc === 'tomtom') return String(svc === 'cartesia' ? S.caKey : svc === 'elevenlabs' ? S.elKey : svc === 'audd' ? S.auddKey : S.ttKey || '').trim();
  // fornitore del modello: la chiave di quello attivo o, se è un altro (es. un esperto del simposio su OpenAI), la sua chiave salvata
  const cur = svcOf(S.base || PRESETS[S.preset]?.base || '');
  if (!svc || svc === cur || typeof S.prov !== 'object') return String(S.key || '').trim();
  const p = Object.keys(PRESETS).find(k => svcOf(PRESETS[k].base) === svc);
  return String(p && S.prov[p]?.key || '').trim();
}
const proxyHas = (svc) => !!svc && proxy.base === proxyBase() && proxy.services.has(svc);
/* chiavi scritte nelle impostazioni che il fornitore ha rifiutato (non valide, revocate, senza credito): finché resta aperta
   l'app si usa la chiave del server delle chiavi, se c'è (prima una chiave sbagliata bloccava Claude anche con il server pronto) */
const keyBad = new Map();   // servizio → motivo
const hasKey = (svc) => !!ownKey(svc) || proxyHas(svc);
function apiFetch(u, o = {}) {
  const url = String(u), svc = svcOf(url);
  if (!svc || (ownKey(svc) && !keyBad.has(svc)) || !proxyHas(svc)) return netFetch(u, o);
  const x = new URL(url), headers = {};
  for (const [k, v] of Object.entries(o.headers || {})) if (!AUTH_HEADERS.includes(k.toLowerCase())) headers[k] = v;
  if (S.proxyPass) headers['x-kairos-pass'] = S.proxyPass;
  return netFetch(`${proxy.base}/${svc}${x.pathname}${x.search}`, { ...o, headers });
}
// chiede al server quali chiavi ha e le impostazioni predefinite (voce, motore…) per chi apre l'app la prima volta
async function loadProxy() {
  const base = proxyBase();
  proxy.base = ''; proxy.services = new Set(); proxy.err = ''; proxy.link = false; proxy.github = ''; proxy.symModels = {};
  if (!base) return;
  try {
    const r = await netFetch(base + '/config', { headers: S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {}, signal: AbortSignal.timeout?.(6000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'errore ' + r.status);
    proxy.base = base; proxy.services = new Set(d.services || []); proxy.link = !!d.link; proxy.github = String(d.github || '');
    // il modello del simposio per fornitore (DEFAULT_SYMPOSIUM_MODEL_…): di solito più capace di quello della chat
    proxy.symModels = d.defaults?.symModels && typeof d.defaults.symModels === 'object' ? d.defaults.symModels : {};
    // impostazioni predefinite del server: valgono solo per quello che l'utente non ha mai scelto
    // (non il motore della voce: si parte sempre con la voce del dispositivo, gratis)
    const mine = store.get('kairos.settings', {}), def = d.defaults || {};
    const fresh = (k) => k in DEFAULTS && (firstRun || !(k in mine)) && def[k] !== '' && def[k] != null;
    let changed = false;
    if (fresh('preset') && PRESETS[def.preset] && def.preset !== S.preset) { switchPreset(def.preset); changed = true; }
    if (fresh('model')) { S.model = def.model; syncActive(); changed = true; }
    for (const k of Object.keys(def)) if (k !== 'preset' && k !== 'model' && k !== 'engine' && !/key|pass/i.test(k) && fresh(k)) { S[k] = def[k]; changed = true; }
    // il "cervello" scelto non ha nessuna chiave (né tua né del server) ma il server ne ha una per il suo predefinito:
    // si usa quella (ripara anche le installazioni rimaste senza chiave)
    const svcP = (p) => svcOf(PRESETS[p]?.base || '');
    if (PRESETS[def.preset] && def.preset !== S.preset && PRESETS[S.preset]?.key && !String(S.key || '').trim()
      && !proxy.services.has(svcOf(S.base || PRESETS[S.preset].base)) && proxy.services.has(svcP(def.preset))) {
      dbg('server', `nessuna chiave per ${S.preset}: uso ${def.preset} con la chiave del server`);
      switchPreset(def.preset);
      if (def.model) { S.model = def.model; syncActive(); }
      changed = true;
    }
    // modello predefinito di ogni fornitore (DEFAULT_MODEL_OPENAI…): vale finché non ne scegli uno tu
    if (def.models && typeof def.models === 'object') {
      if (!S.modelPick || typeof S.modelPick !== 'object') S.modelPick = {};
      if (!S.modelSrv || typeof S.modelSrv !== 'object') S.modelSrv = {};
      for (const [p, m] of Object.entries(def.models)) {
        if (!PRESETS[p] || !m || S.modelPick[p]) continue;
        const cur = p === S.preset ? S.model : S.prov[p]?.model;
        if (cur && cur !== PRESETS[p].model && cur !== S.modelSrv[p]) continue;   // scelto prima di questa versione
        if (cur !== m) { if (p === S.preset) { S.model = m; syncActive(); } else provCfg(p).model = m; changed = true; }
        if (S.modelSrv[p] !== m) { S.modelSrv[p] = m; changed = true; }
      }
    }
    firstRun = false;
    if (changed) save();
    dbg('server', 'chiavi disponibili sul server', [...proxy.services]);
  } catch (err) { proxy.err = err.message || String(err); usageErr('server delle chiavi', proxy.err); warn('server', 'server delle chiavi non raggiungibile', proxy.err); }
}
// voci cloud: ognuna genera l'audio in streaming con il suo "job" (vedi elevenJob / cartesiaJob)
const CA_BASE = 'https://api.cartesia.ai', CA_VER = '2025-04-16';
const CLOUD = {
  eleven:   { id: 'eleven',   name: 'ElevenLabs', ok: () => hasKey('elevenlabs') && S.elVoice && quotaOk('eleven'), cap: () => +S.elCap || 0, job: (...a) => elevenJob(...a) },
  cartesia: { id: 'cartesia', name: 'Cartesia',   ok: () => hasKey('cartesia') && S.caVoice && quotaOk('cartesia'), cap: () => +S.caCap || 0, job: (...a) => cartesiaJob(...a) },
  // merge: le frasi di una risposta vanno in poche richieste (il piano gratuito ne concede poche al minuto)
  gemini:   { id: 'gemini',   name: 'Gemini',     ok: () => (!!gemKey() || proxyHas('gemini')) && !!S.gmVoice && Date.now() > gm.coolUntil && quotaOk('gemini'), cap: () => +S.gmCap || 0, job: (...a) => geminiJob(...a), merge: true }
};
const CLOUD_SVC = { eleven: 'elevenlabs', cartesia: 'cartesia', gemini: 'gemini' };
/* quota della voce cloud esaurita (crediti finiti, limite del piano o del server delle chiavi): per un po' la voce
   cloud non si prova nemmeno e Kairos parla subito con la voce del dispositivo (gratis), senza perdere tempo
   con una richiesta che fallisce a ogni frase. Passato il tempo ritorna da sola alla voce scelta.
   Il blocco resta anche se riapri l'app. */
const voiceQuota = store.get('kairos.voiceQuota', {});
const quotaOk = (eng) => !(Date.now() < (voiceQuota[eng] || 0));
const quotaUntil = (eng) => new Date(voiceQuota[eng] || 0).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
function quotaBlock(eng, ms, why) {
  voiceQuota[eng] = Date.now() + ms; store.set('kairos.voiceQuota', voiceQuota);
  warn('tts', `${CLOUD[eng]?.name || eng}: quota esaurita, voce del dispositivo fino alle ${quotaUntil(eng)}`, why);
}
// riconosce dall'errore una quota esaurita; ritorna true se ha bloccato la voce cloud
function quotaCheck(eng, status, msg) {
  const m = String(msg || '');
  const credits = status === 402 || /quota|credit|crediti|insufficient|exceeded your|payment|billing|limite giornaliero|limit reached|out of characters|subscription/i.test(m);
  if (credits) { quotaBlock(eng, 3600000, m); return true; }   // crediti o limite: si riprova tra un'ora
  if (status === 429) { quotaBlock(eng, 60000, m); return true; }   // troppe richieste: basta un minuto
  return false;
}
// per provare subito la voce cloud (es. dopo aver ricaricato i crediti)
function quotaReset(eng) { delete voiceQuota[eng]; store.set('kairos.voiceQuota', voiceQuota); }
const cloudEngine = () => S.tts && CLOUD[S.engine]?.ok() ? CLOUD[S.engine] : null;
// perché la voce cloud scelta non è utilizzabile in questo momento
function cloudWhy() {
  const svc = CLOUD_SVC[S.engine] || 'elevenlabs', name = CLOUD[S.engine].name;
  if (!quotaOk(S.engine)) return `${name}: quota esaurita, uso la voce gratis fino alle ${quotaUntil(S.engine)}`;
  if (S.engine === 'gemini' && Date.now() <= gm.coolUntil) return `${name}: quota gratuita esaurita per ora, riprovo tra ${Math.ceil((gm.coolUntil - Date.now()) / 1000)} s`;
  if (S.engine === 'gemini' && !gemKey() && !proxyHas('gemini')) return proxyBase() && proxy.err ? `${name}: server delle chiavi non raggiungibile (${proxy.err})` : `${name}: nessuna chiave Gemini (gratuita su aistudio.google.com)`;
  if (S.engine === 'gemini') return S.gmVoice ? `${name} non disponibile` : `${name}: nessuna voce scelta`;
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
   a volte non usa Cartesia/ElevenLabs. Si vede in Impostazioni → Sistema → Consumi. */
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
function voiceFallback(why) {
  bump('ripiego', why); usage.last.ripiego = { t: Date.now(), msg: why }; usageSave(); dbg('tts', 'voce del dispositivo, motivo: ' + why);
  // l'avviso compare UNA volta al giorno per ogni motivo (anche riaprendo l'app), non a ogni passaggio alla voce gratis;
  // il motivo resta comunque nel registro diagnostico e in Impostazioni → Sistema → Consumi
  const k = why.replace(/\(.*?\)/g, '').replace(/fino alle.*$/, '').replace(/\d+/g, '#').trim();
  const seen = store.get('kairos.fallbackSeen', {});
  if (seen.day !== dayKey()) { seen.day = dayKey(); seen.k = []; }
  if (seen.k.includes(k)) return;
  seen.k.push(k); store.set('kairos.fallbackSeen', seen);
  setTimeout(() => toast('Uso la voce gratis del dispositivo: ' + why.slice(0, 120)), 2800);
}
// intestazioni dei limiti (token/richieste rimasti nel minuto) quando il fornitore le rende leggibili
function readLimits(svc, res) {
  const h = {};
  try { res.headers.forEach((v, k) => { if (/ratelimit|x-ratelimit/i.test(k)) h[k.replace(/^(anthropic-ratelimit-|x-ratelimit-)/, '')] = v; }); } catch {}
  if (Object.keys(h).length) { usage.rl[svc] = { t: Date.now(), ...h }; usageSave(); }
}

let chatHistory = S.memory ? store.get('kairos.history', []) : [];
const saveHistory = () => { if (S.memory) store.set('kairos.history', chatHistory.slice(-40)); };
