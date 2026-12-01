'use strict';
// wysiwygcsv app: state, table rendering, editing, formatting, saving. Material Next: not an official Google design.
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = new Intl.NumberFormat();
const fmtN = n => nf.format(n);
const nf2 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const plural = (n, w) => `${fmtN(n)} ${w}${n === 1 ? '' : 's'}`;
const isPhone = () => matchMedia('(max-width: 720px)').matches;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const jget = (k, d) => { try { return JSON.parse(mn.store.get(k)) ?? d; } catch { return d; } };
const jset = (k, v) => mn.store.set(k, JSON.stringify(v));
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const DELIM_NAME = { ',': 'Comma', ';': 'Semicolon', '\t': 'Tab', '|': 'Pipe' };
const DENS = { compact: 30, cozy: 38, roomy: 50 };
const LOOK0 = { density: 'cozy', font: 'plain', stripes: true, lines: true, rn: true, freeze: true, wrap: false };
const colLetter = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };

const S = {
  name: '', handle: null, delim: ',', eol: '\n', bom: false, header: true, text: '',
  cols: [], data: [], order: [], vis: [], pos: [], view: new Int32Array(0),
  sort: null, q: '', qLow: '', low: null, look: { ...LOOK0, ...jget('look', {}) },
  sel: { r: 0, c: 0, ar: 0, ac: 0 }, undo: [], redo: [], dirty: false, draftId: null,
  mode: 'table', intro: false, open: false,
};

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];
const pad = n => String(n).padStart(2, '0');
const isoDay = t => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const SAMPLES = {
  coffee() {
    const R = rng(7), out = ['Order,Date,Store,Drink,Size,Price,Qty,Member,Rating,Barista'];
    const stores = ['Mitte', 'Kreuzberg', 'Neukölln', 'Prenzlauer Berg', 'Friedrichshain'];
    const drinks = [['Flat white', 3.4], ['Oat latte', 3.9], ['Espresso', 2.2], ['Cold brew', 3.6], ['Chai latte', 3.8], ['Cappuccino', 3.2], ['Matcha', 4.2]];
    const baristas = ['Ana', 'Jonas', 'Mei', 'Kofi', 'Lena', 'Ravi', 'Sofia', 'Tom'];
    const t0 = Date.UTC(2026, 0, 2);
    for (let i = 0; i < 2000; i++) {
      const [d, p] = pick(R, drinks), size = pick(R, ['S', 'M', 'M', 'L']), price = p + (size === 'M' ? .5 : size === 'L' ? .9 : 0);
      const rating = R() < .12 ? '' : String(Math.min(5, 2 + Math.floor(R() * 3.6) + (d === 'Flat white' ? 1 : 0)));
      out.push([`A${10000 + i}`, isoDay(t0 + Math.floor(i / 2000 * 330) * 864e5), pick(R, stores), d, size, '€' + price.toFixed(2), 1 + Math.floor(R() * R() * 4), R() < .4 ? 'yes' : 'no', rating, pick(R, baristas)].join(','));
    }
    return out.join('\n');
  },
  planets: () => `Planet,Type,Distance from Sun (AU),Diameter (km),Moons,Day length (hours),Has rings,Discovered
Mercury,Rocky,0.39,"4,879",0,4222.6,no,Antiquity
Venus,Rocky,0.72,"12,104",0,2802,no,Antiquity
Earth,Rocky,1,"12,756",1,24,no,
Mars,Rocky,1.52,"6,792",2,24.7,no,Antiquity
Jupiter,Gas giant,5.2,"142,984",95,9.9,yes,Antiquity
Saturn,Gas giant,9.54,"120,536",146,10.7,yes,Antiquity
Uranus,Ice giant,19.19,"51,118",28,17.2,yes,1781
Neptune,Ice giant,30.07,"49,528",16,16.1,yes,1846`,
  budget() {
    const R = rng(3), out = ['Datum;Kategorie;Beschreibung;Betrag;Bezahlt'];
    const cats = [['Miete', -1250, 'Wohnung'], ['Lebensmittel', -64, 'Wocheneinkauf'], ['Gehalt', 3480, 'Gehalt'], ['Freizeit', -38, 'Kino und Essen'], ['Mobilität', -58, 'Deutschlandticket'], ['Strom', -92, 'Abschlag'], ['Café', -7.4, 'Kaffee']];
    const fmt = v => (v < 0 ? '-' : '') + Math.abs(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    for (let i = 0; i < 72; i++) {
      const [k, base, desc] = pick(R, cats), d = 1 + Math.floor(i / 72 * 300), dt = new Date(Date.UTC(2026, 0, d));
      out.push([`${pad(dt.getUTCDate())}.${pad(dt.getUTCMonth() + 1)}.${dt.getUTCFullYear()}`, k, desc, fmt(base * (k === 'Miete' || k === 'Gehalt' ? 1 : .6 + R() * .9)), R() < .85 ? 'ja' : 'nein'].join(';'));
    }
    return out.join('\n');
  },
  stress() {
    const R = rng(11), out = new Array(100001);
    out[0] = 'Timestamp,Sensor,Temperature (°C),Humidity,Battery (%),Status';
    const t0 = Date.UTC(2026, 5, 1);
    for (let i = 1; i <= 100000; i++) {
      const d = new Date(t0 + i * 60000), s = 1 + (i * 7919 % 40), temp = 18 + 6 * Math.sin(i / 900 + s) + R() * 3, bat = 100 - (i % 9000) / 90;
      out[i] = `${d.toISOString().slice(0, 16)},S-${pad(s)},${temp.toFixed(1)},${Math.round(35 + R() * 40)}%,${Math.max(0, bat).toFixed(0)},${bat < 8 ? 'Low battery' : R() < .02 ? 'Fault' : R() < .08 ? 'Warning' : 'OK'}`;
    }
    return out.join('\n');
  },
};
const SAMPLE_NAMES = { coffee: 'coffee-orders.csv', planets: 'planets.csv', budget: 'haushaltsbuch.csv', stress: 'sensor-readings.csv' };

let loadTimer = 0;
function showLoading(name) {
  $('#startErr').hidden = true;
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => {
    $('#loadTitle').textContent = `Reading ${name}`;
    $('#loadBar').removeAttribute('value'); $('#loadSub').textContent = '';
    $('#loading').hidden = false; $('#drop').style.visibility = 'hidden';
  }, 300);
}
function hideLoading() { clearTimeout(loadTimer); $('#loading').hidden = true; $('#drop').style.visibility = ''; }
function showError(title, text) {
  hideLoading();
  $('#errTitle').textContent = title; $('#errText').textContent = text; $('#startErr').hidden = false;
  if (S.open) closeTable();
  mn.haptic('reject');
}
const progress = (p, rows) => { $('#loadBar').value = p; $('#loadSub').textContent = `${fmtN(rows)} rows so far`; };

async function openFile(file, handle = null, from) {
  if (!file) return;
  showLoading(file.name);
  try {
    const buf = await file.arrayBuffer();
    if (!buf.byteLength) return showError(`${file.name} is empty`, 'Choose a file that has some rows in it');
    const res = await parseInWorker(buf, null, progress);
    loadTable(res, file.name, { handle, from });
  } catch (err) {
    if (err.reason === 'binary') showError(`${file.name} isn't a text file`, 'Choose a .csv, .tsv or .txt file');
    else showError(`Couldn't read ${file.name}`, 'The file may be in use or too large for this device. Try another copy');
  }
}
async function openText(text, name, opts = {}) {
  showLoading(name);
  try { loadTable(await parseInWorker(text, opts.delim || null, progress), name, opts); }
  catch { showError(`Couldn't read ${name}`, 'Check that the text is comma, semicolon or tab separated'); }
}

function guessHeader(rows) {
  if (rows.length < 2) return true;
  return !rows[0].some(v => v.trim() && !isNaN(parseNum(v)) && !/^\d{4}$/.test(v.trim()));
}

function loadTable(res, name, { handle = null, from = null, draft = null, keepUndo = false } = {}) {
  hideLoading();
  const rows = res.rows;
  if (!rows.length) return showError(`${name} is empty`, 'Choose a file that has some rows in it');
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  let ragged = 0;
  for (const r of rows) if (r.length < width) { ragged++; while (r.length < width) r.push(''); }
  const header = draft ? draft.header : guessHeader(rows);
  const head = header ? rows.shift() : null;
  Object.assign(S, { name, handle, delim: res.delim, eol: res.eol || '\n', bom: !!res.bom, header, text: res.text || '',
    data: rows, sort: null, q: '', qLow: '', low: null, sel: { r: 0, c: 0, ar: 0, ac: 0 }, dirty: !!draft, draftId: draft?.id || null, ragged });
  if (!keepUndo) { S.undo = []; S.redo = []; }
  S.cols = [];
  for (let c = 0; c < width; c++) {
    const n = head?.[c]?.trim();
    S.cols.push({ name: n || `Column ${colLetter(c)}`, ...inferColumn(rows, c, 0), fmt: {}, width: 120, hidden: false, deleted: false, filter: null, cache: null, range: null });
  }
  S.order = S.cols.map((_, i) => i);
  S.groupBy = undefined; S.collapsed = new Set();
  autoWidths();
  restorePrefs();
  $('#search').value = '';
  showTable(from);
}

let measureCtx;
function textW(s, font) { measureCtx ||= document.createElement('canvas').getContext('2d'); measureCtx.font = font; return measureCtx.measureText(s).width; }
function fitWidth(c) {
  const col = S.cols[c], font = `14px ${getComputedStyle(document.body).fontFamily}`, n = S.data.length, step = Math.max(1, Math.floor(n / 300));
  let w = Math.min(200, textW(col.name, `600 13px ${getComputedStyle(document.body).fontFamily}`) + 90);
  for (let r = 0; r < n; r += step) { const t = formatValue(col, S.data[r][c] ?? ''); if (t.length > 2) w = Math.max(w, textW(t.length > 60 ? t.slice(0, 60) : t, font) + (col.fmt.color === 'chips' ? 48 : 28)); }
  return Math.round(Math.min(380, Math.max(72, w)));
}
function autoWidths() { S.cols.forEach((col, c) => { col.width = fitWidth(c); }); }
function nums(c) {
  const col = S.cols[c];
  if (col.cache && col.cache.length === S.data.length) return col.cache;
  const a = new Float64Array(S.data.length);
  for (let r = 0; r < a.length; r++) a[r] = colValue(col, S.data[r][c]);
  return (col.cache = a);
}
function range(c) {
  const col = S.cols[c];
  if (col.range) return col.range;
  const a = nums(c); let min = Infinity, max = -Infinity;
  for (const v of a) if (!isNaN(v)) { if (v < min) min = v; if (v > max) max = v; }
  return (col.range = { min, max });
}
const numeric = col => col.type === 'number' || col.type === 'date';
function invalidate() { for (const col of S.cols) { col.cache = null; col.range = null; col.ucount = null; } S.low = null; }

