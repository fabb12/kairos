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
  if (dlg.on) return;
  react('sollevato', pick([`${cap(d.it[1])}! Grazie!`, `Oh, ${d.it[1]}! Lo cercavo dappertutto.`, `Grazie! Senza ${d.it[1]} non sono lo stesso robot.`]), 2500);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- passatempi mentre aspetta ----------
   Se resta a lungo senza che nessuno gli chieda niente (circa 40 secondi, anche a mani libere mentre ascolta),
   si trova qualcosa da fare: legge un libro, fa il cubo di Rubik, fa il giocoliere con i bulloni, gioca con lo yo-yo,
   ascolta musica, disegna, beve un tè, gioca ai videogiochi. Ogni tanto cambia passatempo e ogni tanto lo commenta
   nel fumetto (senza parlare, per non disturbare). Appena lo tocchi o gli parli, molla tutto e ti guarda.
   Dopo parecchi minuti di passatempi si appisola come prima. S.pastimes = false li spegne. */
const PASTIMES = {
  leggere:   { emo: 'concentrato', gaze: [.1, .55], prop: '📖', anim: 'pt-read',
               lines: ['Intanto leggo un po\'…', 'Mmh, che bel capitolo.', 'Ancora una pagina e poi basta. Forse.', 'Questo libro parla di un robot. Spoiler: è bellissimo.'] },
  rubik:     { emo: 'concentrato', gaze: [0, .5], cube: true,
               lines: ['Proviamo questo cubo di Rubik…', 'Bianco sopra, rosso davanti… no, aspetta.', 'Ci sono quasi!', 'Chi l\'ha inventato questo cubo? Un genio cattivo.'] },
  giocoliere:{ emo: 'divertito', gaze: [0, -.2], juggle: ['🔩', '⚙️', '🔧'],
               lines: ['Guarda, so fare il giocoliere con i bulloni!', 'Tre bulloni… e se ne aggiungo un quarto?', 'Non cadono, non cadono…'] },
  yoyo:      { emo: 'felice', gaze: [0, .6], prop: '🪀', anim: 'pt-yoyo',
               lines: ['Su e giù, su e giù…', 'Lo yo-yo è la mia meditazione.'] },
  musica:    { emo: 'sognante', gaze: [-.2, -.2], prop: '🎧', anim: 'pt-bob', fx: 'note',
               lines: ['Un po\' di musica mentre aspetto.', 'Questa canzone è bellissima.', 'Tum tum tss…'] },
  disegno:   { emo: 'concentrato', gaze: [.15, .6], prop: '✏️', anim: 'pt-draw',
               lines: ['Faccio uno schizzo. È un gatto. Credo.', 'Ti sto facendo un ritratto, stai fermo!'] },
  te:        { emo: 'sereno', gaze: [0, .45], prop: '🍵', anim: 'pt-sip', fx: 'puff',
               lines: ['Una tazza di tè all\'olio di bulloni. Squisito.', 'Ah, che pace.'] },
  videogioco:{ emo: 'determinato', gaze: [0, .5], prop: '🎮', anim: 'pt-game',
               lines: ['Ancora un livello!', 'Questo boss è difficilissimo!', 'Record personale!'] }
};
const RUBIK_COLS = ['#ffffff', '#ffd400', '#ff3b30', '#ff8a00', '#2f7bff', '#2ecc71'];
const pastime = { on: '', el: null, t0: 0, idleSince: Date.now(), next: 0, said: 0, tick: 0, solveAt: 0 };
const pastimeOk = () => S.pastimes !== false && !sleeping && !busy && !talking && !reacting && !(listening && heard.trim()) && !act.kind
  && !offMode && !sleepCmd && !document.hidden && !dlg.on && !dlg.calling && !dlg.pairing && !tl.on
  && !document.querySelector('.drawer.open') && (() => { try { return !clock.beep; } catch { return true; } })();
