import { paths } from "site:config";
import { initPrefetch } from "./prefetch.js";

// 每个地址都有完整的静态页。只增强本站页面之间的普通点击，保留播放器和 #view。
// 列表来自 site.config.js。笔记沿用固定路径，写新文章不需要重新下载脚本。
const sitePaths = new Set(paths);
const sitePath = (path) => sitePaths.has(path) || /^\/blog\/[a-z0-9-]+\.html$/.test(path);
const gameAssets = "link[data-game-style][href], script[data-game-script][src]";

function siteUrl(link) {
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download") ||
      (link.target && link.target !== "_self") || link.relList.contains("external")) return;
  const url = new URL(link.href);
  if (url.origin === location.origin && sitePath(url.pathname)) return url;
}

function decode(value) {
  try { return decodeURIComponent(value); }
  catch { return value; }
}

// 旧分享链接仍然有效。只有已知的路径能从 hash 变成 URL，标签只作为搜索参数。
function resolveLegacy(url) {
  if (!url.hash.startsWith("#/")) return url;
  const [route, sub] = url.hash.slice(2).split("/");
  const target = new URL("/", url);
  if (route === "post") {
    target.pathname = /^[a-z0-9-]+$/.test(sub || "") ? `/blog/${sub}.html` : "/blog/";
  } else if (route === "game") {
    const path = `/game/${sub}/`;
    target.pathname = sitePath(path) ? path : "/game/";
  } else if (route === "blog") {
    target.pathname = "/blog/";
    if (sub) target.searchParams.set("q", decode(sub));
  } else if (route === "copyright") {
    target.pathname = "/copyright.html";
  } else if (["home", "projects", "about"].includes(route)) {
    if (route !== "home") target.pathname = `/${route}/`;
    if (sub) target.hash = sub + "-item";
  }
  return target;
}

function displayPage(view, page, main) {
  for (const tag of document.head.querySelectorAll("[data-seo]")) tag.remove();
  document.head.append(...page.head.querySelectorAll("[data-seo]"));
  // 先加入新字库。焦点离开旧链接时浏览器可能同步排版，过早撤掉旧字库
  // 会让仍在页面上的文字误触发大量动态补字请求。
  const before = document.head.querySelector("[data-page-font]");
  const next = page.head.querySelector("[data-page-font]");
  if (next) document.head.append(next);
  view.dataset.route = main.dataset.route;
  if (main.dataset.game) view.dataset.game = main.dataset.game;
  else delete view.dataset.game;
  view.replaceChildren(...main.childNodes);
  if (next) before?.remove();
}

// 游戏脚本只注册一次，切页时由 view:rendered 通知挂载和清理。并发进入同一游戏时共用加载任务，
// 失败则删除标记，下一次点击可以重试。已加载的资源直接查 DOM，不缓存页面。
const loading = new WeakMap();
function loadAsset(source) {
  const script = source.tagName === "SCRIPT";
  const attr = script ? "src" : "href";
  const url = new URL(source.getAttribute(attr), location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/assets/")) {
    throw new Error("无效的游戏资源地址");
  }
  for (const node of document.querySelectorAll(gameAssets)) {
    if (node[attr] === url.href) return loading.get(node);
  }
  // DOMParser 产生的 script 不会执行，需要显式创建独立节点。
  const node = document.createElement(script ? "script" : "link");
  node.setAttribute(script ? "data-game-script" : "data-game-style", "");
  if (!script) node.rel = "stylesheet";
  node[attr] = url.href;
  const task = new Promise((resolve, reject) => {
    node.onload = resolve;
    node.onerror = () => {
      node.remove();
      reject(new Error("游戏资源加载失败"));
    };
  });
  loading.set(node, task);
  document.head.append(node);
  return task;
}

async function parsePage({ html, missing }) {
  const page = new DOMParser().parseFromString(html, "text/html");
  const main = page.querySelector("main#view[data-route]");
  if (!main || (missing && main.dataset.route !== "error")) {
    throw Object.assign(new Error("页面不可用"), { missing });
  }
  if (main.dataset.route === "game") {
    await Promise.all(Array.from(page.querySelectorAll(gameAssets), loadAsset));
  }
  return { page, main };
}

