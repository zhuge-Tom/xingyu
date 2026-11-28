/* ============================================================
   文章卡片星尘转场 cover-transition.js

   离场：卡片化作星尘，8000/2200 颗亮星抵达文章容器轮廓，
         其余粒子向外散开；在目标页准备好后完成跳转。
   落地：不再重建或翻转粒子；等待背景星空与文章封面就绪，
         再把正文柔和地揭开，避免背景晚加载造成二次闪屏。

   质量策略：桌面 10000→8000、移动 3000→2200，数量不降；
   转场期间暂停常驻星空 Canvas，把 GPU 预算完整留给转场。
   降级：prefers-reduced-motion / 修饰键点击 / 中键均原生跳转。
   调试：URL 加 ?fx-debug，以 1/4 速度播放离场且不跳转。
   ============================================================ */
(function () {
  "use strict";

  const ROOT = document.documentElement;
  const WARP_KEY = "starisle-warp-v2";
  const WARP_NAME_PREFIX = WARP_KEY + ":";
  const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DEBUG = /[?&]fx-debug/.test(location.search);
  const SLOW = DEBUG ? 4 : 1;
  const MOBILE = window.matchMedia("(max-width: 640px)").matches;
  const DEPART_COUNT = MOBILE ? 3000 : 10000;
  const TARGET_COUNT = MOBILE ? 2200 : 8000;
  const SHIMMER = 100;
  const WAVE = 300;
  const FLIGHT_END = 1010;
  const NAV_DELAY = 1100;
  const MAX_NETWORK_HOLD = 420;
  const COLOR_SHIFT = 230;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  /* 每个 index/channel 都得到稳定随机数；两页无需传输成千上万个粒子对象。 */
  function unit(seed, index, channel) {
    let x = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  function randomSeed() {
    try {
      const n = new Uint32Array(1);
      crypto.getRandomValues(n);
      return n[0] >>> 0;
    } catch (e) {
      return (Math.random() * 4294967296) >>> 0;
    }
  }

  function rgb(c) { return "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")"; }

  function stableVisual(seed, index) {
    const colorRoll = unit(seed, index, 1);
    const color = colorRoll < 0.08 ? [255, 212, 130]
      : colorRoll < 0.20 ? [168, 198, 255]
      : [235, 240, 255];
    const sizeRoll = unit(seed, index, 2);
    const sizeRand = unit(seed, index, 3);
    const size = sizeRoll < 0.93 ? 0.7 + sizeRand * 0.9
      : sizeRoll < 0.98 ? 1.6 + sizeRand * 0.6
      : 2.2 + sizeRand * 0.8;
    return {
      color: color,
      colorCss: rgb(color),
      size: size,
      hero: size >= 2.2,
      baseA: 0.38 + unit(seed, index, 4) * 0.54,
      twS: 3 + unit(seed, index, 5) * 6,
      twP: unit(seed, index, 6) * Math.PI * 2,
    };
  }

  /* 抖动网格比纯随机更均匀，同时仍保留自然感。 */
  function targetPoint(rect, count, index, seed) {
    const w = Math.max(1, rect.x1 - rect.x0);
    const h = Math.max(1, rect.y1 - rect.y0);
    const cols = Math.max(1, Math.ceil(Math.sqrt(count * w / h)));
    const rows = Math.ceil(count / cols);
    const col = index % cols;
    const row = Math.floor(index / cols);
    const jx = 0.14 + unit(seed, index, 11) * 0.72;
    const jy = 0.14 + unit(seed, index, 12) * 0.72;
    return {
      x: rect.x0 + ((col + jx) / cols) * w,
      y: rect.y0 + ((row + jy) / rows) * h,
    };
  }

  function makeGlow(r, g, b) {
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const x = c.getContext("2d");
    const grad = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, "rgba(" + r + "," + g + "," + b + ",0.9)");
    grad.addColorStop(0.35, "rgba(" + r + "," + g + "," + b + ",0.3)");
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

  function glowFor(color) {
    if (color[0] === 255 && color[1] === 212) return GLOW.gold;
    if (color[0] === 168) return GLOW.blue;
    return GLOW.white;
  }

  function twinkle(p, wallNow) {
    return 0.72 + 0.28 * Math.sin(wallNow / 1000 * p.twS + p.twP);
  }

  function pauseSky() {
    if (window.__starSky) window.__starSky.pause();
  }

  function resumeSky() {
    if (window.__starSky) window.__starSky.resume();
  }

  function articlePath(url) {
    try { return new URL(url, location.href).pathname; }
    catch (e) { return url; }
  }

  function validRect(r) {
    return !!(r && isFinite(r.x0) && isFinite(r.x1) && isFinite(r.y0) && isFinite(r.y1)
      && r.x1 - r.x0 > 40 && r.y1 - r.y0 > 40);
  }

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
    return { x0: (vw - tw) / 2, x1: (vw + tw) / 2, y0: Math.min(140, vh * 0.18), y1: vh };
  }

  function writeWarpState(state) {
    const raw = JSON.stringify(state);
    try { sessionStorage.setItem(WARP_KEY, raw); } catch (e) {}
    // file:// 的 sessionStorage 可能按文件隔离；window.name 可在同一标签页导航中延续。
    if (location.protocol === "file:") window.name = WARP_NAME_PREFIX + raw;
  }

  function readWarpState() {
    let state = null;
    let raw = null;
    try {
      raw = sessionStorage.getItem(WARP_KEY);
      sessionStorage.removeItem(WARP_KEY);
      sessionStorage.removeItem("starisle-warp");
    } catch (e) {}
    if (!raw && window.name.indexOf(WARP_NAME_PREFIX) === 0) {
      raw = window.name.slice(WARP_NAME_PREFIX.length);
    }
    if (window.name.indexOf(WARP_NAME_PREFIX) === 0) window.name = "";
    try { if (raw) state = JSON.parse(raw); } catch (e) {}
    if (!state || state.v !== 2 || state.target !== location.pathname) return null;
    if (!state.createdAt || Date.now() - state.createdAt > 15000) return null;
    if (!validRect(state.targetRect)) return null;
    return state;
  }

  /* ---------------- 提前预取：悬停/聚焦时就开始，不等点击 ---------------- */
  const warmups = new Map();
  function warmPage(url) {
    let absolute;
    try { absolute = new URL(url, location.href); }
    catch (e) { return Promise.resolve(false); }
    if (absolute.origin !== location.origin) return Promise.resolve(false);
    if (warmups.has(absolute.href)) return warmups.get(absolute.href);

    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = absolute.href;
    document.head.appendChild(link);

    const promise = fetch(absolute.href, { credentials: "same-origin", cache: "force-cache" })
      .then(function (response) {
        if (!response.ok) return false;
        return response.arrayBuffer().then(function () { return true; });
      })
      .catch(function () { return false; });
    warmups.set(absolute.href, promise);
    return promise;
  }

  /* ---------------- 离场：卡片化作星尘 ---------------- */
  let departCanvas = null;
  let departCtx = null;
  let departRaf = 0;
  let departRunning = false;
  let departCard = null;
  let departState = null;
  let departParts = [];
  let navTimer = 0;
  let safetyTimer = 0;
  let viewW = 0, viewH = 0;

  function ensureDepartCanvas() {
    if (departCanvas) return;
    departCanvas = document.createElement("canvas");
    departCanvas.id = "fx-canvas";
    document.body.appendChild(departCanvas);
    departCtx = departCanvas.getContext("2d");
  }

  function resizeCanvas(canvas, ctx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + "px";
    canvas.style.height = viewH + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function sampledImage(img, rect) {
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    try {
      const aspect = Math.max(0.2, rect.width / rect.height);
      const n = MOBILE ? 900 : 2800;
      const gx = Math.max(24, Math.round(Math.sqrt(n * aspect)));
      const gy = Math.max(16, Math.round(n / gx));
      const c = document.createElement("canvas");
      c.width = gx; c.height = gy;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, gx, gy);
      return { pixels: g.getImageData(0, 0, gx, gy).data, gx: gx, gy: gy, rect: rect };
    } catch (e) { return null; }
  }

  function brightenColor(r, g, b) {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum > 2 && lum < 72) {
      const f = Math.min(2.6, 72 / lum);
      r = Math.min(255, r * f);
      g = Math.min(255, g * f);
      b = Math.min(255, b * f);
    }
    return [r, g, b];
  }

  function sampledColor(sample, x, y) {
    if (!sample) return null;
    const r = sample.rect;
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    const gx = clamp(Math.floor((x - r.left) / r.width * sample.gx), 0, sample.gx - 1);
    const gy = clamp(Math.floor((y - r.top) / r.height * sample.gy), 0, sample.gy - 1);
    const i = (gy * sample.gx + gx) * 4;
    if (sample.pixels[i + 3] < 40) return null;
    return brightenColor(sample.pixels[i], sample.pixels[i + 1], sample.pixels[i + 2]);
  }

  function makeDepartParticle(px, py, cx, cy, maxDist, col0, index, state) {
    const visual = stableVisual(state.seed, index);
    const dx0 = px - cx, dy0 = py - cy;
    const radial = Math.hypot(dx0, dy0) / Math.max(1, maxDist);
    const delay = SHIMMER + Math.pow(radial, 0.9) * WAVE + unit(state.seed, index, 20) * 36;
    const target = index < TARGET_COUNT;
    let tx, ty, curve, dur;

    if (target) {
      const dest = targetPoint(state.targetRect, TARGET_COUNT, index, state.seed);
      tx = dest.x; ty = dest.y;
      const d = Math.hypot(tx - px, ty - py);
      curve = (unit(state.seed, index, 21) * 2 - 1) * Math.min(88, d * 0.16);
      dur = Math.max(260, FLIGHT_END - delay);
    } else {
      const baseAngle = Math.atan2(dy0, dx0);
      const angle = baseAngle + (unit(state.seed, index, 22) * 2 - 1) * 0.42;
      const distance = 90 + unit(state.seed, index, 23) * 250;
      tx = px + Math.cos(angle) * distance;
      ty = py + Math.sin(angle) * distance - 12 - unit(state.seed, index, 24) * 32;
      curve = (unit(state.seed, index, 25) * 2 - 1) * 42;
      dur = 700 + unit(state.seed, index, 26) * 420;
    }

    const dx = tx - px, dy = ty - py;
    const d = Math.hypot(dx, dy) || 1;
    return {
      index: index,
      ox: px, oy: py, tx: tx, ty: ty,
      nx: -dy / d, ny: dx / d,
      curve: curve,
      delay: delay, dur: dur, target: target,
      size: visual.size, hero: visual.hero,
      baseA: visual.baseA, twS: visual.twS, twP: visual.twP,
      c0: rgb(col0), c1: visual.colorCss,
      sprite: glowFor(visual.color),
      vib: unit(state.seed, index, 27) * Math.PI * 2,
      lx: px, ly: py, started: false,
    };
  }

  function buildDepartureParticles(card, state) {
    const cardRect = card.getBoundingClientRect();
    const coverEl = card.querySelector(".post-cover");
    const coverRect = (coverEl || card).getBoundingClientRect();
    const img = coverEl ? coverEl.querySelector("img") : card.querySelector("img");
    const sample = sampledImage(img, coverRect);
    const cx = cardRect.left + cardRect.width / 2;
    const cy = cardRect.top + cardRect.height / 2;
    const maxDist = Math.hypot(cardRect.width, cardRect.height) / 2;
    const parts = [];

    function add(x, y, color) {
      const i = parts.length;
      const fallback = stableVisual(state.seed ^ 0x51ed270b, i).color;
      parts.push(makeDepartParticle(x, y, cx, cy, maxDist, color || fallback, i, state));
    }

    // 55% 粒子精准采样封面；使用抖动网格保证高密度但不结块。
    const coverCount = Math.round(DEPART_COUNT * 0.55);
    const aspect = Math.max(0.2, coverRect.width / coverRect.height);
    const coverCols = Math.ceil(Math.sqrt(coverCount * aspect));
    const coverRows = Math.ceil(coverCount / coverCols);
    for (let i = 0; i < coverCount; i++) {
      const col = i % coverCols, row = Math.floor(i / coverCols);
      const x = coverRect.left + (col + 0.12 + Math.random() * 0.76) / coverCols * coverRect.width;
      const y = coverRect.top + (row + 0.12 + Math.random() * 0.76) / coverRows * coverRect.height;
      add(x, y, sampledColor(sample, x, y));
    }

    // 8% 粒子描摹文字区域，让标题与摘要也能清晰化作亮星。
    const textRects = [];
    ["h3", ".post-meta", ".post-excerpt", ".read-more", ".pnc-label", ".pnc-title"].forEach(function (sel) {
      const el = card.querySelector(sel);
      if (el) textRects.push(el.getBoundingClientRect());
    });
    const textCount = textRects.length ? Math.round(DEPART_COUNT * 0.08) : 0;
    for (let i = 0; i < textCount; i++) {
      const r = textRects[i % textRects.length];
      add(rand(r.left, r.right), rand(r.top, r.bottom), stableVisual(state.seed ^ 0x68bc21eb, i).color);
    }

    // 剩余粒子覆盖整张卡片，最终数量严格保持为 3000/10000。
    const left = DEPART_COUNT - parts.length;
    const cardAspect = Math.max(0.2, cardRect.width / cardRect.height);
    const cols = Math.ceil(Math.sqrt(left * cardAspect));
    const rows = Math.ceil(left / cols);
    for (let i = 0; parts.length < DEPART_COUNT; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const x = cardRect.left + (col + 0.1 + Math.random() * 0.8) / cols * cardRect.width;
      const y = cardRect.top + (row + 0.1 + Math.random() * 0.8) / rows * cardRect.height;
      add(x, y, null);
    }

    return { parts: parts, cx: cx, cy: cy, bloomR: Math.min(460, Math.max(240, cardRect.height)) };
  }

  function drawParticle(ctx, p, x, y, alpha, size, withDetail) {
    if (alpha < 0.02) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.paint;
    if (p.hero && withDetail) {
      const gr = size * 7.5;
      ctx.drawImage(p.sprite, x - gr / 2, y - gr / 2, gr, gr);
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = p.paint;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - size * 3.4, y); ctx.lineTo(x + size * 3.4, y);
      ctx.moveTo(x, y - size * 3.4); ctx.lineTo(x, y + size * 3.4);
      ctx.stroke();
      ctx.globalAlpha = alpha;
    }
    if (size < 1.7) ctx.fillRect(x - size / 2, y - size / 2, size, size);
    else { ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill(); }
  }

  function resetDeparture() {
    cancelAnimationFrame(departRaf);
    clearTimeout(navTimer);
    clearTimeout(safetyTimer);
    if (departCanvas) departCanvas.remove();
    if (departCard) departCard.classList.remove("dissolving");
    departCanvas = null; departCtx = null; departCard = null;
    departParts = []; departState = null; departRunning = false;
    resumeSky();
  }

  function startDeparture(card, url) {
    if (departRunning) return;
    departRunning = true;
    departCard = card;
    pauseSky();

    const targetRect = measureArticleRect();
    departState = {
      v: 2,
      seed: randomSeed(),
      target: articlePath(url),
      createdAt: Date.now(),
      targetRect: targetRect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      count: TARGET_COUNT,
    };
    writeWarpState(departState);
    const pageReady = warmPage(url);

    // 先读取布局与封面像素，再隐藏原卡片，避免 transform 改变采样坐标。
    const data = buildDepartureParticles(card, departState);
    departParts = data.parts;
    ensureDepartCanvas();
    resizeCanvas(departCanvas, departCtx);
    card.classList.add("dissolving");

    const t0 = performance.now();

    function frame(now) {
      const t = (now - t0) / SLOW;
      const wallNow = Date.now();

      departCtx.clearRect(0, 0, viewW, viewH);
      const veil = Math.min(0.5, Math.max(0, (t - SHIMMER) / 520) * 0.5);
      if (veil > 0.003) {
        departCtx.fillStyle = "rgba(5,7,22," + veil.toFixed(3) + ")";
        departCtx.fillRect(0, 0, viewW, viewH);
      }

      departCtx.globalCompositeOperation = "lighter";
      const bt = (t - SHIMMER * 0.35) / 500;
      if (bt > 0 && bt < 1) {
        const e = 1 - Math.pow(1 - bt, 2.4);
        const rr = data.bloomR * (0.35 + 2.2 * e);
        departCtx.globalAlpha = 0.3 * (1 - bt);
        departCtx.drawImage(GLOW.white, data.cx - rr, data.cy - rr, rr * 2, rr * 2);
      }

      for (let i = 0; i < departParts.length; i++) {
        const p = departParts[i];
        const lt = t - p.delay;
        const tw = twinkle(p, wallNow);
        let x, y, alpha, size;

        if (lt < 0) {
          x = p.ox + Math.sin(wallNow / 90 + p.vib) * 0.45;
          y = p.oy + Math.cos(wallNow / 82 + p.vib) * 0.45;
          alpha = p.baseA * tw;
          size = p.size;
          p.paint = p.c0;
        } else {
          const k = clamp(lt / p.dur, 0, 1);
          const e = 1 - Math.pow(1 - k, 3);
          const bend = Math.sin(Math.PI * k) * p.curve;
          x = p.ox + (p.tx - p.ox) * e + p.nx * bend;
          y = p.oy + (p.ty - p.oy) * e + p.ny * bend;
          p.paint = lt < COLOR_SHIFT ? p.c0 : p.c1;
          size = p.size * (1 + Math.sin(Math.PI * k) * 0.12);
          alpha = p.baseA * tw;
          if (!p.target) alpha *= Math.pow(1 - k, 0.68);

          if (p.hero && k < 1) {
            if (!p.started) { p.started = true; p.lx = x; p.ly = y; }
            else {
              const ddx = x - p.lx, ddy = y - p.ly;
              if (ddx * ddx + ddy * ddy > 7) {
                departCtx.globalAlpha = alpha * 0.34;
                departCtx.strokeStyle = p.c1;
                departCtx.lineWidth = Math.max(0.7, size * 0.52);
                departCtx.beginPath();
                departCtx.moveTo(p.lx, p.ly);
                departCtx.lineTo(x, y);
                departCtx.stroke();
              }
              p.lx = x; p.ly = y;
            }
          }
        }
        drawParticle(departCtx, p, x, y, alpha, size, true);
      }

      departCtx.globalAlpha = 1;
      departCtx.globalCompositeOperation = "source-over";
      if (DEBUG && t >= 1750) resetDeparture();
      else departRaf = requestAnimationFrame(frame);
    }
    departRaf = requestAnimationFrame(frame);

    if (!DEBUG) {
      let navigated = false;
      const go = function () {
        if (navigated) return;
        navigated = true;
        departState.handoffAt = Date.now();
        writeWarpState(departState);
        location.href = url;
      };
      navTimer = setTimeout(function () {
        Promise.race([pageReady, wait(MAX_NETWORK_HOLD)]).then(go, go);
      }, NAV_DELAY);
      safetyTimer = setTimeout(go, 4200);
    } else {
      console.log("[fx-debug] 离场粒子 " + departParts.length + " 颗，其中 " + TARGET_COUNT + " 颗铺向正文轮廓；慢放 ×" + SLOW);
    }
  }

  function updateDepartureTarget() {
    if (!departRunning || !departState) return;
    resizeCanvas(departCanvas, departCtx);
    departState.targetRect = measureArticleRect();
    departState.viewport = { width: window.innerWidth, height: window.innerHeight };
    for (let i = 0; i < TARGET_COUNT && i < departParts.length; i++) {
      const p = departParts[i];
      const dest = targetPoint(departState.targetRect, TARGET_COUNT, i, departState.seed);
      p.tx = dest.x; p.ty = dest.y;
      const dx = p.tx - p.ox, dy = p.ty - p.oy;
      const d = Math.hypot(dx, dy) || 1;
      p.nx = -dy / d; p.ny = dx / d;
    }
    writeWarpState(departState);
  }

  function setupDeparture() {
    const cards = document.querySelectorAll(".post-grid .post-card, .post-nav-cards .post-nav-card");
    if (!cards.length || REDUCE) return;

    cards.forEach(function (card) {
      const titleLink = card.matches(".post-nav-card") ? card : card.querySelector(".post-title-link");
      if (!titleLink) return;
      const url = titleLink.getAttribute("href");

      card.addEventListener("pointerenter", function (e) {
        if (e.pointerType !== "touch") warmPage(url);
      }, { passive: true });
      card.addEventListener("focusin", function () { warmPage(url); });
      card.addEventListener("touchstart", function () { warmPage(url); }, { passive: true, once: true });

      card.addEventListener("click", function (e) {
        if (departRunning || e.defaultPrevented || document.documentElement.classList.contains("light-motion")) return;
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest("a");
        const onPostLink = a && (a === titleLink || a.getAttribute("href") === url);
        if (!onPostLink && a) return;
        e.preventDefault();
        startDeparture(card, url);
      });
    });

    window.addEventListener("pageshow", function (e) {
      if (e.persisted && departRunning) resetDeparture();
    });
    window.addEventListener("resize", updateDepartureTarget, { passive: true });
  }

  /* ---------------- 落地：背景与封面就绪后直接揭开正文 ---------------- */
  function startArrival() {
    const state = readWarpState();
    if (!state || REDUCE) {
      ROOT.classList.remove("warp-in", "warp-reveal");
      return;
    }

    const card = document.querySelector(".prose-wrap .prose-card");
    if (!card) {
      ROOT.classList.remove("warp-in", "warp-reveal");
      return;
    }
    let cleaned = false;
    let cleanupTimer = 0;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      clearTimeout(cleanupTimer);
      // 先标记本页已经完成转场，再移除临时态，防止通用 page-in 被重新匹配。
      ROOT.classList.add("warp-complete");
      ROOT.classList.remove("warp-in", "warp-reveal");
    }

    const hero = card.querySelector(".post-hero img");
    let heroReady = Promise.resolve();
    if (hero && !(hero.complete && hero.naturalWidth > 0)) {
      heroReady = new Promise(function (resolve) {
        hero.addEventListener("load", resolve, { once: true });
        hero.addEventListener("error", resolve, { once: true });
      });
    } else if (hero && typeof hero.decode === "function") {
      heroReady = hero.decode().catch(function () {});
    }

    const skyReady = window.__starSky && window.__starSky.ready
      ? window.__starSky.ready : Promise.resolve();

    // 背景星空与封面共同准备好后再揭开；450ms 是异常资源的硬上限。
    Promise.race([
      Promise.all([skyReady, heroReady]),
      wait(450),
    ]).then(function () {
      requestAnimationFrame(function () {
        if (cleaned) return;
        ROOT.classList.add("warp-reveal");
        cleanupTimer = setTimeout(cleanup, 950);
      });
    });

    window.addEventListener("pageshow", function (e) {
      if (e.persisted) cleanup();
    }, { once: true });
  }

  startArrival();
  setupDeparture();
})();
