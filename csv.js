// CSV reading and writing. The reader functions are self-contained so they can be stringified into a Worker.
function sniffDelimiter(text) {
  const sample = text.slice(0, 65536), cands = [',', ';', '\t', '|'];
  let best = ',', bestScore = -1;
  for (const d of cands) {
    const counts = []; let inQ = false, n = 0;
    for (let i = 0; i < sample.length && counts.length < 40; i++) {
      const ch = sample[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && ch === d) n++;
      else if (!inQ && ch === '\n') { counts.push(n); n = 0; }
    }
    if (n) counts.push(n);
    if (!counts.length || !counts[0]) continue;
    const same = counts.filter(c => c === counts[0]).length / counts.length;
    const score = same * 1000 + counts[0];
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return best;
}

function parseCSV(text, delim, onProgress) {
  const D = delim.charCodeAt(0), n = text.length, rows = [];
  let row = [], i = 0, tick = 1 << 20;
  if (!n) return rows;
  for (;;) {
    let val, k;
    if (text.charCodeAt(i) === 34) {
      let j = i + 1, out = '';
      for (;;) {
        const q = text.indexOf('"', j);
        if (q < 0) { out += text.slice(j); j = n; break; }
        out += text.slice(j, q);
        if (text.charCodeAt(q + 1) === 34) { out += '"'; j = q + 2; } else { j = q + 1; break; }
      }
      k = j;
      while (k < n) { const c = text.charCodeAt(k); if (c === D || c === 10 || c === 13) break; k++; }
      val = k > j ? out + text.slice(j, k) : out;
    } else {
      k = i;
      while (k < n) { const c = text.charCodeAt(k); if (c === D || c === 10 || c === 13) break; k++; }
      val = text.slice(i, k);
    }
    row.push(val);
    i = k;
    if (i >= n) { rows.push(row); break; }
    const c = text.charCodeAt(i);
    if (c === D) { i++; continue; }
    i += (c === 13 && text.charCodeAt(i + 1) === 10) ? 2 : 1;
    rows.push(row); row = [];
    if (i >= n) break;
    if (onProgress && i > tick) { onProgress(i / n, rows.length); tick = i + (1 << 20); }
  }
  return rows;
}

function decodeBytes(buf) {
  const u8 = new Uint8Array(buf);
  let encoding = 'utf-8', text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(u8); }
  catch { encoding = 'windows-1252'; text = new TextDecoder('windows-1252').decode(u8); }
  const bom = text.charCodeAt(0) === 0xFEFF;
  if (bom) text = text.slice(1);
  let binary = 0;
  for (let i = 0, m = Math.min(text.length, 4096); i < m; i++) if (text.charCodeAt(i) === 0) binary++;
  return { text, encoding, bom, binary: binary > 2 };
}

function readTable(text, delim) {
  const d = delim || sniffDelimiter(text);
  const nl = text.indexOf('\n');
  const eol = nl > 0 && text[nl - 1] === '\r' ? '\r\n' : '\n';
  return { delim: d, eol };
}

const CSV_WORKER_SRC = [sniffDelimiter, parseCSV, decodeBytes, readTable].map(f => f.toString()).join('\n') + `
onmessage = e => {
  const { buf, text: t0, delim } = e.data;
  let text = t0, meta = {};
  if (buf) { const d = decodeBytes(buf); text = d.text; meta = { encoding: d.encoding, bom: d.bom };
    if (d.binary) { postMessage({ type: 'error', reason: 'binary' }); return; } }
  const info = readTable(text, delim);
  const rows = parseCSV(text, info.delim, (p, r) => postMessage({ type: 'progress', p, rows: r }));
  while (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
  postMessage({ type: 'done', rows, text, ...info, ...meta });
};`;

let csvWorkerUrl;
function parseInWorker(input, delim, onProgress) {
  csvWorkerUrl ||= URL.createObjectURL(new Blob([CSV_WORKER_SRC], { type: 'text/javascript' }));
  const local = () => {
    const text = typeof input === 'string' ? input : decodeBytes(input).text;
    const info = readTable(text, delim), rows = parseCSV(text, info.delim);
    while (rows.length && rows.at(-1).length === 1 && rows.at(-1)[0] === '') rows.pop();
    return { rows, text, ...info };
  };
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(csvWorkerUrl); } catch { return resolve(local()); }
    w.onmessage = e => {
      const m = e.data;
      if (m.type === 'progress') onProgress?.(m.p, m.rows);
      else { w.terminate(); m.type === 'error' ? reject(Object.assign(new Error(m.reason), { reason: m.reason })) : resolve(m); }
    };
    w.onerror = e => { e.preventDefault?.(); w.terminate(); try { resolve(local()); } catch (err) { reject(err); } };
    if (typeof input === 'string') w.postMessage({ text: input, delim });
    else w.postMessage({ buf: input, delim });
  });
}

function csvField(s, delim) {
  s = s == null ? '' : String(s);
  if (s.includes('"') || s.includes(delim) || s.includes('\n') || s.includes('\r') || (s && (s[0] === ' ' || s.at(-1) === ' ')))
    return '"' + s.replaceAll('"', '""') + '"';
  return s;
}
function toCSV(rows, delim = ',', eol = '\n') {
  const out = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], f = new Array(r.length);
    for (let j = 0; j < r.length; j++) f[j] = csvField(r[j], delim);
    out[i] = f.join(delim);
  }
  return out.join(eol) + eol;
}
