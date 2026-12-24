/* Kairos — Riferimenti al DOM, stato del volto e motore delle espressioni (varianti, gesti del parlato).
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const el = {};
['body', 'eyes', 'eyeL', 'eyeR', 'eyeLin', 'eyeRin', 'lashL', 'lashR', 'lidTL', 'lidTR', 'lidBL', 'lidBR',
 'browL', 'browR', 'mouth', 'mouthClipPath', 'teeth', 'tongue', 'blushL', 'blushR', 'fx', 'face',
 'halo', 'earL1', 'earL2', 'earR1', 'earR2', 'spiralL', 'spiralR', 'orb1', 'orb2', 'orb3', 'blurA', 'blurB'].forEach(k => el[k] = $(k));
el.wrap = $('botWrap');
const root = document.documentElement;
const SVGNS = 'http://www.w3.org/2000/svg';
// scrive un attributo solo se è cambiato: meno lavoro per il browser a ogni fotogramma
function A(n, k, v) { const c = n._a || (n._a = {}); if (c[k] !== v) { c[k] = v; n.setAttribute(k, v); } }
const n1 = (v) => Math.round(v * 10) / 10, n2 = (v) => Math.round(v * 100) / 100;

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
  felice: [{ lift: .95, ltL: 0, ltR: 0, mO: 2, teeth: .1, mC: 34 }, { eLh: 56, eRh: 56, mO: 18, teeth: .9, mW: 92, shine: 1.6 }, { mAs: 12, mC: 24, ltR: .2, tilt: -8 }, { lb: .38, blush: .7, tilt: 6, gy: -.2, pup: 1.35 }],
  divertito: [{ laugh: 1.3, mO: 38 }, { lift: .08, eLh: 52, eRh: 52, lb: .32, pup: 1.25, laugh: .8, tilt: -9 }, { mAs: 16, mO: 14, laugh: .4, byL: -66, byR: -52 }, { laugh: .6, gx: .5, gy: -.3, blush: .8 }],
  entusiasta: [{ star: 0, shine: 1.9, mO: 36, bob: 2.8 }, { lift: .95, mO: 26, laugh: .5 }, { eLh: 66, eRh: 66, byL: -74, byR: -74, mO: 40 }],
  sereno: [{ lift: .1, ltL: .32, ltR: .32, lb: .2, mC: 12 }, { gy: -.4, gx: .4, mC: 16, tilt: -6 }, { ltL: .2, ltR: .2, mAs: 5, mC: 10 }],
  triste: [{ mC: -26, wv: 5, gy: .8 }, { gx: -.6, gy: .7, ltL: .35, ltR: .35, tilt: -10 }, { laL: -20, laR: -20, bal: -22, bar: -22, shine: 1.8 }, { mO: 6, wv: 8, mC: -18 }],
  arrabbiato: [{ mO: 1, teeth: 0, mW: 48, mC: -10 }, { mO: 16, teeth: 1, mW: 70 }, { mAs: -16, mO: 8, teeth: .9, byL: -30, byR: -40 }],
  sorpreso: [{ mO: 44, mW: 34 }, { mO: 14, mW: 22, eLh: 70, eRh: 70 }, { byL: -78, byR: -62, eLh: 70, eRh: 60, mO: 26, mAs: -6 }],
  stupito: [{ mO: 34 }, { star: 0, eLh: 68, eRh: 68, shine: 2, mO: 30 }],
  pensieroso: [{ gx: -.7, gy: -.8 }, { gx: .7, gy: -.8, byL: -44, byR: -54, bal: 6, bar: -8, mAs: 8 }, { gx: .3, gy: .5, ltL: .44, ltR: .44, mW: 30, mAs: -10 }],
  curioso: [{ tilt: 12, gx: .4 }, { tilt: -12, gx: -.4, byL: -50, byR: -68, bal: 2, bar: -6, ltL: .15, ltR: 0 }, { eLh: 62, eRh: 62, mO: 12, mW: 28 }],
  sarcastico: [{ mAs: 20, ltL: .5 }, { gy: -.5, gx: .5, mAs: 12 }, { byL: -70, byR: -40, bal: -6, bar: 8, ltL: .3, ltR: .48, mAs: -16, tilt: 5 }],
  empatico: [{ tilt: -10, gy: .2 }, { tilt: 8, mC: 12, lb: .18, pup: 1.4 }, { shine: 1.6, bal: -14, bar: -14 }],
  imbarazzato: [{ gx: .9, gy: .6 }, { gx: -.9, gy: .6, tilt: 8 }, { lift: .95, mC: 14, mAs: 8, blush: 1 }],
  scettico: [{ ltL: .55, ltR: .15, laL: 10, laR: 0, byL: -36, byR: -62, bal: 14, bar: -6, mAs: 10, gx: .4 }, { mC: -8, mW: 40, gx: -.6 }],
  perplesso: [{ tilt: -9, gx: -.15, byL: -64, byR: -72 }, { mO: 4, wv: 6, mAs: -8 }],
  deluso: [{ gy: .9, gx: 0 }, { mAs: -10, mC: -16, tilt: 6 }],
  infastidito: [{ gx: -.6, mAs: 8 }, { ltL: .5, ltR: .5, mW: 40, mC: -2 }],
  orgoglioso: [{ lift: .08, ltL: .4, ltR: .4, mC: 22, mAs: 4 }, { gy: -.6, tilt: -8, mAs: 14 }],
  malizioso: [{ ltL: .22, ltR: .42, laL: 0, laR: 8, byL: -64, byR: -42, bal: -4, bar: 8, mAs: -16, gx: -.5, tilt: -5 }, { mO: 6, teeth: .6, mC: 16 }],
  innamorato: [{ tilt: 6 }, { heart: 0, lift: .04, ltL: .1, ltR: .1, lb: .2, pup: 1.55, wet: .7, shine: 1.7, gy: -.2, blush: 1 }],
  preoccupato: [{ gx: .5, gy: .3 }, { mW: 36, mO: 2, wv: 8, gx: -.4 }],
  spaventato: [{ gx: .7 }, { mO: 26, teeth: .9 }],
  annoiato: [{ gx: -.9, gy: -.4 }, { ltL: .52, ltR: .42, mAs: -8 }],
  commosso: [{ lb: .22, mC: 24 }, { gy: -.3, wv: 5, mC: 14 }],
  concentrato: [{ gx: .3, gy: .3, mAs: 6 }, { mW: 34, mC: 0, ltL: .5, ltR: .5 }]
};
const MIRROR = [['eLw', 'eRw'], ['eLh', 'eRh'], ['ltL', 'ltR'], ['laL', 'laR'], ['byL', 'byR'], ['bal', 'bar']];
const JIT = { eLw: 2, eRw: 2, eLh: 2.5, eRh: 2.5, ltL: .04, ltR: .04, laL: 2, laR: 2, lb: .04, byL: 2.5, byR: 2.5, bal: 2, bar: 2, barc: 1.5, pup: .05, mW: 4, mC: 2.5, mAs: 3, tilt: 2, gx: .12, gy: .08 };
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
