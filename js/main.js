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

// Typed-in hero: elements marked data-type-seq type themselves out one after
// another, in document order. The full text is laid out (invisibly) up front so
// nothing reflows as it types, and screen readers get the whole text at once.
// Typing comes in bursts that speed up, then stall on spaces and punctuation.
(function () {
  var els = document.querySelectorAll('[data-type-seq]');
  if (!els.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Per-line feel: start = first delay of a burst (ms), min = fastest it gets,
  // accel = how quickly a burst speeds up (lower = harder acceleration).
  var FEEL = {
    title:  { start: 190, min: 60, accel: 0.74 },
    prompt: { start: 85,  min: 13, accel: 0.84 },
    meta:   { start: 70,  min: 14, accel: 0.82 }
  };
  var GAP = [266, 434]; // pause between lines
  var SPEED = 1.4;      // overall typing speed multiplier (higher = faster)

  function rand(a, b) { return a + Math.random() * (b - a); }

  var cursor = document.createElement('span');
  cursor.className = 'ric-cursor';
  cursor.setAttribute('aria-hidden', 'true');

  // Split every text node into a typed part and a hidden remainder.
  var lines = Array.prototype.map.call(els, function (el) {
    var full = el.textContent.replace(/\s+/g, ' ').trim();
    var vis = document.createElement('span');
    vis.setAttribute('aria-hidden', 'true');
    while (el.firstChild) vis.appendChild(el.firstChild);
    var walker = document.createTreeWalker(vis, NodeFilter.SHOW_TEXT);
    var texts = [], segs = [], t;
    while ((t = walker.nextNode())) texts.push(t);
    texts.forEach(function (node) {
      if (!node.nodeValue) return;
      var on = document.createElement('span');
      var off = document.createElement('span');
      off.className = 'tw-off';
      off.textContent = node.nodeValue;
      node.parentNode.replaceChild(off, node);
      off.parentNode.insertBefore(on, off);
      segs.push({ on: on, off: off });
    });
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = full;
    el.append(sr, vis);
    el.classList.add('tw-pending', 'tw-busy');
    return { el: el, segs: segs, feel: FEEL[el.getAttribute('data-type-seq')] || FEEL.prompt };
  });

  function typeLine(line, done) {
    var f = line.feel, s = 0, d = f.start;
    line.el.classList.remove('tw-pending');
    (function tick() {
      var seg = line.segs[s];
      if (!seg) { line.el.classList.remove('tw-busy'); return done(); }
      var rest = seg.off.textContent;
      if (!rest) { s++; return tick(); }
      var ch = rest[0];
      seg.on.textContent += ch;
      seg.off.textContent = rest.slice(1);
      seg.off.parentNode.insertBefore(cursor, seg.off);

      // Next delay: accelerate through the burst, with a little jitter...
      d = Math.max(f.min, d * f.accel);
      var wait = d * rand(0.7, 1.35);
      // ...then break the burst on punctuation, sometimes on a space,
      // and very occasionally stumble mid-word.
      if (/[,.:;·]/.test(ch)) { wait += rand(140, 320); d = f.start * rand(0.7, 1.1); }
      else if (ch === ' ' && Math.random() < 0.3) { wait += rand(40, 160); d = f.start * rand(0.5, 1); }
      else if (Math.random() < 0.03) { wait += rand(70, 190); d = f.start * rand(0.4, 0.8); }
      setTimeout(tick, wait / SPEED);
    })();
  }

  var i = 0;
  function next() {
    var line = lines[i++];
    if (!line) return;
    typeLine(line, function () { setTimeout(next, rand(GAP[0], GAP[1])); });
  }
  setTimeout(next, 350);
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
