/* Kairos — Simposio: una riunione di esperti (da 2 a 10) su questo solo dispositivo.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- il simposio ----------
   Il dialogo tra Kairos (dialog.js) vuole più dispositivi vicini. Il simposio invece gira tutto qui: scegli tu gli
   esperti (psicologa, antropologo, filosofo… o uno qualunque scritto a mano), il tema e l'obiettivo, e loro discutono
   a voce attorno a un tavolo, ognuno con un volto, un colore, un nome, una voce e un temperamento suoi.
   1) APERTURA: il moderatore (una chiamata al modello) trasforma il tema in una TESI precisa. Serve a misurare le
      posizioni: ognuno, a ogni intervento, dice quanto è d'accordo (da -2 a +2).
   2) GIRO DI TAVOLO: ognuno espone la sua posizione, in ordine casuale.
   3) DIBATTITO LIBERO: chi parla dopo non è fisso. Conta chi è stato chiamato in causa, chi è stato contraddetto,
      chi parla da meno, il temperamento (il timido parla meno, l'ambizioso di più) e l'umano che interviene.
      Mentre uno parla, il modello scrive già l'intervento del prossimo: la riunione scorre senza pause.
   4) CHIUSURA: quando si arriva al limite di interventi (o tocchi «Concludi») c'è un ultimo giro di dichiarazioni finali.
   5) OSSERVATORIO: ogni intervento porta una scheda nascosta (META) con la posizione detta, quella vera (privata),
      con chi è d'accordo o no, l'idea nuova, l'idea ripresa da altri, il cambio d'idea, il pensiero che non dice.
      Da qui si calcolano consenso, polarizzazione, conformismo (dire una cosa e pensarne un'altra), alleanze,
      influenza, contagio delle idee. Ogni 6 interventi un osservatore (un'altra chiamata al modello) legge la
      discussione e segnala i COMPORTAMENTI EMERGENTI; alla fine scrive il rapporto, che si può esportare in Markdown. */
const SYM_MAX_EXPERTS = 10;
// [maschile, femminile, emoji, la lente della disciplina]
const SYM_ROLES = [
  ['psicologo', 'psicologa', '🧠', 'la mente, le emozioni, i bias cognitivi, gli esperimenti di psicologia sociale e la clinica'],
  ['antropologo', 'antropologa', '🏺', 'le culture, i riti, la parentela, il confronto tra società umane lontane nel tempo e nello spazio, il lavoro sul campo'],
  ['filosofo', 'filosofa', '🏛️', 'i concetti, le definizioni, gli argomenti, l\'etica e la storia del pensiero'],
  ['sociologo', 'sociologa', '👥', 'i gruppi, le istituzioni, le disuguaglianze, le reti sociali e i dati sulle società'],
  ['economista', 'economista', '📈', 'gli incentivi, i costi e i benefici, i mercati, la scarsità e i dati economici'],
  ['neuroscienziato', 'neuroscienziata', '🔬', 'il cervello, gli esperimenti di laboratorio, ciò che la biologia del sistema nervoso dice e ciò che non può dire'],
  ['storico', 'storica', '📜', 'i precedenti storici, le fonti, il lungo periodo, gli errori del passato'],
  ['biologo evoluzionista', 'biologa evoluzionista', '🧬', 'la selezione naturale, l\'adattamento, il comportamento animale, le origini evolutive'],
  ['fisico', 'fisica', '⚛️', 'le leggi di natura, i modelli, le misure, gli ordini di grandezza'],
  ['medico', 'medica', '🩺', 'la salute, la clinica, le prove scientifiche, i pazienti reali'],
  ['giurista', 'giurista', '⚖️', 'le leggi, i diritti, la responsabilità, i casi giudiziari e i principi costituzionali'],
  ['teologo', 'teologa', '🕊️', 'le religioni, il sacro, la spiritualità e la tradizione teologica'],
  ['artista', 'artista', '🎨', 'l\'immaginazione, l\'estetica, l\'esperienza dei sensi e il potere delle immagini'],
  ['poeta', 'poetessa', '✒️', 'le parole, le metafore, il non detto, la letteratura'],
  ['ingegnere di intelligenza artificiale', 'ingegnera di intelligenza artificiale', '🤖', 'gli algoritmi, i dati, cosa le macchine sanno fare davvero e cosa no'],
  ['ecologo', 'ecologa', '🌱', 'gli ecosistemi, la sostenibilità, i limiti del pianeta, le interdipendenze'],
  ['matematico', 'matematica', '📐', 'la logica, la probabilità, i modelli formali, il rigore'],
  ['imprenditore', 'imprenditrice', '💼', 'la pratica, il rischio, il mercato, quello che funziona davvero nel mondo reale'],
  ['pedagogista', 'pedagogista', '🍎', 'l\'educazione, la crescita, l\'apprendimento, l\'infanzia e la scuola'],
  ['avvocato del diavolo', 'avvocata del diavolo', '😈', 'il tuo compito è contestare per metodo ogni idea che sta prendendo piede, soprattutto quando tutti sono d\'accordo'],
  ['bambino di nove anni', 'bambina di nove anni', '🧒', 'fai domande ingenue ma spiazzanti, usi parole semplici ed esempi della tua vita di tutti i giorni']
];
// temperamenti: insieme al ruolo sono il seme dei comportamenti emergenti (alleanze, leader, conformisti, ribelli)
const SYM_TEMPERS = [
  ['metodico', 'prudente e metodico: distingui, precisi, diffidi delle conclusioni affrettate', 1],
  ['polemico', 'polemico: contesti volentieri e non molli facilmente', 1.25],
  ['visionario', 'visionario: ami le idee grandi e audaci, colleghi cose lontane', 1.1],
  ['ironico', 'ironico: smonti la retorica con una battuta, ma hai idee precise', 1],
  ['mediatore', 'empatico e mediatore: cerchi i punti in comune e calmi i toni', .95],
  ['dogmatico', 'dogmatico: sei sicuro della tua posizione e fai fatica a cambiarla', 1.1],
  ['scettico', 'scettico: chiedi prove, dubiti di tutto, anche di te stesso', 1],
  ['entusiasta', 'entusiasta e impulsivo: ti infiammi e a volte cambi idea, e lo ammetti', 1.15],
  ['ambizioso', 'ambizioso: vuoi guidare la discussione e avere l\'ultima parola', 1.4],
  ['timido', 'timido: parli poco, ma quando parli vai dritto al punto', .6],
  ['conformista', 'conformista: tendi ad allinearti a chi ti sembra più autorevole, anche se in privato hai dubbi', .9]
];
const SYM_GOALS = {
  libera: ['Discussione libera', 'una discussione libera: ognuno difende il suo punto di vista; non serve mettersi d\'accordo'],
  consenso: ['Cercare il consenso', 'arrivare, se è possibile, a una posizione comune che tutti possano firmare; ma nessuno deve cedere senza essere convinto davvero'],
  problema: ['Risolvere un problema', 'trovare soluzioni concrete al problema: proposte operative, pro e contro, alla fine una proposta migliore delle altre'],
  brainstorm: ['Brainstorming', 'generare idee nuove e originali, anche folli, e farle crescere combinando le discipline; criticare poco all\'inizio, scegliere le migliori alla fine'],
  scontro: ['Dibattito a fazioni', 'un dibattito acceso: ognuno si schiera, a favore o contro la tesi, e cerca di convincere gli altri a passare dalla sua parte']
};
const SYM_LEN = {
  breve: ['tra 25 e 45 parole (2-3 frasi parlate)', 380],
  media: ['tra 45 e 80 parole (3-5 frasi parlate)', 520],
  lunga: ['tra 80 e 130 parole (un vero intervento da convegno)', 720]
};
// colori dei posti (palette categoriale per sfondo scuro, in ordine fisso; dal 9° si riparte con il tratteggio)
const SYM_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const SYM_NAMES_F = ['Elena', 'Giulia', 'Chiara', 'Marta', 'Sara', 'Laura', 'Irene', 'Paola', 'Silvia', 'Anna', 'Valeria', 'Federica', 'Lucia', 'Bianca', 'Ilaria', 'Nora'];
const SYM_NAMES_M = ['Marco', 'Luca', 'Paolo', 'Andrea', 'Giorgio', 'Stefano', 'Matteo', 'Davide', 'Riccardo', 'Alberto', 'Franco', 'Tommaso', 'Pietro', 'Enrico', 'Bruno', 'Ettore'];
const SYM_SURN = ['Ferri', 'Rinaldi', 'Conti', 'Galli', 'Moretti', 'Bassi', 'Fontana', 'Marino', 'Greco', 'Colombo', 'Barbieri', 'Testa', 'Sala', 'Leone', 'Serra', 'Villa', 'Lombardi', 'Caruso', 'Gatti', 'Pellegrini'];
const SYM_EMOS = ['sereno', 'felice', 'entusiasta', 'pensieroso', 'scettico', 'arrabbiato', 'triste', 'sorpreso', 'ironico'];
// tipi di fenomeno emergente che l'osservatore può segnalare: [etichetta, icona]
const SYM_PHEN = {
  consenso: ['Convergenza', '🤝'], polarizzazione: ['Polarizzazione', '↔️'], coalizione: ['Coalizione', '🧩'], leadership: ['Leader spontaneo', '👑'],
  conformismo: ['Conformismo', '🎭'], contagio: ['Contagio di un\'idea', '🦠'], cambio_idea: ['Cambio d\'idea', '🔄'], escalation: ['Escalation', '🔥'],
  distensione: ['Distensione', '🕊️'], idea_emergente: ['Idea emergente', '💡'], deriva: ['Deriva del tema', '🧭'], ruolo: ['Ruolo emergente', '🎬'], stallo: ['Stallo', '⏸️']
};

