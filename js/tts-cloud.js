/* Kairos — Voci cloud: ElevenLabs, Cartesia e Google Gemini.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- voci cloud (ElevenLabs, Cartesia): voce realistica con risparmio crediti ---------- */
let actx = null, analyser = null, loudIn = null, curSrc = null, speakGen = 0;
const levelBuf = new Uint8Array(512);
function ensureAudio() {
  try {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      actx = new AC(); analyser = actx.createAnalyser(); analyser.fftSize = 512; analyser.connect(actx.destination);
      // voce "urlata": molto più forte, con un limitatore perché non gracchi (vedi rageShout)
      try {
        const g = actx.createGain(), c = actx.createDynamicsCompressor(); g.gain.value = 3.2;
        c.threshold.value = -6; c.knee.value = 4; c.ratio.value = 20; c.attack.value = .002; c.release.value = .12;
        g.connect(c); c.connect(analyser); loudIn = g;
      } catch { loudIn = null; }
      // ogni volta che l'audio si riattiva (telefono sbloccato, app tornata in primo piano) l'uscita va risvegliata da capo
      actx.addEventListener?.('statechange', () => { if (actx.state === 'running') warm.since = performance.now(); });
    }
    // su iPhone lo stato può essere anche 'interrupted' (dopo il microfono, una chiamata, lo schermo bloccato)
    if (actx.state !== 'running' && actx.state !== 'closed') actx.resume().catch?.(() => {});
  } catch {}
}
/* ---------- iPhone/iPad (Safari, e ogni browser su iOS perché usano tutti WebKit) ----------
   1. L'audio si sblocca solo dentro un tocco "vero": per WebKit è touchend/click/pointerup, NON pointerdown
      (con il dito pointerdown non conta come gesto). Prima ascoltavamo solo pointerdown: l'audio restava muto.
   2. Web Audio va anche "suonato" una volta nel tocco (un campione di silenzio), non basta resume().
   3. La voce del dispositivo (speechSynthesis) è bloccata finché la prima speak() non avviene dentro un tocco:
      le risposte arrivano dopo la rete, fuori dal tocco, e venivano scartate in silenzio. La sblocchiamo al
      primo tocco con una frase muta.
   4. Con l'interruttore silenzioso attivo iOS zittisce Web Audio (le voci cloud); dopo il riconoscimento vocale
      l'audio resta in modalità "chiamata" (esce piano, dall'altoparlante dell'orecchio). Da iOS 17 si chiede
      la modalità "riproduzione" (navigator.audioSession), e si torna ad 'auto' quando serve il microfono. */
const iosAudio = { tts: false, el: null, ok: false };
/* 5. Interruttore silenzioso: navigator.audioSession non basta sempre (e manca prima di iOS 16.4). Il rimedio
      sicuro: mentre parla suona un elemento <audio> (una traccia di silenzio in loop). Un elemento multimediale
      che suona mette iOS in modalità "riproduzione", che ignora l'interruttore, e con lui si sentono anche
      Web Audio e la voce del dispositivo. Va avviato la prima volta dentro un tocco; poi può ripartire da solo.
      Si ferma quando ha finito di parlare (audioCool) e quando si apre il microfono. */
function silentEl() {
  if (iosAudio.el || !IOS) return iosAudio.el;
  try {
    const sr = 8000, n = sr / 2, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf);
    const w = (o, t) => { for (let k = 0; k < t.length; k++) d.setUint8(o + k, t.charCodeAt(k)); };
    w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true);
    d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
    w(36, 'data'); d.setUint32(40, n * 2, true);
    const a = document.createElement('audio');
    a.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', ''); a.setAttribute('webkit-playsinline', '');
    a.setAttribute('x-webkit-airplay', 'deny'); a.disableRemotePlayback = true;
    iosAudio.el = a;
  } catch {}
  return iosAudio.el;
}
function silentPlay() {
  const a = silentEl(); if (!a || !a.paused) return;
  try { const p = a.play(); p?.then(() => { iosAudio.ok = true; }, () => {}); } catch {}
}
function silentStop() { const a = iosAudio.el; if (a && !a.paused) try { a.pause(); } catch {} }
function audioPlayback(play = true) {
  if (listening || barge.stream) return;
  if (play) silentPlay();
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {}
}
function audioForMic() {
  silentStop();
  try { if (navigator.audioSession && navigator.audioSession.type !== 'auto') navigator.audioSession.type = 'auto'; } catch {}
}
function unlockAudio(e) {
  const gesture = e.type !== 'pointerdown';   // con il dito pointerdown non sblocca nulla
  if (gesture) {
    if (IOS && !iosAudio.ok && !listening) {   // primo tocco: avvia (e sblocca) la traccia muta, poi la ferma se non sta parlando
      const a = silentEl();
      try { a?.play()?.then(() => { iosAudio.ok = true; if (!talking && !warm.src) a.pause(); }, () => {}); } catch {}
    }
    audioPlayback(false);   // un tocco qualsiasi non deve far partire la traccia muta (fermerebbe la musica di altre app)
  }
  ensureAudio();
  if (!actx) return;
  if (gesture && actx.state !== 'running') {
    try { const b = actx.createBuffer(1, 1, actx.sampleRate), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); } catch {}
  }
  if (gesture && IOS && !iosAudio.tts && synth && !synth.speaking && !synth.pending && e.type !== 'pointerup') {
    try {
      const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = S.lang || 'it-IT';
      synth.speak(u); iosAudio.tts = true;
    } catch {}
  }
}
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlockAudio, true);
// tornando all'app iOS rimette l'audio in pausa: al prossimo tocco va risbloccato (anche la voce del dispositivo)
document.addEventListener('visibilitychange', () => { if (!document.hidden) { iosAudio.tts = false; ensureAudio(); } else silentStop(); });
// ogni apertura del microfono (ascolto dei fischi, calibrazione, barge-in, registrazioni) riporta l'audio in 'auto'
if (navigator.audioSession && navigator.mediaDevices?.getUserMedia) {
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = (c) => { if (c?.audio) audioForMic(); return gum(c); };
}
function audioLevel() {
  analyser.getByteTimeDomainData(levelBuf);
  let s = 0; for (let i = 0; i < levelBuf.length; i++) { const v = (levelBuf[i] - 128) / 128; s += v * v; }
  return clamp(Math.sqrt(s / levelBuf.length) * 5.5, 0, 1);
}
// volume dell'audio "come lo senti": l'analizzatore misura in anticipo, quindi teniamo una breve storia
// e usiamo il valore che corrisponde al suono che sta uscendo ora dalle casse
const lvlHist = [];
function audioLevelSynced() {
  const v = audioLevel(), now = actx.currentTime, target = lipNow();
  lvlHist.push([now, v]);
  while (lvlHist.length > 2 && lvlHist[1][0] <= target) lvlHist.shift();
  if (lvlHist.length > 120) lvlHist.splice(0, lvlHist.length - 120);
  return lvlHist[0][0] <= target ? lvlHist[0][1] : 0;
}
/* uscita audio "calda": dopo qualche secondo di silenzio Chrome spegne l'uscita audio (e le cuffie Bluetooth
   vanno in standby); riaccenderla richiede qualche centinaio di millisecondi e l'inizio della frase si perdeva
   (sembrava che Cartesia tagliasse la prima parola). Durante il turno teniamo l'uscita accesa con un fruscio
   impercettibile (circa -82 dB) e, se era spenta, la voce parte con un piccolo margine. */
