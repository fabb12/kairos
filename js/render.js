/* Kairos — Disegno del volto, labiale, calibrazione labbra-voce e ciclo di animazione.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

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
/* ---------- gli occhi ----------
   Una sfera di vetro del colore dell'emozione, senza contorni. Dal fondo alla superficie: il colore, il pozzo scuro
   dell'iride, le fibre, la luce che entra dal basso, l'ombra della palpebra, la pupilla, i riflessi. Ogni strato segue lo
   sguardo di quanto è profondo (la pupilla molto, i riflessi quasi niente): è questo che dà profondità.
   La pupilla parla: si allarga con l'affetto e la curiosità, si stringe con la rabbia e la paura (pup in js/emotions.js);
   wet è l'occhio lucido di chi si commuove. Lo stesso disegno serve a Kairos (drawEye) e agli esperti (symFaceTick). */
const EYE_W = 1.3, EYE_H = 1.08;   // quanto sono più grandi delle misure scritte nelle emozioni
const eyeDrop = (lift, h) => clamp((lift - .42) / .3, 0, 1) * h * .3;   // l'arco dell'occhio che ride sta al centro dell'occhio
const eyeLayers = (clip, light) => `<g clip-path="url(#${clip})"><ellipse class="e-well" fill="url(#eyeWell)"/><ellipse class="e-fib" pathLength="100"/>` +
  `<ellipse class="e-light" fill="url(#${light})"/><rect class="e-shade" fill="url(#eyeShade)"/><ellipse class="e-pup" fill="url(#eyePup)"/>` +
  '<ellipse class="e-s1" fill="#fff"/><circle class="e-s2" fill="#fff"/><circle class="e-s3" fill="#fff"/></g>';
