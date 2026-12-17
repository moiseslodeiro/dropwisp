/* Dropwisp landing — progressive enhancements. Content and CTAs work without JS. */
(function () {
  "use strict";

  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");

  function closeNav(restoreFocus) {
    if (!header || !toggle) return;
    header.classList.remove("nav-open");
    document.body.classList.remove("nav-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", toggle.getAttribute("data-label-open") || "Open menu");
    if (restoreFocus) toggle.focus();
  }

  function openNav() {
    if (!header || !toggle) return;
    header.classList.add("nav-open");
    document.body.classList.add("nav-open");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", toggle.getAttribute("data-label-close") || "Close menu");
  }

  if (toggle && header) {
    toggle.addEventListener("click", function () {
      if (header.classList.contains("nav-open")) {
        closeNav();
      } else {
        openNav();
      }
    });
  }

  if (nav) {
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeNav();
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeNav(true);
  });

  document.addEventListener("click", function (event) {
    if (!header || !header.classList.contains("nav-open")) return;
    if (!header.contains(event.target)) closeNav();
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth > 900) closeNav();
  });

  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  }

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* Footer year */
  document.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  /* Keep the current section when switching language */
  document.querySelectorAll("[data-lang-link]").forEach(function (link) {
    link.addEventListener("click", function () {
      var hash = window.location.hash;
      if (!hash) return;
      var targetId = hash.slice(1);
      var target = document.getElementById(targetId);
      if (!target) return;
      var base = link.getAttribute("href");
      link.setAttribute("href", base.split("#")[0] + "#" + targetId);
    });
  });
})();
