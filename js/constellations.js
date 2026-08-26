(function () {
  "use strict";

  const layer = document.getElementById("atlas-layer");
  const canvas = document.getElementById("atlas");
  if (!layer || !canvas) return;

  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(pointer: fine)").matches;

  const ENTRIES = [
    { title: "流星拾遗", kind: "游戏", href: "coming.html?id=meteor", x: 0.13, y: 0.41, color: [186, 214, 255], size: 1.28, skin: "spike", period: 3.4, phase: 0.4, rot: 0.18 },
    { title: "极光", kind: "映像", href: "coming.html?id=aurora", x: 0.84, y: 0.21, color: [255, 176, 214], size: 1.16, skin: "spike", period: 4.6, phase: 1.2, rot: 0.62 },
    { title: "星轨", kind: "游戏", href: "coming.html?id=orbit", x: 0.71, y: 0.66, color: [160, 236, 255], size: 1.08, skin: "twin", period: 3.8, phase: 2.1, rot: -0.31 },
    { title: "折光", kind: "游戏", href: "coming.html?id=prism", x: 0.46, y: 0.24, color: [255, 228, 186], size: 0.96, skin: "spike", period: 5.1, phase: 0.8, rot: 0.47 },
    { title: "夜航", kind: "映像", href: "coming.html?id=voyage", x: 0.58, y: 0.81, color: [198, 176, 255], size: 1.10, skin: "spike", period: 4.2, phase: 2.8, rot: -0.55 },
    { title: "星尘", kind: "映像", href: "coming.html?id=dust", x: 0.26, y: 0.73, color: [255, 206, 168], size: 0.88, skin: "spike", period: 3.6, phase: 1.7, rot: 0.91 }
  ];

  let W = 0, H = 0, dpr = 1, hover = -1;
  const motes = [];

  function rand(a, b) { return a + Math.random() * (b - a); }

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
    a.style.setProperty("--x", (s.x * 100).toFixed(2) + "%");
    a.style.setProperty("--y", (s.y * 100).toFixed(2) + "%");
    a.setAttribute("aria-label", s.title + " · " + s.kind);
    a.innerHTML = '<span class="atlas-name">' + s.title + '<i>' + s.kind + "</i></span>";
    a.addEventListener("mouseenter", function () { hover = i; });
    a.addEventListener("mouseleave", function () { if (hover === i) hover = -1; });
    a.addEventListener("focus", function () { hover = i; });
    a.addEventListener("blur", function () { if (hover === i) hover = -1; });
    layer.appendChild(a);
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

  function drawStar(s, t, on) {
    const x = s.x * W, y = s.y * H;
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
    spike(x, y, r * 10.5, 1.05, rot, 0.46 * a);
    spike(x, y, r * 6.8, 0.8, rot + Math.PI / 2, 0.34 * a);
    spike(x, y, r * 4.2, 0.5, rot + 0.7, 0.16 * a);
    spike(x, y, r * 3.6, 0.45, rot - 0.9, 0.12 * a);

    if (s.skin === "twin") {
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
      ctx.fillStyle = "rgba(255,255,255," + 0.95 * a + ")";
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function draw(now) {
    const t = now / 1000;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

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
      const on = hover === m.i;
      if (!reduce) m.ang += m.sp * 0.008;
      const x = s.x * W + Math.cos(m.ang) * m.dist * s.size * (on ? 1.12 : 1);
      const y = s.y * H + Math.sin(m.ang) * m.dist * s.size * (on ? 1.12 : 1);
      const tw = reduce ? 1 : 0.5 + 0.5 * Math.sin(t * m.tw + m.ph);
      const cr = s.color[0], cg = s.color[1], cb = s.color[2];
      ctx.fillStyle = "rgba(" + cr + "," + cg + "," + cb + "," + m.a * tw * (on ? 1.3 : 0.85) + ")";
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < ENTRIES.length; i++) drawStar(ENTRIES[i], t, hover === i);

    requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(draw);

  if (!fine) layer.classList.add("is-touch");
})();
