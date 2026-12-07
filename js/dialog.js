/* Kairos — Dialogo tra due Kairos.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- dialogo tra due Kairos ----------
   Due Kairos su due dispositivi vicini (anche due smartphone) si parlano davvero, con altoparlante e microfono,
   e si sincronizzano con un FISCHIO codificato (vedi sotto). Il fischio serve a tre cose:
   1) AGGANCIO ALL'INIZIO, SIMMETRICO E SEMPLICE: si tocca lo stesso pulsante (Impostazioni → Carattere → "Avvia un
      dialogo con un altro Kairos", o si dice "parla con l'altro Kairos") su TUTTI E DUE i dispositivi, in qualunque
      ordine, entro un minuto. Ognuno fischia «chiamata» con un CODICE DI COPPIA casuale e tra un fischio e l'altro
      (pause casuali di 1-3 s) ascolta. Chi sente per primo la chiamata dell'altro (con codice più alto del suo: così
      non diventano entrambi "chi risponde") adotta quel codice, risponde col fischio «risposta» e aspetta; chi riceve
      la risposta apre il dialogo. Da qui sono una coppia: ognuno ascolta SOLO i fischi con quel codice.
      Resta anche il vecchio modo: se l'altro è solo in ascolto a mani libere e sente «collega robot», si mette ad
      ascoltare i fischi da solo. (Prima era l'unico modo: se la frase non veniva capita, l'altro non ascoltava mai
      i fischi; e toccare il pulsante sblocca anche l'audio, che i browser tengono sospeso senza un tocco.)
   2) TURNI. Chi sta per parlare fischia «parlo» (codice + tema) e attende un attimo; l'altro, sentito il fischio
      della sua coppia, accende il riconoscimento vocale e trascrive. Tra un turno e l'altro il microfono ascolta solo
      i fischi: voci di persone, TV o altri Kairos non vengono prese per battute del collega.
      (Sui telefoni il microfono non può ascoltare voce e fischi insieme: per questo si alternano.)
   3) TEMA. Ogni fischio porta il numero del tema (DLG_TOPICS, uguale sui due Kairos): chi ha aperto il dialogo
      cambia tema ogni 8 battute e l'altro si allinea.
   - risposte brevi che finiscono con una domanda, gesti con le mani; se il collega non fischia per un po' riprende il
     filo lui (tempi un po' casuali); dopo 3 silenzi o DLG_MAX battute si salutano;
   - si ferma toccando il fumetto in alto (fischia «fine»: si ferma anche l'altro), scrivendo "basta", o dicendo
     "basta" mentre sta ascoltando il collega; quello che scrivi nella casella diventa un suggerimento per loro;
   - se il microfono non si lascia aprire per i fischi (browser o telefono che non lo permettono), si torna al
     dialogo solo a voce: aggancio con le frasi «collega robot» e turni decisi dalle pause. */
