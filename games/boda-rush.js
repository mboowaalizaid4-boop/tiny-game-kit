/*
 * BODA RUSH - a tiny arcade game built with Tiny Arcade Kit.
 * Ride a boda through Kampala at dusk: dodge traffic, grab parcels, keep the combo alive.
 * MIT License - Copyright (c) 2026 Mboowa Alizaid (Maf6)
 */
(function () {
  'use strict';
  var U = GameKit.U;

  var W = 480, H = 720;
  var ROAD_L = 96, ROAD_R = 384;      // road edges
  var LANES = [132, 200, 268, 336];    // lane centres

  var canvas = document.getElementById('game');
  var ui = {
    overlay: document.getElementById('overlay'),
    title: document.getElementById('overlayTitle'),
    sub: document.getElementById('overlaySub'),
    button: document.getElementById('overlayBtn'),
    score: document.getElementById('hudScore'),
    best: document.getElementById('hudBest'),
    combo: document.getElementById('hudCombo'),
    lives: document.getElementById('hudLives'),
    sound: document.getElementById('soundBtn')
  };

  // ------------------------------------------------------------ state
  var S = {
    mode: 'menu',            // menu | play | over
    score: 0,
    best: 0,
    combo: 1,
    comboTimer: 0,
    lives: 3,
    speed: 1,
    dist: 0,
    invuln: 0,
    cars: [],
    parcels: [],
    spawnCar: 0,
    spawnParcel: 0,
    buildings: [],
    stars: [],
    roadOffset: 0,
    player: { x: W / 2, y: 560, vx: 0, tilt: 0, wheel: 0 },
    hitFlash: 0
  };

  var game = new GameKit.Game({
    canvas: canvas, width: W, height: H,
    storagePrefix: 'boda-rush:',
    update: update,
    draw: draw
  });
  S.best = game.store.get('best', 0);

  // ------------------------------------------------------------ helpers
  function laneFor(x) {
    var best = 0, bd = 1e9;
    for (var i = 0; i < LANES.length; i++) { var d = Math.abs(LANES[i] - x); if (d < bd) { bd = d; best = i; } }
    return best;
  }

  function reset() {
    S.mode = 'play'; S.score = 0; S.combo = 1; S.comboTimer = 0;
    S.lives = 3; S.speed = 1; S.dist = 0; S.invuln = 0;
    S.cars = []; S.parcels = []; S.spawnCar = 0.6; S.spawnParcel = 1.2;
    S.player.x = W / 2; S.player.y = 560; S.player.vx = 0; S.hitFlash = 0;
    syncHud();
  }

  function syncHud() {
    ui.score.textContent = U.format(S.score);
    ui.best.textContent = U.format(S.best);
    ui.combo.textContent = 'x' + S.combo;
    ui.lives.textContent = '❤'.repeat(Math.max(0, S.lives));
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
    showOverlay('WIPED OUT', 'Score ' + U.format(S.score) + ' · Best ' + U.format(S.best), 'Ride again');
    game.sfx.tone({ freq: 220, slide: 80, duration: 0.5, type: 'sawtooth', volume: 0.25 });
  }

  function spawnCar() {
    var lane = U.randInt(0, LANES.length - 1);
    var x = LANES[lane];
    // don't stack a car right on another in the same lane
    for (var i = 0; i < S.cars.length; i++) {
      var c = S.cars[i];
      if (Math.abs(c.x - x) < 40 && c.y < 120) return;
    }
    var fast = Math.random() < 0.25;
    var colors = ['#e85d5d', '#5da8e8', '#e8c15d', '#9b7be8', '#5de8a8', '#e8845d'];
    S.cars.push({
      x: x + U.rand(-14, 14), y: -80,
      w: 40, h: 64,
      vy: (fast ? 210 : 120) * (0.8 + S.speed * 0.35),
      color: U.choice(colors),
      honked: false
    });
  }

  function spawnParcel() {
    S.parcels.push({ x: U.choice(LANES) + U.rand(-20, 20), y: -30, r: 13, spin: U.rand(0, 6) });
  }

  // ------------------------------------------------------------ update
  function update(dt) {
    var inp = game.input;

    // particles/floaters are updated by the engine; this is game logic
    if (S.mode !== 'play') {
      if (inp.pressed('Space') || inp.pressed('Enter') || inp.pointer.justDown) {
        if (S.mode === 'menu') { reset(); hideOverlay(); }
        else if (S.mode === 'over') { reset(); hideOverlay(); }
      }
      if (S.mode === 'play') { /* unreachable */ }
      updateWorld(dt, true);
      return;
    }

    // pause
    if (inp.pressed('KeyP') || inp.pressed('Escape')) {
      S.mode = 'menu';
      showOverlay('PAUSED', 'Take a breath. The road waits.', 'Continue');
      return;
    }

    // ---- player control
    var p = S.player;
    var ax = inp.axisX();
    var targetVx = ax * 340;
    if (inp.pointer.down) {
      // drag anywhere to steer; pointer x maps to road directly with smoothing
      var targetX = U.clamp(inp.pointer.x, ROAD_L + 24, ROAD_R - 24);
      targetVx = U.clamp((targetX - p.x) * 8, -420, 420);
    }
    p.vx = U.lerp(p.vx, targetVx, 1 - Math.pow(0.0001, dt));
    p.x = U.clamp(p.x + p.vx * dt, ROAD_L + 24, ROAD_R - 24);
    p.tilt = U.lerp(p.tilt, U.clamp(p.vx / 900, -0.35, 0.35), 8 * dt);
    p.wheel += (Math.abs(p.vx) + 260) * dt;

    // ---- world
    S.speed = 1 + Math.min(2.2, S.dist / 1200);
    S.dist += dt * 60 * S.speed;
    S.roadOffset = (S.roadOffset + dt * 320 * S.speed) % 64;
    if (S.invuln > 0) S.invuln -= dt;
    if (S.hitFlash > 0) S.hitFlash -= dt * 3;
    if (S.comboTimer > 0) {
      S.comboTimer -= dt;
      if (S.comboTimer <= 0 && S.combo > 1) { S.combo = 1; syncHud(); }
    }

    // spawning
    S.spawnCar -= dt;
    if (S.spawnCar <= 0) { spawnCar(); S.spawnCar = U.rand(0.35, 0.8) / S.speed; }
    S.spawnParcel -= dt;
    if (S.spawnParcel <= 0) { spawnParcel(); S.spawnParcel = U.rand(0.9, 1.8); }

    // ---- cars
    for (var i = S.cars.length - 1; i >= 0; i--) {
      var c = S.cars[i];
      c.y += c.vy * dt;
      // near miss
      if (!c.honked && c.y > p.y - 90 && c.y < p.y + 40 && Math.abs(c.x - p.x) < 52) {
        c.honked = true;
        if (Math.abs(c.x - p.x) > 34) {
          S.score += 2;
          game.floaters.add(p.x, p.y - 46, 'close!', { color: '#ffd166', size: 12 });
          game.sfx.tone({ freq: 660, type: 'triangle', duration: 0.08, volume: 0.12 });
          syncHud();
        }
      }
      // collision (circle vs rect)
      if (S.invuln <= 0 && U.circleRect(p.x, p.y, 15, { x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h })) {
        S.lives--; S.invuln = 1.6; S.combo = 1; S.hitFlash = 1;
        game.addShake(10);
        game.particles.burst(p.x, p.y - 10, { count: 18, color: '#ff6b6b', speed: 160, life: 0.7, size: 3 });
        game.sfx.noise({ duration: 0.25, freq: 900, slide: 120, volume: 0.4 });
        S.cars.splice(i, 1);
        syncHud();
        if (S.lives <= 0) { gameOver(); return; }
        continue;
      }
      if (c.y > H + 100) S.cars.splice(i, 1);
    }

    // ---- parcels
    for (var j = S.parcels.length - 1; j >= 0; j--) {
      var pk = S.parcels[j];
      pk.y += (150 + S.speed * 30) * dt;
      pk.spin += dt * 3;
      if (U.dist(pk.x, pk.y, p.x, p.y - 6) < 30) {
        var gain = 10 * S.combo;
        S.score += gain;
        S.combo = Math.min(9, S.combo + 1);
        S.comboTimer = 4;
        game.particles.burst(pk.x, pk.y, { count: 12, color: '#ffd166', speed: 120, life: 0.6, size: 2.5 });
        game.floaters.add(pk.x, pk.y - 14, '+' + gain, { color: '#ffd166', size: 16 });
        game.sfx.tone({ freq: 520 + S.combo * 60, slide: 880 + S.combo * 60, type: 'square', duration: 0.1, volume: 0.16 });
        S.parcels.splice(j, 1);
        syncHud();
        continue;
      }
      if (pk.y > H + 40) S.parcels.splice(j, 1);
    }
  }

  function updateWorld(dt, idle) {
    // keep the city alive behind menus
    S.roadOffset = (S.roadOffset + dt * 40) % 64;
    S.player.wheel += dt * 60;
  }

  // ------------------------------------------------------------ draw
  function draw(ctx) {
    drawSky(ctx);
    drawBuildings(ctx);
    drawRoad(ctx);
    drawCars(ctx);
    drawParcels(ctx);
    drawPlayer(ctx);
    game.particles.draw(ctx);
    game.floaters.draw(ctx);
    drawVignette(ctx);
  }

  function drawSky(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1a1236');
    g.addColorStop(0.45, '#3d2154');
    g.addColorStop(0.75, '#7a3b52');
    g.addColorStop(1, '#c96a4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function initCity() {
    S.buildings = [];
    for (var side = 0; side < 2; side++) {
      var x = side === 0 ? 0 : ROAD_R;
      var maxW = side === 0 ? ROAD_L : W - ROAD_R;
      while (x < (side === 0 ? ROAD_L : W)) {
        var bw = U.rand(34, 58);
        if (x + bw > maxW + (side === 0 ? 0 : ROAD_R)) bw = maxW - (x - (side === 0 ? 0 : ROAD_R));
        S.buildings.push({
          x: x, w: bw, h: U.rand(80, 230), shade: U.rand(0, 1),
          windows: Math.floor(U.rand(2, 6)), lit: U.rand(0, 1)
        });
        x += bw + U.rand(2, 8);
      }
    }
  }
  initCity();

  function drawBuildings(ctx) {
    for (var i = 0; i < S.buildings.length; i++) {
      var b = S.buildings[i];
      var y = H - b.h;
      ctx.fillStyle = 'rgba(12, 10, 24, ' + (0.82 + b.shade * 0.15) + ')';
      ctx.fillRect(b.x, y, b.w, b.h);
      // windows
      for (var wy = y + 12; wy < H - 8; wy += 18) {
        for (var wx = b.x + 6; wx < b.x + b.w - 6; wx += 12) {
          var on = ((wx * 7 + wy * 13) % 11) / 11 < b.lit * 0.6;
          ctx.fillStyle = on ? 'rgba(255, 200, 120, 0.75)' : 'rgba(80, 90, 130, 0.18)';
          ctx.fillRect(wx, wy, 4, 6);
        }
      }
    }
    // signs
    ctx.save();
    ctx.translate(18, 300);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('KAMPALA', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(W - 20, 420);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#7ce7ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('NIGHT MARKET', 0, 0);
    ctx.restore();
  }

  function drawRoad(ctx) {
    // sidewalk
    ctx.fillStyle = '#241c33';
    ctx.fillRect(ROAD_L - 10, 0, ROAD_R - ROAD_L + 20, H);
    // asphalt
    var g = ctx.createLinearGradient(ROAD_L, 0, ROAD_R, 0);
    g.addColorStop(0, '#2a2438');
    g.addColorStop(0.5, '#332b44');
    g.addColorStop(1, '#2a2438');
    ctx.fillStyle = g;
    ctx.fillRect(ROAD_L, 0, ROAD_R - ROAD_L, H);
    // lane dividers
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 42]);
    ctx.lineDashOffset = -S.roadOffset;
    for (var i = 1; i < LANES.length; i++) {
      var x = (LANES[i - 1] + LANES[i]) / 2;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    ctx.setLineDash([]);
    // kerb stripes
    for (var y = -64 + (S.roadOffset * 0.6) % 64; y < H; y += 64) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.55)';
      ctx.fillRect(ROAD_L - 6, y, 6, 26);
      ctx.fillRect(ROAD_R, y + 32, 6, 26);
    }
  }

  function drawCars(ctx) {
    for (var i = 0; i < S.cars.length; i++) {
      var c = S.cars[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      U.roundRect(ctx, -c.w / 2 + 3, -c.h / 2 + 5, c.w, c.h, 8); ctx.fill();
      // body
      ctx.fillStyle = c.color;
      U.roundRect(ctx, -c.w / 2, -c.h / 2, c.w, c.h, 9); ctx.fill();
      // roof / windshield
      ctx.fillStyle = 'rgba(10,14,30,0.75)';
      U.roundRect(ctx, -c.w / 2 + 6, -c.h / 2 + 10, c.w - 12, 16, 5); ctx.fill();
      U.roundRect(ctx, -c.w / 2 + 6, c.h / 2 - 26, c.w - 12, 14, 5); ctx.fill();
      // lights
      ctx.fillStyle = '#fff7cf';
      ctx.fillRect(-c.w / 2 + 5, -c.h / 2 - 1, 8, 3);
      ctx.fillRect(c.w / 2 - 13, -c.h / 2 - 1, 8, 3);
      ctx.fillStyle = '#ff5d5d';
      ctx.fillRect(-c.w / 2 + 5, c.h / 2 - 2, 8, 3);
      ctx.fillRect(c.w / 2 - 13, c.h / 2 - 2, 8, 3);
      ctx.restore();
    }
  }

  function drawParcels(ctx) {
    for (var i = 0; i < S.parcels.length; i++) {
      var p = S.parcels[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(p.spin) * 0.15);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.28)';
      ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c98b3f';
      U.roundRect(ctx, -11, -11, 22, 22, 4); ctx.fill();
      ctx.strokeStyle = '#8a5a1f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
  }

  function drawPlayer(ctx) {
    var p = S.player;
    if (S.invuln > 0 && Math.floor(S.invuln * 12) % 2 === 0) return; // blink
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.tilt);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    U.roundRect(ctx, -13, -6, 30, 46, 8); ctx.fill();
    // wheels
    ctx.fillStyle = '#141018';
    U.roundRect(ctx, -11, 8, 8, 20, 3); ctx.fill();
    U.roundRect(ctx, 3, 8, 8, 20, 3); ctx.fill();
    // body
    ctx.fillStyle = '#e8b23f';
    U.roundRect(ctx, -8, -12, 16, 30, 6); ctx.fill();
    // seat + rider
    ctx.fillStyle = '#2b2138';
    U.roundRect(ctx, -7, -2, 14, 10, 4); ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(0, -16, 7, 0, Math.PI * 2); ctx.fill(); // helmet
    ctx.fillStyle = '#33415c';
    U.roundRect(ctx, -5, -12, 10, 10, 3); ctx.fill(); // jacket
    // headlight
    ctx.fillStyle = 'rgba(255, 247, 207, 0.9)';
    ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(4, -20); ctx.lineTo(10, -46); ctx.lineTo(-10, -46); ctx.closePath(); ctx.fill();
    // exhaust puff
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#cfd6e6';
    ctx.beginPath(); ctx.arc(U.rand(-3, 3), 26, U.rand(3, 6), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // hit flash
    if (S.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 80, 80, ' + (S.hitFlash * 0.25) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawVignette(ctx) {
    var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------ boot
  ui.button.addEventListener('click', function () {
    if (S.mode === 'menu' && ui.title.textContent === 'PAUSED') {
      S.mode = 'play'; hideOverlay(); return;
    }
    reset(); hideOverlay();
  });
  ui.sound.addEventListener('click', function () {
    game.sfx.enabled = !game.sfx.enabled;
    ui.sound.textContent = game.sfx.enabled ? '♪' : '×';
  });
  canvas.addEventListener('pointerdown', function () {
    if (S.mode !== 'play' && !ui.overlay.classList.contains('hidden')) {
      // let the overlay button handle it
    }
  });

  syncHud();
  showOverlay('BODA RUSH', 'Dodge traffic. Grab parcels. Keep the combo.', 'Start riding');
  game.start();

  // expose for debugging / automated tests (harmless in production)
  window.__boda = { game: game, S: S, reset: reset };

  // idle animation on the menu
  var bgLoop = setInterval(function () {
    if (S.mode !== 'play') { S.roadOffset = (S.roadOffset + 1.2) % 64; }
  }, 50);
})();
