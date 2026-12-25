function initParticles() {
  const canvas = document.querySelector(".particle-field");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const conn = navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""))) {
    canvas.remove();
    return;
  }

  const viewport = document.documentElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia(
    "(max-width: 700px), (pointer: coarse) and (orientation: landscape) and (max-width: 999px) and (max-height: 700px)"
  );

  const wantsParticles = () =>
    (viewport.getAttribute("data-bg") || "particles") === "particles";

  const LINK = 130;
  const PULL = 170;
  const SEP = 30;
  const SEP_F = 1.6;
  const HOLD = 0.12;
  const HOLD_MIN = 4;
  const MAX_DOTS = 90;
  const FRAME_MS = 1000 / 30;

  let dots = [];
  let w = 0;
  let h = 0;
  let raf = 0;
  let lastDraw = 0;
  const pointer = { x: -1e4, y: -1e4 };
  let pullCut2 = 0;

  const readVar = (name, fallback) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    fallback;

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

  function particleColor() {
    const p = rgbOf(readVar("--primary", "rgb(46, 123, 224)"));
    const bgc = rgbOf(readVar("--bg", "#ffffff"));
    const lum = (0.2126 * bgc[0] + 0.7152 * bgc[1] + 0.0722 * bgc[2]) / 255;
    const k = lum > 0.5 ? 0.7 : 1.3;
    const mix = (v) =>
      Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1));
    return "rgb(" + p.map(mix).join(", ") + ")";
  }
  let color = particleColor();

  const makeDot = () => {
    let first = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      const p = {
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.22,
        r: Math.random() * 1.4 + 0.7,
        d2: 0,
      };
      if (!first) first = p;
      let clear = true;
      for (const q of dots) {
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (dx * dx + dy * dy < SEP * SEP) {
          clear = false;
          break;
        }
      }
      if (clear) return p;
    }
    return first;
  };

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (Math.abs(r.width - w) < 2 && Math.abs(r.height - h) < 2) return;

    w = r.width;
    h = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.min(MAX_DOTS, Math.round((w * h) / 26000));
    while (dots.length > count) dots.pop();
    while (dots.length < count) dots.push(makeDot());
  }

  function attract(elapsed) {
    pullCut2 = 0;
    if (pointer.x < -1e3 || !dots.length) return;

    for (const d of dots) {
      const dx = pointer.x - d.x;
      const dy = pointer.y - d.y;
      d.d2 = dx * dx + dy * dy;
    }

    const hold = Math.max(HOLD_MIN, Math.round(dots.length * HOLD));
    let cut = -1;
    for (let k = 0; k < hold; k++) {
      let best = Infinity;
      for (const d of dots) if (d.d2 > cut && d.d2 < best) best = d.d2;
      cut = best;
    }
    cut = Math.min(cut, PULL * PULL);
    pullCut2 = cut;

    for (const d of dots) {
      if (d.d2 > cut) continue;
      const dist = Math.sqrt(d.d2);
      if (dist < 0.001) continue;
      const f = 1 - (1 - (1 - dist / PULL) * 0.035) ** elapsed;
      d.x += (pointer.x - d.x) * f;
      d.y += (pointer.y - d.y) * f;
    }
  }

  function step(elapsed) {
    attract(elapsed);

    for (const d of dots) {
      d.x += d.vx * elapsed;
      d.y += d.vy * elapsed;

      if (d.x < -20) d.x = w + 20;
      else if (d.x > w + 20) d.x = -20;
      if (d.y < -20) d.y = h + 20;
      else if (d.y > h + 20) d.y = -20;
    }

    separate();
  }

  function separate() {
    for (let i = 0; i < dots.length; i++) {
      const a = dots[i];
      for (let j = i + 1; j < dots.length; j++) {
        const b = dots[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= SEP * SEP) continue;
        if (d2 < 1e-6) {
          a.x -= 0.5;
          b.x += 0.5;
          continue;
        }
        const d = Math.sqrt(d2);
        const u = ((1 - d / SEP) * SEP_F) / d;
        const ox = dx * u;
        const oy = dy * u;
        a.x -= ox;
        a.y -= oy;
        b.x += ox;
        b.y += oy;
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;

    for (let i = 0; i < dots.length; i++) {
      const a = dots[i];

      for (let j = i + 1; j < dots.length; j++) {
        const b = dots[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > LINK * LINK) continue;
        ctx.globalAlpha = (1 - Math.sqrt(d2) / LINK) * 0.3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      if (pointer.x > -1e3) {
        const dx = pointer.x - a.x;
        const dy = pointer.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= pullCut2) {
          ctx.globalAlpha = (1 - Math.sqrt(d2) / PULL) * 0.45;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.stroke();
        }
      }
    }

    ctx.globalAlpha = 0.5;
    for (const d of dots) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    if (!lastDraw || t - lastDraw >= FRAME_MS - 1) {
      // 按实际间隔换算原有 60 Hz 速度，避免高刷新率屏幕重复计算粒子间距。
      const elapsed = lastDraw ? Math.min(3, (t - lastDraw) * 60 / 1000) : 1;
      lastDraw = t;
      step(elapsed);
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

  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    },
    { passive: true }
  );
  viewport.addEventListener("pointerleave", () => {
    pointer.x = -1e4;
    pointer.y = -1e4;
  });

  function syncRun() {
    if (!wantsParticles() || narrow.matches || document.hidden || document.body.classList.contains("at-cover")) {
      stop();
      return;
    }
    resize();
    if (motion.matches) {
      stop();
      draw();
      return;
    }
    start();
  }

  const ro = new ResizeObserver(syncRun);
  ro.observe(viewport);

  const mo = new MutationObserver(() => {
    color = particleColor();
    syncRun();
  });
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "style", "data-bg"],
  });

  resize();

  document.addEventListener("visibilitychange", syncRun);
  new MutationObserver(syncRun).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  motion.addEventListener("change", syncRun);
  narrow.addEventListener("change", syncRun);
  syncRun();
}

initParticles();
