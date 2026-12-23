/* Kairos — Laboratorio del simposio («🛠️ Creare insieme»): gli stessi esperti, ma al lavoro su un compito.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- il laboratorio ----------
   Nel simposio normale gli esperti discutono; qui CREANO: tu dai un compito («inventate una lingua che gli umani non
   capiscano», «un gioco da tavolo mai visto», «che cos'è la coscienza?») e alla fine consegnano il risultato.
   Un solo modello, interrogato una volta, dà la risposta più probabile, cioè la più prevedibile. Qui il procedimento è
   fatto apposta per allontanarsene, e ogni passo dipende da quello che hanno fatto gli ALTRI:
   1) COMPITO: il coordinatore chiarisce che cosa va consegnato e con quali prove si giudica. Intanto la stessa IA, da sola,
      svolge il compito: è la «strada ovvia», che gli esperti non possono ripetere e con cui alla fine ci si confronta.
   2) SEMI: ognuno, in privato e senza vedere gli altri (così nessuno si allinea al primo che parla), porta un'idea del suo mestiere.
   3) INNESTI: ognuno riceve il seme di un altro e deve ricavarne una terza idea che non stava in nessuno dei due.
   4) VOTO anonimo: nessuno vota la propria; i conti li fa il codice, non il modello.
   5) PROGETTO e COSTRUZIONE: l'idea scelta si divide in parti; ognuno scrive la sua vedendo quello che c'è già.
   6) PROVA: chi non ha scritto usa davvero il risultato, cerca di romperlo e segna i punti banali; gli autori correggono.
   7) OPERA FINALE: un redattore (il modello più capace) ne fa una cosa sola, completa.
   8) CONFRONTO alla cieca con quella dell'IA da sola, senza sapere quale è quale. Se il gruppo perde lo si dice, e ci riprova una volta.
   Se il compito è una discussione, al posto di progetto e costruzione c'è una CONVERSAZIONE vera, turno dopo turno, in cui
   ognuno deve trasformare qualcosa detto da un altro; il risultato è ciò che è emerso, seguito dalla conversazione intera.
   Ogni passo salva quello che produce: dopo una pausa, uno stop o un errore si riprende da lì (symLabRun). */
const SYM_LAB_DEPTH = {   // impegno: giri di innesti, parti al massimo, chi prova, giri di correzione, turni a testa, limiti di lunghezza
  rapida: { lbl: 'Rapido', inn: 1, parti: 3, prove: 2, giri: 0, turni: 2, maxT: 10, tok: 1500, opera: 6000, riprova: false, effort: '' },
  normale: { lbl: 'Normale', inn: 1, parti: 5, prove: 3, giri: 1, turni: 3, maxT: 16, tok: 2400, opera: 10000, riprova: true, effort: 'medium' },
  profonda: { lbl: 'Profondo', inn: 2, parti: 7, prove: 3, giri: 2, turni: 4, maxT: 24, tok: 3200, opera: 14000, riprova: true, effort: 'medium' }
};
const SYM_LAB_STEPS = {   // [icona, nome, che cosa succede]
  compito: ['🧭', 'Compito', 'Il coordinatore chiarisce che cosa va consegnato; intanto un\'IA da sola fa la sua prova, per il confronto'],
  semi: ['🌱', 'Semi', 'Ognuno porta in privato un\'idea del suo mestiere, senza vedere quelle degli altri'],
  dialogo: ['💬', 'Conversazione', 'Parlano davvero: ognuno deve trasformare qualcosa detto da un altro'],
  innesti: ['🌿', 'Innesti', 'Ognuno incrocia la sua idea con quella di un altro per trovarne una che non stava in nessuna delle due'],
  voto: ['🗳️', 'Voto', 'Votano le idee senza sapere di chi sono; nessuno può votare la propria'],
  progetto: ['📐', 'Progetto', 'Il coordinatore divide l\'idea scelta in parti e le affida'],
  parti: ['🧱', 'Costruzione', 'Uno alla volta scrivono la propria parte sopra il lavoro degli altri'],
  prova: ['🧪', 'Prova', 'Lo usano davvero, provano a romperlo e gli autori correggono'],
  ritocco: ['🪄', 'Modifiche', 'Gli esperti propongono come fare le modifiche che hai chiesto'],
  finale: ['🎁', 'Opera finale', 'Il redattore ne fa una cosa sola, completa'],
  confronto: ['⚖️', 'Confronto', 'Un giudice confronta alla cieca il lavoro del gruppo con quello di un\'IA da sola']
};
const SYM_LAB_PLAN = {
  opera: ['compito', 'semi', 'innesti', 'voto', 'progetto', 'parti', 'prova', 'finale', 'confronto'],
  conversazione: ['compito', 'semi', 'dialogo', 'innesti', 'voto', 'prova', 'finale', 'confronto'],
  ritocco: ['ritocco', 'finale', 'confronto']
};
const SYM_LAB_FAST = new Set(['semi', 'dialogo', 'innesti', 'voto', 'progetto', 'parti', 'prova', 'ritocco']);   // con «Concludi» si saltano
// una spinta diversa per ognuno, così i semi non partono tutti dallo stesso punto
const SYM_LAB_SPARKS = [
  'parti dal presupposto più ovvio del compito e chiediti che cosa succede se è falso',
  'prendi un meccanismo VERO del tuo campo, di quelli che chi è fuori non conosce, e trapiantalo qui',
  'parti da un limite o da un difetto e fanne il motore di tutto',
  'pensa alla persona o alla situazione più estrema in cui questa cosa verrebbe usata, e progetta per quella',
  'cambia la scala o il tempo: che cosa diventa possibile se è mille volte più piccolo, più lento, più collettivo?',
  'cerca nel tuo campo un errore storico o un esperimento fallito che qui, invece, funzionerebbe',
  'togli l\'elemento che tutti considererebbero indispensabile e guarda che cosa deve nascere al suo posto',
  'pensa a come lo farebbe un organismo, un ecosistema o una società che non ragiona come noi',
  'trasforma chi lo usa da spettatore in ingranaggio: il risultato deve cambiare mentre lo si usa',
  'cerca due cose che nel tuo campo non stanno mai insieme e falle dipendere l\'una dall\'altra'
];
const SYM_LAB_MOVES = [   // le mosse della conversazione
  'collega due cose dette da due persone diverse che nessuno ha ancora messo insieme, e di\' che cosa ne viene fuori',
  'prendi l\'ultima idea e portala alle estreme conseguenze nel tuo campo: dove si rompe, e che cosa rivela quella rottura?',
  'rovescia un presupposto che al tavolo tutti stanno dando per scontato, con un motivo serio',
  'porta un caso vero e preciso del tuo campo che costringe a cambiare la questione',
  'di\' quale parte della tua idea di partenza non regge più dopo quello che hai sentito, e che cosa metti al suo posto',
  'fai la domanda che manca, quella che sposta il discorso, e azzarda una prima risposta',
  'difendi la posizione che ti convince di meno fra quelle dette, nella sua versione più forte, e trova che cosa ha di giusto'
];
const SYM_LAB_NAME = 'dai un nome a ciò che sta emergendo e che nessuno ha ancora nominato, e definiscilo in una frase precisa';
const SYM_LAB_TESTS = [   // tre modi di provare
  'USALO DAVVERO: mettiti nei panni di chi lo riceve e fai un uso concreto dall\'inizio alla fine (traduci una frase, gioca un turno, segui le istruzioni, applica l\'idea a un caso). Scrivi che cosa hai fatto e dove ti sei fermato.',
  'PROVA A ROMPERLO: cerca il caso in cui le regole si contraddicono, un esempio che non rispetta le regole, un numero che non torna, il controesempio che fa crollare l\'idea.',
  'CERCA L\'OVVIO E IL MANCANTE: confronta il lavoro con ciò che va consegnato e con i criteri. Che cosa manca? Quale punto avrebbe scritto chiunque? Come si sostituisce con qualcosa che viene davvero dal vostro incontro?'
];
const SYM_LAB_IDEAS = ['Inventate una lingua nuova che gli esseri umani non possano capire', 'Create un gioco da tavolo mai visto, con regole complete', 'Che cos\'è la coscienza? Discutetene e trovate un\'idea nuova', 'Progettate una festa che ancora non esiste'];

const symLabOn = () => sym.setup.mode === 'crea';
const symLabNew = () => ({ depth: SYM_LAB_DEPTH[sym.setup.depth] ? sym.setup.depth : 'normale', tipo: 'opera', piano: SYM_LAB_PLAN.opera, passo: 0, fase: 'compito',
  brief: null, base: '', semi: [], nonni: [], innesti: [], voti: [], vince: -1, progetto: null, parti: [], turni: [], prove: [], giro: 0, ritocchi: [], modifiche: [],
  testo: '', opera: '', finale: false, grezza: false, giudizio: null, riprovato: false, relazione: null, asks: [], n: 0, rush: false, muti: 0, vivi: new Set(), pdf: null, pdfName: '' });
const symLabD = () => SYM_LAB_DEPTH[sym.lab.depth];
const symLabCut = (t, n) => { t = String(t ?? '').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + ' […]' : t; };
const symLabShort = (t, n) => { t = String(t ?? '').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };   // per ciò che si vede
const symLabStr = (v, n = 600) => symLabCut(typeof v === 'string' ? v : Array.isArray(v) ? v.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join('; ') : v == null ? '' : typeof v === 'object' ? Object.values(v).join('; ') : String(v), n);
const symLabArr = (v) => Array.isArray(v) ? v.filter(x => x != null && x !== '') : v ? [v] : [];
const symLabVoto = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? clamp(x, 1, 10) : null; };
const symLabAvg = (a) => { a = a.filter(x => x != null); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0; };
const symLabNum = (v) => (Math.round(v * 10) / 10).toLocaleString('it-IT');

/* ---------- le chiamate al modello ----------
   Poche insieme (per non superare i limiti al minuto), con nuovi tentativi a intervalli crescenti; se un fornitore non si può
   usare si passa all'altro. Se anche così non risponde, il lavoro va in pausa e «Riprendi» riparte dal punto esatto. */
const symLabQ = { n: 0, wait: [], pause: null };
const symLabSlot = () => symLabQ.n < 4 ? (symLabQ.n++, Promise.resolve()) : new Promise(r => symLabQ.wait.push(r));
const symLabFree = () => { const w = symLabQ.wait.shift(); if (w) w(); else symLabQ.n--; };
const symLabHalt = () => Object.assign(new Error('fermato'), { name: 'AbortError' });
const symLabLive = (g) => { if (g !== sym.gen || !sym.on) throw symLabHalt(); };
async function symLabGate(g) {
  while (g === sym.gen && sym.on && sym.paused) {   // in tanti possono aspettare la stessa ripresa
    symLabQ.pause ||= symUntilResumed().finally(() => { symLabQ.pause = null; });
    await symLabQ.pause;
  }
  symLabLive(g);
}
// JSON con gli a capo veri dentro le stringhe (capita nei testi lunghi) o troncato: si recupera
function symLabJson(t) {
  const a = symJson(t); if (a) return a;
  let out = '', inS = false, esc = false;
  for (const ch of String(t)) {
    if (inS && !esc && (ch === '\n' || ch === '\t')) { out += ch === '\n' ? '\\n' : '\\t'; continue; }
    if (inS && ch === '\r') continue;
    if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inS = !inS;
    out += ch;
  }
  return symJson(out) || symJsonRepair(out);
}
/* o: e (esperto) | prov, sys, ask (o msgs), max, strong (il modello più capace), effort, meta, must (anche con «Concludi»),
   tries: quanti tentativi (meno per ciò di cui si può fare a meno), ok(j): risposta in JSON, la controlla e la riordina (null = non va bene) */
async function symLabAsk(g, o) {
  const L = sym.lab, tried = new Set();
  let strong = o.strong ? symRepModel({ hard: L.depth !== 'rapida', why: [] }).model : '', effort = o.strong ? o.effort : '', prov = o.prov, note = '', bad = 0, last = null;
  for (let k = 0; ;) {
    await symLabGate(g); await symLabSlot();
    const ctrl = new AbortController(); let dog = 0, hung = false;
    const P = prov || o.e?.prov || sym.mainProv;
    // il modello tace da quattro minuti: la richiesta si considera persa
    const alive = () => { symClear(dog); dog = symTimeout(() => { hung = true; ctrl.abort(); }, 240000); };
    try {
      await symLabGate(g);
      if (L.rush && !o.must) throw llmErr('si conclude', 'rush');
      sym.ctrl.add(ctrl); alive();
      const msgs = (o.msgs || [{ role: 'user', content: o.ask }]).slice();
      if (note) msgs[msgs.length - 1] = { role: 'user', content: msgs[msgs.length - 1].content + note };
      const raw = await callLLM(msgs, { system: o.sys, maxTokens: o.max, signal: ctrl.signal, prov: P || undefined, model: strong || symSymModel(P || S.preset) || undefined,
        effort: effort || undefined, meta: o.meta, onDelta: alive, onAlive: alive });
      const t = String(raw || '').replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim();
      if (!t) throw llmErr('risposta vuota', 'empty');
      if (!o.ok) return t;
      const j = symLabJson(t), r = j && o.ok(j);
      if (r) return r;
      throw llmErr('risposta non leggibile', 'json');
    } catch (err) {
      if (g !== sym.gen || !sym.on) throw symLabHalt();
      last = hung ? llmErr('il modello non ha risposto in tempo', 'timeout') : err;
    } finally { symClear(dog); sym.ctrl.delete(ctrl); symLabFree(); }
    const kind = errKind(last);
    if (kind === 'rush') throw last;
    if (kind === 'config') {
      if (strong || effort) { warn('laboratorio', `${strong || 'il modello'} non accetta la richiesta: uso il modello del simposio`, netMsg(last)); strong = effort = ''; continue; }
      tried.add(P);
      const other = symProvs().find(p => p !== P && !tried.has(p));
      if (!other) throw last;
      warn('laboratorio', `${symProvLbl(P)} non risponde: passo a ${symProvLbl(other)}`, netMsg(last));
      if (o.e && !prov) sym.experts.filter(x => x.prov === P).forEach(x => { x.provWas = x.prov; x.prov = other; }); else prov = other;
      continue;
    }
    if (kind === 'json' || kind === 'empty' || kind === 'safety' || kind === 'length') {
      if (++bad >= 3) throw last;
      note = kind === 'json' ? '\n\nATTENZIONE: la risposta precedente non era leggibile. Rispondi SOLO con l\'oggetto JSON nel formato chiesto, valido, senza testo prima o dopo.' : '\n\nATTENZIONE: la risposta precedente non è arrivata. Rispondi direttamente, nel formato chiesto.';
      continue;
    }
    if (k >= (o.tries || 7) - 1) throw last;
    const wait = [3, 6, 12, 25, 50, 60][k++];
    warn('laboratorio', 'il modello non risponde, riprovo', { errore: netMsg(last), tra: wait });
    symStatus(`⚠️ Il modello non risponde (${netMsg(last)}). Riprovo tra ${wait} s…`);
    await symSleep(wait * 1000); symLabStatus();
  }
}
// non si va avanti senza: in pausa finché non tocchi «Riprendi» (o «Concludi»)
async function symLabStuck(g, err) {
  symLabLive(g);
  sym.err = err ? netMsg(err) : 'nessuna risposta'; sym.paused = true;
  symButtons(); symStatus(`⚠️ Il modello non risponde (${sym.err}). Tocca «Riprendi» per riprovare da qui.`); symBgState('⚠️ Il modello non risponde: in pausa');
  warn('laboratorio', 'fermo in attesa', sym.err);
  await symLabGate(g); symLabStatus();
}
async function symLabMust(g, fn) {
  for (;;) { try { return await fn(); } catch (err) { symLabLive(g); if (sym.lab.rush && errKind(err) === 'rush') throw err; await symLabStuck(g, err); } }
}
// più esperti insieme: todo() = chi deve ancora fare la sua parte, enough() = si può andare avanti anche senza gli altri
async function symLabAll(g, todo, fn, enough) {
  for (;;) {
    const list = todo(); if (!list.length) return;
    const r = await Promise.allSettled(list.map(e => symLabWork(e, () => fn(e))));
    symLabLive(g);
    if (sym.lab.rush) return;
    const miss = todo();
    if (enough()) { if (miss.length) symLabMod(`${miss.map(e => e.first).join(', ')} non ${miss.length > 1 ? 'hanno' : 'ha'} risposto: si va avanti senza.`); return; }
    await symLabStuck(g, r.find(x => x.status === 'rejected')?.reason);
  }
}
async function symLabWork(e, fn) {
  const L = sym.lab;
  L.vivi.add(e.id); symThinking(e.id, true); symLabStatus();
  try { return await fn(); }
  finally { L.vivi.delete(e.id); symThinking(e.id, false); if (sym.lab === L && sym.on) symLabStatus(); }
}

