const { readFileSync } = require("node:fs");
const { join } = require("node:path");

// 域名由 CNAME 管理，路径从网站根目录开始。
const site = {
  name: "StayInTop",
  url: "https://" + readFileSync(join(__dirname, "CNAME"), "utf8").trim(),
  language: "zh-CN",
  github: "https://github.com/jiaqijingliu",
  description: "StayInTop 的个人网站，记录前端开发、声学和生活中的发现，分享自己做的小工具与小游戏。",
  image: "/assets/pic/og-image.jpg",
  tagline: "今朝有酒今朝醉，明日愁来明日愁。",
  motto: "拥有自己的时间胜过拥有一切",
  latest: 5,
  music: {
    provider: "meting",
    endpoints: [
      "https://api.qijieya.cn/meting/",
      "https://meting.mikus.ink/api",
      "https://api.injahow.cn/meting/",
    ],
    server: "netease",
    type: "playlist",
    id: "9467901797",
    tracks: [],
    volume: 0.7,
  },
};

const pages = [
  { route: "home", path: "/", title: site.name, description: site.description },
  { route: "blog", path: "/blog/", title: "博客", description: "按分类、日期或关键词查找前端开发笔记、声学知识和生活记录。" },
  { route: "projects", path: "/projects/", title: "项目", description: "在线试用待办事项、个人名片和倒计时工具，了解这些前端项目的实现。" },
  { route: "game", path: "/game/", title: "娱乐", description: "玩一局扫雷、斗地主、找朋友、红心大战或五子棋。支持电脑和触屏操作，也可以和朋友同屏对弈。" },
  { route: "about", path: "/about/", title: "关于", description: "这个网站的来历、我常用的开发工具，以及在 GitHub 上联系我的方式。" },
  { route: "copyright", path: "/copyright.html", title: "版权声明", description: "本站原创作品的引用、转载及授权说明。" },
  { route: "error", path: "/404.html", title: "没有找到页面", description: "这个地址没有内容，试试从博客或首页查找。" },
];

const games = [
  { id: "minesweeper", title: "扫雷", mode: "单人挑战", description: "根据数字排雷，挑战三档难度，刷新最快纪录。" },
  { id: "landlord", title: "斗地主", mode: "人机对局", description: "和两位电脑牌友过招，当地主或与队友配合出牌。" },
  { id: "friends", title: "找朋友", mode: "四人暗战", description: "四人两副牌，庄家叫牌。谁拿着另一张同花色同点数的牌，谁就是暗队友。" },
  { id: "hearts", title: "红心大战", mode: "四人吃墩", description: "避开红桃与黑桃 Q 的罚分，也可以尝试全收，让其他三家各罚 26 分。" },
  { id: "gomoku", title: "五子棋", mode: "单人 / 双人", description: "先连成五子就赢。挑战电脑，或与朋友同屏对弈。" },
];

const projectCategories = {
  all: { name: "全部", note: "从日常需要出发，写了几个打开浏览器就能用的小工具。" },
  vibe: { name: "Vibe Coding", note: "和 AI 一起做的小实验，试试同一个想法能有几种写法。" },
};

const projects = [
  {
    title: "待办事项 Todo List", category: "vibe", tags: ["JavaScript", "SCSS"],
    url: "/vibe-projects/pro_1/index.html", cover: "/assets/pic/project-todo.webp",
    description: "纯前端任务管理器，数据存在 localStorage 里，关掉浏览器再打开还在。",
  },
  {
    title: "个人名片", category: "vibe", tags: ["JavaScript", "SCSS"],
    url: "/vibe-projects/pro_2/index.html", cover: "/assets/pic/project-card.webp",
    description: "一张会跟着鼠标倾斜的电子名片，点任意一行联系方式就直接复制。",
  },
  {
    title: "倒计时", category: "vibe", tags: ["JavaScript", "SCSS"],
    url: "/vibe-projects/pro_3/index.html", cover: "/assets/pic/project-countdown.webp",
    description: "设一个目标和日期，每秒刷新剩余时间，并按目标关键词给一句鼓励。",
  },
];

module.exports = { site, pages, games, projects, projectCategories };
