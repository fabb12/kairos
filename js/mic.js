/* Kairos — Microfono: ascolto, rilevatore di voce, salute del microfono, interruzione vocale.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- microfono: ascolto robusto con riattivazione automatica ----------
   - ogni sessione di riconoscimento ha un numero: gli eventi delle sessioni vecchie vengono ignorati
   - fine del parlato rilevata in fretta (fine discorso + breve silenzio) per rispondere subito
   - sorveglianza: se il riconoscimento si blocca senza chiudersi, viene chiuso e riavviato
   - in conversazione (mani libere o schermo intero) dopo ogni risposta, silenzio o errore riprende ad ascoltare
   - fine del turno anche con rumore di fondo: conta solo quando arrivano parole NUOVE (il rumore che fa
     ripetere o ritoccare la trascrizione non tiene aperto l'ascolto), l'attesa si allunga se la frase è
     chiaramente a metà ("...e", "...perché") e, dove il browser lo permette, un rilevatore di voce con
     rumore di fondo adattivo capisce quando la TUA voce si è fermata anche se la stanza non è in silenzio */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, heard = '', heardConf = 0, reacting = false;
const mic = { want: false, gen: 0, silence: 0, wd: 0, cap: 0, restart: 0, errs: 0, lastErr: '', lastSpeech: Date.now(),
  sess: null, endAt: 0, dead: 0, unclear: 0, quietN: 0, saidAt: 0 };   // salute del microfono: vedi micHealth e micWatch
