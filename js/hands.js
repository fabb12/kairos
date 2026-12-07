/* Kairos — Mani da cartone animato: gesti all'italiana, in 3D e in prospettiva.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- mani da cartone animato: guanti bianchi, in prospettiva, solo per dare enfasi ----------
   Due guanti bianchi da cartone (quattro dita e pollice), con il polsino, grandi e vicini al volto. Di solito NON si vedono: escono da sotto
   solo quando servono a rafforzare un'espressione o una frase, e poi tornano giù.
   - IN 3D: ogni mano è un piccolo modello tridimensionale (palmo paffuto con spessore, dita corte a tre falangi che si piegano
     davvero verso il palmo, pollice, polsino) ruotato nello spazio (imbardata, beccheggio, rollio) e proiettato in
     prospettiva dal punto di vista di chi guarda: un indice puntato verso di te si accorcia e si ingrandisce, due mani
     che applaudono si vedono di taglio, il dorso con le tre cuciture appare quando la mano si gira. Le parti sono
     disegnate dalla più lontana alla più vicina, nello stile dei guanti dei cartoni: bianco pieno, ombra grigia piatta dal lato
     opposto alla luce, contorno nero, polsino a rotolo, quattro dita e pollice;
   - ALLINEATE ALL'ESPRESSIONE: i gesti delle emozioni partono insieme al cambio di espressione (nel suo picco) e
     finiscono se l'espressione cambia; quelli del parlato scattano solo se l'emozione del momento li giustifica
     (la mano a borsa su una domanda incredula, non su una domanda gentile);
   - QUANDO: comandi ("applaudi", "saluta", "conta fino a tre"…) e tag [mano:NOME] del modello sempre; da soli,
     secondo Impostazioni → Carattere (S.gestures): "misurate" (predefinito) solo per enfatizzare emozioni forti e
     poche parole chiave, "italiana" più spesso, "spente" mai. */
