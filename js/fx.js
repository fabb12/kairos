/* Kairos — Effetti grafici, sfondo stellato e piccoli aiuti per l'interfaccia.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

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
  const draw = (now) => { requestAnimationFrame(draw); if (document.body.classList.contains('fs') || document.body.classList.contains('sym-open')) return; ctx.clearRect(0, 0, W, H); const t = now / 1000;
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
