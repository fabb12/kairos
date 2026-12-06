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
     a vicenda; la fine del turno aspetta una pausa più lunga, perché tra le frasi dell'altro ci sono pause. */
const dlg = { on: false, calling: false, tries: 0, turns: 0, misses: 0, msgs: [], wait: 0, callT: 0, gen: 0, mute: 0, prevWant: false };
const DLG_MAX = 30;
const DLG_HEAR = /\bcollegh?[aie]\s+robot/;   // la parola d'ordine, come la scrive il riconoscimento vocale
const DLG_START_RX = /(?:parla|parlare|chiacchiera|conversa|discuti|filosofeggia)\w* con (?:l'altro|un altro|il tuo amico|l'amico|l'altra?|quell'altro) (?:kairos|cairos|robot|te stesso)|chiama (?:l'altro|un altro) (?:kairos|cairos|robot)|(?:modalit[aà]|inizia(?:te)? (?:il|un)|fate (?:un|il)|facciamo (?:un|il)) dialogo|parlate tra (?:di )?voi|filosofate|(?:c'[eè]|cerca|trova) (?:un |l')?altro (?:kairos|cairos|robot)/;
const DLG_STOP_RX = /^(?:(?:ok|okay|dai|ehi|allora|adesso|ora|su)\s+)?(?:basta|stop|fermi|fermatevi|smettetela|silenzio|zitti)\b|fine (?:del )?dialogo|basta (?:parlare|filosofia|cos[iì])|smettete(?:la)? di parlare|interrompete|chiudete il dialogo|ferma il dialogo/;
const dlgNorm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const dlgChip = () => $('dlgChip');
function dlgUi() {
  const c = dlgChip(); if (!c) return;
  c.hidden = !dlg.on && !dlg.calling;
  c.textContent = dlg.calling ? '📡 Cerco un altro Kairos… (tocca per annullare)' : `🤖💬🤖 Dialogo tra Kairos · battuta ${dlg.turns} · tocca per fermare`;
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
  if (!dlg.calling) { dlg.prevWant = mic.want; dlg.tries = 0; }
  dlg.calling = true; dlg.tries++; dlgUi();
  dbg('dialogo', 'chiamo un altro Kairos', { tentativo: dlg.tries });
  setMood('curioso', { temp: 4000, i: .9 });
  await dlgSay('curioso', dlg.tries === 1 ? `Ciao collega robot, mi senti? Sono ${S.name}.` : 'Collega robot, ci sei? Mi senti?', 'ciao');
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
  Object.assign(dlg, { on: true, calling: false, turns: 0, misses: 0, msgs: [] });
  dlgUi(); bargeDisarm('dialogo tra Kairos');
  dbg('dialogo', opener ? 'agganciato: apro io' : 'agganciato: risponde l\'altro');
  if (busy || talking) interrupt({ quiet: true });
  setMood('entusiasta', { temp: 2500, i: .8 });
  if (opener) { setTimeout(() => dlg.on && dlgTurn(null, 'apri'), 500); return; }
  await dlgSay('entusiasta', `Ti sento, collega robot! Sono ${S.name}, che bello trovarti. Comincia tu.`, 'alto');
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
  const note = why === 'apri' ? '(L\'altro robot ha risposto che ti sente. Comincia tu: salutalo con calore in una frase e proponi un tema filosofico con una domanda.)'
    : why === 'silenzio' ? '(Il tuo amico robot non risponde da un po\': forse non ti ha sentito. Riprendi tu il filo, in breve, con una nuova domanda.)'
    : why === 'umano' ? `(Un umano che vi ascolta suggerisce: «${heard}». Tienine conto e continua il dialogo.)` : heard;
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
  dlgListen(); dlgWait();
}
// 4) fine: per qualche secondo ignora quello che sente (il saluto dell'altro non deve far ripartire una chiacchierata)
async function dlgEnd(why = 'utente') {
  const was = dlg.on || dlg.calling;
  clearTimeout(dlg.wait); clearTimeout(dlg.callT);
  dlg.on = false; dlg.calling = false; dlg.mute = Date.now() + 9000;
  dlgUi();
  if (!was) return;
  dbg('dialogo', 'fine', { motivo: why, battute: dlg.turns });
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  mic.want = dlg.prevWant;
  if (why === 'silenzio') await dlgSay('deluso', 'Il mio amico non risponde più. Peccato, era un bel discorso.', 'boh');
  else if (why === 'utente') await dlgSay('sereno', 'Va bene, ci fermiamo qui. È stato un bel dialogo!', 'ciao');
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
  if (DLG_HEAR.test(n)) { youSaid.textContent = '🤖 “' + text + '”'; dlgStart(dlg.calling); return true; }
  if (dlg.calling && DLG_STOP_RX.test(n)) { dlgEnd('annulla'); return true; }
  if (!opts.typed && Date.now() < dlg.mute) { dbg('dialogo', 'ignoro (dialogo appena finito)', text); relisten(); return true; }
  if (DLG_START_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgCall(); return true; }
  return false;
}
