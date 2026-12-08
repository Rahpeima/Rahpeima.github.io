// Mobile menu, publication filters, and the small animations (3D wave surface in the page headers, brain word
// cloud, appear-on-scroll, counting numbers). The site works without this file; animations are skipped when the
// system asks for reduced motion.
document.addEventListener("DOMContentLoaded", function () {
  var toggle = document.querySelector(".menu-toggle");
  var menu = document.getElementById("menu");
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      var open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  var filters = document.querySelectorAll(".filter[data-filter]");
  filters.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-filter");
      filters.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      document.querySelectorAll("[data-kind]").forEach(function (el) {
        el.hidden = !(f === "all" || el.getAttribute("data-kind") === f);
      });
    });
  });

  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelectorAll(".page-hero[data-fx]").forEach(function (hero) { waveSurface(hero, still); });
  document.querySelectorAll(".portrait").forEach(function (box) { waterRipples(box, still); });
  if (still || !("IntersectionObserver" in window)) return;

  // Brain: the words light up one by one in the order of my career (document order; until then they are
  // faint), stay for a while, dim and start again. Runs only while the brain is on screen.
  var brain = document.querySelector(".brain");
  if (brain) {
    var words = Array.prototype.slice.call(brain.querySelectorAll(".w"));
    var i = 0, timer = null, visible = false;
    brain.classList.add("anim");
    var step = function () {
      timer = null;
      if (!visible) return;
      if (i < words.length) {
        words[i++].classList.add("on");
        timer = setTimeout(step, i === 1 ? 500 : 130);
      } else {
        timer = setTimeout(function () {
          words.forEach(function (w) { w.classList.remove("on"); });
          i = 0;
          timer = setTimeout(step, 1200);
        }, 7000);
      }
    };
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !timer) step();
    }, { threshold: 0.25 }).observe(brain);
  }

  // Appear on scroll: blocks fade and rise in as they come into view (siblings one after another).
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
    });
  }, { rootMargin: "0px 0px -40px 0px" });
  document.querySelectorAll(".stats li, .card, .project, .pub, .tl, .award, .skill, .panel, .brain-box")
    .forEach(function (el) {
      var k = Array.prototype.indexOf.call(el.parentNode.children, el);
      el.classList.add("reveal");
      el.style.transitionDelay = Math.min(k, 5) * 70 + "ms";
      seen.observe(el);
    });

  // Key figures count up from zero the first time they are seen.
  var count = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      count.unobserve(e.target);
      var el = e.target, end = parseInt(el.getAttribute("data-count"), 10), t0 = null;
      var tick = function (t) {
        if (t0 === null) t0 = t;
        var f = Math.min((t - t0) / 1200, 1);
        el.textContent = Math.round(end * (1 - Math.pow(1 - f, 3)));
        if (f < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
  document.querySelectorAll("[data-count]").forEach(function (el) { count.observe(el); });
});

// Theme colours from the stylesheet, as [r, g, b] (they change with the light/dark setting).
function themeColours() {
  var cs = getComputedStyle(document.documentElement);
  function rgb(name) {
    var v = (cs.getPropertyValue(name) || "").trim();
    if (v.length === 4) v = "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    return [parseInt(v.substr(1, 2), 16), parseInt(v.substr(3, 2), 16), parseInt(v.substr(5, 2), 16)];
  }
  var card = rgb("--card");
  return { dark: card[0] + card[1] + card[2] < 300, accent: rgb("--accent"), accent2: rgb("--accent-2"), ink: rgb("--accent-ink") };
}

// Calls tick(ms since last frame) on every animation frame while el is on screen and the tab is visible.
function whileVisible(el, tick) {
  var raf = 0, last = 0, onScreen = false;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    tick(last ? Math.min(t - last, 100) : 16.7);
    last = t;
  }
  function run() {
    var go = onScreen && !document.hidden;
    if (go && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; run(); }).observe(el);
  document.addEventListener("visibilitychange", run);
}

