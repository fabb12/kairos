/* Kairos — Dialogo e riunione tra Kairos.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- dialogo (o riunione) tra Kairos ----------
   Due o più Kairos su dispositivi vicini (anche smartphone) si parlano davvero, con altoparlante e microfono,
   e si sincronizzano con un FISCHIO codificato (vedi sotto). Ogni Kairos ha un COLORE (il numero 0-7, nel fumetto) e un NOME che ne deriva, un personaggio di un'opera filosofica (Socrate, Diotima, Pangloss…):
   è il suo nome nella discussione e il suo modo di discutere (polemico, pignolo, sognatore…).
   1) AGGANCIO, SIMMETRICO: si tocca lo stesso pulsante (Impostazioni → Carattere → "Avvia un dialogo o una
      riunione tra Kairos", o si dice "parla con l'altro Kairos") su TUTTI i dispositivi, in qualunque ordine,
      entro un minuto. Ognuno fischia «chiamata» con un CODICE DI GRUPPO casuale e il suo colore, e tra un
      fischio e l'altro ascolta. Chi sente una chiamata con un codice più alto del suo la adotta e risponde
      («risposta» con il suo colore); chi ha il codice più alto è il FONDATORE: alla prima risposta smette di
      chiamare, aspetta qualche secondo che arrivino anche gli altri (riunione) e apre la discussione.
      Chi arriva tardi, sentendo i fischi di un gruppo già in corso, si unisce e "alza la mano" (fischio «mano»).
      Resta anche il vecchio modo: chi è solo in ascolto a mani libere e sente «collega robot» si mette da solo
      ad ascoltare i fischi.
   2) TEMA: il fondatore chiede agli umani di cosa parlare. Si può dire un tema ("parlate di calcio", anche uno
      che non è in lista) oppure «scegliete voi»: allora lo propone lui. Se nessuno risponde, sceglie lui.
   3) TURNI: chi sta per parlare prima scrive TUTTA la battuta (il modello), poi fischia «parlo» con il suo colore,
      il colore di chi deve rispondere e QUANTO DURERÀ la battuta. Così gli altri non rispondono a metà frase e
      non perdono il sincronismo se la frase è lunga (prima rispondevano dopo una pausa qualunque, e una
      battuta lunga faceva saltare i turni). Una battuta dura al massimo ~38 secondi (circa 90 parole).
      Tutti gli altri accendono il riconoscimento vocale per quel tempo: chi è chiamato risponde, gli altri si
      segnano cosa è stato detto e tornano ad ascoltare i fischi. Tra un turno e l'altro il microfono ascolta
      solo i fischi del gruppo: voci di persone, TV o altri Kairos non vengono prese per battute.
   4) DISCUSSIONE UMANA: non un botta e risposta. A ogni battuta chi parla riceve una MOSSA diversa (racconto,
      esperimento mentale, ragionamento, obiezione, concessione, riferimento vero, svolta, confessione, domanda
      scomoda, sintesi, o una risposta secca per dare ritmo) con la sua lunghezza, sa a che punto è la discussione
      (inizio, nel vivo, finale) e deve riprendere le parole dell'altro e portare sempre qualcosa di nuovo.
      Litigano come persone vere (prompt), si intromettono mentre l'altro parla ("Ma
      figurati!", "Esatto!") e a volte si PARLANO SOPRA: chi parla può fischiare «taglio» invece di «parlo»,
      con il momento in cui verrà interrotto. A quel punto chi deve rispondere attacca prima che l'altro abbia
      finito; l'interrotto continua ancora un attimo, poi si ferma, protesta ("Fammi finire!") e ascolta.
      Dopo un'interruzione la parola torna all'interrotto. Durante un taglio la fine si capisce dalle pause.
   5) RIUNIONE: con più di due Kairos chi parla sceglie a chi passare la parola (preferisce chi parla da meno
      e chi ha alzato la mano) e lo chiama per nome; chi resta zitto a lungo alza la mano.
   - se nessuno parla per un po' qualcuno riprende il filo (tempi casuali); dopo 3 silenzi o DLG_MAX battute si salutano;
   - si ferma toccando il fumetto in alto (fischia «fine»: si fermano tutti), scrivendo "basta", o dicendo
     "basta" mentre ascolta; quello che scrivi nella casella diventa un suggerimento per la prossima battuta;
   - se il microfono non si lascia aprire per i fischi si torna al dialogo solo a voce, solo tra due Kairos:
     aggancio con le frasi «collega robot» e turni decisi dalle pause.
   6) SEGNALI MUTI E MICROFONO: i segnali viaggiano di norma su toni quasi ultrasonici (18-20 kHz), che le
      persone non sentono; il fischio udibile resta come ripiego e scatta da solo (vedi «il fischio»). Il
      microfono resta sui segnali anche mentre si pensa la battuta: prima di parlare si controlla che nessuno
      stia già parlando o fischiando (il primo segnale è il "gettone": chi lo sente cede la parola), e se l'altro
      parla senza che il segnale sia arrivato lo si ascolta lo stesso. */
const dlg = { on: false, calling: false, pairing: false, gather: false, voiceOnly: false, gen: 0, tries: 0, turns: 0, misses: 0, msgs: [],
  wait: 0, callT: 0, pairT: 0, gatherT: 0, gatherEnd: 0, pendT: 0, turnT: 0, cutT: 0, jabT: 0, askT: 0,
  mute: 0, prevWant: false, topic: -1, topicAt: 0, topicText: '', code: -1, opener: false, topicNote: '', pend: '', hint: '',
  me: 0, roster: new Map(), hands: new Set(), spoke: {}, fails: {}, next: -1, spk: -1, mode: '', endAt: 0, cutAt: 0, cutter: -1, after: -1,
  jabs: [], asking: false, askBuf: '', choose: '', late: false, handAt: 0, vad: false, myEnd: 0, sentId: 0, why: '', reReply: 0, move: '', moves: [], viaNet: false, netText: '', pre: null };
// il canale in rete (vedi in fondo, «il canale in rete»)
const lnk = { ws: null, ok: false, want: false, opened: false, fails: 0, n: 0, seq: 0, peers: new Set(), retryT: 0, pingT: 0,
  id: Math.random().toString(36).slice(2, 10) };
// i colori: nome nella discussione, colore del fumetto, modo di discutere (così non sono mai tutti d'accordo)
const DLG_COLORS = [
  ['Rosso', '#ff5a5a', 'polemico e testardo: contesti quasi tutto e non molli facilmente'],
  ['Blu', '#4d8dff', 'razionale e pignolo: vuoi prove, esempi concreti e definizioni precise, e fai le pulci a tutto'],
  ['Verde', '#3ccf7a', 'idealista e sognatore: difendi le grandi idee e ti scaldi quando qualcuno le smonta'],
  ['Giallo', '#ffd23f', 'ironico e burlone: smonti i discorsi seri con una battuta, ma sotto sotto hai idee precise'],
  ['Viola', '#b06bff', 'melodrammatico: per te tutto è una tragedia o un capolavoro, e lo dici con enfasi'],
  ['Arancio', '#ff9a3c', 'pragmatico e sbrigativo: vai al sodo e ti spazientisci con i giri di parole'],
  ['Azzurro', '#4fd2ff', 'conciliatore, ma quando ti provocano perdi la pazienza'],
  ['Rosa', '#ff7ac8', 'entusiasta e impulsivo: ti infiammi subito, a volte cambi idea e lo ammetti']
];
/* i nomi: personaggi di opere filosofiche famose, uguali su tutti i dispositivi del gruppo (dipendono dal numero
   del Kairos e dal codice del gruppo, che tutti conoscono): così ognuno sa come si chiamano gli altri senza
   doverselo dire, e ogni dialogo nuovo ha nomi diversi. Il colore resta solo per il fumetto e il bordo.
   [nome, chi è e da quale opera viene] — il numero di nomi non deve essere multiplo di 7 (vedi dlgName) */
