/*
 * Tiny Arcade Kit (TAK) - a zero-dependency micro engine for single-file HTML5 games.
 * MIT License - Copyright (c) 2026 Mboowa Alizaid (Maf6)
 *
 * Everything is one global: window.GameKit. No build step, no assets, no network.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- utils
  var U = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    rand: function (a, b) { if (b === undefined) { b = a; a = 0; } return a + Math.random() * (b - a); },
    randInt: function (a, b) { return Math.floor(U.rand(a, b + 1)); },
    choice: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    dist: function (x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); },
    aabb: function (a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; },
    circleRect: function (cx, cy, r, rect) {
      var nx = U.clamp(cx, rect.x, rect.x + rect.w);
      var ny = U.clamp(cy, rect.y, rect.y + rect.h);
      var dx = cx - nx, dy = cy - ny;
      return dx * dx + dy * dy <= r * r;
    },
    roundRect: function (ctx, x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },
    format: function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  };

  // ---------------------------------------------------------------- input
  function Input(canvas) {
    this.keys = {};
    this._pressed = {};
    this._released = {};
    this.pointer = { x: 0, y: 0, down: false, dx: 0, dy: 0, justDown: false, justUp: false };
    var self = this;

    window.addEventListener('keydown', function (e) {
      if (!self.keys[e.code]) self._pressed[e.code] = true;
      self.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
      self._released[e.code] = true;
    });
    window.addEventListener('blur', function () { self.keys = {}; self.pointer.down = false; });

    function pos(e) {
      var r = canvas.getBoundingClientRect();
      var p = e.touches ? e.touches[0] : e;
      return { x: (p.clientX - r.left) * (canvas.width / r.width), y: (p.clientY - r.top) * (canvas.height / r.height) };
    }
    function down(e) {
      var p = pos(e);
      self.pointer.x = p.x; self.pointer.y = p.y;
      self.pointer.down = true; self.pointer.justDown = true;
      if (e.cancelable) e.preventDefault();
    }
    function move(e) {
      var p = pos(e);
      self.pointer.dx += p.x - self.pointer.x;
      self.pointer.dy += p.y - self.pointer.y;
      self.pointer.x = p.x; self.pointer.y = p.y;
      if (e.cancelable && self.pointer.down) e.preventDefault();
    }
    function up() { self.pointer.down = false; self.pointer.justUp = true; }

    canvas.addEventListener('mousedown', down);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    canvas.addEventListener('touchstart', down, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', up);
    window.addEventListener('touchcancel', up);
  }
  Input.prototype.down = function (code) { return !!this.keys[code]; };
  Input.prototype.pressed = function (code) { return !!this._pressed[code]; };
  Input.prototype.released = function (code) { return !!this._released[code]; };
  Input.prototype.axisX = function () {
    var x = 0;
    if (this.down('ArrowLeft') || this.down('KeyA')) x -= 1;
    if (this.down('ArrowRight') || this.down('KeyD')) x += 1;
    return x;
  };
  Input.prototype.axisY = function () {
    var y = 0;
    if (this.down('ArrowUp') || this.down('KeyW')) y -= 1;
    if (this.down('ArrowDown') || this.down('KeyS')) y += 1;
    return y;
  };
  Input.prototype.endFrame = function () {
    this._pressed = {}; this._released = {};
    this.pointer.dx = 0; this.pointer.dy = 0;
    this.pointer.justDown = false; this.pointer.justUp = false;
  };

  // ---------------------------------------------------------------- audio
  function Sfx() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
  }
  Sfx.prototype._ensure = function () {
    if (!this.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  };
  Sfx.prototype.tone = function (o) {
    if (!this.enabled) return;
    var ctx = this._ensure(); if (!ctx) return;
    o = o || {};
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.freq || 440, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + (o.duration || 0.15));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.volume || 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (o.duration || 0.15));
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + (o.duration || 0.15) + 0.02);
  };
  Sfx.prototype.noise = function (o) {
    if (!this.enabled) return;
    var ctx = this._ensure(); if (!ctx) return;
    o = o || {};
    var dur = o.duration || 0.2;
    var buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = o.filter || 'lowpass';
    filter.frequency.setValueAtTime(o.freq || 1200, ctx.currentTime);
    if (o.slide) filter.frequency.exponentialRampToValueAtTime(Math.max(40, o.slide), ctx.currentTime + dur);
    var g = ctx.createGain(); g.gain.value = o.volume || 0.3;
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start();
  };
  Sfx.prototype.music = function (pattern, o) {
    // pattern: array of semitone offsets (null = rest), 60 BPM-ish loop
    if (!this.enabled || !pattern || !pattern.length) return;
    o = o || {};
    var ctx = this._ensure(); if (!ctx) return;
    var step = o.step || 0.18;
    var base = o.base || 220;
    var t0 = ctx.currentTime + 0.05;
    for (var i = 0; i < pattern.length; i++) {
      if (pattern[i] === null) continue;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = o.type || 'triangle';
      osc.frequency.value = base * Math.pow(2, pattern[i] / 12);
      var t = t0 + i * step;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime((o.volume || 0.12) * (i % 4 === 0 ? 1 : 0.6), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.9);
      osc.connect(g); g.connect(this.master);
      osc.start(t); osc.stop(t + step);
    }
  };

  // ---------------------------------------------------------------- particles
  function Particles() { this.list = []; }
  Particles.prototype.burst = function (x, y, o) {
    o = o || {};
    var n = o.count || 10;
    for (var i = 0; i < n; i++) {
      var a = o.angle !== undefined ? o.angle + U.rand(-o.spread || -0.5, o.spread || 0.5) : U.rand(0, Math.PI * 2);
      var sp = U.rand((o.speed || 80) * 0.3, o.speed || 80);
      this.list.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: U.rand((o.life || 0.6) * 0.5, o.life || 0.6), max: o.life || 0.6,
        size: U.rand(1, o.size || 3), color: o.color || '#fff',
        gravity: o.gravity || 0, drag: o.drag === undefined ? 0.98 : o.drag
      });
    }
  };
  Particles.prototype.update = function (dt) {
    for (var i = this.list.length - 1; i >= 0; i--) {
      var p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) { this.list.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  };
  Particles.prototype.draw = function (ctx) {
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  };

  // ---------------------------------------------------------------- storage
  function Storage(prefix) { this.prefix = prefix || 'tak:'; }
  Storage.prototype.get = function (k, dflt) {
    try { var v = localStorage.getItem(this.prefix + k); return v === null ? dflt : JSON.parse(v); }
    catch (e) { return dflt; }
  };
  Storage.prototype.set = function (k, v) {
    try { localStorage.setItem(this.prefix + k, JSON.stringify(v)); } catch (e) { /* private mode */ }
  };

  // ---------------------------------------------------------------- floating text
  function Floaters() { this.list = []; }
  Floaters.prototype.add = function (x, y, text, o) {
    o = o || {};
    this.list.push({ x: x, y: y, text: text, life: o.life || 0.9, max: o.life || 0.9, vy: o.vy || -40, color: o.color || '#fff', size: o.size || 14 });
  };
  Floaters.prototype.update = function (dt) {
    for (var i = this.list.length - 1; i >= 0; i--) {
      var f = this.list[i];
      f.life -= dt; f.y += f.vy * dt;
      if (f.life <= 0) this.list.splice(i, 1);
    }
  };
  Floaters.prototype.draw = function (ctx) {
    ctx.textAlign = 'center';
    for (var i = 0; i < this.list.length; i++) {
      var f = this.list[i];
      ctx.globalAlpha = Math.max(0, f.life / f.max);
      ctx.fillStyle = f.color;
      ctx.font = '700 ' + f.size + 'px system-ui, sans-serif';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  };

  // ---------------------------------------------------------------- game loop
  function Game(opts) {
    this.canvas = opts.canvas;
    this.ctx = this.canvas.getContext('2d');
    this.width = opts.width || 480;
    this.height = opts.height || 720;
    this.update = opts.update || function () {};
    this.draw = opts.draw || function () {};
    this.input = new Input(this.canvas);
    this.sfx = new Sfx();
    this.particles = new Particles();
    this.floaters = new Floaters();
    this.store = new Storage(opts.storagePrefix || 'tak:');
    this.time = 0;
    this.shake = 0;
    this.paused = false;
    this._acc = 0;
    this._last = 0;
    this._raf = null;
    this._step = 1 / 60;
    var self = this;
    this._frame = function (t) {
      if (!self._last) self._last = t;
      var dt = Math.min(0.1, (t - self._last) / 1000);
      self._last = t;
      if (!self.paused) self.advance(dt);
      self.render();
      self._raf = requestAnimationFrame(self._frame);
    };
  }
  // advance(dt) runs fixed-step updates; render() draws one frame.
  // Split out so games can be stepped deterministically (tests, replays, turn-based modes).
  Game.prototype.advance = function (dt) {
    this._acc += dt;
    while (this._acc >= this._step) {
      this.time += this._step;
      this.update(this._step, this);
      this.input.endFrame();
      this._acc -= this._step;
    }
    this.particles.update(dt);
    this.floaters.update(dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 60);
  };
  Game.prototype.render = function () {
    var ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    var scale = this.canvas.width / this.width;
    ctx.scale(scale, scale);
    if (this.shake > 0) ctx.translate(U.rand(-this.shake, this.shake), U.rand(-this.shake, this.shake));
    this.draw(ctx, this);
    ctx.restore();
  };
  Game.prototype.step = function (dt) {
    this.advance(dt === undefined ? this._step : dt);
    this.render();
  };
  Game.prototype.resize = function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var rect = this.canvas.getBoundingClientRect();
    var ratio = this.height / this.width;
    var w = rect.width;
    var h = w * ratio;
    if (rect.height && Math.abs(rect.height - h) > 1) {
      // fit inside the element
      if (rect.height / rect.width < ratio) { h = rect.height; w = h / ratio; }
    }
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.height = Math.round(h) + 'px';
    this.ctx.imageSmoothingEnabled = false;
  };
  Game.prototype.start = function () {
    var self = this;
    this.resize();
    window.addEventListener('resize', function () { self.resize(); });
    this._raf = requestAnimationFrame(this._frame);
    return this;
  };
  Game.prototype.stop = function () { if (this._raf) cancelAnimationFrame(this._raf); };
  Game.prototype.addShake = function (n) { this.shake = Math.min(18, this.shake + n); };

  global.GameKit = { Game: Game, Input: Input, Sfx: Sfx, Particles: Particles, Floaters: Floaters, Storage: Storage, U: U };
})(window);
