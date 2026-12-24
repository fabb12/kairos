/* Kairos — Simposio: il rapporto finale in PDF.
   File caricato da index.html dopo symposium.js (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- il rapporto del simposio (PDF) ----------
   Alla fine del simposio (o quando tocchi «⬇️ PDF») Kairos prepara un documento da leggere con calma:
   1) SINTESI: una richiesta al modello, di solito uno PIÙ CAPACE di quello che fa parlare gli esperti
      (Impostazioni del simposio → «Modello per il rapporto»), legge tutto il verbale e i numeri
      dell'Osservatorio e scrive il RACCONTO di che cosa è successo, in prosa, per chi non c'era (SYM_STORY_RULES).
      Poi, in breve: di cosa si è discusso, i punti salienti (evidenziando quelli NUOVI e INTERESSANTI), le idee nate
      dal confronto, chi ha portato cosa
      e soprattutto il VALORE AGGIUNTO del simposio (cosa si sa alla fine che all'inizio non si sapeva).
      Se il modello più capace non risponde si riprova con quello del simposio; se nemmeno quello, il PDF
      esce lo stesso con i soli numeri, il rapporto dell'osservatore e il verbale.
   2) NUMERI: le statistiche principali dell'Osservatorio (consenso, polarizzazione, conformismo, interruzioni,
      idee, alleanze, comportamenti emergenti) con i grafici disegnati nel PDF: clima nel tempo, posizioni sulla tesi, mappa
      delle relazioni.
   3) VERBALE completo in appendice.
   Il PDF è scritto a mano come quello di files.js (A4, Helvetica, testo WinAnsi), con colori e grafici vettoriali. */

const SYM_REP_STRONG = {   // il modello più capace di ogni fornitore: prima quelli trovati nell'elenco dei modelli
  // light: per le discussioni semplici basta un modello medio (Sonnet), più veloce e meno costoso
  anthropic: { prefer: [/^claude-opus-5-5$/, /^claude-opus-5$/, /^claude-sonnet-5-5$/, /^claude-opus/, /^claude-sonnet/], fallback: 'claude-opus-5-5',
    light: [/^claude-sonnet-5-5$/, /^claude-sonnet-5/, /^claude-sonnet/], lightFallback: 'claude-sonnet-5-5' },
  // OpenAI: Astra è il modello di punta (come Opus), Sol quello medio (come Sonnet), Terra e Luna i più leggeri
  openai: { prefer: [/^gpt-\d+(\.\d+)?-astra$/, /^gpt-5\.\d+$/, /^gpt-5$/, /^gpt-4\.1$/], fallback: 'gpt-6.3-astra',
    light: [/^gpt-\d+(\.\d+)?-sol$/, /^gpt-5\.\d+$/, /^gpt-4\.1$/], lightFallback: 'gpt-6.2-sol' },
  gemini: { prefer: [/^gemini-[\d.]+-pro$/, /^gemini-[\d.]+-pro/, /pro/], fallback: 'gemini-2.5-pro' },
  openrouter: { prefer: [/^anthropic\/claude-opus/, /^anthropic\/claude-sonnet/, /^openai\/gpt-5$/, /^openai\/gpt-4\.1$/], fallback: '',
    light: [/^anthropic\/claude-sonnet/], lightFallback: '' },
  groq: { prefer: [/llama-3\.3-70b/, /70b/], fallback: '' },
  mistral: { prefer: [/^mistral-large-latest$/, /large/], fallback: 'mistral-large-latest' }
};
const SYM_REP_KIND = {   // come si evidenziano i punti: [etichetta, colore]
  nuovo: ['NUOVO', '#0a9f7a'], interessante: ['INTERESSANTE', '#6d4aff'], controverso: ['CONTROVERSO', '#e0632a'], condiviso: ['CONDIVISO', '#2f7fd8']
};
const symRep = { busy: false, blob: null, name: '', key: '', j: null, model: '', err: '' };

// il modello di moderatore, osservatore e rapporto (quello delle impostazioni, o del fornitore disponibile)
const symMainModel = () => (typeof symSymModel === 'function' && symSymModel(sym.mainProv || S.preset)) || llmCfg(sym.mainProv || S.preset).model;

/* ---------- quale modello scrive il rapporto ----------
   Automatico: Sonnet per le discussioni semplici, Opus per quelle complesse (lunghe, con molti esperti,
   un documento da discutere, un problema da risolvere o un dibattito a fazioni, molti cambi d'idea e fenomeni). */
function symRepComplex() {
  const st = sym.setup, turns = sym.turn || (st.max >= 999 ? 30 : st.max || 0), n = sym.experts.length || st.seats?.length || 0;
  const ctx = (sym.ctx || st.ctx || '').length;
  const cambi = sym.events?.filter(x => x.kind === 'cambio').length || 0, phen = sym.phen?.length || 0;
  const pub = sym.log?.filter(l => l.kind === 'human').length || 0;
  const why = []; let score = 0;
  const add = (k, w) => { score += k; if (k) why.push(w); };
  add(turns >= 30 ? 2 : turns >= 18 ? 1 : 0, `${turns} interventi`);
  add(n >= 6 ? 2 : n >= 4 ? 1 : 0, `${n} esperti`);
  add(ctx > 6000 ? 2 : ctx ? 1 : 0, 'un documento da discutere');
  add(st.goal === 'problema' || st.goal === 'scontro' ? 1 : 0, (SYM_GOALS[st.goal]?.[0] || '').toLowerCase());
  add(cambi >= 3 ? 1 : 0, `${cambi} cambi d'idea`);
  add(phen >= 4 ? 1 : 0, `${phen} fenomeni emergenti`);
  add(pub >= 2 ? 1 : 0, 'interventi del pubblico');
  return { hard: score >= 4, score, why };
}
function symRepModel(given = null) {   // given: quanto è complesso il lavoro, se lo sa già chi chiama (js/symlab.js)
  const want = String(sym.setup.repModel || 'auto').trim();
  if (want === 'same' || !want) return { model: '', label: symMainModel() };
  if (want !== 'auto') return { model: want, label: want };
  const P = sym.mainProv || S.preset, cur = symMainModel();   // il fornitore di moderatore e rapporto, il modello del simposio
  const R = SYM_REP_STRONG[P]; if (!R) return { model: '', label: cur };
  let list = null;
  // l'elenco dei modelli salvato è quello del fornitore attivo: per un altro fornitore si usano i predefiniti
  if (P === S.preset) try { list = (typeof modelCache !== 'undefined' && modelCache) || store.get(modelKey(), null)?.list || null; } catch {}
  // a parità di regola, la versione più recente (gpt-6.3-astra prima di gpt-6.2-astra)
  const newest = (a, b) => b.id.localeCompare(a.id, 'en', { numeric: true });
  const find = (res, fb) => { if (!list?.length) return fb || ''; for (const re of res) { const m = list.filter(x => re.test(x.id)).sort(newest)[0]; if (m) return m.id; } return ''; };
  const cx = given || symRepComplex();
  if (R.light) {   // Sonnet o Opus secondo la complessità
    const pick = (cx.hard ? find(R.prefer, R.fallback) : find(R.light, R.lightFallback)) || find(R.prefer, R.fallback);
    const why = cx.hard ? `discussione complessa: ${cx.why.join(', ')}` : 'discussione semplice';
    if (!pick || pick === cur) return { model: '', label: cur, why };
    return { model: pick, label: pick, why };
  }
  const pick = find(R.prefer, R.fallback);
  // se il modello del simposio è già il più capace (o non c'è niente di meglio) si usa quello
  const rank = (id) => { const i = R.prefer.findIndex(re => re.test(id || '')); return i < 0 ? 99 : i; };
  if (!pick || pick === cur || rank(cur) <= rank(pick)) return { model: '', label: cur };
  return { model: pick, label: pick };
}

/* ---------- i numeri del simposio ---------- */
function symRepStats() {
  const h = sym.hist.filter(x => x.consenso != null), a = h[0] || {}, z = h[h.length - 1] || {};
  const cnt = (k) => sym.events.filter(x => x.kind === k).length;
  const exp = sym.log.filter(l => l.kind === 'exp');
  const moved = sym.experts.filter(e => e.pub.length > 1 && Math.abs(symCurPub(e) - e.pub[0].v) >= 1);
  const hidden = sym.experts.filter(e => symCurPub(e) != null && symCurPriv(e) != null && Math.abs(symCurPub(e) - symCurPriv(e)) >= 1);
  const cs = h.map(x => x.consenso);
  return {
    consenso0: a.consenso, consenso: z.consenso, polar0: a.polar, polar: z.polar, conform0: a.conform, conform: z.conform,
    cMin: cs.length ? Math.min(...cs) : null, cMax: cs.length ? Math.max(...cs) : null, media: z.media,
    ideas: cnt('idea'), riprese: cnt('ripresa'), cambi: cnt('cambio'), tagli: cnt('taglio'),
    moved, hidden, coal: symCoalitions(), phen: sym.phen.length, human: sym.log.filter(l => l.kind === 'human').length,
    comments: exp.reduce((n, l) => n + (l.bcDone || []).length, 0), words: exp.reduce((n, l) => n + String(l.text || '').split(/\s+/).filter(Boolean).length, 0),
    mins: sym.t0 ? Math.max(1, Math.round(((sym.t1 || Date.now()) - sym.t0 - sym.gap) / 60000)) : null
  };
}
const symRepSaid = (l) => l.cut && (l.say || l.sents)?.length ? (l.say || l.sents).map(s => s.text).join(' ') + '…' : String(l.text || '');
// il verbale completo per il modello (se è enorme si tengono inizio e fine)
function symRepTranscript(max = 90000) {
  const lines = sym.log.map(l => {
    if (l.kind === 'mod') return `[MODERATORE] ${l.text}`;
    if (l.kind === 'human') return `[PUBBLICO, dopo il ${symTurnLbl(l.turn)}] ${l.text}`;
    const e = symById(l.id), p = symNum(l.meta?.posizione), q = symNum(l.meta?.convinzione);
    const tag = [p != null ? symStance(p) : '', q != null && q !== p ? `in privato ${symStance(q)}` : '', l.phase === 'taglio' ? `interrompe ${symById(l.spec?.victim)?.first}` : '', l.cut ? `interrotto da ${symById(l.cutBy)?.first}` : '', l.phase === 'chiusura' ? 'ultime battute' : '', l.idea ? `idea nuova: ${l.idea}` : ''].filter(Boolean).join('; ');
    return `[${symTurnLbl(l.turn)}] ${e?.name} (${e?.role})${tag ? ` [${tag}]` : ''}: ${symRepSaid(l)}` + (l.bcDone || []).map(b => `\n   (commento di ${symById(b.id)?.first}: ${b.text})`).join('') + (l.thought ? `\n   (pensiero nascosto di ${e?.first}${l.thoughtOn != null && symById(l.thoughtOn) ? `, mentre parlava ${symById(l.thoughtOn).first}` : ''}: ${l.thought})` : '');
  });
  let t = lines.join('\n');
  if (t.length > max) t = t.slice(0, max * .45) + '\n[… parte centrale omessa per lunghezza …]\n' + t.slice(-max * .5);
  return t;
}

/* ---------- il racconto: che cosa è successo, spiegato a chi non c'era ----------
   È la parte principale del resoconto (campo «riassunto», un paragrafo per voce): prosa distesa, non un appello di nomi e
   citazioni. Si allunga con la discussione, ma si legge comunque in due o tre minuti. */
function symStoryWords() {
  const n = sym.turn;
  return n < 8 ? '130-200 parole in 2-3 paragrafi' : n < 16 ? '220-320 parole in 3-4 paragrafi' : n < 30 ? '320-450 parole in 4-5 paragrafi' : '400-550 parole in 5-6 paragrafi';
}
const SYM_STORY_RULES = 'Racconta come faresti a voce con un amico curioso che non c\'era: in ordine, al passato, con frasi complete e legate tra loro (perché, così, eppure, a quel punto), in modo che si capisca che una cosa succede PERCHÉ ne è successa un\'altra. ' +
  'Segui i 3-5 protagonisti che hanno davvero mosso la discussione e lascia fuori gli altri: non è l\'appello dei presenti. ' +
  'Ogni argomento va SPIEGATO, non nominato: che cosa sosteneva quella persona, con quale ragione o esempio, e che effetto ha avuto sugli altri. ' +
  'La prima volta che nomini qualcuno di\' chi è («Marta Riva, la biologa»), poi basta il nome. ' +
  'Autori, esperimenti, libri e leggi solo se servono a capire, e spiegati in mezza frase a chi non li conosce. ' +
  'Usa parole comuni. Niente frasi telegrafiche, etichette, elenchi, titoletti o numeri d\'intervento (scrivi «all\'inizio», «a metà», «verso la fine»). ' +
  'ESEMPIO DA NON SEGUIRE: «Marta cita gli alberi. Luca richiama Darwin. La svolta: Sara parla di funghi.» ' +
  'ESEMPIO GIUSTO: «Marta Riva, la biologa, era convinta che in un bosco ogni albero pensasse per sé, e per un po\' nessuno l\'ha contraddetta. Poi Sara Conti, l\'ecologa, ha raccontato che le radici si scambiano zuccheri attraverso i funghi, e a quel punto Marta ha dovuto ammettere che la sua idea reggeva solo a metà.» ';
// i paragrafi del racconto: elenco (come lo chiediamo ora) o testo unico (resoconti già in archivio)
const symStory = (j) => (Array.isArray(j?.riassunto) ? j.riassunto : String(j?.riassunto || '').split(/\n+/)).map(x => String(x ?? '').trim()).filter(Boolean);

