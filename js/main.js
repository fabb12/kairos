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
setTimeout(async () => {
  await Promise.race([proxyReady, new Promise(r => setTimeout(r, 4000))]);
  if (!S.userName) askName();   // prima volta: chiede come ti chiami e se lo ricorda
  else if (!llmReady() && !/localhost|127\.0\.0\.1/.test(S.base)) {
    setMood('felice');
    showBubble(`Ciao ${S.userName}! Sono ${S.name}. Per darmi un cervello apri le impostazioni (l'ingranaggio in alto) e inserisci la chiave API del tuo LLM.`, { typing: true });
  } else {
    restMood();
    showBubble(chatHistory.length ? `Bentornato, ${S.userName}! Ti ricordi di me? Io sì.` : `${persona().greet} Scrivimi o tocca il microfono per parlare.`, { typing: true });
  }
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
  if (window.KAIROS_APP) { b1.hidden = true; $('installBox').hidden = true; return; }   // siamo già nell'app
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
async function doInstall() {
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