/* ---------- che cosa sanno gli esperti ---------- */
const symLabTask = () => {
  const B = sym.lab.brief;
  return `IL COMPITO: «${B.compito}».\nDA CONSEGNARE: ${B.consegna}\n${B.nodo ? `IL NODO DIFFICILE: ${B.nodo}\n` : ''}` +
    `CRITERI (con questi sarà giudicato): ${B.criteri.map((c, i) => `${i + 1}) ${c}`).join('; ')}.\n` + symLabAsks();
};
const symLabAsks = () => sym.lab.asks.length ? `RICHIESTE ARRIVATE DAL PUBBLICO DURANTE IL LAVORO (vanno rispettate): ${sym.lab.asks.map(t => `«${t}»`).join('; ')}.\n` : '';
const SYM_LAB_CHARS = 'Scrivi in italiano (salvo ciò che il compito chiede in altre lingue) e con l\'alfabeto latino, anche accentato, e segni comuni: se servono segni inventati descrivili a parole e dai una trascrizione, perché il lettore deve poterli leggere e copiare.';
function symLabPersona(e) {
  const others = sym.experts.filter(x => x.id !== e.id).map(x => `${x.name} (${x.role})`).join('; ');
  return `Sei ${e.name}, ${e.role}. Lavori in un LABORATORIO con altri esperti: ${others}. Non è un dibattito: dovete CREARE insieme una cosa che nessuno di voi, e nessuna intelligenza artificiale da sola, avrebbe trovato.\n` +
    `LA TUA DISCIPLINA: pensa davvero da ${e.role}, con concetti, metodi, casi e fatti veri del tuo campo (mai inventati); la tua lente: ${e.lens}.\n` +
    `IL TUO TEMPERAMENTO: ${e.temperText}. Si deve sentire nelle scelte che fai, non nelle chiacchiere.\n\n` + symLabTask() + (sym.ctx ? '\n' + symCtxBlock() : '') +
    '\nCOME SI LAVORA QUI:\n- Concreto: regole, meccanismi, esempi, testi, numeri. Mai buone intenzioni, parole di moda o «si potrebbe».\n' +
    '- Se un\'idea verrebbe in mente a chiunque, scartala e cerca quella dopo.\n- Sul lavoro degli altri si costruisce trasformandolo, non lodandolo e non riassumendolo.\n' +
    `- Niente premesse, saluti o commenti sul metodo.\n- ${SYM_LAB_CHARS}`;
}
const symLabOvvio = (n = 2600) => sym.lab.base ? `CHE COSA HA GIÀ FATTO UN'IA DA SOLA CON LO STESSO COMPITO (è la strada ovvia: le sue idee sono bruciate, non riusarle e non farne una variante):\n<<<\n${symLabCut(sym.lab.base, n)}\n>>>\n\n` : '';
const symLabSeme = (s) => `«${s.titolo}»: ${s.idea}${s.come ? ` COME FUNZIONA: ${s.come}` : ''}${s.esempio ? ` ESEMPIO: ${s.esempio}` : ''}`;
const symLabJoin = (n = 42000) => symLabCut(sym.lab.parti.filter(p => p.testo).map((p) => `### PARTE ${p.i + 1}: ${p.titolo} (di ${symById(p.id)?.first})\n${p.testo}`).join('\n\n'), n);
const symLabTalk = () => sym.lab.turni.map(t => t.id == null ? `COORDINATORE: ${t.testo}` : `${symById(t.id).first.toUpperCase()} (${symById(t.id).role}): ${t.testo}`).join('\n\n');
const SYM_LAB_JSON = 'Rispondi SOLO con un oggetto JSON valido, senza altro testo.';

