// Column type inference, value parsing, display formatting and column statistics.
const CUR = /^[$€£¥₹]|[$€£¥₹]$/g;

function parseNum(s, dc) {
  if (s == null) return NaN;
  s = String(s).trim();
  if (!s) return NaN;
  let neg = false;
  if (s[0] === '(' && s.at(-1) === ')') { neg = true; s = s.slice(1, -1); }
  s = s.replace(CUR, '').trim();
  if (s.at(-1) === '%') s = s.slice(0, -1);
  s = dc ? s.replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.') : s.replace(/,(?=\d{3}(?!\d))/g, '');
  s = s.replace(/[   ]/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
  const v = +s;
  return neg ? -v : v;
}

function parseDate(s, dmy) {
  s = String(s).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(s);
  if (m) {
    let a = +m[1], b = +m[2], y = +m[3];
    if (y < 100) y += y < 50 ? 2000 : 1900;
    const [d, mo] = dmy ? [a, b] : [b, a];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return NaN;
    return Date.UTC(y, mo - 1, d, +(m[4] || 0), +(m[5] || 0));
  }
  if (/[a-z]{3}/i.test(s) && /\d{4}/.test(s) && s.length < 40) { const t = Date.parse(s); if (isNaN(t)) return NaN; const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()); }
  return NaN;
}

const BOOL_T = new Set(['true', 'yes', 'y', 'ja', 'oui', 'si', '✓', 'x']);
const BOOL_F = new Set(['false', 'no', 'n', 'nein', 'non', '✗', '']);
const isBoolWord = s => /^(true|false|yes|no|y|n|ja|nein|oui|non)$/i.test(s.trim());
const parseBool = s => { const v = String(s).trim().toLowerCase(); return BOOL_T.has(v) ? 1 : BOOL_F.has(v) ? 0 : NaN; };

function inferColumn(rows, c, start) {
  const n = rows.length - start, step = Math.max(1, Math.floor(n / 2000)), vals = [];
  for (let r = start; r < rows.length && vals.length < 2000; r += step) {
    const v = rows[r][c];
    if (v != null && v.trim() !== '') vals.push(v.trim());
  }
  const col = { type: 'text', dc: false, dmy: false, srcPct: false, category: false };
  if (!vals.length) return col;
  const share = f => vals.reduce((a, v) => a + (f(v) ? 1 : 0), 0) / vals.length;
  if (share(isBoolWord) > 0.97) { col.type = 'bool'; return col; }
  const lead0 = vals.some(v => /^0\d/.test(v) && !/[.,]/.test(v));
  const dc = vals.filter(v => /^-?\d{1,3}(\.\d{3})*,\d+$/.test(v)).length > vals.filter(v => /^-?\d{1,3}(,\d{3})*\.\d+$/.test(v)).length;
  if (!lead0 && share(v => !isNaN(parseNum(v, dc))) > 0.95) {
    col.type = 'number'; col.dc = dc; col.srcPct = share(v => v.endsWith('%')) > 0.5;
    col.srcCur = (vals.find(v => /[$€£¥₹]/.test(v)) || '').match(/[$€£¥₹]/)?.[0] || '';
    return col;
  }
  let dmy = false;
  for (const v of vals) {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/.exec(v);
    if (m) { if (+m[1] > 12) { dmy = true; break; } if (+m[2] > 12) { dmy = false; break; } if (v.includes('.')) dmy = true; }
  }
  if (share(v => !isNaN(parseDate(v, dmy))) > 0.9) { col.type = 'date'; col.dmy = dmy; return col; }
  if (share(v => /^https?:\/\/\S+$/i.test(v)) > 0.9) { col.type = 'link'; return col; }
  if (share(v => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) > 0.9) { col.type = 'email'; return col; }
  const uniq = new Set(vals).size;
  col.category = vals.length >= 12 && uniq <= Math.max(8, Math.min(40, vals.length * 0.15)) && vals.every(v => v.length < 40);
  return col;
}

