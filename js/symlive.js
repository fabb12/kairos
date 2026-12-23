/* Kairos — diretta del simposio: un link per farlo seguire ad altri mentre accade.
   «📡 Diretta» crea un link (pagina diretta.html con l'id della diretta). Chi lo apre, da qualsiasi telefono o computer,
   vede titolo, tesi, esperti e ogni intervento appena viene detto, con la frase in corso evidenziata; se entra a metà
   vede tutto dall'inizio. Può solo guardare.
   Passa dal server delle chiavi (Cloudflare Worker, percorso /live: una stanza per diretta che conserva il verbale).
   Questo dispositivo è il «regista»: ha una chiave segreta (k) che solo lui conosce; il link contiene solo l'id.
   Viaggia solo quello che si vede nel verbale (mai gli interventi già scritti ma non ancora detti, mai i pensieri
   nascosti). Id e chiave restano salvati: lo stesso link vale anche per i simposi successivi, finché non ne chiedi
   uno nuovo («🔄 Nuovo link»). Il server cancella tutto 7 giorni dopo l'ultimo collegamento.
   Il resto del simposio chiama symLiveKick() quando cambia qualcosa (verbale, frase in corso, stato). */
const SYM_LIVE_SITE = 'https://fabb12.github.io/kairos/';   // dove sta diretta.html se l'app non gira da un sito https
const symDir = Object.assign({ on: false, id: '', k: '' }, store.get('kairos.symLive', {}) || {},
  { ws: null, ok: false, viewers: 0, sent: new Map(), cur: new Map(), meta: '', t0: 0, timer: 0, idleT: 0, pingT: 0, retryT: 0, fails: 0, err: '' });
const symDirSave = () => store.set('kairos.symLive', { on: symDir.on, id: symDir.id, k: symDir.k });
const symDirRand = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); };

