// 文章清单同时供页面、站点地图与订阅源使用。磁盘路径相对 posts/，网页 URL 相对站点根。
const fs = require("node:fs");
const path = require("node:path");
const hljs = require("highlight.js");
const yaml = require("yaml");
const matter = require("gray-matter");
const { Marked, Renderer } = require("marked");

function esc(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function readTime(body) {
  return Math.max(1, Math.round(body.replace(/\s+/g, "").length / 300));
}

function* markdownFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (/^[_.]/.test(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* markdownFiles(full);
    else if (entry.isFile() && entry.name.endsWith(".md")) yield full;
  }
}

function dateText(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "").trim().match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "";
}

function plainText(tokens) {
  return tokens.map((t) => t.tokens ? plainText(t.tokens) : t.text || "").join("");
}

function headingId(text, used) {
  const base = text.toLowerCase().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "")
    .replace(/-+/g, "-").replace(/^-|-$/g, "") || "section";
  let id = `h-${base}`;
  for (let n = 2; used.has(id); n++) id = `h-${base}-${n}`;
  used.add(id);
  return id;
}

function buildToc(headings) {
  if (headings.length < 2) return "";
  const items = headings.map(({ depth, id, text }) =>
    `<li class="post-toc__item post-toc__item--lvl${Math.min(depth - 2, 3)}"><a href="#${id}">${esc(text)}</a></li>`
  );
  return `<nav class="post-toc" aria-label="目录">
    <details class="post-toc__box">
      <summary class="post-toc__title">目录<span class="post-toc__count">${items.length} 节</span></summary>
      <ol class="post-toc__list">${items.join("\n")}</ol>
    </details>
  </nav>`;
}

// 现有文章的插图都是 PNG。只读文件头来预留比例，避免在构建时解码整张图。
function imageSize(file) {
  const head = Buffer.alloc(30);
  const fd = fs.openSync(file, "r");
  try {
    if (fs.readSync(fd, head) < 24) return;
  } finally {
    fs.closeSync(fd);
  }
  if (head.toString("hex", 0, 8) === "89504e470d0a1a0a") {
    return [head.readUInt32BE(16), head.readUInt32BE(20)];
  }
  if (head.toString("ascii", 0, 3) === "GIF") {
    return [head.readUInt16LE(6), head.readUInt16LE(8)];
  }
  if (head.toString("ascii", 8, 16) === "WEBPVP8X") {
    return [head.readUIntLE(24, 3) + 1, head.readUIntLE(27, 3) + 1];
  }
}