const eyeParts = (g) => Object.fromEntries(['well', 'fib', 'light', 'shade', 'pup', 's1', 's2', 's3'].map(k => [k, g.querySelector('.e-' + k)]));
// p: { eye: la sagoma col colore, g: strati, lidT, lidB, lash: linea dell'occhio chiuso }; o: forma (lift, lt, la, lb), b battito, gx/gy sguardo, pup, wet, shine, sp cuore o stella, sw spirale
function eyeBall(p, L, X, Y, w, h, o, t) {
  const top = Y - h, bot = Y + h * (1 - 2 * o.lift), span = Math.max(4, bot - top), H = h * .75, flat = (1 - o.sp) * (1 - o.sw), smile = clamp((.42 - o.lift) / .2, 0, 1);
  const cover = clamp(Math.max(o.lt * flat, o.b) * smile, 0, 1), yc = top - 2 + cover * (span + 4), sl = Math.tan(o.la * Math.PI / 180) * (L ? 1 : -1);
  // il bordo delle palpebre è curvo come l'occhio: aperta segue il cerchio, chiudendosi si abbassa al centro; nella rabbia è dritto e teso
  const mt = yc + Math.min(20, h * .5) * clamp(cover * 3, 0, 1) * .5, at = (6.5 - 9.5 * cover) * clamp(1.15 - Math.abs(o.la) / 13, 0, 1);
  const lbc = clamp(o.lb * flat * smile, 0, .9) * (1 - o.b), yb = bot + 2 - lbc * (span + 2), mb = yb - lbc * h * .4 + (1 - smile) * h * 2, ab = lerp(-6, 6.5, clamp(lbc / .3, 0, 1));
  // (con gli occhi chiusi dal sorriso la palpebra di sotto si toglie di mezzo: l'arco si vede intero)
  const lid = (m, k, s, far) => `M${n1(X - w)} ${n1(m + 4 * k - s * w)} Q${n1(X)} ${n1(m - 4 * k)} ${n1(X + w)} ${n1(m + 4 * k + s * w)} L${n1(X + w)} ${n1(far)} L${n1(X - w)} ${n1(far)}Z`;
  A(p.lidT, 'd', lid(mt, at, sl, top - 300)); A(p.lidB, 'd', lid(mb, ab, 0, bot + 300));

  // chiusa del tutto: resta la linea della palpebra, con lo stesso tratto della bocca (così dormendo non spariscono gli occhi)
  const shut = n2(clamp((cover - .8) / .14, 0, 1) * flat); A(p.lash, 'opacity', shut);
  if (shut) { const yl = Y + H * .42, e = w * .4; A(p.lash, 'd', `M${n1(X - e)} ${n1(yl - sl * e * .5)} Q${n1(X)} ${n1(yl + 13)} ${n1(X + e)} ${n1(yl + sl * e * .5)}`); }
  A(p.eye, 'stroke-width', n1(7 * (1 - smile) * flat));   // chiuso in un sorriso: un arco pieno, arrotondato come le sopracciglia
  // quanto è aperto: chiuso (o quasi) resta solo il colore
  const up = Math.max(Y - H, mt), down = Math.min(Y + H * (1 - 2 * o.lift), mb);
  const open = smile * clamp(((down - up) / H - .1) / .18, 0, 1) * flat, vis = n2(Math.max(open, o.sp * .9)), on = n2(open);
  const G = p.g;
  A(G.well, 'opacity', on); A(G.fib, 'opacity', on); A(G.pup, 'opacity', on); A(G.shade, 'opacity', on); A(G.light, 'opacity', vis); A(G.s1, 'opacity', n2(vis * .97));
  if (!vis) { A(G.s2, 'opacity', 0); A(G.s3, 'opacity', 0); return; }
  // l'iride segue lo sguardo e resta in mezzo alla parte che si vede quando le palpebre si stringono
  const cx = X + o.gx * w * .12, cy = Y + o.gy * H * .18 + ((up + down) / 2 - Y) * .5, rp = clamp(.228 * o.pup, .07, .36) * w;
  A(G.well, 'cx', n1(cx)); A(G.well, 'cy', n1(cy)); A(G.well, 'rx', n1(w * .53)); A(G.well, 'ry', n1(H * 1.02));
  const rf = (w * .5 + rp) * .52;
  A(G.fib, 'cx', n1(cx)); A(G.fib, 'cy', n1(cy)); A(G.fib, 'rx', n1(rf)); A(G.fib, 'ry', n1(rf * 1.42)); A(G.fib, 'stroke-width', n1(Math.max(1, (w * .5 - rp) * .95)));
  A(G.pup, 'cx', n1(cx)); A(G.pup, 'cy', n1(cy)); A(G.pup, 'rx', n1(rp * 1.2)); A(G.pup, 'ry', n1(rp * 1.62));
  A(G.light, 'cx', n1(X - o.gx * w * .1)); A(G.light, 'cy', n1(Math.min(Y + H * .86, down + H * .1))); A(G.light, 'rx', n1(w * .656)); A(G.light, 'ry', n1(H * (.8 + .14 * o.wet)));
  A(G.shade, 'x', n1(X - w)); A(G.shade, 'y', n1(Math.max(Y - H, yc - Math.abs(sl) * w * .4))); A(G.shade, 'width', n1(w * 2)); A(G.shade, 'height', n1(H * .95));
  // i riflessi stanno sulla superficie: quasi fermi; quando l'occhio è lucido tremano e ce n'è uno in più
  const tr = o.wet > .05 ? Math.sin(t * 7.3 + (L ? 0 : 1)) * 1.1 * o.wet : 0, r1 = w * .135 * (.78 + .22 * o.shine) * clamp((down - up) / H, .5, 1), r2 = w * .058 * (.6 + .4 * o.shine) * (1 + o.wet * .6);
  A(G.s1, 'cx', n1(X + w * .17 - o.gx * w * .03)); A(G.s1, 'cy', n1(Math.max(Y - H * .4 - o.gy * 2, up + r1 * .9) + tr * .4)); A(G.s1, 'rx', n1(r1)); A(G.s1, 'ry', n1(r1 * 1.14));
  A(G.s2, 'cx', n1(X - w * .19 - o.gx * w * .03 + tr)); A(G.s2, 'cy', n1(Math.min(Y + H * .42, down - r2 * 1.6))); A(G.s2, 'r', n1(r2)); A(G.s2, 'opacity', n2(open * (.6 + .3 * o.wet)));
  A(G.s3, 'cx', n1(X + w * .13 - tr)); A(G.s3, 'cy', n1(Math.min(Y + H * .62, down - r2 * .9))); A(G.s3, 'r', n1(r2 * .62)); A(G.s3, 'opacity', n2(open * clamp(o.wet * 1.4 - .3, 0, .7)));
}
const eyeP = {};
for (const k of ['L', 'R']) { el['eye' + k + 'in'].innerHTML = eyeLayers('eyeClip' + k, 'eyeLight'); eyeP[k] = { eye: el['eye' + k], g: eyeParts(el['eye' + k + 'in']), lidT: el['lidT' + k], lidB: el['lidB' + k], lash: el['lash' + k] }; }
function drawEye(side, cx, w, h, lift, lt, la, lb, ox, oy, gx, gy, b, t) {
  const L = side < 0, k = L ? 'L' : 'R', eye = el['eye' + k], sp = el['spiral' + k], X = cx + ox, Y = EYE_Y + oy;
  const special = clamp(Math.max(cur.heart, cur.star), 0, 1), sw = clamp(cur.swirl, 0, 1);
  w *= EYE_W * (1 + .06 * b); h = Math.max(2, h * EYE_H * (1 - .25 * b));   // chiudendosi si allarga un filo, come un muscolo
  if (cur.heart > .5) A(eye, 'd', heartPath(X, Y, 32 * clamp((cur.heart - .5) * 2, 0, 1) * (1 + Math.sin(t * 7) * .08)));
  else if (cur.star > .5) A(eye, 'd', star5(X, Y, 36 * clamp((cur.star - .5) * 2, 0, 1) * (1 + Math.sin(t * 5) * .06), Math.sin(t * 2) * .15));
  else A(eye, 'd', eyePath(X, Y + eyeDrop(lift, h), w * (1 - sw * .85), h * (1 - special * 2) * (1 - sw * .85), lift));
  // spirale che gira
  if (sw > .04) { A(sp, 'd', spiralPath(X, Y - h * .1, 26 * sw, t * 7 * side, side)); A(sp, 'opacity', n1(sw)); }
  else A(sp, 'opacity', 0);
  eyeBall(eyeP[k], L, X, Y, w, h, { lift, lt, la, lb, b, gx, gy, pup: eyePup.v, wet: clamp(cur.wet, 0, 1), shine: cur.shine, sp: special, sw }, t);
}
// la pupilla reagisce: si apre quando ti ascolta, scatta sulle parole importanti, respira appena
const eyePup = { v: 1 };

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
  // simposio aperto: il volto di Kairos è coperto, non serve disegnarlo (i volti degli esperti hanno il loro ciclo)
  if (document.body.classList.contains('sym-open')) { lastFrame = 0; return; }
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
  if (g1 !== lastGlow) { root.style.setProperty('--glow', g1); root.style.setProperty('--glow-hi', rgb(mixRGB(col, [255, 255, 255], .55))); lastGlow = g1; }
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
  const pk = cur.pup + ph.listen * .14 + expr.emph * .08 - D.eh * .02 + nz(t * .55, 9) * .035;
  eyePup.v = lerp(eyePup.v, clamp(pk, .3, 1.65), K(.16));
  const ex = gaze.x * 9 + ppx, ey = gaze.y * 7 + ppy, near = .1 * (1 - Math.abs(gaze.x));   // near: guardando te gli occhi convergono un po'
  drawEye(-1, LX, cur.eLw * (1 - turn), (cur.eLh - micro.bL * .5 + D.eh + nEh) * breath * (1 - turn * .5), cur.lift, cur.ltL + lau * .1 + rollLid + D.lt + nLid, cur.laL, cur.lb + lau * .25 + D.lb, ex, ey, gaze.x + near, gaze.y, Math.max(blinkL, lidExtra, winkL), t);
  drawEye(1, RX, cur.eRw * (1 + turn), (cur.eRh - micro.bR * .5 + D.eh - nEh * .6) * breath * (1 + turn * .5), cur.lift, cur.ltR + lau * .1 + rollLid + D.lt + nLid * .8, cur.laR, cur.lb + lau * .25 + D.lb, ex, ey, gaze.x - near, gaze.y, Math.max(blinkR, lidExtra), t);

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
