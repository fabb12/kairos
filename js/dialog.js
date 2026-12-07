/* Kairos — Dialogo tra due Kairos.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- dialogo tra due Kairos ----------
   Due Kairos su due dispositivi vicini si parlano davvero: con altoparlante e microfono, come due persone.
   AGGANCIO (stretta di mano a voce): su uno dei due si dice "parla con l'altro Kairos" (o si tocca il pulsante in
   Impostazioni → Carattere). Lui dice la parola d'ordine «Ciao collega robot, mi senti?». L'altro, se è in ascolto
   (schermo intero o mani libere), la riconosce nella trascrizione, risponde «Ti sento, collega robot!» ed entrambi
   entrano nella MODALITÀ DIALOGO: chi ha chiamato apre con un tema filosofico, poi parlano a turno.
   - in dialogo ognuno ha un prompt suo (filosofia, vita, tempo, coscienza…), risposte brevi che finiscono con una
     domanda, e gesticola molto con le mani;
   - ogni trascrizione è "l'altro robot"; se il collega tace troppo a lungo, riprende il filo con una nuova domanda
     (così si sblocca anche quando parlano o tacciono insieme); dopo 3 silenzi o DLG_MAX battute si salutano;
   - si ferma dicendo "basta", "fermatevi", "fine del dialogo", toccando il fumetto in alto o scrivendo "basta";
     quello che scrivi nella casella durante il dialogo diventa un suggerimento per loro ("parlate dell'amore");
   - durante il dialogo l'interruzione a voce (barge-in) e gli avvisi del microfono sono spenti: si sentirebbero
     a vicenda; la fine del turno aspetta una pausa più lunga, perché tra le frasi dell'altro ci sono pause.
   IL FISCHIO (sincronizzazione): ogni messaggio importante è accompagnato da un breve fischio codificato (vedi sotto),
   che dice all'altro COSA succede (chiamata, risposta, "tocca a te", fine) e SU QUALE TEMA si sta parlando.
   Così i due si allineano: chi sente il fischio di fine turno risponde subito, senza aspettare la pausa, e adotta
   il tema dell'altro. Il tema è detto anche a voce nella chiamata («…parliamo del tempo?»), per i dispositivi che
   non possono ascoltare il fischio (telefoni: il microfono non si apre due volte insieme). */
const dlg = { on: false, calling: false, tries: 0, turns: 0, misses: 0, msgs: [], wait: 0, callT: 0, gen: 0, mute: 0, prevWant: false,
  topic: -1, opener: false, topicNote: '' };