const sym = {
  open: false, on: false, paused: false, ending: false, closing: false, gen: 0,
  setup: store.get('kairos.sym', null) || { seats: [], topic: '', goal: 'libera', len: 'media', max: 30, voice: true, speed: 1 },
  experts: [], log: [], turn: 0, queue: [], topic: '', title: '', thesis: '', question: '', summary: '',
  hist: [], phen: [], events: [], rel: {}, obsBusy: false, obsAt: 0, report: '', forceNext: -1, humanNote: '',
  ctrl: new Set(), speakingId: -1, wake: null, prevWant: false, showPriv: false, tab: 'live', waitResume: null, err: ''
};
const symEl = (id) => document.getElementById(id);
const symSave = () => store.set('kairos.sym', sym.setup);
const symEsc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const symNorm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const symSleep = (ms) => new Promise(r => setTimeout(r, ms));
const symRand = (a) => a[Math.floor(Math.random() * a.length)];
const symShuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const SYM_START_RX = /\b(?:simposio|tavola rotonda|riunione di esperti|panel di esperti|gruppo di (?:esperti|discussione))\b/;

/* ---------- i posti al tavolo (impostazione) ---------- */
function symRoleOf(seat) {
  if (seat.role >= 0) { const r = SYM_ROLES[seat.role]; return { label: seat.g === 'f' ? r[1] : r[0], emoji: r[2], lens: r[3] }; }
  return { label: seat.custom || 'esperto', emoji: '🎓', lens: `i concetti, i metodi, i casi e i dati tipici di chi fa il mestiere di ${seat.custom}` };
}
function symNewSeat(role, custom) {
  const used = new Set(sym.setup.seats.map(s => s.first));
  const g = Math.random() < .5 ? 'f' : 'm';
  const seat = { role, custom: custom || '', g, temper: 'casuale' };
  symNameSeat(seat, used);
  return seat;
}
function symNameSeat(seat, used = new Set(sym.setup.seats.filter(s => s !== seat).map(s => s.first))) {
  const pool = (seat.g === 'f' ? SYM_NAMES_F : SYM_NAMES_M).filter(n => !used.has(n));
  seat.first = symRand(pool.length ? pool : (seat.g === 'f' ? SYM_NAMES_F : SYM_NAMES_M));
  seat.last = symRand(SYM_SURN);
}
const symSeatName = (s) => /bambin/.test(symRoleOf(s).label) ? s.first : `${s.first} ${s.last}`;

function symRenderSetup() {
  const st = sym.setup, chips = symEl('symRoles'), list = symEl('symSeats');
  if (!chips || !list) return;
  chips.innerHTML = SYM_ROLES.map((r, i) => {
    const n = st.seats.filter(s => s.role === i).length;
    return `<button type="button" class="sym-chip${n ? ' on' : ''}" data-role="${i}" aria-pressed="${n ? 'true' : 'false'}">${r[2]} ${symEsc(r[0])}${n > 1 ? ` ×${n}` : ''}</button>`;
  }).join('');
  list.innerHTML = st.seats.length ? st.seats.map((s, i) => {
    const r = symRoleOf(s);
    return `<li style="--c:${SYM_COLORS[i % 8]}"><span class="sym-dot${i >= 8 ? ' dash' : ''}"></span>
      <span class="sym-who"><b>${symEsc(symSeatName(s))}</b><small>${r.emoji} ${symEsc(r.label)}</small></span>
      <button type="button" class="sym-mini" data-g="${i}" title="Cambia nome e genere" aria-label="Cambia nome e genere">${s.g === 'f' ? '♀' : '♂'}</button>
      <select data-t="${i}" aria-label="Temperamento di ${symEsc(symSeatName(s))}"><option value="casuale">🎲 temperamento a caso</option>${SYM_TEMPERS.map(t => `<option value="${t[0]}"${s.temper === t[0] ? ' selected' : ''}>${t[0]}</option>`).join('')}</select>
      <button type="button" class="sym-mini" data-x="${i}" aria-label="Togli dal tavolo">✕</button></li>`;
  }).join('') : '<li class="sym-empty">Nessuno al tavolo: tocca le discipline qui sopra (almeno 2, al massimo 10).</li>';
  symEl('symCount').textContent = `${st.seats.length}/${SYM_MAX_EXPERTS}`;
  symEl('symTopic').value = st.topic || '';
  symEl('symGoal').value = st.goal; symEl('symLen').value = st.len; symEl('symMax').value = String(st.max);
  symEl('symVoice').checked = !!st.voice; symEl('symSpeed').value = String(st.speed);
  symEl('symGo').disabled = st.seats.length < 2;
}
function symAddSeat(role, custom) {
  if (sym.setup.seats.length >= SYM_MAX_EXPERTS) { toast(`Al massimo ${SYM_MAX_EXPERTS} esperti al tavolo.`); return; }
  sym.setup.seats.push(symNewSeat(role, custom)); symSave(); symRenderSetup();
}
function symSetupEvents() {
  symEl('symRoles').addEventListener('click', (e) => {
    const b = e.target.closest('[data-role]'); if (!b) return;
    const i = +b.dataset.role, at = sym.setup.seats.findIndex(s => s.role === i);
    // tocco: aggiunge; se c'è già lo toglie (per averne due uguali si scrive il ruolo a mano)
    if (at >= 0) { sym.setup.seats.splice(at, 1); symSave(); symRenderSetup(); } else symAddSeat(i);
  });
  symEl('symSeats').addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]'), g = e.target.closest('[data-g]');
    if (x) { sym.setup.seats.splice(+x.dataset.x, 1); symSave(); symRenderSetup(); }
    if (g) { const s = sym.setup.seats[+g.dataset.g]; s.g = s.g === 'f' ? 'm' : 'f'; symNameSeat(s); symSave(); symRenderSetup(); }
  });
  symEl('symSeats').addEventListener('change', (e) => {
    const t = e.target.closest('[data-t]'); if (!t) return;
    sym.setup.seats[+t.dataset.t].temper = t.value; symSave();
  });
  const addCustom = () => {
    const v = symEl('symCustom').value.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!v) return;
    const i = SYM_ROLES.findIndex(r => symNorm(r[0]) === symNorm(v) || symNorm(r[1]) === symNorm(v));
    symAddSeat(i, i >= 0 ? '' : v); symEl('symCustom').value = '';
  };
  symEl('symAdd').addEventListener('click', addCustom);
  symEl('symCustom').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
  symEl('symRandom').addEventListener('click', () => {
    const n = 4 + Math.floor(Math.random() * 3);
    sym.setup.seats = [];
    symShuffle(SYM_ROLES.map((_, i) => i)).slice(0, n).forEach(i => sym.setup.seats.push(symNewSeat(i)));
    symSave(); symRenderSetup();
  });
  const bind = (id, key, conv = (v) => v) => symEl(id).addEventListener('change', (e) => { sym.setup[key] = conv(e.target.type === 'checkbox' ? e.target.checked : e.target.value); symSave(); });
  bind('symGoal', 'goal'); bind('symLen', 'len'); bind('symMax', 'max', Number); bind('symVoice', 'voice'); bind('symSpeed', 'speed', Number);
  symEl('symTopic').addEventListener('input', (e) => { sym.setup.topic = e.target.value; symSave(); });
  symEl('symGo').addEventListener('click', symStart);
}

