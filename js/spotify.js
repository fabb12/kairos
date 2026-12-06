/* Kairos — Controllo di Spotify.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- controllo di Spotify ----------
   "pausa", "avanti", "prossima canzone", "canzone precedente", "riprendi la musica", "volume della musica al 30",
   "riproduzione casuale", "ripeti questa canzone", "che canzone è?" (se Spotify sta suonando) e "metti i Queen"
   direttamente sul dispositivo in cui Spotify è aperto (telefono, computer, cassa), senza aprire l'app.
   Usa la Web API di Spotify: serve Spotify Premium e un Client ID gratuito (developer.spotify.com), collegato
   una volta in Impostazioni → Assistente (accesso con PKCE: nessun segreto nell'app, il collegamento si rinnova da solo).
   Senza collegamento i comandi lo dicono; "metti …" continua ad aprire l'app con la ricerca pronta. */
const SP_SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
const sp = { tok: store.get('kairos.sptok', null) };
const spOn = () => !!(S.spClientId || '').trim();
const spLinked = () => spOn() && !!sp.tok?.refresh;
const spRedirect = () => location.origin + location.pathname.replace(/index\.html$/, '');
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function spConnect() {
  if (!spOn()) throw new Error('manca il Client ID di Spotify');
  const ver = b64url(crypto.getRandomValues(new Uint8Array(48))), state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  const chal = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
  sessionStorage.setItem('kairos.spAuth', JSON.stringify({ ver, state }));
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: S.spClientId.trim(), response_type: 'code', redirect_uri: spRedirect(),
    code_challenge_method: 'S256', code_challenge: chal, scope: SP_SCOPES, state }).toString();
}
async function spToken(params) {
  const r = await netFetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: S.spClientId.trim(), ...params }).toString() });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error_description || d.error || 'Spotify ' + r.status);
  sp.tok = { t: d.access_token, exp: Date.now() + (+d.expires_in || 3600) * 1000, refresh: d.refresh_token || sp.tok?.refresh };
  store.set('kairos.sptok', sp.tok); spInfo();
}
// ritorno dalla pagina di Spotify con ?code=…
async function spReturn() {
  const u = new URL(location.href), code = u.searchParams.get('code'), st = u.searchParams.get('state'), err = u.searchParams.get('error');
  const saved = JSON.parse(sessionStorage.getItem('kairos.spAuth') || 'null');
  if (!saved || (!code && !err) || st !== saved.state) return;
  sessionStorage.removeItem('kairos.spAuth');
  window.history.replaceState(null, '', spRedirect() + u.hash);
  if (err) { toast('Spotify: collegamento annullato (' + err + ').'); return; }
  try { await spToken({ grant_type: 'authorization_code', code, redirect_uri: spRedirect(), code_verifier: saved.ver }); toast('🎵 Spotify collegato: ora puoi dirmi "pausa", "avanti", "metti…"'); }
  catch (e) { toast('Spotify: ' + e.message); }
}
function spErr(msg, code) { const e = new Error(msg); e.code = code; return e; }
async function spApi(path, opt = {}) {
  if (!spLinked()) throw spErr('Spotify non è collegato', 'link');
  if (!sp.tok.t || sp.tok.exp < Date.now() + 30000) await spToken({ grant_type: 'refresh_token', refresh_token: sp.tok.refresh }).catch(e => { if (/invalid_grant|revoked/i.test(e.message)) { sp.tok = null; store.set('kairos.sptok', null); spInfo(); throw spErr('il collegamento a Spotify è scaduto', 'link'); } throw e; });
  const r = await netFetch('https://api.spotify.com/v1/' + path, { ...opt, headers: { authorization: 'Bearer ' + sp.tok.t, ...(opt.body ? { 'content-type': 'application/json' } : {}) }, signal: AbortSignal.timeout?.(8000) });
  if (r.status === 204 || r.status === 202) return null;
  const d = await r.json().catch(() => null);
  if (r.ok) return d;
  const reason = d?.error?.reason || '', m = d?.error?.message || 'errore ' + r.status;
  if (r.status === 401) { sp.tok.exp = 0; store.set('kairos.sptok', sp.tok); throw spErr('Spotify ha rifiutato l\'accesso: ricollegalo', 'link'); }
  if (r.status === 404 || reason === 'NO_ACTIVE_DEVICE') throw spErr('nessun dispositivo Spotify attivo', 'device');
  if (reason === 'PREMIUM_REQUIRED' || /premium/i.test(m)) throw spErr('per comandare Spotify serve un account Premium', 'premium');
  if (r.status === 403 && /restriction|disallow/i.test(m + reason)) throw spErr('Spotify non permette questo comando adesso', 'denied');
  throw spErr('Spotify: ' + m, 'other');
}
// senza dispositivo attivo: usiamo l'ultimo disponibile (es. l'app aperta in background)
async function spWithDevice(fn) {
  try { return await fn(''); }
  catch (e) {
    if (e.code !== 'device') throw e;
    const d = await spApi('me/player/devices'), dev = (d?.devices || []).find(x => !x.is_restricted);
    if (!dev) throw e;
    dbg('spotify', 'uso il dispositivo', dev.name);
    return fn(dev.id);
  }
}
const dq = (id) => id ? '?device_id=' + enc(id) : '';
const dq2 = (id) => id ? '&device_id=' + enc(id) : '';
async function spNow() {
  const d = await spApi('me/player?additional_types=episode');
  if (!d?.item) return null;
  return { playing: d.is_playing, title: d.item.name, artist: (d.item.artists || []).map(x => x.name).join(', ') || d.item.show?.name || '', album: d.item.album?.name || '', device: d.device?.name || '', volume: d.device?.volume_percent, shuffle: d.shuffle_state, repeat: d.repeat_state };
}
// cosa mettere: brano (con il resto dell'album dopo), artista o playlist, secondo cosa somiglia di più alla richiesta
async function spFind(q) {
  const d = await spApi('search?type=track,artist,playlist&limit=3&market=from_token&q=' + enc(q));
  const nq = normName(q), words = nq.split(' ').filter(w => w.length > 2);
  const cover = (s) => { const n = ' ' + normName(s) + ' '; return words.length ? words.filter(w => n.includes(' ' + w + ' ') || n.includes(w)).length / words.length : 0; };
  const tr = (d?.tracks?.items || [])[0], ar = (d?.artists?.items || [])[0], pl = (d?.playlists?.items || []).filter(Boolean)[0];
  if (ar && normName(ar.name) === nq.replace(/^(?:i |gli |le |la |il |lo )/, '')) return { body: { context_uri: ar.uri }, what: ar.name };
  if (/\b(playlist|musica|canzoni|brani|hit|successi|rilassante|per studiare|da ballare|anni)\b/.test(nq) && pl) return { body: { context_uri: pl.uri }, what: pl.name };
  if (tr && cover(tr.name + ' ' + tr.artists.map(a => a.name).join(' ')) >= .5) return { body: tr.album?.uri ? { context_uri: tr.album.uri, offset: { uri: tr.uri } } : { uris: [tr.uri] }, what: `${tr.name} di ${tr.artists[0]?.name}` };
  if (ar && cover(ar.name) >= .5) return { body: { context_uri: ar.uri }, what: ar.name };
  if (pl) return { body: { context_uri: pl.uri }, what: pl.name };
  if (tr) return { body: { uris: [tr.uri] }, what: `${tr.name} di ${tr.artists[0]?.name}` };
  return null;
}
async function spPlay(q) {
  const f = await spFind(q);
  if (!f) throw spErr(`su Spotify non ho trovato “${q}”`, 'notfound');
  await spWithDevice(id => spApi('me/player/play' + dq(id), { method: 'PUT', body: JSON.stringify(f.body) }));
  return f.what;
}
// esegue un comando; restituisce la frase da mostrare
async function spCmd(c) {
  const vol = async (v) => { const n = await spNow().catch(() => null); const cur = n?.volume ?? 50;
    const to = Math.round(clamp(typeof v === 'string' && /^[+-]/.test(v) ? cur + +v : +v, 0, 100));
    await spWithDevice(id => spApi(`me/player/volume?volume_percent=${to}` + dq2(id), { method: 'PUT' })); return `🔊 Volume di Spotify al ${to}%`; };
  switch (c.cmd) {
    case 'pausa': await spWithDevice(id => spApi('me/player/pause' + dq(id), { method: 'PUT' })); return '⏸ Pausa';
    case 'play': await spWithDevice(id => spApi('me/player/play' + dq(id), { method: 'PUT' })); return '▶ Riprendo';
    case 'avanti': await spWithDevice(id => spApi('me/player/next' + dq(id), { method: 'POST' })); return '⏭ Prossima canzone';
    case 'indietro': await spWithDevice(id => spApi('me/player/previous' + dq(id), { method: 'POST' })); return '⏮ Canzone precedente';
    case 'ricomincia': await spWithDevice(id => spApi('me/player/seek?position_ms=0' + dq2(id), { method: 'PUT' })); return '⏮ Da capo';
    case 'volume': return vol(c.arg);
    case 'casuale': { const on = c.arg !== 'off'; await spWithDevice(id => spApi(`me/player/shuffle?state=${on}` + dq2(id), { method: 'PUT' })); return on ? '🔀 Riproduzione casuale' : '➡ Riproduzione in ordine'; }
    case 'ripeti': { const st = c.arg === 'off' ? 'off' : c.arg === 'tutto' ? 'context' : 'track'; await spWithDevice(id => spApi(`me/player/repeat?state=${st}` + dq2(id), { method: 'PUT' })); return st === 'off' ? '➡ Ripetizione tolta' : st === 'track' ? '🔂 Ripeto questa canzone' : '🔁 Ripeto tutto'; }
    case 'metti': return '🎵 ' + await spPlay(c.arg);
    case 'info': { const n = await spNow(); return n ? `${n.playing ? '♪' : '⏸'} ${n.title} — ${n.artist}` : 'Spotify non sta suonando niente'; }
  }
  throw spErr('comando sconosciuto', 'other');
}
// "pausa", "avanti", "prossima canzone"…: solo frasi brevi che sono chiaramente un comando per la musica
const SP_MUS = String.raw`(?:la |il |questa |questo )?(?:musica|canzone|brano|traccia|pezzo|spotify|riproduzione|playlist|album)`;
const SP_RX = [
  ['pausa', new RegExp(String.raw`^(?:metti(?:la)? in |fai )?pausa(?: ${SP_MUS})?$|^(?:metti in pausa|pausa) ${SP_MUS}$|^(?:ferma|fermami|stoppa|stop|blocca|spegni|interrompi|zittisci) ${SP_MUS}$|^stop musica$`)],
  ['play', new RegExp(String.raw`^(?:riprendi|continua|fai ripartire|rimetti|riattiva|fai partire|play|avvia|accendi) ${SP_MUS}$|^(?:togli (?:la )?pausa|play|riprendi)$`)],
  ['avanti', new RegExp(String.raw`^(?:avanti|salta|skip|next|prossima|successiva|la prossima|la successiva)$|^(?:avanti|salta|skippa|cambia|passa)(?: (?:questa|la|il|questo))? (?:canzone|brano|traccia|pezzo)$|^(?:metti |passa (?:al|alla) |vai (?:al|alla) )?(?:la |il )?(?:prossima|successiva|prossimo|successivo|canzone successiva|brano successivo) ?(?:canzone|brano|traccia|pezzo)?$`)],
  ['indietro', new RegExp(String.raw`^(?:indietro|precedente|torna indietro|quella di prima|la precedente)$|^(?:metti |torna (?:al|alla) |vai (?:al|alla) |rimetti )?(?:la |il |quella |quello )?(?:canzone |brano |traccia |pezzo )?(?:precedente|di prima)$`)],
  ['ricomincia', new RegExp(String.raw`^(?:ricomincia|riparti|rimetti) (?:da capo|dall'inizio|${SP_MUS} da capo|${SP_MUS} dall'inizio)$|^(?:ricomincia|riavvia) ${SP_MUS}$`)],
  ['casuale', /^(?:attiva|metti|accendi) (?:la )?(?:riproduzione )?(?:casuale|shuffle)$|^(?:riproduzione casuale|shuffle)$/],
  ['casuale-off', /^(?:disattiva|togli|spegni) (?:la )?(?:riproduzione )?(?:casuale|shuffle)$/],
  ['ripeti', /^(?:ripeti|metti in loop|loop)(?: (?:questa|la) (?:canzone|brano|traccia))?$/],
  ['ripeti-off', /^(?:togli|disattiva) (?:la )?(?:ripetizione|loop)$/]
];
function detectSpotify(text) {
  const t = cmdText(text).replace(/[?!.…,]+/g, ' ').replace(/^(?:ok |okay |dai |ehi |allora |adesso |ora |puoi |potresti |mi )+/, '').replace(/\s+(?:grazie|subito|adesso|ora|per piacere|su spotify)$/g, '').replace(/\s+/g, ' ').trim();
  // "musica", "canzone", "volume"… nella frase: è di sicuro un comando per la musica (anche senza Spotify collegato)
  const explicit = /\b(?:musica|canzone|brano|traccia|pezzo|spotify|playlist|album|volume|casuale|shuffle|loop)\b/.test(t);
  for (const [k, rx] of SP_RX) if (rx.test(t)) { const [cmd, arg] = k.split('-'); return { cmd, arg: arg || '', explicit }; }
  let m = /^(?:alza|abbassa)(?: (?:un po'?|di poco|molto))? (?:il )?volume (?:della musica|di spotify|della canzone)$/.exec(t);
  if (m) return { explicit: true, cmd: 'volume', arg: /^alza/.test(t) ? (/molto/.test(t) ? '+30' : '+15') : (/molto/.test(t) ? '-30' : '-15') };
  m = /^(?:metti |imposta )?(?:il )?volume (?:della musica |di spotify )?(?:al |a )(\d{1,3})(?: per cento|%)?$/.exec(t);
  if (m) return { explicit: true, cmd: 'volume', arg: m[1] };
  return null;
}
const SP_TAG = /^\[\s*spotify\s*[:=]\s*([^\]|]+?)\s*(?:\|\s*([^\]]*?)\s*)?\]$/i;
function spOfTag(whole) {
  const m = SP_TAG.exec(whole); if (!m) return null;
  const k = normName(m[1]), arg = (m[2] || '').trim();
  const map = { pausa: 'pausa', pause: 'pausa', stop: 'pausa', play: 'play', riprendi: 'play', avanti: 'avanti', next: 'avanti', prossima: 'avanti', indietro: 'indietro', precedente: 'indietro', previous: 'indietro',
    ricomincia: 'ricomincia', volume: 'volume', casuale: 'casuale', shuffle: 'casuale', ripeti: 'ripeti', repeat: 'ripeti', metti: 'metti', cerca: 'metti', info: 'info' };
  const kk = k.split(' ')[0];
  return map[kk] ? { cmd: map[kk], arg: /^(?:off|no|spento|spegni|disattiva)$/i.test(arg) ? 'off' : arg } : null;
}
// in un turno: esegue e risponde subito, senza passare dal modello (la musica non deve aspettare)
async function spQuick(c, text) {
  youSaid.textContent = '“' + text + '”'; input.value = '';
  activity();
  const say = (emo, line, speak) => { setMood(emo, { temp: 1800, i: .7 }); showBubble(line); return speak && S.tts ? speakSegments([{ emo, i: .7, text: line }], { raw: true }) : Promise.resolve(); };
  if (!spLinked()) {
    await say('imbarazzato', spOn() ? 'Collega Spotify in Impostazioni → Assistente e poi lo comando io.' : 'Per comandare Spotify devo collegarmi al tuo account: trovi tutto in Impostazioni → Assistente.', true);
    return;
  }
  try {
    const msg = await spCmd(c);
    dbg('spotify', c.cmd, msg);
    toast(msg); say(c.cmd === 'pausa' ? 'sereno' : 'felice', msg.replace(/^\S+\s/, ''), false);
    if (c.cmd === 'avanti' || c.cmd === 'indietro' || c.cmd === 'metti') setTimeout(async () => { const n = await spNow().catch(() => null); if (n?.title) toast(`♪ ${n.title} — ${n.artist}`); }, 1200);
  } catch (e) {
    warn('spotify', 'comando non riuscito', e.message);
    if (e.code === 'device') { launchApp({ app: 'Spotify' }); await say('perplesso', 'Spotify non è aperto su nessun dispositivo: lo apro, poi riprova.', true); }
    else await say('imbarazzato', e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.', true);
  }
}
function spInfo() {
  const o = $('spOut'); if (!o) return;
  o.className = 'hint ' + (spLinked() ? 'ok' : '');
  o.textContent = spLinked() ? 'Collegato: di\' "pausa", "avanti", "canzone precedente", "riprendi la musica", "volume della musica al 30", "metti i Queen".'
    : spOn() ? 'Client ID inserito: tocca "Collega Spotify".' : `Indirizzo di reindirizzamento da registrare nella tua app Spotify: ${spRedirect()}`;
}
const SP_RULE = () => spLinked() ? `SPOTIFY: sei collegato allo Spotify dell'utente e puoi comandarlo con [spotify:pausa], [spotify:play], [spotify:avanti], [spotify:indietro], [spotify:ricomincia], ` +
  `[spotify:volume|50] (o |+10 / |-10), [spotify:casuale|on/off], [spotify:ripeti|on/off], [spotify:info] (cosa sta suonando) e [spotify:metti|COSA] per far partire brani, artisti o playlist direttamente. ` +
  `Usali al posto di [musica:…] e conferma con poche parole.\n` : '';