/* ---------------- View: search, filter, sort ---------------- */
function makeTest(c) {
  const f = S.cols[c].filter;
  if (f.kind === 'values') return r => f.set.has((S.data[r][c] ?? '').trim());
  if (f.kind === 'range') { const a = nums(c); return r => { const v = a[r]; return !isNaN(v) && (f.min == null || v >= f.min) && (f.max == null || v <= f.max); }; }
  const q = f.q.toLowerCase();
  return r => (S.data[r][c] ?? '').toLowerCase().includes(q);
}
function computeView() {
  const N = S.data.length, q = S.qLow, fl = S.order.filter(c => S.cols[c].filter && !S.cols[c].deleted);
  let idx;
  if (!q && !fl.length) { idx = new Int32Array(N); for (let i = 0; i < N; i++) idx[i] = i; }
  else {
    if (q && !S.low) S.low = S.data.map(r => r.join('\u0001').toLowerCase());
    const tests = fl.map(makeTest), out = [];
    for (let r = 0; r < N; r++) {
      if (q && !S.low[r].includes(q)) continue;
      let ok = true;
      for (const t of tests) if (!t(r)) { ok = false; break; }
      if (ok) out.push(r);
    }
    idx = Int32Array.from(out);
  }
  if (S.sort && !S.cols[S.sort.c].deleted) sortIdx(idx);
  S.view = idx;
}
function sortIdx(idx) {
  const { c, dir } = S.sort, col = S.cols[c], d = dir === 'desc' ? -1 : 1;
  let key;
  if (col.type === 'number' || col.type === 'date' || col.type === 'bool') key = nums(c);
  else {
    const uniq = [...new Set(S.data.map(r => (r[c] ?? '').trim()))].sort(collator.compare), rank = new Map(uniq.map((v, i) => [v, i]));
    key = new Float64Array(S.data.length);
    for (let r = 0; r < key.length; r++) { const v = (S.data[r][c] ?? '').trim(); key[r] = v ? rank.get(v) : NaN; }
  }
  const arr = Array.from(idx);
  arr.sort((x, y) => { const u = key[x], v = key[y], nu = u !== u, nv = v !== v; if (nu || nv) return nu === nv ? x - y : nu ? 1 : -1; return (u - v) * d || x - y; });
  idx.set(arr);
}

/* ---------------- Table screen ---------------- */
let grid, cards;
const host = {
  cols: () => S.vis,
  get freeze() { return S.look.freeze; },
  get rowNumbers() { return S.look.rn; },
  width: c => S.cols[c].width,
  rowCount: () => S.view.length,
  get rowH() { return Math.round(DENS[S.look.density] * (S.look.wrap ? 1.55 : 1)); },
  headH: 44,
  get intro() { return S.intro; },
  rowClass: r => (r & 1 ? 'g-row odd' : 'g-row') + (r === S.sel.r ? ' cur' : ''),
  paintCell, paintHead,
  afterUpdate() { if (ed?.frozen) ed.el.style.left = grid.root.scrollLeft + grid.rnW + 'px'; },
  get cardH() { return 58 + cardFields().length * 26; },
  paintCard, paintGroup,
  groups: cardGroups,
};

function computeVis() {
  S.order = S.order.filter(c => !S.cols[c].deleted);
  S.vis = S.order.filter(c => !S.cols[c].hidden);
  S.pos = []; S.vis.forEach((c, i) => { S.pos[c] = i; });
}
function render({ keepScroll = true } = {}) {
  computeVis();
  computeView();
  const g = $('#grid');
  g.className = `grid f-${S.look.font}${S.look.stripes ? ' stripes' : ''}${S.look.lines ? ' lines' : ''}${S.look.wrap ? ' wrap' : ''}${S.intro ? ' intro' : ''}`;
  clampSel();
  if (!keepScroll) { g.scrollTop = 0; g.scrollLeft = 0; $('#cards').scrollTop = 0; }
  if (S.mode === 'table') grid.layout(); else cards.layout();
  renderGroupBar();
  $('#noResults').hidden = !!S.view.length || !S.data.length && !S.vis.length;
  if (!S.view.length) {
    const why = S.q ? `“${S.q}”` : 'these filters';
    $('#noResTitle').textContent = S.data.length ? `No rows match ${why}` : 'This table has no rows';
    $('#noResText').textContent = S.data.length ? `${plural(S.data.length, 'row')} are hidden` : '';
    $('#clearAll').textContent = S.data.length ? 'Clear search and filters' : 'Add a row';
  }
  renderChips(); renderMeta(); renderStatus(); updateUndo();
}
function showTable(from) {
  const enter = () => {
    $('#start').hidden = true; $('#table').hidden = false; S.open = true;
    $('#fileName').value = S.name;
    S.intro = !reducedMotion();
    render({ keepScroll: false });
    setTimeout(() => { S.intro = false; $('#grid').classList.remove('intro'); }, 1100);
    countUp();
    if (S.mode === 'table' && !isPhone()) $('#grid').focus({ preventScroll: true });
    if (S.ragged) mn.toast(`${plural(S.ragged, 'row')} had missing cells, filled with blanks`);
  };
  if (S.open) enter(); else mn.go(enter, { type: 'forward', morph: from ? [from, '#table .stage'] : undefined });
}
function closeTable() {
  endEdit(true); clearTimeout(draftTimer);
  if (S.dirty) saveDraft(true);
  mn.go(() => { $('#table').hidden = true; $('#start').hidden = false; S.open = false; S.data = []; S.view = new Int32Array(0); document.title = 'WYSIWYG CSV'; listDrafts(); }, { type: 'back' });
  if (S.dirty) mn.toast('Kept as an unsaved table');
}

