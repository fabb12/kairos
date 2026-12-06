/* Kairos — Mani da cartone animato: gesti all'italiana.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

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
    finger(inw * 14.5, -13, thAng, 19.5, clamp(p.c0, 0, 1)),
    finger(inw * 11, -32, inw * (14 * sp) * D, 22, clamp(p.c1, 0, 1)),
    finger(0, -34, 0, 24.5, clamp(p.c2, 0, 1)),
    finger(-inw * 11, -31, -inw * (14 * sp) * D, 21, clamp(p.c3, 0, 1))
  ];
  const all = fd.join('');
  // palmo (ellisse) e polsino
  const ell = (cx, cy, rx, ry) => { const K = .5523; return `M${pt(cx - rx, cy)} C${pt(cx - rx, cy - ry * K)} ${pt(cx - rx * K, cy - ry)} ${pt(cx, cy - ry)} C${pt(cx + rx * K, cy - ry)} ${pt(cx + rx, cy - ry * K)} ${pt(cx + rx, cy)} C${pt(cx + rx, cy + ry * K)} ${pt(cx + rx * K, cy + ry)} ${pt(cx, cy + ry)} C${pt(cx - rx * K, cy + ry)} ${pt(cx - rx, cy + ry * K)} ${pt(cx - rx, cy)}Z`; };
  const palm = ell(0, -20, 20, 18.5);   // palmo paffuto
  const o = 2.6 * s, fw = 14.5 * s,   // dita cicciotte
    halo = 4.5 * s;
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
  A(E2.cuff, 'd', ell(0, 1, 21.5, 8.6)); A(E2.cuff, 'stroke-width', P2(o * .9));
  // dorso: le tre cuciture dei guanti dei cartoni; palmo: una piega leggera
  const bk = clamp(p.bk, 0, 1);
  const lines = bk > .5
    ? `M${pt(inw * 7.5, -31)} L${pt(inw * 6, -14)} M${pt(0, -32)} L${pt(0, -13)} M${pt(-inw * 7.5, -31)} L${pt(-inw * 6, -14)}`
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