const micBtn = $('btnMic'), input = $('input');
// conversazione a voce: il microfono si riapre da solo dopo ogni risposta. Vale a schermo intero, con «mani libere» e,
// da quando parli con Kairos (scelta all'avvio, microfono o tocco), anche fuori dallo schermo intero (es. con la chat aperta).
// Nel simposio il microfono resta spento (micBlocked).
const convMode = () => !!SR && (S.hands || isFs() || mic.talk || dlg.on || dlg.calling || dlg.pairing);
function cleanupRec() {
  clearTimeout(mic.silence); clearTimeout(mic.wd); clearTimeout(mic.cap);
  vadClose();
  listening = false; rec = null; micBtn.classList.remove('on'); mic.endAt = Date.now();
  if (phase === 'listening') setPhase('idle');
}
function abortListening() {
  if (!listening && !rec) return;
  const r = rec; mic.gen++; cleanupRec();
  try { r?.abort(); } catch {}
  if (youSaid.textContent === 'Ti ascolto…') youSaid.textContent = '';
  if (mood === 'ascolto') setMood(base, { i: baseI });
}
// simposio aperto: il microfono resta spento (sentirebbe le voci degli esperti e interferirebbe); symClose lo riaccende se serve
const micBlocked = () => typeof sym !== 'undefined' && !!sym.open;
function startListening() {
  if (micBlocked()) return false;
  if (!SR) { toast('Il riconoscimento vocale non è disponibile in questo browser (prova Chrome o Safari).'); return false; }
  if (listening || busy || reacting || document.hidden) return false;
  if (fisHolds()) return false;   // dialogo tra Kairos: ora il microfono ascolta i fischi del collega
  clearTimeout(mic.restart);
  bargeDisarm('inizio ascolto');
  stopSpeech();
  const gen = ++mic.gen, alive = () => gen === mic.gen && listening;
  let r;
  try { r = new SR(); } catch { return false; }
  rec = r; r.lang = S.lang || 'it-IT'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  heard = ''; heardConf = 0; mic.lastErr = '';
  const sess = mic.sess = { t0: Date.now(), audio: false, speech: false };   // il browser riceve audio? sente una voce?
  dbg('mic', 'ascolto avviato');
  listening = true; micBtn.classList.add('on'); setPhase('listening');
  setMood('ascolto', { temp: 1e9 }); youSaid.textContent = 'Ti ascolto…';
  const finishSoon = (ms) => { clearTimeout(mic.silence); mic.silence = setTimeout(() => alive() && endCheck(), ms); };
  const guard = (ms) => { clearTimeout(mic.wd); mic.wd = setTimeout(() => { if (alive()) finishRec(); }, ms); };
  // progresso del parlato: solo parole nuove (o una parola che si allunga) contano, il resto è rumore
  let maxWords = 0, maxLen = 0, lastGrow = 0, firstWord = 0, extended = 0;
  // il timer di fine turno è scaduto: se il rilevatore di voce sente che stai ancora parlando aspettiamo un po'
  const endCheck = () => {
    const now = Date.now();
    if (vad.live && vad.speaking && now - vad.lastVoice < 300 && extended < 1500 && now - firstWord < END.cap) {
      extended += 250; finishSoon(250); return;
    }
    dbg('mic', 'fine del parlato', { dopo: now - lastGrow, vad: vad.live ? (vad.heard ? 'voce finita' : 'nessuna voce') : 'off' });
    finishRec();
  };
  mic.onVadEnd = () => {   // il rilevatore di voce: la tua voce si è fermata (anche se il rumore continua)
    if (!alive() || !maxWords || Date.now() - lastGrow < END.vadGap) return;
    dbg('mic', 'fine del parlato (voce ferma)', { parole: maxWords });
    finishRec();
  };
  guard(5000);   // se non parte entro 5 s, lo chiudiamo e riproviamo
  r.onstart = () => { if (alive()) { mic.errs = 0; guard(15000); vadOpen(gen); } };
  r.onaudiostart = () => { if (alive()) sess.audio = true; };
  r.onsoundstart = () => { if (alive()) { sess.audio = true; micLvl.v = Math.max(micLvl.v, .35); } };
  r.onspeechstart = () => { if (alive()) { sess.audio = sess.speech = true; micLvl.v = Math.max(micLvl.v, .6); activity(); } };
  r.onresult = (e) => {
    if (!alive()) return;
    let txt = '', conf = 1, fin = false;
    for (let k = 0; k < e.results.length; k++) {
      const a = e.results[k][0]; txt += a.transcript;
      if (e.results[k].isFinal) { fin = true; if (a.confidence > 0) conf = Math.min(conf, a.confidence); }
    }
    heardConf = fin ? conf : 0;
    heard = txt; youSaid.textContent = txt;
    if (e.results[e.results.length - 1].isFinal && txt.trim()) { commit(); return; }   // risultato definitivo: si risponde subito
    const n = normSpeech(txt), words = n ? n.split(' ').length : 0, now = Date.now();
    if (words > maxWords || n.length > maxLen + 2) {
      // parole nuove: stai ancora parlando
      maxWords = Math.max(maxWords, words); maxLen = Math.max(maxLen, n.length); lastGrow = now; extended = 0;
      micLvl.v = 1; mic.lastSpeech = now; activity();
      if (!firstWord && words) { firstWord = now; clearTimeout(mic.cap); mic.cap = setTimeout(() => { if (alive()) { dbg('mic', 'turno troppo lungo: chiudo'); finishRec(); } }, END.cap); }
      finishSoon(endDelay(n, words));   // se smetti di parlare chiudiamo noi, senza aspettare il timeout del browser
      guard(12000);
    }
    // nessuna parola nuova (rumore, ritocchi della trascrizione): il conto alla rovescia NON riparte
  };
  r.onspeechend = () => { if (alive()) finishSoon(heard.trim() ? 250 : 800); };
  r.onerror = (e) => {
    if (gen !== mic.gen) return;
    mic.lastErr = e.error;
    if (e.error !== 'no-speech' && e.error !== 'aborted') warn('mic', 'errore del riconoscimento vocale', e.error + (e.message ? ` (${e.message})` : ''));
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { mic.want = false; if (window.KAIROS_APP) { toast('Permesso microfono negato: abilitalo nelle impostazioni dell\'app.'); try { KairosAndroid.openSettings(); } catch {} } else toast('Permesso microfono negato: abilitalo nelle impostazioni del browser.'); }
    if (e.error === 'audio-capture' && fis.stream) { fis.broken = true; fisClose(); warn('fischio', 'il microfono non regge due ascolti insieme: ascolto dei fischi disattivato'); }
    if (e.error === 'audio-capture' && vad.used) { vad.broken = true; vadClose(); warn('vad', 'il microfono non regge due ascolti insieme: rilevatore di voce disattivato'); }
    else if (e.error === 'network' || e.error === 'audio-capture') { mic.errs++; if (mic.errs === 1 || mic.errs % 5 === 0) toast(e.error === 'network' ? (window.KAIROS_APP ? `Il riconoscimento vocale del telefono non risponde${e.message ? ' (' + e.message + ')' : ''}: riprovo. Se continua, aggiorna l'app Google dal Play Store.` : 'Il riconoscimento vocale non raggiunge la rete: riprovo.') : 'Il microfono è occupato: riprovo.'); }
  };
  r.onend = () => { if (gen === mic.gen) ended(); };
  audioForMic();   // iPhone: l'audio era in modalità "riproduzione", il riconoscimento vuole il microfono
  try { r.start(); }
  catch { mic.lastErr = 'start'; mic.errs++; ended(); return false; }
  return true;
}
/* fine del turno: quanto aspettare dopo l'ultima parola nuova */
const END = { base: 750, short: 1000, open: 1500, cap: 20000, vadGap: 350 };
const OPEN_END = new Set(('e ed o oppure ma però che perché perche cioè cioe quindi allora poi se come quando mentre di a da in con su per tra fra ' +
  'il lo la i gli le un uno una del dello della dei degli delle al allo alla ai agli alle dal dalla nel nella sul sulla col mio mia tuo tua suo sua non anche ' +
  'and or but the a an of to with for in on that because if so my your').split(' '));