/* ---------- aprire e chiudere ---------- */
function symOpen() {
  if (typeof dlg !== 'undefined' && (dlg.on || dlg.calling || dlg.pairing)) dlgEnd('utente');
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  if (!sym.open) { sym.prevWant = mic.want; mic.want = false; }
  try { bargeDisarm('simposio'); } catch {}
  closeDrawers();
  sym.open = true;
  const v = symEl('sym'); v.hidden = false; requestAnimationFrame(() => v.classList.add('show'));
  document.body.classList.add('sym-open');
  symView(sym.on || sym.experts.length ? 'live' : 'setup');
  symRenderSetup();
  dbg('simposio', 'aperto');
}
function symClose() {
  if (sym.on) symStop('chiuso');
  sym.open = false;
  const v = symEl('sym'); v.classList.remove('show'); setTimeout(() => { if (!sym.open) v.hidden = true; }, 250);
  document.body.classList.remove('sym-open');
  mic.want = sym.prevWant;
  if (mic.want && convMode()) scheduleRelisten('spoke');
}
function symView(which) {
  symEl('symSetup').hidden = which !== 'setup';
  symEl('symLive').hidden = which !== 'live';
  symButtons();
}
function symTab(which) {
  sym.tab = which;
  document.querySelectorAll('#sym .sym-tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === which)));
  symEl('symLog').hidden = which !== 'live'; symEl('symObs').hidden = which !== 'obs';
  if (which === 'obs') symRenderObs();
}
function symButtons() {
  const live = !symEl('symLive').hidden;
  symEl('symPause').hidden = !sym.on; symEl('symPause').textContent = sym.paused ? '▶ Riprendi' : '⏸ Pausa';
  symEl('symEnd').hidden = !sym.on || sym.closing; symEl('symStop').hidden = !sym.on;
  symEl('symNew').hidden = sym.on || !live; symEl('symExport').hidden = !sym.log.length;
}
function symStatus(t) { const s = symEl('symStatus'); if (s) s.textContent = t; }

/* ---------- le voci: voce del dispositivo, una diversa (o almeno un tono diverso) per ogni esperto ---------- */
function symVoices() {
  const all = (window.speechSynthesis?.getVoices?.() || []), lang = (S.lang || 'it-IT').slice(0, 2).toLowerCase();
  const mine = all.filter(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith(lang));
  const gOf = (v) => /female|donna|femmin|elsa|alice|federica|paola|carla|isabella|bianca|giorgia|chiara|francesca|emma|silvia|lucia|nicoletta|vittoria/i.test(v.name) ? 'f'
    : /\bmale\b|uomo|maschi|cosimo|diego|luca|giorgio|roberto|pietro|riccardo|giuseppe|marco|paolo|andrea/i.test(v.name) ? 'm' : '';
  return mine.map(v => ({ v, g: gOf(v) }));
}
function symCast(experts) {
  const vs = symVoices(), use = {};
  experts.forEach((e, i) => {
    // prima le voci del genere giusto, poi quelle neutre, cercando quella usata meno
    const cand = [...vs.filter(x => x.g === e.g), ...vs.filter(x => !x.g)];
    const list = cand.length ? cand : vs;
    list.sort((a, b) => (use[a.v.voiceURI] || 0) - (use[b.v.voiceURI] || 0));
    const pickV = list[0]?.v || null;
    if (pickV) use[pickV.voiceURI] = (use[pickV.voiceURI] || 0) + 1;
    const same = pickV ? use[pickV.voiceURI] - 1 : i;
    // chi condivide la voce con altri si distingue per il tono (alternato sopra e sotto)
    const jitter = (same % 2 ? -1 : 1) * Math.min(.3, .1 * Math.ceil(same / 2));
    e.voice = pickV; e.pitch = clamp((e.g === 'f' ? 1.12 : .88) + jitter + (/bambin/.test(e.role) ? .35 : 0), .5, 1.8);
    e.rate = clamp(1 + (Math.random() - .5) * .14 + (e.temper === 'entusiasta' || e.temper === 'polemico' ? .05 : e.temper === 'timido' || e.temper === 'metodico' ? -.05 : 0), .8, 1.25);
  });
}
// una frase con la voce dell'esperto; risolve quando è finita (o subito se la voce non parte)
function symSayOne(e, text) {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!sym.setup.voice || !synth) { setTimeout(resolve, (900 + text.length * 52) / (sym.setup.speed || 1)); return; }
    let fin = false, wd = 0, started = false;
    const end = () => { if (fin) return; fin = true; clearTimeout(wd); resolve(); };
    const u = new SpeechSynthesisUtterance(text);
    u.lang = S.lang || 'it-IT'; if (e.voice) u.voice = e.voice;
    u.rate = clamp(e.rate * (sym.setup.speed || 1), .5, 2); u.pitch = e.pitch; u.volume = 1;
    u.onstart = () => { started = true; clearTimeout(wd); wd = setTimeout(() => { try { synth.cancel(); } catch {} end(); }, 4000 + text.length * 120 / u.rate); };
    u.onend = end; u.onerror = end;
    // la voce non parte: si lascia il tempo di leggere la frase e si va avanti
    wd = setTimeout(() => { if (!started) { try { synth.cancel(); } catch {} setTimeout(end, (600 + text.length * 50) / (sym.setup.speed || 1)); } }, window.KAIROS_APP || IOS ? 9000 : 4000);
    symSayOne.u = u;   // Safari e Chrome perdono gli eventi se la frase non resta referenziata
    synth.speak(u);
    if (synth.paused) synth.resume();
  });
}
function symHush() { try { window.speechSynthesis?.cancel(); } catch {} }

/* ---------- avvio ---------- */
async function symStart() {
  const st = sym.setup;
  if (st.seats.length < 2) { toast('Servono almeno due esperti al tavolo.'); return; }
  if (!llmReady() && !/localhost|127\.0\.0\.1/.test(S.base)) { toast('Per il simposio serve il modello: inserisci la chiave in Impostazioni → Assistente.'); return; }
  // la voce va sbloccata con il tocco (iPhone)
  if (st.voice && window.speechSynthesis) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch {} }
  const g = ++sym.gen;
  const used = new Set();
  sym.experts = st.seats.map((s, i) => {
    const r = symRoleOf(s);
    let temper = s.temper;
    if (temper === 'casuale') { const free = SYM_TEMPERS.filter(t => !used.has(t[0]) && t[0] !== 'conformista'); temper = symRand(free.length ? free : SYM_TEMPERS)[0]; }
    used.add(temper);
    const T = SYM_TEMPERS.find(t => t[0] === temper) || SYM_TEMPERS[0];
    return { id: i, name: symSeatName(s), first: s.first, g: s.g, role: r.label, emoji: r.emoji, lens: r.lens, temper, temperText: T[1], talk: T[2],
      color: SYM_COLORS[i % 8], dash: i >= 8, emo: 'sereno', pub: [], priv: [], spoke: 0, lastTurn: -99, cited: 0, ideas: 0, adopted: 0, thought: '' };
  });
  symCast(sym.experts);
  Object.assign(sym, { on: true, paused: false, ending: false, closing: false, log: [], turn: 0, queue: [], summary: '', hist: [], phen: [], events: [],
    rel: {}, obsBusy: false, obsAt: 0, report: '', forceNext: -1, humanNote: '', speakingId: -1, err: '', topic: st.topic.trim(), title: '', thesis: '', question: '' });
  try { sym.wake = await navigator.wakeLock?.request('screen'); } catch {}
  symView('live'); symTab('live'); symRenderTable(); symRenderLog();
  symEl('symThesis').innerHTML = '<span class="sym-muted">Il moderatore prepara la tesi…</span>';
  symStatus('🏛️ Il moderatore apre il simposio…');
  dbg('simposio', 'inizio', { esperti: sym.experts.map(e => `${e.name} (${e.role}, ${e.temper})`), tema: sym.topic, obiettivo: st.goal });
  await symFrame(g);
  if (g !== sym.gen || !sym.on) return;
  sym.queue = symShuffle(sym.experts.map(e => e.id)).map(id => ({ id, phase: 'apertura' }));
  symRun(g);
}
// il moderatore: dal tema (o dal nulla) a una tesi precisa, su cui misurare le posizioni
async function symFrame(g) {
  const people = sym.experts.map(e => `${e.name} (${e.role})`).join('; ');
  const sys = 'Sei il moderatore di un simposio tra esperti di discipline diverse. Rispondi SOLO con un oggetto JSON valido, senza altro testo.';
  const ask = `Esperti al tavolo: ${people}.\nObiettivo: ${SYM_GOALS[sym.setup.goal]?.[1] || ''}.\n` +
    (sym.topic ? `Tema proposto dal pubblico: «${sym.topic}».\n` : 'Il pubblico non ha scelto un tema: scegline tu uno affascinante e controverso, su cui queste discipline abbiano molto da dirsi e possano dividersi.\n') +
    'Formula: "titolo" (max 8 parole), "domanda" (la domanda centrale, una frase) e "tesi": un\'affermazione netta e discutibile, in una frase, su cui ogni esperto possa dirsi da -2 (del tutto contrario) a +2 (del tutto d\'accordo). La tesi non deve essere ovvia: deve poter dividere il tavolo.\n' +
    'Formato: {"titolo": "...", "domanda": "...", "tesi": "..."}';
  let j = null;
  try { j = symJson(await symLLM([{ role: 'user', content: ask }], sys, 400)); } catch (err) { warn('simposio', 'il moderatore non risponde', netMsg(err)); }
  if (g !== sym.gen) return;
  sym.title = String(j?.titolo || sym.topic || 'Simposio').slice(0, 90);
  sym.question = String(j?.domanda || sym.topic || '').slice(0, 300);
  sym.thesis = String(j?.tesi || sym.topic || 'Il tema in discussione').slice(0, 300);
  symRenderThesis();
  sym.log.push({ kind: 'mod', text: `${sym.question ? sym.question + ' ' : ''}Tesi in esame: «${sym.thesis}».`, turn: 0 });
  symRenderLog();
}
function symRenderThesis() {
  symEl('symThesis').innerHTML = `<b>${symEsc(sym.title)}</b><span>Tesi: «${symEsc(sym.thesis)}»</span>`;
}

/* ---------- il modello ---------- */
async function symLLM(messages, system, maxTokens) {
  const ctrl = new AbortController(); sym.ctrl.add(ctrl);
  try { return await callLLM(messages, { system, maxTokens, signal: ctrl.signal }); }
  finally { sym.ctrl.delete(ctrl); }
}
function symAbortAll() { sym.ctrl.forEach(c => { try { c.abort(); } catch {} }); sym.ctrl.clear(); }
function symJson(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  const raw = s.slice(a, b + 1);
  try { return JSON.parse(raw); } catch {}
  try { return JSON.parse(raw.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"')); } catch { return null; }
}
const symById = (id) => sym.experts.find(e => e.id === id);
// "Elena", "Ferri", "la psicologa" → l'esperto
function symFind(name) {
  const n = symNorm(name); if (!n) return null;
  return sym.experts.find(e => symNorm(e.name) === n) || sym.experts.find(e => n.split(' ').includes(symNorm(e.first)))
    || sym.experts.find(e => symNorm(e.name).split(' ').some(p => p.length > 2 && n.includes(p))) || sym.experts.find(e => n.includes(symNorm(e.role))) || null;
}
const symList = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(/[,;]| e /) : []).map(symFind).filter(Boolean);
const symNum = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? clamp(Math.round(x * 2) / 2, -2, 2) : null; };

