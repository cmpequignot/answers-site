// ANSWERS — small site behaviours

// Mobile menu
(function () {
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.menu-toggle');
  if (!header || !toggle) return;
  toggle.addEventListener('click', function () {
    var open = header.classList.toggle('menu-open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
  });
})();

// Typed-in hero: elements marked data-type-seq type themselves out in
// overlapping, staggered waves, all done in under a second. The full text is
// laid out (invisibly) up front so nothing reflows as it types, and screen
// readers get the whole text at once. Each line types in bursts that speed up,
// then stall on spaces and punctuation, squeezed into its time slot.
(function () {
  var els = document.querySelectorAll('[data-type-seq]');
  if (!els.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Per line: at = start time (ms after load), dur = how long it takes to type.
  // Rhythm: start = first delay of a burst, min = fastest, accel = how hard a
  // burst speeds up (lower = harder). Only the shape matters; it's scaled to dur.
  var LINES = {
    title:  { at: 60,  dur: 400, start: 190, min: 60, accel: 0.74 },
    prompt: { at: 260, dur: 520, start: 85,  min: 13, accel: 0.84 },
    meta:   { at: 540, dur: 380, start: 70,  min: 14, accel: 0.82 }
  };

  function rand(a, b) { return a + Math.random() * (b - a); }

  // Split every text node into a typed part and a hidden remainder.
  var lines = Array.prototype.map.call(els, function (el) {
    var full = el.textContent.replace(/\s+/g, ' ').trim();
    var vis = document.createElement('span');
    vis.setAttribute('aria-hidden', 'true');
    while (el.firstChild) vis.appendChild(el.firstChild);
    var walker = document.createTreeWalker(vis, NodeFilter.SHOW_TEXT);
    var texts = [], chars = [], t;
    while ((t = walker.nextNode())) texts.push(t);
    texts.forEach(function (node) {
      if (!node.nodeValue) return;
      var on = document.createElement('span');
      var off = document.createElement('span');
      off.className = 'tw-off';
      off.textContent = node.nodeValue;
      node.parentNode.replaceChild(off, node);
      off.parentNode.insertBefore(on, off);
      for (var i = 0; i < node.nodeValue.length; i++) chars.push({ on: on, off: off, ch: node.nodeValue[i] });
    });
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = full;
    el.append(sr, vis);
    el.classList.add('tw-pending', 'tw-busy');

    var cfg = LINES[el.getAttribute('data-type-seq')] || LINES.prompt;
    // Build the bursty rhythm, then scale it to fit the line's duration.
    var d = cfg.start, times = [], total = 0;
    chars.forEach(function (c) {
      times.push(total);
      var ch = c.ch;
      d = Math.max(cfg.min, d * cfg.accel);
      var wait = d * rand(0.7, 1.35);
      if (/[,.:;·]/.test(ch)) { wait += rand(140, 320); d = cfg.start * rand(0.7, 1.1); }
      else if (ch === ' ' && Math.random() < 0.3) { wait += rand(40, 160); d = cfg.start * rand(0.5, 1); }
      else if (Math.random() < 0.03) { wait += rand(70, 190); d = cfg.start * rand(0.4, 0.8); }
      total += wait;
    });
    var scale = total ? cfg.dur / total : 0;
    var cursor = document.createElement('span');
    cursor.className = 'ric-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    return {
      el: el, chars: chars, cursor: cursor, n: 0,
      at: cfg.at, times: times.map(function (x) { return cfg.at + x * scale; })
    };
  });

  var last = lines[lines.length - 1];
  var t0 = performance.now();
  function frame(now) {
    var elapsed = now - t0, busy = false;
    lines.forEach(function (line) {
      if (elapsed < line.at) { busy = true; return; }
      line.el.classList.remove('tw-pending');
      var moved = false;
      while (line.n < line.chars.length && line.times[line.n] <= elapsed) {
        var c = line.chars[line.n++];
        c.on.textContent += c.off.textContent[0];
        c.off.textContent = c.off.textContent.slice(1);
        moved = c;
      }
      if (moved) moved.off.parentNode.insertBefore(line.cursor, moved.off);
      if (line.n < line.chars.length) { busy = true; return; }
      if (line.el.classList.contains('tw-busy')) {
        line.el.classList.remove('tw-busy');
        if (line !== last) line.cursor.remove(); // only the last line keeps blinking
      }
    });
    if (busy) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

// RE:in_coding glitch reveal: plays once when the artwork scrolls into view,
// then a short glitch replays whenever it's hovered.
(function () {
  // A .glitch can be written as just <div class="glitch"><img ...></div>;
  // the colour-channel and slice layers are built here from that one image.
  document.querySelectorAll('.glitch').forEach(function (el) {
    if (el.querySelector('.glitch__stack')) return;
    var src = el.querySelector('img');
    if (!src) return;
    if (!el.hasAttribute('role')) {
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', src.alt);
    }
    var stack = document.createElement('div');
    stack.className = 'glitch__stack';
    ['glitch__layer glitch__layer--r', 'glitch__layer glitch__layer--g', 'glitch__layer glitch__layer--b',
     'glitch__slice glitch__slice--1', 'glitch__slice glitch__slice--2', 'glitch__slice glitch__slice--3']
      .forEach(function (cls) {
        var img = src.cloneNode();
        img.className = cls;
        img.alt = '';
        stack.appendChild(img);
      });
    src.remove();
    el.appendChild(stack);
  });

  var items = document.querySelectorAll('.glitch');
  if (!items.length) return;

  var REVEAL_MS = 1900;   // keep in sync with the longest reveal animation in style.css
  var REPLAY_MS = 600;

  var reveal = function (el) {
    el.classList.add('is-revealed');
    setTimeout(function () { el.classList.add('is-done'); }, REVEAL_MS + 50);
  };

  if (!('IntersectionObserver' in window)) {
    items.forEach(reveal);
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          reveal(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.35 });
    items.forEach(function (el) { io.observe(el); });
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  items.forEach(function (el) {
    el.addEventListener('mouseenter', function () {
      if (!el.classList.contains('is-done') || el.classList.contains('is-replaying')) return;
      el.classList.add('is-replaying');
      setTimeout(function () { el.classList.remove('is-replaying'); }, REPLAY_MS + 50);
    });
  });
})();

// Looping artwork videos stay on their still poster for visitors who prefer reduced motion.
(function () {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('video[autoplay]').forEach(function (v) {
    v.removeAttribute('autoplay');
    v.pause();
  });
})();