function countUp() {
  const N = S.data.length, t0 = performance.now(), el = $('#meta');
  if (reducedMotion() || N < 20) return renderMeta();
  const step = t => { const k = Math.min(1, (t - t0) / 700), e = 1 - (1 - k) ** 3; renderMeta(Math.round(N * e)); if (k < 1 && S.open) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function renderMeta(n) {
  const N = S.data.length, shown = S.view.length;
  const rows = n != null ? plural(n, 'row') : shown !== N ? `${fmtN(shown)} of ${plural(N, 'row')}` : plural(N, 'row');
  $('#meta').innerHTML = `${S.dirty ? '<span class="dot" title="Unsaved edits"></span>' : ''}${rows} · ${plural(S.vis.length, 'column')} · ${DELIM_NAME[S.delim] || 'Custom'}`;
  document.title = (S.dirty ? '• ' : '') + S.name + ' · WYSIWYG CSV';
}
function renderChips() {
  const out = [];
  if (S.sort) out.push(`<button class="mn-chip" aria-pressed="true" data-chip="sort"><span>${esc(S.cols[S.sort.c].name)} ${S.sort.dir === 'asc' ? '↑' : '↓'}</span><i data-icon="close"></i></button>`);
  if (S.q && isPhone()) out.push(`<button class="mn-chip" aria-pressed="true" data-chip="q"><i data-icon="search"></i><span>${esc(S.q)}</span><i data-icon="close"></i></button>`);
  for (const c of S.order) {
    const col = S.cols[c], f = col.filter;
    if (!f) continue;
    const label = f.kind === 'values' ? `${f.set.size} value${f.set.size === 1 ? '' : 's'}` : f.kind === 'range' ? rangeLabel(col, f) : `has “${f.q}”`;
    out.push(`<span class="mn-chip" aria-pressed="true" data-chip="f" data-c="${c}"><span data-open="${c}">${esc(col.name)}: ${esc(label)}</span><i data-icon="close" data-clear="${c}" role="button" aria-label="Clear filter"></i></span>`);
  }
  const hidden = S.order.filter(c => S.cols[c].hidden).length;
  if (hidden) out.push(`<button class="mn-chip" data-chip="hidden"><span>${hidden} hidden</span><i data-icon="open"></i></button>`);
  const el = $('#chips'); el.innerHTML = out.join('');
}
function rangeLabel(col, f) {
  const show = v => col.type === 'date' ? isoDay(v) : nf2.format(v);
  if (f.min != null && f.max != null) return `${show(f.min)}–${show(f.max)}`;
  return f.min != null ? `≥ ${show(f.min)}` : `≤ ${show(f.max)}`;
}

/* ---------------- Painting ---------------- */
function matchRule(col, c, r, raw) {
  const { op, val } = col.fmt.rule;
  if (op === 'empty') return !raw.trim();
  if (val === '' || val == null) return false;
  if (op === 'has') return raw.toLowerCase().includes(String(val).toLowerCase());
  if (numeric(col) || col.type === 'bool') {
    const v = nums(c)[r], w = col.type === 'date' ? parseDate(val, false) : parseNum(val, col.dc);
    if (isNaN(v) || isNaN(w)) return op === '!=' ? raw.trim() !== String(val).trim() : false;
    return op === '>' ? v > w : op === '>=' ? v >= w : op === '<' ? v < w : op === '<=' ? v <= w : op === '=' ? v === w : v !== w;
  }
  const a = raw.trim().toLowerCase(), b = String(val).trim().toLowerCase();
  return op === '=' ? a === b : op === '!=' ? a !== b : op === '>' ? collator.compare(a, b) > 0 : op === '<' ? collator.compare(a, b) < 0 : false;
}
function selRect() {
  const { r, c, ar, ac } = S.sel, p1 = S.pos[c] ?? 0, p2 = S.pos[ac] ?? p1;
  return [Math.min(r, ar), Math.max(r, ar), Math.min(p1, p2), Math.max(p1, p2)];
}
let rect = [0, 0, 0, 0];
function paintCell(el, vr, c, fz) {
  const r = S.view[vr], col = S.cols[c], f = col.fmt, raw = S.data[r][c] ?? '';
  let cls = fz ? 'g-cell fz' : 'g-cell', html = null;
  const align = f.align || (col.type === 'number' ? 'r' : col.type === 'bool' && f.style && f.style !== 'raw' ? 'c' : 'l');
  if (align !== 'l') cls += ' ' + align;
  const text = formatValue(col, raw);
  if (!raw.trim()) cls += ' empty';
  else {
    const color = f.color;
    if (color === 'chips') html = `<span class="pill k${hashStr(raw.trim().toLowerCase()) % 8}">${esc(text)}</span>`;
    else if ((color === 'scale' || color === 'bars') && numeric(col)) {
      const v = nums(c)[r];
      if (!isNaN(v)) { let { min, max } = range(c); if (color === 'bars' && col.type === 'number') { min = Math.min(0, min); max = Math.max(0, max); } el.style.setProperty('--p', (max > min ? (v - min) / (max - min) : 1).toFixed(3)); cls += (color === 'scale' ? ' scale tone-' : ' bar tone-') + (f.tone || 'a'); }
    }
    if (col.type === 'bool' && f.style === 'check') cls += nums(c)[r] ? ' yes' : ' no';
    if (col.type === 'link') cls += ' lnk';
    if (S.qLow && raw.toLowerCase().includes(S.qLow)) cls += ' hit';
  }
  if (f.rule && matchRule(col, c, r, raw)) cls += ' hl';
  if (f.bold) cls += ' em';
  const p = S.pos[c];
  if (vr >= rect[0] && vr <= rect[1] && p >= rect[2] && p <= rect[3] && (rect[0] !== rect[1] || rect[2] !== rect[3])) cls += ' in';
  if (vr === S.sel.r && c === S.sel.c) cls += ' act';
  el.className = cls;
  let tx = el._tx;
  if (!tx) { tx = el._tx = document.createElement('span'); tx.className = 'tx'; el.appendChild(tx); }
  const key = html ? 'h' + html : 't' + text;
  if (tx._k !== key) { tx._k = key; if (html) tx.innerHTML = html; else tx.textContent = text; }
}
function paintHead(el, c, fz) {
  const col = S.cols[c], f = col.fmt, align = f.align || (col.type === 'number' ? 'r' : 'l');
  el.className = `g-hcell t-${col.type}${fz ? ' fz' : ''}${align === 'r' ? ' r' : ''}`;
  const sort = S.sort?.c === c ? (S.sort.dir === 'asc' ? '↑' : '↓') : '';
  const key = col.name + col.type + sort + !!col.filter;
  if (el._k !== key) {
    el._k = key;
    el.innerHTML = `<span class="ti">${typeIcon(col.type, 14)}</span><span class="hn">${esc(col.name)}</span>${col.filter ? '<span class="fi" title="Filtered"></span>' : ''}${sort ? `<span class="si">${sort}</span>` : ''}<svg class="hm" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg><span class="rz" title="Drag to resize, double-click to fit"></span>`;
    el.title = `${col.name} · ${TYPE_META[col.type].label}`;
  }
}
function cellP(c, r) {
  const col = S.cols[c];
  if (!numeric(col) || (col.fmt.color !== 'bars' && col.fmt.color !== 'scale')) return null;
  const v = nums(c)[r]; if (isNaN(v)) return null;
  let { min, max } = range(c);
  if (col.type === 'number') { min = Math.min(0, min); max = Math.max(0, max); }
  return max > min ? (v - min) / (max - min) : 1;
}
const pillHTML = (raw, text) => `<span class="pill k${hashStr(raw.trim().toLowerCase()) % 8}">${esc(text)}</span>`;
function groupCol() {
  if (S.groupBy !== undefined) return S.groupBy != null && S.vis.includes(S.groupBy) ? S.groupBy : null;
  return S.vis.find(c => S.cols[c].category) ?? null;
}
function cardTitleCol() { const g = groupCol(); return S.vis.find(c => c !== g && S.cols[c].type !== 'bool'); }
function cardFields() { const g = groupCol(), t = cardTitleCol(); return S.vis.filter(c => c !== g && c !== t).slice(0, 5); }
function groupKey(col, raw) {
  const v = (raw ?? '').trim();
  if (!v) return '';
  if (col.type === 'date') { const t = parseDate(v, col.dmy); return isNaN(t) ? v : dfMonth.format(t); }
  return v;
}
function cardGroups() {
  const c = groupCol();
  if (c == null) return null;
  const col = S.cols[c], m = new Map();
  for (let i = 0; i < S.view.length; i++) {
    const k = groupKey(col, S.data[S.view[i]][c]);
    let g = m.get(k);
    if (!g) m.set(k, g = { key: k, raw: S.data[S.view[i]][c] ?? '', rows: [], first: i });
    g.rows.push(i);
  }
  const gs = [...m.values()];
  if (numeric(col) || col.type === 'bool') gs.sort((a, b) => (a.key === '') - (b.key === '') || a.first - b.first);
  else gs.sort((a, b) => (a.key === '') - (b.key === '') || b.rows.length - a.rows.length || collator.compare(a.key, b.key));
  if (numeric(col)) { const a = nums(c); gs.sort((x, y) => (x.key === '') - (y.key === '') || a[S.view[x.first]] - a[S.view[y.first]]); }
  const total = S.view.length;
  for (const g of gs) { g.collapsed = S.collapsed.has(g.key); g.share = g.rows.length / total; g.col = c; }
  return gs;
}
function paintGroup(el, g) {
  const col = S.cols[g.col];
  const label = g.key === '' ? '<span class="mn-muted">No value</span>' : col.type === 'date' ? esc(g.key) : col.fmt.color === 'chips' || col.category ? pillHTML(g.raw, formatValue(col, g.raw)) : esc(formatValue(col, g.raw));
  el._g = g;
  el.setAttribute('aria-expanded', !g.collapsed);
  el.innerHTML = `<i data-icon="expand" class="gchev"></i><span class="glabel">${label}</span><span class="gbar"><i style="width:${Math.max(2, g.share * 100).toFixed(1)}%"></i></span><span class="gcount mn-num">${fmtN(g.rows.length)}</span>`;
}
function paintCard(el, i) {
  const r = S.view[i], row = S.data[r], t = cardTitleCol();
  const val = c => {
    const col = S.cols[c], raw = row[c] ?? '', text = formatValue(col, raw);
    if (!raw.trim()) return '<span class="mn-muted">–</span>';
    if (col.fmt.color === 'chips') return pillHTML(raw, text);
    if (col.type === 'bool' && col.fmt.style === 'check') return `<span class="${nums(c)[r] ? 'yes' : 'no'}">${esc(text)}</span>`;
    const p = cellP(c, r);
    return p == null ? esc(text) : `<span class="cv">${esc(text)}</span><span class="cbar tone-${col.fmt.tone || 'a'}"><i style="width:${(p * 100).toFixed(1)}%"></i></span>`;
  };
  const title = t != null && (row[t] ?? '').trim() ? esc(formatValue(S.cols[t], row[t])) : 'Untitled row';
  el.className = 'card' + (i === S.sel.r ? ' sel' : '');
  el.innerHTML = `<span class="ct"><span class="ctt">${title}</span><span class="cn mn-num">${fmtN(i + 1)}</span></span>` +
    `<dl>${cardFields().map(c => `<dt>${esc(S.cols[c].name)}</dt><dd class="${S.cols[c].type === 'number' ? 'n' : ''}">${val(c)}</dd>`).join('')}</dl>`;
}
function distinct(c) {
  const col = S.cols[c];
  if (col.ucount == null) { const set = new Set(); for (const row of S.data) { set.add((row[c] ?? '').trim()); if (set.size > 5000) break; } col.ucount = set.size; }
  return col.ucount;
}
function renderGroupBar() {
  const bar = $('#groupBar');
  bar.hidden = S.mode !== 'cards' || !S.open;
  if (bar.hidden) return;
  const cur = groupCol(), n = S.data.length;
  const fit = c => { const col = S.cols[c], u = distinct(c); return col.type === 'date' || col.type === 'bool' || col.category || (u <= 40 && u < n * 0.8) ? 0 : u < n * 0.8 ? 1 : 2; };
  const cols = S.vis.map(c => [c, fit(c)]).sort((a, b) => a[1] - b[1]);
  const count = c => { const u = distinct(c); return S.cols[c].type === 'date' ? 'by month' : u > 5000 ? '5K+' : fmtN(u); };
  bar.innerHTML = `<span class="gb-l"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M3 5h8v6H3zm10 0h8v6h-8zM3 13h8v6H3zm10 0h8v6h-8z"/></svg>Group by</span>` +
    [`<button class="mn-chip" data-group="" aria-pressed="${cur == null}">None</button>`,
     ...cols.map(([c, f]) => `<button class="mn-chip${f === 2 ? ' weak' : ''}" data-group="${c}" aria-pressed="${cur === c}" title="${f === 2 ? 'Almost every value is different' : ''}">${typeIcon(S.cols[c].type, 14)}${esc(S.cols[c].name)}<span class="gn">${count(c)}</span></button>`)].join('');
}

/* ---------------- Selection and status ---------------- */
function clampSel() {
  const s = S.sel, n = S.view.length;
  s.r = Math.max(0, Math.min(s.r, n - 1)); s.ar = Math.max(0, Math.min(s.ar, n - 1));
  if (!S.vis.includes(s.c)) s.c = S.vis[0] ?? 0;
  if (!S.vis.includes(s.ac)) s.ac = s.c;
  rect = selRect();
}
function setSel(r, c, extend) {
  const s = S.sel;
  s.r = r; s.c = c;
  if (!extend) { s.ar = r; s.ac = c; }
  rect = selRect();
  grid.refresh(); renderStatus();
}
function move(dr, dc, extend, edge) {
  if (!S.view.length || !S.vis.length) return;
  const s = S.sel, n = S.view.length, m = S.vis.length;
  let r = extend ? s.ar : s.r, p = S.pos[extend ? s.ac : s.c];
  if (edge) { if (dr) r = dr < 0 ? 0 : n - 1; if (dc) p = dc < 0 ? 0 : m - 1; }
  else { r = Math.max(0, Math.min(n - 1, r + dr)); p = Math.max(0, Math.min(m - 1, p + dc)); }
  if (extend) { s.ar = r; s.ac = S.vis[p]; rect = selRect(); grid.scrollToCell(r, S.vis[p]); grid.refresh(); renderStatus(); }
  else { setSel(r, S.vis[p]); grid.scrollToCell(r, S.vis[p]); }
}
function renderStatus() {
  if (!S.open) return;
  const { r, c } = S.sel, peek = $('#peek'), agg = $('#agg');
  if (!S.view.length || S.vis.length === 0) { peek.textContent = ''; agg.textContent = ''; return; }
  const col = S.cols[c], raw = S.data[S.view[r]]?.[c] ?? '';
  peek.innerHTML = `${typeIcon(col.type, 14)}<b>${esc(col.name)}</b><span>${raw.trim() ? esc(formatValue(col, raw)) : '<span class="mn-muted">empty</span>'}</span>`;
  const [r0, r1, p0, p1] = rect, cells = (r1 - r0 + 1) * (p1 - p0 + 1);
  if (cells > 1) {
    let sum = 0, cnt = 0, mn_ = Infinity, mx = -Infinity;
    for (let p = p0; p <= p1; p++) {
      const cc = S.vis[p];
      if (S.cols[cc].type !== 'number') continue;
      const a = nums(cc);
      for (let k = r0; k <= r1; k++) { const v = a[S.view[k]]; if (!isNaN(v)) { sum += v; cnt++; if (v < mn_) mn_ = v; if (v > mx) mx = v; } }
    }
    agg.innerHTML = cnt ? `Sum <b>${nf2.format(sum)}</b> · Avg <b>${nf2.format(sum / cnt)}</b> · Min <b>${nf2.format(mn_)}</b> · Max <b>${nf2.format(mx)}</b> · ${fmtN(cells)} cells` : `${fmtN(cells)} cells`;
  } else agg.textContent = `Row ${fmtN(r + 1)} of ${fmtN(S.view.length)}`;
}

/* ---------------- Editing and undo ---------------- */
let ed = null;
function startEdit(initial) {
  if (!S.view.length || !S.vis.length) return;
  if (isPhone()) return openRow(S.sel.r, S.sel.c);
  const { r, c } = S.sel;
  grid.scrollToCell(r, c);
  const box = grid.cellBox(r, c), raw = S.data[S.view[r]][c] ?? '';
  const el = document.createElement('input');
  el.className = 'editor'; el.value = initial ?? raw; el.spellcheck = false;
  el.setAttribute('aria-label', S.cols[c].name);
  Object.assign(el.style, { top: box.top + 'px', left: box.left + 'px', width: Math.max(box.width, 160) + 'px', height: grid.rowH + 'px' });
  grid.body.appendChild(el);
  ed = { el, r, c, frozen: box.frozen };
  el.focus({ preventScroll: true });
  if (initial == null) el.select();
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); endEdit(true); move(e.shiftKey ? -1 : 1, 0); }
    else if (e.key === 'Tab') { e.preventDefault(); endEdit(true); move(0, e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && initial != null) { e.preventDefault(); endEdit(true); move(e.key === 'ArrowUp' ? -1 : 1, 0); }
    e.stopPropagation();
  });
  el.addEventListener('blur', () => endEdit(true));
}
function endEdit(save) {
  if (!ed) return;
  const { el, r, c } = ed; ed = null;
  const v = el.value; el.remove();
  if (save) setCells([[S.view[r], c, v]]);
  if (S.open && !document.querySelector('dialog[open]')) $('#grid').focus({ preventScroll: true });
}
function setCells(list, label) {
  const changes = [];
  for (const [r, c, v] of list) { const old = S.data[r][c] ?? ''; if (old !== v) changes.push([r, c, old, v]); }
  if (!changes.length) return 0;
  doOp({ t: 'cells', list: changes, label });
  return changes.length;
}
function applyCells(list, k) {
  for (const ch of list) {
    const r = ch[0], c = ch[1], v = ch[k], row = S.data[r];
    while (row.length <= c) row.push('');
    row[c] = v;
    const col = S.cols[c];
    if (col.cache) col.cache[r] = colValue(col, v);
    col.range = null; col.ucount = null;
    if (S.low) S.low[r] = row.join('\u0001').toLowerCase();
  }
  if (S.mode === 'table') grid.refresh(); else cards.refresh();
  renderStatus();
}
function doOp(op) { S.undo.push(op); if (S.undo.length > 500) S.undo.shift(); S.redo = []; run(op, true); }
function run(op, fwd) {
  if (op.t === 'cells') applyCells(op.list, fwd ? 3 : 2);
  else if (op.t === 'rows') {
    if (op.add === fwd) for (const [i, row] of op.items) S.data.splice(i, 0, row);
    else for (let k = op.items.length - 1; k >= 0; k--) S.data.splice(op.items[k][0], 1);
    invalidate(); render();
  } else if (op.t === 'col') {
    const on = op.add === fwd;
    S.cols[op.id].deleted = !on;
    if (on) S.order.splice(Math.min(op.pos, S.order.length), 0, op.id);
    if (!on && S.sort?.c === op.id) S.sort = null;
    render();
  } else if (op.t === 'rename') { S.cols[op.c].name = fwd ? op.to : op.from; grid.resetHead(); if (S.mode === 'cards') cards.refresh(); }
  else if (op.t === 'order') { S.order = (fwd ? op.to : op.from).slice(); render(); }
  else if (op.t === 'header') { setHeader(fwd ? op.to : !op.to); }
  markDirty();
}
function undo() { endEdit(true); const op = S.undo.pop(); if (!op) return; S.redo.push(op); run(op, false); mn.haptic('tick'); }
function redo() { const op = S.redo.pop(); if (!op) return; S.undo.push(op); run(op, true); mn.haptic('tick'); }
function updateUndo() { $('#undoBtn').disabled = !S.undo.length; $('#redoBtn').disabled = !S.redo.length; }
let draftTimer = 0;
function markDirty() {
  S.dirty = true; renderMeta(); updateUndo();
  clearTimeout(draftTimer); draftTimer = setTimeout(() => saveDraft(), 1500);
}