/* ---------- i passi ---------- */
const SYM_LAB_DO = {
  // 1) il coordinatore chiarisce il compito; intanto la stessa IA, da sola, ci prova
  async compito(g, L) {
    const alone = async () => {
      if (L.base) return;
      try {
        L.base = await symLabWrite(g, { must: true, tries: 4, strong: true, effort: symLabD().effort, max: Math.min(6000, symLabD().opera),
          sys: `Sei un assistente esperto e creativo. Svolgi il compito da solo, nel modo migliore che puoi, e consegna direttamente il risultato completo in Markdown, senza premesse. ${SYM_LAB_CHARS}`,
          ask: `${sym.ctx ? symCtxBlock() + '\n' : ''}COMPITO: ${L.brief?.compito || sym.topic}` });
      } catch (err) { symLabLive(g); warn('laboratorio', 'la prova dell\'IA da sola non è riuscita: niente confronto', netMsg(err)); }
    };
    const solo = sym.topic ? alone() : null; solo?.catch(() => {});
    if (!L.brief) L.brief = await symLabMust(g, () => symLabBrief(g));
    symLabTitle();
    L.tipo = L.brief.tipo; L.piano = SYM_LAB_PLAN[L.tipo]; symLabBar();
    symLabMod(`${L.brief.compito} Da consegnare: ${L.brief.consegna}${L.brief.nodo ? ` Il nodo: ${L.brief.nodo}` : ''}`);
    symStatus('🧭 Compito chiaro. Un\'IA da sola sta finendo la sua prova: servirà da confronto…');
    await (solo || alone()); symLabLive(g);
  },
  // 2) un'idea a testa, in privato
  async semi(g, L) {
    const sparks = symShuffle(SYM_LAB_SPARKS);
    await symLabAll(g, () => sym.experts.filter(e => !L.semi.some(s => s.id === e.id)), async (e) => {
      const conv = L.tipo === 'conversazione';
      const r = await symLabAsk(g, { e, sys: symLabPersona(e), max: 1100, ok: symLabIdea,
        ask: symLabOvvio() + `PRIMA FASE, DA SOLO: gli altri non vedono quello che scrivi e tu non vedi loro.\nPorta UN SOLO seme: ${conv ? 'l\'intuizione sul tema che solo chi fa il tuo mestiere può avere, abbastanza netta da poter essere sbagliata' : 'l\'idea più originale che solo chi fa il tuo mestiere può vedere, e che potrebbe diventare il cuore del lavoro'}.\n` +
          `UNA SPINTA PER TE: ${sparks[e.id % sparks.length]}. Se non ti serve, lasciala.\nPrima di rispondere scarta le prime due idee che ti vengono: sono quelle di tutti.\n` +
          `${SYM_LAB_JSON}\n{"titolo": "max 6 parole", "idea": "l'idea in 2-3 frasi", "come": "${conv ? 'perché potrebbe essere vera: il fatto o il meccanismo del tuo campo che la regge' : 'come funziona davvero: il meccanismo, con le sue regole'}, max 70 parole", "esempio": "un esempio concreto e svolto, max 50 parole"}` });
      L.semi.push({ id: e.id, ...r });
      symLabLog(e, 'semi', r.titolo, `${r.idea}${r.come ? `\n\n${r.come}` : ''}${r.esempio ? `\n\n*Esempio:* ${r.esempio}` : ''}`);
    }, () => L.semi.length >= 2);
  },
  // 3a) la conversazione (solo se il compito è una discussione)
  async dialogo(g, L) {
    const D = symLabD(), n = sym.experts.length, tot = Math.min(D.maxT, Math.max(n, n * D.turni)), said = () => L.turni.filter(t => t.id != null);
    L.tot = tot;
    let bag = [], moves = [];
    while (said().length < tot && !L.rush) {
      const prev = said().at(-1), k = said().length, late = k >= tot * .6;
      if (!bag.length) { const done = new Map(sym.experts.map(e => [e.id, said().filter(t => t.id === e.id).length])), min = Math.min(...done.values()); bag = symShuffle(sym.experts.filter(e => done.get(e.id) === min).map(e => e.id)); if (bag[0] === prev?.id && bag.length > 1) bag.push(bag.shift()); }
      if (!moves.length) moves = symShuffle(SYM_LAB_MOVES);
      // a metà strada il coordinatore dice dove sta andando il discorso e pone la domanda che manca
      if (L.depth !== 'rapida' && k >= Math.round(tot / 2) && !L.turni.some(t => t.id == null)) {
        try {
          const r = await symLabAsk(g, { sys: `Coordini una conversazione tra esperti. ${SYM_LAB_JSON}`, max: 700, ok: (j) => j.domanda ? { emerge: symLabStr(j.emerge, 400), domanda: symLabStr(j.domanda, 300) } : null,
            ask: `${symLabTask()}\nLA CONVERSAZIONE FIN QUI:\n${symLabTalk()}\n\nTrova ciò che sta nascendo TRA loro (non un riassunto: qualcosa che nessuno ha detto per intero) e la domanda che, se affrontata, lo farebbe diventare un'idea nuova. Non mediare e non cercare l'accordo.\n{"emerge": "max 40 parole", "domanda": "una domanda sola, precisa, max 30 parole"}` });
          L.turni.push({ id: null, testo: `${r.emerge} ${r.domanda}` }); symLabMod(`${r.emerge} ${r.domanda}`);
        } catch (err) { symLabLive(g); if (!L.rush) L.turni.push({ id: null, testo: 'Da qui in poi: che cosa sappiamo ora che all\'inizio nessuno di noi sapeva?' }); }
        continue;
      }
      const e = symById(bag.shift()), seed = L.semi.find(s => s.id === e.id), first = !said().some(t => t.id === e.id);
      const move = !k ? 'apri tu: metti sul tavolo la tua intuizione di partenza con un caso concreto, in modo che agli altri venga voglia di metterci le mani' : late && k % 3 === 0 ? SYM_LAB_NAME : moves.shift();
      try {
        await symLabWork(e, async () => {
          let t = await symLabAsk(g, { e, sys: symLabPersona(e), max: 700,
            ask: `${k ? `LA CONVERSAZIONE FIN QUI:\n${symLabTalk()}\n\n` : ''}${seed ? `LA TUA INTUIZIONE DI PARTENZA (gli altri ${first ? 'non la conoscono: usala se serve, o lasciala andare' : 'forse l\'hanno già capita: puoi abbandonarla'}): ${symLabSeme(seed)}\n\n` : ''}` +
              `TOCCA A TE. LA TUA MOSSA: ${move}.\nREGOLE: tra 40 e 110 parole, come si parla a un tavolo tra persone che pensano insieme, niente elenchi né titoli. ${k ? 'Prendi una cosa PRECISA detta da un altro (chiamalo per nome) e trasformala: dopo di te il discorso deve essere in un punto dove da solo non saresti arrivato. ' : ''}` +
              'Niente «sono d\'accordo», niente riassunti, niente ripetizioni. Scrivi solo le tue parole, senza il tuo nome davanti.' });
          t = t.replace(new RegExp(`^\\**${symRxEsc(e.first)}[^:\\n]{0,60}:\\**\\s*`, 'i'), '').replace(/^["«]|["»]$/g, '').trim();
          L.turni.push({ id: e.id, testo: t });
          symLabLog(e, 'dialogo', '', t); symNow(e, t); L.muti = 0;
        });
      } catch (err) {
        symLabLive(g); if (L.rush) return;
        if (++L.muti > 2) { L.muti = 0; await symLabStuck(g, err); }   // uno può saltare un turno; se non risponde nessuno ci si ferma
      }
    }
  },
  // 3b) gli innesti: ogni idea incrociata con quella di un altro (o, dopo una conversazione, l'idea nata dallo scambio)
  async innesti(g, L) {
    if (L.tipo === 'conversazione') {
      return symLabAll(g, () => sym.experts.filter(e => !L.innesti.some(s => s.id === e.id)), async (e) => {
        const r = await symLabAsk(g, { e, sys: symLabPersona(e), max: 1100, ok: symLabIdea,
          ask: `LA CONVERSAZIONE CHE AVETE AVUTO:\n${symLabTalk()}\n\n${L.semi.some(s => s.id === e.id) ? `LA TUA INTUIZIONE DI PARTENZA ERA: ${symLabSeme(L.semi.find(s => s.id === e.id))}\n\n` : ''}` +
            'Ora distilla UN\'IDEA NUOVA nata dallo scambio: una tesi, un concetto, una distinzione o una spiegazione che all\'inizio nessuno di voi aveva e che esiste solo perché avete parlato. Non un riassunto, non un compromesso, non la tua idea di partenza. ' +
            `Dalle un nome e rendila abbastanza precisa da poter essere smentita.\n${SYM_LAB_JSON}\n{"titolo": "il nome dell'idea, max 6 parole", "idea": "in 2-3 frasi", "come": "perché regge: gli argomenti e i fatti, max 90 parole", "esempio": "che cosa cambia in un caso concreto, max 50 parole", "nata_da": ["nomi di chi, parlando, l'ha resa possibile"], "emerso": "che cosa c'è qui che nessuno aveva detto prima, max 35 parole"}` });
        L.innesti.push({ id: e.id, con: symList(r.j.nata_da).map(x => x.id).filter(i => i !== e.id), ...r });
        symLabLog(e, 'innesti', r.titolo, `${r.idea}${r.emerso ? `\n\n*Che cosa è emerso:* ${r.emerso}` : ''}`);
      }, () => L.innesti.length >= 2);
    }
    for (let giro = L.nonni.length; giro < symLabD().inn && !L.rush; giro++) {
      const pool = giro ? L.nonni[giro - 1] : L.semi;
      if (pool.length < 2) return;
      if (L.coppieG !== giro) { L.coppie = symLabCouples(pool, giro ? L.coppie : null); L.coppieG = giro; }
      await symLabAll(g, () => sym.experts.filter(e => pool.some(s => s.id === e.id) && !L.innesti.some(s => s.id === e.id)), async (e) => {
        const mine = pool.find(s => s.id === e.id), oth = pool.find(s => s.id === L.coppie[e.id]) || pool.find(s => s.id !== e.id), o = symById(oth.id);
        const r = await symLabAsk(g, { e, sys: symLabPersona(e), max: 1200, ok: symLabIdea,
          ask: symLabOvvio(1200) + `INNESTO${giro ? ' (secondo giro: le due idee sono già frutto di un incrocio)' : ''}.\nLA TUA IDEA: ${symLabSeme(mine)}\n\nL'IDEA DI ${o.name.toUpperCase()} (${o.role}): ${symLabSeme(oth)}\n\n` +
            'Ricavane una TERZA che non stia in nessuna delle due. Non sommarle, non metterle in fila, non scegliere il meglio di ognuna. Cerca invece: il punto dove si contraddicono e che cosa dovrebbe esistere perché siano vere entrambe; oppure come il meccanismo dell\'una risolve il punto debole dell\'altra; oppure che cosa diventa possibile SOLO quando stanno insieme. ' +
            `Se togliendo una delle due idee il risultato sta ancora in piedi, non è un innesto: ricomincia.\n${SYM_LAB_JSON}\n{"titolo": "max 6 parole", "idea": "in 2-3 frasi", "come": "come funziona: il meccanismo con le sue regole, max 90 parole", "esempio": "un esempio svolto, max 60 parole", "emerso": "che cosa c'è qui che non c'era né nella tua idea né nell'altra, max 35 parole"}` });
        L.innesti.push({ id: e.id, con: [o.id], ...r });
        symLabLog(e, 'innesti', r.titolo, `${r.idea}${r.come ? `\n\n${r.come}` : ''}${r.emerso ? `\n\n*Che cosa è emerso:* ${r.emerso}` : ''}`, `× ${o.first}`);
      }, () => L.innesti.length >= Math.min(2, pool.length));
      if (giro + 1 < symLabD().inn && !L.rush) { L.nonni.push(L.innesti); L.innesti = []; }
    }
  },
  // 4) il voto: novità e solidità delle idee degli altri, senza sapere di chi sono
  async voto(g, L) {
    const C = L.innesti; if (!C.length) return;
    if (C.length === 1) { L.vince = 0; return; }
    if (!L.ordine) L.ordine = symShuffle(C.map((_, i) => i));
    const lab = (i) => String.fromCharCode(65 + L.ordine.indexOf(i)), idx = (x) => L.ordine[String(x ?? '').trim().toUpperCase().charCodeAt(0) - 65] ?? -1;
    const sheet = L.ordine.map(i => `IDEA ${lab(i)}: ${symLabSeme(C[i])}`).join('\n\n');
    await symLabAll(g, () => sym.experts.filter(e => !L.voti.some(v => v.id === e.id)), async (e) => {
      const own = C.findIndex(c => c.id === e.id);
      const r = await symLabAsk(g, { e, sys: symLabPersona(e), max: 1300,
        ok: (j) => { const v = symLabArr(j.voti).map(x => ({ i: idx(x.id), nov: symLabVoto(x.novita), sol: symLabVoto(x.solidita) })).filter(x => x.i >= 0 && x.i !== own && x.nov != null && x.sol != null);
          return v.length ? { voti: v, top: idx(j.migliore), ruba: symLabArr(j.da_salvare).map(x => ({ i: idx(x.id), t: symLabStr(x.pezzo, 260) })).filter(x => x.i >= 0 && x.i !== own && x.t), obj: symLabStr(j.obiezione, 260) } : null; },
        ask: `LE IDEE SUL TAVOLO (anonime):\n\n${sheet}\n\n${own >= 0 ? `La tua è la ${lab(own)}: non votarla. ` : ''}Vota le altre da 1 a 10. NOVITÀ: quanto è lontana da ciò che chiunque avrebbe proposto. SOLIDITÀ: quanto può reggere e rispettare i criteri. Usa tutta la scala: se dai a tutte lo stesso voto non servi a niente.\n` +
          `${SYM_LAB_JSON}\n{"voti": [{"id": "A", "novita": 7, "solidita": 5}], "migliore": "lettera dell'idea su cui lavoreresti", "da_salvare": [{"id": "lettera di un'altra idea", "pezzo": "il pezzo preciso da portare dentro quella scelta, max 25 parole"}], "obiezione": "il difetto più serio della tua preferita, max 25 parole"}` });
      L.voti.push({ id: e.id, ...r });
      if (r.top >= 0) symPop(e.id, `🗳️ ${lab(r.top)}`);
    }, () => L.voti.length >= Math.ceil(sym.experts.length / 2));
    if (!L.voti.length) { L.vince = 0; return; }
    symLabCount(L);
    const w = C[L.vince];
    symLabMod(`Hanno votato in ${L.voti.length}. L'idea scelta è «${w.titolo}», di ${symById(w.id).first}${w.con.length ? ` a partire da ${w.con.map(i => symById(i)?.first).filter(Boolean).join(' e ')}` : ''} (novità ${symLabNum(w.nov || 0)}, solidità ${symLabNum(w.sol || 0)}).`);
  },
  // 5) l'idea scelta diventa un progetto a parti
  async progetto(g, L) {
    if (L.progetto) return;
    const max = symLabD().parti, w = L.innesti[L.vince] || L.innesti[0] || L.semi[0];
    if (!w) return;
    const others = L.innesti.filter(x => x !== w), keep = L.voti.flatMap(v => v.ruba.map(r => `- da «${L.innesti[r.i]?.titolo}»: ${r.t}`)), objs = L.voti.filter(v => v.top === L.vince && v.obj).map(v => '- ' + v.obj);
    const clean = (j) => {
      const free = symShuffle(sym.experts.slice());
      const p = symLabArr(j.parti).filter(x => x && (x.titolo || x.cosa)).slice(0, max).map((x) => {
        let e = symFind(x.chi); const at = e ? free.indexOf(e) : -1; if (at >= 0) free.splice(at, 1); if (!e) e = free.shift() || symRand(sym.experts);
        return { titolo: symLabStr(x.titolo || x.cosa, 90), cosa: symLabStr(x.cosa || x.titolo, 600), id: e.id };
      });
      return p.length ? { titolo: symLabStr(j.titolo, 90), idea: symLabStr(j.idea_centrale, 900) || w.idea, regole: symLabArr(j.regole).map(x => symLabStr(x, 240)).slice(0, 8), parti: p } : null;
    };
    let P;
    try {
      P = await symLabAsk(g, { strong: true, effort: symLabD().effort, max: 2600, ok: clean, sys: `Coordini un laboratorio di esperti. Trasformi l'idea scelta dal gruppo in un progetto che più persone possano costruire a pezzi. ${SYM_LAB_JSON}`,
        ask: `${symLabTask()}\n${sym.ctx ? symCtxBlock(9000) + '\n' : ''}L'IDEA SCELTA: ${symLabSeme(w)}\n\n${keep.length ? `PEZZI DELLE ALTRE IDEE CHE IL GRUPPO VUOLE SALVARE (usa solo quelli che la rafforzano):\n${keep.join('\n')}\n\n` : ''}${objs.length ? `OBIEZIONI DA RISOLVERE NEL PROGETTO:\n${objs.join('\n')}\n\n` : ''}` +
          `${others.length ? `LE ALTRE IDEE, IN BREVE: ${others.map(x => `«${x.titolo}» (${symLabCut(x.idea, 160)})`).join('; ')}.\n\n` : ''}GLI ESPERTI: ${sym.experts.map(e => `${e.name}, ${e.role}`).join('; ')}.\n\n` +
          `Scrivi il progetto. L'idea scelta va tenuta strana com'è: non annacquarla. "regole": i vincoli comuni che tengono insieme le parti (nomi, simboli, misure, tono), abbastanza precisi da evitare che si contraddicano. "parti": da 1 a ${max}, in ordine di costruzione; insieme devono coprire TUTTO ciò che va consegnato; ognuna affidata a chi può darle qualcosa che gli altri non saprebbero dare. ` +
          `Se il prodotto è breve (una poesia, un nome, uno slogan) bastano 1 o 2 parti: gli altri lo proveranno.\n{"titolo": "il titolo dell'opera, max 8 parole", "idea_centrale": "max 90 parole", "regole": ["…"], "parti": [{"titolo": "…", "chi": "nome dell'esperto", "cosa": "che cosa deve contenere, in concreto, max 50 parole"}]}` });
    } catch (err) {
      symLabLive(g); if (L.rush) return;
      warn('laboratorio', 'progetto non riuscito: una parte a testa', netMsg(err));
      P = { titolo: '', idea: `${w.idea} ${w.come || ''}`.trim(), regole: [], parti: symShuffle(sym.experts).slice(0, max).map(e => ({ titolo: `La parte di ${e.first}`, cosa: `ciò che ${e.role} può dare all'idea centrale, in concreto e completo`, id: e.id })) };
    }
    L.progetto = P; L.parti = P.parti.map((p, i) => ({ ...p, i, testo: '', nota: '' }));
    if (P.titolo) { sym.title = P.titolo; symLabTitle(); }
    symLabMod(`${P.idea} Le parti: ${P.parti.map((p, i) => `${i + 1}) ${p.titolo} (${symById(p.id).first})`).join('; ')}.`);
  },
  // 6) la costruzione, uno alla volta: ognuno vede quello che c'è già
  async parti(g, L) {
    for (const p of L.parti) {
      if (p.testo || L.rush) continue;
      const e = symById(p.id), P = L.progetto, notes = L.parti.filter(x => x.nota).map(x => `- ${symById(x.id).first}: ${x.nota}`);
      await symLabMust(g, () => symLabWork(e, async () => {
        const raw = await symLabWrite(g, { e, sys: symLabPersona(e), max: symLabD().tok,
          ask: `IL PROGETTO.\nIdea centrale: ${P.idea}\n${P.regole.length ? `Regole comuni:\n${P.regole.map(r => '- ' + r).join('\n')}\n` : ''}Le parti: ${L.parti.map(x => `${x.i + 1}) ${x.titolo} (${symById(x.id).first}${x.testo ? ', già scritta' : ''})`).join('; ')}.\n\n` +
            `${symLabJoin() ? `IL LAVORO FATTO FIN QUI:\n<<<\n${symLabJoin()}\n>>>\n\n` : ''}${notes.length ? `NOTE LASCIATE DAI COLLEGHI:\n${notes.join('\n')}\n\n` : ''}` +
            `TOCCA A TE. Scrivi per intero la PARTE ${p.i + 1}, «${p.titolo}»: ${p.cosa}\nScrivi la parte vera, finita e pronta da usare, non una descrizione di come sarà. Rispetta regole, nomi ed esempi già fissati; dove il lavoro degli altri apre una possibilità che nessuno aveva previsto, sfruttala. ` +
            'Usa il Markdown (titoli da ### in giù, elenchi, tabelle se servono). Niente introduzioni né commenti.\nSe la tua parte cambia qualcosa per chi viene dopo, aggiungi alla fine una sola riga: AGLI ALTRI: (max 40 parole).' });
        const m = /\n\s*[*_#>]*\s*AGLI ALTRI\s*[*_]*\s*:\s*[*_]*\s*([\s\S]{0,700})$/i.exec('\n' + raw);
        p.nota = m ? symLabCut(m[1].replace(/\s+/g, ' '), 400) : ''; p.testo = (m ? ('\n' + raw).slice(0, m.index) : raw).trim();
        if (!p.testo) throw llmErr('risposta vuota', 'empty');
        symLabLog(e, 'parti', `Parte ${p.i + 1}: ${p.titolo}`, p.testo + (p.nota ? `\n\n*Agli altri:* ${p.nota}` : ''));
      })).catch(err => { symLabLive(g); if (!L.rush) throw err; });
    }
  },
  // 7) la prova sul campo e le correzioni
  async prova(g, L) {
    const D = symLabD(), conv = L.tipo === 'conversazione';
    const work = () => conv ? L.innesti.slice().sort((a, b) => (b.tot || 0) - (a.tot || 0)).slice(0, 3).map((x, i) => `### ${i ? 'ALTRA IDEA' : 'IDEA CENTRALE'} (${i + 1})\n${symLabSeme(x)}`).join('\n\n') : symLabJoin();
    if (!work()) return;
    for (let giro = L.giro; giro < Math.max(1, conv ? 1 : D.giri) && !L.rush; giro++) {
      // provano prima quelli che hanno scritto meno
      const load = (e) => L.parti.filter(p => p.id === e.id).length + L.prove.filter(p => p.id === e.id).length;
      if (L.provaG !== giro) { L.tester = symShuffle(sym.experts).sort((a, b) => load(a) - load(b)).slice(0, D.prove).map(e => e.id); L.provaG = giro; }
      const mine = () => L.prove.filter(p => p.giro === giro);
      await symLabAll(g, () => L.tester.map(symById).filter(e => !mine().some(p => p.id === e.id)), async (e) => {
        const r = await symLabAsk(g, { e, sys: symLabPersona(e), max: 1500,
          ok: (j) => j.prova || j.difetti ? { prova: symLabStr(j.prova, 700), esito: symLabStr(j.esito, 40), sorpresa: symLabStr(j.sorpresa, 400), difetti: symLabArr(j.difetti).filter(x => x?.problema).slice(0, 5).map(x => ({ i: (parseInt(String(x.parte).match(/\d+/)?.[0]) || 1) - 1, problema: symLabStr(x.problema, 400), rimedio: symLabStr(x.rimedio, 400) })) } : null,
          ask: `IL LAVORO DA PROVARE${giro ? ' (già corretto una volta)' : ''}:\n<<<\n${work()}\n>>>\n\nIL TUO COMPITO ORA. ${SYM_LAB_TESTS[L.tester.indexOf(e.id) % SYM_LAB_TESTS.length]}\nNon essere gentile: un difetto taciuto resta nell'opera. Ma segnala solo difetti veri, con il rimedio pronto da applicare. Se scopri qualcosa che funziona in un modo che nessuno aveva previsto, dillo in "sorpresa".\n` +
            `${SYM_LAB_JSON}\n{"prova": "che cosa hai fatto e che cosa è successo, max 70 parole", "esito": "funziona | a metà | non funziona", "difetti": [{"parte": numero, "problema": "preciso, max 40 parole", "rimedio": "la correzione concreta, max 40 parole"}], "sorpresa": "max 35 parole, o vuoto"}` });
        L.prove.push({ id: e.id, giro, ...r });
        symLabLog(e, 'prova', r.esito ? `Esito: ${r.esito}` : 'Prova', `${r.prova}${r.difetti.length ? '\n\n' + r.difetti.map(d => `- **${conv ? 'Idea' : 'Parte'} ${d.i + 1}:** ${d.problema}${d.rimedio ? ` → ${d.rimedio}` : ''}`).join('\n') : ''}${r.sorpresa ? `\n\n*Sorpresa:* ${r.sorpresa}` : ''}`);
      }, () => mine().length >= 1);
      L.giro = giro;
      if (conv || !D.giri || L.rush) { L.giro = giro + 1; continue; }   // le correzioni le farà il redattore
      // gli autori correggono la propria parte, insieme
      const bad = (p) => mine().flatMap(t => t.difetti.filter(d => d.i === p.i).map(d => ({ ...d, da: t.id })));
      const good = mine().filter(t => t.sorpresa).map(t => `- ${symById(t.id).first}: ${t.sorpresa}`);
      const list = L.parti.filter(p => p.testo && p.rev !== giro + 1 && bad(p).length);
      await Promise.allSettled(list.map(p => symLabWork(symById(p.id), async () => {
        const e = symById(p.id);
        const t = await symLabWrite(g, { e, sys: symLabPersona(e), max: symLabD().tok,
          ask: `IL LAVORO DI TUTTI:\n<<<\n${symLabJoin()}\n>>>\n\nI colleghi hanno provato la tua PARTE ${p.i + 1}, «${p.titolo}», e hanno trovato:\n${bad(p).map(d => `- ${symById(d.da).first}: ${d.problema}${d.rimedio ? ` Rimedio proposto: ${d.rimedio}` : ''}`).join('\n')}\n${good.length ? `\nSORPRESE EMERSE DALLA PROVA (se riguardano la tua parte, falle diventare una regola):\n${good.join('\n')}\n` : ''}\n` +
            'Riscrivi la tua parte per intero, corretta: non limitarti a rattoppare, e se il rimedio proposto la rende più banale trovane uno migliore. Tieni quello che funzionava. Solo il testo della parte, in Markdown, senza commenti.' });
        p.testo = t; p.rev = giro + 1; p.corretta = (p.corretta || 0) + 1;
        symLabLog(e, 'prova', `Parte ${p.i + 1} corretta: ${p.titolo}`, t);
      })));
      symLabLive(g);
      L.giro = giro + 1;
    }
  },
  // modifiche chieste a lavoro finito: ognuno dice come le farebbe, poi il redattore le mette nell'opera
  async ritocco(g, L) {
    const who = symShuffle(sym.experts).slice(0, 4).map(e => e.id);
    await symLabAll(g, () => who.map(symById).filter(e => !L.ritocchi.some(r => r.id === e.id)), async (e) => {
      const t = await symLabAsk(g, { e, sys: symLabPersona(e), max: 1400,
        ask: `L'OPERA CHE AVETE CONSEGNATO:\n<<<\n${symLabCut(L.testo, 40000)}\n>>>\n\nORA IL PUBBLICO CHIEDE: «${L.modifiche.at(-1)}».\nDal tuo mestiere, qual è il modo meno scontato di farlo senza rompere ciò che funziona? Dai materiale pronto da inserire (testi, regole, esempi), non consigli. Al massimo 220 parole, in Markdown, senza premesse.` });
      L.ritocchi.push({ id: e.id, testo: t }); symLabLog(e, 'ritocco', 'Proposta', t);
    }, () => L.ritocchi.length >= 1);
  },
  // 8) l'opera finale
  async finale(g, L) {
    symStatus('🎁 Il redattore scrive l\'opera finale…');
    let t = '';
    for (;;) {
      try { t = await symLabWrite(g, symLabEditor(L)); break; }
      catch (err) {
        symLabLive(g);
        L.rush = sym.closing = false; await symLabStuck(g, err);
        if (L.rush) break;   // «Concludi» mentre il redattore non risponde: si consegna quello che c'è
      }
    }
    L.grezza = !t;
    symLabSet(L, t || symLabRaw(L));
    symLabMod(L.grezza ? 'Il redattore non ha risposto: l\'opera è il montaggio delle parti così come sono.' : `L'opera è pronta: «${sym.title}».`);
  },
  // 9) il confronto alla cieca, e il racconto di com'è andata
  async confronto(g, L) {
    if (L.grezza) return;   // il redattore non rispondeva: inutile insistere
    if (L.base && !L.rush) {
      symStatus('⚖️ Un giudice confronta alla cieca il lavoro del gruppo con quello di un\'IA da sola…');
      L.giudizio = null;
      try { L.giudizio = await symLabJudge(g); } catch (err) { symLabLive(g); warn('laboratorio', 'confronto non riuscito', netMsg(err)); }
      // il gruppo ha perso: lo si dice, e ci riprova una volta sulle critiche ricevute
      if (L.giudizio?.vince === 'solo' && symLabD().riprova && !L.riprovato && !L.modifiche.length && !L.rush) {
        const J = L.giudizio, was = L.testo;
        symLabMod(`Al primo confronto ha vinto l'IA da sola (${symLabNum(J.solo)} a ${symLabNum(J.gruppo)}): ${J.deboleG || 'il lavoro del gruppo è più debole'}. Il gruppo rimette mano all'opera.`);
        symStatus('🎁 Il gruppo ha perso il primo confronto: riscrive l\'opera sulle critiche ricevute…');
        try {
          const t = await symLabWrite(g, symLabEditor(L, `Un giudice severo l'ha trovata più debole di quella di un'IA che ha lavorato da sola. PUNTI DEBOLI: ${J.deboleG || '–'}. CHE COSA AVEVA DI MEGLIO L'ALTRA: ${J.forteS || '–'}. Correggi i punti deboli facendo leva sulle idee nate dal gruppo, senza copiare l'altra.`));
          L.riprovato = true; symLabSet(L, t);
          const J2 = await symLabJudge(g).catch(() => { symLabLive(g); return null; });
          if (J2 && J2.gruppo - J2.solo < J.gruppo - J.solo) symLabSet(L, was);   // la riscrittura ha peggiorato: resta la prima
          else L.giudizio = J2;
        } catch (err) { symLabLive(g); warn('laboratorio', 'riscrittura non riuscita', netMsg(err)); }
      }
    }
    symStatus('📋 Preparo il racconto di che cosa hanno fatto…');
    try { L.relazione = await symLabTell(g); } catch (err) { symLabLive(g); warn('laboratorio', 'relazione non riuscita', netMsg(err)); }
  }
};
// il coordinatore: dalla richiesta (anche dettata) all'incarico
async function symLabBrief(g) {
  const topic = sym.topic, people = sym.experts.map(e => `${e.name} (${e.role})`).join('; ');
  const ask = `ESPERTI: ${people}.\n${sym.ctx ? '\n' + symCtxBlock() + '\n' : ''}${topic ? `RICHIESTA DEL PUBBLICO: «${topic}».` : `Il pubblico non ha dato un compito: ${sym.ctx ? 'ricavane uno dal documento' : 'inventane uno tu'}, una cosa concreta da creare che solo queste discipline insieme possano fare bene.`}\n\n` +
    'Prepara l\'incarico:\n- "compito": la richiesta riscritta pulita: corretti ortografia, punteggiatura ed errori di dettatura, stesso significato, niente aggiunte.\n- "titolo": un titolo di lavoro, max 7 parole.\n' +
    '- "tipo": "conversazione" se si chiede di discutere, dialogare, riflettere o rispondere a una domanda aperta (filosofica, etica, scientifica…); "opera" se si chiede di creare, inventare, progettare, scrivere o risolvere qualcosa: c\'è un prodotto da consegnare.\n' +
    '- "consegna": che cosa deve avere in mano il pubblico alla fine, in concreto: le componenti indispensabili del risultato finito (max 80 parole). Per una lingua: suoni o segni, grammatica, lessico, testi con traduzione. Per un gioco: materiali, regole complete, esempio di partita. Se si chiede una cosa breve, la consegna è breve. È un documento scritto: niente oggetti fisici o programmi da eseguire.\n' +
    '- "nodo": la difficoltà vera nascosta nella richiesta, la contraddizione che una risposta banale farebbe finta di non vedere (max 30 parole).\n- "criteri": da 3 a 5 prove VERIFICABILI leggendo il risultato; non «originale» o «di qualità», ma per esempio «ogni parola usata negli esempi si trova nel lessico», «si può giocare in quattro leggendo solo il regolamento».\n' +
    '{"compito": "…", "titolo": "…", "tipo": "opera", "consegna": "…", "nodo": "…", "criteri": ["…", "…", "…"]}';
  const talk = /\b(discut|dibatt|dialog|convers|riflett|parlate|confrontatevi|filosof)/i.test(topic);
  const clean = (j) => {
    if (!j.compito && !j.titolo && !j.consegna) return null;
    let c = symLabStr(j.compito, 2000).replace(/\s+/g, ' ');
    if (topic && (c.length < Math.min(8, topic.length / 2) || c.length > topic.length * 1.6 + 60)) c = topic;
    return { compito: (c || symLabStr(j.titolo)).replace(/([^.?!…»)])$/, '$1.'), titolo: symLabStr(j.titolo, 90) || symLabCut(topic, 60) || 'Opera', tipo: /conv/i.test(j.tipo) ? 'conversazione' : 'opera',
      consegna: symLabStr(j.consegna, 900) || 'il risultato completo, pronto da usare', nodo: symLabStr(j.nodo, 400), criteri: symLabArr(j.criteri).map(x => symLabStr(x, 220).replace(/[.;]+$/, '')).slice(0, 5) };
  };
  const B = await symLabAsk(g, { must: true, max: 1500 + Math.ceil(topic.length / 2), ok: clean, sys: `Sei il coordinatore di un laboratorio in cui esperti di discipline diverse creano qualcosa insieme. Trasformi una richiesta in un incarico chiaro. ${SYM_LAB_JSON}`, ask })
    .catch(err => { if (errKind(err) !== 'json') throw err; return { compito: topic || 'Create insieme qualcosa di nuovo.', titolo: symLabCut(topic, 60) || 'Opera', tipo: talk ? 'conversazione' : 'opera', consegna: 'il risultato completo, pronto da usare', nodo: '', criteri: [] }; });
  if (!B.criteri.length) B.criteri = ['il risultato è completo e si può usare così com\'è', 'le sue parti non si contraddicono', 'gli esempi rispettano le regole date'];
  sym.title = B.titolo; sym.question = B.compito;
  if (topic && B.compito !== topic) { const pure = B.compito.replace(/\.$/, ''); if (String(sym.setup.topic || '').trim() === topic) { sym.setup.topic = pure; symSave(); if (symEl('symTopic')) symEl('symTopic').value = pure; } sym.topic = pure; }
  return B;
}
const symLabIdea = (j) => j.titolo && j.idea ? { titolo: symLabStr(j.titolo, 90), idea: symLabStr(j.idea, 900), come: symLabStr(j.come, 1000), esempio: symLabStr(j.esempio, 700), emerso: symLabStr(j.emerso, 400), j } : null;
// chi si incrocia con chi: tutti danno e tutti ricevono; meglio tra fornitori diversi e mai due volte la stessa coppia
function symLabCouples(pool, old) {
  let best = null, top = -1e9;
  for (let k = 0; k < 24; k++) {
    const r = symShuffle(pool.map(s => s.id)), c = {}; let s = Math.random() * .1;
    r.forEach((id, i) => { const o = r[(i + 1) % r.length]; c[id] = o; if (symById(id)?.prov !== symById(o)?.prov) s++; if (old?.[id] === o || old?.[o] === id) s -= 3; });
    if (s > top) { top = s; best = c; }
  }
  return best;
}
// i conti del voto: media di novità (che pesa un po' di più) e solidità, più chi l'ha scelta come preferita
function symLabCount(L) {
  L.innesti.forEach((x, i) => {
    const v = L.voti.filter(r => r.id !== x.id).flatMap(r => r.voti.filter(y => y.i === i));
    x.nov = symLabAvg(v.map(y => y.nov)); x.sol = symLabAvg(v.map(y => y.sol)); x.scelte = L.voti.filter(r => r.id !== x.id && r.top === i).length;
    x.tot = v.length ? (x.nov * 1.2 + x.sol) / 2.2 + x.scelte * .35 : 0;
  });
  L.vince = L.innesti.reduce((a, x, i) => x.tot > L.innesti[a].tot ? i : a, 0);
}
// testi lunghi: se il modello finisce lo spazio a metà si continua da dove si era fermato
async function symLabWrite(g, o) {
  let out = '';
  for (let k = 0; k < 4; k++) {
    const meta = {};
    let t;
    try { t = await symLabAsk(g, { ...o, meta, msgs: out ? [{ role: 'user', content: o.ask }, { role: 'assistant', content: out }, { role: 'user', content: 'Ti sei interrotto per mancanza di spazio. Continua da lì fino alla fine: ricomincia riscrivendo da capo solo l\'ultima riga, che era rimasta a metà, e prosegui. Niente commenti e niente ripetizioni.' }] : null }); }
    catch (err) { if (!out) throw err; symLabLive(g); break; }
    if (out) {
      const at = out.lastIndexOf('\n') + 1, tail = out.slice(at).trim();
      out = tail && symNorm(t).startsWith(symNorm(tail).slice(0, 14)) ? out.slice(0, at) + t : out + (/^(?:[#|>]|[-*] |\d+[.)] )/.test(t) ? '\n' : ' ') + t;
    } else out = t;
    if (meta.finish !== 'length') break;
  }
  return out.replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/i, '$1').trim();
}

/* ---------- il redattore, il giudice, il relatore ---------- */
function symLabEditor(L, critica = '') {
  const conv = L.tipo === 'conversazione', D = symLabD(), w = L.innesti[L.vince] || L.innesti[0], again = critica || L.modifiche.length;
  const sys = `Sei un autore e redattore di altissimo livello. Ricevi il lavoro di un gruppo di esperti e consegni l'opera finita: una cosa sola, coerente, completa, pronta da usare. ${SYM_LAB_CHARS}`;
  const last = L.prove.filter(p => p.giro === L.prove.at(-1)?.giro), open = last.flatMap(p => p.difetti.filter(d => conv || !((L.parti[d.i]?.rev || 0) > p.giro)).map(d => `- ${conv ? 'idea' : 'parte'} ${d.i + 1}: ${d.problema}${d.rimedio ? ` (rimedio: ${d.rimedio})` : ''}`));
  const extra = L.prove.filter(p => p.sorpresa).map(p => '- ' + p.sorpresa);
  const mat = again ? `L'OPERA ATTUALE:\n<<<\n${L.testo}\n>>>\n\n${critica ? critica + '\n\n' : `MODIFICHE CHIESTE DAL PUBBLICO: «${L.modifiche.at(-1)}».\n\nPROPOSTE DEGLI ESPERTI PER FARLE:\n${L.ritocchi.map(r => `### ${symById(r.id).name} (${symById(r.id).role})\n${r.testo}`).join('\n\n')}\n\n`}`
    : conv ? `LA CONVERSAZIONE:\n${symLabTalk() || '–'}\n\n${L.innesti.length ? `LE IDEE NATE DALLO SCAMBIO (la prima è quella scelta dal gruppo):\n${[w, ...L.innesti.filter(x => x !== w)].map(x => `- ${symById(x.id).first}: ${symLabSeme(x)}`).join('\n')}\n\n` : `LE INTUIZIONI DI PARTENZA:\n${L.semi.map(s => `- ${symById(s.id).first}: ${symLabSeme(s)}`).join('\n')}\n\n`}`
      : L.parti.some(p => p.testo) ? `L'IDEA CENTRALE: ${L.progetto.idea}\n${L.progetto.regole.length ? `REGOLE COMUNI:\n${L.progetto.regole.map(r => '- ' + r).join('\n')}\n` : ''}\nLE PARTI SCRITTE DAGLI ESPERTI:\n<<<\n${symLabJoin(90000)}\n>>>\n\n${L.parti.some(p => !p.testo) ? `PARTI ANCORA DA SCRIVERE (scrivile tu): ${L.parti.filter(p => !p.testo).map(p => `${p.titolo}: ${p.cosa}`).join('; ')}\n\n` : ''}`
        : `LE IDEE DEGLI ESPERTI (le parti non sono state scritte: scrivi tu l'opera partendo da qui, dalla prima):\n${(L.innesti.length ? [w, ...L.innesti.filter(x => x !== w)] : L.semi).map(x => `- ${symLabSeme(x)}`).join('\n') || '–'}\n\n`;
  const notes = again ? '' : `${open.length ? `DIFETTI TROVATI NELLA PROVA E ANCORA DA RISOLVERE:\n${open.join('\n')}\n\n` : ''}${extra.length ? `SCOPERTE FATTE PROVANDOLO (valorizzale):\n${extra.join('\n')}\n\n` : ''}`;
  const rules = conv
    ? 'Scrivi CIÒ CHE È EMERSO: il testo che porta a chi non c\'era l\'idea nuova nata tra loro, non il verbale di chi ha detto cosa. Comincia con «# » e il titolo dell\'idea. Poi, con titoli «## » scelti da te: l\'idea detta in modo che si capisca subito; perché regge (argomenti, fatti, il caso che l\'ha fatta nascere); in che cosa va oltre le posizioni di partenza e oltre ciò che si dice di solito; che cosa cambia in pratica o nel modo di pensare; l\'obiezione più forte e la risposta, o la resa se non c\'è; le domande che prima non si potevano nemmeno fare. ' +
      'Prendi posizione. Puoi nominare gli esperti quando un passaggio è nato dall\'incontro tra due di loro. Tra 600 e 1300 parole. Non aggiungere la conversazione: la allego io.'
    : 'Consegna IL PRODOTTO, non un rapporto su come è nato: niente nomi degli esperti, niente «il gruppo ha deciso», niente spiegazioni sul metodo.\n- Tieni le invenzioni degli esperti, soprattutto le più strane: non addomesticarle e non sostituirle con soluzioni normali.\n' +
      '- Togli ripetizioni e contraddizioni e controlla la coerenza interna: gli esempi devono rispettare le regole, ogni elemento usato deve essere stato definito, i numeri devono tornare.\n- Completa ciò che manca rispetto a ciò che va consegnato.\n' +
      '- Markdown: comincia con «# » e il titolo dell\'opera; poi titoli «## », elenchi e tabelle dove servono davvero.\n- Lunga quanto serve al prodotto: se è una cosa breve resta breve; se è un manuale, che sia completo.';
  return { must: true, strong: true, effort: D.effort, max: D.opera, sys, ask: `${symLabTask()}\n${mat}${notes}${again ? 'Riscrivi l\'opera INTERA con questi cambiamenti, lasciando intatto il resto.\n' : ''}${rules}\nScrivi solo l'opera, senza commenti prima o dopo.` };
}
// l'opera e, se c'è stata, la conversazione intera
function symLabSet(L, t) {
  const m = /^#\s+(.+)$/m.exec(t);
  if (m) sym.title = symLabCut(mdPlain(m[1]).replace(/[*_`]/g, ''), 110); else t = `# ${sym.title}\n\n${t}`;
  L.testo = t;
  L.opera = L.tipo === 'conversazione' && L.turni.some(x => x.id != null) ? `${t}\n\n## La conversazione\n\n${L.turni.map(x => x.id == null ? `*Coordinatore:* ${x.testo.replace(/\s*\n+\s*/g, ' ')}` : `**${symById(x.id).name}** (${symById(x.id).role}): ${x.testo.replace(/\s*\n+\s*/g, ' ')}`).join('\n\n')}` : t;
  symLabTitle();
}
// senza il redattore: le parti (o le idee) una dopo l'altra
function symLabRaw(L) {
  if (L.testo) return L.testo;
  const p = L.parti.filter(x => x.testo), i = L.innesti.length ? L.innesti : L.semi;
  return `# ${sym.title}\n\n` + (p.length ? `${L.progetto?.idea || ''}\n\n${p.map(x => `## ${x.titolo}\n\n${x.testo}`).join('\n\n')}` : i.map(x => `## ${x.titolo}\n\n${x.idea}\n\n${x.come || ''}\n\n${x.esempio || ''}`).join('\n\n') || 'Il lavoro si è fermato prima che ci fosse qualcosa da consegnare.');
}
// il giudice non sa quale testo è del gruppo; se si può, è l'IA dell'altro fornitore
async function symLabJudge(g) {
  const L = sym.lab, swap = Math.random() < .5, G = symLabCut(L.testo, 24000), A = symLabCut(L.base, 24000), a = swap ? A : G, b = swap ? G : A;
  const main = sym.mainProv || S.preset, prov = symProvs().find(p => p !== main) || '';
  const J = await symLabAsk(g, { prov, tries: 3, max: 1800, sys: `Sei un giudice severo e imparziale. Confronti due lavori sullo stesso compito senza sapere chi li ha fatti. ${SYM_LAB_JSON}`,
    ok: (j) => { const n = symLabArr(j.criteri).map(x => ({ nome: symLabStr(x.nome, 160), A: symLabVoto(x.A), B: symLabVoto(x.B) })).filter(x => x.nome && x.A != null && x.B != null); return n.length ? { n, j } : null; },
    ask: `COMPITO: «${L.brief.compito}».\nDA CONSEGNARE: ${L.brief.consegna}\nCRITERI: ${L.brief.criteri.map((c, i) => `${i + 1}) ${c}`).join('; ')}.\n${symLabAsks()}\nLAVORO A:\n<<<\n${a}\n>>>\n\nLAVORO B:\n<<<\n${b}\n>>>\n\n` +
      'Vota da 1 a 10 ogni lavoro su ogni criterio, poi su altri tre: "Originalità" (quanto è lontano da ciò che chiunque avrebbe scritto), "Coerenza interna" (esempi e regole si corrispondono: controllalo davvero) e "Forza dell\'idea" (c\'è un\'idea che resta in mente e apre possibilità?). La lunghezza NON conta: il più lungo non è il migliore. Se uno dei due è inutilmente complicato o oscuro, penalizzalo.\n' +
      '{"criteri": [{"nome": "nome breve del criterio, max 6 parole", "A": 7, "B": 6}], "forte_A": "il suo punto più forte, max 25 parole, senza nominare la lettera", "debole_A": "il suo punto più debole, max 25 parole", "forte_B": "…", "debole_B": "…"}' });
  const me = swap ? 'B' : 'A', it = swap ? 'A' : 'B', righe = J.n.map(x => ({ nome: x.nome, g: x[me], s: x[it] })), gr = symLabAvg(righe.map(x => x.g)), so = symLabAvg(righe.map(x => x.s));
  return { righe, gruppo: gr, solo: so, vince: Math.abs(gr - so) < .25 ? 'pari' : gr > so ? 'gruppo' : 'solo', forteG: symLabStr(J.j['forte_' + me], 300), deboleG: symLabStr(J.j['debole_' + me], 300), forteS: symLabStr(J.j['forte_' + it], 300), deboleS: symLabStr(J.j['debole_' + it], 300), altro: !!prov };
}
async function symLabTell(g) {
  const L = sym.lab, N = (id) => symById(id)?.first || '?', w = L.innesti[L.vince];
  return symLabAsk(g, { must: true, tries: 3, max: 2000, sys: `Racconti a chi non c'era che cosa ha fatto un gruppo di esperti. Sei onesto: non esageri e non inventi. ${SYM_LAB_JSON}`,
    ok: (j) => j.fatto || j.emerso ? { fatto: symLabStr(j.fatto, 1500), emerso: symLabArr(j.emerso).filter(x => x?.cosa).slice(0, 4).map(x => ({ cosa: symLabStr(x.cosa, 400), da: symLabArr(x.da).map(n => symFind(n)?.first || symLabStr(n, 40)).slice(0, 5), perche: symLabStr(x.perche, 400) })), limiti: symLabArr(j.limiti).map(x => symLabStr(x, 300)).slice(0, 4), voce: symLabStr(j.voce, 700) } : null,
    ask: `COMPITO: «${L.brief.compito}».\nESPERTI: ${sym.experts.map(e => `${e.name} (${e.role})`).join('; ')}.\n\nIDEE DI PARTENZA, IN PRIVATO:\n${L.semi.map(s => `- ${N(s.id)}: «${s.titolo}», ${symLabCut(s.idea, 300)}`).join('\n') || '–'}\n\n${L.turni.length ? `LA CONVERSAZIONE:\n${symLabCut(symLabTalk(), 14000)}\n\n` : ''}` +
      `IDEE NATE DALL'INCROCIO:\n${[...L.nonni.flat(), ...L.innesti].map(s => `- ${N(s.id)}${s.con.length ? ' × ' + s.con.map(N).join(', ') : ''}: «${s.titolo}», ${symLabCut(s.idea, 300)}`).join('\n') || '–'}\nSCELTA DAL VOTO: ${w ? `«${w.titolo}»` : '–'}\n\n${L.parti.length ? `PARTI: ${L.parti.map(p => `${p.titolo} (${N(p.id)}${p.corretta ? ', corretta dopo la prova' : ''})`).join('; ')}\n` : ''}` +
      `${L.prove.length ? `PROVE:\n${L.prove.map(p => `- ${N(p.id)}: ${symLabCut(p.prova, 220)} ${p.sorpresa ? `Sorpresa: ${p.sorpresa}` : ''}`).join('\n')}\n` : ''}${L.modifiche.length ? `MODIFICHE CHIESTE DAL PUBBLICO: ${L.modifiche.map(x => `«${x}»`).join('; ')}\n` : ''}\nL'OPERA CONSEGNATA:\n<<<\n${symLabCut(L.testo, 16000)}\n>>>\n\n${symLabOvvio(3000)}` +
      'Racconta:\n- "fatto": che cosa hanno creato e come ci sono arrivati, 90-150 parole, chiaro per chiunque, con i nomi di chi ha fatto le mosse decisive.\n- "emerso": da 1 a 4 cose presenti NELL\'OPERA che non c\'erano in nessuna idea di partenza e nemmeno nel lavoro dell\'IA da sola, e che vengono dall\'incontro tra due o più di loro. Se una cosa stava già in un\'idea di partenza NON è emersa: non metterla. Se non c\'è niente, lista vuota.\n' +
      '- "limiti": da 1 a 3 limiti veri dell\'opera, che chi la usa deve sapere.\n- "voce": lo stesso racconto detto a voce in max 65 parole, senza simboli né elenchi: che cosa hanno creato, qual è l\'idea nuova.\n' +
      '{"fatto": "…", "emerso": [{"cosa": "max 40 parole", "da": ["nome", "nome"], "perche": "perché nessuno dei due ci sarebbe arrivato da solo, max 40 parole"}], "limiti": ["…"], "voce": "…"}' });
}

/* ---------- avvio, pausa, fine ---------- */
async function symLabStart(g) {   // chiamata da symStart (symposium.js) quando gli esperti sono già al tavolo
  symLabUi();
  symEl('symThesis').innerHTML = '<span class="sym-muted">Il coordinatore prepara l\'incarico…</span>';
  symEl('symMeetTitle').textContent = 'Il coordinatore prepara l\'incarico…';
  dbg('laboratorio', 'inizio', { esperti: sym.experts.map(e => `${e.name} (${e.role})`), compito: sym.topic, impegno: sym.lab.depth });
  return symLabRun(g);
}
async function symLabRun(g) {
  const L = sym.lab;
  try {
    while (L.passo < L.piano.length) {
      await symLabGate(g);
      const s = L.piano[L.passo];
      if (!(L.rush && SYM_LAB_FAST.has(s))) {
        L.fase = s; L.t = Date.now(); symLabBar(); symLabStatus(); symRenderObs(); symBgState(`${SYM_LAB_STEPS[s][0]} ${SYM_LAB_STEPS[s][1]}`);
        await SYM_LAB_DO[s](g, L);
        symLabLive(g); dbg('laboratorio', 'passo fatto', { passo: s, secondi: Math.round((Date.now() - L.t) / 1000) });
      }
      L.passo++; symRenderObs();
    }
    await symLabEnd(g);
  } catch (err) {
    if (g !== sym.gen || !sym.on) return;   // fermato: quello che c'è resta, e si può continuare
    console.error(err); warn('laboratorio', 'errore imprevisto', err?.message || String(err));
    symStop('errore'); symStatus(`⚠️ Qualcosa è andato storto (${err?.message || err}). «▶ Continua» riprende da qui.`);
  }
}
function symLabHurry() {   // «Concludi»: si passa all'opera finale con quello che c'è
  const L = sym.lab; if (!sym.on || L.rush) return;
  L.rush = true; sym.closing = true; symButtons();
  toast(L.fase === 'finale' || L.fase === 'confronto' ? 'Sta già finendo: ancora un attimo.' : 'Si va a chiudere: finiscono quello che stanno scrivendo e poi montano l\'opera.');
  if (sym.paused) symResume();
}
function symLabResume() {   // «Continua» dopo uno stop
  const L = sym.lab; if (!L || sym.on || L.finale) return;
  symLabGo(() => { L.rush = false; symStatus('▶ Si riprende da dove eravate rimasti…'); });
}
// a lavoro finito: «aggiungi…», «cambia…» → gli esperti propongono, il redattore riscrive, si rifà il confronto
function symLabRefine(text) {
  const L = sym.lab; text = String(text || '').trim().slice(0, 600);
  if (!L?.finale || sym.on || !text) return;
  symRecapHide();
  symLabGo(() => { Object.assign(L, { finale: false, rush: false, piano: SYM_LAB_PLAN.ritocco, passo: 0, ritocchi: [], relazione: null }); L.modifiche.push(text); symLabSaid(text); });
}
function symLabGo(prep) {
  const g = ++sym.gen;
  symAbortAll(); sym.gap += Math.max(0, Date.now() - (sym.t1 || Date.now()));
  Object.assign(sym, { on: true, paused: false, ending: false, closing: false, t1: 0, err: '' });
  symRecap.pending = false; prep();
  symBgOn(); symWakeLock(); symFaceStart(); symButtons(); symLabUi(); symTab('live');
  symLabRun(g);
}
// scritto dal pubblico nella casella in basso
function symLabHuman(text) {
  const L = sym.lab;
  if (sym.on) {
    if (/^(?:basta|stop|fermi|fermatevi)\b/i.test(text)) { symStop('utente'); return; }
    L.asks.push(text.slice(0, 400)); if (L.asks.length > 6) L.asks.shift();
    symLabSaid(text); toast('Ricevuto: ne tengono conto da adesso.'); return;
  }
  if (L.finale) { symLabRefine(text); return; }
  L.asks.push(text.slice(0, 400)); symLabSaid(text); symLabResume();
}
async function symLabEnd(g) {
  const L = sym.lab;
  Object.assign(sym, { on: false, paused: false, closing: false, ending: true, t1: Date.now() }); L.finale = true; L.vivi.clear(); symAbortAll();
  symLabBar(); symButtons(); symNow(null);
  const up = symLabKeep(L);
  if (document.hidden) { symBgState('☁️ Salvo il lavoro'); await up; }   // nessuno guarda: prima si mette al sicuro
  if (g !== sym.gen) return;
  sym.ending = false; try { sym.wake?.release(); } catch {} sym.wake = null;
  const hidden = document.hidden, mins = symLabMins();
  symStatus(`✅ Fatto: «${sym.title}», ${L.n} contributi${mins ? ` in ${mins} ${mins === 1 ? 'minuto' : 'minuti'}` : ''}. Tocca «🎁 Risultato» per rivederlo o scrivi qui sotto che cosa cambiare.`);
  symButtons(); symRenderObs(); symLabUi();
  dbg('laboratorio', 'finito', { titolo: sym.title, contributi: L.n, caratteri: L.opera.length, confronto: L.giudizio?.vince || 'no' });
  if (hidden) { symRecap.pending = true; try { symBg.osc?.stop(); symBg.osc?.disconnect(); symBg.gain?.disconnect(); } catch {} symBg.osc = symBg.gain = null; }
  symNotify('🎁 Il lavoro è pronto', `«${sym.title}»: creato insieme da ${sym.experts.length} esperti. Tocca per vederlo.`, hidden);
  if (!hidden) symRecapShow(true);
}
// PDF, archivio dell'app e GitHub
function symLabKeep(L) {
  try { L.pdf = symLabPdf(symLabPack(L), sym.title); L.pdfName = symLabFile('pdf'); } catch (err) { L.pdf = null; warn('laboratorio', 'PDF non riuscito', err?.message || String(err)); }
  symArch.saving = symLabSave(L);
  return symArch.saving.then(() => sym.setup.gh !== false && L.pdf ? symLabGh(true) : null).catch(() => null);
}
// «Ferma»: se l'opera c'è già si tiene quella, se no resta tutto pronto per «Continua»
function symLabStopped() {
  const L = sym.lab; L.vivi.clear(); L.rush = false;
  if (L.testo) { L.finale = true; symLabKeep(L); }
  symLabUi(); symRenderObs();
  return L.testo ? '⏹ Fermato: l\'opera è quella scritta fin qui, la trovi in «🎁 Risultato».' : `⏹ Fermato durante «${SYM_LAB_STEPS[L.fase][1]}». «▶ Continua» riprende da qui.`;
}
const symLabMins = () => Math.round(((sym.t1 || Date.now()) - sym.t0 - sym.gap) / 60000);

/* ---------- quello che si vede mentre lavorano ---------- */
function symLabLog(e, step, title, text, extra = '') {
  const L = sym.lab, l = { kind: 'lab', id: e.id, step, title, text, extra, turn: ++L.n, uid: ++sym.uid };
  sym.log.push(l); symLabAppend(l);
  if (title) { symPop(e.id, `${SYM_LAB_STEPS[step][0]} ${symLabShort(title, 34)}`); symNow(e, `${SYM_LAB_STEPS[step][0]} ${title}`); }
  symRenderObs(); symClockTick();
}
function symLabMod(text) { const l = { kind: 'mod', text: symLabStr(text, 2500), uid: ++sym.uid, who: 'Coordinatore' }; sym.log.push(l); symLabAppend(l); }
function symLabSaid(text) { const l = { kind: 'human', text: text.slice(0, 600), turn: sym.lab.n, uid: ++sym.uid, shown: true }; sym.log.push(l); symLabAppend(l); }
// si aggiunge in fondo senza ridisegnare il resto: i testi aperti restano aperti
function symLabAppend(l) {
  const box = symEl('symLog'); if (!box) return;
  const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 80;
  box.insertAdjacentHTML('beforeend', symMsgHtml(l));
  if (stick) box.scrollTop = box.scrollHeight;
  symButtons(); if (typeof symLiveKick === 'function') symLiveKick();
}
const symLabMd = (md) => (/<body>\n([\s\S]*)\n<\/body>/.exec(mdToHtml(md, ''))?.[1] || '').replace(/<table>/g, '<div class="sym-lab-tw"><table>').replace(/<\/table>/g, '</table></div>');
function symLabEntryHtml(l) {
  const e = symById(l.id), S1 = SYM_LAB_STEPS[l.step], long = l.text.length > 700, body = `<div class="sym-lab-md">${symLabMd(l.text)}</div>`;
  return `<b>${e.emoji} ${symEsc(e.name)} <small>${symEsc(e.role)}${symProvTag(e)} · ${S1[0]} ${S1[1]}${l.extra ? ` ${symEsc(l.extra)}` : ''}</small></b>` + (l.title ? `<p class="sym-lab-t">${symEsc(l.title)}</p>` : '') +
    (long ? `<details><summary>${symEsc(symLabShort(mdPlain(l.text.replace(/^#+\s*/gm, '').replace(/\s+/g, ' ')), 170))} <i>leggi tutto</i></summary>${body}</details>` : body);
}
function symLabStatus() {
  const L = sym.lab; if (!L || !sym.on || sym.paused) return;
  const S1 = SYM_LAB_STEPS[L.fase], who = [...L.vivi].map(i => symById(i)?.first).filter(Boolean), n = sym.experts.length;
  const cnt = { semi: `${L.semi.length} di ${n}`, voto: `${L.voti.length} di ${n}`, innesti: `${L.innesti.length} di ${n}${symLabD().inn > 1 && L.tipo === 'opera' ? `, giro ${L.nonni.length + 1}` : ''}`,
    parti: `${L.parti.filter(p => p.testo).length} di ${L.parti.length}`, dialogo: `${L.turni.filter(t => t.id != null).length} di ${L.tot || '…'} interventi` }[L.fase];
  symStatus(`${S1[0]} ${S1[1]}${cnt ? ` (${cnt})` : ''}: ${who.length === 1 ? `${who[0]} sta lavorando…` : who.length > 1 && who.length < 5 ? `al lavoro ${who.slice(0, -1).join(', ')} e ${who.at(-1)}…` : who.length ? `${who.length} esperti al lavoro…` : S1[2] + '…'}`);
}
function symLabBar() {
  const b = symEl('symLabBar'), L = sym.lab; if (!b) return;
  b.hidden = !L || symEl('symLive').hidden; if (b.hidden) return;
  const at = L.finale ? L.piano.length : L.passo;
  b.style.setProperty('--p', `${Math.round(at / L.piano.length * 100)}%`);
  b.innerHTML = L.piano.map((s, i) => `<span class="${i < at ? 'ok' : i === at ? 'now' : ''}" title="${symEsc(SYM_LAB_STEPS[s][2])}"${i === at ? ' aria-current="step"' : ''}>${i < at ? '✓' : SYM_LAB_STEPS[s][0]} <em>${SYM_LAB_STEPS[s][1]}</em></span>`).join('');
  const now = b.querySelector('.now'); if (now) b.scrollLeft = now.offsetLeft - b.clientWidth / 2 + now.offsetWidth / 2;
}
const symLabClock = () => { const L = sym.lab; return `<span class="left${L.finale ? ' done' : ''}" title="Passi e contributi">🛠️ ${L.finale ? '' : `${Math.min(L.passo + 1, L.piano.length)}/${L.piano.length} <small>·</small> `}${L.n} <small>contributi</small></span>`; };
function symLabTitle() {
  const B = sym.lab?.brief; if (!B) return;
  symEl('symThesis').innerHTML = `<b>${symEsc(sym.title)}</b>${sym.ctx ? `<small class="sym-ctxtag">📎 ${symEsc(sym.ctxName || 'documento')}</small>` : ''}<span>Compito: ${symEsc(B.compito)}</span>`;
  symEl('symMeetTitle').textContent = sym.title; symEl('symMeetTitle').title = B.compito;
}
// le scritte che cambiano tra discussione e laboratorio
function symLabUi() {
  const on = !!sym.lab, v = symEl('sym'); v.classList.toggle('lab', on);
  v.querySelector('.sym-tabs [data-tab="live"]').textContent = on ? '🛠️ Lavoro' : '💬 Discussione';
  v.querySelector('.sym-tabs [data-tab="obs"]').textContent = on ? '🧭 Percorso' : '🔭 Osservatorio';
  v.querySelector('.sym-sidehead').textContent = on ? '🧭 Percorso' : '🔭 Osservatorio';
  v.querySelector('.sym-meethint').textContent = on ? 'Doppio tocco: che cosa stanno scrivendo' : 'Doppio tocco: testo e Osservatorio';
  symEl('symSayIn').placeholder = !on ? 'Intervieni dal pubblico… (chiama un esperto per nome per fargli una domanda)' : sym.lab.finale ? 'Che cosa vuoi cambiare o aggiungere?' : sym.on ? 'Aggiungi una richiesta mentre lavorano…' : 'Scrivi una richiesta: riprendono da qui';
  symLabBar();
}
// il pannello «Percorso» al posto dell'Osservatorio
function symLabObsHtml() {
  const L = sym.lab, E = symEsc, B = L.brief, N = (id) => E(symById(id)?.first || '?'), at = L.finale ? L.piano.length : L.passo;
  const idea = (x, i, vote) => `<details data-k="${vote ? 'i' : 's'}${x.id}-${i}"${vote && i === L.vince ? ' class="win"' : ''}><summary><b style="--c:${symById(x.id)?.color}">${N(x.id)}${x.con?.length ? ' × ' + x.con.map(N).join(', ') : ''}</b> ${E(x.titolo)}${vote && x.tot ? ` <small>novità ${symLabNum(x.nov)} · solidità ${symLabNum(x.sol)}${x.scelte ? ` · preferita da ${x.scelte}` : ''}</small>` : ''}${vote && i === L.vince ? ' <i class="sym-tag idea">scelta</i>' : ''}</summary><p>${E(x.idea)}</p>${x.come ? `<p>${E(x.come)}</p>` : ''}${x.emerso ? `<p class="sym-rc-idea">${E(x.emerso)}</p>` : ''}</details>`;
  return `<section class="sym-card wide sym-lab-path"><h4>🧭 A che punto sono</h4><ol>${L.piano.map((s, i) => `<li class="${i < at ? 'ok' : i === at ? 'now' : ''}"><b>${i < at ? '✓' : SYM_LAB_STEPS[s][0]} ${SYM_LAB_STEPS[s][1]}</b> <small>${E(SYM_LAB_STEPS[s][2])}</small></li>`).join('')}</ol></section>` +
    (L.finale ? '<section class="sym-card wide sym-pdfcard"><h4>🎁 Il lavoro è pronto</h4><button type="button" class="sym-btn" data-lab="open">🎁 Apri il risultato</button></section>' : '') +
    (B ? `<section class="sym-card wide"><h4>📋 L'incarico</h4><p>${E(B.compito)}</p><p><b>Da consegnare.</b> ${E(B.consegna)}</p>${B.nodo ? `<p><b>Il nodo.</b> ${E(B.nodo)}</p>` : ''}<ul>${B.criteri.map(c => `<li>${E(c)}</li>`).join('')}</ul></section>` : '') +
    (L.innesti.length ? `<section class="sym-card wide sym-lab-ideas"><h4>🌿 ${L.tipo === 'conversazione' ? 'Idee nate dalla conversazione' : 'Innesti'}</h4>${L.innesti.map((x, i) => idea(x, i, true)).join('')}</section>` : '') +
    (L.semi.length ? `<section class="sym-card wide sym-lab-ideas"><h4>🌱 Semi <small>le idee di partenza, scritte in privato</small></h4>${L.semi.map((x, i) => idea(x, i, false)).join('')}</section>` : '') +
    (L.parti.length ? `<section class="sym-card wide"><h4>🧱 Le parti</h4>${L.parti.map(p => `<p class="sym-row2"><span>${p.i + 1}. ${E(p.titolo)}</span><span>${N(p.id)} ${p.testo ? '✓' : '…'}${p.corretta ? ' · corretta' : ''}</span></p>`).join('')}</section>` : '') +
    (L.prove.length ? `<section class="sym-card wide"><h4>🧪 Le prove</h4>${L.prove.map(p => `<p><b>${N(p.id)}</b>${p.esito ? ` <span class="sym-tag">${E(p.esito)}</span>` : ''} ${E(p.prova)}${p.difetti.length ? ` <small class="sym-muted">${p.difetti.length} ${p.difetti.length === 1 ? 'difetto' : 'difetti'}</small>` : ''}</p>`).join('')}</section>` : '');
}
function symLabObs(box) {
  const keep = box.scrollTop, open = new Set([...box.querySelectorAll('details[open][data-k]')].map(d => d.dataset.k));
  box.innerHTML = symLabObsHtml();
  box.querySelectorAll('details[data-k]').forEach(d => { d.open = open.has(d.dataset.k); });
  box.scrollTop = keep;
}

/* ---------- il risultato ----------
   Prima di tutto il prodotto; sotto, che cosa hanno fatto, che cosa è emerso dal gruppo e il confronto con l'IA da sola. */
// i dati che servono al pannello, al PDF e all'archivio (senza i materiali di lavoro)
function symLabPack(L) {
  const N = (id) => symById(id)?.first || '?', idea = (x) => ({ chi: N(x.id), con: (x.con || []).map(N), titolo: x.titolo, idea: x.idea, emerso: x.emerso || '', nov: x.nov || 0, sol: x.sol || 0, tot: x.tot || 0 });
  return { tipo: L.tipo, compito: L.brief?.compito || sym.topic, criteri: L.brief?.criteri || [], opera: L.opera, n: L.n, mins: symLabMins(), t: sym.t1 || Date.now(),
    gente: sym.experts.map(e => ({ name: e.name, first: e.first, role: e.role, emoji: e.emoji, color: e.color, prov: e.prov ? symProvLbl(e.prov) : '' })),
    semi: L.semi.map(idea), innesti: [...L.nonni.flat(), ...L.innesti].map(idea), scelta: L.innesti[L.vince]?.titolo || '', parti: L.parti.map(p => ({ chi: N(p.id), titolo: p.titolo, corretta: p.corretta || 0 })),
    prove: L.prove.map(p => ({ chi: N(p.id), esito: p.esito, prova: p.prova, sorpresa: p.sorpresa, difetti: p.difetti.length })), giudizio: L.giudizio, riprovato: L.riprovato, relazione: L.relazione, modifiche: L.modifiche.slice(), grezza: L.grezza, base: symLabCut(L.base, 9000) };
}
// quello che mostra il pannello: il lavoro appena finito o uno dell'archivio
function symLabData() {
  if (symRecap.mode === 'item') return symRecap.item?.kind === 'opera' ? { ...symRecap.item.lab, title: symRecap.item.title, arch: true, hasPdf: !!symRecap.item.hasPdf } : null;
  return symRecap.mode === 'live' && sym.lab?.finale ? { ...symLabPack(sym.lab), title: sym.title, hasPdf: !!sym.lab.pdf } : null;
}
const symLabTold = (d) => d.relazione?.fatto || `${d.gente.length} esperti hanno lavorato insieme: ${d.semi.length} idee di partenza, ${d.innesti.length} idee nate dal loro incontro${d.scelta ? `, tra cui hanno scelto «${d.scelta}»` : ''}${d.parti.length ? `, ${d.parti.length} parti scritte una sull'altra` : ''}${d.prove.length ? ` e ${d.prove.length} prove sul campo` : ''}.`;
const symLabSpeech = (d) => symRecapTxt(`${d.title ? `Il lavoro è pronto: «${d.title}». ` : ''}${d.relazione?.voce || symLabTold(d)}`);
// segni che il PDF non sa scrivere (o scrive senza accento): per una lingua inventata fa differenza
const symLabLost = (md) => { const s = new Set(); for (const ch of symPdfTxt(symLabPlain(md))) if (ch.codePointAt(0) > 255 && !WINANSI[ch]) s.add(ch); return [...s]; };
const symLabPlain = (md) => String(md).replace(/[\u2010\u2011]/g, '-').replace(/\u200b/g, '');
const symLabWon = (J) => J.vince === 'gruppo' ? 'Meglio il gruppo' : J.vince === 'solo' ? 'Meglio l\'IA da sola' : 'Pari';
function symLabHtml(d) {
  const E = symEsc, J = d.giudizio, R = d.relazione, lost = symLabLost(d.opera), body = d.opera.replace(/^\s*#\s+.+\n+/, '');
  return `<h3>🎁 ${E(d.title)} <small>Creato insieme da ${E(d.gente.map(p => p.first).join(', '))}${d.n ? ` · ${d.n} contributi` : ''}${d.mins ? ` · ${d.mins} min` : ''}${d.arch ? ` · ${E(symArchDate(d.t))}` : ''}</small></h3>` +
    `<div class="sym-lab-acts"><button type="button" class="sym-btn" data-lab="copy">📋 Copia</button><button type="button" class="sym-btn" data-lab="docx">📘 Word</button><button type="button" class="sym-btn" data-lab="html">🌐 Pagina web</button><button type="button" class="sym-btn" data-lab="md">📝 Markdown</button></div>` +
    (d.grezza ? '<p class="sym-rc-stale">Il redattore non ha risposto: queste sono le parti montate così come sono.</p>' : '') +
    (lost.length > 1 ? `<p class="sym-rc-stale">Nel PDF alcuni segni (${E(lost.slice(0, 6).join(' '))}) vengono semplificati: per averli esatti usa Word o la pagina web.</p>` : '') +
    (!d.arch && sym.setup.gh !== false && symGhOn() && symGh.err ? `<p class="sym-rc-stale">GitHub: ${E(symGh.err)}. <button type="button" class="sym-btn" data-lab="gh">☁️ Riprova a salvare</button></p>` : '') +
    `<article class="sym-lab-opera sym-lab-md">${symLabMd(body)}</article>` +
    (d.arch ? '' : '<form class="sym-lab-ref" data-lab="ref"><input type="text" maxlength="600" placeholder="Che cosa vuoi cambiare o aggiungere?" aria-label="Che cosa vuoi cambiare o aggiungere?"><button type="submit" class="sym-btn">🪄 Rimettili al lavoro</button></form>') +
    `<h4>🛠️ Che cosa hanno fatto</h4>${symLabTold(d).split(/\n+/).filter(Boolean).map(x => `<p>${E(x)}</p>`).join('')}` +
    (R ? `<h4>✨ Che cosa è emerso dal gruppo</h4>${R.emerso.length ? R.emerso.map(x => `<div class="sym-lab-em"><p><b>${E(x.cosa)}</b></p>${x.da.length ? `<p class="sym-lab-da">${x.da.map(n => { const p = d.gente.find(q => q.first === n); return `<span style="--c:${E(p?.color || '#888')}">${E(p ? `${p.emoji} ${n}` : n)}</span>`; }).join(' × ')}</p>` : ''}${x.perche ? `<p><small>${E(x.perche)}</small></p>` : ''}</div>`).join('') : '<p class="sym-muted">Niente che non fosse già in un\'idea di partenza: questa volta il gruppo ha sommato, non inventato.</p>'}` : '') +
    (J ? `<h4>⚖️ Confronto con un'IA da sola <span class="sym-rc-vote${J.vince === 'gruppo' ? '' : ' no'}">${symLabWon(J)}</span></h4><div class="sym-lab-md"><div class="sym-lab-tw"><table><tr><th>Criterio</th><th>Gruppo</th><th>IA da sola</th></tr>${J.righe.map(r => `<tr><td>${E(r.nome)}</td><td>${symLabNum(r.g)}</td><td>${symLabNum(r.s)}</td></tr>`).join('')}<tr><th>Media</th><th>${symLabNum(J.gruppo)}</th><th>${symLabNum(J.solo)}</th></tr></table></div></div>` +
      `${J.forteG ? `<p><b>Il punto forte del gruppo.</b> ${E(J.forteG)}</p>` : ''}${J.deboleG ? `<p><b>Il punto debole.</b> ${E(J.deboleG)}</p>` : ''}${d.riprovato ? '<p>Al primo confronto aveva vinto l\'IA da sola: il gruppo ha riscritto l\'opera sulle critiche ricevute.</p>' : ''}` +
      `<p class="sym-muted"><small>Il giudice ha letto i due testi senza sapere di chi fossero, ma è un modello anche lui: prendilo come un parere, non come una misura.</small></p>` : '') +
    (R?.limiti.length ? `<h4>🚧 Limiti da sapere</h4><ul>${R.limiti.map(x => `<li>${E(x)}</li>`).join('')}</ul>` : '') +
    `<details class="sym-rc-story"><summary>Come è nato, passo per passo</summary>${d.semi.length ? `<h4>🌱 Idee di partenza</h4>${d.semi.map(x => `<p><b>${E(x.chi)}: ${E(x.titolo)}.</b> ${E(x.idea)}</p>`).join('')}` : ''}` +
      `${d.innesti.length ? `<h4>🌿 Idee nate dall'incontro</h4>${d.innesti.map(x => `<p${x.titolo === d.scelta ? ' class="sym-rc-idea"' : ''}><b>${E([x.chi, ...x.con].join(' × '))}: ${E(x.titolo)}</b>${x.titolo === d.scelta ? ' <i class="sym-tag idea">scelta dal voto</i>' : ''}<br>${E(x.idea)}</p>`).join('')}` : ''}` +
      `${d.parti.length ? `<h4>🧱 Le parti</h4><p>${d.parti.map((p, i) => `${i + 1}. ${E(p.titolo)} (${E(p.chi)}${p.corretta ? ', corretta dopo la prova' : ''})`).join('; ')}.</p>` : ''}${d.prove.length ? `<h4>🧪 Le prove</h4>${d.prove.map(p => `<p><b>${E(p.chi)}</b>${p.esito ? `, esito: ${E(p.esito)}` : ''}. ${E(p.prova)}${p.sorpresa ? ` <i>Sorpresa: ${E(p.sorpresa)}</i>` : ''}</p>`).join('')}` : ''}</details>` +
    (d.base ? `<details class="sym-rc-story"><summary>Che cosa aveva fatto l'IA da sola</summary><div class="sym-lab-md">${symLabMd(d.base)}</div></details>` : '');
}
// si ridisegna solo se è cambiato qualcosa: la lettura ad alta voce non deve cancellare quello che stai scrivendo o chiudere i riquadri aperti
function symLabShow(d) {
  const box = symEl('symRecapBody'), html = symLabHtml(d), was = box.querySelector('.sym-lab-opera') ? box.querySelector('.sym-lab-ref input')?.value : '';
  if (box.querySelector('.sym-lab-opera') && box.labHtml === html) return;
  box.innerHTML = box.labHtml = html;
  const i = box.querySelector('.sym-lab-ref input'); if (i && was) i.value = was;
}
// «come è nato» in Markdown: va in coda al PDF e nel file su GitHub, non nel prodotto da scaricare
function symLabStory(d) {
  const J = d.giudizio, R = d.relazione, one = (t) => String(t || '').replace(/\s*\n+\s*/g, ' ');
  return ['## Che cosa hanno fatto', '', one(symLabTold(d)), '', `**Al lavoro:** ${d.gente.map(p => `${p.name} (${p.role}${p.prov ? `, ${p.prov}` : ''})`).join(', ')}.`, '', `**Compito:** ${one(d.compito)}`, '', ...(d.modifiche.length ? [`**Modifiche chieste dopo:** ${d.modifiche.map(x => `«${one(x)}»`).join('; ')}`, ''] : []),
    ...(R?.emerso.length ? ['## Che cosa è emerso dal gruppo', '', ...R.emerso.map(x => `- **${one(x.cosa)}**${x.da.length ? ` (${x.da.join(' × ')})` : ''}${x.perche ? ` ${one(x.perche)}` : ''}`), ''] : []),
    ...(J ? ['## Confronto con un\'IA da sola', '', `**${symLabWon(J)}.** Un giudice (un altro modello, che non sapeva di chi fossero i testi) ha dato questi voti:`, '', '| Criterio | Gruppo | IA da sola |', '|---|---|---|', ...J.righe.map(r => `| ${one(r.nome).replace(/\|/g, '/')} | ${symLabNum(r.g)} | ${symLabNum(r.s)} |`), `| **Media** | **${symLabNum(J.gruppo)}** | **${symLabNum(J.solo)}** |`, '', ...(J.deboleG ? [`Punto debole del gruppo: ${one(J.deboleG)}`, ''] : []), ...(d.riprovato ? ['Al primo confronto aveva vinto l\'IA da sola: il gruppo ha riscritto l\'opera sulle critiche ricevute.', ''] : [])] : []),
    ...(R?.limiti.length ? ['## Limiti da sapere', '', ...R.limiti.map(x => '- ' + one(x)), ''] : []),
    ...(d.semi.length ? ['## Idee di partenza', '', ...d.semi.map(x => `- **${x.chi}: ${one(x.titolo)}.** ${one(x.idea)}`), ''] : []),
    ...(d.innesti.length ? ['## Idee nate dall\'incontro', '', ...d.innesti.map(x => `- **${[x.chi, ...x.con].join(' × ')}: ${one(x.titolo)}${x.titolo === d.scelta ? ' (scelta dal voto)' : ''}.** ${one(x.idea)}`), ''] : [])].join('\n');
}
const symLabFull = (d) => `${d.opera}\n\n---\n\n# Come è nato\n\n${symLabStory(d)}\n---\n*Creato con Kairos, simposio di esperti*\n`;
function symLabFile(ext, t = sym.t1, title = sym.title) {
  const D = new Date(t || Date.now()), p = (n) => String(n).padStart(2, '0');
  return `opera-${D.getFullYear()}-${p(D.getMonth() + 1)}-${p(D.getDate())}-${symNorm(title).split(' ').slice(0, 6).join('-') || 'simposio'}.${ext}`;
}

/* ---------- il PDF: l'opera, poi (da una pagina nuova) come è nata ---------- */
function symLabPdf(d, title) {
  const D = symPdfDoc(title), lost = symLabLost(d.opera);
  D.rect(0, D.PH - 8, D.PW, 8, SYM_ACC);
  D.para(title, { size: 23, base: 'b', lh: 1.2, after: 4 });
  D.para(`${new Date(d.t).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })} · creato insieme da ${d.gente.map(p => `${p.name} (${p.role})`).join(', ')}`, { size: 9, c: SYM_MUTED, after: 6 });
  D.line(D.M, D.y, D.M + D.W, D.y, SYM_LINE); D.gap(8);
  if (lost.length > 1) D.para('Alcuni segni del testo non esistono nei caratteri di questo PDF e sono semplificati: per averli esatti usa la versione Word o la pagina web.', { size: 8.5, base: 'i', c: SYM_MUTED, after: 8 });
  symLabPdfMd(D, d.opera.replace(/^\s*#\s+.+\n+/, ''));
  D.page(); D.para('Come è nato', { size: 20, base: 'b', after: 6 }); symLabPdfMd(D, symLabStory(d));
  return D.finish({ foot: `Kairos · «${title.slice(0, 60)}»` });
}
function symLabPdfMd(D, md) {
  const M = D.M, W = D.W;
  for (const b of mdBlocks(symLabPlain(md))) {
    if (b.t === 'h') { const size = [18, 15.5, 12.5, 11][Math.min(3, b.level - 1)]; D.need(size * 1.3 + 46); D.gap(b.level < 3 ? 10 : 6); D.para(mdPlain(b.text), { size, base: 'b', lh: 1.25, c: b.level < 3 ? SYM_ACC : SYM_INK, after: 4 }); }
    else if (b.t === 'p') D.para(b.text, { after: 6 });
    else if (b.t === 'li') { const x = M + b.depth * 14; if (b.ord) { D.need(15); const y0 = D.y; D.text(`${b.n}.`, x + 13, y0 - 11, 10.5, 'F2', SYM_ACC, 'right'); D.para(b.text, { x: x + 18, w: W - (x - M) - 18, after: 3 }); } else D.bullet(b.text, { x, w: W - (x - M) }); }
    else if (b.t === 'quote') D.box([{ t: b.text, base: 'i' }], { bg: '#f5f3fc', bar: SYM_ACC });
    else if (b.t === 'hr') { D.need(14); D.gap(6); D.line(M, D.y, M + W, D.y, SYM_LINE); D.gap(8); }
    else if (b.t === 'code') {
      const size = 9, lh = 12.5, cw = size * .6, max = Math.floor((W - 16) / cw);
      for (const ln of b.text.split('\n').flatMap(l => { l = l.replace(/\t/g, '  '); const o = []; do { o.push(l.slice(0, max)); l = l.slice(max); } while (l); return o; })) {
        D.need(lh); D.rect(M, D.y - lh, W, lh + .3, '#f3f1fa');
        for (const m of ln.matchAll(/\S+/g)) D.text(m[0], M + 8 + m.index * cw, D.y - 9, size, 'F5');   // parola per parola: gli allineamenti restano
        D.gap(lh);
      }
      D.gap(8);
    } else if (b.t === 'table') {
      const n = Math.max(...b.rows.map(r => r.length)), rows = b.rows.map(r => Array.from({ length: n }, (_, k) => r[k] || ''));
      if (n > 8 || rows.some(r => r.some(c => c.length > 900))) { rows.slice(1).forEach(r => D.para(r.map((c, k) => c && `**${rows[0][k] || k + 1}:** ${c}`).filter(Boolean).join(' · '), { size: 9.5 })); continue; }
      const len = Array.from({ length: n }, (_, k) => clamp(Math.max(...rows.map(r => Math.max(...mdPlain(r[k]).split(/\s+/).map(w => w.length * 1.6), Math.sqrt(mdPlain(r[k]).length) * 3.2))), 5, 40));
      D.gap(2); D.table(rows[0], rows.slice(1), len, { size: n > 5 ? 8 : 9 });
    }
  }
}

/* ---------- salvare: archivio dell'app, GitHub, file ---------- */
async function symLabSave(L) {
  const d = symLabPack(L), o = symArch.list.find(a => a.id === sym.t0), key = `${sym.gen}:${L.opera.length}`;
  const item = { id: sym.t0, kind: 'opera', t: d.t, title: sym.title, turn: L.n, name: L.pdfName, model: '', experts: d.gente.map(p => `${p.name} (${p.role})`), st: { mins: d.mins }, j: null, report: '', summary: symRecapTxt(d.relazione?.voce || symLabTold(d)),
    pdf: L.pdf, partial: false, thoughts: [], lab: d, seen: false, uri: '', gh: o?.gh || '', ghTodo: sym.setup.gh === false || !L.pdf ? null : symLabGhJob(d, sym.t0, sym.title, key), ghKey: key };
  try {
    await symArchTx('readwrite', s => s.put(item)); try { navigator.storage?.persist?.(); } catch {}
    const old = (await symArchLoad()).slice(SYM_ARCH_MAX);
    if (old.length) { await symArchTx('readwrite', s => old.forEach(a => s.delete(a.id))); await symArchLoad(); }
  } catch (e) { warn('laboratorio', 'salvataggio nell\'archivio non riuscito', e?.message || String(e)); }
}
// lo stesso lavoro, dopo una modifica, sovrascrive il suo file: il nome non cambia con il titolo
const symLabGhJob = (d, id, title, key) => ({ key, base: (sym.lab && sym.t0 === id && (sym.lab.ghBase ||= symGhBase(id, title))) || symGhBase(id, title), md: symLabFull(d), msg: `Opera del simposio: ${title}` });
function symLabGh(quiet = false) {
  const L = sym.lab; if (!symGhOn() || !L?.pdf) return Promise.resolve(null);
  const id = sym.t0, x = { id, blob: L.pdf, ...symLabGhJob(symLabPack(L), id, sym.title, `${sym.gen}:${L.opera.length}`) };
  return symGh.job = Promise.resolve(symGh.job).then(() => symGhSend(x, quiet));
}
async function symLabSaveAs(ext, d) {
  const name = symLabFile(ext, d.t, d.title);
  try {
    const blob = buildFile(name, d.opera);
    try { const r = await saveFile(name, blob, true); rememberSaved(r, blob); toast(`📄 Salvato ${r.where}: ${r.name}`); }
    catch (e) { if (e?.name === 'AbortError') return; fsDownload(name, blob); toast('📄 Scaricato: ' + name); }
  } catch (e) { toast(`Non sono riuscito a preparare il file: ${e?.message || e}`); }
}
async function symLabPdfClick() {   // «Scarica PDF» del lavoro appena finito
  const L = sym.lab; if (!L?.finale) return;
  try { L.pdf ||= symLabPdf(symLabPack(L), sym.title); L.pdfName ||= symLabFile('pdf'); } catch (e) { toast(`Non sono riuscito a preparare il PDF: ${e?.message || e}`); return; }
  const r = await symRepDownload(L.pdf, L.pdfName, true); if (r) toast(`📑 PDF salvato ${r.where}: ${r.name}`);
}
async function symLabAct(b) {
  const d = symLabData(), act = b.dataset.lab;
  if (act === 'open') return symRecapShow(false);
  if (act === 'gh') return symLabGh();
  if (!d) return;
  if (act === 'copy') { try { await navigator.clipboard.writeText(d.opera); toast('📋 Copiato'); } catch { toast('Non riesco a copiare: usa «📝 Markdown» per salvarlo.'); } return; }
  if (act === 'md' || act === 'docx' || act === 'html') return symLabSaveAs(act, d);
}
// «Esporta»: l'opera con tutto il lavoro che c'è dietro (anche a metà)
function symLabExport() {
  const L = sym.lab, d = symLabPack(L);
  const log = sym.log.map(l => l.kind === 'lab' ? `**${symById(l.id).name}** · ${SYM_LAB_STEPS[l.step][1]}${l.extra ? ' ' + l.extra : ''}${l.title ? ` · ${l.title}` : ''}\n\n${l.text.replace(/^(#+)\s/gm, '####$1 ').replace(/^#{7,}/gm, '######')}` : `**${l.kind === 'human' ? 'Dal pubblico' : 'Coordinatore'}:** ${l.text}`).join('\n\n');
  return `${L.opera ? symLabFull(d) : `# ${sym.title || 'Lavoro in corso'}\n\n${symLabStory(d)}`}\n\n# Tutto il lavoro\n\n${log}\n`;
}
const symLabReport = () => sym.lab?.opera ? `${sym.lab.opera}\n\n${symLabStory(symLabPack(sym.lab))}` : '';   // per la diretta

/* ---------- la schermata d'impostazione ---------- */
function symLabSetup() {
  const st = sym.setup, box = symEl('symSetup'), crea = symLabOn(); if (!symEl('symMode')) return;
  box.dataset.mode = crea ? 'crea' : 'discuti';
  document.querySelectorAll('#symMode [data-mode]').forEach(b => { const on = (b.dataset.mode === 'crea') === crea; b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on); });
  symEl('symDepth').value = SYM_LAB_DEPTH[st.depth] ? st.depth : 'normale'; symEl('symLabVoice').checked = st.labVoice !== false;
  symEl('symGo').textContent = crea ? '🛠️ Create insieme' : '🏛️ Apri il simposio';
  symEl('symRepModelLbl').textContent = crea ? 'Modello che scrive l\'opera finale' : 'Modello per il rapporto PDF';
  symEl('symRepModel').options[0].textContent = crea ? 'Automatico: il più capace che hai (consigliato)' : 'Automatico: Sonnet, oppure Opus se la discussione è complessa (consigliato)';
  const n = Math.max(2, st.seats.length), D = SYM_LAB_DEPTH[symEl('symDepth').value], P = Math.min(D.parti, Math.max(3, n)), op = 6 + n * (2 + D.inn) + P + Math.max(1, D.giri) * D.prove + D.giri * Math.ceil(P * .7), cv = 6 + n * 3 + Math.min(D.maxT, n * D.turni) + D.prove;
  const lo = Math.min(op, cv), hi = Math.max(op, cv);
  symEl('symLabHint').textContent = `Con ${n} esperti sono circa ${lo === hi ? lo : `${lo}-${hi}`} richieste al modello. Con esperti di discipline lontane, e divisi tra Claude e OpenAI, le idee si allontanano di più da quelle ovvie.`;
}
function symLabInit() {
  if (!symEl('symMode')) return;
  symEl('symLabEx').innerHTML = SYM_LAB_IDEAS.map(t => `<button type="button" class="sym-chip">${symEsc(t)}</button>`).join('');
  symEl('symLabEx').addEventListener('click', (ev) => { const b = ev.target.closest('.sym-chip'); if (!b) return; sym.setup.topic = symEl('symTopic').value = b.textContent; symSave(); symEl('symTopic').focus(); });
  symEl('symMode').addEventListener('click', (ev) => { const b = ev.target.closest('[data-mode]'); if (!b) return; sym.setup.mode = b.dataset.mode; symSave(); symRenderSetup(); });
  symEl('symMode').addEventListener('keydown', (ev) => { if (!/^Arrow/.test(ev.key)) return; ev.preventDefault(); sym.setup.mode = symLabOn() ? 'discuti' : 'crea'; symSave(); symRenderSetup(); symEl('symMode').querySelector('.on').focus(); });
  symEl('symDepth').addEventListener('change', (ev) => { sym.setup.depth = ev.target.value; symSave(); symLabSetup(); });
  symEl('symLabVoice').addEventListener('change', (ev) => { sym.setup.labVoice = ev.target.checked; symSave(); });
  symEl('symRecapBody').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-lab]'); if (b) symLabAct(b); });
  symEl('symRecapBody').addEventListener('submit', (ev) => { const f = ev.target.closest('form[data-lab]'); if (!f) return; ev.preventDefault(); symLabRefine(f.querySelector('input').value); });
  symEl('symObs').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-lab]'); if (b) symLabAct(b); });
}
/* «fai inventare agli esperti una lingua nuova», «chiedi agli esperti di progettare…», «avvia un simposio per creare…»:
   il compito, pronto per la casella (vuoto se la frase non chiede questo) */
const SYM_LAB_VERBS = [['cre', 'are'], ['invent', 'are'], ['progett', 'are'], ['costru', 'ire'], ['realizz', 'are'], ['scriv', 'ere'], ['compo', 'rre'], ['disegn', 'are'], ['ide', 'are'], ['elabor', 'are'], ['produ', 'rre'], ['svilupp', 'are']];
const SYM_LAB_VERB = `(?:(?:${SYM_LAB_VERBS.map(v => v[0]).join('|')})(?:are|ere|ire|rre|i|ino|ano|a|ca|cano|nga|ngano|isca|iscano|assero|essero|issero|cessero|nessero))`;
function symLabCommand(text) {
  const t = String(text || '').trim().replace(/^(?:ehi |ok |hey )?kairos[,\s]+/i, '').replace(/[.!]+$/, ''), who = '(?:miei\\s+|nostri\\s+)?esperti';
  const task = (v, rest) => { const k = SYM_LAB_VERBS.find(x => v.toLowerCase().startsWith(x[0])), s = `${k[0]}${k[1]} ${rest}`; return s.charAt(0).toUpperCase() + s.slice(1); };
  const m = new RegExp(`^(?:fai|fate|facciamo|fa')\\s+(${SYM_LAB_VERB})\\s+(?:a|ai|agli|dai|dagli)\\s+${who}\\s+(.+)$`, 'i').exec(t)
    || new RegExp(`^(?:vorrei|voglio)\\s+che\\s+(?:gli|i)\\s+${who}\\s+(?:mi\\s+)?(${SYM_LAB_VERB})\\s+(.+)$`, 'i').exec(t)
    || new RegExp(`^(?:avvia|apri|inizia|comincia|fai|fate|facciamo|usa|lancia|organizza|convoca|riunisci|chiedi|metti|vorrei|voglio)\\b.{0,40}?\\b(?:simposio|esperti)\\b(?!\\s+su).{0,30}?\\b(?:per|di|a|che)\\s+(?:mi\\s+)?(${SYM_LAB_VERB})\\s+(.+)$`, 'i').exec(t);
  return m ? task(m[1], m[2]) : '';
}
function symLabOpen(task) {   // dal comando: impostazione aperta, con il compito già scritto
  if (sym.on) { symOpen(); toast('Gli esperti stanno già lavorando: aspetta che finiscano o tocca «Ferma».'); return; }
  sym.setup.mode = 'crea'; sym.setup.topic = task.slice(0, 2000); symSave();
  symOpen(); if (sym.experts.length) symEl('symNew').click();   // quello di prima è nell'archivio
  toast(sym.setup.seats.length < 2 ? 'Scegli almeno due esperti, poi tocca «Create insieme».' : 'Controlla gli esperti e tocca «Create insieme».');
}
symLabInit();
