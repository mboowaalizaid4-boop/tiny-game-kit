# Boda Rush, line by line

An annotated walkthrough of `games/boda-rush.js` - the design decisions, the math,
and the parts you should steal for your own game.

## 1. The shape of a game file

```
constants -> state -> helpers -> update -> draw -> boot
```

Everything lives in one IIFE. `update` never touches the canvas; `draw` never changes
state. That single rule is what makes `game.step()` usable for tests.

```js
(function () {
  'use strict';
  var U = GameKit.U;
  // ...
})();
```

## 2. Constants first

```js
var ROAD_L = 96, ROAD_R = 384;
var LANES = [132, 200, 268, 336];
```

The road is a fixed rectangle and cars spawn at lane centres. When the layout is data
like this, balance changes are one-line edits - and you can draw debug overlays later.

## 3. One state object

```js
var S = { mode: 'menu', score: 0, lives: 3, cars: [], parcels: [], ... };
```

Arrays for entities, scalars for everything else. `reset()` restores every field;
never rely on a page reload for "new game".

## 4. Movement that feels good

The player accelerates toward a target velocity instead of snapping:

```js
p.vx = U.lerp(p.vx, targetVx, 1 - Math.pow(0.0001, dt));
p.x = U.clamp(p.x + p.vx * dt, ROAD_L + 24, ROAD_R - 24);
```

`1 - Math.pow(0.0001, dt)` is the frame-rate independent version of "reach ~99% of the
target in 1 second". Swap the constant to tune weight: smaller = heavier.

The tilt is cosmetic but sells the turn:

```js
p.tilt = U.lerp(p.tilt, U.clamp(p.vx / 900, -0.35, 0.35), 8 * dt);
```

## 5. The difficulty curve

```js
S.speed = 1 + Math.min(2.2, S.dist / 1200);
S.spawnCar -= dt;
if (S.spawnCar <= 0) { spawnCar(); S.spawnCar = U.rand(0.35, 0.8) / S.speed; }
```

Distance is the clock, speed is capped, and spawn intervals divide by speed. Players
feel the ramp but never hit an impossible wall. Cap everything.

## 6. Collision

A circle against a rotated-ish rectangle is overkill; the player is a point with a
radius and the car is an axis-aligned box:

```js
if (U.circleRect(p.x, p.y, 15, { x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h }))
```

`circleRect` clamps the circle centre into the box, then measures the distance - cheap
and accurate enough for arcade games.

## 7. Reward near misses

```js
if (!c.honked && c.y > p.y - 90 && c.y < p.y + 40 && Math.abs(c.x - p.x) < 52) {
  c.honked = true;
  if (Math.abs(c.x - p.x) > 34) { S.score += 2; ... }
}
```

The `honked` flag makes it fire once per car. Rewarding near misses turns danger into
fun instead of a pure fail state.

## 8. Combo economy

```js
var gain = 10 * S.combo;
S.combo = Math.min(9, S.combo + 1);
S.comboTimer = 4;
```

Parcels raise the multiplier, a hit resets it, and a timer drops it back to 1. This is
the whole retention loop of the game in five lines.

## 9. Juice checklist

```js
game.addShake(10);
game.particles.burst(p.x, p.y - 10, { count: 18, color: '#ff6b6b', ... });
game.floaters.add(pk.x, pk.y - 14, '+' + gain, { color: '#ffd166', size: 16 });
game.sfx.tone({ freq: 520 + S.combo * 60, slide: 880, type: 'square', duration: 0.1 });
```

Every event has audio + a visual + a number. Remove any one and the game feels dead -
try it.

## 10. Drawing with primitives

```js
ctx.fillStyle = 'rgba(0,0,0,0.35)';
U.roundRect(ctx, -c.w / 2 + 3, -c.h / 2 + 5, c.w, c.h, 8); ctx.fill();
ctx.fillStyle = c.color;
U.roundRect(ctx, -c.w / 2, -c.h / 2, c.w, c.h, 9); ctx.fill();
```

Shadow offset first, body second, details last. `ctx.save()/restore()` around every
entity so transforms never leak.

## 11. Background depth

The buildings are drawn once from a generated list, then never move - while the road
scrolls. The contrast between a static skyline and a moving road is what sells speed.

```js
S.roadOffset = (S.roadOffset + dt * 320 * S.speed) % 64;
ctx.setLineDash([22, 42]);
ctx.lineDashOffset = -S.roadOffset;
```

## 12. What to change first

1. Replace the car rectangles with a drawn sprite (still no image files).
2. Add a shield power-up: `S.shield = 5`, skip collisions while `> 0`.
3. Add a delivery target: a highlighted parcel must be dropped at a shop to score.
4. Add levels: every 500 points, change palette and spawn mix.

Every one of those is a 10-20 line change on top of the existing state machine.
