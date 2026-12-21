/* An electron on the kagome lattice behind the page (the lattice of assets/kagome-lattice.svg: hexagons 32 px apart).
   The wave hops between neighbouring sites and is solved step by step in the browser. On a kagome lattice, a state
   whose sign alternates around one hexagon cannot leave it, because its hops outwards cancel: the flat band.
   That trapped state follows the cursor; when the cursor moves on, a small wave spreads from the hexagon it left.
   A click or tap releases a stronger wave, half of which spreads and half of which stays on the hexagon for a while.
   Nothing runs while the cursor is still, on a hidden tab, or for visitors who ask for reduced motion. */
(() => {
  const main = document.querySelector('main');
  if (!main || !window.Map || !window.Float32Array) return;
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const BOND = 16, ROW = BOND * Math.sqrt(3);          // site spacing and row height (px)
  const SIDE = 8, ABOVE = 4;                           // columns and rows kept outside the window, where waves are absorbed
  const HOP = 5.5, STEP = 0.01;                        // hopping rate (1/s) and time step (s)
  const LEVELS = 12;                                   // brightness steps
  const HOLD = 0.3;                                    // strength of the state under the cursor
  const QUIET = 0.5;                                   // how much of that remains behind text, so reading stays easy

  const layer = document.createElement('div');
  layer.className = 'electron-layer';
  layer.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  layer.append(canvas);
  main.append(layer);
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, cols = 0, rows = 0, base = 0, n = 0, perRow = 0;
  let xs, ys, near, edge, find;
  let accent = [213, 232, 153], cool = [140, 200, 232];
  let frame = 0, last = 0, spare = 0, held = null, pointer = null;

  const field = (fade) => ({ fade, alive: false, re: null, im: null, slow: null });
  const clicked = field(0.22), trail = field(1.5);     // each fades at its own rate (1/s)

  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
  function readColours() {
    const s = getComputedStyle(root);
    const parse = (name, old) => {
      const hex = s.getPropertyValue(name).trim();
      return /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : old;
    };
    accent = parse('--accent', accent); cool = parse('--cool', cool);
  }

  // The lattice is only as large as the window. `base` is the page row its first row stands for; it moves in steps of two.
  function build() {
    W = layer.clientWidth; H = root.clientHeight;
    cols = 2 * Math.ceil((W / BOND + 2 * SIDE) / 2);
    rows = 2 * Math.ceil((H / ROW + 2 * ABOVE + 3) / 2);
    perRow = cols * 1.5; n = rows * perRow;
    xs = new Float32Array(n); ys = new Float32Array(n); edge = new Float32Array(n); find = new Map();
    let i = 0;
    const add = (x, y) => { xs[i] = x; ys[i] = y; find.set(Math.round(x) + ',' + Math.round(y), i++); };
    for (let l = 0; l < rows; l++) {
      for (let k = (l + 1) % 2; k < cols; k += 2) add((k - SIDE) * BOND, l * ROW);
      for (let k = 0; k < cols; k++) add((k - SIDE + 0.5) * BOND, (l + 0.5) * ROW);
    }
    near = new Int32Array(n * 4).fill(n);              // site n is empty: it stands for everything outside
    const margin = SIDE * BOND, bottom = (rows - ABOVE) * ROW;
    for (i = 0; i < n; i++) {
      for (let a = 0, c = 0; a < 6 && c < 4; a++) {
        const j = find.get(Math.round(xs[i] + BOND * Math.cos(a * Math.PI / 3)) + ',' + Math.round(ys[i] + BOND * Math.sin(a * Math.PI / 3)));
        if (j !== undefined) near[i * 4 + c++] = j;
      }
      const out = Math.max(0, -xs[i], xs[i] - W, ABOVE * ROW - ys[i], ys[i] - bottom) / margin;
      edge[i] = 14 * out * out;
    }
    for (const f of [clicked, trail]) {
      f.re = new Float32Array(n + 1); f.im = new Float32Array(n + 1); f.slow = new Float32Array(n + 1); f.alive = false;
      f.keep = Float32Array.from(edge, (e) => Math.exp(-(f.fade + e) * STEP));
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = W + 'px'; canvas.style.height = (rows - 2 * ABOVE) * ROW + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round((rows - 2 * ABOVE) * ROW * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    base = NaN;
    follow();
  }

  // Keep the lattice over the part of the page in view, carrying the wave along when the page scrolls.
  function follow() {
    const want = 2 * Math.floor(-layer.getBoundingClientRect().top / ROW / 2) - ABOVE;
    if (want === base) return;
    const by = (want - base) * perRow;
    for (const f of [clicked, trail]) {
      if (!f.alive) continue;
      for (const a of [f.re, f.im, f.slow]) {
        if (!(Math.abs(by) < n)) a.fill(0);
        else if (by > 0) { a.copyWithin(0, by, n); a.fill(0, n - by, n); }
        else { a.copyWithin(-by, 0, n + by); a.fill(0, 0, -by); }
      }
    }
    base = want;
    canvas.style.transform = `translateY(${(base + ABOVE) * ROW}px)`;
  }

  // Hexagon centres sit at (16k, ROW·l) with k + l even, counted from the top left of the page content.
  function hexagonAt(x, y) {
    let best = null, d = Infinity;
    const k0 = Math.round(x / BOND), l0 = Math.round(y / ROW);
    for (let l = l0 - 1; l <= l0 + 1; l++) for (let k = k0 - 2; k <= k0 + 2; k++) {
      if ((k + l) & 1) continue;
      const e = (k * BOND - x) ** 2 + (l * ROW - y) ** 2;
      if (e < d) { d = e; best = { k, l }; }
    }
    return best;
  }
  const corners = (h) => {
    const list = [];
    for (let i = 0; i < 6; i++) list.push([h.k * BOND + BOND * Math.cos(i * Math.PI / 3), (h.l - base) * ROW + BOND * Math.sin(i * Math.PI / 3)]);
    return list;
  };
  // Add a wave on one hexagon: `trapped` alternates in sign around it and stays, `free` has one sign and spreads.
  function release(f, h, trapped, free) {
    corners(h).forEach(([x, y], i) => {
      const s = find.get(Math.round(x) + ',' + Math.round(y));
      if (s === undefined) return;
      const stay = (i % 2 ? -trapped : trapped);
      f.re[s] += stay + free; f.slow[s] += stay;
    });
    f.alive = true;
  }

  function evolve(f) {
    const { re, im, slow, keep } = f, c = HOP * STEP;
    // Energies are measured from the flat band, so the trapped part stands still.
    for (let i = 0, q = 0; i < n; i++, q += 4) re[i] -= c * (im[near[q]] + im[near[q + 1]] + im[near[q + 2]] + im[near[q + 3]] + 2 * im[i]);
    for (let i = 0, q = 0; i < n; i++, q += 4) im[i] += c * (re[near[q]] + re[near[q + 1]] + re[near[q + 2]] + re[near[q + 3]] + 2 * re[i]);
    let top = 0;
    for (let i = 0; i < n; i++) {
      re[i] *= keep[i]; im[i] *= keep[i]; slow[i] = (slow[i] + (re[i] - slow[i]) * 0.03) * keep[i];
      const a = re[i] * re[i] + im[i] * im[i];
      if (a > top) top = a;
    }
    if (top < 1.5e-4) { re.fill(0); im.fill(0); slow.fill(0); f.alive = false; }
  }

  function drawWave() {
    const bonds = [], plus = [], minus = [], size = new Float32Array(n + 1);
    for (let b = 0; b <= LEVELS; b++) { bonds.push([]); plus.push([]); minus.push([]); }
    const both = [clicked, trail].filter((f) => f.alive), light = root.dataset.theme === 'light';
    const strength = (i) => { let r = 0, m = 0; for (const f of both) { r += f.re[i]; m += f.im[i]; } return Math.sqrt(r * r + m * m); };
    for (let i = 0; i < n; i++) size[i] = Math.min(1, 2.1 * Math.pow(strength(i), 0.66));
    for (let i = 0, q = 0; i < n; i++, q += 4) {
      if (size[i] < 0.04) continue;
      const y = ys[i] - ABOVE * ROW;
      for (let c = 0; c < 4; c++) {
        const j = near[q + c];
        if (j === n || (j < i && size[j] >= 0.04)) continue;
        const b = Math.round(Math.sqrt(size[i] * size[j]) * LEVELS);
        if (b > 0) bonds[b].push(xs[i], y, xs[j], ys[j] - ABOVE * ROW);
      }
      const s = Math.round(size[i] * LEVELS);
      if (s < 2) continue;
      let slow = 0;
      for (const f of both) slow += f.slow[i];
      (slow < -0.25 * strength(i) ? minus : plus)[s].push(xs[i], y);
    }
    for (let b = 1; b <= LEVELS; b++) {
      const v = b / LEVELS;
      if (bonds[b].length) {
        ctx.strokeStyle = rgba(accent, v * (light ? 0.75 : 0.62)); ctx.lineWidth = 1 + 0.6 * v;
        ctx.beginPath();
        for (let i = 0; i < bonds[b].length; i += 4) { ctx.moveTo(bonds[b][i], bonds[b][i + 1]); ctx.lineTo(bonds[b][i + 2], bonds[b][i + 3]); }
        ctx.stroke();
      }
      dots(plus[b], accent, v); dots(minus[b], cool, v);
    }
  }
  function dots(set, colour, v) {
    if (!set.length) return;
    const r = 1 + 3.4 * v;
    ctx.fillStyle = rgba(colour, Math.min(1, 0.2 + v)); ctx.beginPath();
    for (let i = 0; i < set.length; i += 2) { ctx.moveTo(set[i] + r, set[i + 1]); ctx.arc(set[i], set[i + 1], r, 0, 6.2832); }
    ctx.fill();
  }
  function drawHeld() {
    const p = corners(held).map(([x, y]) => [x, y - ABOVE * ROW]), v = held.glow;
    ctx.strokeStyle = rgba(accent, 0.6 * v); ctx.lineWidth = 1.5;
    ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
    dots(p.filter((_, i) => i % 2 === 0).flat(), accent, 0.8 * v);
    dots(p.filter((_, i) => i % 2 === 1).flat(), cool, 0.8 * v);
  }

  function letGo() {
    if (!held) return;
    release(trail, held, HOLD * held.glow, 0.2 * held.glow);
    held = null;
  }
  // Move the trapped state to the hexagon under the cursor, leaving a small wave in each hexagon passed on the way.
  function moveTo(x, y, full) {
    const h = hexagonAt(x, y);
    if (held && held.k === h.k && held.l === h.l) { held.full = full; return; }
    if (held) {
      const x0 = held.k * BOND, y0 = held.l * ROW, steps = Math.min(6, Math.floor(Math.hypot(x - x0, y - y0) / 40));
      letGo();
      for (let i = 1; i < steps; i++) release(trail, hexagonAt(x0 + (x - x0) * i / steps, y0 + (y - y0) * i / steps), HOLD * 0.7 * full, 0.14 * full);
    }
    held = { ...h, full, glow: 0.35 * full };
  }

  function paint(now) {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : STEP);
    last = now;
    follow();
    if (pointer) { if (pointer.on) moveTo(pointer.x, pointer.y, pointer.full); else letGo(); pointer = null; }
    for (spare += dt; spare >= STEP; spare -= STEP) for (const f of [clicked, trail]) if (f.alive) evolve(f);
    if (held) held.glow += Math.max(-dt * 6, Math.min(dt * 6, held.full - held.glow));
    ctx.clearRect(0, 0, W, (rows - 2 * ABOVE) * ROW);
    const moving = clicked.alive || trail.alive;
    if (moving) drawWave();
    if (held) drawHeld();
    if (moving || (held && held.glow !== held.full)) wake(); else last = 0;
  }
  const wake = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(paint); };

  // Links, buttons, pictures and the header keep their own behaviour; the wave answers to everything else.
  const busyParts = 'a, button, input, select, summary, img, svg, figure, dialog, label, [data-zoom], .masthead, .site-footer, .hero-gallery';
  const place = (e) => {
    if (calm.matches || !e.target.closest || e.target.closest(busyParts)) return null;
    if (!n) { readColours(); build(); }
    const box = layer.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    const full = e.target.closest('p, li, h1, h2, h3, h4, dd, dt, td, th') ? QUIET : 1;
    return x >= 0 && x <= W && y >= 0 && y <= box.height ? { x, y, full } : null;
  };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const p = place(e);
    if (!p && !held && !pointer) return;
    pointer = p ? { on: true, ...p } : { on: false };
    wake();
  }, { passive: true });
  root.addEventListener('pointerleave', () => { if (held) { pointer = { on: false }; wake(); } });
  document.addEventListener('click', (e) => {
    const p = place(e);
    if (!p || String(getSelection())) return;
    follow();
    release(clicked, hexagonAt(p.x, p.y), 1 / Math.sqrt(12), 1 / Math.sqrt(12));
    wake();
  });
  document.addEventListener('scroll', () => { if (n && (held || frame)) wake(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { last = 0; if (n) wake(); });
  let timer = 0;
  addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (n && (layer.clientWidth !== W || root.clientHeight !== H)) { held = null; build(); wake(); } }, 150);
  });
  new MutationObserver(() => { if (n) { readColours(); wake(); } }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-site-theme'] });
})();