/* ---------- la sintesi scritta dal modello ---------- */
async function symRepAsk(g) {
  const st = symRepStats();
  const people = sym.experts.map(e => `${e.name} (${e.role}, temperamento ${e.temper})`).join('; ');
  const sys = 'Sei un analista e redattore esperto: scrivi il rapporto finale di un simposio tra esperti di discipline diverse, per una persona che non l\'ha seguito e vuole capire che cosa è successo. Il cuore del rapporto è il RACCONTO (la voce "riassunto"): disteso, chiaro, si deve capire da solo. Tutte le altre voci sono di contorno e BREVI: solo le cose davvero importanti, senza ripetere lo stesso concetto in voci diverse. ' +
    'Sei preciso, concreto, mai generico: ogni affermazione si appoggia a ciò che è stato detto davvero (chi, quando). Scrivi in italiano. Rispondi SOLO con un oggetto JSON valido, senza altro testo e senza blocchi di codice. ' +
    'Le posizioni dei partecipanti descrivile sempre a parole, come farebbe una persona (a favore, contro, in bilico, convinto, dubbioso, con le sue ragioni): mai numeri o punteggi come +1, -2 o «posizione 0».' + SYM_NO_SIGLE +
    (sym.on ? ' ATTENZIONE: il simposio è ANCORA IN CORSO. Questo è un riassunto intermedio di quanto detto finora: non inventare una conclusione; il racconto si ferma al punto in cui siete; in "esito" scrivi a che punto è la discussione e dove sta andando, e in "valore_aggiunto" giudica il confronto fin qui.' : '');
  const mkAsk = (maxChars) => `TITOLO: ${sym.title}\nDOMANDA: ${sym.question || '–'}\nTESI IN ESAME: «${sym.thesis}»\nOBIETTIVO: ${SYM_GOALS[sym.setup.goal]?.[1] || ''}\nPARTECIPANTI: ${people}\n` +
    (sym.ctx ? `DOCUMENTO DISCUSSO: «${sym.ctxName}» (inizio: ${sym.ctx.slice(0, 3000).replace(/\s+/g, ' ')}…)\n` : '') +
    `\nNUMERI DELL'OSSERVATORIO:\n${symStatsText()}\nConsenso iniziale ${symPct(st.consenso0)}, finale ${symPct(st.consenso)}; polarizzazione iniziale ${symPct(st.polar0)}, finale ${symPct(st.polar)}. Idee nuove ${st.ideas}, idee riprese da altri ${st.riprese}, cambi d'idea ${st.cambi}, interruzioni ${st.tagli}.\n` +
    `FENOMENI EMERGENTI SEGNALATI: ${sym.phen.map(p => `al ${symTurnLbl(p.t)}, ${p.titolo}: ${p.descrizione}`).join(' | ') || 'nessuno'}\n` +
    (sym.report ? `RAPPORTO DELL'OSSERVATORE:\n${sym.report}\n` : '') +
    `\nVERBALE COMPLETO:\n${symRepTranscript(maxChars)}\n\n` +
    `SCHIERAMENTI ADESSO: ${symCampsText(true) || '–'}\n` +
    `LEGAMI DA SPIEGARE: ${symRelTop().map(p => `${symById(p.a).name} e ${symById(p.b).name} (${p.v < 0 ? 'scontro' : 'intesa'})`).join('; ') || 'nessuno'}\n` +
    'Scrivi il rapporto come JSON con ESATTAMENTE queste chiavi:\n' +
    '{"sintesi": "3-4 frasi scorrevoli, massimo 80 parole: qual era la domanda in parole semplici, su che cosa si sono scontrati e com\'è finita",\n' +
    ' "esito": "una frase netta sull\'esito, massimo 20 parole",\n' +
    ' "riassunto": ["primo paragrafo del racconto", "secondo paragrafo", "…"],\n' +
    ' "pensieri_nascosti": "1-2 frasi: la cosa più rivelatrice che qualcuno pensava senza dirla",\n' +
    ' "temi": [{"titolo": "max 6 parole", "sintesi": "1-2 frasi", "posizioni": [{"chi": "Nome", "tesi": "max 12 parole"}]}],\n' +
    ' "punti": [{"testo": "il punto, 1 frase", "tipo": "nuovo|interessante|controverso|condiviso", "chi": ["Nome"], "turno": 12, "perche": "perché conta, max 12 parole"}],\n' +
    ' "idee_nuove": [{"idea": "l\'idea, 1 frase", "origine": "chi l\'ha lanciata e chi l\'ha ripresa, max 15 parole", "chi": ["Nome"]}],\n' +
    ' "contributi": [{"chi": "Nome", "apporto": "cosa ha portato di specifico, max 15 parole", "citazione": "una sua frase breve e significativa"}],\n' +
    ' "legami": [{"chi": ["Nome", "Nome"], "perche": "completa la frase «si sono scontrati perché…» o «si sono dati ragione perché…», max 20 parole, chiara anche per chi non c\'era"}],\n' +
    ' "valore_aggiunto": {"giudizio": "1-2 frasi oneste: cosa ha prodotto il confronto che un esperto da solo non avrebbe prodotto", "prima": "cosa si pensava all\'inizio, 1 frase", "dopo": "cosa si pensa alla fine, 1 frase", "voto": 7, "motivazione_voto": "max 15 parole"},\n' +
    ' "domande_aperte": ["la domanda più importante rimasta aperta"]}\n' +
    `COME SCRIVERE IL RACCONTO ("riassunto"), la parte più importante: ${symStoryWords()}, un elemento dell'elenco per paragrafo. In ordine: la domanda in parole semplici e come la pensavano all'inizio; chi ha messo in crisi quell'idea e come gli hanno risposto; il momento in cui qualcosa è cambiato, e perché; come si sono lasciati e che cosa resta in sospeso. ` + SYM_STORY_RULES + 'Metti una o due battute dette davvero, quelle che hanno contato.\n' +
    'Regole per le altre voci: "punti" da 3 a 5, solo i più importanti e in ordine di importanza; marca "nuovo" SOLO ciò che è emerso durante la discussione e non era ovvio all\'inizio, "interessante" ciò che sorprende o illumina; "temi" al massimo 3, con le sole posizioni che contano; "idee_nuove" al massimo 2, nate davvero dal confronto (anche 0); "domande_aperte" al massimo 2; un elemento di "contributi" per ogni partecipante; un elemento di "legami" per ogni coppia in LEGAMI DA SPIEGARE, nessun\'altra; "voto" da 1 a 10 sul valore del confronto. ' +
    'Usa i nomi propri dei partecipanti. Dentro i testi le citazioni vanno tra « », mai tra virgolette doppie; niente markdown, niente emoji.';
  const pick = symRepModel();
  dbg('simposio', 'rapporto: modello scelto', { modello: pick.label, perché: pick.why || '' });
  /* più tentativi, dal più ricco al più leggero: una risposta lunga può interrompersi a metà (rete del telefono che cambia,
     schermo spento, fornitore lento) e allora si riprova con meno ragionamento, poi con il modello del simposio e un verbale più corto */
  const tries = [
    ...(pick.model ? [{ m: pick.model, effort: 'medium', max: 90000 }, { m: pick.model, max: 60000 }] : []),
    { m: '', max: 60000 }, { m: '', max: 30000, wait: true }
  ];
  let skip = '';
  for (const t of tries) {
    const m = t.m;
    if (skip && skip === m) continue;   // modello che non esiste o non è disponibile: si passa al successivo
    if (t.wait) await symRepNet(g);
    if (g !== sym.gen) return null;
    const ctrl = new AbortController(); sym.ctrl.add(ctrl);
    try {
      symStatus(`📑 Scrivo il resoconto con ${m || symMainModel()}…`);
      const raw = await callLLM([{ role: 'user', content: mkAsk(t.max) }], { system: sys, maxTokens: 8000, signal: ctrl.signal, prov: sym.mainProv || undefined, model: m || symMainModel() || undefined, effort: t.effort, onDelta: () => {} });
      if (g !== sym.gen) return null;
      // se la risposta è stata tagliata a metà si salva la parte completa (sintesi e riassunto vengono per primi)
      const j = symJson(raw) || symJsonRepair(raw);
      if (j && (j.sintesi || j.punti)) { symRep.model = m || symMainModel(); dbg('simposio', 'rapporto PDF: sintesi pronta', { modello: symRep.model }); return symTurnFixDeep(j); }
      warn('simposio', 'rapporto PDF: risposta non leggibile', `${m || symMainModel()}: ${String(raw || '').slice(0, 160)}`);
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      const k = errKind(err);
      warn('simposio', `rapporto PDF: ${m || symMainModel()} non risponde (${k})`, netMsg(err));
      symRep.err = k === 'network' ? 'la connessione con il modello si è interrotta' : k === 'config' ? `${m || symMainModel()} non ha accettato la richiesta: ${String(netMsg(err) || '').replace(/\s+/g, ' ').slice(0, 140)}` : k === 'rate' ? 'il fornitore chiede di aspettare un po\'' : k === 'server' ? 'il server del modello ha dato un errore' : k === 'timeout' ? 'il modello ci ha messo troppo' : netMsg(err);
      if (k === 'config') skip = m;
      else if (k === 'network' || k === 'server' || k === 'rate' || k === 'timeout') await symRepNet(g, k === 'rate' ? 15000 : 4000);
    } finally { sym.ctrl.delete(ctrl); }
  }
  // la sintesi completa non è riuscita: almeno il riassunto, con una richiesta breve e leggera; tra un minuto si riprova
  // anche la sintesi completa (un errore passeggero del server delle chiavi, per esempio mentre si cambiano le variabili)
  if (g === sym.gen && !sym.on) setTimeout(() => { if (g === sym.gen) symRepRetryAuto(); }, 60000);
  return g === sym.gen ? symRepLite(g) : null;
}
// riassunto di riserva: testo semplice, verbale accorciato, poche parole in uscita (passa anche con una rete debole)
async function symRepLite(g) {
  const people = sym.experts.map(e => `${e.name} (${e.role})`).join('; ');
  const sys = 'Riassumi in italiano una discussione tra esperti per una persona che non l\'ha seguita. Testo semplice, niente markdown, niente elenchi, niente emoji. ' +
    'Le posizioni descrivile a parole (a favore, contro, in bilico, con le ragioni), mai con numeri o punteggi. ' + SYM_STORY_RULES + SYM_NO_SIGLE;
  const ask = `TITOLO: ${sym.title}\nTESI IN ESAME: «${sym.thesis}»\nPARTECIPANTI: ${people}\nCOME SI SCHIERANO: ${symCampsText(true) || '–'}\n` +
    (sym.summary ? `NOTA DELL'OSSERVATORE: ${sym.summary}\n` : '') + `\nVERBALE:\n${symRepTranscript(24000)}\n\n` +
    'Rispondi esattamente in questo formato:\nRIASSUNTO: un racconto di 6-8 frasi, massimo 170 parole: qual era la domanda, su che cosa si sono scontrati e perché, che cosa ha fatto cambiare le cose, dove si è arrivati.\nESITO: una frase netta.';
  for (let i = 0; i < 2; i++) {
    const ctrl = new AbortController(); sym.ctrl.add(ctrl);
    try {
      symStatus('📑 Scrivo almeno il riassunto…');
      const raw = String(await callLLM([{ role: 'user', content: ask }], { system: sys, maxTokens: 1600, signal: ctrl.signal, prov: sym.mainProv || undefined, model: symMainModel() || undefined }) || '');
      if (g !== sym.gen) return null;
      const sintesi = (raw.match(/RIASSUNTO\s*:\s*([\s\S]*?)(?:\n\s*ESITO\s*:|$)/i)?.[1] || raw.replace(/ESITO\s*:[\s\S]*$/i, '')).replace(/\s+/g, ' ').trim();
      const esito = (raw.match(/ESITO\s*:\s*([\s\S]*)$/i)?.[1] || '').replace(/\s+/g, ' ').trim();
      if (sintesi.length > 40) { symRep.model = symMainModel(); dbg('simposio', 'riassunto di riserva pronto'); return { sintesi: symTurnFix(sintesi), esito: symTurnFix(esito), lite: true }; }
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      warn('simposio', 'riassunto di riserva non riuscito', netMsg(err));
      await symRepNet(g, 4000);
    } finally { sym.ctrl.delete(ctrl); }
  }
  return null;
}
// prima di riprovare: una pausa, e se il telefono è offline si aspetta che torni la rete (al massimo un minuto)
async function symRepNet(g, ms = 3000) {
  await new Promise(r => setTimeout(r, ms));
  // nel browser una pagina nascosta (app in secondo piano, schermo spento) viene congelata e la risposta lunga si interrompe:
  // si riprova quando torni nell'app (nell'app Android il servizio in primo piano la tiene sveglia)
  if (document.hidden && !window.KAIROS_APP && g === sym.gen) {
    dbg('simposio', 'rapporto PDF: pagina nascosta, riprovo quando torni nell\'app');
    await new Promise(r => { const t = setTimeout(r, 30 * 60e3), f = () => { if (!document.hidden) { clearTimeout(t); removeEventListener('visibilitychange', f); setTimeout(r, 800); } }; addEventListener('visibilitychange', f); });
  }
  if (navigator.onLine !== false || g !== sym.gen) return;
  await new Promise(r => { const t = setTimeout(r, 60000); addEventListener('online', () => { clearTimeout(t); setTimeout(r, 1500); }, { once: true }); });
}

/* ---------- il PDF: pagine, testo con stili e colori, riquadri, grafici ---------- */
// i caratteri che Helvetica (WinAnsi) non ha: frecce e simboli diventano testo, le emoji spariscono
const SYM_PDF_SUB = { '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '≥': '>=', '≤': '<=', '≈': '~', '−': '-', '✓': 'v', '✔': 'v', '★': '*', '′': "'", '″': '"', '\u00a0': ' ', '\u202f': ' ', '\u2009': ' ' };
const symPdfTxt = (t) => String(t ?? '').replace(/[→←↔⇒≥≤≈−✓✔★′″\u00a0\u202f\u2009]/g, c => SYM_PDF_SUB[c]).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/[ \t]{2,}/g, ' ').trim();
const symHex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); const n = m ? parseInt(m[1], 16) : 0x1d1d24; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => v.toFixed(3)).join(' '); };
const symMix = (c, k) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || '#888888'), n = parseInt(m[1], 16); return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join(''); };
const SYM_INK = '#1d1d24', SYM_MUTED = '#6b6b78', SYM_ACC = '#6d4aff', SYM_LINE = '#d9d6e6';

