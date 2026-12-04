/* Kairos — assistente robot con emozioni. PWA, nessuna dipendenza. */
(() => {
'use strict';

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
  name: 'Kairos', persona: DEFAULT_PERSONA, memory: true,
  tts: true, hands: false, lang: 'it-IT', voice: '', rate: 1.05, pitch: 1.25,
  replyLen: 'breve', histLen: 12, startFs: true, motion: true,
  engine: 'browser', elKey: '', elVoice: 'DTGwzA4YLrWB1FAT6Uas', elModel: 'eleven_flash_v2_5', elExpr: true, elCache: true, elCap: 3000
};
const S = Object.assign({}, DEFAULTS, store.get('kairos.settings', {}));
if (!PRESETS[S.preset]) S.preset = 'openai';
if (!S.prov || typeof S.prov !== 'object') S.prov = {};
if (!S.prov[S.preset]) S.prov[S.preset] = { key: S.key, model: S.model, base: S.base, kind: S.kind };
const save = () => store.set('kairos.settings', S);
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
  blush: 0, shake: 0, bob: 1, tilt: 0, gx: 0, gy: 0, laugh: 0 };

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
  spaventato:  { label: 'spaventato', c: '#b7f3ff', c2: '#6a5cff', eLw: 42, eRw: 42, eLh: 62, eRh: 62, ltL: 0, ltR: 0, shine: .7, bo: 1, byL: -62, byR: -62, bal: -18, bar: -18, mW: 64, mC: -6, mO: 16, teeth: .7, wv: 10, shake: 1.4, fx: 'sweat' },
  // hostile
  infastidito: { label: 'infastidito', c: '#ff7a4f', c2: '#ffb04f', ltL: .4, ltR: .4, laL: 10, laR: 10, bo: 1, byL: -38, byR: -38, bal: 12, bar: 12, mW: 48, mC: -6, mAs: -8, gx: .5, tilt: 3 },
  arrabbiato:  { label: 'arrabbiato', c: '#ff3b3b', c2: '#ff7a00', eLw: 50, eRw: 50, eLh: 44, eRh: 44, ltL: .25, ltR: .25, laL: 18, laR: 18, lb: .15, bo: 1, byL: -34, byR: -34, bal: 20, bar: 20, mW: 62, mC: -14, mO: 8, teeth: .6, wv: 3, shake: 1.4, bob: .6, fx: 'anger' },
  furioso:     { label: 'furioso', c: '#ff2020', c2: '#ff5a00', eLw: 52, eRw: 52, eLh: 46, eRh: 46, ltL: .35, ltR: .35, laL: 26, laR: 26, lb: .25, shine: .6, bo: 1, byL: -30, byR: -30, bal: 26, bar: 26, barc: 0, mW: 76, mC: -20, mO: 22, teeth: 1, wv: 4, shake: 3.5, bob: .5, fx: 'anger' },
  disgustato:  { label: 'disgustato', c: '#a6e83a', c2: '#5fbf3a', ltL: .32, ltR: .42, laL: 6, lb: .25, bo: 1, byL: -40, byR: -46, bal: 14, bar: 6, mW: 54, mC: -12, mO: 6, teeth: .7, wv: 8, mAs: 12, gx: -.4, tilt: -8 }
};
const ALIASES = {
  neutral: 'neutro', calmo: 'sereno', tranquillo: 'sereno', calm: 'sereno', happy: 'felice', gioia: 'felice', contento: 'felice', allegro: 'felice',
  ride: 'divertito', ridere: 'divertito', laughing: 'divertito', amused: 'divertito', excited: 'entusiasta', eccitato: 'entusiasta',
  meravigliato: 'stupito', awe: 'stupito', ammirato: 'stupito', love: 'innamorato', amore: 'innamorato', tenero: 'innamorato',
  toccato: 'commosso', grato: 'commosso', moved: 'commosso', fiero: 'orgoglioso', proud: 'orgoglioso', furbo: 'malizioso', smug: 'malizioso', sarcastico: 'malizioso',
  relieved: 'sollevato', curious: 'curioso', interessato: 'curioso', thinking: 'pensieroso', riflessivo: 'pensieroso', focused: 'concentrato', determinato: 'concentrato',
  surprised: 'sorpreso', confused: 'confuso', perplesso: 'confuso', dubbioso: 'scettico', skeptical: 'scettico', sospettoso: 'scettico',
  bored: 'annoiato', sleepy: 'assonnato', stanco: 'assonnato', disappointed: 'deluso', sad: 'triste', malinconico: 'triste',
  embarrassed: 'imbarazzato', timido: 'imbarazzato', worried: 'preoccupato', ansioso: 'preoccupato', scared: 'spaventato', paura: 'spaventato', impaurito: 'spaventato',
  irritato: 'infastidito', annoyed: 'infastidito', angry: 'arrabbiato', rabbia: 'arrabbiato', furious: 'furioso', disgust: 'disgustato', schifato: 'disgustato'
};
const MODEL_EMOS = ['neutro', 'sereno', 'felice', 'divertito', 'entusiasta', 'stupito', 'innamorato', 'commosso', 'orgoglioso', 'malizioso', 'sollevato',
  'curioso', 'pensieroso', 'concentrato', 'sorpreso', 'confuso', 'scettico', 'annoiato', 'assonnato', 'deluso', 'triste',
  'imbarazzato', 'preoccupato', 'spaventato', 'infastidito', 'arrabbiato', 'furioso', 'disgustato'];
const normEmo = (x) => { x = (x || '').toLowerCase().trim(); return E[x] ? x : (ALIASES[x] || null); };
const NUM_KEYS = Object.keys(BASE).filter(k => typeof BASE[k] === 'number');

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
 'browL', 'browR', 'mouth', 'mouthClipPath', 'teeth', 'tongue', 'blushL', 'blushR', 'fx'].forEach(k => el[k] = $(k));
el.wrap = $('botWrap');
const root = document.documentElement;
const SVGNS = 'http://www.w3.org/2000/svg';

/* ---------- face state ---------- */
let base = 'neutro', baseI = 1;   // emozione della conversazione
let mood = 'neutro', moodI = 1;   // emozione mostrata
let moodTimer = 0;
let T = target('neutro');
const cur = {}; const vel = {};
for (const k of NUM_KEYS) { cur[k] = T[k]; vel[k] = 0; }
let col = T.rgb.slice(), col2 = T.rgb2.slice();
let blink = 0, blinkPhase = 0, nextBlink = performance.now() + 2500, doubleBlink = false;
let talking = false, talk = 0, talkTarget = 0, lastFlap = 0;
const gaze = { x: 0, y: 0, tx: 0, ty: 0 };
let lastPointer = 0, saccade = { x: 0, y: 0, t: 0 };
let sleeping = false, lastActivity = Date.now();
let fxTimer = 0, yawnStart = -1e9, yawnAt = 0;
const micro = { bL: 0, bR: 0, as: 0, tBL: 0, tBR: 0, tAs: 0, next: 0, end: 0 };

