// Virtual grid: only visible rows and columns exist in the DOM. Rows move with native scrolling; the header,
// row numbers and frozen column stay put with position: sticky, so scrolling never waits on JavaScript.
class Grid {
  constructor(root, host) {
    this.root = root; this.host = host;
    root.innerHTML = '<div class="g-head"></div><div class="g-body"></div>';
    this.head = root.firstChild; this.body = root.lastChild;
    this.live = new Map(); this.free = [];
    this.c0 = this.c1 = -1; this.count = 0; this.order = []; this.scrollCols = [];
    this.raf = 0;
    root.addEventListener('scroll', () => this.update(), { passive: true });
    new ResizeObserver(() => this.update()).observe(root);
  }
  layout() {
    const h = this.host;
    this.order = h.cols();
    this.frozen = h.freeze && this.order.length > 1 ? this.order[0] : -1;
    this.scrollCols = this.frozen >= 0 ? this.order.slice(1) : this.order;
    this.count = h.rowCount();
    this.rnW = h.rowNumbers ? 20 + String(Math.max(1, this.count)).length * 8 : 0;
    this.fW = this.frozen >= 0 ? h.width(this.frozen) : 0;
    this.off = new Float64Array(this.scrollCols.length + 1);
    this.scrollCols.forEach((c, i) => { this.off[i + 1] = this.off[i] + h.width(c); });
    this.rowH = h.rowH; this.headH = h.headH;
    this.totalW = this.rnW + this.fW + this.off[this.scrollCols.length];
    this.body.style.height = this.count * this.rowH + 'px';
    this.body.style.width = this.head.style.width = this.totalW + 'px';
    this.root.style.setProperty('--rn', this.rnW + 'px');
    this.root.style.setProperty('--fw', this.fW + 'px');
    this.root.style.setProperty('--row-h', this.rowH + 'px');
    this.root.style.setProperty('--head-h', this.headH + 'px');
    for (const el of this.live.values()) el.remove();
    this.live.clear(); this.free = [];
    this.head.textContent = ''; this.head._built = false;
    this.c0 = this.c1 = -1;
    this.update();
  }
  refresh() { this.c0 = -1; this.update(); }
  colRange() {
    const sl = this.root.scrollLeft, vw = this.root.clientWidth - this.rnW - this.fW, off = this.off, n = this.scrollCols.length;
    if (!n) return [0, -1];
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (off[m + 1] <= sl) lo = m + 1; else hi = m; }
    let c1 = lo;
    while (c1 < n - 1 && off[c1 + 1] < sl + vw) c1++;
    return [Math.max(0, lo - 1), Math.min(n - 1, c1 + 1)];
  }
  update() {
    const st = this.root.scrollTop, vh = this.root.clientHeight || 600, rh = this.rowH;
    this.root.classList.toggle('sy', st > 0); this.root.classList.toggle('sx', this.root.scrollLeft > 0);
    const r0 = Math.max(0, Math.floor((st - this.headH) / rh) - 6);
    const r1 = Math.min(this.count - 1, Math.ceil((st + vh - this.headH) / rh) + 6);
    const [c0, c1] = this.colRange();
    const colsChanged = c0 !== this.c0 || c1 !== this.c1;
    this.c0 = c0; this.c1 = c1;
    if (colsChanged) this.paintHead();
    for (const [r, el] of this.live) if (r < r0 || r > r1) { this.live.delete(r); this.free.push(el); el.style.display = 'none'; }
    for (let r = r0; r <= r1; r++) {
      let el = this.live.get(r);
      if (el && !colsChanged) continue;
      if (!el) { el = this.free.pop() || this.makeRow(); el.style.display = ''; this.live.set(r, el); }
      this.paintRow(el, r, r - r0);
    }
    this.host.afterUpdate?.();
  }
  makeRow() {
    const el = document.createElement('div');
    el.className = 'g-row';
    el._rn = el.appendChild(document.createElement('div')); el._rn.className = 'g-rn';
    if (!this.rnW) el._rn.hidden = true;
    if (this.frozen >= 0) { el._fz = el.appendChild(document.createElement('div')); }
    el._sp = el.appendChild(document.createElement('div')); el._sp.className = 'g-sp';
    el._cells = [];
    this.body.appendChild(el);
    return el;
  }
  fitCells(el, k, tag) {
    const cells = el._cells;
    while (cells.length < k) { const c = document.createElement('div'); c.className = tag; el.appendChild(c); cells.push(c); }
    while (cells.length > k) cells.pop().remove();
    return cells;
  }
  paintRow(el, r, i) {
    const h = this.host;
    el._r = r;
    el.style.top = r * this.rowH + 'px';
    el.className = h.rowClass(r);
    if (h.intro) el.style.setProperty('--i', Math.min(i, 24)); else el.style.removeProperty('--i');
    if (this.rnW) el._rn.textContent = r + 1;
    if (el._fz) { el._fz._c = this.frozen; el._fz.style.width = this.fW + 'px'; h.paintCell(el._fz, r, this.frozen, true); }
    el._sp.style.width = this.off[this.c0] + 'px';
    const cells = this.fitCells(el, this.c1 - this.c0 + 1, 'g-cell');
    for (let j = 0; j < cells.length; j++) {
      const c = this.scrollCols[this.c0 + j], cell = cells[j];
      cell._c = c;
      cell.style.width = this.off[this.c0 + j + 1] - this.off[this.c0 + j] + 'px';
      h.paintCell(cell, r, c, false);
    }
  }
  paintHead() {
    const h = this.host, el = this.head;
    if (!el._built) {
      el._built = true; el._cells = [];
      el._rn = el.appendChild(document.createElement('div')); el._rn.className = 'g-rn g-corner';
      if (this.frozen >= 0) el._fz = el.appendChild(document.createElement('div'));
      el._sp = el.appendChild(document.createElement('div')); el._sp.className = 'g-sp';
    }
    el._rn.hidden = !this.rnW;
    if (el._fz) { el._fz._c = this.frozen; el._fz.style.width = this.fW + 'px'; h.paintHead(el._fz, this.frozen, true); }
    el._sp.style.width = this.off[this.c0] + 'px';
    const cells = this.fitCells(el, this.c1 - this.c0 + 1, 'g-hcell');
    for (let j = 0; j < cells.length; j++) {
      const c = this.scrollCols[this.c0 + j], cell = cells[j];
      cell._c = c;
      cell.style.width = this.off[this.c0 + j + 1] - this.off[this.c0 + j] + 'px';
      h.paintHead(cell, c, false);
    }
  }
  resetHead() { this.head.textContent = ''; this.head._built = false; this.c0 = -1; this.update(); }
  hit(target) {
    const cell = target.closest('.g-cell, .g-hcell, .g-rn');
    if (!cell) return null;
    const row = cell.closest('.g-row');
    return { r: row ? row._r : -1, c: cell._c ?? -1, head: !row, rn: cell.classList.contains('g-rn'), el: cell };
  }
  scrollToCell(r, c) {
    const root = this.root, st = root.scrollTop, vh = root.clientHeight, top = this.headH + r * this.rowH;
    if (top < st + this.headH) root.scrollTop = r * this.rowH;
    else if (top + this.rowH > st + vh) root.scrollTop = top + this.rowH - vh;
    const i = this.scrollCols.indexOf(c);
    if (i < 0) return;
    const sl = root.scrollLeft, vw = root.clientWidth, x = this.off[i], w = this.off[i + 1] - x;
    if (x < sl) root.scrollLeft = x;
    else if (this.rnW + this.fW + x + w > sl + vw) root.scrollLeft = this.rnW + this.fW + x + w - vw;
  }
  cellBox(r, c) {
    const top = r * this.rowH;
    if (c === this.frozen) return { top, left: this.root.scrollLeft + this.rnW, width: this.fW, frozen: true };
    const i = this.scrollCols.indexOf(c);
    return { top, left: this.rnW + this.fW + this.off[i], width: this.off[i + 1] - this.off[i] };
  }
}

