# StayInTop

[www.stayin.top](https://www.stayin.top/) 的静态站点。Astro 7 根据 Markdown、站点配置和 SCSS 主题生成完整 HTML。TypeScript 负责交互入口、阅读与离线功能，Vue 3 只在首次查看大图时加载。文章和栏目各有固定网址，关闭 JavaScript 仍可阅读。开启后，站内切换会保留播放器。

## 本地预览

使用 Node.js 24 或 26 和 npm。在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

打开 [本地网站](http://127.0.0.1:8080/)。首次构建会处理字库与配图，后续会复用本地缓存。修改文章、图片、主题或站点配置并保存，预览会在构建成功后自动刷新。构建失败时仍可查看上一版，修复后再次保存即可。

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 生成站点到 `dist/`。只替换带有本站标记的构建目录 |
| `npm run serve` | 预览上次构建结果 |
| `npm test` | 构建后检查游戏规则、地址、资源、图片、字体、预取、文章、SEO、站点地图和订阅 |
| `npm run check` | 检查 Astro 组件、TypeScript 和 Vue 模板 |
| `npm run test:browser` | 用 Playwright 检查已生成的站点，包括各款游戏、阅读续接、离线、音乐与移动端布局 |
| `npm run verify` | 顺序执行构建、单元检查、类型检查和浏览器回归 |
| `npm run bump`、`npm run font:subset` | 兼容旧命令，都会完成一次构建 |

Windows 浏览器测试默认使用已安装的 Edge。其他平台可运行 `npx playwright install chromium` 准备测试浏览器。测试使用本机临时端口、模拟歌单和静音数据，不访问第三方音源。

## 日常维护

| 想改什么 | 文件 |
| --- | --- |
| 站名、简介、诗句、GitHub、歌单、栏目、项目和游戏清单 | `site.config.js` |
| 网站域名 | `CNAME`，只写主机名 |
| 笔记与配图 | `posts/` |
| 公共外框与路由 | `theme/layouts/Base.astro`、`theme/pages/[...path].astro` |
| 导航、设置、首页、博客列表及文章等 | `theme/components/`。图片预览见 `Lightbox.vue` |
| 构建与页面数据类型 | `astro.config.mjs`、`theme/model.ts`、`scripts/build.js` |
| 字号、配色、宽度和组件样式 | `theme/styles/`，全局变量见 `_var_global.scss` |
| 交互、页面切换、音乐与背景 | `theme/scripts/` |
| 图片、字体和游戏 | `theme/pic/`、`theme/font/`、`theme/games/` |
| 独立小应用 | `vibe-projects/`，在项目清单填写 `/vibe-projects/目录名/index.html` |
| 构建、内容解析和自动化测试 | `scripts/` |

### 游戏厅

[本地游戏厅](http://127.0.0.1:8080/game/) 支持直接打开游戏网址。游戏在浏览器内运行，离开游戏页会结束本局。

| 游戏 | 玩法 |
| --- | --- |
| [扫雷](http://127.0.0.1:8080/game/minesweeper/) | 首次翻开的格子和周边安全。右键、长按或选择插旗模式标记地雷。三档难度分开记录本机最快成绩 |
| [斗地主](http://127.0.0.1:8080/game/landlord/) | 你与两位电脑玩家对局。先叫分，点选或划选手牌，连续点提示可切换方案。音效与语音报牌分别开关，只计算本局得分 |
| [找朋友](http://127.0.0.1:8080/game/friends/) | 四人两副牌。庄家指定一张非王牌，持有另一张同花色同点数牌的玩家是暗队友。两张都在庄家手里则一打三。可划选手牌，连续点提示切换出法 |
| [红心大战](http://127.0.0.1:8080/game/hearts/) | 四人每人 13 张。按左、右、对家、不传的顺序轮换传牌。每轮四人各出一张组成一墩，可回看上一墩。收齐全部红桃和黑桃 Q 时自己记 0 分，其余三家各记 26 分 |
| [五子棋](http://127.0.0.1:8080/game/gomoku/) | 15 路棋盘，连成五子及以上获胜。选人机或双人同屏，可切换先手、难度和悔棋 |

找朋友的顺子至少 7 张，连对从 3344 这样的两对起。任意两张王都可压普通炸弹，三王炸可以压两王，四王天王炸最大。两王翻 2 倍，三王和四王翻 4 倍。语音报牌和桌面音效可分别开关。普通牌型复用斗地主的录音，抢庄、花色、三王炸、天王炸和结算等使用 Sound 生成并剪辑的 `theme/games/friends-voice.mp3`。对应的报牌顺序和录音时间见 [friends-call.js](theme/games/friends-call.js)。

斗地主的数字牌按实际点数排布，悬停或键盘聚焦可查看整张手牌。发牌、出牌、飞机、炸弹与王炸的动画遵循系统减少动态效果设置。声音仅在浏览器允许播放后响起，静音选择保存在本机。三位玩家共用一套普通话报牌。游戏使用 Sound 生成并剪辑的两组 MP3，位于 `theme/games/landlord-{table,voice}.mp3`。音频仅在进入牌桌且对应开关开启时加载，调整录音时需同步更新 `landlord-audio.js` 中以毫秒记录的起点和长度。

电脑牌友根据自己的手牌、已经打出的牌、座次和各家剩余张数决定出法。农民会利用队友的小单、小对走散牌，给快出完的队友递牌，并在对手只剩一两张牌时优先拦截。[出牌策略](theme/games/landlord-strategy.js) 和[牌型判断与拆牌](theme/games/landlord-rules.js) 分开维护。

新增游戏时，在 `site.config.js` 的 `games` 填写 `id`、标题、模式和简介，在 `theme/components/GameArt.astro` 补封面。每款游戏在 `theme/games/` 下有同名 HTML、SCSS 和 JS。根节点为 `<section id="game-游戏ID" class="arcade-page">`，含一个静态一级标题，样式限制在该节点内。脚本导出 `mount(root, signal)`。切页时 `register.js` 会触发中止信号，用它移除监听器并停止计时器。游戏规则可用独立模块，构建脚本会把依赖打包到相应游戏中，只在进入该游戏时加载。

### 写一篇笔记

1. Windows 下双击 `posts/新建文章.cmd`，也可以复制 `posts/_模板.md`，换一个不以点或下划线开头的文件名。
2. 填写标题、日期和 `slug`。后者是文章网址中的短名，只用小写英文、数字和短横线，不能重复或使用 `index`。中文文件名请显式填写它，改标题时保留原短名。
3. 配图放在 `posts/` 内，用相对路径引用。用二级标题划分段落。可选填 `updated`、分类、标签与摘要。草稿写 `draft: true`，发布前移除。
4. 运行 `npm run build` 或双击 `posts/一键构建.cmd`。检查 `/blog/<slug>.html` 和列表。站点地图、RSS、全文索引、分类与日期归档、文章目录和字库会自动更新。

日期格式为 `YYYY-MM-DD`。标签支持文本和列表，`draft` 必须用不加引号的布尔值。文章中代码围栏注明语言（如 `js`、`scss`）时，构建会生成语法高亮，阅读时可一键复制。保留手写 HTML 的能力，只添加自己信任的内容。

### 阅读和搜索

- 博客页的分类、标签、月份和自定义日期可以组合筛选。首次输入关键词时加载 `/search.json`，索引暂时不可用时仍可查询标题、标签、分类和摘要。复制地址栏链接即可分享筛选结果。
- 文末链接按发布时间排序。推荐优先考虑相同标签和分类，跳过当前文章与前后篇。
- 顶部细线提示进度，浏览器在本机记录上次阅读位置。带章节锚点的链接和“前进 / 后退”的历史位置优先。禁用本地存储时仍能阅读。
- 在 HTTPS 或本地预览中，支持 Service Worker 的浏览器可点击文章末尾的“保存到本机”。此时才启用离线服务，保存该页面和本地阅读资源。断网后用不带查询参数的文章原网址打开。联网优先读取新版，需要更新离线快照时先移除再保存。外站、音乐以及已有优化版本的大图原件不随之下载，清除站点数据会移除离线副本。

### 图片与清晰度

本地配图单独占一段时默认居中，最大宽度为 480 像素。点击打开看图模式，支持缩放、触摸、左右方向键切换和 Esc 关闭。“原图”可单独打开图片，关闭 JavaScript 时点击配图也能查看原图。图文混排中的小图标、已有链接的图片和自己编写的 `picture` 保持原来的布局。

希望一组照片等宽时，在文章开头的两条 `---` 之间加一行 `imageWidth: 288`。数值单位是像素，建议接近组内较小的原图宽度。窄屏会自动缩小，图片始终保留原比例。示例见 [豆制类食物分类](posts/知识/豆制类食物分类.md)。

把 JPEG 或 PNG 原图照常放在 `posts/` 内，Markdown 和 HTML 图片都支持。构建使用 `sharp` 在本机生成高清 AVIF、WebP 和适合不同屏幕的尺寸。浏览器根据显示宽度和像素密度选择一个版本。原文件和原网址保留，避免旧文章的图片链接失效。

- [图片处理脚本](scripts/images.js) 逐个检查有损版本与同尺寸参考图的 RGB 像素差异。均方根误差超过 4 个灰阶或体积没有缩小时，舍弃该候选。细节和配色特别重要的图仍建议查看成品。
- 透明图、调色板图和检测到的大块纯色图优先尝试无损 WebP。动图、SVG、已有的 AVIF 与 WebP 沿用原文件。手写的 `picture`、`srcset` 保留作者设置。
- 需要逐像素展示的界面截图或线稿，可以写 `<img src="./示例.png" alt="图示说明" data-original>`，浏览器直接使用原图。
- 首页横屏使用 `theme/pic/background.webp`，窄屏按宽高比选择保留原始高度的竖版。修改取景位置时，同步调整 [图片处理脚本](scripts/images.js) 和 [首页样式](theme/styles/_home.scss) 的 46.5% 横向焦点。

### 主题和字体

正文、标签、表单与代码默认使用霞鹜文楷 Mono Lite Medium。公共布局和页面正文分别加载一份 WOFF2，设置面板等动态控件的额外字形按需加载。新文章中的汉字自动进入相应字库。输入框、歌名等动态文本缺字时，浏览器按需加载同款字体的汉字分块。上游字体未收录的字会回退到系统字体，构建时会提示页面中的缺字。

英文站名用 Dancing Script 的站名专用子集，站名改变时自动重新提取。字体来源见 [字体说明](theme/font/LICENSES.md)。更新中文字库时一并更新授权与校验信息。构建过程不需要下载外部字体。

### 全屏显示

浏览器支持全屏时，在齿轮设置的「网页显示」中选择「进入全屏」即可全屏浏览当前页面。斗地主、找朋友和红心大战右上角的全屏按钮只放大牌桌，切换时保留手牌和已选牌。浏览器不支持或拒绝全屏时，牌桌会铺满当前窗口。再次点按钮或按 Esc 退出。

### 站内切换

鼠标在站内链接上停留 150 毫秒或键盘聚焦后，浏览器可提前请求下一页 HTML。最多保留一个目标，15 秒后失效。不会提前执行脚本或加载图片。预取跳过游戏、外站、触屏指针和浏览器报告的省流量或较慢网络。参数见 [预取模块](theme/scripts/prefetch.js)。

### 构建和缓存

使用 `npm run build`。脚本先校验文章，生成图片和资源，在隔离目录中调用 Astro，再补齐每页字库、站点地图、订阅和离线清单。`theme/` 是唯一主题源码。Astro 的 [增量构建](https://docs.astro.build/en/reference/experimental-flags/incremental-build/) 根据页面数据和组件变化复用 HTML，此功能在当前版本仍属实验性。文章的前后篇和推荐也参与缓存判断。若修改模板读取的数据，记得更新 `scripts/build.js` 的 `renderModel`。构建缓存位于 `node_modules/.astro` 和 `node_modules/.cache`，均无需提交。

本地预览按浏览器能力协商 Brotli 或 gzip。文件名含内容指纹的脚本、样式、图像和字库可以缓存一年，HTML、全文索引、离线脚本及无指纹资源先向服务器确认版本，未变化时返回 304。浏览器测试会检查首页冷加载的资源量，手机上限 205 KB，桌面上限 260 KB。替换封面或大幅增加首页内容后，先检查浏览器实际请求再调整预算。

[缓存规则](public/_headers) 会写入发布目录，供 [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/headers/) 等支持该文件的托管环境使用。当前 GitHub Pages 流程只上传静态文件。若在域名前另接 CDN，需在服务商侧配置对应规则及压缩，避免把 HTML、`/sw.js` 或 `/search.json` 设置为长期缓存。上线后可在浏览器网络面板核对 `Cache-Control`、`Content-Encoding` 和 CDN 命中状态。

### 发布到 GitHub Pages

只发布 `dist/` 中的内容。不要把仓库根目录当作网站目录，那里有主题源码、草稿和构建工具。公开仓库里的源文件仍可从 GitHub 查看，私密草稿不要提交。

1. 在仓库的 **Settings → Pages → Build and deployment** 中，将 **Source** 设为 **GitHub Actions**，检查自定义域名与 `CNAME` 是否一致。
2. 将审核过的源码和 [工作流](.github/workflows/pages.yml) 提交到默认分支。在 **Actions → Publish StayInTop → Run workflow** 选择要发布的版本。
3. 推送和拉取请求会自动构建，执行类型、资源和浏览器检查。只有手动运行且检查成功才上传并发布 `dist/`。核对首页、原文章链接、`/sitemap.xml` 和 `/feed.xml`。

原来的 `/#/blog`、`/#/post/<slug>` 等分享链接由导航脚本兼容。新链接直接使用 `/blog/` 以及文章的独立网址。

详见 GitHub 的[发布来源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)和[自定义 Pages 工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。
