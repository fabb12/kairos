/* Kairos — Assistente del telefono: sveglie, timer, promemoria, calendario, chiamate.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- assistente del telefono: sveglie, timer, promemoria, calendario, chiamate, messaggi, navigazione, torcia ----------
   Il modello usa dei tag ([timer:300|pasta], [sveglia:2026-12-06T07:30|lavoro], [evento:Dentista|2026-12-06T15:00|60|Via Roma 1],
   [chiama:…], [messaggio:whatsapp|…|…], [naviga:…], [torcia:on]…); i comandi più semplici ("timer di 5 minuti", "svegliami alle 7",
   "annulla il timer", "accendi la torcia") vengono riconosciuti anche direttamente nella frase.
   - Sveglie e timer: su Android l'app Orologio del telefono (suonano anche con Kairos chiuso); altrove, o se il browser lo blocca,
     suonano in Kairos (suono, voce, vibrazione e notifica) finché l'app è aperta. I promemoria suonano sempre in Kairos.
   - Calendario: con Google Calendar collegato (Impostazioni → Assistente) aggiunge e legge gli appuntamenti da solo;
     senza, apre il modulo del nuovo evento già compilato (basta toccare Salva).
   Le app esterne si aprono quando Kairos ha finito di parlare; se il browser blocca l'apertura compare un pulsante. */
const pad2 = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const fmtTime = (d) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const fmtWhen = (d) => { const t = new Date(), tm = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
  const same = (a, b) => a.toDateString() === b.toDateString();
  return (same(d, t) ? 'oggi' : same(d, tm) ? 'domani' : d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })) + ' alle ' + fmtTime(d); };
const fmtDur = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return [h && `${h} ${h === 1 ? 'ora' : 'ore'}`, m && `${m} ${m === 1 ? 'minuto' : 'minuti'}`, x && !h && `${x} ${x === 1 ? 'secondo' : 'secondi'}`].filter(Boolean).join(' e ') || '0 secondi'; };
// "300", "5m", "1h30m", "00:05:00", "5 minuti" → secondi
function parseDur(x) {
  x = String(x || '').toLowerCase().trim();
  if (/^\d+(\.\d+)?$/.test(x)) return +x;
  let m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(x);
  if (m) return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
  let s = 0, any = false;
  for (const [, n, u] of x.matchAll(/(\d+(?:[.,]\d+)?)\s*(h|ore|ora|m|min|minuti|minuto|s|sec|secondi|secondo)\b/g)) { any = true; const v = +n.replace(',', '.'); s += /^h|^or/.test(u) ? v * 3600 : /^m/.test(u) ? v * 60 : v; }
  return any ? s : NaN;
}
// "2026-12-06T07:30", "07:30" (la prossima volta che capita), "+600" → Date
function parseWhen(x) {
  x = String(x || '').trim();
  if (/^\+\d+$/.test(x)) return new Date(Date.now() + +x.slice(1) * 1000);
  let m = /^(\d{1,2})[:.](\d{2})$/.exec(x);
  if (m) { const d = new Date(); d.setHours(+m[1], +m[2], 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return d; }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x)) { const d = new Date(x.replace(/Z$|[+-]\d{2}:?\d{2}$/, '').slice(0, 19)); return isNaN(d) ? null : d; }
  if (/^\d{4}-\d{2}-\d{2}$/.test(x)) { const d = new Date(x + 'T09:00'); return isNaN(d) ? null : d; }
  return null;
}
const NUMW = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, quindici: 15, venti: 20, venticinque: 25, trenta: 30, quaranta: 40, quarantacinque: 45, cinquanta: 50, sessanta: 60, novanta: 90 };
const numOf = (w) => /^\d+$/.test(w) ? +w : NUMW[w] ?? NaN;

