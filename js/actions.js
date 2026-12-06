/* Kairos — Azioni fisiche su richiesta (dormi, balla, urla…) e vibrazione.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- azioni fisiche su richiesta ----------
   "vai a letto", "spegniti", "urla", "vai a mangiare", "vai da qualche parte", "balla"…: Kairos le recita con il volto.
   Il modello le segnala con il tag [azione:NOME] nel punto giusto della risposta; se se ne dimentica,
   le riconosciamo direttamente nella frase dell'utente. when: 'start' durante la risposta, 'end' dopo averla detta. */
const ACTIONS = {
  dormi:      { when: 'end' },
  spegniti:   { when: 'end' },
  sveglia:    { when: 'start' },
  urla:       { when: 'start', dur: 2600, mood: 'furioso' },
  mangia:     { when: 'end', dur: 4500, mood: 'felice', moodI: .85 },
  esci:       { when: 'end', dur: 5600 },
  nasconditi: { when: 'end', dur: 4400, mood: 'imbarazzato', moodI: .8 },
  balla:      { when: 'start', dur: 4800, mood: 'entusiasta', moodI: .8 },
  canta:      { when: 'start', dur: 4800, mood: 'felice' },
  salta:      { when: 'start', dur: 1100, mood: 'entusiasta', moodI: .7 },
  gira:       { when: 'start', dur: 1400, mood: 'divertito', moodI: .6 },
  ridi:       { when: 'start', dur: 2800, mood: 'divertito' },
  piangi:     { when: 'start', dur: 3400, mood: 'triste' },
  annuisci:   { when: 'start', dur: 1200 },
  nega:       { when: 'start', dur: 1300 },
  occhiolino: { when: 'start', dur: 800, mood: 'malizioso', moodI: .7 },
  vibra:      { when: 'start', dur: 1700, mood: 'divertito', moodI: .8 }
};
/* vibrazione del telefono: Android (Chrome, Firefox) ha la Vibration API; Safari su iPhone no, ma da iOS 18
   un interruttore di sistema "scatta" con un tocco aptico: lo usiamo per i tocchi sul volto (serve un gesto vero) */
let hapticSw = null;
function haptic(pattern) {
  if (navigator.vibrate) { try { return navigator.vibrate(pattern); } catch { return false; } }
  if (!IOS || !pattern || (Array.isArray(pattern) && !pattern.some(Boolean))) return false;
  try {
    if (!hapticSw) {
      hapticSw = document.createElement('label'); hapticSw.setAttribute('aria-hidden', 'true');
      hapticSw.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; hapticSw.appendChild(i); document.body.appendChild(hapticSw);
    }
    const pulses = Array.isArray(pattern) ? pattern.filter((v, k) => k % 2 === 0 && v).length : 1;
    for (let k = 0; k < Math.min(pulses, 4); k++) setTimeout(() => hapticSw.click(), k * 110);
  } catch {}
  return false;
}
// le azioni di movimento si sentono anche in mano
const ACT_HAPTIC = { vibra: [220, 70, 220, 70, 450], balla: [60, 240, 60, 240, 60, 240, 60, 240, 60, 240, 60, 240, 60], salta: [0, 520, 45], gira: [25, 120, 25, 120, 25],
  ridi: [30, 90, 30, 90, 30, 90, 30], esci: [20, 140, 20, 140, 20, 140, 20], nasconditi: [30], annuisci: [20, 130, 20], nega: [20, 110, 20, 110, 20], canta: [40, 400, 40, 400, 40], piangi: [80, 300, 80] };
const ACT_ALIASES = { dormire: 'dormi', letto: 'dormi', nanna: 'dormi', riposa: 'dormi', addormentati: 'dormi', spegni: 'spegniti', spento: 'spegniti', standby: 'spegniti',
  svegliati: 'sveglia', urlare: 'urla', urlo: 'urla', grida: 'urla', gridare: 'urla', mangiare: 'mangia', mangio: 'mangia', esci: 'esci', uscire: 'esci', vai: 'esci', via: 'esci', parti: 'esci', cammina: 'esci', passeggiata: 'esci',
  nascondi: 'nasconditi', cucu: 'nasconditi', danza: 'balla', ballare: 'balla', cantare: 'canta', saltare: 'salta', giravolta: 'gira', girati: 'gira', piroetta: 'gira',
  ridere: 'ridi', risata: 'ridi', piangere: 'piangi', si: 'annuisci', no: 'nega', scuoti: 'nega', wink: 'occhiolino', vibrare: 'vibra', vibrazione: 'vibra', trema: 'vibra', tremare: 'vibra', brr: 'vibra', muoviti: 'vibra', vibrate: 'vibra' };
