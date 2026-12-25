import { readFileSync } from "node:fs";
import type { site, projects, games, projectCategories } from "../site.config.js";

export interface Post {
  title: string;
  date: string;
  slug: string;
  category: string;
  tags: string[];
  path: string;
  readTime: number;
  characters: number;
  summary: string;
  html: string;
  toc: string;
  imageWidth?: number;
}
export interface Page {
  route: string;
  path: string;
  seo: string;
  cacheKey: string;
  post?: Post;
  game?: string;
}
export interface Model {
  pages: Page[];
  posts: Post[];
  site: Pick<typeof site, "name" | "language" | "github" | "tagline" | "motto" | "latest">;
  projects: typeof projects;
  games: typeof games;
  projectCategories: typeof projectCategories;
  assets: {
    css: string;
    logo: string;
    coverSources: string;
    gameCss: string;
    firstPaint: string;
    games: Record<string, { css: string; js: string }>;
  };
}

// 构建阶段读取已校验、已处理插图的内容。原 Markdown 和草稿均不进浏览器。
export function readModel(): Model {
  const file = process.env.STAYINTOP_MODEL;
  if (!file) throw new Error("请使用 npm run build 或 npm run dev 准备站点资源。");
  return JSON.parse(readFileSync(file, "utf8"));
}
