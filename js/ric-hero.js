// RE:in_coding hero background: traceback-style code drawn into a canvas,
// in the spirit of the Sample 3 artwork but in the hero's green, with traces
// of pink (filenames) and cyan (errors). Layout is random per visit but stays
// put on resize.
//
// A green light follows the cursor and lights up the code: echo glows trail
// behind it (picking up a little cyan and pink), and rings ripple out as it
// moves. The light is worked out on a coarse grid and cut into a few hard
// brightness steps, so its falloff is blocky, like badly anti-aliased graphics.
// On touch screens the light wanders on its own; taps and clicks send a burst.
(function () {
  var bg = document.querySelector('.ric-hero__bg');
  if (!bg || !document.createElement('canvas').getContext) return;

  var GREEN = '#7dff9a', PINK = '#ff6ec7', CYAN = '#63e6ff';
  var BASE_ALPHA = 0.08; // how bright the code sits with no light on it

  // Each line is a list of [text, colour] runs; a plain string is all green.
  var F = function (name, line, fn) {
    return [['  File "', GREEN], [name, PINK], ['", line ' + line + ', in ' + fn, GREEN]];
  };
  var E = function (name, msg) { return [[name, CYAN], [': ' + msg, GREEN]]; };
  var CODE = [
    'Traceback (most recent call last):',
    F('archive.py', 2, '<module>'),
    '    years = load_every_take(since="2023")',
    F('encode.py', 17, 're_encode'),
    '    for take in years: yield take.forget(partially=True)',
    F('improvise.py', 44, 'listen'),
    '    return what_happened_next if you_were_there else None',
    F('lidar.py', 8, 'scan'),
    '    room.points = [p for p in the_dark if p.moved]',
    F('loop.py', 23, 'again'),
    '    play_it_again(but=differently)',
    F('memory.py', 31, 'recall'),
    '    return reconstruct(source=what_remains)',
    E('RecallError', 'the take you remember was never recorded'),
    '',
    'During handling of the above exception, another exception occurred:',
    '',
    'Traceback (most recent call last):',
    F('sample.py', 5, '<module>'),
    '    cut(tape, at=the_part_where_it_almost_fell_apart)',
    F('re_in_coding.py', 1, 'begin'),
    '    while (signal := listen()): respond(signal)',
    F('room.py', 12, 'echo'),
    '    return self.walls.give_back(you, later=True)',
    F('audience.py', 66, 'hold_breath'),
    '    assert this_will_never_sound_the_same_twice',
    E('BufferUnderrun', 'the past ran out before the song did'),
    '',
    '>>> re.encode(memory, lossy=True)',
    "b'\\x00\\x13 we were listening the whole time \\x7f\\x00'",
    '>>> _',
    ''
  ];
  var PHRASES = [
    'all recording is a rumor',
    'play it again but different',
    'nothing is lost, only re-encoded',
    'we were listening the whole time',
    'i remember it slant',
    'de(re)constructed',
    'RE : IN _ CODING'
  ];

  // Small seeded RNG so a resize redraws the same layout.
  var seed = (Math.random() * 2147483647) | 0;
  function rng() { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  // ---- Light settings ------------------------------------------------------
  var CELL = 10;       // size of one light "pixel" in CSS px (bigger = blockier)
  var LEVELS = 4;      // brightness steps in the falloff (fewer = harsher bands)
  var DITHER = 1;      // 0..1: checkerboard-ish dithering between the bands
  var GRAIN = 0.12;    // per-frame noise in the light (shimmer); 0 = none
  var LIGHT_FPS = 18;  // how often the light updates (lower = choppier, more retro)
  var HAZE = 0.22;     // how visible the blocky light itself is, between letters
  var RIPPLE_EVERY = 130;  // px of cursor travel between ripple rings
  var RIPPLE_SPEED = 260;  // px per second a ring expands
  var RIPPLE_LIFE = 1.1;   // seconds a ring lasts
  // 4x4 ordered-dither thresholds (the classic Bayer pattern)
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });
  var rgb = function (hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); };
  var mix = function (a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); };
  var G = rgb(GREEN), C = rgb(CYAN), P = rgb(PINK);
  // Echoes: copies of the glow that trail behind the cursor. lag in ms.
  var ECHOES = [
    { lag: 110, gain: 0.7,  size: 1.1,  col: G },
    { lag: 250, gain: 0.5,  size: 1.25, col: mix(G, C, 0.5) },
    { lag: 420, gain: 0.36, size: 1.4,  col: mix(G, P, 0.5) }
  ];
  var RING_COLS = [G, G, G, mix(G, C, 0.4), G, mix(G, P, 0.4)];

  var canvas = document.createElement('canvas');   // what you see
  canvas.className = 'ric-hero__code';
  var ctx = canvas.getContext('2d');
  var tex = document.createElement('canvas');      // the code at full brightness
  var tctx = tex.getContext('2d');
  var lit = document.createElement('canvas');      // scratch: light x code
  var lctx = lit.getContext('2d');
  var map = document.createElement('canvas');      // the low-res light map
  var mctx = map.getContext('2d');

  var W = 0, H = 0, DPR = 1, MW = 0, MH = 0, img, I, R, Gr, B;

  function runsOf(line) { return typeof line === 'string' ? [[line, GREEN]] : line; }

  // Draw the code into `tex`, at full brightness (the page shows it dimmed).
  function drawCode() {
    var w = W, h = H, c = tctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, w, h);
    var r = rng();

    // Staggered columns of traceback (one on narrow screens), repeated down
    // the full height.
    var size = Math.max(12, Math.min(16, w / 80));
    var lh = size * 1.7;
    c.font = size + 'px "IBM Plex Mono", monospace';
    c.textBaseline = 'top';
    c.shadowBlur = size * 0.6;
    c.globalAlpha = 0.8;
    var cols = w < 720 ? [[-size * 2, 0]] : [[-size * 2, 0], [w * 0.5, 11]];
    cols.forEach(function (col) {
      var x0 = col[0] + r() * size * 3, start = col[1] + ((r() * CODE.length) | 0);
      for (var y = -r() * lh * 3, i = start; y < h; y += lh, i++) {
        var x = x0;
        runsOf(CODE[i % CODE.length]).forEach(function (run) {
          c.fillStyle = c.shadowColor = run[1];
          c.fillText(run[0], x, y);
          x += c.measureText(run[0]).width;
        });
      }
    });

    // Scattered, slightly rotated phrases; some stacked into echoes.
    var count = Math.round(Math.max(3, Math.min(7, (w * h) / 180000)));
    for (var p = 0; p < count; p++) {
      var text = PHRASES[(r() * PHRASES.length) | 0];
      var big = r() < 0.3;
      var ps = size * (big ? 1.9 : 1.15);
      var echoes = r() < 0.45 ? 2 + ((r() * 3) | 0) : 1;
      var px = r() * w * 0.85, py = r() * h;
      var rot = (r() - 0.5) * 0.22;
      var colour = r() < 0.12 ? PINK : r() < 0.12 ? CYAN : GREEN;
      c.font = (big ? '500 ' : 'italic 400 ') + ps + 'px "IBM Plex Mono", monospace';
      c.fillStyle = c.shadowColor = colour;
      for (var e = 0; e < echoes; e++) {
        c.save();
        c.globalAlpha = e ? 0.6 : 1;
        c.translate(px + e * ps * (0.15 + r() * 0.3), py + e * ps * (0.35 + r() * 0.3));
        c.rotate(rot + (r() - 0.5) * 0.08 * e);
        c.fillText(text, 0, 0);
        c.restore();
      }
    }
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = bg.offsetWidth; H = bg.offsetHeight;
    [canvas, tex, lit].forEach(function (cv) {
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
    });
    MW = Math.ceil(W / CELL); MH = Math.ceil(H / CELL);
    map.width = MW; map.height = MH;
    img = mctx.createImageData(MW, MH);
    I = new Float32Array(MW * MH); R = new Float32Array(MW * MH);
    Gr = new Float32Array(MW * MH); B = new Float32Array(MW * MH);
    drawCode();
    render(false);
  }

  // ---- The light -----------------------------------------------------------
  var ptr = { x: 0, y: 0, inside: false };
  var presence = 0, hist = [], ripples = [], travel = 0, ringN = 0;
  var lastX = null, lastY = null, lastT = 0, running = false, visible = true;
  var wander = window.matchMedia('(hover: none)').matches; // touch screens

  // Add a light source into the map. shape(d) gives 0..1 for distance d.
  function addLight(x, y, reach, gain, col, shape) {
    if (gain <= 0.003) return;
    var i0 = Math.max(0, ((x - reach) / CELL) | 0), i1 = Math.min(MW - 1, ((x + reach) / CELL) | 0);
    var j0 = Math.max(0, ((y - reach) / CELL) | 0), j1 = Math.min(MH - 1, ((y + reach) / CELL) | 0);
    for (var j = j0; j <= j1; j++) {
      var dy = (j + 0.5) * CELL - y;
      for (var i = i0; i <= i1; i++) {
        var dx = (i + 0.5) * CELL - x;
        var v = shape(Math.sqrt(dx * dx + dy * dy)) * gain;
        if (v <= 0) continue;
        var k = j * MW + i;
        I[k] += v; R[k] += col[0] * v; Gr[k] += col[1] * v; B[k] += col[2] * v;
      }
    }
  }
  function glow(radius) {
    return function (d) { var f = 1 - d / radius; return f > 0 ? f * f : 0; };
  }
  function posAt(t) { // where the cursor was at time t
    for (var n = hist.length - 1; n >= 0; n--) if (hist[n].t <= t) return hist[n];
    return hist[0];
  }

  function step(now) {
    var dt = Math.min(0.1, (now - lastT) / 1000 || 0);
    lastT = now;
    if (wander) { // a slow, wandering light standing in for the cursor
      var s = now / 1000;
      ptr.x = W * (0.5 + 0.4 * Math.sin(s * 0.23) * Math.cos(s * 0.11));
      ptr.y = H * (0.48 + 0.34 * Math.sin(s * 0.17 + 1.3));
    }
    var on = ptr.inside || wander;
    presence += ((on ? 1 : 0) - presence) * (1 - Math.exp(-dt / 0.3));

    if (on) {
      hist.push({ x: ptr.x, y: ptr.y, t: now });
      if (lastX !== null) travel += Math.hypot(ptr.x - lastX, ptr.y - lastY);
      lastX = ptr.x; lastY = ptr.y;
      if (travel > RIPPLE_EVERY) { travel = 0; ripple(ptr.x, ptr.y, 0.4); }
    }
    while (hist.length > 2 && hist[1].t < now - 600) hist.shift();
    ripples = ripples.filter(function (rp) { return now - rp.t0 < RIPPLE_LIFE * 1000; });

    I.fill(0); R.fill(0); Gr.fill(0); B.fill(0);
    var base = Math.max(140, Math.min(200, W * 0.15));
    if (hist.length) {
      var head = hist[hist.length - 1];
      addLight(head.x, head.y, base, presence, G, glow(base));
      ECHOES.forEach(function (e) {
        var p = posAt(now - e.lag), rad = base * e.size;
        addLight(p.x, p.y, rad, e.gain * presence, e.col, glow(rad));
      });
    }
    ripples.forEach(function (rp) {
      var age = (now - rp.t0) / 1000, r = 8 + RIPPLE_SPEED * age, band = CELL * 1.2;
      var amp = rp.amp * (1 - age / RIPPLE_LIFE);
      addLight(rp.x, rp.y, r + band, amp, rp.col, function (d) { // hard-edged ring
        return Math.abs(d - r) < band ? 1 : 0;
      });
    });

    // Quantize into hard bands, dithered and grainy: the blocky, badly
    // anti-aliased look.
    var px = img.data;
    for (var k = 0, n = MW * MH; k < n; k++) {
      var v = I[k], o = k * 4;
      if (v <= 0) { px[o + 3] = 0; continue; }
      var i = k % MW, j = (k / MW) | 0;
      var t = 0.5 + (BAYER[(j & 3) * 4 + (i & 3)] - 0.5) * DITHER + (Math.random() - 0.5) * GRAIN * LEVELS;
      var q = Math.min(LEVELS, Math.floor(Math.min(1, v) * LEVELS + t - 0.5)) / LEVELS;
      if (q <= 0) { px[o + 3] = 0; continue; }
      px[o] = R[k] / v; px[o + 1] = Gr[k] / v; px[o + 2] = B[k] / v; px[o + 3] = q * 255;
    }
    mctx.putImageData(img, 0, 0);

    return presence > 0.005 || ripples.length > 0 || on;
  }

  function ripple(x, y, amp) {
    ripples.push({ x: x, y: y, t0: performance.now(), amp: amp, col: RING_COLS[ringN++ % RING_COLS.length] });
    if (ripples.length > 14) ripples.shift();
  }

  function render(withLight) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = BASE_ALPHA;
    ctx.drawImage(tex, 0, 0);
    if (!withLight) return;

    // Blow the light map up with no smoothing, so its edges stay blocky.
    var mw = MW * CELL * DPR, mh = MH * CELL * DPR;
    lctx.globalCompositeOperation = 'copy';
    lctx.imageSmoothingEnabled = false;
    lctx.drawImage(map, 0, 0, mw, mh);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = HAZE;               // the light itself, faint
    ctx.drawImage(lit, 0, 0);
    lctx.globalCompositeOperation = 'destination-in';
    lctx.drawImage(tex, 0, 0);            // the light, cut to the letters
    ctx.globalAlpha = 1;
    ctx.drawImage(lit, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  var lastStep = 0, more = true;
  function frame(now) {
    if (now - lastStep >= 1000 / LIGHT_FPS - 2) { // update the light in coarse ticks
      lastStep = now;
      more = step(now);
      render(true);
    }
    if (more && visible) requestAnimationFrame(frame);
    else { running = false; if (!more) { hist = []; lastX = null; render(false); } }
  }
  function wake() {
    if (running || !visible) return;
    running = true;
    more = true;
    lastT = performance.now();
    requestAnimationFrame(frame);
  }

  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }

  function start() {
    bg.appendChild(canvas);
    resize();
    bg.classList.add('has-code');
    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(resize, 150); });

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var hero = bg.parentNode;
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var p = toLocal(e);
      ptr.x = p.x; ptr.y = p.y;
      if (!ptr.inside) { hist = []; lastX = null; }
      ptr.inside = true;
      wake();
    });
    hero.addEventListener('pointerleave', function () { ptr.inside = false; });
    hero.addEventListener('pointerdown', function (e) { // taps and clicks send a burst
      var p = toLocal(e);
      ripple(p.x, p.y, 0.9);
      setTimeout(function () { ripple(p.x, p.y, 0.6); }, 140);
      wake();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible && wander) wake();
      }).observe(hero);
    }
    if (wander) wake();
  }

  // Wait for the mono font so the canvas doesn't draw in a fallback face.
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('16px "IBM Plex Mono"'),
      document.fonts.load('italic 16px "IBM Plex Mono"'),
      document.fonts.load('500 16px "IBM Plex Mono"')
    ]).then(start, start);
  } else {
    start();
  }
})();