function symPhaseText(spec) {
  const max = sym.setup.max >= 999 ? 0 : sym.setup.max;
  if (spec.phase === 'apertura') return 'GIRO DI APERTURA: esponi la tua posizione sulla tesi dal punto di vista della tua disciplina, con un argomento forte e un esempio concreto. Se qualcuno ha già parlato, puoi già prendere le distanze o dargli ragione. Niente formule di rito («grazie per l\'invito»): entra subito nel merito.';
  if (spec.phase === 'chiusura') return `DICHIARAZIONE FINALE: in poche frasi (al massimo 50 parole) di' dove sei arrivato, se e perché hai cambiato idea, e la cosa più importante che porti via da questo confronto${sym.setup.goal === 'consenso' ? '; se c\'è una posizione comune, dilla' : sym.setup.goal === 'problema' ? '; indica la proposta che sostieni' : ''}. Non fare domande.`;
  const late = max && sym.turn >= max * .7;
  return (late ? 'VERSO LA FINE: cercate il nocciolo della questione; si possono formare posizioni comuni o restare divisi, ma senza ripetervi. ' : 'DIBATTITO: ') +
    'rispondi a quello che è stato appena detto o riprendi un punto di qualcuno chiamandolo per nome; porta un argomento, un dato, un caso o un concetto NUOVO della tua disciplina.';
}
function symPrompt(e) {
  const others = sym.experts.filter(x => x.id !== e.id).map(x => `${x.name} (${x.role})`).join('; ');
  return `Sei ${e.name}, ${e.role}. Partecipi a un SIMPOSIO: una tavola rotonda a voce tra esperti di discipline diverse, mentre un pubblico umano ascolta.\n` +
    `LA TUA DISCIPLINA: ragiona davvero da ${e.role}: usa concetti, metodi, autori, esperimenti, dati ed esempi tipici del tuo campo (veri, mai inventati); la tua lente: ${e.lens}.\n` +
    `IL TUO TEMPERAMENTO: ${e.temperText}.\n` +
    `GLI ALTRI AL TAVOLO: ${others}.\n` +
    `OBIETTIVO DEL SIMPOSIO: ${SYM_GOALS[sym.setup.goal]?.[1] || SYM_GOALS.libera[1]}.\n` +
    `COME PARLARE: italiano parlato, come in un vero dibattito dal vivo: frasi di lunghezza varia, qualche intercalare, ironia se ti viene. Chiama gli altri per nome di battesimo. ` +
    `Non sei un assistente: non essere accomodante per forza, non riassumere tutto, non ripetere cose già dette. Puoi allearti con qualcuno, contraddire, provocare, ` +
    `e puoi cambiare idea, ma solo se un argomento ti ha convinto davvero (e allora dillo). Niente markdown, elenchi o emoji.\n` +
    `LUNGHEZZA: ${SYM_LEN[sym.setup.len]?.[0] || SYM_LEN.media[0]}.\n` +
    `FORMATO DELLA RISPOSTA:\n[emo:EMOZIONE] e poi il tuo intervento parlato (EMOZIONE tra: ${SYM_EMOS.join(', ')}; puoi cambiarla a metà con un altro tag).\n` +
    `Poi, su una riga a parte, la tua scheda per l'osservatore, che il pubblico non sente:\n` +
    `META {"posizione": numero da -2 a 2 (quanto il tuo intervento sostiene la tesi), "convinzione": numero da -2 a 2 (cosa pensi davvero, in privato: può essere diverso), ` +
    `"daccordo_con": ["Nome"], "in_disaccordo_con": ["Nome"], "idea": "l'idea nuova che porti, in max 6 parole, o vuoto", "ripresa_da": "Nome di chi ha avuto l'idea che riprendi o sviluppi, o vuoto", ` +
    `"cambio_idea": true o false, "pensiero": "quello che pensi davvero e non dici, max 20 parole", "prossimo": "Nome di chi chiami in causa, o vuoto"}`;
}
function symTranscript(maxItems = 14) {
  const items = sym.log.filter(l => l.kind !== 'mod');
  const head = items.length > maxItems ? `(… ${items.length - maxItems} interventi prima, vedi la sintesi)\n` : '';
  return head + items.slice(-maxItems).map(l => l.kind === 'human' ? `[UN UMANO DEL PUBBLICO]: ${l.text}` : `${symById(l.id)?.name} (${symById(l.id)?.role}): ${l.text}`).join('\n\n');
}
function symAsk(spec) {
  const max = sym.setup.max >= 999 ? 'senza limite' : `circa ${sym.setup.max}`;
  let s = `TEMA: ${sym.title}${sym.question ? ' — ' + sym.question : ''}\nTESI IN ESAME: «${sym.thesis}» (-2 = del tutto contrario, 0 = incerto, +2 = del tutto d'accordo)\n`;
  if (sym.summary) s += `\nSINTESI DELLA DISCUSSIONE FINORA (dall'osservatore): ${sym.summary}\n`;
  const tr = symTranscript();
  s += tr ? `\nGLI ULTIMI INTERVENTI:\n${tr}\n` : '\nNessuno ha ancora parlato: apri tu.\n';
  s += `\nORA TOCCA A TE (intervento ${sym.turn + 1}, ${max} in tutto). ${symPhaseText(spec)}`;
  if (spec.human) s += `\nUN UMANO DEL PUBBLICO È APPENA INTERVENUTO: «${spec.human}». Rispondigli o tienine conto, poi torna al confronto con gli altri.`;
  if (spec.callerId >= 0 && symById(spec.callerId)) s += `\n${symById(spec.callerId).first} ti ha chiamato in causa: rispondigli.`;
  return s;
}
// la risposta del modello: testo parlato diviso in pezzi con emozione, più la scheda META
function symParse(raw) {
  let text = String(raw || ''), meta = null;
  const m = text.match(/(?:^|\n)\s*\**META\**\s*:?\s*(\{[\s\S]*\})\s*$/i) || text.match(/(?:^|\n)\s*(\{[\s\S]*"posizione"[\s\S]*\})\s*$/i);
  if (m) { meta = symJson(m[1]); text = text.slice(0, m.index); }
  text = text.replace(/\n\s*META[\s\S]*$/i, '').replace(/[*_#`>]/g, '').trim();
  const parts = []; let emo = 'sereno';
  const re = /\[emo:\s*([a-zàèéìòù]+)(?::[^\]]*)?\]/gi; let last = 0, mm;
  const pushText = (t) => { t = t.replace(/\[[^\]]{1,30}\]/g, ' ').replace(/\s+/g, ' ').trim(); if (t) parts.push({ emo, text: t }); };
  while ((mm = re.exec(text))) { pushText(text.slice(last, mm.index)); emo = SYM_EMOS.includes(mm[1].toLowerCase()) ? mm[1].toLowerCase() : emo; last = re.lastIndex; }
  pushText(text.slice(last));
  return { parts, text: parts.map(p => p.text).join(' '), meta: meta || {} };
}
// prepara e fa partire la generazione di un intervento (la promessa si risolve con il testo diviso)
function symGen(spec) {
  const e = symById(spec.id), base = sym.log.length;
  const p = (async () => {
    let lastErr = null;
    for (let k = 0; k < 2; k++) {
      try {
        const raw = await symLLM([{ role: 'user', content: symAsk(spec) }], symPrompt(e), SYM_LEN[sym.setup.len]?.[1] || 520);
        const r = symParse(raw);
        if (r.text) return r;
        lastErr = new Error('risposta vuota');
      } catch (err) { if (err?.name === 'AbortError') throw err; lastErr = err; }
    }
    throw lastErr || new Error('il modello non risponde');
  })();
  p.catch(() => {});
  return { spec, base, p };
}

/* ---------- chi parla dopo ---------- */
function symPickNext(prev, meta) {
  if (sym.queue.length) return sym.queue.shift();
  if (sym.forceNext >= 0 && sym.forceNext !== prev?.id) { const id = sym.forceNext; sym.forceNext = -1; return { id, phase: 'dibattito', human: sym.humanNote }; }
  const called = symFind(meta?.prossimo), contra = symList(meta?.in_disaccordo_con).map(x => x.id), pro = symList(meta?.daccordo_con).map(x => x.id);
  const ids = sym.experts.map(e => e.id).filter(id => id !== prev?.id);
  const w = ids.map(id => {
    const e = symById(id), wait = sym.turn - e.lastTurn;
    let x = (1 + Math.min(8, wait) * .55) * e.talk;
    if (called?.id === id) x += 5;
    if (contra.includes(id)) x += 2.5;
    if (pro.includes(id)) x += .6;
    if (e.spoke === 0) x += 3;
    return Math.max(.1, x);
  });
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ids.length; i++) { r -= w[i]; if (r <= 0) return { id: ids[i], phase: 'dibattito', callerId: called?.id === ids[i] ? prev.id : -1 }; }
  return { id: ids[ids.length - 1], phase: 'dibattito' };
}
// quando si chiude: un ultimo giro, chi ha parlato da più tempo comincia
function symBeginClosing() {
  if (sym.closing || !sym.on) return;
  sym.closing = true;
  sym.queue = [...sym.experts].sort((a, b) => a.lastTurn - b.lastTurn).map(e => ({ id: e.id, phase: 'chiusura' }));
  dbg('simposio', 'giro finale');
  symButtons();
}

