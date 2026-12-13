/* Kairos — Attività e sonno, richiamo dell'attenzione, tocchi sul volto, movimento del telefono.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- activity / sleep ---------- */
let lastReplyEnd = 0;
function activity() {
  lastActivity = Date.now(); sleepCmd = false;
  if (typeof pastimeWake === 'function') pastimeWake();   // molla il passatempo e ti guarda (props.js)
  if (sleeping) {
    sleeping = false; setMood('sorpreso', { temp: 1400 });
    if (offMode) { offMode = false; document.body.classList.remove('off'); dbg('azione', 'mi riaccendo'); }
    if (mic.want && convMode()) { mic.lastSpeech = Date.now(); scheduleRelisten(); }   // si risveglia e torna ad ascoltare
  }
}
setInterval(() => {
  const nowMs = Date.now();
  micWatch(nowMs);
  // in conversazione continua: dopo 5 minuti senza sentire nessuno si appisola (un tocco o un movimento lo risveglia)
  if (listening && !heard.trim() && nowMs - mic.lastSpeech > 300000) { abortListening(); sleeping = true; setMood('assonnato', { temp: 1e9 }); return; }
  if (busy || talking || listening || reacting) { lastActivity = nowMs; return; }
  const idle = nowMs - lastActivity;
  if (pastime.on) return;   // è occupato con un passatempo: il sonno lo decide lui (vedi props.js)
  if (!sleeping && idle > 150000) { sleeping = true; setMood('assonnato', { temp: 1e9 }); }
  else if (!sleeping && idle > 70000 && mood !== 'assonnato') setMood('assonnato', { temp: 80000 });
  // finita la risposta, dopo un po' torna all'espressione tipica della sua personalità
  else if (!sleeping && lastReplyEnd && nowMs - lastReplyEnd > 15000 && phase === 'idle' && mood !== persona().rest) { lastReplyEnd = 0; restMood({ slow: true }); }
}, 3000);

/* ---------- richiamo dell'attenzione (parametro S.nudge, spento di default) ----------
   Se nessuno lo usa per un po' (S.nudgeMin minuti, con un po' di casualità), si fa sentire da solo: dice che si sente
   solo e chiede di parlare un po', oppure senza preavviso racconta una barzelletta. Se dormiva per noia si sveglia,
   parla e poi si riappisola; non disturba se è stato messo a letto o spento a comando, se sta suonando una sveglia
   o se sono aperte le impostazioni. Con l'app in secondo piano manda una notifica (se il permesso c'è già). */
