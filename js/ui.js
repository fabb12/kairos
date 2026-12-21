/* Kairos — Cronologia, cassetti, impostazioni, menu dei modelli, schermo intero.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- history drawer ---------- */
function renderLog() {
  const log = $('log');
  if (!chatHistory.length) { log.innerHTML = '<p class="empty">Ancora nessun messaggio. Saluta!</p>'; return; }
  log.innerHTML = chatHistory.map(m => {
    if (m.role === 'user') return `<div class="msg user">${esc(m.content)}</div>`;
    const segs = parseSegments(m.content); const emo = segs[0]?.emo || 'neutro';
    return `<div class="msg bot"><span class="tag">${esc(S.name)} · ${esc(E[emo]?.label || emo)}</span>${esc(segs.map(s => s.text).join(' '))}</div>`;
  }).join('');
  log.scrollTop = 1e6;
}
$('btnClear').addEventListener('click', () => {
  chatHistory = []; store.set('kairos.history', []); renderLog(); setMood('sorpreso', { temp: 1500 }); toast('Memoria cancellata.');
});

/* ---------- drawers ---------- */
const scrim = $('scrim');
function showTab(name) {
  const tabs = document.querySelectorAll('#settings [data-tab]');
  if (![...tabs].some(t => t.dataset.tab === name)) name = tabs[0]?.dataset.tab;
  tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  document.querySelectorAll('#settings [data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
  const body = document.querySelector('#settings .settings-body'); if (body) body.scrollTop = 0;
  store.set('kairos-settings-tab', name);
}
document.querySelector('#settings .tabs')?.addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) showTab(t.dataset.tab); });
showTab(store.get('kairos-settings-tab', 'ai'));
function openDrawer(id, tab) { if (id === 'settings' && tab) showTab(tab); closeDrawers(); $(id).classList.add('open'); $(id).setAttribute('aria-hidden', 'false'); scrim.classList.add('show'); if (id === 'history') renderLog(); if (id === 'settings') renderUsage(true); }
function closeDrawers() { document.querySelectorAll('.drawer').forEach(d => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); }); scrim.classList.remove('show'); }
$('btnHistory').addEventListener('click', () => openDrawer('history'));
$('btnSettings').addEventListener('click', () => openDrawer('settings'));
scrim.addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeDrawers));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawers(); if (document.body.classList.contains('fs')) exitFs(); } });

/* ---------- settings form ---------- */
let modelCache = null, modelTimer = 0, modelReq = 0, proxyTimer = 0;
// i modelli suggeriti per ogni fornitore (Impostazioni → Cervello → Modello per fornitore)
const PROV_MODELS = {
  anthropic: [['claude-opus-5-5', 'Opus 5.5: il più capace'], ['claude-sonnet-5-5', 'Sonnet 5.5: equilibrato, consigliato'], ['claude-haiku-5-5', 'Haiku 5.5: veloce ed economico'], ['claude-fable-5-2', 'Fable 5.2']],
  openai: [['gpt-6.3-astra', 'GPT-6.3 Astra: il più capace (come Opus)'], ['gpt-6.2-sol', 'GPT-6.2 Sol: equilibrato, come Sonnet (consigliato)'], ['gpt-6.1-terra', 'GPT-6.1 Terra: più leggero'], ['gpt-6-luna', 'GPT-6 Luna: veloce ed economico'], ['gpt-4o-mini', 'GPT-4o mini: il vecchio predefinito']]
};

const f = { kind: $('sKind'), base: $('sBase'), key: $('sKey'), model: $('sModel'), temp: $('sTemp'),
  name: $('sName'), userName: $('sUserName'), persona: $('sPersona'), memory: $('sMemory'), startFs: $('sStartFs'), startAsk: $('sStartAsk'), motion: $('sMotion'), tts: $('sTts'), hands: $('sHands'), gestures: $('sGestures'), lang: $('sLang'),
  voice: $('sVoice'), rate: $('sRate'), pitch: $('sPitch'), lipDelay: $('sLipDelay'), replyLen: $('sReplyLen'), histLen: $('sHistLen'),
  bargeIn: $('sBargeIn'), bargeSens: $('sBargeSens'), micQuiet: $('sMicQuiet'), nudge: $('sNudge'), nudgeMin: $('sNudgeMin'), debug: $('sDebug'), camMode: $('sCamMode'), tlEvery: $('sTlEvery'), tlCam: $('sTlCam'), tlMax: $('sTlMax'), auddKey: $('sAuddKey'), musicSecs: $('sMusicSecs'), musicApp: $('sMusicApp'), clockMode: $('sClockMode'), gClientId: $('sGClientId'), spClientId: $('sSpClientId'), ttKey: $('sTtKey'), homeAddr: $('sHomeAddr'), workAddr: $('sWorkAddr'), proxyUrl: $('sProxyUrl'), proxyPass: $('sProxyPass'), ghRepo: $('sGhRepo'), ghToken: $('sGhToken'), link: $('sLink'), linkRoom: $('sLinkRoom'),
  engine: $('sEngine'), elKey: $('sElKey'), elVoice: $('sElVoice'), elModel: $('sElModel'), elExpr: $('sElExpr'), elCache: $('sElCache'), elCap: $('sElCap'),
  webSearch: $('sWebSearch'), caKey: $('sCaKey'), caVoice: $('sCaVoice'), caModel: $('sCaModel'), caExpr: $('sCaExpr'), caCache: $('sCaCache'), caCap: $('sCaCap'),
  gmKey: $('sGmKey'), gmVoice: $('sGmVoice'), gmModel: $('sGmModel'), gmCache: $('sGmCache'), gmCap: $('sGmCap') };