const HK = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 's', 'sp', 'c0', 'c1', 'c2', 'c3', 'c4', 'op'];   // c0 pollice … c4 mignolo (piega 0-1)
const HS = 1.2;            // grandezza delle mani rispetto al volto (più piccole: sono le mani del robot, non quelle di chi guarda)
const H_CAM = { x: 200, y: 222, f: 720 };   // punto di vista di chi guarda: davanti al centro del volto (prospettiva moderata, niente effetto "prima persona")
const FIST = { c0: .8, c1: 1, c2: 1, c3: 1, c4: 1 };
// posa di una mano (quella a destra dello schermo; la sinistra è specchiata). x, y: polso sullo schermo; z: verso di te;
// yaw: gira la mano (0 palmo verso di te, ±180 dorso); pitch: + dita verso di te, − dita lontano da te; roll: inclinazione
const HP = (o) => { const r = { x: 288, y: 318, z: 30, yaw: -18, pitch: 8, roll: 10, s: 1, sp: .3, c0: 0, c1: 0, c2: 0, c3: 0, op: 1, ...o }; if (r.c4 == null) r.c4 = r.c3; return r; };   // il mignolo segue l'anulare
const H_HIDE = HP({ x: 300, y: 470, z: -60, pitch: 35, roll: 25, op: 0, c0: .3, c1: .3, c2: .3, c3: .3 });   // nascosta, sotto il volto
const mirrorPose = (o) => (o ? { ...o, x: 400 - o.x, yaw: -o.yaw, roll: -o.roll } : o);
const hand = [{}, {}].map(() => ({ cur: {}, vel: {}, el: null, order: '' }));
const hgs = [];   // gesti delle mani in corso
const hfx = { clapAt: 0, chef: false, idea: false };
const gestK = () => (S.gestures === 'spente' ? 0 : S.gestures === 'italiana' ? 1 : .5);
const sw2 = (t, f) => Math.sin(t * f);
/* ogni gesto: quante mani (1 o 2), durata tipica, emozioni con cui sta bene (per i gesti spontanei) e posa nel tempo */
const HG = {
  spiega:    { n: 1, dur: 1300, f: (p, t) => HP({ x: 284, y: 300 + sw2(p * Math.PI, 2) * 6, z: 40, yaw: -28, pitch: 38, roll: 14, sp: .6, c0: .1, c1: .05, c2: .08, c3: .15 }) },
  apre:      { n: 2, dur: 1500, f: (p) => HP({ x: 298, y: 300 - Math.sin(p * Math.PI) * 8, z: 35, yaw: -30, pitch: 42, roll: 28, sp: .8 }) },
  borsa:     { n: 1, dur: 1600, m: /sarcastico|perplesso|scettico|arrabbiato|furioso|infastidito|stupito|sorpreso|confuso|sospettoso/,
               f: (p, t, g) => HP({ x: 284, y: 302 + sw2(t, g.fast ? 17 : 12) * 6, z: 40, yaw: -12, pitch: -8 + sw2(t, g.fast ? 17 : 12) * 16, roll: -4, sp: -1, c0: .15, c1: .28, c2: .22, c3: .3 }) },
  // indica TE: l'indice va dritto verso chi guarda (in prospettiva si accorcia e la punta si ingrandisce), con una spinta in avanti
  punta:     { n: 1, dur: 1500, f: (p) => { const j = Math.min(1, p * 4), z = 50 + 45 * Math.sin(j * Math.PI / 2) - (p > .25 && p < .6 ? 12 * Math.sin((p - .25) / .35 * Math.PI) : 0);
               return HP({ x: 262, y: 276, z, yaw: -18, pitch: 65, roll: 4, sp: 0, ...FIST, c0: .55, c1: 0 }); } },
  ditino:    { n: 1, dur: 1400, m: /scettico|serio|sarcastico|malizioso|infastidito|determinato/, f: (p, t) => HP({ x: 274, y: 258, z: 45, yaw: -15, pitch: -5, roll: sw2(t, 15) * 20, sp: 0, ...FIST, c1: 0 }) },
  pollice:   { n: 1, dur: 1400, m: /felice|entusiasta|orgoglioso|compiaciuto|divertito|euforico/, f: (p) => HP({ x: 270, y: 296 - Math.sin(Math.min(1, p * 3) * Math.PI) * 8, z: 45, yaw: -25, pitch: 0, roll: 75, ...FIST, c0: 0 }) },
  chef:      { n: 1, dur: 1800, m: /felice|innamorato|entusiasta|compiaciuto|euforico/, f: (p) => p < .45 ? HP({ x: 226, y: 278, z: 65, yaw: -20, pitch: -25, roll: -10, sp: -1, c0: .15, c1: .3, c2: .25, c3: .3 })
                                                 : HP({ x: 298, y: 236, z: 40, yaw: -15, pitch: 30, roll: 25, sp: 1 }) },
  applauso:  { n: 2, dur: 2600, m: /felice|entusiasta|euforico|orgoglioso|divertito|sarcastico/,
               f: (p, t, g) => { const o = Math.abs(Math.sin(t * Math.PI * (g.slow ? 1.4 : 3.4))); g.open = o; return HP({ x: 222 + o * 34, y: 306, z: 50, yaw: -78 + o * 18, pitch: 12, roll: -12, sp: .05 }); } },
  ciao:      { n: 1, dur: 2000, f: (p, t) => HP({ x: 300, y: 214, z: 25, yaw: -10, pitch: 5, roll: sw2(t, 11) * 22, sp: .6 }) },
  boh:       { n: 2, dur: 1600, m: /perplesso|confuso|deluso|annoiato|scettico|imbarazzato/, f: (p) => HP({ x: 306, y: 296 - Math.sin(p * Math.PI) * 10, z: 35, yaw: -35, pitch: 60, roll: 38, sp: .6 }) },
  grande:    { n: 2, dur: 1600, m: /entusiasta|stupito|euforico|sorpreso|sognante/, f: (p) => HP({ x: 300 + p * 8, y: 246, z: 25, yaw: -45, pitch: 15, roll: 32, sp: 1 }) },
  poco:      { n: 1, dur: 1400, f: (p, t) => HP({ x: 262, y: 290, z: 70, yaw: -55, pitch: 0, roll: -5, sp: -.2, c0: .2 + sw2(t, 9) * .1, c1: .35, c2: 1, c3: 1 }) },
  mento:     { n: 1, dur: 2300, m: /pensieroso|curioso|scettico|concentrato|annoiato/, f: (p, t) => HP({ x: 252, y: 306, z: 55, yaw: -45, pitch: 35, roll: -28, c0: .5, c1: .25 + Math.max(0, sw2(t, 7)) * .3, c2: .9, c3: .95 }) },
  facepalm:  { n: 1, dur: 2100, m: /imbarazzato|deluso|colpevole|infastidito|annoiato/, f: (p) => HP({ x: 216, y: 266, z: 70, yaw: 172, pitch: -12, roll: -10, s: 1.08, sp: .25 }) },
  occhi:     { n: 2, dur: 2300, m: /spaventato|imbarazzato|preoccupato|triste/, f: (p) => HP({ x: 250, y: 274, z: 70, yaw: 168, pitch: -6, roll: -5, sp: p > .4 && p < .7 ? .9 : .05 }) },
  guance:    { n: 2, dur: 1900, m: /sorpreso|stupito|innamorato|spaventato|commosso/, f: (p) => HP({ x: 290, y: 306, z: 55, yaw: -160, pitch: 5, roll: -24, sp: .2 }) },
  preghiera: { n: 2, dur: 1700, m: /triste|preoccupato|disperato|infastidito|arrabbiato|perplesso|empatico/, f: (p, t) => HP({ x: 213, y: 304 + sw2(t, 11) * 6, z: 60, yaw: -84, pitch: 10 + sw2(t, 11) * 8, roll: -4, sp: -.1 }) },
  stop:      { n: 1, dur: 1300, f: (p) => HP({ x: 284, y: 268, z: 70 + 25 * Math.sin(Math.min(1, p * 3) * Math.PI), yaw: -5, pitch: -5, roll: -4, sp: .35 }) },
  conta:     { n: 1, dur: 1100, f: (p, t, g) => { const k = g.n || 1; return HP({ x: 290, y: 266, z: 40, yaw: -15, pitch: 0, roll: 8, c0: k >= 1 ? 0 : 1, c1: k >= 2 ? 0 : 1, c2: k >= 3 ? 0 : 1, c3: k >= 4 ? 0 : 1, c4: k >= 5 ? 0 : 1, sp: .5 }); } },
  pugno:     { n: 1, dur: 1500, m: /entusiasta|euforico|determinato|orgoglioso/, f: (p, t) => HP({ x: 300, y: 222 + sw2(t, 12) * 10, z: 35, yaw: -70, pitch: 0, roll: 6, ...FIST }) },
  alto:      { n: 2, dur: 1800, m: /entusiasta|euforico|felice|spaventato/, f: (p, t) => HP({ x: 302, y: 192 + sw2(t, 8) * 6, z: 20, yaw: -15, pitch: 5, roll: 18, sp: .85 }) },
  orecchio:  { n: 1, dur: 1900, f: () => HP({ x: 322, y: 236, z: 10, yaw: -105, pitch: 0, roll: -20, sp: 0, c0: .3, c1: .35, c2: .35, c3: .35 }) },
  cosicosi:  { n: 1, dur: 1500, m: /scettico|perplesso|pensieroso|annoiato/, f: (p, t) => HP({ x: 280, y: 302, z: 55, yaw: 0, pitch: 72, roll: sw2(t, 9) * 24, sp: .1 }) },
  idea:      { n: 1, dur: 1400, f: (p) => HP({ x: 298, y: 218 - Math.sin(Math.min(1, p * 3) * Math.PI) * 8, z: 30, yaw: -25, pitch: 0, roll: -4, ...FIST, c1: 0 }) },
  gratta:    { n: 1, dur: 2100, m: /perplesso|confuso|imbarazzato/, f: (p, t) => HP({ x: 300, y: 168, z: -5, yaw: -150, pitch: 10, roll: -40, sp: .2, c0: .3, c1: .45 + sw2(t, 14) * .3, c2: .45 + Math.sin(t * 14 + 1) * .3, c3: .5 + Math.sin(t * 14 + 2) * .3 }) },
  io:        { n: 1, dur: 1300, m: /orgoglioso|commosso|determinato/, f: () => HP({ x: 236, y: 312, z: 30, yaw: -155, pitch: 10, roll: -48, sp: .1, c0: .2 }) },
  ok:        { n: 1, dur: 1500, m: /felice|compiaciuto|soddisfatto|entusiasta|divertito/, f: (p) => HP({ x: 284, y: 262 - Math.sin(Math.min(1, p * 3) * Math.PI) * 6, z: 45, yaw: -30, pitch: 0, roll: 10, sp: .8, c0: .35, c1: .55, c2: 0, c3: 0, c4: 0 }) },
  vittoria:  { n: 1, dur: 1600, m: /felice|entusiasta|euforico|orgoglioso|divertito/, f: (p) => HP({ x: 286, y: 250 - Math.sin(Math.min(1, p * 3) * Math.PI) * 8, z: 40, yaw: -10, pitch: 0, roll: 8, sp: 1, c0: .9, c1: 0, c2: 0, c3: 1, c4: 1 }) },
  giu:       { n: 1, dur: 1500, m: /deluso|annoiato|scettico|infastidito|triste|sarcastico/, f: (p) => HP({ x: 272, y: 262 + Math.sin(Math.min(1, p * 3) * Math.PI) * 8, z: 45, yaw: -25, pitch: 0, roll: -105, ...FIST, c0: 0 }) },
  mostra:    { n: 2, dur: 2800, f: (p) => HP({ x: 298, y: 252, z: 40, yaw: -10 + Math.sin(p * Math.PI) * 175, pitch: 5, roll: 10, sp: .6 }) }
};
const HAND_ALIAS = { applaudi: 'applauso', applausi: 'applauso', battimani: 'applauso', clap: 'applauso', saluta: 'ciao', saluto: 'ciao', wave: 'ciao',
  thumbsup: 'pollice', pollicione: 'pollice', okay: 'ok', okei: 'ok', pace: 'vittoria', v: 'vittoria', vittoria: 'vittoria', pollicegiu: 'giu', dislike: 'giu', thumbsdown: 'giu', bocciato: 'giu', bacio: 'chef', bacetto: 'chef', perfetto: 'chef', manoaborsa: 'borsa', machevuoi: 'borsa', carciofo: 'borsa',
  pigna: 'borsa', gestoitaliano: 'borsa', indica: 'punta', tu: 'punta', no: 'ditino', dito: 'ditino', spallucce: 'boh', bho: 'boh', nonso: 'boh', enorme: 'grande', larghe: 'grande',
  pochino: 'poco', pensa: 'mento', pensatore: 'mento', vergogna: 'facepalm', manoinfaccia: 'facepalm', copriocchi: 'occhi', paura: 'occhi', sorpresa: 'guance', mammamia: 'preghiera',
  tiprego: 'preghiera', manigiunte: 'preghiera', basta: 'stop', aspetta: 'stop', alt: 'stop', evviva: 'pugno', maniinalto: 'alto', urra: 'alto', ascolta: 'orecchio',
  cosi: 'cosicosi', insomma: 'cosicosi', eureka: 'idea', grattati: 'gratta', testa: 'gratta', me: 'io', mani: 'mostra', manine: 'mostra', guanti: 'mostra' };
