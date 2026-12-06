# Build a game with Tiny Arcade Kit

This guide walks from an empty canvas to a shippable single-file game. The demo game
(`games/boda-rush.js`) is the reference implementation - read it next to this guide.

## 1. The loop

```js
const game = new GameKit.Game({
  canvas, width: 480, height: 720,
  update(dt, game) { /* game logic - dt is always 1/60 */ },
  draw(ctx, game) { /* rendering */ }
});
game.start();
```

`update` runs at a fixed 60 Hz regardless of display refresh rate. `draw` runs once
per animation frame. Never put physics in `draw`.

You can also step the game yourself (tests, replays, turn-based games):

```js
game.step(1 / 60); // one update + one draw
```

## 2. State

Keep one state object and a `mode` string:

```js
const S = {
  mode: 'menu',            // menu | play | over
  score: 0,
  player: { x: 240, y: 560, vx: 0 },
  enemies: []
};
```

The demo's `reset()` shows the pattern: one function that puts every field back to
its starting value. Call it on start and on restart, never rely on a page reload.

## 3. Input

```js
const inp = game.input;
inp.axisX();          // -1, 0, 1 from arrows or A/D
inp.down('Space');    // held
inp.pressed('KeyP');  // this frame only
inp.pointer.down;     // mouse / touch held
inp.pointer.x;        // canvas coordinates (already DPR-corrected)
```

Mobile tip: `pointer.down` + `pointer.x` is enough for a runner or a drag-to-move
game. For a platformer, draw a left/right pair of invisible touch zones and set
`inp.keys['ArrowLeft']` yourself.

## 4. Draw something good without assets

The demo draws everything with primitives: rounded rects, circles, gradients and a
few `ctx.save/restore` transforms. Rules that make primitive art read well:

1. **Two-tone everything.** A dark base shape plus a lighter top shape reads as 3D.
2. **Shadows are cheap depth.** Draw the same shape offset by 3-5 px in `rgba(0,0,0,.3)` first.
3. **One accent colour.** The demo uses gold `#ffd166` for everything the player wants.
4. **Parallax beats detail.** Slow background movement sells speed more than any sprite.
5. **Juice**: screen shake (`game.addShake(10)`), particles, and floating text on every hit.

## 5. Sound

```js
game.sfx.tone({ freq: 520, slide: 880, type: 'square', duration: 0.1, volume: 0.16 });
game.sfx.noise({ duration: 0.25, freq: 900, slide: 120, volume: 0.4 });
```

Audio only starts after the first user gesture (browser rule). The kit resumes the
context automatically on the first sound after a tap.

## 6. Particles and floating text

```js
game.particles.burst(x, y, { count: 18, color: '#ff6b6b', speed: 160, life: 0.7, size: 3 });
game.floaters.add(x, y, '+10', { color: '#ffd166', size: 16 });
```

Both are updated and drawn by the engine - you only spawn them.

## 7. Saving

```js
game.store.set('best', 1234);
const best = game.store.get('best', 0);
```

Namespaced per game via `storagePrefix`, safe in private mode.

## 8. Difficulty curve

The demo uses distance as the clock:

```js
S.speed = 1 + Math.min(2.2, S.dist / 1200);
```

then divides spawn intervals by `S.speed`. Cap the curve - players should feel
mastery, not a wall.

## 9. Shipping

- **GitHub Pages**: push the folder, Settings -> Pages -> deploy from `main` -> `/`.
- **itch.io**: zip the folder, upload as an HTML game, tick "this file will be played in the browser".
- **Single file**: inline `gamekit.js` and your game file into one `<script>` if you
  want to email the game or host it anywhere.

## 10. Recipes

**Add a power-up**: an object with `type` and a timer; on pickup set
`S.player.shield = 5` and skip collisions while it's above zero.

**Add levels**: an array of `{ spawnRate, carSpeed, targetScore }`; every time the
score passes the target, `S.level++` and re-read the config.

**Add a share card**: on game over, `canvas.toDataURL()` gives you a PNG of the last
frame - draw the score on top first, then offer it as a download link.

**Add a leaderboard without a server**: save the top 5 scores in `game.store` and
show them on the menu.

---

Made by [Maf6](https://github.com/mboowaalizaid4-boop) - Kampala, Uganda.
Support: https://mboowaalizaid.gumroad.com
