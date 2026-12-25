const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const sass = require("sass");
const esbuild = require("esbuild");
const { site, games, projects } = require("../site.config");

const theme = path.join(__dirname, "../theme");
const read = (file) => fs.readFileSync(path.join(theme, file), "utf8");

async function buildAssets(out, fonts) {
  const root = path.join(out, "assets");
  for (const dir of ["css", "js", "audio"]) fs.mkdirSync(path.join(root, dir), { recursive: true });
  for (const dir of ["pic", "font"]) {
    fs.cpSync(path.join(theme, dir), path.join(root, dir), {
      recursive: true,
      filter: (file) => fs.statSync(file).isDirectory() || /\.(webp|jpg|png)$|LICENSES\.md$|OFL\.txt$/i.test(file),
    });
  }

  // 文件名只随内容变化，改文章不影响已缓存的脚本和样式。
  function emit(name, extension, content) {
    const id = createHash("sha256").update(content).digest("hex").slice(0, 12);
    const file = extension + "/" + name + "-" + id + "." + extension;
    fs.writeFileSync(path.join(root, file), content);
    return "/assets/" + file;
  }

  const compile = (file) => sass.compile(path.join(theme, file), {
    style: "compressed", charset: false,
  }).css;
  const options = { minify: true, target: "es2022", charset: "utf8" };
  const logo = await fonts.brand(site.name);
  const assets = {
    logo,
    css: emit("site", "css", compile("styles/style.scss").replace("../font/brand.woff2", logo) + fonts.extraCss),
    appCss: emit("app-font", "css", fonts.extraCss + fonts.appCss),
    firstPaint: esbuild.transformSync(read("scripts/first-paint.js"), options).code.trim(),
    gameCss: emit("game", "css", compile("styles/game.scss")),
    games: {},
  };
  for (const { id } of games) {
    // 每款游戏独立打包，规则和资源只随对应的游戏页面加载。
    const { outputFiles } = await esbuild.build({
      ...options, bundle: true, format: "iife", write: false,
      outdir: root, publicPath: "/assets", loader: { ".mp3": "file" }, assetNames: "audio/[name]-[hash]",
      stdin: {
        resolveDir: path.join(theme, "games"),
        contents: `import { mount } from "./${id}.js"; import { register } from "./register.js";
          register("${id}", mount);`,
      },
    });
    for (const file of outputFiles) {
      if (file.path.endsWith(".mp3")) fs.writeFileSync(file.path, file.contents);
    }
    assets.games[id] = {
      js: emit(id, "js", outputFiles.find(file => file.path.endsWith(".js")).contents),
      css: emit(id, "css", compile("games/" + id + ".scss")),
    };
  }
  return assets;
}

// 只为项目清单里引用的独立应用打包。个人笔记、草稿项目和调试文件不发布。
async function buildProjects(out, fonts, appCss) {
  for (const { url } of projects) {
    const match = url.match(/^\/vibe-projects\/([a-z0-9_-]+)\/(?:index\.html)?$/i);
    if (!match) continue;
    const dir = path.join("vibe-projects", match[1]);
    const folder = path.join(out, dir);
    fs.cpSync(path.join(__dirname, "..", dir), folder, {
      recursive: true,
      filter: (file) => !fs.lstatSync(file).isSymbolicLink() &&
        (fs.statSync(file).isDirectory() || /\.(html|js|css|png|svg|jpg|webp|woff2)$/i.test(file)),
    });
    const index = path.join(folder, "index.html");
    const scripts = fs.readdirSync(folder, { recursive: true }).filter((file) => file.endsWith(".js"))
      .map((file) => fs.readFileSync(path.join(folder, file), "utf8")).join("");
    const html = fs.readFileSync(index, "utf8").replace("</head>", `<link rel="stylesheet" href="${appCss}">\n</head>`);
    fs.writeFileSync(index, await fonts.withFont(html, scripts));
  }
}

module.exports = { buildAssets, buildProjects };
