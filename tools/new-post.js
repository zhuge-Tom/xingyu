#!/usr/bin/env node
/* ============================================================
   新建文章 new-post.js（零依赖）
    用法：
      npm run new -- "文章标题" --tag AI
      可选：--slug english-name  --date 2026-08-17  --excerpt "摘要"
   做四件事：
     1. 生成 posts/<slug>.html 文章模板
     2. 把文章登记进 js/posts-data.js（按日期倒序）
     3. 自动跑一遍 build（首页卡片 / feed / sitemap / sw 全部同步）
     4. 打印剩余的手工步骤（写正文、放封面、放 og 图）
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const SITE = "https://zhuge-tom.github.io/xingyu";

/* ---------------- 参数解析 ---------------- */
const argv = process.argv.slice(2);
const opts = { _: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--tag") opts.tag = argv[++i];
  else if (a === "--emoji") opts.emoji = argv[++i];
  else if (a === "--slug") opts.slug = argv[++i];
  else if (a === "--date") opts.date = argv[++i];
  else if (a === "--excerpt") opts.excerpt = argv[++i];
  else opts._.push(a);
}
const title = opts._.join(" ").trim();
if (!title) {
  console.error("用法：npm run new -- \"文章标题\" --tag AI [--slug name] [--date 2026-08-17] [--excerpt \"摘要\"]");
  process.exit(1);
}

const today = new Date();
const pad = (n) => String(n).padStart(2, "0");
const date = opts.date || (today.getFullYear() + "-" + pad(today.getMonth() + 1) + "-" + pad(today.getDate()));
const tag = opts.tag || "未分类";
const emoji = opts.emoji || "✨";
const slug = opts.slug || (/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(title) ? title.toLowerCase() : "post-" + date.replace(/-/g, ""));
const url = "posts/" + slug + ".html";
const cover = "images/covers/" + slug + ".webp";
const excerpt = opts.excerpt || "在这里填写摘要：会用在首页卡片、搜索结果和 RSS 里，建议一两句话说清这篇文章写了什么。";

const postFile = path.join(ROOT, "posts", slug + ".html");
if (fs.existsSync(postFile)) {
  console.error("✗ 已存在：" + url + "（如需覆盖请手动删除后重试）");
  process.exit(1);
}

/* ---------------- 文章模板 ---------------- */
const TPL = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="{{EXCERPT}}">
  <meta name="theme-color" content="#050716">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="星屿">
  <meta property="og:title" content="{{TITLE}}">
  <meta property="og:description" content="{{EXCERPT}}">
  <title>{{TITLE}} · 星屿</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🌌</text></svg>">
  <meta property="og:image" content="${SITE}/images/og/{{SLUG}}.jpg">
  <meta property="og:url" content="${SITE}/posts/{{SLUG}}.html">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="canonical" href="${SITE}/posts/{{SLUG}}.html">
  <link rel="manifest" href="../manifest.webmanifest">
  <link rel="stylesheet" href="../css/style.css?v=0">
  <link rel="stylesheet" href="../css/starline.css?v=0">
  <script src="../js/starline.js?v=0" defer></script>
</head>
<body>
  <canvas id="sky"></canvas>

  <div class="page">
    <nav class="navbar scrolled">
      <a class="logo" href="../index.html"><span class="star-ico">✦</span>星屿</a>
      <div class="nav-right">
        <ul class="nav-links">
          <li><a href="../index.html">首页</a></li>
          <li><a href="../index.html#posts" class="active">文章</a></li>
          <li><a href="../archive.html">归档</a></li>
          <li><a href="../constellations.html">星图</a></li>
          <li><a href="../friend.html">友链</a></li>
          <li><a href="../about.html">关于</a></li>
        </ul>
        <button class="search-open" aria-label="搜索文章" title="搜索（快捷键 /）"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg></button>
        <button class="burger" aria-label="菜单"><span></span><span></span><span></span></button>
      </div>
    </nav>

    <div class="prose-wrap">
      <article class="prose-card prose fade-in visible">
        <!-- TODO: 封面图放到 images/covers/ 下，扩展名不同请改这里的 src 与 js/posts-data.js 里的 cover -->
        <div class="post-hero"><img src="../images/covers/{{SLUG}}.webp" alt="{{TITLE}}" fetchpriority="high"></div>
        <h1>{{TITLE}}</h1>
        <div class="post-meta">
          <span>{{DATE}}</span>
          <span class="post-tag">{{TAG}}</span>
        </div>

        <p class="dim">{{EXCERPT}}</p>
        <hr>

        <h2>第一个小标题</h2>
        <p>正文从这里开始。删掉这些示例元素，保留你需要的结构即可。</p>
        <p><img src="../images/posts/example.webp" alt="示例配图" loading="lazy"></p>

        <h3>三级标题</h3>
        <ul>
          <li>列表项 <code>行内代码</code></li>
          <li><a href="https://example.com/" target="_blank" rel="noopener">外部链接</a></li>
        </ul>
        <pre><code>// 代码块（自动高亮 + 复制按钮）
