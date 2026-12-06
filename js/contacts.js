/* Kairos — Rubrica di Kairos.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- rubrica di Kairos: "chiama mamma" ----------
   Una pagina web non può leggere la rubrica del telefono da sola: i contatti si importano una volta (Impostazioni → Assistente)
   dalla rubrica di Android (si scelgono tutti insieme), da un file .vcf (anche da iPhone: Contatti → Esporta) o da Google Contatti.
   Restano solo in questo browser e non vengono mai mandati al modello: Kairos cerca il nome qui e apre il telefono con il numero
   (su Android si apre il tastierino già composto e basta toccare la cornetta: le app web non possono avviare la chiamata da sole). */
let contacts = store.get('kairos.contacts', []);   // [{ n, tel: [{ v, t }], nick }]
const saveContacts = (list, how) => {
  const map = new Map(contacts.map(c => [normName(c.n), c]));
  for (const c of list) { if (!c.n || !c.tel?.length) continue; const k = normName(c.n), o = map.get(k); if (o) { for (const t of c.tel) if (!o.tel.some(x => telOf(x.v) === telOf(t.v))) o.tel.push(t); if (c.nick) o.nick = c.nick; } else map.set(k, c); }
  contacts = [...map.values()].sort((a, b) => a.n.localeCompare(b.n, 'it'));
  store.set('kairos.contacts', contacts); contactsInfo();
  toast(`📇 ${list.length} contatti importati ${how} (${contacts.length} in tutto).`);
};
function parseVcf(txt) {
  const out = [];
  for (const card of String(txt).replace(/\r?\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1)) {
    const c = { n: '', tel: [], nick: '' };
    for (const line of card.split(/\r?\n/)) {
      const m = /^(?:item\d+\.)?([A-Z-]+)((?:;[^:]*)?):(.*)$/i.exec(line); if (!m) continue;
      const k = m[1].toUpperCase(), par = m[2].toUpperCase(), v = m[3].replace(/\\,/g, ',').replace(/\;/g, ';').trim();
      if (k === 'FN') c.n = v;
      else if (k === 'N' && !c.n) c.n = v.split(';').slice(0, 2).reverse().filter(Boolean).join(' ');
      else if (k === 'NICKNAME') c.nick = v;
      else if (k === 'TEL' && telOf(v)) c.tel.push({ v: v.replace(/^tel:/i, ''), t: /CELL|MOBILE|IPHONE/.test(par) ? 'cellulare' : /HOME/.test(par) ? 'casa' : /WORK/.test(par) ? 'lavoro' : '' });
    }
    if (c.n && c.tel.length) out.push(c);
  }
  return out;
}
async function importPicker() {
  if (!navigator.contacts?.select) throw new Error('questo browser non apre la rubrica (funziona con Chrome su Android): usa il file .vcf');
  const list = await navigator.contacts.select(['name', 'tel'], { multiple: true });
  saveContacts(list.map(c => ({ n: (c.name || [])[0] || '', tel: (c.tel || []).map(v => ({ v, t: '' })) })), 'dalla rubrica');
}
async function importGoogle() {
  if (!gcalOn()) throw new Error('inserisci prima il Client ID di Google qui sopra');
  await loadGis();
  const tok = await new Promise((res, rej) => google.accounts.oauth2.initTokenClient({ client_id: S.gClientId.trim(), scope: 'https://www.googleapis.com/auth/contacts.readonly',
    callback: (r) => r.error ? rej(new Error(r.error)) : res(r.access_token), error_callback: (e) => rej(new Error(e?.message || 'annullato')) }).requestAccessToken());
  const list = []; let page = '';
  for (let i = 0; i < 10; i++) {
    const r = await netFetch(`https://people.googleapis.com/v1/people/me/connections?personFields=names,nicknames,phoneNumbers&pageSize=1000${page ? '&pageToken=' + page : ''}`, { headers: { authorization: 'Bearer ' + tok } });
    const d = await r.json(); if (!r.ok) throw new Error(d.error?.message || 'Google ' + r.status);
    for (const p of d.connections || []) list.push({ n: p.names?.[0]?.displayName || '', nick: p.nicknames?.[0]?.value || '', tel: (p.phoneNumbers || []).map(x => ({ v: x.value, t: /mobile/i.test(x.type) ? 'cellulare' : x.formattedType || '' })) });
    if (!(page = d.nextPageToken)) break;
  }
  saveContacts(list.filter(c => c.n && c.tel.length), 'da Google');
}
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
// trova il contatto dal nome detto a voce (anche con piccoli errori di trascrizione): i migliori prima
function findContact(who) {
  const q = normName(who).replace(/^(?:il |la |lo |l |mio |mia |a |ad )+/, '').replace(/\b(?:sul cellulare|al cellulare|a casa|al lavoro|in ufficio)$/, '').trim();
  if (!q || !contacts.length) return [];
  const qw = q.split(' ');
  const score = (c) => {
    const n = normName(c.n), nk = normName(c.nick || ''), w = n.split(' ');
    if (n === q || nk === q) return 100;
    if (qw.every(x => w.includes(x))) return 90 - w.length;
    if (w[0] === qw[0] && qw.length === 1) return 80 - w.length;
    if (qw.every(x => w.some(y => y.startsWith(x) && x.length >= 3))) return 70;
    if (qw.every(x => w.some(y => x.length >= 4 && lev(x, y) <= 1))) return 60;
    if (q.length >= 4 && n.includes(q)) return 50;
    return 0;
  };
  const r = contacts.map(c => [score(c), c]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return r.length ? r.filter(x => x[0] === r[0][0]).map(x => x[1]).slice(0, 4) : [];
}
const bestTel = (c, pref) => (c.tel.find(t => pref && t.t === pref) || c.tel.find(t => t.t === 'cellulare') || c.tel[0]).v;
function contactsInfo() {
  const o = $('contactsOut'); if (!o) return;
  o.textContent = contacts.length ? `${contacts.length} contatti in Kairos (solo in questo browser, mai mandati al modello). Di' "chiama Marco", "telefona alla mamma", "scrivi a Giulia su WhatsApp…".` : 'Nessun contatto importato: "chiama mamma" funziona dopo averli importati (una volta sola).';
}
function musicErr(msg) { return llmErr(msg, 'music'); }
async function recordMusic(secs) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw musicErr('Questo browser non permette di registrare l\'audio.');
  abortListening(); bargeDisarm('ascolto musica');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (err) {
    throw musicErr(/NotAllowed|Security/.test(err.name) ? 'Non ho il permesso di usare il microfono: abilitalo nelle impostazioni del browser.'
      : 'Non riesco ad aprire il microfono (' + (err.name || err.message) + ').');
  }
  let lvlTimer = 0, src = null;
  try {
    // le "orecchie" pulsano con la musica
    ensureAudio();
    if (actx) {
      const an = actx.createAnalyser(); an.fftSize = 512; src = actx.createMediaStreamSource(stream); src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      lvlTimer = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let q = 0; for (let k = 0; k < buf.length; k++) { const v = (buf[k] - 128) / 128; q += v * v; }
        micLvl.v = Math.max(micLvl.v, clamp(Math.sqrt(q / buf.length) * 6, 0, 1));
      }, 60);
    }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined), parts = [];
    mr.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const stopped = new Promise(r => mr.onstop = r);
    mr.start();
    dbg('musica', `ascolto ${secs} s`, mr.mimeType);
    await new Promise(r => setTimeout(r, secs * 1000));
    if (mr.state !== 'inactive') mr.stop();
    await stopped;
    const type = mr.mimeType || mime || 'audio/webm';
    const blob = new Blob(parts, { type });
    dbg('musica', 'registrazione pronta', { kb: Math.round(blob.size / 1024), type });
    if (blob.size < 2000) throw musicErr('Il microfono non ha registrato niente.');
    return { blob, ext: /mp4/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm' };
  } finally {
    clearInterval(lvlTimer); try { src?.disconnect(); } catch {}
    stream.getTracks().forEach(t => t.stop());   // il microfono si chiude subito
  }
}
async function identifyMusic(rec) {
  const fd = new FormData();
  if (S.auddKey.trim()) fd.append('api_token', S.auddKey.trim());   // senza: la mette il server delle chiavi
  fd.append('file', rec.blob, 'musica.' + rec.ext);
  fd.append('return', 'spotify,apple_music');
  let res;
  try { res = await apiFetch('https://api.audd.io/', { method: 'POST', body: fd }); }
  catch { throw musicErr('Non riesco a contattare il servizio di riconoscimento musicale (rete assente?).'); }
  const d = parseJ(await res.text().catch(() => '')) || {};
  bump('audd', 'richieste');
  if (!res.ok || d.status === 'error') {
    const m = d.error?.error_message || res.statusText || 'errore ' + res.status;
    usageErr('audd', `${d.error?.error_code || res.status}: ${m}`);
    dbg('musica', 'errore AudD', d.error || res.status);
    throw musicErr(/token|api_token|unauthori|900|901/i.test(m + (d.error?.error_code || '')) ? 'La chiave di AudD non è valida o ha finito le richieste.' : 'Il riconoscimento musicale non ha funzionato: ' + m);
  }
  const r = d.result;
  bump('audd', r ? 'riconosciute' : 'non riconosciute');
  if (!r) return null;
  const link = r.song_link || r.spotify?.external_urls?.spotify || r.apple_music?.url || '';
  return { title: r.title || '', artist: r.artist || '', album: r.album || '', year: String(r.release_date || '').slice(0, 4), link };
}
