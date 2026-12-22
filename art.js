// Homepage art: hundreds of thousands of fine grains that keep rearranging themselves into the ideas
// behind the posts. Every shape comes from the real math, and red marks what each post is about.
//   Long exposure: every grain leaves a trail that fades, so moving grains turn into threads.
//   Focus: grains near one depth are sharp, and closer or farther ones blur, as in a photograph.
// Move the cursor to push the grains; click or tap to go to the next idea.
//   Homepage:  <svg id="art"></svg>                      fills the page and moves through every idea
//   In a post: <svg id="art" data-scene="stein"></svg>   a band across the page showing one idea
(function start() {
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start); return; }   // wait for the link
  const svg = document.getElementById("art");
  if (!svg) return;

  const POST = svg.dataset.scene || null;
  const DIAL = svg.dataset.dial !== undefined;               // the reader turns this drawing by hand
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
  const link = POST ? null : home.querySelector("a");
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
      const sd = 0.2, out = new Float32Array(3 * HAIRS);
      let size = 0;
      for (let i = 0; i < HAIRS; i++) {
        const a = 2 * PI * i / HAIRS, p = [0.8 * cos(a), 0.8 * sin(a), 0];
        for (let k = 0; k < 3; k++) { out[3 * i + k] = gauss() * sd; size += (p[k] + out[3 * i + k]) ** 2; }
      }
      keep = 1 - (3 * HAIRS - 2) * sd * sd / size;
      return [out];
    }}
  ];

  // ---------- the graphics card places every grain ----------
  const names = ideas.map(d => d.name), base = [], at = (i, k) => (base[i] && base[i][k]) || 0;          // where each idea's numbers begin
  const vertex = () => `#version 300 es
    precision highp float; precision highp int; precision highp sampler2D;
    ${Object.entries(SIZES).map(([k, v]) => `const int ${k} = ${v};`).join(" ")}
    const int TREE = ${at(1, 0)}, HEADS = ${at(1, 1)}, WALKS = ${at(1, 2)}, NUMBERS = ${numbersPerStop}, FATE = ${at(2, 0)}, FIT = ${at(3, 0)}, STRING = ${at(4, 0)}, HAIR = ${at(7, 0)};
    const float PI = 3.14159265, TAU = 6.2831853, KEEP = ${keep.toFixed(6)};
    layout(location = 0) in vec4 r;          // two even random numbers, then two bell-curve ones
    layout(location = 1) in vec2 h;          // two more even ones
    uniform sampler2D numbers;
    uniform ivec2 scene; uniform vec2 when; uniform float dims, time, change, wide, room, mass, high, count, seconds;
    uniform vec2 frame; uniform vec4 hole; uniform vec3 hand, wake;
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
    vec4 place(int s, float t, int i) {
      if (s == 0) return dims > 0.0 ? orange(i) : ball(t); if (s == 1) return collatz(t, i); if (s == 2) return fortunes(t, i); if (s == 3) return overfit(t, i);
      if (s == 4) return strings(t, i); if (s == 5) return benford(t, i); if (s == 6) return dice(t, i); return stein(t, i);
    }
    vec2 part(vec2 q, vec3 c) { vec2 d = q - c.xy; return c.xy + d * (1.0 + c.z * exp(-dot(d, d) * 14.0)); }        // a soft push, never a hole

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
      float near = 3.2 / (3.2 - p.z);
      vec2 q = part(part(p.xy * near * frame.x + vec2(0.0, frame.y), wake), hand);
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

  // ---------- order: Stein first, then everything once, in random order, before any repeat ----------
  const query = new URLSearchParams(location.search), asked = names.indexOf(POST || query.get("scene"));
  let queue = [], now = asked >= 0 ? asked : names.indexOf("stein"), old = -1, clock = 0, oldClock = 0, time = 0;
  function next() {
    if (!queue.length) {
      queue = names.map((_, i) => i);
      for (let i = queue.length - 1; i > 0; i--) { const j = floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
      if (queue[0] === now) queue.push(queue.shift());
      if (time < 2 * SCENE) queue = queue.filter(i => i !== now);
    }
    old = now; oldClock = clock; now = asked >= 0 ? asked : queue.shift(); clock = 0;
  }

  // ---------- the cursor parts the grains, and a slower wake follows it ----------
  let mouse = null, push = 0;
  const hand = [9, 9], wake = [9, 9];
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
  if (DIAL) {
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
    if (clock > SCENE) next();
    if (old >= 0 && clock > CHANGE) old = -1;
    if (DIAL) mouse = null;
    if (mouse) for (const [c, speed] of [[hand, 10], [wake, 3]]) for (let a = 0; a < 2; a++) c[a] = push < 0.02 ? mouse[a] : c[a] + (mouse[a] - c[a]) * (1 - Math.exp(-speed * dt));
    push += ((mouse ? 1 : 0) - push) * (1 - Math.exp(-3 * dt));
    const held = dt ? Math.exp(-dt / EXPOSURE) : 0, g = ideas[now].gain;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer); gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND);
    gl.useProgram(clean.p); gl.blendColor(0, 0, 0, held); gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3);      // old light fades
    gl.useProgram(points.p); gl.blendFunc(gl.ONE, gl.ONE);                                                                                 // new light adds up
    const u = points.at;
    gl.uniform1i(u.numbers, 0); gl.uniform2i(u.scene, now, old); gl.uniform2f(u.when, clock / SCENE, min(1, oldClock / SCENE));
    gl.uniform1f(u.dims, dims); gl.uniform1f(u.time, CALM ? 0 : time); gl.uniform1f(u.seconds, clock); gl.uniform1f(u.change, CHANGE); gl.uniform1f(u.wide, wide); gl.uniform1f(u.room, room); gl.uniform1f(u.high, canvas.height); gl.uniform1f(u.count, grains);
    gl.uniform1f(u.mass, DARK * max(0.3, min(1, wide / 1.55)) * (1 - held) * canvas.height * canvas.height / grains * (old >= 0 ? ideas[old].gain + (g - ideas[old].gain) * smooth(clock / CHANGE) : g));
    gl.uniform4fv(u.hole, hole); gl.uniform2fv(u.frame, frame); gl.uniform3f(u.hand, hand[0], hand[1], 0.95 * push); gl.uniform3f(u.wake, wake[0], wake[1], 0.45 * push);
    gl.drawArrays(gl.POINTS, 0, grains);
  }
  const black = (getComputedStyle(home).color.match(/[\d.]+/g) || [17, 17, 17]).map(v => v / 255);
  function show() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.useProgram(darkroom.p);
    gl.uniform1i(darkroom.at.film, 1); gl.uniform3f(darkroom.at.black, black[0], black[1], black[2]); gl.uniform3f(darkroom.at.red, RED[0], RED[1], RED[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- go ----------
  function begin(all) {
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
      const left = DIAL ? touched + 2.5 - time : SCENE - REST - clock, pace = POST ? sqrt(clamp(left / REST)) : 1;
      if (POST && pace < 0.03) { resting = true; return; }
      step(min(0.05, gap / 1000) * pace); show();              // a hidden tab pauses
      requestAnimationFrame(paint);
    }
  }

  // Prepare everything in small pieces while the page is still white, then fade in.
  const parts = [];
  (function prepare(i) {
    const d = ideas[i];
    if (!parts[i]) parts[i] = POST && names[i] !== POST ? [] : d.make();
    const again = parts[i].length && d.more && d.more();
    if (again || i + 1 < ideas.length) return void setTimeout(prepare, 0, again ? i : i + 1);
    let size = 0;
    parts.forEach((list, k) => { base[k] = list.map(a => { const at = size; size += a.length; return at; }); });
    const all = new Float32Array(size);
    parts.forEach((list, k) => list.forEach((a, j) => all.set(a, base[k][j])));
    begin(all);
  })(0);
})();
