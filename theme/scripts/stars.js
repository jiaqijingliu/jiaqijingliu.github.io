(function () {
  const canvas = document.querySelector(".star-field");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const conn = navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""))) {
    canvas.remove();
    return;
  }

  const root = document.documentElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia(
    "(max-width: 700px), (pointer: coarse) and (orientation: landscape) and (max-width: 999px) and (max-height: 700px)"
  );

  const TAU = Math.PI * 2;
  const MAX_STARS = 1500;
  const STAR_AREA = 800;
  const PIXEL_R = 0.7;
  const FRAME_MS = 1000 / 30;
  const DT_CAP = 0.1;
  const EDGE = 56;

  const BAND_ANG = -0.38;
  const BAND_COS = Math.cos(BAND_ANG);
  const BAND_SIN = Math.sin(BAND_ANG);
  const BAND_SIGMA = 0.19;
  const BASE_P = 0.4;
  const BAND_P = 0.78;
  const CLUSTER_P = 0.7;

  const SPECTRAL = [
    [120, 156, 255],
    [158, 186, 255],
    [196, 212, 255],
    [232, 238, 255],
    [255, 250, 236],
    [255, 232, 196],
    [255, 198, 150],
  ];
  const SPECTRAL_W = [0.05, 0.11, 0.19, 0.33, 0.17, 0.09, 0.06];
  const SPECTRAL_CUM = (() => {
    let acc = 0;
    return SPECTRAL_W.map((v) => (acc += v));
  })();

  const SHEEN_KX = 0.0055;
  const SHEEN_KY = 0.0038;
  const SHEEN_W = 0.39;
  const SHEEN_KX2 = 0.0031;
  const SHEEN_KY2 = 0.0052;
  const SHEEN_W2 = 0.29;
  const SHEEN_A = 0.32;

  const TW_KX = 0.0121;
  const TW_KY = 0.0084;
  const TW_W = 0.85;
  const TW_KX2 = 0.004;
  const TW_KY2 = 0.0075;
  const TW_W2 = 0.41;
  const TW_JIT = 0.45;

  const ZODIAC = [
    { s: [[1.892, 19.29, 3.88], [1.911, 20.81, 2.64], [2.119, 23.46, 2.0]], l: [[0, 1], [1, 2]] },
    {
      s: [[4.33, 15.63, 3.65], [4.382, 17.54, 3.76], [4.477, 19.18, 3.53],
          [4.599, 16.51, 0.85], [5.627, 21.14, 3.0], [5.438, 28.61, 1.65]],
      l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
    },
    {
      s: [[6.248, 22.51, 3.28], [6.383, 22.51, 2.87], [6.732, 25.13, 2.98],
          [6.885, 33.96, 3.6], [7.185, 30.25, 4.41], [7.577, 31.89, 1.58],
          [7.343, 27.8, 3.79], [7.335, 21.98, 3.53], [7.068, 20.57, 3.79],
          [6.628, 16.4, 1.93], [6.755, 12.9, 3.35], [7.755, 28.03, 1.16]],
      l: [[5, 11], [5, 4], [4, 3], [3, 2], [2, 1], [1, 0], [11, 7], [7, 8], [8, 9], [9, 10]],
    },
    {
      s: [[8.975, 11.86, 4.26], [8.275, 9.19, 3.53], [8.722, 21.47, 4.66],
          [8.745, 18.15, 3.94], [8.778, 28.76, 4.03]],
      l: [[4, 2], [2, 3], [3, 0], [3, 1]],
    },
    {
      s: [[10.139, 11.97, 1.36], [10.122, 16.76, 3.48], [10.333, 19.84, 2.08],
          [10.278, 23.42, 3.44], [9.88, 26.01, 3.88], [9.765, 23.77, 2.98],
          [11.235, 20.52, 2.56], [11.237, 15.43, 3.33], [11.817, 14.57, 2.14]],
      l: [[5, 4], [4, 3], [3, 2], [2, 1], [1, 0], [2, 6], [6, 8], [8, 7], [7, 0]],
    },
    {
      s: [[11.845, 1.76, 3.61], [12.332, -0.67, 3.89], [12.695, -1.45, 2.74],
          [12.926, 3.4, 3.38], [13.037, 10.96, 2.85], [13.42, -11.16, 0.98],
          [13.578, -0.6, 3.38], [14.267, -6.0, 4.08], [14.718, -5.66, 3.87]],
      l: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 6], [6, 5], [5, 7], [7, 8]],
    },
    {
      s: [[14.848, -16.04, 2.75], [15.283, -9.38, 2.61], [15.592, -14.79, 3.91],
          [15.068, -25.28, 3.29]],
      l: [[0, 1], [1, 2], [2, 3], [3, 0]],
    },
    {
      s: [[16.09, -19.81, 2.56], [16.005, -22.62, 2.29], [15.981, -26.11, 2.89],
          [16.353, -25.59, 2.89], [16.49, -26.43, 1.06], [16.598, -28.22, 2.82],
          [16.836, -34.29, 2.29], [17.622, -42.99, 1.86], [17.793, -40.13, 3.03],
          [17.708, -39.03, 2.39], [17.56, -37.1, 1.62], [17.513, -37.3, 2.7]],
      l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11]],
    },
    {
      s: [[18.097, -30.42, 2.98], [18.35, -29.83, 2.7], [18.403, -34.38, 1.79],
          [18.466, -25.42, 2.81], [18.762, -26.99, 3.17], [18.922, -26.3, 2.05],
          [19.115, -27.67, 3.32], [19.043, -29.88, 2.6], [19.398, -40.62, 3.96],
          [19.387, -44.46, 3.96]],
      l: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 2], [2, 8], [8, 9]],
    },
    {
      s: [[20.302, -12.51, 3.57], [20.35, -14.78, 3.05], [21.098, -17.23, 4.07],
          [21.445, -22.41, 3.74], [20.863, -26.92, 4.11], [21.668, -16.66, 3.67],
          [21.783, -16.13, 2.85]],
      l: [[0, 1], [1, 2], [2, 5], [5, 6], [2, 3], [3, 4]],
    },
    {
      s: [[20.795, -9.5, 3.77], [21.526, -5.57, 2.9], [22.097, -0.32, 2.95],
          [22.28, -7.78, 4.16], [22.362, -1.39, 3.86], [22.48, -0.02, 3.65],
          [22.59, -0.12, 4.02], [22.911, -15.82, 3.27]],
      l: [[1, 0], [1, 2], [2, 4], [4, 5], [5, 6], [2, 3], [3, 7]],
    },
    {
      s: [[23.065, 3.82, 4.53], [23.285, 3.28, 3.7], [23.665, 5.63, 4.13],
          [23.7, 1.78, 4.49], [23.988, 6.86, 4.01], [0.812, 7.59, 4.43],
          [1.048, 7.89, 4.28], [1.232, 7.58, 4.14], [1.525, 15.35, 3.62],
          [1.757, 9.16, 4.26], [2.033, 2.76, 3.82]],
      l: [[0, 1], [1, 2], [2, 4], [4, 3], [3, 0], [3, 10], [10, 9], [9, 5], [5, 6], [6, 7], [7, 9]],
    },
  ];

  const CONST_MIN = 2;
  const CONST_MAX = 3;
  const CONST_FADE = 0.045;
  const DEG = Math.PI / 180;

  let stars = [];
  let clusters = [];
  let consts = [];
  let glowSprites = [];
  let spikeSprite = null;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let raf = 0;
  let lastDraw = 0;
  let clock = 0;
  let tintRgb = [];
  let tint = [];
  let starRgb = [230, 232, 236];
  let meteor = null;
  let meteorWait = 4;

  const readVar = (name, fallback) =>
    getComputedStyle(root).getPropertyValue(name).trim() || fallback;

  function rgbOf(css) {
    ctx.fillStyle = "#000";
    ctx.fillStyle = css;
    const s = ctx.fillStyle;
    if (s[0] === "#")
      return [
        parseInt(s.slice(1, 3), 16),
        parseInt(s.slice(3, 5), 16),
        parseInt(s.slice(5, 7), 16),
      ];
    const m = s.match(/[\d.]+/g);
    return m ? [+m[0], +m[1], +m[2]] : [0, 0, 0];
  }

  const mix = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
  const css = (c) => "rgb(" + c.join(", ") + ")";
  const rgba = (c, a) =>
    "rgba(" + c[0] + ", " + c[1] + ", " + c[2] + ", " + a + ")";

  function readPalette() {
    starRgb = rgbOf(readVar("--fg", "#e6e8ec"));
    tintRgb = SPECTRAL.map((c) => mix(c, starRgb, 0.22));
    tint = tintRgb.map(css);
    buildSprites();
  }

  function makeGlow(color) {
    const S = 64;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d");
    const R = S / 2;
    const grd = g.createRadialGradient(R, R, 0, R, R, R);
    grd.addColorStop(0, rgba(color, 0.7));
    grd.addColorStop(0.14, rgba(color, 0.34));
    grd.addColorStop(0.38, rgba(color, 0.1));
    grd.addColorStop(0.7, rgba(color, 0.02));
    grd.addColorStop(1, rgba(color, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    return c;
  }

  function makeSpike(color) {
    const S = 64;
    const R = S / 2;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d");
    const th = Math.max(1, S * 0.016);
    for (let i = 0; i < 2; i++) {
      const grd = i
        ? g.createLinearGradient(0, 0, 0, S)
        : g.createLinearGradient(0, 0, S, 0);
      grd.addColorStop(0, rgba(color, 0));
      grd.addColorStop(0.5, rgba(color, 0.62));
      grd.addColorStop(1, rgba(color, 0));
      g.fillStyle = grd;
      if (i) g.fillRect(R - th / 2, 0, th, S);
      else g.fillRect(0, R - th / 2, S, th);
    }
    return c;
  }

  function buildSprites() {
    glowSprites = tintRgb.map(makeGlow);
    spikeSprite = makeSpike(tintRgb[3]);
  }

  function makeClusters() {
    const n = 3;
    clusters = [];
    for (let i = 0; i < n; i++) {
      clusters.push({
        x: w * (0.12 + Math.random() * 0.76),
        y: h * (0.12 + Math.random() * 0.76),
        r: Math.min(w, h) * (0.05 + Math.random() * 0.05),
      });
    }
  }

  function pickSpectral() {
    const t = Math.random();
    for (let i = 0; i < SPECTRAL_CUM.length; i++)
      if (t <= SPECTRAL_CUM[i]) return i;
    return SPECTRAL_CUM.length - 1;
  }

  function buildFigure(sign) {
    const def = ZODIAC[sign];
    const n = def.s.length;
    let ra0 = def.s[0][0];
    let dec0 = 0;
    for (let i = 0; i < n; i++) {
      let d = def.s[i][0] - ra0;
      while (d > 12) d -= 24;
      while (d < -12) d += 24;
      ra0 += d / n;
      dec0 += def.s[i][1] / n;
    }
    const c0 = Math.cos(dec0 * DEG);
    const xs = [];
    const ys = [];
    for (let i = 0; i < n; i++) {
      let d = def.s[i][0] - ra0;
      while (d > 12) d -= 24;
      while (d < -12) d += 24;
      xs.push(-d * 15 * c0);
      ys.push(-(def.s[i][1] - dec0));
    }
    let minX = xs[0], maxX = xs[0], minY = ys[0], maxY = ys[0];
    for (let i = 1; i < n; i++) {
      if (xs[i] < minX) minX = xs[i];
      if (xs[i] > maxX) maxX = xs[i];
      if (ys[i] < minY) minY = ys[i];
      if (ys[i] > maxY) maxY = ys[i];
    }
    const mx = (minX + maxX) / 2;
    const my = (minY + maxY) / 2;
    const ext = Math.max((maxX - minX) / 2, (maxY - minY) / 2) || 1;

    const nodes = [];
    for (let i = 0; i < n; i++) {
      const mag = def.s[i][2];
      nodes.push({
        ou: (xs[i] - mx) / ext,
        ov: (ys[i] - my) / ext,
        r: Math.min(1.85, Math.max(0.95, 1.0 + (4.6 - mag) * 0.26)),
        a0: Math.min(0.98, 0.8 + (4.6 - mag) * 0.05),
        ci: pickSpectral(),
        w1: 0.4 + Math.random() * 0.9,
        p1: Math.random() * TAU,
      });
    }
    return { nodes, links: def.l };
  }

  let zodiacCursor = Math.floor(Math.random() * ZODIAC.length);
  function placeConstellation(c) {
    const fig = buildFigure(zodiacCursor % ZODIAC.length);
    zodiacCursor++;
    c.nodes = fig.nodes;
    c.links = fig.links;
    c.size = Math.min(200, Math.max(70, Math.min(w, h) * (0.15 + Math.random() * 0.08)));
    const mx = c.size + EDGE;
    c.u = (w > mx * 2 ? mx + Math.random() * (w - mx * 2) : w / 2) / w;
    c.v = (h > mx * 2 ? mx + Math.random() * (h - mx * 2) : h / 2) / h;
  }

  function makeConstellations() {
    consts = [];
    const n = CONST_MIN + (Math.random() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const c = {
        nodes: [],
        links: [],
        par: 0.04 + Math.random() * 0.04,
        fw: CONST_FADE * (0.7 + Math.random() * 0.6),
        ph: Math.random() * TAU,
        cyc: 0,
      };
      placeConstellation(c);
      consts.push(c);
    }
  }

  function scatter(s) {
    const pMax = BASE_P + BAND_P + CLUSTER_P;
    const sigma = Math.max(w, h) * BAND_SIGMA;
    const twoSigma2 = 2 * sigma * sigma;
    for (let i = 0; i < 32; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const d = -BAND_SIN * (x - w / 2) + BAND_COS * (y - h / 2);
      let p = BASE_P + BAND_P * Math.exp(-(d * d) / twoSigma2);
      for (let k = 0; k < clusters.length; k++) {
        const cx = x - clusters[k].x;
        const cy = y - clusters[k].y;
        const q = (cx * cx + cy * cy) / (2 * clusters[k].r * clusters[k].r);
        if (q < 6) p += CLUSTER_P * Math.exp(-q);
      }
      if (Math.random() < p / pMax) {
        s.x = x;
        s.y = y;
        return;
      }
    }
    s.x = Math.random() * w;
    s.y = Math.random() * h;
  }

  function makeStar(reuse) {
    const s = reuse || {};
    const z = Math.pow(Math.random(), 1.7);
    s.z = z;
    s.r = 0.18 + z * z * 1.05;
    s.a0 = 0.72 + z * 0.28;
    s.ci = pickSpectral();
    s.spike = z > 0.97;
    scatter(s);

    s.par = 0.02 + z * 0.11;
    const va = Math.random() * TAU;
    const vs = 0.06 + z * 1.5;
    s.vx = Math.cos(va) * vs;
    s.vy = Math.sin(va) * vs;

    s.aa = 0.5 + z * 2.0;
    s.ax = 0.06 + Math.random() * 0.16;
    s.ay = 0.05 + Math.random() * 0.13;
    s.ap = Math.random() * TAU;

    s.jit = (Math.random() - 0.5) * 2 * TW_JIT;

    s.floor = Math.random() < 0.4 ? 0 : 0.2 + Math.random() * 0.3;

    s.flare = z > 0.58;
    s.fw = 0.05 + Math.random() * 0.12;
    s.fp = Math.random() * TAU;
    return s;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (Math.abs(r.width - w) < 2 && Math.abs(r.height - h) < 2) return;

    w = r.width;
    h = r.height;
    dpr = narrow.matches ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!clusters.length) makeClusters();
    if (!consts.length) makeConstellations();

    const count = Math.min(MAX_STARS, Math.round((w * h) / STAR_AREA));
    while (stars.length > count) stars.pop();
    while (stars.length < count) stars.push(makeStar());
  }

  function spawnMeteor() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = 460 + Math.random() * 420;
    const ang = ((14 + Math.random() * 26) * Math.PI) / 180;
    const big = Math.random() < 0.18;
    const vx = dir * Math.cos(ang) * speed;
    const vy = Math.sin(ang) * speed;
    meteor = {
      x: dir > 0 ? -80 : w + 80,
      y: Math.random() * h * 0.55,
      vx: vx,
      vy: vy,
      life: 0,
      span: (w + 200) / Math.abs(vx),
      lw: big ? 1.9 : 0.7 + Math.random() * 0.4,
      tail: big ? 0.55 : 0.36 + Math.random() * 0.14,
    };
  }

  function step(dt) {
    if (!w || !h) return;

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.x += s.vx * dt;
      if (s.x < 0) s.x += w;
      else if (s.x >= w) s.x -= w;
      s.y += s.vy * dt;
      if (s.y < 0) s.y += h;
      else if (s.y >= h) s.y -= h;
    }

    if (meteor) {
      meteor.life += dt;
      meteor.x += meteor.vx * dt;
      meteor.y += meteor.vy * dt;
      if (meteor.life > meteor.span) meteor = null;
    } else {
      meteorWait -= dt;
      if (meteorWait <= 0) {
        spawnMeteor();
        meteorWait = 5 + Math.random() * 9;
      }
    }
  }

  function drawStars() {
    const sc = window.scrollY || 0;

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const x = s.x + Math.sin(clock * s.ax + s.ap) * s.aa;
      const y =
        ((((s.y - sc * s.par + Math.sin(clock * s.ay + s.ap * 1.7) * s.aa * 0.7) %
          h) +
          h) %
          h);

      const edge = Math.min(
        1,
        x / EDGE,
        (w - x) / EDGE,
        y / EDGE,
        (h - y) / EDGE
      );
      if (edge <= 0) continue;

      const f =
        0.72 *
          Math.sin(clock * TW_W - x * TW_KX - y * TW_KY + s.jit) +
        0.28 *
          Math.sin(clock * TW_W2 - x * TW_KX2 - y * TW_KY2 + s.jit * 1.7);
      const tn = f + 0.5;
      const t = tn < 0 ? 0 : tn > 1 ? 1 : tn;
      let a = s.a0 * (s.floor + (1 - s.floor) * t * t);
      if (s.flare) {
        const q = Math.sin(clock * s.fw + s.fp);
        if (q > 0.94) a += s.a0 * (q - 0.94) * 8;
      }
      a *= edge;
      a *=
        1 +
        SHEEN_A *
          (0.62 * Math.sin(clock * SHEEN_W - x * SHEEN_KX - y * SHEEN_KY) +
            0.38 * Math.sin(clock * SHEEN_W2 - x * SHEEN_KX2 + y * SHEEN_KY2));
      if (a <= 0.01) continue;

      const glow = glowSprites[s.ci];
      const glowSize = s.r * 5;
      if (glow && glowSize >= 5) {
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.drawImage(glow, x - glowSize / 2, y - glowSize / 2, glowSize, glowSize);
      }
      ctx.globalAlpha = a > 1 ? 1 : a;
      ctx.fillStyle = tint[s.ci];

      if (s.r < PIXEL_R) {
        const dp = 1 / dpr;
        ctx.fillRect(
          Math.round(x * dpr) * dp,
          Math.round(y * dpr) * dp,
          dp,
          dp
        );
        continue;
      }
      if (s.spike && spikeSprite) {
        const size = s.r * 9;
        ctx.globalAlpha = a * 0.4;
        ctx.drawImage(spikeSprite, x - size / 2, y - size / 2, size, size);
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.fillStyle = tint[s.ci];
      }
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, TAU);
      ctx.fill();
    }
  }

  function drawConsts() {
    if (!consts.length) return;
    const sc = window.scrollY || 0;

    for (let i = 0; i < consts.length; i++) {
      const c = consts[i];
      const phase = clock * c.fw + c.ph;
      const cyc = Math.floor(phase / TAU);
      if (cyc !== c.cyc) {
        c.cyc = cyc;
        placeConstellation(c);
      }
      const k = Math.sin(phase);
      if (k <= 0.05) continue;
      let a = (k - 0.05) / 0.95;

      const bx = c.u * w;
      const by = c.v * h - sc * c.par;
      const pts = [];
      for (let j = 0; j < c.nodes.length; j++) {
        const nd = c.nodes[j];
        pts.push({ x: bx + nd.ou * c.size, y: by + nd.ov * c.size });
      }
      const cx = bx;
      const cy = by;
      const edge = Math.min(1, cy / EDGE, (h - cy) / EDGE);
      if (edge <= 0) continue;
      a *= edge;
      a *=
        1 +
        SHEEN_A *
          (0.62 * Math.sin(clock * SHEEN_W - cx * SHEEN_KX - cy * SHEEN_KY) +
            0.38 * Math.sin(clock * SHEEN_W2 - cx * SHEEN_KX2 + cy * SHEEN_KY2));

      const la = 0.24 * a;
      if (la > 0.01) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = rgba(tintRgb[2], la);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let j = 0; j < c.links.length; j++) {
          const p = pts[c.links[j][0]];
          const q = pts[c.links[j][1]];
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
        }
        ctx.stroke();
      }

      for (let j = 0; j < c.nodes.length; j++) {
        const nd = c.nodes[j];
        const p = pts[j];
        const na = nd.a0 * (0.78 + 0.22 * Math.sin(clock * nd.w1 + nd.p1)) * a;
        if (na <= 0.01) continue;
        const glow = glowSprites[nd.ci];
        const gs = nd.r * 10;
        ctx.globalAlpha = na > 1 ? 1 : na;
        if (glow && gs >= 7)
          ctx.drawImage(glow, p.x - gs / 2, p.y - gs / 2, gs, gs);
        ctx.fillStyle = tint[nd.ci];
        ctx.beginPath();
        ctx.arc(p.x, p.y, nd.r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawMeteor() {
    if (!meteor) return;
    const k = Math.sin((Math.PI * meteor.life) / meteor.span);
    const tx = meteor.x - meteor.vx * meteor.tail;
    const ty = meteor.y - meteor.vy * meteor.tail;
    const mc = tintRgb[2];
    const g = ctx.createLinearGradient(tx, ty, meteor.x, meteor.y);
    g.addColorStop(0, rgba(mc, 0));
    g.addColorStop(0.65, rgba(mc, 0.3 * k));
    g.addColorStop(1, rgba(mc, 0.9 * k));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = g;
    ctx.lineWidth = meteor.lw;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(meteor.x, meteor.y);
    ctx.stroke();

    const head = meteor.lw * 1.6;
    ctx.globalAlpha = k > 1 ? 1 : k;
    ctx.fillStyle = tint[2];
    ctx.beginPath();
    ctx.arc(meteor.x, meteor.y, head, 0, TAU);
    ctx.fill();
    const glow = glowSprites[2];
    if (glow) {
      const size = head * 12;
      ctx.globalAlpha = k * 0.6;
      ctx.drawImage(glow, meteor.x - size / 2, meteor.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!w || !h) return;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    drawStars();
    drawConsts();
    drawMeteor();
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    if (!lastDraw || t - lastDraw >= FRAME_MS - 1) {
      const dt = lastDraw ? Math.min((t - lastDraw) / 1000, DT_CAP) : 0;
      lastDraw = t;
      clock += dt;
      step(dt);
      draw();
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf) return;
    lastDraw = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
  }

  const active = () => (root.getAttribute("data-bg") || "particles") === "stars";

  function sync() {
    if (!active() || document.hidden || document.body.classList.contains("at-cover")) {
      stop();
      return;
    }
    resize();
    if (motion.matches || narrow.matches) {
      stop();
      draw();
      return;
    }
    start();
  }

  readPalette();
  resize();
  sync();

  const ro = new ResizeObserver(sync);
  ro.observe(root);

  const mo = new MutationObserver(() => {
    readPalette();
    sync();
  });
  mo.observe(root, {
    attributes: true,
    attributeFilter: ["data-theme", "style", "data-bg"],
  });

  document.addEventListener("visibilitychange", sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  motion.addEventListener("change", sync);
  narrow.addEventListener("change", sync);
})();
