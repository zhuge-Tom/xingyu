(function () {
  "use strict";

  const layer = document.getElementById("atlas-layer");
  const canvas = document.getElementById("atlas");
  if (!layer || !canvas) return;

  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(pointer: fine)").matches;
  const MOTION_KEY = "starisle-atlas-motion-time";

  const ENTRIES = [
    { title: "流星拾遗", kind: "游戏", href: "coming.html?id=meteor", x: 0.13, y: 0.41, color: [186, 214, 255], size: 1.28, skin: "comet", period: 3.4, phase: 0.4, rot: 0.18 },
    { title: "极光", kind: "映像", href: "coming.html?id=aurora", x: 0.84, y: 0.21, color: [255, 176, 214], size: 1.16, skin: "halo", period: 4.6, phase: 1.2, rot: 0.62 },
    { title: "星轨", kind: "游戏", href: "coming.html?id=orbit", x: 0.71, y: 0.66, color: [160, 236, 255], size: 1.08, skin: "nova", period: 3.8, phase: 2.1, rot: -0.31 },
    { title: "折光", kind: "游戏", href: "coming.html?id=prism", x: 0.46, y: 0.24, color: [255, 228, 186], size: 0.96, skin: "diamond", period: 5.1, phase: 0.8, rot: 0.47 },
    { title: "夜航", kind: "映像", href: "coming.html?id=voyage", x: 0.58, y: 0.81, color: [198, 176, 255], size: 1.10, skin: "cross", period: 4.2, phase: 2.8, rot: -0.55 },
    { title: "星尘", kind: "映像", href: "coming.html?id=dust", x: 0.26, y: 0.73, color: [255, 206, 168], size: 0.88, skin: "cluster", period: 3.6, phase: 1.7, rot: 0.91 },
    { title: "伴星", kind: "AI桌宠", href: "https://github.com/zhuge-Tom/moepet", x: 0.87, y: 0.74, color: [207, 183, 255], size: 1.18, skin: "twin", period: 4.4, phase: 0.9, rot: 0.36 },
    { title: "隐锋", kind: "AI渗透", href: "https://github.com/zhuge-Tom/Hackermes", x: 0.38, y: 0.52, color: [135, 239, 220], size: 1.12, skin: "eclipse", period: 3.9, phase: 2.3, rot: -0.42 },
    { title: "寻界", kind: "AI探索", href: "https://github.com/zhuge-Tom/explore", x: 0.64, y: 0.43, color: [155, 202, 255], size: 1.14, skin: "orbit", period: 4.7, phase: 1.5, rot: 0.58 },
    { title: "归屿", kind: "个人博客", href: "https://github.com/zhuge-Tom/xingyu", x: 0.17, y: 0.19, color: [255, 220, 146], size: 1.08, skin: "beacon", period: 5.0, phase: 0.2, rot: 0.12 },
    { title: "星弦", kind: "星海列车", href: "https://github.com/zhuge-Tom/noir-starline", x: 0.43, y: 0.36, color: [181, 192, 255], size: 1.16, skin: "comet", period: 4.8, phase: 1.9, rot: -0.24 }
  ];

  let W = 0, H = 0, dpr = 1, hover = -1;
  const motes = [];
  let motionTime = 0;
  let motionStamp = performance.now();
  let savedStamp = motionStamp;
  let pagePaused = false;

  try {
    motionTime = Math.max(0, parseFloat(sessionStorage.getItem(MOTION_KEY)) || 0);
  } catch (_) {}

  function rand(a, b) { return a + Math.random() * (b - a); }
  function seeded(i, salt) {
    const n = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
  function seededRange(i, salt, a, b) { return a + seeded(i, salt) * (b - a); }

  function advanceMotionTime(now) {
    if (!reduce && !pagePaused) motionTime += Math.max(0, now - motionStamp) / 1000;
    motionStamp = now;
  }

  function saveMotionTime() {
    advanceMotionTime(performance.now());
    try { sessionStorage.setItem(MOTION_KEY, motionTime.toFixed(4)); } catch (_) {}
  }

  function readMotionTime(now) {
    advanceMotionTime(now);
    if (now - savedStamp > 1200) {
      saveMotionTime();
      savedStamp = now;
    }
    return motionTime;
  }

  document.addEventListener("visibilitychange", function () {
    // 标签页在后台时仍按真实经过时间推进；恢复显示后自然出现在新位置。
    saveMotionTime();
  });
  window.addEventListener("pagehide", function () {
    saveMotionTime();
    pagePaused = true;
  });
  window.addEventListener("pageshow", function () {
    // 从浏览器前进/后退缓存返回时，从离开位置继续，不计算离页时间。
    motionStamp = performance.now();
    pagePaused = false;
  });
  window.addEventListener("beforeunload", saveMotionTime);

  // 每颗主星拥有两组不同周期的缓慢漂移，轨迹彼此错开，避免机械式往返。
  ENTRIES.forEach(function (s, i) {
    s.motion = {
      ax: seededRange(i, 1, 11, 23),
      ay: seededRange(i, 2, 8, 18),
      sx: seededRange(i, 3, 0.026, 0.047),
      sy: seededRange(i, 4, 0.022, 0.041),
      px: seededRange(i, 5, 0, Math.PI * 2) + i * 0.71,
      py: seededRange(i, 6, 0, Math.PI * 2) + i * 1.13
    };
  });

  ENTRIES.forEach(function (s, i) {
    const n = 22;
    for (let k = 0; k < n; k++) {
      motes.push({
        i: i,
        ang: rand(0, Math.PI * 2),
        dist: rand(18, 78),
        sp: rand(0.08, 0.22) * (Math.random() < 0.5 ? 1 : -1),
        r: rand(0.4, 1.3),
        a: rand(0.15, 0.55),
        tw: rand(0.6, 1.8),
        ph: rand(0, Math.PI * 2)
      });
    }
  });

  const field = [];
  for (let k = 0; k < 48; k++) {
    field.push({
      x: Math.random(),
      y: Math.random(),
      r: rand(0.3, 0.9),
      a: rand(0.08, 0.28),
      tw: rand(0.4, 1.4),
      ph: rand(0, Math.PI * 2)
    });
  }

  ENTRIES.forEach(function (s, i) {
    const a = document.createElement("a");
    a.className = "atlas-hit" + (s.x > 0.55 ? " is-left" : "");
    a.href = s.href;
    if (/^https?:\/\//i.test(s.href)) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    a.style.setProperty("--x", (s.x * 100).toFixed(2) + "%");
    a.style.setProperty("--y", (s.y * 100).toFixed(2) + "%");
    a.setAttribute("aria-label", s.title + " · " + s.kind);
    a.innerHTML = '<span class="atlas-name">' + s.title + '<i>' + s.kind + "</i></span>";
    a.addEventListener("mouseenter", function () { hover = i; });
    a.addEventListener("mouseleave", function () { if (hover === i) hover = -1; });
    a.addEventListener("focus", function () { hover = i; });
    a.addEventListener("blur", function () { if (hover === i) hover = -1; });
    layer.appendChild(a);
    s.hit = a;
  });

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spike(x, y, len, w, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const g = ctx.createLinearGradient(-len, 0, len, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255," + alpha + ")");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.restore();
  }

  function glow(x, y, r, cr, cg, cb, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(" + cr + "," + cg + "," + cb + "," + a + ")");
    g.addColorStop(0.4, "rgba(" + cr + "," + cg + "," + cb + "," + a * 0.28 + ")");
    g.addColorStop(1, "rgba(" + cr + "," + cg + "," + cb + ",0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function starPosition(s, t) {
    if (reduce) return { x: s.x * W, y: s.y * H };
    const m = s.motion;
    return {
      x: s.x * W + Math.sin(t * m.sx + m.px) * m.ax + Math.sin(t * m.sx * 0.43 + m.py) * m.ax * 0.38,
      y: s.y * H + Math.cos(t * m.sy + m.py) * m.ay + Math.sin(t * m.sy * 0.57 + m.px) * m.ay * 0.42
    };
  }

  function drawStar(s, t, on, pos) {
    const x = pos.x, y = pos.y;
    const tw = reduce ? 1 : 0.78 + 0.22 * Math.sin(t * (Math.PI * 2 / s.period) + s.phase);
    const boost = on ? 1.38 : 1;
    const r = 5.2 * s.size * boost;
    const cr = s.color[0], cg = s.color[1], cb = s.color[2];
    const a = tw * (on ? 1 : 0.88);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    glow(x, y, r * 4.8, cr, cg, cb, 0.22 * a);
    glow(x, y, r * 2.1, 255, 255, 255, 0.40 * a);

    const rot = s.rot || 0;

    if (s.skin === "comet") {
      spike(x, y, r * 14, 1.15, rot, 0.54 * a);
      spike(x, y, r * 5.5, 0.7, rot + Math.PI / 2, 0.28 * a);
      const tx = Math.cos(rot) * r * 15, ty = Math.sin(rot) * r * 15;
      const tail = ctx.createLinearGradient(x - tx, y - ty, x, y);
      tail.addColorStop(0, "rgba(" + cr + "," + cg + "," + cb + ",0)");
      tail.addColorStop(1, "rgba(" + cr + "," + cg + "," + cb + "," + 0.48 * a + ")");
      ctx.strokeStyle = tail;
      ctx.lineWidth = r * 0.8;
      ctx.beginPath();
      ctx.moveTo(x - tx, y - ty);
      ctx.quadraticCurveTo(x - tx * 0.42, y - ty * 0.25, x, y);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255," + 0.96 * a + ")";
      ctx.beginPath(); ctx.arc(x, y, r * 0.46, 0, Math.PI * 2); ctx.fill();
    } else if (s.skin === "halo") {
      spike(x, y, r * 6.5, 0.72, rot, 0.28 * a);
      spike(x, y, r * 4.8, 0.55, rot + Math.PI / 2, 0.2 * a);
      ctx.strokeStyle = "rgba(" + cr + "," + cg + "," + cb + "," + 0.62 * a + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 2.1, r * 0.78, rot, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,248,252," + 0.94 * a + ")";
      ctx.beginPath(); ctx.arc(x, y, r * 0.48, 0, Math.PI * 2); ctx.fill();
    } else if (s.skin === "eclipse") {
      spike(x, y, r * 8.8, .72, rot, .34 * a);
      spike(x, y, r * 5.4, .52, rot + Math.PI / 2, .22 * a);
      ctx.strokeStyle = "rgba(" + cr + "," + cg + "," + cb + "," + .76 * a + ")";
      ctx.lineWidth = 1.15;
      ctx.beginPath(); ctx.arc(x, y, r * 1.08, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(8,18,32," + .9 * a + ")";
      ctx.beginPath(); ctx.arc(x, y, r * .67, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(232,255,250," + .92 * a + ")";
      ctx.beginPath(); ctx.arc(x - r * .16, y - r * .18, r * .18, 0, Math.PI * 2); ctx.fill();
    } else if (s.skin === "orbit") {
      spike(x, y, r * 6.4, .58, rot, .24 * a);
      spike(x, y, r * 4.2, .42, rot + Math.PI / 2, .16 * a);
      ctx.strokeStyle = "rgba(" + cr + "," + cg + "," + cb + "," + .58 * a + ")";
      ctx.lineWidth = .9;
      ctx.beginPath(); ctx.ellipse(x, y, r * 2.25, r * .82, rot, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * .58, rot + Math.PI / 2, 0, Math.PI * 2); ctx.stroke();
      const satelliteAngle = reduce ? .8 : t * .55 + s.phase;
      const satelliteX = x + Math.cos(satelliteAngle) * r * 2.05;
      const satelliteY = y + Math.sin(satelliteAngle) * r * .75;
      glow(satelliteX, satelliteY, r * 1.15, cr, cg, cb, .2 * a);
      ctx.fillStyle = "rgba(255,242,190," + .92 * a + ")";
      ctx.beginPath(); ctx.arc(satelliteX, satelliteY, r * .2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(245,250,255," + .96 * a + ")";
      ctx.beginPath(); ctx.arc(x, y, r * .42, 0, Math.PI * 2); ctx.fill();
    } else if (s.skin === "beacon") {
      spike(x, y, r * 10.8, .88, rot, .44 * a);
      spike(x, y, r * 10.8, .88, rot + Math.PI / 2, .44 * a);
      ctx.strokeStyle = "rgba(" + cr + "," + cg + "," + cb + "," + .36 * a + ")";
      ctx.lineWidth = .75;
      ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, Math.PI * 2); ctx.stroke();
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rot + Math.PI / 4);
      ctx.fillStyle = "rgba(255,250,228," + .96 * a + ")";
      ctx.beginPath();
      ctx.moveTo(0, -r * .82); ctx.lineTo(r * .34, 0); ctx.lineTo(0, r * .82); ctx.lineTo(-r * .34, 0); ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (s.skin === "diamond") {
      spike(x, y, r * 8.2, 0.8, rot, 0.38 * a);
      spike(x, y, r * 8.2, 0.8, rot + Math.PI / 2, 0.38 * a);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = "rgba(255,252,238," + 0.94 * a + ")";
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15); ctx.lineTo(r * 0.58, 0); ctx.lineTo(0, r * 1.15); ctx.lineTo(-r * 0.58, 0); ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (s.skin === "cross") {
      spike(x, y, r * 11.5, 1.0, rot, 0.5 * a);
      spike(x, y, r * 7.5, 0.9, rot + Math.PI / 2, 0.4 * a);
      ctx.fillStyle = "rgba(255,255,255," + 0.96 * a + ")";
      ctx.fillRect(x - r * 0.38, y - r * 0.38, r * 0.76, r * 0.76);
    } else if (s.skin === "cluster") {
      const dots = [[0, 0, .48], [-1.15, .25, .27], [.9, -.62, .23], [.72, .88, .18], [-.5, -1.05, .16]];
      spike(x, y, r * 5.2, .55, rot, .22 * a);
      dots.forEach(function (d, i) {
        const px = x + d[0] * r, py = y + d[1] * r;
        if (i) glow(px, py, r * 1.4, cr, cg, cb, .15 * a);
        ctx.fillStyle = i ? "rgba(" + cr + "," + cg + "," + cb + "," + .9 * a + ")" : "rgba(255,255,255," + .96 * a + ")";
        ctx.beginPath(); ctx.arc(px, py, r * d[2], 0, Math.PI * 2); ctx.fill();
      });
    } else if (s.skin === "nova") {
      for (let q = 0; q < 6; q++) {
        spike(x, y, r * (q % 2 ? 5.2 : 8.4), q % 2 ? .45 : .72, rot + q * Math.PI / 6, (q % 2 ? .16 : .3) * a);
      }
      ctx.strokeStyle = "rgba(" + cr + "," + cg + "," + cb + "," + .52 * a + ")";
      ctx.lineWidth = .85;
      ctx.beginPath(); ctx.arc(x, y, r * 1.05, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255," + 0.97 * a + ")";
      ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, Math.PI * 2); ctx.fill();
    } else if (s.skin === "twin") {
      spike(x, y, r * 8.5, .85, rot, .36 * a);
      spike(x, y, r * 5.4, .6, rot + Math.PI / 2, .22 * a);
      const ox = r * 0.85;
      glow(x - ox, y, r * 3.2, cr, cg, cb, 0.35 * a);
      glow(x + ox, y, r * 2.6, 255, 240, 220, 0.28 * a);
      ctx.fillStyle = "rgba(255,255,255," + 0.92 * a + ")";
      ctx.beginPath();
      ctx.arc(x - ox, y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,248,236," + 0.88 * a + ")";
      ctx.beginPath();
      ctx.arc(x + ox, y, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    } else {
      spike(x, y, r * 10.5, 1.05, rot, 0.46 * a);
      spike(x, y, r * 6.8, 0.8, rot + Math.PI / 2, 0.34 * a);
      spike(x, y, r * 4.2, 0.5, rot + 0.7, 0.16 * a);
      spike(x, y, r * 3.6, 0.45, rot - 0.9, 0.12 * a);
      ctx.fillStyle = "rgba(255,255,255," + 0.95 * a + ")";
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function draw(now) {
    const t = readMotionTime(now);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    const positions = ENTRIES.map(function (s) { return starPosition(s, t); });
    ENTRIES.forEach(function (s, i) {
      if (!s.hit) return;
      s.hit.style.left = positions[i].x.toFixed(2) + "px";
      s.hit.style.top = positions[i].y.toFixed(2) + "px";
    });

    for (let k = 0; k < field.length; k++) {
      const p = field[k];
      const tw = reduce ? 1 : 0.55 + 0.45 * Math.sin(t * p.tw + p.ph);
      ctx.fillStyle = "rgba(210,222,255," + p.a * tw + ")";
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * H, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let k = 0; k < motes.length; k++) {
      const m = motes[k];
      const s = ENTRIES[m.i];
      const center = positions[m.i];
      const on = hover === m.i;
      if (!reduce) m.ang += m.sp * 0.008;
      const x = center.x + Math.cos(m.ang) * m.dist * s.size * (on ? 1.12 : 1);
      const y = center.y + Math.sin(m.ang) * m.dist * s.size * (on ? 1.12 : 1);
      const tw = reduce ? 1 : 0.5 + 0.5 * Math.sin(t * m.tw + m.ph);
      const cr = s.color[0], cg = s.color[1], cb = s.color[2];
      ctx.fillStyle = "rgba(" + cr + "," + cg + "," + cb + "," + m.a * tw * (on ? 1.3 : 0.85) + ")";
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < ENTRIES.length; i++) drawStar(ENTRIES[i], t, hover === i, positions[i]);

    requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(draw);

  if (!fine) layer.classList.add("is-touch");
})();