function symPdfDoc(docTitle) {
  const PW = 595.28, PH = 841.89, M = 50, W = PW - 2 * M, TOP = PH - 56, BOT = 58;
  const pages = []; let ops = null, y = TOP;
  const f = (n) => (+n).toFixed(2);
  const page = () => { ops = []; pages.push(ops); y = TOP; };
  page();
  const need = (h) => { if (y - h < BOT) { page(); return true; } return false; };
  const fill = (c) => `${symHex(c)} rg`, stroke = (c) => `${symHex(c)} RG`;
  const rect = (x, y0, w, h, c) => ops.push(`${fill(c)} ${f(x)} ${f(y0)} ${f(w)} ${f(h)} re f`);
  const rrect = (x, y0, w, h, r, c) => {   // rettangolo con gli angoli arrotondati
    r = Math.min(r, h / 2, w / 2); const k = r * .5523;
    ops.push(`${fill(c)} ${f(x + r)} ${f(y0)} m ${f(x + w - r)} ${f(y0)} l ${f(x + w - r + k)} ${f(y0)} ${f(x + w)} ${f(y0 + r - k)} ${f(x + w)} ${f(y0 + r)} c ` +
      `${f(x + w)} ${f(y0 + h - r)} l ${f(x + w)} ${f(y0 + h - r + k)} ${f(x + w - r + k)} ${f(y0 + h)} ${f(x + w - r)} ${f(y0 + h)} c ${f(x + r)} ${f(y0 + h)} l ` +
      `${f(x + r - k)} ${f(y0 + h)} ${f(x)} ${f(y0 + h - r + k)} ${f(x)} ${f(y0 + h - r)} c ${f(x)} ${f(y0 + r)} l ${f(x)} ${f(y0 + r - k)} ${f(x + r - k)} ${f(y0)} ${f(x + r)} ${f(y0)} c f`);
  };
  const line = (x1, y1, x2, y2, c, w = .8, dash = false) => ops.push(`${stroke(c)} ${f(w)} w ${dash ? '[3 2] 0 d ' : ''}${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S${dash ? ' [] 0 d' : ''}`);
  const poly = (pts, c, w = 1.4, dash = false) => { if (pts.length < 2) return; ops.push(`${stroke(c)} ${f(w)} w 1 J 1 j ${dash ? '[4 2.5] 0 d ' : ''}${pts.map((p, i) => `${f(p[0])} ${f(p[1])} ${i ? 'l' : 'm'}`).join(' ')} S${dash ? ' [] 0 d' : ''} 0 J 0 j`); };
  const circle = (cx, cy, r, c, mode = 'f', lw = 1, sc = c) => {
    const k = r * .5523;
    ops.push(`${mode === 'f' ? fill(c) : mode === 'B' ? fill(c) + ' ' + stroke(sc) : stroke(c)} ${f(lw)} w ${f(cx + r)} ${f(cy)} m ${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c ` +
      `${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)} c ${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c ` +
      `${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)} c ${mode}`);
  };
  const diamond = (cx, cy, r, c) => ops.push(`${stroke(c)} 1.2 w ${f(cx)} ${f(cy + r)} m ${f(cx + r)} ${f(cy)} l ${f(cx)} ${f(cy - r)} l ${f(cx - r)} ${f(cy)} l h S`);
  const tw = (s, size, font = 'F1') => pdfWidth(symPdfTxt(s), font, size);
  const text = (s, x, yy, size, font = 'F1', c = SYM_INK, align = 'left') => {
    s = symPdfTxt(s); if (!s) return;
    const w = pdfWidth(s, font, size), xx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ops.push(`BT ${fill(c)} /${font} ${f(size)} Tf ${f(xx)} ${f(yy)} Td ${pdfStr(s)} Tj ET`);
  };
  // testo con stili misti (pezzi di mdInline) → righe che stanno nella larghezza
  const fontOf = (r, base) => r.code ? 'F5' : (r.b || base === 'b') && (r.i || base === 'i') ? 'F4' : (r.b || base === 'b') ? 'F2' : (r.i || base === 'i') ? 'F3' : 'F1';
  const runsOf = (t) => Array.isArray(t) ? t : mdInline(symPdfTxt(t));
  const lay = (t, size, width, base = '', first = 0) => {
    const words = [];
    for (const r of runsOf(t)) for (const part of symPdfTxt(r.text) ? String(r.text).split(/(\s+)/) : []) if (part) words.push({ text: symPdfTxt(part) || ' ', font: fontOf(r, base), space: /^\s+$/.test(part), c: r.c });
    const lines = []; let cur = [], lw = 0;
    const room = () => width - (lines.length ? 0 : first);
    const push = () => { while (cur.length && cur[cur.length - 1].space) cur.pop(); lines.push(cur); cur = []; lw = 0; };
    for (const w of words) {
      const ww = pdfWidth(w.space ? ' ' : w.text, w.font, size);
      if (w.space && !cur.length) continue;
      if (!w.space && lw + ww > room() && cur.length) push();
      if (!w.space && ww > room()) {   // parola più lunga della riga
        let chunk = '';
        for (const ch of w.text) { if (pdfWidth(chunk + ch, w.font, size) > room() - lw && chunk) { cur.push({ ...w, text: chunk, w: pdfWidth(chunk, w.font, size) }); push(); chunk = ''; } chunk += ch; }
        const cw = pdfWidth(chunk, w.font, size); cur.push({ ...w, text: chunk, w: cw }); lw += cw; continue;
      }
      cur.push({ ...w, w: ww }); lw += ww;
    }
    if (cur.length || !lines.length) push();
    return lines;
  };
  // disegna righe già impaginate; brk: può andare a pagina nuova tra una riga e l'altra
  const draw = (lines, x, size, lh, c = SYM_INK, brk = true, first = 0) => {
    lines.forEach((ln, k) => {
      if (brk) need(lh);
      y -= lh;
      let xx = x + (k ? 0 : first); const base = y + (lh - size) / 2 + size * .2;
      for (const w of ln) { if (!w.space) ops.push(`BT ${fill(w.c || c)} /${w.font} ${f(size)} Tf ${f(xx)} ${f(base)} Td ${pdfStr(w.text)} Tj ET`); xx += w.w; }
    });
  };
  const para = (t, o = {}) => {
    const size = o.size || 10.5, lh = size * (o.lh || 1.42), x = o.x ?? M, width = o.w ?? W - (x - M);
    draw(lay(t, size, width, o.base || ''), x, size, lh, o.c || SYM_INK);
    y -= o.after ?? 5;
  };
  const bullet = (t, o = {}) => {
    const size = o.size || 10.5, lh = size * 1.42, x = (o.x ?? M) + 14, width = (o.w ?? W) - 14;
    const lines = lay(t, size, width, o.base || '');
    need(lh); circle(x - 8, y - lh / 2 - .5, 1.8, o.dot || SYM_ACC);
    draw(lines, x, size, lh, o.c || SYM_INK);
    y -= o.after ?? 3;
  };
  const gap = (h) => { y -= h; };
  const h1 = (t, sub) => {
    need(140); y -= 16;   // il titolo non resta da solo in fondo alla pagina
    rect(M, y - 22, 4, 22, SYM_ACC);
    text(t, M + 12, y - 16, 16, 'F2', SYM_INK);
    y -= 24;
    if (sub) { para(sub, { size: 9.5, c: SYM_MUTED, x: M + 12, after: 2 }); }
    y -= 8;
  };
  const h2 = (t, c = SYM_INK, keep = 0) => { need(60 + keep); y -= 8; text(t, M, y - 12, 12, 'F2', c); y -= 18; };
  // riquadro: righe misurate prima, così lo sfondo sta dietro al testo (se è più alto di una pagina, niente sfondo)
  const box = (items, o = {}) => {
    const pad = o.pad ?? 10, x = o.x ?? M, w = o.w ?? W, inner = w - 2 * pad - (o.bar ? 4 : 0);
    const L = items.map(it => { const size = it.size || 10.5, first = it.badge ? tw(it.badge[0], 7.2, 'F2') + 14 : 0; return { ...it, size, lh: size * (it.lh || 1.4), first, lines: lay(it.t, size, inner, it.base || '', first) }; });
    const h = L.reduce((s, it) => s + it.lines.length * it.lh + (it.gap ?? 4), 0) + 2 * pad - 4;
    const fits = h < TOP - BOT - 10;
    if (fits) need(h + 4);
    const top = y;
    if (fits) { if (o.bg) rrect(x, top - h, w, h, o.r ?? 5, o.bg); if (o.bar) rect(x, top - h, 4, h, o.bar); }
    y -= pad;
    for (const it of L) {
      const xx = x + pad + (o.bar ? 4 : 0);
      if (it.badge) { const bw = tw(it.badge[0], 7.2, 'F2') + 9; rrect(xx, y - it.lh + (it.lh - 11) / 2, bw, 11, 3, it.badge[1]); text(it.badge[0], xx + 4.5, y - it.lh + (it.lh - 11) / 2 + 3.2, 7.2, 'F2', '#ffffff'); }
      draw(it.lines, xx, it.size, it.lh, it.c || SYM_INK, !fits, it.first);
      y -= it.gap ?? 4;
    }
    y = fits ? top - h : y - pad;
    y -= o.after ?? 8;
  };
  // tabella con le righe che vanno a capo; head: intestazione ripetuta a ogni pagina
  const table = (head, rows, widths, o = {}) => {
    const size = o.size || 9, lh = size * 1.32, tot = widths.reduce((a, b) => a + b, 0), cw = widths.map(v => v / tot * W);
    const row = (r, k, isHead) => {
      const L = r.map((c, j) => lay(typeof c === 'object' && !Array.isArray(c) ? c.t : c, size, cw[j] - 8 - (c?.dot ? 9 : 0), isHead ? 'b' : (c?.base || '')));
      const rh = Math.max(...L.map(l => l.length)) * lh + 6;
      if (need(rh) && !isHead && head) row(head, -1, true);
      const top = y;
      if (isHead) rect(M, top - rh, W, rh, '#efecfa'); else if (k % 2) rect(M, top - rh, W, rh, '#faf9fd');
      let x = M;
      r.forEach((c, j) => {
        y = top - 3;
        if (c?.dot) circle(x + 7, top - 3 - lh / 2, 3, c.dot);
        draw(L[j], x + 4 + (c?.dot ? 9 : 0), size, lh, c?.c || (isHead ? SYM_INK : SYM_INK), false);
        x += cw[j];
      });
      line(M, top - rh, M + W, top - rh, SYM_LINE, .5);
      y = top - rh;
    };
    if (head) { need(lh * 3 + 12); row(head, -1, true); }
    rows.forEach((r, k) => row(r, k, false));
    y -= o.after ?? 10;
  };
  // riquadri con i numeri grandi
  const tiles = (list, o = {}) => {
    const n = list.length, g = 8, tw0 = (W - g * (n - 1)) / n, h = o.h || 58;
    need(h + 6); const top = y;
    list.forEach((t, i) => {
      const x = M + i * (tw0 + g);
      rrect(x, top - h, tw0, h, 6, t.bg || '#f3f1fb');
      text(t.label, x + 8, top - 14, 7.6, 'F2', SYM_MUTED);
      text(t.value, x + 8, top - 36, o.big || 18, 'F2', t.c || SYM_INK);
      let sub = symPdfTxt(t.sub || '');
      while (sub && tw(sub, 7.4) > tw0 - 14) sub = sub.slice(0, -2).trimEnd() + '…';
      if (sub) text(sub, x + 8, top - 49, 7.4, 'F1', SYM_MUTED);
    });
    y = top - h - (o.after ?? 10);
  };
  const pageCount = () => pages.length;
  // fine: intestazioni, piè di pagina e oggetti del PDF
  const finish = (meta = {}) => {
    const fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Courier'];
    const objs = [], n = pages.length, first = 3 + fonts.length;
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');
    objs.push(`<< /Type /Pages /Kids [${pages.map((_, k) => `${first + 2 * k} 0 R`).join(' ')}] /Count ${n} >>`);
    for (const fo of fonts) objs.push(`<< /Type /Font /Subtype /Type1 /BaseFont /${fo} /Encoding /WinAnsiEncoding >>`);
    const res = `<< /Font << ${fonts.map((_, k) => `/F${k + 1} ${3 + k} 0 R`).join(' ')} >> >>`;
    pages.forEach((p, k) => {
      ops = [];
      if (k) { text(docTitle.length > 80 ? docTitle.slice(0, 78) + '…' : docTitle, M, PH - 34, 8, 'F1', SYM_MUTED); line(M, PH - 40, PW - M, PH - 40, SYM_LINE, .5); }
      line(M, 42, PW - M, 42, SYM_LINE, .5);
      text(meta.foot || 'Kairos · Rapporto del simposio', M, 30, 7.8, 'F1', SYM_MUTED);
      text(`${k + 1} / ${n}`, PW - M, 30, 7.8, 'F1', SYM_MUTED, 'right');
      const stream = p.join('\n') + '\n' + ops.join('\n');
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources ${res} /Contents ${first + 2 * k + 1} 0 R >>`);
      objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    });
    objs.push(`<< /Title ${pdfStr(symPdfTxt(docTitle))} /Producer (Kairos) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}) >>`);
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const xref = [];
    objs.forEach((o, k) => { xref.push(out.length); out += `${k + 1} 0 obj\n${o}\nendobj\n`; });
    const xs = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + xref.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xs}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length); for (let k = 0; k < out.length; k++) bytes[k] = out.charCodeAt(k) & 255;
    return new Blob([bytes], { type: 'application/pdf' });
  };
  return { PW, PH, M, W, TOP, BOT, get y() { return y; }, set y(v) { y = v; }, need, page, rect, rrect, line, poly, circle, diamond, text, tw, lay, draw, para, bullet, gap, h1, h2, box, table, tiles, pageCount, finish };
}

/* ---------- i grafici dell'Osservatorio, disegnati nel PDF ---------- */
// clima nel tempo: consenso, polarizzazione e conformismo intervento per intervento (0-100%)
function symPdfLine(D) {
  const h = sym.hist.filter(x => x.consenso != null);
  if (h.length < 2) { D.para('Servono almeno due posizioni espresse per disegnare il grafico.', { c: SYM_MUTED, size: 9.5 }); return; }
  const H = 170; D.need(H + 30);
  const L = D.M + 34, R = D.M + D.W - 6, T = D.y - 6, B = D.y - H + 18;
  const t0 = h[0].t, t1 = Math.max(t0 + 1, h[h.length - 1].t);
  const X = (t) => L + (t - t0) / (t1 - t0) * (R - L), Y = (v) => B + v * (T - B);
  [0, .25, .5, .75, 1].forEach(v => { D.line(L, Y(v), R, Y(v), v === 0 ? '#b8b4c8' : '#ebe8f3', v === 0 ? .8 : .5); D.text(`${v * 100}%`, L - 5, Y(v) - 2.6, 7.2, 'F1', SYM_MUTED, 'right'); });
  // i fenomeni emergenti: una tacca sull'asse del tempo
  sym.phen.forEach(p => { if (p.t >= t0 && p.t <= t1) { D.line(X(p.t), B, X(p.t), T, '#f0d9c8', .6, true); } });
  const step = Math.max(1, Math.ceil((t1 - t0) / 10));
  for (let t = t0; t <= t1; t += step) D.text(`${t}°`, X(t), B - 11, 7, 'F1', SYM_MUTED, 'center');
  D.poly(h.map(p => [X(p.t), Y(p.consenso)]), '#2f7fd8', 1.8);
  D.poly(h.map(p => [X(p.t), Y(p.polar)]), '#e0632a', 1.8);
  D.poly(h.map(p => [X(p.t), Y(p.conform)]), '#9a6cff', 1.4, true);
  D.y = B - 22;
  const lg = [['#2f7fd8', 'consenso'], ['#e0632a', 'polarizzazione'], ['#9a6cff', 'conformismo (detto/pensato)'], ['#e9a77c', 'comportamento emergente segnalato']];
  let x = L; lg.forEach(([c, t], i) => { D.line(x, D.y + 3, x + 14, D.y + 3, c, i === 3 ? .8 : 2, i >= 2); D.text(t, x + 18, D.y, 7.8, 'F1', SYM_MUTED); x += 26 + D.tw(t, 7.8); });
  D.y -= 14;
}
// posizioni sulla tesi: ○ inizio, ● fine, ◇ in privato
function symPdfDots(D) {
  const n = sym.experts.length, row = 20, H = n * row + 34; D.need(H + 10);
  const L = D.M + 120, R = D.M + D.W - 12, top = D.y - 6;
  const X = (v) => L + (v + 2) / 4 * (R - L);
  [-2, -1, 0, 1, 2].forEach(v => D.line(X(v), top, X(v), top - n * row, v ? '#ebe8f3' : '#b8b4c8', v ? .5 : .9));
  D.text('del tutto contro', X(-2), top - n * row - 12, 7.4, 'F2', SYM_MUTED, 'left'); D.text('in bilico', X(0), top - n * row - 12, 7.4, 'F2', SYM_MUTED, 'center'); D.text('del tutto a favore', X(2), top - n * row - 12, 7.4, 'F2', SYM_MUTED, 'right');
  sym.experts.forEach((e, i) => {
    const cy = top - i * row - row / 2, a = e.pub[0]?.v, b = symCurPub(e), q = symCurPriv(e);
    D.text(e.first, L - 10, cy - 3, 8.6, 'F2', SYM_INK, 'right');
    D.text(e.role.length > 22 ? e.role.slice(0, 21) + '…' : e.role, D.M, cy - 3, 7.4, 'F1', SYM_MUTED);
    if (a == null) { D.text('non espressa', X(0), cy - 3, 7.4, 'F3', SYM_MUTED, 'center'); return; }
    D.line(X(a), cy, X(b), cy, e.color, 2.2, e.dash);
    if (q != null) D.diamond(X(q), cy, 5, '#555566');
    D.circle(X(a), cy, 4.2, '#ffffff', 'B', 1.6, e.color);
    D.circle(X(b), cy, 4.6, e.color, 'f');
  });
  D.y = top - n * row - 30;
  let x = D.M; [['o', 'inizio'], ['f', 'fine'], ['d', 'in privato (pensiero non detto)']].forEach(([k, t]) => {
    if (k === 'o') D.circle(x + 4, D.y + 3, 3.6, '#ffffff', 'B', 1.4, SYM_ACC); else if (k === 'f') D.circle(x + 4, D.y + 3, 3.8, SYM_ACC); else D.diamond(x + 4, D.y + 3, 4.2, '#555566');
    D.text(t, x + 12, D.y, 7.8, 'F1', SYM_MUTED); x += 22 + D.tw(t, 7.8);
  });
  D.y -= 14;
}
// mappa delle relazioni: chi si è dato ragione nello stesso riquadro, linee rosse tra chi si è scontrato (symRelMap)
const symPdfNetOpt = (D) => ({ W: D.W, col: 200, row: 17, head: 34, pad: 6, arc: 18 });
function symPdfNet(D) {
  const M = symRelMap(symPdfNetOpt(D));
  D.para(M ? M.say : symRelSay(), { size: 10.6, after: 8 });
  if (!M) return;
  D.need(M.H + 12);
  const C = { true: '#e0453a', false: '#2f7fd8' }, X = (x) => D.M + x, top = D.y, Y = (y) => top - y;   // in symRelMap le y vanno verso il basso
  M.boxes.forEach(b => {
    const solo = b.people.length < 2; D.rrect(X(b.x), Y(b.y + b.h), b.w, b.h, 8, solo ? '#fdeeec' : '#eaf2fc');
    D.text(b.title, X(b.x) + 10, Y(b.y + 15), 9.6, 'F2', SYM_INK);
    D.text(b.sub, X(b.x) + 10, Y(b.y + 26), b.sub.length > 45 ? 6.6 : 7.8, 'F1', SYM_MUTED);
  });
  M.links.forEach(l => D.poly(l.pts.map(q => [X(q[0]), Y(q[1])]), l.n ? C[l.war] : symMix(C[l.war], .5), symRelWidth(l.v) * .85));
  M.boxes.forEach(b => b.people.forEach(p => {
    const x = X(b.x) + 28, y = Y(p.y); D.circle(x, y, 3.8, p.e.color); D.text(p.e.first, x + 9, y - 3, 9.2, 'F2', SYM_INK);
    let r = p.e.role; const room = b.w - 46 - D.tw(p.e.first, 9.2, 'F2') - 5;
    while (r && D.tw(r, 7.8) > room) r = r.replace(/…$/, '').slice(0, -1).trimEnd() + '…';
    D.text(r, x + 14 + D.tw(p.e.first, 9.2, 'F2'), y - 3, 7.8, 'F1', SYM_MUTED);
  }));
  M.links.filter(l => l.n).forEach(l => { const x = X(l.at[0]), y = Y(l.at[1]); D.circle(x, y, 6.4, C[l.war], 'B', 1.2, '#ffffff'); D.text(String(l.n), x, y - 2.8, 8, 'F2', '#ffffff', 'center'); });
  D.y = top - M.H - 14;
  M.top.forEach((p, i) => {
    const w = symRelWhy(p); D.need(16); const y0 = D.y;
    D.circle(D.M + 7, y0 - 7.4, 6.4, C[w.war]); D.text(String(i + 1), D.M + 7, y0 - 10.2, 8, 'F2', '#ffffff', 'center');
    D.para(`**${w.who}** ${w.text}`, { size: 9.8, x: D.M + 20, after: 4 });
  });
  D.para('Nello stesso riquadro sta chi si è dato ragione. Le linee rosse uniscono chi si è scontrato: più sono spesse, più volte è successo. Gli archi blu segnano le intese più forti.', { size: 8.2, c: SYM_MUTED, after: 10 });
}
/* ---------- il documento ---------- */
function symRepBuild(j) {
  const st = symRepStats(), d = new Date(sym.t1 || Date.now());
  const D = symPdfDoc(`Simposio: ${sym.title || 'senza titolo'}`), M = D.M, W = D.W;
  const who = (list) => (Array.isArray(list) ? list : list ? [list] : []).map(n => symFind(n)?.first || String(n)).filter(Boolean).join(', ');
  const colorOf = (n) => symFind(n)?.color || SYM_ACC;
  const sgn = (v) => v == null ? '–' : symStance(v);
  const delta = (a, b) => a == null || b == null ? '' : `da ${symPct(a)} (${Math.round((b - a) * 100) >= 0 ? '+' : ''}${Math.round((b - a) * 100)} punti)`;
  const arr = (v) => Array.isArray(v) ? v.filter(Boolean) : [];

  // --- copertina ---
  const bandH = 150, title = symPdfTxt(sym.title || 'Simposio');
  D.rect(0, D.PH - bandH - 20, D.PW, bandH + 20, '#17132f');
  D.rect(0, D.PH - bandH - 20, D.PW, 3, SYM_ACC);
  D.text(sym.on ? 'RIASSUNTO INTERMEDIO · SIMPOSIO IN CORSO' : 'RAPPORTO DEL SIMPOSIO', M, D.PH - 46, 8.5, 'F2', '#b9a8ff');
  D.y = D.PH - 54;
  D.draw(D.lay(title, 22, W, 'b'), M, 22, 26, '#ffffff', false);
  const metaLine = [d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }), `${sym.turn} interventi`, st.mins ? `${st.mins} ${st.mins === 1 ? 'minuto' : 'minuti'}` : '',
    `${sym.experts.length} esperti`, `obiettivo: ${SYM_GOALS[sym.setup.goal]?.[0] || '–'}`].filter(Boolean).join('  ·  ');
  D.y -= 4; D.draw(D.lay(metaLine, 9, W), M, 9, 13, '#cfc8ee', false);
  if (sym.ctx) { D.draw(D.lay(`Documento discusso: ${sym.ctxName || 'testo'}`, 8.6, W, 'i'), M, 8.6, 12, '#cfc8ee', false); }
  D.y = D.PH - bandH - 40;
  // al tavolo
  let x = M; const chipY = D.y;
  D.text('AL TAVOLO', M, chipY - 2, 7.6, 'F2', SYM_MUTED); D.y -= 10;
  x = M; let rowY = D.y - 12;
  sym.experts.forEach(e => {
    const t = `${e.name}, ${e.role}${symProvTag(e)}`, w = D.tw(t, 8.4) + 20;
    if (x + w > M + W) { x = M; rowY -= 15; }
    D.rrect(x, rowY - 4, w, 13, 6, symMix(e.color, .86)); D.circle(x + 7, rowY + 2.5, 3, e.color); D.text(t, x + 13, rowY, 8.4, 'F1', SYM_INK);
    x += w + 5;
  });
  D.y = rowY - 16;
  D.box([{ t: '**Domanda** · ' + (sym.question || '–'), size: 10.5, gap: 5 }, { t: `**Tesi in esame** · «${sym.thesis}»`, size: 10.5, gap: 2 },
    { t: 'A ogni intervento ogni esperto si schierava: del tutto a favore, tendenzialmente a favore, in bilico, tendenzialmente contro o del tutto contro.', size: 8.4, c: SYM_MUTED, gap: 0 }], { bg: '#f5f4f9', after: 10 });

  // --- in breve ---
  if (j?.sintesi && !j.lite) {
    D.h2('In breve', SYM_ACC);
    D.box([{ t: j.sintesi, size: 10.8, lh: 1.48, gap: j.esito ? 7 : 0 }, ...(j.esito ? [{ t: `**Esito.** ${j.esito}`, size: 10.8, c: '#2b2165', gap: 0 }] : [])], { bg: '#f1edff', bar: SYM_ACC, pad: 12, after: 12 });
  } else {
    const why = symRep.err ? ` (${symRep.err})` : '';
    const note = j?.lite
      ? `**Versione essenziale.** La sintesi completa non è riuscita${why}: qui sotto trovi il riassunto della discussione, i numeri dell'Osservatorio e il verbale. Kairos riprova da solo e aggiorna questo PDF; puoi anche toccare «Riprova la sintesi completa» nel resoconto.`
      : `**Il riassunto non è ancora pronto.** Non sono riuscito a farlo scrivere al modello${why}. Succede soprattutto se l'app va in secondo piano o lo schermo si spegne mentre lo scrive. Kairos riprova da solo appena torni nell'app e aggiorna questo PDF (lo trovi in «Simposi salvati»); puoi anche toccare «Riprova il riassunto» nel resoconto. Intanto qui trovi i numeri dell'Osservatorio, ${sym.report ? 'il rapporto dell\'osservatore ' : ''}e il verbale completo.`;
    D.box([{ t: note, size: 9.6, gap: 0 }], { bg: '#fff3ea', bar: '#e0632a', after: 12 });
  }

  // --- il riassunto della discussione: il racconto, dall'apertura alla chiusura ---
  {
    const paras = (t) => String(t || '').split(/\n+/).map(x => x.trim()).filter(Boolean), told = symStory(j);
    const temi = (Array.isArray(j?.temi) ? j.temi : []).filter(t => t?.sintesi).map(t => `${t.titolo ? `**${t.titolo}.** ` : ''}${t.sintesi}`);
    const story = told.length ? told : j?.lite ? paras(j.sintesi) : temi.length ? temi : paras(j?.sintesi);
    D.h1('Che cosa è successo', story.length ? 'Il racconto della discussione, dall\'apertura alla chiusura.' : 'Il filo della discussione, intervento per intervento.');
    if (story.length) {
      story.forEach(t => D.para(t, { size: 11, lh: 1.5, after: 9 }));
      if (j?.lite && j.esito) D.para(`**Esito.** ${j.esito}`, { size: 10.4, after: 8 });
    } else {
      // senza il modello: la nota dell'osservatore e il filo, con la prima frase di ogni intervento
      if (sym.summary) D.para(`**L'osservatore:** ${sym.summary}`, { size: 10.2, after: 8 });
      sym.log.filter(l => l.kind === 'exp' || l.kind === 'human').forEach(l => {
        const said = symRepSaid(l).replace(/\s+/g, ' ').trim(), first = (said.match(/^.{20,260}?[.!?…](?=\s|$)/) || [said.slice(0, 220) + (said.length > 220 ? '…' : '')])[0];
        if (l.kind === 'human') { D.bullet(`**Dal pubblico:** ${first}`, { size: 9.4, dot: SYM_MUTED }); return; }
        const e = symById(l.id), p = symNum(l.meta?.posizione);
        D.bullet(`**${e?.first || '?'}** (${symTurnLbl(l.turn)}${p != null ? `, ${symStance(p)}` : ''}): ${first}`, { size: 9.4, dot: e?.color });
      });
    }
    D.gap(6);
  }

  // --- i pensieri nascosti: cosa pensava ognuno mentre parlava l'altro ---
  {
    const gs = symThoughtGroups({ arch: false });
    if (gs.length || j?.pensieri_nascosti) {
      D.h1('Pensieri nascosti', 'Quello che ognuno pensava mentre parlava l\'altro, senza dirlo ad alta voce.');
      if (j?.pensieri_nascosti) D.box([{ t: j.pensieri_nascosti, size: 10.2, lh: 1.45, gap: 0 }], { bg: '#f4f1fe', bar: '#9a6cff', pad: 11, after: 10 });
      gs.forEach(g => {
        D.need(40); D.para(`**${g.who}**`, { size: 10.4, after: 2 });
        symSpread(g.items, 2).forEach(t => D.bullet(`*${t.when}:* «${t.text}»`, { size: 9.4, dot: g.color }));
        D.gap(4);
      });
      D.gap(6);
    }
  }

  // --- i numeri principali ---
  D.h2('I numeri in un colpo d\'occhio');
  D.tiles([
    { label: 'CONSENSO', value: symPct(st.consenso), sub: delta(st.consenso0, st.consenso), c: '#2f7fd8' },
    { label: 'POLARIZZAZIONE', value: symPct(st.polar), sub: delta(st.polar0, st.polar), c: '#e0632a' },
    { label: 'CONFORMISMO', value: symPct(st.conform), sub: 'divario detto/pensato', c: '#7a52e8' },
    { label: 'IDEE NUOVE', value: String(st.ideas), sub: `${st.riprese} riprese da altri`, c: '#0a9f7a' }
  ], { after: 8 });
  D.tiles([
    { label: 'CAMBI D\'IDEA', value: String(st.cambi), sub: `${st.moved.length} su ${sym.experts.length} si sono spostati` },
    { label: 'INTERRUZIONI', value: String(st.tagli), sub: `${st.comments} commenti a mezza voce` },
    { label: 'ALLEANZE', value: String(st.coal.length), sub: st.coal.length ? st.coal.map(g => g.map(e => e.first).join('+')).join(', ').slice(0, 34) : 'nessuna stabile' },
    { label: 'FENOMENI EMERGENTI', value: String(st.phen), sub: `${st.human} interventi del pubblico` }
  ], { after: 6 });

  // --- valore aggiunto ---
  const va = j?.valore_aggiunto;
  if (va) {
    D.h1('Il valore aggiunto del simposio', 'Che cosa ha prodotto il confronto tra discipline che un esperto da solo non avrebbe prodotto.');
    const voto = Math.max(1, Math.min(10, Math.round(+va.voto || 0)));
    if (voto) {
      D.need(64); const top = D.y;
      D.rrect(M, top - 56, 78, 56, 8, '#0a9f7a'); D.text(String(voto), M + 39, top - 34, 28, 'F2', '#ffffff', 'center'); D.text('su 10', M + 39, top - 48, 8, 'F1', '#dff7ef', 'center');
      D.y = top; const ls = D.lay(va.motivazione_voto || 'Valutazione del valore del confronto.', 10, W - 92, 'i');
      D.y = top - Math.max(0, (56 - ls.length * 14) / 2); D.draw(ls, M + 92, 10, 14, '#1f5c4c', false);
      D.y = top - 66;
    }
    if (va.giudizio) D.para(va.giudizio, { size: 10.6, after: 8 });
    if (va.prima || va.dopo) {
      // prima e dopo: due colonne
      const cw = (W - 12) / 2, L1 = D.lay(va.prima || '–', 9.8, cw - 20), L2 = D.lay(va.dopo || '–', 9.8, cw - 20);
      const h = Math.max(L1.length, L2.length) * 13.8 + 34; D.need(h + 6); const top = D.y;
      D.rrect(M, top - h, cw, h, 6, '#f3f2f7'); D.rrect(M + cw + 12, top - h, cw, h, 6, '#e8f7f1');
      D.text('ALL\'INIZIO', M + 10, top - 16, 7.8, 'F2', SYM_MUTED); D.text('ALLA FINE', M + cw + 22, top - 16, 7.8, 'F2', '#0a7f62');
      D.y = top - 22; D.draw(L1, M + 10, 9.8, 13.8, SYM_INK, false);
      D.y = top - 22; D.draw(L2, M + cw + 22, 9.8, 13.8, SYM_INK, false);
      D.text('->', M + cw + 1.5, top - h / 2 - 3, 9, 'F2', SYM_MUTED);
      D.y = top - h - 10;
    }
  }

  // --- punti salienti ---
  const ord = { nuovo: 0, interessante: 1, controverso: 2, condiviso: 3 };
  const punti = arr(j?.punti).filter(p => p?.testo).sort((a, b) => (ord[a.tipo] ?? 4) - (ord[b.tipo] ?? 4));
  if (punti.length) {
    D.h1('Punti salienti', 'Evidenziati: NUOVO = emerso durante la discussione, INTERESSANTE = sorprende o illumina, CONTROVERSO = divide il tavolo, CONDIVISO = trova d\'accordo quasi tutti.');
    punti.forEach(p => {
      const k = SYM_REP_KIND[p.tipo] || SYM_REP_KIND.interessante, by = who(p.chi);
      D.box([{ t: `**${p.testo}**`, size: 10.4, badge: k, gap: 3 },
        ...(p.perche ? [{ t: p.perche, size: 9.4, c: '#45455a', gap: 2 }] : []),
        ...(by || p.turno ? [{ t: [by, p.turno ? symTurnLbl(p.turno) : ''].filter(Boolean).join(' · '), size: 8.2, c: SYM_MUTED, base: 'i', gap: 0 }] : [])],
      { bg: symMix(k[1], .92), bar: k[1], pad: 9, after: 7 });
    });
  }

  // --- idee nuove ---
  const idee = arr(j?.idee_nuove).filter(i => i?.idea);
  if (idee.length) {
    D.h1('Idee nate dal confronto', 'Le idee che all\'inizio non c\'erano: come sono nate e dove possono portare.');
    idee.forEach((i, n) => D.box([{ t: `**${n + 1}. ${i.idea}**`, size: 10.6, gap: 4 },
      ...(i.origine ? [{ t: `*Come è nata:* ${i.origine}`, size: 9.4, gap: 3 }] : []),
      ...(i.potenziale ? [{ t: `*Dove può portare:* ${i.potenziale}`, size: 9.4, gap: 3 }] : []),
      ...(who(i.chi) ? [{ t: who(i.chi), size: 8.2, c: SYM_MUTED, base: 'i', gap: 0 }] : [])], { bg: '#e8f7f1', bar: '#0a9f7a', pad: 10, after: 8 }));
  }

  // --- temi ---
  const temi = arr(j?.temi).filter(t => t?.titolo);
  if (temi.length) {
    D.h1('Di cosa si è discusso');
    temi.forEach((t, n) => {
      D.h2(`${n + 1}. ${symPdfTxt(t.titolo)}`);
      if (t.sintesi) D.para(t.sintesi, { size: 10.4, after: 5 });
      arr(t.posizioni).forEach(p => p?.tesi && D.bullet(`**${symFind(p.chi)?.first || p.chi}:** ${p.tesi}`, { size: 9.8, dot: colorOf(p.chi) }));
      D.gap(4);
    });
  }

  // --- contributi ---
  const contr = arr(j?.contributi).filter(c => c?.chi);
  if (contr.length) {
    D.h1('Chi ha portato cosa');
    D.table(['Esperto', 'Il suo apporto', 'Una sua frase'], contr.map(c => {
      const e = symFind(c.chi);
      return [{ t: `**${e?.first || c.chi}**${e?.role ? ' · ' + e.role : ''}`, dot: e?.color }, c.apporto || '', { t: c.citazione ? `«${c.citazione}»` : '', base: 'i' }];
    }), [1.7, 3.6, 2.8], { size: 8.8 });
  }

  // --- domande aperte ---
  const dom = arr(j?.domande_aperte);
  if (dom.length) { D.h1(dom.length === 1 ? 'La domanda rimasta aperta' : 'Domande rimaste aperte'); dom.forEach(t => D.bullet(t, { dot: '#e0632a' })); }

  // --- statistiche dell'Osservatorio ---
  D.page();
  D.h1('Le statistiche dell\'Osservatorio', 'Dalla scheda nascosta che accompagna ogni intervento: posizione detta e privata, accordi, disaccordi, idee.');
  D.h2('Clima nel tempo', SYM_INK, 200); symPdfLine(D);
  D.para('**Consenso**: quanto sono vicine le posizioni dette sulla tesi. **Polarizzazione**: quota di coppie di esperti su fronti opposti e lontani. **Conformismo**: distanza media tra ciò che gli esperti dicono e ciò che pensano in privato.', { size: 8.6, c: SYM_MUTED, after: 10 });
  D.h2('Come si schierano', SYM_INK, sym.experts.length * 20 + 70);
  { const c = symCamps(), nm = (a) => a.map(e => `**${e.first}**${Math.abs(symCurPub(e)) >= 1.5 ? ' (con convinzione)' : ''}`).join(', ');
    [['A favore della tesi', c.favore], ['Contro', c.contro], ['In bilico', c.bilico]].forEach(([t, a]) => { if (a.length) D.bullet(`${t}: ${nm(a)}`, { size: 9.2 }); });
    if (st.hidden.length) D.bullet(`Dicono una cosa e ne pensano un'altra: ${st.hidden.map(e => `**${e.first}** (dice ${symStance(symCurPub(e))}, pensa ${symStance(symCurPriv(e))})`).join(', ')}`, { size: 9.2 });
    D.y -= 4; }
  symPdfDots(D);
  D.h2('Partecipanti');
  // in tabella la forma breve, che non va a capo a metà parola
  const sh = (v) => v == null ? '–' : v <= -1.5 ? 'molto contro' : v <= -.5 ? 'abbastanza contro' : v < .5 ? 'in bilico' : v < 1.5 ? 'abbastanza a favore' : 'molto a favore';
  D.table(['Esperto', 'Carattere', 'All\'inizio', 'Alla fine', 'In privato', 'Interv.', 'Interr. fatte / subite', 'Idee / riprese'],
    sym.experts.map(e => [{ t: `**${e.first}** · ${e.role}${symProvTag(e)}`, dot: e.color }, e.temper, sh(e.pub[0]?.v ?? null), sh(symCurPub(e)), sh(symCurPriv(e)), String(e.spoke), `${e.cuts} / ${e.cutBy}`, `${e.ideas} / ${e.adopted}`]),
    [2.2, 1.1, 1.15, 1.15, 1.15, .8, 1.1, .9], { size: 8 });
  D.h2('Mappa delle relazioni', SYM_INK, (symRelMap(symPdfNetOpt(D))?.H || 0) + 40); symPdfNet(D);
  if (sym.phen.length) D.h2('Comportamenti emergenti');
  sym.phen.slice(-3).forEach(p => {
    const [lab] = SYM_PHEN[p.tipo] || SYM_PHEN.idea_emergente;
    D.box([{ t: `**${p.titolo}**`, size: 10.2, badge: [lab.toUpperCase(), '#7a52e8'], gap: 3 }, { t: p.descrizione, size: 9.5, gap: p.prova ? 3 : 2 },
      ...(p.prova ? [{ t: `«${p.prova}»`, size: 9, base: 'i', c: '#45455a', gap: 2 }] : []),
      { t: `${symTurnLbl(p.t)}${p.chi.length ? ' · ' + p.chi.map(id => symById(id)?.first).join(', ') : ''}`, size: 8, c: SYM_MUTED, gap: 0 }], { bg: '#f4f1fe', pad: 9, after: 6 });
  });

  // --- rapporto dell'osservatore: solo se manca la sintesi, altrimenti ripete le stesse cose ---
  if (sym.report && (!j || j.lite)) {
    D.h1('Il rapporto dell\'osservatore', 'Scritto alla fine da un osservatore esperto di dinamiche di gruppo.');
    for (const b of mdBlocks(sym.report)) {
      if (b.t === 'h') D.h2(mdPlain(b.text));
      else if (b.t === 'li') D.bullet(b.text, { size: 10, x: M + b.depth * 14 });
      else if (b.t === 'quote') D.box([{ t: b.text, base: 'i', size: 10, gap: 0 }], { bar: SYM_ACC, pad: 7 });
      else if (b.t === 'table') D.table(b.rows[0], b.rows.slice(1), b.rows[0].map(() => 1));
      else if (b.t === 'p' || b.t === 'code') D.para(b.text, { size: 10.2 });
    }
  }

  // --- verbale ---
  D.page();
  D.h1('Appendice: il verbale completo', 'Gli interventi nell\'ordine in cui sono stati detti, con la posizione sulla tesi, le interruzioni e i commenti di chi ascoltava.');
  sym.log.forEach(l => {
    if (l.kind === 'mod') { D.box([{ t: `**Moderatore** · ${l.text}`, size: 9.4, gap: 0 }], { bg: '#f3f2f7', pad: 7, after: 6 }); return; }
    if (l.kind === 'human') { D.box([{ t: `**Dal pubblico** · ${l.text}`, size: 9.4, gap: 0 }], { bg: '#fff6e0', pad: 7, after: 6 }); return; }
    const e = symById(l.id); if (!e) return;
    const p = symNum(l.meta?.posizione);
    const note = [p != null ? sgn(p) : '', l.phase === 'taglio' ? `interrompe ${symById(l.spec?.victim)?.first}` : '', l.cut ? `interrotto da ${symById(l.cutBy)?.first}` : '', l.phase === 'chiusura' ? 'ultime battute' : ''].filter(Boolean).join(' · ');
    D.need(40); const top = D.y;
    D.circle(M + 4, top - 7.5, 3.2, e.color);
    D.text(`${l.turn}° · ${e.name}`, M + 12, top - 10, 9.2, 'F2', SYM_INK);
    D.text(`${e.role}${symProvTag(e)}${note ? ' · ' + note : ''}`, M + 18 + D.tw(`${l.turn}° · ${e.name}`, 9.2, 'F2'), top - 10, 7.8, 'F1', SYM_MUTED);
    D.y = top - 13;
    D.para(symRepSaid(l), { size: 9.4, x: M + 12, after: 2 });
    if (l.idea) D.para(`*Idea nuova:* ${l.idea}`, { size: 8.6, x: M + 12, c: '#0a7f62', after: 2 });
    (l.bcDone || []).forEach(b => D.para(`*${symById(b.id)?.first} commenta:* ${b.text}`, { size: 8.4, x: M + 22, c: SYM_MUTED, after: 1 }));
    if (l.thought) D.para(`*Pensiero privato:* ${l.thought}`, { size: 8.4, x: M + 22, c: '#6a5a9a', after: 1 });
    D.gap(6);
  });
  // chi ha scritto cosa
  D.gap(10);
  D.para(`Rapporto generato da Kairos il ${new Date().toLocaleString('it-IT')}. Sintesi scritta con il modello ${symRep.model || S.model || '–'}${j ? '' : ' (non disponibile)'}; interventi degli esperti con ${S.model || '–'}. ` +
    'Le posizioni, gli accordi e i pensieri privati sono dichiarati dagli esperti stessi in una scheda nascosta a ogni intervento; consenso, polarizzazione, conformismo, alleanze e influenza sono calcolati da Kairos.', { size: 8, c: SYM_MUTED });
  return D.finish({ foot: `Kairos · Simposio «${(sym.title || '').slice(0, 60)}»` });
}

