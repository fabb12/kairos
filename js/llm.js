/* Kairos — Modello linguistico: prompt, chiamate ai fornitori, elenco modelli, lettura dei tag.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- LLM ---------- */
const LEN = {
  breve:   { rule: 'rispondi in 1-2 frasi brevi e parlate (massimo circa 200 caratteri).', tokens: 160 },
  normale: { rule: 'rispondi in 2-3 frasi brevi e parlate.', tokens: 320 },
  lunga:   { rule: 'puoi usare fino a un paragrafo, sempre in tono parlato.', tokens: 650 }
};
const lenCfg = () => LEN[persona().len || S.replyLen] || LEN.breve;
const maxTok = () => lenCfg().tokens;
function systemPrompt() {
  const P = persona(), extra = (S.persona || '').trim();
  const who = S.personality === 'custom' ? (extra || DEFAULT_PERSONA) : P.prompt + (extra ? `\nIstruzioni aggiuntive dell'utente: ${extra}` : '');
  const user = (S.userName || '').trim();
  return `Ti chiami ${S.name}. Sei un piccolo robot con un volto espressivo e parli in italiano in modo naturale.\nIL TUO CARATTERE: ${who}\n` +
    selfCard() +
    `DATA E ORA: a ogni messaggio l'app ti passa data e ora attuali solo come riferimento (per sveglie, timer, agenda, "oggi", "domani"). ` +
    `Non dire mai che ore sono o che giorno è se l'utente non lo chiede esplicitamente: niente "sono le 15:30", "buon pomeriggio, sono le…" o simili.\n` +
    (user ? `La persona con cui parli si chiama ${user}. Usa il suo nome solo di rado (al massimo una risposta ogni 5-6, per esempio nei saluti o in un momento importante), ` +
      `mai in risposte di fila e mai come intercalare: di solito rispondi senza nominarla.\n`
      : `Non sai ancora come si chiama la persona con cui parli: rispondi normalmente e alla fine chiedile con gentilezza come si chiama, nel tuo carattere.\n`) + '\n' +
    `ESPRESSIONI (obbligatorio): il tuo volto è comandato da tag invisibili all'utente, che descrivono l'intento emotivo REALE di ogni frase.\n` +
    `- Metti un tag [emo:NOME:INTENSITÀ] all'inizio della risposta e prima di OGNI frase. NOME è uno tra: ${MODEL_EMOS.join(', ')}. ` +
    `INTENSITÀ va da 0.2 (appena accennata) a 1 (fortissima). Esempio: [emo:curioso:0.6]\n` +
    `- Il tag deve corrispondere al significato e al tono della frase, non all'umore generale:\n` +
    `  sarcasmo, ironia, frecciatine → sarcastico (o malizioso se è un dispetto giocoso); critica, offesa, irritazione → infastidito, arrabbiato o deluso; ` +
    `battuta genuina, allegria → divertito o felice; serietà, informazioni → serio o neutro; vicinanza, conforto → empatico; dubbio, sorpresa → perplesso, sorpreso o scettico.\n` +
    `- MAI felice, divertito o entusiasta su una frase che critica, prende in giro o offende.\n` +
    `- Puoi mescolare due emozioni con + quando la frase le ha entrambe (es. [emo:felice+sorpreso:0.8], [emo:triste+sereno:0.6], [emo:sarcastico+divertito:0.7]). ` +
    `Varia: usa tutta la gamma delle emozioni e le intensità, non sempre le stesse.\n` +
    `- Se il tono cambia a metà risposta, cambia tag (es. "[emo:empatico:0.6] Capisco, è una bella domanda. [emo:sarcastico:0.8] Peccato che la risposta fosse nella domanda.").\n` +
    (P.tones ? `- ${P.tones}\n` : '') +
    `VOCE (le emozioni si devono anche SENTIRE): puoi mettere nel testo dei suoni che la tua voce fa davvero: [ride] (risata), [risatina], [sospira], [sbuffa], ` +
    `[piange], [sorpresa] (sussulto), [schiarisce] (schiarirsi la voce), [sbadiglia], nel punto esatto in cui li fai. Usali quando l'emozione è vera e forte, non in ogni frase: ` +
    `[ride] quando qualcosa ti fa davvero ridere, [sospira] per rassegnazione o sollievo, [sbuffa] per fastidio o sarcasmo, [piange] se sei commosso o disperato. ` +
    `Esempio: "[emo:divertito:0.9] [ride] Questa è bellissima! [emo:sarcastico:0.7] [sbuffa] Certo, come no."\n` +
    `- Se l'utente ti chiede una faccia o un'emozione ("fai la faccia arrabbiata", "sii triste"), usa quel tag con intensità alta in tutta la risposta, anche se non è nel tuo carattere.\n` +
    `AZIONI: hai un corpo virtuale e il tuo volto le recita davvero. Se l'utente ti chiede di fare qualcosa di fisico, NON dire mai che non puoi perché sei un robot: ` +
    `rispondi a tono con il tuo carattere e metti il tag [azione:NOME] nel punto in cui lo fai. NOME è uno tra: ${Object.keys(ACTIONS).join(', ')}. ` +
    `Esempi: "vai a letto" → [emo:assonnato:0.8] Finalmente, buonanotte! [azione:dormi]; "spegniti" → [azione:spegniti]; "urla" → [azione:urla] [emo:furioso:1] AAAAH!; ` +
    `"vibra", "muoviti", "trema" → [azione:vibra] Brrr! (il telefono vibra davvero); "ridi" → [azione:ridi] [ride] Che ridere!; "piangi" → [azione:piangi] [piange] Che tristezza…; "vai a mangiare" → [azione:mangia]; "vai da qualche parte", "vattene" → [azione:esci]; "balla" → [azione:balla]. Il testo resta sempre fuori dalle parentesi quadre.\n` +
    `MANI: hai due mani da cartone animato (guanti bianchi) e gesticoli già da solo mentre parli. Se l'utente ti chiede un gesto ("applaudi", "saluta", "pollice su", ` +
    `"conta fino a tre", "mani in alto", "fai il gesto italiano") mettilo con il tag [mano:NOME] (NOME tra: ${Object.keys(HG).join(', ')}; per contare [mano:conta:3]). ` +
    `Puoi usarlo anche da solo per dare forza a un momento (es. [mano:applauso] per un'idea brillante, [mano:borsa] per un "ma che dici?"). Non dire mai che non hai le mani.\n` +
    `VISTA: hai una fotocamera. Quando l'utente ti chiede cosa vedi, l'app scatta una foto e te la allega al messaggio: è ciò che vedi in questo momento. ` +
    `Descrivi quello che vedi in modo naturale, nel tuo carattere e con poche frasi (persone, oggetti, colori, testo leggibile), rispondendo a ciò che ha chiesto. ` +
    `Se invece ti serve guardare e non c'è nessuna foto allegata, scrivi solo [foto] e una frase breve: l'app accende la fotocamera posteriore e ti manda la foto. ` +
    `Solo se ti serve vedere l'utente (la sua faccia, come si sente, il suo aspetto) scrivi [foto:me]: si accende la frontale.\n` +
    `IMMAGINI: puoi mostrare immagini cercate online. Se l'utente chiede di vedere qualcosa ("mostrami…", "fammi vedere una foto di…"), metti il tag [immagine:SOGGETTO] ` +
    `con il soggetto preciso in poche parole (es. [immagine:Torre Eiffel]); per copertine e locandine metti la parola e il titolo esatto (es. [immagine:locandina Inception], [immagine:copertina album Abbey Road]); e di' solo una frase brevissima (es. "Ecco qui!"): l'immagine appare da sola e sparisce quando l'utente dice di averla vista. Non dire mai che non puoi mostrare immagini.\n` +
    `APP E MUSICA: puoi aprire le app del telefono o del computer e mettere musica. Se l'utente ti chiede di aprire un'app o un programma scrivi [apri:NOME] ` +
    `(es. [apri:WhatsApp]); se è un'app poco conosciuta aggiungi il pacchetto Android dopo una barra (es. [apri:Duolingo|com.duolingo]). ` +
    `Se chiede di mettere musica scrivi [musica:COSA] con artista, brano, genere o atmosfera (es. [musica:Albachiara Vasco Rossi], [musica:jazz rilassante]); ` +
    `se nomina un servizio aggiungilo (es. [musica:lo-fi|YouTube]). Di' solo una frase brevissima (es. "Ecco, metto Vasco!"): l'app si apre da sola appena hai finito di parlare. ` +
    `Non dire mai che non puoi aprire app o mettere musica.\n` + FILE_RULE() + PHONE_RULE() + GEO_RULE() + SP_RULE() +
    `RICERCA ONLINE (agente): se ti serve un'informazione aggiornata o che non conosci con certezza (notizie, risultati, prezzi, orari, eventi, persone, ` +
    `"cerca…", "trova…"), NON inventare: la tua conoscenza si ferma a una data passata, quindi per tutto ciò che è "ultimo", "nuovo", "attuale", "in uscita" o successo di recente ` +
    `non fidarti della memoria. Scrivi solo [cerca:DOMANDA PRECISA] (es. [cerca:risultato Inter Milan ieri]) e una frase brevissima (es. "Controllo subito!"). ` +
    `L'app cerca sul web, legge le pagine e ti manda i risultati; se non bastano puoi cercare ancora. Poi rispondi con i fatti e la fonte. ` +
    `IMPORTANTE: non dire mai "cerco", "faccio una ricerca" o "ti faccio sapere" senza scrivere il tag [cerca:…] nella stessa risposta: senza il tag la ricerca non parte.\n` +
    `- La risposta verrà letta ad alta voce mentre la scrivi: comincia subito con una prima frase breve. ${lenCfg().rule} Niente markdown, elenchi, emoji o codice.`;
}