function hex2rgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
function mixRGB(a, b, k) { return a.map((v, i) => v + (b[i] - v) * k); }
const rgb = (a) => `rgb(${a.map(v => Math.round(v)).join(',')})`;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function setMood(name, opts = {}) {
  name = normEmo(name) || 'neutro';
  const i = opts.i == null ? 1 : clamp(+opts.i || 1, .2, 1);
  clearTimeout(moodTimer);
  if (!opts.temp) { base = name; baseI = i; }
  const changed = name !== mood;
  mood = name; moodI = i;
  T = target(name, i);
  $('moodLabel').textContent = E[name].label + (i < .5 ? ' (lieve)' : i > .9 && name !== 'neutro' ? '' : '');
  if (opts.temp) moodTimer = setTimeout(() => setMood(sleeping ? 'assonnato' : base, { i: sleeping ? 1 : baseI }), opts.temp);
  if (changed) {
    burstFx(T.fx);
    // piccola "anticipazione": un battito d'occhi al cambio di emozione
    if (Math.random() < .6 && !blinkPhase) blinkPhase = performance.now();
    if (name === 'assonnato') yawnAt = performance.now() + 1500;
  }
}

/* ---------- drawing ---------- */
function eyePath(cx, cy, w, h, lift) {
  const hw = w / 2, top = cy - h, bot = cy + h * (1 - 2 * lift);
  return `M${cx - hw} ${cy} C${cx - hw} ${top} ${cx + hw} ${top} ${cx + hw} ${cy} C${cx + hw} ${bot} ${cx - hw} ${bot} ${cx - hw} ${cy}Z`;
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
function browPath(cx, cy, angle, arch, side) {
  const half = 28, xi = cx - side * half, xo = cx + side * half;
  const yi = cy + angle, yo = cy - angle * .45;
  return `M${xo} ${yo} Q${cx} ${(yi + yo) / 2 - arch} ${xi} ${yi}`;
}

const EYE_Y = 196, LX = 150, RX = 250, MY = 262;
function drawEye(side, cx, w, h, lift, lt, la, lb, ox, oy, b, t) {
  const L = side < 0;
  const eye = L ? el.eyeL : el.eyeR, s1 = L ? el.shineL : el.shineR, s2 = L ? el.shineL2 : el.shineR2;
  const lidT = L ? el.lidTL : el.lidTR, lidB = L ? el.lidBL : el.lidBR;
  const X = cx + ox, Y = EYE_Y + oy;
  const special = clamp(Math.max(cur.heart, cur.star), 0, 1);
  h = Math.max(2, h * (1 - .25 * b));
  if (cur.heart > .5) eye.setAttribute('d', heartPath(X, Y, 30 * clamp((cur.heart - .5) * 2, 0, 1) * (1 + Math.sin(t * 7) * .08)));
  else if (cur.star > .5) eye.setAttribute('d', star5(X, Y, 34 * clamp((cur.star - .5) * 2, 0, 1) * (1 + Math.sin(t * 5) * .06), Math.sin(t * 2) * .15));
  else eye.setAttribute('d', eyePath(X, Y, w, h * (1 - special * 2), lift));

  const top = Y - h, bot = Y + h * (1 - 2 * lift), span = Math.max(4, bot - top);
  const cover = clamp(Math.max(lt * (1 - special), b), 0, 1);
  const yc = top - 2 + cover * (span + 4);
  const sl = Math.tan(la * Math.PI / 180) * (L ? 1 : -1);
  const dip = Math.min(22, h * .55) * clamp(cover * 3, 0, 1);
  lidT.setAttribute('d', `M${X - w} ${yc - sl * w} Q${X} ${yc + dip} ${X + w} ${yc + sl * w} L${X + w} ${top - 300} L${X - w} ${top - 300}Z`);
  const lbc = clamp(lb * (1 - special), 0, .9) * (1 - b);
  const yb = bot + 2 - lbc * (span + 2);
  lidB.setAttribute('d', `M${X - w} ${bot + 300} L${X - w} ${yb} Q${X} ${yb - lbc * h * .8} ${X + w} ${yb} L${X + w} ${bot + 300}Z`);

  const visible = (yb - yc) / span;
  const on = visible > .38 && lift < .45 && special < .3 ? 1 : 0;
  s1.setAttribute('cx', X + w * .16 + ox * .25); s1.setAttribute('cy', Math.max(top + h * .5, yc + 9));
  s1.setAttribute('r', 6.5 * cur.shine); s1.setAttribute('opacity', on * .9);
  s2.setAttribute('cx', X - w * .14); s2.setAttribute('cy', Math.min(Y + h * .38, yb - 7));
  s2.setAttribute('r', 3 * cur.shine); s2.setAttribute('opacity', on * (cur.shine > 1.2 ? .8 : .45));
}

let lastFrame = 0;
function render(now) {
  const t = now / 1000;
  const dt = clamp((now - (lastFrame || now)) / 1000, 0, .05); lastFrame = now;
  motionStep(dt, t);
  // molle: le espressioni arrivano con un leggero rimbalzo, come i muscoli
  for (const k of NUM_KEYS) { vel[k] = vel[k] * .72 + (T[k] - cur[k]) * .09; cur[k] += vel[k]; }
  cur.heart = clamp(cur.heart, 0, 1); cur.star = clamp(cur.star, 0, 1);
  col = col.map((v, i) => lerp(v, T.rgb[i], .07)); col2 = col2.map((v, i) => lerp(v, T.rgb2[i], .07));
  root.style.setProperty('--glow', rgb(col)); root.style.setProperty('--glow2', rgb(col2));

  // battito di ciglia (a volte doppio)
  if (!sleeping && now > nextBlink && !blinkPhase) blinkPhase = now;
  if (blinkPhase) {
    const p = (now - blinkPhase) / 190;
    blink = p < .4 ? p / .4 : p < .55 ? 1 : Math.max(0, 1 - (p - .55) / .45);
    if (p >= 1) {
      blink = 0; blinkPhase = 0;
      if (!doubleBlink && Math.random() < .18) { doubleBlink = true; nextBlink = now + 120; }
      else { doubleBlink = false; nextBlink = now + 1800 + Math.random() * 4500; }
    }
  }

  // micro-espressioni
  if (now > micro.next && !sleeping) {
    const r = Math.random();
    micro.tBL = r < .35 ? -(3 + Math.random() * 6) : 0;
    micro.tBR = r < .2 ? micro.tBL : (r > .35 && r < .6 ? -(3 + Math.random() * 6) : 0);
    micro.tAs = r > .6 && r < .85 ? (Math.random() - .5) * 9 : 0;
    micro.next = now + (talking ? 700 + Math.random() * 1300 : 2500 + Math.random() * 4500);
    micro.end = now + 350 + Math.random() * 500;
  }
  if (now > micro.end) micro.tBL = micro.tBR = micro.tAs = 0;
  micro.bL = lerp(micro.bL, micro.tBL, .18); micro.bR = lerp(micro.bR, micro.tBR, .18); micro.as = lerp(micro.as, micro.tAs, .12);

  // sbadiglio
  if ((mood === 'assonnato' || sleeping) && now > yawnAt) { yawnStart = now; yawnAt = now + 8000 + Math.random() * 7000; }
  const yp = (now - yawnStart) / 2600, yawn = yp > 0 && yp < 1 && (mood === 'assonnato' || sleeping) ? Math.sin(Math.PI * yp) ** 1.5 : 0;

  // risata
  const lau = cur.laugh > .05 ? Math.abs(Math.sin(t * 12.5)) * cur.laugh : 0;

  // sguardo
  if (now - lastPointer > 2500) {
    if (now > saccade.t) {
      const quick = mood === 'pensieroso' || mood === 'preoccupato';
      saccade = { x: (Math.random() - .5) * .8, y: (Math.random() - .5) * .5, t: now + (quick ? 500 : 900) + Math.random() * (quick ? 900 : 2400) };
    }
    gaze.tx = saccade.x; gaze.ty = saccade.y;
  }
  // movimento del telefono: gli occhi ti cercano (guardano in su se inclini indietro) e compensano le rotazioni
  const dz = mot.dizzy, dzx = dz ? Math.cos(t * 9) * .7 * dz : 0, dzy = dz ? Math.sin(t * 9) * .5 * dz : 0;
  const gx = clamp(gaze.tx + cur.gx + mot.vorX + mot.px * .25 + dzx, -1, 1), gy = clamp(gaze.ty + cur.gy - mot.py * .6 + mot.vorY + dzy, -1, 1);
  gaze.x = lerp(gaze.x, gx, dz > .1 ? .3 : .14); gaze.y = lerp(gaze.y, gy, dz > .1 ? .3 : .14);
  const ox = gaze.x * 16, oy = gaze.y * 12;
  // parallasse: i tratti scivolano verso il lato più basso, ognuno con la sua profondità
  const ppx = mot.px * 9, ppy = mot.py * 6, turn = mot.px * .07;
  const breath = 1 + Math.sin(t * 1.3) * .015;

  // occhi + palpebre
  const sleepLid = sleeping ? .97 : 0;
  const bl = Math.max(blink, sleepLid, yawn * .75, mot.faceDown ? .97 : 0);
  drawEye(-1, LX, cur.eLw * (1 - turn), (cur.eLh - micro.bL * .5) * breath * (1 - turn * .5), cur.lift, cur.ltL + lau * .1, cur.laL, cur.lb + lau * .25, ox + ppx, oy + ppy, bl, t);
  drawEye(1, RX, cur.eRw * (1 + turn), (cur.eRh - micro.bR * .5) * breath * (1 + turn * .5), cur.lift, cur.ltR + lau * .1, cur.laR, cur.lb + lau * .25, ox + ppx, oy + ppy, bl, t);

  // sopracciglia: si muovono anche con l'enfasi del parlato
  const emph = talking ? talk * 4 : 0;
  const bob2 = Math.sin(t * 3) * 1;
  const by = (v, m) => EYE_Y + v + oy * .4 + ppy * 1.4 + bob2 + m - emph - yawn * 10 - lau * 3;
  el.browL.setAttribute('d', browPath(LX + ox * .5 + ppx * 1.4, by(cur.byL, micro.bL), cur.bal, cur.barc, -1));
  el.browR.setAttribute('d', browPath(RX + ox * .5 + ppx * 1.4, by(cur.byR, micro.bR), cur.bar, cur.barc, 1));
  const bo = clamp(Math.max(cur.bo, (Math.abs(micro.bL) + Math.abs(micro.bR)) / 10, yawn * .6, talking ? talk * .35 : 0), 0, 1);
  el.browL.style.opacity = el.browR.style.opacity = bo;

  // bocca
  if (talking && curSrc && analyser) { talkTarget = audioLevel(); }
  else if (talking) { if (now - lastFlap > 85) { talkTarget = Math.random() < .2 ? .1 : .35 + Math.random() * .65; lastFlap = now; } }
  else talkTarget = 0;
  talk = lerp(talk, talkTarget, .35);
  const mw = Math.max(16, cur.mW + talk * 8 - yawn * 14), hw = mw / 2;
  const mx = 200 + ox * .6 + ppx * .7, my = MY + cur.mY + oy * .5 + ppy * .7;
  const open = Math.max(0, cur.mO + talk * 24 + yawn * 46 + lau * 12 + (sleeping ? Math.sin(t * 1.4) * 3 + 3 : 0));
  const c = cur.mC - yawn * cur.mC, w = cur.wv * Math.sin(t * 4), as = cur.mAs + micro.as;
  const yL = my + as * .3, yR = my - as, cy = my + c * .9;
  const lift = open * (.45 - clamp(c / 60, 0, .3));
  const up = `M${mx - hw} ${yL} C${mx - hw / 3} ${cy - w - lift} ${mx + hw / 3} ${cy + w - lift} ${mx + hw} ${yR}`;
  const lo = ` C${mx + hw / 3} ${cy + open * 1.3 + w} ${mx - hw / 3} ${cy + open * 1.3 - w} ${mx - hw} ${yL}Z`;
  el.mouth.setAttribute('d', up + (open > 1 ? lo : ''));
  el.mouthClipPath.setAttribute('d', up + lo);
  el.mouth.style.setProperty('--mouth-fill', open > 1 ? clamp(open / 14, 0, 1) * .3 : 0);
  // denti e lingua dentro la bocca
  const d = Math.min(open * .38, 7), sx = .8;
  el.teeth.setAttribute('d', `M${mx - hw * sx} ${yL + d} C${mx - hw / 3} ${cy - w - lift + d} ${mx + hw / 3} ${cy + w - lift + d} ${mx + hw * sx} ${yR + d}`);
  el.teeth.setAttribute('stroke-width', clamp(open * .38, 0, 8));
  el.teeth.setAttribute('opacity', open > 8 ? cur.teeth * clamp((open - 8) / 10, 0, 1) * .9 : 0);
  const lowMid = my + .75 * (c * .9 + open * 1.3);
  el.tongue.setAttribute('cx', mx + w * .2); el.tongue.setAttribute('cy', lowMid - open * .12);
  el.tongue.setAttribute('rx', hw * .45); el.tongue.setAttribute('ry', Math.max(0, open * .32));
  el.tongue.setAttribute('opacity', open > 10 ? clamp(cur.tongue, 0, 1) * .85 : 0);

  // guance
  const blush = cur.blush * (.85 + Math.sin(t * 2) * .15);
  const bcy = 240 - cur.lb * 10;
  el.blushL.setAttribute('opacity', blush * .7); el.blushR.setAttribute('opacity', blush * .7);
  el.blushL.setAttribute('cy', bcy + ppy * .8); el.blushR.setAttribute('cy', bcy + ppy * .8);
  el.blushL.setAttribute('cx', 118 + ppx * .8); el.blushR.setAttribute('cx', 282 + ppx * .8);

  // corpo: fluttuazione, inclinazione, tremore, risata
  const fy = Math.sin(t * 1.6 * Math.max(.5, cur.bob)) * 6 * cur.bob - lau * 5;
  const sx2 = cur.shake > .05 ? (Math.random() - .5) * cur.shake * 3 : 0;
  const rot = cur.tilt + gaze.x * 2 + (sleeping ? Math.sin(t * .8) * 3 + 4 : 0) + yawn * -4 + mot.rot + (dz ? Math.sin(t * 5) * 7 * dz : 0);
  const scx = 1 + mot.sq * .6 + mot.zoom, scy = 1 - mot.sq + mot.zoom;
  el.body.setAttribute('transform', `translate(${(sx2 + mot.bx).toFixed(2)} ${(fy + mot.by).toFixed(2)}) rotate(${rot.toFixed(2)} 200 220)` +
    (mot.on ? ` translate(200 220) scale(${scx.toFixed(4)} ${scy.toFixed(4)}) translate(-200 -220)` : ''));

  // effetti ambientali
  if (T.fx && now > fxTimer) { spawnFx(T.fx); fxTimer = now + (T.fx === 'heart' || T.fx === 'sparkle' ? 650 : 1300) / Math.max(.5, moodI); }
  if (sleeping && now > fxTimer) { spawnFx('zzz'); fxTimer = now + 1300; }

  requestAnimationFrame(render);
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
    case 'dots': { const n = mk('circle', { cx: rnd(300, 340), cy: rnd(70, 100), r: rnd(5, 9), fill: g }, 'fx-float'); break; }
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
  const draw = (now) => { ctx.clearRect(0, 0, W, H); const t = now / 1000;
    for (const p of pts) { ctx.globalAlpha = .25 + .55 * (0.5 + 0.5 * Math.sin(t * p.s * 2 + p.p)); ctx.fillStyle = '#d8d0ff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      if (!reduce) { p.y -= p.s * .15; if (p.y < 0) p.y = H; } }
    requestAnimationFrame(draw); };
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
function activity() {
  lastActivity = Date.now();
  if (sleeping) { sleeping = false; setMood('sorpreso', { temp: 1400 }); }
}
setInterval(() => {
  if (busy || talking || listening) { lastActivity = Date.now(); return; }
  const idle = Date.now() - lastActivity;
  if (!sleeping && idle > 150000) { sleeping = true; setMood('assonnato', { temp: 1e9 }); }
  else if (!sleeping && idle > 70000 && mood !== 'assonnato') setMood('assonnato', { temp: 80000 });
}, 3000);

/* ---------- pointer interaction ---------- */
addEventListener('pointermove', (e) => {
  const r = el.wrap.getBoundingClientRect();
  gaze.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * .9)));
  gaze.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * .45)) / (r.height * .9)));
  lastPointer = performance.now();
}, { passive: true });

