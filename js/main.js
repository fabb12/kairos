/* Kairos — Avvio dell'app e installazione PWA.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- start ---------- */
renderLog();
handsInit();
$('dlgChip')?.addEventListener('click', () => dlgEnd('utente'));
$('btnDialog')?.addEventListener('click', () => { if (dlg.on || dlg.calling || dlg.pairing) dlgEnd('utente'); else { closeDrawers(); dlgCall(); } });
requestAnimationFrame(render);
const proxyReady = loadProxy().then(() => { fillForm(); preconnect(); if (S.engine === 'cartesia' && hasKey('cartesia') && !S.caVoice) loadCaVoices(true); if (S.engine === 'gemini' && (gemKey() || proxyHas('gemini')) && !gm.models?.list?.length) gmLoadModels(true); });
/* saluto iniziale di Kairos (dopo la scelta all'avvio, o subito se non si chiede) */
function startGreet(opts = {}) {
  if (!S.userName) { askName(); return; }   // prima volta: chiede come ti chiami e se lo ricorda
  if (!llmReady() && !/localhost|127\.0\.0\.1/.test(S.base)) {
    setMood('felice');
    showBubble(`Ciao ${S.userName}! Per parlare mi serve la chiave di un modello: aggiungila nelle impostazioni, in alto a destra.`, { typing: true });
    return;
  }
  restMood();
  const P = persona();
  const text = opts.mode === 'voce' ? (chatHistory.length ? `Bentornato, ${S.userName}! Dimmi pure, ti ascolto.` : `${P.greet} Dimmi pure, ti ascolto.`)
    : chatHistory.length ? `Bentornato, ${S.userName}! Ti ricordi di me? Io sì.` : `${P.greet} Scrivimi o tocca il microfono per parlare.`;
  showBubble(text, { typing: true });
  if (opts.speak && S.tts) {   // il tocco sulla scelta permette al browser di far partire l'audio
    const done = speakSegments([{ emo: P.rest || 'felice', i: P.restI || .7, text }], { raw: true });
    if (opts.listen) Promise.resolve(done).catch(() => {}).then(() => { if (!sym.open && !listening && !busy) { mic.want = true; mic.lastSpeech = Date.now(); startListening(); } });
  } else if (opts.listen) { mic.want = true; mic.lastSpeech = Date.now(); startListening(); }
}

/* ---------- scelta all'avvio: parlare con Kairos (a voce, o in chat con il doppio tocco) o il simposio ---------- */
function startPickShow() {
  const v = $('startPick');
  $('startPickT').textContent = S.userName ? `Ciao ${S.userName}, che cosa facciamo?` : 'Che cosa facciamo?';
  $('startAskOff').checked = false;
  v.hidden = false; requestAnimationFrame(() => v.classList.add('show'));
  document.body.classList.add('start-open');
  setMood('curioso', { temp: 3000, i: .6 });
  if (typeof symArchLoad === 'function') symArchLoad().then(l => { $('startArch').hidden = !(l || symArch.list).length; }).catch(() => {});
  dbg('ui', 'avvio: chiedo cosa fare');
}
function startPickHide() {
  const v = $('startPick');
  if ($('startAskOff').checked) { S.startAsk = false; save(); fillForm(); toast('Va bene. Lo riattivi in Impostazioni, Carattere.'); }
  v.classList.remove('show'); document.body.classList.remove('start-open');
  if (isFs()) fsHintShow(4000);
  setTimeout(() => { v.hidden = true; }, 250);
}
function startPick(mode) {
  dbg('ui', 'avvio: scelta', mode);
  startPickHide(); activity();
  if (mode === 'simposio') { symOpen(); return; }
  if (mode === 'archivio') { symOpen(); symArchShow(); return; }
  if (SR) mic.talk = true;   // conversazione a voce: il microfono resta attivo anche fuori dallo schermo intero
  startGreet({ mode: 'voce', speak: true, listen: !!SR && !!S.userName });
}
$('startGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-start]'); if (b) startPick(b.dataset.start); });
$('startArch').addEventListener('click', () => startPick('archivio'));
setTimeout(async () => {
  await Promise.race([proxyReady, new Promise(r => setTimeout(r, 4000))]);
  if (S.startAsk && !sym.open) startPickShow();
  else startGreet();
}, 500);
preconnect();
if (S.startFs) enterFs({ initial: true });
startMotion(false);

/* ---------- installazione: su Android l'app (APK), altrove la PWA ----------
   Su Android si installa l'APK al posto della PWA: microfono e fotocamera hanno i permessi dell'app,
   senza dipendere da quelli del browser (che su alcuni telefoni non funzionano). */
