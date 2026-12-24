/* Kairos — Scrittura di file e documenti (Markdown, PDF, Word…).
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- file e documenti: scrive Markdown, PDF, Word, HTML, testo, CSV, JSON o codice e li salva ----------
   "scrivi un PDF con il riassunto", "salvami un file Word con la lettera", "crea un Markdown con la lista della spesa":
   il modello mette il tag [file:nome.estensione|cosa deve contenere] (oppure lo riconosciamo dalla frase) e dice una frase breve.
   Poi, a risposta finita:
   1. un secondo giro del modello scrive il contenuto completo (in Markdown per i documenti, grezzo per CSV, JSON e codice),
      con la conversazione recente come contesto, così "fammi un PDF con quello che ci siamo detti" funziona;
   2. il contenuto diventa il formato chiesto, senza librerie esterne (funziona anche offline):
      PDF scritto a mano (font standard Helvetica/Courier, titoli, elenchi, tabelle, citazioni, codice, numeri di pagina),
      Word .docx (pacchetto ZIP con document.xml e stili), HTML impaginato, testo semplice;
   3. il file viene salvato nella cartella che l'utente ha autorizzato (File System Access: il browser chiede il permesso di
      scrittura, che si dà una volta in Impostazioni → Assistente → File o toccando "Salva" la prima volta). Senza un tocco
      recente il browser non mostra la richiesta: compare un pulsante da toccare. Dove le cartelle non sono disponibili
      (iPhone, Android) il file viene scaricato (cartella Download) o condiviso. */
const FILE_TAG = /^\[\s*(?:file|documento|doc|salva[ _-]?file|crea[ _-]?file)\s*[:=]\s*([^\]|]+?)\s*(?:\|\s*([^\]]*?)\s*)?\]$/i;
const FILE_MIME = { md: 'text/markdown', txt: 'text/plain', pdf: 'application/pdf', html: 'text/html', htm: 'text/html', csv: 'text/csv', json: 'application/json',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xml: 'application/xml', svg: 'image/svg+xml', js: 'text/javascript', css: 'text/css' };
const FILE_DOCS = new Set(['md', 'pdf', 'docx', 'html', 'htm', 'txt']);   // documenti: il modello scrive in Markdown e lo convertiamo
const FILE_EXT_OF = { pdf: 'pdf', word: 'docx', docx: 'docx', doc: 'docx', documento: 'docx', markdown: 'md', md: 'md', txt: 'txt', testo: 'txt', html: 'html', web: 'html',
  csv: 'csv', excel: 'csv', foglio: 'csv', tabella: 'csv', json: 'json', file: 'md' };