function pastimeStart(kind) {
  pastimeStop(true);
  const P = PASTIMES[kind]; if (!P) return;
  const box = document.createElement('div'); box.className = 'pastime';
  if (P.cube) {
    box.innerHTML = '<div class="rubik">' + '<i></i>'.repeat(9) + '</div>';
    box.querySelectorAll('.rubik i').forEach(i => i.style.background = pick(RUBIK_COLS));
    pastime.solveAt = Date.now() + 22000 + Math.random() * 20000;
  } else if (P.juggle) {
    box.innerHTML = P.juggle.map((e, i) => `<span class="pt-ball" style="animation-delay:${-i * .4}s">${e}</span>`).join('');
  } else box.innerHTML = `<span class="pt-prop ${P.anim || ''}">${P.prop}</span>`;
  el.wrap.appendChild(box);
  requestAnimationFrame(() => box.classList.add('in'));
  Object.assign(pastime, { on: kind, el: box, t0: Date.now(), next: Date.now() + 45000 + Math.random() * 30000, said: Date.now() });
  setMood(P.emo, { temp: 1e9, i: .7 });
  if (Math.random() < .7) showBubble(P.lines[0]);
  dbg('passatempo', 'inizio', kind);
}
function pastimeStop(quiet = false) {
  if (!pastime.on) return;
  const box = pastime.el, kind = pastime.on;
  pastime.on = ''; pastime.el = null;
  box.classList.remove('in'); box.classList.add('out');
  setTimeout(() => box.remove(), 500);
  if (!quiet) { setMood('sorpreso', { temp: 900 }); if (bubble.textContent && PASTIMES[kind]?.lines.includes(bubble.textContent)) bubble.hidden = true; }
  dbg('passatempo', 'fine', kind);
}
// qualcosa è successo (tocco, voce, risposta): il passatempo si interrompe e il conto riparte
function pastimeWake() { pastime.idleSince = Date.now(); if (pastime.on) pastimeStop(); }
setInterval(() => {
  const now = Date.now();
  if (!pastimeOk()) {
    // occupato o a dormire: niente passatempi (il conto riparte quando torna libero)
    if (pastime.on && !sleeping) pastimeStop(); else if (pastime.on) pastimeStop(true);
    pastime.idleSince = now; return;
  }
  if (!pastime.on) {
    if (now - pastime.idleSince > 40000) pastimeStart(pick(Object.keys(PASTIMES)));
    return;
  }
  const P = PASTIMES[pastime.on];
  // lo sguardo va sul passatempo (come se ci guardasse dentro)
  gaze.tx = P.gaze[0] + (Math.random() - .5) * .08; gaze.ty = P.gaze[1] + (Math.random() - .5) * .06; lastPointer = performance.now();
  if (P.fx && Math.random() < .35) spawnFx(P.fx);
  if (P.cube) {
    const cells = pastime.el.querySelectorAll('.rubik i');
    if (now > pastime.solveAt) {   // risolto!
      const c = pick(RUBIK_COLS); cells.forEach(i => i.style.background = c);
      if (pastime.solveAt > 0) { pastime.solveAt = -1; setMood('euforico', { temp: 3000 }); burstFx('sparkle'); showBubble('Risolto! Sono un genio!'); handMaybe('applauso', 1); pastime.next = now + 8000; }
    } else { const row = Math.floor(Math.random() * 3), col = Math.random() < .5; cells.forEach((i, k) => { if (col ? k % 3 === row : Math.floor(k / 3) === row) i.style.background = pick(RUBIK_COLS); }); }
  }
  if (now - pastime.said > 18000 + Math.random() * 20000) { pastime.said = now; showBubble(pick(P.lines.slice(1).length ? P.lines.slice(1) : P.lines)); }
  if (Math.random() < .03) handMaybe(pastime.on === 'leggere' || pastime.on === 'rubik' ? 'mento' : 'poco', .7, 2000);
  if (now > pastime.next) {
    // cambia passatempo; dopo parecchio tempo si appisola
    if (now - pastime.idleSince > 6 * 60000) { pastimeStop(true); sleeping = true; setMood('assonnato', { temp: 1e9 }); dbg('passatempo', 'stanco: mi appisolo'); return; }
    const others = Object.keys(PASTIMES).filter(k => k !== pastime.on);
    pastimeStart(pick(others));
  }
}, 700);
