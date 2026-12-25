// 只保留最近一次意向的 HTML 文本，点击后才解析，避免提前加载页面资源。
const DELAY = 150;
const TTL = 15_000;

function allowed() {
  const net = navigator.connection;
  return !document.hidden && navigator.onLine !== false && !net?.saveData &&
    !/^(slow-2g|2g|3g)$/.test(net?.effectiveType);
}

export function initPrefetch(urlFor) {
  let timer;
  let entry;

  function discard() {
    if (!entry) return;
    clearTimeout(entry.expiry);
    entry.controller.abort();
    entry = null;
  }

  function start(link) {
    const url = link.isConnected && allowed() && urlFor(link);
    if (!url || url.origin !== location.origin || url.pathname === location.pathname || url.pathname.startsWith("/game/") ||
        url.hash.startsWith("#/")) return;
    const key = url.pathname + url.search;
    if (entry?.key === key) return;
    discard();
    const controller = new AbortController();
    const item = { key, controller };
    entry = item;
    item.expiry = setTimeout(discard, TTL);
    item.html = fetch(url, {
      signal: controller.signal, mode: "same-origin", redirect: "error", priority: "low",
    }).then(async (response) => {
      if (response.status !== 200 || !/^text\/html\b/i.test(response.headers.get("content-type"))) return null;
      const html = await response.text();
      return html.includes('<main id="view"') ? html : null;
    }).catch(() => null).then((html) => {
      if (!html && entry === item) discard();
      return html;
    });
  }

  function intent(event) {
    const link = event.target.closest("a[href]");
    if (!link || link.contains(event.relatedTarget)) return;
    if (event.type === "pointerover" && (event.pointerType !== "mouse" || event.buttons)) return;
    if (event.type === "focusin" && !link.matches(":focus-visible")) return;
    clearTimeout(timer);
    if (allowed()) timer = setTimeout(() => start(link), DELAY);
  }
  function leave(event) {
    const link = event.target.closest("a[href]");
    if (link && !link.contains(event.relatedTarget)) clearTimeout(timer);
  }
  document.addEventListener("pointerover", intent);
  document.addEventListener("pointerout", leave);
  document.addEventListener("focusin", intent);
  document.addEventListener("focusout", leave);
  function checkAvailability() {
    if (allowed()) return;
    clearTimeout(timer);
    discard();
  }
  document.addEventListener("visibilitychange", checkAvailability);
  navigator.connection?.addEventListener?.("change", checkAvailability);

  return async function loadHtml(url, signal) {
    clearTimeout(timer);
    if (entry && entry.key === url.pathname + url.search) {
      // 点击接管已有请求，后续悬停或切到后台不会取消正在进行的导航。
      const item = entry;
      entry = null;
      clearTimeout(item.expiry);
      signal.addEventListener("abort", () => item.controller.abort(), { once: true });
      const html = await item.html;
      signal.throwIfAborted();
      if (html) return { html, missing: false };
    } else {
      discard();
    }
    const response = await fetch(url, { signal, mode: "same-origin" });
    const missing = response.status === 404;
    if (!response.ok && !missing) throw new Error("页面请求失败");
    return { html: await response.text(), missing };
  };
}
