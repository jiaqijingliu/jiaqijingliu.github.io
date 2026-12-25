// 本地字库只用于构建。主站复用公共字库，额外加载本页用字，动态汉字按需补齐。
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const subsetFont = require("subset-font");

const family = "LXGW WenKai Mono Lite";
const extra = "WenKai Extra";
const hash = (input) => createHash("sha256").update(input).digest("hex").slice(0, 16);
const printable = Array.from({ length: 95 }, (_, i) => String.fromCodePoint(32 + i)).join("");
const ideograph = /\p{Unified_Ideograph}/u;

// 同名字体通过精确的码位范围分工，避免切页时重新下载导航和播放器用字。
function unicodeRange(chars) {
  const codes = chars.map((ch) => ch.codePointAt(0)).sort((a, b) => a - b);
  const ranges = [];
  for (let i = 0; i < codes.length; i++) {
    const start = codes[i];
    while (codes[i + 1] === codes[i] + 1) i++;
    const end = codes[i];
    ranges.push("U+" + start.toString(16) + (end === start ? "" : "-" + end.toString(16)));
  }
  return "unicode-range:" + ranges.join(",");
}

async function prepareFonts(out) {
  const { Blob, Face } = await import("harfbuzzjs");
  const source = fs.readFileSync(path.join(__dirname, "../theme/font/LXGWWenKaiMonoLite-Medium.ttf"));
  const supported = new Set(new Face(new Blob(source)).collectUnicodes());
  const dir = path.join(out, "assets/font");
  const cache = path.join(__dirname, "../node_modules/.cache/wenkai", hash(source));
  for (const folder of [dir, cache]) fs.mkdirSync(folder, { recursive: true });

  async function emit(text) {
    const key = path.join(cache, hash(text) + ".woff2");
    if (!fs.existsSync(key)) {
      fs.writeFileSync(key, await subsetFont(source, text, { targetFormat: "woff2" }));
    }
    const bytes = fs.readFileSync(key);
    const name = "wenkai-" + hash(bytes) + ".woff2";
    fs.writeFileSync(path.join(dir, name), bytes);
    return "/assets/font/" + name;
  }

  function face(name, url, range = "") {
    return `@font-face{font-family:"${name}";src:url("${url}") format("woff2");font-weight:400 500;font-display:swap;${range}}`;
  }

  // unicode-range 交给浏览器按需匹配。分块与文章内容无关，改文章后仍可复用。
  const han = [...supported].filter((code) => ideograph.test(String.fromCodePoint(code)));
  let extraCss = "";
  for (let start = 0; start < han.length; start += 256) {
    const group = han.slice(start, start + 256);
    const range = "U+" + group[0].toString(16) + "-" + group.at(-1).toString(16);
    extraCss += face(extra, await emit(String.fromCodePoint(...group)), "unicode-range:" + range);
  }

  function collect(html, scripts) {
    const body = html.slice(html.indexOf("<body"));
    const visible = body.replace(/<[^>]*>/g, " ");
    // 部分旧游戏脚本用 \\uXXXX 编码中文，统计用字前还原。
    const dynamic = scripts.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    const other = (body + dynamic).match(/[^\x00-\x7f\s]/gu) || [];
    const characters = [...new Set([...printable, ...visible, ...other])].sort();
    const missing = characters.filter((ch) => ideograph.test(ch) && !supported.has(ch.codePointAt(0)));
    if (missing.length) console.warn("霞鹜文楷轻便版缺少这些汉字，将使用系统字体", missing.join(""));
    return characters.filter((ch) => supported.has(ch.codePointAt(0)));
  }

  async function fontTags(chars, kind) {
    // 即使本页没有独有字，也保留切换下一页时用于替换的节点。
    if (!chars.length) return '<style data-page-font></style>';
    const url = await emit(chars.join(""));
    const link = `<link rel="preload" href="${url}" as="font" type="font/woff2" crossorigin />`;
    const style = `<style data-${kind}-font>${face(family, url, unicodeRange(chars))}</style>`;
    return link + "\n    " + style;
  }

  let common;
  async function prepareCommon(html, scripts = "") {
    // 仅从公共布局和界面脚本收字，写新文章不会改变公共包的地址。
    // 首屏动态文字和 HTML 实体不会以普通字符出现在静态模板中。
    const chars = collect(html, "音乐·←→…▾");
    common = { chars: new Set(chars), tags: await fontTags(chars, "common") };
    // 播放器面板、复制提示等文字只有显示时才加载，首页不为隐藏功能付费。
    const ui = collect("", scripts).filter(ch => !common.chars.has(ch));
    if (ui.length) {
      const url = await emit(ui.join(""));
      common.tags += '<style data-ui-font>' + face("WenKai UI", url, unicodeRange(ui)) + '</style>';
    }
  }

  async function withFont(html, scripts = "") {
    // 独立小应用不参与站内切页，仍使用单个子集。
    const shared = common && html.includes('id="view"');
    const controls = html.includes('id="view" data-route="post"') ? "复制代码保存到本机保存后可离线阅读" : "";
    const chars = collect(html, scripts + controls).filter((ch) => !shared || !common.chars.has(ch));
    const tags = await fontTags(chars, "page");
    return html.replace("</head>", (shared ? common.tags + "\n    " : "") + tags + "\n  </head>");
  }

  // 仅用于站名。重命名派生子集，保留原作者、授权、字形和排版信息。
  async function brand(name) {
    const file = path.join(__dirname, "../theme/font/dancing-script-700.woff2");
    const bytes = await subsetFont(fs.readFileSync(file), name, {
      targetFormat: "sfnt", preserveNameIds: [0, 13, 14],
    });
    const face = new Face(new Blob(bytes));
    const utf16 = (s) => Buffer.from(s, "utf16le").swap16();
    for (const id of [4, 3, 6, 1]) {
      const old = face.getName(id, "en");
      const next = old.replace("Dancing Script", "StayInTop Logo").replace("DancingScript", "StayInTopLogo");
      // 同长度写回现有 name 记录，避免改变其他表的偏移量。WOFF2 会重算校验和。
      const offset = bytes.indexOf(utf16(old));
      if (offset !== -1 && old.length === next.length) utf16(next).copy(bytes, offset);
    }
    const result = await require("fontverter").convert(bytes, "woff2");
    const filename = "brand-" + hash(result) + ".woff2";
    fs.writeFileSync(path.join(dir, filename), result);
    return "/assets/font/" + filename;
  }

  const appCss = `body,button,input,select,textarea,code,pre{font-family:"${family}","${extra}",system-ui,sans-serif}`;
  return { brand, prepareCommon, withFont, extraCss, appCss };
}

module.exports = { prepareFonts };