function symDirLink() {
  if (!symDir.id) return '';
  const site = /^https:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? new URL('diretta.html', location.href) : new URL('diretta.html', SYM_LIVE_SITE);
  site.search = ''; site.hash = '';
  site.searchParams.set('id', symDir.id);
  // un server delle chiavi diverso da quello predefinito va scritto nel link
  if (proxyBase() && proxyBase() !== KEY_SERVER) site.searchParams.set('s', proxyBase().replace(/^https:\/\//, ''));
  return site.href;
}
function symDirWsUrl() {
  const base = proxyBase();
  if (!/^https?:\/\//.test(base) || !symDir.id) return '';
  const q = new URLSearchParams({ id: symDir.id, role: 'host', k: symDir.k });
  if (S.proxyPass) q.set('p', S.proxyPass);
  return base.replace(/^http/, 'ws') + '/live?' + q;
}

/* ---------- il canale verso il server ---------- */
function symDirOpen() {
  if (symDir.ws || !symDir.on || typeof WebSocket === 'undefined') return;
  const url = symDirWsUrl();
  if (!url) { symDir.err = 'manca il server delle chiavi (Impostazioni → Server delle chiavi)'; symDirUi(); return; }
  let ws;
  try { ws = new WebSocket(url); } catch (err) { symDir.err = err.message; symDirUi(); return; }
  symDir.ws = ws;
  ws.onopen = () => {
    if (symDir.ws !== ws) return;
    Object.assign(symDir, { ok: true, fails: 0, err: '' });
    // a ogni collegamento la diretta riparte pulita e si rimanda tutto il verbale (niente avanzi di simposi vecchi)
    symDir.sent.clear(); symDir.cur.clear(); symDir.meta = ''; symDir.reset = true;
    dbg('simposio', 'diretta collegata', { id: symDir.id });
    clearInterval(symDir.pingT); symDir.pingT = setInterval(() => { try { ws.send('ping'); } catch {} }, 25000);
    symDirUi(); symDirSync();
  };
  ws.onmessage = (e) => {
    if (symDir.ws !== ws || e.data === 'pong') return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'viewers') { symDir.viewers = +m.n || 0; symDirUi(); }
  };
  ws.onclose = (e) => {
    if (symDir.ws !== ws) return;
    clearInterval(symDir.pingT);
    const was = symDir.ok; Object.assign(symDir, { ws: null, ok: false });
    if (e.code === 4000) return;   // un altro collegamento di questo regista ha preso il posto
    if (!was) symDir.fails++;
    // 1006 subito, senza essersi mai aperta: di solito il server non ha ancora la diretta (Worker da aggiornare)
    if (!was && symDir.fails >= 2) symDir.err = proxy.base && proxy.live === false ? 'il server delle chiavi non ha ancora la diretta: va aggiornato (vedi worker/README.md)' : 'server della diretta non raggiungibile';
    symDirUi();
    if (symDir.on && symDirWanted()) { clearTimeout(symDir.retryT); symDir.retryT = setTimeout(symDirOpen, Math.min(30000, 1500 * 2 ** Math.min(symDir.fails, 5))); }
  };
}
function symDirClose() {
  clearTimeout(symDir.retryT); clearTimeout(symDir.idleT); clearInterval(symDir.pingT);
  const ws = symDir.ws; Object.assign(symDir, { ws: null, ok: false, viewers: 0 });
  try { ws?.close(1000, 'fine'); } catch {}
}
// serve il collegamento: simposio in corso o appena finito (il verbale c'è)
const symDirWanted = () => sym.on || sym.ending || sym.log.length > 0;
const symDirSend = (o) => { try { symDir.ws.send(JSON.stringify(o)); return true; } catch { return false; } };

/* ---------- cosa si manda: lo stesso verbale che vedi ---------- */
function symDirEntry(l) {
  // «Creare insieme» (js/symlab.js): il passo al posto del numero dell'intervento
  if (l.kind === 'lab') return { uid: l.uid, kind: 'exp', id: l.id, turn: l.turn, label: `${SYM_LAB_STEPS[l.step][0]} ${SYM_LAB_STEPS[l.step][1]}${l.extra ? ' ' + l.extra : ''}`, sents: l.title ? [l.title] : [], md: String(l.text || '').slice(0, 12000) };
  if (l.who) return { uid: l.uid, kind: 'mod', who: l.who, text: String(l.text || ''), turn: 0 };
  if (l.kind !== 'exp') return { uid: l.uid, kind: l.kind, text: String(l.text || ''), turn: l.turn ?? 0 };
  const p = symNum(l.meta?.posizione), by = l.cut ? symById(l.cutBy) : null, vic = l.phase === 'taglio' ? symById(l.spec?.victim) : null;
  return { uid: l.uid, kind: 'exp', id: l.id, turn: l.turn, sents: (l.say || l.sents || []).map(s => String(s.text || '') + (s.frag ? '…' : '')),
    stance: p != null ? symStance(p) : '', idea: l.idea || '', cutBy: by?.first || '', cuts: vic?.first || '', phase: l.phase || '',
    bc: (l.bcDone || []).map(b => ({ id: b.id, text: String(b.text || '') })) };
}
function symDirMeta() {
  const st = symEl('symStatus')?.textContent || '';
  return { title: sym.title || '', thesis: sym.thesis || '', question: sym.question || '', topic: sym.topic || '', ctxName: sym.ctx ? sym.ctxName || 'documento' : '',
    experts: sym.experts.map(e => ({ id: e.id, name: e.name, first: e.first, role: e.role, emoji: e.emoji, color: e.color, prov: e.prov ? symProvLbl(e.prov) : '' })),
    state: sym.on ? (sym.paused ? 'pausa' : 'diretta') : sym.ending ? 'chiusura' : sym.log.length ? 'concluso' : 'attesa',
    status: st.slice(0, 300), lab: !!sym.lab, turn: sym.lab ? sym.lab.n : sym.turn, max: sym.lab || sym.max >= 999 ? 0 : sym.max, speaking: sym.speakingId ?? -1, t0: sym.t0 ? sym.t0 + sym.gap : 0, t1: sym.t1 || 0,
    summary: sym.summary || '', clima: sym.clima || '', report: String((sym.lab ? symLabReport() : sym.report) || '').slice(0, 20000) };
}
function symDirSync() {
  symDir.timer = 0;
  if (!symDir.on) return;
  if (!symDir.ok) { if (symDirWanted()) symDirOpen(); return; }
  // un simposio nuovo con lo stesso link: chi guarda riparte da capo
  if (symDir.reset || (sym.t0 && symDir.t0 && sym.t0 !== symDir.t0)) {
    if (!symDirSend({ t: 'reset' })) return;
    symDir.reset = false; symDir.sent.clear(); symDir.cur.clear(); symDir.meta = '';
  }
  if (sym.t0) symDir.t0 = sym.t0;
  const meta = symDirMeta(), mj = JSON.stringify(meta);
  if (mj !== symDir.meta && symDirSend({ t: 'meta', meta })) symDir.meta = mj;
  for (const l of sym.log) {
    const e = symDirEntry(l), j = JSON.stringify(e);
    if (symDir.sent.get(l.uid) !== j && symDirSend({ t: 'entry', e })) symDir.sent.set(l.uid, j);
  }
  // la frase che si sta dicendo (una sola alla volta)
  const live = sym.log.find(l => l.kind === 'exp' && (l.cur ?? -1) >= 0), key = live ? `${live.uid}:${live.cur}` : '-';
  if (symDir.cur.get('now') !== key && symDirSend({ t: 'cur', uid: live?.uid ?? -1, i: live?.cur ?? -1 })) symDir.cur.set('now', key);
  // simposio finito e tutto mandato: dopo un po' si chiude il collegamento (si riapre da solo al prossimo)
  clearTimeout(symDir.idleT);
  if (!sym.on && !sym.ending) symDir.idleT = setTimeout(() => { if (!sym.on && !sym.ending) symDirClose(); symDirUi(); }, 5 * 60000);
}
// qualcosa è cambiato nel simposio: si manda al massimo 4 volte al secondo
function symLiveKick() {
  if (!symDir.on || symDir.timer) return;
  symDir.timer = setTimeout(symDirSync, 250);
}

/* ---------- il pulsante e il riquadro ---------- */
function symDirUi() {
  const b = symEl('symLiveBtn'); if (!b) return;
  const shown = sym.open && !symEl('symLive').hidden && (sym.on || sym.ending || sym.log.length > 0);
  b.hidden = !shown && !symDir.on;
  b.classList.toggle('on', symDir.on && symDir.ok);
  b.innerHTML = symDir.on ? `<span>${symDir.ok ? 'In diretta' : 'Diretta…'}${symDir.ok && symDir.viewers ? ` · 👁 ${symDir.viewers}` : ''}</span>` : '📡 <span>Diretta</span>';
  b.title = symDir.on ? `Diretta attiva${symDir.viewers ? `: ${symDir.viewers} ${symDir.viewers === 1 ? 'persona guarda' : 'persone guardano'}` : ''}. Tocca per il link.` : 'Diretta: un link per far seguire il simposio ad altri mentre accade';
  const pop = symEl('symLivePop'); if (!pop || pop.hidden) return;
  symEl('symLiveState').textContent = !symDir.on ? '📡 Diretta spenta' : symDir.ok ? `🔴 In diretta · 👁 ${symDir.viewers} ${symDir.viewers === 1 ? 'spettatore' : 'spettatori'}` : symDir.err ? '⚠️ Diretta non collegata' : '📡 Collegamento alla diretta…';
  symEl('symLiveHint').textContent = symDir.err && !symDir.ok ? `Problema: ${symDir.err}.`
    : 'Chi apre il link vede il simposio mentre accade: titolo, esperti e ogni intervento appena viene detto, anche se entra a metà. Può solo guardare. Lo stesso link vale anche per i prossimi simposi.';
  symEl('symLiveUrl').value = symDirLink();
  symEl('symLiveToggle').textContent = symDir.on ? '⏹ Interrompi la diretta' : '📡 Riprendi la diretta';
  symEl('symLiveShare').hidden = !navigator.share;
  symEl('symLiveOpen').hidden = !!window.KAIROS_APP;   // nell'app Android aprirebbe la pagina al posto del simposio
}
function symDirPop(open = symEl('symLivePop').hidden) {
  symEl('symLivePop').hidden = !open; symEl('symLiveBtn').setAttribute('aria-expanded', String(open));
  if (open) { try { symVoicePop(false); } catch {} symDirUi(); }
}
function symDirStart(fresh) {
  if (!proxyBase()) { toast('Per la diretta serve il server delle chiavi: Impostazioni → Server delle chiavi.'); return; }
  if (fresh || !symDir.id) { symDirClose(); symDir.id = symDirRand(12); symDir.k = symDirRand(28); symDir.t0 = 0; }
  symDir.on = true; symDir.err = ''; symDir.fails = 0; symDirSave();
  symDir.t0 = sym.t0 || 0;
  symDirOpen(); symLiveKick(); symDirUi();
}
function symDirStop() {
  symDir.on = false; symDirSave(); symDirClose(); symDirUi();
  toast('⏹ Diretta interrotta: chi guarda vede l\'ultimo stato. Il link torna a funzionare se la riprendi.');
}
async function symDirCopy() {
  const url = symDirLink(); if (!url) return;
  try { await navigator.clipboard.writeText(url); toast('📋 Link della diretta copiato: incollalo in un messaggio.'); }
  catch { const i = symEl('symLiveUrl'); i.focus(); i.select(); toast('Seleziona il link e copialo.'); }
}
async function symDirShare() {
  const url = symDirLink(); if (!url) return;
  try { await navigator.share({ title: `Simposio in diretta${sym.title ? ': ' + sym.title : ''}`, text: `Segui in diretta il simposio di Kairos${sym.title ? ` «${sym.title}»` : ''}:`, url }); } catch {}
}
function symDirInit() {
  const b = symEl('symLiveBtn'); if (!b) return;
  b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (!symDir.on) { symDirStart(false); symDirPop(true); toast('📡 Diretta avviata: condividi il link.'); return; }
    symDirPop();
  });
  symEl('symLivePop').addEventListener('click', (ev) => ev.stopPropagation());
  document.addEventListener('click', () => { if (!symEl('symLivePop').hidden) symDirPop(false); });
  symEl('symLiveCopy').addEventListener('click', symDirCopy);
  symEl('symLiveShare').addEventListener('click', symDirShare);
  symEl('symLiveOpen').addEventListener('click', () => { const u = symDirLink(); if (u) window.open(u, '_blank', 'noopener'); });
  symEl('symLiveToggle').addEventListener('click', () => symDir.on ? symDirStop() : symDirStart(false));
  symEl('symLiveNew').addEventListener('click', () => {
    if (!confirm('Creare un link nuovo? Il link di adesso smette di funzionare.')) return;
    symDirStart(true); toast('🔄 Nuovo link della diretta pronto.');
  });
  symEl('symLiveUrl').addEventListener('focus', (ev) => ev.target.select());
  // il pulsante compare con il simposio: si aggiorna con gli altri pulsanti
  const prev = symButtons;
  symButtons = function () { prev(); symDirUi(); };
  // l'app torna in primo piano o la rete torna: si ricollega se serve
  addEventListener('online', () => { if (symDir.on && !symDir.ws && symDirWanted()) symDirOpen(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && symDir.on && !symDir.ws && symDirWanted()) symDirOpen(); });
}
symDirInit();