const normAct = (x) => { x = (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, ''); return ACTIONS[x] ? x : (ACT_ALIASES[x] || null); };
// comandi riconosciuti nella frase dell'utente (l'ordine conta: "vai a letto" prima di "vai")
const ACT_RX = [
  ['spegniti', "spegniti|spengiti|spegnerti|spegniti adesso|disattivati|vai in (?:standby|stand-by|pausa)|spegni$"],
  ['dormi', "(?:vai|va'|torna) a (?:letto|dormire|nanna|riposare)|dormi\\b|dormire|addormentati|buona ?notte|(?:fai la |a )nanna|riposati|fatti un pisolino"],
  ['sveglia', "svegliati|sveglia\\b"],
  ['mangia', "(?:vai|va') a (?:mangiare|pranzo|cena|pranzare|cenare|fare (?:colazione|merenda))|mangia\\b|mangiare\\b|fai (?:colazione|merenda)"],
  ['nasconditi', "nasconditi|nasconderti|fai cuc[uù]"],
  ['esci', "(?:vai|va') (?:via|fuori|a fare un giro|a (?:fare )?(?:una )?passeggiata|da qualche parte|al |alla |allo |in |a )|vattene|esci\\b|uscire|sparisci|fai un giro|cammina"],
  ['urla', "urla\\b|urli\\b|urlare|grida\\b|gridare|strilla|(?:fai|lancia) un urlo"],
  ['balla', "balla\\b|balli\\b|ballare|(?:fai )?un balletto|danza\\b|danzare"],
  ['canta', "canta\\b|canti\\b|cantare|una canzone|canticchia"],
  ['salta', "salta\\b|saltare|fai un salto"],
  ['gira', "girati|gira su te stess[oa]|fai una (?:giravolta|piroetta)|ruota su te stess[oa]"],
  ['ridi', "ridi\\b|ridere|fatti una (?:bella )?risata"],
  ['piangi', "piangi\\b|piangere|frigna"],
  ['annuisci', "annuisci|fai s[iì] con la testa"],
  ['nega', "fai no con la testa|scuoti la testa"],
  ['occhiolino', "(?:fai |fammi |strizza )?(?:l')?occhiolino"],
  ['vibra', "vibra\\b|vibrare|vibri\\b|(?:fai |fammi sentire |attiva )(?:una |la |un po' di )?vibrazione|fai (?:b?rr+)\\b|trema\\b|tremare|tremi\\b|muoviti|muovere il telefono|scuotiti|agitati|fammi sentire che ci sei|fai muovere il telefono"]
];
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function cmdText(text) {
  let t = (text || '').toLowerCase().replace(/[“”"«»]/g, '');
  if (S.name) t = t.replace(new RegExp('\\b' + escRe(S.name.toLowerCase()) + '\\b', 'g'), ' ');
  return t.replace(/\b(per favore|perfavore|ti prego)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
const CMD_LEAD = String.raw`(?:^|[,.!?;:]\s*|\b(?:dai|ora|adesso|su|forza|ok|okay|ehi|allora|puoi|potresti|riesci a|prova a|voglio che tu|vorrei che tu|devi|mi fai|fammi vedere come|fai vedere come|sai)\s+)`;
function detectAction(text) {
  const t = cmdText(text);
  for (const [name, rx] of ACT_RX) if (new RegExp(CMD_LEAD + '(?:' + rx + ')', 'i').test(t)) return name;
  return null;
}
// "fai la faccia arrabbiata", "sii triste", "arrabbiati": l'espressione richiesta vince sul resto
const EMO_VERBS = { arrabbiati: 'arrabbiato', incazzati: 'arrabbiato', rattristati: 'triste', emozionati: 'commosso', commuoviti: 'commosso', innamorati: 'innamorato', spaventati: 'spaventato',
  stupisciti: 'stupito', sorprenditi: 'sorpreso', annoiati: 'annoiato', preoccupati: 'preoccupato', vergognati: 'imbarazzato', imbarazzati: 'imbarazzato', calmati: 'sereno', rilassati: 'sereno',
  concentrati: 'concentrato', sorridi: 'felice', 'fai un sorriso': 'felice', 'fai il broncio': 'deluso', 'fai una smorfia': 'disgustato' };
function detectEmo(text) {
  const t = cmdText(text);
  for (const k in EMO_VERBS) if (new RegExp(CMD_LEAD + escRe(k) + '\\b').test(t)) return EMO_VERBS[k];
  const pats = [
    /(?:fai|fammi|mostrami|mostra|metti|hai)\s+(?:la|una|quella)\s+faccia\s+(?:da\s+|di\s+)?(?:un[oa]?\s+|tipo\s+)?(?:più\s+)?([\p{L}]+)/u,
    /(?:^|\s)(?:sii|sembra|sembri|diventa|mostrati|fai finta di essere|fingi di essere|ora sei)\s+(?:più\s+|molto\s+|un po'\s+)?([\p{L}]+)/u,
    /(?:^|\s)fai\s+(?:il|lo|la|l')\s*([\p{L}]+)/u
  ];
  for (const re of pats) { const m = re.exec(t); if (m) { const e = normEmo(m[1]); if (e && e !== 'neutro' && e !== 'ascolto') return e; } }
  return null;
}

const act = { kind: null, t0: 0, dur: 0, fxAt: 0 };
let offMode = false, lastWrapT = '';
function startAction(name) {
  const a = ACTIONS[name]; if (!a) return;
  dbg('azione', 'eseguo: ' + name);
  if (name === 'dormi' || name === 'spegniti') { goSleep(name === 'spegniti'); return; }
  if (name === 'sveglia') { if (sleeping) activity(); setMood('sorpreso', { temp: 1200 }); return; }
  if (sleeping) activity();
  act.kind = name; act.t0 = performance.now(); act.dur = a.dur; act.fxAt = 0;
  if (a.mood) setMood(a.mood, { i: a.moodI ?? 1, temp: a.dur + 300 });
  if (name === 'urla') { haptic([60, 40, 140]); burstFx('anger'); }
  else if (ACT_HAPTIC[name]) haptic(ACT_HAPTIC[name]);
  if (name === 'piangi') burstFx('tear');
  const ah = ACT_HANDS[name]; if (ah) handAdd(ah, a.dur, 1);
}
// le azioni coinvolgono anche le mani
const ACT_HANDS = { balla: 'alto', canta: 'apre', ridi: 'applauso', piangi: 'occhi', urla: 'borsa', nasconditi: 'occhi', mangia: 'chef', salta: 'alto', nega: 'ditino', annuisci: 'pollice' };
function endAction() {
  const k = act.kind; act.kind = null;
  if (k === 'esci' || k === 'nasconditi') { setMood(k === 'esci' ? 'felice' : 'malizioso', { temp: 1800 }); if (!busy && !talking) showBubble(k === 'esci' ? 'Rieccomi!' : 'Cucù!'); }
  if (k === 'mangia' && !busy && !talking) { setMood('sollevato', { temp: 1800 }); showBubble('Gnam! Ora sì che ragiono meglio.'); }
  if (mic.want && convMode()) scheduleRelisten();
}
// a letto: occhi chiusi e "Z"; spento: anche lo schermo si abbassa e il microfono si chiude. Un tocco lo risveglia
function goSleep(off = false) {
  dbg('azione', off ? 'mi spengo' : 'vado a dormire');
  act.kind = null;
  abortListening(); clearTimeout(mic.restart);
  if (off) { offMode = true; document.body.classList.add('off'); mic.want = false; }
  sleeping = true; sleepCmd = true; setPhase('idle');
  setMood('assonnato', { temp: 1e9 });
  yawnAt = performance.now() + 200;
}