const POKES = ['Ehi! Mi fai il solletico!', 'Ehi ciao!', 'Sì? Sono qui!', 'Ih ih!', 'Bip bop!'];
let taps = [], holdTimer = 0, held = false;
el.wrap.addEventListener('pointerdown', (e) => {
  activity(); held = false;
  holdTimer = setTimeout(() => { held = true; setMood('innamorato', { temp: 3500 }); if (!busy && !talking) showBubble('Mmmh… le coccole sono il mio aggiornamento preferito.'); navigator.vibrate?.(30); }, 650);
});
const endPress = () => {
  clearTimeout(holdTimer);
  if (held || swipeExit) return;
  if (document.body.classList.contains('fs')) return; // a schermo intero i tocchi li gestisce fsTap
  const now = Date.now(); taps = taps.filter(t => now - t < 1800); taps.push(now);
  navigator.vibrate?.(12);
  if (taps.length >= 6) { setMood('arrabbiato', { temp: 2600 }); if (!busy && !talking) showBubble('Ehi! Basta, mi giro i circuiti!'); taps = []; }
  else if (taps.length >= 3) { setMood('confuso', { temp: 1600 }); }
  else { setMood(Math.random() < .5 ? 'sorpreso' : 'felice', { temp: 1500 }); if (!busy && !talking && Math.random() < .5) showBubble(POKES[Math.floor(Math.random() * POKES.length)]); }
};
el.wrap.addEventListener('pointerup', endPress);
document.querySelector('.stage').addEventListener('pointerup', (e) => { if (document.body.classList.contains('fs') && !el.wrap.contains(e.target)) endPress(); });
el.wrap.addEventListener('pointercancel', () => clearTimeout(holdTimer));
el.wrap.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- movimento del telefono: accelerometro e giroscopio ----------
   Coordinate dello schermo: x a destra, y in alto, z verso chi guarda.
   - inerzia: il volto resta indietro quando muovi il telefono e oscilla come su una molla
   - gravità: il volto tende a restare dritto quando ruoti il telefono, e i tratti "scivolano" verso il basso
   - parallasse: inclinando il telefono, occhi, sopracciglia e bocca si spostano a profondità diverse (effetto 3D)
   - riflesso vestibolo-oculare: se giri il telefono, gli occhi restano puntati su di te e poi si riallineano
   - reazioni: colpetto → sorpreso, scossone → spaventato, giravolte → stordito, caduta → paura,
     a faccia in giù chiude gli occhi, a testa in giù si diverte */
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mot = {
  on: false, has: false, asked: false, last: 0,
  g: [0, 9.8, 0], lin: [0, 0, 0], rate: [0, 0, 0],
  roll: 0, pitch: 0, baseRoll: 0, basePitch: null, tx: 0, ty: 0,
  px: 0, py: 0, bx: 0, by: 0, vx: 0, vy: 0, rot: 0, vrot: 0, sq: 0, vsq: 0, zoom: 0,
  vorX: 0, vorY: 0, dizzy: 0, spin: 0,
  above: false, pk: [0, 0, 0], peaks: [], fallT: 0, downT: 0, upT: 0, faceDown: false, upsideDone: false,
  lastAct: 0, lastReact: 0, lastShake: 0
};
const scrAngle = () => ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI / 180;
function toScreen(x, y) { const a = scrAngle(), c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }
const canReact = (now, gap = 1500) => now - mot.lastReact > gap && !listening;
function motionBubble(txt) { if (!busy && !talking && !listening) showBubble(txt); }

