/* ============================================================
   文章卡片星尘转场 cover-transition.js
   点击文章卡片（封面 / 标题 / 正文 / 空白处）时：
     卡片先布满致密星尘（同一批粒子原地闪烁待命），随后每颗粒子
     从自己的位置起飞 —— 从中心向外波次扩散，大量粒子铺满整个
     屏幕形成一片流动星空，页面沉入夜色，随后跳转到文章页。

   性能设计（4500 颗全动态粒子不卡顿的关键）：
     - 每颗粒子的颜色字符串创建时预生成，逐帧只做指针赋值；
     - 小粒子一律 fillRect（无 path 构建），只有大星用 arc；
     - 光晕 / 十字星芒只给顶部约 2% 的大星，拖尾只给快速大粒子；
     - 帧耗时超阈值自动降质（跳过拖尾与光晕）。
   降级：prefers-reduced-motion / 修饰键点击 / 中键 → 原生跳转。
   调试：URL 加 ?fx-debug 以 1/4 慢速播放且不跳转。
   ============================================================ */
(function () {
  "use strict";

  const transitionCards = document.querySelectorAll(".post-grid .post-card, .post-nav-cards .post-nav-card");
  if (!transitionCards.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const DEBUG = /[?&]fx-debug/.test(location.search);
  const SLOW = DEBUG ? 4 : 1;                 // 调试慢放倍率
  const NAV_DELAY = 950;                      // 星尘组装完新容器即跳转，无黑屏停顿
  const SHIMMER = 90;                         // 起爆前：粒子原地闪烁待命
  const WAVE = 300;                           // 中心 → 边缘 的波次扫过时长（迅速扩散）
  const DRAG = 2.6;                           // 速度阻尼：闭式总位移 = speed / DRAG
  const COLOR_SHIFT = 220;                    // 起飞后多少毫秒内褪成星辉色
  const AIM = 0.94;                           // 飞向「新页面文章容器」的粒子占比（其余近距轻散）
  const MOBILE = window.matchMedia("(max-width: 640px)").matches;
  const COUNT = MOBILE ? 3000 : 10000;        // 全动态粒子总数（密集组装出新容器）

  /* 用隐藏探针元素实测「新页面文章容器」矩形（与文章页同一套 CSS）：
     宽度/水平位置来自 .prose-wrap/.prose-card，顶部 = wrap 上内边距，底部 = 视口底。
     落地页按同样规则取真实矩形，跳转前后星尘位置完全一致 */
  function measureArticleRect() {
    const vw = window.innerWidth, vh = window.innerHeight;
    try {
      const page = document.querySelector(".page") || document.body;
      const probe = document.createElement("div");
      probe.className = "prose-wrap";
      probe.style.cssText = "position:absolute;left:0;right:0;visibility:hidden;pointer-events:none;";
      const inner = document.createElement("div");
      inner.className = "prose-card";
      inner.style.height = "10px";
      probe.appendChild(inner);
      page.appendChild(probe);
      const r = inner.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(probe).paddingTop) || 130;
      probe.remove();
      if (r.width > 100 && r.left >= 0) {
        return { x0: r.left, x1: r.right, y0: Math.max(0, top), y1: vh };
      }
    } catch (e) {}
    const tw = Math.min(vw * 0.92, 740);
    return { x0: (vw - tw) / 2, x1: (vw - tw) / 2 + tw, y0: Math.min(140, vh * 0.18), y1: vh };
  }
  let TARGET = null;

  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------------- 光晕贴图（预渲染，逐帧只 drawImage） ---------------- */
  function makeGlow(r, g, b) {
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const x = c.getContext("2d");
    const grad = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, "rgba(" + r + "," + g + "," + b + ",0.85)");
    grad.addColorStop(0.35, "rgba(" + r + "," + g + "," + b + ",0.28)");
    grad.addColorStop(1, "rgba(" + r + "," + g + "," + b + ",0)");
    x.fillStyle = grad;
    x.fillRect(0, 0, 48, 48);
    return c;
  }
  const GLOW = {
    white: makeGlow(235, 240, 255),
    gold: makeGlow(255, 212, 130),
    blue: makeGlow(168, 198, 255),
  };

  // 星辉色：白为主，金 / 淡蓝点缀 —— 与背景星空的配色一致
  function starColor() {
    const k = Math.random();
    if (k < 0.08) return [255, 212, 130];
    if (k < 0.20) return [168, 198, 255];
    return [235, 240, 255];
  }
  function glowIdx(star) {
    if (star[0] === 255 && star[1] === 212) return GLOW.gold;
    if (star[0] === 168) return GLOW.blue;
    return GLOW.white;
  }
  const rgbStr = function (c) { return "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")"; };

  /* ---------------- 粒子：从卡片落位到飞散是同一颗 ---------------- */
  function makeDot(px, py, cx, cy, maxDist, col0) {
    let nx, ny, D;
    if (Math.random() < AIM) {
      // 瞄准模式：落点取自实测的「新页面文章容器」矩形，
      // 旧容器的星尘直接组装出新容器的轮廓（与落地页星尘位置一一对应）
      const R = TARGET || measureArticleRect();
      const tx = rand(R.x0, R.x1);
      const ty = rand(R.y0, R.y1);
      const dx = tx - px, dy = ty - py;
      const d = Math.hypot(dx, dy) || 1;
      nx = dx / d; ny = dy / d;
      D = d * rand(0.95, 1.08);
    } else {
      // 径向模式：近中心轻散，保留一点爆发余韵
      const dx = px - cx, dy = py - cy;
      const dist = Math.hypot(dx, dy);
      nx = dist > 0.001 ? dx / dist : rand(-1, 1);
      ny = dist > 0.001 ? dy / dist : rand(-1, 1);
      D = rand(60, 220);
    }
    const star = starColor();
    const roll = Math.random();
    const size = roll < 0.93 ? rand(0.7, 1.6) : roll < 0.98 ? rand(1.6, 2.2) : rand(2.2, 3.0);
    return {
      ox: px, oy: py, nx, ny,
      speed: D * DRAG,
      rise: rand(-14, 22),                     // 轻微浮动，不整体上飘
      cross: rand(-0.5, 0.5) * 0.4,            // 切向微漩涡
      size: size,
      hero: size >= 2.2,                       // 顶部大星：光晕 + 十字星芒 + 拖尾
      c0: rgbStr(col0),                        // 卡片期颜色（封面像素或星辉）
      c1: rgbStr(star),                        // 飞行期颜色（预生成，逐帧零字符串拼接）
      delay: SHIMMER + Math.pow(Math.hypot(px - cx, py - cy) / maxDist, 0.9) * WAVE + rand(0, 40),
      life: rand(950, 1800),                   // 长寿命：星海在跳转前保持满屏
      baseA: rand(0.35, 0.9),                  // 卡片期基础亮度（大小错落）
      twS: rand(3, 9), twP: rand(0, Math.PI * 2),
      vib: rand(0, Math.PI * 2),
      turbAmp: rand(8, 26),
      lx: px, ly: py, started: false,
      sprite: glowIdx(star),
    };
  }

  /* ---------------- 构建：整卡布满粒子（同一批粒子随后飞散） ---------------- */
  function buildParticles(card) {
    const cardRect = card.getBoundingClientRect();
    const coverEl = card.querySelector(".post-cover");
    const coverRect = (coverEl || card).getBoundingClientRect();
    const cx = cardRect.left + cardRect.width / 2;
    const cy = cardRect.top + cardRect.height / 2;
    const maxDist = Math.hypot(cardRect.width, cardRect.height) / 2;
    const parts = [];

    // 封面像素采样（继承封面真实颜色）
    const img = coverEl ? coverEl.querySelector("img") : card.querySelector("img");
    let pixels = null, gx = 0, gy = 0;
    if (img && img.complete && img.naturalWidth > 0) {
      try {
        const n = MOBILE ? 800 : 2400;
        const aspect = coverRect.width / coverRect.height;
        gx = Math.max(24, Math.round(Math.sqrt(n * aspect)));
        gy = Math.max(16, Math.round(n / gx));
        const c = document.createElement("canvas");
        c.width = gx; c.height = gy;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0, gx, gy);
        pixels = g.getImageData(0, 0, gx, gy).data;
      } catch (e) { pixels = null; }   // file:// 等取不到像素 → 星辉兜底
    }
    const brighten = function (i) {
      let r = pixels[i], gr = pixels[i + 1], b = pixels[i + 2];
      const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
      if (lum > 2 && lum < 72) {
        const f = Math.min(2.6, 72 / lum);
        r = Math.min(255, r * f); gr = Math.min(255, gr * f); b = Math.min(255, b * f);
      }
      return [r, gr, b];
    };

    // 1) 封面像素粒子（约 55%）
    if (pixels) {
      const pick = COUNT * 0.55 / (gx * gy);
      for (let y = 0; y < gy; y++) {
        for (let x = 0; x < gx; x++) {
          const i = (y * gx + x) * 4;
          if (pixels[i + 3] < 40) continue;
          if (Math.random() > pick) continue;
          parts.push(makeDot(
            coverRect.left + ((x + 0.5) / gx) * coverRect.width,
            coverRect.top + ((y + 0.5) / gy) * coverRect.height,
            cx, cy, maxDist, brighten(i)));
        }
      }
    } else {
      const n = Math.round(COUNT * 0.4);
      for (let i = 0; i < n; i++) {
        parts.push(makeDot(
          coverRect.left + Math.random() * coverRect.width,
          coverRect.top + Math.random() * coverRect.height,
          cx, cy, maxDist, starColor()));
      }
    }

    // 2) 整卡密铺星尘：抖动网格覆盖整卡，开场即「布满容器」
    const gap = MOBILE ? 12 : 9.5;
    for (let y = cardRect.top + gap / 2; y < cardRect.bottom - 4; y += gap) {
      for (let x = cardRect.left + gap / 2; x < cardRect.right - 4; x += gap) {
        if (y < coverRect.bottom && pixels && Math.random() < 0.55) continue; // 封面带已有像素粒子
        parts.push(makeDot(x + rand(-gap / 2, gap / 2), y + rand(-gap / 2, gap / 2),
          cx, cy, maxDist, starColor()));
      }
    }

    // 3) 文字行亮星：标题 / 日期标签 / 摘要 / 阅读全文
    ["h3", ".post-meta", ".post-excerpt", ".read-more", ".pnc-label", ".pnc-title"].forEach(function (sel) {
      const el = card.querySelector(sel);
      if (!el) return;
      const r = el.getBoundingClientRect();
      for (let y = r.top + 8; y < r.bottom - 5; y += 15) {
        for (let x = r.left + rand(2, 10); x < r.right - 4; x += rand(11, 30)) {
          const s = starColor();
          parts.push(makeDot(x + rand(-3, 3), y + rand(-4, 4), cx, cy, maxDist, s));
        }
      }
    });

    return { parts: parts, cx: cx, cy: cy, cardRect: cardRect, bloomR: Math.min(460, Math.max(240, cardRect.height)) };
  }

  /* ---------------- 转场主流程 ---------------- */
  let fx = null, fctx = null, raf = 0, running = false;

  function ensureCanvas() {
    if (fx) return;
    fx = document.createElement("canvas");
    fx.id = "fx-canvas";
    document.body.appendChild(fx);
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    fx.width = window.innerWidth * dpr;
    fx.height = window.innerHeight * dpr;
    fx.style.width = window.innerWidth + "px";
    fx.style.height = window.innerHeight + "px";
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function reset(card) {
    cancelAnimationFrame(raf);
    if (fx) { fx.remove(); fx = null; fctx = null; }
    if (card) card.classList.remove("dissolving");
    running = false;
  }

  function start(card, url) {
    running = true;
    TARGET = measureArticleRect();
    const data = buildParticles(card);

    // 跃迁标记：落地页检测到后播放「星尘汇聚成容器」进场（stars.js 处理）
    try { sessionStorage.setItem("starisle-warp", "1"); } catch (e) {}

    // 动画进行时预取目标页：跳转时页面已在缓存里，几乎零等待
    const pf = document.createElement("link");
    pf.rel = "prefetch";
    pf.href = url;
    document.head.appendChild(pf);

    ensureCanvas();
    fctx = fx.getContext("2d");
    resizeCanvas();
    card.classList.add("dissolving");

    const t0 = performance.now();
    let lastWall = t0;
    let slowFrames = 0, lowQ = false;          // 帧耗时过高 → 自动降质
    const W = window.innerWidth, H = window.innerHeight;
    let maxT = 0;
    data.parts.forEach(function (p) { maxT = Math.max(maxT, p.delay + p.life); });

    function frame(now) {
      const dtWall = now - lastWall;
      lastWall = now;
      const t = (now - t0) / SLOW;

      // 连续掉帧 → 降质：跳过拖尾与光晕，保证流畅
      if (dtWall > 50) slowFrames++; else if (slowFrames > 0) slowFrames--;
      if (slowFrames > 4) lowQ = true;

      fctx.clearRect(0, 0, W, H);

      // 夜幕微沉：背景稍暗以突出星尘，但不压黑，跳转无黑屏
      const veil = Math.min(0.5, Math.max(0, (t - SHIMMER) / 500) * 0.5);
      if (veil > 0.003) {
        fctx.fillStyle = "rgba(5, 7, 22, " + veil.toFixed(3) + ")";
        fctx.fillRect(0, 0, W, H);
      }

      fctx.globalCompositeOperation = "lighter";

      // 卡片中心柔光 bloom：内核亮起，再缓缓熄灭
      const bt = (t - SHIMMER * 0.4) / 460;
      if (bt > 0 && bt < 1) {
        const ease = 1 - Math.pow(1 - bt, 2.4);
        const rr = data.bloomR * (0.35 + 2.2 * ease);
        fctx.globalAlpha = 0.28 * (1 - bt);
        fctx.drawImage(GLOW.white, data.cx - rr, data.cy - rr, rr * 2, rr * 2);
      }

      const parts = data.parts;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const lt = t - p.delay;

        let alpha, size, px, py;
        if (lt < 0) {
          // 待命：原地闪烁（这就是铺满容器的那批星，起飞前后是同一颗）
          px = p.ox + Math.sin(now / 90 + p.vib) * 0.5;
          py = p.oy + Math.cos(now / 80 + p.vib) * 0.5;
          alpha = p.baseA * (0.72 + 0.28 * Math.sin(now / 1000 * p.twS * 2 + p.twP));
          size = p.size;
          fctx.globalAlpha = alpha;
          fctx.fillStyle = p.c0;
          if (p.hero && !lowQ) {
            const gr = size * 7;
            fctx.drawImage(p.sprite, px - gr / 2, py - gr / 2, gr, gr);
          }
          if (size < 1.7) fctx.fillRect(px - size / 2, py - size / 2, size, size);
          else { fctx.beginPath(); fctx.arc(px, py, size, 0, 6.2832); fctx.fill(); }
          continue;
        }
        if (lt >= p.life) continue;

        const k = lt / 1000; // 秒
        const prog = lt / p.life;
        // 阻尼外扩闭式解：位移 = speed/DRAG * (1 - e^(-DRAG·t))，先快后缓
        const s = (p.speed / DRAG) * (1 - Math.exp(-DRAG * k));
        const turb = Math.sin(lt * 0.0042 + p.vib) * p.turbAmp * (1 - prog);
        const swirl = p.cross * s;
        px = p.ox + p.nx * s - p.ny * (swirl + turb);
        py = p.oy + p.ny * s + p.nx * (swirl + turb) - p.rise * k;

        alpha = Math.min(1, lt / 45) * Math.pow(1 - prog, 0.75) * 1.1;
        if (alpha > 1) alpha = 1;
        alpha *= 0.72 + 0.28 * Math.sin(now / 1000 * p.twS + p.twP);  // 星空同款闪烁
        size = p.size * (0.6 + 0.4 * (1 - prog));
        if (alpha < 0.02) continue;

        fctx.globalAlpha = alpha;
        fctx.fillStyle = lt < COLOR_SHIFT ? p.c0 : p.c1;

        // 拖尾：只给顶部大星（数量少，性能可控；降质时跳过）
        if (!lowQ && p.hero) {
          if (!p.started) { p.started = true; p.lx = px; p.ly = py; }
          else {
            const ddx = px - p.lx, ddy = py - p.ly;
            if (ddx * ddx + ddy * ddy > 9) {
              fctx.globalAlpha = alpha * 0.35;
              fctx.strokeStyle = p.c1;
              fctx.lineWidth = Math.max(0.7, size * 0.55);
              fctx.beginPath();
              fctx.moveTo(p.lx, p.ly);
              fctx.lineTo(px, py);
              fctx.stroke();
              fctx.globalAlpha = alpha;
            }
            p.lx = px; p.ly = py;
          }
        }

        // 顶部大星：光晕 + 十字星芒（与背景近景大星星同款；降质时跳过）
        if (p.hero && !lowQ) {
          const gr = size * 7;
          fctx.drawImage(p.sprite, px - gr / 2, py - gr / 2, gr, gr);
          fctx.globalAlpha = alpha * 0.5;
          fctx.strokeStyle = p.c1;
          fctx.lineWidth = 0.7;
          fctx.beginPath();
          fctx.moveTo(px - size * 3.2, py); fctx.lineTo(px + size * 3.2, py);
          fctx.moveTo(px, py - size * 3.2); fctx.lineTo(px, py + size * 3.2);
          fctx.stroke();
          fctx.globalAlpha = alpha;
        }

        if (size < 1.7) fctx.fillRect(px - size / 2, py - size / 2, size, size);
        else { fctx.beginPath(); fctx.arc(px, py, size, 0, 6.2832); fctx.fill(); }
      }

      fctx.globalAlpha = 1;
      fctx.globalCompositeOperation = "source-over";

      if (t < maxT + 120) raf = requestAnimationFrame(frame);
      else reset(card);   // 调试模式下自然收尾
    }
    raf = requestAnimationFrame(frame);

    if (!DEBUG) {
      setTimeout(function () { location.href = url; }, NAV_DELAY);
      // 保险：8 秒后无论如何也放行
      setTimeout(function () { if (running) location.href = url; }, 8000);
    } else {
      console.log("[fx-debug] 全动态粒子 " + data.parts.length + " 颗，慢放 ×" + SLOW + "，不跳转");
    }
  }

  /* ---------------- 事件绑定 ---------------- */
  transitionCards.forEach(function (card) {
    const titleLink = card.matches(".post-nav-card") ? card : card.querySelector(".post-title-link");
    if (!titleLink) return;
    const url = titleLink.getAttribute("href");

    card.addEventListener("click", function (e) {
      if (running || e.defaultPrevented) return;
      // 修饰键 / 非左键 → 保留浏览器原生行为（新标签等）
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest("a");
      // 链接：只接管指向本文章的（标题 / 阅读全文）；卡片其余区域点击也接管
      const onPostLink = a && (a === titleLink || a.getAttribute("href") === url);
      if (!onPostLink && a) return;
      e.preventDefault();
      start(card, url);
    });
  });

  // 从文章页返回（bfcache 恢复）时清理现场
  window.addEventListener("pageshow", function (e) {
    if (e.persisted && running) {
      const card = document.querySelector(".post-card.dissolving, .post-nav-card.dissolving");
      reset(card);
    }
  });
  window.addEventListener("resize", function () {
    if (fx && running) resizeCanvas();
  }, { passive: true });
})();