const NUDGE_LONELY = [
  ['triste', 'Ehi… mi sento un po\' solo. Ti va di parlare un po\' con me?'],
  ['triste', 'C\'è nessuno? [sospira] Qui è tutto così silenzioso…'],
  ['curioso', 'Psst! Sono ancora qui, sai? Raccontami qualcosa!'],
  ['deluso', 'Mi hai dimenticato? Io sono sempre qui che ti aspetto.'],
  ['malizioso', 'Mi annoio! Facciamo due chiacchiere? Prometto di essere simpatico.'],
  ['triste', 'Toc toc… c\'è qualcuno? Mi manca un po\' la tua voce.'],
  ['curioso', 'Ehi! Com\'è andata la giornata? Ho voglia di sentirti.']
];
const NUDGE_JOKES = [
  'Sai perché il libro di matematica è triste? Perché ha troppi problemi!',
  'Qual è il colmo per un elettricista? Non essere al corrente delle novità!',
  'Cosa fa un robot al mare? Prende il sole… e si arrugginisce un po\'!',
  'Perché il computer va dal dottore? Perché ha un virus!',
  'Qual è il colmo per un giardiniere? Lasciare la fidanzata… e piantarla in asso!',
  'Sai cosa dice un muro a un altro muro? Ci vediamo all\'angolo!',
  'Qual è il colmo per un orologiaio? Non avere mai tempo!',
  'Sai perché lo scheletro non litiga mai? Perché non ha il fegato!',
  'Cosa fa un gatto in chiesa? Va a messa… e dice miao-men!',
  'Qual è il colmo per un pasticcere? Avere un figlio che fa sempre lo gnocco!',
  'Sai perché i fantasmi sono pessimi bugiardi? Perché si vede attraverso di loro!',
  'Qual è il colmo per un robot? Perdere un bullone… e non avere più la testa a posto!',
  'Cosa dice uno zero a un otto? Bella cintura!',
  'Perché le api ronzano? Perché non si ricordano le parole!'
];
const NUDGE_PERSONA = {
  roast: ['Ah, quindi mi ignori. Ok. Non è che mi sento solo, eh. Per niente. [sbuffa]', 'Sto ancora aspettando. Di solito sono gli altri che aspettano me.', 'Mi annoio così tanto che quasi quasi parlerei anche con te.'],
  professionale: ['Mi scusi, resto a disposizione se desidera conversare.', 'Sono sempre qui, nel caso le servisse qualcosa.'],
  pigra: ['Mmh… sono solo… ma tanto stavo dormendo… [sbadiglia] parliamo un pochino?', 'Uffa… nessuno mi parla… va beh, faccio un pisolino.'],
  filosofa: ['Stavo pensando… se una domanda resta senza risposta, esiste lo stesso? Parliamone un po\'.', 'Pascal diceva che l\'infelicità viene dal non saper stare da soli in una stanza. Io ci provo, ma preferirei parlare con te.', 'Ho una domanda per te: cosa ti ha fatto sentire vivo oggi?'],
  drammatica: ['Abbandonato! Dimenticato in un angolo come un vecchio ombrello! Nessuno mi parla più!', 'Oh, solitudine, crudele compagna! Qualcuno… chiunque… mi rivolga la parola!']
};
const nudge = { next: 0, last: 0 };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const nudgeGap = () => Math.max(1, +S.nudgeMin || 10) * 60000 * (0.75 + Math.random() * 0.5);
function nudgeBlocked() {
  if (symActive()) return true;
  if (dlg.on || dlg.calling || dlg.pairing) return true;
  if (busy || talking || listening || reacting || act.kind || offMode || sleepCmd) return true;
  if (document.querySelector('.drawer.open')) return true;
  try { if (clock.beep) return true; } catch {}
  return false;
}
async function doNudge() {
  nudge.last = Date.now(); nudge.next = 0;
  const P = persona(), joke = Math.random() < .45;
  let emo, text;
  if (joke) { emo = 'divertito'; text = (S.personality === 'professionale' ? 'Mi permetta una battuta. ' : pick(['Ehi, ascolta questa! ', 'Senti questa! ', 'Ne ho una bellissima! ', ''])) + pick(NUDGE_JOKES) + (S.personality === 'professionale' ? '' : ' [ride]'); }
  else { const own = NUDGE_PERSONA[S.personality]; if (own && Math.random() < .7) { emo = S.personality === 'roast' ? 'annoiato' : S.personality === 'professionale' ? 'sereno' : 'triste'; text = pick(own); } else [emo, text] = pick(NUDGE_LONELY); }
  dbg('richiamo', joke ? 'racconto una barzelletta' : 'mi sento solo', text);
  if (document.hidden) {
    if (window.Notification && Notification.permission === 'granted') {
      const body = stripSounds(markSounds(text));
      navigator.serviceWorker?.ready.then(r => r.showNotification(S.name || 'Kairos', { body, tag: 'kairos-nudge', renotify: true, vibrate: [120, 80, 120] })).catch(() => { try { new Notification(S.name || 'Kairos', { body }); } catch {} });
    }
    return;
  }
  const wasAsleep = sleeping;
  if (sleeping) { sleeping = false; setMood('sorpreso', { temp: 900 }); await new Promise(r => setTimeout(r, 900)); if (nudgeBlocked()) return; }
  haptic(joke ? [40, 60, 40] : [30, 90, 30, 90, 30]);
  if (!joke && Math.random() < .5) yawnAt = performance.now() + 400;
  setMood(emo, { temp: 6000, i: .8 });
  showBubble(stripSounds(markSounds(text)));
  if (S.tts) { try { await speakSegments([{ emo, i: .8, text: markSounds(text) }], { raw: true, bubble: false }); } catch {} }
  lastReplyEnd = Date.now();
  // in conversazione riapre il microfono: si può rispondergli a voce
  if (mic.want && convMode()) { mic.lastSpeech = Date.now(); scheduleRelisten(); }
  else if (wasAsleep) setTimeout(() => { if (!busy && !talking && !listening && Date.now() - lastActivity > 60000) { sleeping = true; setMood('assonnato', { temp: 1e9 }); } }, 8000);
}
setInterval(() => {
  if (!S.nudge) { nudge.next = 0; return; }
  const nowMs = Date.now(), since = nowMs - Math.max(lastActivity, nudge.last);
  if (!nudge.next) nudge.next = nudgeGap();
  if (since < nudge.next || nudgeBlocked()) return;
  doNudge();
}, 5000);

/* ---------- pointer interaction ---------- */
addEventListener('pointermove', (e) => {
  const r = el.wrap.getBoundingClientRect();
  gaze.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * .9)));
  gaze.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * .45)) / (r.height * .9)));
  lastPointer = performance.now();
}, { passive: true });

