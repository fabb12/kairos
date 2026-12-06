/* Kairos — Posizione, percorsi, traffico e viabilità.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- posizione, percorsi, traffico e viabilità ----------
   "dove sono?", "quanto ci metto ad arrivare a Bologna?", "quanto dista il Duomo a piedi?", "com'è il traffico per andare al lavoro?",
   "ci sono incidenti in zona?". La posizione viene dal GPS del telefono (permesso chiesto la prima volta).
   - Con una chiave TomTom (gratuita: 2.500 percorsi al giorno), nell'app o nel server delle chiavi: tempi con il traffico in tempo reale,
     ritardo, code, incidenti, lavori e strade chiuse sul percorso, e la viabilità intorno a te.
   - Senza: tempo e distanza da OpenStreetMap (senza traffico) e, per il traffico, una ricerca online delle notizie sulla viabilità.
   I risultati arrivano al modello insieme alla domanda; poi compare il pulsante per avviare la navigazione in Google Maps.
   Il modello può chiederli con [posizione], [percorso:DESTINAZIONE|auto/piedi/bici/mezzi] e [traffico] (o [traffico:ZONA]). */
const TT = 'https://api.tomtom.com';
const ttKey = () => (S.ttKey || '').trim();
const ttOn = () => hasKey('tomtom');
const ttUrl = (path, q = {}) => { const u = new URL(TT + path); for (const [k, v] of Object.entries(q)) if (v !== '' && v != null) u.searchParams.set(k, v); if (ttKey()) u.searchParams.set('key', ttKey()); return u.toString(); };
async function ttGet(path, q) {
  const r = await apiFetch(ttUrl(path, q), { signal: AbortSignal.timeout?.(9000) });
  if (!r.ok) { let m = ''; try { const d = await r.json(); m = d.detailedError?.message || d.error?.description || d.errorText || d.error || ''; } catch {} throw new Error(`TomTom ${r.status}${m ? ': ' + String(m).slice(0, 120) : ''}`); }
  bump('tomtom (traffico)', 'richieste');
  return r.json();
}
// posizione precisa e recente (per i percorsi serve meglio di quella del meteo)
function getPosFresh() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('il GPS non è disponibile in questo browser'));
    navigator.geolocation.getCurrentPosition(p => res(p.coords), e => rej(new Error(e.code === 1 ? 'permesso della posizione negato (attivalo nelle impostazioni del browser)' : 'posizione GPS non trovata')),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 20000 });
  });
}
async function whereAmI() {
  const c = await getPosFresh();
  const lat = +c.latitude.toFixed(5), lon = +c.longitude.toFixed(5);
  let addr = '';
  try {
    if (ttOn()) { const d = await ttGet(`/search/2/reverseGeocode/${lat},${lon}.json`, { language: 'it-IT' }); addr = d.addresses?.[0]?.address?.freeformAddress || ''; }
    if (!addr) { const r = await netFetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=it&lat=${lat}&lon=${lon}`, { signal: AbortSignal.timeout?.(6000) }); const d = await r.json(); const a = d.address || {};
      addr = [[a.road, a.house_number].filter(Boolean).join(' '), a.city || a.town || a.village || a.municipality, a.county, a.state].filter(Boolean).join(', ') || d.display_name || ''; }
  } catch (err) { warn('posizione', 'indirizzo non trovato', err.message); }
  place = { lat: +lat.toFixed(3), lon: +lon.toFixed(3), city: place?.city || '', t: Date.now() }; store.set('kairos.place', place);
  return { lat, lon, acc: Math.round(c.accuracy || 0), speed: c.speed != null && c.speed > .5 ? Math.round(c.speed * 3.6) : 0, addr };
}
// "casa", "lavoro" e gli indirizzi salvati
function destAlias(d) {
  const n = normName(d).replace(/^(?:a |al |alla |in |verso |fino a |la mia |il mio |mia |mio )+/, '');
  if (/^(?:casa|casa mia|a casa)$/.test(n) && S.homeAddr) return S.homeAddr;
  if (/^(?:lavoro|ufficio|al lavoro|in ufficio)$/.test(n) && S.workAddr) return S.workAddr;
  return d;
}
async function geocode(q, near) {
  q = destAlias(q);
  if (ttOn()) {
    const d = await ttGet(`/search/2/search/${enc(q)}.json`, { limit: 1, language: 'it-IT', lat: near?.lat, lon: near?.lon, typeahead: 'false' });
    const r = d.results?.[0];
    if (r) return { lat: r.position.lat, lon: r.position.lon, name: [r.poi?.name, r.address?.freeformAddress].filter(Boolean).join(', ') };
  }
  const r = await netFetch(`https://photon.komoot.io/api/?limit=1&q=${enc(q)}` + (near ? `&lat=${near.lat}&lon=${near.lon}` : ''), { signal: AbortSignal.timeout?.(7000) });
  const d = await r.json(), f = d.features?.[0];
  if (!f) return null;
  const p = f.properties || {};
  return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: [p.name, [p.street, p.housenumber].filter(Boolean).join(' '), p.city || p.county, p.country !== 'Italia' && p.country !== 'Italy' ? p.country : ''].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ') };
}
const fmtMin = (s) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim(); };
const fmtKm = (m) => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 20000 ? 1 : 0).replace('.', ',')} km`;
const MODE_TT = { auto: 'car', piedi: 'pedestrian', bici: 'bicycle' }, MODE_OSRM = { auto: 'routed-car/route/v1/driving', piedi: 'routed-foot/route/v1/foot', bici: 'routed-bike/route/v1/bike' };
const MODE_GM = { auto: 'driving', piedi: 'walking', bici: 'bicycling', mezzi: 'transit' }, MODE_IT = { auto: 'in auto', piedi: 'a piedi', bici: 'in bici', mezzi: 'con i mezzi' };
const TRAFFIC_CAT = { JAM: 'coda', ROAD_WORK: 'lavori', ROAD_CLOSURE: 'strada chiusa', OTHER: 'rallentamento' };
const ICON_CAT = { 1: 'incidente', 2: 'nebbia', 3: 'condizioni pericolose', 4: 'pioggia', 5: 'ghiaccio', 6: 'coda', 7: 'corsia chiusa', 8: 'strada chiusa', 9: 'lavori', 10: 'vento', 11: 'allagamento', 14: 'veicolo in panne' };
function mapsDir(dest, mode, from) {
  const q = `https://www.google.com/maps/dir/?api=1&destination=${enc(dest.lat ? dest.lat + ',' + dest.lon : dest)}&travelmode=${MODE_GM[mode] || 'driving'}` + (from ? `&origin=${from.lat},${from.lon}` : '');
  return q;
}
async function routeCtx(destQ, mode = 'auto') {
  const me = await whereAmI();
  const dest = await geocode(destQ, me);
  if (!dest) return `(Non ho trovato "${destQ}" sulla mappa: chiedi all'utente di essere più preciso, per esempio con la città.)`;
  const from = `Partenza: posizione GPS attuale dell'utente${me.addr ? ' (' + me.addr + ')' : ''}. Arrivo: ${dest.name}.`;
  routeCtx.last = { dest, mode, me };
  if (mode === 'mezzi') return `(${from} I tempi con i mezzi pubblici non li posso calcolare: di' all'utente che gli apri Google Maps con il percorso con i mezzi.)`;
  if (ttOn()) {
    const d = await ttGet(`/routing/1/calculateRoute/${me.lat},${me.lon}:${dest.lat},${dest.lon}/json`, { travelMode: MODE_TT[mode] || 'car', traffic: mode === 'auto' ? 'true' : 'false',
      routeType: 'fastest', computeTravelTimeFor: 'all', sectionType: 'traffic', instructionsType: 'text', language: 'it-IT', maxAlternatives: 0 });
    const rt = d.routes?.[0]; if (!rt) throw new Error('percorso non trovato');
    const s = rt.summary, arr = new Date(s.arrivalTime || Date.now() + s.travelTimeInSeconds * 1000);
    const ins = rt.guidance?.instructions || [];
    const roadAt = (pi) => { let r = ''; for (const x of ins) { if (x.pointIndex > pi) break; r = (x.roadNumbers || [])[0] || x.street || r; } return r; };
    const roads = [...new Set(ins.flatMap(x => x.roadNumbers?.length ? x.roadNumbers.slice(0, 1) : []).filter(Boolean))].slice(0, 5);
    const probs = (rt.sections || []).filter(x => x.sectionType === 'TRAFFIC').sort((a, b) => (b.delayInSeconds || 0) - (a.delayInSeconds || 0)).slice(0, 5)
      .map(x => `${TRAFFIC_CAT[x.simpleCategory] || 'rallentamento'}${roadAt(x.startPointIndex) ? ' su ' + roadAt(x.startPointIndex) : ''}${x.delayInSeconds > 30 ? ` (+${fmtMin(x.delayInSeconds)})` : ''}`);
    const delay = s.trafficDelayInSeconds || 0, free = s.noTrafficTravelTimeInSeconds;
    return `(Percorso calcolato adesso con il traffico in tempo reale (TomTom). ${from} ${MODE_IT[mode]}: ${fmtMin(s.travelTimeInSeconds)} per ${fmtKm(s.lengthInMeters)}, arrivo previsto alle ${fmtTime(arr)}` +
      (mode === 'auto' ? (delay > 60 ? `, di cui ${fmtMin(delay)} di ritardo per il traffico` : ', traffico scorrevole') + (free ? ` (senza traffico ${fmtMin(free)})` : '') : '') + '.' +
      (roads.length ? ` Strade principali: ${roads.join(', ')}.` : '') + (probs.length ? ` Problemi sul percorso: ${probs.join('; ')}.` : mode === 'auto' ? ' Nessun problema segnalato sul percorso.' : '') +
      ' Rispondi in breve con tempo, orario di arrivo e traffico; l\'app mostra il pulsante per avviare la navigazione.)';
  }
  const r = await netFetch(`https://routing.openstreetmap.de/${MODE_OSRM[mode] || MODE_OSRM.auto}/${me.lon},${me.lat};${dest.lon},${dest.lat}?overview=false`, { signal: AbortSignal.timeout?.(9000) });
  const d = await r.json(), rt = d.routes?.[0];
  if (!rt) throw new Error('percorso non trovato');
  return `(Percorso calcolato adesso con OpenStreetMap, SENZA dati sul traffico. ${from} ${MODE_IT[mode]}: circa ${fmtMin(rt.duration)} per ${fmtKm(rt.distance)}, arrivo verso le ${fmtTime(new Date(Date.now() + rt.duration * 1000))}. ` +
    `${mode === 'auto' ? 'Di\' che è il tempo senza traffico e che in Google Maps (pulsante sullo schermo) vede il traffico in tempo reale; per avere il traffico qui può aggiungere una chiave TomTom gratuita in Impostazioni → Assistente. ' : ''}Rispondi in breve.)`;
}
async function trafficCtx(zone) {
  let c;
  if (zone) { const g = await geocode(zone, place); if (!g) return `(Non ho trovato la zona "${zone}".)`; c = { lat: g.lat, lon: g.lon, addr: g.name }; }
  else c = await whereAmI();
  if (ttOn()) {
    const dl = .12, bbox = [c.lon - dl * 1.4, c.lat - dl, c.lon + dl * 1.4, c.lat + dl].map(x => x.toFixed(4)).join(',');
    const d = await ttGet('/traffic/services/5/incidentDetails', { bbox, language: 'it-IT', timeValidityFilter: 'present',
      fields: '{incidents{properties{iconCategory,magnitudeOfDelay,events{description},from,to,length,delay,roadNumbers}}}' });
    const inc = (d.incidents || []).map(x => x.properties).filter(p => p && (p.magnitudeOfDelay >= 1 || [1, 8].includes(p.iconCategory)))
      .sort((a, b) => (b.magnitudeOfDelay || 0) - (a.magnitudeOfDelay || 0) || (b.delay || 0) - (a.delay || 0)).slice(0, 8)
      .map(p => `${p.events?.[0]?.description || ICON_CAT[p.iconCategory] || 'problema'}${p.roadNumbers?.length ? ' su ' + p.roadNumbers[0] : ''}${p.from ? ` da ${p.from}` : ''}${p.to ? ` a ${p.to}` : ''}${p.delay > 30 ? ` (+${fmtMin(p.delay)})` : ''}`);
    return `(Viabilità adesso nel raggio di circa 13 km da ${c.addr || 'la posizione dell\'utente'} (TomTom, tempo reale): ${inc.length ? inc.join('; ') : 'nessuna coda, incidente o chiusura importante segnalata'}. Rispondi in breve, solo le cose più importanti.)`;
  }
  const city = (c.addr || '').split(',').slice(-3, -1).join(' ').trim() || c.addr || 'zona';
  const r = await research(`traffico viabilità ${city} oggi incidenti code`);
  return `(Non ho dati sul traffico in tempo reale (manca la chiave TomTom): ho cercato le notizie sulla viabilità di ${city}.\n${r.text}\nRiassumi in breve solo le notizie di oggi, e di' che in Google Maps vede il traffico in tempo reale.)`;
}
// "quanto ci metto ad arrivare a Bologna in macchina?" → { dest: 'Bologna', mode: 'auto' }
const WHERE_RX = /\b(?:dove (?:sono|mi trovo|siamo|ci troviamo)(?: adesso| ora| in questo momento)?\??$|(?:qual è|dimmi|mandami|condividi) la mia posizione|in che (?:via|strada|città|paese|zona|posto) (?:sono|siamo|mi trovo|ci troviamo)|che (?:via|strada) è questa|posizione gps|le mie coordinate)/;
const ROUTE_RX = /\b(?:quanto (?:ci )?(?:metto|mettiamo|tempo ci (?:vuole|metto|metterò|mettiamo)|ci vuole|ci vorrà|manca|dista|è lontan[oa])|quanti (?:km|chilometri|minuti) (?:ci sono|mancano|ci vogliono)|come (?:arrivo|ci arrivo|si arriva|faccio ad arrivare|vado)|che strada (?:faccio|devo fare|prendo|mi conviene)|tempo di percorrenza|(?:com'è|come è|c'è) (?:il )?traffico (?:per|verso|fino a|sulla strada per|per andare))\s+(.+)$/;
const TRAFFIC_RX = /\b(?:(?:com'è|come è|com'è messo|c'è|c'è molto|ci sono|situazione del|notizie sul|info sul) (?:il )?traffico|traffico (?:in zona|qui|adesso|oggi|intorno)|(?:ci sono|c'è) (?:incidenti|code|coda|rallentamenti|cantieri|strade chiuse)|viabilit[aà])(?=\s|$)(?:\s+(?:a|in|su|sulla|sull'|nel|nella|per)\s+(.+))?/;
function detectGeo(text) {
  let t = cmdText(text).replace(/[?!.…]+$/, '').trim();
  if (WHERE_RX.test(t)) return { type: 'posizione' };
  let m = ROUTE_RX.exec(t);
  if (m) {
    let d = ' ' + m[1] + ' ', mode = 'auto';
    if (/\ba piedi\b|\bcamminando\b/.test(d)) mode = 'piedi'; else if (/\bin bici(?:cletta)?\b/.test(d)) mode = 'bici'; else if (/\bcon i mezzi\b|\bin (?:autobus|treno|metro|tram)\b|\bcon (?:l'autobus|il treno|la metro)\b/.test(d)) mode = 'mezzi';
    d = d.replace(/\b(?:a piedi|camminando|in bici(?:cletta)?|con i mezzi(?: pubblici)?|in (?:autobus|treno|metro|tram|macchina|auto|moto)|con (?:la macchina|l'auto|la moto|l'autobus|il treno|la metro)|con (?:il|questo) traffico|adesso|ora|oggi|da qui|partendo da qui|da dove sono)\b/g, ' ').replace(/\s+/g, ' ').trim();
    for (let k = 0; k < 3; k++) d = d.replace(/^(?:ad |a |per |fino |da )?(?:arrivare|andare|raggiungere|tornare|arrivarci|andarci|rientrare)\s*/, '').replace(/^(?:a|ad|al|alla|allo|all'|alle|ai|agli|in|fino a|fino al|fino alla|per|verso|da qui a|da qui al|da qui alla|nel|nella)\s+/, '').replace(/^all'/, '').trim();
    if (d && d.length > 1 && !/^(?:lì|la|là|qui|ci|che)$/.test(d)) return { type: 'percorso', dest: d.slice(0, 80), mode };
  }
  m = TRAFFIC_RX.exec(t);
  if (m) { const z = (m[1] || '').trim(); return { type: 'traffico', zone: /^(?:zona|questa zona|giro|città|qui|questa città|strada|tangenziale)$/.test(z) ? '' : z }; }
  return null;
}
async function geoCtx(g) {
  try {
    if (g.type === 'posizione') {
      const me = await whereAmI();
      routeCtx.last = { here: me };
      return `(Posizione GPS attuale dell'utente: ${me.addr || 'indirizzo non trovato'} — coordinate ${me.lat}, ${me.lon} (precisione circa ${me.acc} m)${me.speed ? `, si sta muovendo a circa ${me.speed} km/h` : ''}. Rispondi in breve con l'indirizzo, non leggere le coordinate se non te le chiede.)`;
    }
    if (g.type === 'percorso') return await routeCtx(g.dest, g.mode || 'auto');
    if (g.type === 'traffico') return await trafficCtx(g.zone);
  } catch (err) { warn('posizione', 'non riuscito', err.message); return `(Non sono riuscito a ${g.type === 'posizione' ? 'leggere la posizione' : g.type === 'percorso' ? 'calcolare il percorso' : 'leggere il traffico'}: ${err.message}. Dillo all'utente in breve.)`; }
  return '';
}
// dopo la risposta: pulsante per avviare la navigazione o aprire la posizione in Maps
function geoCard() {
  const L = routeCtx.last; routeCtx.last = null;
  if (!L) return;
  if (L.here) return launchCard({ label: 'Google Maps', title: `📍 ${L.here.addr || L.here.lat + ', ' + L.here.lon}`, web: `https://www.google.com/maps/search/?api=1&query=${L.here.lat},${L.here.lon}` });
  const d = L.dest, nav = PLAT === 'and' && L.mode !== 'mezzi' ? `intent:q=${d.lat},${d.lon}&mode=${{ auto: 'd', piedi: 'w', bici: 'b' }[L.mode] || 'd'}#Intent;scheme=google.navigation;package=com.google.android.apps.maps;end` : PLAT === 'ios' ? `maps://?daddr=${d.lat},${d.lon}&dirflg=${{ auto: 'd', piedi: 'w', mezzi: 'r' }[L.mode] || 'd'}` : null;
  const card = { label: 'navigatore', title: `🧭 ${d.name.slice(0, 60)} · ${MODE_IT[L.mode]}`, primary: nav, web: mapsDir(d, L.mode, L.me) };
  if (L.mode === 'mezzi') return launchLinks({ ...card, label: 'Google Maps' });
  launchCard({ ...card, keep: false });
}
const GEO_TAG = /^\[\s*(posizione|dove sono|gps|percorso|tragitto|quanto ci metto|traffico|viabilit[aà])\s*(?:[:=]\s*([^\]]*))?\]$/i;
function geoOfTag(whole) {
  const m = GEO_TAG.exec(whole); if (!m) return null;
  const k = normName(m[1]), a = (m[2] || '').split('|').map(x => x.trim());
  if (/^(posizione|dove sono|gps)$/.test(k)) return { type: 'posizione' };
  if (/^(percorso|tragitto|quanto ci metto)$/.test(k)) { if (!a[0]) return null; const md = normName(a[1] || ''); return { type: 'percorso', dest: a[0], mode: /pied|walk/.test(md) ? 'piedi' : /bic|bike/.test(md) ? 'bici' : /mezz|bus|treno|transit/.test(md) ? 'mezzi' : 'auto' }; }
  return { type: 'traffico', zone: a[0] || '' };
}
const GEO_RULE = () => `POSIZIONE E PERCORSI: conosci la posizione GPS dell'utente e puoi calcolare percorsi e traffico. Se te lo chiede scrivi solo il tag e una frase brevissima (es. "Controllo!"): ` +
  `[posizione] per sapere dove si trova; [percorso:DESTINAZIONE|auto] (o |piedi, |bici, |mezzi) per tempo, distanza${ttOn() ? ', traffico e problemi sul percorso' : ''}; [traffico] (o [traffico:ZONA]) per code, incidenti e viabilità. ` +
  `L'app ti manda i dati veri in un messaggio automatico: non inventare mai tempi o traffico. "Casa" e "lavoro" sono indirizzi salvati dall'utente.\n`;
