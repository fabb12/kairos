/* Kairos — Suoni nella voce, voce del dispositivo e riproduzione delle frasi.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- emozioni nella voce ----------
   Il modello mette nel testo dei suoni non verbali ([ride], [sospira], [sbuffa]…) e ogni motore li rende a modo suo:
   - Cartesia Sonic-3: risata vera ([laughter]); gli altri suoni come interiezioni pronunciate
   - ElevenLabs v3: tag audio veri ([laughs], [sighs], [crying], [gasps]…)
   - ElevenLabs Flash/Multilingual e voce del dispositivo: interiezioni ("Ah ah ah!", "Pff!", "Ahh…")
   Anche le risate scritte dal modello ("ahahah") diventano una risata vera. In più tono, velocità e volume
   cambiano con l'emozione della frase (voce del dispositivo e Cartesia) e il volto ride o piange insieme alla voce. */
const SOUNDS = {
  ride:       { txt: 'Ah ah ah!', el3: '[laughs]',          ca3: '[laughter]', face: 'ridi' },
  risatina:   { txt: 'Eh eh.',    el3: '[chuckles]',        ca3: '[laughter]' },
  sospira:    { txt: 'Ahh…',      el3: '[sighs]' },
  sbuffa:     { txt: 'Pff!',      el3: '[exhales sharply]' },
  piange:     { txt: 'Uh uh uh…', el3: '[crying]',          face: 'piangi' },
  sorpresa:   { txt: 'Oh!',       el3: '[gasps]' },
  schiarisce: { txt: 'Ehm.',      el3: '[clears throat]' },
  sbadiglia:  { txt: 'Aaah…',     el3: '[yawns]',           yawn: true },
  sussurra:   { txt: '',          el3: '[whispers]' },
  urla:       { txt: '',          el3: '[shouting]',        face: 'urla' }
};
const SOUND_ALIAS = { risata: 'ride', ridere: 'ride', ridi: 'ride', laugh: 'ride', laughs: 'ride', laughter: 'ride', ahah: 'ride', haha: 'ride', rido: 'ride',
  ridacchia: 'risatina', chuckle: 'risatina', chuckles: 'risatina', sorriso: 'risatina', sospiro: 'sospira', sigh: 'sospira', sighs: 'sospira',
  sbuffo: 'sbuffa', scoffs: 'sbuffa', pianto: 'piange', piangere: 'piange', singhiozzo: 'piange', singhiozza: 'piange', cry: 'piange', crying: 'piange', sobs: 'piange',
  gasp: 'sorpresa', gasps: 'sorpresa', stupore: 'sorpresa', sussulto: 'sorpresa', ehm: 'schiarisce', tossisce: 'schiarisce', tosse: 'schiarisce',
  sbadiglio: 'sbadiglia', yawn: 'sbadiglia', yawns: 'sbadiglia', sussurro: 'sussurra', whispers: 'sussurra', bisbiglia: 'sussurra', urlo: 'urla', grida: 'urla', shouting: 'urla', shouts: 'urla' };
const soundOf = (tag) => {
  const m = /^\[\s*(?:suono\s*[:=]\s*)?([a-zà-ù]+)\s*\]$/i.exec(tag); if (!m) return null;
  const k = m[1].toLowerCase(); return SOUNDS[k] ? k : SOUND_ALIAS[k] || null;
};
const MK = (n) => '' + n + '', MK_RX = /(\w+)/g;
// suoni nel testo → segnaposto invisibili (le parentesi verrebbero tolte) + risate scritte → risata vera
function markSounds(t) {
  return t.replace(/\[[^\]]{1,24}\]/g, (x) => { const s = soundOf(x); return s ? MK(s) : x; })
    .replace(/(^|[\s,.!?…(])(?:a?h?ah(?:ah)+h?|ah ah(?: ah)*|ha ?ha(?: ?ha)+|hi ?hi(?: ?hi)+|ih ih(?: ih)*)[!.…,]*(?=$|[\s,.!?…)])/gi, (_, p) => p + MK('ride'))
    .replace(/(^|[\s,.!?…(])(?:eh eh(?: eh)*|eheh(?:eh)*|he ?he(?: ?he)*)[!.…,]*(?=$|[\s,.!?…)])/gi, (_, p) => p + MK('risatina'));
}
const stripSounds = (t) => t.replace(MK_RX, ' ').replace(/\s+/g, ' ').replace(/^\s*[,.]\s*/, '').trim();
const soundsIn = (t) => [...t.matchAll(MK_RX)].map(m => m[1]);
/* intercalari senza vocali ("Mmh", "Mh mh", "Hmm", "Pff"): le voci italiane li leggono lettera per lettera
   ("emme emme acca"). Diventano un intercalare vero, seguito da una piccola pausa: "Uhm…" per la voce del
   dispositivo (che legge solo parole con le vocali), "Hmm…" per le voci cloud (che lo rendono come un mugolio).
   Non tocca "mm" dopo un numero (millimetri) né "m'" (m'ha). */
