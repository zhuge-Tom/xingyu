(function () {
  "use strict";
  var config = window.STAR_MUSIC_CONFIG;
  if (!config || !config.enabled || !config.tracks || !config.tracks.length) return;
  var root = document.createElement("section");
  root.className = "star-music collapsed cover-preloading";
  root.setAttribute("aria-label", "音乐播放器");
  root.innerHTML = '<div class="music-particles" aria-hidden="true"></div><button class="music-star" type="button" aria-label="展开音乐播放器" aria-expanded="false"><span>✦</span></button><div class="music-panel" aria-hidden="true"><button class="music-collapse" type="button" aria-label="收拢为星星">×</button><div class="music-orbit" aria-hidden="true"><i></i><i></i><i></i></div><div class="music-copy"><strong class="music-title"></strong><span class="music-artist"></span><div class="music-title-tooltip" role="tooltip"></div></div><div class="music-controls"><button class="music-prev" type="button" aria-label="上一首">‹</button><button class="music-play" type="button" aria-label="播放">▶</button><button class="music-next" type="button" aria-label="下一首">›</button></div><div class="music-progress"><span></span></div></div>';
  document.body.appendChild(root);
  var audio = new Audio(), index = 0, star = root.querySelector(".music-star"), panel = root.querySelector(".music-panel"), title = root.querySelector(".music-title"), artist = root.querySelector(".music-artist"), titleTooltip = root.querySelector(".music-title-tooltip"), play = root.querySelector(".music-play"), progress = root.querySelector(".music-progress"), progressFill = progress.querySelector("span");
  var STATE_KEY = "starisle-music-state-v1", unloading = false, shouldPlay = false, unlockBound = false;
  var coverPromises = Object.create(null), coverSequence = 0;
  audio.preload = "metadata";
  function readState() { try { return JSON.parse(sessionStorage.getItem(STATE_KEY)) || null; } catch (e) { return null; } } function updateTitleTooltip() { var truncated = title.scrollWidth > title.clientWidth + 1; title.parentNode.setAttribute("data-title-truncated", String(truncated)); } window.addEventListener("resize", updateTitleTooltip);
  function saveState() { try { sessionStorage.setItem(STATE_KEY, JSON.stringify({ index: index, time: audio.currentTime || 0, playing: shouldPlay, expanded: root.classList.contains("expanded"), savedAt: Date.now() })); } catch (e) {} }
  function path(src) { return /^(https?:|data:|\/)/.test(src) || !/\/posts\//.test(location.pathname) ? src : "../" + src; }
  function coverUrl(src) { return new URL(path(src), location.href).href; }
  function preloadCover(src, priority) {
    if (!src) return Promise.resolve("");
    var url = coverUrl(src);
    if (!coverPromises[url]) {
      coverPromises[url] = new Promise(function (resolve) {
        var image = new Image(), done = false;
        function finish(value) { if (done) return; done = true; window.clearTimeout(timer); resolve(value); }
        var timer = window.setTimeout(function () { finish(""); }, 6000);
        image.decoding = "async";
        if (priority && "fetchPriority" in image) image.fetchPriority = priority;
        image.onload = function () {
          if (image.decode) image.decode().catch(function () {}).then(function () { finish(url); });
          else finish(url);
        };
        image.onerror = function () { finish(""); };
        image.src = url;
      });
    }
    return coverPromises[url];
  }
  function applyTrackTheme(theme) {
    ["air", "duvet", "night-dancer", "kotodama"].forEach(function (name) {
      panel.classList.remove("music-theme-" + name);
    });
    if (theme) panel.classList.add("music-theme-" + theme);
  }
  function preloadAllCovers(activeIndex) {
    var track = config.tracks[activeIndex];
    if (track && track.cover) preloadCover(track.cover, "low");
  }
  function loadTrack(next) {
    index = (next + config.tracks.length) % config.tracks.length;
    var track = config.tracks[index], request = ++coverSequence;
    var displayTitle = track.title || "未命名星轨";
    title.textContent = displayTitle; titleTooltip.textContent = displayTitle;
    window.requestAnimationFrame(updateTitleTooltip);
    artist.textContent = track.artist || "未知艺术家";
    applyTrackTheme(track.theme);
    if (track.cover) {
      preloadCover(track.cover, "high").then(function (url) {
        if (request !== coverSequence) return;
        if (url) {
          panel.style.setProperty("--music-track-background", 'url("' + url.replace(/"/g, "%22") + '")');
          panel.classList.add("has-track-background");
        } else {
          panel.style.removeProperty("--music-track-background");
          panel.classList.remove("has-track-background");
        }
        root.classList.remove("cover-preloading");
      });
    } else {
      panel.style.removeProperty("--music-track-background");
      panel.classList.remove("has-track-background");
      root.classList.remove("cover-preloading");
    }
    audio.src = path(track.src); audio.load(); progressFill.style.width = "0%";
  }
  function unlockPlayback() { unlockBound = false; if (shouldPlay && audio.paused) attemptPlayback(); }
  function attemptPlayback() { audio.play().catch(function () { setPlaying(false); if (!unlockBound) { unlockBound = true; document.addEventListener("pointerdown", unlockPlayback, { once: true, capture: true }); document.addEventListener("keydown", unlockPlayback, { once: true, capture: true }); } }); }
  function togglePlayback() { if (audio.paused) { if (audio.error) { audio.load(); artist.textContent = config.tracks[index].artist || ""; } shouldPlay = true; saveState(); attemptPlayback(); } else { shouldPlay = false; audio.pause(); saveState(); } }
  function setPlaying(playing) { root.classList.toggle("playing", playing); play.textContent = playing ? "Ⅱ" : "▶"; play.setAttribute("aria-label", playing ? "暂停" : "播放"); }
  function burst() { var box = root.querySelector(".music-particles"); box.innerHTML = ""; for (var i = 0; i < 24; i++) { var p = document.createElement("b"); p.style.setProperty("--x", (Math.random() * 240 - 120).toFixed(0) + "px"); p.style.setProperty("--y", (Math.random() * 160 - 80).toFixed(0) + "px"); p.style.setProperty("--delay", (Math.random() * .22).toFixed(2) + "s"); p.textContent = i % 3 === 0 ? "✦" : "·"; box.appendChild(p); } }
  function setExpanded(expanded, quiet) { root.classList.toggle("collapsed", !expanded); root.classList.toggle("expanded", expanded); star.setAttribute("aria-expanded", String(expanded)); star.setAttribute("aria-label", expanded ? "收起音乐播放器" : "展开音乐播放器"); panel.setAttribute("aria-hidden", String(!expanded)); if (expanded && !quiet) burst(); saveState(); }
  star.addEventListener("click", function () { setExpanded(!root.classList.contains("expanded")); }); root.querySelector(".music-collapse").addEventListener("click", function () { burst(); setExpanded(false); }); play.addEventListener("click", togglePlayback);
  root.querySelector(".music-prev").addEventListener("click", function () { loadTrack(index - 1); shouldPlay = true; attemptPlayback(); }); root.querySelector(".music-next").addEventListener("click", function () { loadTrack(index + 1); shouldPlay = true; attemptPlayback(); });
  progress.addEventListener("click", function (e) { if (audio.duration) audio.currentTime = (e.offsetX / progress.clientWidth) * audio.duration; });
  audio.addEventListener("play", function () { shouldPlay = true; setPlaying(true); saveState(); }); audio.addEventListener("pause", function () { setPlaying(false); if (!unloading) saveState(); }); audio.addEventListener("ended", function () { loadTrack(index + 1); shouldPlay = true; attemptPlayback(); }); audio.addEventListener("timeupdate", function () { if (audio.duration) progressFill.style.width = (audio.currentTime / audio.duration * 100) + "%"; saveState(); }); audio.addEventListener("seeked", saveState); audio.addEventListener("error", function () { artist.textContent = "暂时无法播放，请重试或切换下一首"; });
  window.addEventListener("pagehide", function () { saveState(); unloading = true; });

  var saved = readState();
  if (saved && Number.isFinite(saved.index) && config.tracks[saved.index]) {
    shouldPlay = !!saved.playing;
    var resumeAt = Math.max(0, Number(saved.time) || 0);
    if (saved.playing && saved.savedAt) resumeAt += Math.max(0, (Date.now() - saved.savedAt) / 1000);
    setExpanded(!!saved.expanded, true);
    preloadAllCovers(saved.index);
    audio.addEventListener("loadedmetadata", function () {
      if (audio.duration) audio.currentTime = Math.min(resumeAt, Math.max(0, audio.duration - 0.1));
      if (shouldPlay) attemptPlayback();
    }, { once: true });
    loadTrack(saved.index);
  } else {
    preloadAllCovers(0);
    loadTrack(0);
    if (config.autoplay) { shouldPlay = true; attemptPlayback(); }
  }
})();







