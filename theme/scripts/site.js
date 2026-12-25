import { bindFullscreen } from "./fullscreen.js";

(function () {
  "use strict";

  const root = document.documentElement;

  function store(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {}
  }
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function drop(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  const DEFAULT_THEME = "dark";
  const DEFAULT_COLOR = "#ffffff";

  const PRESET_COLORS = [
    "#2e7be0",
    "#16a34a",
    "#9333ea",
    "#db2777",
    "#ea580c",
    "#0d9488",
  ];

  const darkToggleBtn = document.getElementById("dark-toggle");
  const darkLabel = document.getElementById("dark-toggle-label");
  const colorPicker = document.getElementById("theme-color-picker");
  const themeToggleBtn = document.getElementById("theme-toggle-btn");
  const themePanel = document.getElementById("theme-panel");
  const swatchesBox = document.getElementById("theme-swatches");

  const screenButton = document.getElementById("site-fullscreen");
  if (screenButton) bindFullscreen(root, screenButton, {
    note: document.getElementById("site-fullscreen-note"),
  });

  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function starsLocked() {
    return root.getAttribute("data-bg") === "stars";
  }

  function setTheme(theme, persist) {
    if (theme === "light" && starsLocked()) return;
    root.setAttribute("data-theme", theme);
    if (persist !== false) store("theme", theme);
    applyThemeColor();
    updateDarkButton();
  }

  function updateDarkButton() {
    if (!darkToggleBtn || !darkLabel) return;
    const dark = currentTheme() === "dark";
    darkLabel.textContent = dark ? "浅色" : "深色";
    darkToggleBtn.setAttribute("aria-label", dark ? "切换为浅色" : "切换为深色");
  }

  function syncStarsLock() {
    if (!darkToggleBtn) return;
    const locked = starsLocked();
    darkToggleBtn.disabled = locked;
    darkToggleBtn.title = locked ? "星空只在深色背景下可用" : "";
  }

  if (darkToggleBtn) {
    darkToggleBtn.addEventListener("click", () => {
      setTheme(currentTheme() === "dark" ? "light" : "dark");
    });
  }

  const CUSTOM_KEY = "theme-color-custom";

  let themeColor = read("theme-color") || DEFAULT_COLOR;
  let customColor = read(CUSTOM_KEY) || DEFAULT_COLOR;
  let customSwatch = null;

  const isHex = (c) => /^#[0-9a-f]{6}$/i.test(String(c));

  const { themeAccent, onPrimary } = window.__fpColor;

  function applyThemeColor() {
    const c = themeAccent(themeColor, currentTheme());
    root.style.setProperty("--primary", c);
    root.style.setProperty("--on-primary", onPrimary(c));
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (bg) themeMeta.setAttribute("content", bg);
    }
  }

  function markSwatch(color) {
    if (!swatchesBox) return;
    const want = String(color).toLowerCase();
    swatchesBox.querySelectorAll(".swatch").forEach((b) => {
      b.classList.toggle("is-on", b.dataset.color === want);
      b.setAttribute("aria-pressed", String(b.dataset.color === want));
    });
  }

  function setCustomColor(color) {
    customColor = color;
    store(CUSTOM_KEY, color);
    if (!customSwatch) return;
    customSwatch.dataset.color = color;
    customSwatch.style.background = color;
    customSwatch.title = "自定义 " + color;
    customSwatch.setAttribute("aria-label", "自定义主题色 " + color);
  }

  function setThemeColor(color, persist) {
    themeColor = isHex(color) ? color : DEFAULT_COLOR;
    applyThemeColor();
    if (persist !== false) store("theme-color", themeColor);
    if (colorPicker) colorPicker.value = themeColor;
    markSwatch(themeColor);
  }

  if (colorPicker) {
    colorPicker.addEventListener("input", (e) => {
      setCustomColor(e.target.value);
      setThemeColor(e.target.value);
    });
  }

  if (swatchesBox) {
    PRESET_COLORS.forEach((color) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch";
      btn.dataset.color = color;
      btn.style.background = color;
      btn.title = color;
      btn.setAttribute("aria-label", "主题色 " + color);
      btn.addEventListener("click", () => setThemeColor(color));
      swatchesBox.appendChild(btn);
    });

    customSwatch = document.createElement("button");
    customSwatch.type = "button";
    customSwatch.className = "swatch swatch--custom";
    customSwatch.addEventListener("click", () => setThemeColor(customColor));
    swatchesBox.appendChild(customSwatch);
    setCustomColor(customColor);
  }

  const WIDTHS = {
    sm: { label: "窄" },
    md: { label: "标准" },
    lg: { label: "宽" },
  };
  const NARROW_MQ =
    "(max-width: 700px), (pointer: coarse) and (orientation: landscape) and (max-width: 999px) and (max-height: 700px)";
  const defaultWidth = () => (window.matchMedia(NARROW_MQ).matches ? "lg" : "md");
  const SELECTS = {
    off: { label: "不可选中", title: "鼠标无法选中文字" },
    on: { label: "可选中", title: "恢复正常的文字选中" },
  };
  const BACKGROUNDS = {
    particles: { label: "粒子", title: "缓慢漂移的光点，跟着鼠标走" },
    stars: { label: "星空", title: "夜空与星星，会一并切到深色主题" },
    off: { label: "关闭", title: "不要任何背景效果" },
  };

  const optionGroups = [
    {
      boxId: "width-opts",
      attr: "data-width",
      storeKey: "content-width",
      dict: WIDTHS,
      fallback: defaultWidth,
    },
    {
      boxId: "select-opts",
      attr: "data-select",
      storeKey: "text-select",
      dict: SELECTS,
      fallback: "off",
    },
    {
      boxId: "bg-opts",
      attr: "data-bg",
      storeKey: "background",
      dict: BACKGROUNDS,
      fallback: "particles",
      onApply: (k) => {
        if (k === "stars") setTheme("dark");
      },
    },
  ];

  function applyGroup(g, key, notify) {
    const fb = typeof g.fallback === "function" ? g.fallback() : g.fallback;
    const k = g.dict[key] ? key : fb;
    root.setAttribute(g.attr, k);
    if (g.box) {
      g.box.querySelectorAll(".theme-opt").forEach((b) => {
        b.classList.toggle("is-on", b.dataset.key === k);
        b.setAttribute("aria-pressed", String(b.dataset.key === k));
      });
    }
    if (notify && g.onApply) g.onApply(k);
    if (g.attr === "data-bg") syncStarsLock();
  }

  function buildOptionGroups() {
    optionGroups.forEach((g) => {
      const box = document.getElementById(g.boxId);
      if (!box) return;
      g.box = box;

      Object.keys(g.dict).forEach((key) => {
        const item = g.dict[key];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "theme-opt";
        btn.dataset.key = key;
        btn.textContent = item.label;
        btn.title = item.title || item.label;
        btn.addEventListener("click", () => {
          applyGroup(g, key, true);
          store(g.storeKey, key);
        });
        box.appendChild(btn);
      });

      applyGroup(g, read(g.storeKey));
    });
  }

  const fontRange = document.getElementById("font-size-range");
  const fontValue = document.getElementById("font-size-value");
  const FONT_MIN = 13;
  const FONT_MAX = 20;
  const FONT_DEFAULT = 16;

  function syncFontUI(px) {
    if (fontRange) fontRange.value = String(px);
    if (fontValue) fontValue.textContent = px + "px";
  }

  function setFontSize(px, persist) {
    const n = Math.min(Math.max(Number(px) || FONT_DEFAULT, FONT_MIN), FONT_MAX);
    root.style.fontSize = n + "px";
    syncFontUI(n);
    if (persist !== false) store("font-size", String(n));
  }

  if (fontRange) {
    fontRange.addEventListener("input", (e) => setFontSize(e.target.value));
  }

  const DOCKS = ["left", "right"];

  function clampPct(p) {
    return Math.min(Math.max(p, 6), 94);
  }

  function setDock(side, pct, persist) {
    const s = DOCKS.indexOf(side) >= 0 ? side : "right";
    root.setAttribute("data-dock", s);
    root.toggleAttribute("data-dock-custom", persist !== false);
    if (typeof pct === "number") {
      root.style.setProperty("--dock-y", clampPct(pct) + "%");
    }
    if (persist !== false) {
      store("toggle-dock", s);
      if (typeof pct === "number") store("toggle-y", String(clampPct(pct)));
    }
  }

  function placePanel() {
    if (!themePanel || themePanel.hidden) return;
    const vv = window.visualViewport;
    const vh = vv ? vv.height : window.innerHeight;
    const r = themeToggleBtn.getBoundingClientRect();
    const h = themePanel.offsetHeight;
    const minTop = !root.hasAttribute("data-dock-custom") && r.top < 48 ? r.bottom + 8 : 12;
    const maxTop = Math.max(vh - h - 12, 12);
    const top = Math.min(Math.max(r.top + r.height / 2 - h / 2, minTop), maxTop);
    themePanel.style.top = top + "px";
  }

  function openPanel() {
    if (!themePanel || !themeToggleBtn) return;
    themePanel.hidden = false;
    themeToggleBtn.setAttribute("aria-expanded", "true");
    themeToggleBtn.classList.add("is-open");
    placePanel();
  }

  function closePanel() {
    if (!themePanel || !themeToggleBtn) return;
    themePanel.hidden = true;
    themeToggleBtn.setAttribute("aria-expanded", "false");
    themeToggleBtn.classList.remove("is-open");
  }

  let suppressClick = false;

  if (themeToggleBtn && themePanel) {
    let drag = null;

    themeToggleBtn.addEventListener("pointerdown", (e) => {
      if (e.button && e.button !== 0) return;
      suppressClick = false;

      const r = themeToggleBtn.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        offsetX: e.clientX - r.left,
        offsetY: e.clientY - r.top,
        startX: e.clientX,
        startY: e.clientY,
        size: r.width,
        moved: false,
      };
      themeToggleBtn.setPointerCapture(e.pointerId);
    });

    themeToggleBtn.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;

      if (!drag.moved) {
        const far = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
        // 点击时允许指针轻微抖动，避免无意中保存新的停靠位置。
        if (far < (e.pointerType === "touch" ? 10 : 8)) return;
        drag.moved = true;
        themeToggleBtn.classList.add("is-dragging");
        closePanel();
      }

      const maxX = window.innerWidth - drag.size - 4;
      const maxY = window.innerHeight - drag.size - 4;
      const x = Math.min(Math.max(e.clientX - drag.offsetX, 4), maxX);
      const y = Math.min(Math.max(e.clientY - drag.offsetY, 4), maxY);
      themeToggleBtn.style.left = x + "px";
      themeToggleBtn.style.top = y + "px";
    });

    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved;
      drag = null;

      if (moved) {
        const r = themeToggleBtn.getBoundingClientRect();
        const side = r.left + r.width / 2 < window.innerWidth / 2 ? "left" : "right";
        const pct = ((r.top + r.height / 2) / window.innerHeight) * 100;
        setDock(side, pct);
        suppressClick = true;
      }

      themeToggleBtn.classList.remove("is-dragging");
      themeToggleBtn.style.left = "";
      themeToggleBtn.style.top = "";
    }

    themeToggleBtn.addEventListener("pointerup", endDrag);
    themeToggleBtn.addEventListener("pointercancel", endDrag);

    themeToggleBtn.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (themePanel.hidden) openPanel();
      else closePanel();
    });

    document.addEventListener("click", (e) => {
      if (
        !themePanel.hidden &&
        !themePanel.contains(e.target) &&
        !themeToggleBtn.contains(e.target)
      ) {
        closePanel();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !themePanel.hidden) {
        closePanel();
        themeToggleBtn.focus({ preventScroll: true });
      }
    });
    new ResizeObserver(placePanel).observe(themePanel);
    window.addEventListener("resize", placePanel);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", placePanel);
    }
  }

  const resetBtn = document.getElementById("theme-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      [
        "theme",
        "theme-color",
        CUSTOM_KEY,
        "logo-font",
        "text-font",
        "font-size",
        "content-width",
        "text-select",
        "background",
        "toggle-dock",
        "toggle-y",
        "toggle-corner",
        "font-scale",
      ].forEach(drop);

      setCustomColor(DEFAULT_COLOR);
      setTheme(DEFAULT_THEME, false);
      setThemeColor(DEFAULT_COLOR, false);
      optionGroups.forEach((g) => applyGroup(g));
      root.style.removeProperty("font-size");
      syncFontUI(FONT_DEFAULT);
      setDock("right", 45, false);
      closePanel();
    });
  }

  const navEl = document.getElementById("nav");
  if (navEl) {
    const menu = document.getElementById("nav-toggle");
    if (menu) {
      document.addEventListener("click", (e) => {
        if (menu.checked && (!navEl.contains(e.target) || e.target.closest("a"))) {
          menu.checked = false;
        }
      });
      document.addEventListener("keydown", (e) => {
        if (menu.checked && e.key === "Escape") {
          menu.checked = false;
          menu.focus({ preventScroll: true });
        }
      });
      document.addEventListener("focusin", (e) => {
        if (menu.checked && !navEl.contains(e.target)) menu.checked = false;
      });
      window.addEventListener("resize", () => {
        if (menu.checked && !menu.getClientRects().length) menu.checked = false;
      });
    }
    const syncNavState = () => {
      const home = document.getElementById("view").dataset.route === "home";
      document.body.classList.toggle("at-cover", home && window.scrollY < 16);
      navEl.classList.toggle("is-scrolled", window.scrollY >= (home ? 16 : 8));
    };
    syncNavState();
    window.addEventListener("scroll", syncNavState, { passive: true });
    window.addEventListener("resize", syncNavState, { passive: true });
    document.addEventListener("view:rendered", syncNavState);
  }

  document.addEventListener("click", (e) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    const link = e.target.closest("main .post a[href^='#']");
    if (!link) return;
    const href = link.getAttribute("href");
    if (href.startsWith("#/")) return;

    let id = href.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch (err) {
    }
    const target = id && document.getElementById(id);
    if (!target) return;

    e.preventDefault();
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    });
  });

  const tocWide = window.matchMedia("(min-width: 1080px)");
  let tocItems = [];

  function updateTocActive() {
    if (!tocItems.length) return;
    const line = (document.getElementById("nav")?.offsetHeight || 0) + 24;
    let current = tocItems[0];
    for (const it of tocItems) {
      if (it.el.getBoundingClientRect().top > line) break;
      current = it;
    }
    for (const it of tocItems) {
      it.a.classList.toggle("is-active", it === current);
    }
  }

  function syncToc() {
    document.querySelectorAll(".post-toc__box").forEach((box) => {
      box.open = tocWide.matches;
    });
    tocItems = [];
    document.querySelectorAll(".post-toc a[href^='#']").forEach((a) => {
      let id = a.getAttribute("href").slice(1);
      try {
        id = decodeURIComponent(id);
      } catch (err) {}
      const el = id && document.getElementById(id);
      if (el) tocItems.push({ a, el });
    });
    updateTocActive();
  }

  let tocTicking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (!tocItems.length || tocTicking) return;
      tocTicking = true;
      requestAnimationFrame(() => {
        tocTicking = false;
        updateTocActive();
      });
    },
    { passive: true }
  );

  document.addEventListener("view:rendered", syncToc);
  tocWide.addEventListener("change", syncToc);
  syncToc();

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  updateDarkButton();
  buildOptionGroups();

  const storedSize = Number(read("font-size"));
  if (storedSize) {
    root.style.fontSize = Math.min(Math.max(storedSize, FONT_MIN), FONT_MAX) + "px";
    syncFontUI(storedSize);
  } else {
    syncFontUI(FONT_DEFAULT);
  }

  setThemeColor(themeColor, false);
})();
