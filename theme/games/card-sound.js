import tableUrl from "./landlord-table.mp3";

const cues = {
  deal: [0, 570],
  tap: [650, 140],
  play: [870, 305],
  bomb: [1255, 880],
  rocket: [2215, 1170],
  plane: [3465, 805],
};

const levels = {
  tap: 0.42,
  deal: 0.52,
  play: 0.38,
  plane: 0.24,
  bomb: 0.38,
  rocket: 0.28,
};

// 复用桌面真实发牌/出牌录音，并用轻微合成音提示亮明队友、破冰、全收等特殊事件。
export function createTableSound(root, signal, gameId, voiceUrls = []) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const channels = [];
  let context;

  function channel(name, urls) {
    const state = { enabled: true, files: urls.map(url => ({ url })), playing: new Set(), version: 0 };
    const storageKey = "stayin:" + gameId + ":" + name;
    const button = root.querySelector('[data-action="' + name + '"]');
    try { state.enabled = localStorage.getItem(storageKey) !== "off"; } catch {}
    function paint() {
      button.setAttribute("aria-pressed", String(state.enabled));
      button.title = (state.enabled ? "关闭" : "开启") + button.getAttribute("aria-label");
    }
    paint();
    channels.push(state);
    load(state);
    button.addEventListener("click", () => {
      state.enabled = !state.enabled;
      paint();
      try { localStorage.setItem(storageKey, state.enabled ? "on" : "off"); } catch {}
      if (!state.enabled) stop(state);
      else {
        unlock();
        if (name === "sound") sound("tap");
      }
    }, { signal });
    return state;
  }

  function load(state) {
    if (!state.enabled || !Audio || signal.aborted) return;
    for (const file of state.files) {
      file.bytes ??= fetch(file.url, { signal }).then(response => {
        if (!response.ok) throw Error("音频加载失败");
        return response.arrayBuffer();
      }).catch(() => null);
      if (context) {
        file.decoded ??= file.bytes.then(bytes => bytes && !signal.aborted
          ? context.decodeAudioData(bytes) : null).catch(() => null);
      }
    }
  }

  function unlock() {
    if (!Audio || signal.aborted || !channels.some(c => c.enabled)) return;
    try {
      context ??= new Audio();
      if (context.state === "suspended") context.resume().catch(() => {});
      channels.forEach(load);
    } catch { /* 浏览器禁止音频时静默继续对局 */ }
  }

  function stop(state) {
    state.version++;
    for (const source of state.playing) {
      try { source.stop(); } catch {}
    }
    state.playing.clear();
  }

  const silence = () => channels.forEach(stop);
  const effects = channel("sound", [tableUrl]);
  const voice = voiceUrls.length ? channel("voice", voiceUrls) : null;

  async function play(state, parts, volume, delay = 0) {
    if (!state.enabled || !context || document.hidden || signal.aborted) return;
    const version = state.version;
    const start = performance.now();
    const buffers = await Promise.all(parts.map(part => state.files[part.file ?? 0].decoded));
    if (signal.aborted || version !== state.version || document.hidden ||
        context.state !== "running" || performance.now() - start > 450) return;
    let time = context.currentTime + delay;
    parts.forEach(({ cue: [offset, length], rate = 1 }, i) => {
      if (!buffers[i]) return;
      const source = context.createBufferSource();
      source.buffer = buffers[i];
      source.playbackRate.value = rate;
      const gain = context.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(context.destination);
      state.playing.add(source);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        state.playing.delete(source);
      };
      source.start(time, offset / 1000, length / 1000);
      time += (length / rate + 35) / 1000;
    });
  }

  function sound(id) {
    if (cues[id]) play(effects, [{ cue: cues[id] }], levels[id], id === "bomb" ? .28 : 0);
  }

  function speak(parts) {
    if (!voice?.enabled || !context || !parts.length || document.hidden) return 0;
    stop(voice);
    play(voice, parts, .78);
    return parts.reduce((ms, { cue, rate = 1 }) => ms + cue[1] / rate + 35, 0);
  }

  function chime(kind) {
    if (!effects.enabled || !context || document.hidden || signal.aborted || context.state !== "running") return;
    const notes = {
      reveal: [523.25, 659.25, 783.99],
      break: [440, 349.23],
      queen: [330, 277.18, 220],
      moon: [523.25, 659.25, 783.99, 1046.5],
      win: [523.25, 659.25, 783.99],
      lose: [392, 329.63],
    }[kind];
    if (!notes) return;
    const now = context.currentTime;
    notes.forEach((freq, i) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = kind === "queen" || kind === "break" ? "triangle" : "sine";
      osc.frequency.value = freq;
      const t = now + i * 0.085;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.085, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain).connect(context.destination);
      effects.playing.add(osc);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
        effects.playing.delete(osc);
      };
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  root.addEventListener("pointerdown", unlock, { signal, capture: true });
  root.addEventListener("keydown", unlock, { signal, capture: true });
  root.addEventListener("click", unlock, { signal, capture: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) silence(); }, { signal });
  signal.addEventListener("abort", () => {
    silence();
    context?.close().catch(() => {});
  }, { once: true });
  if (navigator.userActivation?.hasBeenActive) unlock();

  return { sound, speak, chime, silence };
}
