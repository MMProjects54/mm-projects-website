/* MM Projects — site behaviour (no libraries). */
(function () {
  'use strict';
  var doc = document;

  /* ---------- Mobile menu ---------- */
  var toggle = doc.querySelector('.menu-toggle');
  var menu = doc.getElementById('mobile-menu');
  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.hidden = !open;
  }
  if (toggle && menu) {
    toggle.addEventListener('click', function () { setMenu(menu.hidden); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !menu.hidden) { setMenu(false); toggle.focus(); }
    });
    window.matchMedia('(min-width: 1440px)').addEventListener('change', function (e) { if (e.matches) setMenu(false); });
  }

  /* ---------- Highlight the current section in the main nav ---------- */
  var navLinks = doc.querySelectorAll('.main-nav a[data-nav]');
  if (doc.body.classList.contains('page-home') && 'IntersectionObserver' in window && navLinks.length) {
    var byId = {};
    navLinks.forEach(function (a) { byId[a.dataset.nav] = a; });
    var sectionFor = { top: 'top', services: 'services', projects: 'projects', about: 'about', quote: 'quote', reviews: 'quote', contact: 'contact' };
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var key = sectionFor[entry.target.id];
        if (!byId[key]) return;
        navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
        byId[key].setAttribute('aria-current', key === 'top' ? 'page' : 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['top', 'services', 'projects', 'about', 'quote', 'reviews'].forEach(function (id) {
      var el = doc.getElementById(id); if (el) observer.observe(el);
    });
  }

  /* ---------- "View All Services" on phones ---------- */
  var showAll = doc.querySelector('[data-show-all-services]');
  if (showAll) {
    showAll.addEventListener('click', function () {
      var section = showAll.closest('.services');
      section.classList.add('is-expanded');
      showAll.setAttribute('aria-expanded', 'true');
      var firstExtra = section.querySelector('.service-card.is-extra a');
      if (firstExtra) firstExtra.focus({ preventScroll: true });
    });
  }

  /* ---------- Before / after sliders ---------- */
  doc.querySelectorAll('[data-ba]').forEach(function (fig) {
    var frame = fig.querySelector('.ba__frame');
    var range = fig.querySelector('.ba__range');
    function update() { frame.style.setProperty('--pos', range.value + '%'); }
    range.addEventListener('input', update);
    update();
  });

  /* ---------- Tally embeds (loaded only when needed) ---------- */
  var TALLY_SRC = 'https://tally.so/widgets/embed.js';
  var tallyRequested = false;
  function loadTally() {
    var run = function () {
      if (typeof window.Tally !== 'undefined') { window.Tally.loadEmbeds(); }
      else {
        doc.querySelectorAll('iframe[data-tally-src]:not([src])').forEach(function (f) { f.src = f.dataset.tallySrc; });
      }
    };
    if (typeof window.Tally !== 'undefined') return run();
    if (tallyRequested) return;
    tallyRequested = true;
    var s = doc.createElement('script');
    s.src = TALLY_SRC; s.async = true; s.onload = run; s.onerror = run;
    doc.body.appendChild(s);
  }
  var formPanel = doc.querySelector('[data-form-panel]');
  if (formPanel) {
    var formBtn = formPanel.querySelector('[data-form-toggle]');
    var formRegion = doc.getElementById(formBtn.getAttribute('aria-controls'));
    var setForm = function (open) {
      formBtn.setAttribute('aria-expanded', String(open));
      formRegion.hidden = !open;
      formPanel.classList.toggle('is-open', open);
      formBtn.querySelector('span').textContent = open ? formBtn.dataset.close : formBtn.dataset.open;
      if (open) loadTally();
    };
    setForm(location.hash === '#quote');
    formBtn.addEventListener('click', function () { setForm(formRegion.hidden); });
    // Any "Get a Free Quote" / "Request a Quote" link opens the form
    doc.addEventListener('click', function (e) {
      var a = e.target.closest('a[href$="#quote"]');
      if (a) setForm(true);
    });
    window.addEventListener('hashchange', function () { if (location.hash === '#quote') setForm(true); });
  } else if (doc.querySelector('iframe[data-tally-src]')) {
    var quote = doc.getElementById('quote');
    if (quote && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { loadTally(); io.disconnect(); }
      }, { rootMargin: '600px 0px' });
      io.observe(quote);
    } else {
      loadTally();
    }
  }

  /* ---------- Cal.com site survey booking (official embed, loaded on first click) ---------- */
  var calButtons = doc.querySelectorAll('[data-cal-booking]');
  if (calButtons.length) {
    var calFailed = false;
    var ensureCal = function () {
      if (window.Cal) return;
      // Cal.com's standard loader: queues commands until embed.js has loaded
      (function (C, A, L) { var p = function (a, ar) { a.q.push(ar); }; var d = C.document; C.Cal = C.Cal || function () { var cal = C.Cal; var ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; var s = d.head.appendChild(d.createElement('script')); s.src = A; s.onerror = function () { calFailed = true; }; cal.loaded = true; } if (ar[0] === L) { var api = function () { p(api, arguments); }; var namespace = ar[1]; api.q = api.q || []; if (typeof namespace === 'string') { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ['initNamespace', namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, 'https://app.cal.com/embed/embed.js', 'init');
      window.Cal('init', { origin: 'https://cal.com' });
    };
    calButtons.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        if (calFailed) return; // embed couldn't load: let the link open the booking page normally
        e.preventDefault();
        ensureCal();
        window.Cal('modal', { calLink: btn.dataset.calBooking, config: { layout: 'month_view' } });
        // If Cal.com's script can't load (e.g. blocked), open the booking page instead
        setTimeout(function () { if (calFailed) window.location.href = btn.href; }, 4000);
      });
    });
  }

  /* ---------- Dialogs ---------- */
  function openDialog(dialog) {
    if (!dialog || typeof dialog.showModal !== 'function') return false;
    dialog.showModal();
    doc.body.classList.add('has-dialog');
    if (dialog.querySelector('iframe[data-tally-src]')) loadTally();
    return true;
  }
  doc.querySelectorAll('dialog').forEach(function (dialog) {
    dialog.addEventListener('close', function () { doc.body.classList.remove('has-dialog'); });
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog && dialog.classList.contains('dialog')) dialog.close(); // click on backdrop
      if (e.target.closest('[data-close-dialog]')) dialog.close();
    });
  });
  doc.querySelectorAll('[data-open-dialog]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      if (openDialog(doc.getElementById(btn.dataset.openDialog))) e.preventDefault();
    });
  });

  /* ---------- Project lightbox ---------- */
  var lightbox = doc.getElementById('lightbox');
  var dataEl = doc.getElementById('gallery-data');
  if (lightbox && dataEl) {
    var items = JSON.parse(dataEl.textContent);
    var img = lightbox.querySelector('img');
    var cap = lightbox.querySelector('figcaption');
    var current = 0;
    var show = function (i) {
      current = (i + items.length) % items.length;
      img.src = items[current].src; img.alt = items[current].alt; cap.textContent = items[current].caption;
    };
    doc.querySelectorAll('[data-lightbox]').forEach(function (btn) {
      btn.addEventListener('click', function () { show(Number(btn.dataset.lightbox)); openDialog(lightbox); });
    });
    lightbox.querySelector('[data-lightbox-prev]').addEventListener('click', function () { show(current - 1); });
    lightbox.querySelector('[data-lightbox-next]').addEventListener('click', function () { show(current + 1); });
    lightbox.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
    lightbox.addEventListener('click', function (e) { if (e.target === lightbox || e.target.classList.contains('lightbox__figure')) lightbox.close(); });
    if (items.length < 2) lightbox.querySelectorAll('.lightbox__nav').forEach(function (b) { b.hidden = true; });
  }
  /* ---------- Testimonials: one review at a time ---------- */
  doc.querySelectorAll('[data-testimonials]').forEach(function (box) {
    var slides = box.querySelectorAll('[data-t-slide]');
    var dots = box.querySelectorAll('[data-t-go]');
    if (slides.length < 2) return;
    var current = 0, timer = null, paused = false;
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function show(i) {
      i = (i + slides.length) % slides.length;
      if (i === current) return;
      slides[current].classList.remove('is-active');
      slides[current].setAttribute('aria-hidden', 'true');
      slides[current].inert = true;
      current = i;
      slides[current].classList.add('is-active');
      slides[current].removeAttribute('aria-hidden');
      slides[current].inert = false;
      dots.forEach(function (d, k) { if (k === current) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    }
    function start() { stop(); if (!still && !paused) timer = setInterval(function () { show(current + 1); }, 7000); }
    function stop() { if (timer) clearInterval(timer); timer = null; }
    box.querySelector('[data-t-prev]').addEventListener('click', function () { show(current - 1); start(); });
    box.querySelector('[data-t-next]').addEventListener('click', function () { show(current + 1); start(); });
    dots.forEach(function (d) { d.addEventListener('click', function () { show(Number(d.dataset.tGo)); start(); }); });
    // Pause while someone is reading or using it
    box.addEventListener('mouseenter', function () { paused = true; stop(); });
    box.addEventListener('mouseleave', function () { paused = false; start(); });
    box.addEventListener('focusin', function () { paused = true; stop(); });
    box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) { paused = false; start(); } });
    box.addEventListener('touchstart', function () { paused = true; stop(); setTimeout(function () { paused = false; start(); }, 12000); }, { passive: true });
    // Swipe on phones
    var x0 = null;
    box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
    }, { passive: true });
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) stop(); else start(); });
    start();
  });

  /* ---------- Gentle fade-in as sections scroll into view ---------- */
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var reveal = doc.querySelectorAll('main .section-heading, .services__grid, .gallery, .before-after__list, .about__inner, .quote__grid, .testimonials, .service-row');
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); ro.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    reveal.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight) return;   // already on screen: no animation
      el.classList.add('reveal');
      ro.observe(el);
    });
  }
})();
