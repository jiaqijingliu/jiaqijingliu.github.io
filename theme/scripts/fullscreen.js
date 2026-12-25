// 网站和牌桌分别请求自己的元素全屏。以浏览器事件为准，覆盖 Esc 和系统手势退出。
export function bindFullscreen(target, button, { signal, note, fitWindow = false } = {}) {
  const supported = document.fullscreenEnabled && target.requestFullscreen;
  if (!supported && !fitWindow) {
    button.closest(".theme-panel__row").hidden = true;
    return;
  }

  const label = button.querySelector("span");
  const initial = label.textContent;
  const icon = button.querySelector("path");
  const expand = icon.getAttribute("d");
  let inWindow = false;
  let busy = false;

  const isNative = () => document.fullscreenElement === target;
  function sync() {
    const active = inWindow || isNative();
    if (fitWindow) target.toggleAttribute("data-expanded", active);
    button.title = label.textContent = active ? "退出全屏" : initial;
    button.setAttribute("aria-label", button.title);
    icon.setAttribute("d", active ? "M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6" : expand);
    if (note) note.hidden = true;
  }

  async function toggle() {
    if (busy) return;
    busy = true;
    try {
      if (inWindow) inWindow = false;
      else if (isNative()) await document.exitFullscreen();
      else if (supported) await target.requestFullscreen();
      else inWindow = true;
    } catch {
      // 例如嵌入预览未授权全屏时，仍可让牌桌占满视口。
      if (fitWindow && !isNative() && target.isConnected) inWindow = true;
      else if (note) note.hidden = false;
      if (!inWindow) return;
    } finally {
      busy = false;
    }
    if (!signal?.aborted) sync();
  }

  button.addEventListener("click", toggle, { signal });
  document.addEventListener("fullscreenchange", () => {
    inWindow = false;
    sync();
  }, { signal });
  if (fitWindow) {
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && inWindow && !target.querySelector("dialog[open]")) {
        inWindow = false;
        sync();
        button.focus({ preventScroll: true });
      }
    }, { signal });
  }
  sync();
}