function addRow() {
  const w = S.cols.length, at = S.data.length;
  doOp({ t: 'rows', add: true, items: [[at, new Array(w).fill('')]] });
  const vr = S.view.indexOf(at);
  if (vr < 0) return mn.toast('Row added. Your search or filters hide it', { action: 'Show it', onAction: clearAll });
  if (S.mode === 'cards' || isPhone()) return openRow(vr, S.vis[0]);
  setSel(vr, S.vis[0]); grid.scrollToCell(vr, S.vis[0]); startEdit();
}
function deleteRows(dataRows) {
  const items = [...new Set(dataRows)].sort((a, b) => a - b).map(i => [i, S.data[i]]);
  if (!items.length) return;
  doOp({ t: 'rows', add: false, items });
  mn.toast(`Deleted ${plural(items.length, 'row')}`, { action: 'Undo', onAction: undo });
}
function addColumn(afterC) {
  const id = S.cols.length, pos = afterC == null ? S.order.length : S.order.indexOf(afterC) + 1;
  let n = 1; while (S.cols.some(c => !c.deleted && c.name === `New column${n > 1 ? ' ' + n : ''}`)) n++;
  S.cols.push({ name: `New column${n > 1 ? ' ' + n : ''}`, type: 'text', dc: false, dmy: false, srcPct: false, category: false, fmt: {}, width: 150, hidden: false, deleted: true, filter: null, cache: null, range: null });
  doOp({ t: 'col', add: true, id, pos });
  return id;
}
function deleteColumn(c) {
  doOp({ t: 'col', add: false, id: c, pos: S.order.indexOf(c) });
  mn.toast(`Deleted ${S.cols[c].name}`, { action: 'Undo', onAction: undo });
}
function moveColumn(c, dir) {
  const from = S.order.slice(), i = from.indexOf(c);
  let j = i + dir;
  while (j >= 0 && j < from.length && S.cols[from[j]].hidden) j += dir;
  if (j < 0 || j >= from.length) return;
  const to = from.slice(); to.splice(i, 1); to.splice(j, 0, c);
  doOp({ t: 'order', from, to });
}
function setHeader(on) {
  if (on === S.header) return;
  const live = S.cols.map((_, c) => c);
  if (on) {
    const row = S.data.shift() || [];
    S.cols.forEach((col, c) => { col.name = (row[c] ?? '').trim() || `Column ${colLetter(c)}`; });
  } else {
    S.data.unshift(live.map(c => S.cols[c].name));
    S.cols.forEach((col, c) => { col.name = `Column ${colLetter(c)}`; });
  }
  S.header = on;
  S.cols.forEach((col, c) => { if (!col.deleted) { const fmt = col.fmt; Object.assign(col, inferColumn(S.data, c, 0)); col.fmt = fmt; } });
  invalidate(); render();
}
function clearAll() {
  S.q = ''; S.qLow = ''; $('#search').value = '';
  S.cols.forEach(c => { c.filter = null; });
  $('#table').classList.remove('searching');
  render(); savePrefs();
}

function rangeTSV() {
  const [r0, r1, p0, p1] = rect, lines = [];
  for (let r = r0; r <= r1; r++) { const row = S.data[S.view[r]], f = []; for (let p = p0; p <= p1; p++) f.push(csvField(row[S.vis[p]] ?? '', '\t')); lines.push(f.join('\t')); }
  return lines.join('\n');
}
async function copyRange() {
  const [r0, r1, p0, p1] = rect, n = (r1 - r0 + 1) * (p1 - p0 + 1);
  try { await navigator.clipboard.writeText(rangeTSV()); mn.toast(n > 1 ? `Copied ${fmtN(n)} cells` : 'Copied'); } catch { mn.toast("Couldn't reach the clipboard"); }
}
function pasteBlock(text) {
  if (!S.view.length || !S.vis.length) return;
  text = text.replace(/\r?\n$/, '');
  const block = text.includes('\t') || text.includes('\n') ? parseCSV(text, text.includes('\t') ? '\t' : sniffDelimiter(text)) : [[text]];
  const [r0, , p0] = rect, list = [];
  for (let i = 0; i < block.length && r0 + i < S.view.length; i++)
    for (let j = 0; j < block[i].length && p0 + j < S.vis.length; j++) list.push([S.view[r0 + i], S.vis[p0 + j], block[i][j]]);
  const n = setCells(list);
  if (n > 1) mn.toast(`Pasted ${fmtN(n)} cells`, { action: 'Undo', onAction: undo });
}
function clearRange() {
  const [r0, r1, p0, p1] = rect, list = [];
  for (let r = r0; r <= r1; r++) for (let p = p0; p <= p1; p++) list.push([S.view[r], S.vis[p], '']);
  const n = setCells(list);
  if (n > 1) mn.toast(`Cleared ${fmtN(n)} cells`, { action: 'Undo', onAction: undo });
}