const TYPE_META = {
  text: { icon: 'M5 4v3h5.5v12h3V7H19V4z', label: 'Text' },
  number: { icon: 'M7.77 6.76 6.23 5.48.82 12l5.41 6.52 1.54-1.28L3.42 12l4.35-5.24zM7 13h2v-2H7v2zm10-2h-2v2h2v-2zm-6 2h2v-2h-2v2zm6.77-7.52-1.54 1.28L20.58 12l-4.35 5.24 1.54 1.28L23.18 12l-5.41-6.52z', label: 'Number' },
  date: { icon: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14v11z', label: 'Date' },
  bool: { icon: 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-9 14-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z', label: 'Yes/no' },
  link: { icon: 'M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8v2zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z', label: 'Link' },
  email: { icon: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z', label: 'Email' },
};
const TYPE_GLYPH = { text: 'Aa', number: '#', email: '@', bool: '✓' };
const typeIcon = (t, size = 16) => TYPE_GLYPH[t] ? `<span class="tg" style="--s:${size}px" aria-hidden="true">${TYPE_GLYPH[t]}</span>` : `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${TYPE_META[t].icon}"/></svg>`;

function colValue(col, s) {
  if (s == null || String(s).trim() === '') return NaN;
  switch (col.type) {
    case 'number': return parseNum(s, col.dc);
    case 'date': return parseDate(s, col.dmy);
    case 'bool': return parseBool(s);
    default: return NaN;
  }
}

const nfCache = new Map();
function numberFormat(key, opts) {
  let f = nfCache.get(key);
  if (!f) { try { f = new Intl.NumberFormat(undefined, opts); } catch { f = new Intl.NumberFormat(); } nfCache.set(key, f); }
  return f;
}
const CUR_CODE = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };
const dfShort = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const dfLong = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const dfMonth = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', timeZone: 'UTC' });
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
function relTime(t) {
  const d = (t - Date.now()) / 1000, a = Math.abs(d);
  const [u, s] = a < 3600 ? ['minute', 60] : a < 86400 ? ['hour', 3600] : a < 86400 * 30 ? ['day', 86400] : a < 86400 * 365 ? ['month', 86400 * 30] : ['year', 86400 * 365];
  return rtf.format(Math.round(d / s), u);
}

// Returns display text for a raw value under the column's format, or the raw text when the format is "as written".
function formatValue(col, raw) {
  const f = col.fmt || {};
  const style = f.style || 'raw';
  if (raw == null || raw === '') return '';
  if (style === 'raw') {
    if (f.textCase && col.type !== 'number') return applyCase(raw, f.textCase);
    return raw;
  }
  const v = colValue(col, raw);
  if (isNaN(v)) return raw;
  if (col.type === 'number') {
    const dec = f.decimals ?? 'auto', grp = f.group !== false;
    const base = dec === 'auto' ? { maximumFractionDigits: 6 } : { minimumFractionDigits: +dec, maximumFractionDigits: +dec };
    if (style === 'currency') {
      const code = f.currency || CUR_CODE[col.srcCur] || 'EUR';
      return numberFormat('c' + code + dec + grp, { style: 'currency', currency: code, useGrouping: grp, ...(dec === 'auto' ? {} : base) }).format(v);
    }
    if (style === 'percent') return numberFormat('p' + dec + grp, { style: 'percent', useGrouping: grp, ...(dec === 'auto' ? { maximumFractionDigits: 2 } : base) }).format(col.srcPct ? v / 100 : v);
    if (style === 'compact') return numberFormat('k', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
    return numberFormat('n' + dec + grp, { useGrouping: grp, ...base }).format(v);
  }
  if (col.type === 'date') {
    if (style === 'short') return dfShort.format(v);
    if (style === 'long') return dfLong.format(v);
    if (style === 'month') return dfMonth.format(v);
    if (style === 'relative') return relTime(v);
  }
  if (col.type === 'bool') {
    if (style === 'check') return v ? '✓' : '✗';
    if (style === 'yesno') return v ? 'Yes' : 'No';
  }
  return raw;
}
function applyCase(s, c) {
  if (c === 'upper') return s.toUpperCase();
  if (c === 'lower') return s.toLowerCase();
  if (c === 'title') return s.toLowerCase().replace(/(^|[\s\-/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  return s;
}

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function columnStats(rows, c, start, col, idx) {
  const list = idx || null, n = list ? list.length : rows.length - start;
  let empty = 0, min = Infinity, max = -Infinity, sum = 0, cnt = 0, minLen = Infinity, maxLen = 0;
  const counts = new Map(), nums = [];
  for (let k = 0; k < n; k++) {
    const r = list ? list[k] : k + start, s = rows[r][c];
    if (s == null || s.trim() === '') { empty++; continue; }
    if (counts.size < 50000) counts.set(s, (counts.get(s) || 0) + 1);
    if (s.length < minLen) minLen = s.length;
    if (s.length > maxLen) maxLen = s.length;
    const v = colValue(col, s);
    if (!isNaN(v)) { nums.push(v); sum += v; cnt++; if (v < min) min = v; if (v > max) max = v; }
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  let median = NaN, bins = null;
  if (cnt && (col.type === 'number' || col.type === 'date')) {
    const sorted = Float64Array.from(nums).sort();
    median = cnt % 2 ? sorted[cnt >> 1] : (sorted[cnt / 2 - 1] + sorted[cnt / 2]) / 2;
    const B = Math.min(24, Math.max(4, Math.ceil(Math.sqrt(cnt)))), w = (max - min) / B || 1;
    bins = new Array(B).fill(0);
    for (const v of sorted) bins[Math.min(B - 1, Math.floor((v - min) / w))]++;
  }
  return { n, empty, filled: n - empty, unique: counts.size, top, min, max, sum, mean: cnt ? sum / cnt : NaN, median, cnt, bins, minLen, maxLen };
}
