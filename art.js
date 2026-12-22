// Homepage art: one quiet scene per post, drawn from the real math behind it.
// Drop-in replacement: it finds <svg id="art"> and puts a canvas of the same size in its place.
(function () {
  const svg = document.getElementById("art");
  if (!svg) return;

  // ---------- settings you may want to change ----------
  const SCENE = 15000;   // length of one scene (ms)
  const FADE = 1800;     // fade in and fade out (ms)
  const W = 220, H = 80; // drawing units; (0, 0) is the centre and y points down

  // ---------- canvas ----------
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  canvas.id = "art";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = svg.style.cssText;
  canvas.style.aspectRatio = W + " / " + H;
  svg.replaceWith(canvas);
  const ink = getComputedStyle(canvas).color;

  function resize() {
    const w = canvas.clientWidth || 400, dpr = Math.max(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * dpr * H / W);
  }

  // ---------- helpers ----------
  const TAU = 2 * Math.PI;
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
  const span = (t, a, b) => smooth((t - a) / (b - a));      // 0 before a, 1 after b, smooth between
  const mix = (a, b, k) => a + (b - a) * k;
  const range = (n, f) => Array.from({length: n}, (_, i) => f(i));
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());

  function stroke(width, alpha) { ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.stroke(); }
  function dot(x, y, r, alpha) { ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function curve(n, fx, fy) { ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(fx(i), fy(i)); }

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
    }
  };

  // ---------- runner ----------
  // Every scene plays once, in random order, before any repeats.
  const names = Object.keys(scenes);
  let queue = [], last = null;
  function nextName() {
    if (!queue.length) {
      queue = names.slice();
      for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
      if (queue[0] === last) queue.push(queue.shift());
    }
    return (last = queue.shift());
  }
  function render(draw, t) {
    const s = canvas.width / W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(s, 0, 0, s, canvas.width / 2, canvas.height / 2);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.strokeStyle = ctx.fillStyle = ink;
    draw(t);
  }

  // Preview one scene with ?scene=stein in the address, or freeze it with &t=0.6
  const query = new URLSearchParams(location.search), only = scenes[query.get("scene")] ? query.get("scene") : null;
  const pick = () => scenes[only || nextName()]();
  let draw = pick(), clock = 0, before = null;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frozen = query.has("t") ? clamp(+query.get("t")) : reduced ? 0.9 : null;

  resize();
  window.addEventListener("resize", () => { resize(); if (frozen !== null) render(draw, frozen); });
  if (frozen !== null) { render(draw, frozen); return; }

  canvas.style.opacity = 0;
  function frame(now) {
    clock += before === null ? 0 : Math.min(50, now - before);  // a hidden tab pauses instead of skipping ahead
    before = now;
    if (clock >= SCENE) { clock = 0; draw = pick(); }
    canvas.style.opacity = Math.min(smooth(clock / FADE), smooth((SCENE - clock) / FADE));
    render(draw, clock / SCENE);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();