/* ---------- prepara, salva e scarica ---------- */
const symRepKey = () => `${sym.gen}:${sym.turn}:${sym.log.length}:${sym.report.length}`;
function symRepName() {
  const d = new Date(sym.t1 || Date.now()), pad = (n) => String(n).padStart(2, '0');
  const slug = symNorm(sym.title).split(' ').slice(0, 5).join('-') || 'simposio';
  return `simposio-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${slug}-${sym.on ? `riassunto-${sym.turn}-interventi` : 'rapporto'}.pdf`;
}
// genera il PDF (una volta per stato del simposio); report: promessa del rapporto dell'osservatore da aspettare
async function symRepMake(g, report = null) {
  if (symRep.blob && symRep.key === symRepKey()) return symRep.blob;
  if (symRep.busy) return symRep.busy;
  symRep.err = ''; symRepButtons(true);
  symRep.busy = (async () => {
    try {
      const [j] = await Promise.all([symRepAsk(g), report]);
      if (g !== sym.gen) return null;
      symRep.j = j; symRenderObs();   // la mappa delle relazioni ora sa dire il perché dei legami
      const blob = symRepBuild(j);
      symRep.blob = blob; symRep.name = symRepName(); symRep.key = symRepKey(); symRep.partial = sym.on; symRep.turnAt = sym.turn;
      symArch.saving = symArchSave();   // nell'archivio dell'app: si rivede anche dopo averla chiusa
      if (!sym.on && sym.setup.gh !== false) symRep.saved = symArch.saving.then(() => symGhSave(true));   // e su GitHub, per gli altri dispositivi
      dbg('simposio', 'rapporto PDF pronto', { nome: symRep.name, kB: Math.round(blob.size / 1024), sintesi: !!j });
      return blob;
    } catch (err) { warn('simposio', 'rapporto PDF non riuscito', err?.message || String(err)); symRep.err = err?.message || String(err); return null; }
    finally { symRep.busy = false; symRepButtons(); }
  })();
  return symRep.busy;
}
// scarica il PDF: nell'app Android va in Download › Kairos, su iPhone con la condivisione, altrove nei download del browser
async function symRepDownload(blob, name, gesture) {
  try {
    if (window.KairosFiles || (gesture && /iP(hone|ad|od)/.test(navigator.userAgent))) { const r = await saveFile(name, blob, gesture); rememberSaved(r, blob); return r; }
  } catch (e) { if (e?.name === 'AbortError') return null; }
  fsDownload(name, blob);
  const r = { name, where: 'nella cartella Download', kind: 'download', path: `Download/${name}` }; rememberSaved(r, blob); return r;
}
// il browser sa mostrare i PDF? Se no (certi Chrome sul telefono) una scheda scaricherebbe solo una seconda copia
const symNoPdfView = () => !window.KairosFiles && navigator.pdfViewerEnabled === false;
/* il PDF scaricato con un tocco si apre anche da solo: nell'app Android con il lettore PDF predefinito del telefono, nel
   browser (che non può avviare i programmi) in una scheda. Se non si può, perché intanto sei uscito dall'app o il browser
   blocca la scheda (il rapporto ha richiesto più di qualche secondo dal tocco), resta il pulsante «Apri».
   Va chiamata subito dopo symRepDownload; i salvataggi automatici di fine simposio non aprono niente. */
