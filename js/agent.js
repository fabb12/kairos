/* Kairos — Musica, meteo, informazioni sul dispositivo e agente di ricerca online.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- riconoscimento della musica (AudD) ----------
   "che canzone è?", "cosa sto ascoltando?", "chi canta?": Kairos ascolta qualche secondo con il microfono
   (senza filtri per la voce, che rovinerebbero la musica), manda l'audio ad AudD e commenta il risultato nel suo carattere. */
const MUSIC_RX = new RegExp([
  String.raw`\b(?:che|quale)\s+(?:canzone|brano|pezzo|song)\s+(?:è|e'|sta|stai|stanno|suona|c'è|passa)`,
  String.raw`\bche\s+musica\s+(?:è|e'|sta suonando|suona|c'è|senti|stai sentendo|passa|stanno)`,
  String.raw`\b(?:qual è|qual'è|come si chiama|com'è che si chiama)\s+(?:quest[ao]\s+|la\s+|il\s+)?(?:canzone|musica|brano|pezzo)\b`,
  String.raw`\bche\s+(?:cantante|band|gruppo|artista)\s+(?:è|e'|canta|suona)`,
  String.raw`\b(?:cosa|che cosa|che)\s+(?:sto|stiamo|stai)\s+(?:ascoltando|sentendo)\b`,
  String.raw`\bcosa\s+(?:sta suonando|suona|stanno suonando|passa alla radio)\b`,
  String.raw`\b(?:riconosc\w*|identific\w*|indovin\w*)\s+(?:quest[ao]\s+|la\s+|il\s+)?(?:canzone|musica|brano|pezzo)\b`,
  String.raw`\bchi\s+(?:canta|suona|è il cantante|è la cantante)\b`,
  String.raw`\bdi chi è\s+(?:quest[ao]|la|il)\s+(?:canzone|musica|brano|pezzo)\b`,
  String.raw`\bshazam`
].join('|'), 'i');
/* ---------- meteo dalla posizione del telefono ----------
   "che tempo fa?", "nevica?", "devo prendere l'ombrello?": posizione dal GPS del telefono (chiesta solo la prima volta),
   città da BigDataCloud e meteo attuale + oggi + domani da Open-Meteo (nessuna chiave). Il modello riceve i dati veri,
   neve compresa, invece di indovinare o cercare un meteo generico. */
/* ---------- conosce se stesso e il dispositivo su cui gira ----------
   "che cellulare ho?", "quanta batteria ho?", "che connessione ho?", "su cosa giri?", "che modello usi?":
   Kairos legge davvero le informazioni disponibili (modello del telefono e versione del sistema dai client
   hints del browser, batteria, rete, memoria, processore, scheda grafica, schermo, archiviazione, permessi,
   microfoni e fotocamere) e le passa al modello insieme alla domanda, come per il meteo.
   Il modello può anche chiederle da solo con il tag [sistema]. Una pagina web non può eseguire comandi del
   sistema operativo: quello che il browser non dice viene dichiarato come non disponibile, mai inventato. */