const HUM_W = String.raw`(?:m{3,}|m+h+m*|h+m+)`;
const HUM_RX = new RegExp(String.raw`(?<![\p{L}\p{N}'’])(${HUM_W}(?:[\s-]+${HUM_W})*)(?![\p{L}'’])(\s*)([.,!?…;:]*)`, 'giu');
function sayHums(t, engine) {
  const dev = engine === 'browser', w = dev ? 'uhm' : 'hmm';
  return t.replace(HUM_RX, (all, h, sp, punct, at) => {
    const n = Math.min(2, h.split(/[\s-]+/).length), cap = /^[A-Z]/.test(h);
    let out = Array.from({ length: n }, () => w).join(', ');
    if (cap) out = out[0].toUpperCase() + out.slice(1);
    // una pausa dopo l'intercalare, se non c'è già la punteggiatura
    const end = at + all.length >= t.length;
    return out + (punct || (end ? '…' : ',')) + (sp || punct ? ' ' : '');
  }).replace(/(^|[^\p{L}])p+f+(?![\p{L}])/giu, (_, p) => p + (dev || engine === 'cartesia' ? 'Uff' : 'Pff')).replace(/[ ]{2,}/g, ' ').trim();
}
// il testo da far pronunciare a questo motore
function sayText(t, engine) {
  if (!MK_RX.test(t)) return sayHums(t, engine);
  MK_RX.lastIndex = 0;
  const v3 = engine === 'eleven' && /v3/.test(S.elModel), ca3 = engine === 'cartesia' && !/sonic-2/.test(S.caModel) && !caPlain;
  return sayHums(t.replace(MK_RX, (_, n) => { const s = SOUNDS[n]; if (!s) return ' '; return ' ' + (v3 ? s.el3 : ca3 && s.ca3 ? s.ca3 : s.txt) + ' '; })
    .replace(/\s+/g, ' ').replace(/([!?.…\]])\s*,/g, '$1').trim(), engine);
}
// tono, velocità e volume per emozione (scalati con l'intensità)
const EMO_PROS = { felice: [1.04, 1.06], divertito: [1.07, 1.1], entusiasta: [1.12, 1.14], stupito: [1.05, 1.15], sorpreso: [1.06, 1.14], innamorato: [.95, 1.05, .9],
  triste: [.86, .88, .8], deluso: [.9, .92, .9], commosso: [.88, .95, .85], empatico: [.94, .98, .9], sereno: [.96, 1], assonnato: [.82, .9, .75], annoiato: [.88, .92, .85],
  arrabbiato: [1.08, .94], furioso: [1.15, .9], infastidito: [1.04, .96], spaventato: [1.15, 1.18], preoccupato: [1.03, 1.04, .9], imbarazzato: [.96, 1.04, .85],
  sarcastico: [.94, .96], scettico: [.95, .95], perplesso: [.97, 1.03], curioso: [1.02, 1.05], pensieroso: [.93, .98, .9],
  euforico: [1.12, 1.15], speranzoso: [1, 1.05], nostalgico: [.9, .96, .9], colpevole: [.92, .98, .85], determinato: [1.02, .96], compiaciuto: [.96, 1], sognante: [.9, 1.02, .9], sospettoso: [.95, .95] };