function symRepOpen(r) {
  if (window.KairosFiles && r.kind !== 'app') return;   // app Android: il telefono non ha detto dov'è il file
  if (symNoPdfView()) { toast(`📑 «${r.name}» è nei download: questo browser non mostra i PDF, tocca la notifica del download per aprirlo.`); return; }
  let ok = false;
  if (!document.hidden) try { ok = openSavedFile(); } catch (e) { warn('simposio', 'PDF non aperto', e?.message || String(e)); }
  dbg('simposio', ok ? 'PDF aperto' : 'PDF: resta il pulsante «Apri»', r.name);
  if (!ok) savedCard(r, true);
}
// pulsante «⬇️ PDF»: prepara (se serve), scarica e apre
async function symRepClick() {
  if (sym.lab) return symLabPdfClick();
  if (sym.turn < 2) { toast('Servono almeno un paio di interventi per un rapporto.'); return; }
  if ((!symRep.j || symRep.j.lite) && !symRep.busy) symRep.blob = null;   // PDF senza sintesi completa: si riprova a scriverla
  const fresh = symRep.blob && symRep.key === symRepKey();
  if (!fresh) toast(sym.on ? '📑 Preparo il PDF di quanto detto finora (il simposio continua): ci vuole un minuto…' : '📑 Preparo il rapporto PDF: ci vuole un minuto…');
  const g = sym.gen;
  // fermato a metà: l'osservatore scrive anche il rapporto finale, insieme alla sintesi (a simposio in corso no)
  const rep = !sym.on && !sym.report && sym.turn >= 3 && !sym.ending ? symObserve(g, true) : null;
  const blob = await symRepMake(g, rep);
  if (!blob) { toast('Non sono riuscito a preparare il PDF' + (symRep.err ? `: ${symRep.err}` : '.')); return; }
  const r = await symRepDownload(blob, symRep.name, true);
  if (r) toast(`📑 Rapporto salvato ${r.where}: ${r.name}${symRep.j ? '' : ' (senza la sintesi del modello: ' + (symRep.err || 'non ha risposto') + ')'}`);
  symRep.dl = symRep.key;
  symStatus(`📑 Rapporto PDF pronto: ${symRep.name}`);
  if (r) symRepOpen(r);
}
// la sintesi è arrivata dopo (nuovo tentativo): il PDF già scaricato non l'aveva, quindi si salva quello aggiornato
async function symRepRefreshed(hadJ) {
  if (!symRep.blob || sym.on || !symRep.j || hadJ === 'full') return;
  if (symRep.dl && sym.setup.pdf !== false) {
    try { const r = await symRepDownload(symRep.blob, symRep.name, false); if (r) toast(`📑 PDF aggiornato con il riassunto, salvato ${r.where}`); } catch {}
    symRep.dl = symRep.key;
  } else toast('📑 Riassunto pronto: il PDF aggiornato è nell\'archivio dei simposi.');
  // il riassunto è arrivato dopo (riprovando): se sei fuori dall'app te lo dice una notifica
  if (document.hidden) symNotify('📑 Resoconto pronto', `«${sym.title || 'Simposio'}»: il riassunto e il PDF aggiornato sono pronti. Tocca per aprirli.`, true);
}
const symRepHad = () => symRep.j ? (symRep.j.lite ? 'lite' : 'full') : '';
// alla fine naturale del simposio: prepara il PDF insieme al rapporto dell'osservatore e lo scarica
async function symRepAuto(g, report) {
  if (sym.turn < 3) return report;
  symStatus('📋 Preparo il resoconto del simposio…');
  const blob = await symRepMake(g, report);
  if (!blob || g !== sym.gen || sym.setup.pdf === false) return;
  try { const r = await symRepDownload(blob, symRep.name, false); if (r) { symRep.dl = symRep.key; toast(`📑 Rapporto PDF scaricato ${r.where}: ${r.name}`); if (r.uri) symArchSave({ uri: r.uri }); } }
  catch { toast('📑 Rapporto PDF pronto: tocca «Scarica PDF».'); }
}
/* ---------- il resoconto a fine simposio ----------
   Quando il simposio finisce Kairos apre il pannello «Resoconto» (sintesi, esito, punti nuovi e interessanti, idee
   nate dal confronto, valore aggiunto, domande aperte, numeri principali) e lo legge ad alta voce con la sua voce.
   Se l'app era in secondo piano o a schermo spento: una notifica («Simposio concluso») e il resoconto parte quando
   torni. Si riapre con «📋 Resoconto»; si può fermare la lettura o rileggerlo. */