const star = "欢迎来到星屿";</code></pre>
        <blockquote>引用一段话，像从星空里摘下来的。</blockquote>

        <div class="post-nav">
          <a href="../index.html">← 返回首页</a>
          <!-- TODO: 发布后可手动改成「下一篇：xxx →」，指向更新的文章 -->
        </div>
      </article>
    </div>

    <footer class="footer">
      <div class="footer-stars" aria-hidden="true">✦ ✧ ✦</div>
      <p>© 2025-2026 星屿 · 朱歌 · 我们都是星尘，终将归于星海</p>
    </footer>
  </div>

  <button class="back-top" aria-label="回到顶部">↑</button>
  <script src="../js/posts-data.js"></script>
  <script src="../js/stars.js"></script>
  <script src="../js/music-config.js?v=0"></script>
  <script src="../js/music-player.js?v=0"></script>
</body>
</html>
`;

fs.writeFileSync(postFile, TPL
  .replace(/\{\{TITLE\}\}/g, title)
  .replace(/\{\{DATE\}\}/g, date)
  .replace(/\{\{TAG\}\}/g, tag)
  .replace(/\{\{SLUG\}\}/g, slug)
  .replace(/\{\{EXCERPT\}\}/g, excerpt));
console.log("  ✓ 已创建 " + url);

/* ---------------- 登记 posts-data.js ---------------- */
const DATA_FILE = path.join(ROOT, "js", "posts-data.js");
const HEADER = `/* ============================================================
   文章索引 posts-data.js —— 全站唯一的文章元数据来源
   搜索、归档、统计、首页卡片、feed、sitemap 都读这里。

   推荐用脚本维护：
      npm run new -- "文章标题" --tag AI
      npm run build          # 生成首页卡片 / feed.xml / sitemap.xml / sw.js
    也可以手工编辑，字段如下（url/cover 相对于站点根目录）：
      title  标题   date 日期 YYYY-MM-DD   tag 标签
      url    文章路径  cover 封面图路径   excerpt 摘要（列表与 feed 共用）
   ============================================================ */
`;

const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(DATA_FILE, "utf8"), sandbox);
const posts = sandbox.window.STAR_POSTS;

const entry = { title, date, tag, emoji, url, cover, excerpt };
let at = posts.findIndex((p) => p.date < date);
if (at === -1) at = posts.length;
posts.splice(at, 0, entry);

const serialize = (list) => list.map((p) => "  {\n" +
  "    title: " + JSON.stringify(p.title) + ",\n" +
  "    date: " + JSON.stringify(p.date) + ",\n" +
  "    tag: " + JSON.stringify(p.tag) + ",\n" +
  "    emoji: " + JSON.stringify(p.emoji) + ",\n" +
  "    url: " + JSON.stringify(p.url) + ",\n" +
  "    cover: " + JSON.stringify(p.cover) + ",\n" +
  "    excerpt: " + JSON.stringify(p.excerpt) + ",\n" +
  "  },").join("\n");
fs.writeFileSync(DATA_FILE, HEADER + "window.STAR_POSTS = [\n" + serialize(posts) + "\n];\n");
console.log("  ✓ 已登记进 js/posts-data.js（" + (at + 1) + "/" + posts.length + "）");

/* ---------------- 自动构建 ---------------- */
console.log("");
const r = spawnSync(process.execPath, [path.join(__dirname, "build.js")], { stdio: "inherit" });

console.log("");
console.log("✦ 剩余手工步骤：");
console.log("  1. 编辑正文：" + url);
console.log("  2. 放封面图 images/covers/" + slug + ".webp（扩展名不同就改 posts-data.js 的 cover 字段）");
console.log("  3. 放分享图 images/og/" + slug + ".jpg");
console.log("  4. 完成后再跑一次 npm run build（校验通过、把新文件收进离线缓存）");
if (r.status !== 0) process.exit(r.status);
