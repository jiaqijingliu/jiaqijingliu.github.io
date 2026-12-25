// 播放条与 audio 常驻 #view 外。首次操作才下载歌单、面板与播放逻辑。
const icons = {
  play: { d: "M8 5.4v13.2L19.4 12z" },
  prev: { d: "M6 5.4h2.4v13.2H6zM20.4 5.4v13.2L10.2 12z" },
  next: { d: "M15.6 5.4h2.4v13.2h-2.4zM3.6 5.4v13.2L13.8 12z" },
  pin: { d: "M9 6l6 6-6 6", line: true },
};

function button(action, label) {
  const icon = icons[action];
  const name = action === "prev" || action === "next" ? "step music-bar__step--" + action : action;
  return `<button type="button" class="music-bar__${name}" data-action="${action}" aria-label="${label}" title="${label}">
    <svg class="music-icon${icon.line ? " music-icon--line" : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="${icon.d}"/>
    </svg>
  </button>`;
}

export function initMusic() {
  if (document.getElementById("music-panel")) return;
  const audio = document.createElement("audio");
  audio.preload = "none";
  const panel = document.createElement("div");
  panel.id = "music-panel";
  panel.className = "music-panel";
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-label", "音乐播放器");
  panel.hidden = true;
  const bar = document.createElement("div");
  bar.className = "music-bar";
  bar.innerHTML = `
    <button type="button" class="music-bar__open" data-action="open" aria-label="打开播放器" aria-expanded="false" aria-controls="music-panel">
      <span class="music-bar__wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <img class="music-bar__cover" alt="" hidden />
      <span class="music-bar__title">音乐</span>
    </button>
    ${button("prev", "上一首")}${button("play", "播放")}${button("next", "下一首")}${button("pin", "展开播放条")}`;
  document.body.append(bar, panel, audio);
  const open = bar.querySelector(".music-bar__open");
  const pin = bar.querySelector(".music-bar__pin");

  function setPinned(on) {
    bar.classList.toggle("is-pinned", on);
    pin.setAttribute("aria-pressed", String(on));
    pin.title = on ? "收起播放条" : "展开播放条";
    pin.setAttribute("aria-label", pin.title);
  }
  let pinned = false;
  try { pinned = localStorage.getItem("music-pinned") === "1"; } catch {}
  setPinned(pinned);

  function setOpen(on) {
    bar.classList.toggle("is-open", on);
    panel.hidden = !on;
    open.setAttribute("aria-expanded", String(on));
    open.setAttribute("aria-label", on ? "关闭播放器" : "打开播放器");
  }

  let player;
  let loading;
  let intent;
  function close() {
    intent = null;
    setOpen(false);
    player?.("close");
  }

  async function activate(action) {
    if (player) return player(action);
    intent = action;
    setOpen(true);
    if (loading) return;
    panel.setAttribute("aria-busy", "true");
    panel.innerHTML = '<span role="status">正在打开播放器…</span>';
    try {
      loading = import("./player.js");
      const { initPlayer } = await loading;
      if (!intent) return;
      panel.replaceChildren();
      player = initPlayer({ bar, panel, audio, setOpen }, icons);
    } catch {
      if (!intent) return;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "music-retry";
      retry.textContent = "播放器加载失败，点这里重试";
      retry.onclick = () => activate(intent);
      panel.replaceChildren(retry);
      return;
    } finally {
      loading = null;
      panel.removeAttribute("aria-busy");
    }
    player(intent);
  }

  bar.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action || "open";
    if (action === "pin") {
      pinned = !pinned;
      setPinned(pinned);
      try { localStorage.setItem("music-pinned", pinned ? "1" : "0"); } catch {}
    } else if (action === "open" && !panel.hidden) close();
    else activate(action);
  });
  document.addEventListener("click", (event) => {
    if (panel.hidden) return;
    const path = event.composedPath();
    if (!path.includes(bar) && !path.includes(panel)) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    close();
    open.focus({ preventScroll: true });
  });
}