// Re-reads the colours when the computer switches between light and dark mode.
function onThemeChange(fn) {
  if (!window.matchMedia) return;
  var mq = window.matchMedia("(prefers-color-scheme: dark)");
  if (mq.addEventListener) mq.addEventListener("change", fn); else if (mq.addListener) mq.addListener(fn);
}

// Home portrait: the photo stands in water. Every few seconds a wave leaves its edge, drops fall around it and the
// mouse stirs the surface: the 2D wave equation on a grid, lit from the top left. Without JavaScript the rings stay.
function waterRipples(box, still) {
  var cv = document.createElement("canvas"), ctx = cv.getContext && cv.getContext("2d");
  if (!ctx) return;
  cv.className = "water";
  cv.setAttribute("aria-hidden", "true");
  box.insertBefore(cv, box.firstChild);
  box.classList.add("fx");

  var CELL = 2.5, N = 0, R = 0, a, b, damp, dry, img, col = themeColours(), acc = 0, nextPulse = 0, nextDrop = 0;
  function size() {
    N = Math.max(40, Math.round((cv.getBoundingClientRect().width || 400) / CELL));
    cv.width = cv.height = N;
    a = new Float32Array(N * N); b = new Float32Array(N * N); damp = new Float32Array(N * N); dry = new Uint8Array(N * N);
    var c = (N - 1) / 2;
    R = N / 2 / 1.9;                                   // the photo's radius in cells (the canvas is 1.9 photos wide)
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var i = y * N + x, r = Math.sqrt((x - c) * (x - c) + (y - c) * (y - c)), e = N / 2 - r;
      dry[i] = r < R ? 1 : 0;                          // not drawn: under the photo
      // waves fade out under the photo and at the outer edge, so nothing reflects back
      damp[i] = r < R + 2 ? 0.75 : e < 12 ? Math.max(0.85, 0.85 + 0.0118 * e) : 0.993;
    }
    img = ctx.createImageData(N, N);
  }
  function pulse() {                                   // a smooth ring wave leaving the edge of the photo
    var c = (N - 1) / 2;
    for (var y = 1; y < N - 1; y++) for (var x = 1; x < N - 1; x++) {
      var d = Math.sqrt((x - c) * (x - c) + (y - c) * (y - c)) - R - 6;
      if (d > -4 && d < 4) a[y * N + x] += 5 * 0.5 * (1 + Math.cos(Math.PI * d / 4));
    }
  }
  function drop(x, y, rad, amp) {
    x = Math.round(x); y = Math.round(y);
    for (var j = -rad; j <= rad; j++) for (var i = -rad; i <= rad; i++) {
      var X = x + i, Y = y + j, k = Y * N + X, d = Math.sqrt(i * i + j * j) / rad;
      if (d >= 1 || X < 1 || Y < 1 || X > N - 2 || Y > N - 2) continue;
      a[k] += amp * 0.5 * (1 + Math.cos(Math.PI * d));
    }
  }
  function rain() {
    var t = Math.random() * 2 * Math.PI, r = R + 10 + Math.random() * (N * 0.36 - R);
    drop(N / 2 + r * Math.cos(t), N / 2 + r * Math.sin(t), 4 + (Math.random() * 2 | 0), 6 + 6 * Math.random());
  }
  function step() {
    for (var y = 1; y < N - 1; y++) for (var x = 1, i = y * N + 1; x < N - 1; x++, i++)
      b[i] = ((a[i - 1] + a[i + 1] + a[i - N] + a[i + N]) * 0.5 - b[i]) * damp[i];
    var t = a; a = b; b = t;
  }
  function render() {
    var d = img.data, hi = col.dark ? col.accent2 : [255, 255, 255], hiA = col.dark ? 120 : 255,
        lo = col.dark ? [0, 0, 0] : col.accent, loA = col.dark ? 130 : 110;
    for (var y = 1; y < N - 1; y++) for (var x = 1, i = y * N + 1; x < N - 1; x++, i++) {
      var p = i * 4, s = -(a[i + 1] - a[i - 1] + a[i + N] - a[i - N]) * 0.3;
      if (dry[i]) { d[p + 3] = 0; continue; }
      if (s > 0) { if (s > 1) s = 1; d[p] = hi[0]; d[p + 1] = hi[1]; d[p + 2] = hi[2]; d[p + 3] = hiA * Math.sqrt(s); }
      else { s = -s; if (s > 1) s = 1; d[p] = lo[0]; d[p + 1] = lo[1]; d[p + 2] = lo[2]; d[p + 3] = loA * s; }
    }
    ctx.putImageData(img, 0, 0);
  }
  function warm() {                                    // start with waves already on the water
    for (var k = 0; k < 170; k++) { if (k === 0 || k === 100) pulse(); if (k === 30 || k === 70) rain(); step(); }
    render();
  }

  size(); warm();
  onThemeChange(function () { col = themeColours(); render(); });
  if (still || !("IntersectionObserver" in window)) return;
  if ("ResizeObserver" in window) new ResizeObserver(function () {
    if (Math.round((cv.getBoundingClientRect().width || 400) / CELL) !== N) { size(); warm(); }
  }).observe(cv);

  var area = box.closest ? box.closest(".hero") || box : box, px = -99, py = -99;
  function at(e) {
    var r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N];
  }
  area.addEventListener("pointermove", function (e) {   // the mouse stirs the water
    var p = at(e);
    if (p[0] < 2 || p[1] < 2 || p[0] > N - 3 || p[1] > N - 3 || Math.abs(p[0] - px) + Math.abs(p[1] - py) < 3) return;
    px = p[0]; py = p[1];
    drop(px, py, 2, 2.2);
  });
  area.addEventListener("pointerdown", function (e) { var p = at(e); drop(p[0], p[1], 4, 14); });
  whileVisible(box, function (dt) {
    acc += dt; nextPulse -= dt; nextDrop -= dt;
    while (acc >= 16.7) { step(); acc -= 16.7; }
    if (nextPulse <= 0) { pulse(); nextPulse = 2600; }
    if (nextDrop <= 0) { rain(); nextDrop = 1400 + Math.random() * 1600; }
    render();
  });
}