// Virtual card list: fixed-height cards in as many columns as fit, optionally under collapsible group headers.
class CardList {
  constructor(root, host) {
    this.root = root; this.host = host;
    root.innerHTML = '<div class="cl-sticky"></div><div class="cl-body"></div>';
    this.sticky = root.firstChild; this.body = root.lastChild;
    this.live = new Map(); this.free = { h: [], r: [] }; this.blocks = [];
    root.addEventListener('scroll', () => this.update(), { passive: true });
    new ResizeObserver(() => { if (this.root.clientWidth !== this.w0) this.layout(); }).observe(root);
  }
  layout() {
    this.w0 = this.root.clientWidth;
    const w = this.w0 - 32, HEAD = 56, GAP = 12;
    this.k = Math.max(1, Math.floor((w + GAP) / 312));
    this.ch = this.host.cardH;
    const groups = this.groups = this.host.groups(), blocks = [];
    let y = 12;
    const rows = (n, g) => { for (let i = 0; i < n; i += this.k) { blocks.push({ t: 'r', y, g, from: i, to: Math.min(n, i + this.k) }); y += this.ch + GAP; } };
    if (!groups) rows(this.host.rowCount(), null);
    else for (const g of groups) { blocks.push({ t: 'h', y, g, h: HEAD }); y += HEAD; if (!g.collapsed) rows(g.rows.length, g); y += 8; }
    blocks.forEach(b => { b.h ||= this.ch; });
    this.blocks = blocks;
    this.body.style.height = y + 16 + 'px';
    for (const [, el] of this.live) el.remove();
    this.live.clear(); this.free = { h: [], r: [] };
    this.update();
  }
  update() {
    const st = this.root.scrollTop, vh = this.root.clientHeight || 600, B = this.blocks;
    let lo = 0, hi = B.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].y + B[m].h < st - 300) lo = m + 1; else hi = m; }
    const keep = new Set();
    for (let i = lo; i < B.length && B[i].y < st + vh + 300; i++) {
      keep.add(i);
      if (this.live.has(i)) continue;
      const b = B[i], el = this.free[b.t].pop() || this.make(b.t);
      el.style.display = ''; el.style.top = b.y + 'px';
      this.live.set(i, el); this.paint(el, b);
    }
    for (const [i, el] of this.live) if (!keep.has(i)) { this.live.delete(i); el.style.display = 'none'; this.free[el._t].push(el); }
    if (this.groups) {
      let cur = null;
      for (let i = Math.min(lo + 3, B.length - 1); i >= 0; i--) if (B[i].t === 'h' && B[i].y <= st) { cur = B[i]; break; }
      const show = cur && st > cur.y + 4;
      this.sticky.classList.toggle('on', !!show);
      if (show && this.sticky._g !== cur.g) { this.sticky._g = cur.g; this.sticky.innerHTML = ''; const h = this.make('h', this.sticky); this.host.paintGroup(h, cur.g); }
    }
  }
  make(t, parent = this.body) {
    const el = document.createElement(t === 'h' ? 'button' : 'div');
    el._t = t; el.className = t === 'h' ? 'cl-head' : 'cl-row';
    if (t === 'r') el.style.gridTemplateColumns = `repeat(${this.k}, minmax(0, 1fr))`;
    parent.appendChild(el);
    return el;
  }
  paint(el, b) {
    if (b.t === 'h') return this.host.paintGroup(el, b.g);
    el.style.height = this.ch + 'px';
    const n = b.to - b.from;
    while (el.children.length < n) { const c = document.createElement('button'); c.className = 'card'; el.appendChild(c); }
    while (el.children.length > n) el.lastChild.remove();
    for (let j = 0; j < n; j++) { const c = el.children[j], i = b.g ? b.g.rows[b.from + j] : b.from + j; c._r = i; this.host.paintCard(c, i); }
  }
  refresh() { for (const [i, el] of this.live) this.paint(el, this.blocks[i]); }
  scrollToRow(i) { const b = this.blocks.find(b => b.t === 'r' && (b.g ? b.g.rows.slice(b.from, b.to).includes(i) : i >= b.from && i < b.to)); if (b) this.root.scrollTop = b.y - 60; }
}