fillGmPick(); fillGmModels();   // i menu vanno riempiti prima che fillForm scriva il valore scelto
// un campo che manca (pagina e codice di versioni diverse, durante un aggiornamento) non deve bloccare l'app
for (const k in f) if (!f[k]) { warn('impostazioni', 'campo mancante', k); delete f[k]; }
$('sPreset').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('');
function fillForm() {
  for (const k in f) { const n = f[k]; if (n.type === 'checkbox') n.checked = !!S[k]; else n.value = S[k] ?? ''; }
  $('vTemp').textContent = (+S.temp).toFixed(2); $('vRate').textContent = (+S.rate).toFixed(2); $('vPitch').textContent = (+S.pitch).toFixed(2); if ($('vLipDelay')) $('vLipDelay').textContent = (+S.lipDelay > 0 ? '+' : '') + Math.round(+S.lipDelay || 0) + ' ms';
  $('botName').textContent = S.name || 'Kairos'; document.title = S.name || 'Kairos';
  $('vHist').textContent = S.histLen;
  $('sPreset').value = S.preset;
  const P = PRESETS[S.preset];
  $('keyHint').innerHTML = P.keyUrl ? `Non hai una chiave? <a href="${P.keyUrl}" target="_blank" rel="noopener">Creala qui</a>. Ogni fornitore ricorda la sua.` : (P.key ? '' : 'Questo fornitore di solito non richiede una chiave.');
  if (['custom', 'ollama', 'lmstudio'].includes(S.preset)) $('advBox').open = true;
  renderModels(); renderProvModels();
  $('elBox').hidden = S.engine !== 'eleven'; $('caBox').hidden = S.engine !== 'cartesia'; if ($('gmBox')) $('gmBox').hidden = S.engine !== 'gemini'; $('brBox').hidden = !!CLOUD[S.engine];
  fillElPick(); updateElInfo(); fillCaPick(); updateCaInfo(); fillGmPick(); fillGmModels(); updateGmInfo(); gcalInfo(); spInfo(); contactsInfo();
  // chiavi fornite dal server: i campi lo dicono (e restano vuoti: la chiave non arriva mai qui)
  const srv = '(dal server delle chiavi)';
  f.key.placeholder = proxyHas(svcOf(llmBase())) ? srv : (PRESETS[S.preset].ph || '');
  f.caKey.placeholder = proxyHas('cartesia') ? srv : 'sk_car_…';
  f.elKey.placeholder = proxyHas('elevenlabs') ? srv : 'sk_…';
  if (f.gmKey) f.gmKey.placeholder = gemKey() && !S.gmKey ? '(la stessa del cervello Gemini)' : proxyHas('gemini') ? srv : 'AIza…';
  f.auddKey.placeholder = proxyHas('audd') ? srv : 'api_token';
  const po = $('proxyOut');
  if (!proxyBase()) { po.className = 'hint'; po.textContent = 'Nessun server: ognuno usa le chiavi che inserisce qui.'; }
  else if (proxy.err) { po.className = 'hint bad'; po.textContent = 'Server non raggiungibile: ' + proxy.err; }
  else if (proxy.base) { po.className = 'hint ok'; po.textContent = proxy.services.size ? 'Chiavi dal server: ' + [...proxy.services].join(', ') + '. Una chiave scritta qui ha la precedenza.' : 'Il server risponde ma non ha nessuna chiave.'; po.textContent += proxy.link ? ' Canale tra Kairos (dialogo in rete): attivo.' : ' Canale tra Kairos (dialogo in rete): non attivo.'; po.textContent += proxy.live ? ' Diretta del simposio: attiva.' : ' Diretta del simposio: non attiva (aggiorna il server, vedi worker/README.md).'; }
  else { po.className = 'hint'; po.textContent = 'Controllo il server…'; }
  $('bargeBox').hidden = !S.bargeIn;
  if ($('nudgeBox')) $('nudgeBox').hidden = !S.nudge;
  if (S.bargeIn && IOS) $('bargeOut').textContent = 'Su iPhone, con il microfono aperto mentre parla, il volume può abbassarsi: se succede, spegni il barge-in.';
  else if (S.bargeIn && !navigator.mediaDevices?.getUserMedia) $('bargeOut').textContent = 'Questo browser non permette di ascoltare mentre parla: il barge-in non è disponibile.';
  renderPersonas(); updateSensorHint();
}
function renderPersonas() {
  $('personaGrid').innerHTML = Object.entries(PERSONAS).map(([k, p]) =>
    `<button type="button" data-persona="${k}" aria-pressed="${k === S.personality}"><b>${esc(p.label)}</b><small>${esc(p.desc)}</small></button>`).join('');
  const custom = S.personality === 'custom';
  $('personaLabel').firstChild.textContent = custom ? 'Carattere e istruzioni ' : 'Istruzioni aggiuntive (facoltative) ';
  f.persona.placeholder = custom ? DEFAULT_PERSONA : 'Es.: chiamami Capo, parla di calcio quando puoi…';
}
$('personaGrid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-persona]'); if (!b) return;
  if (S.personality === b.dataset.persona) return;
  S.personality = b.dataset.persona; save(); renderPersonas(); activity();
  const P = persona();
  stopSpeech(); restMood();
  if (P.yawn) yawnAt = performance.now() + 800;
  showBubble(P.greet);
  if (S.tts && !busy && !listening) speakSegments([{ emo: P.rest, i: P.restI, text: P.greet }], { raw: true });
  toast('Carattere: ' + P.label);
});
$('btnGcal')?.addEventListener('click', async () => {
  S.gClientId = f.gClientId.value.trim(); save();
  try { await gcalConnect(); toast('📅 Google Calendar collegato.'); } catch (err) { toast('Google Calendar: ' + err.message); gcalInfo(); }
});
f.gClientId?.addEventListener('change', gcalInfo);
$('btnClockList')?.addEventListener('click', clockList);
$('btnLipCal')?.addEventListener('click', async () => {
  const out = $('lipCalOut'), b = $('btnLipCal'); b.disabled = true; out.className = 'hint';
  try { await lipCalibrate(out); out.className = 'hint ok'; } catch (err) { out.className = 'hint bad'; out.textContent = 'Calibrazione non riuscita: ' + (/NotAllowed|Permission/i.test(err.name + err.message) ? 'serve il permesso del microfono' : err.message); }
  finally { b.disabled = false; }
});
$('btnSp')?.addEventListener('click', async () => {
  S.spClientId = f.spClientId.value.trim(); save();
  if (!S.spClientId) { toast('Inserisci prima il Client ID della tua app Spotify.'); return; }
  try { await spConnect(); } catch (err) { toast('Spotify: ' + err.message); }
});
$('btnSpOff')?.addEventListener('click', () => { sp.tok = null; store.set('kairos.sptok', null); spInfo(); toast('Spotify scollegato.'); });
f.spClientId?.addEventListener('change', spInfo);
spReturn();
const contactsBusy = (fn) => async () => { try { await fn(); } catch (err) { if (err.name !== 'AbortError') toast('Contatti: ' + err.message); } };
$('btnContactsPick')?.addEventListener('click', contactsBusy(importPicker));
$('btnContactsGoogle')?.addEventListener('click', contactsBusy(async () => { S.gClientId = f.gClientId.value.trim(); save(); await importGoogle(); }));
$('btnContactsVcf')?.addEventListener('click', () => $('contactsFile').click());
$('contactsFile')?.addEventListener('change', contactsBusy(async () => { const fl = $('contactsFile').files?.[0]; if (!fl) return; const list = parseVcf(await fl.text()); $('contactsFile').value = '';
  if (!list.length) throw new Error('nel file non ci sono contatti con un numero'); saveContacts(list, 'dal file'); }));