const normSpeech = (t) => (t || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
function endDelay(n, words) {
  if (dlg.on) return 1200;   // tra le frasi dell'altro Kairos ci sono pause brevi: non rispondergli a metà
  const last = n.split(' ').pop();
  if (OPEN_END.has(last)) return END.open;      // frase chiaramente a metà: lasciamo il tempo di continuare
  if (words <= 2) return END.short;              // "Ehi Kairos…": spesso segue una pausa prima della domanda
  return END.base;
}

/* ---------- rilevatore di voce (VAD) durante l'ascolto ----------
   Misura l'energia nella banda della voce (250-3800 Hz) e la confronta con il rumore di fondo, stimato di
   continuo: un rumore costante (ventola, traffico, musica bassa) alza la soglia e smette di contare come voce.
   Quando la tua voce resta sotto soglia per un attimo, il turno si chiude anche se la stanza non tace.
   Su Android e iPhone il microfono non può essere aperto due volte insieme: lì resta solo la fine "a parole". */
const vad = { stream: null, src: null, an: null, buf: null, timer: 0, gen: 0, floor: 0, t0: 0, above: 0, last: 0,
  speaking: false, heard: false, lastVoice: 0, live: false, used: false, broken: false };
const vadOk = () => !vad.broken && !IOS && !/Android/i.test(navigator.userAgent) && !!navigator.mediaDevices?.getUserMedia;
async function vadOpen(gen) {
  if (!vadOk() || vad.stream) return;
  const g = ++vad.gen;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (g !== vad.gen || gen !== mic.gen || !listening) { stream.getTracks().forEach(t => t.stop()); return; }
    ensureAudio();
    if (!actx || actx.state !== 'running') { stream.getTracks().forEach(t => t.stop()); return; }
    const an = actx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .2;
    const src = actx.createMediaStreamSource(stream); src.connect(an);   // NON collegato alle casse
    const now = performance.now();
    Object.assign(vad, { stream, src, an, buf: new Float32Array(an.frequencyBinCount), floor: 0, t0: now, last: now, above: 0,
      speaking: false, heard: false, lastVoice: 0, live: false, used: true });
    vad.timer = setInterval(vadTick, 40);
  } catch (err) { vad.broken = true; warn('vad', 'rilevatore di voce non disponibile', err.name || err.message); }
}
function vadClose() {
  vad.gen++; clearInterval(vad.timer); vad.timer = 0; vad.live = false; vad.speaking = false;
  if (!vad.stream) return;
  try { vad.src?.disconnect(); } catch {}
  vad.stream.getTracks().forEach(t => t.stop());
  vad.stream = vad.src = vad.an = null;
}
function vadTick() {
  if (!listening || !vad.an) return vadClose();
  const now = performance.now(), dt = now - vad.last; vad.last = now;
  vad.an.getFloatFrequencyData(vad.buf);
  const hz = actx.sampleRate / vad.an.fftSize, b0 = Math.max(1, Math.round(250 / hz)), b1 = Math.min(vad.buf.length - 1, Math.round(3800 / hz));
  let e = 0; for (let i = b0; i <= b1; i++) e += 10 ** (vad.buf[i] / 10);
  e /= (b1 - b0 + 1);
  if (!isFinite(e) || e <= 0) return;            // nessun dato (audio sospeso)
  if (!vad.floor) vad.floor = e;
  // i primi 300 ms misurano il rumore di fondo; poi il fondo scende in fretta e sale piano (rumori costanti)
  if (now - vad.t0 < 300) { vad.floor = Math.min(vad.floor, e); return; }
  vad.live = true;
  const r = e / vad.floor;
  if (r < 2.5) vad.floor = lerp(vad.floor, e, e < vad.floor ? .25 : .03);
  else vad.floor = lerp(vad.floor, e, .002);     // anche un rumore forte ma costante, col tempo, diventa "fondo"
  micLvl.v = Math.max(micLvl.v, clamp(Math.log10(r) / 1.6, 0, 1));
  if (r > 5) { vad.above += dt; if (vad.above >= 90 && !vad.speaking) { vad.speaking = true; vad.heard = true; } }
  else vad.above = Math.max(0, vad.above - dt);
  if (vad.speaking && r > 2.5) vad.lastVoice = Date.now();
  // la voce è sotto soglia da abbastanza: fine del parlato
  if (vad.speaking && Date.now() - vad.lastVoice > 550) { vad.speaking = false; mic.onVadEnd?.(); }
}