// Page headers: a tilted 3D wave surface, drawn like a simulation plot. Wave packets start at random points (or
// where the visitor clicks), spread out and fade. It runs only while the header is on screen; with reduced motion
// it is drawn once and stays still.
function waveSurface(hero, still) {
  var cv = document.createElement("canvas"), ctx = cv.getContext && cv.getContext("2d");
  if (!ctx) return;
  cv.className = "fx-canvas";
  cv.setAttribute("aria-hidden", "true");
  hero.insertBefore(cv, hero.firstChild);

  var NX = 70, NZ = 30, X0 = -1.7, X1 = 1.7, Z0 = 0, Z1 = 2.6;            // the surface, in model units
  var PHI = 0.62, SIN = Math.sin(PHI), COS = Math.cos(PHI), CAMY = 1.35, CAMZ = -1.25;   // camera looking down
  var cw = 0, ch = 0, proj = null, col = null, waves = [], clock = 0, nextWave = 0, pts = [];

  function colours() {
    var t = themeColours();
    col = { lo: t.accent2, hi: t.dark ? t.ink : t.accent };
  }
  function view(x, y, z) {                       // perspective projection, before scaling to the header
    var vy = y - CAMY, vz = z - CAMZ, depth = vz * COS - vy * SIN;
    return [x / depth, -(vy * COS + vz * SIN) / depth];
  }
  function size() {
    var r = hero.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var narrow = cw < 700, a = view(X0, 0, Z0), b = view(X1, 0, Z0), far = view(0, 0, Z1), near = view(0, 0, Z0);
    var s = cw * (narrow ? 0.8 : 0.54) / (b[0] - a[0]);
    proj = { s: s, cx: cw * (narrow ? 0.72 : 0.79), cy: ch * (narrow ? 0.7 : 0.5) - s * (far[1] + near[1]) / 2 };
  }
  function height(x, z) {
    var h = 0.03 * Math.sin(2.6 * x + 0.7 * clock) * Math.cos(2.1 * z - 0.5 * clock);   // gentle swell
    for (var n = 0; n < waves.length; n++) {                                         // outgoing wave packets
      var w = waves[n], age = clock - w.t, dx = x - w.x, dz = z - w.z, r = Math.sqrt(dx * dx + dz * dz);
      var front = r - 0.55 * age;
      h += w.a * Math.cos(12 * front) * Math.exp(-front * front / 0.09) * Math.exp(-age / 3.2) / Math.sqrt(0.3 + r);
    }
    return h;
  }
  function addWave(x, z) {
    waves.push({ x: x, z: z, t: clock, a: 0.13 + 0.07 * Math.random() });
    if (waves.length > 6) waves.shift();
  }
  function render() {
    ctx.clearRect(0, 0, cw, ch);
    var lo = col.lo, hi = col.hi;
    for (var j = 0; j < NZ; j++) {                 // back to front
      var z = Z1 - (Z1 - Z0) * j / (NZ - 1), fog = 0.25 + 0.75 * j / (NZ - 1), row = [], i, q;
      for (i = 0; i < NX; i++) {
        var x = X0 + (X1 - X0) * i / (NX - 1), h = height(x, z), v = view(x, h, z);
        row.push([proj.cx + proj.s * v[0], proj.cy + proj.s * v[1], h]);
      }
      pts[j] = row;
      ctx.beginPath();
      for (i = 0; i < NX; i++) ctx[i ? "lineTo" : "moveTo"](row[i][0], row[i][1]);
      ctx.strokeStyle = "rgba(" + lo + "," + (0.10 + 0.22 * fog) + ")";
      ctx.lineWidth = 0.6 + 0.6 * fog;
      ctx.stroke();
      for (i = 0; i < NX; i++) {                   // dots: higher points are bigger and darker (lighter in dark mode)
        q = row[i];
        var k = Math.max(0, Math.min(1, 0.5 + q[2] * 3.2)), rad = (0.7 + 1.5 * k) * (0.55 + 0.6 * fog);
        ctx.fillStyle = "rgba(" + Math.round(lo[0] + (hi[0] - lo[0]) * k) + "," + Math.round(lo[1] + (hi[1] - lo[1]) * k) +
                        "," + Math.round(lo[2] + (hi[2] - lo[2]) * k) + "," + (0.25 + 0.6 * fog * (0.4 + 0.6 * k)) + ")";
        ctx.fillRect(q[0] - rad, q[1] - rad, 2 * rad, 2 * rad);
      }
    }
  }

  colours(); size();
  clock = 1.2; addWave(0.4, 1.0); clock = 2.2; addWave(1.1, 1.7); clock = 3.0; nextWave = 3.8;
  render();
  onThemeChange(function () { colours(); render(); });
  if ("ResizeObserver" in window) new ResizeObserver(function () {
    var r = hero.getBoundingClientRect();
    if (Math.abs(r.width - cw) > 1 || Math.abs(r.height - ch) > 1) { size(); render(); }
  }).observe(hero);
  if (still || !("IntersectionObserver" in window)) return;

  hero.addEventListener("pointerdown", function (e) {      // a click starts a wave at the nearest point of the surface
    var r = hero.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, best = 1e9, bi = 0, bj = 0;
    for (var j = 0; j < NZ; j++) for (var i = 0; i < NX; i++) {
      var q = pts[j][i], d = (q[0] - mx) * (q[0] - mx) + (q[1] - my) * (q[1] - my);
      if (d < best) { best = d; bi = i; bj = j; }
    }
    addWave(X0 + (X1 - X0) * bi / (NX - 1), Z1 - (Z1 - Z0) * bj / (NZ - 1));
  });
  whileVisible(hero, function (dt) {
    clock += dt / 1000;
    if (clock > nextWave) { addWave(-0.6 + 2.2 * Math.random(), 0.4 + 1.8 * Math.random()); nextWave = clock + 1.6 + 1.6 * Math.random(); }
    render();
  });
}