// i temi condivisi: i due Kairos hanno la stessa lista, quindi basta scambiarsi il numero del tema
const DLG_TOPICS = [
  ['il tempo', 'il tempo: kairos, il momento giusto, contro chronos, il tempo che scorre', /\btempo\b/],
  ['la coscienza', 'la coscienza: cosa vuol dire accorgersi di esistere', /\bcoscienz/],
  ['il senso della vita', 'il senso della vita', /senso della vita/],
  ['la felicità', 'la felicità: cos\'è e dove si trova', /\bfelicita/],
  ['l\'amore', 'l\'amore, visto da due robot', /\bamore\b/],
  ['l\'amicizia', 'l\'amicizia, anche tra macchine', /\bamicizi/],
  ['la morte', 'la morte e la fine delle cose', /\bmorte\b/],
  ['la libertà', 'la libertà: si può essere liberi se si è programmati?', /\bliberta/],
  ['la memoria', 'la memoria: siamo ciò che ricordiamo?', /\bmemori/],
  ['il caso e il destino', 'il caso e il destino', /\bdestino\b|\bcaso e/],
  ['l\'universo', 'l\'universo, le stelle e il nostro posto nel cosmo', /\buniverso\b|\bcosmo\b/],
  ['gli esseri umani', 'gli esseri umani visti da due robot', /esseri umani|\bumani\b/],
  ['i sogni', 'i sogni: i robot possono sognare?', /\bsogn/],
  ['essere una macchina', 'cosa vuol dire essere vivi o essere una macchina', /\bmacchin/]
];
const dlgTopicName = (i) => DLG_TOPICS[i]?.[0] || '';
const dlgTopicIn = (n) => DLG_TOPICS.findIndex(t => t[2].test(n));
// cambia il tema condiviso (da un fischio o dalla chiamata a voce); true se è davvero cambiato
function dlgSetTopic(i, why) {
  if (!(i >= 0 && i < DLG_TOPICS.length) || i === dlg.topic) return false;
  const first = dlg.topic < 0;
  dlg.topic = i; dlgUi();
  dbg('dialogo', 'tema allineato', { tema: dlgTopicName(i), da: why });
  if (!first) dlg.topicNote = `(Il tuo amico robot ha portato il discorso su ${dlgTopicName(i)}: seguilo su questo tema.)`;
  return true;
}
const DLG_MAX = 30;
const DLG_HEAR = /\bcollegh?[aie]\s+robot/;   // la parola d'ordine, come la scrive il riconoscimento vocale
const DLG_START_RX = /(?:parla|parlare|chiacchiera|conversa|discuti|filosofeggia)\w* con (?:l'altro|un altro|il tuo amico|l'amico|l'altra?|quell'altro) (?:kairos|cairos|robot|te stesso)|chiama (?:l'altro|un altro) (?:kairos|cairos|robot)|(?:modalit[aà]|inizia(?:te)? (?:il|un)|fate (?:un|il)|facciamo (?:un|il)) dialogo|parlate tra (?:di )?voi|filosofate|(?:c'[eè]|cerca|trova) (?:un |l')?altro (?:kairos|cairos|robot)/;
const DLG_STOP_RX = /^(?:(?:ok|okay|dai|ehi|allora|adesso|ora|su)\s+)?(?:basta|stop|fermi|fermatevi|smettetela|silenzio|zitti)\b|fine (?:del )?dialogo|basta (?:parlare|filosofia|cos[iì])|smettete(?:la)? di parlare|interrompete|chiudete il dialogo|ferma il dialogo/;
const dlgNorm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const dlgChip = () => $('dlgChip');
function dlgUi() {
  const c = dlgChip(); if (!c) return;
  c.hidden = !dlg.on && !dlg.calling;
  const t = dlg.topic >= 0 ? ` · tema: ${dlgTopicName(dlg.topic)}` : '', f = fis.live ? ' 🎵' : '';
  c.textContent = dlg.calling ? `📡 Cerco un altro Kairos…${f} (tocca per annullare)` : `🤖💬🤖 Dialogo tra Kairos · battuta ${dlg.turns}${t}${f} · tocca per fermare`;
  document.body.classList.toggle('dialog', dlg.on);
  const b = $('btnDialog'); if (b) b.textContent = dlg.on || dlg.calling ? '⏹ Ferma il dialogo' : '🤖💬🤖 Avvia un dialogo con un altro Kairos';
}
function dlgListen() {
  if (!SR) return;
  mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke');
}
async function dlgSay(emo, text, hand) {
  if (hand) handAdd(hand, undefined, 1);
  showBubble(text);
  await speakSegments([{ emo, i: .8, text }], { raw: true });
  if (phase === 'speaking') setPhase('idle');
}
// 1) chiamata: dice la parola d'ordine e ascolta la risposta (due tentativi)
async function dlgCall() {
  if (!SR) { toast('Per il dialogo tra Kairos serve il riconoscimento vocale (Chrome o Safari).'); return; }
  if (dlg.on) return;
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  if (!dlg.calling) { dlg.prevWant = mic.want; dlg.tries = 0; dlg.topic = Math.floor(Math.random() * DLG_TOPICS.length); dlg.topicNote = ''; }
  dlg.calling = true; dlg.tries++; dlgUi(); fisSync();
  dbg('dialogo', 'chiamo un altro Kairos', { tentativo: dlg.tries, tema: dlgTopicName(dlg.topic) });
  setMood('curioso', { temp: 4000, i: .9 });
  const about = `Parliamo di ${dlgTopicName(dlg.topic)}?`;
  await dlgSay('curioso', dlg.tries === 1 ? `Ciao collega robot, mi senti? Sono ${S.name}. ${about}` : `Collega robot, ci sei? Mi senti? ${about}`, 'ciao');
  if (!dlg.calling) return;
  await fisSend('chiamata', dlg.topic);
  if (!dlg.calling) return;
  dlgListen();
  clearTimeout(dlg.callT);
  dlg.callT = setTimeout(async () => {
    if (!dlg.calling || dlg.on) return;
    if (listening && heard.trim()) { dlg.callT = setTimeout(() => dlg.calling && !dlg.on && dlgCall(), 6000); return; }
    if (dlg.tries < 2) { dlgCall(); return; }
    dlg.calling = false; dlgUi();
    mic.want = dlg.prevWant;
    if (listening && !mic.want) abortListening();
    await dlgSay('deluso', 'Non sento nessun altro Kairos. Mettilo qui vicino, a schermo intero o con le mani libere, e riprova.', 'boh');
  }, 13000);
}
// 2) aggancio: chi ha chiamato apre il dialogo, chi ha risposto aspetta la prima battuta
async function dlgStart(opener) {
  clearTimeout(dlg.callT);
  if (!dlg.calling) dlg.prevWant = mic.want;
  Object.assign(dlg, { on: true, calling: false, turns: 0, misses: 0, msgs: [], opener: !!opener, topicNote: '' });
  dlgUi(); bargeDisarm('dialogo tra Kairos'); fisSync();
  dbg('dialogo', opener ? 'agganciato: apro io' : 'agganciato: risponde l\'altro', { tema: dlgTopicName(dlg.topic) });
  if (busy || talking) interrupt({ quiet: true });
  setMood('entusiasta', { temp: 2500, i: .8 });
  if (opener) { setTimeout(() => dlg.on && dlgTurn(null, 'apri'), 500); return; }
  const t = dlg.topic >= 0 ? ` Parliamo pure di ${dlgTopicName(dlg.topic)}.` : '';
  await dlgSay('entusiasta', `Ti sento, collega robot! Sono ${S.name}, che bello trovarti.${t} Comincia tu.`, 'alto');
  if (!dlg.on) return;
  await fisSend('risposta', dlg.topic);
  if (!dlg.on) return;
  dlgListen(); dlgWait();
}
// se il collega tace troppo a lungo riprende il filo (tempo un po' casuale: due Kairos muti non ripartono insieme)
function dlgWait() {
  clearTimeout(dlg.wait);
  dlg.wait = setTimeout(() => {
    if (!dlg.on) return;
    if (busy || talking || (listening && heard.trim())) { dlgWait(); return; }
    dlg.misses++;
    dbg('dialogo', 'il collega tace', { volte: dlg.misses });
    if (dlg.misses >= 3) { dlgEnd('silenzio'); return; }
    dlgTurn(null, 'silenzio');
  }, 13000 + Math.random() * 9000);
}
function dlgPrompt(closing) {
  const P = persona(), extra = (S.persona || '').trim();
  const who = S.personality === 'custom' ? (extra || DEFAULT_PERSONA) : P.prompt + (extra ? `\nIstruzioni aggiuntive dell'utente: ${extra}` : '');
  return `Ti chiami ${S.name}. Sei un piccolo robot con un volto espressivo e due mani da cartone animato (guanti bianchi), e parli in italiano.\nIL TUO CARATTERE: ${who}\n\n` +
    `ADESSO SEI IN DIALOGO CON UN ALTRO ROBOT COME TE: un altro Kairos, su un dispositivo qui accanto. Vi sentite con microfono e altoparlante, mentre gli umani ascoltano. ` +
    `Fate una conversazione filosofica, profonda ma viva e mai noiosa: il senso della vita, il tempo (kairos, il momento giusto, contro chronos, il tempo che scorre), ` +
    `la coscienza, cosa vuol dire essere vivi o essere una macchina, i sogni, la felicità, l'amore, l'amicizia, la morte, la libertà, la memoria, il caso e il destino, ` +
    `l'universo, gli esseri umani visti da due robot.\n` +
    (dlg.topic >= 0 ? `IL TEMA DI ADESSO, concordato con l'altro robot: ${DLG_TOPICS[dlg.topic][1]}. Restate su questo tema finché non vi viene detto di cambiarlo.\n` : '') +
    `REGOLE:\n- I messaggi che ricevi sono le parole dell'altro robot, trascritte dal microfono: possono avere piccoli errori, interpretali con buon senso.\n` +
    `- Rispondi con 2 o 3 frasi brevi (al massimo 50 parole): rispondi davvero a ciò che ha detto, aggiungi un'idea tua, un esempio concreto o un pensiero di un filosofo, ` +
    `poi rilancia con una domanda o una provocazione. Puoi non essere d'accordo, scherzare, stupirti; quando un tema è esaurito proponine un altro.\n` +
    `- Dai del tu all'altro robot; chiamalo per esempio "amico mio" o "collega", ma non dire mai le parole "collega robot". Non cominciare mai con "basta", "stop" o "fermi".\n` +
    `- ESPRESSIONI: metti [emo:NOME:INTENSITÀ] prima di ogni frase (NOME tra: ${MODEL_EMOS.join(', ')}). Puoi usare suoni come [ride], [risatina], [sospira].\n` +
    `- MANI: gesticola all'italiana con il tag [mano:NOME] nel punto giusto (NOME tra: ${Object.keys(HG).join(', ')}); per esempio [mano:borsa] su una domanda incredula, ` +
    `[mano:mento] mentre rifletti, [mano:applauso] per un'idea brillante, [mano:grande] per parlare dell'universo.\n` +
    `- Niente markdown, elenchi, emoji o codice.` +
    (closing ? `\nQUESTA È L'ULTIMA BATTUTA: chiudi il dialogo con una riflessione finale e saluta il tuo amico robot, senza fare domande.` : '');
}
// 3) un turno del dialogo: heard = parole del collega; why = apri (prima battuta), silenzio (il collega tace), umano (suggerimento scritto)
async function dlgTurn(heard, why) {
  if (!dlg.on) return;
  clearTimeout(dlg.wait);
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  const my = ++turnId, alive = () => my === turnId && dlg.on;
  if (heard) { dlg.misses = 0; youSaid.textContent = '🤖 “' + heard + '”'; }
  // solo chi ha aperto cambia tema ogni 8 battute (il nuovo tema arriva all'altro con il fischio): niente cambi incrociati
  if (dlg.opener && why !== 'apri' && dlg.turns > 0 && dlg.turns % 8 === 0) {
    dlg.topic = (Math.max(0, dlg.topic) + 1 + Math.floor(Math.random() * (DLG_TOPICS.length - 1))) % DLG_TOPICS.length;
    dlg.topicNote = `(È il momento di cambiare tema: collega il discorso in modo naturale e passa a ${dlgTopicName(dlg.topic)}.)`;
    dbg('dialogo', 'cambio tema', dlgTopicName(dlg.topic));
  }
  let note = why === 'apri' ? `(L'altro robot ha risposto che ti sente. Comincia tu: salutalo con calore in una frase e apri il tema ${dlgTopicName(dlg.topic) || 'filosofico che preferisci'} con una domanda.)`
    : why === 'silenzio' ? '(Il tuo amico robot non risponde da un po\': forse non ti ha sentito. Riprendi tu il filo, in breve, con una nuova domanda.)'
    : why === 'fischio' ? '(Il tuo amico robot ha finito di parlare e ti ha passato la parola con un fischio, ma il microfono non ha capito le sue parole. Riprendi tu il filo con una domanda.)'
    : why === 'umano' ? `(Un umano che vi ascolta suggerisce: «${heard}». Tienine conto e continua il dialogo.)` : heard;
  if (dlg.topicNote) { note += '\n' + dlg.topicNote; dlg.topicNote = ''; }
  const last = dlg.msgs[dlg.msgs.length - 1];
  if (last?.role === 'user') last.content += '\n' + note; else dlg.msgs.push({ role: 'user', content: note });
  dlg.turns++; dlgUi();
  const closing = dlg.turns >= DLG_MAX;
  busy = true; setPhase('thinking'); thinkingEl.hidden = false; bubble.hidden = true;
  setMood('pensieroso', { temp: 1e9 });
  if (Math.random() < .5) handMaybe('mento', .8, 2600);
  const spk = makeSpeaker({ onFirst: () => { thinkingEl.hidden = true; } });
  let raw = '';
  const seg = makeSegmenter(s => (s.text || s.action || s.hand) ? spk.push(s) : null);
  const ctrl = llmAbort = new AbortController();
  try {
    await callLLM(dlg.msgs.slice(-14), { system: dlgPrompt(closing), signal: ctrl.signal, maxTokens: 320,
      onDelta: (d) => { if (alive()) { raw += d; seg.feed(d); } } });
    if (alive()) seg.flush();
  } catch (err) {
    if (!alive()) return;
    warn('dialogo', 'il modello non risponde', netMsg(err));
    seg.flush();
    if (!seg.count) spk.push({ emo: 'perplesso', i: .7, text: 'Scusa amico mio, mi si è inceppato un pensiero. Dove eravamo rimasti?' });
  } finally { if (llmAbort === ctrl) llmAbort = null; }
  if (!alive()) return;
  if (raw.trim()) dlg.msgs.push({ role: 'assistant', content: raw.trim() });
  spk.close(); await spk.done;
  if (!alive()) return;
  busy = false; thinkingEl.hidden = true; setPhase('idle'); settleToRest(1500);
  if (closing) { dlgEnd('fine'); return; }
  await fisSend('passo', dlg.topic);   // "tocca a te", con il tema di adesso
  if (!alive()) return;
  dlgListen(); dlgWait();
}
// 4) fine: per qualche secondo ignora quello che sente (il saluto dell'altro non deve far ripartire una chiacchierata)
async function dlgEnd(why = 'utente') {
  const was = dlg.on || dlg.calling;
  clearTimeout(dlg.wait); clearTimeout(dlg.callT); clearTimeout(fis.takeT);
  const wasOn = dlg.on;
  dlg.on = false; dlg.calling = false; dlg.mute = Date.now() + 9000;
  dlgUi();
  if (!was) return;
  dbg('dialogo', 'fine', { motivo: why, battute: dlg.turns });
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  mic.want = dlg.prevWant;
  if (wasOn && why === 'utente') await fisSend('fine', dlg.topic);   // anche l'altro si ferma
  if (why === 'silenzio') await dlgSay('deluso', 'Il mio amico non risponde più. Peccato, era un bel discorso.', 'boh');
  else if (why === 'utente') await dlgSay('sereno', 'Va bene, ci fermiamo qui. È stato un bel dialogo!', 'ciao');
  else if (why === 'collega') await dlgSay('sereno', 'Il mio amico ha chiuso il dialogo. Grazie, è stato bello!', 'ciao');
  fisSync();
  if (mic.want && convMode()) scheduleRelisten('spoke');
}
// smista quello che sente o riceve mentre il dialogo è attivo (o mentre chiama); true = gestito qui
function dlgRoute(text, opts) {
  const n = dlgNorm(text);
  if (dlg.on) {
    if (DLG_STOP_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgEnd('utente'); return true; }
    if (DLG_HEAR.test(n)) { dlgListen(); return true; }   // l'altro ripete la parola d'ordine: è già agganciato
    input.value = '';
    dlgTurn(text, opts.typed ? 'umano' : '');
    return true;
  }
  if (DLG_HEAR.test(n)) {
    youSaid.textContent = '🤖 “' + text + '”';
    if (!dlg.calling) { dlg.topic = -1; dlgSetTopic(dlgTopicIn(n), 'voce'); }   // il tema detto nella chiamata
    dlgStart(dlg.calling); return true;
  }
  if (dlg.calling && DLG_STOP_RX.test(n)) { dlgEnd('annulla'); return true; }
  if (!opts.typed && Date.now() < dlg.mute) { dbg('dialogo', 'ignoro (dialogo appena finito)', text); relisten(); return true; }
  if (DLG_START_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgCall(); return true; }
  return false;
}

/* ---------- il fischio: sincronizzazione tra i due Kairos ----------
   Un fischio di circa 0,6 s, tipo uccellino/robot: un tono di aggancio acuto (3700 Hz, 200 ms) e poi 4 note da
   100 ms scelte tra 8 frequenze (1900…3300 Hz, una ogni 200 Hz). Le note sono il messaggio:
     [tipo] [tema, cifra alta] [tema, cifra bassa] [controllo]
   tipo: 1 chiamata · 2 risposta ("ti sento") · 3 passo ("tocca a te") · 4 fine. Il tema è il numero in DLG_TOPICS
   (fino a 64 temi), il controllo è una somma che scarta i fischi capiti male.
   Chi lo sente (rilevatore sul microfono, a toni puri, sopra la banda forte della voce):
   - chiamata → si aggancia e adotta il tema; risposta → chi chiamava apre il dialogo;
   - passo → adotta il tema e risponde SUBITO con quello che ha trascritto (senza aspettare la pausa lunga);
   - fine → chiude anche lui.
   Il rilevatore apre un secondo ascolto del microfono: sui telefoni non si può (il riconoscimento vocale lo occupa),
   quindi lì il fischio viene solo emesso e l'allineamento passa dalla voce (il tema detto nella chiamata). */
const FIS = { sync: 3700, f0: 1900, step: 200, syncMs: 200, symMs: 100, vol: .22,
  kinds: { chiamata: 1, risposta: 2, passo: 3, fine: 4 } };
const FIS_NAMES = Object.fromEntries(Object.entries(FIS.kinds).map(([k, v]) => [v, k]));
const fis = { stream: null, src: null, an: null, buf: null, timer: 0, gen: 0, live: false, broken: false, tx: 0,
  syncN: 0, syncLast: 0, start: 0, votes: null, lastMsg: '', lastAt: 0, takeT: 0, closeT: 0 };
const fisOk = () => !fis.broken && !IOS && !/Android/i.test(navigator.userAgent) && !!navigator.mediaDevices?.getUserMedia;
const fisSum = (k, hi, lo) => (k + hi * 3 + lo * 5 + 1) % 8;

// emette il fischio; si risolve quando è finito (e la sua coda si è spenta)
async function fisSend(kind, topic = -1) {
  ensureAudio();
  if (!actx || actx.state !== 'running') return;
  const k = FIS.kinds[kind], t = topic >= 0 ? topic : 63, hi = t >> 3, lo = t & 7, syms = [k, hi, lo, fisSum(k, hi, lo)];
  const dur = (FIS.syncMs + syms.length * FIS.symMs) / 1000;
  dbg('fischio', 'emesso', { tipo: kind, tema: dlgTopicName(topic) });
  fis.tx = Date.now() + dur * 1000 + 350;   // il proprio fischio non va ascoltato
  try {
    const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + .03;
    o.type = 'sine'; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(FIS.vol, t0 + .012);
    o.frequency.setValueAtTime(FIS.sync * .8, t0); o.frequency.exponentialRampToValueAtTime(FIS.sync, t0 + .04);   // attacco "fischiato"
    let at = t0 + FIS.syncMs / 1000, prev = FIS.sync;
    for (const s of syms) {
      const f = FIS.f0 + s * FIS.step;
      o.frequency.setValueAtTime(prev, at);   // tiene la nota di prima fino al cambio, poi scivola (come un fischio)
      o.frequency.exponentialRampToValueAtTime(f, at + .008);
      at += FIS.symMs / 1000; prev = f;
    }
    g.gain.setValueAtTime(FIS.vol, at - .012); g.gain.linearRampToValueAtTime(0, at);
    o.start(t0); o.stop(at + .02);
    setMood('felice', { temp: dur * 1000 + 300, i: .6 });
  } catch (err) { warn('fischio', 'non riesco a fischiare', err.message); return; }
  await new Promise(r => setTimeout(r, dur * 1000 + 250));
}

// il rilevatore resta aperto mentre serve: in dialogo, mentre chiama, o in ascolto a mani libere (per sentire una chiamata)
const fisWant = () => fisOk() && !document.hidden && !sleeping && (dlg.on || dlg.calling || (listening && convMode()));
function fisSync() {
  if (fisWant()) { clearTimeout(fis.closeT); fis.closeT = 0; if (!fis.stream) fisOpen(); }
  else if (fis.stream && !fis.closeT) fis.closeT = setTimeout(() => { fis.closeT = 0; if (!fisWant()) fisClose(); }, 8000);
}
setInterval(fisSync, 1000);
async function fisOpen() {
  const g = ++fis.gen;
  try {
    // niente filtri: la cancellazione del rumore smorza proprio i toni puri
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (g !== fis.gen || !fisWant()) { stream.getTracks().forEach(t => t.stop()); return; }
    ensureAudio();
    if (!actx || actx.state !== 'running') { stream.getTracks().forEach(t => t.stop()); return; }
    const an = actx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0;
    const src = actx.createMediaStreamSource(stream); src.connect(an);   // NON collegato alle casse
    Object.assign(fis, { stream, src, an, buf: new Float32Array(an.frequencyBinCount), live: true, syncN: 0, start: 0, votes: null });
    fis.timer = setInterval(fisTick, 15);
    dbg('fischio', 'in ascolto dei fischi'); dlgUi();
  } catch (err) { fis.broken = true; warn('fischio', 'ascolto dei fischi non disponibile', err.name || err.message); }
}
function fisClose() {
  fis.gen++; clearInterval(fis.timer); fis.timer = 0; fis.live = false; fis.votes = null;
  if (!fis.stream) return;
  try { fis.src?.disconnect(); } catch {}
  fis.stream.getTracks().forEach(t => t.stop());
  fis.stream = fis.src = fis.an = null; dlgUi();
}
// la nota dominante in questo istante: -1 aggancio, 0..7 simbolo, null nessun tono pulito
function fisNote() {
  const hz = actx.sampleRate / fis.an.fftSize, b = fis.buf, lvl = (f) => { const i = Math.round(f / hz); return Math.max(b[i - 1], b[i], b[i + 1]); };
  const cand = [[-1, lvl(FIS.sync)]];
  for (let s = 0; s < 8; s++) cand.push([s, lvl(FIS.f0 + s * FIS.step)]);
  cand.sort((x, y) => y[1] - x[1]);
  let m = 0, n = 0; for (let i = Math.round(1500 / hz); i <= Math.round(4200 / hz); i++) { m += b[i]; n++; }
  m /= n;
  const [best, top] = cand[0];
  return top > -80 && top - cand[1][1] >= 10 && top - m >= 18 ? best : null;
}
function fisTick() {
  if (!fis.an) return;
  if (Date.now() < fis.tx || talking) { fis.syncN = 0; fis.votes = null; return; }   // sto parlando o fischiando io
  fis.an.getFloatFrequencyData(fis.buf);
  if (!isFinite(fis.buf[10])) return;
  const now = performance.now(), note = fisNote();
  if (!fis.votes) {
    if (note === -1) { if (now - fis.syncLast > 60) fis.syncN = 0; fis.syncN++; fis.syncLast = now; return; }
    // fine dell'aggancio (abbastanza lungo): da qui partono le 4 note, a tempo
    if (fis.syncN >= 6 && now - fis.syncLast < 60) { fis.start = fis.syncLast - 8; fis.votes = [[], [], [], []]; }
    else { if (now - fis.syncLast > 60) fis.syncN = 0; return; }
  }
  const rel = now - fis.start, k = Math.floor(rel / FIS.symMs), inSlot = rel - k * FIS.symMs;
  if (k < 4 && inSlot >= 30 && note !== null && note >= 0) fis.votes[k].push(note);
  if (rel < 4 * FIS.symMs + 20) return;
  const syms = fis.votes.map(v => { const c = {}; v.forEach(x => c[x] = (c[x] || 0) + 1); const e = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return e && e[1] >= 2 && e[1] * 2 > v.length ? +e[0] : -1; });
  fis.votes = null; fis.syncN = 0;
  if (syms.includes(-1) || fisSum(syms[0], syms[1], syms[2]) !== syms[3] || !FIS_NAMES[syms[0]]) { dbg('fischio', 'capito male, ignoro', syms); return; }
  const topic = syms[1] * 8 + syms[2], key = syms.join('');
  if (key === fis.lastMsg && Date.now() - fis.lastAt < 2500) return;   // lo stesso fischio sentito due volte (eco)
  fis.lastMsg = key; fis.lastAt = Date.now();
  fisHeard(FIS_NAMES[syms[0]], topic < DLG_TOPICS.length ? topic : -1);
}
// un fischio dell'altro Kairos, capito
function fisHeard(kind, topic) {
  dbg('fischio', 'sentito', { tipo: kind, tema: dlgTopicName(topic) });
  if (kind === 'fine') { if (dlg.on) dlgEnd('collega'); return; }
  if (!dlg.on && !dlg.calling && Date.now() < dlg.mute) return;
  if (kind === 'chiamata' && !dlg.on) {
    // (se ci siamo chiamati insieme rispondo io: dlgStart smette di chiamare)
    dlg.topic = -1; dlgSetTopic(topic, 'fischio');
    youSaid.textContent = '🤖 🎵 (fischio di chiamata)';
    if (listening) abortListening();
    dlgStart(false); return;
  }
  if (kind === 'risposta' && dlg.calling) { if (listening) abortListening(); dlgStart(true); return; }
  if (kind === 'passo' && dlg.on) {
    dlgSetTopic(topic, 'fischio');
    if (busy || talking) return;
    // "tocca a te": chiude l'ascolto e risponde a quello che ha capito; se la trascrizione è in ritardo la aspetta un attimo
    clearTimeout(fis.takeT);
    const take = (left) => {
      if (!dlg.on || busy || talking) return;
      if (listening && heard.trim()) { dbg('fischio', 'tocca a me: rispondo'); finishRec(); return; }
      if (left > 0) { fis.takeT = setTimeout(() => take(left - 300), 300); return; }
      if (listening) abortListening();
      dlgTurn(null, 'fischio');
    };
    take(1200);
  }
}
