/* Kairos — Nome dell'utente, "cancella la memoria" e conversazione (send).
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- nome dell'utente ----------
   Al primo avvio Kairos chiede come ti chiami e continua a chiederlo finché non lo sa; poi lo salva per sempre
   (localStorage, Impostazioni → Personalità → Il tuo nome). Lo aggiorna anche se più avanti dici "mi chiamo…". */
const nameUnknown = () => !(S.userName || '').trim();
const NAME_STOP = new Set(['ciao', 'salve', 'ehi', 'hey', 'buongiorno', 'buonasera', 'si', 'sì', 'no', 'ok', 'okay', 'allora', 'beh', 'be', 'ehm', 'io', 'sono', 'mi', 'chiamo', 'il', 'mio', 'nome', 'è', 'e', 'pure', 'chiamami', 'puoi', 'chiamarmi', 'piacere', 'grazie', 'eh', 'ah', 'oh', 'boh']);
const NAME_BAD = /^(stanco|stanca|qui|qua|io|tu|felice|triste|bene|male|pronto|pronta|un|una|il|lo|la|le|gli|i|a|al|in|di|da|per|con|su|tuo|tua|mio|mia|come|cosa|chi|che|non|anche|ancora|molto|così|cos|ore|ora|oggi|domani|ieri|dove|quando|perché|perche|quanto|quanti|quale|quali|ho|hai|ha|fai|fa|sei|siamo|dimmi|dai|va|vai|grazie|niente|nulla|tutto|boh|basta|aiuto|scusa|aspetta|stop|silenzio|zitto|ascolta|guarda)$/i;
const capName = (w) => w.split(/([\s'-])/).map(x => x ? x[0].toLocaleUpperCase('it') + x.slice(1).toLocaleLowerCase('it') : x).join('');
function nameFrom(text, asked) {
  const t = text.replace(/[.,!?;:"“”«»()]+/g, ' ').replace(/\s+/g, ' ').trim();
  const W = "[A-Za-zÀ-ÖØ-öø-ÿ'][A-Za-zÀ-ÖØ-öø-ÿ'-]*";
  const m = t.match(new RegExp(`(?:^|\\b)(?:mi chiamo|il mio nome è|il mio nome e|chiamami|puoi chiamarmi|chiamatemi)\\s+(${W}(?:\\s+${W})?)`, 'i'))
    || (asked && t.match(new RegExp(`^(?:(?:ciao|salve|ehi|piacere)\\s+)?(?:io\\s+)?sono\\s+(${W}(?:\\s+${W})?)$`, 'i')));
  let words;
  if (m) words = m[1].split(' ');
  else if (asked && !/\?/.test(text) && t.split(' ').length <= 4) words = t.split(' ').filter(w => !NAME_STOP.has(w.toLowerCase()));
  else return '';
  if (!words.length || (!m && words.length > 2)) return '';
  // nella frase "mi chiamo Marco e ho 30 anni" tiene solo il nome
  if (words.length > 1 && /^(e|ed|ma|e|che|ho|sono|da|di)$/i.test(words[1])) words = words.slice(0, 1);
  if (words.length > 1 && NAME_STOP.has(words[1].toLowerCase())) words = words.slice(0, 1);
  if (words.some(w => NAME_BAD.test(w) || /\d/.test(w))) return '';
  const name = capName(words.join(' ')).slice(0, 30);
  return name.length >= 2 ? name : '';
}
function setUserName(n) {
  S.userName = n; save(); dbg('nome', 'utente', n);
  if (typeof fillForm === 'function') fillForm();
}
function askName() {
  dbg('nome', 'primo avvio: chiedo il nome');
  setMood('curioso', { temp: 4000, i: .8 });
  const q = `Ciao! Io sono ${S.name}. È la prima volta che ci vediamo: come ti chiami?`;
  showBubble(q, { typing: true });
  if (S.tts && !busy && !listening) speakSegments([{ emo: 'curioso', i: .8, text: q }], { raw: true });
}
function reaskName() {
  dbg('nome', 'non era un nome: lo richiedo');
  activity(); stopSpeech();
  const q = ['Scusa, non ho capito il tuo nome. Come ti chiami?', 'Prima dimmi come ti chiami, così mi ricordo di te!', 'Mi manca ancora il tuo nome: come ti chiami?'][Math.random() * 3 | 0];
  setMood('perplesso', { temp: 2500, i: .6 });
  showBubble(q, { typing: true });
  if (S.tts) speakSegments([{ emo: 'perplesso', i: .6, text: q }], { raw: true });
  if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
}
function greetUser(said, n) {
  youSaid.textContent = '“' + said + '”'; input.value = '';
  activity(); stopSpeech(); restMood();
  const ready = llmReady() || /localhost|127\.0\.0\.1/.test(S.base);
  const a = `Piacere di conoscerti, ${n}! Me lo ricorderò.`;
  const b = ready ? 'Allora, di cosa parliamo?' : 'Per darmi un cervello apri le impostazioni (l\'ingranaggio in alto) e inserisci la chiave API del tuo LLM.';
  showBubble(a + ' ' + b, { typing: true });
  if (S.tts) speakSegments([{ emo: 'felice', i: .85, text: a }, { emo: ready ? 'curioso' : 'neutro', i: .6, text: b }], { raw: true });
  else setMood('felice', { temp: 2500, i: .85 });
  if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
}

/* ---------- "cancella la memoria" ----------
   Cancella davvero tutto lo storico della conversazione (anche quello salvato nel browser), subito e senza
   chiedere al modello. "Dimenticati di me" / "anche il mio nome" cancella anche il nome. */
const FORGET_RX = /(?:^|\b)(?:cancell\w*|svuot\w*|azzer\w*|resett\w*|reset|elimin\w*|pulisc\w*|pulir\w*|cancellare|dimentic\w*|scord\w*)\s+(?:pure\s+|anche\s+|subito\s+)?(?:tutt[ao]\s+|tutte\s+|tutti\s+)?(?:la\s+|le\s+|lo\s+|il\s+|i\s+|quello che\s+|quel che\s+|ci[oò] che\s+)?(?:tua\s+|mia\s+|nostra\s+|tue\s+|nostre\s+)?(?:memoria|memorie|cronologia|storico|storia|conversazion\w*|chat|messaggi|discorsi|tutto|ti ho detto|abbiamo detto|ci siamo detti)\b|(?:^|\b)dimenticati (?:tutto|di me|ogni cosa)\b|(?:^|\b)(?:ricominciamo|ripartiamo) da (?:capo|zero)\b/i;
function detectForget(text) {
  const t = cmdText(text);
  if (!FORGET_RX.test(t)) return null;
  return { name: /\b(?:di me|(?:anche|pure) (?:il )?(?:mio )?nome|chi sono|come mi chiamo|tutto quanto|ogni cosa)\b/.test(t) };
}
function forgetAll(said, opt) {
  youSaid.textContent = '“' + said + '”'; input.value = '';
  activity(); stopSpeech(); hideImage?.();
  const n = chatHistory.length;
  chatHistory = []; store.set('kairos.history', []); botSaid.text = ''; renderLog();
  if (opt.name) { setUserName(''); }
  dbg('memoria', 'cancellata a voce', { messaggi: n, nome: !!opt.name });
  const a = opt.name ? 'Fatto: ho cancellato tutta la memoria, anche il tuo nome.' : 'Fatto: ho cancellato tutta la memoria della nostra conversazione.';
  const b = opt.name ? 'Piacere, io sono ' + S.name + '. Tu come ti chiami?' : 'Ricominciamo da capo!';
  showBubble(a + ' ' + b, { typing: !S.tts });
  if (S.tts) speakSegments([{ emo: 'stordito', i: .6, text: a }, { emo: 'felice', i: .7, text: b }], { raw: true });
  else setMood('sorpreso', { temp: 2000 });
  toast('Memoria cancellata.');
  if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
}

/* ---------- conversation ---------- */
let busy = false, turnId = 0, llmAbort = null;
// interrompere mentre parla o pensa: si ferma subito (e, a seconda del carattere, sbuffa)
function interrupt(opts = {}) {
  if (!busy && !talking) return false;
  dbg('turno', opts.quiet ? 'interrotto dalla voce' : 'interrotto');
  turnId++;
  try { llmAbort?.abort(); } catch {}
  llmAbort = null;
  const wasTalking = talking;
  stopSpeech();
  busy = false; $('btnSend').disabled = false; thinkingEl.hidden = true; setPhase('idle');
  const q = opts.quiet ? null : persona().quirk;
  if (wasTalking && q === 'sbuffa') { setMood('infastidito', { temp: 1800 }); spawnFx('puff'); showBubble('Uff… prego, parla pure tu.'); }
  else if (wasTalking && q === 'dramma') { setMood('spaventato', { temp: 1600 }); showBubble('Interrotta! Nel momento più alto del mio monologo!'); }
  return true;
}
// suggerimenti aggiunti al prompt quando si riprova, a seconda del motivo del fallimento
const NUDGE = {
  safety: 'NOTA: la tua risposta precedente è stata bloccata dai filtri di sicurezza. Rispondi di nuovo restando nel personaggio ma con ironia leggera: niente insulti, volgarità o temi sensibili. Inizia con un tag [emo:NOME:INTENSITÀ].',
  empty: 'NOTA: la tua risposta precedente era vuota. Rispondi ora con almeno una frase parlata, preceduta da un tag [emo:NOME:INTENSITÀ]. Il testo va sempre fuori dalle parentesi quadre.',
  length: 'NOTA: rispondi subito, senza ragionare a lungo, con una o due frasi brevi.'
};
const RETRYABLE = new Set(['empty', 'length', 'safety', 'network', 'timeout', 'server', 'rate', 'other']);
const FALLBACK_EMO = { roast: 'scettico', pigra: 'assonnato', drammatica: 'spaventato', professionale: 'serio', empatica: 'empatico', filosofa: 'pensieroso' };

// in conversazione si torna ad ascoltare (dopo i comandi eseguiti senza il modello)
function relisten() { if ((mic.want || S.hands) && convMode() && !sleeping) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); } }
async function send(text, opts = {}) {
  text = (text || '').trim();
  if (!text) return;
  // dialogo tra due Kairos: aggancio, battute del collega, "basta"
  if (!opts.internal && dlgRoute(text, opts)) return;
  // "simposi salvati", "archivio dei simposi", "fammi vedere i simposi passati": l'archivio (symreport.js)
  if (!opts.internal && typeof symArchShow === 'function' && (/\bsimposi\b/.test(dlgNorm(text)) || (/\bsimposio\b/.test(dlgNorm(text)) && /\b(?:archivi\w*|salvat\w*|passat\w*|precedent\w*|vecchi\w*|ultimo)\b/.test(dlgNorm(text))))) {
    youSaid.textContent = '“' + text + '”'; input.value = ''; if (!sym.open) symOpen(); symArchShow(); return;
  }
  // "fai inventare agli esperti un modo nuovo di…", "avvia un simposio per creare…": gli esperti al lavoro su un compito (symlab.js)
  const labTask = !opts.internal && typeof symLabCommand === 'function' && symLabCommand(text);
  if (labTask) { youSaid.textContent = '“' + text + '”'; input.value = ''; symLabOpen(labTask); return; }
  // "avvia un simposio", "facciamo una tavola rotonda di esperti": si apre il simposio (symposium.js)
  if (!opts.internal && SYM_START_RX.test(dlgNorm(text)) && (/\b(?:avvia|apri|inizia|comincia|facciamo|fai|fate|organizza|crea|lancia|voglio|vorrei|modalit)/.test(dlgNorm(text)) || dlgNorm(text).split(' ').length <= 4)) {
    youSaid.textContent = '“' + text + '”'; input.value = ''; symOpen(); return;
  }
  if (busy || talking) interrupt();
  if (listening) abortListening();
  bargeDisarm('nuovo turno');
  // sveglia o timer che suona: "basta", "rimanda di 10 minuti"
  if (!opts.internal && ringReply(text)) { youSaid.textContent = '“' + text + '”'; input.value = ''; relisten(); return; }
  // "pausa", "avanti", "prossima canzone": Spotify subito, senza aspettare il modello
  const spc = !opts.internal && detectSpotify(text);
  // senza Spotify collegato, "avanti" o "pausa" da soli possono voler dire altro: decide il modello
  if (spc && (spLinked() || spc.explicit)) { spQuick(spc, text).finally(relisten); return; }
  // "cancella la memoria": subito, senza modello
  // "osserva ogni 5 minuti", "ferma l'osservazione": subito, senza modello
  const tlc = !opts.internal && detectTlCmd(text);
  if (tlc) { tlCommand(tlc, text); return; }
  const forget = !opts.internal && detectForget(text);
  if (forget) { forgetAll(text, forget); return; }
  // primo avvio: la prima risposta alla domanda "come ti chiami?" è il nome dell'utente
  if (!opts.internal) {
    const first = nameUnknown();
    // finché non sa il nome, una risposta breve è il nome, a meno che non sia un comando ("balla", "mostrami…")
    const cmd = first && (detectAction(text) || detectEmo(text) || detectImage(text) || detectCamera(text) || detectMusic(text) || detectPlay(text) || detectOpen(text) || detectSearch(text) || detectSystem(text) || detectPhone(text) || detectTlCmd(text));
    const n = nameFrom(text, first && !cmd);
    if (n && n !== S.userName) {
      setUserName(n);
      if (first) { greetUser(text, n); return; }
    } else if (first && !llmReady() && !/localhost|127\.0\.0\.1/.test(S.base)) {
      // senza cervello non può rispondere: richiede subito il nome
      youSaid.textContent = '“' + text + '”'; input.value = '';
      return reaskName();
    }
    // altrimenti risponde normalmente e il modello, alla fine, chiede di nuovo il nome (vedi systemPrompt)
  }
  // immagine aperta: "ok, l'ho vista" la chiude (e se la frase non chiede altro, non serve il modello)
  if (imgShown) {
    const d = imageDismiss(text);
    if (d.hide) {
      hideImage();
      if (d.only) {
        dbg('img', 'chiusa a voce', text);
        youSaid.textContent = '“' + text + '”'; input.value = '';
        setMood('felice', { temp: 1500, i: .7 });
        if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
        return;
      }
    }
  }
  // "dove l'hai salvato?": risponde subito e apre la cartella (o la mostra), senza chiedere al modello
  if (!opts.internal && detectFileWhere(text)) {
    const a = fileWhereAnswer();
    dbg('file', 'dove è il file', { domanda: text, file: lastSaved.path || lastSaved.name || '-' });
    stopSpeech(); youSaid.textContent = '“' + text + '”'; input.value = '';
    chatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: a.text }); saveHistory(); renderLog();
    if (lastSaved.name) savedCard(lastSaved);
    // la cartella si apre dopo la frase: aprendo il gestore file l'app va in secondo piano e la voce si fermerebbe
    speakSegments([{ emo: 'sereno', i: .6, text: a.text }], { raw: true }).then(() => {
      if (a.act) { a.act(); return; }
      if ((mic.want || S.hands) && convMode()) { mic.want = true; mic.lastSpeech = Date.now(); scheduleRelisten('spoke'); }
    });
    return;
  }
  const my = ++turnId, alive = () => my === turnId;
  activity(); busy = true;
  // accendiamo subito l'uscita audio e il microfono del barge-in, mentre il modello pensa (con qualsiasi voce)
  if (S.tts) { audioWarm(); if (bargeOn()) bargeArm(); }
  stopSpeech();
  if (!opts.internal) { youSaid.textContent = '“' + text + '”'; input.value = ''; }
  hideThumb();
  const last = chatHistory[chatHistory.length - 1];
  if (last?.role === 'user') last.content += '\n' + text;   // messaggio precedente rimasto senza risposta
  else chatHistory.push({ role: 'user', content: text });
  renderLog();
  // comandi fisici ("vai a letto", "urla") e facce richieste ("fai la faccia triste"), riconosciuti già nella frase
  // "cosa è successo?" dopo un'osservazione a intervalli: niente nuova foto, si confrontano quelle scattate
  const wantTl = !opts.internal && !opts.camera && detectTlAsk(text);
  const wantMusic = !opts.internal && !opts.camera && !wantTl && detectMusic(text);
  const wantCam = wantMusic || wantTl ? null : opts.camera || detectCamera(text);
  // "apri WhatsApp", "metti dei Queen": l'app si apre quando ha finito di parlare (vince sulle azioni: "metti una canzone" non è "canta")
  // timer, sveglie, torcia…: riconosciuti anche senza il modello (vincono su "apri l'orologio")
  const wantPhone = wantMusic || wantCam || wantTl || opts.internal ? null : detectPhone(text);
  const wantOpen = wantMusic || wantCam || wantTl || wantPhone || opts.internal ? null : detectPlay(text) || detectOpen(text);
  const phoneReqs = [], spReqs = [], geoReqs = [], fileReqs = [];
  const wantFile = opts.internal ? null : detectFile(text);   // "scrivi un pdf con…": se il modello si dimentica il tag, il file lo scriviamo lo stesso
  // "dove sono?", "quanto ci metto ad arrivare a…", "com'è il traffico?"
  const wantGeo = !opts.internal && !wantMusic && !wantCam && !wantTl ? detectGeo(text) : null;
  let modelOpen = null, wantSys = false, sysDone = false, wantSearch = null;
  const step = opts.agentStep || 0;
  const wantHand = opts.internal ? null : detectHand(text);   // "applaudi", "saluta", "conta fino a tre"
  const wantImg = wantCam || wantTl || wantMusic || wantOpen || wantPhone ? null : detectImage(text), wantAct = wantImg || wantOpen || wantPhone ? null : detectAction(text), wantEmo = wantImg ? null : detectEmo(text);
  if (wantAct || wantEmo || wantImg || wantCam || wantMusic || wantOpen || wantPhone) dbg('turno', 'richiesta riconosciuta', { azione: wantAct, faccia: wantEmo, immagine: wantImg, fotocamera: wantCam, musica: wantMusic, apri: wantOpen, telefono: wantPhone });
  // immagini: la ricerca parte subito (in parallelo al modello) e l'immagine compare appena è pronta.
  // Se il modello indica un soggetto diverso con [immagine:…], lo proviamo se la prima ricerca non trova nulla
  const imgQs = [];
  let imgJob = null, imgDone = false;
  const askImage = (q) => {
    if (!q || imgQs.some(x => x.toLowerCase() === q.toLowerCase())) return;
    imgQs.push(q);
    const prev = imgJob;
    imgJob = (async () => { const r = prev ? await prev : null; return r || findImage(q); })();
    imgJob.then(r => { if (r && !imgDone && my === turnId) { imgDone = true; showImage(r); } });
  };
  // "la locandina dell'ultimo film Disney": il titolo non si sa ancora. Prima si cerca online, poi il modello
  // scrive [immagine:locandina TITOLO] con il titolo trovato
  const imgFresh = wantImg && !opts.internal && FRESH_IMG_RX.test(wantImg) ? wantImg.replace(COVER_RX, ' ').replace(/^\s*(?:di|del|dello|della|dei|degli|delle|dell'|d')\s*/, '').replace(/\s+/g, ' ').trim() : null;
  if (wantImg && !imgFresh) askImage(wantImg);
  // azioni "durante" (urla, balla…) partono con la prima frase; quelle "dopo" (dormi, esci…) quando ha finito di parlare.
  // Se l'utente l'ha chiesta esplicitamente parte comunque, anche se il modello si dimentica il tag
  const endActs = [], doneActs = new Set();
  const onAction = (a) => {
    if (ACTIONS[a]?.when === 'end') { if (!endActs.includes(a)) endActs.push(a); }
    else if (!doneActs.has(a)) { doneActs.add(a); startAction(a); }
  };
  if (wantAct && ACTIONS[wantAct].when === 'end') endActs.push(wantAct);
  setMood(wantEmo || 'pensieroso', { temp: 1e9, i: wantEmo ? .9 : 1 }); setPhase('thinking'); thinkingEl.hidden = false; bubble.hidden = true;
  // "cosa vedi?": prima la foto, poi la domanda al modello con la foto allegata
  let photo = null, camErr = null, wantLook = false;
  if (wantCam) {
    if (hideImage) hideImage();
    try { photo = await takePhoto(typeof wantCam === 'string' ? wantCam : camFor(text)); }
    catch (err) { camErr = err; warn('cam', 'foto non riuscita', err.message); }
    if (!alive()) return;
    if (photo) {
      showThumb(photo.url);
      const u = chatHistory[chatHistory.length - 1];
      if (u?.role === 'user') u.content += '\n(Foto appena scattata con la tua fotocamera ' + (photo.facing === 'environment' ? 'posteriore (guarda davanti al telefono)' : 'frontale (guarda l\'utente)') + ': è ciò che vedi ora.)';
    }
    setMood('curioso', { temp: 1e9, i: .8 });
  }
  // osservazione: le foto scelte, con l'ora dello scatto, e la cronologia delle differenze misurate
  let tlPics = null, tlNote = '';
  if (wantTl) {
    const c = tlContext(); tlNote = c.note;
    const u = chatHistory[chatHistory.length - 1]; if (u?.role === 'user') u.content += c.note;
    if (c.images.length) { tlPics = c.images; showThumb(c.images[c.images.length - 1].url); toast(`📷 Confronto ${c.images.length} foto dell'osservazione…`); setMood('concentrato', { temp: 1e9, i: .8 }); }
    dbg('osserva', 'analisi', { foto: tl.shots.length, allegate: c.images.length });
  }
  // "che canzone è?": prima ascolta la musica e la riconosce, poi il modello la commenta nel suo carattere
  let song = null;
  // "che canzone è?" mentre suona Spotify: lo chiediamo a Spotify invece di ascoltare
  let spSong = null;
  if (wantMusic && spLinked()) {
    spSong = await withTimeout(spNow().catch(() => null), 3000);
    if (!alive()) return;
    if (spSong?.playing) {
      const u = chatHistory[chatHistory.length - 1];
      if (u?.role === 'user') u.content += `\n(Su Spotify, sul dispositivo «${spSong.device}», sta suonando «${spSong.title}» di ${spSong.artist}${spSong.album && spSong.album !== spSong.title ? `, dall'album «${spSong.album}»` : ''}. Dillo all'utente e commentalo brevemente nel tuo carattere.)`;
      toast(`♪ ${spSong.title} — ${spSong.artist}`); dbg('spotify', 'in riproduzione', spSong);
    } else spSong = null;
  }
  if (wantMusic && !spSong) {
    const secs = clamp(+S.musicSecs || 8, 4, 15);
    try {
      if (!hasKey('audd')) throw musicErr('Per riconoscere la musica mi serve la chiave di AudD: inseriscila in Impostazioni → Voce.');
      thinkingEl.hidden = true; setMood('curioso', { temp: 1e9, i: .9 }); setPhase('listening');
      youSaid.textContent = '♪ Ascolto la musica…'; toast(`♪ Ascolto la musica per ${secs} secondi…`);
      const rec = await recordMusic(secs);
      if (!alive()) return;
      setMood('pensieroso', { temp: 1e9 }); setPhase('thinking'); thinkingEl.hidden = false; youSaid.textContent = '“' + text + '”';
      song = await identifyMusic(rec);
      if (!alive()) return;
      dbg('musica', song ? 'riconosciuta' : 'non riconosciuta', song);
      const u = chatHistory[chatHistory.length - 1];
      if (u?.role === 'user') u.content += song
        ? `\n(Hai appena ascoltato la musica intorno a te. Il riconoscimento musicale dice: «${song.title}» di ${song.artist}` + (song.album && song.album !== song.title ? `, dall'album «${song.album}»` : '') + (song.year ? `, uscito nel ${song.year}` : '') + '. Dillo all\'utente con titolo e artista e commentalo brevemente nel tuo carattere.)'
        : '\n(Hai appena ascoltato la musica intorno a te per qualche secondo, ma il riconoscimento musicale non ha trovato nessuna canzone: forse la musica era troppo bassa, c\'era troppo rumore o non è un brano conosciuto. Dillo all\'utente nel tuo carattere e suggerisci di avvicinare il telefono alla musica.)';
      if (song) toast(`♪ ${song.title} — ${song.artist}`);
    } catch (err) {
      if (!alive()) return;
      camErr = err; warn('musica', 'riconoscimento non riuscito', err.message);
    }
    setPhase('thinking'); thinkingEl.hidden = false;
  }
  // il server delle chiavi non rispondeva all'avvio (rete lenta, telefono appena sbloccato): senza, niente
  // Cartesia/ElevenLabs e si sentiva la voce del dispositivo. Lo richiediamo prima di parlare (al massimo ogni 20 s)
  if (proxyBase() && proxy.err && Date.now() - (loadProxy.t || 0) > 20000) { loadProxy.t = Date.now(); await loadProxy(); if (!alive()) return; }
  // meteo: dati veri dalla posizione del telefono (neve compresa)
  if (!opts.internal && !wantMusic && !wantCam && !wantTl && detectWeather(text)) {
    try {
      const w = await Promise.race([weatherCtx(), new Promise((_, rej) => setTimeout(() => rej(new Error('meteo troppo lento')), 7000))]);
      if (!alive()) return;
      const u = chatHistory[chatHistory.length - 1]; if (u?.role === 'user') u.content += '\n' + w;
      dbg('meteo', 'dati aggiunti', w.slice(0, 160));
    } catch (err) { if (!alive()) return; warn('meteo', 'non disponibile', err.message); usageErr('meteo (Open-Meteo)', err.message); }
  }
  // agente: risultati della ricerca (passo automatico) o ricerca chiesta direttamente ("cerca online…")
  let agentMsg = null, searched = opts.searchRes || null;
  const askSearch = imgFresh || (!opts.internal && !wantMusic && !wantCam && !wantTl && !wantOpen && !wantImg ? (detectSearch(text) || detectFresh(text)) : null);
  if (!searched && askSearch) {
    thinkingEl.hidden = false; setMood('concentrato', { temp: 1e9, i: .8 }); toast('🔎 Cerco online: ' + askSearch);
    searched = await research(askSearch);   // non lancia mai errori e ha un tempo massimo
    if (!alive()) return;
    if (searched.failed) toast('La ricerca online non è riuscita.');
  }
  if (searched) {
    agentMsg = chatHistory[chatHistory.length - 1];
    if (agentMsg?.role === 'user') agentMsg.content += searchNote(searched, Math.max(1, step));
    if (imgFresh && agentMsg?.role === 'user') agentMsg.content += `\n(L'utente vuole vedere l'immagine: trova nei risultati il titolo esatto e scrivi [immagine:${COVER_RX.test(wantImg) ? COVER_RX.exec(wantImg)[1].toLowerCase() + ' ' : ''}TITOLO ESATTO], poi una frase brevissima con il titolo.)`;
  }
  // "che cellulare ho?", "quanta batteria?", "chi sei?": informazioni lette adesso dal dispositivo
  if (opts.sys || (!opts.internal && !wantMusic && !wantCam && !wantTl && !wantOpen && detectSystem(text))) {
    try {
      const info = await withTimeout(sysInfo(), 5000);
      if (!alive()) return;
      if (info) {
        const u = chatHistory[chatHistory.length - 1]; if (u?.role === 'user') u.content += '\n(Informazioni lette ora dal dispositivo su cui giri, usale per rispondere:\n' + info + ')';
        sysDone = true; dbg('sistema', 'informazioni aggiunte', info.slice(0, 200));
      }
    } catch (err) { if (!alive()) return; warn('sistema', 'informazioni non disponibili', err.message); }
  }
  // posizione, percorso e traffico: dati veri insieme alla domanda
  let geoDone = false;
  if (opts.geo || wantGeo) {
    const g = opts.geo || wantGeo;
    toast(g.type === 'posizione' ? '📍 Leggo la posizione…' : g.type === 'percorso' ? `🧭 Calcolo il percorso per ${g.dest}…` : '🚦 Controllo il traffico…');
    const note = (await withTimeout(geoCtx(g), 20000)) || '(La posizione o il percorso non sono arrivati in tempo: dillo all\'utente.)';
    if (!alive()) return;
    const u = chatHistory[chatHistory.length - 1]; if (u?.role === 'user') u.content += '\n' + note;
    geoDone = true; dbg('posizione', 'dati aggiunti', note.slice(0, 240));
  }
  // "cosa ho domani?": gli appuntamenti del calendario Google arrivano insieme alla domanda
  let agendaDone = false;
  if (opts.agenda || (!opts.internal && !wantMusic && !wantCam && !wantTl && AGENDA_RX.test(text))) {
    const [from, to] = opts.agenda ? [opts.agenda.from, opts.agenda.to] : agendaRange(text);
    const note = (await withTimeout(agendaCtx(from, to), 9000)) || '(Il calendario non ha risposto in tempo.)';
    if (!alive()) return;
    const u = chatHistory[chatHistory.length - 1]; if (u?.role === 'user') u.content += '\n' + note;
    agendaDone = true; dbg('telefono', 'agenda aggiunta', note.slice(0, 200));
  }
  const spk = makeSpeaker({ onFirst: () => { thinkingEl.hidden = true; if (wantAct && ACTIONS[wantAct].when === 'start') onAction(wantAct); if (wantHand) doHand(wantHand); }, onAction, forceEmo: wantEmo });
  const t0 = performance.now(), ms = () => Math.round(performance.now() - t0);
  dbg('turno', 'invio al modello', { fornitore: S.preset, modello: S.model, testo: text.slice(0, 80) });

  /* fino a 2 tentativi: se il primo non produce nulla di dicibile (vuoto, bloccato, token finiti, rete, timeout)
     si riprova con un suggerimento mirato; se fallisce anche il secondo, Kairos dice una frase di ripiego */
  let raw = '', seg = null, lastErr = null, kind = '', llmMeta = {};
  for (let attempt = 0; attempt < 2 && alive() && !camErr; attempt++) {
    if (attempt) {
      await new Promise(r => setTimeout(r, kind === 'rate' ? 1800 : 500));
      if (!alive()) break;
      dbg('llm', 'nuovo tentativo dopo: ' + kind);
    }
    const nudge = NUDGE[kind] || '', boost = kind === 'length';
    const ctrl = llmAbort = new AbortController(), meta = llmMeta = {}, think = makeThinkFilter();
    seg = makeSegmenter(s => s.image ? askImage(s.image) : s.look ? (wantLook = s.look) : s.open ? (modelOpen = modelOpen || s.open) : s.sys ? (wantSys = true) : s.search ? (wantSearch = wantSearch || s.search) : s.phone ? phoneReqs.push(s.phone) : s.spotify ? spReqs.push(s.spotify) : s.geo ? geoReqs.push(s.geo) : s.file ? fileReqs.push(s.file) : spk.push(s));
    let stalled = false, stallTimer = 0, first = 0; raw = ''; kind = '';
    // se il modello non dà segni di vita (25 s per iniziare, 15 s di pausa a metà) chiudiamo la richiesta.
    // Anche il "ragionamento" conta come segno di vita, così i modelli che pensano a lungo non vengono tagliati
    const watch = (t) => { clearTimeout(stallTimer); stallTimer = setTimeout(() => { stalled = true; try { ctrl.abort(); } catch {} }, t); };
    watch(attempt ? 20000 : 25000);
    try {
      await callLLM(chatHistory.slice(-Math.max(2, +S.histLen || 12)), {
        signal: ctrl.signal, meta, nudge, boost, image: photo, images: tlPics, long: !!tlPics,
        onAlive: () => { if (alive()) watch(15000); },
        onDelta: (d) => {
          if (!alive()) return;
          if (!first) { first = 1; dbg('llm', `primo testo dopo ${ms()} ms`); }
          const v = think(d, false); raw += v; seg.feed(v);
        }
      });
      if (!alive()) break;
      const tail = think('', true); if (tail) { raw += tail; seg.feed(tail); }
      seg.flush();
      dbg('llm', `risposta completa in ${ms()} ms`, { fine: meta.finish, bloccata: meta.blocked, ragionamento: meta.reasoning, caratteri: raw.length, frasi: seg.count, azioni: seg.actions });
      if (seg.count || seg.actions || meta.finish === 'pause_turn') break;   // pausa della ricerca di Claude: la continua l'agente
      // niente da dire: capiamo perché
      kind = meta.blocked ? 'safety' : meta.finish === 'length' ? 'length' : 'empty';
      lastErr = llmErr(kind === 'safety' ? `Il fornitore ha bloccato la risposta (${meta.blocked}).`
        : kind === 'length' ? 'Il modello ha finito i token prima di rispondere (prova un modello non "reasoning").'
        : 'Il modello non ha restituito nessuna risposta.', kind);
      usageErr(S.preset, lastErr.message);
      warn('llm', 'risposta inutilizzabile: ' + kind, { testo: raw.slice(0, 120), rifiuto: (meta.refusal || '').slice(0, 120) });
    } catch (err) {
      if (!alive()) break;
      kind = stalled ? 'timeout' : errKind(err);
      lastErr = stalled ? llmErr('Il modello non risponde: riprova tra poco.', 'timeout') : err;
      // il modello scelto non accetta immagini: inutile riprovare
      if ((photo || tlPics) && kind === 'config' && /image|vision|multimodal|multi-modal|content must be a string|image_url|picture/i.test(err.message || '')) {
        kind = 'novision'; lastErr = llmErr(`Il modello ${S.model} non vede le immagini: scegline uno con la vista (es. GPT-4o mini, Claude, Gemini).`, 'novision');
      }
      warn('llm', 'errore: ' + kind, netMsg(lastErr));
      const tail = think('', true); if (tail) { raw += tail; seg.feed(tail); }
      seg.flush();   // errore a metà risposta: diciamo quello che è arrivato
      if (seg.count || seg.actions) { kind = ''; break; }
    } finally { clearTimeout(stallTimer); if (llmAbort === ctrl) llmAbort = null; }
    if (!RETRYABLE.has(kind)) break;
  }
  if (!alive()) {   // interrotto dall'utente: teniamo quello che aveva già detto
    if (raw.trim()) { chatHistory.push({ role: 'assistant', content: raw.trim() + '…' }); saveHistory(); renderLog(); }
    return;
  }

  // aspettiamo la ricerca dell'immagine: se non c'è niente, lo dice
  let img = null;
  if (imgJob) {
    img = await Promise.race([imgJob, new Promise(r => setTimeout(() => r(null), 25000))]);
    if (!alive()) return;
    if (img && !imgDone) { imgDone = true; showImage(img); }
    if (!img) spk.push({ emo: 'deluso', i: .6, text: `Non ho trovato nessuna immagine di ${imgQs[0]}, mi dispiace.` });
  }
  // fotocamera non disponibile o modello senza vista: lo dice nel personaggio, senza restare muto
  if (camErr || kind === 'novision') {
    const why = camErr || lastErr;
    if (chatHistory[chatHistory.length - 1]?.role === 'user') chatHistory.pop();
    renderLog(); toast(netMsg(why).slice(0, 160));
    spk.push({ emo: 'imbarazzato', i: .7, text: camErr ? (wantMusic ? netMsg(camErr) : 'Non riesco ad accendere la fotocamera. ' + netMsg(camErr)) : 'Mi dispiace, con questo cervello non riesco a vedere le foto. Scegli un modello con la vista nelle impostazioni.' });
    kind = ''; raw = ''; camErr = camErr || true;
  }
  if (kind && song) {   // il modello non ha risposto, ma la canzone è stata riconosciuta: la diciamo noi
    if (!seg?.count) spk.push({ emo: 'entusiasta', i: .7, text: `È «${song.title}» di ${song.artist}!` });
    raw = raw.trim() || `[emo:entusiasta:0.7] È «${song.title}» di ${song.artist}!`;
    kind = '';
  }
  if (kind && img) {   // il modello non ha risposto, ma l'immagine c'è: va bene così
    if (kind === 'config') toast(netMsg(lastErr).slice(0, 140));
    if (!seg?.count) spk.push({ emo: 'felice', i: .7, text: 'Ecco qui!' });
    raw = raw.trim() || `[immagine:${img.q}] Ecco qui!`;
    kind = '';
  }
  if (kind) {
    if (chatHistory[chatHistory.length - 1]?.role === 'user') chatHistory.pop();
    renderLog();
    const msg = netMsg(lastErr);
    if (kind === 'config') {
      // errore di configurazione (chiave, modello, URL, credito): riprovare non serve, lo diciamo chiaramente
      spk.close(); stopSpeech();
      thinkingEl.hidden = true; busy = false; $('btnSend').disabled = false; setPhase('idle');
      setMood(/chiave|401|403/i.test(msg) ? 'imbarazzato' : 'confuso');
      showBubble(msg, { error: true });
      if (isFs()) toast(msg.slice(0, 160));
      if (!llmReady()) openDrawer('settings', 'ai');
      if ((mic.want || S.hands) && convMode()) mic.want = false;
      if (wantAct) startAction(wantAct);   // anche senza cervello il volto esegue il comando
      if (wantHand) doHand(wantHand);
      if (wantOpen) launchApp(wantOpen);   // e le app si aprono lo stesso
      if (wantPhone) runPhone(wantPhone);   // e anche timer, sveglie e torcia
      return;
    }
    // ripiego: una frase nel personaggio invece del silenzio, poi si torna ad ascoltare
    mic.llmErrs = (mic.llmErrs || 0) + 1;
    warn('turno', 'due tentativi falliti: frase di ripiego', { motivo: kind, errore: msg });
    toast(msg.slice(0, 140));
    spk.push({ emo: FALLBACK_EMO[S.personality] || 'imbarazzato', i: .7, text: pickLine('fallback') });
  } else if (!camErr) {
    chatHistory.push({ role: 'assistant', content: raw.trim() });
    saveHistory(); renderLog();
    mic.llmErrs = 0;
    if (wantAct && !seg.actions) dbg('azione', 'il modello non ha messo il tag: la eseguo io', wantAct);
  }
  spk.close();
  await spk.done;
  if (!alive()) return;
  thinkingEl.hidden = true;
  busy = false; $('btnSend').disabled = false; setPhase('idle'); activity(); lastReplyEnd = Date.now();
  settleToRest(wantEmo ? 4500 : 1100);   // la faccia richiesta resta un po' prima di sfumare
  for (const a of endActs) startAction(a);   // dormire, uscire, mangiare… dopo aver finito di parlare
  // app e musica: vale quello che ha chiesto l'utente; il modello completa ciò che manca (app sconosciuta, brano non detto)
  const openReq = !wantOpen ? modelOpen
    : wantOpen.app && !findApp(wantOpen.app) && modelOpen?.app ? modelOpen
    : 'music' in wantOpen && !wantOpen.music && modelOpen?.music ? { ...modelOpen, svc: wantOpen.svc || modelOpen.svc } : wantOpen;
  // Spotify collegato: la musica parte direttamente, senza aprire l'app (se non si può, apre l'app come prima)
  const spMusic = openReq && 'music' in openReq && openReq.music && spLinked() && (openReq.svc || S.musicApp) === 'spotify' && !spReqs.some(c => c.cmd === 'metti');
  if (spMusic && !opts.internal) spReqs.push({ cmd: 'metti', arg: openReq.music, fallback: openReq });
  else if (openReq && !opts.internal) launchApp(openReq);
  for (const c of spReqs) {
    if (!spLinked()) { if (c.cmd === 'metti' && c.arg) launchApp({ music: c.arg, svc: 'spotify' }); else toast('Per comandare Spotify collegalo in Impostazioni → Assistente.'); break; }
    try { const msg = await spCmd(c); toast(msg); dbg('spotify', c.cmd, msg); }
    catch (e) {
      warn('spotify', 'comando non riuscito', e.message);
      if (c.cmd === 'metti' && ['device', 'premium', 'link', 'notfound', 'denied'].includes(e.code)) launchApp(c.fallback || { music: c.arg, svc: 'spotify' });
      else if (e.code === 'device') { toast('Spotify non è aperto su nessun dispositivo: lo apro.'); launchApp({ app: 'Spotify' }); }
      else toast(e.message);
    }
  }
  // telefono: vale il comando del modello (ha capito i dettagli), quello riconosciuto nella frase se il modello non l'ha messo
  const phoneAll = phoneReqs.filter(p => p.type !== 'agenda');
  if (wantPhone && !phoneAll.some(p => p.type === wantPhone.type)) phoneAll.unshift(wantPhone);
  for (const p of phoneAll) { dbg('telefono', 'eseguo', p); try { await runPhone(p); } catch (err) { warn('telefono', 'comando non riuscito', err.message); } }
  const agendaReq = phoneReqs.find(p => p.type === 'agenda');
  // file e documenti: il contenuto si scrive in un giro a parte, intanto la conversazione continua
  for (const fr of (fileReqs.length ? fileReqs : wantFile ? [wantFile] : []).slice(0, 3)) writeFileReq(fr, opts.internal ? lastUserQuestion() : text);
  if (geoDone) geoCard();   // pulsante per avviare la navigazione
  dbg('turno', `fine turno (${ms()} ms)`);
  if (photo || tlPics) hideThumb(5000);
  // nello storico resta solo un promemoria breve: la cronologia completa costerebbe token a ogni turno successivo
  if (tlPics) for (const m of chatHistory) if (m.role === 'user' && m.content.includes(tlNote)) m.content = m.content.replace(tlNote, `\n(Hai analizzato ${tlPics.length} foto dell'osservazione ${tlLabel(tl.every)}.)`);
  // il modello ha chiesto di guardare ([foto]): scattiamo e gli mandiamo la foto in un turno automatico
  // nello storico i risultati completi della ricerca diventano un riassunto (non servono più e costano token)
  if (agentMsg && searched) agentMsg.content = agentMsg.content.replace(searchNote(searched, Math.max(1, step)), `\n(Ho cercato online «${searched.q}»; fonti: ${searched.sources.join(', ') || 'nessuna'}.)`), saveHistory();
  // il modello ha promesso di cercare senza il tag, o la ricerca web di Claude si è fermata a metà (pause_turn):
  // cerchiamo noi con la domanda dell'utente, invece di lasciarlo "in attesa" per sempre
  if (!wantSearch && step < AGENT_MAX && !searched && !wantSys && !sysDone && !wantLook && !photo && !tlPics && !imgJob && !wantOpen && !wantMusic && !wantPhone && !phoneReqs.length && !spReqs.length && !wantGeo && !geoReqs.length && !geoDone && !opts.camera && (llmMeta.finish === 'pause_turn' || (raw && SEARCH_PROMISE.test(raw.replace(/\[[^\]]*\]/g, ' ')) && raw.replace(/\[[^\]]*\]/g, ' ').trim().length < 220))) {
    wantSearch = llmMeta.searchQ || lastUserQuestion() || text;
    dbg('agente', llmMeta.finish === 'pause_turn' ? 'ricerca di Claude in pausa: continuo io' : 'il modello ha promesso di cercare senza il tag: cerco io', wantSearch);
  }
  // agente: il modello vuole cercare online ([cerca:…]): cerchiamo e gli mandiamo i risultati in un turno automatico
  if (wantSearch && step < AGENT_MAX) {
    busy = true; setPhase('thinking'); thinkingEl.hidden = false; setMood('concentrato', { temp: 1e9, i: .8 });
    toast('🔎 Cerco online: ' + wantSearch);
    dbg('agente', `passo ${step + 1}: il modello vuole cercare`, wantSearch);
    let r;
    try { r = await research(wantSearch); } finally { busy = false; }
    if (!alive()) return;
    if (r.failed) toast('La ricerca online non è riuscita: ' + (searchSrv === false ? 'aggiorna il server delle chiavi' : 'riprovo a rispondere senza'));
    send('Ecco cosa ho trovato cercando online.', { internal: true, agentStep: step + 1, searchRes: r });
    return;
  }
  // il modello vuole posizione, percorso o traffico ([posizione], [percorso:…], [traffico]): glieli mandiamo in un turno automatico
  if (geoReqs.length && !geoDone && step < AGENT_MAX) {
    send('Ecco i dati di posizione e percorso: rispondi alla mia domanda di prima.', { internal: true, agentStep: step + 1, geo: geoReqs[0] });
    return;
  }
  // il modello vuole leggere l'agenda ([agenda:…]): gliela mandiamo in un turno automatico
  if (agendaReq && !agendaDone && step < AGENT_MAX) {
    send('Ecco i miei appuntamenti: rispondi alla mia domanda di prima.', { internal: true, agentStep: step + 1, agenda: agendaReq });
    return;
  }
  // il modello ha chiesto le informazioni del dispositivo ([sistema]): gliele mandiamo in un turno automatico
  if (wantSys && !sysDone && !opts.internal) {
    dbg('sistema', 'il modello vuole le informazioni del dispositivo');
    send('Ecco le informazioni del dispositivo: rispondi alla mia domanda di prima.', { sys: true, internal: true });
    return;
  }
  if (wantLook && !photo && !opts.internal && !camErr) {
    dbg('cam', 'il modello vuole guardare: scatto');
    send('Ecco la foto dalla fotocamera: dimmi cosa vedi.', { camera: wantLook, internal: true });
    return;
  }
  if ((mic.want || S.hands) && convMode() && !sleeping) {
    mic.want = true; mic.lastSpeech = Date.now(); clearTimeout(mic.restart);
    if (mic.llmErrs >= 3) { toast('Il modello non risponde bene: continuo ad ascoltare, riprova a parlare.'); mic.restart = setTimeout(() => scheduleRelisten(), 5000); }
    else scheduleRelisten('spoke');
  }
}
$('composer').addEventListener('submit', (e) => { e.preventDefault(); send(input.value.trim(), { typed: true }); });
input.addEventListener('input', activity);