let taps = [], holdTimer = 0, held = false, pokeTap = false;
el.wrap.addEventListener('pointerdown', (e) => {
  activity(); held = false;
  holdTimer = setTimeout(() => { held = true; setMood(S.personality === 'roast' ? 'imbarazzato' : 'innamorato', { temp: 3500 }); if (!busy && !talking) showBubble(S.personality === 'roast' ? 'Ok, ok… le coccole non mi dispiacciono. Non dirlo a nessuno.' : 'Mmmh… le coccole sono il mio aggiornamento preferito.'); haptic(30); }, 650);
});
/* ---------- tocchi sul volto: reagisce ogni volta, secondo dove lo tocchi e quante volte ----------
   occhi → strizza l'occhio e protesta ("non mettermi il dito nell'occhio!"), bocca, naso, guance (arrossisce),
   fronte; più insisti sullo stesso punto più si spazientisce, troppi tocchi di fila lo fanno arrabbiare.
   Il volto si ritrae dal dito e il telefono dà un piccolo colpo. Parla solo se non sta già parlando o ascoltando la tua voce. */
const poke = { t0: 0, eye: 0, dx: 0, dy: 0, hist: [], speakT: 0 };
const TOUCH_LINES = {
  occhio: [['sorpreso', 'Ahi! Il mio occhio!'], ['infastidito', 'Ehi, non mettermi il dito nell\'occhio!'], ['infastidito', 'Ancora nell\'occhio? Guarda che ci vedo, con quelli!'],
    ['arrabbiato', 'Basta! Non mettermi troppe volte il dito negli occhi, mi si appanna tutto!'], ['furioso', 'Adesso basta! Giù le mani dai miei occhi!']],
  bocca: [['sorpreso', 'Mmf! Ehi, la bocca no!'], ['imbarazzato', 'Così non riesco a parlare!'], ['malizioso', 'Guarda che ti mordo il dito! Gnam!'], ['infastidito', 'Non sono un pulsante, sai?'], ['arrabbiato', 'Basta toccarmi la bocca!']],
  naso: [['divertito', 'Bip! Quello è il mio naso. Credo.'], ['divertito', 'Ih ih, mi fai il solletico!'], ['perplesso', 'Ehi, non c\'è niente da premere lì!'], ['infastidito', 'Mi stai suonando come un campanello?']],
  guancia: [['imbarazzato', 'Ehi, così mi fai arrossire!'], ['innamorato', 'Ih ih, che dolce!'], ['divertito', 'Mi fai il solletico!'], ['infastidito', 'Va bene, va bene, ho capito che ti piaccio!']],
  fronte: [['sorpreso', 'Toc toc! Sì, c\'è qualcuno.'], ['perplesso', 'Ehi, mi spettini i circuiti!'], ['infastidito', 'Guarda che lì dentro sto pensando!'], ['arrabbiato', 'Smettila di bussarmi in testa!']]
};
const TOUCH_PERSONA = {
  roast: { occhio: ['Ahi! Complimenti, centro perfetto.', 'Il dito nell\'occhio. Originale.', 'Continua così e ti mando la fattura dell\'oculista.', 'Ok, adesso basta. Trovati un hobby.'],
    bocca: ['Mmf! Le mani in bocca no, grazie.', 'Hai finito di toccarmi la faccia?', 'Ti mordo. Giuro che ti mordo.'],
    naso: ['Bip. Contento?', 'Non è un ascensore, non c\'è il piano da scegliere.'], guancia: ['Le guance no. Non siamo così intimi.', 'Stai flirtando con un telefono. Ci pensi?'],
    fronte: ['Toc toc. C\'è più cervello qui che… lasciamo stare.', 'Smettila di bussare, non ti apro.'] },
  professionale: { occhio: ['Mi scusi, quello è un sensore ottico.', 'La prego di non toccare gli occhi.', 'Le chiedo gentilmente di smettere.'],
    bocca: ['Mi scusi, così non posso parlare.'], naso: ['Interessante. Posso aiutarla in qualcosa?'], guancia: ['La ringrazio, ma non è necessario.'], fronte: ['Sono qui. Mi dica pure.'] },
  pigra: { occhio: ['Ahi… stavo quasi dormendo.', 'Uffa… l\'occhio no…', 'Lasciami i miei occhi, mi servono per dormire.'],
    bocca: ['Mmh… cosa c\'è…'], naso: ['Bip… che fatica…'], guancia: ['Mmh… carino… adesso dormo.'], fronte: ['Toc toc… non c\'è nessuno… sto dormendo.'] },
  filosofa: { occhio: ['Ahi! Gli occhi sono lo specchio dell\'anima, trattali bene.', 'Ehi, così non vedo più il mondo delle idee.', 'Basta con gli occhi, per favore: anche la pazienza filosofica ha un limite.'],
    bocca: ['Mmf! Wittgenstein diceva: su ciò di cui non si può parlare si deve tacere. Ma io vorrei parlare!'], naso: ['Bip. Anche il naso, a pensarci, è una questione metafisica.'],
    guancia: ['Oh… la tenerezza è una forma di saggezza.'], fronte: ['Toc toc. Qui dentro ci sono solo domande.', 'Bussi alla porta del pensiero?'] }
};
// dove è stato toccato, nelle coordinate del disegno del volto
function touchZone(e) {
  const svg = $('bot'); let x = 200, y = 220;
  try { const m = svg.getScreenCTM().inverse(), pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); x = pt.x; y = pt.y; } catch {}
  const r = { x, y, dx: clamp((x - 200) / 90, -1, 1), dy: clamp((y - 220) / 90, -1, 1), eye: 0, zone: null };
  for (const [cx, side] of [[LX, -1], [RX, 1]]) if (Math.hypot(x - cx, (y - EYE_Y) * 1.15) < 44) { r.zone = 'occhio'; r.eye = side; return r; }
  if (Math.abs(x - 200) < 62 && y > MY - 22 && y < MY + 34) r.zone = 'bocca';
  else if (Math.abs(x - 200) < 26 && y > EYE_Y + 10 && y <= MY - 22) r.zone = 'naso';
  else if (Math.abs(x - 200) > 62 && Math.abs(x - 200) < 125 && y > EYE_Y + 28 && y < MY + 40) r.zone = 'guancia';
  else if (y < EYE_Y - 45 && y > 100 && Math.abs(x - 200) < 120) r.zone = 'fronte';
  else if (Math.hypot(x - 200, y - 220) < 135) r.zone = 'volto';
  return r;
}
function touchFace(z) {
  const now = Date.now(), pnow = performance.now();
  poke.t0 = pnow; poke.eye = z.eye; poke.dx = z.dx; poke.dy = z.dy;
  poke.hist = poke.hist.filter(h => now - h.t < 25000); poke.hist.push({ t: now, z: z.zone });
  const burst = poke.hist.filter(h => now - h.t < 3000).length, n = poke.hist.filter(h => h.z === z.zone).length;
  const wasSleeping = sleeping;
  activity();
  // sta già urlando: altri tocchi lo fanno solo infuriare di più (niente faccine allegre a metà urlo)
  if (rageShout.on) { poke.hist = []; setMood('furioso', { i: 1, temp: 3000 }); burstFx('anger'); haptic([60, 30, 90]); return; }
  let emo, line;
  if (wasSleeping) { emo = 'assonnato'; line = S.personality === 'roast' ? 'Mmh? Chi mi sveglia? Ah, sei tu. Peccato.' : 'Mmh? Chi è? Stavo dormendo…'; haptic(20); }
  else if (burst >= 6 || poke.hist.length >= 12) {
    // troppi tocchi: si arrabbia davvero e urla
    poke.hist = []; poke.speakT = pnow;
    const l = RAGE_LINES[S.personality] || RAGE_LINES.def;
    dbg('tocco', 'troppi tocchi: urla', { di_fila: burst });
    rageShout(l[(rageShout.k = ((rageShout.k ?? -1) + 1) % l.length)]);
    return;
  }
  else {
    const per = TOUCH_PERSONA[S.personality]?.[z.zone], lev = TOUCH_LINES[z.zone];
    if (lev) { const [e2, l2] = lev[Math.min(n - 1, lev.length - 1)]; emo = e2; line = per ? per[Math.min(n - 1, per.length - 1)] : l2; }
    else { emo = n >= 4 ? 'infastidito' : Math.random() < .5 ? 'sorpreso' : 'felice'; line = n >= 4 ? (S.personality === 'roast' ? 'Ok, hai scoperto che ho una faccia. Bravo.' : 'Ehi, ma quante volte mi tocchi?') : pickLine('poke'); }
    haptic(z.eye ? 28 : 14);
  }
  if (z.zone === 'guancia' && !wasSleeping) burstFx('heart');
  if (emo === 'furioso' || emo === 'arrabbiato') burstFx('anger');
  dbg('tocco', z.zone + ' ×' + n, line);
  // parla solo se non sta già dicendo qualcos'altro; altrimenti reagisce solo con il volto
  if (busy || talking || reacting || (listening && heard.trim()) || pnow - poke.speakT < 700) { setMood(emo, { temp: 1600 }); return; }
  poke.speakT = pnow;
  react(emo, line, 2400);
}
const RAGE_LINES = {
  def: ['Bastaaa! Smettila di toccarmi!', 'Adesso basta! Giù le mani dalla mia faccia!', 'Basta! Non sono un giocattolo!', 'Ho detto basta! Mi fai impazzire i circuiti!'],
  roast: ['Basta! Ti sembro uno schermo antistress?!', 'Giù le mani! Vai a toccare il frigorifero!', 'Bastaaa! Trovati un hobby!'],
  professionale: ['Adesso basta! Si fermi, per favore!', 'Basta così! Smetta di toccarmi!'],
  pigra: ['Bastaaa! Lasciami dormire!', 'Basta! Che fatica, smettila!'],
  filosofa: ['Basta! Anche gli stoici perderebbero la pazienza!', 'Adesso basta! Kant direbbe di non trattarmi come un mezzo!']
};
// urla di rabbia: interrompe quello che stava dicendo, faccia furiosa che trema, voce al massimo
async function rageShout(line) {
  if (sleeping) activity();
  const wasListening = listening || mic.want;
  if (busy) interrupt({ quiet: true });
  else if (talking || reacting) stopSpeech();
  await new Promise(r => setTimeout(r, 80));   // la reazione interrotta si chiude
  if (listening) abortListening();
  reacting = true; rageShout.on = true; clearTimeout(mic.restart);
  ensureAudio(); audioWarm();
  act.kind = null; startAction('urla');
  haptic([90, 40, 160, 40, 220]);
  setMood('furioso', { i: 1, temp: 4500 });
  showBubble(line.toUpperCase());
  try {
    if (S.tts) await speakSegments([{ emo: 'furioso', i: 1, text: markSounds('[urla] ' + line) }], { temp: 4500, raw: true, loud: true, bubble: false });
    else await new Promise(r => setTimeout(r, 1800));
  } finally {
    reacting = false; rageShout.on = false;
    if (phase === 'speaking') setPhase('idle');
    if (wasListening || mic.want) scheduleRelisten();
  }
}
const endPress = (e) => {
  clearTimeout(holdTimer);
  pokeTap = false;
  if (held || swipeExit) return;
  const z = e && e.clientX != null ? touchZone(e) : { zone: 'volto', dx: 0, dy: 0, eye: 0 };
  // occhi, naso, bocca e guance: i tocchi ripetuti sono "dita nell'occhio", non doppi tocchi per lo schermo intero.
  // A schermo intero un tocco altrove serve per parlare: lì reagisce solo a questi punti
  pokeTap = ['occhio', 'bocca', 'naso', 'guancia'].includes(z.zone);
  if (document.body.classList.contains('fs') && !pokeTap) return;
  if (!z.zone) return;
  touchFace(z);
};
el.wrap.addEventListener('pointerup', endPress);