const APK_URL = 'https://github.com/fabb12/kairos/releases/latest/download/kairos.apk';
const ANDROID = /Android/i.test(navigator.userAgent);
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
// in alto l'icona compare solo se c'è un aggiornamento: per installare si passa da Impostazioni, Sistema
function updateInstallUi() {
  const out = $('installOut'), b1 = $('btnInstall'), b2 = $('btnInstall2');
  if (window.KAIROS_APP) {   // siamo già nell'app: l'icona compare solo se c'è una versione più nuova
    const u = apkUpd.latest;
    b1.hidden = !u; $('installBox').hidden = !u;
    if (u) {
      b1.setAttribute('aria-label', `Aggiorna l'app alla versione ${u.name}`); b1.title = 'Aggiorna l\'app';
      b2.textContent = 'Aggiorna l\'app';
      out.textContent = `Hai la versione ${apkUpd.mineName}, c'è la ${u.name}.`;
    }
    return;
  }
  if (ANDROID) {
    b2.hidden = false; $('installBox').hidden = false; b2.textContent = 'Scarica l\'app Android';
    out.textContent = 'Quando è scaricata, apri kairos.apk e conferma.' + (standalone() ? ' Poi puoi togliere questa versione web.' : '');
    return;
  }
  if (standalone()) { $('installBox').hidden = true; return; }
  b2.hidden = false;
  if (installEvt) out.textContent = 'Si apre a schermo intero e funziona anche offline.';
  else if (IOS) out.textContent = 'In Safari tocca Condividi, poi «Aggiungi alla schermata Home».';
  else out.textContent = 'Oppure, dal menu del browser, «Aggiungi a schermata Home».';
}
/* ---------- nell'app Android: c'è una APK più nuova? ----------
   Le release si chiamano android-<APP>.<numero di build>; il numero di build è il versionCode dell'APK installata. */
const RELEASE_API = 'https://api.github.com/repos/fabb12/kairos/releases/latest';
const apkUpd = { latest: null, mine: 0, mineName: '', checked: 0 };
const buildNo = (v) => { const m = String(v || '').match(/(\d+)\s*$/); return m ? +m[1] : 0; };
async function checkApkUpdate(force) {
  const A = window.KairosAndroid;
  if (!window.KAIROS_APP || !A) return;
  if (!force && Date.now() - apkUpd.checked < 30 * 60e3) return;
  apkUpd.checked = Date.now();
  try {
    apkUpd.mineName = A.appVersion?.() || '';
    apkUpd.mine = (A.versionCode ? +A.versionCode() : 0) || buildNo(apkUpd.mineName);
    if (!apkUpd.mine || apkUpd.mine <= 1) { apkUpd.latest = null; updateInstallUi(); return; }   // build locale: niente aggiornamenti
    const r = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!r.ok) return;   // GitHub non risponde (o limite di richieste): resta com'era
    const j = await r.json();
    const name = String(j.tag_name || '').replace(/^android-/, '');
    const asset = (j.assets || []).find(a => /\.apk$/i.test(a.name));
    apkUpd.latest = buildNo(name) > apkUpd.mine ? { name, url: asset?.browser_download_url || APK_URL } : null;
  } catch { return; }
  updateInstallUi();
}
async function doApkUpdate() {
  const A = window.KairosAndroid, u = apkUpd.latest;
  if (!u) { toast('Hai già l\'ultima versione dell\'app.'); return; }
  if (A.installUpdate) {
    if (A.updating?.()) { toast('Sto già scaricando l\'aggiornamento…'); return; }
    A.installUpdate(u.url); toast(`Scarico l'aggiornamento ${u.name}…`);
  } else {   // APK vecchia, senza aggiornamento interno: la scarica il browser
    A.openUrl(u.url); toast('Quando è scaricata, apri kairos.apk.');
  }
}
if (window.KAIROS_APP) {
  let lastPct = -1;
  const prev = window.__kairosNative;
  window.__kairosNative = (t, d) => {
    if (t === 'updprogress') { const p = d?.pct | 0; if (p >= lastPct + 25 || p === 0) { lastPct = p; toast(`Scarico l'aggiornamento… ${p}%`); } return; }
    if (t === 'updready') { lastPct = -1; toast('Aggiornamento scaricato: conferma l\'installazione.'); return; }
    if (t === 'upderror') { lastPct = -1; toast('Aggiornamento non riuscito: ' + (d?.err || 'errore')); return; }
    return prev?.(t, d);
  };
  checkApkUpdate(true);
  setInterval(() => checkApkUpdate(false), 3 * 3600e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkApkUpdate(false); });
}
async function doInstall() {
  if (window.KAIROS_APP) { doApkUpdate(); return; }
  if (ANDROID && !window.KAIROS_APP) { location.href = APK_URL; toast('Quando è scaricata, apri kairos.apk.'); return; }
  if (!installEvt) { updateInstallUi(); openDrawer('settings', 'sistema'); toast($('installOut').textContent); return; }
  installEvt.prompt();
  try { const r = await installEvt.userChoice; if (r.outcome === 'accepted') { setMood('felice', { temp: 2500 }); toast('Installato: mi trovi tra le tue app.'); } } catch {}
  installEvt = null; updateInstallUi();
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; updateInstallUi(); });
addEventListener('appinstalled', () => { installEvt = null; updateInstallUi(); });
$('btnInstall').addEventListener('click', doInstall);
$('btnInstall2').addEventListener('click', doInstall);
updateInstallUi();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