/* --- sveglie, timer e promemoria che suonano in Kairos --- */
const clock = { items: store.get('kairos.clock', []), ring: null, beep: 0, chip: null };
const clockSave = () => store.set('kairos.clock', clock.items);
const NUMRX = String.raw`(\d+|un|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|quindici|venti|venticinque|trenta|quaranta|quarantacinque|cinquanta|sessanta|novanta|mezz)`;
function clockAdd(kind, at, label, dur) {
  const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind, at: +at, label: (label || '').slice(0, 80), dur: dur || 0 };
  clock.items.push(it); clock.items.sort((a, b) => a.at - b.at); clockSave(); clockChip();
  dbg('telefono', `${kind} in Kairos`, { quando: new Date(it.at).toLocaleString('it-IT'), etichetta: it.label });
  if (window.Notification && Notification.permission === 'default') { try { Notification.requestPermission(); } catch {} }
  return it;
}
function clockCancel(kind) {
  const before = clock.items.length;
  clock.items = kind === 'tutto' ? [] : clock.items.filter(x => x.kind !== kind);
  clockSave(); clockChip();
  return before - clock.items.length;
}
const clockDesc = (x) => x.kind === 'timer' ? `timer di ${fmtDur(x.dur)}${x.label ? ' (' + x.label + ')' : ''}, suona alle ${fmtTime(new Date(x.at))}` : `${x.kind} ${fmtWhen(new Date(x.at))}${x.label ? ': ' + x.label : ''}`;
// per il modello: cosa è attivo ora ("quanto manca al timer?")
const clockCtx = () => clock.items.length ? ' Timer, sveglie e promemoria attivi in Kairos: ' + clock.items.map(x => clockDesc(x) + (x.kind === 'timer' ? ` (mancano ${fmtDur((x.at - Date.now()) / 1000)})` : '')).join('; ') + '.' : '';
function clockChip() {
  let c = clock.chip;
  if (!c) { c = clock.chip = document.createElement('button'); c.type = 'button'; c.className = 'clock-chip'; c.addEventListener('click', clockList); document.body.appendChild(c); }
  const n = clock.items[0];
  c.hidden = !n;
  if (!n) return;
  const left = Math.max(0, (n.at - Date.now()) / 1000);
  c.textContent = (n.kind === 'timer' ? '⏱ ' : n.kind === 'sveglia' ? '⏰ ' : '🔔 ') + (left < 3600 ? `${Math.floor(left / 60)}:${pad2(Math.floor(left % 60))}` : fmtTime(new Date(n.at))) + (clock.items.length > 1 ? ` +${clock.items.length - 1}` : '');
}
function clockList() {
  activity();
  launchCard({ label: '', what: '', title: clock.items.length ? 'Attivi in Kairos' : 'Niente di attivo',
    extra: clock.items.map(x => ({ label: '✕ ' + clockDesc(x).slice(0, 60), fn: () => { clock.items = clock.items.filter(y => y.id !== x.id); clockSave(); clockChip(); toast('Annullato.'); } })) });
}
function clockTick() {
  const now = Date.now();
  clockChip();
  if (clock.ring) return;
  const due = clock.items.find(x => x.at <= now);
  if (!due) return;
  clock.items = clock.items.filter(x => x !== due); clockSave(); clockChip();
  if (now - due.at > 30 * 60000) { toast(`Mentre eri via: ${clockDesc(due)} (alle ${fmtTime(new Date(due.at))}).`); return; }
  clockRing(due);
}
function beepOnce() {
  ensureAudio(); if (!actx) return;
  const t = actx.currentTime;
  for (let k = 0; k < 3; k++) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = k === 2 ? 1320 : 880;
    g.gain.setValueAtTime(0, t + k * .22); g.gain.linearRampToValueAtTime(.25, t + k * .22 + .02); g.gain.linearRampToValueAtTime(0, t + k * .22 + .18);
    o.connect(g); g.connect(actx.destination); o.start(t + k * .22); o.stop(t + k * .22 + .2);
  }
}
function clockRing(it) {
  clock.ring = it;
  const msg = it.kind === 'timer' ? `Il timer di ${fmtDur(it.dur)} è finito!` : it.kind === 'sveglia' ? `Sveglia! Sono le ${fmtTime(new Date())}.` : 'Promemoria!';
  const full = msg + (it.label ? ' ' + it.label.charAt(0).toUpperCase() + it.label.slice(1) + '.' : '');
  dbg('telefono', 'suona', full);
  if (sleeping) activity();
  abortListening(); stopSpeech();
  setMood(it.kind === 'sveglia' ? 'entusiasta' : 'sorpreso', { temp: 6000, i: .9 });
  let n = 0; beepOnce(); clock.beep = setInterval(() => { if (++n > 90) return clockStop(); if (n % 8 === 4 && S.tts) speakSegments([{ emo: 'entusiasta', i: .8, text: full }], { raw: true }); else beepOnce(); }, 1300);
  try { haptic([500, 250, 500, 250, 500]); } catch {}
  if (document.hidden && window.Notification && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification('Kairos', { body: full, tag: 'kairos-' + it.id, requireInteraction: true, vibrate: [500, 250, 500] })).catch(() => { try { new Notification('Kairos', { body: full }); } catch {} });
  }
  showBubble(full);
  launchCard({ label: '', title: (it.kind === 'timer' ? '⏱ ' : it.kind === 'sveglia' ? '⏰ ' : '🔔 ') + full, keep: true, onClose: () => clockStop(),
    extra: [{ label: 'Ferma', primary: true, fn: () => clockStop() }, { label: 'Rimanda 5 min', fn: () => clockStop(5) }] });
}
function clockStop(snoozeMin) {
  const it = clock.ring; if (!it) return false;
  clearInterval(clock.beep); clock.ring = null; stopSpeech();
  try { haptic(0); } catch {}
  $('launchCard')?.classList.remove('show');
  if (snoozeMin) { clockAdd(it.kind === 'timer' ? 'promemoria' : it.kind, Date.now() + snoozeMin * 60000, it.label); toast(`Rimandato di ${snoozeMin} minuti.`); }
  dbg('telefono', snoozeMin ? 'rimandato' : 'fermato', it.label);
  return true;
}
// mentre suona, "basta", "ok", "rimanda di 10 minuti" lo fermano (senza passare dal modello)
function ringReply(text) {
  if (!clock.ring) return false;
  const t = cmdText(text), m = /(?:rimanda|posticipa|ancora|altri)\D*?(\d+|cinque|dieci|quindici|venti)?\s*minut/.exec(t);
  if (m) { clockStop(numOf(m[1] || '5') || 5); return true; }
  if (/\b(basta|stop|ferma|fermati|spegni|zitto|silenzio|ok|okay|va bene|grazie|sono sveglio|mi sono svegliat|ho sentito|smettila)\b/.test(t)) { clockStop(); setMood('felice', { temp: 2000 }); return true; }
  return false;
}
setInterval(clockTick, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) clockTick(); });