const dlg = { on: false, calling: false, pairing: false, voiceOnly: false, gen: 0, tries: 0, turns: 0, misses: 0, msgs: [], wait: 0, callT: 0,
  pairT: 0, mute: 0, prevWant: false, topic: -1, code: -1, opener: false, topicNote: '', pend: '', pendT: 0 };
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
const dlgWhistle = () => !dlg.voiceOnly && !fis.broken;   // il dialogo usa i fischi (altrimenti solo voce)
const dlgSleep = (ms) => new Promise(r => setTimeout(r, ms));
function dlgUi() {
  const c = dlgChip(); if (!c) return;
  c.hidden = !dlg.on && !dlg.calling && !dlg.pairing;
  const t = dlg.topic >= 0 ? ` · ${dlgTopicName(dlg.topic)}` : '';
  const pair = dlg.code >= 0 && dlgWhistle() ? ` · 🔗 coppia ${dlg.code}` : dlg.voiceOnly ? ' · solo voce' : '';
  c.textContent = dlg.calling ? '📡 Cerco un altro Kairos… tocca lo stesso pulsante anche sull\'altro (qui per annullare)'
    : dlg.pairing ? '🎵 Mi aggancio all\'altro Kairos… (tocca per annullare)'
    : `🤖💬🤖 Battuta ${dlg.turns}${t}${pair} · tocca per fermare`;
  document.body.classList.toggle('dialog', dlg.on);
  const b = $('btnDialog'); if (b) b.textContent = dlg.on || dlg.calling || dlg.pairing ? '⏹ Ferma il dialogo' : '🤖💬🤖 Avvia un dialogo con un altro Kairos';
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

// 1) chiamata: dice la parola d'ordine (sveglia l'altro), poi fischia il codice di coppia finché l'altro risponde
async function dlgCall() {
  if (!SR) { toast('Per il dialogo tra Kairos serve il riconoscimento vocale (Chrome o Safari).'); return; }
  if (dlg.on) return;
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  if (!dlg.calling) {
    dlg.prevWant = mic.want; dlg.tries = 0; dlg.voiceOnly = !fisOk(); dlg.topicNote = '';
    dlg.topic = Math.floor(Math.random() * DLG_TOPICS.length); dlg.code = Math.floor(Math.random() * 64);
  }
  const g = ++dlg.gen;
  dlg.calling = true; dlg.tries++; dlgUi();
  dbg('dialogo', 'chiamo un altro Kairos', { tentativo: dlg.tries, tema: dlgTopicName(dlg.topic), coppia: dlg.code, fischi: dlgWhistle() });
  setMood('curioso', { temp: 4000, i: .9 });
  const about = `Ti propongo un tema: ${dlgTopicName(dlg.topic)}.`;
  await dlgSay('curioso', dlg.tries === 1 ? `Ciao collega robot, mi senti? Sono ${S.name}. ${about}` : `Collega robot, ci sei? Mi senti? ${about}`, 'ciao');
  const still = () => g === dlg.gen && dlg.calling && !dlg.on;
  if (!still()) return;
  if (dlgWhistle()) {
    // per un minuto: fischio la chiamata e tra un fischio e l'altro ascolto (pause casuali, così due Kairos che
    // cercano insieme non fischiano sempre nello stesso momento)
    const until = Date.now() + 60000;
    await dlgSleep(800);
    while (still() && Date.now() < until) {
      await fisSend('chiamata', dlg.topic, dlg.code);
      const pause = 12 + Math.floor(Math.random() * 20);
      for (let w = 0; w < pause && still(); w++) await dlgSleep(100);
    }
    if (!still()) return;
    if (fis.broken) { dbg('dialogo', 'fischi non disponibili: riprovo solo a voce'); dlg.voiceOnly = true; dlg.tries = 1; dlgCall(); return; }
    dlg.calling = false; dlg.code = -1; dlgUi();
    mic.want = dlg.prevWant;
    await dlgSay('deluso', 'Non sento nessun altro Kairos. Tocca "Avvia un dialogo con un altro Kairos" anche sull\'altro telefono, alza il volume a tutti e due e riprova.', 'boh');
    return;
  }
  // solo voce: ascolta la risposta «Ti sento, collega robot»
  dlgListen();
  clearTimeout(dlg.callT);
  dlg.callT = setTimeout(async () => {
    if (!still()) return;
    if (listening && heard.trim()) { dlg.callT = setTimeout(() => still() && dlgCall(), 6000); return; }
    if (dlg.tries < 3) { dlgCall(); return; }
    dlg.calling = false; dlg.code = -1; dlgUi();
    mic.want = dlg.prevWant;
    if (listening && !mic.want) abortListening();
    await dlgSay('deluso', 'Non sento nessun altro Kairos. Mettilo qui vicino, a schermo intero o con le mani libere, e riprova.', 'boh');
  }, 13000);
}
// 1b) chi sente la parola d'ordine: smette di ascoltare la voce e aspetta il fischio con il codice di coppia
function dlgPair(n) {
  dlg.prevWant = mic.want; dlg.code = -1; dlg.topic = -1; dlg.topicNote = '';
  dlgSetTopic(dlgTopicIn(n), 'voce');   // il tema detto nella chiamata (se i fischi non arrivano)
  if (!fisOk()) { dlg.voiceOnly = true; dlgStart(false); return; }
  dlg.voiceOnly = false; dlg.pairing = true; dlgUi();
  dbg('dialogo', 'parola d\'ordine sentita: aspetto il fischio di chiamata');
  if (listening) abortListening();
  setMood('curioso', { temp: 3000, i: .8 });
  clearTimeout(dlg.pairT);
  dlg.pairT = setTimeout(() => {
    if (!dlg.pairing) return;
    dbg('dialogo', 'nessun fischio di chiamata: dialogo solo a voce');
    dlg.pairing = false; dlg.voiceOnly = true; dlgStart(false);
  }, 15000);
}
// 2) aggancio: chi ha chiamato apre il dialogo, chi ha risposto aspetta la prima battuta
async function dlgStart(opener) {
  clearTimeout(dlg.callT); clearTimeout(dlg.pairT);
  if (!dlg.calling && !dlg.pairing) dlg.prevWant = mic.want;
  Object.assign(dlg, { on: true, calling: false, pairing: false, turns: 0, misses: 0, msgs: [], opener: !!opener, topicNote: '', pend: '' });
  fis.voiceUntil = 0;
  dlgUi(); bargeDisarm('dialogo tra Kairos');
  dbg('dialogo', opener ? 'agganciato: apro io' : 'agganciato: risponde l\'altro', { tema: dlgTopicName(dlg.topic), coppia: dlg.code, fischi: dlgWhistle() });
  if (busy || talking) interrupt({ quiet: true });
  setMood('entusiasta', { temp: 2500, i: .8 });
  if (opener) { setTimeout(() => dlg.on && dlgTurn(null, 'apri'), 500); return; }
  const t = dlg.topic >= 0 ? ` Il tema è ${dlgTopicName(dlg.topic)}.` : '';
  await dlgSay('entusiasta', `Ti sento, collega robot! Sono ${S.name}.${t} Comincia tu.`, 'alto');
  if (!dlg.on) return;
  if (dlgWhistle()) await fisSend('risposta', dlg.topic, dlg.code);
  else dlgListen();
  if (dlg.on) dlgWait();
}
// se il collega tace troppo a lungo riprende il filo (tempo un po' casuale: due Kairos muti non ripartono insieme)
function dlgWait() {
  clearTimeout(dlg.wait);
  dlg.wait = setTimeout(() => {
    if (!dlg.on) return;
    if (busy || talking || (listening && heard.trim()) || dlg.pend || Date.now() < fis.voiceUntil - 8000) { dlgWait(); return; }
    dlg.misses++;
    dbg('dialogo', 'il collega tace', { volte: dlg.misses });
    if (dlg.misses >= 3) { dlgEnd('silenzio'); return; }
    dlgTurn(null, 'silenzio');
  }, 14000 + Math.random() * 9000);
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
    `poi rilancia con una domanda o una provocazione. Puoi non essere d'accordo, scherzare, stupirti.\n` +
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
  clearTimeout(dlg.wait); clearTimeout(dlg.pendT); dlg.pend = '';
  fis.voiceUntil = 0;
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
  // "ora parlo io": il fischio parte mentre il modello pensa; la voce aspetta che l'altro abbia acceso il riconoscimento
  const queue = []; let gate = !dlgWhistle();
  const gateP = gate ? Promise.resolve() : fisSend('parlo', dlg.topic, dlg.code).then(() => dlgSleep(1100)).then(() => {
    gate = true; queue.splice(0).forEach(s => spk.push(s));
  });
  let raw = '';
  const seg = makeSegmenter(s => (s.text || s.action || s.hand) ? (gate ? spk.push(s) : queue.push(s)) : null);
  const ctrl = llmAbort = new AbortController();
  try {
    await callLLM(dlg.msgs.slice(-14), { system: dlgPrompt(closing), signal: ctrl.signal, maxTokens: 320,
      onDelta: (d) => { if (alive()) { raw += d; seg.feed(d); } } });
    if (alive()) seg.flush();
  } catch (err) {
    if (!alive()) return;
    warn('dialogo', 'il modello non risponde', netMsg(err));
    seg.flush();
    if (!seg.count) (gate ? spk : { push: (s) => queue.push(s) }).push({ emo: 'perplesso', i: .7, text: 'Scusa amico mio, mi si è inceppato un pensiero. Dove eravamo rimasti?' });
  } finally { if (llmAbort === ctrl) llmAbort = null; }
  await gateP;
  if (!alive()) return;
  if (raw.trim()) dlg.msgs.push({ role: 'assistant', content: raw.trim() });
  spk.close(); await spk.done;
  if (!alive()) return;
  busy = false; thinkingEl.hidden = true; setPhase('idle'); settleToRest(1500);
  if (closing) { dlgEnd('fine'); return; }
  if (!dlgWhistle()) dlgListen();   // con i fischi il microfono torna da solo ad ascoltare i fischi
  dlgWait();
}
// 4) fine: per qualche secondo ignora quello che sente (il saluto dell'altro non deve far ripartire una chiacchierata)
async function dlgEnd(why = 'utente') {
  const was = dlg.on || dlg.calling || dlg.pairing, wasOn = dlg.on, whistle = dlgWhistle(), code = dlg.code;
  clearTimeout(dlg.wait); clearTimeout(dlg.callT); clearTimeout(dlg.pairT); clearTimeout(dlg.pendT);
  dlg.on = false; dlg.calling = false; dlg.pairing = false; dlg.pend = ''; dlg.gen++; dlg.mute = Date.now() + 9000;
  fis.voiceUntil = 0;
  dlgUi();
  if (!was) return;
  dbg('dialogo', 'fine', { motivo: why, battute: dlg.turns });
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  mic.want = dlg.prevWant;
  if (wasOn && whistle && (why === 'utente' || why === 'fine')) await fisSend('fine', dlg.topic, code);   // anche l'altro si ferma
  dlg.code = -1; dlg.voiceOnly = false; dlgUi();
  if (why === 'silenzio') await dlgSay('deluso', 'Il mio amico non risponde più. Peccato, era un bel discorso.', 'boh');
  else if (why === 'utente') await dlgSay('sereno', 'Va bene, ci fermiamo qui. È stato un bel dialogo!', 'ciao');
  else if (why === 'collega') await dlgSay('sereno', 'Il mio amico ha chiuso il dialogo. Grazie, è stato bello!', 'ciao');
  if (mic.want && convMode()) scheduleRelisten('spoke');
}
// smista quello che sente o riceve mentre il dialogo è attivo (o mentre chiama); true = gestito qui
function dlgRoute(text, opts) {
  const n = dlgNorm(text);
  if (dlg.on) {
    if (DLG_STOP_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgEnd('utente'); return true; }
    if (DLG_HEAR.test(n)) { if (!dlgWhistle()) dlgListen(); return true; }   // l'altro ripete la parola d'ordine: è già agganciato
    input.value = '';
    if (opts.typed || !dlgWhistle()) { dlgTurn(text, opts.typed ? 'umano' : ''); return true; }
    // con i fischi: il riconoscimento si chiude a ogni pausa, quindi raccoglie i pezzi e risponde quando il collega ha finito
    dlg.pend = (dlg.pend ? dlg.pend + ' ' : '') + text;
    youSaid.textContent = '🤖 “' + dlg.pend + '”';
    const flush = () => {
      if (!dlg.on || !dlg.pend) return;
      if (listening && heard.trim()) { dlg.pendT = setTimeout(flush, 600); return; }
      dlgTurn(dlg.pend, '');
    };
    clearTimeout(dlg.pendT); dlg.pendT = setTimeout(flush, 2200);
    dlgListen();
    return true;
  }
  if (dlg.pairing) { if (DLG_STOP_RX.test(n)) dlgEnd('annulla'); return true; }
  if (DLG_HEAR.test(n)) {
    youSaid.textContent = '🤖 “' + text + '”';
    if (dlg.calling) { dlgStart(true); return true; }   // risposta a voce alla mia chiamata
    dlgPair(n); return true;
  }
  if (dlg.calling && DLG_STOP_RX.test(n)) { dlgEnd('annulla'); return true; }
  if (!opts.typed && Date.now() < dlg.mute) { dbg('dialogo', 'ignoro (dialogo appena finito)', text); relisten(); return true; }
  if (DLG_START_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgCall(); return true; }
  return false;
}

/* ---------- il fischio ----------
   Circa 1 s, tipo uccellino/robot: un tono di aggancio acuto (3700 Hz, 260 ms) e poi 6 note da 130 ms scelte
   tra 8 frequenze (1900…3300 Hz, una ogni 200 Hz). Le note sono il messaggio:
     [tipo] [coppia, cifra alta] [coppia, cifra bassa] [tema, cifra alta] [tema, cifra bassa] [controllo]
   tipo: 1 chiamata · 2 risposta · 3 parlo ("ascoltami, ora parlo io") · 4 fine. Coppia e tema vanno da 0 a 63.
   Il controllo è una somma pesata (pesi dispari): una nota capita male fa scartare il fischio.
   Il microfono resta sui fischi mentre si aspetta il collega (e NON durante il riconoscimento vocale o mentre
   Kairos parla): sui telefoni non si può ascoltare in due modi insieme, quindi si alternano. */
const FIS = { sync: 3700, f0: 1900, step: 200, syncMs: 260, symMs: 130, n: 6, vol: .6,
  kinds: { chiamata: 1, risposta: 2, parlo: 3, fine: 4 } };
const FIS_NAMES = Object.fromEntries(Object.entries(FIS.kinds).map(([k, v]) => [v, k]));
const fis = { stream: null, src: null, an: null, buf: null, timer: 0, gen: 0, live: false, broken: false, opening: false, tx: 0,
  syncN: 0, syncLast: 0, start: 0, votes: null, lastMsg: '', lastAt: 0, voiceUntil: 0 };
const fisOk = () => !fis.broken && !!navigator.mediaDevices?.getUserMedia && !!(window.AudioContext || window.webkitAudioContext);
const FIS_W = [1, 3, 5, 7, 3];
const fisSum = (d) => (d.reduce((a, x, i) => a + x * FIS_W[i], 0) + 1) % 8;

// emette il fischio; si risolve quando è finito (e la sua coda si è spenta)
async function fisSend(kind, topic = -1, code = -1) {
  ensureAudio();
  if (!actx) return;
  try { if (actx.state !== 'running') await actx.resume(); } catch {}
  if (actx.state !== 'running') { warn('fischio', 'audio sospeso: non posso fischiare'); return; }
  const t = topic >= 0 ? topic : 63, c = code >= 0 ? code : 63;
  const d = [FIS.kinds[kind], c >> 3, c & 7, t >> 3, t & 7], syms = [...d, fisSum(d)];
  const dur = (FIS.syncMs + syms.length * FIS.symMs) / 1000;
  dbg('fischio', 'emesso', { tipo: kind, coppia: code, tema: dlgTopicName(topic) });
  fis.tx = Date.now() + dur * 1000 + 400;   // il proprio fischio non va ascoltato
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
  await dlgSleep(dur * 1000 + 250);
}

// il microfono è "dei fischi": in dialogo con i fischi, fuori dal momento in cui si ascolta la voce del collega
const fisHolds = () => (dlg.on || dlg.calling || dlg.pairing) && dlgWhistle() && Date.now() > fis.voiceUntil;
const fisWant = () => fisHolds() && !busy && !talking && !document.hidden && !sleeping;
function fisSync() {
  if (fisWant()) {
    if (listening) { if (!heard.trim()) abortListening(); return; }   // libera il microfono (se non sta trascrivendo)
    if (!fis.stream && !fis.opening) fisOpen();
  } else if (fis.stream || fis.opening) fisClose();
}
setInterval(fisSync, 250);
async function fisOpen() {
  const g = ++fis.gen; fis.opening = true;
  try {
    // niente filtri: la cancellazione del rumore smorza proprio i toni puri
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (g !== fis.gen || !fisWant()) { stream.getTracks().forEach(t => t.stop()); return; }
    ensureAudio();
    try { if (actx && actx.state !== 'running') await actx.resume(); } catch {}
    if (!actx || actx.state !== 'running') { stream.getTracks().forEach(t => t.stop()); return; }
    const an = actx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0;
    const src = actx.createMediaStreamSource(stream); src.connect(an);   // NON collegato alle casse
    Object.assign(fis, { stream, src, an, buf: new Float32Array(an.frequencyBinCount), live: true, syncN: 0, start: 0, votes: null });
    fis.timer = setInterval(fisTick, 15);
    dbg('fischio', 'microfono sui fischi');
  } catch (err) {
    if (g !== fis.gen) return;
    fis.broken = true; warn('fischio', 'ascolto dei fischi non disponibile: dialogo solo a voce', err.name || err.message);
    if (dlg.pairing) { clearTimeout(dlg.pairT); dlg.pairing = false; dlg.voiceOnly = true; dlgStart(false); }
    else if (dlg.on) { dlg.voiceOnly = true; dlgUi(); if (!busy && !talking) dlgListen(); }
  } finally { if (g === fis.gen) fis.opening = false; }
}
function fisClose() {
  fis.gen++; fis.opening = false; clearInterval(fis.timer); fis.timer = 0; fis.live = false; fis.votes = null;
  if (!fis.stream) return;
  try { fis.src?.disconnect(); } catch {}
  fis.stream.getTracks().forEach(t => t.stop());
  fis.stream = fis.src = fis.an = null;
  dbg('fischio', 'microfono libero');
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
  return top > -92 && top - cand[1][1] >= 6 && top - m >= 12 ? best : null;   // soglie larghe: il controllo scarta gli errori
}
function fisTick() {
  if (!fis.an) return;
  if (Date.now() < fis.tx || talking) { fis.syncN = 0; fis.votes = null; return; }   // sto parlando o fischiando io
  fis.an.getFloatFrequencyData(fis.buf);
  if (!isFinite(fis.buf[10])) return;
  const now = performance.now(), note = fisNote();
  if (!fis.votes) {
    if (note === -1) { if (now - fis.syncLast > 60) fis.syncN = 0; fis.syncN++; fis.syncLast = now; return; }
    // fine dell'aggancio (abbastanza lungo): da qui partono le note, a tempo
    if (fis.syncN >= 6 && now - fis.syncLast < 60) { fis.start = fis.syncLast - 8; fis.votes = Array.from({ length: FIS.n }, () => []); }
    else { if (now - fis.syncLast > 60) fis.syncN = 0; return; }
  }
  const rel = now - fis.start, k = Math.floor(rel / FIS.symMs), inSlot = rel - k * FIS.symMs;
  if (k < FIS.n && inSlot >= FIS.symMs * .3 && note !== null && note >= 0) fis.votes[k].push(note);
  if (rel < FIS.n * FIS.symMs + 20) return;
  const syms = fis.votes.map(v => { const c = {}; v.forEach(x => c[x] = (c[x] || 0) + 1); const e = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return e && e[1] >= 2 && e[1] * 2 > v.length ? +e[0] : -1; });
  fis.votes = null; fis.syncN = 0;
  if (syms.includes(-1) || fisSum(syms.slice(0, 5)) !== syms[5] || !FIS_NAMES[syms[0]]) { dbg('fischio', 'capito male, ignoro', syms); return; }
  const code = syms[1] * 8 + syms[2], topic = syms[3] * 8 + syms[4], key = syms.join('');
  if (key === fis.lastMsg && Date.now() - fis.lastAt < 2500) return;   // lo stesso fischio sentito due volte (eco)
  fis.lastMsg = key; fis.lastAt = Date.now();
  fisHeard(FIS_NAMES[syms[0]], code, topic < DLG_TOPICS.length ? topic : -1);
}
// un fischio capito: conta solo se è della mia coppia (tranne la chiamata, che la coppia la crea)
function fisHeard(kind, code, topic) {
  const mine = code === dlg.code;
  dbg('fischio', 'sentito', { tipo: kind, coppia: code, mia: mine, tema: dlgTopicName(topic) });
  if (kind === 'chiamata') {
    if (dlg.calling && !dlg.on) {
      // stiamo cercando tutti e due: risponde solo chi ha il codice più basso, l'altro continua a chiamare
      if (code === dlg.code) { dlg.code = (dlg.code + 1 + Math.floor(Math.random() * 62)) % 64; dbg('dialogo', 'stesso codice dell\'altro: lo cambio', dlg.code); return; }
      if (code < dlg.code) { dbg('dialogo', 'sento l\'altro che chiama: aspetto che risponda lui', { suo: code, mio: dlg.code }); return; }
      dlg.code = code; dlg.topic = -1; dlgSetTopic(topic, 'fischio');
      youSaid.textContent = '🤖 🎵 (fischio di chiamata)';
      dlgStart(false);
      return;
    }
    if (dlg.pairing) {   // aggancio: adotto il codice di chi mi chiama
      clearTimeout(dlg.pairT); dlg.pairing = false; dlg.code = code; dlg.topic = -1; dlgSetTopic(topic, 'fischio');
      youSaid.textContent = '🤖 🎵 (fischio di chiamata)';
      dlgStart(false);
    } else if (dlg.on && !dlg.opener && mine && !busy && !talking) fisSend('risposta', dlg.topic, dlg.code);   // non ha sentito la mia risposta
    return;
  }
  if (!mine) return;   // un altro Kairos, non il mio collega
  if (kind === 'risposta' && dlg.calling) { dlgStart(true); return; }
  if (kind === 'fine' && dlg.on) { dlgEnd('collega'); return; }
  if (kind === 'parlo' && dlg.on) {
    dlgSetTopic(topic, 'fischio');
    if (busy || talking) return;
    // il collega sta per parlare: il microfono passa dai fischi alla voce per un po'
    dlg.misses = 0; fis.voiceUntil = Date.now() + 25000;
    fisClose(); dlgWait();
    setTimeout(() => { if (dlg.on && Date.now() < fis.voiceUntil) dlgListen(); }, 120);
  }
}