function showError(view, missing) {
  const title = missing ? "页面不存在" : "页面加载失败";
  for (const tag of document.head.querySelectorAll("[data-seo]")) tag.remove();
  document.head.insertAdjacentHTML("beforeend",
    `<title data-seo>${title}</title><meta data-seo name="robots" content="noindex">`);
  document.title += " | " + document.querySelector(".nav-brand").textContent.trim();
  view.dataset.route = "error";
  delete view.dataset.game;
  view.innerHTML = `<section class="hero"><h1>${title}</h1><p>${missing
    ? '链接可能已失效。<a href="/">返回首页</a>'
    : '请检查网络后<a>重新加载</a>。'}</p></section>`;
  if (!missing) view.querySelector("a").href = location.href;
}

function moveToContent(view, url, keyboard, position, initial) {
  const section = url.hash && document.getElementById(decode(url.hash.slice(1)));
  if (keyboard) {
    const target = (section || view).querySelector("h1, h2") || section || view;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  if (position) window.scrollTo(...position);
  else if (section) {
    const smooth = !initial && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
  } else if (!initial) window.scrollTo(0, 0);
}

export function initNavigation() {
  const view = document.getElementById("view");
  if (!view || !/^https?:$/.test(location.protocol)) return;

  // 返回同一网址的不同历史记录也要各自记住阅读位置。只保留最近 64 条坐标，
  // 切换时记录，不在每次滚动时写 history。等待请求期间仍显示的是上一页。
  history.scrollRestoration = "manual";
  const positions = new Map();
  let key = Date.now();
  let entry;
  let rendered = location.pathname + location.search;
  let pending;
  const loadHtml = initPrefetch((link) => !pending && siteUrl(link));

  async function navigate(url, { initial = false, pop = false, keyboard = false } = {}) {
    const different = url.href !== location.href;
    if (pending && !pop && !different) return;
    if (pending) pending.abort();
    else if (!initial) {
      positions.set(entry, [window.scrollX, window.scrollY]);
      if (positions.size > 64) positions.delete(positions.keys().next().value);
    }
    if (!initial && !pop && different) {
      history.pushState({ navKey: ++key }, "", url);
    } else if (!history.state?.navKey || different) {
      history.replaceState({ ...history.state, navKey: ++key }, "", url);
    }
    entry = history.state.navKey;
    const pageKey = url.pathname + url.search;
    // 博客筛选使用 replaceState。同一列表的不同记录只需让 filters.js 重读地址，
    // 即使 URL 第一次渲染后被改过，也不用再下载或替换整份列表。
    const sameBlog = url.pathname === "/blog/" && view.dataset.route === "blog";
    const changed = pageKey !== rendered || (sameBlog && (different || pop)) ||
      (!initial && view.dataset.route === "error");
    if (changed && !sameBlog) {
      pending = new AbortController();
      const { signal } = pending;
      view.setAttribute("aria-busy", "true");
      try {
        const source = await loadHtml(url, signal);
        if (signal.aborted) return;
        const { page, main } = await parsePage(source);
        if (signal.aborted) return;
        displayPage(view, page, main);
      } catch (error) {
        if (signal.aborted) return;
        showError(view, error.missing);
      }
    }
    rendered = pageKey;
    pending = null;
    view.removeAttribute("aria-busy");
    const route = view.dataset.route === "post" ? "blog" : view.dataset.route;
    for (const link of document.querySelectorAll("#nav a[data-route]")) {
      const active = link.dataset.route === route;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const menu = document.getElementById("nav-toggle");
    if (menu) menu.checked = false;
    document.dispatchEvent(new CustomEvent("view:rendered", { detail: { initial, changed, restoring: Boolean(pop && positions.has(entry)) } }));
    moveToContent(view, url, keyboard, pop && positions.get(entry), initial && !changed);
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
        event.metaKey || event.altKey || event.shiftKey) return;
    const url = siteUrl(event.target.closest("a[href]"));
    if (!url) return;
    // 文章目录和普通的页内锚点交给原本的处理逻辑。
    if (url.hash && !url.hash.startsWith("#/") && url.hash !== "#notes-item" &&
        url.pathname + url.search === rendered) return;
    event.preventDefault();
    navigate(resolveLegacy(url), { keyboard: event.detail === 0 });
  });
  window.addEventListener("popstate", () => {
    navigate(resolveLegacy(new URL(location.href)), { pop: true });
  });
  navigate(resolveLegacy(new URL(location.href)), { initial: true });
}