/* --- Orologio del telefono (Android) --- */
const clockOnPhone = () => PLAT === 'and' && S.clockMode !== 'kairos';
function phoneTimer(secs, label) {
  if (!clockOnPhone()) { clockAdd('timer', Date.now() + secs * 1000, label, secs); return; }
  launchLinks({ label: 'Orologio', title: `⏱ Timer di ${fmtDur(secs)}`,
    primary: `intent:#Intent;action=android.intent.action.SET_TIMER;i.android.intent.extra.alarm.LENGTH=${Math.round(secs)};` + (label ? `S.android.intent.extra.alarm.MESSAGE=${enc(label)};` : '') + 'b.android.intent.extra.alarm.SKIP_UI=false;end',
    extra: [{ label: 'Fallo suonare a Kairos', fn: () => { clockAdd('timer', Date.now() + secs * 1000, label, secs); toast('Timer impostato in Kairos.'); } }] });
}
function phoneAlarm(when, label) {
  // l'Orologio di Android imposta la sveglia per la prossima volta che capita quell'ora: oltre le 24 ore suona in Kairos
  if (!clockOnPhone() || when - Date.now() > 24 * 3600000) { clockAdd('sveglia', when, label); return; }
  launchLinks({ label: 'Orologio', title: `⏰ Sveglia ${fmtWhen(when)}`,
    primary: `intent:#Intent;action=android.intent.action.SET_ALARM;i.android.intent.extra.alarm.HOUR=${when.getHours()};i.android.intent.extra.alarm.MINUTES=${when.getMinutes()};` + (label ? `S.android.intent.extra.alarm.MESSAGE=${enc(label)};` : '') + 'b.android.intent.extra.alarm.SKIP_UI=false;end',
    extra: [{ label: 'Falla suonare a Kairos', fn: () => { clockAdd('sveglia', when, label); toast('Sveglia impostata in Kairos.'); } }] });
}