$('btnContactsClear')?.addEventListener('click', () => { contacts = []; store.set('kairos.contacts', []); contactsInfo(); toast('Contatti cancellati da Kairos.'); });
if (!navigator.contacts?.select && $('btnContactsPick')) $('btnContactsPick').hidden = true;
$('btnClockTest')?.addEventListener('click', () => { ensureAudio(); clockAdd('promemoria', Date.now() + 5000, 'prova della suoneria'); toast('Suona tra 5 secondi…'); });
$('appVersion').textContent = `Versione ${APP_VERSION} · ${APP_DATE} · Novità: ${APP_NEWS}`;
fillForm();
for (const k in f) {
  f[k].addEventListener(f[k].tagName === 'SELECT' || f[k].type === 'checkbox' ? 'change' : 'input', (e) => {
    const n = f[k];
    // i nomi si cambiano solo scrivendoli: il riempimento automatico del browser (sincronizzato con l'account
    // Google su tutti i dispositivi) metteva lo stesso nome ovunque
    if ((k === 'name' || k === 'userName') && !(e instanceof InputEvent && e.inputType)) { n.value = S[k] || ''; dbg('nome', 'riempimento automatico del browser ignorato', k); return; }
    S[k] = n.type === 'checkbox' ? n.checked : (n.type === 'range' || n.type === 'number') ? +n.value || 0 : n.value;
    if (k === 'key' || k === 'model' || k === 'base' || k === 'kind') { if (k !== 'model') S[k] = String(S[k]).trim(); syncActive(); }
    if (k === 'model') (S.modelPick ||= {})[S.preset] = true;
    if (k === 'caKey' || k === 'caVoice' || k === 'auddKey' || k === 'proxyUrl' || k === 'gmKey' || k === 'ghRepo' || k === 'ghToken') S[k] = String(S[k]).trim();
    if (k === 'gmKey' || k === 'gmModel') { gm.pick = ''; gm.coolUntil = 0; gm.noStream = false; }
    if (k === 'memory') { if (!S.memory) store.set('kairos.history', []); else saveHistory(); }
    if (k === 'lang') loadVoices();
    if (k === 'motion') { if (S.motion) { mot.asked = false; startMotion(true); } else stopMotion(); }
    if (k === 'hands' && S.hands && SR) { mic.want = true; }
    if (k === 'tlEvery' && tl.on) { S.tlEvery = +S.tlEvery || 5; tl.every = S.tlEvery; tl.next = Math.min(tl.next, Date.now() + tl.every * 60000); tlState(); tlRender(); }
    if (k === 'tlMax') { S.tlMax = +S.tlMax || 48; tlTrim(); tlRender(); }
    if (k === 'nudge' || k === 'nudgeMin') { nudge.next = 0; if ($('nudgeBox')) $('nudgeBox').hidden = !S.nudge; }
    if (k === 'bargeIn') { if (!S.bargeIn) bargeDisarm('disattivato dalle impostazioni'); else bargeArm(); $('bargeBox').hidden = !S.bargeIn; dbg('barge', S.bargeIn ? 'abilitato' : 'disabilitato'); }
    if (k === 'key' || k === 'base' || k === 'kind' || k === 'engine') preconnect();
    // voce o chiave cambiata (es. crediti ricaricati): la voce cloud si riprova subito
    if (/^(engine|elKey|elVoice|elModel|caKey|caVoice|caModel|gmKey|gmVoice|gmModel)$/.test(k)) for (const e of Object.keys(voiceQuota)) quotaReset(e);
    if (k === 'name') S.name = S.name.trim() || 'Kairos';
    if (k === 'userName') S.userName = S.userName.trim();
    save();
    if (k === 'key' || k === 'base' || k === 'kind') { modelCache = null; scheduleModels(); }
    if (k === 'model') renderModels();
    if (n.type === 'range' || k === 'name' || k === 'engine' || k === 'elVoice' || k === 'elModel' || k === 'caVoice' || k === 'caModel') fillForm();
    if (k === 'engine' && S.engine === 'eleven') updateElInfo(true);
    if (k === 'engine' && S.engine === 'cartesia' && hasKey('cartesia') && !caVoices.length) loadCaVoices(true);
    if (k === 'proxyUrl' || k === 'proxyPass') { clearTimeout(proxyTimer); proxyTimer = setTimeout(() => loadProxy().then(() => { fillForm(); preconnect(); }), 600); }
    if (k === 'caModel') caPlain = false;
    if (k === 'engine' && S.engine === 'gemini' && (gemKey() || proxyHas('gemini')) && !gm.models?.list?.length) gmLoadModels(true);
  });
}
/* resoconto dei consumi (Impostazioni → Consumi e voce) */
const SVC_NAME = { anthropic: 'Claude (Anthropic)', openai: 'OpenAI', gemini: 'Google Gemini', openrouter: 'OpenRouter', groq: 'Groq', mistral: 'Mistral',
  cartesia: 'Cartesia (voce)', elevenlabs: 'ElevenLabs (voce)', audd: 'AudD (riconoscimento musica)', ripiego: 'Voce del dispositivo usata al posto di quella cloud' };
