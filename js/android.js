/* Kairos — App Android: collega la pagina al telefono quando gira dentro l'APK (window.KairosAndroid).
   Va caricato PER PRIMO (prima di core.js): nel browser non fa nulla.
   La WebView di Android non ha la Web Speech API: qui SpeechRecognition e speechSynthesis vengono
   ricostruiti sopra il riconoscimento vocale e la voce di Android (vedi android/…/KairosBridge.java),
   con le stesse interfacce del browser, così il resto di Kairos (mic.js, voice.js) non cambia.
   In più: schermo sempre acceso (wakeLock), salvataggio dei file nella cartella Download e lavoro in secondo piano (KairosBg). */
'use strict';
(() => {
  const A = window.KairosAndroid;
  if (!A) return;
  window.KAIROS_APP = true;
  document.documentElement.classList.add('android-app');

  // eventi dal telefono: window.__kairosNative(tipo, dati)
  const H = {};
  const on = (t, f) => (H[t] || (H[t] = [])).push(f);
  window.__kairosNative = (t, d) => { for (const f of H[t] || []) { try { f(d || {}); } catch (e) { console.error('[android]', t, e); } } };
  const mkEvent = (type, extra) => { const e = new Event(type); try { Object.assign(e, extra); } catch {} return e; };
  const fire = (tgt, type, extra) => {
    const e = mkEvent(type, extra);
    try { tgt['on' + type]?.call(tgt, e); } catch (err) { console.error(err); }
    try { tgt.dispatchEvent(e); } catch {}
  };

  /* ---------- riconoscimento vocale ---------- */
  let srAvail = false;
  try { srAvail = A.srAvailable(); } catch {}
  if (srAvail) {
    let nextId = 1, srSvc = '';
    const live = new Map();
    class AndroidRecognition extends EventTarget {
      constructor() { super(); this.lang = ''; this.interimResults = false; this.continuous = false; this.maxAlternatives = 1; this._id = 0; }
      start() {
        if (this._id) throw new DOMException('già in ascolto', 'InvalidStateError');
        this._id = nextId++; live.set(this._id, this);
        A.srStart(this._id, this.lang || document.documentElement.lang || 'it-IT', !!this.interimResults);
      }
      stop() { if (this._id) A.srStop(this._id); }
      abort() {
        const id = this._id; if (!id) return;
        A.srAbort(id);
        setTimeout(() => { if (live.get(id) === this) { fire(this, 'error', { error: 'aborted', message: '' }); done(id); } }, 0);
      }
    }
    const done = (id) => { const r = live.get(id); if (!r) return; live.delete(id); r._id = 0; fire(r, 'end'); };
    const R = (d) => live.get(d.id);
    on('srstart', (d) => { const r = R(d); if (r) { fire(r, 'start'); fire(r, 'audiostart'); } });
    on('srspeechstart', (d) => { const r = R(d); if (r) { fire(r, 'soundstart'); fire(r, 'speechstart'); } });
    on('srspeechend', (d) => { const r = R(d); if (r) { fire(r, 'speechend'); fire(r, 'soundend'); } });
    on('srresult', (d) => {
      const r = R(d); if (!r) return;
      if (!d.final && !r.interimResults) return;
      const res = { 0: { transcript: d.text || '', confidence: +d.conf || 0 }, length: 1, isFinal: !!d.final, item(i) { return this[i]; } };
      const list = { 0: res, length: 1, item(i) { return this[i]; } };
      fire(r, 'result', { results: list, resultIndex: 0 });
    });
    on('srerror', (d) => { const r = R(d); if (r) fire(r, 'error', { error: d.error || 'network', message: d.code != null && d.code >= 0 ? `codice Android ${d.code}, servizio ${d.svc || '?'}` : (d.svc ? `servizio ${d.svc}` : '') }); });
    // il ponte ha cambiato servizio o lingua da solo: resta nel registro diagnostico
    on('srlog', (d) => { try { dbg('mic', d.msg); } catch {} });
    on('srstart', (d) => { if (d.svc && d.svc !== srSvc) { srSvc = d.svc; try { dbg('mic', 'riconoscimento vocale di Android: ' + d.svc); } catch {} } });
    on('srend', (d) => done(d.id));
    window.SpeechRecognition = window.webkitSpeechRecognition = AndroidRecognition;
  } else {
    // nessun servizio di riconoscimento vocale sul telefono (di solito manca l'app Google): Kairos lo dice da sé
    try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch {}
    window.SpeechRecognition = window.webkitSpeechRecognition = undefined;
  }

  /* ---------- voce del dispositivo ---------- */
  class AndroidUtterance extends EventTarget {
    constructor(text) { super(); this.text = text == null ? '' : String(text); this.lang = ''; this.voice = null; this.rate = 1; this.pitch = 1; this.volume = 1; }
  }
  let voices = [], uid = 0;
  const utts = new Map();
  const loadVoices = () => {
    try {
      voices = JSON.parse(A.ttsVoices() || '[]').map(v => ({ name: v.name, lang: v.lang, voiceURI: v.name, localService: !!v.local, default: !!v.def }))
        .sort((a, b) => (b.localService - a.localService) || a.name.localeCompare(b.name));
    } catch { voices = []; }
  };
  const synth = Object.assign(new EventTarget(), {
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
    getVoices() { if (!voices.length) loadVoices(); return voices.slice(); },
    speak(u) {
      const id = 'u' + (++uid); utts.set(id, u); u._id = id; this.pending = true;
      const vol = u.volume == null || isNaN(+u.volume) ? 1 : +u.volume;
      A.ttsSpeak(id, String(u.text || ''), u.lang || '', u.voice?.voiceURI || '', +u.rate || 1, +u.pitch || 1, vol);
    },
    cancel() {
      const list = [...utts.values()]; utts.clear(); this.speaking = this.pending = false;
      A.ttsCancel();
      for (const u of list) fire(u, 'error', { error: 'canceled', charIndex: 0, utterance: u });
    },
    pause() {}, resume() {}
  });
  const U = (d) => utts.get(d.id);
  on('ttsstart', (d) => { const u = U(d); if (!u) return; synth.speaking = true; synth.pending = utts.size > 1; fire(u, 'start', { charIndex: 0, utterance: u }); });
  on('ttsboundary', (d) => { const u = U(d); if (u) fire(u, 'boundary', { name: 'word', charIndex: d.charIndex | 0, utterance: u }); });
  const finish = (type) => (d) => {
    const u = U(d); if (!u) return;
    utts.delete(d.id); synth.speaking = utts.size > 0; synth.pending = utts.size > 1;
    fire(u, type, type === 'end' ? { charIndex: u.text.length, utterance: u } : { error: d.error || 'synthesis-failed', charIndex: 0, utterance: u });
  };
  on('ttsend', finish('end'));
  on('ttserror', finish('error'));
  on('ttsvoices', () => { loadVoices(); fire(synth, 'voiceschanged'); });
  try { Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true }); } catch {}
  window.SpeechSynthesisUtterance = AndroidUtterance;
  if (A.ttsReady()) loadVoices();

  /* ---------- schermo sempre acceso: nella WebView navigator.wakeLock manca o viene rifiutato, lo fa l'app ---------- */
  {
    let locks = 0;
    const wakeLock = {
      async request() {
        locks++; A.keepAwake(true);
        const s = new EventTarget(); s.type = 'screen'; s.released = false; s.onrelease = null;
        s.release = async () => {
          if (s.released) return; s.released = true;
          if (--locks <= 0) { locks = 0; A.keepAwake(false); }
          fire(s, 'release');
        };
        return s;
      }
    };
    try { Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true }); } catch {}
  }

  /* ---------- lavoro in secondo piano (simposio, in silenzio): l'app non mette in pausa la pagina e un servizio in primo
     piano, con la sua notifica, tiene acceso il processore anche a schermo spento. Solo dalle APK che lo sanno fare. ---------- */
  if (typeof A.bgStart === 'function') {
    window.KairosBg = {
      start(title, text) { try { A.bgStart(String(title || 'Kairos'), String(text || '')); } catch (e) { console.error('[android] bgStart', e); } },
      update(title, text) { try { A.bgUpdate(String(title || 'Kairos'), String(text || '')); } catch {} },
      stop() { try { A.bgStop(); } catch {} },
      // inizio del simposio: la notifica mostra da quanto dura (cronometro del telefono, avanza anche ad app chiusa)
      since(ms) { try { if (typeof A.bgSince === 'function') A.bgSince(+ms || 0); } catch {} },
      // a lavoro finito: si ferma il servizio e resta una notifica normale (APK vecchie: si aggiorna quella in corso)
      done(title, text) { try { typeof A.bgDone === 'function' ? A.bgDone(String(title), String(text)) : A.bgUpdate(String(title), String(text)); } catch {} }
    };
  }

  /* ---------- file creati da Kairos: li salva il telefono in Download/Kairos ----------
     KairosFiles.save(nome, blob) → { name, uri, mime, path } (il nome vero: Android aggiunge " (1)" se esiste già);
     KairosFiles.openFile(uri, mime) apre il file con l'app predefinita, KairosFiles.openFolder() apre la cartella. */
  let fid = 0;
  const fwait = new Map();
  on('filesaved', (d) => { const w = fwait.get(d.id); if (!w) return; fwait.delete(d.id); d.ok ? w.ok(d) : w.ko(new Error(d.err || 'file non salvato')); });
  const toB64 = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
  window.KairosFiles = {
    folder: 'Download › Kairos',
    async save(name, blob) {
      const data = await toB64(blob);
      return new Promise((ok, ko) => {
        const id = ++fid; fwait.set(id, { ok, ko });
        A.saveFile(id, String(name || 'kairos-file'), blob.type || '', data);
        setTimeout(() => { if (fwait.delete(id)) ko(new Error('il telefono non ha risposto')); }, 60000);
      });
    },
    openFile: (uri, mime) => A.openFile(uri || '', mime || ''),
    openFolder: () => A.openFolder()
  };
  // altri download della pagina (link con "download"): stessa strada
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && /^(blob|data):/.test(this.href)) {
      const name = this.download || 'kairos-file';
      fetch(this.href).then(r => r.blob()).then(b => KairosFiles.save(name, b))
        .then(r => { try { toast(`Salvato «${r.name}» in Download, cartella Kairos`); } catch {} })
        .catch(e => { try { toast('Non salvato: ' + e.message); } catch {} });
      return;
    }
    return click.call(this);
  };
})();