/* --- Google Calendar --- */
const gcal = { tok: store.get('kairos.gtok', null), client: null, pending: null };
const gcalOn = () => !!(S.gClientId || '').trim();
const gcalLive = () => gcalOn() && gcal.tok && gcal.tok.exp > Date.now() + 60000;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return loadGis.p || (loadGis.p = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = res; s.onerror = () => { loadGis.p = null; rej(new Error('Google non raggiungibile')); }; document.head.appendChild(s); }));
}
// va chiamata dentro un tocco (apre la finestra di Google)
async function gcalConnect() {
  if (!gcalOn()) throw new Error('Manca il Client ID di Google (Impostazioni → Assistente).');
  await loadGis();
  return new Promise((res, rej) => {
    const c = google.accounts.oauth2.initTokenClient({ client_id: S.gClientId.trim(), scope: 'https://www.googleapis.com/auth/calendar.events',
      callback: (r) => { if (r.error) return rej(new Error(r.error_description || r.error)); gcal.tok = { t: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 }; store.set('kairos.gtok', gcal.tok); gcalInfo(); res(); },
      error_callback: (e) => rej(new Error(e?.message || e?.type || 'collegamento annullato')) });
    c.requestAccessToken({ prompt: gcal.tok ? '' : 'consent' });
  });
}
async function gcalApi(path, opt = {}) {
  const r = await netFetch('https://www.googleapis.com/calendar/v3/' + path, { ...opt, headers: { authorization: 'Bearer ' + gcal.tok.t, 'content-type': 'application/json', ...(opt.headers || {}) } });
  if (r.status === 401) { gcal.tok = null; store.set('kairos.gtok', null); gcalInfo(); throw new Error('collegamento a Google scaduto'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.message || 'Google Calendar ' + r.status);
  return d;
}
function gcalTemplate(ev) {
  const f = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + enc(ev.title) + `&dates=${f(ev.start)}/${f(ev.end)}&ctz=${enc(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome')}` +
    (ev.location ? '&location=' + enc(ev.location) : '') + (ev.notes ? '&details=' + enc(ev.notes) : '');
}
async function addEvent(ev) {
  dbg('telefono', 'nuovo appuntamento', { titolo: ev.title, inizio: ev.start.toLocaleString('it-IT'), google: gcalLive() });
  const form = { label: 'Google Calendar', title: `📅 ${ev.title}, ${fmtWhen(ev.start)}`, web: gcalTemplate(ev) };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome';
  const insert = () => gcalApi('calendars/primary/events', { method: 'POST', body: JSON.stringify({ summary: ev.title, location: ev.location || undefined, description: ev.notes || undefined,
    start: { dateTime: isoLocal(ev.start) + ':00', timeZone: tz }, end: { dateTime: isoLocal(ev.end) + ':00', timeZone: tz } }) });
  if (gcalLive()) {
    try { await insert(); toast(`📅 Aggiunto a Google Calendar: ${ev.title}, ${fmtWhen(ev.start)}.`); return; }
    catch (err) { warn('telefono', 'Google Calendar non ha aggiunto l\'evento', err.message); }
  }
  if (gcalOn()) {   // collegamento da rinnovare: serve un tocco
    launchCard({ ...form, extra: [{ label: 'Collega Google e aggiungi', primary: true, fn: async () => { try { await gcalConnect(); await insert(); toast(`📅 Aggiunto: ${ev.title}, ${fmtWhen(ev.start)}.`); } catch (err) { toast('Google Calendar: ' + err.message); } } }] });
    return;
  }
  launchLinks(form);   // senza collegamento: modulo già compilato, basta toccare Salva
}
async function agendaCtx(from, to) {
  if (!gcalOn()) return '(Il calendario Google non è collegato: di\' all\'utente che può collegarlo in Impostazioni → Assistente per farti leggere e aggiungere gli appuntamenti.)';
  if (!gcalLive()) return '(Il collegamento a Google Calendar è scaduto: di\' all\'utente di toccare "Collega Google Calendar" in Impostazioni → Assistente.)';
  try {
    const d = await gcalApi(`calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=25&timeMin=${enc(from.toISOString())}&timeMax=${enc(to.toISOString())}`);
    const ev = (d.items || []).map(e => { const s = e.start?.dateTime ? new Date(e.start.dateTime) : null;
      return `- ${s ? fmtWhen(s) : (e.start?.date ? new Date(e.start.date + 'T00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }) + ' (tutto il giorno)' : '')}: ${e.summary || '(senza titolo)'}${e.location ? ' — ' + e.location : ''}`; });
    return `(Appuntamenti nel calendario Google dell'utente dal ${from.toLocaleDateString('it-IT')} al ${to.toLocaleDateString('it-IT')}:\n${ev.length ? ev.join('\n') : 'nessun appuntamento'})`;
  } catch (err) { return `(Non sono riuscito a leggere il calendario: ${err.message}.)`; }
}
function gcalInfo() {
  const o = $('gcalOut'); if (!o) return;
  o.className = 'hint ' + (gcalLive() ? 'ok' : '');
  o.textContent = !gcalOn() ? 'Senza collegamento Kairos apre il modulo del nuovo evento già compilato (tocchi Salva). Con il Client ID li aggiunge e li legge da solo.'
    : gcalLive() ? `Collegato: Kairos può leggere e aggiungere appuntamenti (scade alle ${fmtTime(new Date(gcal.tok.exp))}, poi basta un tocco per rinnovare).` : 'Client ID inserito: tocca "Collega Google Calendar".';
}
const AGENDA_RX = /\b(?:(?:che|quali|quanti)\s+(?:appuntamenti|impegni|eventi|riunioni)\s+(?:ho|abbiamo|ci sono)|cosa\s+ho\s+(?:in agenda|in calendario|da fare|domani|oggi|stasera|stamattina|questa settimana|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)|sono\s+(?:libero|libera|impegnat[oa])|ho\s+(?:impegni|appuntamenti|qualcosa)\b|la\s+mia\s+agenda|il\s+mio\s+calendario|leggi\s+(?:l'agenda|il calendario))/i;
function agendaRange(text) {
  const t = cmdText(text), d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const day = (n) => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + n);
  if (/dopodomani/.test(t)) return [day(2), day(3)];
  if (/domani/.test(t)) return [day(1), day(2)];
  if (/settimana prossima|prossima settimana/.test(t)) return [day(7 - (d0.getDay() + 6) % 7), day(14 - (d0.getDay() + 6) % 7)];
  if (/settimana/.test(t)) return [new Date(), day(7 - (d0.getDay() + 6) % 7)];
  const wd = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'].findIndex(w => t.includes(w) || t.includes(w.replace('ì', 'i')));
  if (wd >= 0) { const n = (wd - d0.getDay() + 7) % 7 || 7; return [day(n), day(n + 1)]; }
  if (/oggi|stasera|stamattina|pomeriggio/.test(t)) return [new Date(), day(1)];
  return [new Date(), day(7)];
}

/* --- chiamate, messaggi, navigazione --- */
const telOf = (x) => { const n = String(x || '').replace(/[^\d+]/g, ''); return n.replace(/\D/g, '').length >= 5 ? n : ''; };
const mailOf = (x) => /\S+@\S+\.\S+/.test(x || '') ? String(x).trim() : '';
// rubrica (Chrome per Android): serve un tocco
async function pickContact(props) {
  if (!navigator.contacts?.select) throw new Error('la rubrica non è accessibile da questo browser');
  const r = await navigator.contacts.select(props, { multiple: false });
  return r?.[0] || null;
}
function callTo(who) {
  const n = telOf(who);
  dbg('telefono', 'chiamata', who);
  if (n) return launchLinks({ label: 'Telefono', title: `📞 Chiamo ${who}`, primary: 'tel:' + n });
  // rubrica di Kairos: "mamma", "Marco Rossi", "Luca al cellulare"
  const pref = /cellulare/.test(who) ? 'cellulare' : /\bcasa\b/.test(who) ? 'casa' : /lavoro|ufficio/.test(who) ? 'lavoro' : '';
  const found = findContact(who);
  if (found.length === 1) { const c = found[0]; dbg('telefono', 'contatto trovato', c.n); return launchLinks({ label: 'Telefono', title: `📞 Chiamo ${c.n}`, primary: 'tel:' + telOf(bestTel(c, pref)) }); }
  if (found.length > 1) return launchCard({ label: '', title: `📞 Quale ${who}?`, keep: true, extra: found.map(c => ({ label: c.n, fn: () => { location.href = 'tel:' + telOf(bestTel(c, pref)); } })) });
  if (contacts.length) toast(`Non trovo “${who}” tra i ${contacts.length} contatti di Kairos.`);
  if (navigator.contacts?.select) return launchCard({ label: '', title: `📞 Chiamare ${who}?`, extra: [{ label: `Scegli ${who} dalla rubrica`, primary: true, fn: async () => { try { const c = await pickContact(['name', 'tel']); const t = telOf(c?.tel?.[0]); if (t) location.href = 'tel:' + t; else toast('Nessun numero per questo contatto.'); } catch (err) { toast(err.message); } } }] });
  toast(contacts.length ? `Non trovo ${who}: dimmi il numero, oppure ti apro il telefono.` : `Per chiamare per nome importa i contatti in Impostazioni → Assistente. Intanto ti apro il telefono.`);
  launchLinks({ label: 'Telefono', title: '📞 Telefono', primary: 'tel:' });
}
/* numero per WhatsApp: solo cifre e con il prefisso internazionale ("333 123 4567" → 393331234567).
   Senza prefisso WhatsApp non trova la chat ("il numero non è su WhatsApp"). */
const CC = { IT: '39', CH: '41', SM: '378', VA: '39', FR: '33', DE: '49', AT: '43', ES: '34', PT: '351', GB: '44', IE: '353', US: '1', CA: '1', BE: '32', NL: '31', BR: '55', AR: '54', MX: '52' };
function waNum(x) {
  let n = String(x || '').replace(/[^\d+]/g, '');
  if (!n) return '';
  if (n.startsWith('+')) return n.slice(1).replace(/\D/g, '');
  n = n.replace(/\D/g, '');
  if (n.startsWith('00')) return n.slice(2);
  const cc = CC[((S.lang || 'it-IT').split('-')[1] || 'IT').toUpperCase()] || '39';
  if (cc === '39') return n.startsWith('39') && n.length >= 11 ? n : '39' + n;   // in Italia lo 0 dei fissi resta (06…, 02…)
  return cc + n.replace(/^0/, '');
}
// WhatsApp aperto direttamente nella chat del destinatario con il testo già scritto: resta solo da toccare Invia
// (nessuna app web, né i link di WhatsApp, può premere Invia al posto dell'utente)
function waLinks(num, t) {
  const q = `${num ? 'phone=' + num + '&' : ''}text=${t}`, web = `https://wa.me/${num}?text=${t}`;
  if (PLAT === 'and') return { primary: `intent://send?${q}#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=${enc(web)};end`, web };
  if (PLAT === 'ios') return { primary: `whatsapp://send?${q}`, web };
  return { primary: null, web: `https://web.whatsapp.com/send?${q}` };
}
function messageTo(ch, who, text, subject) {
  ch = (ch || 'whatsapp').toLowerCase();
  const wa = !/mail|posta|sms|messaggi|telegram/.test(ch);
  let name = who;
  if (who && !telOf(who) && !mailOf(who) && !/mail|posta|telegram/.test(ch)) {
    const f = findContact(who);
    if (f.length === 1) { dbg('telefono', 'contatto trovato', f[0].n); name = f[0].n; who = bestTel(f[0]); }
    else if (f.length > 1) {
      // più contatti con quel nome: un tocco per scegliere e si apre la chat giusta
      return launchCard({ label: '', title: `✉️ A quale ${who}?`, keep: true, extra: f.map(c => ({ label: c.n, fn: () => messageTo(ch, bestTel(c), text, subject) })) });
    }
    else if (wa) {
      // non è tra i contatti di Kairos: apriamo comunque WhatsApp con il testo pronto, la chat la sceglie l'utente
      toast(contacts.length ? `Non trovo “${who}” tra i contatti di Kairos: scegli la chat in WhatsApp.` : `Per scrivere direttamente a ${who} importa i contatti in Impostazioni → Assistente. Intanto apro WhatsApp con il messaggio pronto.`);
      warn('telefono', 'destinatario WhatsApp non trovato tra i contatti', who);
      who = '';
    }
  }
  const n = telOf(who), mail = mailOf(who), t = enc(text || '');
  dbg('telefono', 'messaggio', { canale: ch, a: who, testo: (text || '').slice(0, 60) });
  const mobile = PLAT === 'and' || PLAT === 'ios';
  let L;
  if (/mail|posta/.test(ch)) L = { label: 'Email', primary: `mailto:${mail}?subject=${enc(subject || '')}&body=${t}` };
  else if (/sms|messaggi/.test(ch)) L = { label: 'Messaggi', primary: `sms:${n}?&body=${t}` };
  else if (/telegram/.test(ch)) L = { label: 'Telegram', primary: mobile ? `tg://msg?text=${t}` : null, web: `https://t.me/share/url?url=%20&text=${t}` };
  else L = { label: 'WhatsApp', ...waLinks(waNum(n), t) };
  L.title = `✉️ ${L.label}${name ? ' a ' + name : ''}: “${(text || '').slice(0, 60)}”${wa ? ' — tocca Invia' : ''}`;
  if (wa) dbg('telefono', 'apro la chat WhatsApp', { numero: waNum(n) || '(scegli in WhatsApp)' });
  // destinatario per nome (email): su Android si può scegliere dalla rubrica, altrove lo sceglie l'utente nell'app
  if (who && !n && !mail && navigator.contacts?.select && !/telegram/.test(ch)) {
    const isMail = /mail|posta/.test(ch);
    return launchCard({ ...L, extra: [{ label: `Scegli ${who} dalla rubrica`, primary: true, fn: async () => { try {
      const c = await pickContact(isMail ? ['name', 'email'] : ['name', 'tel']);
      if (c) messageTo(ch, isMail ? c.email?.[0] : c.tel?.[0], text, subject);
    } catch (err) { toast(err.message); } } }] });
  }
  launchLinks(L);
}
function navigateTo(dest) {
  const q = enc(dest);
  dbg('telefono', 'navigazione', dest);
  launchLinks({ label: 'Mappe', title: `🧭 Portami a ${dest}`,
    primary: PLAT === 'and' ? `intent:q=${q}#Intent;scheme=google.navigation;package=com.google.android.apps.maps;end` : PLAT === 'ios' ? `maps://?daddr=${q}` : null,
    web: `https://www.google.com/maps/dir/?api=1&destination=${q}` });
}
/* --- torcia (Chrome per Android: il flash della fotocamera posteriore resta acceso finché Kairos è aperto) --- */
const torch = { stream: null };
async function torchSet(on) {
  dbg('telefono', 'torcia', on ? 'accendi' : 'spegni');
  if (!on) { torch.stream?.getTracks().forEach(t => t.stop()); torch.stream = null; return true; }
  try {
    if (!torch.stream) torch.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: 'environment' } } });
    const tr = torch.stream.getVideoTracks()[0];
    if (!tr.getCapabilities?.().torch) throw new Error('questo dispositivo o browser non permette di accendere il flash');
    await tr.applyConstraints({ advanced: [{ torch: true }] });
    return true;
  } catch (err) {
    torch.stream?.getTracks().forEach(t => t.stop()); torch.stream = null;
    toast('Torcia: ' + (/NotAllowed/.test(err.name) ? 'serve il permesso della fotocamera' : err.message) + (IOS ? ' (su iPhone apri il Centro di Controllo)' : ''));
    return false;
  }
}