function localImage(root, file, src) {
  const [, raw, suffix] = src.replaceAll("&amp;", "&").match(/^([^?#]*)(.*)$/s);
  const name = decodeURIComponent(raw).replaceAll("\\", "/");
  const full = name.startsWith("/posts/")
    ? path.resolve(root, name.slice("/posts/".length))
    : path.resolve(root, path.dirname(file), name);
  const rel = path.relative(root, full);
  // 只允许发布文章目录内的图片。拒绝目录穿越、符号链接和指向源文件的误引用。
  if (path.isAbsolute(rel) || rel.startsWith(".." + path.sep) || !/\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(rel)
      || fs.realpathSync(full) !== full || !fs.statSync(full).isFile()) {
    throw new Error(`${file} 含无效插图路径 ${src}`);
  }
  const parts = rel.split(path.sep);
  const url = "/posts/" + parts.map(encodeURIComponent).join("/") + suffix;
  return { file: parts.join("/"), url, size: imageSize(full) };
}

function renderBody(root, file, body) {
  const headings = [];
  const used = new Set();
  const images = new Set();

  // 同时支持 Markdown 图片和编辑器插入的 HTML 图片，保留原来的样式与自定义属性。
  function enrich(tag) {
    const src = tag.match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!src) return tag;
    const url = src[1] ?? src[2] ?? src[3];
    const attrs = [];
    if (!/\sloading\s*=/i.test(tag)) attrs.push('loading="lazy"');
    if (!/\sdecoding\s*=/i.test(tag)) attrs.push('decoding="async"');
    if (url.startsWith("/posts/") || !/^(?:[a-z][\w+.-]*:|[/#])/i.test(url)) {
      const img = localImage(root, file, url);
      images.add(img.file);
      tag = tag.replace(src[0], () => ` src="${esc(img.url)}"`);
      if (img.size && !/\s(?:width|height)\s*=/i.test(tag)) {
        attrs.push(`width="${img.size[0]}" height="${img.size[1]}"`);
      }
      // 自动生成的文件名无法描述图片，沿用当前小节标题。手写的替代文本不变。
      const label = headings.at(-1)?.text;
      if (label) tag = tag.replace(/\salt=["']image-\d+\s*["']/i, () => ` alt="${esc(label)}"`);
    }
    return tag.replace(/^<img\b/i, () => `<img ${attrs.join(" ")}`);
  }

  // 只处理独占一段的本地插图。图文混排、已有链接与手写 picture 保持原样。
  function figure(content) {
    const tag = content.replace(/^[\s\u200b]+|[\s\u200b]+$/g, "");
    if (!/^<img\b[^>]*>$/i.test(tag) || /\s(?:srcset|data-original)\b/i.test(tag)) return;
    // 本地地址已经由 enrich 校验、编码并转义。
    const url = tag.match(/\ssrc="(\/posts\/[^"]+)"/i)?.[1];
    if (!url) return;
    return `<figure class="post-figure"><a href="${url}" target="_blank" rel="noopener" title="在新标签页查看原图">${tag}</a></figure>\n`;
  }

  let offset = 0;
  const md = new Marked({ renderer: {
    code(token) {
      const lang = token.lang?.trim().split(/\s/)[0]?.toLowerCase() || "";
      if (!/^[a-z0-9+#-]+$/.test(lang) || !hljs.getLanguage(lang)) {
        return Renderer.prototype.code.call(this, token);
      }
      const { value } = hljs.highlight(token.text, { language: lang, ignoreIllegals: true });
      return '<pre><code class="language-' + lang + ' hljs">' + value + '</code></pre>\n';
    },
    heading({ tokens, depth }) {
      const text = plainText(tokens);
      const id = headingId(text, used);
      const level = Math.min(6, depth + offset);
      headings.push({ id, text, depth: level });
      return `<h${level} id="${id}">${this.parser.parseInline(tokens)}</h${level}>\n`;
    },
    image(token) {
      return enrich(Renderer.prototype.image.call(this, token));
    },
    paragraph({ tokens }) {
      const content = this.parser.parseInline(tokens);
      return figure(content) || `<p>${content}</p>\n`;
    },
    html({ text, block }) {
      const html = text.replace(/<img\b[^>]*>/gi, enrich);
      return (block && figure(html)) || html;
    },
  } });
  // 一级标题留给文章标题。整篇统一平移层级，保留原有锚点和父子关系。
  const tokens = md.lexer(body);
  let top = 6;
  md.walkTokens(tokens, (t) => {
    if (t.type === "heading") top = Math.min(top, t.depth);
  });
  offset = 2 - top;
  const first = tokens.find((t) => t.type === "paragraph");
  const text = plainText(first?.tokens || []).replace(/\s+/g, " ").trim();
  const summary = text.length > 90 ? text.slice(0, 90) + "…" : text;
  const html = md.parser(tokens);
  return { html, summary, toc: buildToc(headings), images: [...images] };
}

function readPosts(dir = path.join(__dirname, "..", "posts")) {
  const root = fs.realpathSync(dir);
  const owners = new Map();
  const posts = [];
  for (const full of markdownFiles(root)) {
    const file = path.relative(root, full).split(path.sep).join("/");
    const { data, content: body } = matter(fs.readFileSync(full, "utf8"), {
      // YAML 1.2 保留日期原文，避免无效日期自动进位到下月或下一年。
      engines: {
        yaml: source => {
          try {
            return yaml.parse(source.replace(/\r$/, ""), { schema: "core" });
          } catch (error) {
            throw new Error(file + " 的 YAML 文件头有误\n" + error.message);
          }
        },
        javascript() { throw new Error(`${file} 请使用 YAML 文件头`); },
      },
    });
    if (data.draft != null && typeof data.draft !== "boolean") {
      throw new Error(file + " 的 draft 请用 true 或 false，勿加引号");
    }
    if (data.draft === true) continue;
    for (const field of ["title", "category", "summary"]) {
      if (data[field] != null && typeof data[field] !== "string") throw new Error(file + " 的 " + field + " 应为文本");
    }
    if (data.tags != null && typeof data.tags !== "string" &&
        !(Array.isArray(data.tags) && data.tags.every(t => typeof t === "string"))) {
      throw new Error(file + " 的 tags 应为文本或文本列表");
    }
    for (const field of ["date", "updated"]) {
      const date = dateText(data[field]);
      const parsed = new Date(date);
      if (data[field] != null && (date !== String(data[field]).trim() || !Number.isFinite(+parsed) || !parsed.toISOString().startsWith(date))) {
        throw new Error(file + " 的 " + field + " 应为有效日期 YYYY-MM-DD");
      }
    }
    const slug = data.slug instanceof Date ? dateText(data.slug)
      : String(data.slug ?? path.basename(file, ".md")).trim();
    // index.html 是博客列表，不能让文章覆盖。发现冲突时整次构建失败，避免无声漏发。
    if (!/^[a-z0-9-]+$/.test(slug) || slug === "index") {
      throw new Error(`${file} 的 slug 无效或被占用（${slug}）`);
    }
    if (owners.has(slug)) throw new Error(`slug 重复（${slug}） ${owners.get(slug)} 和 ${file}`);
    owners.set(slug, file);
    const tags = Array.isArray(data.tags) ? data.tags : String(data.tags || "").split(/[,，]/);
    const imageWidth = data.imageWidth;
    if (imageWidth != null && (!Number.isSafeInteger(imageWidth) || imageWidth <= 0)) {
      throw new Error(`${file} 的 imageWidth 应为正整数，单位为像素`);
    }
    const rendered = renderBody(root, file, body);
    posts.push({
      ...rendered, file, slug, imageWidth, path: `/blog/${slug}.html`, body,
      title: String(data.title || slug), date: dateText(data.date), updated: dateText(data.updated),
      category: String(data.category || "").trim(),
      tags: [...new Set(tags.map((t) => String(t).trim()).filter(Boolean))],
      summary: String(data.summary || rendered.summary || data.title || slug),
    });
  }
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "zh-CN"));
}

module.exports = { readPosts, readTime, esc };