// chiede al riconoscimento di chiudersi (arriva il risultato finale e poi onend); se non succede, chiudiamo noi
function finishRec() {
  const gen = mic.gen;
  try { rec?.stop(); } catch {}
  clearTimeout(mic.wd);
  mic.wd = setTimeout(() => { if (gen === mic.gen && listening) { try { rec?.abort(); } catch {} ended(); } }, 1200);
}
function commit() {
  const txt = heard.trim(), r = rec;
  mic.gen++; cleanupRec();
  try { r?.abort(); } catch {}
  voiceInput(txt, heardConf, '');
}
function ended() {
  const txt = heard.trim(), err = mic.lastErr;
  mic.gen++; cleanupRec();
  voiceInput(txt, heardConf, err);
}
// quello che è stato sentito va al modello solo se è un discorso vero: niente rumore, intercalari o eco
function voiceInput(txt, conf, err) {
  const why = txt ? speechCheck(txt, conf) : '';
  micHealth(txt, !!txt && !why, err);
  if (txt && !why) { dbg('stt', 'trascrizione', { txt, conf: +(conf || 0).toFixed(2) }); send(txt); return; }
  if (txt) dbg('stt', 'scartata: ' + why, txt);
  else if (err && err !== 'aborted') dbg('stt', 'nessuna parola', err);
  if (youSaid.textContent === 'Ti ascolto…' || (txt && youSaid.textContent === txt)) youSaid.textContent = '';
  if (mood === 'ascolto') setMood(base, { i: baseI });
  scheduleRelisten(err);
}
// stai scrivendo nella chat: il microfono aspetta (riparte dopo la risposta o quando svuoti la casella)
const typing = () => document.activeElement === input && !!input.value.trim();
function scheduleRelisten(err = '') {
  clearTimeout(mic.restart);
  if (!mic.want || !convMode() || micBlocked()) return;
  // dopo aver parlato, senza barge-in, aspettiamo che la coda della voce (e il suo eco) si spenga
  const delay = err === 'network' || err === 'audio-capture' || err === 'start' ? Math.min(10000, 800 * 2 ** Math.min(mic.errs, 4))
    : err === 'aborted' ? 500 : err === 'spoke' ? (S.bargeIn ? 150 : 450) : 120;
  // il microfono si chiude subito senza sentire nulla: non lo riapriamo a raffica (sul telefono ogni volta suona)
  const wait = mic.dead >= 3 ? Math.max(delay, Math.min(5000, 400 * 2 ** Math.min(mic.dead - 2, 4))) : delay;
  mic.restart = setTimeout(() => {
    if (mic.want && convMode() && !busy && !talking && !reacting && !listening && !sleeping && !act.kind && !document.hidden && !typing()) startListening();
  }, wait);
}