const symRecap = { pending: false, speaking: false, mode: 'live', item: null };
// cosa mostra il pannello: il simposio appena finito oppure uno salvato nell'archivio
function symRecapCtx() {
  const a = symRecap.mode === 'item' && symRecap.item;
  if (a) return { arch: true, thoughts: a.thoughts || [], j: a.j, title: a.title, turn: a.turn, st: a.st || {}, report: a.report || '', summary: a.summary || '', busy: false, err: '', pdf: !!a.hasPdf, t: a.t };
  const fresh = symRep.key === symRepKey();
  return { arch: false, live: sym.on || symRep.partial, stale: !!symRep.j && !fresh, j: symRep.j, title: sym.title, turn: symRep.turnAt || sym.turn, st: symRepStats(), report: sym.report, summary: sym.summary || '', busy: !!symRep.busy, err: symRep.err, pdf: !!symRep.blob };
}
// i pensieri nascosti, per esperto: { nome: [{ text, when }] } (dal simposio in corso o dall'archivio)
function symThoughtGroups(c) {
  const list = (c.arch ? (c.thoughts || []) : symThoughts()).filter(t => symThoughtOk(t.text))
    .map(t => c.arch ? t : { who: symById(t.id)?.first || '?', color: symById(t.id)?.color, text: t.text, when: symThoughtWhen(t) });
  const g = new Map();
  list.forEach(t => { if (!g.has(t.who)) g.set(t.who, { who: t.who, color: t.color, items: [] }); g.get(t.who).items.push(t); });
  return [...g.values()];
}
// al massimo n pensieri per esperto, distribuiti lungo la discussione
const symSpread = (a, n) => a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.round(i * (a.length - 1) / (n - 1))]);
const symRecapTxt = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const symRecapVote = (v) => String(Math.round(+v * 10) / 10).replace('.', ',');
// il testo da leggere (un paragrafo per riga): il racconto di che cosa è successo; senza racconto, la sintesi con i punti principali
function symRecapSpeech(c = symRecapCtx()) {
  const j = c.j, st = c.st, out = [c.arch ? `Il simposio «${c.title || 'senza titolo'}» del ${symArchDate(c.t, true)}: ${c.turn} interventi.`
    : c.live ? `Riassunto del simposio «${c.title || 'senza titolo'}» fin qui, dopo ${c.turn} interventi.` : `Il simposio «${c.title || 'senza titolo'}» è concluso, dopo ${c.turn} interventi.`];
  const story = symStory(j);
  if (story.length) out.push(...story.map(symRecapTxt));
  else if (j?.sintesi) out.push(symRecapTxt(j.sintesi));
  if (!j && c.summary) out.push(symRecapTxt(c.summary));
  if (j?.esito && !story.length) out.push('Com\'è finita: ' + symRecapTxt(j.esito));   // il racconto dice già com'è finita
  const ord = { nuovo: 0, interessante: 1 };
  const best = (Array.isArray(j?.punti) ? j.punti : []).filter(p => p?.testo && p.tipo in ord).sort((a, b) => ord[a.tipo] - ord[b.tipo])[0];
  if (best && !story.length) out.push((best.tipo === 'nuovo') ? 'La novità più importante: ' + symRecapTxt(best.testo) : 'Il punto più interessante: ' + symRecapTxt(best.testo));
  if (!j) {   // senza la sintesi del modello: i numeri dell'Osservatorio e il rapporto dell'osservatore
    out.push(`Il consenso finale è del ${symPct(st.consenso)}, la polarizzazione del ${symPct(st.polar)}; ${st.ideas} idee nuove e ${st.cambi} cambi d'idea.`);
    if (c.report) out.push(symRecapTxt(mdPlain(c.report.split('\n').filter(l => l.trim() && !/^#/.test(l.trim())).slice(0, 3).join(' '))));
  }
  const dom = (Array.isArray(j?.domande_aperte) ? j.domande_aperte : []).filter(Boolean);
  if (dom.length && !story.length) out.push('Resta aperta una domanda: ' + symRecapTxt(dom[0]));
  out.push(c.live ? 'Il simposio continua.' : c.pdf ? 'Trovi tutto nel rapporto PDF, salvato nell\'archivio dei simposi.' : 'Trovi tutto qui nel resoconto.');
  return out.filter(Boolean).join('\n').replace(/[^\S\n]+([.,;:])/g, '$1');
}
function symRecapHtml(c = symRecapCtx()) {
  const j = c.j, st = c.st, E = symEsc, arr = (v) => Array.isArray(v) ? v.filter(Boolean) : [];
  const who = (l) => arr(Array.isArray(l) ? l : [l]).map(n => symFind(n)?.first || n).join(', ');
  const ord = { nuovo: 0, interessante: 1, controverso: 2, condiviso: 3 };
  const punti = arr(j?.punti).filter(p => p.testo).sort((a, b) => (ord[a.tipo] ?? 4) - (ord[b.tipo] ?? 4)).slice(0, 5);
  const tiles = [['Consenso', symPct(st.consenso)], ['Polarizzazione', symPct(st.polar)], ['Idee nuove', st.ideas], ['Cambi d\'idea', st.cambi], ['Interruzioni', st.tagli], ['Minuti', st.mins ?? '–']];
  const va = j?.valore_aggiunto;
  // in vista ciò che si legge di seguito (in breve, il racconto); le voci schematiche stanno in «Altri dettagli»
  const story = symStory(j);
  const more =
    (punti.length ? `<h4>Punti salienti</h4>${punti.map(p => `<div class="sym-rc-pt k-${E(p.tipo || 'interessante')}"><span class="sym-rc-badge">${E((SYM_REP_KIND[p.tipo] || SYM_REP_KIND.interessante)[0])}</span><p><b>${E(p.testo)}</b>${p.perche ? `<br><small>${E(p.perche)}</small>` : ''}${who(p.chi) ? `<br><i>${E(who(p.chi))}${p.turno ? ` · ${E(symTurnLbl(p.turno))}` : ''}</i>` : ''}</p></div>`).join('')}` : '') +
    (arr(j?.idee_nuove).length ? `<h4>💡 Idee nate dal confronto</h4>${arr(j.idee_nuove).filter(i => i.idea).slice(0, 2).map(i => `<p class="sym-rc-idea"><b>${E(i.idea)}</b>${i.origine ? `<br><small>${E(i.origine)}</small>` : ''}</p>`).join('')}` : '') +
    (arr(j?.domande_aperte).length ? `<h4>❓ Domande aperte</h4><ul>${arr(j.domande_aperte).slice(0, 2).map(d => `<li>${E(d)}</li>`).join('')}</ul>` : '') +
    (arr(j?.temi).length ? `<h4>🗂️ Di cosa si è parlato</h4>${arr(j.temi).filter(t => t.titolo || t.sintesi).map(t => `<div class="sym-rc-tema"><b>${E(t.titolo || '')}</b>${t.sintesi ? `<p>${E(t.sintesi)}</p>` : ''}` +
      `${arr(t.posizioni).filter(p => p.tesi).map(p => `<p class="sym-rc-pos"><i>${E(symFind(p.chi)?.first || p.chi || '')}</i> ${E(p.tesi)}</p>`).join('')}</div>`).join('')}` : '') +
    (() => {   // cosa pensava ognuno, senza dirlo, mentre parlava l'altro
      const gs = symThoughtGroups(c);
      if (!gs.length && !j?.pensieri_nascosti) return '';
      return `<h4>🤫 Pensieri nascosti <small>quello che pensavano mentre parlava l'altro, senza dirlo</small></h4>` +
        (j?.pensieri_nascosti ? `<p>${E(j.pensieri_nascosti)}</p>` : '') +
        (gs.length ? `<details class="sym-rc-th"${j?.pensieri_nascosti ? '' : ' open'}><summary>Esperto per esperto</summary>${gs.map(g => `<div class="sym-rc-thg" style="--c:${E(g.color || '#a59cd6')}"><b>${E(g.who)}</b>` +
          symSpread(g.items, 2).map(t => `<p><small>${E(t.when)}</small> «${E(t.text)}»</p>`).join('') + '</div>').join('')}</details>` : '');
    })() +
    `<div class="sym-rc-tiles">${tiles.map(t => `<div><small>${t[0]}</small><b>${E(t[1])}</b></div>`).join('')}</div>` +
    (va ? `<h4>➕ Valore aggiunto${va.voto ? ` <span class="sym-rc-vote">${E(symRecapVote(va.voto))}/10</span>` : ''}</h4>${va.giudizio ? `<p>${E(va.giudizio)}</p>` : ''}` +
      (va.prima || va.dopo ? `<div class="sym-rc-pd"><div><small>All'inizio</small><p>${E(va.prima || '–')}</p></div><div><small>Alla fine</small><p>${E(va.dopo || '–')}</p></div></div>` : '') : '');
  return `<h3>📋 ${c.live ? 'Riassunto fin qui' : 'Resoconto'} <small>${E(c.title || 'Simposio')}${c.arch ? ` · ${E(symArchDate(c.t))}` : ''} · ${c.turn} interventi${st.mins ? ` · ${st.mins} min` : ''}${c.live ? ' · il simposio è in corso' : ''}</small></h3>` +
    (!c.arch && !c.busy && symRep.blob && symGhOn() && (sym.on || sym.setup.gh === false || symGh.err) ? `<p class="sym-rc-stale">${symGh.err ? `GitHub: ${E(symGh.err)}. ` : ''}<button type="button" class="sym-btn" data-act="ghsave">☁️ Salva su GitHub</button></p>` : '') +
    (c.stale && !c.busy ? `<p class="sym-rc-stale">Nel frattempo ci sono stati altri interventi. <button type="button" class="sym-btn" data-act="refresh">🔄 Aggiorna il riassunto</button></p>` : '') +
    `<h4 class="sym-rc-h">📝 In breve</h4>` +
    (j?.sintesi ? `<p class="sym-rc-lead">${E(j.sintesi)}</p>` : c.busy ? '<p class="sym-muted">Sto scrivendo il riassunto…</p>'
      : c.summary ? `<p class="sym-rc-lead">${E(c.summary)}</p><p class="sym-muted"><small>Dall'ultima lettura dell'osservatore.</small></p>` : '') +
    (j?.esito ? `<p class="sym-rc-out"><b>Esito.</b> ${E(j.esito)}</p>` : '') +
    (!c.busy && (!j || j.lite) ? `<div class="sym-rc-fail"><p>${j ? 'Questo è un riassunto breve: la sintesi completa (punti nuovi, valore aggiunto…) non è riuscita' : 'Non sono riuscito a scrivere il riassunto'}${c.err ? `: ${E(c.err)}` : ''}.</p>${!c.arch && sym.turn >= 2 ? `<button type="button" class="sym-btn" data-act="refresh">🔄 Riprova ${j ? 'la sintesi completa' : 'il riassunto'}</button>` : ''}</div>` : '') +
    (story.length ? `<h4>📖 Che cosa è successo</h4><div class="sym-rc-told">${story.map(x => `<p>${E(x)}</p>`).join('')}</div>` : '') +
    (!j && c.report ? `<h4>Rapporto dell'osservatore</h4>${symMd(c.report)}` : '') +
    (more ? `<details class="sym-rc-story"${story.length ? '' : ' open'}><summary>Altri dettagli</summary>${more}</details>` : '');
}
function symRecapRender() {
  const box = symEl('symRecap'); if (!box) return;
  const list = symRecap.mode === 'list', lab = list ? null : symLabData(), c = list || lab ? null : symRecapCtx();   // lab: un'opera di «Creare insieme» (js/symlab.js)
  if (lab) symLabShow(lab); else symEl('symRecapBody').innerHTML = list ? symArchHtml() : symRecapHtml(c);
  const sp = symEl('symRecapSpeak'), pdf = symEl('symRecapPdf');
  sp.hidden = pdf.hidden = list;
  symEl('symRecapBack').hidden = symRecap.mode !== 'item';
  symEl('symRecapArch').hidden = symRecap.mode !== 'live' || !symArch.list.length;
  sp.innerHTML = symRecap.speaking ? '⏹ <span>Ferma la lettura</span>' : '🔊 <span>Leggi ad alta voce</span>';
  if (lab) { sp.disabled = false; pdf.disabled = lab.arch && !lab.hasPdf; pdf.innerHTML = lab.arch ? '📄 <span>Apri il PDF</span>' : '⬇️ <span>Scarica PDF</span>'; }
  if (c) {
    sp.disabled = pdf.disabled = c.busy;
    pdf.innerHTML = c.arch ? '📄 <span>Apri il PDF</span>' : '⬇️ <span>Scarica PDF</span>';
    if (c.arch) pdf.disabled = !c.pdf;
  }
}
function symRecapShow(speak = false) {
  const box = symEl('symRecap'); if (!box) return;
  symRecapStop(); symRecap.mode = 'live'; symRecap.item = null;
  if (sym.t0 && (symRep.blob || sym.lab?.finale)) Promise.resolve(symArch.saving).then(() => symArchSeen(sym.t0)).then(symArchButton);
  box.hidden = false; symRecapRender(); symEl('symRecapBody').scrollTop = 0;
  symRepButtons();
  if (speak && (sym.lab ? sym.setup.labVoice : sym.setup.voice) !== false && !document.hidden) symRecapSpeak();
}
function symRecapHide() { symRecapStop(); const box = symEl('symRecap'); if (box) box.hidden = true; symRepButtons(); }
async function symRecapSpeak() {
  if (symRecap.speaking) return symRecapStop();
  symRecap.speaking = true;
  if (sym.on && !sym.paused) { sym.paused = true; symRecap.paused = true; symButtons(); try { symHushAll(); } catch {} symStatus('⏸ In pausa mentre ascolti il riassunto'); }
  symRecapRender();
  const lab = symLabData();
  // un pezzo per paragrafo: la voce respira, e quella del telefono non accetta testi troppo lunghi
  const parts = lab ? [symLabSpeech(lab)] : symRecapSpeech().split('\n');
  try { await speakSegments(parts.map(text => ({ emo: 'sereno', i: .6, text })), { raw: true, bubble: false }); } catch {}
  if (!symRecap.speaking) return;
  symRecap.speaking = false; symRecapResume(); symRecapRender();
}
function symRecapStop() { if (!symRecap.speaking) return; symRecap.speaking = false; try { stopSpeech(); } catch {} symRecapResume(); symRecapRender(); }
// il simposio messo in pausa per la lettura riparte
function symRecapResume() { if (!symRecap.paused) return; symRecap.paused = false; if (sym.on && sym.paused) symResume(); }
// a fine simposio: subito se l'app è davanti, altrimenti notifica e resoconto al ritorno
/* la notifica di fine simposio: arriva sempre (anche con l'app davanti) e dice se il resoconto è pronto */
function symDoneText() {
  const st = symRepStats(), t = `«${sym.title || 'Simposio'}» · ${sym.turn} interventi${st.mins ? ` in ${st.mins} ${st.mins === 1 ? 'minuto' : 'minuti'}` : ''}.`;
  if (symRep.busy) return `${t} Sto scrivendo il resoconto: ti avviso quando è pronto.`;
  if (symRep.j && !symRep.j.lite) return `${t} Il resoconto e il rapporto PDF sono pronti: tocca per aprirli.`;
  if (symRep.j) return `${t} Il resoconto (riassunto breve) e il PDF sono pronti: tocca per aprirli.`;
  return `${t} Il PDF è salvato, ma il riassunto non è riuscito: tocca per riprovare.`;
}
function symNotify(title, text, hidden = document.hidden) {
  // nell'app Android: notifica di sistema (e si ferma il servizio in secondo piano); nel browser: notifica del service worker
  if (window.KairosBg) { try { if (!hidden) symBgOff(); window.KairosBg.done(title, text); } catch {} return; }
  if (!hidden) symBgOff();
  try {
    if (window.Notification && Notification.permission === 'granted')
      navigator.serviceWorker?.ready.then(r => r.showNotification(title, { body: text, tag: 'kairos-sym', renotify: true, icon: 'icons/icon-192.png' })).catch(() => { try { new Notification(title, { body: text }); } catch {} });
  } catch {}
}
function symRecapEnd(g) {
  if (g !== sym.gen) return;
  const hidden = document.hidden;
  if (hidden) {
    symRecap.pending = true;
    // il lavoro in secondo piano è finito: si spegne il suono di mantenimento
    try { symBg.osc?.stop(); symBg.osc?.disconnect(); symBg.gain?.disconnect(); } catch {}
    symBg.osc = symBg.gain = null;
  }
  symNotify('✅ Simposio concluso', symDoneText(), hidden);
  dbg('simposio', 'concluso: notifica inviata', { secondoPiano: hidden, resoconto: symRep.j ? (symRep.j.lite ? 'breve' : 'completo') : 'no' });
  if (!hidden) symRecapShow(true);
}
// la sintesi finale non è riuscita (rete persa a schermo spento): quando torni o torna la rete, si riprova da soli
function symRepRetryAuto() {
  // nell'app Android la pagina lavora anche in secondo piano; nel browser si aspetta il ritorno
  if ((document.hidden && !window.KAIROS_APP) || sym.on || sym.ending || symRep.busy || (symRep.j && !symRep.j.lite) || !symRep.err || sym.turn < 3 || symRep.retried >= 2) return;
  symRep.retried = (symRep.retried || 0) + 1;
  dbg('simposio', 'riprovo la sintesi finale');
  const had = symRepHad();
  symRep.blob = null;
  const pr = symRepMake(sym.gen, null);
  if (symEl('symRecap') && !symEl('symRecap').hidden) symRecapRender();
  pr.then(() => { if (symEl('symRecap') && !symEl('symRecap').hidden) symRecapRender(); symRepRefreshed(had); });
}
function symRecapReturn() {
  symRepRetryAuto();
  if (document.hidden || !symRecap.pending) return;
  symRecap.pending = false;
  symBgOff();
  if (!sym.open) symOpen();
  symRecapShow(true);
}
// pulsante «📋 Resoconto»: dopo un simposio fermato a metà la sintesi si prepara ora
async function symRecapClick() {
  if (sym.lab) { if (sym.lab.finale) symRecapShow(false); return; }
  if (sym.turn < 2) { toast('Servono almeno un paio di interventi per un riassunto.'); return; }
  symRecapShow(false);
  if ((!symRep.j || symRep.j.lite) && !symRep.busy) symRep.blob = null;   // senza sintesi completa: si riprova a scriverla
  if (!(symRep.blob && symRep.key === symRepKey())) {
    const had = symRepHad();
    const g = sym.gen, rep = !sym.on && !sym.report && sym.turn >= 3 && !sym.ending ? symObserve(g, true) : null;
    const pr = symRepMake(g, rep); symRecapRender();
    await pr;
    symRepRefreshed(had);
  }
  symRecapRender();
}

/* ---------- archivio dei simposi ----------
   Ogni rapporto PDF pronto (da solo a fine simposio, o con «Scarica PDF») si salva anche dentro l'app, in IndexedDB,
   insieme al resoconto: titolo, data, numeri dell'Osservatorio, sintesi del modello, rapporto dell'osservatore.
   Si rivede con «📚 Archivio» anche dopo aver chiuso e riaperto Kairos; se un simposio è finito mentre l'app era
   chiusa o in secondo piano e non hai ancora visto il resoconto, alla riapertura Kairos te lo ricorda. */
const SYM_ARCH_MAX = 40;
const symArch = { db: null, list: [], saving: null };
function symArchDb() {
  if (!symArch.db) symArch.db = new Promise((ok, ko) => {
    if (!window.indexedDB) return ko(new Error('IndexedDB non disponibile'));
    const r = indexedDB.open('kairos-sym', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('arch', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  }).catch(e => { symArch.db = null; throw e; });
  return symArch.db;
}
async function symArchTx(mode, fn) {
  const db = await symArchDb();
  return new Promise((ok, ko) => {
    const tx = db.transaction('arch', mode), st = tx.objectStore('arch'), out = fn(st);
    tx.oncomplete = () => ok(out?.result); tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error);
  });
}
// in memoria solo i dati leggeri (il PDF si legge quando serve)
async function symArchLoad() {
  try {
    const all = await symArchTx('readonly', st => st.getAll()) || [];
    symArch.list = all.map(({ pdf, ...a }) => ({ ...a, hasPdf: !!pdf })).sort((a, b) => b.t - a.t);
  } catch (e) { warn('simposio', 'archivio non disponibile', e?.message || String(e)); symArch.list = []; }
  symArchButton();
  return symArch.list;
}
async function symArchSave(extra = {}) {
  if (!sym.t0 || !symRep.blob) return;
  const st = symRepStats();
  const item = {
    id: sym.t0, t: sym.t1 || Date.now(), title: sym.title || 'Simposio', turn: sym.turn, name: symRep.name, model: symRep.model || '',
    experts: sym.experts.map(e => `${e.name} (${e.role}${symProvTag(e)})`),
    st: { consenso: st.consenso, polar: st.polar, ideas: st.ideas, cambi: st.cambi, tagli: st.tagli, mins: st.mins },
    j: symRep.j || null, report: sym.report || '', summary: sym.summary || '', pdf: symRep.blob, partial: !!symRep.partial,
    thoughts: symThoughts().map(t => ({ who: symById(t.id)?.first || '?', color: symById(t.id)?.color, text: t.text, when: symThoughtWhen(t) })),
    // un riassunto intermedio già visto non vale per il rapporto finale: quello torna «nuovo» finché non lo vedi
    seen: symRep.partial || (() => { const o = symArch.list.find(a => a.id === sym.t0); return !!o?.seen && o.turn === sym.turn && !(o.partial && !symRep.partial); })(),
    uri: (() => { const o = symArch.list.find(a => a.id === sym.t0); return o && o.name === symRep.name ? o.uri || '' : ''; })(),
    gh: symArch.list.find(a => a.id === sym.t0)?.gh || '',
    // da salvare su GitHub finché il caricamento non è riuscito (vedi symGhFlush)
    ghTodo: (() => {
      if (symRep.partial || sym.setup.gh === false) return null;
      const o = symArch.list.find(a => a.id === sym.t0);
      return o?.gh && o.ghKey === symRep.key && !o.ghTodo ? null : { key: symRep.key, base: symGhBase(), md: symGhMd(), msg: symGhMsg() };
    })(), ghKey: symRep.key, ...extra
  };
  try {
    await symArchTx('readwrite', s => s.put(item));
    try { navigator.storage?.persist?.(); } catch {}
    const old = (await symArchLoad()).slice(SYM_ARCH_MAX);
    if (old.length) { await symArchTx('readwrite', s => old.forEach(a => s.delete(a.id))); await symArchLoad(); }
    dbg('simposio', 'salvato nell\'archivio', { titolo: item.title, kB: Math.round(item.pdf.size / 1024) });
  } catch (e) { warn('simposio', 'salvataggio nell\'archivio non riuscito', e?.message || String(e)); }
  if (symRecap.mode === 'list' && !symEl('symRecap')?.hidden) symRecapRender();
}
async function symArchSeen(id) {
  const a = symArch.list.find(x => x.id === id); if (!a || a.seen) return;
  a.seen = true;
  try { await symArchTx('readwrite', s => { const r = s.get(id); r.onsuccess = () => { if (r.result) s.put({ ...r.result, seen: true }); }; }); } catch {}
}
async function symArchGet(id) { try { return await symArchTx('readonly', s => s.get(id)); } catch { return null; } }
function symArchDate(t, voice = false) {
  const d = new Date(t || Date.now());
  return voice ? d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })
    : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}
function symArchButton() {
  const n = symArch.list.filter(a => !a.seen).length, dot = n ? ` <i class="sym-arch-dot">${n}</i>` : '';
  const b = symEl('symArchBtn'); if (b) { b.hidden = false; b.innerHTML = `📚 <span>Archivio</span>${dot}`; }
  // anche nella schermata di impostazione del simposio e in Impostazioni → Carattere
  for (const id of ['symArchSetup', 'btnSymArchive']) {
    const x = symEl(id); if (!x) continue;
    x.innerHTML = `📚 Simposi salvati (${symArch.list.length})${dot}`;
  }
}
function symArchHtml() {
  return symArchLocalHtml() + `<div class="sym-gh">${symGhHtml()}</div>`;
}
function symArchLocalHtml() {
  const E = symEsc;
  if (!symArch.list.length) return '<h3>📚 Simposi salvati</h3><p class="sym-muted">Ancora nessuno. A fine simposio il rapporto PDF e il resoconto si salvano qui da soli; durante il simposio puoi salvare quello che si è detto finora con «📋 Riassunto» o «⬇️ PDF finora».</p>';
  return `<h3>📚 Simposi salvati <small>${symArch.list.length} · restano in quest'app anche dopo averla chiusa (gli ultimi ${SYM_ARCH_MAX})</small></h3>` +
    symArch.list.map(a => `<div class="sym-arch-row${a.seen ? '' : ' new'}" data-id="${a.id}">
      <button type="button" class="sym-arch-main" data-act="open"><b>${a.seen ? '' : '<i class="sym-arch-new">nuovo</i> '}${a.partial ? '<i class="sym-arch-new part">intermedio</i> ' : ''}${a.gh ? '<i class="sym-arch-cloud" title="Salvato anche su GitHub">☁️</i> ' : ''}${E(a.title)}</b>
        <small>${E(symArchDate(a.t))} · ${a.kind === 'opera' ? `🎁 creato insieme · ${a.turn} contributi` : `${a.turn} interventi`}${a.st?.mins ? ` · ${a.st.mins} min` : ''}${a.j?.valore_aggiunto?.voto ? ` · valore aggiunto ${E(symRecapVote(a.j.valore_aggiunto.voto))}/10` : ''}</small>
        ${a.j?.esito || a.j?.sintesi ? `<span>${E(symRecapTxt(a.j.esito || a.j.sintesi).slice(0, 160))}${symRecapTxt(a.j.esito || a.j.sintesi).length > 160 ? '…' : ''}</span>` : a.kind === 'opera' && a.summary ? `<span>${E(symLabShort(a.summary, 160))}</span>` : ''}</button>
      <div class="sym-arch-act"><button type="button" class="sym-btn" data-act="pdf" ${a.hasPdf ? '' : 'disabled'} title="Apri il PDF" aria-label="Apri il PDF">📄</button><button type="button" class="sym-btn" data-act="del" title="Elimina" aria-label="Elimina">🗑</button></div>
    </div>`).join('');
}
async function symArchShow(id = null) {
  const box = symEl('symRecap'); if (!box) return;
  symRecapStop();
  if (!symArch.list.length) await symArchLoad();
  if (id != null) {
    const a = symArch.list.find(x => x.id === id); if (!a) return;
    symRecap.mode = 'item'; symRecap.item = a; symArchSeen(id).then(symArchButton);
  } else { symRecap.mode = 'list'; symRecap.item = null; symGhLoad(true); }
  box.hidden = false; symRecapRender(); symEl('symRecapBody').scrollTop = 0;
}
async function symArchClick(ev) {
  const b = ev.target.closest('[data-act]');
  if (b?.dataset.act === 'refresh') return symRecapClick();
  if (b?.dataset.act === 'ghrefresh') return symGhLoad(true);
  if (b?.dataset.act === 'ghpdf') return symGhOpen(b.closest('[data-gh]')?.dataset.gh);
  if (b?.dataset.act === 'ghsave') return symGhSave();
  const row = b?.closest('.sym-arch-row'); if (!row) return;
  const id = +row.dataset.id, a = symArch.list.find(x => x.id === id); if (!a) return;
  if (b.dataset.act === 'open') return symArchShow(id);
  if (b.dataset.act === 'pdf') return symArchOpenPdf(a);
  if (b.dataset.act === 'del') {
    if (!confirm(`Eliminare il simposio «${a.title}» dall'archivio?`)) return;
    try { await symArchTx('readwrite', s => s.delete(id)); } catch {}
    await symArchLoad(); symRecapRender();
  }
}
// apre il PDF salvato: nell'app Android con il lettore PDF predefinito del telefono, altrove in una nuova scheda
async function symArchOpenPdf(a) {
  if (!a) return;
  const full = await symArchGet(a.id), blob = full?.pdf;
  if (!blob) { toast('Il PDF di questo simposio non è più disponibile.'); return; }
  if (window.KairosFiles && a.uri) { try { KairosFiles.openFile(a.uri, 'application/pdf'); return; } catch {} }
  await symOpenPdf(blob, a.name || 'simposio-rapporto.pdf', (uri) => { a.uri = uri; symArchTx('readwrite', s => s.put({ ...full, uri })).catch(() => {}); });
}
// apre un PDF: nell'app Android con il lettore predefinito del telefono (passando dalla cartella Download › Kairos), altrove in una scheda
async function symOpenPdf(blob, name, onUri) {
  if (window.KairosFiles) {
    try {
      const r = await saveFile(name, blob, true); rememberSaved(r, blob);
      if (r.uri) { onUri?.(r.uri); KairosFiles.openFile(r.uri, r.mime || 'application/pdf'); }
      else toast(`📑 PDF salvato ${r.where}`);
      return;
    } catch (e) { warn('simposio', 'PDF non aperto', e?.message || String(e)); }
  }
  const url = URL.createObjectURL(blob), w = symNoPdfView() ? null : window.open(url, '_blank');
  if (w) { w.opener = null; setTimeout(() => URL.revokeObjectURL(url), 120000); return; }
  URL.revokeObjectURL(url);
  const r = await symRepDownload(blob, name, true); if (r) { toast(`📑 Rapporto salvato ${r.where}: ${r.name}`); symRepOpen(r); }
}
// alla riapertura dell'app: un simposio concluso di cui non hai ancora visto il resoconto
function symArchNotice() {
  const a = symArch.list.find(x => !x.seen);
  if (!a || (typeof sym !== 'undefined' && (sym.on || sym.ending))) return;
  setTimeout(() => {
    toast(`📚 Il simposio «${a.title}» è concluso: resoconto e PDF sono in Impostazioni → Carattere → «📚 Simposi salvati» (o di' «simposi salvati»).`);
    clearTimeout(toast.t); toast.t = setTimeout(() => symEl('toast')?.classList.remove('show'), 9000);   // più tempo per leggerlo
  }, 2500);
}

/* ---------- archivio su GitHub: i PDF visibili da tutti i dispositivi ----------
   A fine simposio il rapporto PDF e il resoconto in Markdown vanno anche su GitHub, nel ramo «simposi» (cartella
   «simposi») del repository: con il server delle chiavi (che ha GITHUB_TOKEN) oppure con un token personale scritto in
   Impostazioni → Carattere. Da qualsiasi dispositivo «📚 Simposi salvati» li elenca e li apre; si vedono anche su github.com. */
const SYM_GH_BRANCH = 'simposi', SYM_GH_DIR = 'simposi';
const symGh = { list: null, url: '', err: '', busy: false, loading: false };
const symGhToken = () => String(S.ghToken || '').trim();
const symGhSrv = () => !symGhToken() && !!proxy.github && proxy.base === proxyBase();
const symGhOn = () => !!symGhToken() || symGhSrv();
function symGhRepo() {
  const own = String(S.ghRepo || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$|\/+$/g, '');
  if (own) return own;
  if (symGhSrv()) return proxy.github;
  const m = /^([\w-]+)\.github\.io$/.exec(location.hostname), seg = location.pathname.split('/').filter(Boolean)[0];
  return m && seg ? `${m[1]}/${seg}` : 'fabb12/kairos';
}
const symGhWhere = () => `github.com/${symGhRepo()} › ${SYM_GH_BRANCH}`;
// con il token personale: le stesse chiamate del Worker, direttamente dal browser
async function symGhApi(path, opt = {}) {
  const r = await netFetch(`https://api.github.com/repos/${symGhRepo()}${path}`, { method: opt.method || 'GET', body: opt.body ? JSON.stringify(opt.body) : undefined,
    headers: { authorization: `Bearer ${symGhToken()}`, accept: opt.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(opt.body ? { 'content-type': 'application/json' } : {}) } });
  if (opt.raw && r.ok) return r;
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(r.status === 401 ? 'token GitHub non valido' : r.status === 403 || r.status === 404 ? `il token non può scrivere in ${symGhRepo()}` : `GitHub ${r.status}: ${d.message || 'errore'}`); e.status = r.status; throw e; }
  return d;
}
async function symGhHead() {
  try { return (await symGhApi(`/git/ref/heads/${SYM_GH_BRANCH}`)).object.sha; } catch (e) { if (e.status !== 404) throw e; }
  const tree = await symGhApi('/git/trees', { method: 'POST', body: { tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: '# Simposi di Kairos\n\nRapporti PDF e resoconti dei simposi, salvati dall\'app nella cartella `simposi`.\n' }] } });
  const c = await symGhApi('/git/commits', { method: 'POST', body: { message: 'Archivio dei simposi di Kairos', tree: tree.sha, parents: [] } });
  await symGhApi('/git/refs', { method: 'POST', body: { ref: `refs/heads/${SYM_GH_BRANCH}`, sha: c.sha } });
  return c.sha;
}
async function symGhPut(files, message) {
  if (symGhSrv()) {
    const r = await netFetch(proxy.base + '/simposi', { method: 'POST', headers: { 'content-type': 'application/json', ...(S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {}) }, body: JSON.stringify({ files, message }) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'server delle chiavi: errore ' + r.status); return d;
  }
  const head = await symGhHead(), base = await symGhApi(`/git/commits/${head}`), tree = [];
  for (const f of files) { const b = await symGhApi('/git/blobs', { method: 'POST', body: { content: f.b64, encoding: 'base64' } }); tree.push({ path: `${SYM_GH_DIR}/${f.name}`, mode: '100644', type: 'blob', sha: b.sha }); }
  const t = await symGhApi('/git/trees', { method: 'POST', body: { base_tree: base.tree.sha, tree } });
  const c = await symGhApi('/git/commits', { method: 'POST', body: { message, tree: t.sha, parents: [head] } });
  await symGhApi(`/git/refs/heads/${SYM_GH_BRANCH}`, { method: 'PATCH', body: { sha: c.sha } });
  return { ok: true, url: `https://github.com/${symGhRepo()}/tree/${SYM_GH_BRANCH}/${SYM_GH_DIR}` };
}
async function symGhGetList() {
  if (symGhSrv()) {
    const r = await netFetch(proxy.base + '/simposi', { headers: S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {} });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'errore ' + r.status); return d;
  }
  const url = `https://github.com/${symGhRepo()}/tree/${SYM_GH_BRANCH}/${SYM_GH_DIR}`;
  let items; try { items = await symGhApi(`/contents/${SYM_GH_DIR}?ref=${SYM_GH_BRANCH}`); } catch (e) { if (e.status === 404) return { files: [], url }; throw e; }
  return { url, files: items.filter(x => x.type === 'file' && /\.(pdf|md)$/.test(x.name)).map(x => ({ name: x.name, size: x.size, url: x.html_url })) };
}
async function symGhGetFile(name) {
  if (symGhSrv()) {
    const r = await netFetch(proxy.base + '/simposi?file=' + encodeURIComponent(name), { headers: S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {} });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'errore ' + r.status); return r.blob();
  }
  const r = await symGhApi(`/contents/${SYM_GH_DIR}/${encodeURIComponent(name)}?ref=${SYM_GH_BRANCH}`, { raw: true });
  return new Blob([await r.arrayBuffer()], { type: name.endsWith('.pdf') ? 'application/pdf' : 'text/markdown' });
}
const symGhB64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const symGhUtf8 = (t) => btoa(unescape(encodeURIComponent(t)));
// il nome nel repository: data e ora d'inizio, poi il titolo (lo stesso simposio si sovrascrive, non si duplica)
function symGhBase(t0 = sym.t0, title = sym.title) {
  const d = new Date(t0 || Date.now()), p = (n) => String(n).padStart(2, '0');
  const slug = symNorm(title || '').split(' ').filter(Boolean).slice(0, 6).join('-') || 'simposio';
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}-${slug}`;
}
// il resoconto in Markdown: si legge direttamente su github.com, anche dal telefono
function symGhMd(j = symRep.j) {
  const st = symRepStats(), arr = (v) => Array.isArray(v) ? v.filter(Boolean) : [], d = new Date(sym.t1 || Date.now());
  const L = [`# Simposio: ${sym.title || 'senza titolo'}`, '', `*${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })} · ${sym.turn} interventi${st.mins ? ` · ${st.mins} ${st.mins === 1 ? 'minuto' : 'minuti'}` : ''}${symRep.partial ? ' · riassunto intermedio, simposio in corso' : ''}*`, '',
    `**Al tavolo:** ${sym.experts.map(e => `${e.name} (${e.role}${symProvTag(e)})`).join(', ')}`, '', `**Tesi in esame:** «${sym.thesis}»`, '', `📄 Rapporto completo: [${symGhBase()}.pdf](${symGhBase()}.pdf)`, ''];
  L.push('## In breve', '', j?.sintesi || sym.summary || '_Sintesi non disponibile._', '');
  if (j?.esito) L.push(`**Esito.** ${j.esito}`, '');
  const story = symStory(j);
  if (story.length) L.push('## Che cosa è successo', '', story.join('\n\n'), '');
  L.push('## Come si schierano', '', symCampsText(true) || '–', '');
  const ties = symRelTop();
  if (ties.length) L.push('## Chi con chi, chi contro chi', '', symRelSay(), '', ...ties.map(p => { const w = symRelWhy(p); return `- **${w.who}** ${w.text}`; }), '');
  {
    const gs = symThoughtGroups({ arch: false });
    if (gs.length || j?.pensieri_nascosti) {
      L.push('## Pensieri nascosti', '', '*Quello che ognuno pensava mentre parlava l\'altro, senza dirlo.*', '');
      if (j?.pensieri_nascosti) L.push(j.pensieri_nascosti, '');
      gs.forEach(g => { L.push(`**${g.who}**`, ''); symSpread(g.items, 2).forEach(t => L.push(`- *${t.when}:* «${t.text}»`)); L.push(''); });
    }
  }
  if (arr(j?.temi).length) { L.push('## Di cosa si è parlato', ''); arr(j.temi).forEach(t => { L.push(`### ${t.titolo || ''}`, '', t.sintesi || ''); arr(t.posizioni).forEach(p => p.tesi && L.push(`- **${symFind(p.chi)?.first || p.chi}:** ${p.tesi}`)); L.push(''); }); }
  if (arr(j?.punti).length) { L.push('## Punti salienti', ''); arr(j.punti).forEach(p => L.push(`- **${String(p.tipo || 'interessante').toUpperCase()}** · ${p.testo}${p.perche ? ` — ${p.perche}` : ''}`)); L.push(''); }
  if (arr(j?.idee_nuove).length) { L.push('## Idee nate dal confronto', ''); arr(j.idee_nuove).forEach(i => L.push(`- **${i.idea}**${i.origine ? ` — ${i.origine}` : ''}`)); L.push(''); }
  const va = j?.valore_aggiunto;
  if (va) L.push('## Valore aggiunto', '', `${va.voto ? `**${symRecapVote(va.voto)}/10.** ` : ''}${va.giudizio || ''}`, '', ...(va.prima ? [`- **All'inizio:** ${va.prima}`] : []), ...(va.dopo ? [`- **Alla fine:** ${va.dopo}`] : []), '');
  if (arr(j?.domande_aperte).length) { L.push('## Domande aperte', ''); arr(j.domande_aperte).forEach(q => L.push(`- ${q}`)); L.push(''); }
  L.push(`## Numeri`, '', `Consenso ${symPct(st.consenso)} · polarizzazione ${symPct(st.polar)} · idee nuove ${st.ideas} · cambi d'idea ${st.cambi} · interruzioni ${st.tagli}`, '', '---', '*Salvato da Kairos*', '');
  return L.join('\n');
}
// salva PDF e resoconto del simposio in corso di lettura (dopo la fine, o a mano dall'archivio)
// un salvataggio alla volta; quello automatico (quiet) riprova da solo. Se non riesce, il rapporto resta segnato «da salvare»
// nell'archivio e parte alla prossima occasione (symGhFlush): riapertura dell'app, ritorno della rete
function symGhSave(quiet = false) {
  if (!symGhOn() || !symRep.blob) return Promise.resolve(null);
  const base = symGhBase(), snap = { id: sym.t0, base, key: symRep.key, blob: symRep.blob, md: symGhMd(), msg: symGhMsg() };
  return symGh.job = Promise.resolve(symGh.job).then(() => symGhSend(snap, quiet));
}
const symGhMsg = () => `Simposio: ${sym.title || 'senza titolo'} (${sym.turn} interventi${symRep.partial ? ', intermedio' : ''})`;
async function symGhSend(x, quiet) {
  symGh.busy = true;
  try {
    for (let k = 0; ; k++) {
      symGh.err = '';
      try {
        const r = await symGhPut([{ name: x.base + '.pdf', b64: await symGhB64(x.blob) }, { name: x.base + '.md', b64: symGhUtf8(x.md) }], x.msg);
        symGh.list = null;
        await symGhDone(x);
        dbg('simposio', 'salvato su GitHub', { file: x.base, dove: symGhWhere() });
        if (!quiet || !document.hidden) toast(`☁️ Salvato su GitHub (${symGhWhere()}): lo vedi da qualsiasi dispositivo`);
        return r;
      } catch (e) {
        symGh.err = e?.message || String(e);
        warn('simposio', 'salvataggio su GitHub non riuscito', symGh.err);
        if (!quiet || k >= 3) { toast(`☁️ Non sono riuscito a salvare su GitHub: ${symGh.err}.${quiet ? ' Riprovo quando riapri l\'app.' : ''}`); return null; }
        await symSleep(20000 * (k + 1));   // rete del telefono, server occupato
      }
    }
  } finally { symGh.busy = false; if ((symRecap.mode === 'list' || symLabData()) && !symEl('symRecap')?.hidden) symRecapRender(); }
}
// salvato: nell'archivio locale compare ☁️ e non è più «da salvare» (a meno che intanto il rapporto sia cambiato)
async function symGhDone(x) {
  try {
    await symArch.saving;
    await symArchTx('readwrite', s => { const r = s.get(x.id); r.onsuccess = () => { const a = r.result; if (a) s.put({ ...a, gh: x.base, ghTodo: a.ghTodo && a.ghTodo.key !== x.key ? a.ghTodo : null }); }; });
    await symArchLoad();
  } catch {}
}
// i rapporti rimasti da salvare (app chiusa dal sistema, rete assente): si caricano adesso
async function symGhFlush() {
  if (symGh.busy || symGh.flushing || !symGhOn() || sym.setup.gh === false || navigator.onLine === false) return;
  symGh.flushing = true;
  try {
    if (!symArch.list.length) await symArchLoad();
    for (const a of symArch.list.filter(a => a.ghTodo)) {
      const full = await symArchGet(a.id); if (!full?.pdf || !full.ghTodo) continue;
      const job = symGh.job = Promise.resolve(symGh.job).then(() => symGhSend({ id: a.id, blob: full.pdf, ...full.ghTodo }, true));
      if (!await job) break;
    }
  } finally { symGh.flushing = false; }
}
async function symGhLoad(force = false) {
  if (!symGhOn() || symGh.loading || (symGh.list && !force)) return;
  symGh.loading = true; symGh.err = '';
  try { const d = await symGhGetList(); symGh.list = (d.files || []).sort((a, b) => b.name.localeCompare(a.name)); symGh.url = d.url || ''; }
  catch (e) { symGh.err = e?.message || String(e); symGh.list = null; }
  symGh.loading = false;
  if (symRecap.mode === 'list' && !symEl('symRecap')?.hidden) symRecapRender();
}
function symGhHtml() {
  const E = symEsc;
  if (!symGhOn()) return `<h4>☁️ Su GitHub</h4><p class="sym-muted">Per vedere i simposi da altri dispositivi, salvali su GitHub: aggiungi <b>GITHUB_TOKEN</b> al server delle chiavi oppure scrivi un token in Impostazioni → Carattere → «Archivio su GitHub».</p>`;
  const head = `<h4>☁️ Su GitHub <small>${E(symGhWhere())}${symGh.url ? ` · <a href="${E(symGh.url)}" target="_blank" rel="noopener">apri su github.com</a>` : ''}</small> <button type="button" class="sym-btn" data-act="ghrefresh" title="Aggiorna l'elenco">🔄</button></h4>`;
  if (symGh.loading && !symGh.list) return head + '<p class="sym-muted">Carico l\'elenco…</p>';
  if (symGh.err && !symGh.list) return head + `<p class="sym-muted">Non riesco a leggere l'elenco: ${E(symGh.err)}</p>`;
  const pdfs = (symGh.list || []).filter(f => f.name.endsWith('.pdf'));
  if (!pdfs.length) return head + '<p class="sym-muted">Ancora nessun simposio su GitHub: il prossimo che finisce si salva lì da solo.</p>';
  const md = new Map((symGh.list || []).filter(f => f.name.endsWith('.md')).map(f => [f.name.replace(/\.md$/, ''), f]));
  return head + pdfs.map(f => {
    const b = f.name.replace(/\.pdf$/, ''), m = /^(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)-(.*)$/.exec(b);
    const title = m ? m[6].replace(/-/g, ' ') : b, when = m ? `${+m[3]}/${+m[2]}/${m[1]} · ${m[4]}:${m[5]}` : '';
    return `<div class="sym-arch-row gh" data-gh="${E(f.name)}"><button type="button" class="sym-arch-main" data-act="ghpdf"><b>${E(title.charAt(0).toUpperCase() + title.slice(1))}</b><small>${E(when)}${f.size ? ` · ${Math.round(f.size / 1024)} kB` : ''}</small></button>` +
      `<div class="sym-arch-act"><button type="button" class="sym-btn" data-act="ghpdf" title="Apri il PDF" aria-label="Apri il PDF">📄</button>${md.get(b)?.url ? `<a class="sym-btn" href="${E(md.get(b).url)}" target="_blank" rel="noopener" title="Resoconto su github.com" aria-label="Resoconto su github.com">📝</a>` : ''}</div></div>`;
  }).join('');
}
async function symGhOpen(name) {
  toast('☁️ Scarico il PDF da GitHub…');
  try { await symOpenPdf(await symGhGetFile(name), name); }
  catch (e) { toast(`Non riesco ad aprire il PDF: ${e?.message || e}`); }
}