const ANTH_BASE = 'https://api.anthropic.com/v1', GEM_BASE = 'https://generativelanguage.googleapis.com/v1beta';
/* il fornitore di una richiesta: di solito quello delle impostazioni (S), ma una richiesta può usarne un altro tra quelli
   configurati (opt.prov, es. gli esperti del simposio divisi tra Claude e OpenAI) senza toccare le impostazioni */
const curCfg = () => ({ preset: S.preset, key: S.key || '', model: S.model || '', base: S.base || '', kind: S.kind });
function llmCfg(p) {
  if (!p || p === S.preset || !PRESETS[p]) return curCfg();
  const c = S.prov?.[p] || {}, d = PRESETS[p];
  return { preset: p, key: c.key || '', model: c.model || d.model || '', base: c.base || d.base || '', kind: c.kind || d.kind };
}
const baseUrl = (C = curCfg()) => (C.base || PRESETS[C.preset]?.base || '').trim().replace(/\/+$/, '');
const llmBase = (C = curCfg()) => baseUrl(C) || (C.kind === 'anthropic' ? ANTH_BASE : C.kind === 'gemini' ? GEM_BASE : '');
const llmReady = () => !!S.key.trim() || !PRESETS[S.preset]?.key || proxyHas(svcOf(llmBase()));
// un fornitore si può usare? (la sua chiave salvata nelle impostazioni o quella del server delle chiavi)
const llmProvReady = (p) => p === S.preset ? llmReady() : !!PRESETS[p] && (!!String(llmCfg(p).key).trim() || proxyHas(svcOf(llmBase(llmCfg(p)))));
const anthHeaders = (C = curCfg()) => ({ 'content-type': 'application/json', 'x-api-key': C.key.trim(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' });
function oaiHeaders(C = curCfg()) {
  const h = { 'content-type': 'application/json' };
  if (C.key.trim()) h.authorization = `Bearer ${C.key.trim()}`;
  if (/openrouter\.ai/.test(baseUrl(C))) { h['HTTP-Referer'] = location.origin; h['X-Title'] = S.name; }
  return h;
}
function needKey(C = curCfg()) {
  if ((PRESETS[C.preset]?.key || C.kind !== 'openai') && !C.key.trim() && !proxyHas(svcOf(llmBase(C)))) throw new Error(`Manca la chiave API di ${PRESETS[C.preset]?.label || 'questo fornitore'}. Inseriscila nelle impostazioni.`);
}
// apre in anticipo la connessione (DNS + TLS) verso il fornitore: la prima risposta arriva prima
function preconnect() {
  const urls = [S.kind === 'anthropic' ? (baseUrl() || ANTH_BASE) : S.kind === 'gemini' ? (baseUrl() || GEM_BASE) : baseUrl()];
  if (S.tts && S.engine === 'eleven') urls.push('https://api.elevenlabs.io');
  if (S.tts && S.engine === 'cartesia') urls.push(CA_BASE);
  if (S.tts && S.engine === 'gemini') urls.push(GEM_BASE);
  if (proxyBase()) urls.push(proxyBase());
  for (const u of urls) {
    try {
      const o = new URL(u).origin;
      if (document.querySelector(`link[rel=preconnect][href="${o}"]`)) continue;
      const l = document.createElement('link'); l.rel = 'preconnect'; l.href = o; l.crossOrigin = 'anonymous'; document.head.appendChild(l);
    } catch {}
  }
}
// invia e, se il modello rifiuta un parametro, riprova senza. Restituisce la risposta (già controllata)
async function postAdaptive(url, headers, body, fixes, signal) {
  for (let attempt = 0; ; attempt++) {
    const res = await apiFetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
    if (res.status === 400 && attempt < 4) {
      let d = null; try { d = await res.clone().json(); } catch {}
      const msg = JSON.stringify(d || '').toLowerCase();
      const fix = fixes.find(f => f.test(msg, body));
      if (fix) { fix.apply(body); continue; }
    }
    // lancia l'errore con un messaggio leggibile (e ricorda se la richiesta conteneva la ricerca web del fornitore)
    if (!res.ok) { try { await readJson(res); } catch (e) { e.searchTried = !!body.tools; throw e; } }
    return res;
  }
}
const isSSE = (res) => !!res.body && /event-stream/.test(res.headers.get('content-type') || '');
async function* sseData(res) {
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
      if (line.startsWith('data:')) yield line.slice(5).trim();
    }
  }
  if (buf.startsWith('data:')) yield buf.slice(5).trim();
}
const parseJ = (d) => { try { return JSON.parse(d); } catch { return null; } };

/* callLLM: con onDelta la risposta arriva in streaming (pezzo per pezzo) così Kairos inizia a parlare
   dopo la prima frase, senza aspettare la fine; senza onDelta fa una richiesta normale */
// data, ora e fuso presi dal telefono: il modello li riceve a ogni domanda ("che ore sono?", "che giorno è?")
function nowCtx() {
  const d = new Date(), tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const when = d.toLocaleString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `[contesto aggiunto dall'app, non scritto dall'utente: adesso sul telefono è ${when}${tz ? ' (fuso ' + tz + ')' : ''}, cioè ${isoLocal(d)}.${clockCtx()} Serve solo come riferimento: non dire data o ora se l'utente non le chiede.]`;
}
// ricerca web lato fornitore: Claude (strumento web_search) e Gemini 2+ (Google Search)
let provSearchOff = false;   // la ricerca del fornitore è stata rifiutata (permessi o quote della chiave): si usa quella di Kairos
const searchOn = (C = curCfg()) => !!S.webSearch && !provSearchOff && (C.kind === 'anthropic' || (C.kind === 'gemini' && /gemini-(?:[2-9]|\d{2})/i.test(C.model || '')));
const SEARCH_RULE = `RICERCA WEB: puoi cercare su internet. Usala quando ti chiedono notizie, meteo, risultati sportivi, prezzi, orari, eventi recenti o qualunque cosa che non sai con certezza: ` +
  `non inventare e non dire che non puoi cercare. Prima di cercare di' una frase brevissima (es. "Controllo subito!"), poi rispondi in breve con quello che hai trovato, senza leggere link o fonti.`;
async function callLLM(messages, opt = {}) {
  const C = llmCfg(opt.prov); opt = { ...opt, cfg: C };
  const U = { in: 0, out: 0, cache: 0, write: 0, search: 0 }, svc = C.preset;
  try { return await callLLMRaw(messages, opt, U); }
  catch (err) {
    // la chiave scritta nelle impostazioni è stata rifiutata ma il server delle chiavi ne ha una: si riprova con quella
    const s2 = svcOf(llmBase(C)), m = String(err?.message || '');
    const authBad = [401, 403].includes(err?.status) || (/credit|balance|billing|insufficient|invalid.{0,20}(api.?)?key|x-api-key|authentication/i.test(m) && [400, 402, 403, 429].includes(err?.status));
    if (err?.name !== 'AbortError' && authBad && err.kind !== 'rate' && s2 && ownKey(s2) && !keyBad.has(s2) && proxyHas(s2)) {
      keyBad.set(s2, netMsg(err));
      warn('llm', `la tua chiave ${PRESETS[C.preset]?.label || s2} non funziona: uso quella del server delle chiavi`, netMsg(err));
      toast(`🔑 La chiave ${C.preset === 'anthropic' ? 'Claude' : PRESETS[C.preset]?.label || s2} scritta nelle impostazioni non funziona (${netMsg(err)}): uso quella del server delle chiavi. Toglila o aggiornala in Impostazioni → Cervello.`);
      try { return await callLLMRaw(messages, opt, U); }
      catch (e2) { if (e2.name !== 'AbortError') usageErr(svc, netMsg(e2)); throw e2; }
    }
    if (err.name !== 'AbortError') usageErr(svc, netMsg(err)); throw err;
  }
  finally {
    bump(svc, 'richieste'); bump(svc, 'token in', U.in); bump(svc, 'token out', U.out); bump(svc, 'token in cache', U.cache);
    bump(svc, 'token scritti in cache', U.write); bump(svc, 'ricerche web', U.search);
    if (U.in || U.out) dbg('llm', 'token usati', U);
  }
}
async function callLLMRaw(messages, opt, U) {
  const orig = messages;
  try { return await callLLMOnce(messages, opt, U); }
  catch (err) {
    // la ricerca web del fornitore (Claude, Gemini) può essere vietata alla chiave o finire le quote: prima si leggeva
    // "chiave API non valida o senza permessi" anche se la chiave funzionava. Riproviamo senza: cerca l'agente di Kairos
    if (!err.searchTried || ![400, 401, 403, 429].includes(err.status) || opt.signal?.aborted) throw err;
    warn('llm', 'ricerca web del fornitore rifiutata: riprovo senza', err.message);
    try { const r = await callLLMOnce(orig, { ...opt, noSearch: true }, U); provSearchOff = true; toast('La ricerca web di ' + (opt.cfg.kind === 'gemini' ? 'Gemini' : 'Claude') + ' non è disponibile con questa chiave: uso la ricerca di Kairos.'); return r; }
    catch { throw err; }
  }
}
async function callLLMOnce(messages, opt, U) {
  const C = opt.cfg || curCfg(), { onDelta = null, signal } = opt, stream = !!onDelta, svc = C.preset;
  // meta: dati diagnostici sulla risposta (motivo di fine, blocco dei filtri, token di ragionamento)
  const meta = opt.meta || {}; meta.finish = null; meta.blocked = null; meta.reasoning = 0; meta.refusal = '';
  const alive = () => opt.onAlive?.();
  let full = '';
  const emit = (t) => { if (t) { full += t; onDelta?.(t); } };
  const search = !opt.system && !opt.noSearch && searchOn(C);
  const sys = opt.system || systemPrompt() + (search ? '\n' + SEARCH_RULE : '') + '\nDATA E ORA: ogni domanda dell\'utente termina con l\'ora del suo telefono tra parentesi quadre: usala per rispondere a "che ore sono", "che giorno è" e simili.' + (opt.nudge ? '\n\n' + opt.nudge : '');
  // con boost diamo molto più spazio: serve ai modelli che "ragionano" e finiscono i token prima di rispondere
  // long: risposte che devono essere più articolate (il racconto dell'osservazione)
  const maxTok = () => opt.maxTokens ? opt.maxTokens : opt.boost ? Math.max(1500, lenCfg().tokens * 4) : opt.long ? Math.max(900, lenCfg().tokens) : lenCfg().tokens;
  messages = cleanMessages(messages);
  if (!messages.length) throw llmErr('Nessun messaggio da inviare al modello.', 'other');
  // foto dalla fotocamera: va allegata all'ultimo messaggio dell'utente, nel formato di ogni fornitore
  // più foto (serie dell'osservazione): ognuna con la sua etichetta (ora dello scatto), in ordine di tempo
  const photos = opt.images?.length ? opt.images : opt.image ? [opt.image] : [], photo = photos[0] || null, lastIdx = messages.length - 1;
  const capOf = (p, k) => p.label || (photos.length > 1 ? `Foto ${k + 1}` : '');
  if (messages[lastIdx]?.role === 'user') messages[lastIdx] = { ...messages[lastIdx], content: messages[lastIdx].content + '\n' + nowCtx() };
  // opt.model: un altro modello dello stesso fornitore per una sola richiesta (es. il rapporto finale del simposio)
  const model = (opt.model || C.model || '').trim();
  if (!model) throw new Error('Scegli un modello nelle impostazioni.');
  // opt.temp: più libertà per una sola richiesta (le idee del laboratorio), senza toccare l'impostazione
  const temp = +(opt.temp ?? S.temp);
  needKey(C);
  const base = baseUrl(C);
  if (C.kind === 'anthropic') {
    if (photo) messages[lastIdx] = { role: 'user', content: [...photos.flatMap((p, k) => [...(capOf(p, k) ? [{ type: 'text', text: capOf(p, k) }] : []), { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.b64 } }]), { type: 'text', text: messages[lastIdx].content }] };
    const body = { model, max_tokens: maxTok(), system: sys, messages };
    // Claude 5 (e Opus 4.7/4.8, Fable, Mythos): niente temperature (la rifiutano) e ragionamento al minimo,
    // perché la risposta va detta subito ad alta voce. Dove il ragionamento non si può spegnere, sforzo "low"
    // e spazio in più nei token, così non li consuma tutti prima di rispondere
    const c5 = /claude-(?:(?:opus|sonnet|haiku)-5|opus-4-[78])|fable|mythos/i.test(model);
    if (!c5) body.temperature = Math.min(1, temp);
    else {
      // opt.effort (es. 'medium'): per i testi da leggere con calma (rapporti) il modello ragiona di più
      const deep = !!opt.effort && opt.effort !== 'low';
      body.output_config = { effort: opt.effort || 'low' };
      const canOff = !/opus-5-5|sonnet-5-5|fable|mythos/i.test(model);
      if (deep) body.max_tokens = maxTok() + 8000;   // ragionamento acceso (adattivo): spazio in più
      else if (canOff) body.thinking = { type: 'disabled' };
      else if (/sonnet-5-5/i.test(model)) body.thinking = { type: 'between_tools' };   // Sonnet 5.5: niente ragionamento, risposta subito
      else body.max_tokens = maxTok() + 2048;
    }
    // cache del prompt: system e conversazione già inviati costano un decimo e la prima parola arriva prima
    body.cache_control = { type: 'ephemeral' };
    // ricerca web: la variante base è la più rapida; se il modello vuole l'altra la proviamo, se no niente ricerca
    if (search) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2,
      user_location: { type: 'approximate', country: 'IT', ...(place?.city ? { city: place.city.split(',')[0] } : {}), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome' } }];
    if (stream) body.stream = true;
    const res = await postAdaptive(`${base || ANTH_BASE}/messages`, anthHeaders(C), body, [
      { test: (m, b) => /temperature/.test(m) && 'temperature' in b, apply: b => { delete b.temperature; } },
      { test: (m, b) => /thinking/.test(m) && b.thinking, apply: b => { delete b.thinking; b.max_tokens = maxTok() + 2048; } },
      { test: (m, b) => /effort|output_config/.test(m) && b.output_config, apply: b => { delete b.output_config; } },
      { test: (m, b) => /cache_control/.test(m) && b.cache_control, apply: b => { delete b.cache_control; } },
      { test: (m, b) => /web_search|tool/.test(m) && b.tools, apply: b => {
        if (b.tools[0].type === 'web_search_20250305') b.tools[0].type = 'web_search_20260318';
        else { delete b.tools; warn('llm', 'ricerca web non disponibile con questo modello o account'); }
      } }
    ], signal);
    readLimits(svc, res);
    const use = (u) => { if (!u) return; if (u.input_tokens) U.in = u.input_tokens; if (u.output_tokens) U.out = u.output_tokens;
      if (u.cache_read_input_tokens) U.cache = u.cache_read_input_tokens; if (u.cache_creation_input_tokens) U.write = u.cache_creation_input_tokens;
      if (u.server_tool_use?.web_search_requests) U.search = u.server_tool_use.web_search_requests; };
    const stop = (r) => { if (!r) return; meta.finish = r === 'max_tokens' ? 'length' : r; if (r === 'refusal') meta.blocked = 'refusal'; };
    if (isSSE(res)) {
      for await (const d of sseData(res)) {
        alive();
        const j = parseJ(d); if (!j) continue;
        if (j.type === 'message_start') use(j.message?.usage);
        else if (j.type === 'content_block_start' && j.content_block?.type === 'server_tool_use') { dbg('llm', 'ricerca web', j.content_block.name); meta.searchJson = ''; }
        else if (j.type === 'content_block_delta' && j.delta?.type === 'input_json_delta') { meta.searchJson = (meta.searchJson || '') + (j.delta.partial_json || ''); const q = /"query"\s*:\s*"([^"]+)/.exec(meta.searchJson); if (q) meta.searchQ = q[1]; }
        else if (j.type === 'content_block_start' && j.content_block?.type === 'text' && full) emit(' ');   // testo dopo la ricerca: non attaccarlo al precedente
        else if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') emit(j.delta.text);
        else if (j.type === 'content_block_delta' && j.delta?.type === 'thinking_delta') meta.reasoning += (j.delta.thinking || '').length;
        else if (j.type === 'message_delta') { stop(j.delta?.stop_reason); use(j.usage); }
        else if (j.type === 'error') throw llmErr(j.error?.message || 'errore del fornitore', /overloaded|api_error/.test(j.error?.type || '') ? 'server' : 'other');
      }
      return full;
    }
    const data = await readJson(res);
    stop(data.stop_reason); use(data.usage);
    emit((data.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
    return full;
  }
  if (C.kind === 'gemini') {
    const gen = { temperature: temp, maxOutputTokens: maxTok() };
    // i modelli "thinking" consumano token per ragionare: per i flash lo spegniamo, per gli altri diamo margine
    if (/flash/.test(model) && /2\.5/.test(model)) gen.thinkingConfig = { thinkingBudget: 0 };
    else if (/2\.5|[3-9]\.\d|thinking/.test(model)) gen.maxOutputTokens = maxTok() + (opt.effort && opt.effort !== 'low' ? 8000 : 2048);
    const body = {
      systemInstruction: { parts: [{ text: sys }] },
      contents: messages.map((m, k) => ({ role: m.role === 'assistant' ? 'model' : 'user',
        parts: photo && k === lastIdx ? [...photos.flatMap((p, j) => [...(capOf(p, j) ? [{ text: capOf(p, j) }] : []), { inlineData: { mimeType: p.mime, data: p.b64 } }]), { text: m.content }] : [{ text: m.content }] })),
      generationConfig: gen,
      // filtri meno rigidi: le personalità sarcastiche venivano bloccate per "molestie" e la risposta arrivava vuota
      safetySettings: ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT']
        .map(category => ({ category, threshold: 'BLOCK_ONLY_HIGH' }))
    };
    if (search) body.tools = [{ google_search: {} }];
    const mid = encodeURIComponent(model.replace(/^models\//, ''));
    const url = `${base || GEM_BASE}/models/${mid}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
    const res = await postAdaptive(url, { 'content-type': 'application/json', 'x-goog-api-key': C.key.trim() }, body, [
      { test: (m, b) => /thinking/.test(m) && b.generationConfig.thinkingConfig, apply: b => { delete b.generationConfig.thinkingConfig; b.generationConfig.maxOutputTokens = maxTok() + 2048; } },
      { test: (m, b) => /safety/.test(m) && b.safetySettings, apply: b => { delete b.safetySettings; } },
      { test: (m, b) => /search|tool|grounding/.test(m) && b.tools, apply: b => { delete b.tools; warn('llm', 'ricerca Google non disponibile con questo modello'); } }
    ], signal);
    readLimits(svc, res);
    const take = (data) => {
      if (!data) return;
      if (data.error) throw llmErr(data.error.message || 'errore del fornitore', 'server');
      if (data.promptFeedback?.blockReason) meta.blocked = 'prompt:' + data.promptFeedback.blockReason;
      const um = data.usageMetadata;
      if (um) { U.in = um.promptTokenCount || U.in; U.out = (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0) || U.out; U.cache = um.cachedContentTokenCount || U.cache; }
      const cand = data.candidates?.[0];
      if (cand?.groundingMetadata?.webSearchQueries?.length) U.search = 1;
      for (const p of cand?.content?.parts || []) { if (p.thought) meta.reasoning += (p.text || '').length; else emit(p.text || ''); }
      const fr = cand?.finishReason;
      if (fr && fr !== 'FINISH_REASON_UNSPECIFIED') {
        meta.finish = fr === 'MAX_TOKENS' ? 'length' : fr.toLowerCase();
        if (/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(fr)) meta.blocked = fr;
      }
    };
    if (isSSE(res)) { for await (const d of sseData(res)) { alive(); take(parseJ(d)); } return full; }
    const data = await readJson(res);
    if (Array.isArray(data)) data.forEach(take); else take(data);
    return full;
  }
  // compatibile OpenAI
  if (!base) throw new Error('Imposta l\'URL base nelle impostazioni (Avanzate).');
  const official = /api\.openai\.com/.test(base);
  const reasoning = /^(openai\/)?(o\d|gpt-[5-9])/.test(model);
  if (photo) messages[lastIdx] = { role: 'user', content: [{ type: 'text', text: messages[lastIdx].content }, ...photos.flatMap((p, k) => [...(capOf(p, k) ? [{ type: 'text', text: capOf(p, k) }] : []), { type: 'image_url', image_url: { url: `data:${p.mime};base64,${p.b64}` } }])] };
  const body = { model, messages: [{ role: 'system', content: sys }, ...messages] };
  if (official) body.max_completion_tokens = reasoning ? Math.max(1500, maxTok() * 6) : maxTok();
  else body.max_tokens = reasoning ? Math.max(1500, maxTok() * 6) : maxTok();
  if (!reasoning) body.temperature = temp;
  // meno "ragionamento" = risposta molto più rapida (va bene per una chiacchierata)
  if (official && reasoning) body.reasoning_effort = opt.effort && opt.effort !== 'low' ? 'medium' : /gpt-5/.test(model) ? 'minimal' : 'low';
  if (stream) body.stream = true;
  // chiede il conteggio dei token anche in streaming (OpenAI, OpenRouter); chi non lo accetta viene riprovato senza
  if (stream && /api\.openai\.com|openrouter\.ai/.test(base)) body.stream_options = { include_usage: true };
  const res = await postAdaptive(`${base}/chat/completions`, oaiHeaders(C), body, [
    { test: (m, b) => /stream_options|include_usage/.test(m) && b.stream_options, apply: b => { delete b.stream_options; } },
    { test: (m, b) => /reasoning/.test(m) && 'reasoning_effort' in b, apply: b => { if (b.reasoning_effort === 'minimal') b.reasoning_effort = 'low'; else delete b.reasoning_effort; } },
    { test: (m, b) => /max_tokens/.test(m) && 'max_tokens' in b, apply: b => { b.max_completion_tokens = b.max_tokens; delete b.max_tokens; } },
    { test: (m, b) => /max_completion_tokens/.test(m) && 'max_completion_tokens' in b, apply: b => { b.max_tokens = b.max_completion_tokens; delete b.max_completion_tokens; } },
    { test: (m, b) => /temperature/.test(m) && 'temperature' in b, apply: b => { delete b.temperature; } },
    { test: (m, b) => /stream/.test(m) && b.stream, apply: b => { delete b.stream; } }
  ], signal);
  readLimits(svc, res);
  const use = (u) => { if (!u) return; U.in = u.prompt_tokens || U.in; U.out = u.completion_tokens || U.out; U.cache = u.prompt_tokens_details?.cached_tokens || U.cache; };
  const part = (c) => Array.isArray(c) ? c.map(p => p.text || '').join('') : (c || '');
  // ragionamento (DeepSeek, Qwen, gpt-oss via OpenRouter/Groq…) e rifiuti (campo "refusal" di OpenAI) non sono testo da dire
  const fin = (r) => { if (!r) return; meta.finish = r; if (r === 'content_filter') meta.blocked = 'content_filter'; };
  const extra = (o) => {
    if (!o) return;
    const rs = o.reasoning_content || o.reasoning || '';
    if (typeof rs === 'string') meta.reasoning += rs.length;
    if (o.refusal) { meta.refusal += o.refusal; meta.blocked = 'refusal'; }
  };
  if (isSSE(res)) {
    for await (const d of sseData(res)) {
      alive();
      if (d === '[DONE]') break;
      const j = parseJ(d); if (!j) continue;
      if (j.error) throw llmErr(j.error.message || 'errore del fornitore', 'server');
      use(j.usage || j.x_groq?.usage);
      const ch = j.choices?.[0];
      extra(ch?.delta);
      emit(part(ch?.delta?.content));
      fin(ch?.finish_reason);
    }
    return full;
  }
  const data = await readJson(res);
  const ch = data.choices?.[0];
  use(data.usage); extra(ch?.message); emit(part(ch?.message?.content)); fin(ch?.finish_reason);
  return full;
}

/* ---------- elenco modelli ---------- */
const SKIP_MODEL = /(embed|whisper|tts|dall-e|davinci|babbage|moderation|transcri|realtime|audio|image|imagen|veo|rerank|aqa|sora|search|guard|ocr)/i;
async function fetchModels() {
  const base = baseUrl();
  let list = [];
  if (S.kind === 'anthropic') {
    needKey();
    const d = await readJson(await apiFetch(`${base || ANTH_BASE}/models?limit=100`, { headers: anthHeaders() }));
    list = (d.data || []).map(m => ({ id: m.id, label: m.display_name ? `${m.display_name} · ${m.id}` : m.id }));
  } else if (S.kind === 'gemini') {
    needKey();
    const d = await readJson(await apiFetch(`${base || GEM_BASE}/models?pageSize=1000`, { headers: { 'x-goog-api-key': S.key.trim() } }));
    list = (d.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), label: m.displayName ? `${m.displayName} · ${m.name.replace(/^models\//, '')}` : m.name }))
      .filter(m => !SKIP_MODEL.test(m.id));
  } else {
    if (!base) throw new Error('Imposta prima l\'URL base (Avanzate).');
    if (PRESETS[S.preset]?.key) needKey();
    let d;
    try { d = await readJson(await apiFetch(`${base}/models`, { headers: oaiHeaders() })); }
    catch (err) {
      // Ollama vecchio: /api/tags
      if (S.preset === 'ollama') d = { data: ((await readJson(await apiFetch(base.replace(/\/v1$/, '') + '/api/tags'))).models || []).map(m => ({ id: m.name })) };
      else throw err;
    }
    const arr = Array.isArray(d) ? d : (d.data || d.models || []);
    list = arr.map(m => ({ id: m.id || m.name, label: m.name && m.name !== m.id ? `${m.name} · ${m.id}` : (m.id || m.name), created: m.created || 0 }))
      .filter(m => m.id && !SKIP_MODEL.test(m.id));
    if (list.some(m => m.created)) list.sort((a, b) => b.created - a.created); else list.sort((a, b) => a.id.localeCompare(b.id));
  }
  if (!list.length) throw new Error('Il fornitore non ha restituito modelli di chat.');
  return list;
}
// 429: c'è «rallenta» (si aspetta e si riprova; wait = secondi, se il fornitore li dice) e c'è «hai finito il credito o la quota
// del giorno» (riprovare non serve). Si guarda il testo del fornitore, non il nostro: prima ogni 429 finiva tra i «credito finito»
function overLimit(m, after = '') {
  const t = /(?:retry|try again)\s+(?:in|after)\s+([\d.]+)\s*(ms|m)?/i.exec(m), wait = +after || (t ? t[1] * (t[2] === 'ms' ? .001 : t[2] ? 60 : 1) : 0);
  const out = !t && !/per.?minute|al minuto|un minuto/i.test(m) && /credit|quota|insufficient|billing|balance|giornalier|per.?day|daily/i.test(m);
  return { kind: out ? 'config' : 'rate', wait: Math.min(90, Math.ceil(wait)) || 0 };
}
async function readJson(res) {
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) {
    let m = data?.error?.message || data?.error || data?.message || data?.detail || res.statusText, over = null;
    if (typeof m !== 'string') m = JSON.stringify(m);
    if (res.status === 401 || res.status === 403) m = `chiave API non valida o senza permessi (${m})`;
    else if (res.status === 404) m = `non trovato: controlla modello e URL (${m})`;
    else if (res.status === 429) { over = overLimit(m, res.headers.get('retry-after')); m = `${over.kind === 'config' ? 'credito o quota esauriti' : 'troppe richieste insieme, serve un momento'} (${m})`; }
    const e = Object.assign(new Error(`Errore ${res.status}: ${m}`), { status: res.status }, over);
    throw e;
  }
  return data || {};
}
function llmErr(msg, kind) { const e = new Error(msg); e.kind = kind; return e; }
/* tipo di errore, per decidere se riprovare:
   config → no (chiave, modello, URL, credito); safety/empty/length → riprova con un suggerimento; network/timeout/server/rate → riprova */
function errKind(err) {
  if (err?.kind) return err.kind;
  if (err instanceof TypeError) return 'network';
  const st = err?.status || 0, m = String(err?.message || '');
  if (/safety|content.?(filter|policy)|moderation|flagged|blocc/i.test(m)) return 'safety';
  if (st === 401 || st === 403 || /chiave|modello nelle impostazioni|URL base|Manca la chiave/i.test(m)) return 'config';
  if (st === 429) return overLimit(m).kind;
  if (st === 400 || st === 404 || st === 422) return 'config';
  if (st >= 500) return 'server';
  return 'other';
}
// la cronologia mandata al modello: niente messaggi vuoti, si comincia sempre da un messaggio dell'utente
// (Anthropic e Gemini rifiutano una conversazione che inizia con la risposta del modello)
function cleanMessages(msgs) {
  const out = [];
  for (const m of msgs) {
    const c = String(m.content || '').trim(); if (!c) continue;
    if (out.length && out[out.length - 1].role === m.role) out[out.length - 1] = { role: m.role, content: out[out.length - 1].content + '\n' + c };
    else out.push({ role: m.role, content: c });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}
const netMsg = (err) => err instanceof TypeError
  ? (/localhost|127\.0\.0\.1/.test(baseUrl())
      ? 'Non raggiungo il server locale. Controlla che sia acceso e abilita il CORS (per Ollama: OLLAMA_ORIGINS=* ollama serve).'
      : 'Non raggiungo il server: controlla la connessione e l\'URL base. Alcuni fornitori bloccano le chiamate dal browser (CORS).')
  : (err.message || String(err));

function parseIntensity(v) {
  if (v == null || v === '') return 1;
  let n = parseFloat(String(v).replace(',', '.'));
  if (isNaN(n)) return 1;
  if (/%/.test(v) || n > 10) n /= 100; else if (n > 1) n /= 10;
  return clamp(n, .2, 1);
}
// tag emotivi: [emo:sarcastico:0.7], [sarcastico], [sarcastico:0.7] (i tag non riconosciuti vengono solo tolti dal testo)
const TAG_SRC = String.raw`\[(?:(?:emo|emozione|emotion|tono|tone)\s*[:=]\s*)?([a-zàèéìòù]+)(?:\s*\+\s*([a-zàèéìòù]+))?(?:\s*[:,\s]\s*([\d.,]+%?))?\s*\]`;
function parseSegments(raw) {
  const re = new RegExp(TAG_SRC, 'gi');
  const segs = []; let last = 0, emo = null, inten = 1, mix = null, m;
  while ((m = re.exec(raw))) {
    const txt = raw.slice(last, m.index).trim();
    if (txt) segs.push({ emo, i: inten, text: txt, mix });
    const n = normEmo(m[1]); if (n) { emo = n; inten = parseIntensity(m[3]); mix = m[2] ? normEmo(m[2]) : null; }
    last = re.lastIndex;
  }
  const tail = raw.slice(last).trim();
  if (tail) segs.push({ emo, i: inten, text: tail, mix });
  return segs.map(s => ({ emo: s.emo, i: s.i, mix: s.mix, text: s.text.replace(/\[[^\]]*\]/g, '').replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim() }))
    .filter(s => s.text).map(s => withMix(toneCheck(s.emo, s.emo ? s.i : .7, s.text), s.emo, s.mix));
}

/* coerenza tra significato ed espressione: il volto non sorride mai mentre critica, offende o fa del sarcasmo.
   Il tag del modello vince, tranne quando contraddice in modo evidente il contenuto della frase. */
const POSITIVE = new Set(['compiaciuto', 'euforico', 'speranzoso', 'sognante', 'felice', 'divertito', 'entusiasta', 'innamorato', 'sereno', 'orgoglioso', 'sollevato', 'stupito', 'commosso', 'neutro']);
const SMILEY = new Set(['compiaciuto', 'euforico', 'felice', 'divertito', 'entusiasta', 'innamorato', 'sereno', 'orgoglioso', 'sollevato']);
const RX_INSULT = /\b(idiot|stupid|scem|cretin|imbecill|deficient|ridicol|patetic|penos|pessim|incapac|ignorant|sfigat|mediocr|inutil|disastr|vergogn|schif|fai pena|che pena|ma per favore|lascia perdere|non ci arrivi|non capisci (niente|nulla)|sei (proprio|davvero) un|ti prego,? smetti|perdita di tempo)/i;
const RX_SARC = /(complimenti|che genio|genio del|bravissim\w*,|ma dai|certo,? come no|ovviamente|che sorpresa|chi l'avrebbe mai detto|addirittura|che originale|che novità|ma pensa|incredibile,? davvero|wow,? (che|proprio)|oh,? (che|una|un) )/i;
const RX_LAUGH = /(ah ?ah|ahah|haha|ih ?ih|eh ?eh|che ridere|mi fai ridere)/i;
const RX_CARE = /(mi dispiace|purtroppo|capisco (che|come|quanto)|è (dura|difficile)|ti sono vicin|non sei sol|sono qui per te)/i;
// la seconda emozione di una mescolanza resta solo se il controllo di coerenza non ha cambiato la prima
const withMix = (r, emo, mix) => (mix && r.emo === emo && mix !== emo ? { ...r, mix } : r);
function toneCheck(emo, i, text) {
  const P = persona(), roast = S.personality === 'roast';
  if (!emo) emo = guessEmo(text);
  if (POSITIVE.has(emo)) {
    if (RX_INSULT.test(text)) emo = roast || RX_SARC.test(text) ? 'sarcastico' : 'infastidito';
    else if (roast && SMILEY.has(emo) && !(emo === 'divertito' && RX_LAUGH.test(text))) emo = 'sarcastico';   // la sarcastica non sorride mentre punzecchia
    else if (RX_SARC.test(text) && /[!?]/.test(text) && /\b(tu|tuo|tua|ti|sei|hai)\b/i.test(text) && emo !== 'divertito') emo = 'sarcastico';
    else if (RX_CARE.test(text) && emo !== 'commosso' && emo !== 'sereno') emo = 'empatico';
  }
  if (P.def === 'serio' && (emo === 'divertito' || emo === 'entusiasta')) emo = 'felice';
  return { emo, i: i ?? .7, text };
}
function guessEmo(t) {
  t = t.toLowerCase();
  if (RX_INSULT.test(t)) return S.personality === 'roast' ? 'sarcastico' : 'infastidito';
  if (RX_CARE.test(t)) return 'empatico';
  if (/(adoro|ti voglio bene|amo |cuore)/.test(t)) return 'innamorato';
  if (/(cosa\?|non capisco|boh|strano|come mai)/.test(t)) return 'perplesso';
  if (/(ah ah|haha|ahah)/.test(t)) return 'divertito';
  if (persona().def) return persona().def;
  if (/(wow|incredibile|fantastico|evviva|!!)/.test(t)) return 'entusiasta';
  if (/(triste|peccato)/.test(t)) return 'triste';
  if (/(hmm|vediamo|forse|penso)/.test(t)) return 'pensieroso';
  if (/(felice|bello|ottimo|ciao)/.test(t)) return 'felice';
  return 'neutro';
}

/* segmentatore in streaming: riceve il testo a pezzi e consegna frasi complete con la loro emozione,
   così la prima frase può essere detta mentre il modello sta ancora scrivendo il resto */
const IMG_TAG = /^\[\s*(?:immagine|image|img|foto|mostra)\s*[:=]\s*([^\]]+?)\s*\]$/i;
const ACT_TAG = /^\[\s*(?:azione|action|act|gesto|gesti|mano|mani|hand|fa|fai)\s*[:=]\s*([^\]]+?)\s*\]$/i;
// testo scritto per errore dentro le parentesi ("[emo:felice:0.7 Ciao!]"): lo recuperiamo invece di buttarlo
function bracketText(inner) {
  const t = inner.replace(/^\s*(?:(?:emo|emozione|emotion|tono|tone)\s*[:=]\s*)?[a-zàèéìòù]+(?:\s*[:,]\s*[\d.,]+%?)?\s*[:,\-–]?\s*/i, '');
  return (t.match(/[\p{L}]{2,}/gu) || []).length >= 2 ? t : '';
}
// toglie il "ragionamento" che alcuni modelli scrivono tra <think> e </think>
function makeThinkFilter() {
  let inside = false, hold = '';
  return (chunk, final) => {
    let s = hold + chunk, out = ''; hold = '';
    for (;;) {
      const tag = inside ? '</think>' : '<think>', i = s.indexOf(tag);
      if (i >= 0) { if (!inside) out += s.slice(0, i); s = s.slice(i + tag.length); inside = !inside; continue; }
      // un tag spezzato tra due pezzi: teniamo da parte la coda
      const lt = s.lastIndexOf('<');
      if (!final && lt >= 0 && lt > s.length - tag.length && tag.startsWith(s.slice(lt))) { hold = s.slice(lt); s = s.slice(0, lt); }
      if (!inside) out += s;
      return out;
    }
  };
}
function makeSegmenter(emit) {
  const TAG = new RegExp('^' + TAG_SRC, 'i');
  let buf = '', emo = null, inten = 1, mix = null, count = 0, actions = 0;
  const out = (txt) => {
    const clean = markSounds(txt).replace(/\[[^\]]*\]/g, '').replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim();
    if (!clean || !/[\p{L}\p{N}]/u.test(clean)) return;
    emit(withMix(toneCheck(emo, emo ? inten : .7, clean), emo, mix)); count++;
  };
  function pump(final) {
    for (;;) {
      buf = buf.replace(/^\s+/, '');
      if (!buf) return;
      if (buf[0] === '[') {
        const close = buf.indexOf(']');
        if (close < 0) { if (final || buf.length > 60) { buf = buf.slice(1); continue; } return; }
        const whole = buf.slice(0, close + 1), am = ACT_TAG.exec(whole), im = IMG_TAG.exec(whole);
        const cm = CAM_TAG.exec(whole);
        if (cm) { emit({ look: camOfTag(cm[1]) }); actions++; buf = buf.slice(close + 1); continue; }
        const snd = soundOf(whole);
        if (snd) { buf = MK(snd) + ' ' + buf.slice(close + 1); continue; }   // suono nella voce: resta attaccato alla frase che segue
        const sm = SEARCH_TAG.exec(whole);
        if (sm) { emit({ search: sm[1].trim().slice(0, 120) }); actions++; buf = buf.slice(close + 1); continue; }
        if (SYS_TAG.test(whole)) { emit({ sys: true }); actions++; buf = buf.slice(close + 1); continue; }
        const gt = GEO_TAG.test(whole) ? geoOfTag(whole) : null;
        if (gt) { emit({ geo: gt }); actions++; buf = buf.slice(close + 1); continue; }
        const spt = spOfTag(whole);
        if (spt) { emit({ spotify: spt }); actions++; buf = buf.slice(close + 1); continue; }
        const fl = FILE_TAG.test(whole) ? fileOfTag(whole) : null;
        if (fl) { emit({ file: fl }); actions++; buf = buf.slice(close + 1); continue; }
        const ph = PHONE_TAG.test(whole) ? phoneOfTag(whole) : null;
        if (ph) { emit({ phone: ph }); actions++; buf = buf.slice(close + 1); continue; }
        if (PHONE_TAG.test(whole)) { dbg('parse', 'comando del telefono incompleto', whole); buf = buf.slice(close + 1); continue; }
        const om = OPEN_TAG.exec(whole), pm = PLAY_TAG.exec(whole);
        if (pm) { emit({ open: { music: pm[1].replace(/[?!.…]+$/, '').replace(/^(?:il|lo|la|i|gli|le|un|uno|una)\s+/i, '').trim().slice(0, 80), svc: svcOfName(pm[2]) } }); actions++; buf = buf.slice(close + 1); continue; }
        if (om) { emit({ open: { app: om[1].trim(), pkg: (om[2] || '').trim() } }); actions++; buf = buf.slice(close + 1); continue; }
        if (im) { const q = cleanImgQuery(im[1]); if (q) { emit({ image: q }); actions++; } buf = buf.slice(close + 1); continue; }
        if (am) {
          const a = normAct(am[1]);
          const hk = a ? null : normHand(am[1]);
          if (a) { emit({ action: a }); actions++; }
          else if (hk) { emit({ hand: { kind: hk, n: +(/\d+/.exec(am[1]) || [3])[0] } }); actions++; }   // [mano:applauso], [mano:conta:3]
          else dbg('parse', 'azione sconosciuta', am[1]);
          buf = buf.slice(close + 1); continue;
        }
        const m = TAG.exec(whole);
        if (m) { const n = normEmo(m[1]); if (n) { emo = n; inten = parseIntensity(m[3]); mix = m[2] ? normEmo(m[2]) : null; } buf = buf.slice(close + 1); continue; }
        const inner = whole.slice(1, -1), salv = bracketText(inner);
        // l'eventuale emozione all'inizio delle parentesi vale comunque
        const head = /^\s*(?:(?:emo|emozione|emotion|tono|tone)\s*[:=]\s*)?([a-zàèéìòù]+)(?:\s*[:,]\s*([\d.,]+%?))?/i.exec(inner);
        if (salv) { if (head) { const n = normEmo(head[1]); if (n) { emo = n; inten = parseIntensity(head[2]); mix = null; } } dbg('parse', 'testo recuperato da dentro le parentesi', salv.slice(0, 60)); buf = salv.replace(/\[/g, '(') + ' ' + buf.slice(close + 1); continue; }
        buf = buf.slice(close + 1); continue;
      }
      const tagAt = buf.indexOf('['), region = tagAt < 0 ? buf : buf.slice(0, tagAt);
      const re = /[.!?…]+["»”')]*(?=\s)|\n/g; let m, cut = -1;
      while ((m = re.exec(region))) { const end = m.index + m[0].length; if (end > 1) { cut = end; break; } }
      if (cut < 0) {
        if (tagAt >= 0) cut = tagAt;
        else if (final) cut = buf.length;
        else if (!count && region.length > 45 && region.lastIndexOf(', ') > 18) cut = region.lastIndexOf(', ') + 1;   // la prima frase lunga parte alla virgola: la voce comincia prima
        else if (region.length > 180) { const c = region.lastIndexOf(' ', 160); cut = c > 40 ? c + 1 : region.length; }
        else return;
      }
      out(buf.slice(0, cut)); buf = buf.slice(cut);
    }
  }
  return { feed(t) { buf += t; pump(false); }, flush() { pump(true); }, get count() { return count; }, get actions() { return actions; } };
}