const SYS_RX = /\b(?:(?:che|quale|qual è il|qual è la|com'è il|com'è la|dimmi (?:il|la|che))\s+(?:cellulare|telefono|telefonino|smartphone|iphone|android|computer|pc|portatile|tablet|ipad|dispositivo|device|modello di (?:telefono|cellulare)|marca|sistema operativo|versione di (?:android|ios|windows|macos)|browser|processore|cpu|scheda (?:video|grafica)|gpu|schermo|risoluzione)|batteria|quanto (?:sono|sei) carico|in carica|(?:che|com'è la|quanto è veloce la) (?:connessione|rete|linea)|sono (?:connesso|online|offline|in wi-?fi)|wi-?fi|(?:quanta|che) (?:memoria|ram|spazio)|quanti (?:core|giga)|su (?:cosa|che cosa|quale dispositivo|che dispositivo) (?:giri|funzioni|stai)|dove (?:giri|sei installato)|(?:chi|cosa|che cosa) sei|come sei fatto|come funzioni|che versione (?:sei|hai)|(?:che|quale) (?:modello|cervello|intelligenza|ia|ai|llm|voce|personalità) (?:usi|hai|sei)|conosci te stess|parlami di te|i tuoi (?:sensori|permessi)|(?:che|quali) (?:sensori|permessi|microfoni|fotocamere|telecamere)|(?:che|quali) (?:app|funzioni) (?:hai|sai)|cosa sai fare|quanti token|quanto (?:hai|ho) (?:speso|consumato)|sei installat)/i;
const detectSystem = (text) => SYS_RX.test(cmdText(text));
const SYS_TAG = /^\[\s*(?:sistema|system|dispositivo|device|info(?:rmazioni)?(?:\s+(?:sistema|dispositivo))?)\s*\]$/i;
// iPhone: Safari non dice il modello, ma lo schermo lo restringe a pochi candidati
const IPHONES = { '375x667@2': 'iPhone SE (2ª o 3ª gen.) oppure 6/6s/7/8', '414x736@3': 'iPhone 6 Plus/7 Plus/8 Plus', '375x812@3': 'iPhone X/XS/11 Pro oppure 12 mini/13 mini',
  '414x896@2': 'iPhone XR o 11', '414x896@3': 'iPhone XS Max o 11 Pro Max', '390x844@3': 'iPhone 12/12 Pro/13/13 Pro/14 o 16e', '428x926@3': 'iPhone 12 Pro Max/13 Pro Max o 14 Plus',
  '393x852@3': 'iPhone 14 Pro/15/15 Pro o 16', '430x932@3': 'iPhone 14 Pro Max/15 Plus/15 Pro Max o 16 Plus', '402x874@3': 'iPhone 16 Pro, 17 o 17 Pro', '440x956@3': 'iPhone 16 Pro Max o 17 Pro Max', '420x912@3': 'iPhone Air' };
function uaBrowser(ua) {
  for (const [re, n] of [[/EdgA?\/([\d.]+)/, 'Microsoft Edge'], [/OPR\/([\d.]+)/, 'Opera'], [/SamsungBrowser\/([\d.]+)/, 'Samsung Internet'], [/CriOS\/([\d.]+)/, 'Chrome per iOS'],
    [/FxiOS\/([\d.]+)/, 'Firefox per iOS'], [/Firefox\/([\d.]+)/, 'Firefox'], [/Chrome\/([\d.]+)/, 'Chrome'], [/Version\/([\d.]+).*Safari/, 'Safari']]) {
    const m = re.exec(ua); if (m) return `${n} ${m[1].split('.')[0]}`;
  }
  return 'browser sconosciuto';
}
const fmtBytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB';
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
async function sysInfo() {
  const L = [], nav = navigator, ua = nav.userAgent, safe = async (f) => { try { return await f(); } catch { return null; } };
  // dispositivo e sistema operativo
  const ch = await safe(() => withTimeout(nav.userAgentData?.getHighEntropyValues?.(['model', 'platform', 'platformVersion', 'architecture', 'bitness', 'formFactors']), 1500));
  const mobile = nav.userAgentData?.mobile ?? /Mobi|Android|iPhone/i.test(ua);
  let os = '', dev = '';
  if (/Android/i.test(ua)) {
    os = 'Android ' + (ch?.platformVersion ? ch.platformVersion.split('.')[0] : (/Android ([\d.]+)/.exec(ua)?.[1] || ''));
    dev = ch?.model ? `codice modello "${ch.model}" (traducilo nel nome commerciale, es. SM-S918B = Samsung Galaxy S23 Ultra)` : 'modello non comunicato dal browser';
  } else if (IOS) {
    const v = /OS (\d+)[_.](\d+)/.exec(ua);
    os = (/iPad/.test(ua) || (nav.maxTouchPoints > 1 && /Mac/.test(ua)) ? 'iPadOS ' : 'iOS ') + (v ? `${v[1]}.${v[2]} (Safari può riportare una versione più vecchia di quella vera)` : '');
    const key = `${Math.min(screen.width, screen.height)}x${Math.max(screen.width, screen.height)}@${Math.round(devicePixelRatio)}`;
    dev = IPHONES[key] ? `probabilmente ${IPHONES[key]} (Apple non comunica il modello esatto: dedotto dallo schermo)` : (/iPad/.test(ua) || nav.maxTouchPoints > 1 && /Mac/.test(ua) ? 'un iPad' : 'un iPhone') + ' (modello esatto non comunicato da Apple)';
  } else if (/Windows/i.test(ua)) {
    const maj = ch?.platformVersion ? +ch.platformVersion.split('.')[0] : 0;
    os = maj >= 13 ? 'Windows 11' : maj > 0 ? 'Windows 10' : 'Windows'; dev = 'computer Windows';
  } else if (/Mac/i.test(ua)) {
    os = 'macOS' + (ch?.platformVersion ? ' ' + ch.platformVersion.split('.').slice(0, 2).join('.') : ''); dev = 'Mac';
  } else if (/CrOS/.test(ua)) { os = 'ChromeOS'; dev = 'Chromebook'; }
  else if (/Linux/i.test(ua)) { os = 'Linux'; dev = 'computer Linux'; }
  L.push(`Dispositivo: ${dev || 'sconosciuto'}${mobile ? ' (dispositivo mobile)' : ''}${nav.maxTouchPoints > 0 ? ', schermo touch' : ''}.`);
  L.push(`Sistema operativo: ${os || nav.platform || 'sconosciuto'}${ch?.architecture ? `, architettura ${ch.architecture}${ch.bitness ? ' a ' + ch.bitness + ' bit' : ''}` : ''}.`);
  L.push(`Browser: ${uaBrowser(ua)}; Kairos ${matchMedia('(display-mode: standalone)').matches || nav.standalone ? 'è installato come app (PWA)' : 'è aperto in una scheda del browser'}.`);
  // hardware
  const hw = [];
  if (nav.hardwareConcurrency) hw.push(`${nav.hardwareConcurrency} core del processore`);
  if (nav.deviceMemory) hw.push(`circa ${nav.deviceMemory} GB di RAM (valore arrotondato dal browser, che non indica quantità più alte)`);
  const gpu = await safe(() => { const gl = document.createElement('canvas').getContext('webgl'); const e = gl?.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; });
  if (gpu) hw.push(`grafica: ${String(gpu).replace(/^ANGLE \((.+)\)$/, '$1').slice(0, 90)}`);
  if (hw.length) L.push('Hardware: ' + hw.join('; ') + '.');
  L.push(`Schermo: ${screen.width}×${screen.height} punti, densità ${+devicePixelRatio.toFixed(2)}× (${Math.round(screen.width * devicePixelRatio)}×${Math.round(screen.height * devicePixelRatio)} pixel reali), ${screen.orientation?.type?.startsWith('landscape') || innerWidth > innerHeight ? 'orizzontale' : 'verticale'}; finestra ${innerWidth}×${innerHeight}.`);
  // batteria
  const bat = await safe(() => withTimeout(nav.getBattery?.(), 1500));
  if (bat) {
    const mins = (s) => isFinite(s) && s > 0 ? `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min` : '';
    L.push(`Batteria: ${Math.round(bat.level * 100)}%, ${bat.charging ? 'in carica' + (mins(bat.chargingTime) ? `, piena tra circa ${mins(bat.chargingTime)}` : '') : 'non in carica' + (mins(bat.dischargingTime) ? `, autonomia stimata ${mins(bat.dischargingTime)}` : '')}.`);
  } else L.push('Batteria: questo browser non permette di leggerla (Safari e Firefox la nascondono).');
  // rete
  const cn = nav.connection;
  L.push(`Rete: ${nav.onLine ? 'online' : 'offline'}` + (cn ? `${cn.type && cn.type !== 'unknown' ? ', tipo ' + ({ wifi: 'Wi-Fi', cellular: 'rete mobile', ethernet: 'cavo', bluetooth: 'Bluetooth' }[cn.type] || cn.type) : ''}${cn.effectiveType ? ', qualità ' + cn.effectiveType : ''}${cn.downlink ? `, circa ${cn.downlink} Mbit/s` : ''}${cn.rtt ? `, latenza ${cn.rtt} ms` : ''}${cn.saveData ? ', risparmio dati attivo' : ''}` : ' (il browser non dice il tipo di connessione)') + '.');
  // archiviazione
  const st = await safe(() => withTimeout(nav.storage?.estimate?.(), 1500));
  if (st?.quota) L.push(`Spazio per Kairos nel browser: usati ${fmtBytes(st.usage || 0)} su ${fmtBytes(st.quota)} disponibili (non è lo spazio totale del disco).`);
  // permessi e periferiche
  const perms = [];
  for (const [n, it] of [['microphone', 'microfono'], ['camera', 'fotocamera'], ['geolocation', 'posizione'], ['notifications', 'notifiche']]) {
    const r = await safe(() => withTimeout(nav.permissions?.query({ name: n }), 800));
    if (r) perms.push(`${it} ${{ granted: 'concesso', denied: 'negato', prompt: 'da chiedere' }[r.state] || r.state}`);
  }
  if (perms.length) L.push('Permessi: ' + perms.join(', ') + '.');
  const devs = await safe(() => withTimeout(nav.mediaDevices?.enumerateDevices?.(), 1500));
  if (devs) {
    const ls = (k) => devs.filter(d => d.kind === k), names = (a) => a.map(d => d.label).filter(Boolean).slice(0, 4).join(', ');
    const mics = ls('audioinput'), cams = ls('videoinput'), outs = ls('audiooutput');
    L.push(`Periferiche: ${mics.length} microfoni${names(mics) ? ' (' + names(mics) + ')' : ''}, ${cams.length} fotocamere${names(cams) ? ' (' + names(cams) + ')' : ''}${outs.length ? `, ${outs.length} uscite audio` + (names(outs) ? ' (' + names(outs) + ')' : '') : ''}.`);
  }
  L.push(`Sensori di movimento: ${sens.acc ? 'accelerometro attivo' : 'accelerometro non attivo'}${sens.gyro ? ', giroscopio attivo' : ''}. Riconoscimento vocale ${SR ? 'disponibile' : 'non disponibile'}; ${voices.length} voci del dispositivo.`);
  L.push(`Lingua del dispositivo: ${(nav.languages || [nav.language]).slice(0, 3).join(', ')}; fuso orario ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`);
  // consumi di oggi
  const tk = usage.today[S.preset];
  if (tk) L.push(`Consumi di oggi del modello: ${Object.entries(tk).filter(([k]) => typeof tk[k] === 'number').map(([k, v]) => `${k} ${v}`).slice(0, 6).join(', ')}.`);
  return L.join('\n');
}
// chi è Kairos: versione, cervello, voce, carattere e cosa sa fare (sta nel prompt di sistema, sempre)
function selfCard() {
  const P = persona(), eng = S.tts ? (CLOUD[S.engine] ? CLOUD[S.engine].name + (cloudEngine() ? '' : ' (ora non disponibile: uso la voce del dispositivo)') : 'voce del dispositivo') : 'voce spenta (solo testo)';
  const feats = ['emozioni sul volto', 'azioni del corpo virtuale', 'immagini cercate online', 'fotocamera su richiesta', 'riconoscimento della musica (AudD)', 'meteo dalla posizione',
    'aprire app e mettere musica', 'timer, sveglie e promemoria', 'appuntamenti su Google Calendar', 'chiamate, messaggi e navigazione', 'torcia', spLinked() ? 'controllo di Spotify' : '', 'posizione GPS, percorsi' + (ttOn() ? ' e traffico in tempo reale' : ''), contacts.length ? `rubrica (${contacts.length} contatti)` : '', 'leggere le informazioni del dispositivo', S.webSearch && /anthropic|gemini/.test(S.kind) ? 'ricerca web' : '', S.motion ? 'sensori di movimento' : '', 'osservazione a intervalli con la fotocamera (con il telefono fermo scatti una foto ogni 1, 2 o 5 minuti, ogni ora, ogni 3 o 5 ore e poi ricostruisci cosa è successo confrontando le differenze tra le foto; si avvia dicendo «osserva ogni 5 minuti», si ferma con «ferma l\'osservazione» e poi si chiede «cosa è successo?»)' + (tl.on ? ` (ora stai osservando: una foto ${tlLabel(tl.every)}, ${tl.shots.length} finora)` : ''), S.nudge ? 'richiamare l\'attenzione quando nessuno ti usa (dici che ti senti solo o racconti una barzelletta)' : '',
    S.bargeIn ? 'interruzione vocale (barge-in)' : '', S.hands ? 'conversazione a mani libere' : ''].filter(Boolean);
  return `CHI SEI: sei Kairos (versione ${APP_VERSION} del ${APP_DATE}), un'app web (PWA) che gira nel browser di chi ti usa; il tuo volto è disegnato sullo schermo. ` +
    `Il tuo cervello è il modello ${S.model || 'non impostato'} di ${PRESETS[S.preset]?.label || S.preset}; la tua voce: ${eng}; il tuo carattere: ${P.label.toLowerCase()}. ` +
    `Sai fare: ${feats.join(', ')}. Ultime novità: ${APP_NEWS} ` +
    `SISTEMA: puoi conoscere il dispositivo su cui giri (modello, sistema, batteria, rete, memoria, schermo, permessi). Quando l'utente chiede del suo telefono o computer o di te, ` +
    `riceverai le informazioni lette in quel momento: usale e non inventare mai quello che non c'è. Se servono e non le hai, scrivi solo [sistema] e una frase brevissima ("Controllo subito!"): l'app te le manda. ` +
    `Non puoi eseguire comandi del sistema operativo né leggere i file: lo fai solo tramite il browser.\n`;
}

/* ---------- agente di ricerca online ----------
   Funziona con qualsiasi cervello (anche quelli senza ricerca web propria, come OpenAI o Groq):
   1. il modello, quando gli serve un'informazione aggiornata o che non sa, scrive [cerca:DOMANDA] e una frase breve;
      oppure l'utente lo chiede direttamente ("cerca online…", "ultime notizie su…")
      Per le domande su cose recenti ("qual è l'ultimo film Disney?") l'app cerca da sola, prima del modello (detectFresh)
   2. l'app cerca sul web (server delle chiavi: Brave o Tavily se hanno la chiave, più Bing, DuckDuckGo, Google News e
      Wikipedia in parallelo; senza server: Wikipedia), legge le pagine migliori e ne estrae i passaggi utili
   3. i risultati tornano al modello in un turno automatico; se non bastano può cercare ancora (fino a 3 passi),
      poi risponde citando le fonti. Nello storico resta solo un riassunto, per non consumare token. */
const AGENT_MAX = 3;
const proxyHeaders = () => S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {};
const SEARCH_TAG = /^\[\s*(?:cerca|search|ricerca|web|google)\s*[:=]\s*([^\]]+?)\s*\]$/i;
const SEARCH_RX = /(?:^|\b)(?:cerca(?:mi|re)?|ricerca|trova(?:mi)?|guarda|controlla|verifica)\s+(?:su\s+(?:internet|google|web|la rete)|online|in rete|sul web)\s+(.+)|(?:^|\b)(?:fai|fare|facci|fammi|puoi fare|potresti fare)\s+(?:una\s+)?(?:ricerca|ricerche)\s+(?:online\s+|su internet\s+|sul web\s+)?(?:su|di|per|riguardo(?: a)?|sul|sulla|sugli|sulle|sui)\s+(.+)|(?:^|\b)(?:cercami|cerca(?:re)?|informati|documentati)\s+(?:informazioni|notizie|info)?\s*(?:su|sul|sulla|sui|sugli|sulle|riguardo(?: a)?)\s+(.+)|(?:^|\b)(?:cerca(?:mi)?|trova(?:mi)?)\s+(.+?)\s+(?:su\s+(?:internet|google|web)|online|in rete|sul web)\b|(?:^|\b)(?:ultime notizie|novità|news)\s+(?:su|di|del|della|dello|sul|sulla|riguardo)\s+(.+)|(?:^|\b)(?:che notizie ci sono|cosa è successo oggi|ultime notizie|notizie di oggi)\b/i;
function detectSearch(text) {
  const t = cmdText(text), m = SEARCH_RX.exec(t);
  if (!m) return null;
  const q = (m[1] || m[2] || m[3] || m[4] || (m[5] ? 'ultime notizie ' + m[5] : '') || '').replace(/[?!.…]+$/, '').replace(/\b(?:per favore|grazie|adesso|subito)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return q || (/notizie|successo|news/.test(t) ? 'notizie di oggi Italia' : null);
}
/* domande su cose recenti ("qual è l'ultimo film Disney?", "chi ha vinto ieri?", "quando esce…"): la conoscenza del
   modello si ferma a una data passata e spesso risponde sicuro ma sbagliato, senza cercare. Per queste l'app cerca
   prima di chiedere al modello e gli passa i risultati. Niente ricerca per le domande sull'utente, sul telefono o su Kairos. */
const ASK_RX = /^(?:e\s+|ma\s+|senti\s+|dimmi\s+|sai\s+|mi sai dire\s+|sapresti dirmi\s+)?(?:chi|cosa|che cosa|che|qual|quale|quali|quando|quanto|quanti|quante|dove|come mai|com'è|come è|com'era|c'è|ci sono|è uscit|esiste|hanno|ha)\b|\?\s*$/i;
const FRESH_RX = /\b(?:ultim[oaie]|nuov[oaie]|recent\w*|attual\w*|in questo momento|adesso|oggi|ieri|stamattina|stasera|stanotte|domani|quest'anno|quest[oa] (?:settimana|mese|stagione)|l'anno scorso|in uscita|al cinema|in tv stasera|uscit[oaie]|esce|escono|uscirà|usciranno|appena|chi ha vinto|ha vinto|vincitor\w*|risultat\w*|classifica|punteggio|prezzo|costa|quotazion\w*|cambio|in carica|presidente|premier|sindaco|ceo|amministratore delegato|allenatore|campione|record|notizi\w*|novità|news|202[4-9]|20[3-9]\d)\b/i;
const NOT_FRESH_RX = /\b(?:mi\b|mio|mia|miei|mie|ti\b|tuo|tua|tuoi|tue|te\b|kairos|telefono|cellulare|batteria|sveglia|timer|promemoria|appuntament\w*|calendario|agenda|contatt\w*|rubrica|messaggi\w*|chiamat\w*|foto|fotocamera|file|osservazione|canzone che|questa canzone|ho detto|abbiamo detto|hai detto|ore sono|che giorno è|che ora)\b/i;
function detectFresh(text) {
  const t = cmdText(text).replace(/[“”"«»]/g, '');
  if (t.length < 12 || t.length > 220 || !ASK_RX.test(t) || !FRESH_RX.test(t) || NOT_FRESH_RX.test(t) || detectWeather(t)) return null;
  return t.replace(/[?!.…]+$/, '').trim();
}
// la domanda ridotta alle parole che contano: è il secondo tentativo quando la frase intera non trova niente
const STOP_IT = new Set('il lo la i gli le un uno una di a da in con su per tra fra e o ma che chi cosa qual quale quali quando quanto quanti quante dove come è e\' sono era ci c\' mi ti si sai dimmi mi puoi potresti sapresti dire del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle l un\' quel quella quello questo questa'.split(' '));
const keywordsOf = (q) => String(q).toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').split(/\s+/).map(w => w.replace(/^(?:l|un|dell|all|dall|nell|sull|c|d)'/, '')).filter(w => w && !STOP_IT.has(w)).join(' ');
function agentFetch(u, opt = {}) {
  // timeout vero anche sui browser senza AbortSignal.timeout (iPhone più vecchi): mai una richiesta appesa
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), opt.ms || 9000);
  return apiFetch(u, { ...opt, signal: ctrl.signal }).finally(() => clearTimeout(t));
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
let searchSrv = null;   // il server delle chiavi sa cercare? (serve la versione aggiornata del Worker)
async function srvSearch(q) {
  if (!proxyBase() || searchSrv === false) return null;
  // due tentativi: un errore di rete o un "troppe richieste" passeggero non deve far fallire la ricerca
  for (let k = 0; k < 2; k++) {
    try {
      const r = await agentFetch(proxyBase() + '/search?q=' + enc(q) + '&n=6', { headers: proxyHeaders(), ms: 12000 });
      if (r.status === 404) { searchSrv = false; warn('agente', 'il server delle chiavi non sa ancora cercare: aggiorna il Worker'); return null; }
      if (r.status === 401 || r.status === 403) { warn('agente', 'il server delle chiavi rifiuta la ricerca', r.status); return null; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json(); searchSrv = true;
      if (d.errors?.length) dbg('agente', 'motori non riusciti', d.errors.join('; '));
      const res = { engine: d.engine || 'web', results: (d.results || []).filter(x => x.url) };
      if (res.results.length || k) return res;
    } catch (err) { warn('agente', 'ricerca dal server non riuscita', err.message); }
    await new Promise(res => setTimeout(res, 700));
  }
  return null;
}
async function srvRead(url) {
  if (!searchSrv || /(^|\.)news\.google\.com$/.test(hostOf(url))) return null;   // i link di Google News non si leggono
  try {
    const r = await agentFetch(proxyBase() + '/read?url=' + enc(url), { headers: proxyHeaders(), ms: 8000 });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
async function wikiSearch(q) {
  const lang = (S.lang || 'it').slice(0, 2);
  const d = await agentFetch(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${enc(q)}&gsrlimit=4&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=1200`).then(r => r.json());
  return { engine: 'Wikipedia', results: Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({ title: p.title, url: p.fullurl, snippet: p.extract || '', text: p.extract || '' })) };
}
// i passaggi della pagina che parlano della domanda (le pagine intere sono troppo lunghe)
function bestPassages(text, q, max = 1400) {
  const words = normName(q).split(' ').filter(w => w.length > 3);
  const paras = String(text || '').split(/\n+|(?<=[.!?])\s{2,}/).map(p => p.trim()).filter(p => p.length > 60);
  const score = (p) => { const n = normName(p); return words.reduce((s, w) => s + (n.includes(w) ? 1 : 0), 0) + (/\d/.test(p) ? .3 : 0); };
  const top = paras.map((p, i) => ({ p, i, s: score(p) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 4).sort((a, b) => a.i - b.i);
  let out = ''; for (const x of top) { if (out.length + x.p.length > max) break; out += (out ? ' … ' : '') + x.p; }
  return out || String(text || '').slice(0, max);
}
// cerca, legge le pagine migliori e prepara il riassunto per il modello: non lancia mai errori
// l'ultima domanda vera dell'utente (non i messaggi automatici dell'agente)
function lastUserQuestion() {
  for (let k = chatHistory.length - 1; k >= 0; k--) {
    const m = chatHistory[k];
    if (m.role === 'user' && !/^(?:Ecco cosa ho trovato|Ecco le informazioni|Ecco la foto)/.test(m.content)) return m.content.split('\n')[0].slice(0, 160);
  }
  return '';
}
// la ricerca intera ha un tempo massimo e non lancia mai errori: Kairos non resta mai "appeso"
async function research(q) {
  const fail = (why) => ({ q, text: `La ricerca online per «${q}» non è riuscita (${why}). Dillo all'utente con sincerità e rispondi con quello che sai, avvisando che potrebbe non essere aggiornato.`, sources: [], failed: true });
  try {
    const r = await Promise.race([researchRun(q), new Promise(res => setTimeout(() => res(null), 22000))]);
    if (!r) { warn('agente', 'ricerca troppo lenta: mi fermo', q); return fail('troppo lenta'); }
    return r;
  } catch (err) { warn('agente', 'ricerca fallita', err.message); return fail(err.message || 'errore'); }
}
async function researchRun(q) {
  const t0 = performance.now();
  let res = await srvSearch(q);
  // niente? si riprova con le sole parole che contano ("qual è l'ultimo film Disney" → "ultimo film disney")
  const kw = keywordsOf(q);
  if ((!res || !res.results.length) && kw && kw !== q.toLowerCase()) res = await srvSearch(kw);
  if (!res || !res.results.length) {
    for (const wq of [q, kw].filter((x, i, a) => x && a.indexOf(x) === i)) {
      try { res = await wikiSearch(wq); if (res.results.length) break; } catch (err) { warn('agente', 'Wikipedia non raggiungibile', err.message); }
    }
  }
  if (!res || !res.results.length) return { q, text: `Nessun risultato trovato per «${q}» (ricerca non disponibile o senza risultati). Dillo all'utente con sincerità.`, sources: [], failed: true };
  const top = res.results.filter(r => hostOf(r.url)).slice(0, 6), srcOf = (r) => r.source || hostOf(r.url);
  if (!top.length) return { q, text: `Nessun risultato utilizzabile per «${q}». Dillo all'utente con sincerità.`, sources: [], failed: true };
  // legge in parallelo le prime 3 pagine leggibili (solo con il server: il browser non può leggere gli altri siti)
  const toRead = new Set(top.filter(r => !r.text && !/(^|\.)news\.google\.com$/.test(hostOf(r.url))).slice(0, 3));
  const pages = await Promise.all(top.map(r => toRead.has(r) ? srvRead(r.url) : null));
  const lines = top.map((r, i) => {
    const body = pages[i]?.text ? bestPassages(pages[i].text, q) : (r.text || r.snippet || '');
    return `[${i + 1}] ${r.title}${r.date ? ' (' + r.date + ')' : ''} — ${srcOf(r)}\n${body.slice(0, pages[i]?.text || i < 3 ? 1400 : 300)}`;
  });
  bump('ricerca web', 'ricerche');
  dbg('agente', `ricerca «${q}» con ${res.engine}: ${top.length} risultati, ${pages.filter(Boolean).length} pagine lette (${Math.round(performance.now() - t0)} ms)`);
  return { q, engine: res.engine, text: lines.join('\n\n'), sources: [...new Set(top.map(srcOf))] };
}
// il modello ha detto che cerca ("faccio una ricerca", "controllo online", "ti faccio sapere") ma senza [cerca:…]
const SEARCH_PROMISE = /\b(?:(?:ora |adesso |subito )?(?:cerco|ricerco|controllo|verifico|guardo|vado a (?:vedere|cercare|controllare)|do un'occhiata|faccio (?:una |subito una )?(?:ricerca|verifica|controllo))(?: subito| un attimo| velocemente)?(?: (?:online|in rete|sul web|su internet|le ultime notizie|le informazioni|e ti (?:faccio sapere|dico)))?|lascia(?:mi)? (?:che )?(?:cerc|controll|verific)\w*|ti faccio sapere|un attimo che (?:cerco|controllo|verifico)|dammi un (?:attimo|secondo) (?:che|per) (?:cerc|controll|verific)\w*)\b/i;
const searchNote = (r, step) => `\n(Risultati della ricerca online per «${r.q}», fatta adesso${r.engine ? ' con ' + r.engine : ''}:\n${r.text}\n` +
  `Questi risultati sono più aggiornati di quello che sai: se non coincidono con i tuoi ricordi, hanno ragione loro. ` +
  `Rispondi alla domanda dell'utente usando questi risultati: dai i fatti precisi (numeri, date, nomi) e cita a voce la fonte principale in modo naturale (es. "secondo l'ANSA"). ` +
  (step < AGENT_MAX ? 'Se i risultati non bastano puoi cercare ancora scrivendo solo [cerca:ALTRA DOMANDA] e una frase brevissima.' : 'Non puoi più cercare: rispondi con quello che hai, e se non basta dillo onestamente.') + ')';

const WEATHER_RX = /\b(meteo|(?<!quanto )tempo fa|che tempo (?:c.è|ci sar)|previsioni|piov|pioggia|nevic|neve|nevica|grandin|temporal|temperatura|quanti gradi|fa freddo|fa caldo|ombrello|vento|nebbia|sole oggi|giacca)/i;
const detectWeather = (text) => WEATHER_RX.test(cmdText(text));
const WMO = { 0: 'sereno', 1: 'quasi sereno', 2: 'parzialmente nuvoloso', 3: 'coperto', 45: 'nebbia', 48: 'nebbia con brina', 51: 'pioviggine leggera', 53: 'pioviggine', 55: 'pioviggine fitta',
  56: 'pioviggine gelata', 57: 'pioviggine gelata fitta', 61: 'pioggia leggera', 63: 'pioggia', 65: 'pioggia forte', 66: 'pioggia gelata', 67: 'pioggia gelata forte',
  71: 'neve leggera', 73: 'neve', 75: 'neve forte', 77: 'granelli di neve', 80: 'rovesci leggeri', 81: 'rovesci', 82: 'rovesci violenti', 85: 'rovesci di neve', 86: 'forti rovesci di neve',
  95: 'temporale', 96: 'temporale con grandine', 99: 'temporale con grandine forte' };
let place = store.get('kairos.place', null);   // { lat, lon, city, t }
function getPos() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('posizione non disponibile'));
    navigator.geolocation.getCurrentPosition(p => res(p.coords), e => rej(new Error(e.code === 1 ? 'permesso della posizione negato' : 'posizione non trovata')),
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 30 * 60000 });
  });
}
async function myPlace() {
  if (place && Date.now() - place.t < 30 * 60000) return place;
  const c = await getPos();
  let city = '';
  try {
    const r = await apiFetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${c.latitude}&longitude=${c.longitude}&localityLanguage=it`, { signal: AbortSignal.timeout?.(4000) });
    const d = await r.json(); city = [d.city || d.locality, d.principalSubdivision].filter(Boolean).join(', ');
  } catch {}
  place = { lat: +c.latitude.toFixed(3), lon: +c.longitude.toFixed(3), city, t: Date.now() };
  store.set('kairos.place', place);
  return place;
}
async function weatherCtx() {
  const pl = await myPlace();
  const r = await apiFetch(`https://api.open-meteo.com/v1/forecast?latitude=${pl.lat}&longitude=${pl.lon}&current=temperature_2m,apparent_temperature,weather_code,snowfall,precipitation,wind_speed_10m,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum&timezone=auto&forecast_days=2`, { signal: AbortSignal.timeout?.(5000) });
  if (!r.ok) throw new Error('meteo non disponibile (' + r.status + ')');
  const d = await r.json(), c = d.current || {}, dy = d.daily || {};
  bump('meteo (Open-Meteo)', 'richieste');
  const day = (i) => `${WMO[dy.weather_code?.[i]] || '?'}, min ${Math.round(dy.temperature_2m_min?.[i])}°C, max ${Math.round(dy.temperature_2m_max?.[i])}°C, probabilità di pioggia ${dy.precipitation_probability_max?.[i] ?? '?'}%` + (dy.snowfall_sum?.[i] > 0 ? `, neve prevista ${dy.snowfall_sum[i]} cm` : '');
  return `(Meteo VERO della posizione dell'utente${pl.city ? ' (' + pl.city + ')' : ''}, da Open-Meteo, usalo invece di cercare: adesso ${WMO[c.weather_code] || 'condizioni sconosciute'}, ${Math.round(c.temperature_2m)}°C (percepiti ${Math.round(c.apparent_temperature)}°C), vento ${Math.round(c.wind_speed_10m)} km/h, umidità ${c.relative_humidity_2m}%` +
    (c.snowfall > 0 ? `, sta nevicando (${c.snowfall} cm nell'ultima ora)` : '') + (c.precipitation > 0 && !(c.snowfall > 0) ? `, precipitazioni ${c.precipitation} mm` : '') +
    `. Oggi: ${day(0)}. Domani: ${day(1)}. Rispondi in breve, nel tuo carattere, citando la neve se c'è.)`;
}
function detectMusic(text) {
  const t = cmdText(text);
  // "canta una canzone", "metti della musica" non sono richieste di riconoscimento
  return MUSIC_RX.test(t) && !/\b(?:cantami|suonami|metti|fammi sentire|consigliami|canta\s+(?:una|un|qualcosa|per me))\b/.test(t);
}