function onMotion(e) {
  const ag = e.accelerationIncludingGravity;
  if (!ag || ag.x == null) return;
  const now = performance.now();
  const dt = clamp((now - (mot.last || now - 16)) / 1000, .001, .1); mot.last = now; mot.has = true;
  const sg = IOS ? -1 : 1;   // Safari su iOS riporta l'accelerazione con il segno opposto
  const [x, y] = toScreen(ag.x * sg, ag.y * sg), z = ag.z * sg;
  const kg = 1 - Math.exp(-dt / .12);
  mot.g[0] += (x - mot.g[0]) * kg; mot.g[1] += (y - mot.g[1]) * kg; mot.g[2] += (z - mot.g[2]) * kg;
  const la = e.acceleration;
  if (la && la.x != null) { const [lx, ly] = toScreen(la.x * sg, la.y * sg); mot.lin = [lx, ly, la.z * sg]; }
  else mot.lin = [x - mot.g[0], y - mot.g[1], z - mot.g[2]];
  const rr = e.rotationRate;
  if (rr && rr.alpha != null) { const [rx, ry] = toScreen(rr.beta || 0, rr.gamma || 0); mot.rate = [rx, ry, rr.alpha || 0]; }

  // orientamento
  const [gx, gy, gz] = mot.g, hm = Math.hypot(gx, gy);
  if (hm > 3) mot.roll = Math.atan2(-gx, gy) * 180 / Math.PI;      // + = telefono ruotato in senso orario
  else mot.roll = lerp(mot.roll, mot.baseRoll, .05);
  mot.pitch = Math.atan2(gz, hm) * 180 / Math.PI;                   // 0 = verticale, 90 = appoggiato a faccia in su
  if (mot.basePitch == null) mot.basePitch = mot.pitch;
  const kb = 1 - Math.exp(-dt / 3.5);                               // la posizione "normale" si adatta lentamente
  mot.basePitch += (mot.pitch - mot.basePitch) * kb;
  mot.baseRoll += (clamp(mot.roll, -60, 60) - mot.baseRoll) * kb;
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

  // giravolte → stordito
  mot.spin = mot.spin * Math.exp(-dt / 1.4) + rm * dt;
  if (mot.spin > 300 && canReact(now, 2500)) {
    mot.spin = 0; mot.dizzy = 1; mot.lastReact = now;
    setMood('confuso', { temp: 3800 }); motionBubble('Wooo… mi gira tutto!');
  }

  // picchi di accelerazione: colpetto o scossone
  // un nuovo picco conta se si torna sotto soglia o se la direzione si inverte (scuotimento avanti-indietro)
  const flip = mot.above && m > 12 && (lx * mot.pk[0] + ly * mot.pk[1] + lz * mot.pk[2]) < 0;
  if (m > 12 && (!mot.above || flip)) {
    mot.above = true; mot.pk = [lx, ly, lz];
    mot.peaks = mot.peaks.filter(t => now - t < 1200); mot.peaks.push(now);
    if (mot.peaks.length >= 4) {
      mot.peaks = [];
      if (now - mot.lastShake > 2500) {
        mot.lastReact = mot.lastShake = now; mot.dizzy = Math.max(mot.dizzy, .7);
        setMood('spaventato', { temp: 2600 }); navigator.vibrate?.([20, 40, 20]);
        motionBubble(['Ehi! Piano, piano!', 'Aiuto, terremoto!', 'Mi si scuotono i circuiti!'][Math.floor(Math.random() * 3)]);
      }
    } else if (canReact(now, 1800) && !busy && !talking) {
      mot.lastReact = now; setMood('sorpreso', { temp: 900 });
    }
  } else if (m < 8) mot.above = false;

  // caduta libera (quasi zero g)
  if (raw < 3.5) mot.fallT += dt; else mot.fallT = 0;
  if (mot.fallT > .12 && canReact(now, 1200)) {
    mot.lastReact = now; mot.fallT = -1;
    setMood('spaventato', { temp: 2400 }); spawnFx('exclaim'); motionBubble('Aaah! Prendimi!');
  }

  // a faccia in giù chiude gli occhi
  if (mot.g[2] < -8) { mot.downT += dt; if (mot.downT > 1.2) mot.faceDown = true; }
  else if (mot.g[2] > -5) {
    mot.downT = 0;
    if (mot.faceDown) { mot.faceDown = false; activity(); setMood('sorpreso', { temp: 1200 }); }
  }

  // a testa in giù
  if (mot.g[1] < -6 && Math.abs(mot.g[2]) < 6) {
    mot.upT += dt;
    if (mot.upT > .8 && !mot.upsideDone && canReact(now)) {
      mot.upsideDone = true; mot.lastReact = now;
      setMood('divertito', { temp: 2600 }); motionBubble('Wiii! Il mondo è sottosopra!');
    }
  } else if (mot.g[1] > 2) { mot.upT = 0; mot.upsideDone = false; }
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
  // resta dritto rispetto alla gravità (in parte), con inerzia sulle rotazioni rapide
  const upright = Math.abs(mot.pitch) < 70 ? 1 : 0;
  const target = -clamp(mot.roll, -40, 40) * .35 * upright;
  mot.vrot += (-60 * (mot.rot - target) - 6.5 * mot.vrot + mot.rate[2] * 1.4) * dt;
  mot.rot = clamp(mot.rot + mot.vrot * dt, -30, 30);
  // schiacciamento e allungamento su accelerazioni verticali
  const sqT = clamp(ay * .016, -.14, .14);
  mot.vsq += (-140 * (mot.sq - sqT) - 9 * mot.vsq) * dt;
  mot.sq = clamp(mot.sq + mot.vsq * dt, -.2, .2);
  mot.zoom = lerp(mot.zoom, clamp(-az * .012, -.1, .1), .2);
}

