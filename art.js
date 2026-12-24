// Homepage art: hundreds of thousands of fine grains that keep rearranging themselves into the ideas
// behind the posts. Every shape comes from the real math, and red marks what each post is about.
//   Long exposure: every grain leaves a trail that fades, so moving grains turn into threads.
//   Focus: grains near one depth are sharp, and closer or farther ones blur, as in a photograph.
// In a post, data-dial lets the reader play with the drawing.
// Move the cursor to lean the drawing and stir the grains; click or tap to go to the next idea.
//   Homepage:  <svg id="art"></svg>                      fills the page and moves through every idea
//   In a post: <svg id="art" data-scene="stein"></svg>   a band across the page showing one idea
(function start() {
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start); return; }   // wait for the link
  const svg = document.getElementById("art");
  if (!svg) return;

  const POST = svg.dataset.scene || null;
  const DIAL = svg.dataset.dial !== undefined;               // the reader turns this drawing by hand
  const PLAY = DIAL && POST !== "ball" ? POST : null;        // a drawing the reader plays with (the orange has its own dial)
  const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- settings you may want to change ----------
  const PHONE = Math.min(window.innerWidth, window.innerHeight) < 600;
  const GRAINS = DIAL ? (PHONE ? 90000 : 220000) : POST ? (PHONE ? 60000 : 130000) : PHONE ? 110000 : 300000;
  const SCENE = 14;        // seconds each idea lasts, including the change into it
  const CHANGE = 4.5;      // seconds the grains take to rearrange
  const EXPOSURE = 0.55;   // how long trails last, in seconds
  const BLUR = PHONE ? 9 : 15;         // how strongly near and far grains blur
  const DARK = 0.5;        // overall darkness
  const RED = [0.72, 0.07, 0.13];

  // ---------- canvas ----------
  const canvas = document.createElement("canvas");
  let home = svg.parentNode;
  if (POST) {                                               // a band as wide as the window
    home = document.createElement("div");
    home.style.cssText = "position:relative;width:100vw;margin-left:calc(50% - 50vw);height:" + (PHONE ? 240 : 380) + "px;overflow:hidden;";
    svg.replaceWith(home);
  }
  canvas.id = "art";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = (POST ? "position:absolute;" : "position:fixed;") + "inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity 2.5s;";
  svg.remove();
  home.prepend(canvas);
  const box = () => canvas.getBoundingClientRect();
  const link = POST ? null : home.querySelector(".who") || home.querySelector("a");
  if (link) link.style.position = "relative";
  const gl = canvas.getContext("webgl2", {alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance"});
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return;   // very old browser: just the link

  // ---------- helpers ----------
  const {sin, cos, sqrt, floor, min, max, log, abs, tanh, PI} = Math;
  const clamp = x => max(0, min(1, x));
  const smooth = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
  const span = (t, a, b) => smooth((t - a) / (b - a));
  const range = (n, f) => Array.from({length: n}, (_, i) => f(i));
  const gauss = () => sqrt(-2 * log(1 - Math.random())) * cos(2 * PI * Math.random());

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

  // ---------- data: what each idea needs, computed once ----------
  // Each entry returns {numbers, more, gain}. The numbers go to the graphics card; more() does another
  // piece of work and says whether there is still some left; gain makes a sparse idea darker.
  const SIZES = {ROUTES: 1400, LEVELS: 20, FATES: 420, FLIPS: 110, RUNS: 90, GRID: 150, STOPS: 18, STRINGS: 42, COLS: 110, STEPS: 7, HAIRS: 2600};
  const {ROUTES, LEVELS, FATES, FLIPS, RUNS, GRID, STOPS, STRINGS, COLS, STEPS, HAIRS} = SIZES;
  let numbersPerStop = 1, keep = 1;
  const ideas = [
    // 0. Concentration of measure: a ball cut open like an orange. The distance from the centre is
    //    u^(1/d), and the dimension d climbs from 3 to 90. Red is the peel, the outer 10%, where the cut
    //    goes through it.
    {name: "ball", gain: 1.15, make: () => []},

    // 1. Collatz: grains ride each number's path down to 1. It starts as one line; then each "halve"
    //    bends one way and each "triple" the other, and the tree unfolds. Red is the famous path of 27.
    {name: "collatz", gain: 0.46, make() {
      const id = new Map([[1, 0]]), up = [0], odd = [0], deep = [0];
      for (let s = 2; s <= 3000; s++) {
        const path = [];
        let n = s;
        while (!id.has(n)) { path.push(n); n = n % 2 ? 3 * n + 1 : n / 2; }
        for (let k = id.get(n); path.length;) { const m = path.pop(); id.set(m, up.length); up.push(k); odd.push(m % 2); deep.push(deep[k] + 1); k = up.length - 1; }
      }
      const M = numbersPerStop = up.length, bend = b => {
        const x = new Float32Array(M), y = new Float32Array(M), a = new Float32Array(M);
        for (let k = 1; k < M; k++) { const u = up[k], d = 1 / sqrt(1 + deep[u] * 0.02); a[k] = a[u] + b * (odd[k] ? -0.26 : 0.135); x[k] = x[u] + d * cos(a[k]); y[k] = y[u] + d * sin(a[k]); }
        return [x, y];
      };
      const [fx, fy] = bend(1);
      let best = Infinity, turn = 0;
      for (let a = -1.6; a < 1.6; a += 0.05) {
        let lo = Infinity, hi = -Infinity;
        for (let k = 0; k < M; k++) { const v = fx[k] * sin(a) + fy[k] * cos(a); lo = min(lo, v); hi = max(hi, v); }
        if (hi - lo < best) { best = hi - lo; turn = a; }
      }
      const places = new Float32Array(2 * M * (LEVELS + 1));
      for (let l = 0; l <= LEVELS; l++) {
        const b = l / LEVELS, [x, y] = bend(b), c = cos(turn * b), n = sin(turn * b);
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let k = 0; k < M; k++) { const u = x[k] * c - y[k] * n, v = x[k] * n + y[k] * c; x[k] = u; y[k] = v; x0 = min(x0, u); x1 = max(x1, u); y0 = min(y0, v); y1 = max(y1, v); }
        const sx = 2 / (x1 - x0), sy = min(2 / (y1 - y0 + 1e-6), 2.6 * sx);
        for (let k = 0; k < M; k++) { places[2 * (l * M + k)] = (x[k] - x0) * sx - 1; places[2 * (l * M + k) + 1] = (y[k] - (y0 + y1) / 2) * sy; }
      }
      const heads = [], steps = [];                          // for each route: where it begins, how long it is
      for (let r = 0; r < ROUTES; r++) {
        const at = steps.length;
        for (let k = id.get(r ? 2 + floor(Math.random() * 2999) : 27); k; k = up[k]) steps.push(k);
        steps.push(0); heads.push(at, steps.length - at - 1);
      }
      const end = bend(1), c1 = cos(turn), n1 = sin(turn);       // where any other number's path would go in the same tree
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let k = 0; k < M; k++) { const u = end[0][k] * c1 - end[1][k] * n1, v = end[0][k] * n1 + end[1][k] * c1; x0 = min(x0, u); x1 = max(x1, u); y0 = min(y0, v); y1 = max(y1, v); }
      const sx = 2 / (x1 - x0), sy = min(2 / (y1 - y0 + 1e-6), 2.6 * sx);
      this.route = odds => {                                    // odds: is each number on the path odd, from the start down to 1
        const out = []; let x = 0, y = 0, a = 0;
        for (let k = odds.length - 1, deep = -1; k >= 0; k--, deep++) {
          if (deep >= 0) { const d = 1 / sqrt(1 + deep * 0.02); a += odds[k] ? -0.26 : 0.135; x += d * cos(a); y += d * sin(a); }
          out.push([(x * c1 - y * n1 - x0) * sx - 1, (x * n1 + y * c1 - (y0 + y1) / 2) * sy]);
        }
        return out.reverse();
      };
      return [places, heads, steps];
    }},

    // 2. Ergodicity and Kelly: fortunes at +50% or -40% per flip, on a log scale. Red is the average,
    //    which climbs while nearly everyone sinks. Then the same flips again with a quarter at risk.
    {name: "fortunes", gain: 0.95, make() {
      const h = new Float32Array(FATES * (FLIPS + 2));
      for (let k = 0; k < FATES; k++) for (let i = 1; i < FLIPS + 2; i++) h[k * (FLIPS + 2) + i] = h[k * (FLIPS + 2) + i - 1] + (Math.random() < 0.5 ? 1 : 0);
      return [h];
    }},

    // 3. Double descent: noisy copies of one dataset, fitted with more and more features. Calm, wild
    //    when features = data points, then calm again. Smallest-weights fit throughout. Red is the truth.
    {name: "overfit", gain: 0.85, make() {
      const n = 14, P = 44, truth = x => sin(PI * x);
      const xs = range(n, i => 0.45 * (-1 + 2 * i / (n - 1)) - 0.52 * cos(PI * (i + 0.5) / n) + (Math.random() - 0.5) * 0.05);
      const ys = range(RUNS, () => xs.map(x => truth(x) + 0.22 * gauss()));
      const legendre = x => { const v = [1, x]; for (let k = 1; k < P; k++) v.push(((2 * k + 1) * x * v[k] - k * v[k - 1]) / (k + 1)); return v; };
      const A = xs.map(legendre), B = range(GRID, i => legendre(-0.95 + 1.9 * i / (GRID - 1)));
      const solve = (M, Y) => {
        const m = M.length, a = M.map((r, i) => [...r, ...Y[i]]), w = a[0].length;
        for (let c = 0; c < m; c++) {
          let p = c;
          for (let r = c + 1; r < m; r++) if (abs(a[r][c]) > abs(a[p][c])) p = r;
          [a[c], a[p]] = [a[p], a[c]];
          for (let r = 0; r < m; r++) if (r !== c) { const q = a[r][c] / a[c][c]; for (let k = c; k < w; k++) a[r][k] -= q * a[c][k]; }
        }
        return a.map((r, i) => r.slice(m).map(v => v / r[i]));
      };
      const sum = (k, f) => { let s = 0; for (let i = 0; i < k; i++) s += f(i); return s; };
      return [2, 3, 4, 5, 6, 8, 10, 12, 13, 14, 15, 16, 18, 21, 25, 31, 37, 44].map(p => {
        const big = p > n, m = big ? n : p;
        const M = range(m, i => range(m, j => (big ? sum(p, k => A[i][k] * A[j][k]) : sum(n, r => A[r][i] * A[r][j])) + (i === j ? 1e-9 : 0)));
        const S = solve(M, range(m, i => range(RUNS, r => big ? ys[r][i] : sum(n, q => A[q][i] * ys[r][q]))));
        const w = big ? range(p, k => range(RUNS, r => sum(n, i => A[i][k] * S[i][r]))) : S, out = new Float32Array(RUNS * GRID);
        for (let r = 0; r < RUNS; r++) for (let g = 0; g < GRID; g++) { let v = 0; for (let k = 0; k < p; k++) v += B[g][k] * w[k][r]; out[r * GRID + g] = 2.1 * tanh(v / 2.1); }
        return out;
      });
    }},

    // 4. Real or luck: each string is an eigenvalue of a correlation-like matrix whose noise keeps
    //    changing. They push apart and never cross. Three hidden patterns grow, and each turns red as
    //    it tears free of the noise.
    {name: "strings", gain: 0.8, make() {
      const n = STRINGS, T = 105, power = [8.5, 4.4, 2.1], out = new Float32Array(STEPS * n * COLS);
      const field = () => range(n, () => Float64Array.from({length: T}, gauss)), A = field(), B = field();
      const load = power.map(() => { const v = range(n, gauss), r = Math.hypot(...v); return v.map(x => x / r); }), beat = power.map(() => range(T, gauss));
      let at = 0;
      this.more = () => {                                    // a few columns at a time
        for (const stop = min(STEPS * COLS, at + 14); at < stop; at++) {
          const l = floor(at / COLS), s = at % COLS, x = s / (COLS - 1), g = l / (STEPS - 1), c = cos(6 * x), w = sin(6 * x), up = power.map(p => g * sqrt(p) * span(x, 0.02, 1.02));
          const X = range(n, i => { const v = new Float64Array(T), a = A[i], b = B[i], p = up[0] * load[0][i], q = up[1] * load[1][i], r = up[2] * load[2][i]; for (let t = 0; t < T; t++) v[t] = c * a[t] + w * b[t] + p * beat[0][t] + q * beat[1][t] + r * beat[2][t]; return v; });
          const M = range(n, () => new Float64Array(n));
          for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let v = 0; for (let t = 0; t < T; t++) v += X[i][t] * X[j][t]; M[i][j] = M[j][i] = v / T; }
          eigenvalues(M).forEach((v, k) => { out[(l * n + k) * COLS + s] = (sqrt(max(0, v)) - 0.36) / 3 * 1.9 - 0.95; });
        }
        return at < STEPS * COLS;
      };
      return [out];
    }},

    // 5. Benford: 1 to 10 on a log scale, wrapped into a circle, with chords joining m, m^2, m^3, ...
    //    as m glides up to 2. The rim is split by first digit. Red is digit 1, which owns 30% of it.
    {name: "benford", gain: 0.75, make: () => []},

    // 6. Human randomness: a perfect grid drifts to truly random places, where clumps and gaps are
    //    normal. Red is one straight row, so you can watch it dissolve.
    {name: "dice", gain: 1.35, make: () => []},

    // 7. Stein's paradox: hairs join true values (the red ring) to noisy measurements. The James-Stein
    //    factor pulls every measurement toward the middle, and the hairs get shorter overall.
    {name: "stein", gain: 0.8, make() {
      const sd = PLAY ? 0.42 : 0.2, out = new Float32Array(3 * HAIRS);
      let size = 0;
      for (let i = 0; i < HAIRS; i++) {
        const a = 2 * PI * i / HAIRS, p = [0.8 * cos(a), 0.8 * sin(a), 0];
        for (let k = 0; k < 3; k++) { out[3 * i + k] = gauss() * sd; size += (p[k] + out[3 * i + k]) ** 2; }
      }
      keep = 1 - (3 * HAIRS - 2) * sd * sd / size;
      return [out];
    }},
    // 9. A network of switches that remembers pictures. Only in its own post, where you can play with it.
    {name: "memory", gain: 2.1, make: () => []}
  ];

  // ---------- the graphics card places every grain ----------
  const mine = new Float32Array(PLAY ? 3 * 2048 : 0); let mineAt = 0;      // numbers that change while you play
  const parts = [];
  const names = ideas.map(d => d.name), base = [], at = (i, k) => (base[i] && base[i][k]) || 0;          // where each idea's numbers begin
  const vertex = () => `#version 300 es
    precision highp float; precision highp int; precision highp sampler2D;
    ${Object.entries(SIZES).map(([k, v]) => `const int ${k} = ${v};`).join(" ")}
    const int TREE = ${at(1, 0)}, HEADS = ${at(1, 1)}, WALKS = ${at(1, 2)}, NUMBERS = ${numbersPerStop}, FATE = ${at(2, 0)}, FIT = ${at(3, 0)}, STRING = ${at(4, 0)}, HAIR = ${at(7, 0)}, MINE = ${mineAt};
    const float PI = 3.14159265, TAU = 6.2831853, KEEP = ${keep.toFixed(6)};
    layout(location = 0) in vec4 r;          // two even random numbers, then two bell-curve ones
    layout(location = 1) in vec2 h;          // two more even ones
    uniform sampler2D numbers;
    uniform ivec2 scene; uniform vec2 when; uniform int play; uniform vec4 knob; uniform vec3 view; uniform float reach; uniform float dims, time, change, wide, room, mass, high, count, seconds;
    uniform vec2 frame; uniform vec4 hole; uniform vec4 stir; uniform vec2 lean;
    out float ink; out float red;

    float D(int i) { return texelFetch(numbers, ivec2(i & 2047, i >> 11), 0).r; }
    float smoother(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (6.0 * x - 15.0) + 10.0); }
    float span(float t, float a, float b) { return smoother((t - a) / (b - a)); }
    vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, p.y * c - p.x * s); }

    vec4 ball(float t) {
      float R = min(0.86, 0.9 * wide), d = 3.0 * pow(30.0, span(t, 0.2, 0.85)), u = pow(r.x, 1.0 / d);
      float z = -h.x, q = sqrt(1.0 - z * z), a = TAU * h.y;
      vec3 p = vec3(q * cos(a), q * sin(a), z) * u * R;
      p.xz = spin(p.xz, 0.75 * sin(0.3 * time + 0.6));
      p.zy = spin(p.zy, 0.45 + 0.2 * sin(0.23 * time));
      return vec4(p, smoothstep(0.895, 0.905, u) * (1.0 - smoothstep(0.03, 0.07, h.x)));
    }
    // The orange you can turn: every grain is one random point of a d-dimensional ball, drawn at its true
    // distance from the centre. On the cut face, red means it landed in the outer 10%, so the share of red
    // grains is exactly the share of peel. The grey bowl behind is only there to give it a body.
    vec4 orange(int i) {
      float R = min(0.86, 0.86 * wide), a = TAU * h.y + 0.05 * time, u = pow(r.x, 1.0 / dims);
      vec3 p; float red = 0.0;
      if (i % 10 < 7) { p = vec3(cos(a) * u, sin(a) * u, r.z * 0.004) * R; red = smoothstep(0.897, 0.903, u); }
      else { float z = -h.x, q = sqrt(1.0 - z * z); p = vec3(q * cos(a), q * sin(a), z) * R * (1.0 + 0.006 * r.z); }
      vec3 n = vec3(0.0, 0.0, 1.0);                            // which way the cut face looks
      float tx = 0.42 + 0.16 * sin(0.4 * time), ty = 0.34 + 0.08 * sin(0.31 * time);
      p.xz = spin(p.xz, tx); p.zy = spin(p.zy, ty); n.xz = spin(n.xz, tx); n.zy = spin(n.zy, ty);
      if (i % 10 >= 7) {                                       // the bowl never shows through the face
        vec2 v = p.xy * 3.2 / (3.2 - p.z);
        float z = -dot(n.xy, v) / n.z; z = -dot(n.xy, v * (1.0 - z / 3.2)) / n.z;
        if (length(vec3(v * (1.0 - z / 3.2), z)) < 0.995 * R) p = vec3(99.0);
      }
      return vec4(p - vec3(0.03 * R, 0.0, 0.0), red);
    }
    vec2 number(int l, int k) { int i = TREE + 2 * (l * NUMBERS + k); return vec2(D(i), D(i + 1)); }
    vec4 collatz(float t, int i) {
      bool famous = i % 30 == 0;
      int route = famous ? 0 : i % ROUTES, head = WALKS + int(D(HEADS + 2 * route));
      float len = D(HEADS + 2 * route + 1), at = fract(r.x + 0.05 * time) * len, f = fract(at), open = span(t, 0.2, 0.72), g = open * float(LEVELS) * 0.9999;
      int j = head + int(at), a = int(D(j)), b = int(D(j + 1)), l = int(g);
      vec2 p = mix(mix(number(l, a), number(l, b), f), mix(number(l + 1, a), number(l + 1, b), f), fract(g)) * vec2(0.97 * wide, 0.86 * room);
      float lift = famous ? 0.12 : 1.7 * (fract(float(route) * 0.61803) - 0.5);
      vec3 q = vec3(p, lift * open * min(1.0, (len - at) / 70.0));
      q.xz = spin(q.xz, 0.35 * sin(0.25 * time)) * vec2(1.0, 0.8);
      q.xy += r.zw * (famous ? 0.003 : 0.0045);
      return vec4(q, famous ? 1.0 : 0.0);
    }
    vec4 fortunes(float t, int i) {
      float bet = mix(1.0, 0.25, span(t, 0.55, 0.88)), up = log(1.0 + 0.5 * bet), down = log(1.0 - 0.4 * bet), unit = 0.11 * room;
      float at = fract(r.x + 0.03 * time) * float(FLIPS), red = i % 26 == 0 ? 1.0 : 0.0;
      vec3 p;
      if (red > 0.5) p = vec3(2.0 * at / float(FLIPS) - 1.0, at * log(1.0 + 0.05 * bet) * unit + r.z * 0.0028, 0.12);
      else {
        int k = i % FATES, j = FATE + k * (FLIPS + 2) + int(at);
        float a = D(j), b = D(j + 1), n = floor(at), v = float(k) * 0.61803;
        p = vec3(2.0 * (at + 3.0 * fract(v) - 1.5) / float(FLIPS) - 1.0, mix(a * up + (n - a) * down, b * up + (n + 1.0 - b) * down, fract(at)) * unit + r.z * 0.0018, 1.9 * (fract(v * 7.3) - 0.5) * at / float(FLIPS));
      }
      p.x *= 1.05 * wide;
      p.xz = spin(p.xz, 0.3 * sin(0.27 * time)) * vec2(1.0, 0.7);
      p.y += 0.22;
      return vec4(p, red);
    }
    vec4 overfit(float t, int i) {
      float at = fract(r.x + 0.02 * time) * (float(GRID) - 1.001), g = clamp((t - 0.25) / 0.6, 0.0, 1.0) * float(STOPS - 1) * 0.9999, x = 2.0 * at / float(GRID - 1) - 1.0, y, z, red = i % 30 == 0 ? 1.0 : 0.0;
      if (red > 0.5) { y = sin(PI * 0.95 * x) + r.z * 0.006; z = 0.0; }
      else {
        int run = i % RUNS, j = FIT + (int(g) * RUNS + run) * GRID + int(at), k = j + RUNS * GRID;
        float f = fract(at);
        y = mix(mix(D(j), D(j + 1), f), mix(D(k), D(k + 1), f), smoother(fract(g))) + r.z * 0.005;
        z = (0.5 - float(run) / float(RUNS - 1)) * 1.9;
      }
      y *= 0.525 * room;
      return vec4(1.04 * wide * x, y * 0.8776 - z * 0.2637, z * 0.8776 + y * 0.19, red);
    }
    vec4 strings(float t, int i) {
      bool top = i % 9 == 0;
      int k = top ? STRINGS - 1 - (i / 9) % 3 : int(r.y * float(STRINGS));
      float at = fract(r.x + 0.03 * time) * (float(COLS) - 1.001), e = fract(at), g = span(t, 0.28, 0.85) * float(STEPS - 1) * 0.9999, x = 2.0 * at / float(COLS - 1) - 1.0;
      int j = STRING + (int(g) * STRINGS + k) * COLS + int(at), q = j + STRINGS * COLS;
      float v = mix(mix(D(j), D(j + 1), e), mix(D(q), D(q + 1), e), fract(g)), y = (v + mix(0.32, 0.0, span(t, 0.28, 0.85))) * room * 0.98 + r.z * 0.002;
      float edge = (0.7 + sqrt(float(STRINGS) / 105.0) - 0.06) / 3.0 * 1.9 - 0.95;                 // the top of the noise
      return vec4(1.05 * wide * x, y, 0.42 * sin(2.4 * x + 0.5 * time) + 0.22 * x * sin(0.3 * time), top ? smoothstep(edge + 0.01, edge + 0.07, v) : 0.0);
    }
    vec4 benford(float t, int i) {
      const int CHORDS = 180;
      float R = min(0.72, 0.76 * wide), red = 0.0;
      vec3 p;
      if (i % 5 == 0) {
        float d = floor(pow(10.0, r.x)), a = log(d) / log(10.0), b = log(d + 1.0) / log(10.0);
        float v = TAU * (a + 0.006 + (b - a - 0.012) * h.x), ring = 1.13 + (h.y - 0.5) * (0.08 - 0.006 * d);
        p = vec3(sin(v) * ring, cos(v) * ring, 0.0); red = d < 1.5 ? 1.0 : 0.0;
      } else {
        float step = log(mix(1.9, 2.0, t)) / log(10.0), k = float(i % CHORDS), a = TAU * fract(k * step), b = TAU * fract((k + 1.0) * step);
        p = vec3(mix(vec2(sin(a), cos(a)), vec2(sin(b), cos(b)), fract(r.x + 0.08 * time)) + r.zw * 0.0022, (k / float(CHORDS) - 0.5) * 0.7);
      }
      p *= R;
      p.xz = spin(p.xz, 0.75 * sin(0.22 * time));
      p.zy = spin(p.zy, 0.45);
      return vec4(p, red);
    }
    vec4 dice(float t, int i) {
      int cols = int(sqrt(count * 1.9)), rows = int(count) / cols, row = (i / cols) % rows, line = rows * 6 / 10;
      float k = 0.09 * span(t, 0.42, 0.8), a = 0.5 * time, b = 0.35 * time;
      bool marked = i % 22 == 0; if (marked) row = line;
      float x = (2.0 * float(i % cols) / float(cols - 1) - 1.0) * 1.75 * wide + r.z * k, z = 2.9 * float(row) / float(rows - 1) - 1.9 + r.w * k;
      return vec4(x, -0.12 - 0.36 * z + 0.17 * sin(2.1 * x + a) * cos(1.9 * z - b) + 0.07 * sin(4.3 * x - 3.1 * z + 1.3 * a), z * 0.86, marked ? 1.0 : 0.0);
    }
    vec4 stein(float t, int i) {
      bool ring = i % 14 == 0;
      int j = i % HAIRS;
      float a = ring ? TAU * h.x : TAU * float(j) / float(HAIRS), k = mix(1.0, KEEP, span(t, 0.42, 0.8)), f = fract(r.x + 0.05 * time);
      vec3 truth = vec3(0.8 * cos(a), 0.8 * sin(a), 0.0), p = truth;
      if (ring) p += vec3(r.zw, r.z) * 0.004;
      else p = mix(truth, (truth + vec3(D(HAIR + 3 * j), D(HAIR + 3 * j + 1), D(HAIR + 3 * j + 2))) * k, i % 9 == 0 ? 1.0 : f) + vec3(r.zw, 0.0) * 0.0013;
      p.xy = spin(p.xy, -0.12 * time);
      p.yz = spin(p.yz, 0.95 - 0.25 * sin(0.2 * time));
      return vec4(p * min(1.05, 0.8 * wide), ring ? 1.0 : 0.0);
    }
    // ---------- the versions you can play with: flat, so that taps and labels line up ----------
    const vec4 GONE = vec4(99.0, 99.0, 99.0, 0.0);
    vec4 playFortunes(int i) {
      float bet = knob.y, up = log(1.0 + 0.5 * bet), down = log(1.0 - 0.4 * bet), unit = knob.z, at, a, b, thick;
      bool you = i % 9 == 0;
      if (you) { at = fract(r.x + 0.02 * time) * knob.x; int j = MINE + int(at); a = D(j); b = D(j + 1); thick = 0.0055; }
      else { at = fract(r.x + 0.02 * time) * 99.999; int j = FATE + (i % FATES) * (FLIPS + 2) + int(at); a = D(j); b = D(j + 1); thick = 0.0016; }
      float n = floor(at), y = mix(a * up + (n - a) * down, b * up + (n + 1.0 - b) * down, fract(at)) * unit;
      vec2 e = you && i % 90 == 0 ? vec2(0.022) * sqrt(h.x) * vec2(cos(TAU * h.y), sin(TAU * h.y)) : vec2(0.0, r.z * thick);
      if (you && i % 90 == 0) { int j = MINE + int(knob.x); float k = D(j), f = fract(knob.x), n = floor(knob.x), l = D(j + 1); at = knob.x; y = mix(k * up + (n - k) * down, l * up + (n + 1.0 - l) * down, f) * unit; }
      return vec4((2.0 * at / 100.0 - 1.0) * reach + e.x, y + knob.w + e.y, 0.0, you ? 1.0 : 0.0);
    }
    vec4 playDice(int i) {
      int j = i % 25, kind = (i / 25) % 6;
      if (float(j) >= knob.x) return GONE;
      vec2 a = vec2(D(MINE + 4 * j), D(MINE + 4 * j + 1)), b = vec2(D(MINE + 4 * j + 2), D(MINE + 4 * j + 3)), c = mix(a, b, smoother(knob.y));
      if (kind < 4) { float v = TAU * h.y + 0.6 * time, w = 0.034 * sqrt(h.x); return vec4(c + w * vec2(cos(v), sin(v)), 0.0, 0.0); }
      if (r.y > knob.z * abs(1.0 - 2.0 * knob.y)) return GONE;
      int k = int(D(MINE + 100 + 2 * j + (knob.y < 0.5 ? 0 : 1))); vec2 e = knob.y < 0.5 ? vec2(D(MINE + 4 * k), D(MINE + 4 * k + 1)) : vec2(D(MINE + 4 * k + 2), D(MINE + 4 * k + 3));
      return vec4(mix(c, e, fract(r.x + 0.1 * time)) + r.zw * 0.0022, 0.0, 1.0);
    }
    vec4 playCollatz(int i) {
      vec2 p; bool you = i % 9 == 0;
      if (you) {
        float at = fract(r.x + 0.03 * time) * knob.x * knob.y; int j = MINE + 2 * int(at);
        if (i % 90 == 0) { float v = TAU * h.y, w = 0.02 * sqrt(h.x); p = vec2(D(MINE), D(MINE + 1)) * vec2(0.97 * reach, 0.86 * room); p = (p - view.xy) * view.z + w * vec2(cos(v), sin(v)); return vec4(p, 0.0, 1.0); }
        p = mix(vec2(D(j), D(j + 1)), vec2(D(j + 2), D(j + 3)), fract(at));
      } else {
        int route = i % ROUTES, head = WALKS + int(D(HEADS + 2 * route)); float len = D(HEADS + 2 * route + 1), at = fract(r.x + 0.03 * time) * len; int j = head + int(at);
        p = mix(number(LEVELS, int(D(j))), number(LEVELS, int(D(j + 1))), fract(at));
      }
      p = (p * vec2(0.97 * reach, 0.86 * room) - view.xy) * view.z + r.zw * (you ? 0.0036 : 0.0028);
      return vec4(p, 0.0, you ? 1.0 : 0.0);
    }
    vec4 playStein(int i) {
      bool ring = i % 12 == 0; int j = i % HAIRS;
      float a = ring ? TAU * h.x : TAU * float(j) / float(HAIRS), f = fract(r.x + 0.05 * time);
      vec3 truth = vec3(0.8 * cos(a), 0.8 * sin(a), 0.0), p = truth;
      if (ring) p += vec3(r.zw, r.z) * 0.005;
      else p = mix(truth, (truth + vec3(D(HAIR + 3 * j), D(HAIR + 3 * j + 1), D(HAIR + 3 * j + 2))) * knob.x, i % 7 == 0 ? 1.0 : f) + vec3(r.zw, 0.0) * 0.0013;
      p.xy = spin(p.xy, -0.08 * time); p.yz = spin(p.yz, 0.85 - 0.12 * sin(0.2 * time));
      return vec4(p * min(0.86, 0.6 * wide), ring ? 1.0 : 0.0);
    }
    vec4 playOverfit(int i) {
      bool red = i % 3 != 0; float at = fract(r.x + 0.02 * time) * 148.999, x = 2.0 * at / 149.0 - 1.0;
      if (r.y > (red ? knob.y : 0.6 * knob.z)) return GONE;
      int j = MINE + (red ? 0 : GRID) + int(at);
      return vec4(x * reach, mix(D(j), D(j + 1), fract(at)) * 0.56 + r.z * (red ? 0.0055 : 0.003), 0.0, red ? 1.0 : 0.0);
    }
    vec4 playMemory(int i) {
      int cx = int(r.x * 55.999), cy = int(r.y * 35.999), k = cy * 56 + cx;
      if (h.x > D(MINE + k)) return GONE;
      vec2 f = fract(vec2(h.y * 7.13, h.y * 91.7) + 0.05 * time);
      vec2 p = (vec2(float(cx), float(cy)) + 0.04 + 0.92 * f - vec2(28.0, 18.0)) * 0.0495;
      return vec4(p.x, -p.y, 0.0, D(MINE + 2016 + k));
    }
    vec4 playStrings(int i) {
      bool top = i % 5 == 0 && h.x > knob.x; int k = top ? 455 - (i / 5) % 14 : int(r.y * 455.999);
      float late = fract(float(k) * 0.61803), m = smoother(clamp(knob.x * 1.6 - 0.6 * late, 0.0, 1.0)), v = mix(D(MINE + k), D(MINE + 456 + k), m), x = 2.0 * fract(r.x + 0.02 * time) - 1.0;
      float y = (v + 1.4) / 3.55 * 1.72 - 0.87 + (0.006 + 0.03 * m * (1.0 - m)) * sin(3.0 * x + 2.4 * float(k) + 0.6 * time) + r.z * (top ? 0.0028 : 0.0016);
      return vec4(x * 1.05 * wide, y, 0.0, smoothstep(0.412, 0.43, v));
    }
    vec4 place(int s, float t, int i) {
      if (play == 1) return s == 1 ? playCollatz(i) : s == 2 ? playFortunes(i) : s == 3 ? playOverfit(i) : s == 4 ? playStrings(i) : s == 6 ? playDice(i) : s == 8 ? playMemory(i) : playStein(i);
      if (s == 0) return dims > 0.0 ? orange(i) : ball(t); if (s == 1) return collatz(t, i); if (s == 2) return fortunes(t, i); if (s == 3) return overfit(t, i);
      if (s == 4) return strings(t, i); if (s == 5) return benford(t, i); if (s == 6) return dice(t, i); return stein(t, i);
    }
    // The cursor leans the whole drawing toward it, and a moving cursor carries nearby grains along, each by its own amount.
    vec3 tilt(vec3 p) {
      p = vec3(p.x * cos(lean.x) + p.z * sin(lean.x), p.y, p.z * cos(lean.x) - p.x * sin(lean.x));
      return vec3(p.x, p.y * cos(lean.y) - p.z * sin(lean.y), p.z * cos(lean.y) + p.y * sin(lean.y));
    }
    vec2 carry(vec2 q) { vec2 d = q - stir.xy; return q + stir.zw * (0.25 + 1.5 * h.y * h.x) * exp(-dot(d, d) * 3.0); }

    void main() {
      int i = gl_VertexID;
      vec4 p = place(scene.x, when.x, i);
      if (scene.y >= 0) {                                      // on the way from one idea to the next
        float k = smoother((seconds - 1.3 * h.y) / (change - 1.3));
        if (k < 1.0) {
          vec4 o = place(scene.y, when.y, i);
          float loose = 0.16 * 4.0 * k * (1.0 - k);
          vec2 m = 2.6 * (p.xy + o.xy) + vec2(0.7, -0.7) * time;
          p = mix(o, p, k) + vec4(loose * (sin(m.y) + 0.5 * r.z), loose * (cos(m.x) + 0.5 * r.w), 1.4 * loose * sin(m.x + m.y), 0.0);
        }
      }
      p.xyz = tilt(p.xyz);
      float near = 3.2 / (3.2 - p.z);
      vec2 q = carry(p.xy * near * frame.x + vec2(0.0, frame.y));
      gl_Position = vec4(q.x / wide, q.y, 0.0, 1.0);
      float size = clamp(1.7 + ${BLUR.toFixed(1)} * max(0.0, abs(p.z - 0.1) - 0.13) * near * high / 900.0, 1.7, 30.0 * high / 900.0);
      gl_PointSize = size;
      float some = pow(min(1.0, 9.0 / size), 1.5);             // blurred grains are big and costly, so draw fewer, each darker
      if (fract(r.y * 911.0 + h.y * 357.0) > some) gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
      float v = mass / (size * size * some) * clamp(0.75 + 0.5 * p.z, 0.22, 1.3) * smoothstep(0.7, 2.0, length((q - hole.xy) / hole.zw));
      ink = v * (1.0 - p.w); red = v * p.w;
    }`;
  const drop = `#version 300 es
    precision mediump float; in float ink; in float red; out vec4 o;
    void main() { float d = length(gl_PointCoord - 0.5) * 2.0, v = smoothstep(1.0, 0.0, d) * 2.6; o = vec4(ink * v, red * v, 0.0, 0.0); }`;
  const sheet = `#version 300 es
    void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
  const fade = `#version 300 es
    precision mediump float; out vec4 o; void main() { o = vec4(0.0); }`;
  const develop = `#version 300 es
    precision highp float; uniform sampler2D film; uniform vec3 black, red; out vec4 o;
    void main() {                                              // more grains, more ink, like film: 1 - e^(-density)
      vec2 d = texelFetch(film, ivec2(gl_FragCoord.xy), 0).rg;
      float a = 1.0 - exp(-(d.r + 1.7 * d.g));
      o = vec4(mix(black, red, 1.7 * d.g / max(1e-6, d.r + 1.7 * d.g)) * a, a);
    }`;
  function program(v, f) {
    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); }
    gl.linkProgram(p);
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; at[n] = gl.getUniformLocation(p, n); }
    return {p, at};
  }

  // ---------- film: the picture that keeps building up and fading ----------
  const film = gl.createTexture(), frameBuffer = gl.createFramebuffer(), numbers = gl.createTexture();
  let grains = GRAINS, sharp = min(1.5, window.devicePixelRatio || 1), wide = 1.6, room = 0.8, hole = [99, 99, 1, 1], frame = [1, 0];
  function resize() {
    const here = box(), H = here.height || 1, W = here.width || 1;
    wide = W / H; room = min(0.8, 1.15 * wide);
    frame = POST ? [1, 0] : wide < 1 ? [1, 0.1] : [0.94, 0.07];
    canvas.width = Math.round(W * sharp); canvas.height = Math.round(H * sharp);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, film);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, canvas.width, canvas.height, 0, gl.RG, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, film, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const r = link && link.getBoundingClientRect();              // clear a little space around the link, wherever it is
    hole = r ? [((r.left + r.width / 2 - here.left) * 2 - W) / H, 1 - 2 * (r.top + r.height / 2 - here.top) / H, (r.width + 30) / H, (r.height + 40) / H] : [99, 99, 1, 1];
  }

  // ---------- order: start anywhere (but not where the last visit started), then everything once, in random order, before any repeat ----------
  const query = new URLSearchParams(location.search), asked = names.indexOf(POST || query.get("scene"));
  function anywhere() {                                       // Collatz starts as a thin line, so it never opens
    let last = null; try { last = localStorage.getItem("art"); } catch (e) {}
    const pick = names.filter(n => n !== "memory" && n !== "collatz" && n !== last), name = pick[floor(Math.random() * pick.length)];
    try { localStorage.setItem("art", name); } catch (e) {}
    return names.indexOf(name);
  }
  let queue = [], now = asked >= 0 ? asked : anywhere(), old = -1, clock = 0, oldClock = 0, time = 0;
  function next() {
    if (!queue.length) {
      queue = names.map((_, i) => i).filter(i => names[i] !== "memory");
      for (let i = queue.length - 1; i > 0; i--) { const j = floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
      if (queue[0] === now) queue.push(queue.shift());
      if (time < 2 * SCENE) queue = queue.filter(i => i !== now);
    }
    old = now; oldClock = clock; now = asked >= 0 ? asked : queue.shift(); clock = 0;
  }

  // ---------- the cursor leans the drawing and stirs the grains ----------
  let mouse = null, met = false;
  const hand = [0, 0], flow = [0, 0], lean = [0, 0];
  window.addEventListener("pointermove", e => { const b = box(); mouse = e.clientY < b.top || e.clientY > b.bottom ? null : [(2 * (e.clientX - b.left) - b.width) / b.height, 1 - 2 * (e.clientY - b.top) / b.height]; });
  document.documentElement.addEventListener("pointerleave", () => { mouse = null; });
  window.addEventListener("pointerup", e => { if (e.pointerType === "touch") mouse = null; });
  window.addEventListener("click", e => { if (!POST && !e.target.closest("a") && !(old >= 0 && clock < CHANGE * 0.6)) next(); });

  // ---------- the dial: drag the drawing, or the line under it ----------
  const LEAST = 3, MOST = 100, INTRO = [1.6, 5.2, 7.2, 10.2];     // the opening: wait, climb to 100, hold, come back to 3
  let goal = LEAST, dims = DIAL ? LEAST : 0, intro = DIAL && !CALM, touched = 0, wake_up = () => {}, dial = null, words = null;
  const toDims = x => LEAST * Math.pow(MOST / LEAST, clamp(x)), toLine = d => log(d / LEAST) / log(MOST / LEAST);
  const percent = d => { const v = 100 * (1 - Math.pow(0.9, d)); return v < 99 ? v.toFixed(0) : v < 99.9 ? v.toFixed(1) : min(99.99, floor(v * 100) / 100).toFixed(2); };
  function tell(d, from) {
    const n = Math.round(d);
    if (dial) { if (from !== "line") dial.value = 1000 * toLine(d); dial.style.setProperty("--at", 100 * toLine(d) + "%"); dial.setAttribute("aria-valuetext", n + " dimensions, " + percent(n) + "% peel"); }
    if (words && words.dataset.n !== String(n)) {
      words.dataset.n = n; words.innerHTML = "In <b>" + n + "</b> dimensions, <b>" + percent(n) + "%</b> of the orange is peel.";
      if (from !== "page") window.dispatchEvent(new CustomEvent("dial", {detail: n}));
    }
  }
  function turn(d, from) { intro = false; goal = min(MOST, max(LEAST, d)); touched = time; tell(goal, from); wake_up(); }
  if (DIAL && !PLAY) {
    const below = document.createElement("div"); below.className = "dial";
    below.innerHTML = '<p aria-live="off"></p><input type="range" min="0" max="1000" step="1" value="0" aria-label="Number of dimensions">';
    home.after(below); words = below.firstChild; dial = below.lastChild;
    dial.addEventListener("input", () => turn(toDims(dial.value / 1000), "line"));
    dial.addEventListener("keydown", e => { const k = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[e.key]; if (k) { e.preventDefault(); turn(Math.round(goal) + k); } });
    window.addEventListener("dial-set", e => { if (Math.round(goal) !== e.detail || intro) turn(e.detail, "page"); });
    home.style.touchAction = "pan-y"; home.style.cursor = "ew-resize"; home.style.userSelect = "none"; home.style.webkitUserSelect = "none";
    let held = null;
    home.addEventListener("pointerdown", e => { if (e.button) return; held = [e.clientX, toLine(intro ? dims : goal)]; home.setPointerCapture(e.pointerId); e.preventDefault(); });
    home.addEventListener("pointermove", e => { if (held && abs(e.clientX - held[0]) > 2) turn(toDims(held[1] + (e.clientX - held[0]) / min(520, 0.8 * window.innerWidth))); });
    for (const k of ["pointerup", "pointercancel"]) home.addEventListener(k, () => { held = null; });
    tell(LEAST);
  }

  // ---------- games: the reader does something, and the math answers ----------
  const knob = [0, 0, 0, 0], want = [0, 0, 0, 0], pull = [6, 6, 6, 6], view = [0, 0, 1], aim = [0, 0, 1];
  const reach = () => min(0.92 * wide, 2.3);                   // half the width the game may use; half the height is 1
  let game = null, pen = null, paper = null, say = () => {}, buttons = () => {};
  const alive = (extra = 0) => { touched = max(touched, time + extra); wake_up(); };
  const send = () => {                                         // hand the changed numbers to the graphics card
    if (!points) return;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, numbers);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, mineAt / 2048, 2048, 3, gl.RED, gl.FLOAT, mine);
  };
  const labels = () => {                                       // thin lines and small words, drawn on top
    const b = box(), z = window.devicePixelRatio || 1, W = Math.round(b.width * z), H = Math.round(b.height * z);
    if (paper.width !== W || paper.height !== H) { paper.width = W; paper.height = H; }
    pen.setTransform(z, 0, 0, z, 0, 0); pen.clearRect(0, 0, b.width, b.height);
    pen.font = "13.5px " + getComputedStyle(home).fontFamily; pen.textBaseline = "middle";
    if (game.draw) game.draw(x => (x / wide + 1) / 2 * b.width, y => (1 - y) / 2 * b.height, b);
  };
  const spot = e => { const b = box(); return [(2 * (e.clientX - b.left) / b.width - 1) * wide, 1 - 2 * (e.clientY - b.top) / b.height]; };
  const tone = (text, x, y, color, side) => { pen.textAlign = side || "left"; pen.lineWidth = 5; pen.lineJoin = "round"; pen.strokeStyle = "#fff"; pen.strokeText(text, x, y); pen.fillStyle = color; pen.fillText(text, x, y); };
  const rule = (x0, y0, x1, y1, color, dash) => { pen.beginPath(); pen.setLineDash(dash || []); pen.moveTo(x0, y0); pen.lineTo(x1, y1); pen.strokeStyle = color; pen.lineWidth = 1; pen.stroke(); pen.setLineDash([]); };
  const GREY = "#767676", CRIMSON = "#b81221";

  const games = {
    // You are one of the players. The grey crowd has already played 100 flips.
    fortunes() {
      const START = 0.42;
      let n = 0, heads = 0, bet = 1, last = "";
      const wealth = (h, k, b) => Math.exp(h * log(1 + 0.5 * b) + (k - h) * log(1 - 0.4 * b));
      const money = v => v < 0.01 ? "less than a cent" : "$" + (v >= 1000 ? Math.round(v).toLocaleString("en-US") : v.toFixed(2));
      const others = () => { const f = parts[2][0]; return range(FATES, k => wealth(f[k * (FLIPS + 2) + 100], 100, bet)); };
      const flip = k => {
        for (; k > 0 && n < 100; k--) { const up = Math.random() < 0.5; heads += up ? 1 : 0; last = up ? "Heads" : "Tails"; mine[++n] = heads; }
        for (let j = n + 1; j < 103; j++) mine[j] = heads;
        send(); want[0] = n; pull[0] = 5; alive(1); talk();
      };
      const fresh = () => { n = heads = 0; bet = 1; mine.fill(0); send(); want[0] = knob[0] = 0; want[1] = 1; want[2] = 0.075; alive(1); talk(); };
      const less = () => { bet = bet === 1 ? 0.25 : 1; want[1] = bet; want[2] = bet === 1 ? 0.075 : 0.2; pull[1] = pull[2] = 2.2; alive(3); talk(); };
      function talk() {
        const v = wealth(heads, n, bet);
        if (n === 0) say("You have <b>$1</b>, and you bet it all every time. Heads adds 50%, tails takes 40%. The grey lines are 420 people who already played.");
        else if (n < 100) say(last + ". After <b>" + n + "</b> flip" + (n > 1 ? "s" : "") + ", you have <b>" + money(v) + "</b>.");
        else {
          const all = others(), lost = all.filter(x => x < 1).length;
          say(bet === 1
            ? "You finished with <b>" + money(v) + "</b>. Of the 420 others, <b>" + lost + "</b> lost money too, even though the average payout is <b>$131.50</b>.".replace(" too", v < 1 ? " too" : "")
            : "Exactly the same flips, but betting only 25% each time: <b>" + money(v) + "</b>. Now just <b>" + lost + "</b> of the 420 others lost money.");
        }
        buttons(n === 0 ? [["Flip", () => flip(1)], ["Flip all 100", () => flip(100)]]
          : n < 100 ? [["Flip", () => flip(1)], ["Flip 10", () => flip(10)], ["Flip the rest", () => flip(100)]]
          : [[bet === 1 ? "Same flips, bet only 25%" : "Same flips, bet everything", less], ["Play again", fresh]]);
      }
      return {
        ready() { knob[1] = want[1] = 1; knob[2] = want[2] = 0.075; knob[3] = want[3] = START; talk(); },
        draw(X, Y) {
          const R = reach();
          for (const [v, name] of [[100, "$100"], [1, "$1"], [0.01, "1¢"]]) { const y = knob[3] + log(v) * knob[2]; if (y < 0.95 && y > -0.95) { rule(X(-R), Y(y), X(R), Y(y), v === 1 ? "#999" : "#ddd", v === 1 ? [4, 4] : []); tone(name, X(-R), Y(y) - 11, GREY); } }
        }
      };
    },

    // Place 25 dots at random. Then see how far each one is from its nearest neighbour.
    dice() {
      const N = 25, TOP = 0.86;
      let dots = [], real = false, verdict = "";
      const half = () => min(reach(), 1.62);
      const nearest = p => p.map((a, i) => { let b = Infinity, k = 0; p.forEach((c, j) => { const d = Math.hypot(a[0] - c[0], a[1] - c[1]); if (j !== i && d < b) { b = d; k = j; } }); return [b, k]; });
      const spread = p => nearest(p).reduce((s, v) => s + v[0], 0) / p.length;
      const chance = () => range(N, () => [(2 * Math.random() - 1) * (half() - 0.04), (2 * Math.random() - 1) * (TOP - 0.04)]);
      const store = (p, at) => { p.forEach((a, j) => { mine[4 * j + at] = a[0]; mine[4 * j + at + 1] = a[1]; }); if (p.length === N) nearest(p).forEach((v, j) => { mine[100 + 2 * j + at / 2] = v[1]; }); };
      const luck = () => { store(chance(), 2); send(); };
      const fresh = () => { dots = []; real = false; knob[0] = want[0] = 0; knob[1] = want[1] = 0; knob[2] = want[2] = 0; alive(1); talk(); };
      const swap = () => { real = !real; if (real) luck(); want[1] = real ? 1 : 0; pull[1] = 2.6; alive(3); talk(); };
      function judge() {
        const d = spread(dots), tries = 3000; let below = 0;
        for (let k = 0; k < tries; k++) if (spread(chance()) < d) below++;
        const p = 100 * below / tries, w = p > 99 ? "more than 99" : p < 1 ? "1" : Math.round(p);
        verdict = p >= 90 ? "<b>Too even.</b> <b>" + (p > 99 ? "Over 99" : w) + "%</b> of truly random sets are clumpier than yours. The red threads show each dot's nearest neighbor."
          : p > 10 ? "<b>Not bad!</b> Yours could pass for random. <b>" + w + "%</b> of truly random sets are clumpier."
          : "<b>Too clumpy.</b> Only <b>" + w + "%</b> of truly random sets are clumpier than yours.";
      }
      function talk() {
        if (dots.length < N) say(dots.length ? "<b>" + (N - dots.length) + "</b> to go." : "Tap or click in the box <b>25 times</b>. Try to be as random as you can.");
        else say(real ? "This is what real randomness looks like. Some dots almost touch, and there are big empty gaps." : verdict);
        buttons(dots.length < N ? (dots.length ? [["Start over", fresh]] : []) : real ? [["Show mine again", swap], ["Another random set", () => { luck(); alive(2); }], ["Try again", fresh]] : [["Show me real randomness", swap], ["Try again", fresh]]);
      }
      home.addEventListener("click", e => {
        if (dots.length >= N) return;
        const [x, y] = spot(e), w = half();
        if (abs(x) > w || abs(y) > TOP) return;
        dots.push([max(-w + 0.04, min(w - 0.04, x)), max(-TOP + 0.04, min(TOP - 0.04, y))]);
        store(dots, 0); store(dots, 2); want[0] = knob[0] = dots.length;
        if (dots.length === N) { judge(); want[2] = 1; pull[2] = 1.5; }
        send(); alive(1); talk();
      });
      home.style.cursor = "crosshair"; home.style.touchAction = "manipulation";
      return {ready: talk, draw(X, Y) { const w = half(); pen.strokeStyle = "#ccc"; pen.lineWidth = 1; pen.strokeRect(X(-w), Y(TOP), X(w) - X(-w), Y(-TOP) - Y(TOP)); }};
    },

    // Type any number and watch its path run down the tree.
    collatz() {
      const field = document.createElement("input");
      field.type = "text"; field.inputMode = "numeric"; field.maxLength = 19; field.setAttribute("aria-label", "Your number"); field.value = "27";
      let shown = "";
      const go = (text, quiet) => {
        const digits = String(text).replace(/\D/g, "").replace(/^0+/, "").slice(0, 15);
        if (!digits) { say("Type any whole number, like your birthday."); return; }
        if (digits === shown) return;
        shown = digits;
        let n = BigInt(digits), top = n; const odds = [n % 2n === 1n];
        while (n !== 1n) { n = n % 2n ? 3n * n + 1n : n / 2n; if (n > top) top = n; odds.push(n % 2n === 1n); }
        const steps = odds.length - 1, all = game.route(odds), some = all.slice(max(0, all.length - 3000));
        mine.fill(0); some.forEach((p, k) => { mine[2 * k] = p[0]; mine[2 * k + 1] = p[1]; });
        if (some.length === 1) { mine[2] = mine[0]; mine[3] = mine[1]; }
        want[0] = knob[0] = max(0.001, some.length - 1 - 0.001); knob[1] = 0; want[1] = 1; pull[1] = 2.2;
        const ax = 0.97 * reach(), ay = 0.86 * room; let x0 = -ax, x1 = ax, y0 = -ay, y1 = ay;       // step back if the path leaves the picture
        for (const [x, y] of some) { x0 = min(x0, x * ax); x1 = max(x1, x * ax); y0 = min(y0, y * ay); y1 = max(y1, y * ay); }
        aim[0] = (x0 + x1) / 2; aim[1] = (y0 + y1) / 2; aim[2] = min(1, 1.94 * wide / (x1 - x0), 1.86 / max(1.86, y1 - y0));
        send(); alive(3);
        const C = v => BigInt(v).toLocaleString("en-US");
        say("<b>" + C(digits) + "</b> " + (steps ? "takes <b>" + steps.toLocaleString("en-US") + "</b> step" + (steps > 1 ? "s" : "") + " to reach 1" + (top > BigInt(digits) ? ", and climbs as high as <b>" + C(top) + "</b>." : ", and never goes up.") : "is already there."));
        if (!quiet && digits.length < 8) window.dispatchEvent(new CustomEvent("dial", {detail: +digits}));
      };
      field.addEventListener("input", () => { const c = field.value.replace(/[^\d,]/g, ""); if (c !== field.value) field.value = c; go(field.value); });
      window.addEventListener("dial-set", e => { if (String(e.detail) !== shown) { field.value = e.detail; go(e.detail, true); } });
      return {
        ready() {
          game.route = ideas[1].route;
          buttons([field, ["Surprise me", () => { const v = 2 + floor(Math.random() * 99998); field.value = v; go(v); }]]);
          go(27, true);
        }
      };
    },

    // Hold to pull every measurement toward the middle. Let go when the hairs look shortest.
    stein() {
      let A = 0, B = 0, C = 0, holding = false, done = false, k = 1;
      const miss = v => v * v * A - 2 * v * B + C, cut = v => 100 * (1 - miss(v) / miss(1));
      const down = e => { if (e.button) return; e.preventDefault(); if (e.target.setPointerCapture) e.target.setPointerCapture(e.pointerId); press(); };
      const press = () => { if (holding) return; holding = true; done = false; k = 1; knob[0] = want[0] = 1; alive(1); say("Pulling them in. Let go when the hairs look <b>shortest</b>."); };
      const release = () => {
        if (!holding) return;
        holding = false;
        if (k > 0.96) { want[0] = 1; alive(1); intro(); return; }
        done = true;
        const mineCut = cut(k), best = cut(B / A), theirs = cut(keep), W = v => (v < 0 ? "<b>added " + Math.round(-v) + "%</b> to" : "cut <b>" + Math.round(v) + "%</b> off");
        say("You " + W(mineCut) + " the total error. The best possible was <b>" + Math.round(best) + "%</b>. James–Stein gets <b>" + Math.round(theirs) + "%</b>, without ever seeing the red ring.");
        keys(); alive(1);
      };
      const intro = () => { say("The red ring is the truth, and each hair is one measurement’s mistake. <b>Press and hold</b> to pull every measurement toward the middle."); keys(); };
      const hold = document.createElement("button"); hold.type = "button"; hold.textContent = "Press and hold"; hold.style.touchAction = "none"; hold.style.userSelect = hold.style.webkitUserSelect = "none";
      const keys = () => { hold.textContent = done ? "Try again (hold)" : "Press and hold"; buttons(done ? [hold, ["Show James–Stein", () => { want[0] = keep; pull[0] = 3; alive(2); say("James–Stein stops here, at <b>" + Math.round(100 * keep) + "%</b> of the way out. It works that out from the measurements alone."); }]] : [hold]); };
      for (const el of [hold, home]) {
        el.addEventListener("pointerdown", down); el.addEventListener("contextmenu", e => e.preventDefault());
        for (const n of ["pointerup", "pointercancel"]) el.addEventListener(n, release);
      }
      hold.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) press(); } });
      hold.addEventListener("keyup", release); hold.addEventListener("blur", release);
      home.style.cursor = "pointer"; home.style.touchAction = "pan-y"; home.style.userSelect = home.style.webkitUserSelect = "none";
      return {
        ready() {
          const e = parts[7][0];
          for (let i = 0; i < HAIRS; i++) { const a = 2 * PI * i / HAIRS, t = [0.8 * cos(a), 0.8 * sin(a), 0]; for (let j = 0; j < 3; j++) { const x = t[j] + e[3 * i + j]; A += x * x; B += x * t[j]; C += t[j] * t[j]; } }
          knob[0] = want[0] = 1; pull[0] = 14; intro();
        },
        tick(dt) { if (holding) { k = max(0, k - 0.125 * dt); want[0] = k; pull[0] = 14; touched = time; } }
      };
    },

    // Draw the pattern you think is behind the dots. Then see the real one.
    overfit() {
      const N = 12, HIGH = 0.56;
      let xs, ys, line, truth, wild, done = false, drawing = false, before = null;
      const X0 = i => 2 * i / (GRID - 1) - 1, column = x => max(0, min(GRID - 1, Math.round((x / reach() + 1) / 2 * (GRID - 1))));
      const typical = (a, b) => { let s = 0, n = 0; for (let i = column(xs[0] * reach()); i <= column(xs[N - 1] * reach()); i++) { s += (a[i] - b[i]) ** 2; n++; } return sqrt(s / n); };
      const fresh = () => {
        const p = range(3, () => 2 * PI * Math.random()), a = [0.35, 0.75, 0.4].map(v => v * (0.7 + 0.6 * Math.random())), raw = x => a[0] * sin(1.5 * x + p[0]) + a[1] * sin(3.1 * x + p[1]) + a[2] * sin(4.6 * x + p[2]);
        const v = range(GRID, i => raw(X0(i))), lo = min(...v), hi = max(...v), f = x => (raw(x) - (lo + hi) / 2) / (hi - lo) * 2.1;
        xs = range(N, i => -0.94 + 1.88 * (i + 0.5 + 0.55 * (Math.random() - 0.5)) / N); ys = xs.map(x => f(x) + 0.24 * gauss());
        truth = range(GRID, i => f(X0(i)));
        wild = range(GRID, i => { const x = X0(i); let s = 0; for (let j = 0; j < N; j++) { let l = ys[j]; for (let k = 0; k < N; k++) if (k !== j) l *= (x - xs[k]) / (xs[j] - xs[k]); s += l; } return s; });   // the one polynomial through all 12 dots
        line = new Array(GRID).fill(null); done = false; before = null;
        truth.forEach((y, i) => { mine[i] = y; }); wild.forEach((y, i) => { mine[GRID + i] = max(-9, min(9, y)); });
        send(); knob[1] = want[1] = 0; knob[2] = want[2] = 0; alive(1);
        say("Something real made these 12 dots, plus some random noise. <b>Draw the curve</b> you think is behind them, from left to right."); buttons([]);
      };
      const finish = () => {
        const a = column(xs[0] * reach()), b = column(xs[N - 1] * reach()); let have = 0;
        for (let i = a; i <= b; i++) if (line[i] !== null) have++;
        if (have < 0.85 * (b - a + 1)) { say("Keep going until your curve reaches <b>both ends</b> of the dots."); buttons([["Clear", () => { line.fill(null); alive(0.5); }]]); return; }
        const known = line.map((y, i) => y === null ? null : i).filter(i => i !== null);
        line = line.map((y, i) => { if (y !== null) return y; const l = known.filter(k => k < i).pop(), h = known.find(k => k > i); return l === undefined ? (i >= a ? line[h] : null) : h === undefined ? (i <= b ? line[l] : null) : line[l] + (line[h] - line[l]) * (i - l) / (h - l); });
        done = true; want[1] = 1; pull[1] = 2; alive(3);
        say("Red is the truth. Your curve is typically off by <b>" + typical(line, truth).toFixed(2) + "</b>. How does a curve that hits <b>every dot</b> do?");
        buttons([["Hit every dot", () => { want[2] = 1; pull[2] = 2; alive(3); const w = typical(wild, truth), m = typical(line, truth); say("The grey curve goes through all 12 dots and is typically off by <b>" + w.toFixed(w < 10 ? 2 : 0) + "</b>. Yours was off by <b>" + m.toFixed(2) + "</b>." + (m < w ? " You ignored the noise. It didn't." : "")); buttons([["New dots", fresh]]); }], ["New dots", fresh]]);
      };
      const mark = e => {
        const [x, y] = spot(e), i = column(x), v = max(-1.7, min(1.7, y / HIGH));
        if (before && before[0] !== i) { const [j, w] = before, s = i > j ? 1 : -1; for (let k = j; k !== i; k += s) line[k] = w + (v - w) * (k - j) / (i - j); }
        line[i] = v; before = [i, v]; alive(0.5);
      };
      home.addEventListener("pointerdown", e => { if (e.button || done) return; e.preventDefault(); home.setPointerCapture(e.pointerId); drawing = true; before = null; mark(e); });
      home.addEventListener("pointermove", e => { if (drawing) for (const p of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) mark(p); });
      for (const n of ["pointerup", "pointercancel"]) home.addEventListener(n, () => { if (drawing) { drawing = false; finish(); } });
      home.style.cursor = "crosshair"; home.style.touchAction = "none"; home.style.userSelect = home.style.webkitUserSelect = "none";
      return {
        ready: fresh,
        draw(X, Y) {
          const R = reach();
          pen.beginPath(); let up = true;
          line.forEach((y, i) => { if (y === null) { up = true; return; } pen[up ? "moveTo" : "lineTo"](X(X0(i) * R), Y(y * HIGH)); up = false; });
          pen.strokeStyle = "#111"; pen.lineWidth = 3; pen.lineCap = pen.lineJoin = "round"; pen.stroke();
          xs.forEach((x, i) => { pen.beginPath(); pen.arc(X(x * R), Y(ys[i] * HIGH), 5, 0, 2 * PI); pen.fillStyle = "#fff"; pen.fill(); pen.lineWidth = 1.7; pen.strokeStyle = "#111"; pen.stroke(); });
        }
      };
    },

    // 2,016 switches that remember pictures. Draw on one and let go, and it repairs itself.
    memory() {
      const W = 56, H = 36, N = W * H, CELL = 0.0495, REAL = 5, MOST = 455;
      const store = new Int8Array(MOST * N), state = new Int8Array(N), match = new Float64Array(MOST), shade = new Float32Array(2 * N);
      let P = REAL, which = 0, drawing = false, running = false, quiet = 0, wait = 0, debt = 0, broken = 0, spare = [], last = null, pushed = false;
      const pictures = [
        (x, y) => { const d = Math.hypot(x, y); return d < 16.5 && !(Math.hypot(abs(x) - 6, y + 4.5) < 2.6) && !(abs(Math.hypot(x, y - 0.5) - 9.5) < 1.5 && y > 3.5); },          // a face
        (x, y) => { const u = x / 14, v = -(y - 1.5) / 14; return (u * u + v * v - 0.62) ** 3 - 1.1 * u * u * v * v * v < 0 || abs(x) > 24.5 || abs(y) > 15.5; },          // a heart in a frame
        (x, y) => sin(0.62 * y + 2.2 * sin(0.17 * x)) > 0,                                                                    // waves
        (x, y) => sin(0.58 * Math.hypot(x, y) + Math.atan2(y, x)) > 0,                                                          // a spiral
        (x, y) => (Math.floor((x + 28) / 8) + Math.floor((y + 18) / 9)) % 2 === 0                                              // a chessboard
      ];
      const right = () => { let n = 0; for (let i = 0; i < N; i++) if (state[i] === store[which * N + i]) n++; return n; };
      const compare = () => { for (let k = 0; k < P; k++) { let v = 0; const o = k * N; for (let i = 0; i < N; i++) v += store[o + i] * state[i]; match[k] = v; } };
      const put = (i, v) => { if (state[i] === v) return false; state[i] = v; for (let k = 0; k < P; k++) match[k] += 2 * v * store[k * N + i]; return true; };
      const vote = i => { let h = -P * state[i]; for (let k = 0; k < P; k++) h += store[k * N + i] * match[k]; return h; };       // every other switch votes, weighted by how often they agreed
      const settle = () => { let n = 0; for (let j = 0; j < 220; j++) { const i = floor(Math.random() * N), h = vote(i); if (h !== 0 && put(i, h > 0 ? 1 : -1)) n++; } return n; };
      const percent = () => { const v = 100 * right() / N; return v === 100 ? "100" : v > 99 ? min(99.9, v).toFixed(1) : v.toFixed(0); };
      const go = after => { running = true; quiet = 0; wait = after; broken = N - right(); };
      const load = k => { which = k; for (let i = 0; i < N; i++) state[i] = store[k * N + i]; compare(); };
      const next = () => { load((which + 1) % REAL); pushed = false; alive(1); if (P > REAL) { go(0.6); talk("busy"); } else { running = false; talk("start"); } };
      const wreck = () => { for (let i = 0; i < N; i++) if (Math.random() < 0.33) put(i, -state[i]); go(1.1); pushed = false; talk("busy"); };
      const more = () => { P = min(MOST, P + 75); compare(); go(0.3); pushed = true; talk("busy"); };
      const forget = () => { P = REAL; load(which); go(0.2); pushed = false; talk("start"); };
      const count = () => P.toLocaleString("en-US");
      function talk(mood) {
        if (mood === "start") say(P === REAL ? which ? "The same switches remember this one too. <b>Draw all over it</b>, then let go." : "These 2,016 switches remember <b>five</b> pictures. This is one of them. <b>Draw all over it</b>, then let go." : "Still storing <b>" + count() + "</b> memories. Draw on this one, or add more.");
        if (mood === "draw") say("Red is wrong. Make a mess, then let go.");
        if (mood === "busy") say(pushed ? "Now it’s storing <b>" + count() + "</b> memories." : "No one is helping it. Each switch just listens to the others.");
        if (mood === "done") {
          const n = right(), bad = n / N < 0.9;
          say(bad ? "<b>It broke.</b> With <b>" + count() + "</b> memories, only <b>" + percent() + "%</b> of the switches are right, and coin flips would get 50%. The breaking point is about 278."
            : pushed ? "<b>" + count() + "</b> memories stored, and the picture is still <b>" + percent() + "%</b> right. Keep going."
            : broken ? "It started with <b>" + broken + "</b> wrong switches and ended <b>" + percent() + "%</b> right, all by itself." : "Still <b>" + percent() + "%</b> right.");
          const out = bad || P === MOST;
          buttons([out ? ["Forget the extras", forget] : ["Add 75 memories", more], ["Wreck it", wreck], ["Next picture", next]]);
        }
        if (mood === "start") buttons([["Wreck it", wreck], ["Add 75 memories", more], ["Next picture", next]]);
      }
      const brush = e => {
        const [x, y] = spot(e), at = [x / CELL + W / 2, -y / CELL + H / 2], from = last || at, steps = Math.ceil(Math.hypot(at[0] - from[0], at[1] - from[1])) + 1;
        for (let t = 1; t <= steps; t++) {
          const cx = from[0] + (at[0] - from[0]) * t / steps, cy = from[1] + (at[1] - from[1]) * t / steps;
          for (let j = max(0, floor(cy - 3)); j <= min(H - 1, cy + 3); j++) for (let i = max(0, floor(cx - 3)); i <= min(W - 1, cx + 3); i++) { const k = j * W + i; if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) < 2.4) put(k, -store[which * N + k]); }
        }
        last = at; alive(1);
      };
      home.addEventListener("pointerdown", e => { if (e.button) return; e.preventDefault(); home.setPointerCapture(e.pointerId); drawing = true; running = false; pushed = false; last = null; talk("draw"); brush(e); });
      home.addEventListener("pointermove", e => { if (drawing) for (const p of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) brush(p); });
      for (const n of ["pointerup", "pointercancel"]) home.addEventListener(n, () => { if (drawing) { drawing = false; go(0.5); talk("busy"); } });
      home.style.cursor = "crosshair"; home.style.touchAction = "none"; home.style.userSelect = home.style.webkitUserSelect = "none";
      return {
        ready() {
          pictures.forEach((f, k) => { for (let i = 0; i < N; i++) store[k * N + i] = f(i % W - W / 2 + 0.5, Math.floor(i / W) - H / 2 + 0.5) ? 1 : -1; });
          for (let i = REAL * N; i < MOST * N; i++) store[i] = Math.random() < 0.5 ? 1 : -1;                                     // the extra memories are random patterns, as in the theory
          load(0); talk("start");
          for (let i = 0; i < N; i++) shade[i] = state[i] > 0 ? 1 : 0;
          mine.set(shade); 
        },
        tick(dt) {
          if (running) {
            touched = time;
            if (wait > 0) wait -= dt;
            else for (debt += dt; debt > 0.045; debt -= 0.045) { quiet = settle() ? 0 : quiet + 1; if (quiet > 22) { running = false; debt = 0; touched = time; talk("done"); break; } }
          }
          const f = 1 - Math.exp(-14 * dt), goal = which * N;
          for (let i = 0; i < N; i++) {
            const on = state[i] > 0, wrong = state[i] !== store[goal + i];
            shade[i] += ((on ? 1 : wrong ? 0.22 : 0) - shade[i]) * f; shade[N + i] += ((wrong ? 1 : 0) - shade[N + i]) * f;
          }
          mine.set(shade); send();
        }
      };
    },

    // The strength of all 456 patterns in five years of S&P 500 returns, real and shuffled.
    strings() {
      const real = [0.044, 0.044, 0.045, 0.048, 0.049, 0.051, 0.052, 0.053, 0.054, 0.056, 0.057, 0.057, 0.059, 0.06, 0.061, 0.062, 0.063, 0.064, 0.065, 0.066, 0.067, 0.067, 0.069, 0.07, 0.071, 0.072, 0.073, 0.074, 0.075, 0.076, 0.077, 0.079, 0.08, 0.08, 0.081, 0.082, 0.084, 0.084, 0.085, 0.086, 0.088, 0.088, 0.089, 0.089, 0.091, 0.092, 0.092, 0.094, 0.095, 0.096, 0.097, 0.098, 0.099, 0.101, 0.102, 0.103, 0.103, 0.104, 0.106, 0.107, 0.107, 0.108, 0.11, 0.111, 0.112, 0.112, 0.114, 0.116, 0.117, 0.118, 0.12, 0.121, 0.122, 0.123, 0.123, 0.124, 0.125, 0.127, 0.127, 0.128, 0.129, 0.13, 0.131, 0.132, 0.133, 0.134, 0.136, 0.138, 0.139, 0.14, 0.14, 0.142, 0.143, 0.144, 0.145, 0.146, 0.146, 0.148, 0.15, 0.152, 0.154, 0.155, 0.156, 0.157, 0.158, 0.159, 0.16, 0.162, 0.163, 0.164, 0.166, 0.167, 0.168, 0.169, 0.171, 0.172, 0.174, 0.174, 0.177, 0.177, 0.178, 0.18, 0.18, 0.181, 0.183, 0.185, 0.187, 0.187, 0.189, 0.19, 0.192, 0.194, 0.196, 0.197, 0.198, 0.2, 0.202, 0.204, 0.205, 0.206, 0.207, 0.209, 0.211, 0.212, 0.214, 0.215, 0.215, 0.219, 0.221, 0.222, 0.224, 0.226, 0.227, 0.229, 0.232, 0.232, 0.234, 0.235, 0.237, 0.237, 0.241, 0.242, 0.242, 0.245, 0.246, 0.247, 0.251, 0.251, 0.254, 0.255, 0.256, 0.258, 0.261, 0.262, 0.264, 0.265, 0.267, 0.269, 0.27, 0.272, 0.274, 0.276, 0.277, 0.279, 0.282, 0.284, 0.285, 0.286, 0.289, 0.291, 0.292, 0.294, 0.296, 0.298, 0.301, 0.303, 0.304, 0.308, 0.309, 0.311, 0.312, 0.314, 0.317, 0.32, 0.324, 0.325, 0.325, 0.327, 0.329, 0.331, 0.334, 0.336, 0.337, 0.339, 0.34, 0.346, 0.347, 0.348, 0.35, 0.351, 0.352, 0.359, 0.361, 0.365, 0.368, 0.369, 0.373, 0.375, 0.377, 0.381, 0.382, 0.383, 0.387, 0.387, 0.389, 0.39, 0.392, 0.395, 0.397, 0.4, 0.402, 0.405, 0.409, 0.411, 0.415, 0.418, 0.419, 0.424, 0.425, 0.429, 0.432, 0.434, 0.434, 0.437, 0.441, 0.446, 0.448, 0.45, 0.454, 0.455, 0.457, 0.46, 0.461, 0.467, 0.467, 0.473, 0.476, 0.477, 0.481, 0.482, 0.485, 0.487, 0.492, 0.493, 0.494, 0.499, 0.503, 0.504, 0.509, 0.511, 0.517, 0.518, 0.521, 0.523, 0.526, 0.531, 0.532, 0.534, 0.536, 0.542, 0.549, 0.551, 0.553, 0.557, 0.561, 0.564, 0.567, 0.569, 0.57, 0.576, 0.579, 0.582, 0.59, 0.593, 0.596, 0.599, 0.602, 0.61, 0.615, 0.618, 0.62, 0.623, 0.627, 0.632, 0.636, 0.641, 0.644, 0.652, 0.654, 0.656, 0.664, 0.666, 0.669, 0.673, 0.677, 0.68, 0.683, 0.688, 0.694, 0.698, 0.707, 0.712, 0.715, 0.716, 0.721, 0.726, 0.732, 0.739, 0.743, 0.748, 0.749, 0.758, 0.76, 0.763, 0.773, 0.775, 0.777, 0.786, 0.79, 0.796, 0.801, 0.806, 0.813, 0.818, 0.826, 0.829, 0.842, 0.843, 0.844, 0.85, 0.861, 0.866, 0.871, 0.874, 0.882, 0.887, 0.892, 0.898, 0.908, 0.923, 0.932, 0.939, 0.945, 0.948, 0.955, 0.963, 0.968, 0.975, 0.986, 0.994, 1, 1.01, 1.024, 1.025, 1.035, 1.045, 1.06, 1.062, 1.077, 1.086, 1.096, 1.103, 1.115, 1.12, 1.146, 1.154, 1.158, 1.168, 1.18, 1.192, 1.2, 1.218, 1.224, 1.237, 1.25, 1.262, 1.282, 1.288, 1.291, 1.304, 1.329, 1.344, 1.353, 1.384, 1.409, 1.417, 1.433, 1.461, 1.463, 1.485, 1.506, 1.526, 1.537, 1.556, 1.58, 1.624, 1.644, 1.66, 1.744, 1.776, 1.83, 1.887, 1.979, 2.006, 2.055, 2.133, 2.141, 2.196, 2.206, 2.313, 2.416, 2.439, 2.708, 3.068, 3.095, 3.355, 3.572, 4.144, 4.706, 5.629, 6.244, 7.114, 8.459, 13.032, 25.61, 138.437];
      const shuffled = [0.157, 0.165, 0.172, 0.174, 0.183, 0.186, 0.19, 0.192, 0.196, 0.198, 0.201, 0.206, 0.207, 0.209, 0.216, 0.217, 0.219, 0.22, 0.222, 0.224, 0.229, 0.231, 0.233, 0.238, 0.241, 0.244, 0.247, 0.25, 0.253, 0.257, 0.259, 0.262, 0.265, 0.267, 0.272, 0.274, 0.276, 0.276, 0.28, 0.283, 0.286, 0.29, 0.291, 0.293, 0.295, 0.298, 0.301, 0.306, 0.306, 0.314, 0.314, 0.315, 0.316, 0.32, 0.322, 0.325, 0.326, 0.33, 0.332, 0.333, 0.335, 0.339, 0.344, 0.344, 0.347, 0.35, 0.356, 0.359, 0.361, 0.365, 0.368, 0.369, 0.37, 0.374, 0.377, 0.38, 0.382, 0.386, 0.387, 0.391, 0.393, 0.397, 0.399, 0.4, 0.402, 0.405, 0.408, 0.411, 0.414, 0.417, 0.42, 0.421, 0.425, 0.427, 0.433, 0.438, 0.439, 0.44, 0.442, 0.445, 0.451, 0.456, 0.457, 0.462, 0.465, 0.468, 0.47, 0.472, 0.474, 0.479, 0.481, 0.482, 0.485, 0.488, 0.492, 0.495, 0.495, 0.503, 0.504, 0.504, 0.511, 0.513, 0.515, 0.518, 0.521, 0.523, 0.525, 0.528, 0.53, 0.535, 0.537, 0.54, 0.544, 0.549, 0.555, 0.556, 0.561, 0.563, 0.565, 0.569, 0.57, 0.575, 0.577, 0.58, 0.582, 0.585, 0.585, 0.59, 0.593, 0.597, 0.6, 0.603, 0.603, 0.61, 0.614, 0.616, 0.618, 0.623, 0.627, 0.628, 0.631, 0.632, 0.638, 0.641, 0.65, 0.652, 0.653, 0.655, 0.657, 0.66, 0.662, 0.667, 0.671, 0.673, 0.681, 0.686, 0.692, 0.693, 0.694, 0.696, 0.698, 0.701, 0.702, 0.711, 0.716, 0.723, 0.726, 0.727, 0.73, 0.732, 0.736, 0.737, 0.74, 0.75, 0.752, 0.754, 0.759, 0.762, 0.764, 0.766, 0.767, 0.774, 0.78, 0.785, 0.787, 0.79, 0.794, 0.797, 0.801, 0.803, 0.81, 0.815, 0.82, 0.822, 0.826, 0.832, 0.834, 0.839, 0.846, 0.85, 0.852, 0.855, 0.86, 0.864, 0.869, 0.87, 0.877, 0.879, 0.882, 0.884, 0.888, 0.893, 0.895, 0.902, 0.904, 0.907, 0.91, 0.913, 0.918, 0.922, 0.927, 0.93, 0.938, 0.941, 0.945, 0.946, 0.951, 0.957, 0.959, 0.963, 0.972, 0.98, 0.982, 0.985, 0.988, 0.99, 0.998, 1.005, 1.009, 1.012, 1.014, 1.021, 1.026, 1.028, 1.03, 1.037, 1.039, 1.047, 1.049, 1.059, 1.06, 1.062, 1.07, 1.072, 1.078, 1.084, 1.085, 1.092, 1.1, 1.101, 1.104, 1.108, 1.115, 1.119, 1.123, 1.131, 1.135, 1.138, 1.142, 1.145, 1.147, 1.152, 1.157, 1.159, 1.169, 1.172, 1.179, 1.183, 1.191, 1.195, 1.198, 1.204, 1.209, 1.214, 1.221, 1.229, 1.23, 1.236, 1.244, 1.253, 1.258, 1.26, 1.266, 1.275, 1.279, 1.282, 1.289, 1.29, 1.294, 1.301, 1.308, 1.312, 1.32, 1.327, 1.332, 1.337, 1.346, 1.351, 1.356, 1.362, 1.363, 1.368, 1.374, 1.38, 1.387, 1.395, 1.399, 1.404, 1.409, 1.415, 1.421, 1.428, 1.432, 1.437, 1.445, 1.448, 1.457, 1.465, 1.471, 1.48, 1.483, 1.486, 1.494, 1.504, 1.506, 1.51, 1.512, 1.518, 1.527, 1.533, 1.541, 1.546, 1.552, 1.555, 1.57, 1.576, 1.58, 1.588, 1.591, 1.595, 1.607, 1.613, 1.62, 1.626, 1.63, 1.639, 1.653, 1.655, 1.662, 1.664, 1.676, 1.68, 1.691, 1.7, 1.714, 1.723, 1.732, 1.733, 1.738, 1.745, 1.753, 1.761, 1.77, 1.773, 1.787, 1.792, 1.797, 1.802, 1.81, 1.819, 1.838, 1.852, 1.854, 1.858, 1.864, 1.871, 1.877, 1.889, 1.898, 1.904, 1.922, 1.931, 1.939, 1.956, 1.96, 1.967, 1.97, 1.978, 2.001, 2.002, 2.012, 2.027, 2.035, 2.038, 2.051, 2.063, 2.071, 2.098, 2.101, 2.104, 2.126, 2.129, 2.142, 2.149, 2.158, 2.168, 2.175, 2.188, 2.201, 2.219, 2.242, 2.251, 2.256, 2.281, 2.298, 2.324, 2.331, 2.371, 2.38, 2.387, 2.397, 2.407, 2.445, 2.466, 2.507, 2.525];
      let mixed = false;
      const set = (m, quiet) => {
        mixed = m; want[0] = m ? 1 : 0; pull[0] = 1.7; alive(4);
        say(m ? "Same returns, but each stock’s days are shuffled. <b>None</b> of the patterns rise above the line." : "Each string is one pattern in 456 real stocks, and higher means stronger. <b>14</b> of them rise above anything luck can do.");
        buttons([[m ? "Put the days back" : "Shuffle every stock’s days", () => set(!mixed)]]);
        if (!quiet) window.dispatchEvent(new CustomEvent("dial", {detail: m ? "Shuffled" : "Real"}));
      };
      window.addEventListener("dial-set", e => { if ((e.detail === "Shuffled") !== mixed) set(!mixed, true); });
      return {
        ready() { real.forEach((v, k) => { mine[k] = Math.log10(v); mine[456 + k] = Math.log10(shuffled[k]); }); set(false, true); },
        draw(X, Y, b) { const y = (Math.log10(2.57) + 1.4) / 3.55 * 1.72 - 0.87 + 0.012, R = reach(); rule(0, Y(y), b.width, Y(y), "#111", [4, 4]); tone("the most luck can do", X(-R), Y(y) - 12, "#111"); }
      };
    }
  };
  if (PLAY) {
    paper = document.createElement("canvas"); paper.setAttribute("aria-hidden", "true"); paper.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
    home.append(paper); pen = paper.getContext("2d");
    const below = document.createElement("div"); below.className = "dial game";
    below.innerHTML = '<p aria-live="polite"></p><div class="keys"></div>';
    home.after(below);
    say = html => { below.firstChild.innerHTML = html; };
    buttons = list => {
      const old = [...below.lastChild.children], next = list.map(b => { if (!Array.isArray(b)) return b; const el = document.createElement("button"); el.type = "button"; el.textContent = b[0]; el.addEventListener("click", b[1]); return el; });
      const had = old.indexOf(document.activeElement);
      if (next.length === old.length && next.every((el, i) => el === old[i])) return;
      below.lastChild.replaceChildren(...next); if (had >= 0 && next[had]) next[had].focus({preventScroll: true});
    };
    game = games[PLAY](); touched = 3;
  }

  let points, darkroom, clean;
  function step(dt) {
    time += dt; if (!DIAL) clock += dt; oldClock += dt;
    if (DIAL) {
      if (intro) {
        const x = time < INTRO[2] ? smooth((time - INTRO[0]) / (INTRO[1] - INTRO[0])) : 1 - smooth((time - INTRO[2]) / (INTRO[3] - INTRO[2]));
        dims = goal = toDims(x); tell(dims); touched = time;
        if (time > INTRO[3]) { intro = false; goal = LEAST; }
      } else dims *= Math.pow(goal / dims, 1 - Math.exp(-9 * dt));
    }
    if (game) {
      if (game.tick) game.tick(dt);
      for (let k = 0; k < 4; k++) knob[k] += (want[k] - knob[k]) * (1 - Math.exp(-pull[k] * dt));
      for (let k = 0; k < 3; k++) view[k] += (aim[k] - view[k]) * (1 - Math.exp(-5 * dt));
    }
    if (clock > SCENE) next();
    if (old >= 0 && clock > CHANGE) old = -1;
    if (DIAL) mouse = null;
    if (dt) for (let a = 0; a < 2; a++) {
      const was = hand[a];
      if (mouse) hand[a] = met ? was + (mouse[a] - was) * (1 - Math.exp(-9 * dt)) : mouse[a];
      const speed = max(-3, min(3, mouse && met ? (hand[a] - was) / dt : 0));
      flow[a] += (0.17 * speed - flow[a]) * (1 - Math.exp(-(Math.abs(speed) > 0.3 ? 7 : 1.6) * dt));      // quick to start, slow to settle
      lean[a] += ((mouse ? max(-1, min(1, mouse[a] / (a ? 1 : wide))) * (a ? -0.22 : 0.34) : 0) - lean[a]) * (1 - Math.exp(-2.6 * dt));
    }
    met = !!mouse;
    const held = dt ? Math.exp(-dt / EXPOSURE) : 0, g = ideas[now].gain;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer); gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND);
    gl.useProgram(clean.p); gl.blendColor(0, 0, 0, held); gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3);      // old light fades
    gl.useProgram(points.p); gl.blendFunc(gl.ONE, gl.ONE);                                                                                 // new light adds up
    const u = points.at;
    gl.uniform1i(u.numbers, 0); gl.uniform2i(u.scene, now, old); gl.uniform2f(u.when, clock / SCENE, min(1, oldClock / SCENE));
    gl.uniform1f(u.dims, dims); gl.uniform1i(u.play, PLAY ? 1 : 0); gl.uniform4fv(u.knob, knob); gl.uniform3fv(u.view, view); gl.uniform1f(u.reach, reach()); gl.uniform1f(u.time, CALM ? 0 : time); gl.uniform1f(u.seconds, clock); gl.uniform1f(u.change, CHANGE); gl.uniform1f(u.wide, wide); gl.uniform1f(u.room, room); gl.uniform1f(u.high, canvas.height); gl.uniform1f(u.count, grains);
    gl.uniform1f(u.mass, DARK * max(0.3, min(1, wide / 1.55)) * (1 - held) * canvas.height * canvas.height / grains * (old >= 0 ? ideas[old].gain + (g - ideas[old].gain) * smooth(clock / CHANGE) : g));
    gl.uniform4fv(u.hole, hole); gl.uniform2fv(u.frame, frame); gl.uniform4f(u.stir, hand[0], hand[1], flow[0], flow[1]); gl.uniform2f(u.lean, lean[0], lean[1]);
    gl.drawArrays(gl.POINTS, 0, grains);
  }
  const black = (getComputedStyle(home).color.match(/[\d.]+/g) || [17, 17, 17]).map(v => v / 255);
  function show() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.useProgram(darkroom.p);
    gl.uniform1i(darkroom.at.film, 1); gl.uniform3f(darkroom.at.black, black[0], black[1], black[2]); gl.uniform3f(darkroom.at.red, RED[0], RED[1], RED[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (game) labels();
  }

  // ---------- go ----------
  function begin(all) {
    if (game) game.ready();
    if (mine.length) all.set(mine, mineAt);
    const side = max(1, Math.ceil(all.length / 2048)), padded = new Float32Array(2048 * side);
    padded.set(all);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, numbers);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 2048, side, 0, gl.RED, gl.FLOAT, padded);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const luck = new Float32Array(6 * GRAINS);
    for (let i = 0; i < luck.length; i += 6) { luck[i] = Math.random(); luck[i + 1] = Math.random(); luck[i + 2] = gauss(); luck[i + 3] = gauss(); luck[i + 4] = Math.random(); luck[i + 5] = Math.random(); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, luck, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
    points = program(vertex(), drop); darkroom = program(sheet, develop); clean = program(sheet, fade);
    resize();

    if (query.has("t") || (CALM && !DIAL)) {            // one still photograph
      const at = (query.has("t") ? clamp(+query.get("t")) : 0.8) * SCENE;
      const still = () => { resize(); clock = time = max(0, at - 1.5); old = -1; for (let i = 0; i < 60; i++) step(0.025); show(); };
      still(); canvas.style.opacity = 1; window.addEventListener("resize", still);
      return;
    }
    // In a post it plays once, slows down and stays as a still picture. Click the drawing to see it again.
    const REST = 1.5;                                          // seconds it takes to slow to a stop
    let resting = false;
    const settle = () => { resize(); if (resting) { const t = time; if (!DIAL) clock = SCENE - REST - 1.5; time = t - 1.5; for (let i = 0; i < 60; i++) step(0.025); show(); } };
    window.addEventListener("resize", settle);
    if (document.fonts) document.fonts.ready.then(settle);
    if (POST && !DIAL) { home.addEventListener("click", () => { if (resting) { resting = false; clock = 0; before = null; requestAnimationFrame(paint); } }); }
    canvas.style.opacity = 1;
    let before = null, slow = 0, seen = 0;
    let seenNow = true;                                        // rest while scrolled out of sight
    if (window.IntersectionObserver) new IntersectionObserver(list => { seenNow = list[list.length - 1].isIntersecting; }).observe(canvas);
    wake_up = () => { if (resting) { resting = false; before = null; requestAnimationFrame(paint); } };
    requestAnimationFrame(paint);
    function paint(ms) {
      if (!seenNow) { before = null; return void requestAnimationFrame(paint); }
      const gap = before === null ? 16 : ms - before; before = ms;
      if (gap < 200 && ++seen > 20) {                          // too slow for this device? use fewer grains, then fewer pixels
        slow += ((gap > 24 ? 1 : 0) - slow) * 0.04;
        if (slow > 0.6) { slow = 0; seen = -20; if (grains > GRAINS * 0.35) grains = floor(grains * 0.65); else if (sharp > 1) { sharp = max(1, sharp * 0.75); resize(); } }
      }
      const left = DIAL ? touched + (PLAY ? 4 : 2.5) - time : SCENE - REST - clock, pace = POST ? sqrt(clamp(left / REST)) : 1;
      if (POST && pace < 0.03) { resting = true; return; }
      step(min(0.05, gap / 1000) * pace); show();              // a hidden tab pauses
      requestAnimationFrame(paint);
    }
  }

  // Prepare everything in small pieces while the page is still white, then fade in.
  (function prepare(i) {
    const d = ideas[i];
    if (!parts[i]) parts[i] = POST && names[i] !== POST ? [] : d.make();
    const again = parts[i].length && d.more && d.more();
    if (again || i + 1 < ideas.length) return void setTimeout(prepare, 0, again ? i : i + 1);
    let size = 0;
    parts.forEach((list, k) => { base[k] = list.map(a => { const at = size; size += a.length; return at; }); });
    mineAt = 2048 * Math.ceil(size / 2048);
    const all = new Float32Array(mine.length ? mineAt + mine.length : size);
    parts.forEach((list, k) => list.forEach((a, j) => all.set(a, base[k][j])));
    begin(all);
  })(0);
})();
