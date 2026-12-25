interface ViewState {
  changed: boolean;
  initial: boolean;
  restoring: boolean;
}

function trackProgress(content: HTMLElement, resume: boolean, signal: AbortSignal) {
  const key = "reading:" + location.pathname;
  const bar = document.createElement("div");
  bar.className = "reading-progress";
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", "阅读进度");
  document.getElementById("nav")?.append(bar);

  // 相对正文末尾存储位置，切换字号或屏幕宽度后仍能回到相近的段落。
  let end = 0;
  let fraction = 0;
  let pending = 0;
  function paint() {
    const distance = end - window.innerHeight;
    const progress = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0;
    bar.style.transform = `scaleX(${progress})`;
    bar.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
  }
  function measure() {
    end = content.getBoundingClientRect().bottom + window.scrollY;
    paint();
  }
  function save() {
    if (!pending) return;
    window.clearTimeout(pending);
    pending = 0;
    try {
      if (fraction > 0) localStorage.setItem(key, String(fraction));
      else localStorage.removeItem(key);
    } catch { /* 禁用存储时仍能显示进度。 */ }
  }
  function onScroll() {
    paint();
    fraction = end > 0 ? Math.min(1, window.scrollY / end) : 0;
    window.clearTimeout(pending);
    pending = window.setTimeout(save, 350);
  }
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(content);
  const post = content.closest(".post");
  if (post) observer.observe(post);
  window.addEventListener("scroll", onScroll, { passive: true, signal });
  window.addEventListener("resize", measure, { signal });
  window.addEventListener("pagehide", save, { signal });
  document.addEventListener("visibilitychange", save, { signal });
  signal.addEventListener("abort", () => {
    save();
    bar.remove();
    observer.disconnect();
  });

  // 导航先处理历史坐标和标题锚点。普通访问才续读，并避开切页时的回顶。
  if (!resume || location.hash) return;
  let saved: number;
  try { saved = Number(localStorage.getItem(key)); } catch { return; }
  if (!(saved > 0 && saved <= 1)) return;
  // 切页时先等导航回顶，字库加载完成后按最终高度再校准。用户开始操作就停止校准。
  const input = new AbortController();
  const cancel = () => input.abort();
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    window.addEventListener(type, cancel, { passive: true, once: true, signal: input.signal });
  }
  signal.addEventListener("abort", cancel, { once: true });
  function restore() {
    if (input.signal.aborted || location.hash) return;
    measure();
    window.scrollTo(0, saved * end);
  }
  queueMicrotask(restore);
  requestAnimationFrame(async () => {
    await document.fonts.ready;
    restore();
    cancel();
  });
}

function addCopyButton(code: HTMLElement) {
  const pre = code.parentElement!;
  const block = document.createElement("div");
  block.className = "post-code";
  block.dataset.language = code.className.match(/\blanguage-([\w+-]+)/)?.[1] || "";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "复制代码";
  button.setAttribute("aria-live", "polite");
  let timer = 0;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent || "");
      button.textContent = "已复制";
    } catch {
      // 非安全上下文或浏览器禁用剪贴板时，保留手动复制的途径。
      code.classList.add("copy-manually");
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      button.textContent = "请手动复制";
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { button.textContent = "复制代码"; }, 2000);
  });
  pre.replaceWith(block);
  block.append(button, pre);
}

function enableGallery(content: HTMLElement, signal: AbortSignal) {
  if (typeof HTMLDialogElement === "undefined") return;
  const links = Array.from(content.querySelectorAll<HTMLAnchorElement>(".post-figure > a[href]"));
  let loading = false;
  links.forEach((link, index) => {
    link.title = "查看大图";
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", async event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
          event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (loading) return;
      loading = true;
      link.setAttribute("aria-busy", "true");
      try {
        const { showLightbox } = await import("./lightbox");
        if (!signal.aborted) showLightbox(links, index, signal);
      } catch {
        if (!signal.aborted) location.assign(link.href);
      } finally {
        link.removeAttribute("aria-busy");
        loading = false;
      }
    });
  });
}

export function initReading() {
  let active: AbortController | undefined;
  document.addEventListener("view:rendered", event => {
    const { initial, changed, restoring } = (event as CustomEvent<ViewState>).detail;
    if (!initial && !changed) return;
    active?.abort();
    const content = document.querySelector<HTMLElement>("#view .post__content");
    if (!content) return;
    active = new AbortController();
    content.querySelectorAll<HTMLElement>("pre > code").forEach(addCopyButton);
    enableGallery(content, active.signal);
    trackProgress(content, !restoring, active.signal);
  });
}