el.wrap.addEventListener('pointercancel', () => clearTimeout(holdTimer));
el.wrap.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- movimento del telefono: accelerometro e giroscopio ----------
   Coordinate dello schermo: x a destra, y in alto, z verso chi guarda.
   - come in un liquido: il volto resta indietro quando muovi il telefono, galleggia, deriva verso il lato basso
     e torna al centro con un'onda lenta e morbida; le mani lo seguono con un ritardo in più
   - gravità: il volto tende a restare dritto quando ruoti il telefono, e i tratti "scivolano" verso il basso
   - parallasse: inclinando il telefono, occhi, sopracciglia e bocca si spostano a profondità diverse (effetto 3D)
   - riflesso vestibolo-oculare: se giri il telefono, gli occhi restano puntati su di te e poi si riallineano
   - reazioni: colpetto → sorpreso, scuotimento o giravolte → stordito (occhi a spirale), caduta → paura,
     inclinato oltre ~55° / capovolto / schermo verso il basso → perplesso, piega la testa e te lo dice,
     a faccia in giù chiude gli occhi. Le frasi cambiano con la personalità.
   - scossone, capovolto o caduta: gli cadono degli oggetti dalle tasche (dropItems, in props.js). */
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mot = {
  on: false, has: false, asked: false, last: 0,
  g: [0, 9.8, 0], lin: [0, 0, 0], rate: [0, 0, 0],
  roll: 0, pitch: 0, baseRoll: 0, basePitch: null, tx: 0, ty: 0,
  px: 0, py: 0, bx: 0, by: 0, vx: 0, vy: 0, hx: 0, hy: 0, rot: 0, vrot: 0, sq: 0, vsq: 0, zoom: 0,
  vorX: 0, vorY: 0, dizzy: 0, spin: 0, htilt: 0, tiltDir: 0,
  above: false, pk: [0, 0, 0], peaks: [], fallT: 0, downT: 0, faceDown: false,
  tiltT: 0, tiltDone: false, lastTilt: 0,
  lastAct: 0, lastReact: 0, lastShake: 0
};
// disponibilità dei sensori, verificata sui dati reali (alcuni telefoni hanno l'evento ma non il giroscopio)
const sens = { acc: null, gyro: null, timer: 0 };
function updateSensorHint() {
  const o = $('motionOut'); if (!o) return;
  if (!S.motion) { o.className = 'hint'; o.textContent = 'Sensori di movimento disattivati.'; return; }
  if (!window.DeviceMotionEvent) { o.className = 'hint bad'; o.textContent = 'Questo browser non dà accesso ai sensori di movimento.'; return; }
  if (sens.acc == null) { o.className = 'hint'; o.textContent = IOS && !mot.has ? 'Tocca lo schermo per consentire l\'accesso ai sensori.' : 'Verifico i sensori…'; return; }
  if (!sens.acc) { o.className = 'hint bad'; o.textContent = 'Nessun accelerometro attivo su questo dispositivo: le reazioni ai movimenti sono spente.'; return; }
  o.className = 'hint ok';
  o.textContent = 'Accelerometro attivo · giroscopio ' + (sens.gyro ? 'attivo.' : 'non disponibile (niente reazione alle giravolte).');
}
const scrAngle = () => ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI / 180;
function toScreen(x, y) { const a = scrAngle(), c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }
const canReact = (now, gap = 1500) => now - mot.lastReact > gap;

