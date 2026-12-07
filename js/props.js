/* Kairos — Oggetti che gli cadono e passatempi mentre aspetta.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- oggetti che cadono ----------
   Se scuoti il telefono, lo capovolgi o lo lasci cadere, a Kairos cade qualcosa dalle "tasche": chiave inglese,
   bulloni, ingranaggi, cacciavite, batteria… Gli oggetti cadono davvero verso il basso (seguono la gravità del
   telefono: capovolto, cadono verso l'alto dello schermo), rimbalzano sui bordi e restano lì.
   Toccane uno e Kairos se lo riprende ("la mia chiave inglese! grazie"); dopo un po' li raccoglie da solo. */
const DROP_ITEMS = [
  ['🔧', 'la mia chiave inglese'], ['🔩', 'un bullone'], ['⚙️', 'un ingranaggio'], ['🪛', 'il mio cacciavite'],
  ['🔋', 'la batteria di scorta'], ['💡', 'la lampadina delle idee'], ['🧲', 'la mia calamita'], ['🔑', 'la chiave di casa'],
  ['📎', 'una graffetta'], ['🛢️', 'l\'olio per i bulloni'], ['🪫', 'una pila scarica'], ['🍪', 'il biscotto al silicio']
];
const DROP_MAX = 9;
const drops = { list: [], raf: 0, last: 0, lastDrop: 0, layer: null };
function dropLayer() {
  if (drops.layer) return drops.layer;
  const d = document.createElement('div'); d.id = 'drops'; d.className = 'drops'; document.body.appendChild(d);
  return drops.layer = d;
}
// direzione del "basso" in coordinate dello schermo (y verso il basso), dalla gravità misurata dal telefono
function dropGravity() {
  const G = 2600;   // pixel/s² a 1 g
  if (typeof mot !== 'undefined' && mot.has) {
    const gx = -mot.g[0], gy = mot.g[1], m = Math.hypot(gx, gy);
    if (m > 2.5) return [gx / 9.8 * G, gy / 9.8 * G];
    return [gx / 9.8 * G, gy / 9.8 * G + 300];   // telefono quasi piatto: scivolano piano verso il basso
  }
  return [0, G];
}
// fa cadere n oggetti; why: shake, upside, fall (o test)
function dropItems(why = 'shake', n) {
  const now = Date.now();
  if (now - drops.lastDrop < 3500 || drops.list.length >= DROP_MAX || document.hidden) return;
  drops.lastDrop = now;
  n = Math.min(n ?? (why === 'upside' ? 2 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2)), DROP_MAX - drops.list.length);
  const r = el.wrap.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * .78;
  const pool = DROP_ITEMS.filter(it => !drops.list.some(d => d.it === it));
  const names = [];
  for (let k = 0; k < n && pool.length; k++) {
    const it = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const node = document.createElement('button');
    node.type = 'button'; node.className = 'drop'; node.textContent = it[0]; node.setAttribute('aria-label', 'Ridai a Kairos ' + it[1]);
    dropLayer().appendChild(node);
    const [gx, gy] = dropGravity(), gm = Math.hypot(gx, gy) || 1;
    // escono "dalla tasca" verso il basso, con una spinta di lato
    const d = { it, node, x: cx + (Math.random() - .5) * r.width * .4, y: cy, vx: (Math.random() - .5) * 700 + gx / gm * 150, vy: gy / gm * 150 - 250 * Math.random(),
      a: Math.random() * 360, va: (Math.random() - .5) * 900, rest: 0, born: now, gone: false };
    node.addEventListener('click', (e) => { e.stopPropagation(); dropGiveBack(d); });
    drops.list.push(d); names.push(it[1]);
  }
  dbg('oggetti', 'mi è caduto qualcosa', { perché: why, oggetti: names });
  haptic([15, 30, 15]);
  handAdd('grande', 900, 1, 2);   // prova ad acchiapparli al volo
  if (!drops.raf) { drops.last = performance.now(); drops.raf = requestAnimationFrame(dropStep); }
  // commenta quando ha finito di lamentarsi dello scossone
  setTimeout(() => {
    const left = names.filter(nm => drops.list.some(d => d.it[1] === nm && !d.gone));
    if (!left.length || dlg.on || dlg.calling || dlg.pairing) return;
    const what = left.length === 1 ? left[0] : left.slice(0, -1).join(', ') + ' e ' + left[left.length - 1];
    const one = left.length === 1;
    react('imbarazzato', pick([`Ops! Mi è caduto qualcosa: ${what}!`, `Oh no, ${what}! ${one ? 'Me lo ridai? Toccalo' : 'Me li ridai? Toccali'}.`,
      `Ecco, mi è scivolato dalle tasche: ${what}. ${one ? 'Toccalo' : 'Toccali'} e me ${one ? 'lo' : 'li'} riprendo.`]), 3500);
  }, 2600);
}
function dropStep(now) {
  const dt = Math.min(.04, (now - drops.last) / 1000); drops.last = now;
  const W = innerWidth, H = innerHeight, [gx, gy] = dropGravity(), S2 = 26, t = Date.now();
  for (const d of drops.list) {
    if (d.gone) continue;
    d.vx += gx * dt; d.vy += gy * dt;
    d.vx *= Math.exp(-dt * .4); d.vy *= Math.exp(-dt * .4);
    d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
    let hit = false;
    if (d.x < S2) { d.x = S2; d.vx = Math.abs(d.vx) * .45; hit = true; }
    if (d.x > W - S2) { d.x = W - S2; d.vx = -Math.abs(d.vx) * .45; hit = true; }
    if (d.y < S2) { d.y = S2; d.vy = Math.abs(d.vy) * .45; hit = true; }
    if (d.y > H - S2) { d.y = H - S2; d.vy = -Math.abs(d.vy) * .45; hit = true; }
    if (hit) { d.va *= .6; d.vx *= .9; d.vy *= .9; }   // attrito sul bordo
    d.rest = Math.hypot(d.vx, d.vy) < 40 ? d.rest + dt : 0;
    if (d.rest > .3) d.va *= Math.exp(-dt * 6);
    d.node.style.transform = `translate(${d.x - S2}px, ${d.y - S2}px) rotate(${d.a}deg)`;
    if (t - d.born > 25000) dropGiveBack(d, true);   // dopo un po' li raccoglie da solo
  }
  drops.list = drops.list.filter(d => !d.gone);
  drops.raf = drops.list.length ? requestAnimationFrame(dropStep) : 0;
}
// l'oggetto torna a Kairos (toccato dall'utente o raccolto da solo)
function dropGiveBack(d, self = false) {
  if (d.gone) return;
  d.gone = true;
  const r = el.wrap.getBoundingClientRect(), tx = r.left + r.width / 2 - 26, ty = r.top + r.height * .75 - 26;
  d.node.style.transition = 'transform .6s cubic-bezier(.5,-0.4,.6,1), opacity .6s';
  d.node.style.transform = `translate(${tx}px, ${ty}px) rotate(${d.a + 360}deg) scale(.2)`;
  d.node.style.opacity = '0';
  setTimeout(() => d.node.remove(), 700);
  if (self) return;
  activity();
  haptic(20);
  handAdd('pt_prende', 1200, 1, d.x < innerWidth / 2 ? 0 : 1);   // allunga la mano e se lo riprende
  if (dlg.on) return;
  react('sollevato', pick([`${cap(d.it[1])}! Grazie!`, `Oh, ${d.it[1]}! Lo cercavo dappertutto.`, `Grazie! Senza ${d.it[1]} non sono lo stesso robot.`]), 2500);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- passatempi mentre aspetta ----------
   Se resta a lungo senza che nessuno gli chieda niente (circa 40 secondi, anche a mani libere mentre ascolta),
   si trova qualcosa da fare, CON LE MANI: tiene un libro aperto e gira le pagine, gira le facce del cubo di Rubik,
   fa il giocoliere con i bulloni passandoli da una mano all'altra, gioca con lo yo-yo, si tiene le cuffie sulle
   orecchie, disegna su un blocco con la matita, sorseggia un tè portando la tazza alla bocca, gioca con il controller.
   Gli oggetti sono disegnati nel gruppo del corpo (#ptProps, davanti ai palmi) e a ogni fotogramma seguono i palmi
   (handPoint in hands.js): se le mani si muovono, l'oggetto si muove con loro.
   Ogni tanto cambia passatempo e lo commenta nel fumetto (senza parlare, per non disturbare). Appena lo tocchi o gli
   parli molla tutto e ti guarda. Dopo parecchi minuti si appisola. S.pastimes = false li spegne. */
const SVGP = (tag, attrs = {}, parent) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent?.appendChild(n); return n; };
const RUBIK_COLS = ['#ffffff', '#ffd400', '#ff3b30', '#ff8a00', '#2f7bff', '#2ecc71'];
const HOLD = { c0: .25, c1: .45, c2: .45, c3: .5 };   // dita piegate attorno a un oggetto
/* pose delle mani dei passatempi (la mano destra; la sinistra è specchiata). g.ph: fase della mano (0 destra, 1 sinistra) */
Object.assign(HG, {
  pt_libro:  { n: 2, dur: 1e9, f: (p, t) => HP({ x: 266, y: 342, z: 40, yaw: -62, pitch: 28, roll: -14 + Math.sin(t * .9) * 3, sp: .25, ...HOLD }) },
  pt_cubo:   { n: 1, dur: 1e9, f: (p, t, g) => HP({ x: 252, y: 338, z: 60, yaw: -78 + (g.ph ? 0 : Math.sin(t * 5) * 22), pitch: 22, roll: -12 + (g.ph ? Math.sin(t * 2) * 6 : 0), sp: .2, c0: .35, c1: .6, c2: .6, c3: .65 }) },
  pt_giochi: { n: 1, dur: 1e9, f: (p, t, g) => { const k = Math.sin(t * 6.3 + g.ph * Math.PI); return HP({ x: 262, y: 340 - Math.max(0, k) * 16, z: 50, yaw: -20, pitch: 74, roll: 0, sp: .4, c0: .15, c1: .25, c2: .25, c3: .3 }); } },
  pt_yoyo:   { n: 1, dur: 1e9, f: (p, t) => HP({ x: 268, y: 300 + Math.sin(t * 5.2) * 7, z: 40, yaw: -10, pitch: -60, roll: 4, sp: .1, ...FIST, c1: .8 }) },
  pt_cuffie: { n: 2, dur: 1e9, f: (p, t) => HP({ x: 318, y: 246 + Math.sin(t * 4.4) * 3, z: 10, yaw: -105, pitch: 0, roll: -16, sp: 0, c0: .3, c1: .35, c2: .35, c3: .35 }) },
  pt_blocco: { n: 1, dur: 1e9, f: (p, t) => HP({ x: 252, y: 350, z: 40, yaw: -55, pitch: 35, roll: -20, sp: .2, ...HOLD }) },
  pt_matita: { n: 1, dur: 1e9, f: (p, t) => HP({ x: 236 + Math.sin(t * 7) * 9 + Math.sin(t * 2.3) * 7, y: 330 + Math.cos(t * 9) * 5, z: 70, yaw: -30, pitch: 20, roll: 30, sp: 0, ...FIST, c0: .5, c1: .7 }) },
  pt_tazza:  { n: 1, dur: 1e9, f: (p, t, g) => { const s2 = pastime.sip; return HP({ x: lerp(268, 236, s2), y: lerp(346, 300, s2), z: lerp(40, 75, s2), yaw: -75, pitch: 10, roll: lerp(-8, -38, s2), sp: .1, ...HOLD, c1: .6, c2: .6, c3: .6 }); } },
  pt_pad:    { n: 2, dur: 1e9, f: (p, t, g) => HP({ x: 262, y: 340, z: 50, yaw: -48, pitch: 38, roll: -8, sp: .2, c0: .1 + Math.max(0, Math.sin(t * 11 + (g.ph || 0))) * .5, c1: .55, c2: .6, c3: .65 }) },
  pt_prende: { n: 1, dur: 1200, f: (p) => p < .5 ? HP({ x: 302, y: 372, z: 90, yaw: -20, pitch: 45, roll: 10, sp: .7 }) : HP({ x: 284, y: 330, z: 50, yaw: -40, pitch: 20, roll: 0, ...FIST }) }
});
// per ogni passatempo: espressione, sguardo, gesti delle mani, come costruire l'oggetto e come muoverlo a ogni fotogramma
const PASTIMES = {
  leggere: { emo: 'concentrato', gaze: [0, .6], hands: [['pt_libro', 2]],
    lines: ['Intanto leggo un po\'…', 'Mmh, che bel capitolo.', 'Ancora una pagina e poi basta. Forse.', 'Questo libro parla di un robot. Spoiler: è bellissimo.'],
    build(g) {
      SVGP('path', { d: 'M-40 -24 L0 -20 L40 -24 L40 24 L0 28 L-40 24 Z', fill: '#7a3cff', stroke: '#1a0b3a', 'stroke-width': 2 }, g);
      SVGP('path', { d: 'M-37 -21 Q-18 -24 0 -18 L0 25 Q-18 20 -37 23 Z', fill: '#fffaf0', stroke: '#bbb', 'stroke-width': 1 }, g);
      SVGP('path', { d: 'M37 -21 Q18 -24 0 -18 L0 25 Q18 20 37 23 Z', fill: '#fffaf0', stroke: '#bbb', 'stroke-width': 1 }, g);
      for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) SVGP('line', { x1: sx * 6, y1: -12 + i * 6, x2: sx * 31, y2: -13 + i * 6, stroke: '#9aa', 'stroke-width': 1.4 }, g);
      return { flip: SVGP('path', { d: 'M0 -18 Q18 -24 37 -21 L37 23 Q18 20 0 25 Z', fill: '#f3ecdc', stroke: '#aaa', 'stroke-width': 1, opacity: 0 }, g) };
    },
    frame(o, t) {
      const a = handPoint(0, 0, 22, 6), b = handPoint(1, 0, 22, 6); if (!a || !b) return null;
      const ph = (t % 4) / 4;   // ogni 4 s gira una pagina
      if (ph > .8) { const k = (ph - .8) / .2; o.flip.setAttribute('opacity', 1); o.flip.setAttribute('transform', `scale(${Math.cos(k * Math.PI).toFixed(3)} 1)`); } else o.flip.setAttribute('opacity', 0);
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 22, (a[2] + b[2]) / 2 * 1.45, Math.atan2(b[1] - a[1], b[0] - a[0]) * 57.3];
    } },
  rubik: { emo: 'concentrato', gaze: [0, .55], hands: [['pt_cubo', 1, { ph: 0 }], ['pt_cubo', 0, { ph: 1 }]],
    lines: ['Proviamo questo cubo di Rubik…', 'Bianco sopra, rosso davanti… no, aspetta.', 'Ci sono quasi!', 'Chi l\'ha inventato questo cubo? Un genio cattivo.'],
    build(g) {
      const cells = [], S3 = 13;
      SVGP('path', { d: 'M-21 -14 L-7 -24 L35 -24 L21 -14 Z', fill: '#111' }, g);
      SVGP('path', { d: 'M21 -14 L35 -24 L35 18 L21 28 Z', fill: '#111' }, g);
      SVGP('rect', { x: -21, y: -14, width: 42, height: 42, rx: 3, fill: '#111' }, g);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        cells.push(SVGP('rect', { x: -19 + c * S3, y: -12 + r * S3, width: S3 - 2, height: S3 - 2, rx: 2 }, g));   // davanti
        cells.push(SVGP('path', { d: `M${-19 + c * S3 + (2 - r) * 4.7} ${-15 - (2 - r) * 3.2} l${S3 - 2} 0 l4 -2.6 l${-(S3 - 2)} 0 Z` }, g));   // sopra
        cells.push(SVGP('path', { d: `M${23 + c * 4.7} ${-12 + r * S3 - c * 3.3} l3.6 -2.5 l0 ${S3 - 3} l-3.6 2.5 Z` }, g));   // lato
      }
      cells.forEach(cl => cl.setAttribute('fill', pick(RUBIK_COLS)));
      return { cells, next: 0 };
    },
    frame(o, t, now) {
      const a = handPoint(0, 0, 24, 8), b = handPoint(1, 0, 24, 8); if (!a || !b) return null;
      if (now > o.next && pastime.solveAt > 0) {   // una mossa: una fila cambia colore
        o.next = now + 380; const r = Math.random() * 3 | 0;
        o.cells.forEach((cl, i) => { if (((i / 3) | 0) % 3 === r || Math.random() < .08) cl.setAttribute('fill', pick(RUBIK_COLS)); });
      }
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 18, (a[2] + b[2]) / 2 * 1.45, Math.sin(t * 5) * 6];
    } },
  giocoliere: { emo: 'divertito', gaze: [0, -.1], hands: [['pt_giochi', 1, { ph: 0 }], ['pt_giochi', 0, { ph: 1 }]],
    lines: ['Guarda, so fare il giocoliere con i bulloni!', 'Tre bulloni… e se ne aggiungo un quarto?', 'Non cadono, non cadono…'],
    build(g) { return { balls: ['🔩', '⚙️', '🔧'].map(e => { const n = SVGP('text', { 'font-size': 34, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g); n.textContent = e; return n; }) }; },
    frame(o, t) {
      const a = handPoint(0, 0, 16, 14), b = handPoint(1, 0, 16, 14); if (!a || !b) return null;
      // tre bulloni in volo da una mano all'altra (cascata): parabola sopra la testa delle mani
      o.balls.forEach((n, i) => {
        const ph = ((t * 6.3 / (2 * Math.PI)) + i / 3) % 1, fromA = Math.floor((t * 6.3 / Math.PI) + i * 2 / 3) % 2 === 0;
        const s0 = fromA ? a : b, s1 = fromA ? b : a, k = (ph * 2) % 1;
        const x = lerp(s0[0], s1[0], k), y = lerp(s0[1], s1[1], k) - Math.sin(k * Math.PI) * 95;
        n.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(t * 400 + i * 120) % 360 | 0})`);
      });
      return [0, 0, 1, 0];
    } },
  yoyo: { emo: 'felice', gaze: [.3, .7], hands: [['pt_yoyo', 1]],
    lines: ['Su e giù, su e giù…', 'Lo yo-yo è la mia meditazione.'],
    build(g) { return { str: SVGP('line', { stroke: '#eee', 'stroke-width': 1.5 }, g), yo: (() => { const y = SVGP('g', {}, g); SVGP('circle', { r: 13, fill: '#ff2d55', stroke: '#600', 'stroke-width': 2 }, y); SVGP('circle', { r: 4, fill: '#fff' }, y); SVGP('line', { x1: -9, y1: 0, x2: 9, y2: 0, stroke: '#600', 'stroke-width': 2 }, y); return y; })() }; },
    frame(o, t) {
      const h = handPoint(1, 0, 30, 0); if (!h) return null;
      const d = 18 + (0.5 - 0.5 * Math.cos(t * 5.2)) * 70;
      o.str.setAttribute('x1', h[0].toFixed(1)); o.str.setAttribute('y1', h[1].toFixed(1)); o.str.setAttribute('x2', h[0].toFixed(1)); o.str.setAttribute('y2', (h[1] + d).toFixed(1));
      o.yo.setAttribute('transform', `translate(${h[0].toFixed(1)} ${(h[1] + d).toFixed(1)}) rotate(${(t * 900) % 360 | 0})`);
      return [0, 0, 1, 0];
    } },
  musica: { emo: 'sognante', gaze: [-.2, -.2], hands: [['pt_cuffie', 2]], fx: 'note',
    lines: ['Un po\' di musica mentre aspetto.', 'Questa canzone è bellissima.', 'Tum tum tss…'],
    build(g) {
      SVGP('path', { d: 'M96 226 C96 110 304 110 304 226', fill: 'none', stroke: '#2a2a3a', 'stroke-width': 11, 'stroke-linecap': 'round' }, g);
      SVGP('path', { d: 'M96 226 C96 110 304 110 304 226', fill: 'none', stroke: '#ff2d8a', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
      for (const x of [88, 312]) { SVGP('ellipse', { cx: x, cy: 238, rx: 15, ry: 24, fill: '#2a2a3a', stroke: '#ff2d8a', 'stroke-width': 3 }, g); }
      return {};
    },
    frame(o, t) { return [0, Math.sin(t * 4.4) * 2, 1, 0, true]; } },
  disegno: { emo: 'concentrato', gaze: [-.1, .65], hands: [['pt_blocco', 0], ['pt_matita', 1]],
    lines: ['Faccio uno schizzo. È un gatto. Credo.', 'Ti sto facendo un ritratto, stai fermo!'],
    build(g) {
      const pad = SVGP('g', {}, g);
      SVGP('rect', { x: -28, y: -34, width: 56, height: 68, rx: 4, fill: '#fffef6', stroke: '#888', 'stroke-width': 1.5 }, pad);
      SVGP('rect', { x: -28, y: -34, width: 56, height: 8, rx: 3, fill: '#ff8a00' }, pad);
      const ink = SVGP('path', { fill: 'none', stroke: '#334', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, pad);
      const pen = SVGP('g', {}, g);
      SVGP('path', { d: 'M0 0 L4 -6 L28 -40 L22 -44 L-2 -10 Z', fill: '#ffd400', stroke: '#7a5a00', 'stroke-width': 1.5 }, pen);
      SVGP('path', { d: 'M0 0 L4 -6 L-2 -10 Z', fill: '#333' }, pen);
      return { pad, ink, pen, pts: [] };
    },
    frame(o, t) {
      const a = handPoint(0, 0, 26, 8), b = handPoint(1, 6, 14, 14); if (!a || !b) return null;
      const px = a[0] + 18, py = a[1] - 30;
      o.pad.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(-6) scale(1.3)`);
      o.pen.setAttribute('transform', `translate(${(b[0] - 22).toFixed(1)} ${(b[1] + 4).toFixed(1)}) scale(1.3)`);
      b[0] -= 22; b[1] += 4;   // la punta
      // la punta della matita lascia un segno sul foglio (se ci sta sopra)
      const lx = b[0] - px, ly = b[1] - py;
      if (Math.abs(lx) < 32 && Math.abs(ly) < 38) { o.pts.push(`${(lx / 1.3).toFixed(1)} ${(ly / 1.3).toFixed(1)}`); if (o.pts.length > 160) o.pts.splice(0, 40); o.ink.setAttribute('d', 'M' + o.pts.join(' L')); }
      return [0, 0, 1, 0];
    } },
  te: { emo: 'sereno', gaze: [0, .4], hands: [['pt_tazza', 1]], fx: 'puff',
    lines: ['Una tazza di tè all\'olio di bulloni. Squisito.', 'Ah, che pace.'],
    build(g) {
      SVGP('path', { d: 'M-15 -18 L15 -18 L12 14 Q0 20 -12 14 Z', fill: '#e8f7ff', stroke: '#2f7bff', 'stroke-width': 2.5 }, g);
      SVGP('path', { d: 'M15 -10 Q27 -8 24 2 Q21 10 13 8', fill: 'none', stroke: '#2f7bff', 'stroke-width': 3 }, g);
      SVGP('ellipse', { cx: 0, cy: -18, rx: 15, ry: 4, fill: '#a5d36b' }, g);
      return {};
    },
    frame(o, t) {
      // ogni 5 s porta la tazza alla bocca
      const ph = (t % 5) / 5; pastime.sip = ph > .6 ? Math.sin((ph - .6) / .4 * Math.PI) : 0;
      const h = handPoint(1, 2, 24, 14); if (!h) return null;
      return [h[0] - 6, h[1] - 10, h[2] * 1.4, -pastime.sip * 28];
    } },
  videogioco: { emo: 'determinato', gaze: [0, .6], hands: [['pt_pad', 1, { ph: 0 }], ['pt_pad', 0, { ph: 2 }]],
    lines: ['Ancora un livello!', 'Questo boss è difficilissimo!', 'Record personale!'],
    build(g) {
      SVGP('path', { d: 'M-38 -12 Q-30 -20 -14 -16 L14 -16 Q30 -20 38 -12 Q48 14 36 20 Q26 24 18 10 L-18 10 Q-26 24 -36 20 Q-48 14 -38 -12 Z', fill: '#3a3a4a', stroke: '#111', 'stroke-width': 2 }, g);
      SVGP('path', { d: 'M-26 -6 h6 v-6 h4 v6 h6 v4 h-6 v6 h-4 v-6 h-6 Z', fill: '#ddd' }, g);
      for (const [x, y, c] of [[22, -8, '#ff3b30'], [29, -2, '#2ecc71'], [15, -2, '#2f7bff'], [22, 4, '#ffd400']]) SVGP('circle', { cx: x, cy: y, r: 3.3, fill: c }, g);
      return {};
    },
    frame(o, t) {
      const a = handPoint(0, 0, 18, 8), b = handPoint(1, 0, 18, 8); if (!a || !b) return null;
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 14, (a[2] + b[2]) / 2 * 1.35, Math.sin(t * 3) * 4 + Math.atan2(b[1] - a[1], b[0] - a[0]) * 57.3];
    } }
};
const pastime = { on: '', g: null, o: null, t0: 0, idleSince: Date.now(), next: 0, said: 0, solveAt: 0, sip: 0 };
const pastimeOk = () => S.pastimes !== false && !sleeping && !busy && !talking && !reacting && !(listening && heard.trim()) && !act.kind
  && !offMode && !sleepCmd && !document.hidden && !dlg.on && !dlg.calling && !dlg.pairing && !tl.on
  && !document.querySelector('.drawer.open') && (() => { try { return !clock.beep; } catch { return true; } })();