async function startMotion(gesture) {
  if (!S.motion || !window.DeviceMotionEvent) return;
  if (!mot.on) { addEventListener('devicemotion', onMotion); mot.on = true; }
  // iOS (e alcuni browser recenti): i dati arrivano solo dopo il consenso, chiesto con un tocco
  const DM = window.DeviceMotionEvent;
  if (gesture && !mot.has && !mot.asked && typeof DM.requestPermission === 'function') {
    mot.asked = true;
    try { if (await DM.requestPermission() !== 'granted') toast('Senza il permesso ai sensori di movimento non posso sentire come mi muovi.'); }
    catch { mot.asked = false; }
  }
}
function stopMotion() {
  removeEventListener('devicemotion', onMotion);
  Object.assign(mot, { on: false, has: false, lin: [0, 0, 0], rate: [0, 0, 0], tx: 0, ty: 0, vorX: 0, vorY: 0, faceDown: false, basePitch: null });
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
const maxTok = () => (LEN[S.replyLen] || LEN.breve).tokens;
function systemPrompt() {
  return `Ti chiami ${S.name}. ${S.persona}\n\n` +
    `ESPRESSIONI (obbligatorio): hai un volto molto espressivo comandato da tag.\n` +
    `- Inizia SEMPRE la risposta con [emo:NOME:INTENSITÀ]. NOME è uno tra: ${MODEL_EMOS.join(', ')}. ` +
    `INTENSITÀ va da 0.2 (appena accennata) a 1 (fortissima). Esempio: [emo:curioso:0.6]\n` +
    `- Usa le sfumature: scegli l'emozione più precisa (divertito se ridi, scettico se dubiti, commosso se sei toccato, malizioso se scherzi, sollevato, deluso, infastidito…) e dosa l'intensità in modo realistico.\n` +
    `- Quando il tuo sentimento cambia durante la risposta, inserisci un nuovo tag prima della frase (es. "[emo:sorpreso:0.8] Davvero? [emo:felice:0.7] Che bello!").\n` +
    `- La risposta verrà letta ad alta voce: ${LEN[S.replyLen]?.rule || LEN.breve.rule} Niente markdown, elenchi, emoji o codice.`;
}

const ANTH_BASE = 'https://api.anthropic.com/v1', GEM_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const baseUrl = () => (S.base || PRESETS[S.preset]?.base || '').trim().replace(/\/+$/, '');
const anthHeaders = () => ({ 'content-type': 'application/json', 'x-api-key': S.key.trim(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' });
function oaiHeaders() {
  const h = { 'content-type': 'application/json' };
  if (S.key.trim()) h.authorization = `Bearer ${S.key.trim()}`;
  if (/openrouter\.ai/.test(baseUrl())) { h['HTTP-Referer'] = location.origin; h['X-Title'] = S.name; }
  return h;
}
function needKey() {
  if ((PRESETS[S.preset]?.key || S.kind !== 'openai') && !S.key.trim()) throw new Error(`Manca la chiave API di ${PRESETS[S.preset]?.label || 'questo fornitore'}. Inseriscila nelle impostazioni.`);
}
// invia e, se il modello rifiuta un parametro, riprova una volta senza
async function postAdaptive(url, headers, body, fixes) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (res.status === 400 && attempt < 2) {
      let d = null; try { d = await res.clone().json(); } catch {}
      const msg = JSON.stringify(d || '').toLowerCase();
      const fix = fixes.find(f => f.test(msg, body));
      if (fix) { fix.apply(body); continue; }
    }
    return readJson(res);
  }
}
async function callLLM(messages) {
  const sys = systemPrompt();
  const model = (S.model || '').trim();
  if (!model) throw new Error('Scegli un modello nelle impostazioni.');
  needKey();
  const base = baseUrl();
  if (S.kind === 'anthropic') {
    const body = { model, max_tokens: maxTok(), temperature: Math.min(1, +S.temp), system: sys, messages };
    const data = await postAdaptive(`${base || ANTH_BASE}/messages`, anthHeaders(), body, [
      { test: (m, b) => /temperature/.test(m) && 'temperature' in b, apply: b => { delete b.temperature; } }
    ]);
    return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  }
  if (S.kind === 'gemini') {
    const gen = { temperature: +S.temp, maxOutputTokens: maxTok() };
    // i modelli "thinking" consumano token per ragionare: per i flash lo spegniamo, per gli altri diamo margine
    if (/flash/.test(model) && /2\.5/.test(model)) gen.thinkingConfig = { thinkingBudget: 0 };
    else if (/2\.5|[3-9]\.\d|thinking/.test(model)) gen.maxOutputTokens = maxTok() + 2048;
    const body = {
      systemInstruction: { parts: [{ text: sys }] },
      contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: gen
    };
    const data = await postAdaptive(`${base || GEM_BASE}/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`,
      { 'content-type': 'application/json', 'x-goog-api-key': S.key.trim() }, body, [
        { test: (m, b) => /thinking/.test(m) && b.generationConfig.thinkingConfig, apply: b => { delete b.generationConfig.thinkingConfig; b.generationConfig.maxOutputTokens = maxTok() + 2048; } }
      ]);
    const cand = data.candidates?.[0];
    const txt = (cand?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    if (!txt && cand?.finishReason === 'SAFETY') throw new Error('Gemini ha bloccato la risposta per i filtri di sicurezza.');
    return txt;
  }
  // compatibile OpenAI
  if (!base) throw new Error('Imposta l\'URL base nelle impostazioni (Avanzate).');
  const official = /api\.openai\.com/.test(base);
  const reasoning = /^(openai\/)?(o\d|gpt-5)/.test(model);
  const body = { model, messages: [{ role: 'system', content: sys }, ...messages] };
  if (official) body.max_completion_tokens = reasoning ? Math.max(1500, maxTok() * 6) : maxTok();
  else body.max_tokens = reasoning ? Math.max(1500, maxTok() * 6) : maxTok();
  if (!reasoning) body.temperature = +S.temp;
  const data = await postAdaptive(`${base}/chat/completions`, oaiHeaders(), body, [
    { test: (m, b) => /max_tokens/.test(m) && 'max_tokens' in b, apply: b => { b.max_completion_tokens = b.max_tokens; delete b.max_tokens; } },
    { test: (m, b) => /max_completion_tokens/.test(m) && 'max_completion_tokens' in b, apply: b => { b.max_tokens = b.max_completion_tokens; delete b.max_completion_tokens; } },
    { test: (m, b) => /temperature/.test(m) && 'temperature' in b, apply: b => { delete b.temperature; } }
  ]);
  const msg = data.choices?.[0]?.message;
  const content = Array.isArray(msg?.content) ? msg.content.map(p => p.text || '').join('') : (msg?.content || '');
  if (!content && data.choices?.[0]?.finish_reason === 'length') throw new Error('Il modello ha finito i token prima di rispondere: prova un modello non "reasoning" o risposte più lunghe.');
  return content;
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
    throw new Error(`Errore ${res.status}: ${m}`);
  }
  return data || {};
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
function parseSegments(raw) {
  const re = /\[(?:emo|emozione|emotion)\s*[:=]\s*([a-zàèéìòù]+)(?:\s*[:,\s]\s*([\d.,]+%?))?\s*\]/gi;
  const segs = []; let last = 0, emo = null, inten = 1, m;
  while ((m = re.exec(raw))) {
    const txt = raw.slice(last, m.index).trim();
    if (txt) segs.push({ emo: emo || guessEmo(txt), i: emo ? inten : .7, text: txt });
    const n = normEmo(m[1]); if (n) { emo = n; inten = parseIntensity(m[2]); }
    last = re.lastIndex;
  }
  const tail = raw.slice(last).trim();
  if (tail) segs.push({ emo: emo || guessEmo(tail), i: emo ? inten : .7, text: tail });
  return segs.map(s => ({ emo: s.emo, i: s.i, text: s.text.replace(/\[[^\]]*\]/g, '').replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim() })).filter(s => s.text);
}
function guessEmo(t) {
  t = t.toLowerCase();
  if (/(adoro|ti voglio bene|amo |cuore|dolce)/.test(t)) return 'innamorato';
  if (/(wow|incredibile|fantastico|evviva|!!)/.test(t)) return 'entusiasta';
  if (/(mi dispiace|purtroppo|triste|peccato)/.test(t)) return 'triste';
  if (/(cosa\?|non capisco|boh|strano)/.test(t)) return 'confuso';
  if (/(hmm|vediamo|forse|penso)/.test(t)) return 'pensieroso';
  if (/(ah ah|haha|ahah)/.test(t)) return 'divertito';
  if (/(felice|bello|ottimo|ciao)/.test(t)) return 'felice';
  return 'neutro';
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

function speakSegments(segs) {
  if (S.tts && S.engine === 'eleven' && S.elKey && S.elVoice) {
    const chars = segs.reduce((a, s) => a + s.text.length, 0);
    if (!S.elCap || usedToday() + chars <= S.elCap) return speakEleven(segs);
    toast('Limite giornaliero ElevenLabs raggiunto: uso la voce del dispositivo.');
  }
  return speakBrowser(segs);
}
function speakBrowser(segs) {
  return new Promise((resolve) => {
    if (!S.tts || !synth) { resolve(false); return; }
    synth.cancel();
    const parts = [];
    segs.forEach(s => (s.text.match(/[^.!?…]+[.!?…]*\s*/g) || [s.text]).forEach(p => parts.push({ emo: s.emo, i: s.i, text: p.trim() })));
    if (!parts.length) { resolve(true); return; }
    const voice = pickVoice(); let shown = '';
    let watchdog;
    const done = () => { clearTimeout(watchdog); talking = false; resolve(true); };
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.text);
      u.lang = S.lang || 'it-IT'; if (voice) u.voice = voice;
      u.rate = +S.rate; u.pitch = +S.pitch;
      u.onstart = () => { talking = true; if (p.emo !== mood || p.i !== moodI) setMood(p.emo, { i: p.i }); shown += (shown ? ' ' : '') + p.text; showBubble(shown); bubble.scrollTop = 1e6;
        clearTimeout(watchdog); watchdog = setTimeout(done, 20000); };
      u.onboundary = () => { talkTarget = 1; lastFlap = performance.now(); };
      u.onend = () => { if (i === parts.length - 1) done(); };
      u.onerror = () => { if (i === parts.length - 1) done(); };
      synth.speak(u);
    });
    watchdog = setTimeout(() => { if (!talking) { synth.cancel(); resolve(false); } }, 4000);
  });
}

