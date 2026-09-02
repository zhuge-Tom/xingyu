(function () {
  "use strict";

  const cinema = document.getElementById("night-cinema");
  if (!cinema) return;

  const video = cinema.querySelector(".cinema-video");
  const stage = cinema.querySelector(".cinema-stage");
  const petalsBox = cinema.querySelector(".cinema-petals");
  const hint = cinema.querySelector(".cinema-hint");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "transform 0.55s cubic-bezier(.22,.82,.2,1)";
  const TOP = 8;

  let open = document.documentElement.classList.contains("cinema-on");
  let dragging = false;
  let mode = "";
  let startY = 0;
  let lastY = 0;
  let lastT = 0;
  let vel = 0;
  let activeId = 0;
  let hintTap = false;
  let hintStart = null;

  function vh() { return window.innerHeight || 800; }

  function hasVideo() {
    return !!(video && (video.getAttribute("src") || video.querySelector("source")));
  }

  function paint(y, animate) {
    cinema.style.transition = animate && !reduce ? EASE : "none";
    cinema.style.transform = "translate3d(0," + y + "px,0)";
  }

  function setOpen(next, instant) {
    paint(next ? 0 : -vh(), !instant);
    open = next;
    document.documentElement.classList.toggle("cinema-on", open);
    cinema.classList.toggle("is-open", open);
    cinema.setAttribute("aria-hidden", open ? "false" : "true");
    if (window.__starSky) {
      if (open) window.__starSky.pause();
      else window.__starSky.resume();
    }
    if (hasVideo()) {
      stage.hidden = true;
      video.classList.add("is-on");
      if (open) video.play().catch(function () {});
      else video.pause();
    }
  }

  function ignore(el) {
    return !!(el && el.closest && el.closest("a, input, textarea, .navbar, .star-music, .search-modal, .cinema-hint"));
  }

  function inHintRect(e) {
    if (!hint) return false;
    const r = hint.getBoundingClientRect();
    return e.clientX >= r.left - 8 && e.clientX <= r.right + 8 &&
      e.clientY >= r.top - 8 && e.clientY <= r.bottom + 8;
  }

  function onDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (inHintRect(e)) {
      hintTap = true;
      hintStart = { x: e.clientX, y: e.clientY };
      return;
    }
    hintTap = false;
    hintStart = null;
    if (ignore(e.target)) return;
    if (!open && window.scrollY > TOP) return;
    dragging = true;
    mode = open ? "close" : "open";
    startY = e.clientY;
    lastY = e.clientY;
    lastT = performance.now();
    vel = 0;
    activeId = e.pointerId || 0;
    cinema.style.transition = "none";
    if (e.target && e.target.setPointerCapture && e.pointerId != null) {
      try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    }
  }

  function onMove(e) {
    if (hintTap) {
      if (hintStart && Math.abs(e.clientX - hintStart.x) + Math.abs(e.clientY - hintStart.y) > 12) {
        hintTap = false;
        hintStart = null;
      }
      return;
    }
    if (!dragging) return;
    if (activeId && e.pointerId != null && e.pointerId !== activeId) return;
    const y = e.clientY;
    const now = performance.now();
    const dt = Math.max(8, now - lastT);
    vel = (y - lastY) / dt;
    lastY = y;
    lastT = now;
    const dy = y - startY;
    const h = vh();
    if (mode === "close") paint(-Math.max(0, Math.min(h, dy)), false);
    else paint(Math.max(-h, Math.min(0, -h - dy)), false);
    if (Math.abs(dy) > 6 && e.cancelable) e.preventDefault();
  }

  function onUp(e) {
    if (hintTap) {
      hintTap = false;
      hintStart = null;
      if (e.type === "pointerup") setOpen(false, false);
      return;
    }
    if (!dragging) return;
    if (activeId && e.pointerId != null && e.pointerId !== activeId) return;
    const dy = (e.clientY || lastY) - startY;
    const h = vh();
    const thresh = Math.min(64, h * 0.12);
    const flick = vel * 16;
    if (mode === "close") setOpen(!(dy > thresh || flick > 0.45), false);
    else setOpen(dy < -thresh || flick < -0.45, false);
    dragging = false;
    mode = "";
    activeId = 0;
  }

  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove, { passive: false });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  window.addEventListener("wheel", function (e) {
    if (dragging) return;
    if (open && e.deltaY > 8) {
      e.preventDefault();
      setOpen(false, false);
    } else if (!open && window.scrollY <= TOP && e.deltaY < -8) {
      e.preventDefault();
      setOpen(true, false);
    }
  }, { passive: false });

  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && open) setOpen(false, false);
  });

  document.querySelectorAll('a[href="#posts"], a[href="index.html#posts"]').forEach(function (a) {
    a.addEventListener("click", function () {
      if (open) setOpen(false, true);
    });
  });

  if (hint) hint.addEventListener("click", function () {
    setOpen(false, false);
  });

  window.addEventListener("resize", function () {
    if (!dragging) paint(open ? 0 : -vh(), false);
  });

  if (petalsBox && !reduce) {
    for (let i = 0; i < 16; i++) {
      const p = document.createElement("i");
      p.style.left = (Math.random() * 100).toFixed(1) + "%";
      p.style.animationDelay = (-Math.random() * 14).toFixed(2) + "s";
      p.style.animationDuration = (10 + Math.random() * 10).toFixed(1) + "s";
      p.style.setProperty("--s", (0.45 + Math.random() * 0.8).toFixed(2));
      p.style.setProperty("--r", (Math.random() * 360).toFixed(0) + "deg");
      petalsBox.appendChild(p);
    }
  }

  setOpen(open, true);
})();
