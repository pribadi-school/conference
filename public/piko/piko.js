/* Piko, the PDSC mascot. Self-contained companion: script src="/piko/piko.js" defer data-role="participant|speaker|admin" */
(function () {
  if (window.__piko) return; window.__piko = true;
  // folder that holds this file; the pictures are looked up in img/ next to it
  var BASE = ((document.currentScript && document.currentScript.src) || '').replace(/[?#].*$/, '').replace(/[^\/]*$/, '');
  var ME = document.currentScript, ROLE = ME && ME.getAttribute('data-role');
  var IMG = { open: "", closed: "", happy: "" }, ATLAS = {"walk": BASE + "img/walk.webp", "groom": BASE + "img/groom.webp", "stretch": BASE + "img/stretch.webp", "roll": BASE + "img/roll.webp", "tail": BASE + "img/tail.webp", "sleep": BASE + "img/sleep.webp", "eat": BASE + "img/eat.webp", "drag": BASE + "img/drag.webp", "paw": BASE + "img/paw.webp"}, ANIM = {"SPR":{"walk":{"fw":261,"fh":177,"k":0.85,"cx":130,"cols":6},"groom":{"fw":335,"fh":341,"k":0.5,"cx":150,"cols":6},"stretch":{"fw":489,"fh":300,"k":0.49,"cx":225,"cols":6},"roll":{"fw":328,"fh":159,"k":0.6222,"cx":164,"cols":3},"tail":{"fw":296,"fh":243,"k":0.6784,"cx":168.0,"cols":8},"sleep":{"fw":313,"fh":274,"k":0.6222,"cx":129,"cols":3},"eat":{"fw":358,"fh":276,"k":0.6222,"cx":134,"cols":3},"drag":{"fw":292,"fh":377,"k":0.6222,"cx":146,"cols":3},"paw":{"fw":265,"fh":281,"k":0.6222,"cx":124,"cols":3}},"TRACKS":{"groom":["groom",[[0,300,0],[1,260,0],[2,320,0],[3,380,0],[2,300,0],[3,380,0],[2,300,0],[4,260,0],[5,350,0]]],"stretch":["stretch",[[0,300,0],[1,300,0],[2,380,0],[3,1100,0],[2,250,0],[1,250,0],[4,300,0],[5,450,0]]],"roll":["roll",[[0,450,0],[1,260,0],[2,300,0],[3,650,0],[2,260,0],[3,550,0],[4,320,0],[5,800,0]]],"tail":["tail",[[0,84,0],[1,84,0],[2,84,0],[3,84,0],[4,84,0],[5,84,0],[6,84,0],[7,84,0],[8,84,0],[9,84,0],[10,84,0],[11,84,0],[12,84,0],[13,84,0],[14,84,0],[15,84,0],[16,84,0],[17,84,0],[18,84,0],[19,84,0],[20,84,0],[21,84,0],[22,84,0],[23,84,0],[24,84,0],[25,84,0],[26,84,0],[27,84,0],[28,84,0],[29,84,0],[30,84,0],[31,84,0],[32,84,0],[33,84,0],[34,84,0],[35,84,0],[36,84,0],[37,84,0],[38,84,0],[39,84,0],[40,84,0],[41,84,0],[42,84,0],[43,84,0],[44,84,0],[45,84,0],[46,84,0],[47,84,0],[48,84,0],[49,84,0],[50,84,0],[51,84,0],[52,84,0],[53,84,0],[54,84,0],[55,84,0],[56,84,0],[57,84,0],[58,84,0],[59,84,0],[60,84,0],[61,84,0]]],"eat":["eat",[[0,800,0],[1,450,0],[2,420,0],[1,240,0],[2,420,0],[1,240,0],[2,520,0],[3,700,0],[4,650,0],[3,300,0],[5,900,0]]],"sleepIn":["sleep",[[0,700,0],[1,900,0],[2,600,0]]],"sleepLoop":["sleep",[[3,4000,0]]],"wake":["sleep",[[1,650,0],[0,350,0]]],"land":["drag",[[3,130,0],[4,380,0],[5,500,0]]],"knead":["paw",[[1,320,0],[3,320,0],[1,320,0],[3,320,0],[1,320,0],[3,320,0],[4,800,0],[5,600,0]]],"wave":["paw",[[1,520,0],[0,220,0],[3,520,0],[0,200,0]]],"smile":["paw",[[2,220,0],[4,1300,0],[2,200,0]]]}};
  /* sprite strips of 6 frames: frame width and height, on-screen scale, and the x that sits over Piko's middle */
  var SPR = ANIM.SPR, TRACKS = ANIM.TRACKS;
  /* [frame, milliseconds] */

  var WN = 6;
  var W = 690, H = 795, PAD = 60;
  var EYES = [[454, 224, 31, 27], [552, 186, 23, 27]];
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ss(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function start() {
    var t0 = document.title || '';
    var role = ROLE || (/speaker/i.test(t0) ? 'speaker' : /admin/i.test(t0) ? 'admin' : 'participant');
    var LINES = ['😺', '❤️', '✨', '🐾', '🎉'], HELLO = '👋';

    var css = document.createElement('style');
    css.textContent =
      '#piko{position:fixed;left:0;top:0;z-index:39;pointer-events:none;will-change:transform;font-family:"Plus Jakarta Sans",system-ui,sans-serif}' +
      '#piko .pk-body{position:absolute;inset:0;transform-origin:50% 96%}' +
      '#piko canvas,#piko img{position:absolute;pointer-events:none;filter:drop-shadow(0 8px 10px rgba(6,17,42,.20)) drop-shadow(0 0 1px rgba(6,17,42,.28))}' +
      '#piko .pk-spr{position:absolute;bottom:0;display:none;background-repeat:no-repeat;pointer-events:none;filter:drop-shadow(0 8px 10px rgba(6,17,42,.20)) drop-shadow(0 0 1px rgba(6,17,42,.28))}' +
      '#piko .pk-spr.pk-br{transform-origin:50% 100%;animation:pk-br 3.2s ease-in-out infinite}@keyframes pk-br{50%{transform:scale(1.008,1.035)}}' +
      '#piko .pk-hit{position:absolute;inset:0;border:0;padding:0;margin:0;background:transparent;pointer-events:auto;cursor:grab;touch-action:none}' +
      '#piko.drag .pk-hit{cursor:grabbing}' +
      '#piko .pk-x{position:absolute;right:-4px;top:12%;width:28px;height:28px;border-radius:50%;border:1px solid #DCE5F4;background:#fff;color:#5A6E93;font:700 16px/1 system-ui;cursor:pointer;pointer-events:none;opacity:0;transition:opacity .25s;box-shadow:0 4px 12px rgba(6,17,42,.15)}' +
      '#piko.near .pk-x,#piko .pk-x:focus-visible{opacity:1;pointer-events:auto}' +
      '#piko .pk-b{box-sizing:border-box;position:absolute;bottom:101%;width:max-content;max-width:210px;background:#fff;color:#0A1F4A;border:2px solid #9FC3EE;border-radius:20px;padding:10px 14px;font-size:22px;font-weight:700;line-height:1.25;text-align:center;box-shadow:0 10px 24px rgba(6,17,42,.14);opacity:0;transform:translateY(8px) scale(.9);transition:opacity .3s,transform .35s cubic-bezier(.3,1.6,.5,1)}' +
      '#piko .pk-b.on{opacity:1;transform:none}' +
      '#piko .pk-b i,#piko .pk-b u{position:absolute;border:2px solid #9FC3EE;background:#fff;border-radius:50%;text-decoration:none}' +
      '#piko .pk-b i{width:9px;height:9px;bottom:-12px;left:50%}#piko .pk-b u{width:5px;height:5px;bottom:-21px;left:calc(50% + 9px)}' +
      '#piko .pk-m{box-sizing:border-box;position:absolute;bottom:101%;display:grid;grid-template-columns:repeat(4,38px);gap:6px;padding:6px;background:#fff;border:2px solid #9FC3EE;border-radius:24px;box-shadow:0 10px 24px rgba(6,17,42,.16);opacity:0;visibility:hidden;pointer-events:none;transform:translateY(8px) scale(.92);transition:opacity .2s,transform .25s cubic-bezier(.3,1.6,.5,1),visibility 0s .2s}' +
      '#piko .pk-m.on{opacity:1;visibility:visible;pointer-events:auto;transform:none;transition:opacity .2s,transform .25s cubic-bezier(.3,1.6,.5,1)}#piko .pk-m.on~.pk-b{opacity:0}' +
      '#piko .pk-m button{width:38px;height:38px;flex:0 0 38px;border:0;padding:0;border-radius:50%;background:#EEF4FD;font:20px/38px system-ui,sans-serif;cursor:pointer;transition:transform .15s,background .15s}#piko .pk-m button:hover,#piko .pk-m button:focus-visible{background:#D5E6FB;transform:translateY(-3px) scale(1.08)}' +
      '.pk-dots{display:inline-flex;gap:7px;padding:3px 6px}.pk-dots s{width:9px;height:9px;border-radius:50%;background:#123A78;animation:pkd 1s infinite ease-in-out}.pk-dots s:nth-child(2){animation-delay:.15s}.pk-dots s:nth-child(3){animation-delay:.3s}' +
      '@keyframes pkd{0%,60%,100%{transform:none;opacity:.45}30%{transform:translateY(-5px);opacity:1}}' +
      '.pk-fx{position:fixed;z-index:39;pointer-events:none;font:800 16px system-ui;animation:pkf 1.5s ease-out forwards}' +
      '@keyframes pkf{0%{opacity:0;transform:translate(0,0) scale(.5)}20%{opacity:1}100%{opacity:0;transform:translate(var(--dx),-70px) scale(1.15)}}' +
      '#piko-show{position:fixed;right:14px;bottom:14px;z-index:39;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid #DCE5F4;background:#fff;color:#0A1F4A;font:20px system-ui,sans-serif;box-shadow:0 8px 20px rgba(6,17,42,.18);cursor:pointer}';
    document.head.appendChild(css);

    var root = document.createElement('div'); root.id = 'piko';
    root.innerHTML = '<div class="pk-body"></div><button type="button" class="pk-hit" aria-label="Piko, the PDSC mascot. Press to say hello."></button><button type="button" class="pk-x" aria-label="Hide Piko" title="Hide Piko">×</button><div class="pk-m" role="group" aria-label="Things Piko can do"></div><div class="pk-b" aria-hidden="true"></div>';
    var body = root.querySelector('.pk-body'), hit = root.querySelector('.pk-hit'), xbtn = root.querySelector('.pk-x'), bub = root.querySelector('.pk-b');
    var layers = {}, shown = null, frame = 0, idleF = 0, nextIdle = 0, turnNo = 0;
    var loaded = {};
    Object.keys(SPR).forEach(function (name) { var d = document.createElement('div'); d.className = 'pk-spr'; d.setAttribute('data-s', name); layers[name] = d; });
    function load(name) {
      if (loaded[name] !== undefined) return;
      loaded[name] = false; var im = new Image();
      im.onload = function () { layers[name].style.backgroundImage = 'url("' + ATLAS[name] + '")'; loaded[name] = true; };
      im.onerror = function () { loaded[name] = undefined; }; im.src = ATLAS[name];
    }
    load('paw'); setTimeout(function () { Object.keys(SPR).forEach(load); }, 600);
    function pose(name, f, big) {
      if (name && !loaded[name]) { load(name); name = null; }
      if (!name) { if (loaded.paw) { name = 'paw'; f = idleF; } else f = 0; }
      if (name === shown && f === frame) return;
      var swap = name !== shown || big;
      if (name !== shown) { Object.keys(layers).forEach(function (n) { layers[n].style.display = n === name ? 'block' : 'none'; }); var el = canvas || fallback; if (el) el.style.opacity = name ? '0' : '1'; }
      shown = name; frame = f;
      if (!name) return;
      var a = SPR[name], k = a.k * w / 150, d = layers[name];
      d.style.backgroundPosition = (-(f % a.cols) * a.fw * k) + 'px ' + (-Math.floor(f / a.cols) * a.fh * k) + 'px';
      d.classList.toggle('pk-br', !still && (name === 'sleep' && f === 3) || (name === 'paw' && f === 0));
    }
    function sizeSprites() {
      Object.keys(SPR).forEach(function (n) { var a = SPR[n], k = a.k * w / 150, d = layers[n]; d.style.width = (a.fw * k) + 'px'; d.style.height = (a.fh * k) + 'px'; d.style.left = (w / 2 - a.cx * k) + 'px'; d.style.backgroundSize = (a.fw * a.cols * k) + 'px auto'; });
      var keep = shown, f = frame; shown = null; frame = -1; pose(keep, f < 0 ? 0 : f);
    }
    var show = document.createElement('button'); show.id = 'piko-show'; show.type = 'button'; show.textContent = '🐾'; show.setAttribute('aria-label', 'Show Piko'); show.title = 'Show Piko';

    var w = 150, h = 173, x = 0, y = 0, vx = 0, vy = 0, falling = false;
    function floor() { return innerHeight - h - 6; }
    var saved = parseFloat(store('piko-pos'));
    var canvas, gl, fallback;
    function size() {
      w = innerWidth < 700 ? 80 : 150; h = w * H / W;
      root.style.width = w + 'px'; root.style.height = h + 'px';
      var el = canvas || fallback, k = w / W;
      if (el) {
        var p = canvas ? PAD : 0;
        el.style.left = (-p * k) + 'px'; el.style.top = (-p * k) + 'px';
        el.style.width = ((W + 2 * p) * k) + 'px'; el.style.height = ((H + 2 * p) * k) + 'px';
        if (canvas) { var d = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round((W + 2 * p) * k * d); canvas.height = Math.round((H + 2 * p) * k * d); }
      }
      sizeSprites();
      x = clamp(x, 4, innerWidth - w - 4); if (!falling && !drag) y = floor();
    }

    /* ---------- WebGL mesh so one picture can breathe, turn, swish and blink ---------- */
    var NX = 34, NY = 40, base = [], pos, posBuf, uLook, uBlink, uHappy, nIdx, ready = false;
    function initGL() {
      var c = document.createElement('canvas');
      var g = c.getContext('webgl', { premultipliedAlpha: true, alpha: true });
      if (!g) return false;
      function sh(type, src) { var s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null; }
      var vs = sh(g.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 t;varying vec2 v;void main(){v=t;gl_Position=vec4((p.x+' + PAD + '.0)/' + (W + 2 * PAD) + '.0*2.0-1.0,1.0-(p.y+' + PAD + '.0)/' + (H + 2 * PAD) + '.0*2.0,0,1);}');
      var eye = function (e) { return 'k=1.0-smoothstep(0.35,0.95,length((q-vec2(' + e[0] + '.0,' + e[1] + '.0))/vec2(' + e[2] + '.0,' + e[3] + '.0)));o+=look*k;'; };
      var fs = sh(g.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform sampler2D a,b,c;uniform vec2 look;uniform float blink,happy;void main(){vec2 q=v*vec2(' + W + '.0,' + H + '.0);vec2 o=vec2(0.0);float k;' + eye(EYES[0]) + eye(EYES[1]) + 'vec4 col=texture2D(a,v-o/vec2(' + W + '.0,' + H + '.0));col=mix(col,texture2D(b,v),blink);gl_FragColor=mix(col,texture2D(c,v),happy);}');
      if (!vs || !fs) return false;
      var pr = g.createProgram(); g.attachShader(pr, vs); g.attachShader(pr, fs); g.linkProgram(pr);
      if (!g.getProgramParameter(pr, g.LINK_STATUS)) return false;
      g.useProgram(pr);
      var tex = [], idx = [], i, j;
      for (j = 0; j <= NY; j++) for (i = 0; i <= NX; i++) { base.push([i / NX * W, j / NY * H]); tex.push(i / NX, j / NY); }
      for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { var n = j * (NX + 1) + i; idx.push(n, n + 1, n + NX + 1, n + 1, n + NX + 2, n + NX + 1); }
      nIdx = idx.length; pos = new Float32Array(base.length * 2);
      function attr(name, data, usage) { var b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, usage); var l = g.getAttribLocation(pr, name); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); return b; }
      attr('t', new Float32Array(tex), g.STATIC_DRAW); posBuf = attr('p', pos, g.DYNAMIC_DRAW);
      var ib = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
      uLook = g.getUniformLocation(pr, 'look'); uBlink = g.getUniformLocation(pr, 'blink'); uHappy = g.getUniformLocation(pr, 'happy');
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      var left = 3;
      ['open', 'closed', 'happy'].forEach(function (key, unit) {
        var im = new Image(); im.onload = function () {
          var t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t);
          g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
          [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T].forEach(function (p) { g.texParameteri(g.TEXTURE_2D, p, g.CLAMP_TO_EDGE); });
          g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
          g.uniform1i(g.getUniformLocation(pr, 'abc'[unit]), unit);
          if (--left === 0) ready = true;
        }; im.src = IMG[key];
      });
      canvas = c; gl = g; return true;
    }
    /* every pose is a drawn frame; the old warped picture is no longer used */
    Object.keys(layers).forEach(function (n) { body.appendChild(layers[n]); });

    /* ---------- state ---------- */
    var mouse = { x: innerWidth / 2, y: innerHeight / 2, t: 0 }, drag = null;
    var lookX = 0, lookY = 0, flip = 1, flipT = 1, lastFlip = 0, sq = 0, sqv = 0, hop = 0, hopv = 0;
    var blinkAt = 2000, blink = 0, earAt = 5000, ear = 0, earSide = 0, happyUntil = 0, happy = 0, sleep = 0, sleeping = false, lastAct = 0, pet = 0, lastZ = 0, bubTimer = 0, lineNo = 0, now = 0;
    var IDLE = 180000, swayAt = 0, menuTimer = 0, napUntil = 0, teaseRun = 0, trip = null, nextMove = 0, near = false, act = null, plan = null, arrivals = 0;
    var tease = false, leap = null, swatAt = 0, pounceAt = 0, flickUntil = 0, pokes = [], typingUntil = 0, typeSaid = -1e9, typeEl = null, holdTimer = 0, lastType = 'mouse';

    function say(text, ms) { clearTimeout(bubTimer); bub.innerHTML = '<i></i><u></u><span></span>'; bub.querySelector('span').textContent = text; bub.classList.add('on'); bubTimer = setTimeout(function () { bub.classList.remove('on'); }, ms || 3600); }
    function think() { clearTimeout(bubTimer); bub.innerHTML = '<i></i><u></u><span class="pk-dots"><s></s><s></s><s></s></span>'; bub.classList.add('on'); bubTimer = setTimeout(function () { say('✨', 1800); }, 1500); }
    function fx(ch, color) { var e = document.createElement('span'); e.className = 'pk-fx'; e.textContent = ch; e.style.color = color; e.style.left = (x + w * (flipT > 0 ? .68 : .28) + (Math.random() * 30 - 15)) + 'px'; e.style.top = (y + h * .1) + 'px'; e.style.setProperty('--dx', (Math.random() * 40 - 20) + 'px'); document.body.appendChild(e); setTimeout(function () { e.remove(); }, 1600); }
    function cheer() { happyUntil = now + 1700; if (!still) { fx('♥', '#E5486B'); setTimeout(function () { fx('♥', '#F08AA0'); }, 220); setTimeout(function () { fx('♥', '#E2B95C'); }, 440); } }
    function edgeGap() { return w * .4 + 4; }
    function half(name) { var p = SPR[name], k = p.k * w / 150; return Math.max(p.cx, p.fw - p.cx) * k; }
    function startAct(name) {
      var atlas = TRACKS[name][0];
      if (still || trip || drag || falling || root.style.display === 'none') return;
      if (sleeping && name !== 'sleepIn' && name !== 'sleepLoop') return;
      load(atlas); if (!loaded[atlas]) return;
      // step in from the edge far enough for the whole picture
      x = clamp(x, Math.max(4, half(atlas) - w / 2), Math.max(4, innerWidth - w / 2 - half(atlas)));
      flip = flipT; sq = sqv = 0; act = { name: name, atlas: atlas, i: -1, until: 0 }; step(performance.now());
    }
    function step(t) {
      var track = TRACKS[act.name][1];
      if (++act.i >= track.length) {
        var done = act.name; act = null;
        if (sleeping && (done === 'sleepIn' || done === 'sleepLoop')) { startAct('sleepLoop'); if (act) return; }
        pose(null, 0); sqv += .8; return;
      }
      var k = track[act.i]; act.until = t + k[1]; pose(act.atlas, k[0], k[2]); if (k[2]) sqv += 1.2;
    }
    function stopAct() { if (!act) return; act = null; pose(null, 0); sqv += 1.1; }
    function doze() { plan = null; sleeping = true; say('💤', 2500); stopAct(); startAct('sleepIn'); }
    function wake() { lastAct = performance.now(); if (lastAct < napUntil) return; if (sleeping) { sleeping = false; say('🥱', 1800); act = null; startAct('wake'); if (!act) pose(null, 0); } }

    function place() {
      root.style.transform = 'translate3d(' + x + 'px,' + (y - hop) + 'px,0)';
      var r = drag && drag.moved ? clamp(vx * .9, -18, 18) : leap ? -13 * flipT : 0;
      body.style.transform = 'rotate(' + r + 'deg) scale(' + (flip * (1 + sq * .5)) + ',' + (1 - sq) + ')';
      hit.style.clipPath = 'polygon(' + [[260,100],[340,110],[500,15],[565,40],[585,120],[655,200],[680,330],[680,500],[625,600],[665,690],[650,765],[420,790],[150,775],[20,725],[10,640],[100,540],[190,520],[190,390],[300,300],[260,180]].map(function (p) { var px = p[0] / W * 100; return (flipT < 0 ? 100 - px : px) + '% ' + (p[1] / H * 100) + '%'; }).join(',') + ')';
      var mid = x + w / 2, bw = bub.offsetWidth || 60, shift = clamp(mid - bw / 2, 8, innerWidth - bw - 8) - x;
      bub.style.left = shift + 'px';
    }

    function draw(t) {
      if (!gl || !ready) return;
      var br = still ? 0 : Math.sin(t / (sleeping ? 1100 : 620)), flick = t < flickUntil, tail = still ? 0 : Math.sin(t / (flick ? 65 : happy > .5 ? 170 : sleeping ? 1500 : 520));
      var ang = lookX * .075 + sleep * .09, hx = lookX * 9, hy = lookY * 7 + sleep * 16 - br * 2.6 - (t < typingUntil && !still ? Math.abs(Math.sin(t / 95)) * 7 : 0);
      if (happy > .01 && !still) ang += Math.sin(t / 130) * .025 * happy;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      for (var i = 0; i < base.length; i++) {
        var bx = base[i][0], by = base[i][1], px = bx, py = by;
        var cw = Math.max(0, 1 - Math.hypot(bx - 430, by - 470) / 230); cw = cw * cw * (3 - 2 * cw);
        px += (bx - 430) * .022 * br * cw; py += (by - 520) * .016 * br * cw;
        var tw = ss(330, 60, bx) * ss(470, 580, by);
        py -= (tail * .5 + .5) * (flick ? 62 : 26) * tw * tw; px += tail * (flick ? 20 : 7) * tw;
        if (ear > .001) {
          var ex = earSide ? 535 : 305, ey = earSide ? 150 : 215, tx = earSide ? 525 : 300, ty = earSide ? 55 : 120;
          var ew = Math.max(0, 1 - Math.hypot(bx - tx, by - ty) / 110);
          if (ew > 0) { var ea = (earSide ? 1 : -1) * ear * .2 * Math.min(1, ew * 1.6), c2 = Math.cos(ea), s2 = Math.sin(ea), ax = px - ex, ay = py - ey; px = ex + ax * c2 - ay * s2; py = ey + ax * s2 + ay * c2; }
        }
        var hw = ss(420, 250, by);
        if (hw > 0) { var rx = px - 455, ry = py - 350; px += (455 + rx * ca - ry * sa + hx - px) * hw; py += (350 + rx * sa + ry * ca + hy - py) * hw; }
        pos[i * 2] = px; pos[i * 2 + 1] = py;
      }
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
      gl.uniform2f(uLook, lookX * 4.5 * flipT / Math.abs(flipT), lookY * 3.5);
      gl.uniform1f(uBlink, Math.max(blink, sleep)); gl.uniform1f(uHappy, happy);
      gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
    }

    var prev = 0;
    function loop(t) {
      var dt = Math.min(.05, (t - prev) / 1000 || .016); prev = t; now = t;
      if (!root.isConnected) return requestAnimationFrame(loop);
      if (tease && !drag && !falling) {
        if (t - mouse.t > 30000) setTease(false);
        else {
          var gap = mouse.x - (x + w / 2);
          if (leap) {
            x = clamp(x + leap.vx * dt, 4, innerWidth - w - 4); pose('walk', 3);
            if (hop <= 0 && t > leap.t0 + 150) { leap = null; swatAt = t; pounceAt = t + 1700; say('🐾', 900); }
          } else if (swatAt && t - swatAt < 620) {
            var sw = t - swatAt; pose('groom', sw < 170 ? 1 : sw < 330 ? 4 : sw < 480 ? 1 : 4, false);
          } else if (Math.abs(gap) > w * .9) {
            swatAt = 0; flipT = gap > 0 ? 1 : -1; flip = flipT;
            var stride = 330 * w / 150 * dt; x = clamp(x + (gap > 0 ? stride : -stride), 4, innerWidth - w - 4);
            teaseRun = (teaseRun || 0) + stride; pose('walk', Math.floor(teaseRun / (19 * w / 150)) % WN);
          } else {
            swatAt = 0;
            if (Math.abs(gap) > 20) { flipT = gap > 0 ? 1 : -1; flip = flipT; }
            if (t > pounceAt && t - mouse.t > 260) { leap = { t0: t, vx: gap / .75 }; hop = 0.1; hopv = 560; pose('walk', 3); }
            else pose(null, 0);
          }
        }
      }
      /* a new spot every 10 seconds */
      var ae = document.activeElement, busy = tease || act || drag || falling || sleeping || still || near || root.style.display === 'none' || (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName));
      if (!nextMove) nextMove = t + 45000;
      if (!trip && t >= nextMove) {
        if (busy || t - lastAct > IDLE - 2000) nextMove = t + 1500;
        else {
          var edge = edgeGap(), max = Math.max(edge, innerWidth - w - edge), to = edge, n = 0;
          do { to = edge + Math.random() * (max - edge); } while (Math.abs(to - x) < Math.min(innerWidth * .3, (max - edge) / 2) && ++n < 12);
          trip = { from: x, to: to, t0: t, dur: Math.max(600, Math.abs(to - x) / (200 * w / 150) * 1000) };
          flipT = to > x ? 1 : -1; flip = flipT; lastFlip = t; hop = hopv = 0; sq = sqv = 0; plan = null;
          pose('walk', 0);
        }
      }
      if (trip) {
        if (drag || falling) trip = null;
        else {
          var q = clamp((t - trip.t0) / trip.dur, 0, 1);
          x = trip.from + (trip.to - trip.from) * q;
          var f = Math.floor(Math.abs(x - trip.from) / (17 * w / 150)) % WN;
          pose('walk', f);
          if (q >= 1) {
            trip = null; nextMove = t + 45000; sqv += 1.3; pose(null, 0); store('piko-pos', String(x / innerWidth));
            /* take turns: groom after a short sit, or stretch on arrival */
            var turn = ['groom', 'stretch', 'roll'][arrivals++ % 3]; plan = { name: turn, at: t + (turn === 'stretch' ? 150 : 2000) };
          }
        }
      }
      if (drag && drag.moved && !still) { if (Math.abs(vx) > 7) swayAt = t; pose('drag', 0); if (t - swayAt < 320) pose('drag', 1); }
      else if (falling && loaded.drag && floor() - y > 24) pose('drag', 2);
      else if (!tease && !trip && !act) {
        var bt = t - blinkAt; idleF = still || bt < 0 ? 0 : bt < 70 ? 2 : bt < 190 ? 5 : bt < 260 ? 2 : 0;
        pose(null, 0);
      }
      /* one small thing every 10 to 20 seconds while nobody is touching Piko */
      if (!nextIdle || over || act || trip || drag || falling || sleeping || tease || menu.classList.contains('on')) nextIdle = t + 10000 + Math.random() * 10000;
      else if (t >= nextIdle) { startAct(['wave', 'groom', 'smile', 'stretch', 'wave', 'roll'][turnNo++ % 6]); nextIdle = t + 10000 + Math.random() * 10000; }
      if (menu.classList.contains('on')) { if (tease) closeMenu(); else nextMove = Math.max(nextMove, t + 4000); }
      if (plan && t >= plan.at) { var next = plan.name; plan = null; startAct(next); }
      if (act && t >= act.until) step(t);
      if (sleeping && !act && !drag && !falling && !trip) startAct('sleepLoop');
      /* face the side the cursor is on */
      var cx = x + w / 2, dx = mouse.x - cx;
      if (!tease && !drag && !sleeping && !trip && !act && t - lastFlip > 900 && ((flipT > 0 && dx < -w * .9) || (flipT < 0 && dx > w * .9))) { flipT = -flipT; lastFlip = t; }
      flip += (flipT - flip) * Math.min(1, dt * 14);
      if (t < typingUntil && typeEl && typeEl.isConnected) { var tr = typeEl.getBoundingClientRect(); mouse.x = tr.left + Math.min(tr.width / 2, 200); mouse.y = tr.top + tr.height / 2; }
      var lx = sleeping ? 0 : clamp((mouse.x - cx) * flipT / 420, -.55, 1), ly = sleeping ? 0 : clamp((mouse.y - (y + h * .28)) / 380, -.8, 1);
      lookX += (lx - lookX) * Math.min(1, dt * 5); lookY += (ly - lookY) * Math.min(1, dt * 5);
      if (over || tease || drag || falling || menu.classList.contains('on')) lastAct = t;
      if (!tease && !sleeping && !drag && !falling && !trip && !act && t - lastAct > IDLE) { doze(); }
      sleep += ((sleeping ? 1 : 0) - sleep) * Math.min(1, dt * 3);
      if (sleeping && !still && t - lastZ > 1500) { lastZ = t; fx('z', '#2F6FC4'); }
      happy += ((t < happyUntil ? 1 : 0) - happy) * Math.min(1, dt * 10);
      pet *= Math.pow(.35, dt);
      if (!still) {
        if (t > blinkAt) { blink = 1; if (t > blinkAt + 130) { blink = 0; blinkAt = t + (Math.random() < .2 ? 230 : 2400 + Math.random() * 3600); } }
        if (t > earAt) { var p = (t - earAt) / 380; ear = p < 1 ? Math.abs(Math.sin(p * Math.PI * 2)) : 0; if (p >= 1) { earAt = t + 4000 + Math.random() * 7000; earSide = Math.random() < .5 ? 0 : 1; } }
      }
      sqv += (-sq * 190 - sqv * 13) * dt; sq += sqv * dt * .9;
      if (!trip && (hop > 0 || hopv > 0)) { hopv -= 1500 * dt; hop += hopv * dt; if (hop <= 0) { hop = 0; hopv = 0; sqv += 2.4; } }
      if (falling) {
        vy += 2400 * dt; y += vy * dt; x = clamp(x + vx * 60 * dt, 4, innerWidth - w - 4); vx *= .96;
        if (y >= floor()) { y = floor(); if (vy > 520) { vy = -vy * .28; sqv += 3.4; } else { falling = false; vy = 0; vx = 0; sqv += 1.6; store('piko-pos', String(x / innerWidth)); startAct('land'); } }
      }
      place(); draw(t);
      requestAnimationFrame(loop);
    }

    /* ---------- interaction ---------- */
    document.addEventListener('pointermove', function (e) {
      var mx = mouse.x, my = mouse.y; mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = performance.now();
      var r = { in: e.clientX > x - 30 && e.clientX < x + w + 30 && e.clientY > y - 30 && e.clientY < y + h + 10 };
      near = r.in; root.classList.toggle('near', r.in && !drag);
      if (e.pointerType !== 'mouse') near = false;
      if (drag) return;
      if (e.target === hit && e.pointerType === 'mouse' && mouse.y < y + h * .5) { pet += Math.min(40, Math.hypot(mouse.x - mx, mouse.y - my)); if (pet > 230 && now > happyUntil) { pet = 0; stopAct(); cheer(); say('😻', 2200); } }
    }, { passive: true });
    // only Piko himself wakes him: pointing at him, tapping him or tabbing to him
    var over = false;
    hit.addEventListener('pointerenter', function () { var awake = !sleeping; over = true; wake(); if (awake && !act && !trip && !drag && !falling) startAct('wave'); });
    hit.addEventListener('pointerleave', function () { over = false; lastAct = performance.now(); });
    hit.addEventListener('focus', wake);

    hit.addEventListener('pointerdown', function (e) { if (trip) { trip = null; pose(null, 0); } stopAct(); plan = null; lastType = e.pointerType; if (e.button === 2) return; leap = null; drag = { dx: e.clientX - x, dy: e.clientY - y, sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId };
      var u = (e.clientX - x) / w, v = (e.clientY - y) / h; if (flipT < 0) u = 1 - u;
      drag.tail = u < .4 && v > .64; var head = !drag.tail && v < .46;
      napUntil = 0; wake(); closeMenu();
      clearTimeout(holdTimer); if (head) holdTimer = setTimeout(startPet, 380); try { hit.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
    hit.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < (drag.petting ? 45 : 7)) return;
      clearTimeout(holdTimer); if (drag.petting) { drag.petting = false; clearInterval(drag.hearts); happyUntil = 0; }
      if (!drag.moved) { closeMenu(); drag.moved = true; falling = false; hop = hopv = 0; root.classList.add('drag'); say('🙀', 1500); }
      var nx = clamp(e.clientX - drag.dx, 4, innerWidth - w - 4), ny = clamp(e.clientY - drag.dy, 4, floor());
      vx = nx - x; x = nx; y = ny;
    });
    function end() {
      nextMove = performance.now() + 10000;
      clearTimeout(holdTimer);
      if (!drag) return; var moved = drag.moved, petted = drag.petting, tail = drag.tail; clearInterval(drag.hearts); drag = null; root.classList.remove('drag');
      if (petted) { happyUntil = performance.now() + 900; stopAct(); say('🥰', 1800); return; }
      if (!moved && tail) { pokeTail(); return; }
      if (moved) { if (still) { y = floor(); vx = 0; store('piko-pos', String(x / innerWidth)); } else { falling = true; vy = 0; vx *= .5; } }
      else if (tease) { setTease(false); }
      else { wake(); if (lastType === 'touch') openMenu(4500); if (!still && hop === 0) { hopv = 330; sqv -= 2; } cheer(); say(lineNo === 0 ? HELLO : LINES[(lineNo - 1) % LINES.length]); lineNo++; }
    }
    function startPet() {
      if (!drag || drag.moved) return;
      closeMenu(); drag.petting = true; wake(); stopAct(); var held = drag; drag = null; startAct('knead'); drag = held; happyUntil = 1e12; say('😻', 2400); fx('♥', '#E5486B');
      drag.hearts = setInterval(function () { fx('♥', Math.random() < .5 ? '#E5486B' : '#F08AA0'); }, 420);
    }
    function pokeTail() {
      var t = performance.now(); wake(); stopAct(); happyUntil = 0; flickUntil = t + 1300;
      pokes = pokes.filter(function (p) { return t - p < 4000; }); pokes.push(t);
      if (pokes.length >= 3) { pokes = []; say('🙄', 1600); nextMove = t + 500; near = false; } else { say('😾', 1400); startAct('tail'); }
    }
    function setTease(v) {
      tease = v; leap = null; swatAt = 0; trip = null; plan = null; stopAct(); pose(null, 0); hop = hopv = 0; mouse.t = performance.now(); pounceAt = mouse.t + 700;
      nextMove = mouse.t + 10000; say(v ? '🧶' : '😺', 1600);
    }
    hit.addEventListener('contextmenu', function (e) { e.preventDefault(); clearTimeout(holdTimer); if (lastType !== 'mouse' || still) return; drag = null; setTease(!tease); });
    document.addEventListener('keydown', function (e) {
      var el = e.target; if (!el || !/^(INPUT|TEXTAREA)$/.test(el.tagName) || root.style.display === 'none') return;
      if (sleeping) return; var t = performance.now(); if (tease) setTease(false); stopAct(); plan = null; typingUntil = t + 900; typeEl = el;
      if (t - typeSaid > 9000) { typeSaid = t; say('✍️', 1800); earAt = t; }
    }, true);
    var menu = root.querySelector('.pk-m');
    function room() { x = clamp(x, edgeGap(), innerWidth - w - edgeGap()); }
    function settle() { napUntil = 0; wake(); if (tease) setTease(false); stopAct(); trip = null; plan = null; pose(null, 0); nextMove = performance.now() + 10000; }
    var ITEMS = [
      ['❤️', 'Pet', function () { settle(); cheer(); say('😻', 2400); startAct('knead'); }],
      ['🍲', 'Feed', function () { settle(); say('😋', 2000); startAct('eat'); }],
      ['🧶', 'Play', function () { settle(); setTease(true); }],
      ['🌀', 'Roll over', function () { settle(); say('😸', 1600); startAct('roll'); }],
      ['🐾', 'Jump', function () { settle(); hop = 0.1; hopv = 560; sqv -= 2.4; say('✨', 1200); }],
      ['🛁', 'Groom', function () { settle(); startAct('groom'); }],
      ['🧘', 'Stretch', function () { settle(); startAct('stretch'); }],
      ['💤', 'Sleep', function () { settle(); napUntil = performance.now() + 1200; doze(); }]
    ];
    ITEMS.forEach(function (it) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = it[0]; b.title = it[1]; b.setAttribute('aria-label', it[1]);
      b.addEventListener('click', function () { closeMenu(); it[2](); }); menu.appendChild(b);
    });
    function openMenu(ms) {
      if (still || tease || (drag && (drag.moved || drag.petting))) return;
      clearTimeout(menuTimer); if (trip) { trip = null; plan = null; pose(null, 0); } nextMove = performance.now() + 10000; menu.classList.add('on'); near = true;
      var mw = menu.offsetWidth; menu.style.left = (clamp(x + w / 2 - mw / 2, 8, innerWidth - mw - 8) - x) + 'px';
      if (ms) menuTimer = setTimeout(closeMenu, ms);
    }
    function closeMenu() { clearTimeout(menuTimer); menu.classList.remove('on'); }
    function closeSoon() { clearTimeout(menuTimer); menuTimer = setTimeout(function () { closeMenu(); near = false; }, 600); }
    [hit, menu].forEach(function (el) {
      el.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') openMenu(); });
      el.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') closeSoon(); });
    });
    hit.addEventListener('focus', function () { if (hit.matches(':focus-visible')) openMenu(6000); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
    var lastPointerUp = 0;
    hit.addEventListener('pointerup', function () { lastPointerUp = Date.now(); end(); });
    hit.addEventListener('pointercancel', end);
    hit.addEventListener('click', function (e) { if (e.detail === 0 && Date.now() - lastPointerUp > 400) { drag = { moved: false }; end(); } });

    /* react to what the person does on the dashboard */
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button'); if (!b || root.contains(b) || b === show) return;
      var label = (b.textContent || '').trim();
      if (/suggest|generate|write (my|the)|make (my|the|card)/i.test(label)) think();
      else if (/^(save|submit|check in)/i.test(label)) { happyUntil = now + 1400; say('🎉', 2000); }
    });

    function setHidden(v) { store('piko-hidden', v ? '1' : '0'); root.style.display = v ? 'none' : ''; show.style.display = v ? '' : 'none'; }
    xbtn.addEventListener('click', function () { setHidden(true); });
    show.addEventListener('click', function () { setHidden(false); wake(); });

    document.body.appendChild(root); document.body.appendChild(show);
    size(); x = isNaN(saved) ? innerWidth - w - edgeGap() : clamp(saved * innerWidth, 4, innerWidth - w - 4); y = floor();
    if (x > innerWidth / 2) { flip = flipT = -1; mouse.x = 0; }
    setHidden(store('piko-hidden') === '1');
    addEventListener('resize', size);
    lastAct = performance.now();
    place(); requestAnimationFrame(loop);
    setTimeout(function () { say(HELLO, 2200); startAct('wave'); }, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);
})();