const fmtN = (n) => Number(n || 0).toLocaleString('it-IT');
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ora' : m < 60 ? `${m} min fa` : m < 1440 ? `${Math.round(m / 60)} h fa` : `${Math.round(m / 1440)} g fa`; };
let elRemote = '';
async function renderUsage(remote) {
  const out = $('usageOut'); if (!out) return;
  if (usage.day !== dayKey()) { usage.day = dayKey(); usage.today = {}; }
  if (remote && hasKey('elevenlabs')) {
    try {
      const r = await apiFetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': S.elKey } });
      if (r.ok) { const d = await r.json(); elRemote = `piano ${d.tier || '?'}: usati ${fmtN(d.character_count)} su ${fmtN(d.character_limit)}, rimasti ${fmtN(Math.max(0, d.character_limit - d.character_count))}` + (d.next_character_count_reset_unix ? `, si azzerano il ${new Date(d.next_character_count_reset_unix * 1000).toLocaleDateString('it-IT')}` : ''); }
      else elRemote = 'non leggibili (errore ' + r.status + ')';
    } catch { elRemote = 'non leggibili (rete)'; }
  }
  const L = [];
  const svcs = [...new Set([S.preset, ...Object.keys(usage.tot), 'cartesia', 'elevenlabs', 'audd'])].filter(k => k !== 'ripiego');
  for (const k of svcs) {
    const d = usage.today[k] || {}, t = usage.tot[k] || {};
    const fields = [...new Set([...Object.keys(t), ...Object.keys(d)])];
    const active = (k === S.preset ? ' ← cervello in uso (' + S.model + ')' : '') + (k === 'cartesia' && S.engine === 'cartesia' ? ' ← voce in uso' : '') + (k === 'elevenlabs' && S.engine === 'eleven' ? ' ← voce in uso' : '') + (k === 'gemini' && S.engine === 'gemini' ? ' ← voce in uso' : '');
    L.push(`■ ${SVC_NAME[k] || k}${active}`);
    if (!fields.length) L.push('  nessun utilizzo registrato');
    for (const fl of fields) L.push(`  ${fl}: oggi ${fmtN(d[fl])} · totale ${fmtN(t[fl])}`);
    if (k === 'cartesia') L.push(`  limite giornaliero di Kairos: ${S.caCap ? `${fmtN(usedToday('cartesia'))} / ${fmtN(S.caCap)} caratteri, ne restano ${fmtN(Math.max(0, S.caCap - usedToday('cartesia')))}` : 'nessuno'}` +
      '\n  credito residuo del piano: Cartesia non lo comunica alle app, guardalo su play.cartesia.ai (1 credito = 1 carattere)');
    if (k === 'elevenlabs') { L.push(`  limite giornaliero di Kairos: ${S.elCap ? `${fmtN(usedToday())} / ${fmtN(S.elCap)} caratteri` : 'nessuno'}`); if (elRemote) L.push('  crediti del piano: ' + elRemote); }
    if (k === 'audd') L.push('  richieste rimaste: AudD non lo comunica, guardalo su dashboard.audd.io');
    if (k === S.preset) L.push('  credito residuo: i fornitori non lo comunicano alle app, guardalo nella console del fornitore (per Claude: console.anthropic.com → Billing)');
    const rl = usage.rl[k]; if (rl) L.push(`  limiti al minuto (${ago(rl.t)}): ` + Object.entries(rl).filter(([x]) => x !== 't').map(([x, v]) => `${x}=${v}`).join(', '));
    const e = usage.last[k]; if (e) L.push(`  ultimo errore (${ago(e.t)}): ${e.msg}`);
    L.push('');
  }
  const fd = usage.today.ripiego || {}, ft = usage.tot.ripiego || {};
  L.push(`■ ${SVC_NAME.ripiego}`);
  const why = [...new Set([...Object.keys(ft), ...Object.keys(fd)])];
  if (!why.length) L.push('  mai: la voce cloud ha sempre funzionato' + (CLOUD[S.engine] ? '' : ' (ora è scelta la voce del dispositivo)'));
  for (const w of why) L.push(`  ${w}: oggi ${fmtN(fd[w])} · totale ${fmtN(ft[w])}`);
  const ps = usage.last['server delle chiavi']; if (ps) L.push(`  server delle chiavi, ultimo errore (${ago(ps.t)}): ${ps.msg}`);
  if (CLOUD[S.engine]) L.push('  stato adesso: ' + (cloudEngine() ? `${CLOUD[S.engine].name} pronta` : cloudWhy()));
  L.push('', `Conteggi dal ${usage.since} su questo dispositivo.`);
  out.textContent = L.join('\n');
}
$('btnUsage').addEventListener('click', () => renderUsage(true));
$('btnUsageReset').addEventListener('click', () => {
  if (!confirm('Azzerare i contatori dei consumi?')) return;
  Object.assign(usage, { today: {}, tot: {}, last: {}, rl: {}, since: new Date().toISOString().slice(0, 10) });
  store.set(USAGE_KEY, usage); renderUsage();
});
$('btnCopyLog').addEventListener('click', async () => {
  renderUsage();
  const txt = (LOG.join('\n') || '(vuoto)') + '\n\n--- CONSUMI ---\n' + $('usageOut').textContent, out = $('logOut');
  try { await navigator.clipboard.writeText(txt); out.className = 'hint ok'; out.textContent = `Copiate ${LOG.length} righe.`; }
  catch { console.log(txt); out.className = 'hint'; out.textContent = 'Non posso copiare: il registro è stato scritto nella console.'; }
});
$('btnShowElKey').addEventListener('click', () => { const sh = f.elKey.type === 'password'; f.elKey.type = sh ? 'text' : 'password'; $('btnShowElKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('sElPick').addEventListener('change', () => { if ($('sElPick').value) { S.elVoice = $('sElPick').value; save(); f.elVoice.value = S.elVoice; } else f.elVoice.focus(); });
$('btnElVoices').addEventListener('click', async () => {
  const out = $('elOut');
  if (!hasKey('elevenlabs')) { out.className = 'hint bad'; out.textContent = 'Inserisci prima la chiave API di ElevenLabs.'; return; }
  out.className = 'hint'; out.textContent = 'Carico le tue voci…';
  try {
    const r = await apiFetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': S.elKey } });
    if (!r.ok) throw new Error(r.status === 401 ? 'chiave non valida o senza permesso di lettura voci' : 'errore ' + r.status);
    const d = await r.json();
    myVoices = (d.voices || []).map(v => [v.voice_id, v.name + (v.labels?.language ? ' · ' + v.labels.language : '')]);
    store.set('kairos.elVoices', myVoices); fillElPick();
    out.className = 'hint ok'; out.textContent = `Trovate ${myVoices.length} voci nel tuo account.`;
  } catch (err) { out.className = 'hint bad'; out.textContent = 'Non riesco a leggere le voci: ' + err.message + '. Puoi comunque incollare l\'ID voce.'; }
});
$('btnElTest').addEventListener('click', async () => {
  ensureAudio();
  if (!hasKey('elevenlabs')) { $('elOut').className = 'hint bad'; $('elOut').textContent = 'Inserisci prima la chiave API di ElevenLabs.'; return; }
  const was = S.engine; S.engine = 'eleven';
  await speakSegments([{ emo: 'felice', i: .8, text: `Ciao! Sono ${S.name}, e questa è la mia nuova voce.` }]);
  S.engine = was; updateElInfo(true);
});

$('btnShowAuddKey').addEventListener('click', () => { const sh = f.auddKey.type === 'password'; f.auddKey.type = sh ? 'text' : 'password'; $('btnShowAuddKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('btnShowCaKey').addEventListener('click', () => { const sh = f.caKey.type === 'password'; f.caKey.type = sh ? 'text' : 'password'; $('btnShowCaKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
f.caKey.addEventListener('change', () => { caPlain = false; if (S.caKey && !caVoices.length) loadCaVoices(true); });
$('sCaPick').addEventListener('change', () => { if ($('sCaPick').value) { S.caVoice = $('sCaPick').value; save(); f.caVoice.value = S.caVoice; } else f.caVoice.focus(); });
$('btnCaVoices').addEventListener('click', () => loadCaVoices(false));
// controllo passo per passo: perché Cartesia non parla?
async function caDiagnose() {
  ensureAudio();
  const out = $('caOut'), L = [], show = (cls) => { out.className = 'hint ' + cls; out.textContent = L.join('\n'); };
  const bad = (m) => { L.push('✗ ' + m); show('bad'); dbg('tts', 'controllo Cartesia', L.join(' | ')); return false; };
  L.push('Controllo in corso…'); show(''); L.length = 0;
  if (!S.tts) return bad('La voce è spenta: attiva "Parla ad alta voce".');
  L.push(S.engine === 'cartesia' ? '✓ Motore vocale: Cartesia' : `✗ Motore vocale: ${S.engine === 'eleven' ? 'ElevenLabs' : 'voce del dispositivo'} → scegli "Cartesia Sonic" qui sopra`);
  const own = !!ownKey('cartesia');
  if (own) L.push(`✓ Chiave Cartesia inserita nell'app (…${S.caKey.trim().slice(-4)})`);
  else if (proxyHas('cartesia')) L.push('✓ Chiave Cartesia dal server delle chiavi');
  else if (proxyBase() && proxy.err) return bad(`Nessuna chiave nell'app e il server delle chiavi non risponde (${proxy.err}). Inserisci qui la tua chiave Cartesia.`);
  else if (proxyBase()) return bad("Nessuna chiave nell'app e il server delle chiavi non ha CARTESIA_API_KEY. Inserisci qui la tua chiave Cartesia (play.cartesia.ai → API Keys).");
  else return bad('Manca la chiave API di Cartesia: creala su play.cartesia.ai → API Keys e incollala qui.');
  if (!S.caVoice) { await loadCaVoices(true); if (!S.caVoice) return bad('Nessuna voce scelta: premi "Carica le voci italiane" o incolla l\'ID di una voce.'); }
  L.push(`✓ Voce: ${(caVoices.find(v => v[0] === S.caVoice) || [, S.caVoice])[1]}`);
  if (S.caCap && usedToday('cartesia') >= S.caCap) return bad(`Limite giornaliero di Kairos raggiunto (${usedToday('cartesia')}/${S.caCap} caratteri): alzalo qui sotto o mettilo a 0.`);
  show('');
  // 1) la chiave funziona?
  try {
    const r = await apiFetch(`${CA_BASE}/voices/?limit=1`, { headers: caHeaders(), signal: AbortSignal.timeout?.(8000) });
    if (!r.ok) {
      let m = ''; try { const d = await r.json(); m = d.message || d.error || d.detail || ''; } catch {}
      const why = r.status === 401 ? 'chiave non valida o revocata (creane una nuova su play.cartesia.ai → API Keys' + (own ? '' : ' e aggiornala nel server delle chiavi') + ')'
        : r.status === 402 ? 'crediti finiti o abbonamento non attivo su questa chiave' : r.status === 403 ? 'accesso negato' + (own ? '' : ' (password del server delle chiavi?)') : '';
      return bad(`Cartesia risponde ${r.status}${why ? ': ' + why : ''}${m ? ' — ' + String(typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 140) : ''}`);
    }
    L.push('✓ La chiave è accettata da Cartesia');
  } catch (err) { return bad('Cartesia non raggiungibile: ' + (err.name === 'TimeoutError' ? 'nessuna risposta in 8 secondi' : err.message) + '. Controlla la connessione.'); }
  show('');
  // 2) una frase vera (pochi crediti), sentita con la voce Cartesia
  caPlain = false;
  const job = cartesiaJob('Ciao! Questa è la mia voce Cartesia.', 'felice', .8, speakGen);
  const r = await job.ready;
  if (r.err) return bad('La sintesi non è riuscita: ' + String(r.err.message || r.err).slice(0, 200) + (/402|credit/i.test(r.err.message) ? ' → crediti finiti: controlla il piano su play.cartesia.ai' : /404|voice/i.test(r.err.message) ? ' → la voce scelta non esiste in questo account: ricarica le voci' : ''));
  await playStream(r, speakGen);
  L.push('✓ Sintesi riuscita: dovresti aver sentito la voce Cartesia.' + (caPlain ? ' (controlli di emozione non accettati: usata la voce senza emozioni)' : ''));
  if (S.engine !== 'cartesia') L.push('→ Ora scegli "Cartesia Sonic" come motore vocale.');
  show(S.engine === 'cartesia' ? 'ok' : 'bad');
  L.push(`Oggi: ${usedToday('cartesia')} caratteri` + (S.caCap ? ` su ${S.caCap}` : '') + '.');
  show(S.engine === 'cartesia' ? 'ok' : 'bad');
  dbg('tts', 'controllo Cartesia', L.join(' | '));
  return true;
}
$('btnCaTest').addEventListener('click', () => caDiagnose());
// Gemini: mostra la chiave, aggiorna i modelli, prova la voce dicendo cosa non va
$('btnShowGmKey')?.addEventListener('click', () => { const sh = f.gmKey.type === 'password'; f.gmKey.type = sh ? 'text' : 'password'; $('btnShowGmKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('btnGmModels')?.addEventListener('click', async () => {
  const out = $('gmOut'); out.className = 'hint'; out.textContent = 'Chiedo a Google i modelli TTS…';
  try { const l = await gmLoadModels(false); out.className = l.length ? 'hint ok' : 'hint bad'; out.textContent = l.length ? `Modelli TTS disponibili: ${l.join(', ')}.` : 'Nessun modello TTS per questa chiave: userò ' + GM_FALLBACK + '.'; }
  catch (err) { out.className = 'hint bad'; out.textContent = 'Non riesco a leggere i modelli: ' + err.message + '.'; }
});
$('btnGmTest')?.addEventListener('click', async () => {
  ensureAudio();
  const out = $('gmOut'), L = [], show = (cls) => { out.className = 'hint ' + cls; out.textContent = L.join('\n'); };
  if (!S.tts) { L.push('✗ La voce è spenta: attiva "Parla ad alta voce".'); return show('bad'); }
  if (S.gmKey) L.push(`✓ Chiave Gemini inserita (…${S.gmKey.slice(-4)})`);
  else if (gemKey()) L.push('✓ Uso la chiave del cervello Gemini');
  else if (proxyHas('gemini')) L.push('✓ Chiave Gemini dal server delle chiavi');
  else { L.push('✗ Manca la chiave Gemini: creala gratis su aistudio.google.com/apikey e incollala qui.'); return show('bad'); }
  L.push('Controllo il modello e faccio una prova…'); show('');
  gm.coolUntil = 0; gm.noStream = false;
  const list = await gmLoadModels(true);
  L.pop();
  L.push(list ? `✓ Modelli TTS trovati: ${list.length ? list.join(', ') : 'nessuno nell\'elenco (provo ' + GM_FALLBACK + ')'}` : '• Elenco dei modelli non disponibile: provo ' + GM_FALLBACK);
  const job = geminiJob('Ciao! Questa è la mia nuova voce, gratis con Gemini.', 'felice', .8, speakGen);
  const r = await job.ready;
  if (r.err) { L.push('✗ La sintesi non è riuscita: ' + String(r.err.message || r.err).slice(0, 220) + (/quota/i.test(r.err.message) ? ' → aspetta un minuto e riprova' : /40[013]/.test(r.err.message) ? ' → chiave non valida o non abilitata' : '')); return show('bad'); }
  await playStream(r, speakGen);
  L.push(`✓ Sintesi riuscita con ${await gmModel()}: dovresti aver sentito la voce ${S.gmVoice}.`);
  if (S.engine !== 'gemini') L.push('→ Ora scegli "Google Gemini" come motore vocale.');
  show(S.engine === 'gemini' ? 'ok' : 'bad');
});   // controlla tutto e fa sentire una frase: se qualcosa non va dice cosa

/* ---------- modelli: menu, ricerca, aggiornamento ---------- */
function modelKey() { return `kairos.models.${S.preset}.${fnv(baseUrl() + '|' + S.kind + '|' + (S.key || '').slice(-6))}`; }
function setModelOut(text, cls = '') { const o = $('modelOut'); o.className = 'hint ' + cls; o.textContent = text; }
function renderModels() {
  const sel = $('sModelPick'), filt = $('sModelFilter');
  const list = modelCache || store.get(modelKey(), null)?.list || null;
  if (list && !modelCache) modelCache = list;
  const q = (filt.value || '').toLowerCase().trim();
  filt.hidden = !list || list.length < 25;
  let shown = list ? list.filter(m => !q || m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)) : [];
  const curIn = list && list.some(m => m.id === S.model);
  let html = '';
  if (S.model && !curIn) html += `<option value="${esc(S.model)}">${esc(S.model)}${list ? ' (non in elenco)' : ''}</option>`;
  if (!list && !S.model) html += '<option value="">Premi “Aggiorna” per vedere i modelli</option>';
  if (S.model && curIn && !shown.some(m => m.id === S.model)) shown = [list.find(m => m.id === S.model), ...shown];
  html += shown.slice(0, 400).map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
  if (list && q && !shown.length) html += '<option value="" disabled>Nessun modello trovato</option>';
  sel.innerHTML = html;
  sel.value = S.model || '';
  f.model.value = S.model || '';
}
function pickPreferred(list) {
  for (const re of PRESETS[S.preset]?.prefer || []) { const m = list.find(x => re.test(x.id)); if (m) return m.id; }
  return list[0].id;
}
async function loadModels(manual = false) {
  const P = PRESETS[S.preset];
  if (!llmReady()) { setModelOut('Inserisci la chiave API per vedere i modelli disponibili.'); renderModels(); return; }
  if (S.kind === 'openai' && !baseUrl()) { setModelOut('Imposta l\'URL base in “Avanzate”.'); return; }
  const req = ++modelReq;
  setModelOut('Carico i modelli disponibili…'); $('btnModels').disabled = true;
  try {
    const list = await fetchModels();
    if (req !== modelReq) return;
    modelCache = list; store.set(modelKey(), { t: Date.now(), list });
    let note = `${list.length} modelli disponibili.`;
    if (!list.some(m => m.id === S.model)) {
      const old = S.model; S.model = pickPreferred(list); syncActive(); save();
      note += old ? ` “${old}” non c'è: scelto ${S.model}.` : ` Scelto ${S.model}.`;
    }
    renderModels(); setModelOut(note, 'ok');
  } catch (err) {
    if (req !== modelReq) return;
    setModelOut(netMsg(err) + (manual ? '' : ' Puoi comunque scrivere l\'ID del modello in “Avanzate”.'), 'bad');
    renderModels();
  } finally { if (req === modelReq) $('btnModels').disabled = false; }
}
/* ---------- modello per fornitore (Claude e OpenAI, più il cervello attivo) ---------- */
function provModelOf(p) { return p === S.preset ? S.model : (S.prov?.[p]?.model || PRESETS[p]?.model || ''); }
function renderProvModels() {
  const box = $('provModels'); if (!box) return;
  const ps = ['anthropic', 'openai', ...(PROV_MODELS[S.preset] ? [] : [S.preset])];
  box.innerHTML = ps.map(p => {
    const P = PRESETS[p]; if (!P) return '';
    const cur = provModelOf(p), ready = typeof llmProvReady === 'function' && llmProvReady(p);
    const own = !!String(p === S.preset ? S.key : S.prov?.[p]?.key || '').trim();
    const bad = own && keyBad.has(svcOf(PRESETS[p].base || ''));
    const st = bad ? 'la tua chiave è stata rifiutata: uso quella del server (toglila o aggiornala)' : ready ? (own ? 'chiave tua' : 'chiave del server') : 'nessuna chiave: aggiungila scegliendo questo fornitore qui sopra o sul server';
    const sug = (PROV_MODELS[p] || []).slice();
    if (p === S.preset && modelCache?.length) for (const m of modelCache) if (!sug.some(x => x[0] === m.id)) sug.push([m.id, m.id]);
    const known = sug.some(x => x[0] === cur);
    const srv = S.modelSrv?.[p] && !S.modelPick?.[p] && S.modelSrv[p] === cur ? ' · predefinito del server' : '';
    return `<div class="pm-row" data-p="${p}"><div class="pm-head">${esc(p === 'anthropic' ? 'Claude' : P.label)} <small class="${ready ? 'ok' : ''}">${esc(st)}${srv}</small></div>
      <select data-pm="${p}">${sug.map(([id, l]) => `<option value="${esc(id)}">${esc(l === id ? id : `${l} (${id})`)}</option>`).join('')}
        <option value="__custom">Un altro: scrivo l'ID del modello…</option></select>
      <input type="text" data-pmc="${p}" value="${esc(known ? '' : cur)}" placeholder="ID del modello" spellcheck="false" autocapitalize="off" ${known ? 'hidden' : ''}></div>`;
  }).join('');
  box.querySelectorAll('select[data-pm]').forEach(s => { const p = s.dataset.pm, cur = provModelOf(p); s.value = (PROV_MODELS[p] || []).some(x => x[0] === cur) || [...s.options].some(o => o.value === cur) ? cur : '__custom'; });
}
function setProvModel(p, m) {
  m = String(m || '').trim(); if (!m || !PRESETS[p]) return;
  if (!S.modelPick || typeof S.modelPick !== 'object') S.modelPick = {};
  S.modelPick[p] = true;
  if (p === S.preset) { S.model = m; f.model.value = m; syncActive(); renderModels(); } else provCfg(p).model = m;
  save(); setModelOut(`${p === 'anthropic' ? 'Claude' : PRESETS[p].label}: ${m}`, 'ok');
  try { if (typeof symRenderProv === 'function') symRenderProv(); } catch {}
}
$('provModels')?.addEventListener('change', (e) => {
  const s = e.target.closest('select[data-pm]'), c = e.target.closest('input[data-pmc]');
  if (s) {
    const inp = $('provModels').querySelector(`input[data-pmc="${s.dataset.pm}"]`);
    if (s.value === '__custom') { inp.hidden = false; inp.focus(); return; }
    inp.hidden = true; setProvModel(s.dataset.pm, s.value);
  } else if (c && c.value.trim()) setProvModel(c.dataset.pmc, c.value);
});
function scheduleModels() { clearTimeout(modelTimer); modelTimer = setTimeout(() => loadModels(false), 900); }

$('sPreset').addEventListener('change', () => {
  switchPreset($('sPreset').value);
  preconnect();
  modelCache = null; $('sModelFilter').value = ''; $('testOut').className = 'hint'; $('testOut').textContent = '';
  fillForm();
  const fresh = store.get(modelKey(), null);
  if (fresh && Date.now() - fresh.t < 864e5) { setModelOut(`${fresh.list.length} modelli disponibili.`, 'ok'); }
  else loadModels(false);
});
$('sModelPick').addEventListener('change', () => {
  const v = $('sModelPick').value; if (!v) return;
  S.model = v; f.model.value = v; (S.modelPick ||= {})[S.preset] = true; syncActive(); save(); renderProvModels(); setModelOut(`Modello: ${v}`, 'ok');
});
$('sModelFilter').addEventListener('input', renderModels);
$('btnModels').addEventListener('click', () => { modelCache = null; loadModels(true); });
$('btnSettings').addEventListener('click', () => {
  const P = PRESETS[S.preset];
  if (!store.get(modelKey(), null) && llmReady()) loadModels(false);
});

$('btnShowKey').addEventListener('click', () => { const sh = f.key.type === 'password'; f.key.type = sh ? 'text' : 'password'; $('btnShowKey').textContent = sh ? 'Nascondi' : 'Mostra'; });
$('btnTest').addEventListener('click', async () => {
  const out = $('testOut'); out.className = 'hint'; out.textContent = 'Provo…'; setMood('pensieroso', { temp: 1e9 });
  try {
    const r = await callLLM([{ role: 'user', content: 'Test di connessione: rispondi con un saluto di una frase.' }]);
    const segs = parseSegments(r);
    out.className = 'hint ok'; out.textContent = `Funziona con ${S.model}! ` + (segs.map(s => s.text).join(' ') || r).slice(0, 160);
    setMood(segs[0]?.emo || 'felice', { i: segs[0]?.i });
  } catch (err) {
    out.className = 'hint bad';
    out.textContent = netMsg(err);
    setMood('triste');
  }
});
$('emoGrid').innerHTML = MODEL_EMOS.map(k => `<button type="button" data-emo="${k}">${esc(E[k].label)}</button>`).join('');
$('emoGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-emo]'); if (b) { activity(); setMood(b.dataset.emo, { i: +$('sInt').value }); } });
$('sInt').addEventListener('input', () => { $('vInt').textContent = (+$('sInt').value).toFixed(2); if (mood !== 'neutro') setMood(mood, { i: +$('sInt').value }); });

/* ---------- schermo intero (solo volto) ----------
   Tocco singolo: ascolta / smetti di ascoltare
   Doppio tocco: mostra i comandi (esce dallo schermo intero)
   Tieni premuto: coccole */
let wakeLock = null, nativeFs = false, triedNative = false;
let lastTapAt = 0, tapTimer = 0, swipe = null, swipeExit = false;
const isFs = () => document.body.classList.contains('fs');
async function goNative() {
  if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); nativeFs = true; } catch { nativeFs = false; }
}
async function enterFs(opts = {}) {
  closeDrawers(); document.body.classList.add('fs');
  triedNative = false;
  const hint = $('fsHint');
  hint.textContent = llmReady() ? 'Tocca per parlare · tocca occhi o bocca e reagisce · doppio tocco per la chat e i comandi' : 'Doppio tocco per i comandi e le impostazioni';
  hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), opts.initial ? 4000 : 2500);
  if (!opts.initial) { triedNative = true; await goNative(); }   // senza un gesto il browser non lo permette
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
}
function exitFs() {
  if (!isFs()) return;
  clearTimeout(tapTimer); lastTapAt = 0;
  document.body.classList.remove('fs');
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  nativeFs = false; try { wakeLock?.release(); } catch {} wakeLock = null;
}
$('btnFull').addEventListener('click', () => enterFs());
// il browser esce dallo schermo intero quando si apre un'altra app (Orologio, Calendario, Telefono, Maps…), la rubrica,
// un permesso o l'accesso a Google/Spotify: Kairos resta comunque a schermo intero (solo il volto) e al primo tocco
// torna anche lo schermo intero del browser. Si esce solo con doppio tocco, trascinando in giù o con il pulsante
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) return;
  if (nativeFs) { nativeFs = false; triedNative = false; dbg('ui', 'schermo intero del browser chiuso: resto a schermo intero, si ripristina al prossimo tocco'); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && isFs() && !document.fullscreenElement) triedNative = false; });
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && isFs() && !wakeLock) { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
});
addEventListener('pointerdown', (e) => { if (symActive() || e.target.closest?.('.start-pick')) { swipe = null; return; } if (isFs()) swipe = { y: e.clientY, x: e.clientX }; }, true);
addEventListener('pointerup', (e) => {
  if (isFs() && swipe && e.clientY - swipe.y > 120 && Math.abs(e.clientX - swipe.x) < 100) { exitFs(); swipeExit = true; setTimeout(() => swipeExit = false, 50); }
  swipe = null;
}, true);
// gestione tocchi a schermo intero (dopo gli handler del volto)
document.addEventListener('pointerup', (e) => {
  if (!isFs() || swipeExit || symActive()) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  // pulsanti sopra il volto (apri l'app, ferma la sveglia, timer attivi, immagini): non sono tocchi per parlare
  if (e.target.closest?.('.start-pick,.launch-card,.clock-chip,.img-view,.cam-view,.cam-thumb,.drawer,.scrim,button,a,input,select,textarea')) return;
  if (!triedNative) { triedNative = true; goNative(); }   // anche dopo essere tornato da un'altra app
  if (held) { held = false; return; }                 // era una coccola
  if (pokeTap) { pokeTap = false; return; }            // ha toccato occhi, naso, bocca o guance: ha già reagito
  const now = Date.now();
  if (now - lastTapAt < 330) {                         // doppio tocco
    clearTimeout(tapTimer); lastTapAt = 0;
    exitFs(); haptic(15);
    return;
  }
  lastTapAt = now;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => {                        // tocco singolo confermato
    lastTapAt = 0;
    toggleListening();
  }, 330);
});
// fuori dallo schermo intero: doppio tocco (o doppio clic) sul volto o sullo sfondo → schermo intero
let fsTap = { t: 0, x: 0, y: 0 };
document.addEventListener('pointerup', (e) => {
  if (isFs() || swipeExit || held || symActive()) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (pokeTap) { pokeTap = false; fsTap.t = 0; return; }
  if (e.target.closest('.start-pick,.top,.composer,.drawer,.scrim,.img-view,.cam-view,.cam-thumb,button,input,textarea,select,a,label,#bubble')) { fsTap.t = 0; return; }
  const now = Date.now();
  if (now - fsTap.t < 350 && Math.hypot(e.clientX - fsTap.x, e.clientY - fsTap.y) < 50) {
    fsTap.t = 0; haptic(15); dbg('ui', 'doppio tocco: schermo intero'); enterFs();
    return;
  }
  fsTap = { t: now, x: e.clientX, y: e.clientY };
});
addEventListener('keydown', (e) => {
  if (e.target.matches('input,textarea,select') || symActive()) return;
  if (e.key === 'f' || e.key === 'F') { isFs() ? exitFs() : enterFs(); }
  else if (e.key === ' ' && isFs()) { e.preventDefault(); toggleListening(); }
});

// puntatore del mouse nello schermo intero: visibile mentre lo muovi, nascosto dopo 3 secondi fermo
(() => {
  let t = 0;
  addEventListener('mousemove', () => {
    document.body.classList.remove('cursor-idle'); clearTimeout(t);
    t = setTimeout(() => { if (isFs()) document.body.classList.add('cursor-idle'); }, 3000);
  }, { passive: true });
})();