// dove finiscono i simposi su GitHub (sotto la casella del simposio e in Impostazioni)
function symGhHint() {
  const txt = symGhToken() ? `Con il tuo token, in ${symGhWhere()} (cartella «${SYM_GH_DIR}»).`
    : symGhSrv() ? `Con il server delle chiavi, in ${symGhWhere()} (cartella «${SYM_GH_DIR}»).`
    : 'Non attivo: serve un token GitHub (qui sotto) oppure GITHUB_TOKEN sul server delle chiavi.';
  for (const id of ['symRepGhHint', 'sGhHint']) { const h = symEl(id); if (h) h.textContent = txt; }
}

function symRepButtons(busy = !!symRep.busy) {
  const b = symEl('symPdf'); if (!b) return;
  if (sym.lab) {   // «Creare insieme»: a lavoro finito il risultato e il suo PDF
    const ok = !!sym.lab.finale, rb = symEl('symRecapBtn');
    b.hidden = !ok; b.disabled = false; b.innerHTML = '⬇️ <span>Scarica PDF</span>'; b.classList.toggle('ready', ok);
    rb.hidden = !ok; rb.innerHTML = '🎁 <span class="keep">Risultato</span>'; symArchButton();
    return;
  }
  b.hidden = sym.turn < 2;
  b.disabled = busy;
  b.innerHTML = busy ? '⏳ <span>Preparo…</span>' : sym.on ? '⬇️ <span>PDF finora</span>' : '⬇️ <span>Scarica PDF</span>';
  b.classList.toggle('ready', !!symRep.blob && symRep.key === symRepKey());
  const rb = symEl('symRecapBtn'); if (rb) { rb.hidden = sym.turn < 2; rb.innerHTML = sym.on ? '📋 <span>Riassunto</span>' : '📋 <span>Resoconto</span>'; }
  symArchButton();
  if (symEl('symRecap') && !symEl('symRecap').hidden) symRecapRender();
  const card = document.querySelector('#symObs .sym-pdfcard');
  if (card) card.outerHTML = symRepCard();
}
// riquadro nell'Osservatorio, alla fine: «Scarica il rapporto PDF»
function symRepCard() {
  if (sym.on || sym.turn < 2) return '';
  const ready = symRep.blob && symRep.key === symRepKey();
  return `<section class="sym-card wide sym-pdfcard"><h4>📑 Rapporto PDF</h4><p>${symRep.busy ? 'Lo sto preparando: sintesi, punti nuovi e interessanti, valore aggiunto, tutte le statistiche e il verbale…'
    : ready ? `Pronto: <b>${symEsc(symRep.name)}</b>` : 'Tutto quello che si è detto, con i punti nuovi evidenziati, il valore aggiunto del confronto, le statistiche dell\'Osservatorio e il verbale completo.'}</p>` +
    `<button type="button" class="sym-btn" data-pdf ${symRep.busy ? 'disabled' : ''}>${symRep.busy ? '⏳ Preparo…' : '⬇️ Scarica PDF'}</button>` +
    `<small class="sym-muted"> Sintesi scritta con: ${symEsc(symRep.model || symRepModel().label || S.model)}</small></section>`;
}
function symRepInit() {
  symEl('symPdf')?.addEventListener('click', symRepClick);
  symEl('symRecapBtn')?.addEventListener('click', symRecapClick);
  symEl('symRecapClose')?.addEventListener('click', symRecapHide);
  symEl('symRecapSpeak')?.addEventListener('click', symRecapSpeak);
  symEl('symRecapPdf')?.addEventListener('click', () => symRecap.mode === 'item' ? symArchOpenPdf(symRecap.item) : symRepClick());
  symEl('symRecapBack')?.addEventListener('click', () => symArchShow());
  symEl('symRecapArch')?.addEventListener('click', () => symArchShow());
  symEl('symArchBtn')?.addEventListener('click', () => symArchShow());
  symEl('symArchSetup')?.addEventListener('click', () => symArchShow());
  symEl('btnSymArchive')?.addEventListener('click', () => { if (!sym.open) symOpen(); symArchShow(); });
  symEl('symRecapBody')?.addEventListener('click', symArchClick);
  symArchLoad().then(symArchNotice);
  document.addEventListener('visibilitychange', symRecapReturn);
  addEventListener('focus', symRecapReturn);
  addEventListener('online', () => setTimeout(symRepRetryAuto, 2000));
  symEl('symObs')?.addEventListener('click', (e) => { if (e.target.closest('[data-pdf]')) symRepClick(); });
  const sel = symEl('symRepModel'), inp = symEl('symRepCustom'), pdf = symEl('symRepPdf');
  if (!sel) return;
  const v = sym.setup.repModel || 'auto', known = v === 'auto' || v === 'same';
  sel.value = known ? v : 'custom'; inp.value = known ? '' : v; inp.hidden = known;
  pdf.checked = sym.setup.pdf !== false;
  const auto = symEl('symRepAuto');
  if (auto) { auto.checked = sym.setup.autoRecap !== false; auto.addEventListener('change', () => { sym.setup.autoRecap = auto.checked; symSave(); }); }
  const hint = () => { const h = symEl('symRepHint'); if (!h) return; const m = symRepModel(); h.textContent = sel.value === 'auto' ? `Ora: ${m.label || 'il modello del simposio'}${m.why ? ` (${m.why})` : ''}.` : ''; };
  sel.addEventListener('change', () => { inp.hidden = sel.value !== 'custom'; sym.setup.repModel = sel.value === 'custom' ? inp.value.trim() || 'auto' : sel.value; symSave(); hint(); if (sel.value === 'custom') inp.focus(); });
  inp.addEventListener('change', () => { sym.setup.repModel = inp.value.trim() || 'auto'; symSave(); });
  pdf.addEventListener('change', () => { sym.setup.pdf = pdf.checked; symSave(); });
  const gh = symEl('symRepGh');
  if (gh) {
    gh.checked = sym.setup.gh !== false;
    gh.addEventListener('change', () => { sym.setup.gh = gh.checked; symSave(); symGhHint(); });
    symGhHint(); setTimeout(symGhHint, 4000);   // il server delle chiavi risponde dopo l'avvio
  }
  setTimeout(symGhFlush, 9000);   // quando il server delle chiavi ha risposto
  addEventListener('online', () => setTimeout(symGhFlush, 3000));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(symGhFlush, 3000); });
  for (const id of ['sGhRepo', 'sGhToken']) symEl(id)?.addEventListener('input', () => { symGh.list = null; symGhHint(); });
  symEl('btnShowGhToken')?.addEventListener('click', () => { const t = symEl('sGhToken'), sh = t.type === 'password'; t.type = sh ? 'text' : 'password'; symEl('btnShowGhToken').textContent = sh ? 'Nascondi' : 'Mostra'; });
  symEl('symGo')?.addEventListener('click', () => {
    symRep.blob = null; symRep.j = null; symRep.model = ''; symRep.partial = false; symRep.saved = null; symRep.turnAt = 0; symRep.err = ''; symRep.retried = 0; symRep.dl = ''; symRecap.pending = false; symRecapHide();
    // per avvisarti quando il simposio finisce mentre l'app è in secondo piano (nel browser; l'app Android ha la sua notifica)
    try { if (!window.KAIROS_APP && window.Notification && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch {}
  });
  hint();
}
symRepInit();