function emoProsody(emo, i) {
  const p = EMO_PROS[emo], k = clamp(i ?? .7, 0, 1);
  if (!p) return { r: 1, p: 1, v: 1 };
  return { r: 1 + (p[0] - 1) * k, p: 1 + (p[1] - 1) * k, v: 1 + ((p[2] ?? 1) - 1) * k };
}
// il volto ride, piange o sbadiglia insieme al suono
function soundFace(sounds) {
  for (const n of sounds) {
    const s = SOUNDS[n]; if (!s) continue;
    if (s.face && !act.kind) startAction(s.face);
    if (s.yawn) yawnStart = performance.now();
  }
}

/* ---------- voice ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

let cancelCur = null;   // interrompe ciò che sta suonando ora
// valori non validi (impostazione mancante) farebbero fallire speak() e la voce non partirebbe mai
const num = (v, d) => Number.isFinite(+v) && v !== '' && v != null ? +v : d;
const ttsRate = () => clamp(num(S.rate, 1.05) * (persona().rate || 1) * dlgPace(), .5, 2);   // dlgPace: più svelta nel dialogo tra Kairos
const ttsPitch = () => clamp(num(S.pitch, 1.25) * (persona().pitch || 1), .3, 2);

// una frase con la voce del dispositivo; risolve con true se è stata davvero pronunciata
function speakOne(text, onStart, emo, inten, loud) {
  return new Promise((resolve) => {
    if (!synth) { resolve(false); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = S.lang || 'it-IT'; const voice = pickVoice(); if (voice) u.voice = voice;
    const pr = emoProsody(emo, inten), rate = clamp(ttsRate() * pr.r, .5, 2); u.rate = rate; u.pitch = clamp(ttsPitch() * pr.p, .3, 2); u.volume = clamp(pr.v, .4, 1);
    if (loud) { u.volume = 1; u.pitch = clamp(u.pitch * 1.12, .3, 2); }   // urla: volume al massimo e voce più acuta e tesa
    let started = false, fin = false, wd = 0;
    const lead = ttsLead(), tok = ++lipTok, later = (fn) => setTimeout(() => { if (!fin && tok === lipTok) fn(); }, lead * 1000);
    const end = (ok, now) => {
      if (fin) return; fin = true; clearTimeout(wd); if (cancelCur === stop) cancelCur = null;
      // anche la fine viene segnalata in anticipo: la bocca si chiude quando l'audio è finito davvero
      const close = () => { if (tok === lipTok) { talking = false; lip.tl = null; } resolve(ok); };
      if (ok && !now && lead > 0) setTimeout(close, lead * 1000); else close();
    };
    const stop = () => end(started, true);
    cancelCur = stop;
    u.onstart = () => {
      if (fin) return;
      started = true; onStart();
      lip = { tl: null, t0: 0, clock: 'tts', k: 0 }; talking = true;   // bocca ferma finché la voce non esce
      later(() => lipFromText(text, 0, rate));
      // alcuni browser non chiamano mai onend: rete di sicurezza basata sulla durata stimata
      clearTimeout(wd); wd = setTimeout(() => { synth.cancel(); end(true); }, 3000 + text.length * 110 / rate);
    };
    u.onboundary = (e) => { if (started && (e.name === 'word' || !e.name) && e.charIndex != null) { const ci = e.charIndex; later(() => lipFromText(text, ci, rate)); } };
    u.onend = () => end(true);
    u.onerror = () => end(started, true);
    // nell'app Android la prima frase può tardare (il motore vocale si sta caricando): si aspetta di più
    // su iPhone la prima frase può tardare anche lei (carica la voce): stessa pazienza
    wd = setTimeout(() => { if (!started) { synth.cancel(); end(false); } }, window.KAIROS_APP || IOS ? 9000 : 3500);
    speakOne.u = u;   // Safari (e Chrome) perdono gli eventi se la frase non resta referenziata: onend non arrivava più
    synth.speak(u);
    if (synth.paused) synth.resume();   // Chrome a volte resta in pausa
  });
}
// senza voce: il testo compare come se lo stesse scrivendo, con la bocca che si muove
function typeOne(full, from) {
  return new Promise((res) => {
    let i = from; lip = { tl: null, t0: 0, clock: 'type', k: 0 }; talking = true; bubble.hidden = false; bubble.classList.remove('error');
    const fin = () => { clearInterval(typeTimer); talking = false; if (cancelCur === fin) cancelCur = null; res(); };
    cancelCur = fin;
    clearInterval(typeTimer);
    typeTimer = setInterval(() => { i += 2; bubble.textContent = full.slice(0, i); bubble.scrollTop = 1e6; if (i >= full.length) fin(); }, 30);
  });
}

/* coda di parlato: le frasi entrano man mano che arrivano dal modello ed escono in ordine.
   Con una voce cloud (ElevenLabs, Cartesia) l'audio di ogni frase viene richiesto subito (in parallelo) e suonato in ordine. */
