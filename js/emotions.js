/* Kairos — Emozioni (forme del volto) e personalità.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- emotions ---------- */
// Parametri del volto. e*: occhi L/R (larghezza, altezza); lift: curva inferiore dell'occhio (0 tondo, .7 mezzaluna felice)
// lt*: palpebra superiore (0 aperta → 1 chiusa); la*: inclinazione palpebra (+ lato interno giù = rabbia, − = tristezza)
// lb: palpebra inferiore / guance che spingono su; heart/star: occhi speciali
// pup: pupilla (1 normale, larga con affetto e curiosità, stretta con rabbia e paura); wet: occhio lucido, coi riflessi che tremano
// bo: opacità sopracciglia; by*: altezza; bal/bar: inclinazione lato interno; barc: arco
// m*: bocca (larghezza, curva, apertura, ondulazione, asimmetria, denti, lingua, spostamento y)
const BASE = { c: '#4ff0ff', c2: '#8b5cff',
  eLw: 46, eLh: 50, eRw: 46, eRh: 50, lift: 0, ltL: .12, ltR: .12, laL: 0, laR: 0, lb: 0, heart: 0, star: 0, shine: 1, pup: 1, wet: 0,
  bo: 0, byL: -48, byR: -48, bal: 0, bar: 0, barc: 4,
  mW: 54, mC: 8, mO: 0, wv: 0, mAs: 0, teeth: 0, tongue: 0, mY: 0,
  blush: 0, shake: 0, bob: 1, tilt: 0, gx: 0, gy: 0, laugh: 0, swirl: 0 };