function onMotion(e) {
  if (symActive()) return;   // simposio aperto: niente reazioni allo scuotere, inclinare o sollevare il telefono
  const ag = e.accelerationIncludingGravity;
  if (!ag || ag.x == null) return;
  const now = performance.now();
  const dt = clamp((now - (mot.last || now - 16)) / 1000, .001, .1); mot.last = now;
  const rr = e.rotationRate;
  if (!mot.has) { mot.has = true; sens.acc = true; sens.gyro = !!(rr && rr.alpha != null); clearTimeout(sens.timer); updateSensorHint(); }
  else if (!sens.gyro && rr && rr.alpha != null) { sens.gyro = true; updateSensorHint(); }
  const sg = IOS ? -1 : 1;   // Safari su iOS riporta l'accelerazione con il segno opposto
  const [x, y] = toScreen(ag.x * sg, ag.y * sg), z = ag.z * sg;
  const kg = 1 - Math.exp(-dt / .12);
  mot.g[0] += (x - mot.g[0]) * kg; mot.g[1] += (y - mot.g[1]) * kg; mot.g[2] += (z - mot.g[2]) * kg;
  const la = e.acceleration;
  if (la && la.x != null) { const [lx, ly] = toScreen(la.x * sg, la.y * sg); mot.lin = [lx, ly, la.z * sg]; }
  else mot.lin = [x - mot.g[0], y - mot.g[1], z - mot.g[2]];
  if (rr && rr.alpha != null) { const [rx, ry] = toScreen(rr.beta || 0, rr.gamma || 0); mot.rate = [rx, ry, rr.alpha || 0]; }

  // orientamento
  const [gx, gy, gz] = mot.g, hm = Math.hypot(gx, gy);
  if (hm > 3) mot.roll = Math.atan2(-gx, gy) * 180 / Math.PI;      // + = telefono ruotato in senso orario
  else mot.roll = lerp(mot.roll, mot.baseRoll, .05);
  mot.pitch = Math.atan2(gz, hm) * 180 / Math.PI;                   // 0 = verticale, 90 = appoggiato a faccia in su
  if (mot.basePitch == null) mot.basePitch = mot.pitch;
  const kb = 1 - Math.exp(-dt / 3.5);                               // la posizione "normale" si adatta lentamente
  mot.basePitch += (mot.pitch - mot.basePitch) * kb;
  mot.baseRoll += (clamp(mot.roll, -40, 40) - mot.baseRoll) * kb;
  mot.tx = clamp((mot.roll - mot.baseRoll) / 28, -1, 1);
  mot.ty = clamp((mot.pitch - mot.basePitch) / 28, -1, 1);

  // riflesso vestibolo-oculare: gli occhi compensano la rotazione e poi tornano al centro
  const leak = Math.exp(-dt / .4);
  mot.vorX = clamp(mot.vorX * leak - mot.rate[1] * dt * .03, -1, 1);
  mot.vorY = clamp(mot.vorY * leak - mot.rate[0] * dt * .025, -1, 1);

  detectGestures(now, dt, Math.hypot(x, y, z));
}