const fileExt = (n) => (/\.([a-z0-9]{1,6})$/i.exec(n || '')?.[1] || '').toLowerCase();
function fileName(name, ext) {
  let n = String(name || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  ext = (ext || fileExt(n) || 'md').toLowerCase().replace(/^markdown$/, 'md').replace(/^word$/, 'docx').replace(/^doc$/, 'docx');
  if (!n || /^\.?[a-z0-9]{1,6}$/i.test(n)) n = 'kairos-' + new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
  if (fileExt(n) !== ext) n = n.replace(/\.(?:md|markdown|txt|pdf|docx?|html?|csv|json)$/i, '') + '.' + ext;
  return n;
}
function fileOfTag(whole) {
  const m = FILE_TAG.exec(whole); if (!m) return null;
  const raw = m[1].trim(), ext = fileExt(raw) || FILE_EXT_OF[raw.toLowerCase()] || 'md';
  return { name: fileName(FILE_EXT_OF[raw.toLowerCase()] ? '' : raw, ext), about: (m[2] || '').trim().slice(0, 400) };
}
// dalla frase dell'utente, se il modello si dimentica il tag: "scrivi un pdf con…", "salva in un file word…"
function detectFile(text) {
  const t = (text || '').toLowerCase();
  if (!/\b(scriv\w*|cre[ai]\w*|fa(?:mmi|i|re|resti)|prepar\w*|salv\w*|gener\w*|esport\w*|redig\w*|metti\w*|trasform\w*|convert\w*)\b/.test(t)) return null;
  const m = /\b(?:in |un |una |il |nel |come |formato )\s*(?:file |documento )?(pdf|word|docx|markdown|md|txt|html|csv|excel|json)\b/.exec(t)
    || /\b(pdf|word|docx|markdown|file di testo|pagina html|csv|json)\b/.exec(t)
    || /\b(?:un|in un|nel|sul)\s+(file|documento)\b/.exec(t);
  if (!m) return null;
  const w = m[1] === 'file di testo' ? 'txt' : m[1] === 'pagina html' ? 'html' : m[1];
  const ext = FILE_EXT_OF[w] || 'md';
  const named = /\b(?:chiamat[oa]|di nome|nome)\s+[«"“']?([\w .-]{2,40}?)[»"”']?(?=[,.;!?]|$)/i.exec(text);
  const topic = /\b(?:su|sul|sulla|sui|sulle|sullo|riguardo a|riguardo al|di|del|della|con)\s+(.{3,40}?)(?=[,.;!?]|$)/i.exec(text.replace(m[0], ' '));
  const slug = (named?.[1] || topic?.[1] || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return { name: fileName(slug, ext), about: '' };
}

/* --- Markdown → blocchi (titoli, paragrafi, elenchi, citazioni, codice, tabelle, righe) --- */
function mdBlocks(md) {
  const L = String(md || '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  let para = [];
  const flush = () => { if (para.length) { out.push({ t: 'p', text: para.join(' ') }); para = []; } };
  for (let k = 0; k < L.length; k++) {
    const line = L[k], tr = line.trim();
    if (/^```/.test(tr)) { flush(); const code = []; for (k++; k < L.length && !/^```/.test(L[k].trim()); k++) code.push(L[k]); out.push({ t: 'code', text: code.join('\n') }); continue; }
    if (!tr) { flush(); continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(tr))) { flush(); out.push({ t: 'h', level: m[1].length, text: m[2].replace(/\s*#+$/, '') }); continue; }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(tr)) { flush(); out.push({ t: 'hr' }); continue; }
    if ((m = /^(\s*)([-*+•]|\d+[.)])\s+(.*)$/.exec(line))) {
      flush(); const ord = /\d/.test(m[2]);
      out.push({ t: 'li', depth: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), ord, n: ord ? parseInt(m[2]) : 0, text: m[3].replace(/^\[( |x)\]\s*/i, (x, c) => c === ' ' ? '☐ ' : '☑ ') }); continue;
    }
    if (/^>/.test(tr)) { flush(); const q = [tr.replace(/^>\s?/, '')]; while (k + 1 < L.length && /^>/.test(L[k + 1].trim())) q.push(L[++k].trim().replace(/^>\s?/, '')); out.push({ t: 'quote', text: q.join(' ') }); continue; }
    if (/^\|.*\|$/.test(tr)) {
      flush(); const rows = [];
      for (; k < L.length && /^\|.*\|$/.test(L[k].trim()); k++) { const r = L[k].trim().slice(1, -1).split('|').map(c => c.trim()); if (!r.every(c => /^:?-{2,}:?$/.test(c))) rows.push(r); }
      k--; if (rows.length) out.push({ t: 'table', rows }); continue;
    }
    para.push(tr);
  }
  flush();
  return out;
}
// testo con **grassetto**, *corsivo*, `codice` e [link](url) → pezzi con lo stile
function mdInline(text) {
  const runs = [], re = /(\*\*|__)(.+?)\1|(\*|_)(?!\s)(.+?)\3(?![\w])|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m;
  const push = (t, st = {}) => { if (t) runs.push({ text: t, ...st }); };
  while ((m = re.exec(text))) {
    push(text.slice(last, m.index));
    if (m[2] != null) { for (const r of mdInline(m[2])) runs.push({ ...r, b: true }); }
    else if (m[4] != null) { for (const r of mdInline(m[4])) runs.push({ ...r, i: true }); }
    else if (m[5] != null) push(m[5], { code: true });
    else push(m[6] + (m[7] && m[7] !== m[6] ? ` (${m[7]})` : ''), { link: m[7] });
    last = re.lastIndex;
  }
  push(text.slice(last));
  return runs;
}
const mdPlain = (t) => mdInline(t).map(r => r.text).join('');
const escX = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* --- testo semplice --- */
function mdToTxt(md) {
  return mdBlocks(md).map(b => b.t === 'h' ? (b.level <= 2 ? mdPlain(b.text).toUpperCase() : mdPlain(b.text)) + '\n' + (b.level <= 2 ? '='.repeat(Math.min(60, mdPlain(b.text).length)) : '')
    : b.t === 'li' ? '  '.repeat(b.depth) + (b.ord ? b.n + '. ' : '• ') + mdPlain(b.text)
    : b.t === 'quote' ? '  « ' + mdPlain(b.text) + ' »' : b.t === 'code' ? b.text.replace(/^/gm, '    ')
    : b.t === 'hr' ? '----------' : b.t === 'table' ? b.rows.map(r => r.map(mdPlain).join(' | ')).join('\n') : mdPlain(b.text)).join('\n\n').replace(/\n{3,}/g, '\n\n') + '\n';
}
/* --- HTML impaginato --- */
function mdToHtml(md, title) {
  const inl = (t) => mdInline(t).map(r => { let h = escX(r.text); if (r.code) h = `<code>${h}</code>`; if (r.b) h = `<strong>${h}</strong>`; if (r.i) h = `<em>${h}</em>`;
    if (r.link && /^https?:/i.test(r.link)) h = `<a href="${escX(r.link)}">${escX(r.text.replace(/ \(https?:[^)]*\)$/, ''))}</a>`; return h; }).join('');
  let html = '', list = [];
  const closeLists = (d = -1) => { while (list.length && list.length - 1 > d) html += `</${list.pop()}>`; };
  for (const b of mdBlocks(md)) {
    if (b.t !== 'li') closeLists();
    if (b.t === 'h') html += `<h${b.level}>${inl(b.text)}</h${b.level}>`;
    else if (b.t === 'p') html += `<p>${inl(b.text)}</p>`;
    else if (b.t === 'li') {
      closeLists(b.depth);
      while (list.length <= b.depth) { const tag = b.ord ? 'ol' : 'ul'; html += `<${tag}>`; list.push(tag); }
      html += `<li>${inl(b.text)}</li>`;
    }
    else if (b.t === 'quote') html += `<blockquote>${inl(b.text)}</blockquote>`;
    else if (b.t === 'code') html += `<pre><code>${escX(b.text)}</code></pre>`;
    else if (b.t === 'hr') html += '<hr>';
    else if (b.t === 'table') html += '<table>' + b.rows.map((r, k) => '<tr>' + r.map(c => k ? `<td>${inl(c)}</td>` : `<th>${inl(c)}</th>`).join('') + '</tr>').join('') + '</table>';
  }
  closeLists();
  return `<!DOCTYPE html>\n<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escX(title)}</title>` +
    '<style>body{font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:42em;margin:3em auto;padding:0 1.2em;color:#1b1a18}h1,h2,h3{line-height:1.25;letter-spacing:-.01em}h2,h3{margin-top:1.8em}hr{border:0;border-top:1px solid #dedad3;margin:2em 0}' +
    'blockquote{margin:1.2em 0;padding:0 0 0 1.2em;border-left:1px solid #b9b4aa;color:#6a6761}pre{background:#f5f3ef;padding:1em;overflow:auto;border-radius:6px}code{font-family:ui-monospace,Consolas,monospace;font-size:.92em}' +
    'table{border-collapse:collapse;margin:1.2em 0}th,td{border-bottom:1px solid #dedad3;padding:.5em 1.4em .5em 0;text-align:left;vertical-align:top}th{border-color:#1b1a18}a{color:inherit;text-underline-offset:3px}</style></head><body>\n' + html + '\n</body></html>\n';
}

/* --- PDF scritto a mano: A4, font standard (non serve incorporarli), testo in WinAnsi --- */
const PDF_W = { // larghezze (millesimi di em) dei caratteri 32-126 di Helvetica e Helvetica-Bold
  r: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  b: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]
};
// i segni oltre l'ASCII, per codice WinAnsi: [normale, grassetto]; le lettere accentate sono larghe come la lettera, tranne la i
const PDF_WX = { 130: [222, 278], 132: [333, 500], 133: [1000, 1000], 145: [222, 278], 146: [222, 278], 147: [333, 500], 148: [333, 500], 149: [350, 350], 151: [1000, 1000], 153: [1000, 1000], 160: [278, 278], 161: [333, 333], 166: [260, 280], 168: [333, 333], 169: [737, 737], 170: [370, 370], 172: [584, 584], 173: [333, 333], 174: [737, 737], 175: [333, 333], 176: [400, 400], 177: [584, 584], 178: [333, 333], 179: [333, 333], 180: [333, 333], 181: [556, 611], 182: [537, 556], 183: [278, 278], 184: [333, 333], 185: [333, 333], 186: [365, 365], 188: [834, 834], 189: [834, 834], 190: [834, 834], 191: [611, 611], 198: [1000, 1000], 208: [722, 722], 215: [584, 584], 216: [778, 778], 222: [667, 667], 223: [611, 611], 230: [889, 889], 236: [278, 278], 237: [278, 278], 238: [278, 278], 239: [278, 278], 240: [556, 611], 247: [584, 584], 248: [611, 611], 254: [556, 611] };
const WINANSI = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153, '☐': 111, '☑': 120 };
function pdfChar(ch) {
  const c = ch.codePointAt(0);
  if (WINANSI[ch]) return WINANSI[ch];
  if (c >= 32 && c < 127) return c;
  if (c >= 160 && c < 256) return c;
  const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return base && base.codePointAt(0) < 127 && base !== ch ? base.codePointAt(0) : 63;   // "?" se non è rappresentabile
}
function pdfWidth(text, font, size) {
  if (font === 'F5') return text.length * .6 * size;
  const bold = font === 'F2' || font === 'F4', W = bold ? PDF_W.b : PDF_W.r; let w = 0;
  for (const ch of text) { const c = pdfChar(ch), x = PDF_WX[c]; if (x) { w += x[+bold]; continue; } const base = c >= 32 && c < 127 ? c : (ch.normalize('NFD').replace(/[̀-ͯ]/g, '').codePointAt(0) || 97); w += (base >= 32 && base < 127 ? W[base - 32] : 556); }
  return w / 1000 * size;
}
const pdfStr = (t) => '(' + Array.from(t).map(ch => { const c = pdfChar(ch); return c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0'); }).join('') + ')';
function mdToPdf(md, title) {
  const PW = 595.28, PH = 841.89, M = 56, MAXW = PW - 2 * M, pages = [];
  let ops = [], y = PH - M;
  pages.push(ops);
  const need = (h) => { if (y - h < M + 14) { ops = []; pages.push(ops); y = PH - M; } };
  const fontOf = (r, base) => r.code ? 'F5' : (r.b || base === 'b') && r.i ? 'F4' : (r.b || base === 'b') ? 'F2' : r.i ? 'F3' : 'F1';
  // scrive un paragrafo con stili misti andando a capo sulle parole
  const flow = (runs, size, x0, width, opt = {}) => {
    const lh = size * (opt.lh || 1.38), words = [];
    for (const r of runs) for (const part of r.text.split(/(\s+)/)) if (part) words.push({ text: part, font: fontOf(r, opt.base), space: /^\s+$/.test(part) });
    let line = [], lw = 0, first = true;
    const emit = () => {
      while (line.length && line[line.length - 1].space) line.pop();
      need(lh); y -= lh;
      let x = x0;
      if (first && opt.prefix) { ops.push(`BT /${opt.prefixFont || 'F1'} ${size} Tf ${(x0 - opt.prefixW).toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(opt.prefix)} Tj ET`); }
      for (const w of line) { const tw = pdfWidth(w.space ? ' ' : w.text, w.font, size); if (!w.space) ops.push(`BT /${w.font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(w.text)} Tj ET`); x += tw; }
      line = []; lw = 0; first = false;
    };
    for (const w of words) {
      const tw = pdfWidth(w.space ? ' ' : w.text, w.font, size);
      if (w.space && !line.length) continue;
      if (!w.space && lw + tw > width && line.length) emit();
      if (!w.space && tw > width) {   // parola più lunga della riga: la spezziamo
        let chunk = '';
        for (const ch of w.text) { if (pdfWidth(chunk + ch, w.font, size) > width - lw) { line.push({ ...w, text: chunk }); emit(); chunk = ''; } chunk += ch; }
        line.push({ ...w, text: chunk }); lw += pdfWidth(chunk, w.font, size); continue;
      }
      line.push(w); lw += tw;
    }
    if (line.length || first) emit();
  };
  if (title) { flow([{ text: title, b: true }], 22, M, MAXW, { lh: 1.2 }); y -= 6; ops.push(`0.87 0.85 0.83 RG 0.8 w ${M} ${y.toFixed(2)} m ${(PW - M)} ${y.toFixed(2)} l S 0 0 0 RG`); y -= 14; }
  const blocks = mdBlocks(md);
  // il primo titolo uguale al titolo del documento non va ripetuto
  if (title && blocks[0]?.t === 'h' && mdPlain(blocks[0].text).trim().toLowerCase() === title.trim().toLowerCase()) blocks.shift();
  for (const b of blocks) {
    if (b.t === 'h') { const size = [0, 19, 15.5, 13, 12, 11.5, 11][b.level]; y -= b.level <= 2 ? 10 : 6; need(size * 3); flow(mdInline(b.text), size, M, MAXW, { base: 'b', lh: 1.25 }); y -= 4; }
    else if (b.t === 'p') { flow(mdInline(b.text), 11, M, MAXW); y -= 6; }
    else if (b.t === 'li') { const ind = M + 16 + b.depth * 16, pre = b.ord ? b.n + '.' : '•'; flow(mdInline(b.text), 11, ind, MAXW - (ind - M), { prefix: pre, prefixW: pdfWidth(pre, 'F1', 11) + 5 }); y -= 2.5; }
    else if (b.t === 'quote') { const y0 = y; ops.push('0.42 0.4 0.38 rg'); flow(mdInline(b.text), 11, M + 16, MAXW - 16, { base: 'i' }); ops.push('0 0 0 rg', `0.73 0.71 0.67 RG 0.8 w ${M + 5} ${(y0 - 3).toFixed(2)} m ${M + 5} ${(y - 4).toFixed(2)} l S 0 0 0 RG`); y -= 8; }
    else if (b.t === 'code') { for (const l of b.text.split('\n')) flow([{ text: l || ' ', code: true }], 9.5, M + 10, MAXW - 10, { lh: 1.3 }); y -= 8; }
    else if (b.t === 'hr') { need(14); y -= 7; ops.push(`0.87 0.85 0.83 RG 0.8 w ${M} ${y.toFixed(2)} m ${PW - M} ${y.toFixed(2)} l S 0 0 0 RG`); y -= 7; }
    else if (b.t === 'table') {
      const cols = Math.max(...b.rows.map(r => r.length)), cw = MAXW / cols, size = cols > 4 ? 9 : 10, lh = size * 1.3;
      y -= 5;
      for (const [k, r] of b.rows.entries()) {
        // altezza della riga: la cella con più righe
        const lines = r.map(c => { let n = 1, w = 0; for (const word of mdPlain(c).split(/\s+/)) { const ww = pdfWidth(word + ' ', k ? 'F1' : 'F2', size); if (w + ww > cw - 8 && w) { n++; w = 0; } w += ww; } return n; });
        const rh = Math.max(...lines) * lh + 6;
        need(rh); const top = y;
        for (let j = 0; j < cols; j++) { y = top - 2; flow(mdInline(r[j] || ''), size, M + j * cw + 4, cw - 8, { base: k ? '' : 'b', lh: 1.3 }); }
        ops.push(`${k ? '0.87 0.85 0.83 RG 0.6' : '0.11 0.1 0.09 RG 0.8'} w ${M} ${(top - rh).toFixed(2)} m ${PW - M} ${(top - rh).toFixed(2)} l S 0 0 0 RG`); y = top - rh;
      }
      y -= 8;
    }
  }
  // oggetti: catalogo, pagine, 5 font, poi pagina + contenuto per ogni pagina
  const objs = [], fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Courier'];
  const nPages = pages.length, first = 3 + fonts.length;
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${pages.map((_, k) => `${first + 2 * k} 0 R`).join(' ')}] /Count ${nPages} >>`);
  for (const f of fonts) objs.push(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
  const res = `<< /Font << ${fonts.map((_, k) => `/F${k + 1} ${3 + k} 0 R`).join(' ')} >> >>`;
  pages.forEach((p, k) => {
    const foot = `BT /F1 8.5 Tf ${(PW / 2 - 12).toFixed(2)} 30 Td 0.42 0.4 0.38 rg ${pdfStr(`${k + 1} / ${nPages}`)} Tj ET`;
    const stream = p.join('\n') + '\n' + foot;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources ${res} /Contents ${first + 2 * k + 1} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  objs.push(`<< /Title ${pdfStr(title || '')} /Producer (Kairos) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}) >>`);
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const xref = [];
  objs.forEach((o, k) => { xref.push(out.length); out += `${k + 1} 0 obj\n${o}\nendobj\n`; });
  const xs = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + xref.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xs}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length); for (let k = 0; k < out.length; k++) bytes[k] = out.charCodeAt(k) & 255;
  return new Blob([bytes], { type: 'application/pdf' });
}

/* --- ZIP senza compressione (serve al .docx) --- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xFFFFFFFF; for (let k = 0; k < b.length; k++) c = CRC_T[(c ^ b[k]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = typeof text === 'string' ? enc.encode(text) : text, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return [...parts, ...central, new Uint8Array(e.buffer)];
}
/* --- Word .docx --- */
function mdToDocx(md, title) {
  const run = (r, extra = '') => `<w:r><w:rPr>${extra}${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:shd w:val="clear" w:fill="F5F3EF"/>' : ''}${r.link ? '<w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${escX(r.text)}</w:t></w:r>`;
  const runs = (t, extra) => mdInline(t).map(r => run(r, extra)).join('');
  const para = (inner, ppr = '') => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${inner}</w:p>`;
  let body = title ? para(runs(title), '<w:pStyle w:val="Title"/>') : '';
  const blocks = mdBlocks(md);
  if (title && blocks[0]?.t === 'h' && mdPlain(blocks[0].text).trim().toLowerCase() === title.trim().toLowerCase()) blocks.shift();
  for (const b of blocks) {
    if (b.t === 'h') body += para(runs(b.text), `<w:pStyle w:val="Heading${Math.min(3, b.level)}"/>`);
    else if (b.t === 'p') body += para(runs(b.text));
    else if (b.t === 'li') body += para(run({ text: (b.ord ? b.n + '.' : '•') + '\t' }) + runs(b.text), `<w:tabs><w:tab w:val="left" w:pos="${720 + b.depth * 360}"/></w:tabs><w:spacing w:after="60"/><w:ind w:left="${720 + b.depth * 360}" w:hanging="360"/>`);
    else if (b.t === 'quote') body += para(runs(b.text, '<w:i/><w:color w:val="6A6761"/>'), '<w:pBdr><w:left w:val="single" w:sz="6" w:space="10" w:color="B9B4AA"/></w:pBdr><w:ind w:left="360"/>');
    else if (b.t === 'code') body += b.text.split('\n').map(l => para(run({ text: l, code: true }), '<w:spacing w:after="0"/>')).join('') + para('');
    else if (b.t === 'hr') body += para('', '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="DEDAD3"/></w:pBdr>');
    else if (b.t === 'table') {
      const cols = Math.max(...b.rows.map(r => r.length)), w = Math.floor(9000 / cols);
      body += `<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/><w:tblBorders>${['bottom', 'insideH'].map(s => `<w:${s} w:val="single" w:sz="4" w:color="DEDAD3"/>`).join('')}</w:tblBorders></w:tblPr>` +
        `<w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>` +
        b.rows.map((r, k) => `<w:tr>${Array.from({ length: cols }, (_, j) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${k ? '' : '<w:tcBorders><w:bottom w:val="single" w:sz="6" w:color="1B1A18"/></w:tcBorders>'}</w:tcPr>${para(runs(r[j] || '', k ? '' : '<w:b/>'), '<w:spacing w:after="0"/>')}</w:tc>`).join('')}</w:tr>`).join('') + '</w:tbl>' + para('');
    }
  }
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const st = (id, name, rpr, ppr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    st('Title', 'Title', '<w:b/><w:color w:val="1B1A18"/><w:sz w:val="48"/>', '<w:spacing w:after="240"/>') +
    st('Heading1', 'heading 1', '<w:b/><w:color w:val="1B1A18"/><w:sz w:val="34"/>', '<w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/>') +
    st('Heading2', 'heading 2', '<w:b/><w:color w:val="1B1A18"/><w:sz w:val="28"/>', '<w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/>') +
    st('Heading3', 'heading 3', '<w:b/><w:color w:val="1B1A18"/><w:sz w:val="24"/>', '<w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/>') + '</w:styles>';
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
    ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escX(title || '')}</dc:title><dc:creator>${escX(S.name || 'Kairos')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['word/document.xml', doc], ['word/styles.xml', styles]
  ];
  return new Blob(zipStore(files), { type: FILE_MIME.docx });
}
// contenuto (Markdown o grezzo) → file del formato chiesto
function buildFile(name, content) {
  const ext = fileExt(name), title = (/^#\s+(.+)$/m.exec(content)?.[1] || name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')).replace(/[*_`#]/g, '').trim();
  if (ext === 'pdf') return mdToPdf(content, title);
  if (ext === 'docx') return mdToDocx(content, title);
  if (ext === 'html' || ext === 'htm') return new Blob([/^\s*<!doctype|^\s*<html/i.test(content) ? content : mdToHtml(content, title)], { type: 'text/html' });
  if (ext === 'txt') return new Blob([mdToTxt(content)], { type: 'text/plain;charset=utf-8' });
  return new Blob([content.endsWith('\n') ? content : content + '\n'], { type: (FILE_MIME[ext] || 'text/plain') + ';charset=utf-8' });
}

/* --- cartella autorizzata (File System Access), ricordata tra una visita e l'altra --- */
const fsx = { dir: undefined };
const fsDb = () => new Promise((ok, ko) => { const r = indexedDB.open('kairos-fs', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function fsStore(v) { const db = await fsDb(); return new Promise((ok, ko) => { const tx = db.transaction('h', 'readwrite'); v ? tx.objectStore('h').put(v, 'dir') : tx.objectStore('h').delete('dir'); tx.oncomplete = () => ok(); tx.onerror = () => ko(tx.error); }); }
async function fsLoad() {
  if (fsx.dir !== undefined) return fsx.dir;
  try { const db = await fsDb(); fsx.dir = await new Promise(ok => { const r = db.transaction('h').objectStore('h').get('dir'); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); }
  catch { fsx.dir = null; }
  return fsx.dir;
}
const fsCan = () => typeof window.showDirectoryPicker === 'function';
async function fsPerm(d, ask) {
  const o = { mode: 'readwrite' };
  try { if (await d.queryPermission(o) === 'granted') return true; if (ask) return await d.requestPermission(o) === 'granted'; } catch (e) { warn('file', 'permesso non verificabile', e.message); }
  return false;
}
// sceglie (o richiede) la cartella: va chiamata da un tocco dell'utente
async function fsPick() {
  const d = await window.showDirectoryPicker({ id: 'kairos-files', mode: 'readwrite', startIn: 'documents' });
  if (!await fsPerm(d, true)) throw new Error('permesso di scrittura negato');
  fsx.dir = d; await fsStore(d).catch(e => warn('file', 'cartella non ricordata', e.message));
  dbg('file', 'cartella autorizzata', d.name); fsStatus();
  return d;
}
async function fsWrite(d, name, blob) {
  // non sovrascrive: "nota.md", poi "nota (2).md"…
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  let final = name;
  for (let k = 2; k < 100; k++) { try { await d.getFileHandle(final); final = `${stem} (${k})${ext}`; } catch { break; } }
  const fh = await d.getFileHandle(final, { create: true }), w = await fh.createWritable();
  await w.write(blob); await w.close();
  return final;
}
function fsDownload(name, blob) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/* salva il file: cartella già autorizzata → subito; altrimenti, se c'è un tocco recente, chiede il permesso;
   se no lancia 'tap' e il chiamante mostra un pulsante. Senza cartelle (iPhone, Android): download */
async function saveFile(name, blob, gesture = false) {
  // app Android: il telefono lo salva davvero in Download/Kairos e dice il nome con cui l'ha salvato
  if (window.KairosFiles) {
    const r = await KairosFiles.save(name, blob);
    return { name: r.name, where: 'nella cartella Download › Kairos', kind: 'app', path: r.path || `Download/Kairos/${r.name}`, uri: r.uri, mime: r.mime };
  }
  if (fsCan()) {
    const d = await fsLoad();
    if (d && await fsPerm(d, gesture)) { const n = await fsWrite(d, name, blob); return { name: n, where: `nella cartella «${d.name}»`, kind: 'dir', path: `${d.name}/${n}` }; }
    if (gesture) { const nd = d && await fsPerm(d, true) ? d : await fsPick(); const n = await fsWrite(nd, name, blob); return { name: n, where: `nella cartella «${nd.name}»`, kind: 'dir', path: `${nd.name}/${n}` }; }
    const e = new Error('serve un tocco per autorizzare la cartella'); e.code = 'tap'; throw e;
  }
  if (gesture && navigator.canShare?.({ files: [new File([blob], name, { type: blob.type })] }) && /iP(hone|ad|od)/.test(navigator.userAgent)) {
    await navigator.share({ files: [new File([blob], name, { type: blob.type })], title: name });
    return { name, where: 'con la condivisione (scegli «Salva su File»)', kind: 'share', path: '' };
  }
  fsDownload(name, blob);
  return { name, where: 'nella cartella Download', kind: 'download', path: `Download/${name}` };
}

/* ---------- dove ho salvato il file: "dove l'hai salvato?" apre la cartella e mostra il file ----------
   Nell'app Android si apre il gestore file sulla cartella Download › Kairos (e si può aprire il file).
   Nel browser con una cartella autorizzata Kairos mostra il contenuto della cartella con il file evidenziato
   (il browser non può aprire Esplora file/Finder); con i download dice il nome e offre di riaprire il file. */
const lastSaved = Object.assign({ name: '', where: '', kind: '', path: '', uri: '', mime: '', t: 0 }, store.get('kairos.lastSaved', {}));
let lastBlob = null;   // il file appena salvato, per riaprirlo in questa sessione
function rememberSaved(r, blob) {
  Object.assign(lastSaved, { name: r.name, where: r.where, kind: r.kind || '', path: r.path || '', uri: r.uri || '', mime: r.mime || blob.type || '', t: Date.now() });
  lastBlob = blob; store.set('kairos.lastSaved', lastSaved);
}
// apre l'ultimo file salvato; risponde true se si è aperto (il browser può bloccare la scheda se il tocco è lontano)
function openSavedFile() {
  if (lastSaved.kind === 'app' && window.KairosFiles) return KairosFiles.openFile(lastSaved.uri, lastSaved.mime);
  if (lastBlob) { const w = window.open(URL.createObjectURL(lastBlob), '_blank'); if (w) w.opener = null; return !!w; }
  if (lastSaved.kind === 'dir') return fsLoad().then(d => d?.getFileHandle(lastSaved.name)).then(h => h?.getFile()).then(f => { if (f) { const w = window.open(URL.createObjectURL(f), '_blank'); if (w) w.opener = null; } }).catch(() => toast('Non riesco ad aprire il file: tocca «Mostra nella cartella».'));
  toast('Il file è nella cartella Download: aprilo da lì.');
}
// la cartella autorizzata, con il file appena salvato evidenziato
async function showFolder(highlight) {
  const d = await fsLoad();
  if (!d) { toast('Nessuna cartella scelta: si sceglie in Impostazioni, Assistente.'); return; }
  if (!await fsPerm(d, true)) { toast('Serve il permesso per leggere la cartella.'); return; }
  const files = [];
  for await (const [n, h] of d.entries()) {
    if (files.length >= 300) break;
    let t = 0, size = 0;
    if (h.kind === 'file') { try { const f = await h.getFile(); t = f.lastModified; size = f.size; } catch {} }
    files.push({ n, h, dir: h.kind === 'directory', t, size });
  }
  files.sort((a, b) => (b.n === highlight) - (a.n === highlight) || b.dir - a.dir || b.t - a.t);
  let box = $('folderView');
  if (!box) { box = document.createElement('div'); box.id = 'folderView'; box.className = 'folder-view'; document.body.appendChild(box); }
  const kb = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  box.innerHTML = `<div class="fv-head"><b>${esc(d.name)}</b><button type="button" data-x aria-label="Chiudi">${ic('close')}</button></div><ul></ul>`;
  const ul = box.querySelector('ul');
  for (const f of files) {
    const li = document.createElement('li'); if (f.n === highlight) li.className = 'hit';
    li.innerHTML = `<span>${esc(f.n)}${f.dir ? '/' : ''}</span><small>${f.dir ? '' : kb(f.size) + ' · ' + new Date(f.t).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small>`;
    if (!f.dir) li.addEventListener('click', async () => { const file = await f.h.getFile(); const w = window.open(URL.createObjectURL(file), '_blank'); if (w) w.opener = null; });
    ul.appendChild(li);
  }
  if (!files.length) ul.innerHTML = '<li><span>La cartella è vuota.</span></li>';
  box.querySelector('[data-x]').addEventListener('click', () => box.classList.remove('show'));
  box.classList.add('show');
  box.querySelector('li.hit')?.scrollIntoView({ block: 'center' });
}
function showSavedLocation(highlight = lastSaved.name) {
  if (lastSaved.kind === 'app' && window.KairosFiles) return KairosFiles.openFolder();
  if (lastSaved.kind === 'dir') return showFolder(highlight).catch(e => toast('Non riesco a leggere la cartella: ' + e.message));
  toast(lastSaved.kind === 'download' ? 'È nella cartella Download: aprila dall\'app File.' : 'Non posso aprire quella cartella.');
}
function savedCard(r, keep = false) {   // keep: resta finché non la tocchi
  launchCard({ title: `${r.name}, salvato ${r.where}`, keep, extra: [
    { label: 'Apri', primary: true, fn: openSavedFile },
    ...(r.kind === 'app' || r.kind === 'dir' ? [{ label: 'Mostra nella cartella', fn: () => showSavedLocation(r.name) }] : [])] });
}
// "dove l'hai salvato?", "dov'è il file?", "aprimi la cartella": risposta immediata, senza il modello
function detectFileWhere(text) {
  const t = String(text || '').toLowerCase().replace(/[’`]/g, "'");
  if (t.length > 140 || detectFile(t)) return false;   // "scrivi un pdf su dove andare" è una richiesta di file
  const where = /\bdov(?:e\b|')/.test(t) && (/\b(?:l'|lo |la |li |le )?ha(?:i)?\s+(?:salvat|mess|mettut|scritt|creat)\w*/.test(t) || /\b(?:file|documento|documenti|pdf|word|docx|markdown|cartella|salvat\w*)\b/.test(t));
  const open = /\b(?:apri(?:mi)?|mostra(?:mi)?|fammi vedere|fai vedere|fammi trovare)\b.{0,25}\b(?:la cartella|cartella dei file|il file (?:salvat\w*|che hai \w+)|dove l'?ha(?:i)? (?:salvat|mess)\w*|dove lo ha(?:i)? (?:salvat|mess)\w*|dove (?:è|sta) il file)/.test(t);
  return where || open;
}
function fileWhereAnswer() {
  if (!lastSaved.name) return { text: 'Non ho ancora salvato nessun file. Chiedimi di scriverne uno, per esempio «salvami un PDF con la lista della spesa».', act: null };
  const n = lastSaved.name;
  if (lastSaved.kind === 'app') return { text: `L'ho salvato nella cartella Download, dentro Kairos: si chiama ${n}. Te la apro.`, act: () => KairosFiles.openFolder() };
  if (lastSaved.kind === 'dir') return { text: `È ${lastSaved.where.replace(/«|»/g, '')}, si chiama ${n}. Te la mostro.`, act: () => showSavedLocation(n) };
  if (lastSaved.kind === 'download') return { text: `È nella cartella Download del dispositivo, si chiama ${n}. Dal browser non posso aprire la cartella, ma posso riaprirti il file.`, act: null };
  return { text: `L'ho condiviso ${lastSaved.where.replace(/^con /, 'con ')}: si chiama ${n}, è dove hai scelto di salvarlo.`, act: null };
}
function fsStatus() {
  const out = $('fsOut'); if (!out) return;
  if (!fsCan()) { out.textContent = 'I file finiscono nei download.'; return; }
  fsLoad().then(async d => { out.textContent = d ? `Cartella: «${d.name}».` : 'Te la chiederò al primo file.'; });
}
$('btnFsPick')?.addEventListener('click', () => fsPick().then(d => toast(`Salverò i file in «${d.name}»`)).catch(e => { if (e.name !== 'AbortError') toast('Cartella non autorizzata: ' + e.message); }));
$('btnFsForget')?.addEventListener('click', async () => { fsx.dir = null; await fsStore(null).catch(() => {}); fsStatus(); toast('Cartella dimenticata'); });
fsStatus();

// il modello scrive il contenuto del file (un giro a parte, senza voce, con molto più spazio)
async function fileContent(req, userText) {
  const ext = fileExt(req.name), doc = FILE_DOCS.has(ext);
  const sys = `Sei ${S.name}, un assistente che scrive file per l'utente. ` + (doc
    ? `Scrivi il contenuto COMPLETO del documento «${req.name}» in Markdown: un titolo con #, sezioni con ## e ###, paragrafi chiari, elenchi puntati o numerati, **grassetto** per i punti chiave, tabelle Markdown quando servono. ` +
      'Scrivi in italiano (salvo richiesta diversa), in modo curato e utile, con tutti i dettagli che servono. '
    : `Scrivi il contenuto COMPLETO e valido del file «${req.name}» (formato ${ext.toUpperCase()}), pronto da salvare così com'è. `) +
    'Rispondi SOLO con il contenuto del file: niente frasi prima o dopo, niente tag tra parentesi quadre, niente ``` attorno a tutto il testo. ' +
    'Se l\'utente chiede un riassunto o un resoconto della conversazione, basati sulla conversazione qui sopra.';
  const hist = chatHistory.slice(-20).map(m => ({ role: m.role, content: String(m.content || '').replace(/\[[^\]]*\]/g, '').replace(/\s+\n/g, '\n').trim() })).filter(m => m.content);
  while (hist.length && hist[0].role !== 'user') hist.shift();
  const ask = `Scrivi ora il file «${req.name}».` + (req.about ? ` Contenuto richiesto: ${req.about}.` : '') + (userText ? ` La mia richiesta era: «${userText}».` : '');
  if (hist.length && hist[hist.length - 1].role === 'user') hist[hist.length - 1] = { role: 'user', content: hist[hist.length - 1].content + '\n\n' + ask };
  else hist.push({ role: 'user', content: ask });
  let txt = await callLLM(hist, { system: sys, maxTokens: 6000 });
  txt = String(txt || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const fence = /^```[\w-]*\n([\s\S]*?)\n```\s*$/.exec(txt); if (fence) txt = fence[1];
  if (!txt) throw new Error('il modello non ha scritto niente');
  return txt;
}
const fileJobs = [];
async function writeFileReq(req, userText) {
  const job = { req, t0: Date.now() }; fileJobs.push(job);
  toast(`Scrivo «${req.name}»…`); dbg('file', 'scrivo', req);
  try {
    const content = await fileContent(req, userText);
    const blob = buildFile(req.name, content);
    dbg('file', 'pronto', { nome: req.name, byte: blob.size, ms: Date.now() - job.t0 });
    const done = (r) => {
      rememberSaved(r, blob);
      savedCard(r);
      if (S.tts && !busy && !talking && !listening) speakSegments([{ emo: 'orgoglioso', i: .6, text: `Fatto! Ho salvato ${r.name.replace(/\.(\w+)$/, ' in formato $1')} ${r.where.replace(/«|»/g, '')}.` }], { raw: true });
    };
    try { done(await saveFile(req.name, blob, navigator.userActivation?.isActive)); }
    catch (e) {
      // il browser vuole un tocco per dare il permesso alla cartella, oppure la scelta è stata annullata: pulsante
      if (e.code !== 'tap') dbg('file', 'salvataggio non riuscito: chiedo un tocco', e.name + ': ' + e.message);
      launchCard({ title: `«${req.name}» è pronto`, keep: true, extra: [
        { label: 'Salva nella cartella', primary: true, fn: () => saveFile(req.name, blob, true).then(done).catch(err => { if (err.name !== 'AbortError') { toast('Non salvato: ' + err.message); fsDownload(req.name, blob); } }) },
        { label: 'Scarica', fn: () => { fsDownload(req.name, blob); toast(`«${req.name}» è nei download`); } }] });
      if (S.tts && !busy && !talking) speakSegments([{ emo: 'sereno', i: .6, text: 'Il file è pronto: tocca Salva e scegli la cartella, così ti do il permesso una volta sola.' }], { raw: true });
    }
  } catch (e) {
    warn('file', 'file non scritto', e.message);
    toast(`Non sono riuscito a scrivere «${req.name}»: ${e.message}`);
  } finally { fileJobs.splice(fileJobs.indexOf(job), 1); }
}
const FILE_RULE = () => `FILE: puoi scrivere e salvare file sul dispositivo dell'utente (Markdown, PDF, Word, HTML, testo, CSV, JSON, codice…). ` +
  `Se l'utente ti chiede di scrivere, creare, salvare o esportare un file o un documento, scrivi il tag [file:NOME.ESTENSIONE|cosa deve contenere] ` +
  `(es. [file:lista-spesa.md|lista della spesa per la settimana], [file:lettera-affitto.docx|lettera formale al proprietario per la disdetta], [file:riassunto.pdf|riassunto della nostra conversazione]) ` +
  `e di' solo una frase brevissima (es. "Te lo scrivo subito!"): il contenuto lo scrivi dopo, in un passaggio a parte, e l'app lo salva da sola. ` +
  `Estensioni: .md (predefinita), .pdf, .docx (Word), .html, .txt, .csv (anche per Excel), .json o quella del linguaggio per il codice. Non dire mai che non puoi creare file.\n` +
  (lastSaved.name ? `Ultimo file salvato: «${lastSaved.name}» ${lastSaved.where.replace(/«|»/g, '')}${lastSaved.path ? ' (percorso: ' + lastSaved.path + ')' : ''}. Se l'utente chiede dove l'hai salvato, diglielo con precisione.\n` : '');
