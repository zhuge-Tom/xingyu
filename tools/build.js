#!/usr/bin/env node
/* ============================================================
   星屿构建脚本 build.js（零依赖，Node 内置模块）
   做五件事，全部由 js/posts-data.js 驱动：
     1. 生成 index.html 的标签筛选栏 + 文章卡片（标记区替换）
     2. 重新生成 feed.xml / sitemap.xml
     3. 重写 sw.js 的 ASSETS 预缓存列表（扫描文件系统）
        并把 CACHE 版本号更新为时间戳（旧缓存自动失效）
     4. 给所有 HTML 里的 css/js 引用统一刷新 ?v= 版本号
     5. 校验：文章 HTML 是否存在、封面图是否存在、日期是否倒序
   用法：node tools/build.js  或  npm run build
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const SITE = "https://zhuge-tom.github.io/xingyu";
const STAMP = stampNow();

/* ---------------- 工具函数 ---------------- */
function read(p) { return fs.readFileSync(path.join(ROOT, p), "utf8"); }
function write(p, s) { fs.writeFileSync(path.join(ROOT, p), s); }

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escXml(s) {
  return esc(s).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function stampNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return "" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
    p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

// RFC 822 日期，如 "Sat, 26 Jul 2026 00:00:00 +0800"
function rfc822(dateStr) {
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(dateStr + "T12:00:00Z").getUTCDay()];
  const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+dateStr.slice(5, 7) - 1];
  return wd + ", " + (+dateStr.slice(8, 10)) + " " + mo + " " + dateStr.slice(0, 4) + " 00:00:00 +0800";
}
function rfc822Now() {
  const d = new Date(Date.now() + 8 * 3600e3); // 换算到 UTC+8 再用 UTC 取值
  const p = (n) => String(n).padStart(2, "0");
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return wd + ", " + d.getUTCDate() + " " + mo + " " + d.getUTCFullYear() + " " +
    p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + ":" + p(d.getUTCSeconds()) + " +0800";
}

/* ---------------- 读取文章数据 ---------------- */
function loadPosts() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(read("js/posts-data.js"), sandbox);
  return sandbox.window.STAR_POSTS;
}

/* ---------------- 1. index.html：筛选栏 + 卡片 ---------------- */
function genFilter(posts) {
  const tags = [];
  posts.forEach((p) => { if (!tags.includes(p.tag)) tags.push(p.tag); });
  const btns = ['<button class="filter-btn active" data-tag="all">全部</button>']
    .concat(tags.map((t) => '<button class="filter-btn" data-tag="' + esc(t) + '">' + esc(t) + "</button>"))
    .map((b) => "        " + b);
  return [
    '      <div class="filter-bar" aria-label="按标签筛选文章">',
    ...btns,
    "      </div>",
  ].join("\n");
}

function genCards(posts) {
  return posts.map((p, index) => {
    const rows = [
      '<article class="post-card fade-in' + (index === 0 ? ' featured-post' : '') + '" data-tag="' + esc(p.tag) + '">',
      '  <div class="post-cover" aria-hidden="true"><img src="' + esc(p.cover) + '" alt="" loading="lazy"></div>',
      '  <div class="post-body">',
      ...(index === 0 ? ['    <span class="featured-label">本次停靠 · 最新手记</span>'] : []),
      '    <div class="post-meta">',
      "      <span>" + esc(p.date) + "</span>",
      '      <span class="post-tag">' + esc(p.tag) + "</span>",
      "    </div>",
      '    <h3><a class="post-title-link" href="' + esc(p.url) + '">' + esc(p.title) + "</a></h3>",
      '    <p class="post-excerpt">' + esc(p.excerpt) + "</p>",
      '    <a class="read-more" href="' + esc(p.url) + '">阅读全文</a>',
      "  </div>",
      "</article>",
    ];
    return rows.map((r) => "        " + r).join("\n");
  }).join("\n");
}

function patchBlock(file, name, content) {
  // 标记行本身独占一行：精确匹配 "<!-- NAME:START … -->" 到 "<!-- NAME:END -->"，保留 END 行自身缩进
  const re = new RegExp("(<!-- " + name + ":START[^>]*-->)[\\s\\S]*?(\\n[ \\t]*<!-- " + name + ":END -->)");
  if (!re.test(file)) {
    console.error("  ✗ index.html 缺少 " + name + " 标记，跳过");
    return file;
  }
  return file.replace(re, "$1\n" + content + "$2");
}

function buildIndex(posts) {
  let html = read("index.html");
  html = patchBlock(html, "FILTER", genFilter(posts));
  html = patchBlock(html, "POSTS", genCards(posts));
  write("index.html", html);
  console.log("  ✓ index.html 筛选栏 + " + posts.length + " 张卡片");
}

/* ---------------- 2. feed.xml / sitemap.xml ---------------- */
function buildFeed(posts) {
  const items = posts.map((p) => {
    const link = SITE + "/" + p.url;
    return [
      "    <item>",
      "      <title>" + escXml(p.title) + "</title>",
      "      <link>" + link + "</link>",
      "      <guid>" + link + "</guid>",
      "      <pubDate>" + rfc822(p.date) + "</pubDate>",
      "      <description>" + escXml(p.excerpt) + "</description>",
      "      <category>" + escXml(p.tag) + "</category>",
      "    </item>",
    ].join("\n");
  }).join("\n");
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!-- 站点地址：' + SITE + ' （若日后绑定自定义域名，全局替换此地址） -->\n' +
    '<rss version="2.0">\n' +
    "  <channel>\n" +
    "    <title>星屿</title>\n" +
    "    <link>" + SITE + "/</link>\n" +
    "    <description>朱歌的个人博客——记录 AI、渗透、Linux 与仰望星空的时刻。</description>\n" +
    "    <language>zh-cn</language>\n" +
    "    <lastBuildDate>" + rfc822Now() + "</lastBuildDate>\n\n" +
    items + "\n" +
    "  </channel>\n" +
    "</rss>\n";
  write("feed.xml", xml);
  console.log("  ✓ feed.xml");
}