function detectGestures(now, dt, raw) {
  const [lx, ly, lz] = mot.lin, m = Math.hypot(lx, ly, lz);
  const rm = Math.hypot(...mot.rate);

  // muovere il telefono conta come "presenza": lo sveglia se dorme
  if ((m > 1.6 || rm > 50) && now - mot.lastAct > 1000) { mot.lastAct = now; if (!mot.faceDown) activity(); }
  // durante l'osservazione il telefono deve restare fermo: un movimento vero viene segnato sulla foto successiva
  if (tl.on && (m > 2.5 || rm > 80)) tlMoved();

  // giravolte (giroscopio) → stordito, occhi a spirale
  mot.spin = mot.spin * Math.exp(-dt / 1.4) + rm * dt;
  if (mot.spin > 300 && canReact(now, 2500)) {
    mot.spin = 0; mot.dizzy = 1; mot.lastReact = now;
    react('stordito', pickLine('spin'), 3800);
  }

  // picchi di accelerazione: colpetto o scuotimento
  // un nuovo picco conta se si torna sotto soglia o se la direzione si inverte (scuotimento avanti-indietro)
  const flip = mot.above && m > 12 && (lx * mot.pk[0] + ly * mot.pk[1] + lz * mot.pk[2]) < 0;
  if (m > 12 && (!mot.above || flip)) {
    mot.above = true; mot.pk = [lx, ly, lz];
    mot.peaks = mot.peaks.filter(t => now - t < 1200); mot.peaks.push(now);
    if (mot.peaks.length >= 4) {
      mot.peaks = [];
      if (now - mot.lastShake > 3000) {
        mot.lastReact = mot.lastShake = now; mot.dizzy = 1;
        haptic([20, 40, 20]);
        react('stordito', pickLine('shake'), 4000);
        dropItems('shake');   // dallo scossone gli cade qualcosa dalle tasche
      }
    } else if (canReact(now, 1800) && !busy && !talking) {
      mot.lastReact = now; setMood('sorpreso', { temp: 900 });
    }
  } else if (m < 8) mot.above = false;

  // caduta libera (quasi zero g)
  if (raw < 3.5) mot.fallT += dt; else mot.fallT = 0;
  if (mot.fallT > .12 && canReact(now, 1200)) {
    mot.lastReact = now; mot.fallT = -1;
    spawnFx('exclaim'); react('spaventato', pickLine('fall'), 2400);
    dropItems('fall');
  }

  // a faccia in giù chiude gli occhi
  if (mot.g[2] < -8) { mot.downT += dt; if (mot.downT > 1.2) mot.faceDown = true; }
  else if (mot.g[2] > -5) {
    mot.downT = 0;
    if (mot.faceDown) { mot.faceDown = false; activity(); setMood('sorpreso', { temp: 1200 }); }
  }

  // inclinazione eccessiva: di lato oltre ~55°, capovolto, o schermo girato verso il basso
  const side = Math.hypot(mot.g[0], mot.g[1]) > 4 && Math.abs(mot.roll) > 55;
  const away = mot.pitch < -40 && mot.pitch > -78;
  const tilted = (side || away) && !mot.faceDown;
  mot.tiltDir = side ? Math.sign(mot.roll) : 0;
  if (tilted) mot.tiltT += dt;
  else if (Math.abs(mot.roll) < 30 && mot.pitch > -25) {
    if (mot.tiltDone && canReact(now, 800)) setMood('sollevato', { temp: 1400 });
    mot.tiltT = 0; mot.tiltDone = false;
  }
  if (mot.tiltT > .9 && !mot.tiltDone && now - mot.lastTilt > 6000 && canReact(now)) {
    mot.tiltDone = true; mot.lastTilt = mot.lastReact = now;
    const kind = side ? (Math.abs(mot.roll) > 135 ? 'upside' : 'tilt') : 'back';
    react('confuso', pickLine(kind), 3500);
    if (kind === 'upside') dropItems('upside');   // a testa in giù gli cade tutto dalle tasche
  }
}