const normHand = (x) => { x = (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); const n = x.replace(/\d+$/, ''); return HG[n] ? n : HAND_ALIAS[n] || null; };
// "conta fino a 3" e [mano:conta:3]: un gesto per numero (con la seconda mano oltre il cinque)
function handCount(n, at = 0) {
  n = clamp(Math.round(+n || 3), 1, 10);
  for (let k = 1; k <= n; k++) {
    const d = k === n ? 1700 : 900;   // l'ultimo numero resta un po' di più
    setTimeout(() => { handAdd('conta', d, 1, 1, { n: Math.min(k, 5) }); if (k > 5) handAdd('conta', d, 1, 0, { n: k - 5 }); }, at + (k - 1) * 650);
  }
}
let handLast = 0, handSide = 1;   // 1 = mano a destra dello schermo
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
  if (!k || sleeping || Math.random() > prob * k || performance.now() - handLast < 1500 / k) return false;
  handAdd(kind, dur, 1, side, extra); return true;
}
/* comandi a voce che riguardano le mani (riconosciuti nella frase dell'utente) */
const HAND_RX = [
  ['applauso', "applaudi|applaudire|batti (?:le )?mani|battere le mani|(?:fai |fammi )?(?:un )?applauso|clap"],
  ['ciao', "saluta(?:mi)?(?: con la mano)?\\b|fai ciao|fammi ciao|salutami"],
  ['giu', "pollice (?:in |all')?gi[uù]|pollice verso|dislike|bocciat[oa] con la mano"],
  ['punta', "indicami|puntami(?: il dito)?|indica (?:me|verso di me)|punta(?: il dito)? (?:verso di me|contro di me|su di me)"],
  ['pollice', "pollice (?:in )?su|fai (?:il )?pollice|like"],
  ['ok', "fai (?:il |un )?(?:segno (?:dell')?)?ok(?:ay)?\\b|ok con (?:la mano|le dita)"],
  ['vittoria', "(?:fai |fammi )?(?:la )?v (?:di|della) vittoria|(?:fai |fammi )?il segno (?:della pace|di pace|della vittoria)|fai (?:la )?pace con le dita"],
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
/* gesti delle mani per l'emozione appena mostrata: solo se è forte, e partono insieme all'espressione */
const EMO_HANDS = { sorpreso: ['guance', .5], stupito: ['guance', .6], imbarazzato: ['facepalm', .6], colpevole: ['facepalm', .45], spaventato: ['occhi', .65],
  perplesso: [['gratta', 'borsa'], .5], confuso: ['gratta', .55], entusiasta: [['pugno', 'alto', 'applauso'], .5], euforico: [['alto', 'pugno'], .6],
  sarcastico: [['applauso', 'borsa'], .35], arrabbiato: ['borsa', .5], furioso: ['borsa', .65], infastidito: [['borsa', 'facepalm'], .35], pensieroso: ['mento', .4],
  innamorato: ['guance', .4], orgoglioso: [['io', 'pollice', 'vittoria'], .4], scettico: [['cosicosi', 'mento'], .35], deluso: [['boh', 'facepalm', 'giu'], .35], preoccupato: ['preghiera', .3] };
let handEmoAt = 0;
function emoHands(name, i) {
  const k = gestK(), e = EMO_HANDS[name];
  if (!k || !e || sleeping || i < (k >= 1 ? .5 : .72)) return;
  const now = performance.now();
  if (now - handEmoAt < (k >= 1 ? 3000 : 7000) || now - handLast < 1200) return;
  if (Math.random() > e[1] * (k >= 1 ? 1.2 : .9)) return;
  const kind = Array.isArray(e[0]) ? e[0][Math.random() * e[0].length | 0] : e[0];
  handEmoAt = now;
  // nel picco dell'espressione: niente ritardo, e il gesto vale finché resta quell'emozione
  handAdd(kind, kind === 'applauso' && name === 'sarcastico' ? 2600 : undefined, 1, undefined, { fast: /furioso|arrabbiato/.test(name), slow: name === 'sarcastico', mood: name });
}
/* gesti pianificati dal testo della frase (chiamata da speechPlan, stessi tempi delle parole): solo parole davvero forti */
const SPH = [   // [parola, gesto, probabilità, solo con "all'italiana"]
  [/^(bravo|brava|bravi|bravissim\w|complimenti|applausi|evviva|congratulazioni)$/, 'applauso', .8],
  [/^(squisit\w|delizios\w|buonissim\w|sublime)$/, 'chef', .7],
  [/^(basta|aspetta|aspetti|fermo|ferma|stop|alt)$/, 'stop', .6],
  [/^(eureka)$/, 'idea', .8],
  [/^(enorm\w|gigantesc\w|immens\w|infinit\w)$/, 'grande', .5],
  [/^(piccolissim\w|minuscol\w|pochino|pochettino|briciolo)$/, 'poco', .5, 1],
  [/^(ciao|salve|arrivederci)$/, 'ciao', .45, 1],
  [/^(perfetto|esatto|esattamente|ottimo|benissimo)$/, 'pollice', .35, 1],
  [/^(tu|te|ti)$/, 'punta', .25, 1],
  [/^(no|mai)$/, 'ditino', .35, 1]
];
function handPlan(text, emo, W, words, add, t) {
  const k = gestK(); if (!k) return;
  const rich = k >= 1, low = text.toLowerCase();
  let used = 0, lastAt = -1e9;
  const H = (at, kind, prob, extra) => {
    if (used >= (rich ? 2 : 1) || at - lastAt < 1500 || Math.random() > prob) return false;
    const m = HG[kind].m; if (m && !m.test(emo) && !rich) return false;   // il gesto deve stare bene con l'espressione
    add(at, 'H', HG[kind].dur, 1, undefined, { hk: kind, ...extra }); used++; lastAt = at; return true;
  };
  const mm = /mamma mia|ti prego|per carit[aà]|santo cielo/.exec(low);
  if (mm) H(W.find(x => mm[0].startsWith(x.w))?.t ?? 0, 'preghiera', .75);
  if (/(?:ho|mi [eè] venuta) un'idea/.test(low)) H(0, 'idea', .7);
  // quando si rivolge proprio a te ("tocca a te", "proprio tu"): ti indica, con il dito puntato verso di te
  const pt = /\b(proprio tu|proprio te|tocca a te|dico a te|parlo (?:proprio )?con te|sei tu|anche tu|e tu\?)/.exec(low);
  if (pt) H(W.find(x => pt[1].split(' ').pop().startsWith(x.w))?.t ?? 0, 'punta', .7);
  // elenchi: conta sulle dita solo se ci sono almeno due voci ("primo… secondo…")
  const list = W.filter(x => /^(primo|prima|secondo|seconda|terzo|terza|quarto|quarta)$/.test(x.w));
  if (list.length >= 2) list.slice(0, 4).forEach((x, n) => { if (used < 4) { add(x.t - 100, 'H', 900, 1, undefined, { hk: 'conta', n: n + 1 }); used++; lastAt = x.t; } });
  W.forEach((x, j) => {
    for (const [re, kind, p, onlyRich] of SPH) if (re.test(x.w)) { if (!onlyRich || rich) { if (kind === 'ciao' && j > 2) return; H(x.t - 120, kind, p); } return; }
  });
  // domanda incredula o polemica: la mano a borsa ("ma che dici?")
  if (/\?\s*$/.test(text.trim()) && HG.borsa.m.test(emo)) H(Math.max(0, t - 1400), 'borsa', rich ? .75 : .55, { fast: /furioso|arrabbiato/.test(emo) });
  if (rich && !used && t > 2200 && Math.random() < .3) { const x = W[Math.min(W.length - 1, 1 + (Math.random() * 3 | 0))]; if (x) H(x.t, 'spiega', 1); }
}

/* ---------- disegno in 3D ----------
   Modello in coordinate della mano (x verso il pollice, y lungo le dita, z dal palmo verso chi guarda), ruotato e
   proiettato in prospettiva. Ogni parte (palmo, dita, pollice, polsino) è un gruppo SVG; a ogni fotogramma i gruppi
   vengono messi in ordine di profondità (il più vicino sopra) */
function rotM(yaw, pitch, roll) {
  const D = Math.PI / 180, cy = Math.cos(yaw * D), sy = Math.sin(yaw * D), cx = Math.cos(pitch * D), sx = Math.sin(pitch * D), cz = Math.cos(roll * D), sz = Math.sin(roll * D);
  // vettore locale (x, su, z) → schermo (x destra, y giù, z verso chi guarda): prima imbardata, poi beccheggio, poi rollio
  return (x, y, z) => { y = -y; const X = cy * x + sy * z, Z = -sy * x + cy * z, Y2 = cx * y + sx * Z, Z2 = -sx * y + cx * Z; return [cz * X - sz * Y2, sz * X + cz * Y2, Z2]; };
}
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const mix3 = (a, b, k) => nrm([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
// inviluppo convesso (per il palmo con il suo spessore e il polsino cilindrico)
function hull(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// contorno morbido: curve che passano per i punti medi dei lati
function smoothClosed(P) {
  const m = (a, b) => `${P2((a[0] + b[0]) / 2)} ${P2((a[1] + b[1]) / 2)}`, n = P.length;
  let d = `M${m(P[n - 1], P[0])}`;
  for (let i = 0; i < n; i++) d += ` Q${P2(P[i][0])} ${P2(P[i][1])} ${m(P[i], P[(i + 1) % n])}`;
  return d + 'Z';
}
const P2 = (n) => n.toFixed(1);
const PARTS = ['cuff', 'palm', 'f0', 'f1', 'f2', 'f3', 'f4'];
function handsInit() {
  const g = $('hands'); if (!g) return;
  hand.forEach((h, k) => {
    const grp = document.createElementNS(SVGNS, 'g'); g.appendChild(grp);
    const mk2 = (parent, cls) => { const n = document.createElementNS(SVGNS, 'path'); n.setAttribute('class', cls); parent.appendChild(n); return n; };
    const parts = {};
    for (const name of PARTS) {
      const pg = document.createElementNS(SVGNS, 'g'); grp.appendChild(pg);
      // ogni parte: sagoma grigia con il contorno, sopra la parte illuminata bianca spostata verso la luce
      parts[name] = name === 'palm' || name === 'cuff'
        ? { g: pg, body: mk2(pg, 'glove-body'), hi: mk2(pg, 'glove-hi'), line: mk2(pg, 'glove-l') }
        : (() => { const f = { g: pg, out: [], base: [], hi: [] };   // una falange per tratto: prima tutti i contorni, poi i pieni
            for (const [key, cls] of [['out', 'glove-o glove-f'], ['base', 'glove-b glove-f'], ['hi', 'glove-w glove-f']]) for (let j = 0; j < 3; j++) f[key].push(mk2(pg, cls));
            return f; })();
    }
    h.el = { g: grp, parts };
    const r = k ? H_HIDE : mirrorPose(H_HIDE);
    for (const key of HK) { h.cur[key] = r[key]; h.vel[key] = 0; }
  });
}
// la zona illuminata di una sagoma: la stessa sagoma un po' più piccola e spostata verso la luce (in alto a sinistra)
function litShape(P) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const v of P) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = .84, dx = -(x1 - x0) * .085, dy = -(y1 - y0) * .085;
  return smoothClosed(P.map(v => [cx + (v[0] - cx) * k + dx, cy + (v[1] - cy) * k + dy]));
}
function drawHand(k, p) {
  const h = hand[k], E2 = h.el; if (!E2) return;
  if (p.op < .02) { A(E2.g, 'opacity', 0); return; }
  A(E2.g, 'opacity', n1(clamp(p.op, 0, 1)));
  const th = k ? -1 : 1;   // da che parte sta il pollice (verso il centro del volto)
  const R = rotM(p.yaw, p.pitch, p.roll), sc = p.s * HS;   // la posa della sinistra è già specchiata (mirrorPose)
  // punto locale → [x schermo, y schermo, profondità, scala prospettica]
  const W = (x, y, z) => {
    const v = R(x, y, z), X = p.x + v[0] * sc, Y = p.y + v[1] * sc, Z = p.z + v[2] * sc, q = H_CAM.f / (H_CAM.f - Z);
    return [H_CAM.x + (X - H_CAM.x) * q, H_CAM.y + (Y - H_CAM.y) * q, Z, q];
  };
  const facing = R(0, 0, 1)[2] > 0;   // il palmo è rivolto verso chi guarda?
  const items = [];
  // palmo: due ellissi (davanti e dietro, con spessore) e il loro inviluppo
  const pp = [];
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, x = 21 * Math.cos(a), y = 20 + 20 * Math.sin(a) * (Math.sin(a) > 0 ? 1 : .9); pp.push(W(x, y, 6), W(x, y, -6)); }
  const pc = W(0, 20, 0), ph = hull(pp);
  // una piccola piega alla base del pollice, solo sul palmo (come nei guanti dei cartoni)
  // sul dorso, invece, le tre cuciture dei guanti dei cartoni: così chi guarda distingue subito il dorso dal palmo
  // (senza, una mano girata verso il robot sembra un palmo premuto contro il vetro: le mani di chi guarda, non le sue)
  const qd = (a, b, c) => `M${P2(a[0])} ${P2(a[1])} Q${P2(b[0])} ${P2(b[1])} ${P2(c[0])} ${P2(c[1])}`;
  const crease = facing ? qd(W(th * 6, 6, 6.3), W(th * 4, 14, 6.3), W(th * 9, 21, 6.3))
    : [-8, 0, 8].map(x => qd(W(x * .8, 17, -6.4), W(x * .95, 25, -6.6), W(x, 33, -6.2))).join(' ');
  items.push({ name: 'palm', z: pc[2], d: smoothClosed(ph), hi: litShape(ph), line: crease });
  // polsino: un rotolo morbido attorno al polso, più largo del polso
  const cp = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    for (const [y, r] of [[5, .86], [3, 1], [-4, 1], [-6.5, .88]]) cp.push(W(24 * r * ca, y, 17 * r * sa)); }   // bordo arrotondato
  const ch = hull(cp);
  items.push({ name: 'cuff', z: W(0, -3, 0)[2] - 6, d: smoothClosed(ch), hi: litShape(ch), line: '' });
  // dita: indice, medio, anulare, mignolo; tre falangi che si piegano verso il palmo (piega 1 = pugno)
  const sp = p.sp, D = Math.PI / 180;
  const FD = [[th * 14, 37, th * 14, [10.5, 8, 6.5], p.c1, 'f1', 12.5], [th * 4.7, 39, th * 4, [11.5, 8.5, 7], p.c2, 'f2', 12.5],
    [-th * 4.7, 38, -th * 4, [10.5, 8, 6.5], p.c3, 'f3', 12.5], [-th * 14, 34, -th * 14, [8.5, 6.5, 5], p.c4 ?? p.c3, 'f4', 11.5]];
  for (const [bx, by, ang, L, cRaw, name, w] of FD) {
    const c = clamp(cRaw, 0, 1), a = ang * sp * D, d0 = [Math.sin(a), Math.cos(a), 0];
    let pt = [bx - d0[0] * 5, by - 5, 0];
    const pts = [W(...pt)], cum = [78, 168, 236];
    L.forEach((l, j) => { const t2 = cum[j] * c * D, dir = [d0[0] * Math.cos(t2), d0[1] * Math.cos(t2), Math.sin(t2)]; pt = [pt[0] + dir[0] * l, pt[1] + dir[1] * l, pt[2] + dir[2] * l]; pts.push(W(...pt)); });
    const zm = pts.reduce((s, q) => s + q[2], 0) / pts.length;
    items.push({ name, z: zm - pc[2] > 3 ? zm : Math.min(zm, pc[2]) - 1, pts, w });
  }
  // pollice: grosso, di lato al palmo; nella mano a borsa sale verso le altre punte, piegato attraversa il palmo
  const tu = Math.max(0, -sp), dOpen = nrm([th * .85, .55 + .1 * Math.max(0, sp), .28]), dUp = nrm([th * .12, 1, .55]), dIn = nrm([-th * .75, .35, .6]);
  const td = mix3(dOpen, dUp, tu), c0 = clamp(p.c0, 0, 1);
  let tp = [th * 17, 13, 3];
  const tpts = [W(...tp)];
  [[10.5, .55], [9, 1.15]].forEach(([l, kk]) => { const dir = mix3(td, dIn, Math.min(1, c0 * kk)); tp = [tp[0] + dir[0] * l, tp[1] + dir[1] * l, tp[2] + dir[2] * l]; tpts.push(W(...tp)); });
  const tz = tpts.reduce((s, q) => s + q[2], 0) / tpts.length;
  items.push({ name: 'f0', z: Math.max(tz, pc[2] + .5), pts: tpts, w: 14.5 });
  // dal più lontano al più vicino
  items.sort((a, b) => a.z - b.z);
  const order = items.map(i => i.name).join();
  if (order !== h.order) { h.order = order; for (const it of items) E2.g.appendChild(E2.parts[it.name].g); }
  const o = 2.3 * sc;
  for (const it of items) {
    const P = E2.parts[it.name];
    if (it.d) {
      A(P.body, 'd', it.d); A(P.body, 'stroke-width', P2(o * (it.name === 'cuff' ? .95 : 1)));
      A(P.hi, 'd', it.hi);
      A(P.line, 'd', it.line); if (it.line) A(P.line, 'stroke-width', P2(1.7 * sc * pc[3]));
      continue;
    }
    // dito come un tubo dalla punta tonda, una falange alla volta (ognuna con la sua prospettiva: verso di te si ingrossa):
    // contorno nero, ombra grigia, parte illuminata bianca spostata verso la luce
    for (let j = 0; j < 3; j++) {
      const a = it.pts[j], b = it.pts[j + 1];
      if (!b) { A(P.out[j], 'd', ''); A(P.base[j], 'd', ''); A(P.hi[j], 'd', ''); continue; }
      const w = it.w * sc * (j ? (a[3] + b[3]) / 2 : b[3]) * (1 - j * .03), seg = (dx, dy) => `M${P2(a[0] + dx)} ${P2(a[1] + dy)} L${P2(b[0] + dx)} ${P2(b[1] + dy)}`;
      A(P.out[j], 'd', seg(0, 0)); A(P.out[j], 'stroke-width', P2(w + 2 * o));
      A(P.base[j], 'd', seg(0, 0)); A(P.base[j], 'stroke-width', P2(w));
      A(P.hi[j], 'd', seg(-w * .12, -w * .1)); A(P.hi[j], 'stroke-width', P2(w * .74));
    }
  }
}
// un punto della mano k (0 sinistra, 1 destra), in coordinate locali della mano, sullo schermo: serve agli oggetti tenuti in mano
// (x verso il pollice, y lungo le dita, z dal palmo verso chi guarda). Restituisce [x, y, scala prospettica] o null se la mano è nascosta
function handPoint(k, lx = 0, ly = 20, lz = 0) {
  const p = hand[k]?.cur; if (!p || !(p.op > .3)) return null;
  const R = rotM(p.yaw, p.pitch, p.roll), sc = p.s * HS, th = k ? -1 : 1, v = R(lx * th, ly, lz);
  const X = p.x + v[0] * sc, Y = p.y + v[1] * sc, Z = p.z + v[2] * sc, q = H_CAM.f / (H_CAM.f - Z);
  return [H_CAM.x + (X - H_CAM.x) * q, H_CAM.y + (Y - H_CAM.y) * q, q];
}
// rigidità delle molle per ogni grandezza: il polso guida, la rotazione segue, le dita si chiudono a cascata (pollice e indice prima, mignolo per ultimo)
const H_SPRING = { x: .2, y: .2, z: .17, yaw: .13, pitch: .13, roll: .14, s: .22, sp: .16, c0: .2, c1: .22, c2: .18, c3: .15, c4: .12, op: .25 };
function handsTick(now, t, dt, s60) {
  if (!hand[0].el) return;
  const tgt = [0, 1].map(k => (k ? { ...H_HIDE } : mirrorPose(H_HIDE)));
  // gesti in corso: inviluppo di entrata e uscita; senza gesti le mani tornano giù, fuori vista
  for (let i = hgs.length - 1; i >= 0; i--) {
    const g = hgs[i];
    if (g.mood && mood !== g.mood && g.end > now + 300) g.end = now + 300;   // l'espressione è cambiata: il gesto finisce con lei
    if (sleeping && g.end > now + 300) g.end = now + 300;
    if (now >= g.end) { hgs.splice(i, 1); continue; }
    if (now < g.t0) continue;
    const G = HG[g.kind], p = (now - g.t0) / g.dur, env = Math.min(1, (now - g.t0) / 200, (g.end - now) / 280) * g.amp;
    const pose = { ...G.f(Math.min(1, p), t, g) };
    // arrivo con un piccolo rimbalzo di grandezza, e una mano viva che non sta mai perfettamente ferma
    const age = (now - g.t0) / 1000, pop = age < .45 ? Math.sin(age / .45 * Math.PI) * .07 : 0;
    pose.s *= 1 + pop; pose.x += Math.sin(t * 1.7 + g.t0) * 1.6; pose.y += Math.sin(t * 1.25 + g.t0 * .7) * 2.2; pose.roll += Math.sin(t * 1.1 + g.t0) * 2.5;
    for (const k of [0, 1]) {
      if (g.side !== 2 && g.side !== k) continue;
      const ps = k ? pose : mirrorPose(pose);
      for (const key of HK) tgt[k][key] = lerp(tgt[k][key], ps[key], env);
    }
    // applauso: a ogni contatto, schiocco e scintille
    if (g.kind === 'applauso' && g.open != null && g.open < .12 && now - hfx.clapAt > 140 && env > .6) { hfx.clapAt = now; clapFx(pose.y - 40); }
    if (g.kind === 'chef' && p > .45 && !hfx.chef) { hfx.chef = true; mk('path', { d: heartPath(312, 200, 9), fill: '#ff5fa2' }, 'fx-float'); smack(); }
    if (g.kind === 'idea' && p > .2 && !hfx.idea) { hfx.idea = true; for (let i2 = 0; i2 < 3; i2++) setTimeout(() => mk('path', { d: starPath(300 + rnd(-22, 22), 140 + rnd(-16, 10), rnd(6, 11)), fill: '#fff4a8' }, 'fx-pulse'), i2 * 90); }
  }
  // nel liquido le mani restano indietro rispetto al volto quando muovi il telefono (vedi motionStep)
  if (typeof mot !== 'undefined') { const lx = clamp((mot.hx - mot.bx) * .7, -22, 22), ly = clamp((mot.hy - mot.by) * .7, -22, 22);
    for (const k of [0, 1]) { tgt[k].x += lx; tgt[k].y += ly; tgt[k].roll += lx * (k ? .4 : -.4); } }
  // molle: rapide come le mani vere, con un piccolo rimbalzo; gli angoli un po' più morbidi
  const steps = Math.max(1, Math.ceil(s60 / 1.25)), hh = s60 / steps, damp = Math.pow(.66, hh);
  for (const k of [0, 1]) {
    const h = hand[k];
    for (let st = 0; st < steps; st++) for (const key of HK) { const sk = H_SPRING[key]; h.vel[key] = h.vel[key] * damp + (tgt[k][key] - h.cur[key]) * sk * hh; h.cur[key] += h.vel[key] * hh; }
    drawHand(k, h.cur);
  }
  if (typeof pastimeFrame === 'function') pastimeFrame(now, t);   // gli oggetti dei passatempi seguono le mani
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
