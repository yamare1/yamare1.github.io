(function () {
  const svg = document.getElementById("art"), NS = "http://www.w3.org/2000/svg";
  const D = 9000, FADE = 1200;                       // scene length and fade time (ms)
  const g = document.createElementNS(NS, "g"); svg.appendChild(g);
  g.style.transition = `opacity ${FADE}ms`; g.style.opacity = 0;

  // ---------- helpers ----------
  const mk = (tag, a, parent = g) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
  const line = a => mk("path", Object.assign({fill: "none", stroke: "currentColor", "stroke-width": 0.5, opacity: 0.6, "stroke-linejoin": "round", "stroke-linecap": "round"}, a));
  const P = pts => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(2) + "," + p[1].toFixed(2)).join("");
  const reveal = (pts, a) => {
    const p = line(a); p.setAttribute("d", P(pts));
    const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
    return t => { p.style.strokeDashoffset = L * (1 - Math.min(1, t)); };
  };
  const upto = (pts, t) => pts.slice(0, Math.max(2, Math.floor(Math.min(1, t) * pts.length)));
  const gauss = () => { const u = Math.max(Math.random(), 1e-12), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const fit = (pts, W = 200, H = 60) => {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min(W / (x1 - x0 || 1), H / (y1 - y0 || 1)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return pts.map(([x, y]) => [(x - cx) * s, (y - cy) * s]);
  };

  // ---------- scenes: each returns update(t), t from 0 to 1 over the scene ----------
  const scenes = [

    // two decaying pendulums drawing together
    () => {
      const r = [[2, 3], [3, 4], [3, 2], [1, 2], [4, 3]][Math.floor(Math.random() * 5)];
      const j = () => (Math.random() - 0.5) * 0.02, f = [r[0] + j(), r[1] + j(), r[1] + j(), r[0] + j()];
      const ph = [0, 0, 0, 0].map(() => Math.random() * 6.28), pts = [];
      for (let i = 0; i < 10000; i++) {
        const t = i * 0.02, e = Math.exp(-0.014 * t);
        pts.push([45 * e * (Math.sin(f[0] * t + ph[0]) + Math.sin(f[1] * t + ph[1])),
                  15 * e * (Math.sin(f[2] * t + ph[2]) + Math.sin(f[3] * t + ph[3]))]);
      }
      return reveal(pts, {"stroke-width": 0.3});
    },

    // several Brownian paths fanning out inside their ±2√t envelope
    () => {
      const N = 700, K = 9, scale = 30 / (2.2 * Math.sqrt(N));
      const envPts = [1, -1].map(s => Array.from({length: N + 1}, (_, i) => [-95 + 190 * i / N, -s * 2 * Math.sqrt(i) * scale]));
      const env = envPts.map(() => line({opacity: 0.22, "stroke-width": 0.3, "stroke-dasharray": "1.2,1.8"}));
      const paths = Array.from({length: K}, (_, k) => {
        let y = 0; const pts = [[-95, 0]];
        for (let i = 1; i <= N; i++) { y += gauss(); pts.push([-95 + 190 * i / N, -y * scale]); }
        return reveal(pts, {"stroke-width": 0.35, opacity: 0.25 + 0.1 * (k % 4)});
      });
      return t => { paths.forEach(r => r(t)); env.forEach((e, j) => e.setAttribute("d", P(upto(envPts[j], t)))); };
    },

    // odd sine waves adding up to a square wave
    () => {
      const ks = [1, 3, 5, 7], as = ks.map(k => 1 / k);
      const comps = ks.map((_, j) => line({opacity: 0.12 + 0.05 * j, "stroke-width": 0.35}));
      const sum = line({"stroke-width": 0.6, opacity: 0.75});
      const xs = Array.from({length: 601}, (_, i) => -100 + i * 200 / 600);
      const w = (k, a, x, ph) => a * Math.sin(k * ((x / 100) * Math.PI * 2 - ph));
      return t => {
        const ph = t * Math.PI * 1.5;
        comps.forEach((c, j) => c.setAttribute("d", P(xs.map(x => [x, -20 * w(ks[j], as[j], x, ph)]))));
        sum.setAttribute("d", P(xs.map(x => [x, -20 * ks.reduce((s, k, j) => s + w(k, as[j], x, ph), 0)])));
      };
    },

    // a linear map breathing: concentric circles stretched into ellipses, with the grid moving along
    () => {
      const rings = Array.from({length: 11}, (_, k) => {
        const r = 2.6 * (k + 1), pts = Array.from({length: 181}, (_, i) => [r * Math.cos(i * Math.PI / 90), r * Math.sin(i * Math.PI / 90)]);
        return {pts, el: line({"stroke-width": 0.35, opacity: 0.65 - k * 0.045})};
      });
      const segs = [];
      for (let i = -16; i <= 16; i += 2) segs.push([[i, -10], [i, 10]]);
      for (let k = -10; k <= 10; k += 2) segs.push([[-16, k], [16, k]]);
      const grid = segs.map(() => line({opacity: 0.1, "stroke-width": 0.25}));
      const M = t => {
        const s = Math.sin(Math.PI * t) ** 2, phi = 0.7 * Math.sin(2 * Math.PI * t);
        const a = 1 + 0.9 * s, b = 0.6 * s, d = 1 - 0.45 * s, c = Math.cos(phi), sn = Math.sin(phi);
        return ([x, y]) => [c * (a * x + b * y) - sn * (d * y), -(sn * (a * x + b * y) + c * (d * y))];
      };
      return t => {
        const m = M(t), u = 2.6;
        rings.forEach(r => r.el.setAttribute("d", P(r.pts.map(m))));
        segs.forEach((sg, k) => grid[k].setAttribute("d", P(sg.map(([x, y]) => m([x * u, y * u])))));
      };
    },

    // double descent as an ensemble: many noisy runs and their average
    () => {
      const N = 260, base = x => 0.2 + 0.42 * Math.exp(-6 * x) + 0.6 * Math.exp(-(((x - 0.42) / 0.04) ** 2)) - (x > 0.42 ? 0.06 * (x - 0.42) : 0);
      const toXY = (x, y) => [-95 + 190 * x, 28 - 52 * y];
      const runs = Array.from({length: 24}, () => {
        const amp = 0.5 + Math.random() * 0.7, ph = [0, 0, 0].map(() => Math.random() * 6.28);
        const pts = Array.from({length: N + 1}, (_, i) => {
          const x = i / N, wob = 0.03 * (Math.sin(9 * x + ph[0]) + Math.sin(23 * x + ph[1]) + Math.sin(41 * x + ph[2]));
          const y = 0.2 + 0.42 * Math.exp(-6 * x) + 0.6 * amp * Math.exp(-(((x - 0.42) / 0.04) ** 2)) + wob;
          return toXY(x, y);
        });
        return reveal(pts, {"stroke-width": 0.25, opacity: 0.16});
      });
      const mean = reveal(Array.from({length: N + 1}, (_, i) => toXY(i / N, base(i / N))), {"stroke-width": 0.7, opacity: 0.8});
      return t => { runs.forEach(r => r(t)); mean(clamp01(t * 1.15 - 0.1)); };
    },

    // Galton board: balls bounce through pegs and pile into a bell curve
    () => {
      const R = 12, dy = 3.3, top = -33, sp = 7;
      for (let j = 0; j < R; j++) for (let k = 0; k <= j; k++)
        mk("circle", {cx: (k - j / 2) * sp, cy: top + j * dy + 1.7, r: 0.45, fill: "currentColor", opacity: 0.3});
      const counts = {}, balls = [], fall = 1500, every = 75;
      let next = 0;
      return t => {
        const now = t * D;
        while (next <= now) {
          const dirs = Array.from({length: R}, () => Math.random() < 0.5 ? -1 : 1);
          balls.push({born: next, dirs, el: mk("circle", {r: 0.8, fill: "currentColor", opacity: 0.7})});
          next += every;
        }
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i], p = (now - b.born) / fall;
          if (p >= 1) {
            const s = b.dirs.reduce((a, c) => a + c, 0), n = counts[s] = (counts[s] || 0) + 1;
            b.el.setAttribute("cx", s * sp / 2 + (((n - 1) % 3) - 1) * 1.9);
            b.el.setAttribute("cy", 27 - Math.floor((n - 1) / 3) * 1.9);
            b.el.setAttribute("opacity", 0.45);
            balls.splice(i, 1);
            continue;
          }
          const f = p * R, j = Math.floor(f), fr = f - j;
          let x0 = 0; for (let k = 0; k < j; k++) x0 += b.dirs[k] * sp / 2;
          const x = x0 + b.dirs[j] * (sp / 2) * fr, y = top + j * dy + fr * dy - Math.sin(Math.PI * fr) * 1.2;
          b.el.setAttribute("cx", x.toFixed(2)); b.el.setAttribute("cy", y.toFixed(2));
        }
      };
    },

    // concentration of measure as a ridge plot: distances squeeze together as dimension grows
    () => {
      const dims = [2, 4, 8, 16, 32, 64, 128, 256, 512];
      const ridges = dims.map((d, i) => {
        const p = mk("path", {fill: "white", stroke: "currentColor", "stroke-width": 0.4, opacity: 0.85, "stroke-linejoin": "round"});
        return {sd: 0.59 / Math.sqrt(d), base: 27 - (dims.length - 1 - i) * 6, p};
      });
      ridges.forEach(r => g.appendChild(r.p));        // top ridges first, so lower ones sit in front
      ridges.reverse();
      return t => {
        ridges.forEach((r, i) => {
          const k = clamp01(t * (dims.length + 2) - (dims.length - 1 - i));
          const h = 13 * (k * k * (3 - 2 * k));
          const pts = Array.from({length: 201}, (_, q) => { const x = q / 100; return [-80 + 80 * x, r.base - h * Math.exp(-((x - 1) ** 2) / (2 * r.sd * r.sd))]; });
          r.p.setAttribute("d", P(pts) + `L80,${r.base}L-80,${r.base}Z`);
        });
      };
    },

    // the Lorenz attractor: deterministic chaos
    () => {
      let x = 0.1 + Math.random() * 0.1, y = 0, z = 0; const raw = [];
      for (let i = 0; i < 12000; i++) {
        const dx = 10 * (y - x), dy2 = x * (28 - z) - y, dz = x * y - (8 / 3) * z;
        x += dx * 0.005; y += dy2 * 0.005; z += dz * 0.005;
        if (i > 300) raw.push([x, -z]);
      }
      return reveal(fit(raw, 200, 62), {"stroke-width": 0.25, opacity: 0.6});
    },

    // the 111-step Collatz path of 27, on a log scale
    () => {
      let x = 27; const v = [x];
      while (x !== 1) { x = x % 2 ? 3 * x + 1 : x / 2; v.push(x); }
      const mx = Math.log(Math.max(...v));
      const pts = v.map((y, i) => [-95 + 190 * i / (v.length - 1), 28 - 56 * Math.log(y) / mx]);
      v.forEach((y, i) => mk("circle", {cx: pts[i][0], cy: pts[i][1], r: 0.5, fill: "currentColor", opacity: 0}));
      const dots = [...g.querySelectorAll("circle")];
      const r = reveal(pts, {"stroke-width": 0.4, opacity: 0.55});
      return t => { r(t); dots.forEach((c, i) => c.setAttribute("opacity", i / dots.length <= t ? 0.6 : 0)); };
    }
  ];

  // ---------- runner: start on a random scene, keep moving while fading between scenes ----------
  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let idx = Math.floor(Math.random() * scenes.length);
  function run() {
    g.replaceChildren();
    const update = scenes[idx]();
    if (still) { update(1); g.style.opacity = 1; return; }
    update(0);
    requestAnimationFrame(() => { g.style.opacity = 1; });
    const start = performance.now();
    let fading = false;
    function frame(now) {
      const el = now - start;
      update(Math.min(1, el / D));
      if (!fading && el >= D - FADE) { fading = true; g.style.opacity = 0; }
      if (el < D) requestAnimationFrame(frame);
      else { idx = (idx + 1) % scenes.length; run(); }
    }
    requestAnimationFrame(frame);
  }
  run();
})();