const pastimeHands = () => hgs.filter(g => g.kind.startsWith('pt_') && g.kind !== 'pt_prende');
function pastimeStart(kind) {
  pastimeStop(true);
  const P = PASTIMES[kind], layer = $('ptProps'); if (!P || !layer) return;
  const g = SVGP('g', { class: 'pt-obj', opacity: 0 }, layer);
  Object.assign(pastime, { on: kind, g, t0: Date.now(), next: Date.now() + 45000 + Math.random() * 30000, said: Date.now(), sip: 0,
    solveAt: kind === 'rubik' ? Date.now() + 22000 + Math.random() * 20000 : 0 });
  pastime.o = P.build(g);
  pastimeGrab();
  setMood(P.emo, { temp: 1e9, i: .7 });
  if (Math.random() < .7) showBubble(P.lines[0]);
  dbg('passatempo', 'inizio', kind);
}
// le mani prendono l'oggetto (e lo riprendono se un altro gesto le ha distratte)
function pastimeGrab() {
  const P = PASTIMES[pastime.on]; if (!P) return;
  for (const g of hgs) if (g.kind.startsWith('pt_') && g.end > performance.now() + 250) g.end = performance.now() + 250;
  for (const [kind, side, extra] of P.hands) handAdd(kind, 1e9, 1, side, extra || {});
}
function pastimeStop(quiet = false) {
  if (!pastime.on) return;
  const g = pastime.g, kind = pastime.on;
  pastime.on = ''; pastime.g = pastime.o = null;
  const now = performance.now();
  for (const h of pastimeHands()) if (h.end > now + 250) h.end = now + 250;   // le mani mollano l'oggetto e scendono
  g.style.transition = 'opacity .35s'; g.setAttribute('opacity', 0);
  setTimeout(() => g.remove(), 400);
  if (!quiet) { setMood('sorpreso', { temp: 900 }); if (PASTIMES[kind]?.lines.includes(bubble.textContent)) bubble.hidden = true; }
  dbg('passatempo', 'fine', kind);
}
// a ogni fotogramma (da handsTick): l'oggetto segue le mani
function pastimeFrame(now, t) {
  if (!pastime.on || !pastime.g) return;
  const P = PASTIMES[pastime.on], r = P.frame(pastime.o, t, Date.now());
  if (!r) { pastime.g.setAttribute('opacity', 0); return; }
  const [x, y, q, rot, fixed] = r;
  pastime.g.setAttribute('opacity', 1);
  // oggetti tenuti in mano: posizione e rotazione dal palmo; gli altri (giocoleria, yo-yo, cuffie, disegno) si piazzano da soli
  if (x || y) pastime.g.setAttribute('transform', fixed ? `translate(0 ${y.toFixed(1)})` : `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${q.toFixed(3)})`);
  else pastime.g.removeAttribute('transform');
}
// qualcosa è successo (tocco, voce, risposta): il passatempo si interrompe e il conto riparte
function pastimeWake() { pastime.idleSince = Date.now(); if (pastime.on) pastimeStop(); }
setInterval(() => {
  const now = Date.now();
  if (!pastimeOk()) {
    if (pastime.on) pastimeStop(sleeping);
    pastime.idleSince = now; return;
  }
  if (!pastime.on) {
    if (now - pastime.idleSince > 40000) pastimeStart(pick(Object.keys(PASTIMES)));
    return;
  }
  const P = PASTIMES[pastime.on];
  if (pastimeHands().length < P.hands.length) pastimeGrab();   // un gesto (un'emozione) gli ha fatto mollare la presa
  // lo sguardo va su quello che sta facendo
  gaze.tx = P.gaze[0] + (Math.random() - .5) * .08; gaze.ty = P.gaze[1] + (Math.random() - .5) * .06; lastPointer = performance.now();
  if (P.fx && Math.random() < .35) spawnFx(P.fx);
  if (pastime.on === 'rubik' && pastime.solveAt > 0 && now > pastime.solveAt) {   // risolto!
    pastime.solveAt = -1; const c = pick(RUBIK_COLS);
    pastime.o.cells.forEach((cl, i) => cl.setAttribute('fill', i % 3 === 0 ? c : i % 3 === 1 ? '#ffffff' : '#2ecc71'));
    setMood('euforico', { temp: 3000 }); burstFx('sparkle'); showBubble('Risolto! Sono un genio!'); pastime.next = now + 8000;
  }
  if (now - pastime.said > 18000 + Math.random() * 20000) { pastime.said = now; showBubble(pick(P.lines.length > 1 ? P.lines.slice(1) : P.lines)); }
  if (now > pastime.next) {
    // cambia passatempo; dopo parecchio tempo si appisola
    if (now - pastime.idleSince > 6 * 60000) { pastimeStop(true); sleeping = true; setMood('assonnato', { temp: 1e9 }); dbg('passatempo', 'stanco: mi appisolo'); return; }
    pastimeStart(pick(Object.keys(PASTIMES).filter(k => k !== pastime.on)));
  }
}, 700);
