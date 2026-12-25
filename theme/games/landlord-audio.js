import tableUrl from "./landlord-table.mp3";
import voiceUrl from "./landlord-voice.mp3";

// 仅播放两份本机录音。报牌录音按座位 0/1/2（你 / 小舟 / 阿岚）分三套角色人声，
// 每个区间依次记录起点和时长，单位毫秒。
const table = {
  deal: [0, 570],
  tap: [650, 140],
  play: [870, 305],
  bomb: [1255, 880],
  rocket: [2215, 1170],
  plane: [3465, 805],
};
export const calls = [
  { // 0: 你
    s3: [20, 334],
    s4: [435, 334],
    s5: [850, 294],
    s6: [1225, 294],
    s7: [1600, 334],
    s8: [2015, 284],
    s9: [2380, 289],
    s10: [2750, 374],
    s11: [3205, 264],
    s12: [3550, 324],
    s13: [3955, 494],
    s14: [4530, 289],
    s15: [4900, 294],
    s16: [5275, 454],
    s17: [5810, 404],
    p3: [6295, 469],
    p4: [6845, 479],
    p5: [7405, 474],
    p6: [7960, 439],
    p7: [8480, 484],
    p8: [9045, 419],
    p9: [9545, 459],
    p10: [10085, 524],
    p11: [10690, 444],
    p12: [11215, 494],
    p13: [11790, 474],
    p14: [12345, 449],
    p15: [12875, 434],
    triple: [13390, 504],
    tripleSingle: [13975, 684],
    triplePair: [14740, 739],
    straight: [15560, 469],
    pairStraight: [16110, 499],
    plane: [16690, 434],
    fourTwo: [17205, 634],
    bomb: [17920, 459],
    rocket: [18460, 434],
    pass: [18975, 299],
    skip: [19355, 624],
    cantBeat: [20060, 559],
    dont: [20700, 424],
    passEn: [21205, 444],
    beat: [21730, 479],
    press: [22290, 459],
    crush: [22830, 544],
    b0: [23455, 464],
    b1: [24000, 454],
    b2: [24535, 474],
    b3: [25090, 509],
    no: [25680, 484],
    fourPairs: [26245, 764],
    warn1: [27090, 714],
    warn2: [27885, 774],
  },
  { // 1: 小舟
    s3: [28740, 369],
    s4: [29190, 384],
    s5: [29655, 374],
    s6: [30110, 454],
    s7: [30645, 334],
    s8: [31060, 474],
    s9: [31615, 404],
    s10: [32100, 394],
    s11: [32575, 289],
    s12: [32945, 289],
    s13: [33315, 524],
    s14: [33920, 304],
    s15: [34305, 239],
    s16: [34625, 464],
    s17: [35170, 424],
    p3: [35675, 434],
    p4: [36190, 374],
    p5: [36645, 414],
    p6: [37140, 404],
    p7: [37625, 439],
    p8: [38145, 399],
    p9: [38625, 439],
    p10: [39145, 429],
    p11: [39655, 409],
    p12: [40145, 409],
    p13: [40635, 424],
    p14: [41140, 404],
    p15: [41625, 334],
    triple: [42040, 464],
    tripleSingle: [42585, 579],
    triplePair: [43245, 729],
    straight: [44055, 414],
    pairStraight: [44550, 429],
    plane: [45060, 379],
    fourTwo: [45520, 579],
    bomb: [46180, 409],
    rocket: [46670, 479],
    pass: [47230, 359],
    skip: [47670, 549],
    cantBeat: [48300, 524],
    dont: [48905, 319],
    passEn: [49305, 484],
    beat: [49870, 399],
    press: [50350, 484],
    crush: [50915, 644],
    b0: [51640, 404],
    b1: [52125, 379],
    b2: [52585, 489],
    b3: [53155, 439],
    no: [53675, 439],
    fourPairs: [54195, 664],
    warn1: [54940, 604],
    warn2: [55625, 674],
  },
  { // 2: 阿岚
    s3: [56380, 314],
    s4: [56775, 334],
    s5: [57190, 324],
    s6: [57595, 244],
    s7: [57920, 304],
    s8: [58305, 174],
    s9: [58560, 309],
    s10: [58950, 384],
    s11: [59415, 204],
    s12: [59700, 329],
    s13: [60110, 434],
    s14: [60625, 249],
    s15: [60955, 194],
    s16: [61230, 424],
    s17: [61735, 359],
    p3: [62175, 369],
    p4: [62625, 409],
    p5: [63115, 374],
    p6: [63570, 329],
    p7: [63980, 414],
    p8: [64475, 314],
    p9: [64870, 374],
    p10: [65325, 444],
    p11: [65850, 314],
    p12: [66245, 414],
    p13: [66740, 369],
    p14: [67190, 369],
    p15: [67640, 244],
    triple: [67965, 444],
    tripleSingle: [68490, 594],
    triplePair: [69165, 639],
    straight: [69885, 399],
    pairStraight: [70365, 364],
    plane: [70810, 349],
    fourTwo: [71240, 529],
    bomb: [71850, 334],
    rocket: [72265, 319],
    pass: [72665, 224],
    skip: [72970, 559],
    cantBeat: [73610, 484],
    dont: [74175, 269],
    passEn: [74525, 479],
    beat: [75085, 404],
    press: [75570, 309],
    crush: [75960, 499],
    b0: [76540, 329],
    b1: [76950, 399],
    b2: [77430, 399],
    b3: [77910, 444],
    no: [78435, 374],
    fourPairs: [78890, 639],
    warn1: [79610, 609],
    warn2: [80300, 639],
  },
];

