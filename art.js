// Homepage art. The page is white, with a few sleeping dots around the link. Move near one and it
// wakes into a scene drawn from the real math behind one of the posts. Move on and it fades out
// slowly. Rest on the link and the page goes quiet. With no pointer, it wakes one scene at a time.
// Drop-in replacement: it finds <svg id="art"> and puts a full-page canvas in its place.
(function () {
  const svg = document.getElementById("art");
  if (!svg) return;

  // ---------- settings you may want to change ----------
  const SCENE = 15000;   // length of one scene (ms)
  const WAKE = 900;      // time to appear (ms)
  const SLEEP = 2600;    // time to fade after you leave (ms)
  const IDLE = 1500;     // wait before the page starts by itself (ms)
  const W = 220, H = 80; // units each scene is drawn in; (0, 0) is its centre and y points down

  // ---------- canvas ----------
  const home = svg.parentNode, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  canvas.id = "art";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;";
  svg.remove();
  home.prepend(canvas);
  const link = home.querySelector("a");
  if (link) link.style.position = "relative";                // keeps the link above the canvas
  const ink = getComputedStyle(home).color;
  let veil = 1;                                              // how visible the scene being drawn is

  // ---------- helpers ----------
  const TAU = 2 * Math.PI;
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
  const span = (t, a, b) => smooth((t - a) / (b - a));      // 0 before a, 1 after b, smooth between
  const mix = (a, b, k) => a + (b - a) * k;
  const range = (n, f) => Array.from({length: n}, (_, i) => f(i));
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());

  function stroke(width, alpha) { ctx.lineWidth = width; ctx.globalAlpha = alpha * veil; ctx.stroke(); }
  function dot(x, y, r, alpha) { ctx.globalAlpha = alpha * veil; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function curve(n, fx, fy) { ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(fx(i), fy(i)); }

  // Eigenvalues of a symmetric matrix, smallest first: Householder reduction, then implicit QL.
  function eigenvalues(M) {
    const n = M.length, a = M.map(r => Float64Array.from(r)), d = new Float64Array(n), e = new Float64Array(n);
    for (let k = 0; k < n - 2; k++) {
      let r = 0;
      for (let i = k + 1; i < n; i++) r += a[i][k] ** 2;
      r = Math.sqrt(r);
      if (a[k + 1][k] > 0) r = -r;
      e[k] = r;
      const h = r * r - a[k + 1][k] * r;
      if (h < 1e-300) continue;
      const v = new Float64Array(n), p = new Float64Array(n);
      for (let i = k + 1; i < n; i++) v[i] = a[i][k];
      v[k + 1] -= r;
      let g = 0;
      for (let i = k + 1; i < n; i++) { for (let j = k + 1; j < n; j++) p[i] += a[i][j] * v[j]; p[i] /= h; g += p[i] * v[i]; }
      for (let i = k + 1; i < n; i++) p[i] -= g / (2 * h) * v[i];
      for (let i = k + 1; i < n; i++) for (let j = k + 1; j < n; j++) a[i][j] -= v[i] * p[j] + p[i] * v[j];
    }
    if (n > 1) e[n - 2] = a[n - 1][n - 2];
    for (let i = 0; i < n; i++) d[i] = a[i][i];
    for (let l = 0; l < n; l++) for (let turn = 0; turn < 60; turn++) {
      let m = l;
      while (m < n - 1 && Math.abs(e[m]) > 1e-14 * (Math.abs(d[m]) + Math.abs(d[m + 1]))) m++;
      if (m === l) break;
      let g = (d[l + 1] - d[l]) / (2 * e[l]), r = Math.hypot(g, 1), s = 1, c = 1, p = 0, i = m - 1;
      g = d[m] - d[l] + e[l] / (g + (g < 0 ? -r : r));
      for (; i >= l; i--) {
        const f = s * e[i], b = c * e[i];
        r = Math.hypot(f, g); e[i + 1] = r;
        if (r === 0) { d[i + 1] -= p; e[m] = 0; break; }
        s = f / r; c = g / r; g = d[i + 1] - p;
        r = (d[i] - g) * s + 2 * c * b; p = s * r; d[i + 1] = g + p; g = c * r - b;
      }
      if (r === 0 && i >= l) continue;
      d[l] -= p; e[l] = g; e[m] = 0;
    }
    return Array.from(d).sort((x, y) => x - y);
  }

  // ---------- scenes: each builds its data once, then returns draw(t) for t from 0 to 1 ----------
  const scenes = {

    // Collatz: every number's path run backwards from 1. Turn one way for "halve", the other for
    // "triple and add one". Paths that merge share a branch, so the whole thing is one tree.
    collatz() {
      const node = new Map([[1, {depth: 0, x: 0, y: 0, a: 0, count: 0}]]), order = [];
      for (let s = 2; s <= 2500; s++) {
        const path = [];
        let n = s;
        while (!node.has(n)) { path.push(n); n = n % 2 ? 3 * n + 1 : n / 2; }
        for (let p = node.get(n); path.length;) {
          const m = path.pop(), a = p.a + (m % 2 ? -0.26 : 0.135), step = 1 / Math.sqrt(1 + p.depth * 0.02);
          p = {parent: p, depth: p.depth + 1, a, count: 0, x: p.x + step * Math.cos(a), y: p.y + step * Math.sin(a)};
          node.set(m, p); order.push(p);
        }
        for (let p = node.get(s); p; p = p.parent) p.count++;
      }
      const all = [...node.values()];
      let turn = 0, flattest = Infinity;       // rotate the tree so that it lies along the width
      for (let a = -1.6; a < 1.6; a += 0.05) {
        const v = all.map(p => p.x * Math.sin(a) + p.y * Math.cos(a)), tall = Math.max(...v) - Math.min(...v);
        if (tall < flattest) { flattest = tall; turn = a; }
      }
      const c = Math.cos(turn), sn = Math.sin(turn);
      all.forEach(p => { [p.x, p.y] = [p.x * c - p.y * sn, p.x * sn + p.y * c]; });
      const xs = all.map(p => p.x), ys = all.map(p => p.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const s = Math.min(200 / (x1 - x0), 74 / (y1 - y0));
      all.forEach(p => { p.x = (p.x - (x0 + x1) / 2) * s; p.y = (p.y - (y0 + y1) / 2) * s; });
      const deepest = Math.max(...all.map(p => p.depth));
      // group branches by thickness so each frame needs only a few strokes
      const groups = range(6, () => []);
      order.forEach(p => groups[Math.min(5, Math.floor(Math.log2(p.count) / 1.8))].push(p));
      return t => {
        const front = span(t, -0.05, 0.85) * (deepest + 1);
        groups.forEach((list, k) => {
          ctx.beginPath();
          for (const p of list) {
            const f = clamp(front - p.depth + 1);
            if (!f) continue;
            ctx.moveTo(p.parent.x, p.parent.y);
            ctx.lineTo(mix(p.parent.x, p.x, f), mix(p.parent.y, p.y, f));
          }
          stroke(0.16 + 0.13 * k, 0.4 + 0.08 * k);
        });
      };
    },

    // Benford: wrap the log scale into a circle, so 1 to 10 is one full turn. Multiplying a number is
    // then a fixed rotation. The dots are m, m^2, m^3, ... as m glides up to 2, so they never stop
    // moving, yet they stay spread around the circle, where digit 1 owns 30% of the rim.
    benford() {
      const R = 31, N = 150, at = v => TAU * v - Math.PI / 2;
      return t => {
        const grow = span(t, 0, 0.16), step = Math.log10(mix(1.93, 2, t)), shown = N * span(t, -0.1, 0.4);
        for (let d = 1; d <= 9; d++) {
          const a = at(Math.log10(d)), b = at(Math.log10(d + 1)), gap = 0.018;
          ctx.beginPath(); ctx.arc(0, 0, R + 4, a + gap, a + gap + (b - a - 2 * gap) * grow);
          stroke(1.5 - 0.13 * d, 0.85 - 0.06 * d);
        }
        const pts = range(N, n => { const a = at((n * step) % 1); return [R * Math.cos(a), R * Math.sin(a)]; });
        for (let i = 0; i < N; i++) {
          const k = clamp((shown - i) / 12);
          if (!k) break;
          if (i) { ctx.beginPath(); ctx.moveTo(...pts[i - 1]); ctx.lineTo(...pts[i]); stroke(0.17, 0.36 * k); }
          dot(pts[i][0], pts[i][1], 0.55, 0.8 * k);
        }
      };
    },

    // Human randomness: people avoid repeats, so their "random" is too evenly spread. The dots begin
    // that way, then drift to truly random places, where clumps and gaps are normal.
    randomness() {
      const N = 260, rnd = () => [(Math.random() - 0.5) * 204, (Math.random() - 0.5) * 70];
      const even = [];
      while (even.length < N) {               // keep the candidate farthest from every earlier dot
        let best, far = -1;
        for (let c = 0; c < 24; c++) {
          const p = rnd();
          let near = Infinity;
          for (const q of even) near = Math.min(near, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2);
          if (near > far) { far = near; best = p; }
        }
        even.push(best);
      }
      const spots = range(N, rnd);             // each dot drifts to a truly random spot not far away
      const real = even.map(p => {
        let j = 0, near = Infinity;
        spots.forEach((q, i) => { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < near) { near = d; j = i; } });
        return spots.splice(j, 1)[0];
      });
      const late = range(N, () => Math.random()), ph = range(N, () => Math.random() * TAU);
      return t => {
        const pos = even.map((p, i) => {
          const k = span(t, 0.2 + 0.14 * late[i], 0.62 + 0.14 * late[i]), bend = 5 * Math.sin(Math.PI * k);
          return [mix(p[0], real[i][0], k) + bend * Math.cos(ph[i]) + 0.35 * Math.sin(5 * t + ph[i]),
                  mix(p[1], real[i][1], k) + bend * Math.sin(ph[i]) * 0.5 + 0.35 * Math.cos(4 * t + ph[i])];
        });
        const reach = 7.5;                     // join near neighbours, so clumps show up as knots
        for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) {
          const dx = pos[i][0] - pos[j][0], dy = pos[i][1] - pos[j][1], d = Math.sqrt(dx * dx + dy * dy);
          if (d < reach) { ctx.beginPath(); ctx.moveTo(...pos[i]); ctx.lineTo(...pos[j]); stroke(0.2, 0.55 * (1 - d / reach)); }
        }
        pos.forEach((p, i) => dot(p[0], p[1], 0.62, 0.75 * span(t, 0.1 * late[i] - 0.05, 0.1 * late[i] + 0.06)));
      };
    },

    // Ergodicity and Kelly: +50% or -40% per flip, on a log scale. The dashed line is the average,
    // which climbs while nearly everyone sinks. Then the same flips again, betting a quarter each time.
    ergodicity() {
      const N = 100, K = 70, flips = range(K, () => range(N, () => Math.random() < 0.5));
      const heads = flips.map(f => { let h = 0; return [0, ...f.map(x => (h += x))]; });
      const X = i => -100 + 200 * i / N, unit = 3.1;
      return t => {
        const bet = mix(1, 0.25, span(t, 0.5, 0.82)), up = Math.log(1 + 0.5 * bet), down = Math.log(1 - 0.4 * bet);
        const head = N * span(t, -0.12, 0.46), last = Math.floor(head), f = head - last;
        const Y = (h, i) => -unit * (h * up + (i - h) * down) - 9;
        heads.forEach((h, k) => {
          ctx.beginPath();
          for (let i = 0; i <= last; i++) ctx.lineTo(X(i), Y(h[i], i));
          if (last < N) ctx.lineTo(X(head), mix(Y(h[last], last), Y(h[last + 1], last + 1), f));
          stroke(0.2, 0.2 + 0.05 * (k % 4));
        });
        ctx.setLineDash([1.6, 1.6]);
        ctx.beginPath(); ctx.moveTo(X(0), -9); ctx.lineTo(X(head), -unit * head * Math.log(1 + 0.05 * bet) - 9); stroke(0.55, 0.9);
        ctx.setLineDash([]);
      };
    },

    // Double descent: 26 noisy copies of one dataset, each fitted with more and more features.
    // Calm, then wild when features = data points, then calm again. Smallest-weights fit throughout.
    doubleDescent() {
      const n = 14, G = 150, runs = 26, maxP = 44, truth = x => Math.sin(Math.PI * x);
      const xs = range(n, i => 0.45 * (-1 + 2 * i / (n - 1)) - 0.52 * Math.cos(Math.PI * (i + 0.5) / n) + (Math.random() - 0.5) * 0.05);
      const ys = range(runs, () => xs.map(x => truth(x) + 0.22 * gauss()));
      const legendre = x => { const v = [1, x]; for (let k = 1; k < maxP; k++) v.push(((2 * k + 1) * x * v[k] - k * v[k - 1]) / (k + 1)); return v; };
      const grid = range(G, i => -0.95 + 1.9 * i / (G - 1)), A = xs.map(legendre), B = grid.map(legendre);
      const solve = (M, Y) => {                // Gaussian elimination, several right-hand sides at once
        const m = M.length, a = M.map((r, i) => [...r, ...Y[i]]), w = a[0].length;
        for (let c = 0; c < m; c++) {
          let p = c;
          for (let r = c + 1; r < m; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
          [a[c], a[p]] = [a[p], a[c]];
          for (let r = 0; r < m; r++) if (r !== c) { const q = a[r][c] / a[c][c]; for (let k = c; k < w; k++) a[r][k] -= q * a[c][k]; }
        }
        return a.map((r, i) => r.slice(m).map(v => v / r[i]));
      };
      const sum = (k, f) => { let s = 0; for (let i = 0; i < k; i++) s += f(i); return s; };
      const squash = v => 1.75 * Math.tanh(v / 1.75);          // keeps the wild moment inside the frame
      const stops = [2, 3, 4, 5, 6, 8, 10, 12, 13, 14, 15, 16, 18, 21, 25, 31, 37, 44];
      const fits = stops.map(p => {
        const wide = p > n, m = wide ? n : p;
        const M = range(m, i => range(m, j => (wide ? sum(p, k => A[i][k] * A[j][k]) : sum(n, r => A[r][i] * A[r][j])) + (i === j ? 1e-9 : 0)));
        const Y = range(m, i => range(runs, r => wide ? ys[r][i] : sum(n, q => A[q][i] * ys[r][q])));
        const S = solve(M, Y);
        const weights = wide ? range(p, k => range(runs, r => sum(n, i => A[i][k] * S[i][r]))) : S;
        return range(runs, r => grid.map((_, g) => squash(sum(p, k => B[g][k] * weights[k][r]))));
      });
      const X = i => -100 + 200 * i / (G - 1), Y = v => -20 * v;
      return t => {
        const pos = clamp((t - 0.08) / 0.8) * (stops.length - 1), a = Math.min(stops.length - 2, Math.floor(pos)), f = smooth(pos - a);
        for (let r = 0; r < runs; r++) {
          const u = fits[a][r], v = fits[a + 1][r];
          curve(G, X, i => Y(mix(u[i], v[i], f))); stroke(0.2, 0.34);
        }
        curve(G, X, i => Y(truth(grid[i]))); stroke(0.65, 0.85);
      };
    },

    // Concentration of measure: random points in a ball, shown by distance from the centre, as the
    // dimension climbs from 2 to 40. The inner circle marks where the outer 10% (the peel) begins.
    concentration() {
      const R = 36, pts = range(1500, () => [Math.random(), Math.random() * TAU, 0.6 + 0.8 * Math.random()]);
      return t => {
        const d = 2 * Math.pow(20, span(t, 0.12, 0.88)), turn = 0.5 * t, show = span(t, -0.05, 0.1);
        for (const [u, a, s] of pts) {
          const r = R * Math.pow(u, 1 / d);
          dot(r * Math.cos(a + turn * s), r * Math.sin(a + turn * s), 0.3, 0.6 * show);
        }
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); stroke(0.25, 0.5);
        ctx.setLineDash([0.9, 1.5]); ctx.beginPath(); ctx.arc(0, 0, 0.9 * R, 0, TAU); stroke(0.25, 0.6); ctx.setLineDash([]);
      };
    },

    // Stein's paradox: rings are true values, dots are noisy measurements, hairs are the errors. The
    // noise keeps turning, and the dots are pulled toward zero by the James-Stein factor: the hairs
    // shrink overall.
    stein() {
      const N = 120, sd = 10, truths = range(N, () => [gauss() * 17, gauss() * 8]);
      const noise = range(N, () => [gauss() * sd, gauss() * sd]);
      const spin = range(N, () => (Math.random() < 0.5 ? -1 : 1) * (1.5 + 1.5 * Math.random()));
      return t => {
        const out = span(t, 0.02, 0.32), pull = span(t, 0.36, 0.86), show = span(t, -0.05, 0.08);
        const seen = truths.map((p, i) => {
          const c = Math.cos(spin[i] * t), s = Math.sin(spin[i] * t), [a, b] = noise[i];
          return [p[0] + a * c - b * s, p[1] + a * s + b * c];
        });
        const size = seen.reduce((s, p) => s + p[0] ** 2 + p[1] ** 2, 0);
        const k = mix(1, 1 - (2 * N - 2) * sd ** 2 / size, pull);     // 2N numbers estimated together
        const now = truths.map((p, i) => [mix(p[0], seen[i][0], out) * k, mix(p[1], seen[i][1], out) * k]);
        ctx.beginPath();
        truths.forEach((p, i) => { ctx.moveTo(...p); ctx.lineTo(...now[i]); });
        stroke(0.2, 0.5);
        truths.forEach(p => { ctx.beginPath(); ctx.arc(p[0], p[1], 0.75, 0, TAU); stroke(0.18, 0.45 * show); });
        now.forEach(p => dot(p[0], p[1], 0.6, 0.85 * show));
      };
    },

    // Real or luck: each string is one eigenvalue of a correlation-like matrix whose noise keeps
    // changing from left to right. The strings push each other apart and never cross. Three hidden
    // patterns slowly grow, and each breaks free of the noise once it is strong enough.
    correlations() {
      const N = 42, T = 105, S = 150, power = [8.5, 4.4, 2.1];
      const field = () => range(N, () => Float64Array.from({length: T}, gauss)), A = field(), B = field();
      const load = power.map(() => { const v = range(N, gauss), r = Math.hypot(...v); return v.map(x => x / r); });
      const beat = power.map(() => range(T, gauss));
      const strings = range(N, () => []);
      for (let s = 0; s < S; s++) {
        const x = s / (S - 1), c = Math.cos(7 * x), n = Math.sin(7 * x), up = power.map(p => Math.sqrt(p) * span(x, 0.05, 1.05));
        const X = range(N, i => Float64Array.from({length: T}, (_, t) => c * A[i][t] + n * B[i][t] + up[0] * load[0][i] * beat[0][t] + up[1] * load[1][i] * beat[1][t] + up[2] * load[2][i] * beat[2][t]));
        const M = range(N, i => new Float64Array(N));
        for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) { let v = 0; for (let t = 0; t < T; t++) v += X[i][t] * X[j][t]; M[i][j] = M[j][i] = v / T; }
        eigenvalues(M).forEach((v, k) => strings[k].push(36 - 24 * (Math.sqrt(Math.max(0, v)) - 0.3)));
      }
      const edge = 36 - 24 * (0.7 + Math.sqrt(N / T)) - 0.6;    // top of the noise (Marchenko-Pastur)
      const free = strings.map(y => { let i = S; while (i > 0 && y[i - 1] < edge) i--; return i; });   // where it escapes for good
      const at = i => -104 + 208 * i / (S - 1);
      return t => {
        const head = (S - 1) * Math.pow(clamp(t / 0.92), 1.15), last = Math.floor(head), f = head - last;
        strings.forEach((y, k) => {
          const x = at(head), end = last < S - 1 ? mix(y[last], y[last + 1], f) : y[last], real = free[k] < S && last >= free[k];
          ctx.beginPath();
          for (let i = 0; i <= last; i++) ctx.lineTo(at(i), y[i]);
          ctx.lineTo(x, end); stroke(0.2, 0.45);
          if (real) {
            ctx.beginPath();
            for (let i = free[k]; i <= last; i++) ctx.lineTo(at(i), y[i]);
            ctx.lineTo(x, end); stroke(0.55, 0.85);
          }
          dot(x, end, real ? 0.8 : 0.35, real ? 0.9 : 0.6);
        });
      };
    }
  };

  // ---------- places ----------
  // Eight spots around the link on a wide screen, six on a tall one, nudged a little on every visit.
  const nudge = range(8, () => [Math.random() - 0.5, Math.random() - 0.5]);
  const spots = range(8, i => ({x: 0, y: 0, w: 0, name: null, clock: 0, level: 0, phase: i * 0.8}));
  let width = 0, height = 0, dpr = 1, count = 8;

  function layout() {
    width = window.innerWidth; height = window.innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    const tall = width < 760;
    count = tall ? 6 : 8;
    const w = tall ? Math.min(0.72 * width, 0.145 * height * W / H) : Math.min(0.34 * width, 0.3 * height * W / H);
    const side = w / 2 + 0.02 * width, rows = [0.09, 0.235, 0.38, 0.62, 0.765, 0.91];
    const wide = [[side, 0.2], [width / 2, 0.17], [width - side, 0.2], [side, 0.5], [width - side, 0.5], [side, 0.8], [width / 2, 0.83], [width - side, 0.8]];
    spots.forEach((p, i) => {
      if (i >= count) { p.level = 0; p.name = null; return; }
      const [x, y] = tall ? [width / 2, rows[i]] : wide[i];
      p.w = !tall && (i === 3 || i === 4) ? Math.min(w, width / 2 - 200) : w;   // leave room for the link
      p.x = x + (tall ? 0.92 * width - w : 0.02 * width) * nudge[i][0];
      p.y = y * height + 0.03 * height * nudge[i][1];
    });
  }

  // ---------- which spot is awake ----------
  let pointer = null, awake = -1, quiet = 0, last = -1;
  function overLink(x, y) {
    if (!link) return false;
    const r = link.getBoundingClientRect();
    return x > r.left - 40 && x < r.right + 40 && y > r.top - 35 && y < r.bottom + 35;
  }
  function nearest(x, y) {
    const far = p => Math.hypot((x - p.x) / 1.6, y - p.y);
    let best = 0;
    for (let i = 1; i < count; i++) if (far(spots[i]) < far(spots[best])) best = i;
    // stay with the current spot unless another is clearly closer, so the edges don't flicker
    return awake >= 0 && awake < count && far(spots[awake]) < far(spots[best]) * 1.12 ? awake : best;
  }
  window.addEventListener("pointermove", e => { if (e.pointerType !== "touch") pointer = [e.clientX, e.clientY]; });
  document.documentElement.addEventListener("pointerleave", () => { pointer = null; quiet = 0; });
  window.addEventListener("pointerdown", e => {              // on a phone, tap a place to wake it
    if (e.pointerType === "touch" && !overLink(e.clientX, e.clientY)) { awake = nearest(e.clientX, e.clientY); quiet = 0; }
  });

  // ---------- which scene a spot gets: all of them once, in random order, before any repeat ----------
  const round = ["benford", "concentration", "stein"];   // compact scenes, so draw them larger
  const built = {}, names = Object.keys(scenes);
  let queue = [];
  const asked = new URLSearchParams(location.search).get("scene");   // ?scene=stein shows only that one
  function nextName() {
    if (scenes[asked]) return asked;
    if (!queue.length) {
      queue = names.slice();
      for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    }
    const free = queue.findIndex(n => !spots.some(p => p.name === n));
    return queue.splice(Math.max(0, free), 1)[0];
  }
  names.forEach((n, i) => setTimeout(() => { built[n] = built[n] || scenes[n](); }, 60 * i));   // prepare while the page is still

  // ---------- drawing ----------
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let before = null;
  function frame(now) {
    const dt = before === null ? 0 : Math.min(50, now - before);   // a hidden tab pauses instead of skipping ahead
    before = now;

    if (pointer) awake = overLink(...pointer) ? -1 : nearest(...pointer);
    else if (awake < 0 && (quiet += dt) > IDLE) {
      do awake = Math.floor(Math.random() * count); while (awake === last);
      last = awake; quiet = 0;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.strokeStyle = ctx.fillStyle = ink;
    for (let i = 0; i < count; i++) {
      const p = spots[i], on = i === awake && p.clock < SCENE;
      if (on && !p.name) p.name = nextName();
      p.level = clamp(p.level + (on ? dt / WAKE : -dt / SLEEP));
      if (p.name) p.clock = Math.min(SCENE, p.clock + dt);
      if (!on && !p.level && p.name) {                       // asleep again: next time, a different scene
        p.name = null; p.clock = 0;
        if (!pointer && i === awake) awake = -1;
      }
      veil = 1 - smooth(p.level * 1.5);
      if (veil > 0) {                                        // the sleeping dot
        ctx.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
        dot(0, 0, 1.7, 0.3 + (still ? 0 : 0.12 * Math.sin(now / 1400 + p.phase)));
      }
      if (p.name && p.level) {
        const s = p.w / W * dpr * (round.includes(p.name) ? 1.35 : 1);
        veil = smooth(p.level);
        ctx.setTransform(s, 0, 0, s, p.x * dpr, p.y * dpr);
        (built[p.name] = built[p.name] || scenes[p.name]())(still ? 0.9 : p.clock / SCENE);
      }
    }
    requestAnimationFrame(frame);
  }

  layout();
  window.addEventListener("resize", layout);
  requestAnimationFrame(frame);
})();