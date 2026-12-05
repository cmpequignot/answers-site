// RE:in_coding hero background: traceback-style code drawn into a canvas,
// in the spirit of the Sample 3 artwork but in the hero's green, with traces
// of pink (filenames) and cyan (errors). Layout is random per visit but stays
// put on resize.
(function () {
  var bg = document.querySelector('.ric-hero__bg');
  if (!bg || !document.createElement('canvas').getContext) return;

  var GREEN = '#7dff9a', PINK = '#ff6ec7', CYAN = '#63e6ff';
  var BASE_ALPHA = 0.065; // how bright the code sits with no light on it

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

  var canvas = document.createElement('canvas');
  canvas.className = 'ric-hero__code';
  var ctx = canvas.getContext('2d');

  function runsOf(line) { return typeof line === 'string' ? [[line, GREEN]] : line; }

  function draw() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = bg.offsetWidth, h = bg.offsetHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var r = rng();

    // Staggered columns of traceback (one on narrow screens), repeated down
    // the full height.
    var size = Math.max(12, Math.min(16, w / 80));
    var lh = size * 1.7;
    ctx.font = size + 'px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'top';
    ctx.shadowBlur = size * 0.6;
    ctx.globalAlpha = BASE_ALPHA;
    var cols = w < 720 ? [[-size * 2, 0]] : [[-size * 2, 0], [w * 0.5, 11]];
    cols.forEach(function (col) {
      var x0 = col[0] + r() * size * 3, start = col[1] + ((r() * CODE.length) | 0);
      for (var y = -r() * lh * 3, i = start; y < h; y += lh, i++) {
        var x = x0;
        runsOf(CODE[i % CODE.length]).forEach(function (run) {
          ctx.fillStyle = ctx.shadowColor = run[1];
          ctx.fillText(run[0], x, y);
          x += ctx.measureText(run[0]).width;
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
      ctx.font = (big ? '500 ' : 'italic 400 ') + ps + 'px "IBM Plex Mono", monospace';
      ctx.fillStyle = ctx.shadowColor = colour;
      for (var e = 0; e < echoes; e++) {
        ctx.save();
        ctx.globalAlpha = BASE_ALPHA * (e ? 0.75 : 1.25);
        ctx.translate(px + e * ps * (0.15 + r() * 0.3), py + e * ps * (0.35 + r() * 0.3));
        ctx.rotate(rot + (r() - 0.5) * 0.08 * e);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
  }

  function start() {
    bg.appendChild(canvas);
    draw();
    bg.classList.add('has-code');
    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(draw, 150); });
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
