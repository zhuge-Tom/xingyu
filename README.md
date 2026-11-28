# 星屿 · 仰望星空的博客

一个纯静态、零框架的星空主题个人博客。深空渐变背景 + Canvas 三层视差星空（星座连线、流星、星云、星尘）+ 玻璃拟态卡片，并配有零依赖构建脚本维护文章索引与离线缓存。

## 特性

- 🎬 首页「夜空映画」视频封面：海报帧先行显示，视频静音循环播放；下移时整幅画面缓慢淡出，不再生硬切页
- ✨ 封面文案：使用本地「萝莉小猫咪体」字形子集，主标题双层发光，小字保持静态清晰
- 🌌 Canvas 动态星空：三层视差、真实星座轮流点亮、随机流星、漂移星云、点击星尘爆发；同尺寸下跨页保持一致的星空分布
- 🌠 星尘转场：首页文章卡片与文章页上一篇/下一篇使用统一的高密度散开效果；粒子只在离场时出现，目标页会等待星空和封面准备完成后再同步揭开，避免二次闪屏
- 🗺 星图页：散落的星星，通往游戏与映像
- 🔍 全站搜索（快捷键 `/`）、标签筛选、时间轴归档
- 📖 文章页：阅读进度条、目录、代码高亮 + 复制、图片灯箱、本地留言板「星际信笺」；导航栏最右侧提供轻量的图标式专注阅读开关
- 🌠 点击首页首屏触发许愿流星雨，页脚显示实时月相
- 📱 PWA：可安装、可离线（Service Worker 缓存优先）
- 🎵 悬浮音乐播放器：支持播放 / 暂停、上下首与进度跳转；跨页面保留曲目、进度和播放状态，星球与椭圆轨道使用首尾一致的完整循环，暂停后可从原角度继续旋转
- 🖼️ 曲目背景封面：每首歌可配置超宽背景图铺满播放器，并可按封面设置独立的歌名与歌手配色；被截断的曲名悬浮后可显示并复制完整文字
- ♿ 尊重 `prefers-reduced-motion`，支持键盘访问；兼容 HTTP(S) 与本地 `file://` 浏览，`scrollbar-gutter: stable` 保证封面开合零错位

## 本地预览

纯静态站点，直接用浏览器打开 `index.html` 即可；或起一个本地服务器：

```bash
python -m http.server 8000
# 访问 http://localhost:8000
```

## 目录结构

```
index.html          首页
archive.html        归档
constellations.html 星图
friend.html         友链
about.html          关于
404.html            迷失在星海
posts/              文章
css/style.css       样式
js/                 stars.js / night-cinema.js / cover-transition.js / constellations.js / posts-data.js
assets/fonts/       首页封面本地字体子集
media/              首页封面视频与海报（night-cinema.mp4 / night-cinema-poster.webp）
images/posts/       文章配图
images/music/       本地音乐与曲目背景（音频及对应的超宽封面图）
tools/              build.js / new-post.js（零依赖构建脚本）
sw.js               Service Worker（资源列表由构建生成）
manifest.webmanifest / icon.svg   PWA
feed.xml / sitemap.xml / robots.txt   订阅与 SEO
```


## 音乐播放器

曲目统一配置在 `js/music-config.js`。每个条目可填写标题、歌手、音频路径与背景封面路径：

```js
{ title: "歌曲名", artist: "歌手", src: "images/music/song.wav", cover: "images/music/song-wide.png" }
```

背景封面建议使用约 **3:1** 的横图；播放器会以 `cover` 模式铺满面板。当前曲目封面已压缩为低延迟 WebP（约 7–16 KB）并托管在 [my_blog_img](https://github.com/zhuge-Tom/my_blog_img) 图床，通过 `raw.githubusercontent.com` 加载。页面按需加载当前曲目封面，播放器在封面完成解码后显示；封面加载失败会使用默认背景。曲名过长时，将鼠标停在曲名上可显示并复制完整名称。

## 新增文章（两条命令）

```bash
# 1. 生成文章模板并自动登记（--slug/--date/--excerpt 可选）
npm run new -- "文章标题" --tag AI

# 2. 写完正文、放好封面图后再跑一次
npm run build
```

`npm run build` 会自动完成：首页标签栏与文章卡片、`feed.xml`、`sitemap.xml`、
`sw.js` 预缓存列表与版本号、全站 css/js 的 `?v=` 刷新，并校验文件是否齐全。

手工改动约定：`index.html` 与 `sw.js` 里标注「由 npm run build 生成」的区块不要手改，
下次构建会覆盖；文章元数据统一维护在 `js/posts-data.js`（`cover` 字段为封面图路径）。

---

© 2025-2026 星屿 · 朱歌 · 我们都是星尘，终将归于星海


## 星海列车视觉版（2026-11-26）

- 首页文章区样式独立在 `css/journal.css`，其他保留新版的内页使用 `css/starline.css`；`js/starline.js` 提供筛选和导航辅助交互。
- 首页顶部恢复原版夜空映画、居中标题与航行统计；保留「沿途的手记」和新版文章卡片。
- 首页推荐布局由 `tools/build.js` 生成，新增文章模板同步引用新版样式。
- 星图沿用全屏星点布局，关于和友链使用暖金色强调样式。
- 页脚恢复原版，移除新增的轻量动效按钮。
- 三首原 WAV 保留，播放器使用对应 MP3；手机优先使用 720p 视频版本。
- 本地预览：`python -m http.server 8000 --bind 127.0.0.1`，访问 `http://127.0.0.1:8000/index.html#welcome` 可直接查看新版首页内容。
