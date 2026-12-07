(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 1. shared header / footer ---------- */
  function includeHTML(id, url) {
    var el = document.getElementById(id);
    if (!el) return Promise.resolve();
    return fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error(res.status + " " + res.statusText);
        return res.text();
      })
      .then(function (html) {
        el.outerHTML = html;
      })
      .catch(function (err) {
        console.error("[DDS] Could not load " + url + ". Open the site through a web server " +
          "(e.g. VS Code Live Server) — browsers block fetch() on file:// pages.", err);
      });
  }

  /* ---------- 2. active nav link ---------- */
  
  function slug(value) {
    var s = String(value || "");
    try { s = decodeURIComponent(s); } catch (e) { /* keep raw */ }
    return s.split("#")[0].split("?")[0].toLowerCase()
      .replace(/\.html?$/, "")
      .replace(/[\s_\-]+/g, "");
  }

  function setActiveNavLink() {
    var current = slug(location.pathname.split("/").pop()) || "index";
    document.querySelectorAll(".main-nav a").forEach(function (a) {
      var href = a.getAttribute("href") || "";
      if (href.charAt(0) === "#" || /^(https?:|mailto:|tel:)/i.test(href)) return;  // anchors, external sites (GeM) never become "active"
      var isCurrent = slug(href) === current;
      a.classList.toggle("active", isCurrent);
      if (isCurrent) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  /* ---------- 2b. deep links (About.html#our-journey, index.html#platforms …) ----------
     The browser jumps to the #anchor before header.html has been injected and before images
     have loaded, so the section ends up in the wrong place. Re-aim after each of those steps. */
  function scrollToHash() {
    var id = location.hash ? location.hash.slice(1) : "";
    if (!id) return;
    try { id = decodeURIComponent(id); } catch (e) { /* keep raw */ }
    var target = document.getElementById(id);
    if (!target) return;
    // scroll-padding-top in styles.css keeps the heading clear of the sticky header
    target.scrollIntoView({ behavior: "auto", block: "start" });
  }

  /* ---------- 3. mobile navigation drawer ---------- */
  var DESKTOP_NAV = "(min-width: 1161px)"; // keep in sync with the 1160px breakpoint in styles.css

  function setNavOpen(open) {
    var toggle = document.querySelector(".nav-toggle");
    var nav = document.querySelector(".main-nav");
    var header = document.querySelector(".site-header");
    if (!toggle || !nav) return;
    nav.classList.toggle("is-open", open);
    toggle.classList.toggle("is-open", open);
    // Products pages (styleP.css) show/hide the drawer off ".site-header.nav-open"
    // rather than ".main-nav.is-open" — toggle both so either stylesheet works.
    if (header) header.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    document.body.classList.toggle("nav-open", open);
    if (typeof updateHeaderState === "function") updateHeaderState();
  }

  function navIsOpen() {
    return document.body.classList.contains("nav-open");
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var toggle = t.closest(".nav-toggle");
    if (toggle) {
      setNavOpen(!toggle.classList.contains("is-open"));
      return;
    }
    if (!navIsOpen()) return;
    if (t.closest(".main-nav a")) { setNavOpen(false); return; }      // picked a link
    if (!t.closest(".site-header")) setNavOpen(false);                 // tapped the dimmed page
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !navIsOpen()) return;
    setNavOpen(false);
    var toggle = document.querySelector(".nav-toggle");
    if (toggle) toggle.focus();
  });

  // rotating a tablet / resizing to desktop must never leave the page scroll-locked
  var mq = window.matchMedia && window.matchMedia(DESKTOP_NAV);
  if (mq) {
    var onMq = function (e) { if (e.matches) setNavOpen(false); };
    if (mq.addEventListener) mq.addEventListener("change", onMq);
    else if (mq.addListener) mq.addListener(onMq);
  }

  // coming back with the browser Back button (bfcache) must show a closed menu
  window.addEventListener("pageshow", function (e) { if (e.persisted) setNavOpen(false); });

  /* ---------- 4a. sticky header shadow ---------- */
  var scrollTick = false;
  function updateHeaderState() {
    var header = document.querySelector(".site-header");
    if (!header) return;
    var scrolled = window.scrollY > 12;
    // styles.css (main site) watches "is-scrolled"; styleP.css (Products pages) watches
    // "scrolled" — set both so the sticky-header treatment works on every page.
    header.classList.toggle("is-scrolled", scrolled);
    header.classList.toggle("scrolled", scrolled);

    // Home page only: header is transparent while the hero is behind it, white afterwards.
    // (styles.css styles html.hdr-clear; body.home makes the header fixed over the hero.)
    if (document.body.classList.contains("home")) {
      var hero = document.querySelector(".hero");
      var clear = false;
      if (hero) {
        // stay transparent until the hero's bottom edge reaches the header's bottom edge
        clear = hero.getBoundingClientRect().bottom > header.offsetHeight;
      }
      // an open mobile drawer needs a solid bar behind the logo/hamburger
      if (header.classList.contains("nav-open")) clear = false;
      document.documentElement.classList.toggle("hdr-clear", clear);
    }
  }
  window.addEventListener("scroll", function () {
    if (scrollTick) return;
    scrollTick = true;
    window.requestAnimationFrame(function () { scrollTick = false; updateHeaderState(); });
  }, { passive: true });

  /* ---------- 4b. scroll reveal ---------- */
  var revealObserver = null;

  function initReveal() {
    var items = document.querySelectorAll(".reveal:not([data-reveal-bound])");
    if (!items.length) return;

    if (reduceMotion || !("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }

    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var group = parseInt(entry.target.getAttribute("data-reveal-group") || "0", 10);
          entry.target.style.animationDelay = Math.min(group, 6) * 90 + "ms";
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
    }

    items.forEach(function (el) {
      el.setAttribute("data-reveal-bound", "");
      revealObserver.observe(el);
    });
  }

  /* ---------- 4c. hero headline line-by-line reveal ---------- */
  function initHeroLines() {
    var lines = document.querySelectorAll(".reveal-lines span");
    lines.forEach(function (span, i) {
      span.style.setProperty("--line-delay", i * 110 + "ms");
      span.classList.add(reduceMotion ? "is-visible" : "line-anim");
    });
  }

  /* ---------- 4c-2. Journey timeline (About page): scroll-linked progress line ---------- */
  var journeyTick = false;
  function updateJourneyProgress() {
    var el = document.querySelector(".journey-timeline");
    if (!el) return;

    if (reduceMotion) { el.style.setProperty("--progress", 1); return; }

    var rect = el.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var trigger = vh * 0.55; // line fills as it crosses just above mid-viewport
    var total = rect.height - trigger + vh * 0.2;
    var progress = total > 0 ? (trigger - rect.top) / total : (rect.top < 0 ? 1 : 0);
    progress = Math.min(1, Math.max(0, progress));
    el.style.setProperty("--progress", progress);
  }
  function initJourneyProgress() {
    if (!document.querySelector(".journey-timeline")) return;
    updateJourneyProgress();
    window.addEventListener("scroll", function () {
      if (journeyTick) return;
      journeyTick = true;
      window.requestAnimationFrame(function () { journeyTick = false; updateJourneyProgress(); });
    }, { passive: true });
    window.addEventListener("resize", updateJourneyProgress);
  }

  /* ---------- 4d. animated counters (elements with data-count-to) ---------- */
  function animateCount(el) {
    var target = parseFloat(el.getAttribute("data-count-to"));
    var suffix = el.getAttribute("data-count-suffix") || "";
    var pad = el.getAttribute("data-count-format") === "pad2";
    if (isNaN(target)) return;

    function fmt(n) { return (pad ? String(n).padStart(2, "0") : n) + suffix; }

    if (reduceMotion) { el.textContent = fmt(target); return; }

    var duration = 1100;
    var start = null;
    function step(ts) {
      if (start === null) start = ts;
      var progress = Math.min((ts - start) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = fmt(Math.round(eased * target));
      if (progress < 1) window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  function initCounters() {
    var counters = document.querySelectorAll("[data-count-to]:not([data-count-bound])");
    if (!counters.length) return;

    if (!("IntersectionObserver" in window)) {
      counters.forEach(animateCount);
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        animateCount(entry.target);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (el) {
      el.setAttribute("data-count-bound", "");
      observer.observe(el);
    });
  }

  /* ---------- 5. contact + newsletter forms → Microsoft 365 Excel ---------- */
  // Any <form data-flow-endpoint="https://….logic.azure.com:443/workflows/…/triggers/manual/paths/invoke?…">
  // is POSTed as JSON to that Power Automate "When an HTTP request is received" flow, which appends
  // a row to an Excel table in OneDrive/SharePoint (see the "Add a row into a table" action).
  // A <p class="form-status"> — either right after the form, or inside it — shows the result.
  // A hidden input named "website" acts as a spam honeypot: real visitors never fill it in.
  var MESSAGES = {
    success: "Thank you \u2014 we\u2019ve received your submission.",
    invalid: "Please check the required fields and try again.",
    error: "Something went wrong. Please try again in a moment.",
    notReady: "This form isn\u2019t connected yet. Please try again later."
  };

  function isEmail(value) {
    var v = String(value || "").trim();
    return v.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v);
  }

  function formPayload(form) {
    var out = {};
    new FormData(form).forEach(function (value, key) {
      if (key === "website") return; // honeypot — never sent on to the flow
      out[key] = String(value);
    });
    out.submittedAt = new Date().toISOString();
    return out;
  }

  function initFormSubmissions() {
    document.querySelectorAll("form[data-flow-endpoint]").forEach(function (form) {
      if (form.hasAttribute("data-sub-bound")) return;
      form.setAttribute("data-sub-bound", "");

      var button = form.querySelector('button[type="submit"]');
      var status = (form.nextElementSibling && form.nextElementSibling.classList.contains("form-status"))
        ? form.nextElementSibling
        : form.querySelector(".form-status");
      var honeypot = form.querySelector('[name="website"]');

      function say(kind, text) {
        if (!status) return;
        status.textContent = text;
        status.classList.toggle("is-success", kind === "success");
        status.classList.toggle("is-error", kind === "error");
      }

      // a stale message must not linger once the visitor starts typing again
      form.addEventListener("input", function () { say("", ""); });

      form.addEventListener("submit", function (e) {
        e.preventDefault();

        if (honeypot && honeypot.value) return; // a bot filled the trap field — drop silently

        var endpoint = (form.getAttribute("data-flow-endpoint") || "").trim();
        // Accepts either a site-relative PHP endpoint (the current backend, e.g. /api/enquiry.php)
        // or a full Power Automate HTTP-trigger URL (kept for backward compatibility).
        var validEndpoint = /^\/[^\s]+$/.test(endpoint) ||
          /^https:\/\/.+\.logic\.azure\.com(:443)?\/.+/.test(endpoint);
        if (!validEndpoint) {
          console.error("[DDS] data-flow-endpoint is not a valid /api/*.php path or Power Automate URL.");
          say("error", MESSAGES.notReady);
          return;
        }
        var emailField = form.querySelector('[name="email"]');
        if (!form.checkValidity() || (emailField && !isEmail(emailField.value))) {
          say("error", MESSAGES.invalid);
          var bad = form.querySelector(":invalid") || emailField;
          if (bad && bad.focus) bad.focus();
          return;
        }

        var label = button ? button.textContent : "";
        if (button) { button.disabled = true; button.textContent = "Sending\u2026"; }
        say("", "");

        fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formPayload(form))
        })
          .then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            say("success", MESSAGES.success);
            form.reset();
          })
          .catch(function (err) {
            console.error("[DDS] Form submission failed:", err && err.message,
              "— confirm the flow is turned on in Power Automate and the URL hasn't changed.");
            say("error", MESSAGES.error);
          })
          .then(function () {
            if (button) { button.disabled = false; button.textContent = label; }
          });
      });
    });
  }

  /* ---------- 6. content protection (deterrents only — see README note) ----------
     None of this stops a technically capable visitor: View Source, curl, disabling
     JS, or any browser extension bypasses all of it instantly. It only removes the
     one-click "right-click → Save Image" / "F12" path for casual visitors, and
     should never be relied on to protect anything actually sensitive. */
  function initContentProtection() {
    // Let people still select/copy text in form fields and the contact form.
    var EDITABLE = 'input, textarea, select, [contenteditable], [contenteditable] *';

    var style = document.createElement('style');
    style.textContent =
      'body{-webkit-user-select:none;-moz-user-select:none;user-select:none;}' +
      'input,textarea,select,[contenteditable]{-webkit-user-select:text;-moz-user-select:text;user-select:text;}' +
      'img,.hero-bg{-webkit-user-drag:none;user-drag:none;-webkit-touch-callout:none;}';
    document.head.appendChild(style);

    document.addEventListener('contextmenu', function (e) {
      if (e.target.closest && e.target.closest(EDITABLE)) return;
      e.preventDefault();
    });

    document.addEventListener('dragstart', function (e) {
      if (e.target.tagName === 'IMG') e.preventDefault();
    });

    document.addEventListener('keydown', function (e) {
      var k = e.key ? e.key.toUpperCase() : '';
      var blockCombo =
        k === 'F12' ||
        (e.ctrlKey && e.shiftKey && (k === 'I' || k === 'J' || k === 'C')) || // DevTools panels
        (e.metaKey && e.altKey && (k === 'I' || k === 'J' || k === 'C')) ||   // macOS Cmd+Opt+…
        (e.ctrlKey && k === 'U') || (e.metaKey && k === 'U') ||               // view-source
        (e.ctrlKey && k === 'S') || (e.metaKey && k === 'S');                 // save page
      if (blockCombo) e.preventDefault();
    });
  }

  // Kept for backwards compatibility with pages that still call it. Safe to call repeatedly.
  window.initSiteAnimations = function () {
    initReveal();
    initHeroLines();
    initJourneyProgress();
    initCounters();
    initFormSubmissions();
    initContentProtection();
    setActiveNavLink();
    updateHeaderState();
    updateJourneyProgress();
  };

  function boot() {
    // Page content doesn't need to wait for the header/footer fetch
    initReveal();
    initHeroLines();
    initJourneyProgress();
    initCounters();
    initFormSubmissions();
    initContentProtection();

    var headerEl = document.getElementById("header-placeholder");
    var footerEl = document.getElementById("footer-placeholder");
    var headerUrl = (headerEl && headerEl.getAttribute("data-src")) || "header.html";
    var footerUrl = (footerEl && footerEl.getAttribute("data-src")) || "footer.html";

    Promise.all([
      includeHTML("header-placeholder", headerUrl),
      includeHTML("footer-placeholder", footerUrl)
    ]).then(function () {
      setActiveNavLink();
      updateHeaderState();
      scrollToHash();
      updateJourneyProgress();
    });

    // hero / team photos change the page height as they arrive — settle the anchor one last time
    if (location.hash) {
      window.addEventListener("load", function () { scrollToHash(); updateJourneyProgress(); }, { once: true });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();