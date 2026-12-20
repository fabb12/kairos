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
    showBubble(`Ciao ${S.userName}! Sono ${S.name}. Per darmi un cervello apri le impostazioni (l'ingranaggio in alto) e inserisci la chiave API del tuo LLM.`, { typing: true });
    return;
  }
  restMood();
  const P = persona();
  const text = opts.persona ? P.greet
    : opts.mode === 'chat' ? `Ciao ${S.userName}! Scrivimi pure qui sotto, ti rispondo per iscritto.`
    : opts.mode === 'voce' ? (chatHistory.length ? `Bentornato, ${S.userName}! Dimmi pure, ti ascolto.` : `${P.greet} Dimmi pure, ti ascolto.`)
    : chatHistory.length ? `Bentornato, ${S.userName}! Ti ricordi di me? Io sì.` : `${P.greet} Scrivimi o tocca il microfono per parlare.`;
  showBubble(text, { typing: true });
  if (opts.speak && S.tts) {   // il tocco sulla scelta permette al browser di far partire l'audio
    const done = speakSegments([{ emo: P.rest || 'felice', i: P.restI || .7, text }], { raw: true });
    if (opts.listen) Promise.resolve(done).catch(() => {}).then(() => { if (!sym.open && !listening && !busy) { mic.want = true; mic.lastSpeech = Date.now(); startListening(); } });
  } else if (opts.listen) { mic.want = true; mic.lastSpeech = Date.now(); startListening(); }
}

/* ---------- scelta all'avvio: parlare con Kairos, chat scritta, un personaggio o il simposio ---------- */
function startPickShow() {
  const v = $('startPick');
  $('startPickSub').textContent = S.userName ? `Ciao ${S.userName}! Puoi cambiare idea in qualsiasi momento.` : 'Puoi cambiare idea in qualsiasi momento.';
  $('startPersonas').hidden = true; $('startGrid').hidden = false; $('startAskOff').checked = false;
  $('startPList').innerHTML = Object.entries(PERSONAS).map(([k, p]) =>
    `<button type="button" data-persona="${k}" aria-pressed="${k === S.personality}"><b>${esc(p.label)}</b><small>${esc(k === 'custom' ? 'Lo scrivi tu: si aprono le impostazioni del carattere.' : p.desc)}</small></button>`).join('');
  v.hidden = false; requestAnimationFrame(() => v.classList.add('show'));
  document.body.classList.add('start-open');
  setMood('curioso', { temp: 3000, i: .6 });
  if (typeof symArchLoad === 'function') symArchLoad().then(l => { $('startArch').hidden = !(l || symArch.list).length; }).catch(() => {});
  dbg('ui', 'avvio: chiedo cosa fare');
}
function startPickHide() {
  const v = $('startPick');
  if ($('startAskOff').checked) { S.startAsk = false; save(); fillForm(); toast('Va bene: all\'avvio non te lo chiedo più (lo riattivi in Impostazioni → Comportamento).'); }
  v.classList.remove('show'); document.body.classList.remove('start-open');
  setTimeout(() => { v.hidden = true; }, 250);
}
function startPick(mode) {
  dbg('ui', 'avvio: scelta', mode);
  if (mode === 'personaggio') { $('startGrid').hidden = true; $('startPersonas').hidden = false; return; }
  startPickHide(); activity();
  if (mode === 'simposio') { symOpen(); return; }
  if (mode === 'archivio') { symOpen(); symArchShow(); return; }
  if (mode === 'chat') {
    if (isFs()) exitFs();
    startGreet({ mode: 'chat' });
    setTimeout(() => input.focus(), 60);
    return;
  }
  startGreet({ mode: 'voce', speak: true, listen: !!SR && !!S.userName });
}
$('startGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-start]'); if (b) startPick(b.dataset.start); });
$('startArch').addEventListener('click', () => startPick('archivio'));
$('startBack').addEventListener('click', () => { $('startPersonas').hidden = true; $('startGrid').hidden = false; });
$('startPList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-persona]'); if (!b) return;
  S.personality = b.dataset.persona; save(); renderPersonas();
  if (S.personality === 'custom') {   // il carattere su misura si scrive nelle impostazioni
    startPickHide(); if (isFs()) exitFs(); openDrawer('settings', 'persona');
    setTimeout(() => $('sPersona')?.focus(), 300);
    toast('Scrivi il carattere che vuoi nel campo «Carattere e istruzioni».');
    return;
  }
  const P = persona(); if (P.yawn) yawnAt = performance.now() + 800;
  toast('Carattere: ' + P.label);
  startPickHide(); activity();
  startGreet({ persona: true, speak: true, listen: !!SR && !!S.userName });
});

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
function updateInstallUi() {
  const out = $('installOut'), b1 = $('btnInstall'), b2 = $('btnInstall2');
  if (window.KAIROS_APP) {   // siamo già nell'app: l'icona compare solo se c'è una versione più nuova
    const u = apkUpd.latest;
    b1.hidden = !u; $('installBox').hidden = !u;
    if (u) {
      b1.setAttribute('aria-label', `Aggiorna l'app (versione ${u.name})`); b1.title = `Aggiornamento disponibile: ${u.name}`;
      b2.textContent = `Aggiorna l'app Android alla versione ${u.name}`;
      out.textContent = `Hai la versione ${apkUpd.mineName}. Tocca per scaricare l'aggiornamento: Android ti chiederà di confermare l'installazione.`;
    }
    return;
  }
  if (ANDROID) {
    b1.hidden = false; b2.hidden = false; $('installBox').hidden = false;
    b1.setAttribute('aria-label', 'Scarica l\'app Android'); b2.textContent = 'Scarica l\'app Android (APK)';
    out.innerHTML = `Scarica <a href="${APK_URL}">kairos.apk</a> e aprilo: Android ti chiederà di consentire l'installazione da questa fonte. ` +
      'Nell\'app microfono e fotocamera hanno i loro permessi, senza passare dal browser.' + (standalone() ? ' Poi puoi disinstallare questa versione web.' : '');
    return;
  }
  b1.hidden = !installEvt || standalone();
  if (standalone()) { $('installBox').hidden = true; return; }
  b2.hidden = false;
  if (installEvt) out.textContent = 'Installala: si apre a schermo intero, senza barra del browser, e funziona anche offline.';
  else if (IOS) out.textContent = 'Su iPhone/iPad: in Safari tocca Condividi (il quadrato con la freccia) e poi “Aggiungi alla schermata Home”.';
  else out.textContent = 'Se il pulsante non funziona, apri il menu del browser (⋮) e scegli “Installa app” o “Aggiungi a schermata Home”.';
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
    A.openUrl(u.url); toast('Download avviato: apri kairos.apk per aggiornare l\'app.');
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
  if (ANDROID && !window.KAIROS_APP) { location.href = APK_URL; toast('Download dell\'app avviato: apri kairos.apk per installarla.'); return; }
  if (!installEvt) { updateInstallUi(); openDrawer('settings', 'sistema'); toast($('installOut').textContent); return; }
  installEvt.prompt();
  try { const r = await installEvt.userChoice; if (r.outcome === 'accepted') { setMood('felice', { temp: 2500 }); toast('Installato! Mi trovi tra le tue app.'); } } catch {}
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
