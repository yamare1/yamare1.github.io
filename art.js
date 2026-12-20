(function () {
  const svg = document.getElementById("art"), NS = "http://www.w3.org/2000/svg";
  const g = document.createElementNS(NS, "g"); svg.appendChild(g);
  g.style.transition = "opacity 1.2s"; g.style.opacity = 0;
  const cap = document.createElementNS(NS, "text");
  for (const [k, v] of Object.entries({x: 0, y: 38, "text-anchor": "middle", "font-size": 4.5, fill: "currentColor"})) cap.setAttribute(k, v);
  cap.style.transition = "opacity 1.2s"; cap.style.opacity = 0; svg.appendChild(cap);

  const el = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); g.appendChild(e); return e; };
  const line = a => el("path", Object.assign({fill: "none", stroke: "currentColor", "stroke-width": 0.5, opacity: 0.6, "stroke-linejoin": "round", "stroke-linecap": "round"}, a));
  const P = pts => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(2) + "," + p[1].toFixed(2)).join("");
  const reveal = (pts, attrs) => {
    const p = line(attrs); p.setAttribute("d", P(pts));
    const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
    return t => { p.style.strokeDashoffset = L * (1 - t); };
  };
  const upto = (pts, t) => pts.slice(0, Math.max(2, Math.floor(t * pts.length)));
  const gauss = () => { const u = Math.max(Math.random(), 1e-12), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const fit = (pts, W = 200, H = 58) => {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min(W / (x1 - x0 || 1), H / (y1 - y0 || 1)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return pts.map(([x, y]) => [(x - cx) * s, (y - cy) * s - 4]);
  };

  const scenes = [
    ["harmonograph", () => {
      const r = [[2, 3], [3, 4], [3, 2], [1, 2], [4, 3]][Math.floor(Math.random() * 5)];
      const j = () => (Math.random() - 0.5) * 0.02, f = [r[0] + j(), r[1] + j(), r[1] + j(), r[0] + j()];
      const ph = [0, 0, 0, 0].map(() => Math.random() * 6.28), pts = [];
      for (let i = 0; i < 10000; i++) {
        const t = i * 0.02, e = Math.exp(-0.014 * t);
        pts.push([45 * e * (Math.sin(f[0] * t + ph[0]) + Math.sin(f[1] * t + ph[1])),
                  14 * e * (Math.sin(f[2] * t + ph[2]) + Math.sin(f[3] * t + ph[3])) - 4]);
      }
      return reveal(pts, {"stroke-width": 0.35});
    }],
    ["brownian motion", () => {
      // several independent paths starting at 0, with the ±2√t envelope they stay inside ~95% of the time
      const N = 600, K = 7, scale = 26 / (2.2 * Math.sqrt(N));
      const env = [1, -1].map(sgn => line({opacity: 0.25, "stroke-width": 0.35, "stroke-dasharray": "1.5,1.5"}));
      const envPts = [1, -1].map(sgn => Array.from({length: N + 1}, (_, i) => [-95 + 190 * i / N, -4 - sgn * 2 * Math.sqrt(i) * scale]));
      const paths = Array.from({length: K}, (_, k) => {
        let y = 0; const pts = [[-95, -4]];
        for (let i = 1; i <= N; i++) { y += gauss(); pts.push([-95 + 190 * i / N, -4 - y * scale]); }
        return reveal(pts, {"stroke-width": 0.4, opacity: 0.35 + 0.08 * (k % 3)});
      });
      return t => {
        paths.forEach(r => r(t));
        env.forEach((e, j) => e.setAttribute("d", P(upto(envPts[j], t))));
      };
    }],
    ["fourier series", () => {
      const ks = [1, 3, 5], as = [1, 1 / 3, 1 / 5];
      const comps = ks.map(() => line({opacity: 0.25})), sum = line({"stroke-width": 0.6, opacity: 0.75});
      const xs = Array.from({length: 481}, (_, i) => -100 + i * 200 / 480);
      const w = (k, a, x, ph) => a * Math.sin(k * (x / 100) * Math.PI * 2 - ph);
      return t => {
        const ph = t * Math.PI * 4;
        comps.forEach((c, j) => c.setAttribute("d", P(xs.map(x => [x, -4 - 18 * w(ks[j], as[j], x, ph * ks[j] / ks[j])]))));
        sum.setAttribute("d", P(xs.map(x => [x, -4 - 18 * ks.reduce((s, k, j) => s + w(k, as[j], x, ph), 0)])));
      };
    }],
    ["linear transformation", () => {
      const A = [[[1, 1], [0, 1]], [[0.8, -0.6], [0.6, 0.8]], [[1.5, 0.5], [0.3, 1]], [[1, 0], [0.6, 1]]][Math.floor(Math.random() * 4)];
      const u = 7, segs = [];
      for (let i = -13; i <= 13; i++) segs.push([[i, -5], [i, 5]]);
      for (let k = -5; k <= 5; k++) segs.push([[-13, k], [13, k]]);
      const paths = segs.map(() => line({opacity: 0.2, "stroke-width": 0.3}));
      const e1 = line({opacity: 0.85, "stroke-width": 0.9}), e2 = line({opacity: 0.85, "stroke-width": 0.9});
      const map = (s, [x, y]) => {
        const m = [[1 + s * (A[0][0] - 1), s * A[0][1]], [s * A[1][0], 1 + s * (A[1][1] - 1)]];
        return [(m[0][0] * x + m[0][1] * y) * u, -(m[1][0] * x + m[1][1] * y) * u - 4];
      };
      return t => {
        const s = Math.sin(Math.PI * t) ** 2;
        segs.forEach((sg, k) => paths[k].setAttribute("d", P(sg.map(p => map(s, p)))));
        e1.setAttribute("d", P([map(s, [0, 0]), map(s, [1, 0])]));
        e2.setAttribute("d", P([map(s, [0, 0]), map(s, [0, 1])]));
      };
    }],
    ["double descent", () => {
      const N = 300, pts = [];
      for (let i = 0; i <= N; i++) {
        const x = i / N;
        const y = 0.18 + 0.42 * Math.exp(-6 * x) + 0.6 * Math.exp(-(((x - 0.42) / 0.04) ** 2)) - (x > 0.42 ? 0.05 * (x - 0.42) : 0);
        pts.push([-95 + 190 * x, 26 - 50 * y]);
      }
      const xc = -95 + 190 * 0.42;
      el("path", {d: `M${xc},-30L${xc},26`, stroke: "currentColor", "stroke-width": 0.3, "stroke-dasharray": "1.5,1.5", opacity: 0.35, fill: "none"});
      return reveal(pts, {"stroke-width": 0.6});
    }],
    ["central limit theorem", () => {
      const n = 30, B = n + 1, counts = new Array(B).fill(0), w = 190 / B;
      let total = 0;
      const bars = counts.map(() => el("rect", {fill: "currentColor", opacity: 0.3}));
      const curve = line({opacity: 0});
      const mu = n / 2, sd = Math.sqrt(n) / 2;
      return t => {
        const target = Math.floor(t * t * 3000);
        while (total < target) { let s = 0; for (let k = 0; k < n; k++) s += Math.random() < 0.5 ? 1 : 0; counts[s]++; total++; }
        const m = Math.max(1, ...counts);
        counts.forEach((c, b) => {
          const h = (c / m) * 50;
          bars[b].setAttribute("x", -95 + b * w + 0.3); bars[b].setAttribute("y", 26 - h);
          bars[b].setAttribute("width", w - 0.6); bars[b].setAttribute("height", h);
        });
        if (total > 0) {
          const pts = [];
          for (let i = 0; i <= 120; i++) {
            const v = (i / 120) * n;
            const yv = total * Math.exp(-((v - mu) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI));
            pts.push([-95 + (v + 0.5) * w, 26 - (yv / m) * 50]);
          }
          curve.setAttribute("d", P(pts));
          curve.setAttribute("opacity", Math.max(0, Math.min(0.8, (t - 0.5) * 1.6)).toFixed(2));
        }
      };
    }],
    ["concentration of measure", () => {
      const p = line({"stroke-width": 0.6});
      const lbl = el("text", {x: 0, y: -29, "text-anchor": "middle", "font-size": 4.5, fill: "currentColor", opacity: 0.5});
      return t => {
        const d = Math.round(2 * Math.pow(250, t)), sd = 0.59 / Math.sqrt(d), pts = [];
        for (let i = 0; i <= 240; i++) { const r = (i / 240) * 2; pts.push([-95 + r * 95, 26 - 45 * Math.exp(-((r - 1) ** 2) / (2 * sd * sd))]); }
        p.setAttribute("d", P(pts));
        lbl.textContent = "";
      };
    }],
    ["collatz: 27 takes 111 steps to reach 1", () => {
      let x = 27; const v = [x];
      while (x !== 1) { x = x % 2 ? 3 * x + 1 : x / 2; v.push(x); }
      const mx = Math.log(Math.max(...v));
      const pts = v.map((y, i) => [-95 + 190 * i / (v.length - 1), 26 - 50 * Math.log(y) / mx]);
      return reveal(pts, {"stroke-width": 0.5});
    }]
  ];

  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let idx = Math.floor(Math.random() * scenes.length);;
  function run() {
    g.replaceChildren();
    const [name, setup] = scenes[idx], update = setup();
    cap.textContent = "";
    if (still) { update(1); g.style.opacity = 1; cap.style.opacity = 0.45; return; }
    update(0);
    requestAnimationFrame(() => { g.style.opacity = 1; cap.style.opacity = 0.45; });
    const D = 14000, FADE = 1200, start = performance.now();
    let fading = false;
    function frame(now) {
      const el = now - start;
      update(Math.min(1, el / D));                 // keeps moving right up to the end
      if (!fading && el >= D - FADE) {             // fade out while still animating
        fading = true; g.style.opacity = 0; cap.style.opacity = 0;
      }
      if (el < D) requestAnimationFrame(frame);
      else { idx = (idx + 1) % scenes.length; run(); }
    }
    requestAnimationFrame(frame);
  }
  run();
})();