/* ---------------- Sheets: column ---------------- */
let colC = -1;
const seg = (id, opts, cur, attrs = '') => `<div class="mn-seg" role="group" id="${id}" ${attrs}>${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
const label = t => `<span class="mn-label-l mn-muted">${t}</span>`;
function openCol(c) {
  endEdit(true);
  colC = c;
  const col = S.cols[c];
  $('#colName').value = col.name;
  $('#colTypeIcon').innerHTML = typeIcon(col.type, 24);
  renderColSheet();
  const d = $('#colSheet');
  if (!d.open) d.showModal();
  d.querySelector('.mn-btn').focus({ preventScroll: true });
}
function renderColSheet() {
  const c = colC, col = S.cols[c], f = col.fmt;
  const st = columnStats(S.data, c, 0, col, S.view);
  const facts = [];
  const show = v => col.type === 'date' ? dfShort.format(v) : nf2.format(v);
  if (numeric(col) && st.cnt) {
    facts.push(['Lowest', show(st.min)], ['Highest', show(st.max)]);
    if (col.type === 'number') facts.push(['Average', nf2.format(st.mean)], ['Total', nf2.format(st.sum)]);
    else facts.push(['Median', show(st.median)]);
  } else facts.push(['Distinct', fmtN(st.unique)]);
  facts.push(['Filled', `${fmtN(st.filled)}`]);
  if (st.empty) facts.push(['Empty', fmtN(st.empty)]);
  let viz = '';
  if (st.bins) {
    const m = Math.max(...st.bins);
    viz = `<div class="hist">${st.bins.map((b, i) => `<i style="height:${Math.max(3, b / m * 100)}%; animation-delay:${i * 18}ms" title="${fmtN(b)}"></i>`).join('')}</div><div class="hist-l"><span>${show(st.min)}</span><span>${show(st.max)}</span></div>`;
  } else if (st.top.length && st.unique < st.filled) {
    const m = st.top[0][1];
    viz = `<div class="tops">${st.top.slice(0, 5).map(([v, n], i) => `<div class="topr"><span class="lbl">${esc(formatValue(col, v))}</span><span class="mn-num">${fmtN(n)}</span><span class="tb"><i style="width:${n / m * 100}%; animation-delay:${i * 40}ms"></i></span></div>`).join('')}</div>`;
  }
  $('#colStats').innerHTML = `<div class="facts">${facts.map(([k, v]) => `<div class="fact"><b>${esc(v)}</b><span>${k}</span></div>`).join('')}</div>${viz}${insight(col, st)}`;

  const T = col.type;
  let fb = `${label('Treat as')}${seg('fType', [['text', 'Text'], ['number', 'Number'], ['date', 'Date'], ['bool', 'Yes/no']], T === 'link' || T === 'email' ? 'text' : T)}`;
  if (T === 'number') {
    fb += label('Show numbers as') + seg('fStyle', [['raw', 'As written'], ['number', '1,234.5'], ['currency', 'Money'], ['percent', '%'], ['compact', '1.2K']], f.style || 'raw');
    if (f.style && f.style !== 'raw' && f.style !== 'compact') {
      fb += label('Decimals') + seg('fDec', [['auto', 'Auto'], ['0', '0'], ['1', '0.0'], ['2', '0.00'], ['3', '0.000']], f.decimals ?? 'auto');
      fb += `<label class="mn-item" style="padding:0"><span class="text"><span class="title">Thousands separator</span></span><span class="trail"><input type="checkbox" class="mn-switch" role="switch" id="fGroup" ${f.group !== false ? 'checked' : ''}></span></label>`;
    }
    if (f.style === 'currency') fb += label('Currency') + seg('fCur', [['EUR', '€'], ['USD', '$'], ['GBP', '£'], ['JPY', '¥'], ['INR', '₹'], ['CHF', 'CHF']], f.currency || CUR_CODE[col.srcCur] || 'EUR');
  } else if (T === 'date') {
    fb += label('Show dates as') + seg('fStyle', [['raw', 'As written'], ['short', 'Short'], ['long', 'Long'], ['month', 'Month'], ['relative', 'Relative']], f.style || 'raw');
  } else if (T === 'bool') {
    fb += label('Show as') + seg('fStyle', [['raw', 'As written'], ['check', '✓ ✗'], ['yesno', 'Yes / No']], f.style || 'raw');
  } else {
    fb += label('Letter case') + seg('fCase', [['', 'As written'], ['upper', 'ABC'], ['lower', 'abc'], ['title', 'Abc']], f.textCase || '');
  }
  fb += label('Align') + seg('fAlign', [['', 'Auto'], ['l', 'Left'], ['c', 'Center'], ['r', 'Right']], f.align || '');
  fb += `<label class="mn-item" style="padding:0"><span class="text"><span class="title">Bold</span></span><span class="trail"><input type="checkbox" class="mn-switch" role="switch" id="fBold" ${f.bold ? 'checked' : ''}></span></label>`;
  fb += `<button class="mn-btn text sm" type="button" id="fFit" style="align-self:flex-start"><i data-icon="compress"></i>Fit width to content</button>`;
  $('#fmtBody').innerHTML = fb;
  $('#fmtSub').textContent = [TYPE_META[T].label, f.style && f.style !== 'raw' ? $('#fStyle [aria-pressed=true]')?.textContent : '', f.textCase ? 'Case' : '', f.bold ? 'Bold' : ''].filter(Boolean).join(' · ');

  const colorOpts = [['none', 'None'], ...(numeric(col) ? [['scale', 'Heat'], ['bars', 'Bars']] : []), ['chips', 'Tags']];
  let cb = seg('fColor', colorOpts, f.color || 'none');
  if (f.color === 'scale' || f.color === 'bars') cb += `<div class="swatches">${['a', 'b', 'c'].map(t => `<button type="button" class="sw tone-${t}" data-tone="${t}" aria-pressed="${(f.tone || 'a') === t}" aria-label="Tone ${t}"></button>`).join('')}</div>`;
  const ops = numeric(col) ? [['>', '>'], ['>=', '≥'], ['<', '<'], ['<=', '≤'], ['=', '='], ['!=', '≠'], ['empty', 'Empty']] : [['has', 'Contains'], ['=', 'Is'], ['!=', 'Is not'], ['empty', 'Empty']];
  const rule = f.rule || { op: ops[0][0], val: '' };
  cb += label('Highlight cells where value') + `<div class="two"><label class="mn-field"><select id="fRuleOp">${ops.map(([v, l]) => `<option value="${esc(v)}" ${rule.op === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span>Rule</span></label><label class="mn-field"><input id="fRuleVal" placeholder=" " value="${esc(rule.val ?? '')}" ${col.type === 'number' ? 'inputmode="decimal"' : ''}><span>Value</span></label></div>`;
  if (f.rule) cb += `<button class="mn-btn text sm" type="button" id="fRuleClear" style="align-self:flex-start"><i data-icon="close"></i>Remove highlight</button>`;
  $('#colorBody').innerHTML = cb;
  $('#colorSub').textContent = [f.color && f.color !== 'none' ? colorOpts.find(o => o[0] === f.color)?.[1] : '', f.rule ? 'Highlight rule' : ''].filter(Boolean).join(' · ') || 'None';

  const all = columnStats(S.data, c, 0, col, null), flt = col.filter;
  let fl = '';
  if (all.unique <= 60 && all.unique > 0) {
    const vals = [...valueCounts(c)].sort((a, b) => b[1] - a[1]);
    const sel = flt?.kind === 'values' ? flt.set : null;
    fl += `<div class="mn-row" style="gap:4px"><button type="button" class="mn-btn text sm" id="fAll">Select all</button><button type="button" class="mn-btn text sm" id="fNone">Select none</button></div>`;
    fl += `<div class="mn-chips vals" style="flex-wrap:wrap">${vals.map(([v, n]) => `<label class="mn-chip"><input type="checkbox" data-val="${esc(v)}" ${!sel || sel.has(v) ? 'checked' : ''}>${v ? esc(formatValue(col, v)) : '<i>empty</i>'} <span class="mn-muted mn-num">${fmtN(n)}</span></label>`).join('')}</div>`;
  } else if (numeric(col)) {
    const it = col.type === 'date' ? 'type="date"' : 'inputmode="decimal"';
    const v = x => x == null ? '' : col.type === 'date' ? isoDay(x) : x;
    fl += `<div class="two"><label class="mn-field"><input id="fMin" ${it} placeholder=" " value="${flt?.kind === 'range' ? v(flt.min) : ''}"><span>From</span></label><label class="mn-field"><input id="fMax" ${it} placeholder=" " value="${flt?.kind === 'range' ? v(flt.max) : ''}"><span>To</span></label></div>`;
  } else {
    fl += `<label class="mn-field"><input id="fText" placeholder=" " value="${flt?.kind === 'text' ? esc(flt.q) : ''}"><span>Contains</span></label>`;
  }
  if (flt) fl += `<button type="button" class="mn-btn text sm" id="fClear" style="align-self:flex-start"><i data-icon="close"></i>Clear filter</button>`;
  $('#filterBody').innerHTML = fl;
  $('#filterSub').textContent = flt ? (flt.kind === 'values' ? `${flt.set.size} of ${all.unique} values` : flt.kind === 'range' ? rangeLabel(col, flt) : `has “${flt.q}”`) : 'All rows';
  if (flt) $('#gFilter').open = true;
}
function valueCounts(c) {
  const m = new Map();
  for (const row of S.data) { const v = (row[c] ?? '').trim(); m.set(v, (m.get(v) || 0) + 1); }
  return m;
}
function insight(col, st) {
  const tips = [];
  if (st.empty && st.n) tips.push(`${plural(st.empty, 'row')} ${st.empty === 1 ? 'has' : 'have'} no ${col.name.toLowerCase()} (${Math.round(st.empty / st.n * 100)}%)`);
  if (!numeric(col) && st.top.length && st.unique < st.filled && st.top[0][1] > 1) tips.push(`“${st.top[0][0]}” is the most common, in ${Math.round(st.top[0][1] / st.filled * 100)}% of filled rows`);
  if (col.type === 'number' && st.cnt > 4 && st.max > st.median * 10 && st.median > 0) tips.push(`The highest value is ${nf2.format(st.max / st.median)}× the median, check for outliers`);
  if (st.unique === st.filled && st.filled > 5) tips.push('Every value is different, so this could be an ID column');
  if (col.type === 'date' && st.cnt > 1) tips.push(`Spans ${fmtN(Math.round((st.max - st.min) / 864e5))} days`);
  return tips.slice(0, 2).map(t => `<p class="insight"><i data-icon="sparkle"></i><span>${esc(t)}</span></p>`).join('');
}
function fmtChanged() { const c = colC; S.cols[c].range = null; grid.resetHead(); if (S.mode === 'cards') cards.refresh(); renderColSheet(); renderStatus(); savePrefs(); }

let rowVr = -1;
function openRow(vr, focusC) {
  endEdit(true);
  if (vr < 0 || vr >= S.view.length) return;
  rowVr = vr;
  const r = S.view[vr], row = S.data[r];
  $('#rowTitle').textContent = `Row ${fmtN(vr + 1)} of ${fmtN(S.view.length)}`;
  $('#rowPrev').disabled = vr === 0; $('#rowNext').disabled = vr >= S.view.length - 1;
  $('#rowFields').innerHTML = S.order.map(c => {
    const col = S.cols[c], v = row[c] ?? '';
    return `<label class="mn-field"><textarea rows="1" data-c="${c}" placeholder=" " ${col.type === 'number' ? 'inputmode="decimal"' : col.type === 'email' ? 'inputmode="email"' : col.type === 'link' ? 'inputmode="url"' : ''} spellcheck="false">${esc(v)}</textarea><span><span class="ftype">${typeIcon(col.type, 14)}</span>${esc(col.name)}${col.hidden ? ' (hidden)' : ''}</span>${v.trim() && formatValue(col, v) !== v ? `<small>${esc(formatValue(col, v))}</small>` : ''}</label>`;
  }).join('');
  const d = $('#rowSheet');
  if (!d.open) d.showModal();
  const t = focusC != null && d.querySelector(`[data-c="${focusC}"]`);
  if (t && !isPhone()) t.focus();
  else if (t) t.scrollIntoView({ block: 'center' });
  d.querySelectorAll('textarea').forEach(el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; });
}
function stepRow(d) {
  const next = rowVr + d;
  if (next < 0 || next >= S.view.length) return;
  const box = $('#rowFields');
  if (!reducedMotion()) box.animate([{ opacity: 0, translate: `${d * 24}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.2,0,0,1)' });
  openRow(next);
  setSel(next, S.sel.c); grid.scrollToCell(next, S.sel.c); if (S.mode === 'cards') { cards.refresh(); }
}

function syncLook() {
  const L = S.look;
  const set = (id, v) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  set('#lkDensity', L.density); set('#lkFont', L.font); set('#lkDelim', S.delim);
  set('#lkTheme', mn.theme() || 'system'); set('#lkDial', mn.dial() || 'expressive');
  document.querySelectorAll('[data-lk]').forEach(el => el.setAttribute('aria-pressed', !!L[el.dataset.lk]));
  document.querySelectorAll('#lookSheet .table-only').forEach(el => { el.hidden = !S.open; });
  const hid = S.order.filter(c => S.cols[c].hidden);
  $('#hiddenBox').hidden = !S.open || !hid.length;
  $('#hiddenChips').innerHTML = hid.map(c => `<button class="mn-chip" data-unhide="${c}"><i data-icon="add"></i>${esc(S.cols[c].name)}</button>`).join('');
}
function setLook(k, v) { S.look[k] = v; jset('look', S.look); if (S.open) render(); }

/* ---------------- Saving, export, drafts ---------------- */
function tableRows({ inView = false, shown = false } = {}) {
  const cols = S.order, rows = [];
  if (S.header) rows.push(cols.map(c => S.cols[c].name));
  const src = inView ? S.view : null, n = src ? src.length : S.data.length;
  for (let k = 0; k < n; k++) {
    const row = S.data[src ? src[k] : k];
    rows.push(cols.map(c => shown ? formatValue(S.cols[c], row[c] ?? '') : row[c] ?? ''));
  }
  return rows;
}
const serialize = () => (S.bom ? '﻿' : '') + toCSV(tableRows(), S.delim, S.eol);
function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function writeHandle(h, text) {
  if (h.queryPermission && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('denied');
  const w = await h.createWritable(); await w.write(text); await w.close();
}
async function save() {
  endEdit(true);
  const text = serialize(), btn = $('#saveBtn');
  try {
    if (S.handle?.createWritable) await writeHandle(S.handle, text);
    else if (window.showSaveFilePicker) {
      const h = await showSaveFilePicker({ suggestedName: S.name, types: [{ description: 'CSV file', accept: { 'text/csv': ['.csv', '.tsv', '.txt'] } }] });
      await writeHandle(h, text); S.handle = h; S.name = h.name; $('#fileName').value = S.name;
    } else download(text, S.name, 'text/csv;charset=utf-8');
  } catch (e) {
    if (e?.name === 'AbortError') return;
    download(text, S.name, 'text/csv;charset=utf-8');
  }
  S.dirty = false; clearTimeout(draftTimer);
  if (S.draftId) { idb.del(S.draftId).catch(() => {}); S.draftId = null; }
  renderMeta(); burst(btn); mn.haptic('confirm');
  mn.toast(`Saved ${S.name} · ${plural(S.data.length, 'row')}`);
}
function burst(el) {
  if (reducedMotion()) return;
  const b = el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  const tones = ['--md-sys-color-primary', '--md-sys-color-tertiary', '--md-sys-color-secondary', '--md-sys-color-primary-container'];
  for (let i = 0; i < 14; i++) {
    const d = document.createElement('i'), a = i / 14 * Math.PI * 2 + Math.random() * .4, r = 36 + Math.random() * 36;
    d.className = 'burst'; d.style.cssText = `left:${cx - 4}px;top:${cy - 4}px;background:var(${tones[i % 4]})`;
    document.body.append(d);
    d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) scale(.2)`, opacity: 0 }], { duration: 620 + Math.random() * 200, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => d.remove();
  }
}
function exportData(kind, inView, shown) {
  const base = S.name.replace(/\.(csv|tsv|txt|tab|psv)$/i, ''), rows = tableRows({ inView, shown });
  if (kind === 'csv') return download(toCSV(rows, ',', S.eol), base + '.csv', 'text/csv;charset=utf-8');
  if (kind === 'tsv') return download(toCSV(rows, '\t', S.eol), base + '.tsv', 'text/tab-separated-values;charset=utf-8');
  const names = S.order.map(c => S.cols[c].name), body = S.header ? rows.slice(1) : rows;
  if (kind === 'json') {
    const conv = (c, v) => !shown && S.cols[c].type === 'number' && v.trim() && !isNaN(parseNum(v, S.cols[c].dc)) ? parseNum(v, S.cols[c].dc) : !shown && S.cols[c].type === 'bool' && v.trim() ? !!parseBool(v) : v;
    return download(JSON.stringify(body.map(r => Object.fromEntries(S.order.map((c, i) => [names[i], conv(c, r[i])]))), null, 2), base + '.json', 'application/json');
  }
  if (kind === 'md') return download(toMarkdown(rows), base + '.md', 'text/markdown;charset=utf-8');
  const al = S.order.map(c => S.cols[c].fmt.align || (S.cols[c].type === 'number' ? 'r' : 'l')).map(a => a === 'r' ? 'right' : a === 'c' ? 'center' : 'left');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(base)}</title><style>
:root{color-scheme:light dark}body{margin:0;padding:24px;font:14px/1.45 system-ui,sans-serif;background:Canvas;color:CanvasText}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:GrayText}
.w{overflow:auto;border-radius:16px;border:1px solid color-mix(in srgb,CanvasText 15%,Canvas)}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:8px 12px;white-space:nowrap;border-bottom:1px solid color-mix(in srgb,CanvasText 10%,Canvas)}th{position:sticky;top:0;background:color-mix(in srgb,CanvasText 7%,Canvas);text-align:left}
tbody tr:nth-child(even){background:color-mix(in srgb,CanvasText 3%,Canvas)}@media print{body{padding:0}.w{border:0}}</style></head><body>
<h1>${esc(base)}</h1><p>${plural(body.length, 'row')} · ${plural(names.length, 'column')}</p><div class="w"><table><thead><tr>${names.map((n, i) => `<th style="text-align:${al[i]}">${esc(n)}</th>`).join('')}</tr></thead><tbody>
${body.map(r => `<tr>${r.map((v, i) => `<td style="text-align:${al[i]}">${esc(v)}</td>`).join('')}</tr>`).join('\n')}</tbody></table></div></body></html>`;
  download(html, base + '.html', 'text/html;charset=utf-8');
}
function toMarkdown(rows) {
  const cell = v => String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const names = S.header ? rows[0] : S.order.map(c => S.cols[c].name), body = S.header ? rows.slice(1) : rows;
  const al = S.order.map(c => (S.cols[c].fmt.align || (S.cols[c].type === 'number' ? 'r' : 'l')));
  return [`| ${names.map(cell).join(' | ')} |`, `| ${al.map(a => a === 'r' ? '---:' : a === 'c' ? ':---:' : '---').join(' | ')} |`, ...body.map(r => `| ${r.map(cell).join(' | ')} |`)].join('\n') + '\n';
}

const idb = {
  db: null,
  open() { return this.db ||= new Promise((res, rej) => { const q = indexedDB.open('wysiwygcsv', 1); q.onupgradeneeded = () => q.result.createObjectStore('drafts', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('drafts', mode), q = fn(t.objectStore('drafts')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); },
  put: d => idb.tx('readwrite', s => s.put(d)),
  del: id => idb.tx('readwrite', s => s.delete(id)),
  all: () => idb.tx('readonly', s => s.getAll()),
};
function saveDraft(now) {
  if (!S.dirty || !S.open && !now) return;
  const go = () => {
    S.draftId ||= Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    idb.put({ id: S.draftId, name: S.name, csv: toCSV(tableRows(), S.delim, S.eol), delim: S.delim, eol: S.eol, header: S.header, rows: S.data.length, cols: S.order.length, updated: Date.now() }).catch(() => {});
  };
  if (now || !window.requestIdleCallback) go(); else requestIdleCallback(go, { timeout: 3000 });
}
async function listDrafts() {
  let all = [];
  try { all = await idb.all(); } catch { }
  const old = Date.now() - 30 * 864e5;
  for (const d of all.filter(d => d.updated < old)) idb.del(d.id).catch(() => {});
  all = all.filter(d => d.updated >= old).sort((a, b) => b.updated - a.updated);
  $('#draftsSec').hidden = !all.length;
  $('#drafts').innerHTML = all.map(d => `<div class="mn-item" data-draft="${d.id}" role="button" tabindex="0" style="cursor:pointer"><span class="lead square"><i data-icon="file"></i></span><span class="text"><span class="title">${esc(d.name)}</span><span class="sub mn-num">${plural(d.rows, 'row')} · edited ${relTime(d.updated)}</span></span><span class="trail"><button class="mn-icon-btn" data-drop-draft="${d.id}" aria-label="Discard ${esc(d.name)}"><i data-icon="delete"></i></button></span></div>`).join('');
  S.drafts = all;
}

/* ---------------- Preferences per file ---------------- */
const prefKey = () => 'p:' + hashStr(S.name + '|' + S.cols.map(c => c.name).join(','));
let prefTimer = 0;
function savePrefs() {
  clearTimeout(prefTimer);
  prefTimer = setTimeout(() => {
    const cols = {};
    S.cols.forEach(c => { if (!c.deleted) cols[c.name] = { fmt: c.fmt, width: c.width, hidden: c.hidden, type: c.type }; });
    jset(prefKey(), { cols, sort: S.sort && S.cols[S.sort.c].name, group: S.groupBy === undefined ? undefined : S.groupBy == null ? '' : S.cols[S.groupBy].name, at: Date.now() });
  }, 400);
}
function restorePrefs() {
  const p = jget(prefKey(), null);
  if (!p) return autoStyle();
  S.cols.forEach(col => { const q = p.cols?.[col.name]; if (q) { col.fmt = q.fmt || {}; col.width = q.width || col.width; col.hidden = !!q.hidden; if (q.type && q.type !== col.type) setType(col, q.type); } });
  const sc = S.cols.findIndex(c => c.name === p.sort);
  if (sc >= 0) S.sort = { c: sc, dir: 'asc' };
  if (p.group === '') S.groupBy = null;
  else if (p.group) { const gc = S.cols.findIndex(c => c.name === p.group); if (gc >= 0) S.groupBy = gc; }
}
function autoStyle() {
  S.cols.forEach(col => { if (col.category) { col.fmt.color = 'chips'; col.width += 24; } if (col.type === 'bool') col.fmt.style = 'check'; });
}
function setType(col, t) {
  col.type = t; col.cache = null; col.range = null;
  if (t === 'number') { const c = S.cols.indexOf(col), sample = S.data.slice(0, 200).map(r => r[c] ?? ''); col.dc = sample.filter(v => /^-?\d{1,3}(\.\d{3})*,\d+$/.test(v.trim())).length > sample.filter(v => /\.\d+$/.test(v.trim())).length; }
  if (t === 'date') col.dmy = /^\d{1,2}\.\d/.test(S.data.find(r => r[S.cols.indexOf(col)])?.[S.cols.indexOf(col)] || '');
}

function wire() {
  grid = new Grid($('#grid'), host);
  cards = new CardList($('#cards'), host);
  const g = $('#grid');

  document.addEventListener('mn:files', e => { const f = e.detail[0]; if (f) openFile(f); });
  $('#drop').addEventListener('click', async e => {
    if (e.target.id === 'fileInput' || !window.showOpenFilePicker) return;
    e.preventDefault();
    try { const [h] = await showOpenFilePicker({ types: [{ description: 'Table files', accept: { 'text/csv': ['.csv', '.tsv', '.txt', '.tab', '.psv'] } }] }); openFile(await h.getFile(), h); }
    catch (err) { if (err.name !== 'AbortError') $('#fileInput').click(); }
  });
  buildMini();
  const themeIcon = () => { const t = mn.theme(), dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); $('#themeQuick').innerHTML = `<i data-icon=\"${dark ? 'light' : 'dark'}\"></i>`; return dark; };
  themeIcon();
  $('#themeQuick').onclick = () => { mn.theme(themeIcon() ? 'light' : 'dark'); themeIcon(); };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeIcon);
  $('#newBtn').onclick = () => openText('Column A,Column B,Column C,Column D\n' + ',,,\n'.repeat(10), 'untitled.csv', { delim: ',' });
  document.querySelectorAll('[data-sample]').forEach(b => b.onclick = () => openText(SAMPLES[b.dataset.sample](), SAMPLE_NAMES[b.dataset.sample], { from: b }));
  $('#pasteGo').onclick = () => { const t = $('#pasteText').value; if (!t.trim()) return $('#pasteText').focus(); $('#pasteSheet').close(); openText(t, 'pasted.csv'); $('#pasteText').value = ''; };
  $('#drafts').addEventListener('click', async e => {
    const del = e.target.closest('[data-drop-draft]');
    if (del) {
      const d = S.drafts.find(x => x.id === del.dataset.dropDraft);
      await idb.del(d.id); listDrafts();
      return mn.toast(`Discarded ${d.name}`, { action: 'Undo', onAction: async () => { await idb.put(d); listDrafts(); } });
    }
    const it = e.target.closest('[data-draft]');
    if (it) { const d = S.drafts.find(x => x.id === it.dataset.draft); openText(d.csv, d.name, { delim: d.delim, draft: d, from: it }); }
  });
  $('#drafts').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-draft]')) e.target.click(); });

  $('#closeBtn').onclick = closeTable; $('#mClose').onclick = () => { $('#menu').hidePopover(); closeTable(); };
  $('#saveBtn').onclick = save;
  $('#undoBtn').onclick = undo; $('#redoBtn').onclick = redo;
  $('#fileName').addEventListener('change', e => { const v = e.target.value.trim(); if (!v) { e.target.value = S.name; return; } S.name = /\.\w{2,4}$/.test(v) ? v : v + '.csv'; e.target.value = S.name; S.handle = null; markDirty(); });
  $('#fileName').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  $('#viewBtn').onclick = () => {
    const toCards = S.mode === 'table';
    mn.go(() => {
      S.mode = toCards ? 'cards' : 'table';
      $('#grid').hidden = toCards; $('#cards').hidden = !toCards;
      $('#viewBtn').setAttribute('aria-pressed', toCards); $('#viewBtn').setAttribute('aria-label', toCards ? 'Show as table' : 'Show as cards');
      $('#viewBtn').innerHTML = `<i data-icon=\"${toCards ? 'list' : 'grid'}\"></i>`;
      render();
    });
  };
  let qTimer = 0;
  $('#search').addEventListener('input', e => { clearTimeout(qTimer); qTimer = setTimeout(() => { S.q = e.target.value.trim(); S.qLow = S.q.toLowerCase(); S.sel.r = S.sel.ar = 0; render({ keepScroll: false }); }, 140); });
  $('#search').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; e.target.dispatchEvent(new Event('input')); $('#table').classList.remove('searching'); g.focus(); } if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); g.focus(); } });
  $('#searchToggle').onclick = () => { const on = $('#table').classList.toggle('searching'); if (on) $('#search').focus(); };
  $('#chips').addEventListener('click', e => {
    const chip = e.target.closest('[data-chip]'); if (!chip) return;
    const k = chip.dataset.chip;
    if (k === 'sort') { S.sort = null; render(); savePrefs(); }
    else if (k === 'q') { $('#search').value = ''; S.q = S.qLow = ''; render(); }
    else if (k === 'hidden') { const hid = S.order.filter(c => S.cols[c].hidden); hid.forEach(c => { S.cols[c].hidden = false; }); render(); savePrefs(); mn.toast(`Showing ${plural(hid.length, 'column')} again`, { action: 'Undo', onAction: () => { hid.forEach(c => { S.cols[c].hidden = true; }); render(); savePrefs(); } }); }
    else if (k === 'f') { const c = +chip.dataset.c; if (e.target.closest('[data-clear]')) { S.cols[c].filter = null; render(); } else { openCol(c); $('#gFilter').open = true; } }
  });
  $('#clearAll').onclick = () => S.data.length ? clearAll() : addRow();

  $('#mExport').onclick = () => { $('#menu').hidePopover(); openExport(); };
  $('#mCopyMd').onclick = async () => { $('#menu').hidePopover(); try { await navigator.clipboard.writeText(toMarkdown(tableRows({ inView: true, shown: true }))); mn.toast(`Copied ${plural(S.view.length, 'row')} as Markdown`); } catch { mn.toast("Couldn't reach the clipboard"); } };
  $('#mGroup').onclick = () => { $('#menu').hidePopover(); if (S.mode !== 'cards') $('#viewBtn').click(); setTimeout(() => { $('#groupBar [aria-pressed=true]')?.focus(); }, 450); };
  $('#mAddRow').onclick = () => { $('#menu').hidePopover(); addRow(); };
  $('#mAddCol').onclick = () => { $('#menu').hidePopover(); const id = addColumn(S.sel.c); openCol(id); $('#colName').select(); };
  $('#mHeader').onclick = () => { $('#menu').hidePopover(); doOp({ t: 'header', to: !S.header }); mn.toast(S.header ? 'First row is now the header' : 'First row is now data', { action: 'Undo', onAction: undo }); };
  $('#menu').addEventListener('toggle', () => { $('#mHeaderIcon').style.visibility = S.header ? '' : 'hidden'; });
  $('#mKeys').onclick = () => { $('#menu').hidePopover(); mn.sheet('keysSheet'); };

  let dragSel = false, lastPT = 'mouse';
  g.addEventListener('pointerdown', e => {
    lastPT = e.pointerType;
    const h = grid.hit(e.target);
    if (!h || e.button !== 0) return;
    if (h.head) {
      if (e.target.classList.contains('rz')) return startResize(e, h.c, e.target);
      return;
    }
    if (h.rn) return;
    if (e.pointerType === 'mouse') {
      if (ed) endEdit(true);
      setSel(h.r, h.c, e.shiftKey); dragSel = true;
    }
  });
  g.addEventListener('pointermove', e => {
    if (!dragSel) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), h = el && g.contains(el) && grid.hit(el);
    if (h && !h.head && !h.rn && h.c >= 0 && (h.r !== S.sel.ar || h.c !== S.sel.ac)) { S.sel.ar = h.r; S.sel.ac = h.c; rect = selRect(); grid.refresh(); renderStatus(); }
  });
  g.addEventListener('pointerup', () => { dragSel = false; });
  g.addEventListener('click', e => {
    const h = grid.hit(e.target);
    if (!h) return;
    if (h.head) { if (!e.target.classList.contains('rz') && h.c >= 0) openCol(h.c); return; }
    if (h.rn) return openRow(h.r);
    const col = S.cols[h.c];
    if (col?.type === 'link' && (e.metaKey || e.ctrlKey)) { const u = S.data[S.view[h.r]][h.c].trim(); if (/^https?:\/\//i.test(u)) window.open(u, '_blank', 'noopener'); return; }
    if (lastPT !== 'mouse') {
      if (S.sel.r === h.r && S.sel.c === h.c) openRow(h.r, h.c); else setSel(h.r, h.c);
    }
  });
  g.addEventListener('dblclick', e => { const h = grid.hit(e.target); if (h && !h.head && !h.rn) { if (e.target.closest('.rz')) return; setSel(h.r, h.c); startEdit(); } });
  g.addEventListener('dblclick', e => { if (e.target.classList.contains('rz')) { const h = grid.hit(e.target); S.cols[h.c].width = fitWidth(h.c); grid.layout(); savePrefs(); } });

  g.addEventListener('keydown', e => {
    if (ed || e.target !== g) return;
    const k = e.key, mod = e.metaKey || e.ctrlKey;
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[k]) { e.preventDefault(); move(...arrows[k], e.shiftKey, mod); }
    else if (k === 'Tab') { e.preventDefault(); move(0, e.shiftKey ? -1 : 1); }
    else if (k === 'Enter' || k === 'F2') { e.preventDefault(); if (k === 'Enter' && mod) openRow(S.sel.r, S.sel.c); else startEdit(); }
    else if (k === 'Home' || k === 'End') { e.preventDefault(); move(mod ? (k === 'Home' ? -1 : 1) : 0, mod ? 0 : (k === 'Home' ? -1 : 1), e.shiftKey, true); }
    else if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); move((k === 'PageDown' ? 1 : -1) * Math.floor(g.clientHeight / grid.rowH - 1), 0, e.shiftKey); }
    else if ((k === 'Delete' || k === 'Backspace') && mod) { e.preventDefault(); const [r0, r1] = rect, rows = []; for (let r = r0; r <= r1; r++) rows.push(S.view[r]); deleteRows(rows); }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); clearRange(); }
    else if (mod && k.toLowerCase() === 'c') { e.preventDefault(); copyRange(); }
    else if (mod && k.toLowerCase() === 'a') { e.preventDefault(); S.sel = { r: 0, c: S.vis[0], ar: S.view.length - 1, ac: S.vis.at(-1) }; rect = selRect(); grid.refresh(); renderStatus(); }
    else if (k === 'Escape') { if (S.sel.ar !== S.sel.r || S.sel.ac !== S.sel.c) setSel(S.sel.r, S.sel.c); }
    else if (k.length === 1 && !mod && !e.altKey && k !== '/' && k !== '?') { e.preventDefault(); startEdit(k); }
  });
  document.addEventListener('paste', e => {
    if (!S.open || ed || document.querySelector('dialog[open]') || e.target.closest?.('input, textarea')) return;
    const t = e.clipboardData?.getData('text/plain');
    if (t) { e.preventDefault(); pasteBlock(t); }
  });
  document.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), inField = e.target.closest?.('input, textarea, select') && e.target !== g;
    if (!S.open) return;
    if (mod && k === 's') { e.preventDefault(); save(); }
    else if (mod && k === 'z' && !inField) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && k === 'y' && !inField) { e.preventDefault(); redo(); }
    else if ((mod && k === 'f') || (e.key === '/' && !inField)) { if (document.querySelector('dialog[open]')) return; e.preventDefault(); $('#table').classList.add('searching'); $('#search').focus(); $('#search').select(); }
    else if (e.key === '?' && !inField && !document.querySelector('dialog[open]')) { e.preventDefault(); mn.sheet('keysSheet'); }
  });

  $('#cards').addEventListener('click', e => {
    const h = e.target.closest('.cl-head');
    if (h) { const k = h._g.key; S.collapsed.has(k) ? S.collapsed.delete(k) : S.collapsed.add(k); mn.haptic('tick'); const st = cards.root.scrollTop; if (h.parentElement === cards.sticky) cards.root.scrollTop = cards.blocks.find(b => b.t === 'h' && b.g.key === k)?.y ?? st; cards.layout(); return; }
    const c = e.target.closest('.card'); if (c) { S.sel.r = S.sel.ar = c._r; openRow(c._r); }
  });
  $('#groupBar').addEventListener('click', e => {
    const b = e.target.closest('[data-group]'); if (!b) return;
    mn.go(() => { S.groupBy = b.dataset.group === '' ? null : +b.dataset.group; S.collapsed = new Set(); cards.root.scrollTop = 0; cards.layout(); renderGroupBar(); });
    savePrefs(); mn.haptic('tick');
  });

  $('#colName').addEventListener('change', e => { const v = e.target.value.trim(), c = colC; if (!v || v === S.cols[c].name) { e.target.value = S.cols[c].name; return; } doOp({ t: 'rename', c, from: S.cols[c].name, to: v }); renderMeta(); });
  $('#colName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  $('#colQuick').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const c = colC, a = b.dataset.act, col = S.cols[c];
    if (a === 'asc' || a === 'desc') { S.sort = { c, dir: a }; render(); savePrefs(); mn.haptic('tick'); $('#colSheet').close(); }
    else if (a === 'left' || a === 'right') { moveColumn(c, a === 'left' ? -1 : 1); }
    else if (a === 'hide') { if (S.vis.length < 2) return mn.toast('Keep at least one column visible'); col.hidden = true; render(); savePrefs(); $('#colSheet').close(); mn.toast(`Hid ${col.name}`, { action: 'Undo', onAction: () => { col.hidden = false; render(); savePrefs(); } }); }
    else if (a === 'insert') { const id = addColumn(c); openCol(id); $('#colName').focus(); $('#colName').select(); }
    else if (a === 'delete') { if (S.order.length < 2) return mn.toast('A table needs at least one column'); $('#colSheet').close(); deleteColumn(c); }
  });
  $('#colSheet').addEventListener('click', e => {
    const b = e.target.closest('.mn-seg > button, .sw, #fFit, #fRuleClear, #fClear, #fAll, #fNone');
    if (!b) return;
    const c = colC, col = S.cols[c], f = col.fmt, segId = b.parentElement.id, v = b.dataset.v;
    if (segId === 'fType') { setType(col, v); f.style = 'raw'; if (!numeric(col) && (f.color === 'scale' || f.color === 'bars')) f.color = 'none'; $('#colTypeIcon').innerHTML = typeIcon(col.type, 24); if (S.sort?.c === c) render(); }
    else if (segId === 'fStyle') f.style = v;
    else if (segId === 'fDec') f.decimals = v;
    else if (segId === 'fCur') f.currency = v;
    else if (segId === 'fCase') f.textCase = v || undefined;
    else if (segId === 'fAlign') f.align = v || undefined;
    else if (segId === 'fColor') { f.color = v; if (v === 'chips' && col.width < 110) col.width += 24; }
    else if (b.dataset.tone) f.tone = b.dataset.tone;
    else if (b.id === 'fFit') { col.width = fitWidth(c); grid.layout(); }
    else if (b.id === 'fRuleClear') f.rule = undefined;
    else if (b.id === 'fClear') { col.filter = null; render(); }
    else if (b.id === 'fAll' || b.id === 'fNone') { col.filter = b.id === 'fAll' ? null : { kind: 'values', set: new Set() }; render(); }
    else return;
    fmtChanged();
  });
  $('#colSheet').addEventListener('change', e => {
    const c = colC, col = S.cols[c], f = col.fmt, t = e.target;
    if (t.id === 'fGroup') f.group = t.checked;
    else if (t.id === 'fBold') f.bold = t.checked;
    else if (t.id === 'fRuleOp' || t.id === 'fRuleVal') { f.rule = { op: $('#fRuleOp').value, val: $('#fRuleVal').value }; if (f.rule.op !== 'empty' && !f.rule.val) f.rule = undefined; }
    else if (t.matches('[data-val]')) {
      const set = new Set([...$('#filterBody').querySelectorAll('[data-val]')].filter(x => x.checked).map(x => x.dataset.val));
      const total = $('#filterBody').querySelectorAll('[data-val]').length;
      col.filter = set.size === total ? null : { kind: 'values', set };
      render(); renderFilterSub(); savePrefs(); return;
    }
    else if (t.id === 'fMin' || t.id === 'fMax' || t.id === 'fText') return;
    else return;
    fmtChanged();
  });
  $('#colSheet').addEventListener('input', e => {
    const t = e.target, c = colC, col = S.cols[c];
    if (t.id === 'fMin' || t.id === 'fMax') {
      const p = s => !s.trim() ? null : col.type === 'date' ? parseDate(s, false) : parseNum(s, col.dc);
      const min = p($('#fMin').value), max = p($('#fMax').value);
      col.filter = min == null && max == null || (isNaN(min) && isNaN(max)) ? null : { kind: 'range', min: isNaN(min) ? null : min, max: isNaN(max) ? null : max };
      clearTimeout(qTimer); qTimer = setTimeout(() => { render(); renderFilterSub(); }, 200);
    } else if (t.id === 'fText') {
      col.filter = t.value.trim() ? { kind: 'text', q: t.value.trim() } : null;
      clearTimeout(qTimer); qTimer = setTimeout(() => { render(); renderFilterSub(); }, 200);
    }
  });
  function renderFilterSub() { const col = S.cols[colC], f = col.filter; $('#filterSub').textContent = f ? (f.kind === 'values' ? `${f.set.size} values` : f.kind === 'range' ? rangeLabel(col, f) : `has “${f.q}”`) : 'All rows'; }
  $('#colSheet').addEventListener('close', () => { grid.resetHead(); g.focus({ preventScroll: true }); });

  $('#rowFields').addEventListener('change', e => { const t = e.target.closest('textarea'); if (t) setCells([[S.view[rowVr], +t.dataset.c, t.value]]); });
  $('#rowFields').addEventListener('input', e => { const t = e.target; if (t.tagName === 'TEXTAREA') { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; } });
  $('#rowFields').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.altKey) { e.preventDefault(); const all = [...$('#rowFields').querySelectorAll('textarea')], i = all.indexOf(e.target); (all[i + 1] || all[0]).focus(); } });
  $('#rowPrev').onclick = () => stepRow(-1); $('#rowNext').onclick = () => stepRow(1);
  $('#rowDelete').onclick = () => { const vr = rowVr; deleteRows([S.view[vr]]); if (S.view.length) openRow(Math.min(vr, S.view.length - 1)); else $('#rowSheet').close(); };
  $('#rowDup').onclick = () => { const r = S.view[rowVr]; doOp({ t: 'rows', add: true, items: [[r + 1, S.data[r].slice()]] }); const vr = S.view.indexOf(r + 1); if (vr >= 0) openRow(vr); mn.toast('Row duplicated', { action: 'Undo', onAction: undo }); };
  let sx = null;
  $('#rowFields').addEventListener('pointerdown', e => { if (e.pointerType === 'touch') sx = [e.clientX, e.clientY]; });
  $('#rowFields').addEventListener('pointerup', e => { if (!sx) return; const dx = e.clientX - sx[0], dy = e.clientY - sx[1]; sx = null; if (Math.abs(dx) > 70 && Math.abs(dy) < 40) stepRow(dx < 0 ? 1 : -1); });
  $('#rowSheet').addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); document.activeElement?.blur?.(); stepRow(e.key === 'ArrowDown' ? 1 : -1); } });

  $('#lookSheet').addEventListener('click', e => {
    const b = e.target.closest('.opts > button, .toggles > button, [data-unhide]'); if (!b) return;
    if (b.dataset.unhide) { S.cols[+b.dataset.unhide].hidden = false; render(); savePrefs(); return syncLook(); }
    mn.haptic('tick');
    if (b.dataset.lk) { setLook(b.dataset.lk, !S.look[b.dataset.lk]); return syncLook(); }
    const id = b.parentElement.id, v = b.dataset.v;
    if (id === 'lkDensity') setLook('density', v);
    else if (id === 'lkFont') setLook('font', v);
    else if (id === 'lkTheme') mn.theme(v);
    else if (id === 'lkDial') mn.dial(v);
    else if (id === 'lkDelim' && v !== S.delim && S.open) reparse(v);
    syncLook();
    if (id === 'lkTheme') $('#themeQuick').innerHTML = `<i data-icon="${v === 'dark' || (v === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'light' : 'dark'}"></i>`;
  });
  document.querySelectorAll('[data-sheet="lookSheet"]').forEach(b => b.addEventListener('click', syncLook));

  function openExport() {
    $('#exViewSub').textContent = S.view.length === S.data.length ? 'All rows are in view' : `${fmtN(S.view.length)} of ${plural(S.data.length, 'row')}`;
    $('#exView').checked = S.view.length !== S.data.length;
    $('#exFormat').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === 'csv'));
    exSummary(); mn.sheet('exportSheet');
  }
  function exSummary() {
    const k = $('#exFormat [aria-pressed=true]').dataset.v, n = $('#exView').checked ? S.view.length : S.data.length;
    $('#exSummary').textContent = `${plural(n, 'row')} · ${plural(S.order.length, 'column')} → ${S.name.replace(/\.\w+$/, '')}.${k === 'md' ? 'md' : k}`;
  }
  $('#exportSheet').addEventListener('click', e => { if (e.target.closest('.mn-seg')) setTimeout(exSummary); });
  $('#exportSheet').addEventListener('change', exSummary);
  $('#exGo').onclick = () => { exportData($('#exFormat [aria-pressed=true]').dataset.v, $('#exView').checked, $('#exShown').checked); $('#exportSheet').close(); burst($('#exGo')); };

  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  $('#keysList').innerHTML = [['Arrows', 'Move between cells'], ['Shift + arrows', 'Select a range'], ['Enter or F2', 'Edit the cell'], ['Type anything', 'Replace the cell'], ['Tab', 'Next cell'], [`${mod} + Enter`, 'Open the whole row'], ['Delete', 'Clear selected cells'], [`${mod} + Delete`, 'Delete selected rows'], [`${mod} + C / V`, 'Copy and paste cells'], [`${mod} + Z`, 'Undo'], [`${mod} + Shift + Z`, 'Redo'], ['/', 'Search'], [`${mod} + S`, 'Save'], [`${mod} + A`, 'Select everything']].map(([k, d]) => `<kbd>${k}</kbd><span>${d}</span>`).join('');

  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveDraft(true); });
  addEventListener('beforeunload', e => { if (S.dirty) { saveDraft(true); } });

  if ('launchQueue' in window) launchQueue.setConsumer(async p => { if (p.files?.length) { const h = p.files[0]; openFile(await h.getFile(), h); } });
  if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !S.open) location.reload(); });
  }
  document.querySelectorAll('.mn-seg > button:not([aria-pressed])').forEach(b => b.setAttribute('aria-pressed', 'false'));
  listDrafts();
  window.wysiwygcsv = { S, openText, render };
}