const warm = { src: null, since: 0, stopT: 0 };
function audioWarm(holdMs = 12000) {
  ensureAudio(); if (!actx) return;
  clearTimeout(warm.stopT);
  if (!warm.src) {
    try {
      const n = actx.sampleRate, b = actx.createBuffer(1, n, n), d = b.getChannelData(0);
      for (let k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * 8e-5;
      const s = actx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(actx.destination); s.start();
      warm.src = s; warm.since = performance.now();   // se l'audio è sospeso, viene riazzerato quando riparte (statechange)
    } catch { warm.src = null; }
  }
  warm.stopT = setTimeout(audioCool, holdMs);
}
function audioCool() { clearTimeout(warm.stopT); try { warm.src?.stop(); } catch {} warm.src = null; silentStop(); }
// da quanto l'uscita sta davvero suonando: finché l'audio è sospeso non conta
const warmAge = () => warm.src && actx?.state === 'running' ? performance.now() - warm.since : 0;
// tiene accesa l'uscita e, se si è appena accesa, aspetta che sia pronta (serve alla voce del dispositivo,
// che non passa dall'orologio dell'audio e non può partire "con un margine")
async function audioReady() {
  audioPlayback(); audioWarm(); if (!actx) return;
  if (actx.state !== 'running') { try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 800))]); } catch {} }
  const w = WARM_LEAD - warmAge();
  if (w > 0 && actx.state === 'running') await new Promise(r => setTimeout(r, w));
}
const WARM_LEAD = 300;   // ms che servono all'uscita audio per svegliarsi
function stopSpeech() {
  speakGen++;
  try { curSrc?.stop(); } catch {} curSrc = null;
  synth?.cancel(); clearInterval(typeTimer);
  const c = cancelCur; cancelCur = null; c?.();
  talking = false; lip.tl = null;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const usageKey = (eng) => eng === 'cartesia' ? 'kairos.caUsage' : eng === 'gemini' ? 'kairos.gmUsage' : 'kairos.elUsage';
function usedToday(eng = 'eleven') { const u = store.get(usageKey(eng), {}); return u.day === today() ? u.chars : 0; }
function addUsage(n, eng = 'eleven') { store.set(usageKey(eng), { day: today(), chars: usedToday(eng) + n }); eng === 'cartesia' ? updateCaInfo() : eng === 'gemini' ? updateGmInfo() : updateElInfo(); }
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); }
const EXPRESSIVE = new Set(['divertito', 'entusiasta', 'stupito', 'innamorato', 'commosso', 'sorpreso', 'spaventato', 'stordito', 'arrabbiato', 'furioso', 'triste', 'disgustato', 'preoccupato']);
function voiceSettings(emo, i) {
  const strong = S.elExpr && EXPRESSIVE.has(emo) && i >= .6;
  const st = persona().stab ?? .5;
  if (/v3/.test(S.elModel)) return { stability: strong ? 0 : .5, similarity_boost: .75, use_speaker_boost: true };   // v3 accetta solo 0 / 0,5 / 1
  const vs = { stability: strong ? Math.min(st, .3) : st, similarity_boost: .75, style: 0, use_speaker_boost: true };
  if (dlgPace() !== 1) vs.speed = +clamp(dlgPace(), .7, 1.2).toFixed(2);   // dialogo tra Kairos: un po' più svelta
  return vs;
}
const b64buf = (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
/* ElevenLabs in streaming: l'audio (PCM grezzo, niente decodifica) arriva a pezzi insieme ai tempi di ogni carattere
   e la voce parte appena arriva il primo pezzo, invece di aspettare che tutta la frase sia generata e scaricata. */
const EL_SR = 22050;
const PREBUF = .25, PREBUF_MAX = 400;   // secondi di audio da avere pronti prima di partire · attesa massima in ms
function pushPcm(job, bytes) {
  if (job.carry) { const b = new Uint8Array(job.carry.length + bytes.length); b.set(job.carry); b.set(bytes, job.carry.length); bytes = b; job.carry = null; }
  if (bytes.length % 2) { job.carry = bytes.slice(-1); bytes = bytes.slice(0, -1); }
  if (!bytes.length) return;
  job.raw.push(bytes);
  const n = bytes.length / 2, dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), f = new Float32Array(n);
  for (let k = 0; k < n; k++) f[k] = dv.getInt16(k * 2, true) / 32768;
  job.chunks.push(f); job.dur += n / (job.sr || EL_SR);
  // inviluppo del volume ogni 10 ms, calcolato dall'audio vero: la bocca si apre solo dove c'è davvero voce
  const FL = Math.round((job.sr || EL_SR) / 100), env = job.env || (job.env = []);
  let s = job.envS || 0, c = job.envN || 0;
  for (let k = 0; k < n; k++) { s += f[k] * f[k]; if (++c === FL) { env.push(Math.sqrt(s / c)); s = 0; c = 0; } }
  job.envS = s; job.envN = c;
  // labiale stimato (niente tempi delle parole ancora): parte quando parte la voce, non dal silenzio iniziale
  if (job.est && !job.onset) { const i = env.findIndex(x => x > .02); if (i > 0) { job.onset = i / 100; for (const x of job.tl) { x.s += job.onset; x.e += job.onset; } } else if (i === 0) job.onset = .001; }
}
// tempi dei caratteri: a seconda dell'endpoint sono relativi al pezzo o all'inizio della frase
function addAlign(job, al, before) {
  const ch = al?.characters || [], st = al?.character_start_times_seconds || [], en = al?.character_end_times_seconds || [];
  if (!ch.length) return;
  const off = st[0] + .02 < job.alignEnd ? before : 0;
  for (let k = 0; k < ch.length; k++) {
    const [o, w, te, to] = viseme(ch[k]);
    job.tl.push({ s: st[k] + off, e: en[k] + off, o, w, te, to });
    job.al.c.push(ch[k]); job.al.s.push(st[k] + off); job.al.e.push(en[k] + off);
  }
  job.alignEnd = en[en.length - 1] + off;
}
function bytesB64(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  let str = ''; for (let k = 0; k < all.length; k += 0x8000) str += String.fromCharCode.apply(null, all.subarray(k, k + 0x8000));
  return btoa(str);
}
function elevenJob(text, emo, i, gen, loud, vo) {   // vo: voce diversa da quella impostata (simposio)
  const VOICE = vo || S.elVoice;
  const job = { sr: EL_SR, chunks: [], raw: [], tl: [], al: { c: [], s: [], e: [] }, alignEnd: 0, dur: 0, carry: null, done: false, err: null, onData: null };
  let readyRes; job.ready = new Promise(r => readyRes = r);
  // la frase è pronta solo quando c'è davvero audio (o è finita): prima la bocca resta chiusa
  const notify = () => { if (job.chunks.length || job.done) readyRes(job); job.onData?.(); };
  job.finished = (async () => {
    const t0 = performance.now(), vs = voiceSettings(emo, i);
    const key = `https://kairos-tts.local/v3/${VOICE}/${S.elModel}/${vs.stability}${vs.speed ? '/s' + vs.speed : ''}/${fnv(text)}-${text.length}`;
    let cache = null, timer = 0;
    const ctrl = new AbortController();
    const guard = (ms) => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), ms); };
    try {
      if (S.elCache && 'caches' in window) {
        try {
          cache = await caches.open('kairos-tts');
          const hit = await cache.match(key);
          if (hit) {
            const d = await hit.json();
            pushPcm(job, new Uint8Array(b64buf(d.pcm)));
            addAlign(job, { characters: d.al.c, character_start_times_seconds: d.al.s, character_end_times_seconds: d.al.e }, 0);
            dbg('tts', 'ElevenLabs dalla cache (0 crediti)', text.slice(0, 40)); bump('elevenlabs', 'dalla cache');
            return;
          }
        } catch {}
      }
      const body = { text, model_id: S.elModel, voice_settings: vs };
      if (/v2_5/.test(S.elModel)) body.language_code = (S.lang || 'it').slice(0, 2).toLowerCase();
      guard(12000);   // tempo massimo per il primo pezzo di audio
      const res = await apiFetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(VOICE)}/stream/with-timestamps?output_format=pcm_${EL_SR}`, {
        method: 'POST', headers: { 'xi-api-key': S.elKey, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal
      });
      if (!res.ok) {
        let msg = res.statusText; try { const d = await res.json(); msg = d?.detail?.message || d?.detail?.status || (typeof d?.detail === 'string' ? d.detail : d?.error || msg); } catch {}
        quotaCheck('eleven', res.status, msg);
        throw new Error(`ElevenLabs ${res.status}: ${msg}`);
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '';
      const handle = (line) => {
        const j = parseJ(line); if (!j) return;
        const before = job.dur, had = job.chunks.length;
        if (j.audio_base64) pushPcm(job, new Uint8Array(b64buf(j.audio_base64)));
        addAlign(job, j.alignment || j.normalized_alignment, before);
        if (!had && job.chunks.length) dbg('tts', `ElevenLabs: primo audio dopo ${Math.round(performance.now() - t0)} ms`, text.slice(0, 40));
        notify();
      };
      for (;;) {
        if (gen !== speakGen) { ctrl.abort(); return; }   // interrotto: niente crediti sprecati
        const { value, done } = await reader.read();
        if (done) break;
        guard(8000);   // se lo stream si ferma a metà, chiudiamo
        buf += dec.decode(value, { stream: true });
        let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (line) handle(line); }
      }
      if (buf.trim()) handle(buf.trim());
      if (!job.chunks.length) throw new Error('ElevenLabs non ha mandato audio');
      addUsage(text.length); bump('elevenlabs', 'frasi'); bump('elevenlabs', 'caratteri', text.length);
      dbg('tts', `ElevenLabs: frase completa in ${Math.round(performance.now() - t0)} ms (${job.dur.toFixed(1)} s di audio)`);
      if (cache) { try { await cache.put(key, new Response(JSON.stringify({ pcm: bytesB64(job.raw), al: job.al }), { headers: { 'content-type': 'application/json' } })); } catch {} }
    } catch (err) {
      if (!job.chunks.length) job.err = err.name === 'AbortError' && gen === speakGen ? new Error('ElevenLabs non risponde') : err;
      if (job.err && gen === speakGen) usageErr('elevenlabs', job.err.message);
      else warn('tts', 'stream ElevenLabs interrotto a metà', err.message);
    } finally { clearTimeout(timer); job.done = true; notify(); }
  })();
  return job;
}
// suona i pezzi man mano che arrivano, uno dopo l'altro senza buchi; le labbra seguono l'orologio dell'audio
function playStream(job, gen, loud) {
  return new Promise((resolve) => {
    ensureAudio();
    if (!actx || gen !== speakGen) { resolve(); return; }
    const srcs = new Set();
    let idx = 0, nextT = 0, started = false, fin = false, waitT = 0;
    const t0 = performance.now();
    audioPlayback(); audioWarm();
    const end = () => {
      if (fin) return; fin = true; job.onData = null; clearTimeout(waitT);
      for (const s of srcs) { try { s.onended = null; s.stop(); } catch {} }
      srcs.clear(); curSrc = null; audioWarm();   // resta accesa ancora un po' per la frase successiva
      if (cancelCur === end) cancelCur = null;
      lip.tl = null; resolve();
    };
    cancelCur = end;
    const check = () => { if (!fin && job.done && idx >= job.chunks.length && !srcs.size) end(); };
    const feed = () => {
      if (fin) return;
      if (gen !== speakGen) { end(); return; }
      // piccola riserva prima di partire: se il primo pezzo è cortissimo e il secondo tarda,
      // l'inizio della frase si spezzerebbe (sembra tagliato)
      if (!started && !job.done && performance.now() - t0 < PREBUF_MAX) {
        let buffered = 0; for (let k = idx; k < job.chunks.length; k++) buffered += job.chunks[k].length / (job.sr || EL_SR);
        if (buffered < PREBUF) { clearTimeout(waitT); waitT = setTimeout(feed, 40); return; }
      }
      // audio sospeso (nessun tocco recente, telefono appena sbloccato): prima lo riattiviamo, poi suoniamo
      if (!started && actx.state !== 'running' && performance.now() - t0 < 1200) { try { actx.resume(); } catch {} clearTimeout(waitT); waitT = setTimeout(feed, 40); return; }
      while (idx < job.chunks.length) {
        const f = job.chunks[idx++];
        const b = actx.createBuffer(1, f.length, job.sr || EL_SR);
        if (b.copyToChannel) b.copyToChannel(f, 0); else b.getChannelData(0).set(f);
        const src = actx.createBufferSource(); src.buffer = b; src.connect(loud && loudIn ? loudIn : analyser);
        const now = actx.currentTime;
        if (!started) {
          // uscita appena riaccesa: un piccolo margine perché non si perda l'inizio
          const lead = Math.max(0, WARM_LEAD - warmAge()) / 1000;
          started = true; nextT = now + .06 + lead; lip = { tl: job.tl, t0: nextT, clock: 'audio', k: 0, job }; lvlHist.length = 0;
          dbg('tts', 'parte l\'audio', { compensato_ms: Math.round((actx.currentTime - audibleTime()) * 1000 + lipUser() * 1000), labiale: job.est ? 'stimato' : 'tempi veri', stato: actx.state, attesa_ms: Math.round(performance.now() - t0), margine_ms: Math.round(lead * 1000), uscita_ms: Math.round((actx.outputLatency || actx.baseLatency || 0) * 1000), bargeIn: !!barge.stream });
        }
        else if (nextT < now + .01) { const sh = now + .02 - nextT; nextT += sh; lip.t0 += sh; }   // la rete è rimasta indietro: le labbra aspettano
        src.start(nextT); nextT += b.duration;
        srcs.add(src); curSrc = src;
        src.onended = () => { srcs.delete(src); if (curSrc === src) curSrc = srcs.values().next().value || null; check(); };
      }
      check();
    };
    job.onData = feed; feed();
  });
}
async function updateElInfo(remote) {
  const out = $('elOut'); if (!out) return;
  let txt = `Oggi: ${usedToday()} caratteri` + (S.elCap ? ` su ${S.elCap}` : '') +
    ` (≈ ${Math.round(usedToday() * (/v2_5/.test(S.elModel) ? .5 : 1))} crediti).`;
  if (remote && hasKey('elevenlabs')) {
    try {
      const r = await apiFetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': S.elKey } });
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

/* ---------- Cartesia Sonic: voce realistica a bassa latenza ----------
   Audio PCM in streaming (SSE) con i tempi di ogni parola per il labiale. Con Sonic-3 l'emozione di ogni frase
   ([emo:...]) diventa un'emozione della voce; con Sonic-2 un controllo sperimentale più grezzo. */
const CA_SR = 24000;
const CA_EMO = { sereno: 'calm', felice: 'happy', divertito: 'happy', entusiasta: 'enthusiastic', stupito: 'amazed', innamorato: 'affectionate',
  commosso: 'grateful', orgoglioso: 'proud', malizioso: 'flirtatious', sollevato: 'content', sarcastico: 'sarcastic', serio: 'determined',
  empatico: 'sympathetic', perplesso: 'confused', curioso: 'curious', pensieroso: 'contemplative', concentrato: 'determined', sorpreso: 'surprised',
  confuso: 'confused', scettico: 'skeptical', annoiato: 'bored', assonnato: 'tired', deluso: 'disappointed', triste: 'sad', imbarazzato: 'hesitant',
  preoccupato: 'anxious', stordito: 'confused', spaventato: 'scared', infastidito: 'frustrated', arrabbiato: 'angry', furioso: 'outraged', disgustato: 'disgusted' };
// Sonic-2: solo cinque emozioni con un livello
const CA2_EMO = { felice: 'positivity', divertito: 'positivity:high', entusiasta: 'positivity:high', innamorato: 'positivity', sollevato: 'positivity',
  sorpreso: 'surprise:high', stupito: 'surprise', curioso: 'curiosity', perplesso: 'curiosity', triste: 'sadness', deluso: 'sadness', commosso: 'sadness:low',
  infastidito: 'anger:low', arrabbiato: 'anger', furioso: 'anger:high', disgustato: 'anger:low' };
let caPlain = false;   // il server ha rifiutato i controlli di emozione/velocità: da qui in poi niente extra
const caHeaders = () => ({ 'X-API-Key': S.caKey.trim(), 'Cartesia-Version': CA_VER, 'content-type': 'application/json' });
function caVoiceCfg(emo, i, loud) {
  const speed = +clamp((persona().rate || 1) * dlgPace(), .7, 1.4).toFixed(2);
  // urlo (troppi tocchi): rabbia al massimo e volume doppio, anche con le emozioni della voce spente
  if (loud) return /sonic-2/.test(S.caModel) ? { v2: ['anger:highest'], speed: +clamp(speed * 1.08, .6, 1.5).toFixed(2) }
    : { emotion: 'outraged', speed: +clamp(speed * 1.1, .6, 1.5).toFixed(2), volume: 2 };
  const strong = S.caExpr && (i ?? .7) >= .3;
  if (/sonic-2/.test(S.caModel)) return { v2: strong && CA2_EMO[emo] ? [CA2_EMO[emo]] : null, speed };
  // la velocità segue anche l'emozione (più lenta se triste, più svelta se entusiasta)
  return { emotion: strong ? CA_EMO[emo] || '' : '', speed: +clamp(speed * (1 + (emoProsody(emo, i).r - 1) * .7), .6, 1.5).toFixed(2) };
}
// labiale stimato dal testo: serve finché non arrivano i tempi delle parole (o se non arrivano mai)
function estTimeline(text, speed) {
  const per = 1 / (CPS * Math.max(.5, speed)), tl = []; let t = 0;
  for (const ch of text) {
    const [o, w, te, to] = viseme(ch), d = /[.!?…]/.test(ch) ? per * 4 : /[,;:]/.test(ch) ? per * 2.5 : per;
    tl.push({ s: t, e: t + d, o, w, te, to }); t += d;
  }
  return tl;
}
function addWords(job, wt) {
  const words = wt?.words || [], st = wt?.start || [], en = wt?.end || [];
  if (!words.length) return;
  if (job.est) { job.est = false; job.tl.length = 0; job.wEnd = 0; if (lip.tl === job.tl) lip.k = 0; }
  for (let k = 0; k < words.length; k++) {
    const w = String(words[k]), s = +st[k], e = Math.max(+en[k], s + .02);
    if (!isFinite(s)) continue;
    if (s > job.wEnd + .04) job.tl.push({ s: job.wEnd, e: s, o: .04, w: 1 });   // pausa tra le parole: bocca quasi chiusa
    const chars = [...w], per = (e - s) / Math.max(1, chars.length);
    chars.forEach((ch, j) => { const [o, ww, te, to] = viseme(ch); job.tl.push({ s: s + j * per, e: s + (j + 1) * per, o, w: ww, te, to }); });
    job.wEnd = e;
  }
}
function cartesiaJob(text, emo, i, gen, loud, vo) {   // vo: voce diversa da quella impostata (simposio)
  const VOICE = vo || S.caVoice;
  const vc = caVoiceCfg(emo, i, loud);
  const job = { sr: CA_SR, chunks: [], raw: [], tl: estTimeline(text, vc.speed), est: true, wEnd: 0, dur: 0, carry: null, done: false, err: null, onData: null };
  let readyRes; job.ready = new Promise(r => readyRes = r);
  // la frase è pronta solo quando c'è davvero audio (o è finita): prima la bocca resta chiusa
  const notify = () => { if (job.chunks.length || job.done) readyRes(job); job.onData?.(); };
  job.finished = (async () => {
    const t0 = performance.now();
    const key = `https://kairos-tts.local/ca1/${VOICE}/${S.caModel}/${vc.emotion || vc.v2 || '-'}/${vc.speed}${vc.volume ? '/v' + vc.volume : ''}/${fnv(text)}-${text.length}`;
    let cache = null, timer = 0;
    const ctrl = new AbortController();
    const guard = (ms) => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), ms); };
    try {
      if (S.caCache && 'caches' in window) {
        try {
          cache = await caches.open('kairos-tts');
          const hit = await cache.match(key);
          if (hit) {
            const d = await hit.json();
            pushPcm(job, new Uint8Array(b64buf(d.pcm)));
            job.tl.length = 0; job.tl.push(...d.tl); job.est = false;
            dbg('tts', 'Cartesia dalla cache (0 crediti)', text.slice(0, 40)); bump('cartesia', 'dalla cache');
            return;
          }
        } catch {}
      }
      const lang = (S.lang || 'it').slice(0, 2).toLowerCase();
      const body = { model_id: S.caModel, transcript: text, voice: { mode: 'id', id: VOICE }, language: lang,
        output_format: { container: 'raw', encoding: 'pcm_s16le', sample_rate: CA_SR }, add_timestamps: true };
      const extras = !caPlain;
      if (extras && vc.v2) body.voice.__experimental_controls = { emotion: vc.v2 };
      if (extras && !/sonic-2/.test(S.caModel)) { body.generation_config = { speed: vc.speed, volume: vc.volume || 1 }; if (vc.emotion) body.generation_config.emotion = vc.emotion; }
      let res;
      for (let attempt = 0; ; attempt++) {
        guard(12000);   // tempo massimo per il primo pezzo di audio
        res = await apiFetch(`${CA_BASE}/tts/sse`, { method: 'POST', headers: caHeaders(), body: JSON.stringify(body), signal: ctrl.signal });
        // controlli di emozione/velocità non accettati (modello o versione diversi): riprova senza
        // volume dell'urlo non accettato: riprova con il volume normale (l'amplificazione dell'app resta), senza perdere le emozioni
        if ((res.status === 400 || res.status === 422) && attempt === 0 && body.generation_config?.volume > 1) {
          warn('tts', 'Cartesia ha rifiutato il volume alto, riprovo con il volume normale');
          body.generation_config.volume = 1; attempt = -1;
          continue;
        }
        if ((res.status === 400 || res.status === 422) && attempt === 0 && (body.generation_config || body.voice.__experimental_controls)) {
          let m = ''; try { m = await res.text(); } catch {}
          warn('tts', 'Cartesia ha rifiutato i controlli di emozione, riprovo senza', m.slice(0, 200));
          delete body.generation_config; delete body.voice.__experimental_controls; caPlain = true;
          continue;
        }
        break;
      }
      if (!res.ok) {
        let msg = res.statusText; try { const d = await res.json(); msg = d?.message || d?.error || d?.detail || msg; } catch {}
        quotaCheck('cartesia', res.status, typeof msg === 'string' ? msg : JSON.stringify(msg));
        throw new Error(`Cartesia ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '', ended = false;
      const handle = (line) => {
        if (!line.startsWith('data:')) return;
        const j = parseJ(line.slice(5).trim()); if (!j) return;
        if (j.type === 'error' || (j.error && !j.data)) { quotaCheck('cartesia', 0, j.error || j.message); throw new Error('Cartesia: ' + (j.error || j.message || 'errore')); }
        const had = job.chunks.length;
        if (typeof j.data === 'string' && j.data && (!j.type || j.type === 'chunk')) pushPcm(job, new Uint8Array(b64buf(j.data)));
        if (j.word_timestamps) addWords(job, j.word_timestamps);
        if (!had && job.chunks.length) dbg('tts', `Cartesia: primo audio dopo ${Math.round(performance.now() - t0)} ms`, text.slice(0, 40));
        if (j.type === 'done' || (j.done === true && !j.data)) ended = true;
        notify();
      };
      while (!ended) {
        if (gen !== speakGen) { ctrl.abort(); return; }   // interrotto: niente crediti sprecati
        const { value, done } = await reader.read();
        if (done) break;
        guard(8000);   // se lo stream si ferma a metà, chiudiamo
        buf += dec.decode(value, { stream: true });
        let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (line) handle(line); }
      }
      if (buf.trim()) handle(buf.trim());
      if (ended) { try { reader.cancel(); } catch {} }
      if (!job.chunks.length) throw new Error('Cartesia non ha mandato audio');
      // niente tempi delle parole: adatta il labiale stimato alla durata vera dell'audio
      if (job.est && job.tl.length) { const o = job.onset || 0, f = Math.max(.1, job.dur - o) / Math.max(.1, job.tl[job.tl.length - 1].e - o); for (const x of job.tl) { x.s = o + (x.s - o) * f; x.e = o + (x.e - o) * f; } }
      addUsage(text.length, 'cartesia'); bump('cartesia', 'frasi'); bump('cartesia', 'caratteri', text.length);
      dbg('tts', `Cartesia: frase completa in ${Math.round(performance.now() - t0)} ms (${job.dur.toFixed(1)} s di audio)`, vc);
      if (cache) { try { await cache.put(key, new Response(JSON.stringify({ pcm: bytesB64(job.raw), tl: job.tl }), { headers: { 'content-type': 'application/json' } })); } catch {} }
    } catch (err) {
      if (!job.chunks.length) job.err = err.name === 'AbortError' && gen === speakGen ? new Error('Cartesia non risponde') : err;
      if (job.err && gen === speakGen) usageErr('cartesia', job.err.message);
      else warn('tts', 'stream Cartesia interrotto a metà', err.message);
    } finally { clearTimeout(timer); job.done = true; notify(); }
  })();
  return job;
}
function updateCaInfo() {
  const out = $('caOut'); if (!out) return;
  out.className = 'hint';
  out.textContent = `Oggi: ${usedToday('cartesia')} caratteri` + (S.caCap ? ` su ${S.caCap}` : '') + ' (1 credito per carattere). Oltre il limite, o se Cartesia non risponde, Kairos usa la voce del dispositivo.';
}
let caVoices = store.get('kairos.caVoices', []);
function fillCaPick() {
  const all = [...caVoices];
  if (S.caVoice && !all.some(v => v[0] === S.caVoice)) all.unshift([S.caVoice, 'Voce scelta (' + S.caVoice.slice(0, 8) + '…)']);
  $('sCaPick').innerHTML = (all.length ? '' : '<option value="">— premi "Carica le voci italiane" —</option>') +
    all.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('') + (all.length ? '<option value="">Altra (scrivi l\'ID)</option>' : '');
  $('sCaPick').value = all.some(v => v[0] === S.caVoice) ? S.caVoice : '';
}
async function loadCaVoices(quiet) {
  const out = $('caOut');
  if (!hasKey('cartesia')) { if (!quiet) { out.className = 'hint bad'; out.textContent = 'Inserisci prima la chiave API di Cartesia.'; } return; }
  out.className = 'hint'; out.textContent = 'Carico le voci italiane…';
  try {
    const lang = (S.lang || 'it').slice(0, 2).toLowerCase(), list = [];
    let url = `${CA_BASE}/voices?language=${lang}&limit=100`;
    for (let page = 0; url && page < 5; page++) {
      const r = await apiFetch(url, { headers: caHeaders() });
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'chiave non valida' : 'errore ' + r.status);
      const d = await r.json(), arr = Array.isArray(d) ? d : d.data || d.voices || [];
      list.push(...arr);
      const last = arr[arr.length - 1]?.id;
      url = !Array.isArray(d) && d.has_more && last ? `${CA_BASE}/voices?language=${lang}&limit=100&starting_after=${encodeURIComponent(last)}` : '';
    }
    const mine = list.filter(v => v?.id && (!v.language || String(v.language).toLowerCase().startsWith(lang)));
    caVoices = mine.map(v => [v.id, v.name + (v.description ? ' · ' + String(v.description).slice(0, 50) : '')]);
    store.set('kairos.caVoices', caVoices);
    if (!S.caVoice && caVoices.length) { S.caVoice = caVoices[0][0]; save(); f.caVoice.value = S.caVoice; }
    fillCaPick();
    out.className = caVoices.length ? 'hint ok' : 'hint bad';
    out.textContent = caVoices.length ? `Trovate ${caVoices.length} voci in italiano.` : 'Nessuna voce in italiano trovata: incolla l\'ID di una voce dalla libreria di Cartesia.';
  } catch (err) { out.className = 'hint bad'; out.textContent = 'Non riesco a leggere le voci: ' + err.message + '. Puoi comunque incollare l\'ID voce.'; }
}

/* ---------- Google Gemini TTS: voce realistica con il piano GRATUITO di Google AI Studio ----------
   Chiave gratuita su aistudio.google.com (la stessa del "cervello" Gemini, se lo usi; anche dal server delle chiavi).
   - Modello: con «automatico» Kairos chiede a Google quali modelli TTS ci sono e sceglie il migliore che il piano
     gratuito permette (Flash, versione più alta); se l'elenco non arriva usa gemini-2.5-flash-preview-tts.
   - Testo: a Gemini si manda solo la frase, così com'è (nessuna istruzione di stile, che a volte veniva letta ad alta voce).
   - Il piano gratuito concede POCHE richieste al minuto: le frasi di una risposta vengono unite (la prima parte da
     sola, per partire presto, il resto in una richiesta sola: vedi "merge" in makeSpeaker), gli audio si riusano
     dalla cache e, se Google risponde «quota esaurita» (429), Kairos usa la voce del dispositivo finché la quota
     non torna (il tempo lo dice Google) e poi riprova da solo.
   - L'audio è PCM a 24 kHz, in streaming quando il modello lo permette; il labiale è stimato dal testo e
     adattato alla durata vera dell'audio. */
const GM_SR = 24000, GM_FALLBACK = 'gemini-2.5-flash-preview-tts';
const gm = { coolUntil: 0, models: store.get('kairos.gmModels', null), pick: '', noStream: false };
const GM_VOICES = [
  ['Puck', 'Puck · maschile, allegra e vivace'], ['Fenrir', 'Fenrir · maschile, eccitabile'], ['Charon', 'Charon · maschile, informativa'],
  ['Orus', 'Orus · maschile, decisa'], ['Achird', 'Achird · maschile, amichevole'], ['Zubenelgenubi', 'Zubenelgenubi · maschile, informale'],
  ['Sadachbia', 'Sadachbia · maschile, vivace'], ['Algenib', 'Algenib · maschile, roca'], ['Iapetus', 'Iapetus · maschile, chiara'],
  ['Umbriel', 'Umbriel · maschile, rilassata'], ['Enceladus', 'Enceladus · maschile, sussurrata'], ['Gacrux', 'Gacrux · matura'],
  ['Kore', 'Kore · femminile, decisa'], ['Zephyr', 'Zephyr · femminile, luminosa'], ['Leda', 'Leda · femminile, giovane'],
  ['Aoede', 'Aoede · femminile, ariosa'], ['Laomedeia', 'Laomedeia · femminile, allegra'], ['Autonoe', 'Autonoe · femminile, brillante'],
  ['Callirrhoe', 'Callirrhoe · femminile, tranquilla'], ['Despina', 'Despina · femminile, morbida'], ['Erinome', 'Erinome · femminile, nitida'],
  ['Achernar', 'Achernar · femminile, dolce'], ['Vindemiatrix', 'Vindemiatrix · femminile, gentile'], ['Sulafat', 'Sulafat · femminile, calda'],
  ['Pulcherrima', 'Pulcherrima · diretta'], ['Algieba', 'Algieba · morbida'], ['Alnilam', 'Alnilam · decisa'], ['Schedar', 'Schedar · equilibrata'],
  ['Rasalgethi', 'Rasalgethi · informativa'], ['Sadaltager', 'Sadaltager · competente']
];
const gmHeaders = () => ({ 'x-goog-api-key': gemKey(), 'content-type': 'application/json' });
// il modello migliore tra quelli che ci sono: Flash (gratis) prima di Pro, versione più alta, stabile prima di preview
function gmBest(list) {
  const score = (n) => { const v = +(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] || 0); return v * 10 + (/flash/.test(n) ? 5 : 0) - (/pro/.test(n) ? 20 : 0) - (/lite/.test(n) ? 2 : 0) - (/preview|exp/.test(n) ? 1 : 0); };
  return [...(list || [])].sort((a, b) => score(b) - score(a))[0] || '';
}
async function gmLoadModels(quiet) {
  try {
    const list = []; let tok = '';
    for (let page = 0; page < 4; page++) {
      const r = await apiFetch(`${GEM_BASE}/models?pageSize=200${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`, { headers: gmHeaders(), signal: AbortSignal.timeout?.(8000) });
      if (!r.ok) throw new Error(r.status === 400 || r.status === 401 || r.status === 403 ? 'chiave non valida' : 'errore ' + r.status);
      const d = await r.json();
      for (const m of d.models || []) if (/tts/i.test(m.name) && (m.supportedGenerationMethods || []).includes('generateContent')) list.push(String(m.name).replace(/^models\//, ''));
      tok = d.nextPageToken || ''; if (!tok) break;
    }
    gm.models = { t: Date.now(), list }; gm.pick = ''; store.set('kairos.gmModels', gm.models);
    dbg('tts', 'modelli Gemini TTS disponibili', list);
    fillGmModels();
    return list;
  } catch (err) { if (!quiet) throw err; warn('tts', 'non riesco a leggere i modelli Gemini TTS', err.message); return null; }
}
async function gmModel() {
  if (S.gmModel && S.gmModel !== 'auto') return S.gmModel;
  if (gm.pick) return gm.pick;
  if (!gm.models?.list?.length || Date.now() - gm.models.t > 3 * 864e5) await gmLoadModels(true);
  gm.pick = gmBest(gm.models?.list) || GM_FALLBACK;
  return gm.pick;
}
// "quota esaurita": niente voce Gemini per il tempo che dice Google (se non lo dice, un minuto; un'ora se è la quota del giorno)
function gmCooldown(msg, d) {
  const delay = (d?.error?.details || []).map(x => x.retryDelay).find(Boolean);
  let ms = delay ? parseFloat(delay) * 1000 : 60000;
  if (/per ?day|perday|daily/i.test(msg + JSON.stringify(d || {}))) ms = Math.max(ms, 3600000);
  gm.coolUntil = Date.now() + clamp(ms || 60000, 15000, 6 * 3600000);
  warn('tts', 'Gemini: quota esaurita, uso la voce del dispositivo', { per_secondi: Math.round((gm.coolUntil - Date.now()) / 1000) });
}
// a Gemini va SOLO la frase, così com'è: nessuna istruzione di stile o di emozione davanti,
// perché il modello a volte la leggeva ad alta voce ("Say in Italian, cheerfully: …").
// Il tono lo ricava da sé dal testo (punteggiatura, parole).
function geminiJob(text, emo, i, gen, loud, vo) {   // vo: voce diversa da quella impostata (simposio)
  const VOICE = vo || S.gmVoice;
  const job = { sr: GM_SR, chunks: [], raw: [], tl: estTimeline(text, 1), est: true, wEnd: 0, dur: 0, carry: null, done: false, err: null, onData: null };
  let readyRes; job.ready = new Promise(r => readyRes = r);
  const notify = () => { if (job.chunks.length || job.done) readyRes(job); job.onData?.(); };
  job.finished = (async () => {
    const t0 = performance.now();
    let cache = null, timer = 0, model = '';
    const ctrl = new AbortController();
    const guard = (ms) => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), ms); };
    try {
      model = await gmModel();
      // gm2: gli audio della vecchia versione (gm1) potevano contenere l'istruzione detta a voce
      const key = `https://kairos-tts.local/gm2/${model}/${VOICE}/${fnv(text)}-${text.length}`;
      if (S.gmCache && 'caches' in window) {
        try {
          cache = await caches.open('kairos-tts');
          const hit = await cache.match(key);
          if (hit) {
            const d = await hit.json();
            pushPcm(job, new Uint8Array(b64buf(d.pcm)));
            job.tl.length = 0; job.tl.push(...d.tl); job.est = false;
            dbg('tts', 'Gemini dalla cache (0 richieste)', text.slice(0, 40)); bump('gemini', 'voce dalla cache');
            return;
          }
        } catch {}
      }
      const take = (j) => {
        if (j?.error) { const e = new Error(`Gemini ${j.error.code || ''}: ${j.error.message || 'errore'}`); e.data = j; e.status = j.error.code; throw e; }
        const had = job.chunks.length;
        for (const c of j?.candidates || []) for (const p of c.content?.parts || []) {
          const d = p.inlineData || p.inline_data;
          if (d?.data) { const r = /rate=(\d+)/.exec(d.mimeType || d.mime_type || ''); if (r && !had && !job.chunks.length) job.sr = +r[1]; pushPcm(job, new Uint8Array(b64buf(d.data))); }
        }
        if (!had && job.chunks.length) dbg('tts', `Gemini: primo audio dopo ${Math.round(performance.now() - t0)} ms`, text.slice(0, 40));
        notify();
      };
      for (let attempt = 0; attempt < 1 && !job.chunks.length; attempt++) {
        const body = { contents: [{ role: 'user', parts: [{ text }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } } };
        const stream = !gm.noStream;
        guard(20000);
        const res = await apiFetch(`${GEM_BASE}/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
          { method: 'POST', headers: gmHeaders(), body: JSON.stringify(body), signal: ctrl.signal });
        if (!res.ok) {
          let d = null; try { d = await res.json(); } catch {}
          const msg = d?.error?.message || res.statusText;
          if (res.status === 429) { gmCooldown(msg, d); voiceQuota.gemini = gm.coolUntil; store.set('kairos.voiceQuota', voiceQuota); throw new Error(`Gemini: quota gratuita esaurita per ora (${String(msg).slice(0, 80)})`); }
          // streaming non accettato da questo modello: da qui in poi una richiesta normale
          if (stream && (res.status === 400 || res.status === 404) && !/api key|voice|not found for api version/i.test(msg)) { gm.noStream = true; attempt--; dbg('tts', 'Gemini: niente streaming per questo modello', msg); continue; }
          if (res.status === 404 && S.gmModel === 'auto') { gm.pick = ''; gm.models = null; store.set('kairos.gmModels', null); }
          quotaCheck('gemini', res.status, msg);
          throw new Error(`Gemini ${res.status}: ${msg}`);
        }
        if (stream) {
          const reader = res.body.getReader(), dec = new TextDecoder();
          let buf = '';
          for (;;) {
            if (gen !== speakGen) { ctrl.abort(); return; }
            const { value, done } = await reader.read();
            if (done) break;
            guard(15000);
            buf += dec.decode(value, { stream: true });
            let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (line.startsWith('data:')) take(parseJ(line.slice(5).trim())); }
          }
          if (buf.trim().startsWith('data:')) take(parseJ(buf.trim().slice(5).trim()));
        } else {
          const d = await res.json();
          if (gen !== speakGen) return;
          take(d);
        }
      }
      if (!job.chunks.length) throw new Error('Gemini non ha mandato audio');
      if (job.est && job.tl.length) { const o = job.onset || 0, f = Math.max(.1, job.dur - o) / Math.max(.1, job.tl[job.tl.length - 1].e - o); for (const x of job.tl) { x.s = o + (x.s - o) * f; x.e = o + (x.e - o) * f; } }
      job.est = false;
      addUsage(text.length, 'gemini'); bump('gemini', 'frasi voce'); bump('gemini', 'caratteri voce', text.length);
      dbg('tts', `Gemini: audio completo in ${Math.round(performance.now() - t0)} ms (${job.dur.toFixed(1)} s)`, { modello: model, voce: VOICE });
      if (cache) { try { await cache.put(key, new Response(JSON.stringify({ pcm: bytesB64(job.raw), tl: job.tl }), { headers: { 'content-type': 'application/json' } })); } catch {} }
    } catch (err) {
      if (!job.chunks.length) job.err = err.name === 'AbortError' && gen === speakGen ? new Error('Gemini non risponde') : err;
      if (job.err && gen === speakGen) usageErr('gemini', job.err.message);
      else if (job.chunks.length) warn('tts', 'stream Gemini interrotto a metà', err.message);
    } finally { clearTimeout(timer); job.done = true; notify(); }
  })();
  return job;
}
function updateGmInfo() {
  const out = $('gmOut'); if (!out) return;
  out.className = 'hint';
  const model = S.gmModel !== 'auto' ? S.gmModel : gm.pick || gmBest(gm.models?.list) || GM_FALLBACK;
  out.textContent = `Oggi: ${usedToday('gemini')} caratteri` + (S.gmCap ? ` su ${S.gmCap}` : '') + ` · modello ${model}.` +
    (Date.now() < gm.coolUntil ? ` Quota gratuita esaurita: voce del dispositivo per altri ${Math.ceil((gm.coolUntil - Date.now()) / 60000)} min.` : '') +
    ' Se la quota finisce o Gemini non risponde, Kairos usa la voce del dispositivo e poi riprova da solo.';
}
function fillGmPick() {
  const sel = $('sGmVoice'); if (!sel) return;
  sel.innerHTML = GM_VOICES.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('');
  sel.value = S.gmVoice;
}
function fillGmModels() {
  const sel = $('sGmModel'); if (!sel) return;
  const list = [...new Set([...(gm.models?.list || []), ...(S.gmModel !== 'auto' ? [S.gmModel] : [])])];
  sel.innerHTML = '<option value="auto">Automatico (il migliore gratuito)</option>' + list.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
  sel.value = S.gmModel || 'auto';
}