/* --- riconoscimento diretto nella frase (se il modello si dimentica il tag) --- */
function detectPhone(text) {
  const t = cmdText(text).replace(/mezz'ora|mezzora/g, '30 minuti').replace(/un'ora/g, '1 ora');
  let m;
  if ((m = /\b(accendi|attiva|spegni|disattiva|togli)\s+(?:la\s+|il\s+)?(torcia|flash|luce del telefono)\b/.exec(t))) return { type: 'torcia', on: /accendi|attiva/.test(m[1]) };
  // "chiama mamma", "telefona a Marco", "fai una chiamata a Luca" (non "come si chiama…", non "chiamami tra 10 minuti")
  if ((m = /(?:^|[^\p{L}])(?<!(?:si|ti|mi|ci|lo|la) )(?:chiama|telefona(?: a| ad)?|fai (?:una )?(?:chiamata|telefonata) (?:a|ad)|chiamare|videochiama)\s+(?!tra\b|fra\b|dopo\b|più tardi\b|questa\b|questo\b)(.+)$/u.exec(t))) {
    const who = m[1].replace(/[?!.…]+$/, '').replace(/\b(?:subito|adesso|ora|per favore|grazie)\b/g, ' ').replace(/^(?:il numero |al numero |il |la |lo |mio |mia |a |ad |al |alla |allo )+/, '').replace(/\s+/g, ' ').trim();
    if (who && who.split(' ').length <= 5) return { type: 'chiama', who };
  }
  // "manda un messaggio WhatsApp a Marco che arrivo tra 10 minuti", "scrivi a Giulia su WhatsApp: ci vediamo alle 8"
  if (/whats\s?app|wapp/.test(t)) {
    const raw = (text || '').replace(/[“”"«»]/g, '');
    m = /(?:manda|mandare|invia|inviare|scrivi|scrivere|messaggia)\b(?:\s+(?:un|il)\s+(?:messaggio|whats\s?app|vocale))?(?:\s+(?:su|con|via)\s+whats\s?app|\s+whats\s?app)?\s+(?:(?:alla|allo|alle|ai|ad|al|a)\s+|all')(.+?)(?:\s+(?:su|con|via)\s+whats\s?app)?\s*(?::|,|\s+(?:che dice|che|dicendo|dicendogli|dicendole|con scritto|scrivendo|per dir(?:gli|le|e)(?: che)?))\s+(.+)$/i.exec(raw);
    if (m) {
      const who = m[1].replace(/^(?:il |la |lo |mio |mia )+/i, '').replace(/\s+(?:su|con|via)\s+whats\s?app$/i, '').trim();
      const body = m[2].replace(/^(?:che\s+)/i, '').trim();
      if (who && who.split(/\s+/).length <= 4 && body) return { type: 'messaggio', ch: 'whatsapp', who, text: body.charAt(0).toUpperCase() + body.slice(1) };
    }
  }
  if ((m = /\b(?:annulla|cancella|elimina|togli|disattiva|ferma|stoppa)\s+(?:il\s+|la\s+|i\s+|le\s+|tutt[ie]\s+(?:i\s+|le\s+)?)?(timer|sveglia|sveglie|promemoria)\b/.exec(t))) return { type: 'annulla', what: m[1].startsWith('svegli') ? 'sveglia' : m[1] };
  const dur = () => { let s = 0, any = false; for (const [, n, u] of t.matchAll(new RegExp(NUMRX + String.raw`\s*(?:'|di\s+)?\s*(secondi|secondo|minuti|minuto|min|ore|ora)\b`, 'g'))) { const v = n === 'mezz' ? .5 : numOf(n); if (isNaN(v)) continue; any = true; s += /^s/.test(u) ? v : /^m/.test(u) ? v * 60 : v * 3600; } return any ? s : 0; };
  if (/\b(timer|conto alla rovescia|countdown)\b/.test(t) && !/\b(quanto manca|quanto tempo|a che punto)\b/.test(t)) {
    const s = dur(); if (s) { const lab = (/\bper\s+(?:la|il|le|i|lo)?\s*([\p{L} ]{3,30})$/u.exec(t) || [])[1] || ''; return { type: 'timer', secs: s, label: lab.trim() }; }
  }
  if ((m = /\b(?:avvisami|ricordami|chiamami|dimmelo|fammi sapere)\s+(?:tra|fra)\s+/.exec(t))) { const s = dur(); if (s) return { type: 'promemoria', when: new Date(Date.now() + s * 1000), label: (/\b(?:di|che)\s+(.{3,60})$/.exec(t.slice(m.index)) || [])[1] || '' }; }
  if (/\b(sveglia|svegliami)\b/.test(t)) {
    if ((m = /\b(?:tra|fra)\s+/.exec(t))) { const s = dur(); if (s) return { type: 'sveglia', when: new Date(Date.now() + s * 1000) }; }
    if ((m = /\b(?:alle|per le|all')\s*(\d{1,2})(?:[:.](\d{2})|\s+e\s+(mezza|un quarto|tre quarti|\d{1,2}))?/.exec(t))) {
      let h = +m[1], mi = m[2] ? +m[2] : m[3] === 'mezza' ? 30 : m[3] === 'un quarto' ? 15 : m[3] === 'tre quarti' ? 45 : m[3] ? +m[3] : 0;
      if (/\b(?:di sera|stasera|del pomeriggio|di pomeriggio)\b/.test(t) && h < 12) h += 12;
      const d = new Date(); d.setHours(h, mi, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1);
      if (/\bdomani\b/.test(t) && d.toDateString() === new Date().toDateString()) d.setDate(d.getDate() + 1);
      return { type: 'sveglia', when: d };
    }
  }
  return null;
}
// dai tag del modello
const PHONE_TAG = /^\[\s*(timer|sveglia|promemoria|ricordami|evento|appuntamento|calendario|agenda|annulla|chiama|telefona|messaggio|scrivi|naviga|portami|indicazioni|torcia)\s*(?:[:=]\s*([^\]]*))?\]$/i;
function phoneOfTag(whole) {
  const m = PHONE_TAG.exec(whole); if (!m) return null;
  const k = m[1].toLowerCase(), a = (m[2] || '').split('|').map(x => x.trim());
  if (k === 'timer') { const s = parseDur(a[0]); return s > 0 ? { type: 'timer', secs: s, label: a[1] || '' } : null; }
  if (k === 'sveglia' || k === 'promemoria' || k === 'ricordami') { const w = parseWhen(a[0]); return w ? { type: k === 'sveglia' ? 'sveglia' : 'promemoria', when: w, label: a[1] || '' } : null; }
  if (k === 'evento' || k === 'appuntamento' || k === 'calendario') {
    const st = parseWhen(a[1]); if (!a[0] || !st) return null;
    const en = parseWhen(a[2]) || new Date(+st + (parseDur(a[2]) ? (/[a-z:]/i.test(a[2]) ? parseDur(a[2]) * 1000 : +a[2] * 60000) : 3600000));
    return { type: 'evento', ev: { title: a[0], start: st, end: en > st ? en : new Date(+st + 3600000), location: a[3] || '', notes: a[4] || '' } };
  }
  if (k === 'agenda') { const f = parseWhen(a[0]), t = parseWhen(a[1]); const d0 = new Date(); return { type: 'agenda', from: f || d0, to: t ? new Date(+t + 86400000) : new Date(+(f || d0) + 7 * 86400000) }; }
  if (k === 'annulla') return { type: 'annulla', what: /svegli/.test(a[0]) ? 'sveglia' : /promem/.test(a[0]) ? 'promemoria' : /tutt/.test(a[0]) ? 'tutto' : 'timer' };
  if (k === 'chiama' || k === 'telefona') return a[0] ? { type: 'chiama', who: a[0] } : null;
  if (k === 'messaggio' || k === 'scrivi') return { type: 'messaggio', ch: a[0], who: a[1] || '', text: a[2] || '', subject: a[3] || '' };
  if (k === 'naviga' || k === 'portami' || k === 'indicazioni') return a[0] ? { type: 'naviga', dest: a[0] } : null;
  if (k === 'torcia') return { type: 'torcia', on: !/off|spegn|no/i.test(a[0] || 'on') };
  return null;
}
// esegue: le cose interne subito, le app esterne a fine risposta (chi chiama decide quando)
async function runPhone(p) {
  switch (p.type) {
    case 'timer': return phoneTimer(p.secs, p.label);
    case 'sveglia': return phoneAlarm(p.when, p.label);
    case 'promemoria': clockAdd('promemoria', p.when, p.label); toast(`🔔 Promemoria ${fmtWhen(p.when)}${p.label ? ': ' + p.label : ''}`); return;
    case 'annulla': { const n = clockCancel(p.what); toast(n ? `Annullat${n > 1 ? 'i' : 'o'} ${n} ${p.what === 'tutto' ? 'elementi' : p.what}.` : PLAT === 'and' && clockOnPhone() ? 'In Kairos non c\'è niente da annullare: se era sull\'Orologio, annullalo lì.' : 'Non c\'era niente da annullare.');
      if (!n && clockOnPhone()) launchApp({ app: 'Orologio' }); return; }
    case 'evento': return addEvent(p.ev);
    case 'chiama': return callTo(p.who);
    case 'messaggio': return messageTo(p.ch, p.who, p.text, p.subject);
    case 'naviga': return navigateTo(p.dest);
    case 'torcia': return torchSet(p.on);
  }
}
const PHONE_LATE = new Set(['timer', 'sveglia', 'evento', 'chiama', 'messaggio', 'naviga', 'annulla']);   // aprono altre app: dopo aver parlato
const PHONE_RULE = () => `TELEFONO E AGENDA: puoi impostare timer, sveglie e promemoria, gestire gli appuntamenti, chiamare, mandare messaggi, avviare la navigazione e accendere la torcia. ` +
  `Metti il tag giusto e di' una frase brevissima di conferma con il dettaglio (es. "Fatto, timer di 10 minuti per la pasta!"). Per le date usa l'ora attuale che ricevi (formato ISO locale AAAA-MM-GGTHH:MM). Tag: ` +
  `[timer:SECONDI|etichetta] (es. [timer:600|pasta]); [sveglia:AAAA-MM-GGTHH:MM|etichetta]; [promemoria:AAAA-MM-GGTHH:MM|cosa ricordare]; [annulla:timer|sveglia|promemoria|tutto]; ` +
  `[evento:TITOLO|INIZIO AAAA-MM-GGTHH:MM|DURATA IN MINUTI o FINE|LUOGO|NOTE] per aggiungere un appuntamento al calendario Google (es. [evento:Dentista|2026-12-09T15:00|60|Via Roma 3]); ` +
  `[agenda:AAAA-MM-GG|AAAA-MM-GG] per leggere gli appuntamenti di quei giorni (te li manda l'app); [chiama:NUMERO o NOME]; [messaggio:whatsapp|sms|email|DESTINATARIO|TESTO] (destinatario vuoto se non lo dice; scrivi il TESTO esattamente come va mandato, in prima persona dell'utente, senza virgolette: l'app apre WhatsApp nella chat del destinatario con il testo già scritto e l'utente tocca Invia, quindi di' "Ti apro WhatsApp con il messaggio per Marco, tocca Invia" e non "inviato"; se manca il testo chiedilo prima); ` +
  `[naviga:DESTINAZIONE]; [torcia:on] / [torcia:off]. Per Wi-Fi, Bluetooth, volume, luminosità, modalità aereo e simili usa [apri:Wi-Fi] ecc.: si apre il pannello e l'utente tocca l'interruttore (le app web non possono cambiarli da sole). ` +
  `Se manca un dato essenziale (l'ora della sveglia, il giorno dell'appuntamento) chiedilo invece di inventarlo. Non dire mai che non puoi farlo.\n`;
