const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { site, pages, games, projects, projectCategories } = require("../site.config");
const { readPosts, readTime } = require("./posts");
const { prepareFonts } = require("./subset-font");
process.env.ASTRO_TELEMETRY_DISABLED = "1";
const { buildOffline } = require("./offline");
const { searchIndex } = require("./search");
const { buildMedia } = require("./images");
const { buildAssets, buildProjects } = require("./assets");
const { feed, sitemap, robots, head } = require("./seo");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const marker = ".stayintop-build";

// 以页面实际读取的数据为缓存键。组件或锁文件变化时 Astro 另行使缓存失效。
function renderModel(routes, posts, assets) {
  const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const shared = hash([site, assets, new Date().getUTCFullYear()]);
  const summaries = hash(posts.map(({ html, toc, body, ...fields }) => fields));
  const navigation = hash(posts.map(({ path, title, date, tags, category }) =>
    ({ path, title, date, tags, category })));
  const dependencies = {
    home: summaries, blog: summaries, post: navigation,
    projects: hash([projects, projectCategories]), game: hash(games),
  };
  const pages = routes.map(route => {
    const page = { ...route, seo: head(site, route) };
    const cacheKey = hash([shared, page, dependencies[route.route]]);
    return { ...page, cacheKey };
  });
  return { site, games, projects, projectCategories, posts, assets, pages };
}

async function build() {
  const posts = readPosts();
  for (const post of posts) {
    post.readTime = readTime(post.body);
    post.characters = post.body.length;
  }
  for (const project of projects) {
    if (!Object.hasOwn(projectCategories, project.category)) throw new Error("项目分类不存在 " + project.category);
  }
  const routes = [
    ...pages,
    ...games.map(({ id, title, description }) => ({
      game: id, title, description, route: "game", path: "/game/" + id + "/",
    })),
    ...posts.map((post) => ({
      post, route: "post", title: post.title, path: post.path, description: post.summary,
    })),
  ];
  if (new Set(routes.map((p) => p.path)).size !== routes.length) throw new Error("页面地址重复");
  if (fs.existsSync(dist) && (fs.lstatSync(dist).isSymbolicLink() ||
      !fs.existsSync(path.join(dist, marker)))) throw new Error("dist 并非本站构建目录，已保留原文件");

  // 在独立目录完成渲染，构建出错时上次可用的站点仍可预览。
  const staging = fs.mkdtempSync(path.join(root, ".site-build-"));
  const temp = path.join(staging, "output");
  const write = (file, data) => {
    const target = path.join(temp, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  };
  try {
    const fonts = await prepareFonts(temp);
    const assets = await buildAssets(temp, fonts);
    const media = await buildMedia(temp, posts);
    assets.coverSources = media.coverSources;
    const read = (file) => fs.readFileSync(path.join(temp, file), "utf8");
    const htmlDir = path.join(staging, "astro");
    const data = path.join(staging, "model.json");
    fs.writeFileSync(data, JSON.stringify(renderModel(routes, posts, assets),
      (key, value) => key === "body" ? undefined : value));
    process.env.STAYINTOP_MODEL = data;
    const { build: buildAstro } = await import("astro");
    await buildAstro({ outDir: htmlDir, logLevel: process.env.BUILD_VERBOSE ? "info" : "warn" });
    const chunks = path.join(htmlDir, "_astro");
    fs.cpSync(chunks, path.join(temp, "_astro"), { recursive: true });
    const ui = fs.readdirSync(chunks).filter(f => /\.(?:js|css)$/.test(f))
      .map(f => read("_astro/" + f)).join("") + read(assets.css);
    const html = (file) => fs.readFileSync(path.join(htmlDir, file), "utf8");
    await fonts.prepareCommon(html("index.html").replace(/<main\b[\s\S]*?<\/main>/, ""), ui);
    for (const page of routes) {
      const file = page.path.endsWith("/") ? page.path + "index.html" : page.path;
      const game = page.game ? read(assets.games[page.game].js) : "";
      // Astro 的 file 模式输出 blog.html，对外保持原有的 blog/index.html。
      const source = page.path === "/" ? file : file.replace(/\/index\.html$/, ".html");
      write(file, await fonts.withFont(html(source), game));
    }
    await buildProjects(temp, fonts, assets.appCss);
    write("sitemap.xml", sitemap(site, routes));
    write("feed.xml", feed(site, posts));
    write("search.json", JSON.stringify(searchIndex(posts)));
    write("robots.txt", robots(site));
    write("CNAME", new URL(site.url).hostname + "\n");
    write(".nojekyll", "");
    write("_headers", html("_headers"));
    buildOffline(temp);
    write(marker, "StayInTop\n");
    if (fs.existsSync(dist)) fs.renameSync(dist, path.join(staging, "previous"));
    try {
      fs.renameSync(temp, dist);
    } catch (err) {
      if (fs.existsSync(path.join(staging, "previous"))) fs.renameSync(path.join(staging, "previous"), dist);
      throw err;
    }
    console.log("生成 " + routes.length + " 个页面，含 " + posts.length + " 篇笔记、" +
      games.length + " 款游戏和 " + media.imageCount + " 张文章插图 → dist/");
  } finally {
    if (fs.existsSync(dist) || !fs.existsSync(path.join(staging, "previous"))) fs.rmSync(staging, { recursive: true });
  }
}

build().catch((error) => { console.error(error); process.exitCode = 1; });