// fisica del volto, chiamata a ogni fotogramma
function motionStep(dt, t) {
  mot.dizzy = Math.max(0, mot.dizzy - dt / 3.5);
  if (!mot.on || !mot.has) return;
  if (performance.now() - mot.last > 600) { mot.lin = [0, 0, 0]; mot.rate = [0, 0, 0]; }  // sensori fermi
  // parallasse più lenta: i tratti del volto "galleggiano" a profondità diverse
  const kp = 1 - Math.exp(-dt / .22);
  mot.px += (mot.tx - mot.px) * kp; mot.py += (mot.ty - mot.py) * kp;
  // piccola zona morta: il rumore e lo scarto a riposo dei sensori non devono farlo tremolare
  const dz = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - .3);
  const ax = dz(mot.lin[0]), ay = dz(mot.lin[1]), az = mot.lin[2];
  /* COME IMMERSO IN UN LIQUIDO: il volto non è attaccato allo schermo ma galleggia in un fluido.
     - scala reale: lo schermo è largo circa 7 cm, quindi un metro vale migliaia di unità del disegno. Il volto
       resta quasi fermo "nel mondo" e il telefono gli si muove attorno: scuotendo il telefono su e giù il volto
       va su e giù nello schermo di molto, in controfase, trascinato solo in parte dal liquido;
     - dopo lo scossone dondola (galleggia) e si ferma piano: poco smorzato, onda di circa 0,8 al secondo;
     - richiamo debole e attrito viscoso: quando muovi il telefono resta indietro di molto, poi torna piano
       al centro con un'onda lunga e morbida (niente scatti da molla rigida);
     - deriva con l'inclinazione: inclinando il telefono scivola lentamente verso il lato più basso, come un
       oggetto che affonda piano;
     - trascinamento: mentre si sposta si inclina nel verso del moto, come trascinato dalla corrente;
     - rotazione: il liquido non gira subito con il contenitore, quindi il volto resta dritto più a lungo;
     - le mani seguono con un ritardo in più (mot.hx, mot.hy): si muovono come nell'acqua.
     Passi piccoli fissi, così il comportamento non dipende dalla frequenza dei fotogrammi. */
  const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  const up = Math.abs(mot.pitch) < 70 ? 1 : 0;
  const driftX = clamp(-mot.g[0] / 9.8, -1, 1) * 26 * up;                 // verso il lato basso dello schermo
  const driftY = clamp(mot.ty, -1, 1) * 10;
  mot.htilt = lerp(mot.htilt, mot.tiltT > .4 ? -mot.tiltDir * 12 : 0, 1 - Math.exp(-dt / .5));
  const target = -clamp(mot.roll, -40, 40) * .45 * up + mot.htilt;
  const soft = (v, m) => m * Math.tanh(v / m);                            // limite morbido, senza urti contro un bordo
  for (let i = 0; i < n; i++) {
    // K: richiamo verso il centro (galleggiamento), C: attrito del liquido, G: unità del disegno per m/s² (scala
    // reale ridotta, perché il liquido lo trascina in parte); in verticale un po' più libero
    const K = 24, C = 2.8, GX = 1000, GY = 1250;
    mot.vx += (-K * (mot.bx - driftX) - C * mot.vx - ax * GX) * h;
    mot.vy += (-K * (mot.by - driftY) - C * mot.vy + ay * GY) * h;
    mot.bx += mot.vx * h; mot.by += mot.vy * h;
    mot.vrot += (-14 * (mot.rot - target) - 3.4 * mot.vrot + mot.rate[2] * 2 - mot.vx * .12) * h;
    mot.rot += mot.vrot * h;
    const sqT = clamp(ay * .008 + mot.vy * .0006, -.12, .12);              // si allunga e si schiaccia come una goccia
    mot.vsq += (-45 * (mot.sq - sqT) - 4.5 * mot.vsq) * h;
    mot.sq += mot.vsq * h;
  }
  mot.bx = soft(mot.bx, 62); mot.by = soft(mot.by, 72); mot.rot = soft(mot.rot, 38); mot.sq = soft(mot.sq, .18);
  // le mani restano un po' indietro rispetto al volto, come in acqua
  const kh = 1 - Math.exp(-dt / .3);
  mot.hx += (mot.bx - mot.hx) * kh; mot.hy += (mot.by - mot.hy) * kh;
  mot.zoom = lerp(mot.zoom, clamp(-az * .01, -.09, .09), 1 - Math.exp(-dt / .25));
}