const E = {
  neutro:      { label: 'neutro' },
  ascolto:     { label: 'in ascolto', eLh: 58, eRh: 58, eLw: 50, eRw: 50, ltL: 0, ltR: 0, bo: .6, byL: -60, byR: -60, bal: -4, bar: -4, barc: 8, mW: 34, mC: 6, tilt: 5, c: '#5ff7ff', pup: 1.12, shine: 1.2 },
  // positive
  sereno:      { label: 'sereno', c: '#6ff7e0', c2: '#5f8bff', ltL: .17, ltR: .17, lb: .1, mW: 50, mC: 14, blush: .15, bob: .7, pup: 1.1 },
  felice:      { label: 'felice', c: '#ffd84f', c2: '#ff7a3d', eLw: 52, eRw: 52, eLh: 52, eRh: 52, lift: .08, ltL: .02, ltR: .02, lb: .3, bo: .5, byL: -56, byR: -56, barc: 9, mW: 84, mC: 30, mO: 10, teeth: .6, blush: .45, bob: 1.3, pup: 1.2, shine: 1.35 },
  divertito:   { label: 'divertito', c: '#ffc93c', c2: '#ff5f7a', eLw: 54, eRw: 54, eLh: 40, eRh: 40, lift: .95, ltL: 0, ltR: 0, bo: .7, byL: -58, byR: -58, barc: 10, mW: 92, mC: 32, mO: 30, teeth: .9, tongue: .8, blush: .6, laugh: 1, tilt: 5, bob: 1.2, fx: 'sparkle', pup: 1.15 },
  entusiasta:  { label: 'entusiasta', c: '#ffa62e', c2: '#ff3fa4', eLw: 58, eRw: 58, eLh: 60, eRh: 60, ltL: 0, ltR: 0, shine: 1.6, bo: .9, byL: -68, byR: -68, bal: -6, bar: -6, barc: 10, mW: 96, mC: 38, mO: 30, teeth: .8, tongue: .4, blush: .6, bob: 2.4, fx: 'sparkle', pup: 1.3 },
  stupito:     { label: 'meravigliato', c: '#fff27a', c2: '#7af0ff', star: 1, ltL: 0, ltR: 0, bo: .8, byL: -68, byR: -68, barc: 12, mW: 40, mC: 4, mO: 26, bob: 1.3, fx: 'sparkle', pup: 1.35 },
  innamorato:  { label: 'innamorato', c: '#ff5fa2', c2: '#ff9ad5', heart: 1, mW: 70, mC: 28, mO: 10, teeth: .3, blush: .95, bob: 1.6, tilt: -4, fx: 'heart', pup: 1.5, wet: .4 },
  commosso:    { label: 'commosso', c: '#ffb3d9', c2: '#9a8cff', eLw: 50, eRw: 50, eLh: 54, eRh: 54, lift: .04, ltL: .16, ltR: .16, lb: .14, shine: 1.7, bo: .9, byL: -52, byR: -52, bal: -12, bar: -12, mW: 58, mC: 18, wv: 3, blush: .5, tilt: -4, fx: 'tear', pup: 1.45, wet: 1 },
  orgoglioso:  { label: 'orgoglioso', c: '#ffcf5a', c2: '#c86bff', eLw: 50, eRw: 50, eLh: 44, eRh: 44, ltL: .36, ltR: .36, lb: .15, bo: .9, byL: -52, byR: -52, bal: 4, bar: 4, mW: 64, mC: 18, mAs: 10, gy: -.4, tilt: -5, pup: .95 },
  malizioso:   { label: 'malizioso', c: '#b06bff', c2: '#ff4fd8', eLh: 46, ltL: .36, ltR: .2, laL: 8, lb: .17, bo: 1, byL: -42, byR: -64, bal: 8, bar: -4, barc: 10, mW: 60, mC: 10, mAs: 16, gx: .5, tilt: 5, pup: .9, shine: 1.2 },
  sollevato:   { label: 'sollevato', c: '#7dffb0', c2: '#4ff0ff', eLh: 36, eRh: 36, lift: .95, ltL: 0, ltR: 0, bo: .7, byL: -56, byR: -56, bal: -8, bar: -8, mW: 48, mC: 14, mO: 4, bob: .6, gy: -.3 },
  // tono comunicativo
  sarcastico:  { label: 'sarcastico', c: '#c08bff', c2: '#ff5fa2', eLw: 48, eRw: 46, eLh: 44, eRh: 48, ltL: .46, ltR: .3, laL: 4, lb: .14, bo: 1, byL: -42, byR: -68, bal: 8, bar: -6, barc: 11, mW: 56, mC: 5, mAs: 16, gx: .35, gy: -.1, tilt: -5, bob: .6, pup: .85 },
  serio:       { label: 'serio', c: '#6fb6ff', c2: '#4f7bff', eLh: 46, eRh: 46, ltL: .3, ltR: .3, laL: 5, laR: 5, bo: .9, byL: -42, byR: -42, bal: 6, bar: 6, barc: 2, mW: 44, mC: -2, bob: .45, pup: .88 },
  empatico:    { label: 'empatico', c: '#ffb3d9', c2: '#9a8cff', eLw: 48, eRw: 48, eLh: 48, eRh: 48, lift: .04, ltL: .2, ltR: .2, lb: .12, shine: 1.3, bo: .9, byL: -56, byR: -56, bal: -11, bar: -11, barc: 6, mW: 46, mC: 9, blush: .2, tilt: -6, bob: .55, pup: 1.3, wet: .35 },
  perplesso:   { label: 'perplesso', c: '#7af0ff', c2: '#8b5cff', eLw: 50, eRw: 48, eLh: 64, eRh: 58, ltL: 0, ltR: .05, shine: 1.3, bo: 1, byL: -72, byR: -64, bal: -6, bar: -2, barc: 13, mW: 32, mC: 0, mO: 9, mAs: -4, tilt: 9, gx: .15, pup: .85 },
  // cognitive
  curioso:     { label: 'curioso', c: '#5ff7ff', c2: '#6a8cff', eLw: 50, eLh: 58, ltL: 0, ltR: .15, bo: 1, byL: -68, byR: -50, bal: -6, bar: 2, barc: 10, mW: 34, mC: 4, mO: 8, tilt: 10, gx: .3, pup: 1.25, shine: 1.3 },
  pensieroso:  { label: 'pensieroso', c: '#a77bff', c2: '#4f8bff', eLh: 46, eRh: 42, ltL: .35, ltR: .45, bo: 1, byL: -52, byR: -44, bal: -8, bar: 6, mW: 38, mC: -2, wv: 4, mAs: -6, gx: -.6, gy: -.7, tilt: -4, fx: 'dots', pup: .95 },
  concentrato: { label: 'concentrato', c: '#4f9bff', c2: '#4ff0ff', eLh: 46, eRh: 46, ltL: .36, ltR: .36, laL: 6, laR: 6, lb: .18, bo: 1, byL: -38, byR: -38, bal: 10, bar: 10, mW: 42, mC: -2, mAs: -3, pup: .75 },
  sorpreso:    { label: 'sorpreso', c: '#4fffc9', c2: '#4ff0ff', eLw: 52, eRw: 52, eLh: 66, eRh: 66, ltL: 0, ltR: 0, shine: 1.4, bo: 1, byL: -70, byR: -70, bal: -5, bar: -5, barc: 14, mW: 30, mC: 0, mO: 34, bob: 1.6, fx: 'exclaim', pup: .62 },
  confuso:     { label: 'confuso', c: '#c3ff4f', c2: '#4ff0ff', eLw: 48, eRw: 40, eLh: 56, eRh: 36, ltL: 0, ltR: .3, bo: 1, byL: -64, byR: -42, bal: -12, bar: 14, mW: 46, mC: 0, wv: 10, mAs: -8, gx: .4, tilt: 10, fx: 'question', pup: .8 },
  scettico:    { label: 'scettico', c: '#9fe870', c2: '#4ff0ff', ltL: .15, ltR: .46, laR: 10, lb: .15, bo: 1, byL: -62, byR: -36, bal: -6, bar: 14, mW: 50, mC: -4, mAs: -10, gx: -.4, tilt: -4, pup: .82 },
  // low energy
  annoiato:    { label: 'annoiato', c: '#7a86b8', c2: '#5a4fa8', eLh: 46, eRh: 46, ltL: .46, ltR: .46, bo: .5, byL: -44, byR: -44, mW: 46, mC: -4, gx: .9, gy: .2, bob: .4, tilt: -6, pup: .85 },
  assonnato:   { label: 'assonnato', c: '#7f86ff', c2: '#3b2dff', eLw: 50, eRw: 50, eLh: 42, eRh: 42, ltL: .56, ltR: .6, laL: -6, laR: -6, mW: 30, mC: 4, mO: 6, bob: .35, gy: .4, tilt: -7, fx: 'zzz', pup: .95 },
  deluso:      { label: 'deluso', c: '#6f8de0', c2: '#4f3db8', ltL: .38, ltR: .38, laL: -6, laR: -6, bo: .8, byL: -44, byR: -44, bal: -8, bar: -8, mW: 50, mC: -12, mAs: -4, gx: -.3, gy: .6, bob: .5, pup: 1, wet: .25 },
  triste:      { label: 'triste', c: '#4f8bff', c2: '#3b2dff', eLw: 46, eRw: 46, eLh: 48, eRh: 48, lift: -.1, ltL: .18, ltR: .18, laL: -14, laR: -14, lb: .1, bo: 1, byL: -44, byR: -44, bal: -16, bar: -16, mW: 50, mC: -20, gy: .5, bob: .4, fx: 'tear', pup: 1.25, wet: .85, shine: 1.2 },
  // anxious
  imbarazzato: { label: 'imbarazzato', c: '#ff7ab8', c2: '#ffb36b', eLw: 44, eRw: 44, eLh: 46, eRh: 46, lift: .06, ltL: .2, ltR: .2, lb: .22, bo: .8, byL: -54, byR: -54, bal: -10, bar: -10, mW: 44, mC: 8, wv: 6, mAs: 4, blush: 1, gx: .8, gy: .5, tilt: -6, fx: 'sweat', pup: 1.12 },
  preoccupato: { label: 'preoccupato', c: '#8fd0ff', c2: '#6a5cff', eLw: 44, eRw: 44, ltL: .05, ltR: .05, laL: -8, laR: -8, bo: 1, byL: -56, byR: -56, bal: -16, bar: -16, barc: 2, mW: 44, mC: -8, mO: 4, wv: 6, shake: .4, gy: .2, fx: 'sweat', pup: .78, wet: .3 },
  stordito:    { label: 'stordito', c: '#c3ff4f', c2: '#ff9a3d', eLw: 50, eRw: 50, eLh: 50, eRh: 50, ltL: 0, ltR: 0, swirl: 1, bo: .9, byL: -60, byR: -52, bal: -8, bar: 6, mW: 50, mC: -2, mO: 8, wv: 12, mAs: -6, tilt: 8, bob: .6 },
  spaventato:  { label: 'spaventato', c: '#b7f3ff', c2: '#6a5cff', eLw: 42, eRw: 42, eLh: 62, eRh: 62, ltL: 0, ltR: 0, shine: .7, bo: 1, byL: -62, byR: -62, bal: -18, bar: -18, mW: 64, mC: -6, mO: 16, teeth: .7, wv: 10, shake: 1.4, fx: 'sweat', pup: .42 },
  // hostile
  infastidito: { label: 'infastidito', c: '#ff7a4f', c2: '#ffb04f', ltL: .36, ltR: .36, laL: 10, laR: 10, bo: 1, byL: -38, byR: -38, bal: 12, bar: 12, mW: 48, mC: -6, mAs: -8, gx: .5, tilt: 3, pup: .72 },
  arrabbiato:  { label: 'arrabbiato', c: '#ff3b3b', c2: '#ff7a00', eLw: 50, eRw: 50, eLh: 44, eRh: 44, ltL: .25, ltR: .25, laL: 18, laR: 18, lb: .15, bo: 1, byL: -34, byR: -34, bal: 20, bar: 20, mW: 62, mC: -14, mO: 8, teeth: .6, wv: 3, shake: 1.4, bob: .6, fx: 'anger', pup: .58 },
  furioso:     { label: 'furioso', c: '#ff2020', c2: '#ff5a00', eLw: 52, eRw: 52, eLh: 46, eRh: 46, ltL: .35, ltR: .35, laL: 26, laR: 26, lb: .25, shine: .6, bo: 1, byL: -30, byR: -30, bal: 26, bar: 26, barc: 0, mW: 76, mC: -20, mO: 22, teeth: 1, wv: 4, shake: 3.5, bob: .5, fx: 'anger', pup: .42 },
  // nuove sfumature
  compiaciuto: { label: 'compiaciuto', c: '#ffd36b', c2: '#ff9a5a', eLw: 52, eRw: 52, eLh: 44, eRh: 44, lift: .95, ltL: 0, ltR: 0, bo: .7, byL: -54, byR: -50, barc: 9, mW: 62, mC: 24, mAs: 8, blush: .35, tilt: -6, bob: .7, pup: 1.1 },
  speranzoso:  { label: 'speranzoso', c: '#9ff0ff', c2: '#ffd36b', eLw: 50, eRw: 50, eLh: 58, eRh: 58, ltL: 0, ltR: 0, shine: 1.8, bo: .9, byL: -64, byR: -64, bal: -10, bar: -10, barc: 8, mW: 48, mC: 12, mO: 3, gy: -.5, tilt: 4, bob: 1, pup: 1.35, wet: .5 },
  nostalgico:  { label: 'nostalgico', c: '#c9a6ff', c2: '#ff9ac8', eLh: 44, eRh: 44, lift: .05, ltL: .3, ltR: .3, shine: 1.5, bo: .9, byL: -54, byR: -54, bal: -10, bar: -10, mW: 48, mC: 9, wv: 2, gx: .7, gy: -.3, tilt: -6, bob: .5, pup: 1.2, wet: .55 },
  determinato: { label: 'determinato', c: '#ff8a3d', c2: '#ffd04f', eLw: 50, eRw: 50, eLh: 46, eRh: 46, ltL: .3, ltR: .3, laL: 8, laR: 8, lb: .15, bo: 1, byL: -40, byR: -40, bal: 10, bar: 10, barc: 3, mW: 52, mC: 2, mAs: 4, gy: -.1, tilt: -2, bob: .7, pup: .78 },
  colpevole:   { label: 'colpevole', c: '#9fa8ff', c2: '#ff9ab8', eLw: 44, eRw: 44, eLh: 44, eRh: 44, ltL: .25, ltR: .25, laL: -8, laR: -8, bo: 1, byL: -54, byR: -54, bal: -15, bar: -15, mW: 42, mC: -6, wv: 4, mAs: 6, blush: .45, gx: -.6, gy: .8, tilt: -4, fx: 'sweat', pup: 1.12, wet: .45 },
  euforico:    { label: 'euforico', c: '#ffe04f', c2: '#ff4fd8', eLw: 56, eRw: 56, eLh: 58, eRh: 58, lift: .06, ltL: 0, ltR: 0, lb: .24, shine: 1.6, bo: 1, byL: -70, byR: -70, barc: 12, mW: 100, mC: 38, mO: 36, teeth: .9, tongue: .6, blush: .7, laugh: .45, bob: 3, fx: 'sparkle', pup: 1.3 },
  sognante:    { label: 'sognante', c: '#c3a6ff', c2: '#7af0ff', eLh: 50, eRh: 50, lift: .04, ltL: .24, ltR: .24, shine: 1.7, bo: .8, byL: -60, byR: -60, bal: -6, bar: -6, mW: 50, mC: 14, mAs: 4, gx: .4, gy: -.8, tilt: 7, bob: .6, fx: 'sparkle', pup: 1.35, wet: .4 },
  sospettoso:  { label: 'sospettoso', c: '#9fe870', c2: '#b06bff', eLh: 48, eRh: 48, ltL: .4, ltR: .4, laL: 6, laR: 6, lb: .18, bo: 1, byL: -40, byR: -40, bal: 10, bar: 10, mW: 40, mC: -4, mAs: -8, gx: .85, tilt: 4, bob: .4, pup: .68 },
  disgustato:  { label: 'disgustato', c: '#a6e83a', c2: '#5fbf3a', ltL: .32, ltR: .42, laL: 6, lb: .18, bo: 1, byL: -40, byR: -46, bal: 14, bar: 6, mW: 54, mC: -12, mO: 6, teeth: .7, wv: 8, mAs: 12, gx: -.4, tilt: -8, pup: .62 }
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