function buildMini() {
  const m = $('#mini'), R = rng(5), out = [];
  for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) {
    const w = lo => `style="width:${Math.round(lo + R() * (90 - lo))}%"`;
    const inner = r === 0 ? '<b></b>' : c === 2 ? `<u class="k${Math.floor(R() * 4)}"></u>` : c === 3 ? `<s class="num" ${w(25)}></s>` : c === 4 ? `<em class="${R() < .6 ? 'y' : 'n'}"></em>` : `<s ${w(35)}></s>`;
    out.push(`<span class="mc${r ? '' : ' mh'}" style="--i:${r * 6 + c};--r:${r};--c:${c}">${inner}</span>`);
  }
  m.innerHTML = out.join('');
  const cells = [...m.children], drop = $('#drop');
  let raf = 0, px = -1e4, py = -1e4;
  const paint = () => { raf = 0; for (const el of cells) { const d = Math.hypot(px - el.offsetLeft - el.offsetWidth / 2, py - el.offsetTop - el.offsetHeight / 2); el.style.setProperty('--h', Math.max(0, 1 - d / 150).toFixed(2)); } };
  drop.addEventListener('pointermove', e => { const b = m.getBoundingClientRect(); px = e.clientX - b.left; py = e.clientY - b.top; raf ||= requestAnimationFrame(paint); });
  drop.addEventListener('pointerleave', () => { px = py = -1e4; raf ||= requestAnimationFrame(paint); });
}
function startResize(e, c, handle) {
  e.preventDefault(); e.stopPropagation();
  const x0 = e.clientX, w0 = S.cols[c].width; let raf = 0;
  handle.classList.add('on'); handle.setPointerCapture(e.pointerId);
  const mv = ev => { S.cols[c].width = Math.max(56, Math.round(w0 + ev.clientX - x0)); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => grid.layout()); };
  const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.classList.remove('on'); grid.layout(); savePrefs(); };
  handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up);
}
async function reparse(delim) {
  const snap = { data: S.data, cols: S.cols, order: S.order, delim: S.delim, header: S.header, undo: S.undo };
  const res = await parseInWorker(S.text || serialize(), delim);
  loadTable(res, S.name, { handle: S.handle });
  syncLook();
  mn.toast(`Split by ${DELIM_NAME[delim].toLowerCase()} · ${plural(S.cols.length, 'column')}`, { action: 'Undo', onAction: () => { Object.assign(S, snap); render(); syncLook(); } });
}

wire();
