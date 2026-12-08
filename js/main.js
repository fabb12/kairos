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

/* ---------- installazione PWA ---------- */
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
function updateInstallUi() {
  const out = $('installOut'), b1 = $('btnInstall'), b2 = $('btnInstall2');
  b1.hidden = !installEvt || standalone();
  if (standalone()) { $('installBox').hidden = true; return; }
  b2.hidden = false;
  if (installEvt) out.textContent = 'Installala: si apre a schermo intero, senza barra del browser, e funziona anche offline.';
  else if (IOS) out.textContent = 'Su iPhone/iPad: in Safari tocca Condividi (il quadrato con la freccia) e poi “Aggiungi alla schermata Home”.';
  else out.textContent = 'Se il pulsante non funziona, apri il menu del browser (⋮) e scegli “Installa app” o “Aggiungi a schermata Home”.';
}
async function doInstall() {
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
