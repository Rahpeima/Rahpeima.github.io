// Mobile menu, publication filters, and the small animations (brain word cloud, appear-on-scroll, counting
// numbers). The site works without this file; animations are skipped when the system asks for reduced motion.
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
