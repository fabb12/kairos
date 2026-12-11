/* Kairos — Immagini online, fotocamera e osservazione a intervalli.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- immagini cercate online ----------
   "mostrami la Torre Eiffel", "fammi vedere una foto di un panda": l'immagine viene cercata su Wikipedia,
   poi su Wikimedia Commons e infine su Openverse (nessuna chiave richiesta) e mostrata da sola a tutto schermo.
   Copertine e locandine ("fammi vedere la locandina di Inception") si cercano dal server delle chiavi (iTunes, Deezer e
   Wikipedia con le immagini non libere), poi su iTunes e Wikipedia direttamente dal browser.
   "ok, l'ho vista", "toglila" o un tocco la chiudono. Il modello può chiederne una con il tag [immagine:soggetto]. */
const imgView = $('imgView'), imgViewImg = $('imgViewImg'), imgCredit = $('imgCredit');
let imgShown = false;
const IMG_WORD = String.raw`(?:immagin[ei]|foto(?:grafi[ae])?|figur[ae]|disegn[oi]|ritratt[oi]|copertin[ae]|locandin[ae]|poster|cover|picture|image|pic)`;
const IMG_RX = [
  // con la parola immagine/foto: "mostrami/cercami/trovami una foto di X", "voglio vedere un'immagine del X"
  new RegExp(String.raw`(?:mostr\w*|fa(?:mmi|i|mmelo)? vedere|vedere|cerc\w*|trov\w*|apri|metti)\s+(?:mi\s+)?(?:un[ao]?\s+|un'|l'|la\s+|le\s+|delle\s+|qualche\s+|altr[ae]\s+)*` + IMG_WORD + String.raw`\s+(?:di\s+|del\s+|dello\s+|della\s+|dei\s+|degli\s+|delle\s+|dell'|d')?(.+)`, 'i'),
  // senza: "mostrami la Torre Eiffel", "fammi vedere un koala" (ma non "fammi vedere come balli")
  /(?:^|\b)(?:mostrami|mostrarmi|mostraci|fammi vedere|farmi vedere|facci vedere|voglio vedere|fai vedere|fammela vedere|fammelo vedere)\s+(?!come\b|cosa\b|che\b|se\b|quanto\b|quando\b|dove\b|chi\b|perch)(.+)/i
];
function detectImage(text) {
  const t = cmdText(text);
  for (const re of IMG_RX) {
    const m = re.exec(t); if (!m) continue;
    let q = cleanImgQuery(m[1]);
    // "la copertina di…", "la locandina del film…": la parola resta nella ricerca, così si cercano le copertine
    const cw = COVER_RX.exec(m[0]);
    if (q && cw && !COVER_RX.test(q)) q = cw[1].toLowerCase() + ' ' + q;
    if (q) return q;
  }
  return null;
}
/* ---------- copertine e locandine ----------
   Le locandine dei film e le copertine di album e libri non sono immagini libere: Wikipedia e Commons di solito
   non le danno. Si cercano nell'archivio di iTunes (dal server delle chiavi, o direttamente se il browser può),
   poi su Wikipedia includendo le immagini non libere. */