async function typeSegments(segs) {
  let shown = '';
  for (const s of segs) {
    if (s.emo !== mood || s.i !== moodI) setMood(s.emo, { i: s.i });
    talking = true;
    const prev = shown; shown += (shown ? ' ' : '') + s.text;
    await new Promise(res => { let i = prev.length; clearInterval(typeTimer); bubble.hidden = false; bubble.classList.remove('error');
      typeTimer = setInterval(() => { i += 2; bubble.textContent = shown.slice(0, i); bubble.scrollTop = 1e6; if (i >= shown.length) { clearInterval(typeTimer); res(); } }, 30); });
    talking = false;
    await new Promise(r => setTimeout(r, 250));
  }
}

/* speech recognition */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, heard = '';
const micBtn = $('btnMic'), input = $('input');
function startListening() {
  if (!SR) { toast('Il riconoscimento vocale non è disponibile in questo browser (prova Chrome o Safari).'); return; }
  if (listening) return;
  stopSpeech();
  rec = new SR(); rec.lang = S.lang || 'it-IT'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  heard = '';
  rec.onstart = () => { listening = true; micBtn.classList.add('on'); setMood('ascolto', { temp: 1e9 }); youSaid.textContent = 'Ti ascolto…'; };
  rec.onresult = (e) => { let txt = ''; for (const r of e.results) txt += r[0].transcript; heard = txt; youSaid.textContent = txt; activity(); };
  rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Permesso microfono negato.'); else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Microfono: ' + e.error); };
  rec.onend = () => {
    listening = false; micBtn.classList.remove('on');
    if (heard.trim()) send(heard.trim());
    else { setMood(base); if (youSaid.textContent === 'Ti ascolto…') youSaid.textContent = ''; }
  };
  try { rec.start(); } catch { listening = false; }
}
micBtn.addEventListener('click', () => { activity(); if (listening) rec?.stop(); else startListening(); });


