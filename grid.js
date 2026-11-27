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

// Virtual card list: fixed-height cards laid out in as many columns as fit.
class CardList {
  constructor(root, host) {
    this.root = root; this.host = host;
    root.innerHTML = '<div class="cl-body"></div>';
    this.body = root.firstChild; this.live = new Map(); this.free = [];
    root.addEventListener('scroll', () => this.update(), { passive: true });
    new ResizeObserver(() => this.layout()).observe(root);
  }
  layout() {
    const w = this.root.clientWidth - 32;
    this.k = Math.max(1, Math.floor((w + 12) / 332));
    this.cw = (w - (this.k - 1) * 12) / this.k;
    this.ch = this.host.cardH; this.count = this.host.rowCount();
    this.body.style.height = Math.ceil(this.count / this.k) * (this.ch + 12) + 'px';
    for (const el of this.live.values()) { el.remove(); }
    this.live.clear(); this.free = [];
    this.update();
  }
  update() {
    if (!this.k) return;
    const st = this.root.scrollTop, vh = this.root.clientHeight || 600, rh = this.ch + 12;
    const r0 = Math.max(0, Math.floor(st / rh) - 2) * this.k;
    const r1 = Math.min(this.count - 1, (Math.ceil((st + vh) / rh) + 2) * this.k - 1);
    for (const [i, el] of this.live) if (i < r0 || i > r1) { this.live.delete(i); this.free.push(el); el.style.display = 'none'; }
    for (let i = r0; i <= r1; i++) {
      if (this.live.has(i)) continue;
      let el = this.free.pop();
      if (!el) { el = document.createElement('button'); el.className = 'card'; this.body.appendChild(el); }
      el.style.display = '';
      this.live.set(i, el);
      el._r = i;
      el.style.top = Math.floor(i / this.k) * rh + 'px';
      el.style.left = 16 + (i % this.k) * (this.cw + 12) + 'px';
      el.style.width = this.cw + 'px'; el.style.height = this.ch + 'px';
      this.host.paintCard(el, i);
    }
  }
  refresh() { for (const [i, el] of this.live) this.host.paintCard(el, i); }
}