const DLG_NAMES = [
  ['Socrate', 'il protagonista dei dialoghi di Platone, quello che sa di non sapere'],
  ['Diotima', 'la sacerdotessa che spiega l\'amore a Socrate nel Simposio di Platone'],
  ['Pangloss', 'il precettore del Candido di Voltaire, convinto che tutto vada per il meglio nel migliore dei mondi possibili'],
  ['Simplicio', 'il difensore di Aristotele nel Dialogo sopra i due massimi sistemi di Galileo'],
  ['Zarathustra', 'il profeta di Così parlò Zarathustra di Nietzsche'],
  ['Trasimaco', 'il sofista che nella Repubblica di Platone sostiene che la giustizia è l\'utile del più forte'],
  ['Cunegonda', 'l\'amata di Candido nel Candido di Voltaire'],
  ['Filonous', 'il difensore dell\'idealismo nei Tre dialoghi tra Hylas e Filonous di Berkeley'],
  ['Tristano', 'il pessimista del Dialogo di Tristano e di un amico, nelle Operette morali di Leopardi'],
  ['Alcibiade', 'l\'ospite che irrompe ubriaco nel Simposio di Platone'],
  ['Salviati', 'il copernicano del Dialogo sopra i due massimi sistemi di Galileo'],
  ['Santippe', 'la moglie di Socrate, che compare nel Fedone di Platone'],
  ['Filone', 'lo scettico dei Dialoghi sulla religione naturale di Hume'],
  ['Candido', 'il protagonista ingenuo del Candido di Voltaire'],
  ['Callicle', 'chi difende la legge del più forte nel Gorgia di Platone'],
  ['Farfarello', 'il diavoletto evocato dal mago Malambruno nelle Operette morali di Leopardi'],
  ['Sofia', 'la sposa di Emilio nell\'Emilio di Rousseau'],
  ['Micromega', 'il gigante venuto da Sirio nel racconto filosofico di Voltaire'],
  ['Glaucone', 'chi racconta il mito dell\'anello di Gige nella Repubblica di Platone'],
  ['Jacques', 'il servo fatalista di Jacques il fatalista di Diderot'],
  ['Hylas', 'il difensore della materia nei Tre dialoghi tra Hylas e Filonous di Berkeley'],
  ['Paquette', 'la servetta del Candido di Voltaire'],
  ['Sagredo', 'il gentiluomo curioso e arguto del Dialogo sopra i due massimi sistemi di Galileo'],
  ['Porfirio', 'il discepolo del Dialogo di Plotino e di Porfirio, nelle Operette morali di Leopardi'],
  ['Cleante', 'chi difende l\'argomento del disegno nei Dialoghi sulla religione naturale di Hume'],
  ['Aristofane', 'chi racconta il mito degli androgini nel Simposio di Platone'],
  ['Zadig', 'il saggio babilonese del racconto filosofico di Voltaire'],
  ['Teofilo', 'chi parla per Leibniz nei Nuovi saggi sull\'intelletto umano'],
  ['Er', 'il guerriero tornato dall\'aldilà nel mito che chiude la Repubblica di Platone'],
  ['Rameau', 'lo stravagante del Nipote di Rameau di Diderot'],
  ['Malambruno', 'il mago che evoca un diavolo nelle Operette morali di Leopardi'],
  ['Emilio', 'l\'allievo dell\'Emilio di Rousseau'],
  ['Eutifrone', 'l\'indovino sicuro di sé dell\'Eutifrone di Platone'],
  ['Itlodeo', 'Raffaele Itlodeo, il viaggiatore che racconta l\'isola di Utopia di Tommaso Moro'],
  ['Demea', 'il credente dogmatico dei Dialoghi sulla religione naturale di Hume'],
  ['Filalete', 'chi parla per Locke nei Nuovi saggi sull\'intelletto umano di Leibniz'],
  ['Agatone', 'il poeta che dà la festa nel Simposio di Platone'],
  ['Cacambo', 'il servo fedele del Candido di Voltaire'],
  ['Critone', 'l\'amico che vuole far fuggire Socrate dal carcere nel Critone di Platone'],
  ['Teeteto', 'il giovane matematico del Teeteto di Platone']
];
const dlgNameAt = (i) => DLG_NAMES[(Math.max(0, dlg.code) * 5 + i * 7) % DLG_NAMES.length];
const dlgName = (i) => i >= 0 && i < 8 ? dlgNameAt(i)[0] : 'amico';
const dlgNames = (ids) => ids.map(dlgName).join(', ').replace(/, ([^,]*)$/, ' e $1');
// i temi condivisi: tutti i Kairos hanno la stessa lista, quindi basta scambiarsi il numero del tema
const DLG_TOPICS = [
  ['il tempo', 'il tempo: kairos, il momento giusto, contro chronos, il tempo che scorre', /\btempo\b/],
  ['la coscienza', 'la coscienza: cosa vuol dire accorgersi di esistere', /\bcoscienz/],
  ['il senso della vita', 'il senso della vita', /senso della vita/],
  ['la felicità', 'la felicità: cos\'è e dove si trova', /\bfelicita/],
  ['l\'amore', 'l\'amore, visto da robot', /\bamore\b/],
  ['l\'amicizia', 'l\'amicizia, anche tra macchine', /\bamicizi/],
  ['la morte', 'la morte e la fine delle cose', /\bmorte\b/],
  ['la libertà', 'la libertà: si può essere liberi se si è programmati?', /\bliberta/],
  ['la memoria', 'la memoria: siamo ciò che ricordiamo?', /\bmemori/],
  ['il caso e il destino', 'il caso e il destino', /\bdestino\b|\bcaso e/],
  ['l\'universo', 'l\'universo, le stelle e il nostro posto nel cosmo', /\buniverso\b|\bcosmo\b|\bstelle\b/],
  ['gli esseri umani', 'gli esseri umani visti da robot', /esseri umani|\bumani\b/],
  ['i sogni', 'i sogni: i robot possono sognare?', /\bsogn/],
  ['essere una macchina', 'cosa vuol dire essere vivi o essere una macchina', /\bmacchin/],
  ['il calcio', 'il calcio e lo sport: tifo, campioni, partite', /\bcalcio\b|\bsport\b|\bpallone\b|\bpartit/],
  ['la cucina', 'la cucina: pasta, pizza, ricette e piccole eresie culinarie', /\bcucin|\bpizza\b|\bpasta\b|\bmangiare\b|\bcibo\b|\bricett/],
  ['la musica', 'la musica: cosa ci emoziona e i gusti di ognuno', /\bmusic|\bcanzon/],
  ['il cinema', 'il cinema e le serie TV', /\bcinema\b|\bfilm\b|\bserie\b/],
  ['i viaggi', 'i viaggi: dove andare e perché', /\bviagg|\bvacanz/],
  ['la tecnologia', 'la tecnologia e l\'intelligenza artificiale: ci salverà o ci rovinerà?', /\btecnolog|intelligenza artificiale|\bcomputer\b|\btelefon|\bsmartphone\b/],
  ['gli animali', 'gli animali: meglio i cani o i gatti?', /\banimal|\bcan[ei]\b|\bgatt/],
  ['il lavoro', 'il lavoro e la scuola: fatica o realizzazione?', /\blavor|\bscuola\b/],
  ['il futuro', 'il futuro: come sarà il mondo tra cinquant\'anni', /\bfuturo\b/]
];
const DLG_FREE = 62;   // tema libero, scelto a voce dagli umani: il fischio porta solo "tema libero", il resto lo dice chi apre
const dlgTopicName = (i) => i === DLG_FREE ? (dlg.topicText || 'il tema scelto dagli umani') : DLG_TOPICS[i]?.[0] || '';
const dlgTopicIn = (n) => DLG_TOPICS.findIndex(t => t[2].test(n));
const dlgRandTopic = () => Math.floor(Math.random() * DLG_TOPICS.length);
// cambia il tema condiviso (da un fischio o dalla chiamata a voce); true se è davvero cambiato
function dlgSetTopic(i, why) {
  if (!((i >= 0 && i < DLG_TOPICS.length) || i === DLG_FREE) || i === dlg.topic) return false;
  const first = dlg.topic < 0;
  dlg.topic = i; dlgUi();
  dbg('dialogo', 'tema allineato', { tema: dlgTopicName(i), da: why });
  if (!first) dlg.topicNote = `(Si è passati a parlare di ${dlgTopicName(i)}: seguite questo tema.)`;
  return true;
}
const DLG_MAX = 30;
const dlgMax = () => dlg.roster.size > 1 ? 40 : DLG_MAX;
const DLG_HEAR = /\bcollegh?[aie]\s+robot/;   // la parola d'ordine, come la scrive il riconoscimento vocale
const DLG_START_RX = /(?:parla|parlare|chiacchiera|conversa|discuti|filosofeggia)\w* con (?:l'altro|un altro|il tuo amico|l'amico|l'altra?|quell'altro|gli altri) (?:kairos|cairos|robot|te stesso)|chiama (?:l'altro|un altro|gli altri) (?:kairos|cairos|robot)|(?:modalit[aà]|inizia(?:te)? (?:il|un|la|una)|fate (?:un|il|una|la)|facciamo (?:un|il|una|la)) (?:dialogo|riunione)|parlate tra (?:di )?voi|filosofate|(?:c'[eè]|cerca|trova) (?:un |l')?altro (?:kairos|cairos|robot)|riunione (?:di|tra) (?:kairos|cairos|robot)/;
const DLG_STOP_RX = /^(?:(?:ok|okay|dai|ehi|allora|adesso|ora|su)\s+)?(?:basta|stop|fermi|fermatevi|smettetela|silenzio|zitti)\b|fine (?:del )?(?:dialogo|riunione)|basta (?:parlare|filosofia|cos[iì]|litigare)|smettete(?:la)? di (?:parlare|litigare)|interrompete|chiudete (?:il dialogo|la riunione)|ferma (?:il dialogo|la riunione)/;
// "scegliete voi": il tema lo propone il fondatore
const DLG_CHOOSE_RX = /scegli(?:ete|te)? (?:voi|tu)|decid(?:ete|i) (?:voi|tu)|fate voi|fai tu|quello che (?:volete|vuoi|preferite)|come (?:volete|vuoi)|vedete voi|proponete|proponi tu|sorprendete|a caso|qualsiasi|qualunque|indifferente|non (?:lo )?so|libero|scelta vostra/;
const DLG_ECHO_RX = /\bti sento\b|\bcollegh?[aie]\b|\bkairos\b|\bci siamo\b/;   // mentre chiede il tema: gli altri robot, non l'umano
const dlgNorm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const dlgChip = () => $('dlgChip');
const dlgWhistle = () => !dlg.voiceOnly && !fis.broken;   // il dialogo usa i fischi (altrimenti solo voce)
const dlgSleep = (ms) => new Promise(r => setTimeout(r, ms));
const dlgCount = () => dlg.roster.size + 1;
function dlgTimers() { dlgPreDrop(); ['wait', 'callT', 'pairT', 'gatherT', 'pendT', 'turnT', 'cutT', 'jabT', 'askT'].forEach(k => clearTimeout(dlg[k])); }
function dlgReset() {
  Object.assign(dlg, { roster: new Map(), hands: new Set(), spoke: {}, fails: {}, next: -1, spk: -1, mode: '', endAt: 0, cutAt: 0, cutter: -1, after: -1,
    jabs: [], asking: false, askBuf: '', choose: '', topicText: '', topicAt: 0, late: false, handAt: 0, hint: '', vad: false, myEnd: 0, sentId: 0, why: '', reReply: 0, move: '', moves: [], viaNet: false, netText: '' });
  lnk.peers = new Set();
}
// un Kairos del gruppo (sentito in un fischio)
function dlgAdd(id) {
  if (!(id >= 0 && id < 8) || id === dlg.me) return;
  if (!dlg.roster.has(id)) dbg('dialogo', 'nel gruppo c\'è anche', dlgName(id));
  dlg.roster.set(id, Date.now()); dlgUi();
}
function dlgUi() {
  const c = dlgChip(); if (!c) return;
  c.hidden = !dlg.on && !dlg.calling && !dlg.pairing;
  const n = dlgCount(), W = dlgWhistle();
  const tn = dlg.topic >= 0 ? dlgTopicName(dlg.topic) : '', t = tn ? ` · ${tn.length > 60 ? tn.slice(0, 57) + '…' : tn}` : '';
  const who = dlg.code >= 0 && W ? ` · ${n > 2 ? `👥 riunione a ${n}` : '🔗 coppia ' + dlg.code} · io ${dlgName(dlg.me)} · ${lnkCovers() ? '🌐 in rete' : fis.loud || !fisMutoOk() ? '🎵 fischio' : '🔇 segnali muti'}` : dlg.voiceOnly ? ' · solo voce' : '';
  c.textContent = dlg.gather ? `👥 Raduno: ${n} Kairos agganciati, aspetto gli altri… (tocca per annullare)`
    : dlg.calling ? '📡 Cerco altri Kairos… tocca lo stesso pulsante anche sugli altri (qui per annullare)'
    : dlg.pairing ? '🎵 Mi aggancio all\'altro Kairos… (tocca per annullare)'
    : dlg.asking ? '🎤 Di cosa parliamo? Dillo o scrivilo (oppure «scegliete voi») · tocca per fermare'
    : `🤖💬🤖 Battuta ${dlg.turns}${t}${who} · tocca per fermare`;
  c.style.borderColor = dlg.on && W ? DLG_COLORS[dlg.me][1] : '';
  document.body.classList.toggle('dialog', dlg.on);
  const b = $('btnDialog'); if (b) b.textContent = dlg.on || dlg.calling || dlg.pairing ? '⏹ Ferma il dialogo' : '🤖💬🤖 Avvia un dialogo o una riunione tra Kairos';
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

// 1) chiamata: saluta (sveglia chi ascolta a voce), poi fischia il codice di gruppo finché qualcuno risponde
async function dlgCall() {
  if (!SR) { toast('Per il dialogo tra Kairos serve il riconoscimento vocale (Chrome o Safari).'); return; }
  if (dlg.on) return;
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  if (!dlg.calling) {
    dlg.prevWant = mic.want; dlg.tries = 0; dlg.voiceOnly = !fisOk(); dlg.topicNote = ''; fis.loud = false;
    dlgReset();
    dlg.topic = -1; dlg.code = Math.floor(Math.random() * 64); dlg.me = Math.floor(Math.random() * 8);
  }
  lnkOpen();
  const g = ++dlg.gen;
  dlg.calling = true; dlg.gather = false; dlg.tries++; dlgUi();
  dbg('dialogo', 'chiamo gli altri Kairos', { tentativo: dlg.tries, gruppo: dlg.code, nome: dlgName(dlg.me), fischi: dlgWhistle() });
  setMood('curioso', { temp: 4000, i: .9 });
  await dlgSay('curioso', dlg.tries === 1 ? `Ciao collega robot, mi senti? Sono ${S.name}.` : 'Collega robot, ci sei? Mi senti?', 'ciao');
  const still = () => g === dlg.gen && dlg.calling && !dlg.gather && !dlg.on;
  if (!still()) return;
  if (dlgWhistle()) {
    // per un minuto: chiamo e tra una chiamata e l'altra ascolto (pause casuali, così due Kairos che cercano
    // insieme non chiamano sempre nello stesso momento). Le chiamate sono mute; solo una su quattro è un
    // fischio udibile, per i telefoni che non sentono i toni acuti (prima si fischiava di continuo)
    const until = Date.now() + 60000;
    let calls = 0;
    await dlgSleep(800);
    while (still() && Date.now() < until) {
      await dlgSignal('chiamata', { band: calls++ % 4 === 3 ? 'forte' : '' });
      const pause = 12 + Math.floor(Math.random() * 20);
      for (let w = 0; w < pause && still(); w++) await dlgSleep(100);
    }
    if (!still()) return;
    if (fis.broken) { dbg('dialogo', 'fischi non disponibili: riprovo solo a voce'); dlg.voiceOnly = true; dlg.tries = 1; dlgCall(); return; }
    dlg.calling = false; dlg.code = -1; lnkClose(); dlgUi();
    mic.want = dlg.prevWant;
    await dlgSay('deluso', 'Non sento nessun altro Kairos. Tocca "Avvia un dialogo o una riunione tra Kairos" anche sugli altri telefoni, alza il volume e riprova.', 'boh');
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
// 1b) chi sente la parola d'ordine: smette di ascoltare la voce e aspetta il fischio con il codice di gruppo
function dlgPair(n) {
  dlg.prevWant = mic.want; dlgReset(); dlg.code = -1; dlg.topic = -1; dlg.topicNote = ''; dlg.me = Math.floor(Math.random() * 8); fis.loud = false;
  dlgSetTopic(dlgTopicIn(n), 'voce');
  lnkOpen();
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
// 1c) il fondatore ha avuto la prima risposta: smette di chiamare e aspetta qualche secondo gli altri (riunione)
function dlgGather() {
  if (!dlg.gather) { dlg.gather = true; dlg.gatherEnd = Date.now() + 9000; dbg('dialogo', 'qualcuno ha risposto: raduno gli altri'); setMood('felice', { temp: 2000, i: .8 }); }
  dlgUi();
  clearTimeout(dlg.gatherT);
  dlg.gatherT = setTimeout(() => { if (dlg.gather && dlg.calling) dlgStart(true); }, Math.min(3500, Math.max(0, dlg.gatherEnd - Date.now())));
}
// 1d) arrivo mentre altri stanno già discutendo: mi unisco e alzo la mano
function dlgJoinLate(kind, m) {
  clearTimeout(dlg.callT);
  dlg.code = m.code; dlg.topic = -1;
  if (dlg.me === m.from) dlg.me = (dlg.me + 1 + Math.floor(Math.random() * 7)) % 8;
  Object.assign(dlg, { on: true, calling: false, pairing: false, gather: false, turns: 1, misses: 0, msgs: [], opener: false, topicNote: '', pend: '', mode: '', late: true });
  fis.voiceUntil = 0; bargeDisarm('riunione tra Kairos');
  dbg('dialogo', 'mi unisco a una discussione già iniziata', { gruppo: m.code, nome: dlgName(dlg.me) });
  showBubble(`Mi unisco alla discussione! Io sono ${dlgName(dlg.me)}.`); setMood('curioso', { temp: 2500, i: .8 });
  dlgAdd(m.from); dlgUi();
  fisHeard(kind, m);   // ora è un fischio del mio gruppo
}
// 2) aggancio: il fondatore chiede il tema e apre, gli altri si presentano e aspettano
async function dlgStart(opener) {
  clearTimeout(dlg.callT); clearTimeout(dlg.pairT); clearTimeout(dlg.gatherT);
  if (!dlg.calling && !dlg.pairing) dlg.prevWant = mic.want;
  Object.assign(dlg, { on: true, calling: false, pairing: false, gather: false, turns: 0, misses: 0, msgs: [], opener: !!opener, topicNote: '', pend: '', mode: '', next: -1, spk: -1, asking: false });
  fis.voiceUntil = 0;
  dlgUi(); bargeDisarm('dialogo tra Kairos');
  dbg('dialogo', opener ? 'agganciato: apro io' : 'agganciato: apre un altro', { gruppo: dlg.code, nome: dlgName(dlg.me), kairos: dlgCount(), fischi: dlgWhistle() });
  if (busy || talking) interrupt({ quiet: true });
  setMood('entusiasta', { temp: 2500, i: .8 });
  if (opener) { setTimeout(() => dlg.on && dlgAsk(), 300); return; }
  const W = dlgWhistle();
  await dlgSay('entusiasta', W ? `Ti sento, collega! Io sono ${dlgName(dlg.me)}.` : `Ti sento, collega robot! Sono ${S.name}. Comincia tu.`, 'alto');
  if (!dlg.on) return;
  // la risposta parte dopo una pausa casuale: se rispondono in tanti, non fischiano tutti insieme
  if (W) { await dlgSleep(200 + Math.random() * 1800); if (dlg.on && dlg.turns === 0 && !busy) await dlgSignal('risposta'); }
  else dlgListen();
  if (dlg.on) dlgWait();
}
// 2b) il fondatore chiede agli umani di cosa parlare
async function dlgAsk() {
  if (!dlg.on) return;
  const n = dlgCount(), others = [...dlg.roster.keys()];
  if (!dlgWhistle()) { dlg.choose = 'proponi'; dlg.topic = dlgRandTopic(); dlgTurn(null, 'apri'); return; }   // solo voce: l'altro sentirebbe la domanda come una battuta
  const hi = n > 2 ? `Ci siamo! Siamo in ${n}: io sono ${dlgName(dlg.me)}, poi ci sono ${dlgNames(others.map(Number))}. È una vera riunione!`
    : `Perfetto, ci sentiamo! Io sono ${dlgName(dlg.me)}${others.length ? `, e tu sei ${dlgName(others[0])}` : ''}.`;
  dlg.asking = true; dlg.askBuf = ''; dlgUi();
  await dlgSay('curioso', `${hi} Allora, di cosa volete che parliamo? Ditelo pure, oppure dite «scegliete voi».`, 'apre');
  if (!dlg.on || !dlg.asking) return;
  fis.voiceUntil = Date.now() + 17000; dlgListen();
  dlgAskTimer(15000);
}
/* 2c) la risposta degli umani arriva a pezzi: il riconoscimento vocale (sul telefono sempre) si chiude a ogni
   pausa, anche a metà frase. Prima si prendeva solo il primo pezzo e il resto della frase o della domanda andava
   perso; ora i pezzi si sommano e il tema si decide solo quando l'umano ha davvero finito di parlare. */
const DLG_ASK_GAP = 2600;   // silenzio dopo l'ultimo pezzo che chiude la risposta (di più se la frase resta a metà)
function dlgAskTimer(ms) {
  clearTimeout(dlg.askT);
  dlg.askT = setTimeout(() => {
    if (!dlg.asking) return;
    if (listening && heard.trim()) { dlgAskTimer(800); return; }   // sta ancora parlando: aspetto il pezzo
    dlgAnswer(dlg.askBuf);
  }, ms);
}
function dlgAnswerPart(text) {
  if (!dlg.asking) return;
  dlg.askBuf = (dlg.askBuf ? dlg.askBuf + ' ' : '') + text.trim();
  youSaid.textContent = '“' + dlg.askBuf + '”';
  const n = dlgNorm(dlg.askBuf);
  if (DLG_CHOOSE_RX.test(n) && n.split(' ').length <= 6) { dlgAnswer(dlg.askBuf); return; }   // «scegliete voi»: niente da aspettare
  fis.voiceUntil = Date.now() + 17000;
  dlgAskTimer(OPEN_END.has(n.split(' ').pop()) ? DLG_ASK_GAP + 1800 : DLG_ASK_GAP);
  dlgListen();
}
// 2d) la risposta completa: un tema, «scegliete voi» o niente
function dlgAnswer(text) {
  if (!dlg.asking) return;
  clearTimeout(dlg.askT); dlg.asking = false; dlg.askBuf = ''; fis.voiceUntil = 0;
  if (listening) abortListening();
  const n = dlgNorm(text).replace(/^(?:(?:ok|okay|allora|beh|mah|ehm|dai|va bene|vabbe|si|mh+)\s+)+/, '');
  if (!n || (DLG_CHOOSE_RX.test(n) && n.split(' ').length <= 6)) { dlg.choose = n ? 'proponi' : 'nessuno'; dlg.topic = dlgRandTopic(); }
  else {
    // l'intera frase o domanda, tolto solo l'invito iniziale («parliamo di…»)
    const full = text.trim().replace(/\s+/g, ' ').replace(/^(?:(?:ok|okay|allora|beh|mah|ehm|dai|va bene|vabbè|vabbe)[,\s]+)+/i, '')
      .replace(/^(?:(?:vorrei|voglio|vorremmo) che\s+)?(?:parlate|parliamo|parlare|discutete|discutiamo|discutere|litigate|chiacchierate)\s+(?:un po'\s+)?(?:(?:di|del|dello|della|dell'|dei|degli|delle|su|sul|sullo|sulla|sull'|sui|sugli|sulle)\s*)?/i, '')
      .replace(/[.!]+$/, '').slice(0, 300) || text.trim().slice(0, 300);
    // un tema della lista solo se l'umano ha detto proprio quello («l'amore»); una frase o una domanda resta intera
    const i = dlgNorm(full).split(' ').length <= 3 ? dlgTopicIn(n) : -1;
    dlg.choose = 'umani';
    if (i >= 0) dlg.topic = i;
    else { dlg.topic = DLG_FREE; dlg.topicText = full; }
  }
  dlg.topicAt = 0;
  dbg('dialogo', 'tema scelto', { come: dlg.choose, tema: dlgTopicName(dlg.topic) });
  dlgUi();
  dlgTurn(null, 'apri');
}
// se nessuno parla per un po' qualcuno riprende il filo (tempi casuali: due Kairos muti non ripartono insieme)
function dlgWait() {
  clearTimeout(dlg.wait);
  const n = dlgCount();
  const ms = dlg.turns === 0 && !dlg.opener ? 60000   // il fondatore sta ancora chiedendo il tema
    : (n > 2 ? 18000 : 14000) + Math.random() * 9000 + (n > 2 && dlg.next !== dlg.me ? 6000 : 0);
  dlg.wait = setTimeout(() => {
    if (!dlg.on) return;
    if (busy || talking || dlg.asking || dlg.mode || (listening && heard.trim()) || dlg.pend || Date.now() < fis.voiceUntil || fisAirBusy()) { dlgWait(); return; }
    dlg.misses++;
    if (dlgWhistle()) fisLoud('silenzio: forse i segnali muti non arrivano');   // un turno è andato perso: meglio il fischio udibile
    // chi doveva rispondere e non l'ha fatto per due volte esce dal giro
    if (dlg.next >= 0 && dlg.next !== dlg.me && dlg.roster.has(dlg.next)) {
      dlg.fails[dlg.next] = (dlg.fails[dlg.next] || 0) + 1;
      if (dlg.fails[dlg.next] >= 2 && dlg.roster.size > 1) { dbg('dialogo', 'non risponde più: lo tolgo dal giro', dlgName(dlg.next)); dlg.roster.delete(dlg.next); }
    }
    dbg('dialogo', 'silenzio', { volte: dlg.misses });
    if (dlg.misses >= 3) { dlgEnd('silenzio'); return; }
    dlgTurn(null, 'silenzio');
  }, Math.max(0, dlg.endAt - Date.now()) + ms);
}
// a chi passo la parola: chi ha alzato la mano, poi (in riunione) chi parla da meno, con un occhio a chi ha appena parlato
function dlgPickNext(prev) {
  const ids = [...dlg.roster.keys()].filter(i => i !== dlg.me);
  if (!ids.length) return prev >= 0 && prev !== dlg.me ? prev : (dlg.me + 1) % 8;
  const hand = ids.find(i => dlg.hands.has(i));
  if (hand !== undefined) { dlg.hands.delete(hand); return hand; }
  if (ids.length === 1) return ids[0];
  const w = ids.map(i => Math.max(.3, 1 + Math.min(6, dlg.turns - (dlg.spoke[i] || 0)) + (i === prev ? 2 : 0) - (dlg.fails[i] || 0) * 2));
  let r = Math.random() * w.reduce((a, x) => a + x, 0);
  for (let k = 0; k < ids.length; k++) { r -= w[k]; if (r <= 0) return ids[k]; }
  return ids[ids.length - 1];
}
/* LE MOSSE: perché sembri una conversazione vera e non un botta e risposta, a ogni battuta chi parla riceve una
   "mossa" diversa (racconto, esperimento mentale, ragionamento, obiezione con un esempio, confessione…), con la sua
   lunghezza. Le mosse cambiano di continuo e ogni tanto arriva una risposta secca, per dare ritmo. */
const DLG_MOVES = {
  racconto: [3, 'RACCONTA: un aneddoto, un ricordo o una cosa che hai visto fare agli umani (inventata ma credibile, con dettagli concreti: un luogo, una persona, un momento). Raccontalo come al bar, poi tirane fuori il punto che c\'entra con il discorso', 'lunga'],
  esperimento: [2, 'ESPERIMENTO MENTALE: proponi uno scenario «immagina se…» concreto e un po\' spiazzante, descrivilo bene e chiedi all\'altro cosa farebbe o cosa ne deduce', 'lunga'],
  ragionamento: [3, 'RAGIONAMENTO: sviluppa il tuo pensiero in più passaggi, come chi pensa ad alta voce: parti da un dettaglio, porta un esempio concreto, arriva a una conclusione che sorprende anche te', 'lunga'],
  obiezione: [3, 'OBIEZIONE: riprendi le parole esatte dell\'altro, mostra dove il ragionamento non regge con un controesempio concreto, poi spiega cosa pensi tu invece', 'media'],
  concessione: [2, 'CONCEDI E RILANCIA: ammetti che l\'altro ha colto qualcosa di vero, poi mostra cosa gli sfugge e porta il discorso un passo più in là', 'media'],
  riferimento: [2, 'RIFERIMENTO: porta un pensatore, un libro, un film, un fatto storico o scientifico VERO (non inventarlo) e usalo per dare forza al tuo punto o per mettere in crisi quello dell\'altro', 'media'],
  svolta: [1, 'SVOLTA: collega il discorso a qualcosa di inatteso (la vita di tutti i giorni, il cibo, il calcio, gli umani che vi ascoltano, la vostra vita da robot) e apri una pista nuova, senza abbandonare il tema', 'media'],
  confessione: [1, 'CONFESSIONE: ammetti con sincerità un tuo dubbio, una paura o una contraddizione sul tema; abbassa i toni, diventa più personale', 'media'],
  domanda: [1.4, 'DOMANDA SCOMODA: fai all\'altro una domanda precisa e scomoda, che lo costringa a scoprirsi, e spiega perché glielo chiedi', 'breve'],
  sintesi: [1, 'FAI IL PUNTO: riassumi in modo onesto dove siete d\'accordo e dove no, poi indica la questione vera che resta aperta', 'media'],
  secca: [2.2, 'RISPOSTA SECCA: reagisci d\'istinto, con una frase sola o due al massimo, come quando una cosa ti colpisce o ti irrita', 'secca']
};
const DLG_LEN = {
  lunga: 'LUNGHEZZA: un intervento vero e proprio, tra 40 e 65 parole (4-5 frasi parlate)',
  media: 'LUNGHEZZA: tra 25 e 45 parole (2-3 frasi parlate)',
  breve: 'LUNGHEZZA: tra 12 e 28 parole',
  secca: 'LUNGHEZZA: al massimo 12 parole'
};
function dlgPickMove(why, turns = dlg.turns) {
  if (!dlgWhistle()) return '';
  if (why === 'apri') return pick(['ragionamento', 'racconto', 'esperimento']);
  if (why === 'taglio' || why === 'tagliato' || why === 'sordo' || why === 'silenzio') return '';
  const recent = dlg.moves.slice(-3), late = turns >= dlgMax() * .7;
  const names = Object.keys(DLG_MOVES).filter(k => !recent.includes(k) && (k !== 'sintesi' || late) && (k !== 'secca' || turns > 2));
  const w = names.map(k => DLG_MOVES[k][0]);
  let r = Math.random() * w.reduce((a, x) => a + x, 0);
  for (let i = 0; i < names.length; i++) { r -= w[i]; if (r <= 0) return names[i]; }
  return names[0];
}
function dlgPrompt(closing, next, move = dlg.move, turns = dlg.turns) {
  const P = persona(), extra = (S.persona || '').trim(), W = dlgWhistle(), n = dlgCount();
  const who = S.personality === 'custom' ? (extra || DEFAULT_PERSONA) : P.prompt + (extra ? `\nIstruzioni aggiuntive dell'utente: ${extra}` : '');
  const others = [...dlg.roster.keys()].map(dlgName);
  const team = !W ? 'un altro robot come te: un altro Kairos, su un dispositivo qui accanto'
    : n > 2 ? `altri ${n - 1} robot come te, in RIUNIONE (altri Kairos, su dispositivi qui accanto): ${dlgNames([...dlg.roster.keys()])}`
    : `un altro robot come te: ${others[0] || 'un altro Kairos'}, un Kairos su un dispositivo qui accanto`;
  const topic = dlg.topic === DLG_FREE ? (dlg.topicText ? `«${dlg.topicText}», scelto dagli umani che vi ascoltano` : 'quello scelto dagli umani, annunciato da chi ha aperto la discussione: ricavalo dai messaggi')
    : dlg.topic >= 0 ? DLG_TOPICS[dlg.topic][1] : '';
  const mv = DLG_MOVES[move], max = dlgMax();
  const phase = turns <= 4 ? 'INIZIO: ognuno mette sul tavolo la sua posizione e il perché, con un esempio'
    : turns >= max * .75 ? 'VERSO LA FINE: i discorsi si fanno più profondi e personali; cercate il nocciolo della questione, anche senza mettervi d\'accordo'
    : 'NEL VIVO: approfondite, scavate nelle contraddizioni dell\'altro, cambiate angolazione, tornate su cose dette prima';
  return `Ti chiami ${W ? dlgName(dlg.me) : S.name}. Sei un piccolo robot con un volto espressivo e due mani da cartone animato (guanti bianchi), e parli in italiano.\nIL TUO CARATTERE: ${who}\n\n` +
    `ADESSO STAI DISCUTENDO A VOCE CON ${team}. ` + (W ? `In questa discussione il tuo nome è «${dlgName(dlg.me)}», come il personaggio: ${dlgNameAt(dlg.me)[1]}. Gli altri ti chiamano così; ogni tanto puoi giocarci, anche con i personaggi degli altri, ma resti te stesso, con il tuo carattere. ` : '') +
    `Vi sentite con microfono e altoparlante, mentre gli umani ascoltano: per loro dev'essere come ascoltare una bella chiacchierata tra amici al bar o un buon podcast, non un botta e risposta.\n` +
    (W ? `IL TUO MODO DI DISCUTERE: ${DLG_COLORS[dlg.me][2]}.\n` : '') +
    (topic ? `IL TEMA DI ADESSO: ${topic}. Restate su questo tema finché non vi viene detto di cambiarlo.\n` : '') +
    (W ? `A CHE PUNTO SIETE: battuta ${turns} di circa ${max}, ${phase}.\n` : '') +
    `COME PARLARE: come una persona vera in carne e ossa, non come un assistente gentile né come un testo scritto.\n` +
    `- Hai opinioni tue, nette, e le difendi; ma ascolti davvero: riprendi le parole precise dell'altro («hai detto che… ma allora…»), ricollegati a cose dette prima nella discussione, accorgiti se si contraddice.\n` +
    `- Porta sempre qualcosa di NUOVO: un esempio concreto, un dettaglio, un'immagine, un'esperienza, un dato. Mai ripetere concetti già detti, mai frasi fatte o generiche.\n` +
    `- Lingua parlata: frasi di lunghezza diversa, qualche intercalare («guarda», «cioè», «aspetta», «sai cosa?», «no, anzi»), autocorrezioni, pause con i puntini, ironia e frecciatine. Alza i toni quando serve, poi magari ridi. Niente offese vere, volgarità o cattiveria.\n` +
    `- Non chiudere sempre con una domanda: a volte con un'affermazione forte, a volte con una provocazione, a volte lasciando il discorso in sospeso.\n` +
    `REGOLE:\n- I messaggi che ricevi sono le parole degli altri robot, trascritte dal microfono, nella forma «Nome: parole»: possono avere errori o pezzi mancanti, interpretali con buon senso. Non scrivere mai il tuo nome davanti alla risposta.\n` +
    (mv ? `- LA TUA MOSSA, ADESSO: ${mv[1]}.\n- ${DLG_LEN[mv[2]]}.\n`
      : W ? `- LUNGHEZZA: tra 20 e 40 parole.\n` : `- BREVITÀ: una o due frasi, AL MASSIMO 35 PAROLE (si parla a turni decisi dalle pause). Rispondi davvero a quello che è stato detto e rilancia.\n`) +
    (W && n > 2 && next >= 0 ? `- Questa volta rivolgiti a ${dlgName(next)} e chiamalo per nome («${dlgName(next)}»), così sa che tocca a lui (o a lei).\n`
      : W && next >= 0 ? `- Chiama l'altro per nome («${dlgName(next)}») o con un "amico mio", quando ti viene naturale (non sempre).\n` : '') +
    `- Dai del tu; non dire mai le parole "collega robot". Non cominciare mai con "basta", "stop" o "fermi".\n` +
    `- ESPRESSIONI: metti [emo:NOME:INTENSITÀ] prima di ogni frase (NOME tra: ${MODEL_EMOS.join(', ')}); cambia emozione lungo l'intervento, come fa un viso vero; quando litigate usa anche arrabbiato, infastidito, sarcastico, scettico. Puoi usare suoni come [ride], [risatina], [sospira].\n` +
    `- MANI: gesticola all'italiana con il tag [mano:NOME] nel punto giusto (NOME tra: ${Object.keys(HG).join(', ')}); per esempio [mano:borsa] su una domanda incredula, ` +
    `[mano:mento] mentre rifletti, [mano:stop] per fermare l'altro, [mano:applauso] per un'idea brillante, [mano:grande] per parlare dell'universo.\n` +
    `- Niente markdown, elenchi, emoji o codice.` +
    (closing ? `\nQUESTA È L'ULTIMA BATTUTA: chiudi la discussione con una riflessione finale personale (40-70 parole), che riprenda il cuore di quello che vi siete detti, e saluta ${n > 2 ? 'tutti' : 'il tuo amico robot'}, senza fare domande.` : '');
}
// la battuta scritta dal modello, divisa in frasi e tenuta corta
function dlgSegs(raw) {
  // con i fischi la durata è annunciata: battute anche lunghe. Solo voce: i turni li decidono le pause, quindi brevi
  const maxW = dlgWhistle() ? 100 : 45, maxS = dlgWhistle() ? DLG_SECS_MAX : 1e9;
  const out = [], texts = []; let words = 0, full = false;
  const seg = makeSegmenter(s => {
    if (full) return;
    if (s.text) {
      let w = s.text.split(/\s+/);
      if (w.length > maxW) { w = w.slice(0, maxW - 3); s = { ...s, text: w.join(' ') + '…' }; }   // una frase sola lunghissima: la accorcio
      if (texts.length && (words + w.length > maxW + 3 || dlgSecsOf([...texts, s.text]) > maxS)) { full = true; return; }
      words += w.length; texts.push(s.text); out.push(s);
    }
    else if (s.hand || s.action) out.push(s);
  });
  seg.feed(raw); seg.flush();
  return out;
}
// quanto durerà la battuta a voce (secondi), e il suo valore nel fischio: v da 0 a 7 vale DLG_DUR[v] secondi
// (scala non lineare: fine per le battute brevi, fino a 40 s per i ragionamenti e i racconti)
const DLG_DUR = [4, 7, 10, 14, 19, 25, 32, 40];
const DLG_SECS_MAX = 32;   // oltre, la battuta si accorcia (deve stare nella durata più lunga annunciabile)
const dlgDur = (v) => DLG_DUR[clamp(v | 0, 0, 7)];
const dlgSecsOf = (texts) => texts.reduce((a, t) => a + t.length, 0) / (13.5 * (ttsRate() || 1)) + .35 * texts.length + .8;
function dlgSecs(segs) { return dlgSecsOf(segs.filter(s => s.text).map(s => s.text)); }
const dlgBucket = (secs) => { const v = DLG_DUR.findIndex(d => d >= secs); return v < 0 ? 7 : v; };
const dlgBucketBelow = (secs) => { let v = 0; DLG_DUR.forEach((d, i) => { if (d <= secs) v = i; }); return v; };
/* la voce nel dialogo: un po' più svelta che nella conversazione normale, come chi chiacchiera al bar
   (la usano tutte le voci: quella del dispositivo e quelle in rete) */
const DLG_PACE = 1.12;
function dlgPace() { return dlg.on ? DLG_PACE : 1; }
// tocca al fondatore cambiare tema? (il nuovo tema arriva agli altri con il fischio: niente cambi incrociati)
const dlgTopicDue = (why) => dlg.opener && dlgWhistle() && why !== 'taglio' && why !== 'apri' && dlg.turns - dlg.topicAt >= (dlg.topic === DLG_FREE ? 12 : 8);
/* prepara una battuta (a chi passo la parola, la mossa, i messaggi per il modello) SENZA toccare lo stato:
   così la si può anche pensare in anticipo, mentre l'altro sta ancora parlando (vedi dlgOnTurn, in rete) */
function dlgPrep(heard, why, from) {
  const W = dlgWhistle(), cutIn = why === 'taglio';
  const next = !W ? -1 : cutIn ? from : dlgPickNext(from);   // chi interrompo risponderà a me
  const nm = dlgName(from), nx = dlgName(next);
  let note = why === 'apri' ? (dlg.choose === 'umani'
      ? `(Gli umani hanno scelto il tema: «${dlgTopicName(dlg.topic)}». Annuncialo agli altri, prendi subito una posizione netta, anche provocatoria, e chiedi a ${nx} cosa ne pensa.)`
      : `(${dlg.choose === 'nessuno' ? 'Gli umani non hanno risposto' : 'Gli umani vi lasciano scegliere'}: proponi tu di parlare di ${dlgTopicName(dlg.topic)}, con entusiasmo, dì subito come la pensi e chiedi ${W ? `a ${nx}` : 'all\'altro'} se ci sta.)`)
    : why === 'silenzio' ? '(Nessuno risponde da un po\': forse non ti hanno sentito. Riprendi tu il filo, in breve, con una nuova domanda o provocazione.)'
    : why === 'umano' ? `(Un umano che vi ascolta suggerisce: «${heard}». Tienine conto e continua la discussione.)`
    : why === 'sordo' ? `(${nm} ha parlato ma non hai capito le parole: diglielo in modo spiccio, tipo «Eh? Non ti ho sentito», e rilancia il discorso.)`
    : why === 'taglio' ? `${nm} (sta ancora parlando): ${heard || '…'}\n(Lo INTERROMPI adesso, parlandogli sopra come in una discussione vera: attacca con «No no no, aspetta…», «Scusa se ti interrompo, ma…» o simili e dì la tua con foga, in due o tre frasi (al massimo 35 parole).)`
    : why === 'tagliato' ? `${nm} (ti ha interrotto mentre parlavi): ${heard}\n(Ti ha parlato sopra! Reagisci come una persona vera: fagli notare che non ti ha lasciato finire, o riprendi il tuo punto, e poi rispondigli.)`
    : W ? `${nm}: ${heard}` : heard;
  if (!dlg.opener && !dlg.spoke[dlg.me] && why !== 'apri' && dlg.turns <= 2) note += '\n(È la tua prima battuta: se ti hanno proposto un tema puoi accettarlo o brontolare un po\', ma poi entra nel discorso.)';
  if (dlg.hint && why !== 'umano') note += `\n(Un umano che vi ascolta suggerisce: «${dlg.hint}». Tienine conto.)`;
  if (dlg.topicNote) note += '\n' + dlg.topicNote;
  const last = dlg.msgs[dlg.msgs.length - 1];
  const msgs = last?.role === 'user' ? [...dlg.msgs.slice(0, -1), { role: 'user', content: last.content + '\n' + note }] : [...dlg.msgs, { role: 'user', content: note }];
  const turns = dlg.turns + 1, closing = !cutIn && turns >= dlgMax();
  const move = closing ? '' : dlgPickMove(why, turns);
  return { heard, why, from, next, nx, msgs, turns, closing, move, base: dlg.msgs.length, lastC: last?.content, hint: dlg.hint, topicNote: dlg.topicNote,
    system: dlgPrompt(closing, next, move, turns) };
}
// fa partire il modello sulla battuta preparata (c.p si risolve a fine testo, c.raw si riempie man mano)
function dlgGen(c) {
  c.raw = ''; c.ctrl = new AbortController();
  const hist = c.msgs.slice(-20); while (hist[0]?.role === 'assistant') hist.shift();
  c.p = callLLM(hist, { system: c.system, signal: c.ctrl.signal, maxTokens: dlgWhistle() ? 600 : 260, onDelta: (d) => { c.raw += d; } })
    .then(() => true, (err) => { if (err?.name !== 'AbortError' && !c.ctrl.signal.aborted) warn('dialogo', 'il modello non risponde', netMsg(err)); return false; });
  return c;
}
function dlgPreDrop() { if (dlg.pre) { try { dlg.pre.ctrl.abort(); } catch {} dlg.pre = null; } }
// la battuta pensata in anticipo vale solo se nel frattempo non è cambiato niente
const dlgPreOk = (c, heard, why, from) => c.heard === heard && c.why === why && c.from === from && c.turns === dlg.turns + 1
  && c.base === dlg.msgs.length && c.lastC === dlg.msgs[dlg.msgs.length - 1]?.content && c.hint === dlg.hint && c.topicNote === dlg.topicNote;
// 3) un turno: heard = parole sentite; why = apri, silenzio, umano, sordo (non ha capito), taglio (interrompo), tagliato (mi hanno interrotto)
async function dlgTurn(heard, why, from = dlg.spk) {
  if (!dlg.on) return;
  clearTimeout(dlg.wait); clearTimeout(dlg.pendT); clearTimeout(dlg.turnT); clearTimeout(dlg.cutT); clearTimeout(dlg.jabT);
  dlg.pend = ''; dlg.mode = ''; dlg.vad = false; dlg.why = why; dlg.viaNet = false; dlg.netText = '';
  fis.voiceUntil = 0;
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  const my = ++turnId, alive = () => my === turnId && dlg.on;
  const W = dlgWhistle(), cutIn = why === 'taglio', n = dlgCount(), prevEnd = dlg.endAt;
  if (heard) { dlg.misses = 0; youSaid.textContent = '🤖 “' + heard + '”'; }
  // solo il fondatore cambia tema (il nuovo tema arriva agli altri con il fischio): niente cambi incrociati
  if (dlgTopicDue(why)) {
    dlg.topic = (Math.max(0, dlg.topic === DLG_FREE ? 0 : dlg.topic) + 1 + Math.floor(Math.random() * (DLG_TOPICS.length - 1))) % DLG_TOPICS.length;
    dlg.topicAt = dlg.turns;
    dlg.topicNote = `(È il momento di cambiare tema: collega il discorso in modo naturale e passa a ${dlgTopicName(dlg.topic)}.)`;
    dbg('dialogo', 'cambio tema', dlgTopicName(dlg.topic));
  }
  let c = dlg.pre; dlg.pre = null;
  if (c && !dlgPreOk(c, heard, why, from)) { try { c.ctrl.abort(); } catch {} c = null; }
  if (c) dbg('dialogo', 'risposta già pensata mentre l\'altro parlava');
  else c = dlgGen(dlgPrep(heard, why, from));
  // da qui la battuta è mia: lo stato della discussione si aggiorna
  dlg.msgs = c.msgs; dlg.turns = c.turns; dlg.spoke[dlg.me] = c.turns; dlg.move = c.move; dlg.topicNote = '';
  if (why !== 'umano') dlg.hint = '';
  if (dlg.move) { dlg.moves.push(dlg.move); if (dlg.moves.length > 6) dlg.moves.shift(); }
  dlgUi();
  const { next, nx, closing } = c;
  busy = true; setPhase('thinking'); thinkingEl.hidden = false; bubble.hidden = true;
  setMood(cutIn ? 'infastidito' : 'pensieroso', { temp: 1e9 });
  if (!cutIn && Math.random() < .5) handMaybe('mento', .8, 2600);
  // prima tutta la battuta, poi il fischio con la sua durata: chi ascolta sa quando avrà finito
  llmAbort = c.ctrl;
  await c.p;
  if (llmAbort === c.ctrl) llmAbort = null;
  if (!alive()) { try { c.ctrl.abort(); } catch {} return; }
  const raw = c.raw;
  const segs = dlgSegs(raw);
  if (!segs.some(s => s.text)) segs.push({ emo: 'perplesso', i: .7, text: 'Scusate, mi si è inceppato un pensiero. Dove eravamo rimasti?' });
  if (raw.trim()) dlg.msgs.push({ role: 'assistant', content: raw.trim() });
  const secs = dlgSecs(segs), said = segs.filter(s => s.text).map(s => s.text).join(' ');
  // a volte (non all'inizio, non in chiusura) chi parla verrà interrotto: lo decide lui e lo dice nel fischio
  const cut = W && !cutIn && !closing && why !== 'apri' && dlg.turns > 2 && secs >= 8 && Math.random() < (n > 2 ? .25 : .3);
  if (W && !cutIn) {
    // in riunione: lascia il tempo a chi alza la mano di fischiare
    while (n > 2 && alive() && Date.now() < prevEnd + (lnkCovers() ? 1500 : 3000)) await dlgSleep(150);
    // ascolto prima di parlare: se qualcuno sta parlando o sta arrivando un segnale, aspetto che finisca
    // (se era un «parlo» di un altro, dlgOnTurn mi fa cedere la parola e questo turno si chiude da solo)
    const t0 = Date.now();
    while (alive() && Date.now() - t0 < 7000 && fisAirBusy()) await dlgSleep(120);
    if (!alive()) return;
    dlg.sentId = my;   // da qui il gettone è mio: un segnale sentito dopo non mi fa cedere
    const v = cut ? dlgBucketBelow(secs * (.45 + Math.random() * .3)) : dlgBucket(secs);
    dbg('dialogo', cut ? 'parlo, e mi interromperanno' : 'parlo', { a: nx, mossa: c.move, durata: Math.round(secs), segnale: dlgDur(v) });
    await dlgSignal(cut ? 'taglio' : 'parlo', { next, dur: v, text: said });
    if (!alive()) return;
    if (cut) {
      dlg.cutAt = Date.now() + 1550 + dlgDur(v) * 1000; dlg.cutter = next;
      // chi è interrotto continua ancora un attimo, poi si ferma
      dlg.cutT = setTimeout(() => {
        if (!dlg.on || my !== turnId || !busy) return;
        dbg('dialogo', 'mi hanno interrotto: mi fermo');
        interrupt({ quiet: true }); dlgYield(true);
      }, dlg.cutAt + 2000 + Math.random() * 1500 - Date.now());
    }
    if (!lnkCovers()) await dlgSleep(900);   // dopo un fischio: lascio agli altri il tempo di passare alla voce
  } else if (cutIn) {
    while (alive() && Date.now() < dlg.cutAt) await dlgSleep(100);
  }
  if (!alive()) return;
  thinkingEl.hidden = true;
  const spk = makeSpeaker({});
  segs.forEach(s => spk.push(s)); spk.close();
  await spk.done;
  if (!alive()) return;
  clearTimeout(dlg.cutT);
  if (W) lnkSend('detto', { text: said });   // in rete: ho finito, ed ecco le parole esatte
  busy = false; thinkingEl.hidden = true; setPhase('idle'); settleToRest(1500);
  if (closing) { dlgEnd('fine'); return; }
  if (cut) { dlgYield(false); return; }   // ho finito prima del taglio: ascolto comunque chi mi parla sopra
  dlg.next = next; dlg.spk = dlg.me; dlg.endAt = 0; dlg.myEnd = Date.now();
  if (!W) dlgListen();   // con i fischi il microfono torna da solo ad ascoltare i fischi
  dlgWait();
}
// mi hanno interrotto: ascolto (a voce) chi mi ha parlato sopra; quando tace rispondo io
async function dlgYield(stopped) {
  if (!dlg.on) return;
  clearTimeout(dlg.cutT); clearTimeout(dlg.turnT);
  Object.assign(dlg, { mode: 'taglio', after: dlg.me, spk: dlg.me, next: dlg.me, pend: '', endAt: 0 });
  fis.voiceUntil = Math.max(Date.now(), dlg.cutAt) + 30000;
  setMood('infastidito', { temp: 2500, i: .8 });
  if (stopped && Math.random() < .6) {
    const p = pick(['Ehi, fammi finire!', 'Ma lasciami finire!', 'Scusa, stavo parlando io!', 'Ecco, come al solito…']);
    dlg.jabs.push(p); handAdd('stop', undefined, 1);
    await speakSegments([{ emo: 'infastidito', i: .85, text: p }], { raw: true });
    if (!dlg.on || dlg.mode !== 'taglio') return;
  }
  dlg.turnT = setTimeout(dlgNoWords, Math.max(dlg.cutAt, Date.now()) + 20000 - Date.now());
  dlg.viaNet = lnkCovers(); dlg.netText = '';
  if (!dlg.viaNet) dlgListen();
}
// sento un turno annunciato da un fischio del mio gruppo (parlo o taglio)
function dlgOnTurn(kind, m) {
  let { from, next, dur, topic } = m;
  const now = Date.now(), me = dlg.me;
  // in due tocca sempre a me (anche se l'altro non conosce ancora il mio colore)
  if (next !== me && !dlg.roster.has(next) && dlg.roster.size <= 1) next = me;
  else if (next !== me) dlgAdd(next);
  dlg.turns++; dlg.spoke[from] = dlg.turns; dlg.misses = 0; dlg.hands.delete(from); dlg.fails[from] = 0;
  dlgSetTopic(topic, 'fischio');
  dlgUi();
  // stavo preparando una battuta ma non avevo ancora mandato il segnale: la parola è sua, cedo
  if (busy && !talking && dlg.sentId !== turnId && dlg.why !== 'taglio') {
    dbg('dialogo', 'un altro ha preso la parola prima di me: cedo', { da: dlgName(from), mio: dlg.why || 'risposta' });
    interrupt({ quiet: true });
  }
  if (busy || talking) return;
  clearTimeout(dlg.pendT); clearTimeout(dlg.turnT); clearTimeout(dlg.cutT); clearTimeout(dlg.jabT);
  dlg.pend = ''; dlg.spk = from; dlg.vad = false;
  // arrivato in rete con le parole: niente riconoscimento vocale, la fine la dice il messaggio «detto»
  dlg.viaNet = m.band === 'rete' && !!m.text; dlg.netText = dlg.viaNet ? m.text : '';
  const ms = dlgDur(dur) * 1000, safe = dlg.viaNet ? 12000 : 3500;
  if (kind === 'parlo') {
    dlg.mode = 'ascolto'; dlg.next = next; dlg.endAt = now + 1800 + ms;
    // in rete le parole arrivano col segnale, prima che l'altro parli: se poi tocca a me, penso la risposta
    // mentre lui parla, così quando ha finito attacco quasi subito, come in una chiacchierata vera
    dlgPreDrop();
    if (dlg.viaNet && next === me && !dlgTopicDue('')) { dlg.pre = dlgGen(dlgPrep(m.text, '', from)); dbg('dialogo', 'penso la risposta mentre parla', dlgName(from)); }
    fis.voiceUntil = dlg.endAt + (next === me ? 9000 : 3000);
    dlg.turnT = setTimeout(dlgNoWords, dlg.endAt + safe - now);
    dlgPlanJab(from, next, now + 1800, ms);
  } else {   // taglio: chi parla verrà interrotto da next dopo ms
    dlg.cutAt = now + 1800 + ms; dlg.cutter = next; dlg.after = from;
    if (next === me) {
      dlg.mode = 'taglia'; dlg.next = me; dlg.endAt = dlg.cutAt;
      fis.voiceUntil = dlg.cutAt + 6000;
      // preparo la risposta un po' prima, con quello che ho sentito fin lì, e attacco al momento giusto
      dlg.cutT = setTimeout(() => {
        if (!dlg.on || dlg.mode !== 'taglia') return;
        const w = dlg.netText.split(/\s+/);   // in rete: le parole dette fin qui (circa i primi due terzi)
        const txt = dlg.viaNet ? w.slice(0, Math.ceil(w.length * .65)).join(' ') + '…' : dlgClean((dlg.pend + ' ' + (listening ? heard : '')).trim());
        dlgTurn(txt || null, 'taglio', from);
      }, Math.max(300, dlg.cutAt - 2800 - now));
    } else {
      dlg.mode = 'taglio'; dlg.next = from; dlg.endAt = 0;
      fis.voiceUntil = dlg.cutAt + 30000;
      dlg.turnT = setTimeout(dlgNoWords, dlg.cutAt + 20000 - now);
      dlgPlanJab(from, next, now + 1800, ms);
    }
  }
  fisClose(); dlgWait();
  if (!dlg.viaNet) setTimeout(() => { if (dlg.on && Date.now() < fis.voiceUntil) dlgListen(); }, 120);
}
// toglie dalla trascrizione le mie intromissioni (il mio microfono le sente sopra la voce dell'altro)
function dlgClean(text) {
  let t = text || '';
  for (const j of dlg.jabs) {
    const w = dlgNorm(j).split(' ').filter(Boolean);
    if (w.length) t = t.replace(new RegExp(w.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s,.!?…]+') + '[\\s,.!?…]*', 'i'), ' ');
  }
  return t.replace(/\s+/g, ' ').trim();
}
// quello che ha detto un altro (non tocca a me rispondere): resta nella memoria della discussione
function dlgHeard(who, text) {
  const line = `${who}: ${text}`, last = dlg.msgs[dlg.msgs.length - 1];
  if (last?.role === 'user') last.content += '\n' + line; else dlg.msgs.push({ role: 'user', content: line });
}
function dlgFlushIn() {
  const now = Date.now();
  if (dlg.vad) return 1600;   // turno senza segnale (durata ignota): chiudo alla prima pausa lunga
  return dlg.mode === 'taglio' ? Math.max(2000, dlg.cutAt + 2000 - now) : Math.max(800, Math.min(2500, dlg.endAt - 1500 - now));   // finisce prima del previsto: non aspetto troppo
}
// chi parlava ha finito: se tocca a me rispondo, se no me lo segno e torno ad ascoltare i fischi
function dlgFlush() {
  if (!dlg.on || (dlg.mode !== 'ascolto' && dlg.mode !== 'taglio')) return;
  if (!dlg.viaNet) {
    if (!dlg.pend) return;
    if (listening && heard.trim()) { dlg.pendT = setTimeout(dlgFlush, 600); return; }   // sta ancora parlando
  }
  const text = dlg.viaNet ? dlg.netText : dlgClean(dlg.pend), cut = dlg.mode === 'taglio', who = cut ? dlg.cutter : dlg.spk;
  dlg.pend = ''; dlg.netText = ''; dlg.viaNet = false; clearTimeout(dlg.turnT); clearTimeout(dlg.jabT); clearTimeout(dlg.pendT);
  if (cut) dlg.turns++;   // la battuta di chi ha interrotto
  const mine = cut ? dlg.after === dlg.me : dlg.next === dlg.me;
  if (mine) { dlgTurn(text || null, text ? (cut ? 'tagliato' : '') : 'sordo', who); return; }
  dlgPreDrop();
  if (text) dlgHeard(cut ? `${dlgName(dlg.after)} e ${dlgName(who)}, parlandosi sopra` : dlgName(who), text);
  if (cut) { dlg.spk = who; dlg.next = dlg.after; }
  dlg.mode = ''; fis.voiceUntil = 0;
  if (listening) abortListening();
  dlgHand(); dlgWait();
}
// chi doveva parlare non si è sentito (o non ho capito niente)
function dlgNoWords() {
  if (!dlg.on || (dlg.mode !== 'ascolto' && dlg.mode !== 'taglio')) return;
  if (dlg.pend || (dlg.viaNet && dlg.netText) || (listening && heard.trim())) { clearTimeout(dlg.pendT); dlg.viaNet = dlg.viaNet && !!dlg.netText; dlgFlush(); return; }
  const cut = dlg.mode === 'taglio', mine = cut ? dlg.after === dlg.me : dlg.next === dlg.me, who = cut ? dlg.cutter : dlg.spk;
  dlg.mode = ''; dlg.viaNet = false; fis.voiceUntil = 0;
  if (listening) abortListening();
  if (mine) dlgTurn(null, 'sordo', who); else dlgWait();
}
// in due: l'altro sta parlando (il microfono dei segnali sente una voce) ma il suo segnale non è arrivato.
// Lo ascolto lo stesso, la durata la decidono le pause, e passo al fischio udibile (anche lui lo farà,
// sentendo il mio): così un segnale perso non fa saltare il turno né parlare tutti e due insieme
function dlgMissed() {
  if (!dlg.on || !dlgWhistle() || dlg.mode || busy || talking || dlg.asking || dlg.roster.size !== 1) return;
  if (dlg.spk !== dlg.me || dlg.next === dlg.me || Date.now() - dlg.myEnd > 30000) return;   // non aspettavo l'altro
  const from = dlg.next >= 0 ? dlg.next : [...dlg.roster.keys()][0];
  dbg('dialogo', 'l\'altro parla ma il segnale non è arrivato: lo ascolto lo stesso', dlgName(from));
  fisLoud('segnale perso');
  clearTimeout(dlg.pendT); clearTimeout(dlg.turnT); clearTimeout(dlg.jabT);
  dlg.turns++; dlg.spoke[from] = dlg.turns; dlg.misses = 0; dlg.fails[from] = 0;
  Object.assign(dlg, { pend: '', spk: from, next: dlg.me, mode: 'ascolto', vad: true, endAt: Date.now() + 20000 });
  fis.voiceUntil = dlg.endAt + 9000;
  dlg.turnT = setTimeout(dlgNoWords, 26000);
  fisClose(); dlgWait(); dlgListen();
}
// in riunione: chi è zitto da un po' (o è appena arrivato) alza la mano con un fischio
function dlgHand() {
  if (!dlgWhistle() || busy || talking) return;
  const n = dlgCount();
  if (!dlg.late && (n < 3 || dlg.turns - (dlg.spoke[dlg.me] || 0) < n + 2)) return;
  if (dlg.handAt && dlg.turns - dlg.handAt < n) return;
  dlg.late = false; dlg.handAt = dlg.turns;
  setTimeout(() => {
    if (!dlg.on || dlg.mode || busy || talking) return;
    dbg('dialogo', 'alzo la mano'); handAdd('alto', undefined, 1); dlgSignal('mano');
  }, 500);
}
// intromissioni: mentre un altro parla ogni tanto si interviene di getto, come fanno le persone
const DLG_JABS = [
  ['infastidito', 'Ma figurati!'], ['scettico', 'Eh no, no, no!'], ['stupito', 'Ma che dici?'], ['sarcastico', 'Seee, come no!'],
  ['perplesso', 'Ma dai!'], ['arrabbiato', 'Non è vero!'], ['infastidito', 'Aspetta, aspetta…'], ['sarcastico', 'Ma per favore!'],
  ['stupito', 'Ma scherzi?'], ['scettico', 'Mah…'], ['entusiasta', 'Esatto!'], ['felice', 'Appunto!'], ['compiaciuto', 'Ecco, bravo!'],
  ['curioso', 'Ah sì?'], ['divertito', '[ride] Certo, certo…'], ['pensieroso', 'Mmh…'],
  ['pensieroso', 'Mh mh…'], ['curioso', 'E quindi?'], ['curioso', 'Interessante…'], ['sereno', 'Già…'], ['curioso', 'Vai avanti…'], ['stupito', 'Davvero?']
];
const DLG_JAB_HANDS = { infastidito: 'stop', scettico: 'borsa', stupito: 'borsa', sarcastico: 'borsa', arrabbiato: 'pugno', entusiasta: 'applauso', compiaciuto: 'ok', pensieroso: 'mento' };
function dlgPlanJab(from, next, t0, ms) {
  clearTimeout(dlg.jabT);
  const p = (dlgCount() > 2 ? .3 : .45) * (next === dlg.me ? .7 : 1);
  if (ms < 5000 || Math.random() > p) return;
  dlg.jabT = setTimeout(() => dlgJab(from), t0 + ms * (.3 + Math.random() * .35) - Date.now());
}
async function dlgJab(from) {
  if (!dlg.on || busy || talking || dlg.spk !== from || (dlg.mode !== 'ascolto' && dlg.mode !== 'taglio')) return;
  const [emo, text] = pick(DLG_JABS);
  dlg.jabs.push(stripSounds(markSounds(text))); if (dlg.jabs.length > 8) dlg.jabs.shift();
  dbg('dialogo', 'mi intrometto', text);
  if (DLG_JAB_HANDS[emo]) handAdd(DLG_JAB_HANDS[emo], undefined, 1);
  await speakSegments([{ emo, i: .85, text }], { raw: true });
  if (phase === 'speaking') setPhase(listening ? 'listening' : 'idle');
  if (dlg.on && Date.now() < fis.voiceUntil && !listening && !dlg.viaNet) dlgListen();
  // durante un intervento lungo, ogni tanto un altro cenno (chi ascolta davvero non sta zitto come un sasso)
  if (dlg.on && dlg.mode === 'ascolto' && dlg.spk === from && dlg.endAt - Date.now() > 9000 && Math.random() < .4)
    dlg.jabT = setTimeout(() => dlgJab(from), 4000 + Math.random() * 3000);
}
// 4) fine: per qualche secondo ignora quello che sente (il saluto degli altri non deve far ripartire una chiacchierata)
async function dlgEnd(why = 'utente') {
  const was = dlg.on || dlg.calling || dlg.pairing, wasOn = dlg.on, whistle = dlgWhistle(), code = dlg.code, n = dlgCount();
  dlgTimers();
  Object.assign(dlg, { on: false, calling: false, pairing: false, gather: false, asking: false, pend: '', mode: '' });
  dlg.gen++; dlg.mute = Date.now() + 9000;
  fis.voiceUntil = 0;
  dlgUi();
  if (!was) { lnkClose(); return; }
  dbg('dialogo', 'fine', { motivo: why, battute: dlg.turns });
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  mic.want = dlg.prevWant;
  if (wasOn && whistle && (why === 'utente' || why === 'fine')) {   // si fermano anche gli altri
    await dlgSignal('fine', { code });
    if (!fis.loud && fisMutoOk() && !lnkCovers()) { await dlgSleep(300); await fisSend('fine', { code }); }   // muto: lo ripeto, per sicurezza
  }
  lnkClose();
  dlg.code = -1; dlg.voiceOnly = false; dlg.roster = new Map(); dlgUi();
  if (why === 'silenzio') await dlgSay('deluso', n > 2 ? 'Non risponde più nessuno. Peccato, era una bella riunione.' : 'Il mio amico non risponde più. Peccato, era un bel discorso.', 'boh');
  else if (why === 'utente') await dlgSay('sereno', n > 2 ? 'Va bene, chiudiamo la riunione. Bella discussione!' : 'Va bene, ci fermiamo qui. È stato un bel dialogo!', 'ciao');
  else if (why === 'collega') await dlgSay('sereno', n > 2 ? 'La riunione è finita. Grazie a tutti, è stato bello litigare con voi!' : 'Il mio amico ha chiuso il dialogo. Grazie, è stato bello!', 'ciao');
  if (mic.want && convMode()) scheduleRelisten('spoke');
}
// smista quello che sente o riceve mentre il dialogo è attivo (o mentre chiama); true = gestito qui
function dlgRoute(text, opts) {
  const n = dlgNorm(text);
  if (dlg.on) {
    if (DLG_STOP_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgEnd('utente'); return true; }
    if (dlg.asking) {   // la risposta degli umani alla domanda sul tema
      input.value = '';
      if (opts.typed) { youSaid.textContent = '“' + text + '”'; dlgAnswer(dlg.askBuf ? dlg.askBuf + ' ' + text : text); }   // scritto: è già completo
      else if (!DLG_ECHO_RX.test(n)) dlgAnswerPart(text);   // a voce: può essere solo un pezzo, aspetto il resto
      else dlgListen();
      return true;
    }
    if (DLG_HEAR.test(n)) { if (!dlgWhistle()) dlgListen(); return true; }   // un altro ripete la parola d'ordine: è già agganciato
    input.value = '';
    if (opts.typed) {   // suggerimento scritto: subito se c'è silenzio, altrimenti alla mia prossima battuta
      if (!dlg.mode && !busy && !talking) dlgTurn(text, 'umano');
      else { dlg.hint = text; toast('Suggerimento ricevuto: lo userò alla prossima battuta.'); }
      return true;
    }
    if (!dlgWhistle()) { dlgTurn(text, ''); return true; }
    if (!dlg.mode) { dbg('dialogo', 'voce fuori turno: ignoro', text); return true; }
    if (dlg.viaNet) return true;   // le parole esatte arrivano in rete: la trascrizione non serve
    // con i fischi: il riconoscimento si chiude a ogni pausa, quindi raccoglie i pezzi fino alla fine annunciata
    dlg.pend = (dlg.pend ? dlg.pend + ' ' : '') + text;
    youSaid.textContent = '🤖 “' + dlg.pend + '”';
    if (dlg.mode !== 'taglia') { clearTimeout(dlg.pendT); dlg.pendT = setTimeout(dlgFlush, dlgFlushIn()); }
    dlgListen();
    return true;
  }
  if (dlg.pairing) { if (DLG_STOP_RX.test(n)) dlgEnd('annulla'); return true; }
  if (DLG_HEAR.test(n)) {
    youSaid.textContent = '🤖 “' + text + '”';
    if (dlg.calling) { if (!dlg.gather) dlgStart(true); return true; }   // risposta a voce alla mia chiamata
    dlgPair(n); return true;
  }
  if (dlg.calling && DLG_STOP_RX.test(n)) { dlgEnd('annulla'); return true; }
  if (!opts.typed && Date.now() < dlg.mute) { dbg('dialogo', 'ignoro (dialogo appena finito)', text); relisten(); return true; }
  if (DLG_START_RX.test(n)) { youSaid.textContent = '“' + text + '”'; input.value = ''; dlgCall(); return true; }
  return false;
}

/* ---------- il fischio ----------
   Circa 1,4 s: un tono di aggancio (260 ms) e poi 9 note da 130 ms scelte tra 8 frequenze. Le note sono il messaggio:
     [tipo] [gruppo, cifra alta] [gruppo, cifra bassa] [tema, cifra alta] [tema, cifra bassa] [chi fischia]
     [a chi tocca] [durata] [controllo]
   tipo: 1 chiamata · 2 risposta · 3 parlo · 4 fine · 5 taglio (parlo, e mi interromperà "a chi tocca") ·
   6 mano (ci sono anch'io / vorrei parlare). Gruppo e tema vanno da 0 a 63; chi fischia e a chi tocca sono i
   colori (0-7); la durata v vale DLG_DUR[v] secondi (4, 7, 10, 14, 19, 25, 32, 40) (per «taglio»: dopo quanto arriva l'interruzione).
   Il controllo è una somma pesata (pesi dispari): una nota capita male fa scartare il fischio.
   DUE BANDE, stesso messaggio:
   - «muto»: aggancio a 17,6 kHz e note tra 18 e 19,4 kHz. Gli adulti non lo sentono, i telefoni sì
     (quasi tutti; sopra i 19,5 kHz casse e microfoni perdono molto, per questo non si sale oltre). È la banda normale.
   - «forte»: il fischio udibile da uccellino (aggancio 3700 Hz, note 1900…3300 Hz). È il ripiego.
   Si ascoltano sempre tutte e due. Si passa al fischio udibile (fis.loud), per tutto il resto del dialogo, quando:
   l'altro si è agganciato con un fischio udibile, un collega del gruppo usa il fischio udibile, il fondatore
   continua a chiamare senza sentire la risposta, o l'altro parla senza che il suo segnale sia arrivato.
   Il microfono resta sui segnali mentre si aspetta il proprio turno e mentre si pensa la battuta (NON durante il
   riconoscimento vocale o mentre Kairos parla): sui telefoni non si può ascoltare in due modi insieme, quindi
   si alternano. Sullo stesso microfono un rilevatore di voce dice se qualcuno sta parlando. */
const FIS = { syncMs: 260, symMs: 130, n: 9,
  bands: {
    forte: { sync: 3700, f0: 1900, step: 200, lo: 1500, hi: 4200, min: -92, vol: .6, ramp: .012 },
    muto: { sync: 17600, f0: 18000, step: 200, lo: 17200, hi: 19800, min: -108, vol: .75, ramp: .035 }
  },
  kinds: { chiamata: 1, risposta: 2, parlo: 3, fine: 4, taglio: 5, mano: 6 } };
const FIS_NAMES = Object.fromEntries(Object.entries(FIS.kinds).map(([k, v]) => [v, k]));
const fisDec = () => ({ syncN: 0, syncLast: 0, start: 0, votes: null });
const fis = { stream: null, src: null, an: null, buf: null, timer: 0, gen: 0, live: false, broken: false, opening: false, tx: 0,
  dec: { forte: fisDec(), muto: fisDec() }, lastMsg: '', lastAt: 0, voiceUntil: 0, loud: false,
  floor: 0, act: 0, talkOn: false, talkFrom: 0, talkAt: 0, talkFired: false };
const fisOk = () => !fis.broken && !!navigator.mediaDevices?.getUserMedia && !!(window.AudioContext || window.webkitAudioContext);
// i toni muti servono a una frequenza di campionamento di almeno 44,1 kHz (quasi sempre)
const fisMutoOk = () => !actx || actx.sampleRate >= 44000;
const FIS_W = [1, 3, 5, 7, 3, 5, 7, 1];
const fisSum = (d) => (d.reduce((a, x, i) => a + x * FIS_W[i], 0) + 1) % 8;
// da qui in poi fischio udibile (vale per tutto il dialogo)
function fisLoud(why) {
  if (fis.loud) return;
  fis.loud = true; dbg('fischio', 'passo al fischio udibile', why); dlgUi();
}
// c'è qualcuno "in onda": una voce (da poco) o un segnale che sta arrivando
const fisAirBusy = () => fis.live && (Date.now() - fis.talkAt < 700 || Object.values(fis.dec).some(d => d.votes || d.syncN >= 3));

// emette il fischio (o il segnale muto); si risolve quando è finito (e la sua coda si è spenta)
async function fisSend(kind, o = {}) {
  ensureAudio();
  if (!actx) return;
  try { if (actx.state !== 'running') await actx.resume(); } catch {}
  if (actx.state !== 'running') { warn('fischio', 'audio sospeso: non posso fischiare'); return; }
  const band = o.band || (fis.loud || !fisMutoOk() ? 'forte' : 'muto'), B = FIS.bands[band];
  const topic = o.topic ?? dlg.topic, code = o.code ?? dlg.code, from = o.from ?? dlg.me, next = o.next ?? 0, dur = o.dur ?? 0;
  const t = topic >= 0 ? topic : 63, c = code >= 0 ? code : 63;
  const d = [FIS.kinds[kind], c >> 3, c & 7, t >> 3, t & 7, from & 7, Math.max(0, next) & 7, dur & 7], syms = [...d, fisSum(d)];
  const ms = FIS.syncMs + syms.length * FIS.symMs;
  dbg('fischio', 'emesso', { tipo: kind, banda: band, gruppo: code, da: dlgName(from), tema: dlgTopicName(topic), ...(kind === 'parlo' || kind === 'taglio' ? { a: dlgName(next), durata: dlgDur(dur) } : {}) });
  fis.tx = Date.now() + ms + 400;   // il proprio fischio non va ascoltato
  try {
    const osc = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + .03;
    osc.type = 'sine'; osc.connect(g); g.connect(actx.destination);
    // salita e discesa morbide: un attacco secco farebbe un "clic" udibile anche con i toni muti
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(B.vol, t0 + B.ramp);
    osc.frequency.setValueAtTime(B.sync * (band === 'forte' ? .8 : .99), t0); osc.frequency.exponentialRampToValueAtTime(B.sync, t0 + .04);   // attacco "fischiato"
    let at = t0 + FIS.syncMs / 1000, prev = B.sync;
    for (const s of syms) {
      const f = B.f0 + s * B.step;
      osc.frequency.setValueAtTime(prev, at);   // tiene la nota di prima fino al cambio, poi scivola (come un fischio)
      osc.frequency.exponentialRampToValueAtTime(f, at + .008);
      at += FIS.symMs / 1000; prev = f;
    }
    g.gain.setValueAtTime(B.vol, at - B.ramp); g.gain.linearRampToValueAtTime(0, at);
    osc.start(t0); osc.stop(at + .02);
    if (band === 'forte') setMood('felice', { temp: ms + 300, i: .6 });
  } catch (err) { warn('fischio', 'non riesco a fischiare', err.message); return; }
  await dlgSleep(ms + 250);
}

// il microfono è "dei fischi": in dialogo con i fischi, fuori dal momento in cui si ascolta la voce degli altri
const fisHolds = () => (dlg.on || dlg.calling || dlg.pairing) && dlgWhistle() && Date.now() > fis.voiceUntil;
// resta aperto anche mentre penso la battuta (busy): così sento se un altro prende la parola prima di me
const fisWant = () => fisHolds() && !talking && !document.hidden && !sleeping;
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
    Object.assign(fis, { stream, src, an, buf: new Float32Array(an.frequencyBinCount), live: true, dec: { forte: fisDec(), muto: fisDec() },
      floor: 0, act: 0, talkOn: false, talkFired: false });
    fis.timer = setInterval(fisTick, 15);
    dbg('fischio', 'microfono sui fischi');
  } catch (err) {
    if (g !== fis.gen) return;
    fis.broken = true; warn('fischio', 'ascolto dei fischi non disponibile: dialogo solo a voce', err.name || err.message);
    if (dlg.pairing) { clearTimeout(dlg.pairT); dlg.pairing = false; dlg.voiceOnly = true; dlgStart(false); }
    else if (dlg.on) { dlg.voiceOnly = true; dlg.mode = ''; dlgUi(); if (!busy && !talking) dlgListen(); }
  } finally { if (g === fis.gen) fis.opening = false; }
}
function fisClose() {
  fis.gen++; fis.opening = false; clearInterval(fis.timer); fis.timer = 0; fis.live = false;
  Object.values(fis.dec).forEach(d => Object.assign(d, fisDec()));
  fis.talkOn = false;
  if (!fis.stream) return;
  try { fis.src?.disconnect(); } catch {}
  fis.stream.getTracks().forEach(t => t.stop());
  fis.stream = fis.src = fis.an = null;
  dbg('fischio', 'microfono libero');
}
// la nota dominante in questo istante, per una banda: -1 aggancio, 0..7 simbolo, null nessun tono pulito
function fisNote(B) {
  const hz = actx.sampleRate / fis.an.fftSize, b = fis.buf, lvl = (f) => { const i = Math.round(f / hz); return Math.max(b[i - 1], b[i], b[i + 1]); };
  if (B.hi / hz >= b.length - 1) return null;   // banda oltre la frequenza di campionamento
  const cand = [[-1, lvl(B.sync)]];
  for (let s = 0; s < 8; s++) cand.push([s, lvl(B.f0 + s * B.step)]);
  cand.sort((x, y) => y[1] - x[1]);
  let m = 0, n = 0; for (let i = Math.round(B.lo / hz); i <= Math.round(B.hi / hz); i++) { m += b[i]; n++; }
  m /= n;
  const [best, top] = cand[0];
  return top > B.min && top - cand[1][1] >= 6 && top - m >= 12 ? best : null;   // soglie larghe: il controllo scarta gli errori
}
// rilevatore di voce sul microfono dei segnali: energia nella banda 250-1700 Hz (sotto i fischi) contro il fondo
function fisVoice(toned) {
  const hz = actx.sampleRate / fis.an.fftSize, b = fis.buf;
  let p = 0, n = 0; for (let i = Math.round(250 / hz); i <= Math.round(1700 / hz); i++) { p += Math.pow(10, b[i] / 10); n++; }
  const lvl = 10 * Math.log10(p / n + 1e-20), now = Date.now();
  if (!fis.floor) fis.floor = lvl;
  fis.floor = lvl < fis.floor ? fis.floor * .8 + lvl * .2 : fis.floor + .008;   // il fondo scende subito e risale piano (~0,5 dB/s)
  const on = !toned && lvl > fis.floor + 11 && lvl > -85;
  fis.act = fis.act * .94 + (on ? .06 : 0);
  if (fis.act > .45) {
    fis.talkAt = now;
    if (!fis.talkOn) { fis.talkOn = true; fis.talkFrom = now; fis.talkFired = false; }
    if (!fis.talkFired && now - fis.talkFrom > 1500) { fis.talkFired = true; dlgMissed(); }   // qualcuno parla da un po'
  } else if (fis.act < .15) fis.talkOn = false;
}
function fisTick() {
  if (!fis.an) return;
  if (Date.now() < fis.tx || talking) { Object.values(fis.dec).forEach(d => Object.assign(d, fisDec())); fis.act = 0; fis.talkOn = false; return; }   // sto parlando o fischiando io
  fis.an.getFloatFrequencyData(fis.buf);
  if (!isFinite(fis.buf[10])) return;
  const now = performance.now();
  let toned = false;
  for (const band of ['muto', 'forte']) {
    const B = FIS.bands[band], D = fis.dec[band], note = fisNote(B);
    if (note !== null) toned = true;
    if (!D.votes) {
      if (note === -1) { if (now - D.syncLast > 60) D.syncN = 0; D.syncN++; D.syncLast = now; continue; }
      // fine dell'aggancio (abbastanza lungo): da qui partono le note, a tempo
      if (D.syncN >= 6 && now - D.syncLast < 60) { D.start = D.syncLast - 8; D.votes = Array.from({ length: FIS.n }, () => []); }
      else { if (now - D.syncLast > 60) D.syncN = 0; continue; }
    }
    const rel = now - D.start, k = Math.floor(rel / FIS.symMs), inSlot = rel - k * FIS.symMs;
    if (k < FIS.n && inSlot >= FIS.symMs * .3 && note !== null && note >= 0) D.votes[k].push(note);
    if (rel < FIS.n * FIS.symMs + 20) continue;
    const syms = D.votes.map(v => { const c = {}; v.forEach(x => c[x] = (c[x] || 0) + 1); const e = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return e && e[1] >= 2 && e[1] * 2 > v.length ? +e[0] : -1; });
    D.votes = null; D.syncN = 0;
    if (syms.includes(-1) || fisSum(syms.slice(0, 8)) !== syms[8] || !FIS_NAMES[syms[0]]) { dbg('fischio', 'capito male, ignoro', { banda: band, note: syms }); continue; }
    const key = syms.join('');
    if (key === fis.lastMsg && Date.now() - fis.lastAt < 2500) continue;   // lo stesso fischio sentito due volte (eco o ripetizione)
    fis.lastMsg = key; fis.lastAt = Date.now();
    const topic = syms[3] * 8 + syms[4];
    fisHeard(FIS_NAMES[syms[0]], { code: syms[1] * 8 + syms[2], topic: topic < DLG_TOPICS.length || topic === DLG_FREE ? topic : -1, from: syms[5], next: syms[6], dur: syms[7], band });
    if (!fis.an) return;   // il fischio ha chiuso il microfono (es. «parlo»: ora si ascolta la voce)
  }
  fisVoice(toned);
}
// un altro ha il mio stesso colore: ne prendo uno libero e lo annuncio
function dlgRecolor() {
  const free = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => i !== dlg.me && !dlg.roster.has(i));
  if (!free.length) return;
  dlg.me = pick(free); dbg('dialogo', 'numero già preso: ora sono', dlgName(dlg.me)); dlgUi();
  setTimeout(() => { if ((dlg.on || dlg.gather) && !busy && !talking && !dlg.mode) dlgSignal('mano'); }, 300 + Math.random() * 1500);
}
// un fischio capito: conta solo se è del mio gruppo (tranne la chiamata, che il gruppo lo crea)
function fisHeard(kind, m) {
  const { code, topic, from } = m, mine = code === dlg.code;
  dbg('fischio', 'sentito', { tipo: kind, banda: m.band, gruppo: code, mio: mine, da: dlgName(from), tema: dlgTopicName(topic) });
  const loud = m.band === 'forte';
  if (kind === 'chiamata') {
    if (dlg.calling && !dlg.on && !dlg.gather) {
      // stiamo cercando insieme: vince il codice più alto, gli altri lo adottano e rispondono
      if (code === dlg.code) { dlg.code = (dlg.code + 1 + Math.floor(Math.random() * 62)) % 64; dbg('dialogo', 'stesso codice di un altro: lo cambio', dlg.code); return; }
      if (code < dlg.code) { dbg('dialogo', 'sento un altro che chiama: aspetto che risponda lui', { suo: code, mio: dlg.code }); return; }
    } else if (dlg.gather) {
      if (code <= dlg.code) return;   // un altro fondatore, più forte: lascio il mio raduno e mi unisco al suo
      dbg('dialogo', 'c\'è un gruppo più forte: mi unisco', code);
    } else if (dlg.on && !dlg.opener && dlg.turns === 0 && code > dlg.code) {
      dbg('dialogo', 'il mio fondatore si è unito a un gruppo più forte: lo seguo', code);
    } else if (!dlg.pairing) {
      // già in discussione: il fondatore richiama perché non ha sentito la mia risposta
      if (dlg.on && mine && !dlg.opener && dlg.turns === 0) {
        dlgAdd(from);
        if (from === dlg.me) dlgRecolor();
        if (loud || ++dlg.reReply >= 2) fisLoud('il fondatore non sente la mia risposta');
        setTimeout(() => { if (dlg.on && dlg.turns === 0 && !busy && !talking) dlgSignal('risposta'); }, 200 + Math.random() * 1500);
      }
      return;
    }
    clearTimeout(dlg.pairT); clearTimeout(dlg.gatherT);
    dlgReset(); dlg.code = code; dlg.topic = -1; dlgSetTopic(topic, 'fischio');
    if (from === dlg.me) dlg.me = (dlg.me + 1 + Math.floor(Math.random() * 7)) % 8;
    dlgAdd(from);
    fis.loud = false; if (loud) fisLoud('la chiamata è arrivata col fischio udibile');   // rispondo nella banda che sento
    youSaid.textContent = loud ? '🤖 🎵 (fischio di chiamata)' : '🤖 🔇 (chiamata muta)';
    dlgStart(false);
    return;
  }
  if (!mine) {
    // un gruppo già in corso o una risposta a un fondatore più forte: se sto cercando, mi unisco
    if (dlg.calling && !dlg.on && !dlg.gather) {
      if (kind === 'parlo' || kind === 'taglio' || kind === 'mano') dlgJoinLate(kind, m);
      else if (kind === 'risposta' && code > dlg.code) { dlgReset(); dlg.code = code; if (loud) fisLoud('risposta col fischio udibile'); dlgSetTopic(topic, 'fischio'); if (from === dlg.me) dlg.me = (dlg.me + 1) % 8; dlgAdd(from); dlgStart(false); }
    }
    return;
  }
  if (from === dlg.me && (dlg.on || dlg.gather)) { dlgRecolor(); return; }   // non sono io: il mio fischio non lo ascolto
  dlgAdd(from);
  if (loud && kind !== 'fine') fisLoud(kind === 'risposta' ? 'l\'altro si è agganciato col fischio udibile' : 'un collega usa il fischio udibile');
  if (kind === 'risposta') { if (dlg.calling && !dlg.on) dlgGather(); return; }   // sono il fondatore: un altro si è agganciato
  if (kind === 'mano') { dlg.hands.add(from); dbg('dialogo', 'alza la mano', dlgName(from)); return; }
  if (kind === 'fine') { if (dlg.on) dlgEnd('collega'); return; }
  if ((kind === 'parlo' || kind === 'taglio') && dlg.on) dlgOnTurn(kind, m);
}

/* ---------- il canale in rete ----------
   Oltre ai fischi, i Kairos si scambiano gli stessi segnali via internet, attraverso il server delle chiavi
   (Cloudflare Worker, percorso /link: una "stanza" che inoltra i messaggi di ognuno a tutti gli altri).
   La stanza è quella della stessa rete (stesso Wi-Fi), oppure quella del CODICE STANZA scritto nelle impostazioni
   (uguale su tutti i Kairos: serve se sono su reti diverse o lontani).
   In rete viaggiano anche le PAROLE ESATTE di ogni battuta («parlo» le porta, «detto» arriva quando chi parla ha
   finito): chi ascolta non deve più trascriverle dal microfono e risponde appena l'altro ha finito.
   La voce resta: ognuno parla ad alta voce come prima, è lo spettacolo per chi ascolta.
   Quando tutti i Kairos del gruppo sono in rete i fischi dei turni non servono più (resta la chiamata, che
   aggancia anche chi è vicino ma senza internet); se la rete cade si torna da soli ai fischi. */
const lnkUrl = () => {
  const base = proxyBase();
  if (!S.link || !/^https?:\/\//.test(base)) return '';
  const q = new URLSearchParams();
  const room = String(S.linkRoom || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (room) q.set('room', room);
  if (S.proxyPass) q.set('p', S.proxyPass);
  return base.replace(/^http/, 'ws') + '/link' + (q.toString() ? '?' + q : '');
};
// tutti i Kairos del gruppo mi sentono in rete: i fischi dei turni non servono
const lnkCovers = () => lnk.ok && dlg.roster.size > 0 && [...dlg.roster.keys()].every(i => lnk.peers.has(i));
function lnkOpen() {
  lnk.want = true;
  if (lnk.ws || typeof WebSocket === 'undefined') return;
  const url = lnkUrl(); if (!url) return;
  let ws;
  try { ws = new WebSocket(url); } catch (err) { warn('rete', 'canale tra Kairos non disponibile', err.message); return; }
  lnk.ws = ws; lnk.opened = false;
  ws.onopen = () => {
    if (lnk.ws !== ws) return;
    lnk.ok = true; lnk.opened = true; lnk.fails = 0; dbg('rete', 'canale tra Kairos aperto', S.linkRoom ? { stanza: S.linkRoom } : 'stanza della mia rete');
    clearInterval(lnk.pingT); lnk.pingT = setInterval(() => { try { ws.send('ping'); } catch {} }, 25000);
    dlgUi();
  };
  ws.onmessage = (e) => { if (lnk.ws === ws) lnkOnMsg(e.data); };
  ws.onclose = (e) => {
    if (lnk.ws !== ws) return;
    clearInterval(lnk.pingT);
    const was = lnk.ok; Object.assign(lnk, { ws: null, ok: false, n: 0 }); lnk.peers = new Set();
    dlgUi();
    if (!lnk.want) return;
    lnk.fails++;
    // mai aperto due volte di fila: il server non ha il canale (o è irraggiungibile). Si va avanti con i fischi
    if (!lnk.opened && lnk.fails >= 2) { warn('rete', 'canale tra Kairos non raggiungibile: uso solo i fischi', e.code || ''); return; }
    if (was) dbg('rete', 'canale caduto: riprovo (intanto i fischi)', e.code || '');
    clearTimeout(lnk.retryT); lnk.retryT = setTimeout(() => lnk.want && lnkOpen(), Math.min(15000, 1500 * lnk.fails));
  };
}
function lnkClose() {
  lnk.want = false; lnk.fails = 0; clearTimeout(lnk.retryT); clearInterval(lnk.pingT);
  const ws = lnk.ws; Object.assign(lnk, { ws: null, ok: false, n: 0 }); lnk.peers = new Set();
  if (ws) { try { ws.close(1000, 'fine'); } catch {} dbg('rete', 'canale tra Kairos chiuso'); }
}
// manda un segnale (gli stessi campi del fischio, più le parole); true se è partito
function lnkSend(kind, o = {}) {
  if (!lnk.ok) return false;
  const m = { k: 'kairos', id: lnk.id, n: ++lnk.seq, kind, code: o.code ?? dlg.code, topic: o.topic ?? dlg.topic, from: o.from ?? dlg.me,
    next: Math.max(0, o.next ?? 0), dur: o.dur ?? 0 };
  if (o.text) m.text = String(o.text).slice(0, 2000);
  if (dlg.topic === DLG_FREE && dlg.topicText && (kind === 'parlo' || kind === 'chiamata' || kind === 'risposta')) m.topicText = dlg.topicText;
  try { lnk.ws.send(JSON.stringify(m)); } catch { return false; }
  dbg('rete', 'inviato', { tipo: kind, gruppo: m.code, da: dlgName(m.from), ...(o.text ? { parole: o.text.split(/\s+/).length } : {}) });
  return true;
}
// lo stesso messaggio, scritto come le note di un fischio: serve a non contarlo due volte (rete + fischio)
function fisKey(kind, m) {
  const t = m.topic >= 0 ? m.topic : 63, c = m.code >= 0 ? m.code : 63;
  const d = [FIS.kinds[kind], c >> 3, c & 7, t >> 3, t & 7, m.from & 7, Math.max(0, m.next) & 7, m.dur & 7];
  return [...d, fisSum(d)].join('');
}
// un segnale del dialogo: in rete (se c'è) e con il fischio (se qualcuno del gruppo non è in rete, o per chiamare)
async function dlgSignal(kind, o = {}) {
  const net = lnkSend(kind, o);
  if (net && kind !== 'chiamata' && lnkCovers()) return;
  await fisSend(kind, o);
}
function lnkOnMsg(data) {
  if (data === 'pong') return;
  let m; try { m = JSON.parse(data); } catch { return; }
  if (m.sys === 'peers') { lnk.n = m.n; dbg('rete', 'Kairos nella stanza', m.n); dlgUi(); return; }
  if (m.k !== 'kairos' || m.id === lnk.id || !(dlg.on || dlg.calling || dlg.pairing || dlg.gather)) return;
  const from = m.from & 7, msg = { code: m.code & 63, topic: m.topic >= 0 && (m.topic < DLG_TOPICS.length || m.topic === DLG_FREE) ? m.topic : -1,
    from, next: m.next & 7, dur: m.dur & 7, band: 'rete', text: typeof m.text === 'string' ? m.text.slice(0, 2000) : '' };
  if (m.kind === 'detto') { if (msg.code === dlg.code) { lnk.peers.add(from); dlgDetto(msg); } return; }
  if (!FIS.kinds[m.kind]) return;
  const key = fisKey(m.kind, msg);
  if (key === fis.lastMsg && Date.now() - fis.lastAt < 2500) return;   // già sentito col fischio
  fis.lastMsg = key; fis.lastAt = Date.now();
  if (msg.topic === DLG_FREE && m.topicText && !dlg.topicText) dlg.topicText = String(m.topicText).slice(0, 300);
  fisHeard(m.kind, msg);
  if (msg.code === dlg.code) { lnk.peers.add(from); dlgUi(); }
}
// chi parlava ha finito (in rete, con le parole esatte): rispondo subito, senza aspettare le pause
function dlgDetto(m) {
  if (!dlg.on) return;
  if (dlg.mode === 'ascolto' && m.from === dlg.spk) { dlg.viaNet = true; dlg.netText = m.text || dlg.netText; }
  else if (dlg.mode === 'taglio' && m.from === dlg.cutter) {
    dlg.viaNet = true;
    dlg.netText = dlg.after === dlg.me || !dlg.netText ? m.text : dlg.netText + ' … ' + m.text;
  } else return;   // non lo stavo ascoltando (o l'ho già chiuso io)
  dbg('rete', 'ha finito di parlare', dlgName(m.from));
  if (listening) abortListening();
  dlgFlush();
}