function buildSitemap(posts) {
  const today = STAMP.slice(0, 8).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3");
  const staticPages = ["", "archive.html", "constellations.html", "friend.html", "about.html", "coming.html"];
  const urls = staticPages.map((pg) =>
    "  <url><loc>" + SITE + "/" + pg + "</loc><lastmod>" + today + "</lastmod></url>"
  ).concat(posts.map((p) =>
    "  <url><loc>" + SITE + "/" + p.url + "</loc><lastmod>" + p.date + "</lastmod></url>"
  ));
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!-- 站点地址：' + SITE + ' （若日后绑定自定义域名，全局替换此地址） -->\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.join("\n") + "\n" +
    "</urlset>\n";
  write("sitemap.xml", xml);
  console.log("  ✓ sitemap.xml");
}

/* ---------------- 3. sw.js：ASSETS + 版本号 ---------------- */
function walk(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((ent) => {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { if (!ent.name.startsWith(".") && ent.name !== "node_modules") walk(full, out); }
    else out.push(path.relative(ROOT, full).replace(/\\/g, "/"));
  });
  return out;
}

function buildSW() {
  // 预缓存规则：页面/样式/脚本/图片；排除 og 分享图（爬虫专用）与音频（体积大，播放时运行时缓存）
  const SKIP = (f) =>
    f.split("/").some((part) => part.startsWith(".")) || f.startsWith("exports/") || f.startsWith("images/music/") || f.startsWith("tools/") || f.startsWith("node_modules/") ||
    f.includes("/og/") || /\.(mp3|flac|ogg|m4a|wav|mp4|webm)$/.test(f);

  const files = walk(ROOT, []).filter((f) => {
    if (SKIP(f)) return false;
    if (f.startsWith("images/")) return /\.(png|jpe?g|webp|avif|gif|svg)$/i.test(f);
    if (["sw.js", "feed.xml", "sitemap.xml", "robots.txt"].includes(f)) return false;
    return /\.(html|css|js|xml|txt|svg|webmanifest|woff2?|ttf)$/i.test(f);
  }).sort();

  const list = ["", ...files].map((f) => '"./' + f + '"');

  const assetsBlock = "const ASSETS = [\n" + list.map((l) => "  " + l + ",").join("\n") + "\n];";
  let sw = read("sw.js");
  sw = sw.replace(/const CACHE = "[^"]*";/, 'const CACHE = "starisle-' + STAMP + '";');
  sw = sw.replace(/(\/\/ ASSETS:START[^\n]*\n)[\s\S]*?(\/\/ ASSETS:END)/, "$1" + assetsBlock + "\n$2");
  write("sw.js", sw);
  console.log("  ✓ sw.js ASSETS " + list.length + " 项 · CACHE → starisle-" + STAMP);
}

/* ---------------- 4. 刷新 HTML 内静态资源 ?v= ---------------- */
function bumpVersions() {
  const htmlFiles = walk(ROOT, []).filter((f) => f.endsWith(".html") && !f.startsWith("tools/"));
  // 已带 ?v= 的刷新；没带的（如 stars.js / posts-data.js）补上，杜绝浏览器缓存旧脚本
  const RE = /((?:\.\.\/)?(?:css|js)\/[A-Za-z0-9_-]+\.(?:css|js))(\?v=[A-Za-z0-9._-]*)?/g;
  let n = 0;
  htmlFiles.forEach((f) => {
    const before = read(f);
    const after = before.replace(RE, "$1?v=" + STAMP);
    if (after !== before) { write(f, after); n++; }
  });
  console.log("  ✓ ?v=" + STAMP + " 已刷新（" + n + " 个页面）");
}

/* ---------------- 5. 校验 ---------------- */
function validate(posts) {
  let bad = 0;
  for (let i = 1; i < posts.length; i++) {
    if (posts[i - 1].date < posts[i].date) {
      console.warn("  ⚠ 第 " + (i + 1) + " 条（" + posts[i].title + "）日期晚于上一条，应按日期倒序排列");
      bad++;
    }
  }
  posts.forEach((p) => {
    if (!fs.existsSync(path.join(ROOT, p.url))) {
      console.warn("  ⚠ 缺少文章文件：" + p.url);
      bad++;
    }
    if (p.cover && !fs.existsSync(path.join(ROOT, p.cover))) {
      console.warn("  ⚠ 缺少封面图：" + p.cover + "（" + p.title + "）");
      bad++;
    }
  });
  if (!bad) console.log("  ✓ 校验通过：文件齐全、日期倒序");
  else console.warn("  共 " + bad + " 处提醒，发布前请处理");
}

/* ---------------- 主流程 ---------------- */
console.log("✦ 星屿构建 " + new Date().toLocaleString("zh-CN"));
const posts = loadPosts();
buildIndex(posts);
buildFeed(posts);
buildSitemap(posts);
buildSW();
bumpVersions();
validate(posts);
console.log("✦ 构建完成");
