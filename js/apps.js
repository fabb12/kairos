/* Kairos — Apertura delle app e musica.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- apre le app e mette la musica ----------
   "apri Spotify", "apri WhatsApp", "metti Albachiara di Vasco", "fammi sentire del jazz su YouTube":
   la pagina non può avviare programmi a piacere, ma può aprire le app tramite i loro collegamenti
   (intent su Android, schemi come spotify: o whatsapp:// su iPhone e computer, sito web come ripiego).
   L'app si apre appena Kairos ha finito di parlare. Se il browser blocca l'apertura automatica (succede
   quando non c'è stato un tocco da poco, per esempio a mani libere), compare un pulsante da toccare.
   Il modello può chiederlo con [apri:NOME] (o [apri:NOME|pacchetto.android]) e [musica:COSA] (o [musica:COSA|servizio]). */
const PLAT = /Android/i.test(navigator.userAgent) ? 'and' : IOS ? 'ios' : /Mac/i.test(navigator.platform) ? 'mac' : /Win/i.test(navigator.platform) ? 'win' : 'lin';
const enc = encodeURIComponent;
const andPkg = (pkg) => `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${pkg};end`;
const andCat = (cat) => `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.${cat};end`;
const andAct = (action) => `intent:#Intent;action=${action};end`;
const andUrl = (url, pkg) => { const u = new URL(url); return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.slice(0, -1)};package=${pkg};end`; };
// n: nome; al: come lo si può chiamare; and: pacchetto o intent Android; ios/mac/win/lin/desk: schemi; web: sito; s: ricerca (musica)
const APPS = [
  { n: 'Spotify', al: ['spotify'], and: 'com.spotify.music', ios: 'spotify:', desk: 'spotify:', web: 'https://open.spotify.com/', music: 'spotify',
    s: { app: q => 'spotify:search:' + enc(q), and: q => `intent:search:${enc(q)}#Intent;scheme=spotify;package=com.spotify.music;end`, web: q => 'https://open.spotify.com/search/' + enc(q) } },
  { n: 'YouTube Music', al: ['youtube music', 'yt music'], and: 'com.google.android.apps.youtube.music', web: 'https://music.youtube.com/', music: 'ytmusic',
    s: { and: q => andUrl('https://music.youtube.com/search?q=' + enc(q), 'com.google.android.apps.youtube.music'), web: q => 'https://music.youtube.com/search?q=' + enc(q) } },
  { n: 'YouTube', al: ['youtube', 'you tube'], and: 'com.google.android.youtube', ios: 'youtube://', web: 'https://www.youtube.com/', music: 'youtube',
    s: { and: q => andUrl('https://www.youtube.com/results?search_query=' + enc(q), 'com.google.android.youtube'), ios: q => 'youtube://results?search_query=' + enc(q), web: q => 'https://www.youtube.com/results?search_query=' + enc(q) } },
  { n: 'Apple Music', al: ['apple music', 'musica di apple'], and: 'com.apple.android.music', ios: 'music://', mac: 'music://', web: 'https://music.apple.com/', music: 'apple',
    s: { ios: q => 'music://music.apple.com/it/search?term=' + enc(q), mac: q => 'music://music.apple.com/it/search?term=' + enc(q), and: q => andUrl('https://music.apple.com/it/search?term=' + enc(q), 'com.apple.android.music'), web: q => 'https://music.apple.com/it/search?term=' + enc(q) } },
  { n: 'Amazon Music', al: ['amazon music'], and: 'com.amazon.mp3', web: 'https://music.amazon.it/', music: 'amazon',
    s: { web: q => 'https://music.amazon.it/search/' + enc(q) } },
  { n: 'WhatsApp', al: ['whatsapp', 'whats app', 'wapp'], and: 'com.whatsapp', ios: 'whatsapp://', desk: 'whatsapp://', web: 'https://web.whatsapp.com/' },
  { n: 'Telegram', al: ['telegram'], and: 'org.telegram.messenger', ios: 'tg://', desk: 'tg://', web: 'https://web.telegram.org/' },
  { n: 'Instagram', al: ['instagram', 'insta'], and: 'com.instagram.android', ios: 'instagram://', web: 'https://www.instagram.com/' },
  { n: 'Facebook', al: ['facebook'], and: 'com.facebook.katana', ios: 'fb://', web: 'https://www.facebook.com/' },
  { n: 'Messenger', al: ['messenger'], and: 'com.facebook.orca', ios: 'fb-messenger://', web: 'https://www.messenger.com/' },
  { n: 'TikTok', al: ['tiktok', 'tik tok'], and: 'com.zhiliaoapp.musically', ios: 'tiktok://', web: 'https://www.tiktok.com/' },
  { n: 'X', al: ['twitter', 'x'], and: 'com.twitter.android', ios: 'twitter://', web: 'https://x.com/' },
  { n: 'Gmail', al: ['gmail'], and: 'com.google.android.gm', ios: 'googlegmail://', web: 'https://mail.google.com/' },
  { n: 'Google Maps', al: ['google maps', 'maps', 'mappe', 'navigatore'], and: andCat('APP_MAPS'), ios: 'maps://', mac: 'maps://', win: 'bingmaps:', web: 'https://maps.google.com/' },
  { n: 'Waze', al: ['waze'], and: 'com.waze', ios: 'waze://', web: 'https://www.waze.com/live-map/' },
  { n: 'Netflix', al: ['netflix'], and: 'com.netflix.mediaclient', ios: 'nflx://', web: 'https://www.netflix.com/' },
  { n: 'Prime Video', al: ['prime video', 'amazon prime'], and: 'com.amazon.avod.thirdpartyclient', ios: 'aiv://', web: 'https://www.primevideo.com/' },
  { n: 'Disney+', al: ['disney plus', 'disney+', 'disney'], and: 'com.disney.disneyplus', ios: 'disneyplus://', web: 'https://www.disneyplus.com/' },
  { n: 'RaiPlay', al: ['raiplay', 'rai play'], and: 'it.rainet.raiplay', web: 'https://www.raiplay.it/' },
  { n: 'Twitch', al: ['twitch'], and: 'tv.twitch.android.app', ios: 'twitch://', web: 'https://www.twitch.tv/' },
  { n: 'Discord', al: ['discord'], and: 'com.discord', ios: 'discord://', desk: 'discord://', web: 'https://discord.com/app' },
  { n: 'Slack', al: ['slack'], and: 'com.Slack', ios: 'slack://', desk: 'slack://', web: 'https://app.slack.com/' },
  { n: 'Zoom', al: ['zoom'], and: 'us.zoom.videomeetings', ios: 'zoomus://', desk: 'zoommtg://', web: 'https://zoom.us/' },
  { n: 'Teams', al: ['teams', 'microsoft teams'], and: 'com.microsoft.teams', ios: 'msteams://', desk: 'msteams:', web: 'https://teams.microsoft.com/' },
  { n: 'Outlook', al: ['outlook'], and: 'com.microsoft.office.outlook', ios: 'ms-outlook://', web: 'https://outlook.live.com/' },
  { n: 'Word', al: ['word', 'microsoft word'], and: 'com.microsoft.office.word', ios: 'ms-word:', desk: 'ms-word:', web: 'https://www.office.com/launch/word' },
  { n: 'Excel', al: ['excel', 'microsoft excel'], and: 'com.microsoft.office.excel', ios: 'ms-excel:', desk: 'ms-excel:', web: 'https://www.office.com/launch/excel' },
  { n: 'PowerPoint', al: ['powerpoint', 'power point'], and: 'com.microsoft.office.powerpoint', ios: 'ms-powerpoint:', desk: 'ms-powerpoint:', web: 'https://www.office.com/launch/powerpoint' },
  { n: 'Visual Studio Code', al: ['visual studio code', 'vs code', 'vscode'], desk: 'vscode://', web: 'https://vscode.dev/' },
  { n: 'Steam', al: ['steam'], and: 'com.valvesoftware.android.steam.community', desk: 'steam://open/main', web: 'https://store.steampowered.com/' },
  { n: 'Shazam', al: ['shazam'], and: 'com.shazam.android', ios: 'shazam://', web: 'https://www.shazam.com/' },
  { n: 'Chrome', al: ['chrome', 'google chrome'], and: 'com.android.chrome', ios: 'googlechrome://', web: 'https://www.google.com/' },
  { n: 'Google', al: ['google'], and: 'com.google.android.googlequicksearchbox', web: 'https://www.google.com/' },
  { n: 'Amazon', al: ['amazon'], and: 'com.amazon.mShop.android.shopping', ios: 'com.amazon.mobile.shopping://', web: 'https://www.amazon.it/' },
  { n: 'Uber', al: ['uber'], and: 'com.ubercab', ios: 'uber://', web: 'https://m.uber.com/' },
  { n: 'Duolingo', al: ['duolingo'], and: 'com.duolingo', ios: 'duolingo://', web: 'https://www.duolingo.com/' },
  { n: 'Calcolatrice', al: ['calcolatrice', 'calcolatore', 'calculator'], and: andCat('APP_CALCULATOR'), win: 'calculator:' },
  { n: 'Fotocamera', al: ['fotocamera del telefono', 'app della fotocamera', 'app fotocamera'], and: andAct('android.media.action.STILL_IMAGE_CAMERA'), win: 'microsoft.windows.camera:' },
  { n: 'Galleria', al: ['galleria', 'foto del telefono', 'le mie foto', 'rullino', 'google foto', 'app foto'], and: andCat('APP_GALLERY'), ios: 'photos-redirect://', win: 'ms-photos:', web: 'https://photos.google.com/' },
  { n: 'Impostazioni', al: ['impostazioni del telefono', 'impostazioni di sistema', 'impostazioni del computer', 'settings'], and: andAct('android.settings.SETTINGS'), ios: 'App-Prefs:', win: 'ms-settings:', mac: 'x-apple.systempreferences:' },
  { n: 'Calendario', al: ['calendario', 'agenda'], and: andCat('APP_CALENDAR'), ios: 'calshow://', win: 'outlookcal:', web: 'https://calendar.google.com/' },
  { n: 'Contatti', al: ['contatti', 'rubrica'], and: andCat('APP_CONTACTS'), ios: 'contacts://' },
  { n: 'Messaggi', al: ['messaggi', 'sms'], and: andCat('APP_MESSAGING'), ios: 'sms:' },
  { n: 'Email', al: ['email', 'e-mail', 'mail', 'posta'], and: andCat('APP_EMAIL'), ios: 'message://', desk: 'mailto:' },
  { n: 'Telefono', al: ['telefono', 'dialer', 'tastierino'], and: 'tel:', ios: 'tel:' },
  { n: 'Orologio', al: ['orologio', 'sveglie', 'timer', 'cronometro'], and: andAct('android.intent.action.SHOW_ALARMS'), ios: 'clock-alarm://', win: 'ms-clock:' },
  // pannelli di sistema: le app web non possono cambiare Wi-Fi, Bluetooth… da sole, ma possono aprire l'interruttore giusto
  { n: 'Wi-Fi', sw: 1, al: ['wifi', 'wi fi', 'wireless', 'rete wifi'], and: andAct('android.settings.panel.action.WIFI'), ios: 'App-Prefs:WIFI', win: 'ms-settings:network-wifi' },
  { n: 'Bluetooth', sw: 1, al: ['bluetooth', 'blue tooth'], and: andAct('android.settings.BLUETOOTH_SETTINGS'), ios: 'App-Prefs:Bluetooth', win: 'ms-settings:bluetooth' },
  { n: 'Dati mobili', sw: 1, al: ['dati mobili', 'dati', 'connessione dati', 'rete dati', 'connessione'], and: andAct('android.settings.panel.action.INTERNET_CONNECTIVITY'), ios: 'App-Prefs:MOBILE_DATA_SETTINGS_ID', win: 'ms-settings:network-cellular' },
  { n: 'Volume', sw: 1, al: ['volume', 'suoneria', 'audio del telefono', 'vibrazione', 'silenzioso', 'modalita silenziosa'], and: andAct('android.settings.panel.action.VOLUME'), ios: 'App-Prefs:Sounds', win: 'ms-settings:sound' },
  { n: 'Luminosità', sw: 1, al: ['luminosita', 'schermo', 'display', 'tema scuro', 'modalita scura'], and: andAct('android.settings.DISPLAY_SETTINGS'), ios: 'App-Prefs:DISPLAY', win: 'ms-settings:display' },
  { n: 'Modalità aereo', sw: 1, al: ['modalita aereo', 'aereo', 'uso in aereo', 'offline'], and: andAct('android.settings.AIRPLANE_MODE_SETTINGS'), ios: 'App-Prefs:AIRPLANE_MODE', win: 'ms-settings:network-airplanemode' },
  { n: 'Posizione', sw: 1, al: ['gps', 'posizione', 'localizzazione', 'geolocalizzazione'], and: andAct('android.settings.LOCATION_SOURCE_SETTINGS'), ios: 'App-Prefs:Privacy&path=LOCATION', win: 'ms-settings:privacy-location' },
  { n: 'Batteria', sw: 1, al: ['batteria', 'risparmio energetico', 'risparmio batteria'], and: andAct('android.intent.action.POWER_USAGE_SUMMARY'), ios: 'App-Prefs:BATTERY_USAGE', win: 'ms-settings:batterysaver' },
  { n: 'Non disturbare', sw: 1, al: ['non disturbare', 'modalita non disturbare', 'full immersion', 'concentrazione'], and: andAct('android.settings.ZEN_MODE_SETTINGS'), ios: 'App-Prefs:DO_NOT_DISTURB', win: 'ms-settings:quiethours' },
  { n: 'Hotspot', sw: 1, al: ['hotspot', 'hot spot', 'tethering', 'router portatile'], and: andAct('android.settings.TETHER_SETTINGS'), ios: 'App-Prefs:INTERNET_TETHERING', win: 'ms-settings:network-mobilehotspot' },
  { n: 'NFC', sw: 1, al: ['nfc', 'pagamenti contactless'], and: andAct('android.settings.panel.action.NFC') },
  { n: 'Play Store', al: ['play store', 'google play'], and: 'market://details?id=com.android.vending', web: 'https://play.google.com/store' },
  { n: 'App Store', al: ['app store'], ios: 'itms-apps://', mac: 'macappstore://', web: 'https://apps.apple.com/' },
  { n: 'Microsoft Store', al: ['microsoft store'], win: 'ms-windows-store:' },
  { n: 'Esplora file', al: ['file', 'gestore file', 'esplora file', 'esplora risorse', 'i miei file'], and: andAct('android.intent.action.VIEW_DOWNLOADS'), ios: 'shareddocuments://' }
];
const MUSIC_SVCS = { spotify: 'Spotify', youtube: 'YouTube', ytmusic: 'YouTube Music', apple: 'Apple Music', amazon: 'Amazon Music' };
const normName = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim();
const APP_IDX = APPS.flatMap(a => [a.n, ...a.al].map(k => [normName(k), a])).sort((x, y) => y[0].length - x[0].length);
// l'app nominata nel testo (la più lunga che compare: "youtube music" prima di "youtube")
function findApp(text, whole = false) {
  const t = ' ' + normName(text) + ' ';
  for (const [k, a] of APP_IDX) if (whole ? t.trim() === k : t.includes(' ' + k + ' ')) return a;
  return null;
}
const MUSIC_WORD = String.raw`(?:musica|musichetta|canzon\w*|brani|brano|pezz[oi]|album|playlist|disco|singol[oi]|hit|successi|compilation|colonna sonora|radio)`;
const PLAY_VERB = String.raw`(?:metti|mettimi|mettici|rimetti|mettere|mettermi|fammi sentire|facci sentire|fammi ascoltare|fai partire|far partire|riproduci|riprodurre|suona|suonami|suonare|play|voglio (?:sentire|ascoltare)|vorrei (?:sentire|ascoltare)|ascoltiamo|sentiamo|accendi)`;
const OPEN_VERB = String.raw`(?:apri|aprimi|riapri|aprire|aprirmi|avvia|avviami|avviare|lancia|lanciare|esegui|fai partire|vai su|entra (?:in|su)|portami su)`;
// "metti Albachiara di Vasco", "fammi sentire del jazz su YouTube", "apri Spotify e metti i Queen"
function detectPlay(text) {
  const t = cmdText(text);
  const m = new RegExp(String.raw`(?:^|\b)` + PLAY_VERB + String.raw`\s+(.+)`, 'i').exec(t);
  if (!m) return null;
  let rest = m[1].replace(/[?!.…]+$/, '').trim();
  const svcApp = findApp(t) && findApp(t).music ? findApp(t) : null;
  if (!new RegExp(String.raw`\b` + MUSIC_WORD + String.raw`\b|^qualcosa\b`).test(rest) && !svcApp) return null;
  // via il servizio ("su Spotify") e le parole di contorno, resta cosa cercare
  if (svcApp) for (const k of [svcApp.n, ...svcApp.al]) rest = rest.replace(new RegExp(String.raw`\s*\b(?:su|con|da|in)?\s*` + escRe(k.toLowerCase()) + String.raw`\b`, 'g'), ' ');
  rest = rest.replace(/\b(?:per favore|grazie|adesso|ora|subito|a tutto volume|ad alto volume)\b/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:un po' di |un po di |dell[ae']\s*|del |dei |degli |qualche |la |il |lo |le |i |gli |l'|una |un |uno |un')/, '')
    .replace(new RegExp('^' + MUSIC_WORD + String.raw`\s+(?:di |del |della |dello |dei |degli |delle |dell'|d')`), '')
    .replace(new RegExp('^' + MUSIC_WORD + '$'), '')
    .replace(/^qualcosa (?:di )?/, '').trim();
  return { music: rest.slice(0, 80), svc: svcApp?.music || '' };
}
// "accendi il Wi-Fi", "alza il volume", "attiva il Bluetooth": si apre il pannello con l'interruttore
const SWITCH_RX = /(?:^|\b)(?:accendi|accendimi|spegni|spegnimi|attiva|attivami|disattiva|abilita|disabilita|alza|abbassa|metti|togli|regola|cambia)\s+(?:il |lo |la |l'|i |le )?(.+)/i;
// "apri WhatsApp", "avvia l'app Duolingo", "apri il programma Word"
function detectOpen(text) {
  const t = cmdText(text);
  const sw = SWITCH_RX.exec(t), swApp = sw && findApp(sw[1].replace(/[?!.…]+$/, ''));
  if (swApp?.sw) return { app: swApp.n };
  const m = new RegExp(String.raw`(?:^|\b)` + OPEN_VERB + String.raw`\s+(?:l'|la |il |lo |un'|una |un )?(app(?:licazione)?|programma)?\s*(?:di |del |della |chiamat[oa] )?(.+)`, 'i').exec(t);
  if (!m) return null;
  const name = m[2].replace(/[?!.…]+$/, '').replace(/\b(?:per favore|grazie|adesso|ora|subito|sul telefono|sul computer|sul pc)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // "apri le impostazioni del Wi-Fi": il pannello giusto, non le impostazioni generali
  const nn = ' ' + normName(name) + ' ', panel = APP_IDX.find(([k, x]) => x.sw && nn.includes(' ' + k + ' '));
  const app = panel ? panel[1] : findApp(name);
  if (app) return { app: app.n };
  // nome sconosciuto: lo prendiamo solo se ha detto "app" o "programma" (altrimenti "apri gli occhi" aprirebbe un'app)
  return m[1] && name && name.split(' ').length <= 4 ? { app: name } : null;
}
// dai tag del modello: [apri:WhatsApp] [apri:Duolingo|com.duolingo] [musica:jazz rilassante|youtube]
const OPEN_TAG = /^\[\s*(?:apri|open|app|avvia|lancia)\s*[:=]\s*([^\]|]+?)\s*(?:\|\s*([^\]]+?)\s*)?\]$/i;
const PLAY_TAG = /^\[\s*(?:musica|music|metti|play|riproduci|canzone)\s*[:=]\s*([^\]|]*?)\s*(?:\|\s*([^\]]+?)\s*)?\]$/i;
const svcOfName = (x) => { const a = findApp(x || ''); return a?.music || ''; };
// come aprire la richiesta su questa piattaforma: primary = app, web = sito di ripiego
function openLinks(req) {
  if ('music' in req) {
    const a = APPS.find(x => x.music === (req.svc || S.musicApp)) || APPS[0], q = req.music;
    if (!q) return linksOf(a, req);
    const sv = a.s, desk = PLAT === 'mac' || PLAT === 'win' || PLAT === 'lin';
    const primary = (sv[PLAT] || (PLAT !== 'and' && sv.app) || null)?.(q) || null;
    return { label: a.n, what: q, primary: desk && !sv[PLAT] && !sv.app ? null : primary, web: sv.web?.(q) || a.web };
  }
  const a = findApp(req.app, true) || findApp(req.app);
  if (a) return linksOf(a, req);
  // app che non conosciamo: su Android basta il pacchetto (se il modello lo ha indicato)
  const pkg = /^[a-z][\w]*(\.[\w]+)+$/i.test(req.pkg || '') ? req.pkg : '';
  return { label: req.app, primary: PLAT === 'and' && pkg ? andPkg(pkg) : null, web: null, unknown: true };
}
function linksOf(a) {
  const desk = PLAT === 'mac' || PLAT === 'win' || PLAT === 'lin';
  let p = a[PLAT] || (desk ? a.desk : null) || null;
  if (p && PLAT === 'and' && !/:/.test(p)) p = andPkg(p);
  return { label: a.n, primary: p, web: a.web || null };
}
// apre davvero: se dopo un attimo la pagina è ancora in primo piano, il browser l'ha bloccato → pulsante
function launchApp(req) {
  const L = openLinks(req);
  dbg('apri', L.what ? `musica su ${L.label}` : 'app ' + L.label, { piattaforma: PLAT, app: L.primary, web: L.web, cosa: L.what });
  if (!L.primary && !L.web) {
    toast(L.unknown ? `Non so come aprire “${L.label}” da qui: dimmi il nome esatto dell'app.` : `${L.label} non si può aprire da questo dispositivo.`);
    return;
  }
  launchLinks(L);
}
// L: { label, primary (app), web (sito), title, extra: [{label, fn, primary}] }
function launchLinks(L) {
  let left = false;
  const mark = () => { left = true; };
  addEventListener('blur', mark); addEventListener('pagehide', mark); document.addEventListener('visibilitychange', mark);
  if (L.primary) { try { location.href = L.primary; } catch {} }
  else if (L.web) { try { const w = window.open(L.web, '_blank'); if (w) { w.opener = null; left = true; } } catch {} }
  setTimeout(() => {
    removeEventListener('blur', mark); removeEventListener('pagehide', mark); document.removeEventListener('visibilitychange', mark);
    if (!left && !document.hidden) { dbg('apri', 'apertura automatica bloccata: mostro il pulsante', L.label); launchCard(L); }
  }, 1500);
}
// pulsante "Apri Spotify": un tocco vero sblocca l'apertura (e altri pulsanti: "Ferma", "Rimanda", "Fallo suonare a Kairos")
function launchCard(L) {
  let c = $('launchCard');
  if (!c) {
    c = document.createElement('div'); c.id = 'launchCard'; c.className = 'launch-card';
    document.body.appendChild(c);
  }
  c.innerHTML = '';
  const go = (url, web) => () => {
    hide();
    if (web) { const w = window.open(url, '_blank'); if (w) w.opener = null; } else location.href = url;
  };
  const btn = (txt, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (cls) b.className = cls; b.addEventListener('click', fn); c.appendChild(b); return b; };
  const p = document.createElement('p'); p.textContent = L.title || L.what || `Apro ${L.label}?`; c.appendChild(p);
  const extra = L.extra || [];
  if (L.primary) btn(`Apri ${L.label}`, go(L.primary), extra.some(x => x.primary) ? 'ghost' : 'primary');
  if (L.web) btn(L.primary ? 'Versione web' : `Apri ${L.label}`, go(L.web, true), L.primary || extra.some(x => x.primary) ? 'ghost' : 'primary');
  for (const x of extra) btn(x.label, () => { hide(); x.fn(); }, x.primary ? 'primary' : 'ghost');
  const x = btn('', () => { hide(); L.onClose?.(); }, 'close'); x.innerHTML = ic('close'); x.setAttribute('aria-label', 'Chiudi');
  function hide() { c.classList.remove('show'); clearTimeout(launchCard.t); }
  requestAnimationFrame(() => c.classList.add('show'));
  clearTimeout(launchCard.t); if (!L.keep) launchCard.t = setTimeout(hide, 25000);
}