export function tableAudio(root, signal) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const channels = {};
  let context;
  function load(channel) {
    if (!channel.enabled || !Audio || signal.aborted || channel.decoded) return;
    channel.bytes ??= fetch(channel.url, { signal }).then(response => {
      if (!response.ok) throw Error("音效加载失败");
      return response.arrayBuffer();
    }).catch(() => null);
    if (context) {
      channel.decoded = channel.bytes.then(bytes => bytes && !signal.aborted
        ? context.decodeAudioData(bytes) : null).catch(() => null);
    }
  }

  // 首次访问可能尚未取得浏览器的播放许可。交互时恢复，跳过已过时的声音。
  function unlock() {
    if (!Audio || signal.aborted || !Object.values(channels).some(c => c.enabled)) return;
    try {
      context ??= new Audio();
      if (context.state === "suspended") context.resume().catch(() => {});
      for (const c of Object.values(channels)) load(c);
    } catch { /* 禁用音频时仍然允许对局。 */ }
  }

  function stop(channel) {
    channel.version++;
    for (const source of channel.playing) source.stop();
    channel.playing.clear();
  }

  async function play(channel, cue, volume, delay = 0) {
    if (!channel.enabled || !cue || !context || document.hidden || signal.aborted) return;
    const version = channel.version;
    const start = performance.now();
    const buffer = await channel.decoded;
    if (!buffer || signal.aborted || version !== channel.version || document.hidden ||
        context.state !== "running" || performance.now() - start > 450) return;
    const [offset, length] = cue;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(context.destination);
    channel.playing.add(source);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      channel.playing.delete(source);
    };
    source.start(context.currentTime + delay, offset / 1000, length / 1000);
  }

  for (const [name, url] of [["sound", tableUrl], ["voice", voiceUrl]]) {
    const button = root.querySelector('[data-action="' + name + '"]');
    const key = "stayin:landlord:" + name;
    const channel = { url, enabled: true, playing: new Set(), version: 0 };
    channels[name] = channel;
    try { channel.enabled = localStorage.getItem(key) !== "off"; } catch {}
    function paint() {
      button.setAttribute("aria-pressed", String(channel.enabled));
      button.title = (channel.enabled ? "关闭" : "开启") + button.getAttribute("aria-label");
    }
    paint();
    load(channel);
    button.addEventListener("click", () => {
      channel.enabled = !channel.enabled;
      paint();
      try { localStorage.setItem(key, channel.enabled ? "on" : "off"); } catch {}
      if (!channel.enabled) stop(channel);
      else {
        unlock();
        if (name === "sound") play(channel, table.tap, .52);
      }
    }, { signal });
  }

  const silence = () => Object.values(channels).forEach(stop);
  root.addEventListener("pointerdown", unlock, { signal, capture: true });
  root.addEventListener("keydown", unlock, { signal, capture: true });
  root.addEventListener("click", unlock, { signal, capture: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) silence(); }, { signal });
  signal.addEventListener("abort", () => {
    silence();
    context?.close().catch(() => {});
  }, { once: true });
  if (navigator.userActivation?.hasBeenActive) unlock();

  return {
    silence,
    speak(line, seat = 0, warn = null) {
      stop(channels.voice);
      const bank = calls[seat] || calls[0];
      const cue = bank[line];
      play(channels.voice, cue, .78);
      if (warn && bank[warn]) play(channels.voice, bank[warn], .82, cue ? (cue[1] + 55) / 1000 : 0);
    },
    sound(id) {
      const level = { tap: .42, deal: .55, play: .38, plane: .24, bomb: .39, rocket: .29 };
      play(channels.sound, table[id], level[id], id === "bomb" ? .31 : 0);
    },
  };
}
