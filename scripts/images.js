// 只在构建时编码。文章原图保留原网址，现代浏览器从 picture 中选一个合适的版本。
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const sharp = require("sharp");
const { esc } = require("./posts");

const root = path.resolve(__dirname, "..");
const cache = path.join(root, "node_modules/.cache/images", sharp.versions.sharp);
const maxError = 4;
const hash = (data) => createHash("sha256").update(data).digest("hex").slice(0, 20);
const sizes = "auto, (max-width: 700px) 86vw, min(86vw, 58rem)";
const formats = {
  avif: { quality: 78, effort: 4, chromaSubsampling: "4:4:4" },
  webp: { quality: 92, effort: 5, smartSubsample: true },
};

// 对比同尺寸、同构图的 RGB 像素。均方根误差超过 4/255 就舍弃该版本，
// 留给浏览器选择更大尺寸、其他格式或原图。只在首次编码时解码核对。
async function passesQuality(reference, encoded) {
  const pixels = (image) => image.removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const a = await pixels(reference);
  const b = await pixels(sharp(encoded));
  if (a.info.width !== b.info.width || a.info.height !== b.info.height || a.data.length !== b.data.length) return false;
  const limit = maxError ** 2 * a.data.length;
  let error = 0;
  for (let i = 0; i < a.data.length; i++) {
    error += (a.data[i] - b.data[i]) ** 2;
    if (error > limit) return false;
  }
  return true;
}

// 缓存依据原图内容与所有转换参数。资源名使用输出内容的指纹。
function encoder(source, out) {
  const id = hash(source);
  return async (format, options, { width, crop } = {}) => {
    const key = hash(JSON.stringify({ id, format, options, width, crop, maxError }));
    const file = path.join(cache, key + "." + format);
    if (!fs.existsSync(file)) {
      const pipeline = sharp(source).autoOrient();
      if (crop) pipeline.extract(crop);
      if (width) pipeline.resize({ width, withoutEnlargement: true });
      const data = await pipeline.clone().toFormat(format, options).toBuffer();
      const publish = data.length < source.length &&
        (options.lossless || await passesQuality(pipeline, data));
      // 空缓存文件标记已评估但不适用的版本，不写入发布目录。
      fs.writeFileSync(file, publish ? data : Buffer.alloc(0));
    }
    const data = fs.readFileSync(file);
    if (!data.length) return null;
    const url = "/assets/images/" + hash(data) + "." + format;
    fs.writeFileSync(path.join(out, url), data);
    return url;
  };
}

async function buildCover(out) {
  const source = fs.readFileSync(path.join(root, "theme/pic/background.webp"));
  const { width, height } = await sharp(source).metadata();
  const encode = encoder(source, out);
  const sources = [];
  // 与 _home.scss 的 object-position 一致，裁掉屏幕外的左右两侧，保留原图全高。
  for (const [x, y] of [[8, 15], [17, 20]]) {
    const w = Math.ceil(height * x / y);
    if (w >= width) continue;
    const crop = { width: w, height, left: Math.round((width - w) * 0.465), top: 0 };
    const url = await encode("avif", { quality: 75, effort: 5, chromaSubsampling: "4:2:0" }, { crop });
    if (url) sources.push('<source type="image/avif" media="(max-aspect-ratio: ' + x + '/' + y + ')" srcset="' + url + '" />');
  }
  return sources.join("\n    ");
}

async function articleImage(source, out) {
  const image = sharp(source);
  const meta = await image.metadata();
  // 动图、SVG、已经优化过的 WebP 和 AVIF 都原样使用。
  if (!["jpeg", "png"].includes(meta.format) || meta.pages > 1) return null;
  const { width, height } = meta.autoOrient;
  const encode = encoder(source, out);
  const stats = await image.stats();
  // 调色板图、透明图及大块纯色的截图/图表优先保留像素，避免有损压缩造成色边。
  const lossless = meta.isPalette || !stats.isOpaque || stats.entropy < 5;
  const codecs = lossless ? { webp: { lossless: true, effort: 5 } } : formats;
  const versions = [];
  for (const [format, options] of Object.entries(codecs)) {
    if (format === "webp" && Math.max(width, height) > 16383) continue;
    const full = await encode(format, options);
    if (!full) continue;
    const variants = [];
    if (!lossless) {
      for (const w of [480, 800, 1200, 1800, 2400]) {
        if (w >= width * 0.8) break;
        const url = await encode(format, options, { width: w });
        if (url) variants.push(url + " " + w + "w");
      }
    }
    variants.push(full + " " + width + "w");
    versions.push('<source type="image/' + format + '" srcset="' + variants.join(", ") + '" sizes="' + sizes + '" />');
  }
  return { width, height, sources: versions.join("") };
}

function enhance(html, images) {
  // 已手写 picture、srcset 或 data-original 的图片尊重作者设置。
  return html.replace(/<picture\b[^>]*>[\s\S]*?<\/picture>|<img\b[^>]*>/gi, (tag) => {
    if (!/^<img\b/i.test(tag) || /\s(?:srcset|data-original)(?:\s|=|\/?>)/i.test(tag)) return tag;
    const src = tag.match(/\ssrc="([^"]+)"/i)?.[1];
    const image = images.get(src);
    if (!image) return tag;
    if (!/\s(?:width|height)\s*=/i.test(tag)) {
      tag = tag.replace(/^<img/i, '<img width="' + image.width + '" height="' + image.height + '"');
    }
    return image.sources ? "<picture>" + image.sources + tag + "</picture>" : tag;
  });
}

async function buildMedia(out, posts) {
  fs.mkdirSync(cache, { recursive: true });
  fs.mkdirSync(path.join(out, "assets/images"), { recursive: true });
  const images = new Map();
  for (const file of new Set(posts.flatMap((post) => post.images))) {
    const name = path.join("posts", file);
    const original = fs.readFileSync(path.join(root, name));
    fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
    fs.writeFileSync(path.join(out, name), original);
    const url = "/posts/" + file.split("/").map(encodeURIComponent).join("/");
    const variants = /\.(png|jpe?g)$/i.test(file) ? await articleImage(original, out) : null;
    images.set(esc(url), variants);
  }
  for (const post of posts) post.html = enhance(post.html, images);
  return { coverSources: await buildCover(out), imageCount: images.size };
}

module.exports = { buildMedia };