/* ---------- ElevenLabs: voce realistica con risparmio crediti ---------- */
let actx = null, analyser = null, curSrc = null, speakGen = 0;
const levelBuf = new Uint8Array(512);
function ensureAudio() {
  try {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; actx = new AC(); analyser = actx.createAnalyser(); analyser.fftSize = 512; analyser.connect(actx.destination); }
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
function stopSpeech() {
  speakGen++;
  try { curSrc?.stop(); } catch {} curSrc = null;
  synth?.cancel(); talking = false;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function usedToday() { const u = store.get('kairos.elUsage', {}); return u.day === today() ? u.chars : 0; }
function addUsage(n) { store.set('kairos.elUsage', { day: today(), chars: usedToday() + n }); updateElInfo(); }
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); }
const EXPRESSIVE = new Set(['divertito', 'entusiasta', 'stupito', 'innamorato', 'commosso', 'sorpreso', 'spaventato', 'arrabbiato', 'furioso', 'triste', 'disgustato', 'preoccupato']);
function voiceSettings(emo, i) {
  const strong = S.elExpr && EXPRESSIVE.has(emo) && i >= .6;
  return { stability: strong ? .3 : .5, similarity_boost: .75, style: 0, use_speaker_boost: true };
}
async function elevenAudio(text, emo, i) {
  const vs = voiceSettings(emo, i);
  const key = `https://kairos-tts.local/${S.elVoice}/${S.elModel}/${vs.stability}/${fnv(text)}-${text.length}`;
  let cache = null;
  if (S.elCache && 'caches' in window) { try { cache = await caches.open('kairos-tts'); const hit = await cache.match(key); if (hit) return { buf: await hit.arrayBuffer(), cached: true }; } catch {} }
  const body = { text, model_id: S.elModel, voice_settings: vs };
  if (/v2_5/.test(S.elModel)) body.language_code = (S.lang || 'it').slice(0, 2).toLowerCase();
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(S.elVoice)}?output_format=mp3_22050_32`, {
    method: 'POST', headers: { 'xi-api-key': S.elKey, 'content-type': 'application/json', accept: 'audio/mpeg' }, body: JSON.stringify(body)
  });
  if (!res.ok) {
    let msg = res.statusText; try { const d = await res.json(); msg = d?.detail?.message || d?.detail?.status || (typeof d?.detail === 'string' ? d.detail : msg); } catch {}
    throw new Error(`ElevenLabs ${res.status}: ${msg}`);
  }
  const buf = await res.arrayBuffer();
  addUsage(text.length);
  if (cache) { try { await cache.put(key, new Response(buf.slice(0), { headers: { 'content-type': 'audio/mpeg' } })); } catch {} }
  return { buf, cached: false };
}
function playBuf(buf, gen) {
  return new Promise(async (resolve) => {
    try {
      ensureAudio();
      const audio = await actx.decodeAudioData(buf.slice(0));
      if (gen !== speakGen) { resolve(); return; }
      const src = actx.createBufferSource(); src.buffer = audio; src.connect(analyser);
      src.onended = () => { if (curSrc === src) curSrc = null; resolve(); };
      curSrc = src; src.start();
    } catch { resolve(); }
  });
}
async function speakEleven(segs) {
  ensureAudio();
  if (!actx) return speakBrowser(segs);
  const gen = ++speakGen;
  // unisce i pezzi consecutivi con la stessa emozione: meno richieste, stessi crediti
  const parts = [];
  for (const s of segs) { const last = parts[parts.length - 1]; if (last && last.emo === s.emo && last.i === s.i) last.text += ' ' + s.text; else parts.push({ ...s }); }
  // genera tutto in parallelo, riproduce in ordine
  const jobs = parts.map(p => elevenAudio(p.text, p.emo, p.i));
  let shown = '';
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k];
    let r;
    try { r = await jobs[k]; }
    catch (err) {
      toast(err.message.slice(0, 140));
      if (gen !== speakGen) return true;
      return speakBrowser(parts.slice(k)).then(ok => ok || k > 0);
    }
    if (gen !== speakGen) return true;
    if (p.emo !== mood || p.i !== moodI) setMood(p.emo, { i: p.i });
    shown += (shown ? ' ' : '') + p.text; showBubble(shown); bubble.scrollTop = 1e6;
    talking = true;
    await playBuf(r.buf, gen);
    talking = false;
    if (gen !== speakGen) return true;
  }
  return true;
}
async function updateElInfo(remote) {
  const out = $('elOut'); if (!out) return;
  let txt = `Oggi: ${usedToday()} caratteri` + (S.elCap ? ` su ${S.elCap}` : '') +
    ` (≈ ${Math.round(usedToday() * (/v2_5/.test(S.elModel) ? .5 : 1))} crediti).`;
  if (remote && S.elKey) {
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

/* ---------- conversation ---------- */
let busy = false;
async function send(text) {
  if (busy || !text) return;
  activity(); busy = true; $('btnSend').disabled = true;
  stopSpeech();
  youSaid.textContent = '“' + text + '”';
  input.value = '';
  history.push({ role: 'user', content: text });
  renderLog();
  setMood('pensieroso', { temp: 1e9 }); thinkingEl.hidden = false; bubble.hidden = true;
  let raw;
  try {
    raw = await callLLM(history.slice(-Math.max(2, +S.histLen || 12)));
    if (!raw.trim()) throw new Error('Risposta vuota dal modello.');
  } catch (err) {
    thinkingEl.hidden = true; busy = false; $('btnSend').disabled = false;
    history.pop(); renderLog();
    const msg = netMsg(err);
    setMood(/chiave|401|403/i.test(msg) ? 'imbarazzato' : 'confuso');
    showBubble(msg, { error: true });
    if (document.body.classList.contains('fs')) toast(msg.slice(0, 160));
    if (!S.key && S.kind !== 'openai') openDrawer('settings');
    return;
  }
  thinkingEl.hidden = true;
  history.push({ role: 'assistant', content: raw });
  saveHistory(); renderLog();
  const segs = parseSegments(raw);
  if (!segs.length) segs.push({ emo: 'neutro', text: raw });
  const spoke = await speakSegments(segs);
  if (!spoke) await typeSegments(segs);
  busy = false; $('btnSend').disabled = false; activity();
  if ((S.hands || document.body.classList.contains('fs')) && SR) setTimeout(startListening, 350);
}
$('composer').addEventListener('submit', (e) => { e.preventDefault(); send(input.value.trim()); });
input.addEventListener('input', activity);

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
function openDrawer(id) { closeDrawers(); $(id).classList.add('open'); $(id).setAttribute('aria-hidden', 'false'); scrim.classList.add('show'); if (id === 'history') renderLog(); }
function closeDrawers() { document.querySelectorAll('.drawer').forEach(d => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); }); scrim.classList.remove('show'); }
$('btnHistory').addEventListener('click', () => openDrawer('history'));
$('btnSettings').addEventListener('click', () => openDrawer('settings'));
scrim.addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeDrawers));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawers(); if (document.body.classList.contains('fs')) exitFs(); } });

/* ---------- settings form ---------- */
let modelCache = null, modelTimer = 0, modelReq = 0;

const f = { kind: $('sKind'), base: $('sBase'), key: $('sKey'), model: $('sModel'), temp: $('sTemp'),
  name: $('sName'), persona: $('sPersona'), memory: $('sMemory'), startFs: $('sStartFs'), motion: $('sMotion'), tts: $('sTts'), hands: $('sHands'), lang: $('sLang'),
  voice: $('sVoice'), rate: $('sRate'), pitch: $('sPitch'), replyLen: $('sReplyLen'), histLen: $('sHistLen'),
  engine: $('sEngine'), elKey: $('sElKey'), elVoice: $('sElVoice'), elModel: $('sElModel'), elExpr: $('sElExpr'), elCache: $('sElCache'), elCap: $('sElCap') };
$('sPreset').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('');
function fillForm() {
  for (const k in f) { const n = f[k]; if (n.type === 'checkbox') n.checked = !!S[k]; else n.value = S[k] ?? ''; }
  $('vTemp').textContent = (+S.temp).toFixed(2); $('vRate').textContent = (+S.rate).toFixed(2); $('vPitch').textContent = (+S.pitch).toFixed(2);
  $('botName').textContent = S.name || 'Kairos'; document.title = S.name || 'Kairos';
  $('vHist').textContent = S.histLen;
  $('sPreset').value = S.preset;
  const P = PRESETS[S.preset];
  f.key.placeholder = P.ph || '';
  $('keyHint').innerHTML = P.keyUrl ? `Non hai una chiave? <a href="${P.keyUrl}" target="_blank" rel="noopener">Creala qui</a>. Ogni fornitore ricorda la sua.` : (P.key ? '' : 'Questo fornitore di solito non richiede una chiave.');
  if (['custom', 'ollama', 'lmstudio'].includes(S.preset)) $('advBox').open = true;
  renderModels();
  $('elBox').hidden = S.engine !== 'eleven'; $('brBox').hidden = S.engine === 'eleven';
  fillElPick(); updateElInfo();
}
fillForm();
for (const k in f) {
  f[k].addEventListener(f[k].tagName === 'SELECT' || f[k].type === 'checkbox' ? 'change' : 'input', () => {
    const n = f[k];
    S[k] = n.type === 'checkbox' ? n.checked : (n.type === 'range' || n.type === 'number') ? +n.value || 0 : n.value;
    if (k === 'key' || k === 'model' || k === 'base' || k === 'kind') { if (k !== 'model') S[k] = String(S[k]).trim(); syncActive(); }
    if (k === 'memory') { if (!S.memory) store.set('kairos.history', []); else saveHistory(); }
    if (k === 'lang') loadVoices();
    if (k === 'motion') { if (S.motion) { mot.asked = false; startMotion(true); } else stopMotion(); }
    if (k === 'name') S.name = S.name.trim() || 'Kairos';
    save();
    if (k === 'key' || k === 'base' || k === 'kind') { modelCache = null; scheduleModels(); }
    if (k === 'model') renderModels();
    if (n.type === 'range' || k === 'name' || k === 'engine' || k === 'elVoice' || k === 'elModel') fillForm();
    if (k === 'engine' && S.engine === 'eleven') updateElInfo(true);
  });
}
$('btnShowElKey').addEventListener('click', () => { const sh = f.elKey.type === 'password'; f.elKey.type = sh ? 'text' : 'password'; $('btnShowElKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('sElPick').addEventListener('change', () => { if ($('sElPick').value) { S.elVoice = $('sElPick').value; save(); f.elVoice.value = S.elVoice; } else f.elVoice.focus(); });
$('btnElVoices').addEventListener('click', async () => {
  const out = $('elOut');
  if (!S.elKey) { out.className = 'hint bad'; out.textContent = 'Inserisci prima la chiave API di ElevenLabs.'; return; }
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
  if (!S.elKey) { $('elOut').className = 'hint bad'; $('elOut').textContent = 'Inserisci prima la chiave API di ElevenLabs.'; return; }
  const was = S.engine; S.engine = 'eleven';
  await speakSegments([{ emo: 'felice', i: .8, text: `Ciao! Sono ${S.name}, e questa è la mia nuova voce.` }]);
  S.engine = was; updateElInfo(true);
});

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
  if (P.key && !S.key.trim()) { setModelOut('Inserisci la chiave API per vedere i modelli disponibili.'); renderModels(); return; }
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
  if (!store.get(modelKey(), null) && (!P.key || S.key.trim())) loadModels(false);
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
  hint.textContent = (S.key || !PRESETS[S.preset]?.key) ? 'Tocca per parlare · doppio tocco per i comandi' : 'Doppio tocco per i comandi e le impostazioni';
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
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && nativeFs) exitFs(); });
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
  if (held) { held = false; return; }                 // era una coccola
  if (!triedNative) { triedNative = true; goNative(); }
  const now = Date.now();
  if (now - lastTapAt < 330) {                         // doppio tocco
    clearTimeout(tapTimer); lastTapAt = 0;
    exitFs(); navigator.vibrate?.(15);
    return;
  }
  lastTapAt = now;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => {                        // tocco singolo confermato
    lastTapAt = 0; activity();
    if (listening) rec?.stop(); else if (!busy) startListening();
  }, 330);
});
addEventListener('keydown', (e) => {
  if (e.target.matches('input,textarea,select')) return;
  if (e.key === 'f' || e.key === 'F') { isFs() ? exitFs() : enterFs(); }
  else if (e.key === ' ' && isFs()) { e.preventDefault(); listening ? rec?.stop() : startListening(); }
});

/* ---------- start ---------- */
renderLog();
requestAnimationFrame(render);
setTimeout(() => {
  if (!S.key && !/localhost|127\.0\.0\.1/.test(S.base)) {
    setMood('felice');
    showBubble(`Ciao! Sono ${S.name}. Per darmi un cervello apri le impostazioni (l'ingranaggio in alto) e inserisci la chiave API del tuo LLM.`, { typing: true });
  } else {
    setMood('felice', { temp: 2500 });
    showBubble(history.length ? 'Bentornato! Ti ricordi di me? Io sì.' : `Ciao! Sono ${S.name}. Scrivimi o tocca il microfono per parlare.`, { typing: true });
  }
}, 500);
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
  if (!installEvt) { updateInstallUi(); openDrawer('settings'); toast($('installOut').textContent); return; }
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
