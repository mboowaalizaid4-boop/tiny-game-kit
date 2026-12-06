/*
 * KAMPALA STACK - a one-button tower builder built with Tiny Arcade Kit.
 * Stack floors as high as you can: tap to drop, overhang gets cut, perfect drops keep the width.
 * MIT License - Copyright (c) 2026 Mboowa Alizaid (Maf6)
 */
(function () {
  'use strict';
  var U = GameKit.U;

  var W = 480, H = 720;
  var BLOCK_H = 34;
  var BASE_Y = 640;          // top of the first block at rest
  var CAM_LINE = 430;         // keep the stack top below this screen y

  var canvas = document.getElementById('game');
  var ui = {
    overlay: document.getElementById('overlay'),
    title: document.getElementById('overlayTitle'),
    sub: document.getElementById('overlaySub'),
    button: document.getElementById('overlayBtn'),
    score: document.getElementById('hudScore'),
    best: document.getElementById('hudBest'),
    combo: document.getElementById('hudCombo')
  };

  var S = {
    mode: 'menu',
    score: 0,
    best: 0,
    combo: 0,
    blocks: [],
    cur: null,
    camera: 0,
    camTarget: 0,
    hue: 190,
    stars: [],
    hueShift: 0
  };

  var game = new GameKit.Game({
    canvas: canvas, width: W, height: H,
    storagePrefix: 'kampala-stack:',
    update: update,
    draw: draw
  });
  S.best = game.store.get('best', 0);

  // ------------------------------------------------------------ setup
  function makeStars() {
    S.stars = [];
    for (var i = 0; i < 90; i++) {
      S.stars.push({ x: U.rand(0, W), y: U.rand(-2000, H), r: U.rand(0.5, 1.8), a: U.rand(0.2, 0.9) });
    }
  }
  makeStars();

  function reset() {
    S.mode = 'play';
    S.score = 0; S.combo = 0; S.camera = 0; S.camTarget = 0; S.hue = 190;
    S.blocks = [{ x: W / 2 - 80, w: 160, hue: S.hue }];
    spawn();
    syncHud();
  }

  function spawn() {
    var top = S.blocks[S.blocks.length - 1];
    var fromLeft = S.blocks.length % 2 === 1;
    S.cur = {
      x: fromLeft ? -top.w : W,
      w: top.w,
      dir: fromLeft ? 1 : -1,
      speed: 170 + Math.min(260, S.blocks.length * 9)
    };
    S.hue = (S.hue + 24) % 360;
  }

  function syncHud() {
    ui.score.textContent = String(S.score);
    ui.best.textContent = String(S.best);
    ui.combo.textContent = S.combo > 1 ? 'x' + S.combo : '–';
  }

  function showOverlay(title, sub, btn) {
    ui.title.textContent = title;
    ui.sub.textContent = sub;
    ui.button.textContent = btn;
    ui.overlay.classList.remove('hidden');
  }
  function hideOverlay() { ui.overlay.classList.add('hidden'); }

  function gameOver() {
    S.mode = 'over';
    if (S.score > S.best) { S.best = S.score; game.store.set('best', S.best); }
    syncHud();
    showOverlay('WOBOLERO!', 'Tower height ' + S.score + ' · Best ' + S.best, 'Build again');
    game.sfx.tone({ freq: 180, slide: 60, duration: 0.5, type: 'sawtooth', volume: 0.25 });
  }

  // ------------------------------------------------------------ logic
  function drop() {
    var top = S.blocks[S.blocks.length - 1];
    var cur = S.cur;
    var left = Math.max(top.x, cur.x);
    var right = Math.min(top.x + top.w, cur.x + cur.w);
    var overlap = right - left;

    if (overlap <= 0) {
      // total miss
      game.addShake(8);
      game.sfx.tone({ freq: 140, slide: 60, duration: 0.35, type: 'sawtooth', volume: 0.25 });
      gameOver();
      return;
    }

    var diff = Math.abs(cur.x - top.x);
    var perfect = diff < 5;
    var newW = perfect ? top.w : overlap;
    var newX = perfect ? top.x : left;

    // cut pieces
    if (!perfect) {
      var cutLeft = newX > cur.x ? { x: cur.x, w: newX - cur.x } : null;
      var cutRight = cur.x + cur.w > newX + newW ? { x: newX + newW, w: cur.x + cur.w - (newX + newW) } : null;
      [cutLeft, cutRight].forEach(function (c) {
        if (c && c.w > 0) {
          game.particles.burst(c.x + c.w / 2, H - (S.blocks.length * BLOCK_H) - BLOCK_H / 2 + S.camera, {
            count: Math.min(20, Math.max(6, Math.floor(c.w / 4))), color: 'hsl(' + S.hue + ',80%,60%)',
            speed: 120, life: 0.7, size: 3, gravity: 500
          });
        }
      });
    }

    S.blocks.push({ x: newX, w: newW, hue: S.hue });
    S.score++;
    if (perfect) {
      S.combo++;
      S.score++;
      game.floaters.add(newX + newW / 2, H - (S.blocks.length * BLOCK_H) + S.camera, 'PERFECT', { color: '#ffd166', size: 16 });
      game.sfx.tone({ freq: 700, slide: 1200, type: 'triangle', duration: 0.12, volume: 0.15 });
      game.particles.burst(newX + newW / 2, H - (S.blocks.length * BLOCK_H) + S.camera, { count: 14, color: '#ffd166', speed: 150, life: 0.6, size: 2 });
    } else {
      S.combo = 0;
      game.sfx.tone({ freq: 320, slide: 240, type: 'square', duration: 0.08, volume: 0.12 });
    }
    game.addShake(perfect ? 2 : 4);
    syncHud();

    S.camTarget = Math.max(0, S.blocks.length * BLOCK_H - CAM_LINE);
    spawn();
  }

  // ------------------------------------------------------------ update
  function update(dt) {
    var inp = game.input;

    if (S.mode !== 'play') {
      if (inp.pressed('Space') || inp.pressed('Enter') || inp.pointer.justDown) {
        if (S.mode === 'menu' || S.mode === 'over') { reset(); hideOverlay(); }
      }
      S.camera = U.lerp(S.camera, S.camTarget, 1 - Math.pow(0.001, dt));
      S.hueShift += dt * 8;
      return;
    }

    var cur = S.cur;
    cur.x += cur.dir * cur.speed * dt;
    // bounce off edges
    if (cur.x < -cur.w * 0.4) { cur.x = -cur.w * 0.4; cur.dir = 1; }
    if (cur.x > W - cur.w * 0.6) { cur.x = W - cur.w * 0.6; cur.dir = -1; }

    S.camera = U.lerp(S.camera, S.camTarget, 1 - Math.pow(0.001, dt));
    S.hueShift += dt * 8;

    if (inp.pressed('Space') || inp.pressed('Enter') || inp.pointer.justDown) drop();
  }

  // ------------------------------------------------------------ draw
  function draw(ctx) {
    drawSky(ctx);
    drawStars(ctx);
    drawCity(ctx);

    ctx.save();
    ctx.translate(0, S.camera); // camera follows the tower up

    // blocks
    for (var i = 0; i < S.blocks.length; i++) {
      var b = S.blocks[i];
      var y = H - (i + 1) * BLOCK_H;
      drawBlock(ctx, b.x, y, b.w, b.hue, i === S.blocks.length - 1);
    }

    // moving block
    if (S.mode === 'play' && S.cur) {
      var y2 = H - (S.blocks.length + 1) * BLOCK_H;
      drawBlock(ctx, S.cur.x, y2, S.cur.w, S.hue, true, true);
      // guide line
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.moveTo(S.cur.x, y2); ctx.lineTo(S.cur.x, y2 + BLOCK_H * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    game.particles.draw(ctx);
    game.floaters.draw(ctx);
    drawVignette(ctx);
  }

  function drawBlock(ctx, x, y, w, hue, isTop, moving) {
    var h = BLOCK_H;
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    U.roundRect(ctx, x + 4, y + 5, w, h, 4); ctx.fill();
    // body
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'hsl(' + hue + ',75%,62%)');
    g.addColorStop(1, 'hsl(' + ((hue + 30) % 360) + ',70%,42%)');
    ctx.fillStyle = g;
    U.roundRect(ctx, x, y, w, h, 4); ctx.fill();
    // top highlight
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    U.roundRect(ctx, x + 3, y + 2, Math.max(0, w - 6), 4, 2); ctx.fill();
    // window dots
    ctx.fillStyle = 'rgba(10,14,30,0.5)';
    for (var wx = x + 8; wx < x + w - 6; wx += 14) {
      ctx.fillRect(wx, y + h - 12, 5, 6);
    }
    if (moving) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.5;
      U.roundRect(ctx, x, y, w, h, 4); ctx.stroke();
    }
    ctx.restore();
  }

  function drawSky(ctx) {
    var t = Math.min(1, S.blocks.length / 40);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'hsl(' + (250 - t * 30) + ', 45%, ' + (8 + t * 4) + '%)');
    g.addColorStop(0.55, 'hsl(' + (270 - t * 20) + ', 40%, ' + (22 - t * 8) + '%)');
    g.addColorStop(1, 'hsl(' + (20 + t * 10) + ', 60%, ' + (34 - t * 20) + '%)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawStars(ctx) {
    for (var i = 0; i < S.stars.length; i++) {
      var s = S.stars[i];
      var y = ((s.y + S.camera * 0.15) % (H + 400) + H + 400) % (H + 400) - 200;
      ctx.globalAlpha = s.a * Math.min(1, S.blocks.length / 8);
      ctx.fillStyle = '#fff';
      ctx.fillRect(s.x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawCity(ctx) {
    // static skyline at the bottom of the screen, scrolls slowly with the camera
    var y = H - 70;
    ctx.fillStyle = 'rgba(8, 10, 22, 0.85)';
    for (var i = 0; i < 14; i++) {
      var bw = 28 + (i * 17) % 30;
      var bh = 30 + (i * 37) % 55;
      var bx = i * 36 - 10;
      ctx.fillRect(bx, y + 70 - bh, bw, bh);
      ctx.fillStyle = 'rgba(255, 200, 120, 0.5)';
      for (var wy = y + 70 - bh + 6; wy < y + 60; wy += 12) {
        for (var wx = bx + 5; wx < bx + bw - 4; wx += 10) {
          if ((wx + wy) % 3 === 0) ctx.fillRect(wx, wy, 3, 4);
        }
      }
      ctx.fillStyle = 'rgba(8, 10, 22, 0.85)';
    }
  }

  function drawVignette(ctx) {
    var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------ boot
  ui.button.addEventListener('click', function () {
    reset(); hideOverlay();
  });
  syncHud();
  showOverlay('KAMPALA STACK', 'Tap to drop. Line it up. Build the tallest tower.', 'Start building');
  game.start();
  window.__stack = { game: game, S: S, reset: reset };
})();
