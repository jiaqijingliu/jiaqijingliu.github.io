import { music as CONFIG } from "site:config";

export function initPlayer(el, icons) {
  const KEY = {
    volume: "music-volume",
    track: "music-track",
    time: "music-time",
    mode: "music-mode",
  };

  const MODES = ["list", "one", "random"];
  const MODE_LABEL = { list: "列表循环", one: "单曲循环", random: "随机播放" };
  const MODE_ICON = { list: "modeList", one: "modeOne", random: "modeRandom" };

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

  function saveDataOn() {
    const conn = navigator.connection;
    return !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "")));
  }

  let tracks = [];
  let index = 0;
  let loaded = false;
  let epIndex = 0;
  let epTried = new Set();
  let netAllowed = !saveDataOn();
  let pendingSeek = 0;
  let restoreTime = 0;
  let scrubbing = false;
  let playRequest = 0;
  let fails = 0;
  let mode = "list";

  const NS = "http://www.w3.org/2000/svg";
  const ICONS = {
    ...icons,
    pause: { d: "M7.6 5.4h3.2v13.2H7.6zM13.2 5.4h3.2v13.2h-3.2z" },
    vol: { d: "M11.2 5.2L6.8 9H3.4v6h3.4l4.4 3.8zM15.4 9.2a4 4 0 010 5.6", line: true },
    modeList: {
      d: "M17.5 3.5L21 7l-3.5 3.5M3.5 11V9.5A3.5 3.5 0 017 6h14M6.5 20.5L3 17l3.5-3.5M20.5 13v1.5a3.5 3.5 0 01-3.5 3.5H3",
      line: true,
    },
    modeOne: {
      d: "M17.5 3.5L21 7l-3.5 3.5M3.5 11V9.5A3.5 3.5 0 017 6h14M6.5 20.5L3 17l3.5-3.5M20.5 13v1.5a3.5 3.5 0 01-3.5 3.5H3M11.4 10.4l1.6-1v5.2",
      line: true,
    },
    modeRandom: {
      d: "M16.6 3.4h4v4M4.4 19.6l15.2-15.2M20.6 16.6v4h-4M15.4 15.4l5.2 5.2M4.4 4.4l5.2 5.2",
      line: true,
    },
  };

  function mkIcon(name) {
    const spec = ICONS[name];
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "music-icon" + (spec.line ? " music-icon--line" : ""));
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", spec.d);
    svg.append(path);
    return svg;
  }

  function mkBtn(className, text, label) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.textContent = text;
    b.setAttribute("aria-label", label);
    return b;
  }

  function mkIconBtn(className, icon, label) {
    const b = mkBtn(className, "", label);
    b.title = label;
    b.append(mkIcon(icon));
    return b;
  }

  function setBtnIcon(btn, name) {
    const spec = ICONS[name];
    const svg = btn.querySelector("svg");
    svg.querySelector("path").setAttribute("d", spec.d);
    svg.setAttribute("class", "music-icon" + (spec.line ? " music-icon--line" : ""));
  }

  function buildPanel() {
    el.cover = el.bar.querySelector(".music-bar__cover");
    el.title = el.bar.querySelector(".music-bar__title");
    el.play = el.bar.querySelector(".music-bar__play");

    const head = document.createElement("div");
    head.className = "music-panel__head";
    el.pCover = document.createElement("img");
    el.pCover.className = "music-panel__cover";
    el.pCover.alt = "";
    el.pCover.hidden = true;
    const meta = document.createElement("div");
    meta.className = "music-panel__meta";
    el.pTitle = document.createElement("span");
    el.pTitle.className = "music-panel__title";
    el.pArtist = document.createElement("span");
    el.pArtist.className = "music-panel__artist";
    meta.append(el.pTitle, el.pArtist);
    head.append(el.pCover, meta);

    for (const img of [el.cover, el.pCover]) {
      img.addEventListener("error", () => {
        img.hidden = true;
      });
    }

    const prog = document.createElement("div");
    prog.className = "music-panel__progress";
    el.seek = document.createElement("input");
    el.seek.type = "range";
    el.seek.className = "music-range";
    el.seek.min = "0";
    el.seek.max = "100";
    el.seek.step = "0.1";
    el.seek.value = "0";
    el.seek.setAttribute("aria-label", "播放进度");
    el.time = document.createElement("span");
    el.time.className = "music-panel__time";
    el.time.textContent = "0:00 / --:--";
    prog.append(el.seek, el.time);

    const ctrl = document.createElement("div");
    ctrl.className = "music-panel__controls";
    el.prev = mkIconBtn("music-panel__btn", "prev", "上一首");
    el.toggle = mkIconBtn("music-panel__btn music-panel__btn--play", "play", "播放");
    el.next = mkIconBtn("music-panel__btn", "next", "下一首");
    el.mode = mkIconBtn("music-panel__btn", "modeList", "播放模式：列表循环");
    ctrl.append(el.prev, el.toggle, el.next, el.mode);

    const volRow = document.createElement("div");
    volRow.className = "music-panel__volume";
    const volIcon = document.createElement("span");
    volIcon.className = "music-panel__icon";
    volIcon.setAttribute("aria-hidden", "true");
    volIcon.append(mkIcon("vol"));
    el.vol = document.createElement("input");
    el.vol.type = "range";
    el.vol.className = "music-range";
    el.vol.min = "0";
    el.vol.max = "1";
    el.vol.step = "0.01";
    el.vol.setAttribute("aria-label", "音量");
    volRow.append(volIcon, el.vol);

    el.list = document.createElement("ul");
    el.list.className = "music-list";

    el.retry = mkBtn("music-retry", "点此继续播放", "点此继续播放");
    el.panel.append(head, prog, ctrl, volRow, el.list);
  }

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function duration() {
    const d = el.audio.duration;
    return isFinite(d) && d > 0 ? d : 0;
  }

  function renderList() {
    el.list.textContent = "";
    const frag = document.createDocumentFragment();
    tracks.forEach((t, i) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "music-list__item";
      btn.dataset.i = String(i);
      const num = document.createElement("span");
      num.className = "music-list__num";
      num.textContent = String(i + 1);
      num.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "music-list__name";
      name.textContent = t.title;
      const artist = document.createElement("span");
      artist.className = "music-list__artist";
      artist.textContent = t.artist;
      btn.append(num, name, artist);
      li.append(btn);
      frag.append(li);
    });
    el.list.append(frag);
  }

  function renderListMsg(text, onRetry) {
    el.list.textContent = "";
    const li = document.createElement("li");
    li.setAttribute("role", "status");
    li.className = onRetry
      ? "music-list__msg music-list__msg--retry"
      : "music-list__msg";
    if (onRetry) {
      const retry = mkBtn("music-retry", text, text);
      retry.addEventListener("click", onRetry);
      li.append(retry);
    } else li.textContent = text;
    el.list.append(li);
  }

  let pendingAction;
  function setTracks(list) {
    tracks = list;
    renderList();
    el.prev.disabled = !tracks.length;
    el.next.disabled = !tracks.length;
    const saved = parseInt(read(KEY.track) || "", 10);
    const max = Math.max(tracks.length - 1, 0);
    index = Number.isInteger(saved) ? Math.min(Math.max(saved, 0), max) : 0;
    showTrack();
    if (pendingAction && tracks.length && !el.panel.hidden) {
      const action = pendingAction;
      pendingAction = null;
      run(action);
    }
  }

  function idOf(u) {
    try {
      return new URL(u).searchParams.get("id") || "";
    } catch (e) {
      return "";
    }
  }

  function srcOn(t, ep) {
    return t.mid ? `${ep}?server=${CONFIG.server}&type=url&id=${t.mid}` : "";
  }

  async function loadTracks() {
    if (loaded) return;

    if (!netAllowed) {
      renderListMsg("省流模式：点这里加载歌单", () => {
        netAllowed = true;
        loadTracks();
      });
      return;
    }

    if (CONFIG.provider === "local") {
      loaded = true;
      setTracks(CONFIG.tracks);
      if (!tracks.length) renderListMsg("还没有配置曲目");
      return;
    }

    loaded = true;
    renderListMsg("加载中…");

    const q = new URLSearchParams({
      server: CONFIG.server,
      type: CONFIG.type,
      id: CONFIG.id,
    });
    let answered = false;
    for (let i = 0; i < CONFIG.endpoints.length; i++) {
      try {
        const res = await fetch(`${CONFIG.endpoints[i]}?${q}`, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error("HTTP " + res.status);

        const text = await res.text();
        let data = null;
        try {
          data = JSON.parse(text);
        } catch (e) {
          data = null;
        }
        if (!Array.isArray(data)) throw new Error("响应不是数组");

        answered = true;
        const list = data
          .map((t) => ({
            title: t.title || t.name || "未知曲目",
            artist: t.author || t.artist || "",
            src: t.url || "",
            cover: t.pic || "",
            mid: idOf(t.url),
            ep: i,
          }))
          .filter((t) => t.src);
        if (!list.length) continue;

        epIndex = i;
        epTried = new Set([i]);
        setTracks(list);
        return;
      } catch (err) {
      }
    }

    loaded = false;
    renderListMsg(answered ? "暂无可播放的曲目，点这里重试" : "歌单加载失败，点这里重试", loadTracks);
  }

  function showTrack() {
    const t = tracks[index];
    if (!t) {
      el.title.textContent = tracks.length ? "音乐" : "没有可播放的曲目";
      el.pTitle.textContent = "";
      el.pArtist.textContent = "";
      el.cover.hidden = true;
      return;
    }
    el.title.textContent = t.title;
    el.pTitle.textContent = t.title;
    el.pArtist.textContent = t.artist;
    for (const img of [el.cover, el.pCover]) {
      if (t.cover) {
        img.src = t.cover;
        img.hidden = false;
      } else {
        img.hidden = true;
      }
    }
    for (const btn of el.list.querySelectorAll(".music-list__item")) {
      btn.classList.toggle("is-on", Number(btn.dataset.i) === index);
    }
    if (!el.panel.hidden) scrollActiveIntoView();
  }

  function scrollActiveIntoView() {
    const on = el.list.querySelector(".music-list__item.is-on");
    if (on) on.scrollIntoView({ block: "nearest" });
  }

  function setIcon() {
    const playing = !el.audio.paused;
    const icon = playing ? "pause" : "play";
    const label = playing ? "暂停" : "播放";
    for (const btn of [el.play, el.toggle]) {
      setBtnIcon(btn, icon);
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
  }

  function syncDuration() {
    const d = duration();
    if (d) el.seek.max = String(d);
    updateProgress();
  }

  function updateProgress() {
    if (!scrubbing) el.seek.value = String(el.audio.currentTime || 0);
    const d = duration();
    el.time.textContent = `${fmt(el.audio.currentTime)} / ${d ? fmt(d) : "--:--"}`;
    el.bar.style.setProperty(
      "--music-progress",
      String(d ? Math.min(el.audio.currentTime / d, 1) : 0)
    );
  }

  function requestPlay() {
    const id = ++playRequest;
    el.retry.remove();
    // 已有地址时直接在点击事件内播放，不再等待 loadedmetadata。
    // 首次异步获取歌单时，一些浏览器仍要求用户再次点击。
    el.audio.play().catch((error) => {
      if (id !== playRequest || error.name === "AbortError" || el.audio.error) return;
      setIcon();
      el.panel.insertBefore(el.retry, el.list);
      if (!el.panel.hidden) el.retry.focus({ preventScroll: true });
    });
  }

  function playIndex(i, seekTo) {
    if (!tracks.length) return;
    index = ((i % tracks.length) + tracks.length) % tracks.length;
    store(KEY.track, String(index));

    const t = tracks[index];

    epTried = new Set([typeof t?.ep === "number" ? t.ep : epIndex]);
    showTrack();

    if (!t || !t.src) return;

    pendingSeek = seekTo || 0;
    el.audio.src = t.src;
    requestPlay();
  }

  function userGoto(i, seekTo) {
    fails = 0;
    playIndex(i, seekTo);
  }

  function step(dir) {
    if (mode === "random" && tracks.length > 1) {
      userGoto(
        (index + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length
      );
      return;
    }
    userGoto(index + dir);
  }

  function run(action) {
    if (action === "close") {
      pendingAction = null;
      return;
    }
    if (action === "open" || !tracks.length) {
      pendingAction = action === "open" ? null : action;
      el.setOpen(true);
      loadTracks();
      scrollActiveIntoView();
      return;
    }
    if (action === "prev" || action === "next") return step(action === "prev" ? -1 : 1);
    if (!el.audio.paused) {
      el.audio.pause();
      return;
    }
    if (!el.audio.getAttribute("src")) {
      userGoto(index, restoreTime);
      return;
    }
    requestPlay();
  }

  function applySeek(sec) {
    if (!sec) return;
    const d = duration();
    const at = d ? Math.min(sec, Math.max(d - 1, 0)) : sec;
    try {
      el.audio.currentTime = at;
    } catch (e) {}
  }

  function onError() {
    const t = tracks[index];
    if (!tracks.length || !t || !t.src) return;

    const next = CONFIG.endpoints.findIndex((_, i) => !epTried.has(i));
    if (next !== -1) {
      const src = srcOn(t, CONFIG.endpoints[next]);
      if (src) {
        epTried.add(next);
        epIndex = next;
        t.ep = next;
        t.src = src;
        pendingSeek = 0;
        el.audio.src = t.src;
        requestPlay();
        return;
      }
    }

    if (++fails >= 3) {
      el.time.textContent = "播放失败 · 点下一首";
      return;
    }
    playIndex(index + 1);
  }

  function saveState() {
    if (tracks.length) {
      store(KEY.track, String(index));
      if (el.audio.readyState > 0 && isFinite(el.audio.currentTime)) {
        store(KEY.time, String(el.audio.currentTime));
      }
    }
    store(KEY.volume, el.vol.value);
  }

  function setMode(m, save) {
    mode = MODES.includes(m) ? m : "list";
    el.audio.loop = mode === "one";
    setBtnIcon(el.mode, MODE_ICON[mode]);
    const label = `播放模式：${MODE_LABEL[mode]}`;
    el.mode.title = label;
    el.mode.setAttribute("aria-label", label);
    if (save) store(KEY.mode, mode);
  }

  function bind() {
    el.prev.addEventListener("click", () => step(-1));
    el.next.addEventListener("click", () => step(1));
    el.toggle.addEventListener("click", () => run("play"));
    el.retry.addEventListener("click", () => run("play"));
    el.mode.addEventListener("click", () =>
      setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length], true)
    );

    el.list.addEventListener("click", (e) => {
      const item = e.target.closest(".music-list__item");
      if (item) userGoto(Number(item.dataset.i));
    });

    el.vol.addEventListener("input", () => {
      el.audio.volume = Number(el.vol.value);
    });
    el.vol.addEventListener("change", () => store(KEY.volume, el.vol.value));

    el.seek.addEventListener("pointerdown", () => {
      scrubbing = true;
    });
    el.seek.addEventListener("pointerup", () => {
      scrubbing = false;
    });
    el.seek.addEventListener("input", () => {
      const v = Number(el.seek.value);
      el.time.textContent = `${fmt(v)} / ${duration() ? fmt(duration()) : "--:--"}`;
    });
    el.seek.addEventListener("change", () => {
      try {
        el.audio.currentTime = Number(el.seek.value);
      } catch (e) {}
      scrubbing = false;
      updateProgress();
    });

    const a = el.audio;
    a.addEventListener("loadedmetadata", () => {
      applySeek(pendingSeek);
      pendingSeek = 0;
      restoreTime = 0;
      syncDuration();
    });
    a.addEventListener("durationchange", syncDuration);
    a.addEventListener("timeupdate", updateProgress);
    a.addEventListener("play", setIcon);
    a.addEventListener("pause", () => {
      setIcon();
      saveState();
    });
    a.addEventListener("ended", () => {
      if (mode === "one") return;
      step(1);
    });
    a.addEventListener("error", onError);
    a.addEventListener("waiting", () => {
      el.time.textContent = "缓冲中…";
    });
    a.addEventListener("playing", () => {
      fails = 0;
      updateProgress();
    });
    a.addEventListener("canplay", syncDuration);

    window.addEventListener("pagehide", saveState);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveState();
    });
  }

  buildPanel();
  bind();
  setIcon();

  const savedMode = read(KEY.mode);
  setMode(MODES.includes(savedMode) ? savedMode : "list", false);

  const savedVol = parseFloat(read(KEY.volume));
  const vol = isFinite(savedVol) ? Math.min(Math.max(savedVol, 0), 1) : CONFIG.volume;
  el.audio.volume = vol;
  el.vol.value = String(vol);

  const savedTime = parseFloat(read(KEY.time));
  if (isFinite(savedTime) && savedTime > 1) {
    restoreTime = savedTime;
    el.time.textContent = `续播 ${fmt(restoreTime)}`;
  }

  el.prev.disabled = true;
  el.next.disabled = true;

  return run;
}
