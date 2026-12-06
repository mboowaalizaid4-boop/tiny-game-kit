# Tiny Arcade Kit (TAK)

**A zero-dependency micro engine for single-file HTML5 games.** No build step, no npm,
no assets, no network. One `<script>` tag and you have a game loop, input, sound,
particles, and save data.

**Play the demos:** https://mboowaalizaid4-boop.github.io/tiny-game-kit/ (Boda Rush) ·
https://mboowaalizaid4-boop.github.io/tiny-game-kit/games/kampala-stack.html (Kampala Stack)

- **Boda Rush** - dodge Kampala traffic, grab parcels, keep the combo.
- **Kampala Stack** - a one-button tower builder: drop floors, cut the overhang, chase perfect streaks.

## Why

Most "game templates" are either a 900-line tutorial that breaks on mobile, or a
framework you have to learn for a week before drawing a rectangle. TAK is the
middle: ~600 readable lines, mobile + desktop input, WebAudio sound with no files,
and a demo game that is actually a game.

## What's inside

| File | What it does |
| --- | --- |
| `gamekit.js` | The engine: loop, input, audio, particles, floaters, storage, math helpers |
| `games/boda-rush.js` | A complete arcade game written against the kit (~450 lines) |
| `index.html` | The demo shell + HUD |
| `GUIDE.md` | How to build your own game with it |

## Quick start

```html
<canvas id="game" width="480" height="720"></canvas>
<script src="gamekit.js"></script>
<script>
  const game = new GameKit.Game({
    canvas: document.getElementById('game'),
    width: 480, height: 720,
    update(dt) {
      // 60 fixed steps per second
    },
    draw(ctx) {
      ctx.fillStyle = '#1a1236';
      ctx.fillRect(0, 0, 480, 720);
    }
  }).start();
</script>
```

That's a running game loop with a fixed timestep, DPR-aware canvas sizing and
keyboard/touch input already wired.

## Features

- **Fixed-timestep loop** with accumulator, pause, and a deterministic `game.step(dt)`
  for tests or replays.
- **Input**: keyboard, mouse, and touch (drag) with `down()`, `pressed()`, `axisX()`, `axisY()`.
- **Sound**: synthesized tones, filtered noise, and tiny music patterns - no audio files.
- **Particles + floating text** for juice in one line each.
- **Storage**: namespaced localStorage with JSON and a safe fallback.
- **Helpers**: `clamp`, `lerp`, `rand`, `aabb`, `circleRect`, `roundRect`, number formatting.

## License

MIT - use it, ship it, sell what you make with it. Attribution appreciated.
Made by [Maf6](https://github.com/mboowaalizaid4-boop) in Kampala, Uganda.

If the kit saves you time:
- Pro Pack ($9): https://mboowaalizaid.gumroad.com/l/rwhjw
- Custom reskin ($49): https://mboowaalizaid.gumroad.com/l/cekjrf
- Everything else: https://mboowaalizaid.gumroad.com