/* ---------- microfono acceso che non sente niente ----------
   In conversazione il riconoscimento ripartiva all'infinito anche quando il microfono non riceveva nulla
   (occupato da un'altra app, cuffie Bluetooth staccate, permesso revocato, servizio del browser bloccato):
   sembrava in ascolto ma era sordo. Ora, a ogni ascolto finito senza parole:
   - microfono guasto: se il browser non riceve audio e chiude subito (o dà errori) più volte di fila, lo dice,
     spegne il rilevatore di voce (un secondo ascolto del microfono può renderlo sordo) e riprova con pause
     crescenti; se continua, smette di ascoltare e chiede di toccare il microfono;
   - voce sentita ma nessuna parola capita, due volte di fila → "non ho capito bene, puoi ripetere?";
   - silenzio lungo (S.micQuiet secondi, poi il doppio, poi il triplo, al massimo 3 volte) → "non sento nulla,
     se mi stai parlando prova a ripetere". Dopo 5 minuti di silenzio si appisola, come prima;
   - sorveglianza: se l'ascolto resta aperto troppo a lungo o dovrebbe ripartire e non riparte, lo riavvia. */
const MIC_LINES = {
  quiet: [['perplesso', 'Non sento nulla. Se mi stai parlando, prova a ripetere.'], ['curioso', 'Ci sei? Non ti sento: prova a ripetere, magari più vicino al telefono.'],
    ['perplesso', 'Qui è tutto silenzio. Se hai detto qualcosa, ripetilo pure.']],
  unclear: [['perplesso', 'Ti sento, ma non capisco le parole. Prova a ripetere un po\' più vicino.'], ['confuso', 'Non ho capito bene, puoi ripetere?']],
  dead: [['preoccupato', 'Il microfono non sembra funzionare: provo a riavviarlo.']],
  off: [['deluso', 'Non riesco a sentirti, il microfono non risponde. Tocca il microfono per riprovare.']]
};
const MIC_FORMAL = {
  quiet: [['sereno', 'Non sento nulla. Se mi sta parlando, provi a ripetere.']], unclear: [['perplesso', 'Mi scusi, non ho capito. Può ripetere?']],
  dead: [['serio', 'Il microfono non sembra funzionare: provo a riavviarlo.']], off: [['serio', 'Non riesco a sentirla, il microfono non risponde. Tocchi il microfono per riprovare.']]
};
function micSay(kind) {
  if (dlg.on || dlg.calling || dlg.pairing) return;   // in dialogo l'altro Kairos lo sentirebbe
  const [emo, line] = pick((S.personality === 'professionale' ? MIC_FORMAL : MIC_LINES)[kind]);
  mic.saidAt = Date.now();
  dbg('mic', 'avviso: ' + kind, line);
  react(emo, line, 3500);
}
function micFree() {
  if (busy || talking || reacting || act.kind || sleeping || offMode || sleepCmd || document.hidden) return false;
  if (document.querySelector('.drawer.open') || typing()) return false;
  try { if (clock.beep) return false; } catch {}
  return true;
}
// bilancio di un ascolto appena finito (ok = è arrivata una frase vera)
function micHealth(txt, ok, err) {
  const s = mic.sess, now = Date.now(); mic.sess = null;
  if (!s) return;
  if (ok) { mic.dead = mic.unclear = mic.quietN = 0; return; }
  if (err === 'aborted' || err === 'not-allowed' || err === 'service-not-allowed') return;
  const dur = now - s.t0;
  // ascolto "morto": nessun audio arrivato e chiuso quasi subito (o per un errore del microfono / della rete)
  if (!s.audio && (dur < 1500 || err === 'audio-capture' || err === 'network' || err === 'start')) mic.dead++;
  else mic.dead = 0;
  if (s.speech && !txt) mic.unclear++;
  if (!mic.want || !convMode()) return;
  if (mic.dead >= 10) {
    warn('mic', 'il microfono non riceve audio: smetto di ascoltare', { err, ascolti_vuoti: mic.dead });
    mic.dead = 0; mic.want = false;
    toast('Il microfono non risponde: controlla il permesso o se un\'altra app lo sta usando, poi toccalo per riprovare.');
    if (micFree()) micSay('off');
    return;
  }
  if (mic.dead === 6) {
    warn('mic', 'il microfono non riceve audio: lo riavvio', { err });
    if (vad.used && !vad.broken) { vad.broken = true; vadClose(); }   // due ascolti insieme possono rendere sordo il riconoscimento
    bargeDisarm('microfono da riavviare');
    if (micFree()) micSay('dead');
    return;
  }
  if (mic.unclear >= 2 && now - mic.saidAt > 20000 && micFree()) { mic.unclear = 0; micSay('unclear'); }
}
// controllo periodico (ogni 3 s): ascolto bloccato, ascolto che non riparte, silenzio lungo
function micWatch(now) {
  if (!mic.want || !convMode() || sleeping || document.hidden || fisHolds()) return;
  if (listening && mic.sess && now - mic.sess.t0 > 45000) {
    warn('mic', 'ascolto aperto da troppo senza risultato: lo riavvio');
    abortListening(); scheduleRelisten('aborted'); return;
  }
  if (!listening && micFree() && now - mic.endAt > 12000) {
    dbg('mic', "doveva riascoltare ma non è ripartito: riavvio l'ascolto");
    startListening(); return;
  }
  if (mic.lastSpeech > mic.saidAt) mic.quietN = 0;   // ha parlato (o ha appena risposto) dall'ultimo avviso
  const q = +S.micQuiet || 0;
  if (!q || mic.quietN >= 3 || mic.dead >= 3 || !micFree()) return;   // microfono guasto: lo dice micHealth
  if (now - Math.max(mic.lastSpeech, mic.saidAt) > q * 1000 * (mic.quietN + 1)) { mic.quietN++; micSay('quiet'); }
}
// avvio/arresto deciso dall'utente
function toggleListening() {
  activity();
  if (listening) {
    if (!heard.trim()) mic.want = false;   // nessuna parola: l'utente vuole smettere
    finishRec(); return;
  }
  if (busy || talking) interrupt();
  mic.want = true; mic.talk = true; mic.lastSpeech = Date.now();
  startListening();
}
micBtn.addEventListener('click', toggleListening);
input.addEventListener('input', () => {
  if (input.value.trim()) { if (listening && !heard.trim()) abortListening(); }
  else scheduleRelisten();
});
input.addEventListener('blur', () => { if (!input.value.trim()) scheduleRelisten(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { abortListening(); stopSpeech(); bargeDisarm('app in background'); }
  else scheduleRelisten();
});

/* reazioni ai sensori: espressione + frase detta ad alta voce (se possibile, senza disturbare) */
async function react(emo, line, temp = 3000) {
  setMood(emo, { temp });
  if (busy || reacting || talking || sleeping) return;
  if (listening && heard.trim()) return;           // stai parlando: niente commenti
  reacting = true;
  const wasListening = listening;
  if (wasListening) abortListening();
  showBubble(line);
  if (S.tts) await speakSegments([{ emo, i: 1, text: line }], { temp, raw: true });
  else await new Promise(r => setTimeout(r, 900));
  reacting = false;
  if (phase === 'speaking') setPhase('idle');
  if (wasListening || mic.want) scheduleRelisten();
}

/* ---------- interruzione vocale (barge-in) ----------
   Mentre Kairos parla, un rilevatore di voce (VAD) ascolta il microfono con la cancellazione dell'eco
   (echoCancellation + noiseSuppression), così non scambia la propria voce per la tua.
   Appena senti parlare sopra di lui per qualche centinaio di millisecondi: si zittisce, chiude la bocca,
   assume la postura di ascolto e avvia subito il riconoscimento vocale.
   Con il barge-in spento (S.bargeIn = false) il microfono si riapre solo quando ha finito di parlare. */
const botSaid = { text: '', t: 0 };   // ciò che ha appena detto: serve a scartare l'eco nella trascrizione
const BARGE_SENS = { alta: { abs: .012, mul: 2.2, ms: 170 }, media: { abs: .02, mul: 3, ms: 240 }, bassa: { abs: .035, mul: 4, ms: 340 } };
const barge = { stream: null, src: null, an: null, timer: 0, floor: 0, t0: 0, above: 0, last: 0, lastTalk: 0, gen: 0, opening: false, buf: null };
let bargeWait = false;   // sta aprendo il microfono del barge-in, la voce parte subito dopo
const speakingNow = () => talking || bargeWait || (phase === 'speaking' && (busy || reacting));
// nell'app Android la voce del dispositivo esce da Android, non dalla pagina: la cancellazione dell'eco non la
// conosce, il microfono sentiva Kairos stesso e lo zittiva dopo la prima sillaba. Lì l'interruzione vocale vale
// solo con le voci cloud (che suonano nella pagina); con la voce del dispositivo il microfono si riapre a fine frase.
const bargeSelfEcho = () => !!window.KAIROS_APP && !cloudEngine();
const bargeOn = () => !micBlocked() && !dlg.on && !dlg.calling && !dlg.pairing && S.bargeIn && !!SR && mic.want && convMode() && !document.hidden && !sleeping && !!navigator.mediaDevices?.getUserMedia && !bargeSelfEcho();
function bargeArm() {
  if (!bargeOn() || barge.stream) return Promise.resolve();
  if (barge.opening) return barge.p;
  barge.opening = true;
  return (barge.p = bargeOpen());
}
async function bargeOpen() {
  const g = ++barge.gen;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    if (g !== barge.gen || !(speakingNow() || busy) || !bargeOn()) { stream.getTracks().forEach(t => t.stop()); return; }
    ensureAudio();
    if (!actx) { stream.getTracks().forEach(t => t.stop()); warn('barge', 'audio non disponibile'); return; }
    const an = actx.createAnalyser(); an.fftSize = 1024;
    const src = actx.createMediaStreamSource(stream); src.connect(an);   // NON collegato alle casse
    const aec = stream.getAudioTracks()[0]?.getSettings?.().echoCancellation;
    Object.assign(barge, { stream, src, an, openedAt: performance.now(), buf: new Uint8Array(an.fftSize), floor: 0, above: 0, t0: performance.now(), last: performance.now(), lastTalk: performance.now() });
    barge.timer = setInterval(bargeTick, 40);
    dbg('barge', 'ascolto attivo mentre parlo', { aec, ctx: actx.state });
  } catch (err) {
    warn('barge', 'microfono non disponibile per il barge-in', err.name || err.message);
  } finally { if (g === barge.gen) barge.opening = false; }
}
function bargeDisarm(why) {
  barge.gen++; barge.opening = false;
  clearInterval(barge.timer); barge.timer = 0;
  if (!barge.stream) return;
  try { barge.src?.disconnect(); } catch {}
  barge.stream.getTracks().forEach(t => t.stop());
  barge.stream = barge.src = barge.an = null;
  dbg('barge', 'ascolto in parlato chiuso', why);
}
function bargeTick() {
  const now = performance.now(), dt = now - barge.last; barge.last = now;
  if (!bargeOn()) return bargeDisarm('disattivato');
  if (!speakingNow()) { if (busy && !talking) { barge.lastTalk = now; return; } if (now - barge.lastTalk > 900) bargeDisarm('ha finito di parlare'); return; }
  barge.lastTalk = now;
  barge.an.getByteTimeDomainData(barge.buf);
  let sum = 0; for (let i = 0; i < barge.buf.length; i++) { const v = (barge.buf[i] - 128) / 128; sum += v * v; }
  const lvl = Math.sqrt(sum / barge.buf.length);
  const cfg = BARGE_SENS[S.bargeSens] || BARGE_SENS.media;
  // la voce del dispositivo non passa dall'audio della pagina: l'eco non sempre viene cancellata, serve più margine
  const k = S.tts && CLOUD[S.engine] && curSrc ? 1 : 1.6;
  if (!barge.floor) barge.floor = Math.max(.003, lvl);
  const thr = Math.max(cfg.abs * k, barge.floor * cfg.mul * k);
  // i primi 350 ms servono solo a misurare il rumore di fondo (e l'eco residua)
  if (now - barge.t0 < 350 || lvl < thr) {
    barge.floor = Math.max(.003, lerp(barge.floor, lvl, lvl < barge.floor ? .3 : .04));
    barge.above = Math.max(0, barge.above - dt * .6);   // brevi pause tra le sillabe non azzerano il conteggio
    return;
  }
  barge.above += dt;
  if (barge.above >= cfg.ms) bargeTrigger(lvl, thr);
}
function bargeTrigger(lvl, thr) {
  bargeDisarm('interruzione');
  if (!speakingNow()) return;
  dbg('barge', "l'utente parla sopra di me: mi fermo e ascolto", { lvl: +lvl.toFixed(3), thr: +thr.toFixed(3) });
  reacting = false;
  interrupt({ quiet: true });                         // voce, labiale e risposta in arrivo si fermano subito
  act.kind = null;
  mic.want = true; mic.lastSpeech = Date.now(); clearTimeout(mic.restart);
  setMood('ascolto', { temp: 1e9 }); setPhase('listening');
  // un attimo per liberare il microfono (su Android il riconoscimento non parte se è ancora occupato)
  setTimeout(() => { if (!listening && !busy && !talking) startListening(); }, 60);
}
// la trascrizione è solo l'eco di quello che Kairos ha appena detto?
function isEcho(txt) {
  if (!botSaid.text || Date.now() - botSaid.t > 8000) return false;
  const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const a = norm(txt), b = ' ' + norm(botSaid.text) + ' ';
  if (!a) return false;
  const w = a.split(' ');
  if (w.length >= 2 && b.includes(' ' + a + ' ')) return true;
  const bw = new Set(b.trim().split(' '));
  return w.length >= 3 && w.filter(x => bw.has(x)).length / w.length >= .8;
}
// filtro sulla trascrizione: rumore, intercalari ed eco non arrivano al modello
const FILLER = /^(e+h*m*|e+m+|u+h*m*|m+h*|h+m+|a+h+|o+h+|u+h+|mh+|hm+|uff|boh+)$/;
function speechCheck(txt, conf) {
  const t = (txt || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return 'trascrizione vuota';
  if (t.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return 'troppo corta';
  const w = t.split(' ');
  if (w.every(x => FILLER.test(x))) return 'solo intercalari o rumore';
  if (conf > 0 && conf < .35 && w.length <= 2) return 'confidenza troppo bassa (' + conf.toFixed(2) + ')';
  if (isEcho(t)) return 'eco della mia voce';
  return '';
}