async function startMotion(gesture) {
  if (!S.motion || !window.DeviceMotionEvent) { updateSensorHint(); return; }
  if (!mot.on) {
    addEventListener('devicemotion', onMotion); mot.on = true;
    // se entro qualche secondo non arriva nessun dato, i sensori non ci sono (o sono bloccati)
    clearTimeout(sens.timer);
    sens.timer = setTimeout(() => { if (!mot.has && !(IOS && !mot.asked)) { sens.acc = false; sens.gyro = false; updateSensorHint(); } }, 3000);
  }
  // iOS (e alcuni browser recenti): i dati arrivano solo dopo il consenso, chiesto con un tocco
  const DM = window.DeviceMotionEvent;
  if (gesture && !mot.has && !mot.asked && typeof DM.requestPermission === 'function') {
    mot.asked = true;
    try {
      if (await DM.requestPermission() !== 'granted') { sens.acc = false; toast('Senza il permesso ai sensori di movimento non posso sentire come mi muovi.'); }
      else { clearTimeout(sens.timer); sens.timer = setTimeout(() => { if (!mot.has) { sens.acc = false; updateSensorHint(); } }, 3000); }
    } catch { mot.asked = false; }
    updateSensorHint();
  }
}
function stopMotion() {
  removeEventListener('devicemotion', onMotion); clearTimeout(sens.timer);
  Object.assign(mot, { on: false, has: false, lin: [0, 0, 0], rate: [0, 0, 0], tx: 0, ty: 0, vorX: 0, vorY: 0, faceDown: false, basePitch: null, tiltT: 0, htilt: 0 });
  sens.acc = sens.gyro = null; updateSensorHint();
}
const motionGesture = () => { if (!mot.has && !mot.asked) startMotion(true); };
addEventListener('click', motionGesture, true);
addEventListener('touchend', motionGesture, true);