/* ---------- il ciclo della riunione ---------- */
async function symRun(g) {
  const alive = () => g === sym.gen && sym.on;
  let cur = symGen(sym.queue.shift());
  while (alive()) {
    const e = symById(cur.spec.id);
    symStatus(`💭 ${e.first} sta pensando…`); symThinking(e.id, true);
    let r;
    try { r = await cur.p; }
    catch (err) {
      if (!alive()) return;
      symThinking(e.id, false);
      sym.err = netMsg(err); warn('simposio', 'il modello non risponde', sym.err);
      sym.paused = true; symButtons(); symStatus(`⚠️ Il modello non risponde (${sym.err}). Tocca «Riprendi» per riprovare.`);
      await symUntilResumed(); if (!alive()) return;
      cur = symGen(cur.spec); continue;
    }
    if (!alive()) return;
    symThinking(e.id, false);
    // l'intervento entra nel verbale e nei numeri dell'osservatorio
    sym.turn++;
    const entry = { kind: 'exp', id: e.id, text: r.text, turn: sym.turn, phase: cur.spec.phase, meta: r.meta };
    sym.log.push(entry);
    symAbsorb(e, entry);
    if (cur.spec.human) sym.humanNote = '';
    symRenderLog(); symRenderTable(); if (sym.tab === 'obs') symRenderObs();
    lastActivity = Date.now();
    // si chiude: al limite di interventi (meno il giro finale) o quando il giro finale è finito
    const max = sym.setup.max >= 999 ? Infinity : sym.setup.max;
    if (!sym.closing && sym.turn >= max - sym.experts.length && !sym.queue.some(q => q.phase === 'apertura')) symBeginClosing();
    const done = sym.closing && !sym.queue.length;
    // mentre parla, il prossimo pensa già
    let next = null;
    if (!done) next = symGen(symPickNext(cur.spec, r.meta));
    if (sym.turn - sym.obsAt >= 6 && !sym.closing) symObserve(g);
    await symSpeak(e, r.parts, g);
    if (!alive()) return;
    if (sym.paused) { symStatus('⏸ In pausa'); await symUntilResumed(); if (!alive()) return; }
    if (done) { symFinish('fine'); return; }
    // un umano è intervenuto (o si è passati al giro finale) mentre parlava: il prossimo intervento va ripensato
    if (next.base !== sym.log.length || (sym.closing && next.spec.phase !== 'chiusura')) {
      next.p.catch(() => {});
      // il giro d'apertura non si salta: chi doveva aprire apre lo stesso, tenendo conto dell'umano
      const spec = sym.closing && next.spec.phase !== 'chiusura' ? (sym.queue.shift() || null)
        : next.spec.phase === 'dibattito' && sym.forceNext >= 0 ? symPickNext(cur.spec, null) : { ...next.spec, human: sym.humanNote || next.spec.human };
      if (!spec) { symFinish('fine'); return; }
      next = symGen(spec);
    }
    cur = next;
    await symSleep(250 + Math.random() * 450);   // il respiro tra un intervento e l'altro
  }
}
function symUntilResumed() {
  if (!sym.paused) return Promise.resolve();
  return new Promise(res => { sym.waitResume = res; });
}
function symResume() { sym.paused = false; symButtons(); const r = sym.waitResume; sym.waitResume = null; r?.(); }
async function symSpeak(e, parts, g) {
  sym.speakingId = e.id; symRenderTable();
  symStatus(`🗣️ Parla ${e.name} · ${e.role} · intervento ${sym.turn}${sym.setup.max < 999 ? '/' + sym.setup.max : ''}`);
  // le frasi una alla volta: Chrome taglia le frasi molto lunghe e così la pausa arriva a fine frase
  const sentences = [];
  parts.forEach(p => (p.text.match(/[^.!?…]+[.!?…]+["»”]?|[^.!?…]+$/g) || [p.text]).forEach(s => { s = s.trim(); if (s) sentences.push({ emo: p.emo, text: s }); }));
  for (const s of sentences) {
    if (g !== sym.gen || !sym.on) break;
    e.emo = s.emo; symFace(e.id);
    symCaption(e, s.text);
    symMouth(e.id, true);
    await symSayOne(e, s.text);
    symMouth(e.id, false);
    if (sym.paused) break;
  }
  sym.speakingId = -1; symRenderTable();
}

/* ---------- i numeri dell'osservatorio ---------- */
function symAbsorb(e, entry) {
  const m = entry.meta || {}, t = entry.turn;
  e.spoke++; e.lastTurn = t;
  const pub = symNum(m.posizione), priv = symNum(m.convinzione);
  const prevPub = e.pub.length ? e.pub[e.pub.length - 1].v : null;
  if (pub != null) e.pub.push({ t, v: pub });
  if (priv != null) e.priv.push({ t, v: priv });
  if (m.pensiero) { e.thought = String(m.pensiero).slice(0, 160); entry.thought = e.thought; }
  const pro = symList(m.daccordo_con).filter(x => x.id !== e.id), contra = symList(m.in_disaccordo_con).filter(x => x.id !== e.id);
  pro.forEach(x => { symRel(e.id, x.id, 1); x.cited++; });
  contra.forEach(x => { symRel(e.id, x.id, -1); x.cited += .5; });
  const called = symFind(m.prossimo); if (called && called.id !== e.id) called.cited += .5;
  const idea = String(m.idea || '').trim();
  if (idea && idea.length > 2) { e.ideas++; sym.events.push({ t, kind: 'idea', id: e.id, text: idea.slice(0, 80) }); entry.idea = idea.slice(0, 80); }
  const from = symFind(m.ripresa_da);
  if (from && from.id !== e.id) { from.adopted++; from.cited++; sym.events.push({ t, kind: 'ripresa', id: e.id, from: from.id, text: idea.slice(0, 80) }); }
  // cambio d'idea: dichiarato, o salto di almeno 2 punti nella posizione pubblica
  const jump = pub != null && prevPub != null && Math.abs(pub - prevPub) >= 2;
  if ((m.cambio_idea === true || m.cambio_idea === 'true' || jump) && prevPub != null && pub != null && pub !== prevPub) {
    const prevSpeaker = [...sym.log].reverse().find(l => l.kind === 'exp' && l.id !== e.id && l.turn < t);
    sym.events.push({ t, kind: 'cambio', id: e.id, from: prevSpeaker?.id ?? -1, a: prevPub, b: pub });
    if (prevSpeaker) { const x = symById(prevSpeaker.id); if (x) x.cited++; }
  }
  sym.hist.push({ t, ...symMetrics() });
}
function symRel(a, b, v) { const k = a < b ? `${a}-${b}` : `${b}-${a}`; sym.rel[k] = (sym.rel[k] || 0) + v; }
const symCurPub = (e) => e.pub.length ? e.pub[e.pub.length - 1].v : null;
const symCurPriv = (e) => e.priv.length ? e.priv[e.priv.length - 1].v : null;
function symMetrics() {
  const xs = sym.experts.map(symCurPub).filter(v => v != null);
  if (xs.length < 2) return { consenso: null, polar: null, conform: null };
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
  let pairs = 0, opp = 0;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) { pairs++; if (xs[i] * xs[j] < 0 && Math.abs(xs[i] - xs[j]) >= 2) opp++; }
  const gaps = sym.experts.map(e => { const a = symCurPub(e), b = symCurPriv(e); return a != null && b != null ? Math.abs(a - b) : null; }).filter(v => v != null);
  return {
    consenso: clamp(1 - sd / 2, 0, 1),
    polar: pairs ? opp / pairs : 0,
    conform: gaps.length ? clamp(gaps.reduce((a, b) => a + b, 0) / gaps.length / 2, 0, 1) : 0,
    media: mean
  };
}
// alleanze: gruppi di esperti legati da accordi ripetuti (somma ≥ 2)
function symCoalitions() {
  const par = new Map(sym.experts.map(e => [e.id, e.id]));
  const find = (x) => par.get(x) === x ? x : (par.set(x, find(par.get(x))), par.get(x));
  Object.entries(sym.rel).forEach(([k, v]) => { if (v >= 2) { const [a, b] = k.split('-').map(Number); par.set(find(a), find(b)); } });
  const groups = {};
  sym.experts.forEach(e => { const r = find(e.id); (groups[r] = groups[r] || []).push(e); });
  return Object.values(groups).filter(g => g.length > 1);
}
const symInfluence = (e) => e.cited + e.adopted * 1.5;

/* ---------- l'osservatore: legge la discussione e segnala i comportamenti emergenti ---------- */
function symStatsText() {
  const m = sym.hist[sym.hist.length - 1] || {};
  const pos = sym.experts.map(e => `${e.name}: detta ${symCurPub(e) ?? '?'}, privata ${symCurPriv(e) ?? '?'}, iniziale ${e.pub[0]?.v ?? '?'}${e.thought ? `, pensiero privato: «${e.thought}»` : ''}`).join('\n');
  const rel = Object.entries(sym.rel).filter(([, v]) => v).map(([k, v]) => { const [a, b] = k.split('-').map(Number); return `${symById(a).first}–${symById(b).first}: ${v > 0 ? '+' : ''}${v}`; }).join(', ');
  const ev = sym.events.slice(-12).map(x => x.kind === 'cambio' ? `t${x.t} ${symById(x.id).first} cambia idea (${x.a}→${x.b})` : x.kind === 'ripresa' ? `t${x.t} ${symById(x.id).first} riprende un'idea di ${symById(x.from).first}` : `t${x.t} ${symById(x.id).first} lancia l'idea «${x.text}»`).join('; ');
  return `POSIZIONI SULLA TESI (da -2 a +2):\n${pos}\nCONSENSO ${Math.round((m.consenso ?? 0) * 100)}%, POLARIZZAZIONE ${Math.round((m.polar ?? 0) * 100)}%, CONFORMISMO (divario detto/pensato) ${Math.round((m.conform ?? 0) * 100)}%\n` +
    `RELAZIONI (accordi meno disaccordi): ${rel || 'nessuna'}\nEVENTI: ${ev || 'nessuno'}`;
}
async function symObserve(g, final = false) {
  if (sym.obsBusy && !final) return;
  sym.obsBusy = true; sym.obsAt = sym.turn;
  const people = sym.experts.map(e => `${e.name} (${e.role}, temperamento ${e.temper})`).join('; ');
  const seen = sym.phen.map(p => p.titolo).join(' | ');
  const sys = 'Sei un osservatore esperto di dinamiche di gruppo, psicologia sociale e sistemi complessi. Studi un simposio tra agenti artificiali con ruoli diversi e cerchi i COMPORTAMENTI EMERGENTI: quelli che nessuno ha programmato e che nascono dall\'interazione. Scrivi in italiano, preciso e concreto, citando chi e quando.';
  const base = `PARTECIPANTI: ${people}\nTESI: «${sym.thesis}»\nOBIETTIVO: ${SYM_GOALS[sym.setup.goal]?.[1]}\n\n${symStatsText()}\n\nTRASCRIZIONE:\n${symTranscript(final ? 40 : 24)}`;
  try {
    if (!final) {
      const ask = base + `\n\n${sym.summary ? `LA TUA SINTESI PRECEDENTE: ${sym.summary}\n` : ''}FENOMENI GIÀ SEGNALATI (non ripeterli): ${seen || 'nessuno'}\n\n` +
        'Rispondi SOLO con un JSON: {"sintesi": "dove è arrivata la discussione, 2-3 frasi", "clima": "una o due parole", ' +
        `"fenomeni": [{"tipo": uno tra ${Object.keys(SYM_PHEN).join(', ')}, "titolo": "max 7 parole", "descrizione": "cosa succede e perché è interessante, 1-2 frasi", "chi": ["Nome"], "prova": "breve citazione o dato"}]}\n` +
        'Segnala al massimo 2 fenomeni NUOVI e solo se ci sono davvero (alleanze, leader spontanei, chi dice una cosa e ne pensa un\'altra, idee che passano da uno all\'altro, polarizzazione, convergenze inattese, ruoli che nascono da soli come il mediatore o il bersaglio, idee nate dall\'incrocio di discipline, cambi d\'idea, escalation, deriva del tema). Se non c\'è niente di nuovo: "fenomeni": [].';
      const j = symJson(await symLLM([{ role: 'user', content: ask }], sys, 900));
      if (g !== sym.gen) return;
      if (j?.sintesi) sym.summary = String(j.sintesi).slice(0, 600);
      if (j?.clima) sym.clima = String(j.clima).slice(0, 40);
      (Array.isArray(j?.fenomeni) ? j.fenomeni : []).slice(0, 2).forEach(p => {
        if (!p?.titolo || sym.phen.some(x => symNorm(x.titolo) === symNorm(p.titolo))) return;
        sym.phen.push({ tipo: SYM_PHEN[p.tipo] ? p.tipo : 'idea_emergente', titolo: String(p.titolo).slice(0, 80), descrizione: String(p.descrizione || '').slice(0, 400),
          chi: symList(p.chi).map(x => x.id), prova: String(p.prova || '').slice(0, 220), t: sym.turn });
        toast(`🔭 Osservatorio: ${p.titolo}`);
      });
      dbg('simposio', 'osservatore', { sintesi: sym.summary, fenomeni: sym.phen.length });
    } else {
      symStatus('🔭 L\'osservatore scrive il rapporto…');
      const ask = base + `\n\nFENOMENI SEGNALATI DURANTE LA DISCUSSIONE: ${sym.phen.map(p => `${p.titolo}: ${p.descrizione}`).join(' | ') || 'nessuno'}\n\n` +
        'Scrivi il RAPPORTO FINALE del simposio in Markdown (massimo 450 parole), con queste sezioni: ## Esito (si è arrivati a qualcosa?), ## Chi si è mosso (posizioni iniziali e finali, cambi d\'idea e per merito di chi), ' +
        '## Comportamenti emergenti (alleanze, leader, conformismo, contagio delle idee, ruoli spontanei: solo ciò che è successo davvero, con le prove), ## Idee nate dal confronto (quelle che nessuno aveva all\'inizio), ## Cosa ci insegna. Niente premesse.';
      sym.report = String(await symLLM([{ role: 'user', content: ask }], sys, 1800) || '').trim();
    }
  } catch (err) { if (err?.name !== 'AbortError') warn('simposio', 'l\'osservatore non risponde', netMsg(err)); }
  finally { sym.obsBusy = false; if (sym.tab === 'obs') symRenderObs(); }
}

/* ---------- fine ---------- */
function symStop(why = 'utente') {
  if (!sym.on) return;
  sym.gen++; sym.on = false; sym.paused = false; sym.closing = false;
  symAbortAll(); symHush();
  const r = sym.waitResume; sym.waitResume = null; r?.();
  sym.speakingId = -1;
  try { sym.wake?.release(); } catch {} sym.wake = null;
  dbg('simposio', 'fermato', { motivo: why, interventi: sym.turn });
  symStatus(`⏹ Simposio fermato dopo ${sym.turn} interventi.`);
  symRenderTable(); symButtons();
}
async function symFinish() {   // fine naturale: dopo il giro finale
  const g = sym.gen;
  sym.on = false; sym.ending = true; symButtons(); symRenderTable();
  try { sym.wake?.release(); } catch {} sym.wake = null;
  dbg('simposio', 'concluso', { interventi: sym.turn });
  if (sym.turn >= 3) {
    symTab('obs');
    await symObserve(g, true);
  }
  sym.ending = false;
  symStatus(`✅ Simposio concluso: ${sym.turn} interventi. Rapporto nell'Osservatorio.`);
  symButtons(); if (sym.tab === 'obs') symRenderObs();
}

/* ---------- intervento del pubblico (scritto) ---------- */
function symHuman(text) {
  text = text.trim(); if (!text) return;
  if (/^(?:basta|stop|fermi|fine)\b/i.test(text)) { symStop('utente'); return; }
  if (!sym.on) { toast('Il simposio non è in corso: avviane uno nuovo.'); return; }
  sym.log.push({ kind: 'human', text: text.slice(0, 400), turn: sym.turn });
  sym.humanNote = text.slice(0, 400);
  const who = sym.experts.find(e => symNorm(text).split(' ').includes(symNorm(e.first)));
  sym.forceNext = who ? who.id : (sym.experts.slice().sort((a, b) => a.lastTurn - b.lastTurn)[0]?.id ?? -1);
  symRenderLog();
  toast(who ? `Domanda per ${who.first}: risponderà dopo questo intervento.` : 'Intervento ricevuto: ne terranno conto dopo questo intervento.');
}

/* ---------- disegno: il tavolo ---------- */
function symFaceSvg(e) {
  return `<svg viewBox="0 0 60 60" aria-hidden="true"><line x1="30" y1="4" x2="30" y2="11" stroke="${e.color}" stroke-width="2"/><circle cx="30" cy="4" r="2.6" fill="${e.color}"/>` +
    `<rect x="6" y="11" width="48" height="42" rx="15" fill="#120c2e" stroke="${e.color}" stroke-width="2.5"${e.dash ? ' stroke-dasharray="5 3"' : ''}/>` +
    `<g class="brows" stroke="${e.color}" stroke-width="2.2" stroke-linecap="round"><line class="brow l" x1="16" y1="22" x2="25" y2="22"/><line class="brow r" x1="35" y1="22" x2="44" y2="22"/></g>` +
    `<g fill="${e.color}"><ellipse class="eye" cx="21" cy="31" rx="4" ry="5.5"/><ellipse class="eye" cx="39" cy="31" rx="4" ry="5.5"/></g>` +
    `<ellipse class="mouth" cx="30" cy="43" rx="7" ry="4" fill="${e.color}"/></svg>`;
}
function symRenderTable() {
  const t = symEl('symTable'); if (!t) return;
  const n = sym.experts.length;
  if (!n) { t.innerHTML = ''; return; }
  const pos = sym.experts.map((e, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return { x: 50 + 40 * Math.cos(a), y: 50 + 38 * Math.sin(a) }; });
  if (t.dataset.n !== String(n) || t.dataset.gen !== String(sym.experts[0]?.name)) {
    t.dataset.n = String(n); t.dataset.gen = String(sym.experts[0]?.name);
    t.innerHTML = `<svg class="sym-net" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg><div class="sym-center" id="symCenter"><small></small><p></p></div>` +
      sym.experts.map((e, i) => `<div class="sym-seat" id="symSeat${e.id}" style="left:${pos[i].x}%;top:${pos[i].y}%;--c:${e.color}" title="${symEsc(`${e.name}, ${e.role} (${e.temper})`)}">` +
        `<div class="sym-face emo-sereno">${symFaceSvg(e)}</div><b>${symEsc(e.first)}</b><small>${e.emoji} ${symEsc(e.role)}</small></div>`).join('');
  }
  // le relazioni: linee blu per le alleanze, rosse per i conflitti; lo spessore è la forza
  const net = t.querySelector('.sym-net');
  net.innerHTML = Object.entries(sym.rel).filter(([, v]) => v).map(([k, v]) => {
    const [a, b] = k.split('-').map(Number), ia = sym.experts.findIndex(e => e.id === a), ib = sym.experts.findIndex(e => e.id === b);
    if (ia < 0 || ib < 0) return '';
    return `<line x1="${pos[ia].x}" y1="${pos[ia].y}" x2="${pos[ib].x}" y2="${pos[ib].y}" stroke="${v > 0 ? '#338ced' : '#eb6263'}" stroke-width="${Math.min(6, 1 + Math.abs(v) * .9)}" stroke-opacity=".75" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  }).join('');
  sym.experts.forEach(e => {
    const s = symEl('symSeat' + e.id); if (!s) return;
    s.classList.toggle('speaking', e.id === sym.speakingId);
    s.classList.toggle('dim', sym.speakingId >= 0 && e.id !== sym.speakingId);
  });
  const c = symEl('symCenter');
  if (c && sym.speakingId < 0) { c.querySelector('small').textContent = sym.on ? '' : sym.turn ? 'fine' : ''; c.querySelector('p').textContent = ''; c.style.removeProperty('--c'); }
}
function symFace(id) {
  const e = symById(id), f = symEl('symSeat' + id)?.querySelector('.sym-face'); if (!e || !f) return;
  f.className = 'sym-face emo-' + e.emo + (f.classList.contains('talk') ? ' talk' : '');
}
function symMouth(id, on) { symEl('symSeat' + id)?.querySelector('.sym-face')?.classList.toggle('talk', on); }
function symThinking(id, on) { symEl('symSeat' + id)?.classList.toggle('thinking', on); }
function symCaption(e, text) {
  const c = symEl('symCenter'); if (!c) return;
  c.style.setProperty('--c', e.color);
  c.querySelector('small').textContent = `${e.name} · ${e.role}`;
  c.querySelector('p').textContent = text;
}

/* ---------- disegno: il verbale ---------- */
function symRenderLog() {
  const box = symEl('symLog'); if (!box) return;
  const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 40;
  box.innerHTML = sym.log.map(l => {
    if (l.kind === 'mod') return `<div class="sym-msg mod"><b>🎙️ Moderatore</b><p>${symEsc(l.text)}</p></div>`;
    if (l.kind === 'human') return `<div class="sym-msg human"><b>🙋 Dal pubblico</b><p>${symEsc(l.text)}</p></div>`;
    const e = symById(l.id), p = symNum(l.meta?.posizione), q = symNum(l.meta?.convinzione);
    const tags = [p != null ? `<span class="sym-tag" title="Posizione sulla tesi, da -2 a +2">tesi ${p > 0 ? '+' : ''}${p}</span>` : '',
      l.idea ? `<span class="sym-tag idea" title="Idea nuova">💡 ${symEsc(l.idea)}</span>` : '',
      l.phase === 'chiusura' ? '<span class="sym-tag">finale</span>' : ''].join('');
    const priv = sym.showPriv && (l.thought || (q != null && q !== p)) ? `<p class="sym-priv">🤫 ${q != null ? `in privato ${q > 0 ? '+' : ''}${q}` : ''}${l.thought ? ` · «${symEsc(l.thought)}»` : ''}</p>` : '';
    return `<div class="sym-msg" style="--c:${e.color}"><b>${e.emoji} ${symEsc(e.name)} <small>${symEsc(e.role)} · #${l.turn}</small></b><p>${symEsc(l.text)}</p><div class="sym-tags">${tags}</div>${priv}</div>`;
  }).join('');
  if (stick) box.scrollTop = box.scrollHeight;
  symButtons();
}

/* ---------- disegno: l'osservatorio ---------- */
const symPct = (v) => v == null ? '–' : Math.round(v * 100) + '%';
function symTrend(key) {
  const h = sym.hist.filter(x => x[key] != null); if (h.length < 2) return '';
  const d = h[h.length - 1][key] - h[Math.max(0, h.length - 5)][key];
  return Math.abs(d) < .03 ? '<i title="stabile negli ultimi interventi">→</i>' : d > 0 ? '<i title="in salita negli ultimi interventi">↑</i>' : '<i title="in discesa negli ultimi interventi">↓</i>';
}
function symRenderObs() {
  const box = symEl('symObs'); if (!box || box.hidden) return;
  const m = sym.hist[sym.hist.length - 1] || {};
  const ideas = sym.events.filter(x => x.kind === 'idea').length;
  const tiles = [['Consenso', symPct(m.consenso), symTrend('consenso'), 'Quanto sono vicine le posizioni dette sulla tesi'],
    ['Polarizzazione', symPct(m.polar), symTrend('polar'), 'Coppie di esperti su fronti opposti e lontani'],
    ['Conformismo', symPct(m.conform), symTrend('conform'), 'Distanza media tra ciò che dicono e ciò che pensano in privato'],
    ['Idee nuove', String(ideas), '', 'Idee nuove dichiarate dagli esperti']];
  const coal = symCoalitions();
  const top = [...sym.experts].sort((a, b) => symInfluence(b) - symInfluence(a));
  const maxInf = Math.max(1, ...top.map(symInfluence));
  const evs = sym.events.filter(x => x.kind !== 'idea').slice(-10).reverse();
  box.innerHTML =
    (sym.summary ? `<section class="sym-card"><h4>📝 A che punto sono${sym.clima ? ` <small>· clima: ${symEsc(sym.clima)}</small>` : ''}</h4><p>${symEsc(sym.summary)}</p></section>` : '') +
    `<div class="sym-tiles">${tiles.map(t => `<div class="sym-tile" title="${symEsc(t[3])}"><small>${t[0]}</small><b>${t[1]} ${t[2]}</b></div>`).join('')}</div>` +
    `<section class="sym-card"><h4>Clima nel tempo</h4>${symLineChart()}</section>` +
    `<section class="sym-card"><h4>Posizioni sulla tesi <small>○ inizio · ● ora${sym.showPriv ? ' · ◆ in privato' : ''}</small></h4>${symDotPlot()}</section>` +
    `<section class="sym-card"><h4>Influenza <small>accordi ricevuti, idee riprese, chiamate in causa</small></h4>${top.map(e => `<div class="sym-bar"><span>${symEsc(e.first)}</span><i style="width:${Math.max(2, symInfluence(e) / maxInf * 100)}%"></i><b>${Math.round(symInfluence(e) * 10) / 10}</b></div>`).join('')}</section>` +
    `<section class="sym-card"><h4>🧩 Alleanze <small>linee blu e rosse sul tavolo</small></h4>${coal.length ? coal.map(g => `<p>🤝 ${g.map(e => symEsc(e.first)).join(' · ')}</p>`).join('') : '<p class="sym-muted">Nessuna alleanza stabile, per ora.</p>'}` +
    `<p class="sym-legend"><span class="ln blue"></span> alleanza <span class="ln red"></span> conflitto · più spessa = più forte</p></section>` +
    `<section class="sym-card"><h4>🔭 Comportamenti emergenti</h4>${sym.phen.length ? sym.phen.slice().reverse().map(p => {
      const [lab, ic] = SYM_PHEN[p.tipo] || SYM_PHEN.idea_emergente;
      return `<div class="sym-phen"><b>${ic} ${symEsc(p.titolo)}</b><small>${symEsc(lab)} · intervento ${p.t}${p.chi.length ? ' · ' + p.chi.map(id => symEsc(symById(id)?.first)).join(', ') : ''}</small><p>${symEsc(p.descrizione)}</p>${p.prova ? `<q>${symEsc(p.prova)}</q>` : ''}</div>`;
    }).join('') : `<p class="sym-muted">L'osservatore legge la discussione ogni 6 interventi${sym.obsBusy ? ' (sta leggendo ora…)' : ''}.</p>`}</section>` +
    `<section class="sym-card"><h4>🔄 Cambi d'idea e contagi</h4>${evs.length ? evs.map(x => x.kind === 'cambio'
      ? `<p>#${x.t} <b>${symEsc(symById(x.id).first)}</b> cambia posizione (${x.a > 0 ? '+' : ''}${x.a} → ${x.b > 0 ? '+' : ''}${x.b})${x.from >= 0 ? ` dopo ${symEsc(symById(x.from).first)}` : ''}</p>`
      : `<p>#${x.t} <b>${symEsc(symById(x.id).first)}</b> riprende un'idea di <b>${symEsc(symById(x.from).first)}</b>${x.text ? `: ${symEsc(x.text)}` : ''}</p>`).join('') : '<p class="sym-muted">Nessuno ha ancora cambiato idea.</p>'}</section>` +
    (sym.showPriv ? `<section class="sym-card"><h4>🤫 Retroscena <small>cosa pensano e non dicono</small></h4>${sym.experts.filter(e => e.thought).map(e => `<p><b>${symEsc(e.first)}</b>: «${symEsc(e.thought)}»</p>`).join('') || '<p class="sym-muted">Ancora niente.</p>'}</section>` : '') +
    (sym.report ? `<section class="sym-card report"><h4>📄 Rapporto finale dell'osservatore</h4>${symMd(sym.report)}</section>` : sym.ending ? '<section class="sym-card"><p class="sym-muted">L\'osservatore sta scrivendo il rapporto finale…</p></section>' : '');
  symChartHover();
}
// Markdown minimo per il rapporto (titoli, elenchi, grassetto)
function symMd(md) {
  const inl = (t) => symEsc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>');
  let html = '', ul = false;
  md.split('\n').forEach(line => {
    const l = line.trim();
    if (/^[-*•]\s+/.test(l)) { if (!ul) { html += '<ul>'; ul = true; } html += `<li>${inl(l.replace(/^[-*•]\s+/, ''))}</li>`; return; }
    if (ul) { html += '</ul>'; ul = false; }
    if (!l) return;
    const h = l.match(/^#{1,4}\s+(.*)/);
    html += h ? `<h5>${inl(h[1])}</h5>` : `<p>${inl(l)}</p>`;
  });
  if (ul) html += '</ul>';
  return html;
}
// consenso e polarizzazione lungo gli interventi (stessa scala 0-100%: un solo asse)
function symLineChart() {
  const h = sym.hist.filter(x => x.consenso != null);
  if (h.length < 2) return '<p class="sym-muted">Servono almeno due posizioni per disegnare il grafico.</p>';
  const W = 320, H = 130, L = 30, R = 8, T = 8, B = 20;
  const x = (t) => L + (t - h[0].t) / Math.max(1, h[h.length - 1].t - h[0].t) * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
  const line = (k) => h.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
  const grid = [0, .5, 1].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${v * 100}%</text>`).join('');
  return `<div class="sym-chart"><svg viewBox="0 0 ${W} ${H}" data-l="${L}" data-r="${R}" role="img" aria-label="Consenso e polarizzazione nel tempo">${grid}` +
    `<text x="${L}" y="${H - 4}">#${h[0].t}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">#${h[h.length - 1].t}</text>` +
    `<path d="${line('consenso')}" class="s1"/><path d="${line('polar')}" class="s2"/><line class="cross" y1="${T}" y2="${H - B}" x1="-10" x2="-10"/></svg>` +
    `<div class="sym-tip" hidden></div></div><p class="sym-legend"><span class="ln s1"></span> consenso <span class="ln s2"></span> polarizzazione</p>`;
}
function symChartHover() {
  const wrap = document.querySelector('#symObs .sym-chart'); if (!wrap) return;
  const svg = wrap.querySelector('svg'), tip = wrap.querySelector('.sym-tip'), cross = svg.querySelector('.cross');
  const h = sym.hist.filter(x => x.consenso != null);
  const move = (ev) => {
    const r = svg.getBoundingClientRect(), L = +svg.dataset.l, R = +svg.dataset.r, W = 320;
    const vx = (ev.clientX - r.left) / r.width * W, f = clamp((vx - L) / (W - L - R), 0, 1);
    const tt = h[0].t + f * (h[h.length - 1].t - h[0].t);
    const p = h.reduce((a, b) => Math.abs(b.t - tt) < Math.abs(a.t - tt) ? b : a);
    const px = L + (p.t - h[0].t) / Math.max(1, h[h.length - 1].t - h[0].t) * (W - L - R);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px);
    tip.hidden = false; tip.innerHTML = `<b>Intervento #${p.t}</b><br>Consenso ${symPct(p.consenso)}<br>Polarizzazione ${symPct(p.polar)}`;
    tip.style.left = clamp(px / W * r.width, 60, r.width - 60) + 'px';
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('x1', -10); cross.setAttribute('x2', -10); });
}
// una riga per esperto: da dove è partito (○) a dove è ora (●), e dove sta in privato (◆)
function symDotPlot() {
  const W = 320, L = 74, R = 12, row = 22, n = sym.experts.length, H = n * row + 26;
  const x = (v) => L + (v + 2) / 4 * (W - L - R);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Posizioni degli esperti sulla tesi">`;
  [-2, -1, 0, 1, 2].forEach(v => { s += `<line x1="${x(v)}" x2="${x(v)}" y1="4" y2="${H - 20}" class="g${v === 0 ? ' z' : ''}"/>`; });
  s += `<text x="${x(-2)}" y="${H - 6}" text-anchor="start">contrari</text><text x="${x(0)}" y="${H - 6}" text-anchor="middle">incerti</text><text x="${x(2)}" y="${H - 6}" text-anchor="end">d'accordo</text>`;
  sym.experts.forEach((e, i) => {
    const cy = 14 + i * row, a = e.pub[0]?.v, b = symCurPub(e), q = symCurPriv(e);
    s += `<text x="${L - 8}" y="${cy + 4}" text-anchor="end" class="nm">${symEsc(e.first)}</text>`;
    if (a == null) { s += `<text x="${x(0)}" y="${cy + 4}" text-anchor="middle" class="na">non ancora espresso</text>`; return; }
    const tip = `<title>${symEsc(e.name)}: inizio ${a}, ora ${b}${q != null ? `, in privato ${q}` : ''}</title>`;
    s += `<g>${tip}<line x1="${x(a)}" x2="${x(b)}" y1="${cy}" y2="${cy}" stroke="${e.color}" stroke-width="2"${e.dash ? ' stroke-dasharray="3 2"' : ''}/>` +
      `<circle cx="${x(a)}" cy="${cy}" r="4.5" fill="#0d0a22" stroke="${e.color}" stroke-width="2"/><circle cx="${x(b)}" cy="${cy}" r="5" fill="${e.color}" stroke="#0d0a22" stroke-width="2"/>` +
      (sym.showPriv && q != null ? `<rect x="${x(q) - 4}" y="${cy - 4}" width="8" height="8" transform="rotate(45 ${x(q)} ${cy})" fill="none" stroke="#efefef" stroke-width="1.5"/>` : '') + '</g>';
  });
  return s + '</svg>';
}

