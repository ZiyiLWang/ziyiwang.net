/* A quantum corral to build: iron atoms on Cu(111), after Crommie, Lutz and Eigler, Science 262, 218 (1993).
   Copper's surface electrons behave as a two-dimensional electron gas (effective mass 0.38, band edge -0.45 eV).
   Each atom scatters them as a "black dot": it absorbs the part of the wave that hits it. The picture is the local
   density of states at the chosen bias, with the scattering between all the atoms solved together.
   Two shortcuts keep it quick for any number of atoms, and both are exact: a regular ring is worked out in one
   wedge and repeated around the circle, and moving or adding one atom only redoes that atom's share of the picture.
   Lengths are in ångström and energies in eV. */
(() => {
  const figure = document.querySelector('.corral');
  if (!figure) return;
  const canvas = figure.querySelector('canvas'), ctx = canvas.getContext('2d');
  const slider = figure.querySelector('.corral-bias input'), readout = figure.querySelector('.corral-bias output');
  const number = figure.querySelector('.corral-atoms input'), count = figure.querySelector('.corral-atoms output');
  const words = figure.dataset;

  const RING = 71.3, RING_ATOMS = 48, MOST = 120;
  const EDGE = -0.45, MASS = 0.38, UNIT = 0.262468;     // UNIT = 2·(electron mass)/ħ², in 1/(eV·Å²)
  const wavenumber = (bias) => Math.sqrt(UNIT * MASS * (bias - EDGE));

  // Bessel functions J0 and Y0 (standard rational fits), tabulated once
  const J0 = (x) => {
    if (x < 8) { const y = x * x; return (57568490574 + y * (-13362590354 + y * (651619640.7 + y * (-11214424.18 + y * (77392.33017 - y * 184.9052456))))) / (57568490411 + y * (1029532985 + y * (9494680.718 + y * (59272.64853 + y * (267.8532712 + y))))); }
    const z = 8 / x, y = z * z, q = x - 0.785398164;
    return Math.sqrt(0.636619772 / x) * (Math.cos(q) * (1 + y * (-0.1098628627e-2 + y * (0.2734510407e-4 + y * (-0.2073370639e-5 + y * 0.2093887211e-6)))) - z * Math.sin(q) * (-0.1562499995e-1 + y * (0.1430488765e-3 + y * (-0.6911147651e-5 + y * (0.7621095161e-6 - y * 0.934935152e-7)))));
  };
  const Y0 = (x) => {
    if (x < 8) { const y = x * x; return (-2957821389 + y * (7062834065 + y * (-512359803.6 + y * (10879881.29 + y * (-86327.92757 + y * 228.4622733))))) / (40076544269 + y * (745249964.8 + y * (7189466.438 + y * (47447.2647 + y * (226.1030244 + y))))) + 0.636619772 * J0(x) * Math.log(x); }
    const z = 8 / x, y = z * z, q = x - 0.785398164;
    return Math.sqrt(0.636619772 / x) * (Math.sin(q) * (1 + y * (-0.1098628627e-2 + y * (0.2734510407e-4 + y * (-0.2073370639e-5 + y * 0.2093887211e-6)))) + z * Math.cos(q) * (-0.1562499995e-1 + y * (0.1430488765e-3 + y * (-0.6911147651e-5 + y * (0.7621095161e-6 - y * 0.934935152e-7)))));
  };
  const FINE = 0.02, TABLE = 12000;
  let jn = null, yn = null;
  const entry = (kr) => Math.min(TABLE - 1, Math.max(20, Math.round(kr / FINE)));

  let atoms = [], history = [], k = wavenumber(0);
  let regular = 0;                                      // number of atoms while they form an untouched ring, otherwise 0
  let map = null, rest = null, pending = null;          // the picture; the picture without the atom being dragged
  let W = 0, H = 0, scale = 1, fine = 5, cell = 5, gw = 0, gh = 0, version = 0, small = null, sctx = null, picture = null;

  function grid(size) {
    cell = size; gw = Math.ceil(W / cell); gh = Math.ceil(H / cell); version++; map = rest = pending = null;
    small = document.createElement('canvas'); small.width = gw; small.height = gh;
    sctx = small.getContext('2d'); picture = sctx.createImageData(gw, gh);
  }
  // The wave each atom sends over the grid. It is kept with the atom until the atom, the bias or the grid changes.
  function wave(a) {
    if (a.version === version) return;
    a.version = version; a.re = new Float32Array(gw * gh); a.im = new Float32Array(gw * gh);
    for (let gy = 0, g = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++, g++) {
      const i = entry(k * Math.hypot(((gx + 0.5) * cell - W / 2) / scale - a.x, ((gy + 0.5) * cell - H / 2) / scale - a.y));
      a.re[g] = jn[i]; a.im[g] = yn[i];
    }
  }
  function invert(m, n) {                               // complex Gauss–Jordan on [A | I], stored as re, im pairs
    const w = 2 * n;
    for (let c = 0; c < n; c++) {
      let p = c, best = -1;
      for (let r = c; r < n; r++) { const v = Math.hypot(m[(r * w + c) * 2], m[(r * w + c) * 2 + 1]); if (v > best) { best = v; p = r; } }
      if (p !== c) for (let j = 0; j < w * 2; j++) { const t = m[c * w * 2 + j]; m[c * w * 2 + j] = m[p * w * 2 + j]; m[p * w * 2 + j] = t; }
      const a = m[(c * w + c) * 2], b = m[(c * w + c) * 2 + 1], d = a * a + b * b;
      for (let j = 0; j < w; j++) { const i = (c * w + j) * 2, x = m[i], y = m[i + 1]; m[i] = (x * a + y * b) / d; m[i + 1] = (y * a - x * b) / d; }
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const fx = m[(r * w + c) * 2], fy = m[(r * w + c) * 2 + 1];
        if (!fx && !fy) continue;
        for (let j = 0; j < w; j++) { const i = (r * w + j) * 2, q = (c * w + j) * 2, x = m[q], y = m[q + 1]; m[i] -= fx * x - fy * y; m[i + 1] -= fx * y + fy * x; }
      }
    }
  }
  // T = (1/t - G0)^-1 between all the atoms, with G0 = -(i/4)·H0(kr) and t = -2i for a black dot.
  function scattering(list, at) {
    const n = list.length, m = new Float64Array(n * 2 * n * 2);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const q = (i * 2 * n + j) * 2;
        if (i === j) m[q + 1] = 1 / 2;
        else { const e = entry(at * Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y)); m[q] = -yn[e] / 4; m[q + 1] = jn[e] / 4; }
      }
      m[(i * 2 * n + n + i) * 2] = 1;
    }
    invert(m, n);
    return (i, j) => (i * 2 * n + n + j) * 2 >= 0 ? [m[(i * 2 * n + n + j) * 2], m[(i * 2 * n + n + j) * 2 + 1]] : null;
  }
  // Density of states relative to bare copper: 1 + ¼ Im Σ H_i T_ij H_j. T is symmetric, so pairs are doubled.
  function anyMap() {
    const map = new Float32Array(gw * gh).fill(1), n = atoms.length;
    if (!n) return map;
    atoms.forEach(wave);
    const T = scattering(atoms, k);
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
      const f = (i === j ? 1 : 2) / 4, t = T(i, j), tr = t[0] * f, ti = t[1] * f;
      const ar = atoms[i].re, ai = atoms[i].im, br = atoms[j].re, bi = atoms[j].im;
      for (let g = 0; g < map.length; g++) map[g] += (ar[g] * br[g] - ai[g] * bi[g]) * ti + (ar[g] * bi[g] + ai[g] * br[g]) * tr;
    }
    return map;
  }
  // The part of the picture that atom a adds to the others: ¼ Im (Σ H_i T_ia)² / T_aa.
  function share(a) {
    atoms.forEach(wave);
    const T = scattering(atoms, k), n = gw * gh, at = atoms.indexOf(a), re = new Float32Array(n), im = new Float32Array(n);
    atoms.forEach((b, i) => {
      const [tr, ti] = T(i, at), br = b.re, bi = b.im;
      for (let g = 0; g < n; g++) { re[g] += br[g] * tr - bi[g] * ti; im[g] += br[g] * ti + bi[g] * tr; }
    });
    const [x, y] = T(at, at), d = 4 * (x * x + y * y);
    for (let g = 0; g < n; g++) re[g] = (2 * re[g] * im[g] * x - (re[g] * re[g] - im[g] * im[g]) * y) / d;
    return re;
  }
  const combine = (a, b, sign) => a.map((v, g) => v + sign * b[g]);
  // A ring of n evenly spaced atoms looks the same in every wedge of half a spacing, up to a mirror image.
  function ringMap(n) {
    const turn = 2 * Math.PI / n, half = turn / 2, tr = new Float64Array(n), ti = new Float64Array(n);
    for (let m = 0; m < n; m++) {                       // T depends only on how many places apart two atoms are
      let a = 0, b = 1 / 2;
      for (let d = 1; d < n; d++) { const e = entry(k * 2 * RING * Math.sin(d * half)), c = Math.cos(turn * m * d); a -= yn[e] / 4 * c; b += jn[e] / 4 * c; }
      const s = n * (a * a + b * b);
      for (let d = 0; d < n; d++) { const c = Math.cos(turn * m * d); tr[d] += a / s * c; ti[d] -= b / s * c; }
    }
    const hr = new Float64Array(2 * n), hi = new Float64Array(2 * n);
    const value = (r, angle) => {
      for (let i = 0; i < n; i++) { const e = entry(k * Math.sqrt(Math.max(0, r * r + RING * RING - 2 * r * RING * Math.cos(angle - i * turn)))); hr[i] = hr[i + n] = jn[e]; hi[i] = hi[i + n] = yn[e]; }
      let sum = 0;
      for (let d = 0; 2 * d <= n; d++) {
        let a = 0, b = 0;
        for (let i = 0; i < n; i++) { a += hr[i] * hr[i + d] - hi[i] * hi[i + d]; b += hr[i] * hi[i + d] + hi[i] * hr[i + d]; }
        sum += (a * ti[d] + b * tr[d]) * (d === 0 || 2 * d === n ? 1 : 2);
      }
      return 1 + sum / 4;
    };
    const step = cell / scale, far = Math.hypot(W, H) / 2 / scale + step, dr = 0.5 * step;
    const nr = Math.ceil(far / dr) + 2, na = Math.max(3, Math.ceil(half * far / step) + 1), da = half / (na - 1), wedge = new Float32Array(nr * na);
    for (let i = 0, q = 0; i < nr; i++) for (let j = 0; j < na; j++, q++) wedge[q] = value(i * dr, j * da);
    const out = new Float32Array(gw * gh);
    for (let gy = 0, g = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++, g++) {
      const x = ((gx + 0.5) * cell - W / 2) / scale, y = ((gy + 0.5) * cell - H / 2) / scale, r = Math.hypot(x, y);
      let a = Math.abs(Math.atan2(y, x)) % turn;
      if (a > half) a = turn - a;
      if (Math.hypot(r - RING, a * RING) < 3 * step) { out[g] = value(r, a); continue; }   // steep next to an atom
      const u = r / dr, v = a / da, i = Math.floor(u), j = Math.min(na - 2, Math.floor(v)), f = u - i, h = v - j, q = i * na + j;
      out[g] = (wedge[q] * (1 - h) + wedge[q + 1] * h) * (1 - f) + (wedge[q + na] * (1 - h) + wedge[q + na + 1] * h) * f;
    }
    return out;
  }
  const current = () => map || (map = regular ? ringMap(regular) : anyMap());
  figure.densityAt = (x, y, bias, list = atoms) => {     // for checking the physics from the console
    const at = wavenumber(bias), T = scattering(list, at), h = list.map((a) => entry(at * Math.hypot(a.x - x, a.y - y)));
    let sum = 0;
    for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) {
      const t = T(i, j), re = jn[h[i]] * jn[h[j]] - yn[h[i]] * yn[h[j]], im = jn[h[i]] * yn[h[j]] + yn[h[i]] * jn[h[j]];
      sum += re * t[1] + im * t[0];
    }
    return 1 + sum / 4;
  };

  // One ramp from dark to light whose brightness rises evenly, like the STM images on this site
  const RAMP = [[13, 18, 22], [27, 45, 58], [52, 85, 102], [98, 135, 146], [156, 186, 186], [226, 238, 226]];
  const LOW = 0.35, HIGH = 1.75;
  const shade = (v) => {
    const u = Math.min(0.9999, Math.max(0, (v - LOW) / (HIGH - LOW))) * (RAMP.length - 1), i = Math.floor(u), f = u - i;
    return RAMP[i].map((c, q) => c + (RAMP[i + 1][q] - c) * f);
  };

  function draw() {
    if (pending) { map = combine(rest, share(pending), 1); pending = null; }
    const map0 = current(), p = picture.data;
    for (let g = 0, i = 0; g < map0.length; g++, i += 4) { const c = shade(map0[g]); p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = 255; }
    sctx.putImageData(picture, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, gw * cell, gh * cell);
    const r = Math.max(5, 3.4 * scale);
    for (const a of atoms) {
      const x = W / 2 + a.x * scale, y = H / 2 + a.y * scale, glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, '#fffdf0'); glow.addColorStop(0.45, 'rgba(255,248,214,.95)'); glow.addColorStop(1, 'rgba(255,248,214,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
    labels();
  }
  function labels() {
    const font = getComputedStyle(figure).fontFamily, text = (t, x, y, align) => {
      ctx.textAlign = align; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(13,18,22,.85)'; ctx.lineJoin = 'round';
      ctx.strokeText(t, x, y); ctx.fillStyle = '#fff'; ctx.fillText(t, x, y);
    };
    ctx.font = `600 13px ${font}`; ctx.textBaseline = 'alphabetic';
    const bar = 50 * scale, y = H - 16;
    ctx.fillStyle = 'rgba(13,18,22,.85)'; ctx.fillRect(14.5, y - 1.5, bar + 3, 7); ctx.fillStyle = '#fff'; ctx.fillRect(16, y, bar, 4);
    text('5 nm', 16 + bar / 2, y - 7, 'center');
    const w = 122, x = W - 16 - w, ramp = ctx.createLinearGradient(x, 0, x + w, 0);
    for (let i = 0; i < RAMP.length; i++) ramp.addColorStop(i / (RAMP.length - 1), `rgb(${RAMP[i].join()})`);
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x - 1, y - 5, w + 2, 11); ctx.fillStyle = ramp; ctx.fillRect(x, y - 4, w, 9);
    text(words.low, x, y - 11, 'left'); text(words.high, x + w, y - 11, 'right');
    // dI/dV with upright d and italic I and V
    const parts = [['d', ''], ['I', 'italic '], ['/d', ''], ['V', 'italic ']], widths = parts.map(([t, style]) => { ctx.font = `${style}600 13px ${font}`; return ctx.measureText(t).width; });
    for (const pass of ['stroke', 'fill']) {              // outlines first, so no letter covers its neighbour
      let at = x + (w - widths.reduce((a, b) => a + b, 0)) / 2;
      ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(13,18,22,.85)'; ctx.fillStyle = '#fff';
      parts.forEach(([t, style], i) => { ctx.font = `${style}600 13px ${font}`; ctx[pass + 'Text'](t, at, y - 11); at += widths[i]; });
    }
  }

  let queued = 0;
  const redraw = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
  function size() {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!box.width || (Math.abs(box.width - W) < 1 && Math.abs(box.height - H) < 1)) return;
    if (!jn) { jn = new Float32Array(TABLE); yn = new Float32Array(TABLE); for (let i = 1; i < TABLE; i++) { jn[i] = J0(i * FINE); yn[i] = Y0(i * FINE); } }
    W = box.width; H = box.height; scale = 0.74 * Math.min(W, H) / (2 * RING); fine = W > 520 ? 5 : 4;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    grid(fine); redraw();
  }

  const ring = (n) => Array.from({ length: n }, (_, i) => ({ x: RING * Math.cos(2 * Math.PI * i / n), y: RING * Math.sin(2 * Math.PI * i / n) }));
  const remember = () => { history.push({ list: atoms.map(({ x, y }) => ({ x, y })), regular }); if (history.length > 60) history.shift(); undo.disabled = false; };
  const tell = () => { number.value = atoms.length; count.textContent = atoms.length; number.setAttribute('aria-valuetext', words.atoms.replace('#', atoms.length)); };
  const put = (list, isRing) => { atoms = list; regular = isRing; map = rest = pending = null; tell(); if (gw) redraw(); };
  const place = (e) => { const b = canvas.getBoundingClientRect(); return { x: (e.clientX - b.left - W / 2) / scale, y: (e.clientY - b.top - H / 2) / scale }; };
  const under = (p, reach) => { let best = null, d = reach; for (const a of atoms) { const e = Math.hypot(a.x - p.x, a.y - p.y); if (e < d) { d = e; best = a; } } return best; };
  const reachOf = (e) => (e.pointerType === 'touch' ? 20 : 11) / scale;

  const undo = figure.querySelector('[data-do="undo"]');
  figure.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-do]');
    if (!b) return;
    if (b.dataset.do === 'undo') { if (history.length) { const h = history.pop(); put(h.list, h.regular); } undo.disabled = !history.length; return; }
    const n = b.dataset.do === 'ring' ? RING_ATOMS : 0;
    remember(); put(ring(n), n);
  });
  let resting = 0, counting = false;
  slider.addEventListener('input', () => {
    const mv = Number(slider.value);
    k = wavenumber(mv / 1000);
    readout.textContent = `${mv > 0 ? '+' : mv < 0 ? '−' : ''}${Math.abs(mv)} mV`;
    slider.setAttribute('aria-valuetext', readout.textContent);
    if (!gw) return;
    // Rings follow the slider at full detail; a free arrangement is drawn coarser until the slider rests.
    const rough = !regular && atoms.length > 24;
    grid(rough ? 2 * fine : fine); redraw();
    clearTimeout(resting);
    if (rough) resting = setTimeout(() => { grid(fine); redraw(); }, 180);
  });
  number.addEventListener('input', () => {
    if (!counting) { counting = true; remember(); }     // one Undo step for the whole drag
    const n = Number(number.value);
    put(ring(n), n);
  });
  number.addEventListener('change', () => { counting = false; });

  let held = null, dragged = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    dragged = false; held = under(place(e), reachOf(e));
    if (held) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the drag still works inside the picture */ } canvas.classList.add('holding'); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = place(e);
    if (!held) { canvas.classList.toggle('over-atom', !!under(p, reachOf(e))); return; }
    if (!dragged) { if (Math.hypot(p.x - held.x, p.y - held.y) * scale < 3) return; remember(); dragged = true; }
    if (!rest) { current(); rest = combine(map, share(held), -1); regular = 0; }
    const limit = (v, half) => Math.max(-half, Math.min(half, v));
    held.x = limit(p.x, W / 2 / scale - 3); held.y = limit(p.y, H / 2 / scale - 3);
    held.version = -1; pending = held; redraw();
  });
  const release = () => { if (pending) draw(); held = rest = null; canvas.classList.remove('holding'); };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('touchstart', (e) => { if (held) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('click', (e) => {
    if (dragged) { dragged = false; return; }
    const p = place(e);
    if (under(p, 11 / scale) || atoms.length >= MOST) return;
    remember(); current();
    const a = { x: p.x, y: p.y };
    atoms.push(a); regular = 0; map = combine(map, share(a), 1); tell(); redraw();
  });

  undo.disabled = true;
  figure.querySelector('.corral-controls').hidden = false;
  put(ring(RING_ATOMS), RING_ATOMS);
  // Nothing is calculated until the picture is close to the screen.
  const start = () => { size(); new ResizeObserver(size).observe(canvas); };
  if ('IntersectionObserver' in window) {
    const watch = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) { watch.disconnect(); start(); } }, { rootMargin: '400px' });
    watch.observe(canvas);
  } else start();
})();