const COVER_RX = /\b(copertin[ae]|locandin[ae]|poster|cover)\b/i;
function coverOf(q) {
  if (!COVER_RX.test(q)) return null;
  const t = q.toLowerCase();
  const media = /\b(album|disco|cd|vinile|canzone|singolo|ep)\b/.test(t) ? 'music' : /\b(libro|romanzo|fumetto|manga)\b/.test(t) ? 'ebook'
    : /\bserie\b/.test(t) ? 'tv' : /\b(film|locandin\w*|poster)\b/.test(t) ? 'movie' : '';
  let term = t.replace(COVER_RX, ' ').replace(/^\s*(?:di|del|dello|della|dei|degli|delle|dell'|d')\s*/, ' ')
    .replace(/\b(?:del|dello|della|dell'|di|il|lo|la|l'|un|uno|una)?\s*(?:film|album|disco|cd|vinile|libro|romanzo|fumetto|manga|serie(?: tv)?|canzone|singolo)\b/g, ' ')
    .replace(/^\s*(?:di|del|dello|della|dei|degli|delle|dell'|d')\s*/, '').replace(/\s+/g, ' ').trim();
  // "Abbey Road dei Beatles" → "abbey road beatles" (solo per la musica: "Il signore degli anelli" resta intero)
  if (media === 'music') term = term.replace(/\b(?:dei|degli|delle|di|del|della|dello)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return term ? { term, media } : null;
}
const FRESH_IMG_RX = /\b(ultim[oaie]|nuov[oaie]|recent\w*|attual\w*|in uscita|appena uscit\w*|di quest'anno)\b/i;
async function coverImages(c) {
  const toImg = (x) => ({ url: x.url, credit: `Copertina · ${x.title}${x.by ? ' · ' + x.by : ''}${x.year ? ' (' + x.year + ')' : ''}` });
  if (proxyBase()) {
    try {
      const r = await apiFetch(proxyBase() + '/cover?q=' + encodeURIComponent(c.term) + '&media=' + c.media, { headers: S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {}, signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
      if (r.ok) { const d = await r.json(); if (d.results?.length) return d.results.map(toImg); }
    } catch (err) { warn('img', 'copertine dal server non disponibili', err.message); }
  }
  // senza server (o con un server vecchio): iTunes direttamente, se il browser lo permette
  const ent = { movie: 'media=movie&entity=movie', music: 'media=music&entity=album', ebook: 'media=ebook&entity=ebook', tv: 'media=tvShow&entity=tvSeason' }[c.media] || 'media=movie&entity=movie';
  const d = await imgFetch(`https://itunes.apple.com/search?term=${encodeURIComponent(c.term)}&country=IT&${ent}&limit=4`);
  return (d.results || []).filter(x => x.artworkUrl100).map(x => toImg({ url: x.artworkUrl100.replace(/\/\d+x\d+(bb)?\.(jpg|png)$/i, '/1000x1000bb.$2'), title: x.trackName || x.collectionName || '', by: x.artistName || '', year: (x.releaseDate || '').slice(0, 4) }));
}
function cleanImgQuery(q) {
  return (q || '').replace(/[?!.…]+$/, '').replace(/\b(per favore|grazie|su internet|online|in rete|dal web|sul web|adesso|ora)\b/g, ' ')
    .replace(/^(?:il|lo|la|i|gli|le|un|uno|una|l'|un')\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
// "ok, l'ho vista", "toglila", "chiudi": hide = la chiude; only = la frase non chiede altro (niente modello)
function imageDismiss(text) {
  const t = cmdText(text).replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
  const strong = /\b(l'?ho vist[oa]|l'abbiamo vist[oa]|vist[oa]|togli\w*|chiud\w*|nascond\w*|lev\w*|rimuov\w*|basta (cos[iì]|immagin\w*|foto)|via l'immagine)\b/.test(t);
  const soft = /^(ok|okay|va bene|bene|perfetto|fatto|grazie|bella|carina|basta|via|ottimo|capito|si|sì)( (ok|grazie|basta|cos[iì]|bella|carina|fatto|va bene|perfetto))*$/.test(t);
  return { hide: strong || soft, only: soft || (strong && t.split(' ').length <= 6 && !detectImage(text)) };
}
const imgFetch = (u) => apiFetch(u, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
async function wikiImages(lang, q, any) {
  // any: anche le immagini non libere (locandine, copertine), che Wikipedia altrimenti non restituisce
  const d = await imgFetch(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=pageimages&piprop=thumbnail&pithumbsize=1280${any ? '&pilicense=any' : ''}`);
  const pages = Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).filter(p => p.thumbnail?.source);
  // prima le fotografie, poi loghi, mappe e disegni (SVG)
  pages.sort((a, b) => (/\.svg/i.test(a.thumbnail.source) - /\.svg/i.test(b.thumbnail.source)) || a.index - b.index);
  return pages.slice(0, 3).map(p => ({ url: p.thumbnail.source, credit: `Wikipedia · ${p.title}` }));
}
async function commonsImages(q) {
  const d = await imgFetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrlimit=5&prop=imageinfo&iiprop=url&iiurlwidth=1280`);
  return Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index)
    .map(p => ({ url: p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url, credit: 'Wikimedia Commons · ' + p.title.replace(/^File:/, '').replace(/\.\w+$/, '') })).filter(x => x.url).slice(0, 3);
}
async function openverseImages(q) {
  const d = await imgFetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=5&mature=false`);
  return (d.results || []).map(r => ({ url: r.url, credit: `Openverse · ${r.creator || r.source || ''} · ${(r.license || '').toUpperCase()}` })).filter(x => x.url).slice(0, 3);
}
// l'immagine deve caricarsi davvero prima di mostrarla
const preload = (url) => new Promise((res, rej) => { const im = new Image(); const to = setTimeout(() => rej(new Error('timeout')), 10000); im.onload = () => { clearTimeout(to); res(url); }; im.onerror = () => { clearTimeout(to); rej(new Error('non caricabile')); }; im.referrerPolicy = 'no-referrer'; im.src = url; });
async function findImage(q) {
  const lang = (S.lang || 'it').slice(0, 2).toLowerCase();
  const c = coverOf(q);
  const sources = c
    ? [() => coverImages(c), () => wikiImages('en', c.term + ({ movie: ' film', music: ' album', tv: ' TV series', ebook: ' novel' }[c.media] || ''), true), () => wikiImages(lang, c.term, true)]
    : [() => wikiImages(lang, q), () => commonsImages(q), ...(lang !== 'en' ? [() => wikiImages('en', q)] : []), () => openverseImages(q)];
  for (const src of sources) {
    let list = [];
    try { list = await src(); } catch (err) { warn('img', 'ricerca non riuscita', err.message); continue; }
    for (const c of list) {
      try { await preload(c.url); dbg('img', 'trovata', { q, url: c.url }); return { ...c, q }; } catch {}
    }
  }
  warn('img', 'nessuna immagine trovata', q);
  return null;
}
function showImage(r) {
  imgViewImg.referrerPolicy = 'no-referrer';
  imgViewImg.src = r.url; imgViewImg.alt = r.q || ''; imgCredit.textContent = r.credit || '';
  imgView.hidden = false; void imgView.offsetWidth; imgView.classList.add('show');
  imgShown = true;
}
function hideImage() {
  if (!imgShown) return;
  imgShown = false; imgView.classList.remove('show');
  setTimeout(() => { if (!imgShown) { imgView.hidden = true; imgViewImg.removeAttribute('src'); } }, 380);
  dbg('img', 'chiusa');
}
imgView.addEventListener('pointerup', (e) => { e.stopPropagation(); hideImage(); activity(); });
imgView.addEventListener('pointerdown', (e) => e.stopPropagation());
addEventListener('keydown', (e) => { if (e.key === 'Escape') hideImage(); });

/* ---------- fotocamera su richiesta ----------
   "cosa vedi?", "guardami", "cos'è questo?", "fai una foto": la fotocamera si accende solo in quel momento,
   lascia un attimo all'esposizione, scatta, si spegne subito e la foto (ridotta) viene allegata alla domanda.
   Il modello può anche chiedere di guardare con il tag [foto]: allora la foto viene scattata dopo la sua risposta. */
const camView = $('camView'), camVideo = $('camVideo'), camFlash = $('camFlash'), camThumb = $('camThumb');
const CAM_RX = /\b(?:(?:cosa|che cosa|che|cos')\s*(?:vedi|stai vedendo|riesci a vedere|vedi adesso|vedi ora|c'è (?:qui|qua|davanti|intorno|dietro di me|sul tavolo)|ho in mano|tengo in mano|sto (?:facendo|mostrando|indicando|tenendo|guardando))|guardami|guardaci|guarda (?:qui|qua|questo|questa|questi|queste|cosa|che|intorno|bene|un po'|me)|mi vedi|ci vedi|riesci a vedermi|vedi (?:questo|questa|me|qualcosa|bene)|come (?:sono vestit[oa]|ti sembro|sto oggi|mi trovi)|descriv\w* (?:cosa vedi|quello che vedi|la stanza|questo|questa|me|l'ambiente|cosa c'è)|(?:fai|fammi|scatta|scattami) (?:una |la )?(?:foto|fotografia)\b|scatta\b|(?:usa|accendi|apri|attiva) la (?:foto|tele|video)?camera|(?:che|cos'è|cosa è|che cos'è) quest[oa]|leggi (?:questo|questa|qui|qua|cosa c'è scritto)|cosa c'è scritto|di che colore (?:è|sono) (?:quest|la mia|il mio|le mie|i miei)|quante dita|selfie|fotografami|che (?:faccia|espressione|emozione|umore) ho|di che umore (?:sono|sembro)|come mi (?:vedi|sento|senti)|(?:capisci|indovina|vedi|dimmi) (?:come mi sento|che emozione (?:provo|ho)|di che umore sono|cosa provo)|sembro (?:\w+ )?(?:triste|felice|content[oa]|stanc[oa]|arrabbiat[oa]|nervos[oa]|preoccupat[oa]|annoiat[oa]|malat[oa]|stressat[oa]|bell[oa]|brutt[oa]))/i;
// frontale solo quando la domanda riguarda chi sta usando Kairos (emozioni, umore, faccia, aspetto): per il resto posteriore
const CAM_USER_RX = /\b(?:frontal\w*|selfie|guardami|mi vedi|vedermi|guarda me|vedi me|descrivi me|fotografami|scattami|come (?:sono|ti sembro|sto|mi trovi|mi vedi|mi sento)|sembro|(?:che|la mia) (?:faccia|espressione|emozione|umore)|di che umore|cosa provo|emozion\w*|espression\w*|umore|i miei (?:occhi|capelli|vestiti)|la mia (?:faccia|pelle|maglia|camicia)|come (?:sono )?vestit[oa])\b/;
function camFor(text) {
  const t = cmdText(text);
  if (/\b(posterior\w*|retro)\b/.test(t)) return 'environment';   // richiesta esplicita
  if (/\b(frontal\w*|selfie)\b/.test(t)) return 'user';
  if (S.camMode === 'user' || S.camMode === 'environment') return S.camMode;   // forzata nelle impostazioni
  return CAM_USER_RX.test(t) ? 'user' : 'environment';
}
function detectCamera(text) {
  return CAM_RX.test(cmdText(text)) ? camFor(text) : null;
}
// [foto] = posteriore; [foto:me] / [foto:frontale] = frontale, quando il modello vuole guardare l'utente
const CAM_TAG = /^\[\s*(?:foto|guarda|fotocamera|camera|scatta|vedo)\s*(?::\s*([^\]]*))?\]$/i;
const camOfTag = (arg) => S.camMode === 'user' || S.camMode === 'environment' ? S.camMode
  : /^\s*(me|te|utente|frontal\w*|selfie|tu|faccia|viso)\s*$/i.test(arg || '') ? 'user' : 'environment';
async function takePhoto(facing) {
  if (!navigator.mediaDevices?.getUserMedia) throw llmErr('Questo browser non permette di usare la fotocamera.', 'camera');
  dbg('cam', 'accendo la fotocamera', facing);
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); }
  catch (err) {
    throw llmErr(/NotAllowed|Security/.test(err.name) ? 'Non ho il permesso di usare la fotocamera: abilitalo nelle impostazioni del browser.'
      : /NotFound|Overconstrained/.test(err.name) ? 'Non trovo nessuna fotocamera su questo dispositivo.' : 'Non riesco ad accendere la fotocamera (' + (err.name || err.message) + ').', 'camera');
  }
  try {
    const real = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
    camView.classList.toggle('mirror', (real || facing) === 'user');
    camVideo.srcObject = stream;
    camView.hidden = false; void camView.offsetWidth; camView.classList.add('show');
    await camVideo.play().catch(() => {});
    for (let k = 0; k < 40 && !camVideo.videoWidth; k++) await new Promise(r => setTimeout(r, 50));
    if (!camVideo.videoWidth) throw llmErr('La fotocamera non manda immagini.', 'camera');
    await new Promise(r => setTimeout(r, 900));   // esposizione e messa a fuoco
    const sc = Math.min(1, 1024 / Math.max(camVideo.videoWidth, camVideo.videoHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(camVideo.videoWidth * sc); cv.height = Math.round(camVideo.videoHeight * sc);
    cv.getContext('2d').drawImage(camVideo, 0, 0, cv.width, cv.height);
    camFlash.classList.remove('go'); void camFlash.offsetWidth; camFlash.classList.add('go'); haptic(20);
    const url = cv.toDataURL('image/jpeg', .8);
    dbg('cam', 'foto scattata', { w: cv.width, h: cv.height, kb: Math.round(url.length * .75 / 1024) });
    await new Promise(r => setTimeout(r, 350));
    return { mime: 'image/jpeg', b64: url.split(',')[1], url, facing: real || facing };
  } finally {
    stream.getTracks().forEach(t => t.stop());   // la fotocamera si spegne subito dopo lo scatto
    camView.classList.remove('show');
    setTimeout(() => { if (!camView.classList.contains('show')) { camView.hidden = true; camVideo.srcObject = null; } }, 320);
  }
}
let thumbTimer = 0;
function showThumb(url) { clearTimeout(thumbTimer); camThumb.src = url; camThumb.hidden = false; void camThumb.offsetWidth; camThumb.classList.add('show'); }
function hideThumb(delay = 0) {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => { camThumb.classList.remove('show'); setTimeout(() => { if (!camThumb.classList.contains('show')) { camThumb.hidden = true; camThumb.removeAttribute('src'); } }, 420); }, delay);
}
camThumb.addEventListener('pointerup', (e) => { e.stopPropagation(); hideThumb(); });
camThumb.addEventListener('pointerdown', (e) => e.stopPropagation());

/* ---------- osservazione a intervalli (time-lapse) ----------
   "osserva ogni 5 minuti", "fai una foto ogni ora": con il telefono fermo in un punto, Kairos scatta da solo una foto
   a intervalli regolari (1, 2, 5 minuti, 1, 3 o 5 ore: Impostazioni → Osservazione), la confronta con la precedente
   e misura quanto e dove è cambiata l'immagine (griglia 40×30 in scala di grigi, con la luminosità generale compensata).
   Le foto restano solo nel browser (IndexedDB). Alla domanda "cosa è successo?" il modello riceve le foto più
   significative (la prima, l'ultima, quelle prima e dopo i cambiamenti più grandi) con l'ora dello scatto e la
   cronologia delle differenze, e ricostruisce cosa è successo. La fotocamera si accende solo per lo scatto;
   con l'app in secondo piano il browser non permette di scattare: la foto si recupera appena torna visibile. */
const TL_EVERY = { 1: 'ogni minuto', 2: 'ogni 2 minuti', 5: 'ogni 5 minuti', 60: 'ogni ora', 180: 'ogni 3 ore', 300: 'ogni 5 ore' };
const TL_SEND = 10;   // foto mandate al modello per l'analisi (le altre contano solo nella cronologia delle differenze)
const TL_W = 40, TL_H = 30;
const TL_ZONES = ['in alto a sinistra', 'in alto al centro', 'in alto a destra', 'a sinistra', 'al centro', 'a destra', 'in basso a sinistra', 'in basso al centro', 'in basso a destra'];
const tl = { on: false, start: 0, next: 0, every: 5, shots: [], busy: false, err: '', lock: null, video: null, movedT: 0, movedToast: 0, flash: 0 };
const tlEvery = () => Math.max(1, +S.tlEvery || 5);
const tlLabel = (m = tlEvery()) => TL_EVERY[m] || (m % 60 ? `ogni ${m} minuti` : m === 60 ? 'ogni ora' : `ogni ${m / 60} ore`);
const hhmm = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const dayHm = (t) => { const d = new Date(t), today = new Date().toDateString() === d.toDateString();
  return (today ? '' : d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ') + hhmm(t); };
const tlState = () => store.set('kairos.tl', { on: tl.on, start: tl.start, next: tl.next, every: tl.every });
// archivio delle foto nel browser: sopravvive a un ricaricamento della pagina durante un'osservazione lunga
const tlDb = {
  p: null,
  open() {
    if (!this.p) this.p = new Promise((ok, ko) => { if (!window.indexedDB) return ko(new Error('IndexedDB non disponibile'));
      const r = indexedDB.open('kairos-tl', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 't' });
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    return this.p;
  },
  async run(mode, fn) { try { const db = await this.open(); return await new Promise((ok, ko) => { const tx = db.transaction('shots', mode), st = tx.objectStore('shots'), r = fn(st);
    tx.oncomplete = () => ok(r?.result); tx.onerror = () => ko(tx.error); }); } catch (err) { warn('osserva', 'archivio non disponibile', err.message); return null; } },
  put(x) { return this.run('readwrite', st => st.put(x)); },
  del(t) { return this.run('readwrite', st => st.delete(t)); },
  all() { return this.run('readonly', st => st.getAll()); },
  clear() { return this.run('readwrite', st => st.clear()); }
};
// firma dell'immagine: 40×30 in scala di grigi
function tlSig(src) {
  const c = document.createElement('canvas'); c.width = TL_W; c.height = TL_H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, TL_W, TL_H);
  const d = g.getImageData(0, 0, TL_W, TL_H).data, out = new Uint8Array(TL_W * TL_H);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114);
  return out;
}
// differenza tra due firme: quota di celle cambiate, cambio di luce generale, quota cambiata in ogni zona (3×3)
function tlDiff(a, b) {
  const n = a.length; let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  const light = (sb - sa) / n, z = new Array(9).fill(0), zn = new Array(9).fill(0); let ch = 0;
  for (let i = 0; i < n; i++) {
    const x = i % TL_W, y = (i / TL_W) | 0, k = Math.min(2, (y * 3 / TL_H) | 0) * 3 + Math.min(2, (x * 3 / TL_W) | 0);
    zn[k]++;
    if (Math.abs(b[i] - a[i] - light) > 28) { ch++; z[k]++; }
  }
  return { diff: ch / n, light, zones: z.map((c, k) => c / zn[k]) };
}
function tlWhere(sh) {
  if (!sh.zones) return '';
  if (sh.diff > .55 && sh.zones.every(v => v > .25)) return 'quasi tutta l\'immagine';
  return sh.zones.map((v, k) => [v, k]).filter(([v]) => v > .12).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, k]) => TL_ZONES[k]).join(', ');
}
function tlDescribe(sh) {
  const bits = [];
  if (sh.diff != null) bits.push(sh.diff < .015 ? 'nessun cambiamento visibile' : `cambia il ${Math.round(sh.diff * 100)}% dell'immagine` + (tlWhere(sh) ? ' (' + tlWhere(sh) + ')' : ''));
  if (sh.light > 18) bits.push('più luminosa'); else if (sh.light < -18) bits.push('più buia');
  if (sh.moved) bits.push('il telefono è stato mosso prima di questa foto');
  if (sh.gap) bits.push('foto in ritardo: l\'app era in secondo piano');
  return bits.join(', ');
}
// scatto silenzioso: fotocamera accesa solo per qualche secondo, nessuna schermata sopra il volto
async function tlGrab() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('questo browser non permette di usare la fotocamera');
  const facing = S.tlCam === 'user' ? 'user' : 'environment';
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
  let v = tl.video;
  if (!v) { v = tl.video = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.autoplay = true; v.className = 'tl-video'; document.body.appendChild(v); }
  try {
    v.srcObject = stream; await v.play().catch(() => {});
    for (let k = 0; k < 60 && !v.videoWidth; k++) await new Promise(r => setTimeout(r, 50));
    if (!v.videoWidth) throw new Error('la fotocamera non manda immagini');
    await new Promise(r => setTimeout(r, 1500));   // esposizione e messa a fuoco
    const sc = Math.min(1, 768 / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
    cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
    return { url: cv.toDataURL('image/jpeg', .72), sig: tlSig(cv) };
  } finally { stream.getTracks().forEach(t => t.stop()); v.srcObject = null; }
}
// troppe foto: tolgo quella (né la prima né l'ultima) che aggiunge meno informazione e ricalcolo la differenza della successiva
function tlTrim() {
  const max = Math.max(12, +S.tlMax || 48);
  while (tl.shots.length > max) {
    let best = 1;
    for (let i = 1; i < tl.shots.length - 1; i++) if ((tl.shots[i].diff || 0) + (tl.shots[i + 1].diff || 0) < (tl.shots[best].diff || 0) + (tl.shots[best + 1].diff || 0)) best = i;
    const [gone] = tl.shots.splice(best, 1), nx = tl.shots[best];
    if (nx && tl.shots[best - 1]) { Object.assign(nx, tlDiff(tl.shots[best - 1].sig, nx.sig)); nx.moved = nx.moved || gone.moved; nx.gap = nx.gap || gone.gap; tlDb.put(nx); }
    tlDb.del(gone.t);
  }
}
async function tlShot() {
  if (tl.busy) return;
  tl.busy = true;
  const every = tlEvery() * 60000, now = Date.now();
  try {
    const g = await tlGrab();
    if (!tl.on) return;
    const prev = tl.shots[tl.shots.length - 1], t = Date.now();
    const sh = { t, url: g.url, sig: g.sig, diff: null, light: 0, zones: null, moved: !!(prev && tl.movedT > prev.t), gap: !!(prev && t - prev.t > every * 1.5) };
    if (prev) Object.assign(sh, tlDiff(prev.sig, g.sig));
    tl.shots.push(sh); tlTrim(); tlDb.put(sh);
    tl.err = '';
    dbg('osserva', 'foto ' + tl.shots.length, { diff: sh.diff == null ? '-' : Math.round(sh.diff * 100) + '%', dove: tlWhere(sh), luce: Math.round(sh.light) });
    tl.flash = performance.now();
    // un'occhiata incuriosita quando qualcosa è cambiato parecchio (se non sta facendo altro)
    if (sh.diff > .08 && !busy && !talking && !listening && !sleeping && !offMode) setMood('curioso', { temp: 1500, i: .6 });
  } catch (err) {
    tl.err = err.message || String(err);
    warn('osserva', 'foto non riuscita', tl.err);
    if (/NotAllowed|Security|permission/i.test((err.name || '') + tl.err)) { tlStop(); tl.err = 'serve il permesso della fotocamera'; toast('📷 Osservazione fermata: serve il permesso della fotocamera.'); }
  } finally {
    tl.busy = false;
    // il prossimo scatto resta agganciato al ritmo scelto (se è saltato, riparte da adesso)
    if (tl.on) { tl.next += every; if (tl.next < Date.now()) tl.next = now + every; tlState(); }
    tlRender();
  }
}
async function tlWake() {
  if (!tl.on || document.hidden || tl.lock) return;
  try { tl.lock = await navigator.wakeLock?.request('screen'); tl.lock?.addEventListener('release', () => { tl.lock = null; }); } catch {}
}
function tlStart(min) {
  if (min) { S.tlEvery = min; save(); if (f?.tlEvery) f.tlEvery.value = String(min); }
  tl.on = true; tl.every = tlEvery(); tl.start = Date.now(); tl.next = Date.now() + 2500; tl.err = ''; tl.movedT = 0;
  tl.shots = []; tlDb.clear();
  tlState(); tlWake(); tlRender();
  dbg('osserva', 'avviata', tlLabel());
}
function tlStop() {
  if (!tl.on) return;
  tl.on = false; tlState();
  try { tl.lock?.release(); } catch {} tl.lock = null;
  tlRender(); dbg('osserva', 'fermata', { foto: tl.shots.length });
}
function tlClear() { tl.shots = []; tlDb.clear(); tlRender(); }
// il telefono si è mosso durante l'osservazione: le foto non sono più confrontabili
function tlMoved() {
  if (!tl.on) return;
  tl.movedT = Date.now();
  if (Date.now() - tl.movedToast > 30000) { tl.movedToast = Date.now(); toast('📷 Sto osservando: tieni il telefono fermo, se no le foto non si possono confrontare.'); }
}
// riprende un'osservazione in corso dopo un ricaricamento della pagina
(async () => {
  const st = store.get('kairos.tl', null);
  const all = await tlDb.all();
  if (all?.length) tl.shots = all.sort((a, b) => a.t - b.t).map(x => ({ ...x, sig: x.sig instanceof Uint8Array ? x.sig : new Uint8Array(x.sig || []) }));
  if (st?.on) { tl.on = true; tl.start = st.start || Date.now(); tl.every = st.every || tlEvery(); tl.next = Math.max(Date.now() + 3000, st.next || 0); tlWake(); dbg('osserva', 'ripresa dopo il ricaricamento', { foto: tl.shots.length }); }
  tlRender();
})();
setInterval(() => {
  if (!tl.on) return;
  tlBadge();
  if (tl.busy || Date.now() < tl.next || document.hidden) return;
  // fotocamera già in uso (foto su richiesta, torcia, riconoscimento musica): riprovo tra poco
  if (!camView.hidden || torch.stream) { tl.next = Date.now() + 10000; return; }
  tlShot();
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tlWake(); tlBadge(); } });
const fmtLeft = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0, x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
function tlBadge() {
  const b = $('tlBadge'); if (!b) return;
  b.hidden = !tl.on;
  if (!tl.on) return;
  b.querySelector('span').textContent = `${tl.shots.length} foto · ` + (tl.busy ? 'scatto…' : 'prossima ' + fmtLeft(tl.next - Date.now()));
  b.classList.toggle('snap', performance.now() - tl.flash < 1200);
}
function tlRender() {
  tlBadge();
  const btn = $('btnTlStart'); if (!btn) return;
  btn.textContent = tl.on ? '■ Ferma l\'osservazione' : '● Avvia l\'osservazione';
  $('btnTlAsk').disabled = tl.shots.length < 2; $('btnTlClear').disabled = !tl.shots.length || tl.on;
  const out = $('tlOut');
  const first = tl.shots[0], last = tl.shots[tl.shots.length - 1];
  out.className = 'hint' + (tl.err ? ' bad' : tl.on ? ' ok' : '');
  out.textContent = (tl.on ? `In corso: una foto ${tlLabel(tl.every)}, ${tl.shots.length} finora.` : tl.shots.length ? `Ferma. ${tl.shots.length} foto salvate.` : 'Nessuna osservazione.')
    + (first ? ` Dalle ${dayHm(first.t)}` + (last !== first ? ` alle ${dayHm(last.t)}.` : '.') : '') + (tl.err ? ' Ultimo errore: ' + tl.err + '.' : '');
  const strip = $('tlStrip');
  strip.innerHTML = tl.shots.slice(-12).map(sh => `<figure data-t="${sh.t}"><img src="${sh.url}" alt=""><figcaption>${hhmm(sh.t)}${sh.diff > .015 ? ' · ' + Math.round(sh.diff * 100) + '%' : ''}</figcaption></figure>`).join('');
}
$('tlStrip')?.addEventListener('click', (e) => {
  const fg = e.target.closest('[data-t]'); if (!fg) return;
  const sh = tl.shots.find(x => String(x.t) === fg.dataset.t); if (!sh) return;
  closeDrawers(); showImage({ url: sh.url, q: 'Foto delle ' + hhmm(sh.t), credit: 'Osservazione · ' + dayHm(sh.t) + (tlDescribe(sh) ? ' · ' + tlDescribe(sh) : '') });
});
$('btnTlStart')?.addEventListener('click', () => { if (tl.on) { tlStop(); toast('Osservazione fermata.'); } else { tlStart(); toast(`📷 Osservo: una foto ${tlLabel()}. Lascia il telefono fermo.`); } });
$('btnTlClear')?.addEventListener('click', () => { tlClear(); toast('Foto dell\'osservazione cancellate.'); });
$('btnTlAsk')?.addEventListener('click', () => { closeDrawers(); send('Cosa è successo durante l\'osservazione?'); });
$('tlBadge')?.addEventListener('pointerdown', (e) => e.stopPropagation());
$('tlBadge')?.addEventListener('pointerup', (e) => { e.stopPropagation(); openDrawer('settings', 'vista'); setTimeout(() => $('tlSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); });

// comandi a voce: avvia, ferma, cancella
const TL_NUM = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, dieci: 10, quindici: 15, venti: 20, trenta: 30, mezz: 30, mezza: 30 };
function tlParseEvery(t) {
  const m = /\bogni\s+(?:(\d+|un[oa]?|due|tre|quattro|cinque|sei|dieci|quindici|venti|trenta|mezz'|mezza)\s*)?(minut\w*|or[ae]\b|oretta)/.exec(t);
  if (!m) return 0;
  const n = m[1] ? (+m[1] || TL_NUM[m[1].replace(/'$/, '')] || 1) : 1;
  const min = /^or/.test(m[2]) ? (m[1] && /^mezz/.test(m[1]) ? 30 : n * 60) : n;
  // gli intervalli disponibili: il più vicino a quello chiesto
  return Object.keys(TL_EVERY).map(Number).reduce((a, b) => Math.abs(Math.log(b / min)) < Math.abs(Math.log(a / min)) ? b : a);
}
const TL_OBJ = String.raw`(?:l'|la |il |lo |una |un )?(?:osservazion\w*|sorveglianz\w*|time[\s-]?lapse|timelapse|monitoraggio|foto a intervalli|scatti a intervalli)`;
const TL_START_RX = new RegExp(String.raw`\b(?:(?:inizia|comincia|avvia|attiva|fai partire|accendi|parti con|metti in)\s+(?:a\s+)?${TL_OBJ}|(?:inizia|comincia)\s+a\s+(?:osservare|sorvegliare|monitorare|fotografare)|(?:osserva|sorveglia|monitora|tieni d'occhio|controlla)\s+(?:la stanza|la casa|il posto|questo posto|qui|qua|l'ambiente|cosa succede|quello che succede|cosa accade)|(?:fai|scatta|fammi|scattami)\s+(?:una\s+)?(?:foto|fotografia)\s+ogni\b|(?:osserva|sorveglia|fotografa)\s+ogni\b)`, 'i');
const TL_STOP_RX = new RegExp(String.raw`\b(?:(?:ferma|fermare|smetti|smettila|basta|interrompi|stop|termina|spegni|disattiva|finisci|chiudi)\s+(?:di\s+|con\s+)?(?:${TL_OBJ}|osservare|sorvegliare|monitorare|fare (?:le )?foto|scattare|fotografare))`, 'i');
const TL_CLEAR_RX = /\b(?:cancell\w*|elimin\w*|butta\w*|svuot\w*)\s+(?:tutte\s+)?(?:le\s+)?foto\s+(?:dell'osservazione|della sorveglianza|del time[\s-]?lapse|scattate|a intervalli|fatte)/i;
function detectTlCmd(text) {
  const t = cmdText(text);
  if (TL_CLEAR_RX.test(t)) return { op: 'clear' };
  if (TL_STOP_RX.test(t)) return { op: 'stop' };
  if (TL_START_RX.test(t)) return { op: 'start', every: tlParseEvery(t) };
  if (tl.on && /\b(?:adesso|ora|invece|cambia|passa a)\b.*\bogni\b/.test(t) && tlParseEvery(t)) return { op: 'start', every: tlParseEvery(t), change: true };
  return null;
}
function tlCommand(c, said) {
  youSaid.textContent = '“' + said + '”'; input.value = ''; activity(); stopSpeech();
  let emo = 'felice', line;
  if (c.op === 'start') {
    if (c.change && tl.on) { S.tlEvery = c.every; save(); if (f?.tlEvery) f.tlEvery.value = String(c.every); tl.every = c.every; tl.next = Math.min(tl.next, Date.now() + c.every * 60000); tlState(); tlRender(); line = `Va bene, da adesso una foto ${tlLabel(c.every)}.`; }
    else {
      const old = tl.shots.length; tlStart(c.every || 0);
      emo = 'concentrato';
      line = `Ok, comincio a osservare: una foto ${tlLabel()}. Lascia il telefono fermo in questo punto e tienimi in primo piano.` + (old ? ' Ho tolto le foto della volta scorsa.' : '') + ' Quando vuoi, chiedimi cosa è successo.';
    }
  } else if (c.op === 'stop') {
    if (!tl.on) { emo = 'perplesso'; line = tl.shots.length ? `Non stavo osservando. Ho ancora ${tl.shots.length} foto: chiedimi cosa è successo.` : 'Non stavo osservando niente.'; }
    else { tlStop(); line = `Fatto, ho smesso di osservare. Ho ${tl.shots.length} foto` + (tl.shots[0] ? ` dalle ${hhmm(tl.shots[0].t)}` : '') + ': chiedimi cosa è successo.'; }
  } else { tlClear(); emo = 'sereno'; line = 'Fatto, ho cancellato tutte le foto dell\'osservazione.'; }
  dbg('osserva', 'comando a voce', c);
  showBubble(line, { typing: !S.tts });
  if (S.tts) speakSegments([{ emo, i: .7, text: line }], { raw: true }).catch?.(() => {});
  else setMood(emo, { temp: 2000 });
  relisten();
}
// "cosa è successo?" quando c'è una serie di foto (o se la domanda parla esplicitamente dell'osservazione)
const TL_ASK_RX = /\b(?:(?:cosa|che cosa|che|cos')\s*(?:è|e'|e|é)?\s*(?:success\w*|accadut\w*|cambiat\w*|capitat\w*)|(?:cosa|che cosa)\s+(?:hai|avete)\s+(?:visto|osservato|notato|fotografato|registrato)|chi\s+(?:è|e')\s+(?:passat\w*|entrat\w*|venut\w*|stat\w*)|(?:analizza|confronta|studia|guarda|riassumi|racconta\w*)\s+(?:le\s+|l'|la\s+)?(?:foto|osservazion\w*|time[\s-]?lapse|sorveglianz\w*|differenze))/i;
const TL_HERE_RX = /\b(?:qui|qua|mentre|nel frattempo|in mia assenza|quando non c'ero|ero via|sono stat[oa] via|ero fuori|foto|osserv\w*|sorvegli\w*|time[\s-]?lapse|stanza|casa|periodo|ultim[ei] or[ae]|stanotte|oggi pomeriggio|stamattina|fotocamera|hai visto|hai notato|hai osservato)\b/i;
function detectTlAsk(text) {
  // ("è entrato qualcuno?" a parte: \b non funziona davanti alle lettere accentate)
  const t = cmdText(text), m = TL_ASK_RX.exec(t) || /(?:^|\s)(?:è|e')\s+(?:passat|entrat|venut|arrivat|uscit)\w*\s+qualcuno/.exec(t);
  if (!m) return false;
  const explicit = /\b(?:foto|osserv\w*|sorvegli\w*|time[\s-]?lapse)\b/.test(t);
  if (!tl.shots.length && !tl.on) return explicit;
  // "cosa è successo a Roma?" non riguarda le foto: serve un riferimento a qui/ora, oppure la domanda nuda
  const rest = t.slice(m.index + m[0].length).replace(/[?!.,]/g, ' ').trim().split(/\s+/).filter(w => w && !/^(?:qui|qua|poi|allora|intanto|ora|adesso|oggi|nel|frattempo|in|questo|periodo|di|nuovo|alla fine|insomma)$/.test(w));
  return explicit || TL_HERE_RX.test(t) || !rest.length;
}
function tlPick() {
  const S_ = tl.shots, n = S_.length;
  if (n <= TL_SEND) return S_.slice();
  const take = new Set([0, n - 1]);
  // le coppie prima/dopo dei cambiamenti più grandi
  const big = S_.map((sh, i) => [sh.diff || 0, i]).filter(([d, i]) => i && d > .02).sort((a, b) => b[0] - a[0]);
  for (const [, i] of big) { if (take.size >= TL_SEND) break; take.add(i); if (take.size < TL_SEND) take.add(i - 1); }
  // il resto distribuito nel tempo
  for (let k = 1; take.size < TL_SEND && k < TL_SEND; k++) take.add(Math.round(k * (n - 1) / TL_SEND));
  return [...take].sort((a, b) => a - b).map(i => S_[i]);
}
function tlContext() {
  const n = tl.shots.length;
  if (n < 2) return { note: tl.on
    ? `\n(OSSERVAZIONE: stai osservando con una foto ${tlLabel(tl.every)}, ma finora hai solo ${n} foto: non c'è ancora niente da confrontare. Dillo all'utente e digli quando arriva la prossima, alle ${hhmm(tl.next)}.)`
    : '\n(OSSERVAZIONE: non hai nessuna serie di foto da confrontare. Spiega all\'utente che può dirti "osserva ogni 5 minuti" (oppure ogni minuto, 2 minuti, ogni ora, 3 o 5 ore) lasciando il telefono fermo, e poi chiederti cosa è successo.)', images: [] };
  const pick = tlPick(), idx = new Map(tl.shots.map((sh, i) => [sh, i + 1]));
  const first = tl.shots[0], last = tl.shots[n - 1];
  const lines = [];
  let quietFrom = null;
  for (let i = 1; i < n; i++) {
    const sh = tl.shots[i], d = tlDescribe(sh), calm = (sh.diff || 0) < .015 && !sh.moved && !sh.gap && Math.abs(sh.light) <= 18;
    if (calm) { if (!quietFrom) quietFrom = tl.shots[i - 1]; continue; }
    if (quietFrom) { lines.push(`- dalle ${hhmm(quietFrom.t)} alle ${hhmm(tl.shots[i - 1].t)}: nessun cambiamento`); quietFrom = null; }
    lines.push(`- ${hhmm(sh.t)} (foto ${i + 1}${pick.includes(sh) ? ', allegata' : ''}): ${d}`);
  }
  if (quietFrom) lines.push(`- dalle ${hhmm(quietFrom.t)} alle ${hhmm(last.t)}: nessun cambiamento`);
  const images = pick.map(sh => ({ mime: 'image/jpeg', b64: sh.url.split(',')[1], url: sh.url, label: `Foto ${idx.get(sh)} di ${n}, scattata alle ${dayHm(sh.t)}:` }));
  const note = `\n(OSSERVAZIONE: con il telefono fermo nello stesso punto hai scattato una foto ${tlLabel(tl.every)} con la fotocamera ${S.tlCam === 'user' ? 'frontale' : 'posteriore'}, ` +
    `dalle ${dayHm(first.t)} alle ${dayHm(last.t)}: ${n} foto in tutto${tl.on ? ', e stai ancora osservando' : ''}. ` +
    `Qui allegate ci sono ${images.length} foto in ordine di tempo, ognuna preceduta dall'ora dello scatto` + (images.length < n ? ' (la prima, l\'ultima e quelle subito prima e subito dopo i cambiamenti più grandi)' : '') + '. ' +
    `Misura automatica delle differenze tra ogni foto e la precedente:\n${lines.slice(-40).join('\n')}\n` +
    `Confronta le foto una dopo l'altra: cosa compare, cosa sparisce, cosa si sposta o cambia (persone, animali, oggetti, porte, finestre, luci accese o spente, luce del giorno, tempo atmosferico). ` +
    `Poi ricostruisci cosa è successo in quel periodo con un piccolo racconto in ordine di tempo, citando gli orari. Distingui quello che vedi da quello che deduci, non inventare dettagli che nelle foto non ci sono, ` +
    `e se il telefono è stato mosso o la luce è cambiata dillo. Per questa risposta puoi parlare più a lungo del solito, sempre in tono parlato e nel tuo carattere.)`;
  return { note, images };
}