/* ---------- esportazione: verbale, numeri e rapporto in Markdown ---------- */
function symMarkdown() {
  const d = new Date(), m = sym.hist[sym.hist.length - 1] || {};
  const lines = [`# Simposio: ${sym.title || 'senza titolo'}`, '', `*${d.toLocaleDateString('it-IT')} · ${sym.turn} interventi · obiettivo: ${SYM_GOALS[sym.setup.goal]?.[0]}*`, '',
    `**Domanda:** ${sym.question || '–'}`, '', `**Tesi in esame:** «${sym.thesis}»`, '', '## Al tavolo', '',
    ...sym.experts.map(e => `- **${e.name}**, ${e.role} — temperamento ${e.temper}; posizione iniziale ${e.pub[0]?.v ?? '–'}, finale ${symCurPub(e) ?? '–'}, in privato ${symCurPriv(e) ?? '–'}`), '',
    '## Numeri finali', '', `- Consenso: ${symPct(m.consenso)}`, `- Polarizzazione: ${symPct(m.polar)}`, `- Conformismo (divario detto/pensato): ${symPct(m.conform)}`,
    `- Idee nuove: ${sym.events.filter(x => x.kind === 'idea').length}`, `- Alleanze: ${symCoalitions().map(g => g.map(e => e.first).join(' + ')).join('; ') || 'nessuna'}`, ''];
  if (sym.phen.length) lines.push('## Comportamenti emergenti osservati', '', ...sym.phen.map(p => `- **${p.titolo}** (${(SYM_PHEN[p.tipo] || SYM_PHEN.idea_emergente)[0]}, intervento ${p.t}): ${p.descrizione}${p.prova ? ` — «${p.prova}»` : ''}`), '');
  if (sym.report) lines.push('## Rapporto dell\'osservatore', '', sym.report.replace(/^##\s/gm, '### '), '');
  lines.push('## Verbale', '');
  sym.log.forEach(l => {
    if (l.kind === 'mod') lines.push(`**Moderatore:** ${l.text}`, '');
    else if (l.kind === 'human') lines.push(`**Dal pubblico:** ${l.text}`, '');
    else { const e = symById(l.id), p = symNum(l.meta?.posizione); lines.push(`**${e.name}** (${e.role}, #${l.turn}${p != null ? `, tesi ${p}` : ''}): ${l.text}`, ''); if (l.thought) lines.push(`> pensiero privato: ${l.thought}`, ''); }
  });
  return lines.join('\n');
}
async function symExport() {
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const slug = symNorm(sym.title).split(' ').slice(0, 5).join('-') || 'simposio';
  const name = `simposio-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${slug}.md`;
  const blob = new Blob([symMarkdown()], { type: 'text/markdown' });
  try { const r = await saveFile(name, blob, true); rememberSaved(r, blob); toast(`📄 Salvato ${r.where}: ${r.name}`); }
  catch (err) { fsDownload(name, blob); toast('📄 Verbale scaricato: ' + name); }
}

/* ---------- pulsanti ---------- */
function symInit() {
  if (!symEl('sym')) return;
  symSetupEvents();
  symEl('symClose').addEventListener('click', symClose);
  symEl('symPause').addEventListener('click', () => {
    if (!sym.on) return;
    if (sym.paused) symResume(); else { sym.paused = true; symButtons(); symStatus('⏸ In pausa alla fine della frase…'); }
  });
  symEl('symEnd').addEventListener('click', () => { if (sym.on) { symBeginClosing(); toast('Ultimo giro: ognuno fa la sua dichiarazione finale.'); if (sym.paused) symResume(); } });
  symEl('symStop').addEventListener('click', () => symStop('utente'));
  symEl('symNew').addEventListener('click', () => { sym.experts = []; sym.log = []; symEl('symTable').dataset.n = ''; symView('setup'); symRenderSetup(); });
  symEl('symExport').addEventListener('click', symExport);
  symEl('symPriv').addEventListener('change', (e) => { sym.showPriv = e.target.checked; symRenderLog(); symRenderObs(); });
  document.querySelectorAll('#sym .sym-tabs button').forEach(b => b.addEventListener('click', () => symTab(b.dataset.tab)));
  symEl('symSay').addEventListener('submit', (e) => { e.preventDefault(); const i = symEl('symSayIn'); symHuman(i.value); i.value = ''; });
  $('btnSymposium')?.addEventListener('click', symOpen);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && sym.open && !sym.on) symClose(); });
}
symInit();