function makeSpeaker(opts = {}) {
  const gen = speakGen, q = [];
  let closed = false, running = false, finished = false, shown = '', resolveDone, ttsBroken = false, elFailed = false;
  const done = new Promise(r => resolveDone = r);
  const alive = () => gen === speakGen;
  const finish = () => { if (finished) return; finished = true; talking = false; resolveDone(); };
  const useCloud = () => elFailed ? null : cloudEngine();
  // aprire il microfono (barge-in) cambia la modalità audio del telefono e per qualche centinaio di ms
  // l'uscita si interrompe: se non è già aperto (di solito lo apriamo mentre il modello pensa),
  // lo apriamo ora e aspettiamo che l'audio si assesti prima di far partire la voce
  async function settleMic() {
    if (opts.loud) return;
    if (bargeOn() && !barge.stream) {
      bargeWait = true;
      try { await Promise.race([bargeArm(), new Promise(res => setTimeout(res, 900))]); } finally { bargeWait = false; }
    }
    if (barge.stream && barge.openedAt) { const w = 450 - (performance.now() - barge.openedAt); if (w > 0) { bargeWait = true; try { await new Promise(res => setTimeout(res, w)); } finally { bargeWait = false; } } }
  }
  function begin(it) {
    if (it.started) return; it.started = true;
    opts.onFirst?.(); opts.onFirst = null;
    botSaid.text = (botSaid.text + ' ' + it.text).slice(-400); botSaid.t = Date.now();
    if (!opts.loud) bargeArm();
    setMood(it.emo, { i: opts.raw ? it.i : pI(it.i), temp: opts.temp, mix: it.mix });
    speechPlan(it.text, it.emo, it.jobP ? 1 : ttsRate());
    setPhase('speaking');
    if (it.sounds?.length) soundFace(it.sounds);
    shown += (shown ? ' ' : '') + it.text;
    if (opts.bubble !== false) { showBubble(shown); bubble.scrollTop = 1e6; }
  }
  async function play(it) {
    if (it.action) { opts.onFirst?.(); opts.onFirst = null; (opts.onAction || startAction)(it.action); return; }
    if (it.hand) { doHand(it.hand); return; }
    if (it.jobP) {
      await it.jobP;
      const r = await it.job.ready;
      if (!alive()) return;
      if (!r.err) {
        await settleMic();
        if (!alive()) return;
        begin(it);   // fumetto e faccia partono con la voce, non prima
        lip = { tl: null, t0: 0, clock: 'audio', k: 0 };   // bocca chiusa finché l'audio non esce davvero
        talking = true;
        await playStream(r, gen, opts.loud);
        talking = false;
        return;
      }
      if (!elFailed) { elFailed = true; voiceFallback(quotaOk(it.eng.id) ? `errore ${it.eng.name}: ${String(r.err.message || r.err).slice(0, 80)}` : cloudWhy()); }
      warn('tts', `${it.eng.name} non disponibile, uso la voce del dispositivo`, String(r.err.message || r.err));
    }
    if (S.tts && synth && !ttsBroken) {
      // anche la voce del dispositivo perdeva l'inizio: il microfono del barge-in si apriva quando la voce
      // era già partita (cambio di modalità audio a metà parola) e l'uscita audio poteva essere spenta
      await settleMic();
      bargeWait = true;
      try { await audioReady(); } finally { bargeWait = false; }
      if (!alive()) return;
      // l'espressione parte un istante prima della voce, così è già formata quando senti la frase
      setMood(it.emo, { i: opts.raw ? it.i : pI(it.i), temp: opts.temp, mix: it.mix });
      const ok = await speakOne(sayText(it.raw, 'browser'), () => begin(it), it.emo, opts.raw ? it.i : pI(it.i), opts.loud);
      if (ok || !alive()) return;
      ttsBroken = true;   // la voce del dispositivo non parte: per questo turno scriviamo e basta
      warn('tts', 'la voce del dispositivo non è partita: mostro solo il testo');
    }
    const from = shown.length;
    it.started = true; opts.onFirst?.(); opts.onFirst = null;
    botSaid.text = (botSaid.text + ' ' + it.text).slice(-400); botSaid.t = Date.now(); bargeArm();
    setMood(it.emo, { i: opts.raw ? it.i : pI(it.i), temp: opts.temp, mix: it.mix }); setPhase('speaking');
    speechPlan(it.text, it.emo, 1.2);
    shown += (shown ? ' ' : '') + it.text;
    if (opts.bubble !== false) await typeOne(shown, from);
    else { lip = { tl: null, t0: 0, clock: 'type', k: 0 }; talking = true; await new Promise(r => setTimeout(r, 400 + it.text.length * 45)); talking = false; }
    if (alive()) await new Promise(r => setTimeout(r, 120));
  }
  // al massimo 2 richieste alla voce cloud insieme: la frase che sta per suonare ha la precedenza
  // (e i piani gratuiti rifiutano troppe richieste in parallelo). Con le voci "merge" (Gemini) una sola alla volta,
  // e le frasi che arrivano nel frattempo si uniscono in una richiesta sola (vedi push)
  const elWait = []; let inflight = 0, openIt = null;
  function startJobs() {
    while (elWait.length && inflight < (elWait[0].eng.merge ? 1 : 2)) {
      const it = elWait.shift(); inflight++;
      if (openIt === it) openIt = null;   // la richiesta parte: da qui niente più frasi unite
      it.job = it.eng.job(sayText(it.raw, it.eng.id), it.emo, it.i, gen, opts.loud);
      it.job.finished.finally(() => { inflight--; startJobs(); });
      it.jobOk();
    }
  }
  async function run() {
    if (running) return; running = true;
    while (q.length && alive()) await play(q.shift());
    running = false;
    if (!alive() || closed) finish();
  }
  return {
    push(seg) {
      if (!alive() || finished) return;
      if (seg.action) { q.push({ action: seg.action }); run(); return; }
      if (seg.hand) { q.push({ hand: seg.hand }); run(); return; }
      const it = { ...seg };
      it.raw = it.text; it.text = stripSounds(it.text); it.sounds = soundsIn(it.raw);   // suoni nella voce, non nel fumetto
      if (!/[\p{L}\p{N}]/u.test(sayText(it.raw, 'browser'))) return;   // solo un suono senza parole (es. [sussurra]): niente da dire
      // l'utente ha chiesto una faccia precisa ("fai la faccia arrabbiata"): vince su tutto
      if (opts.forceEmo) { it.emo = opts.forceEmo; it.i = Math.max(it.i ?? .7, .85); }
      const c = useCloud();
      if (!c && !elFailed && S.tts && CLOUD[S.engine]) { elFailed = true; voiceFallback(cloudWhy()); }
      if (c) {
        if (c.cap() && usedToday(c.id) + it.text.length > c.cap()) {
          if (!elFailed) voiceFallback(`limite giornaliero ${c.name} raggiunto (${c.cap()} caratteri, si può alzare)`);
          elFailed = true;
        }
        else if (c.merge && openIt && openIt.eng === c && openIt.raw.length + it.raw.length < 700) {
          // la richiesta di prima è ancora in coda: questa frase va con lei (una richiesta invece di due)
          openIt.raw += ' ' + it.raw; openIt.text += ' ' + it.text; openIt.sounds.push(...it.sounds);
          return;
        }
        else { it.eng = c; it.jobP = new Promise(r => it.jobOk = r); elWait.push(it); startJobs(); if (c.merge && !it.job) openIt = it; }
      }
      q.push(it); run();
    },
    close() { closed = true; if (!running) finish(); },
    done,
    get spoke() { return !!shown; }
  };
}
// riproduce frasi già pronte (reazioni, prove voce)
function speakSegments(segs, opts = {}) {
  const spk = makeSpeaker(opts);
  segs.forEach(s => spk.push(s)); spk.close();
  return spk.done;
}
