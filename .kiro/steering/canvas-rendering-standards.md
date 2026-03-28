# Canvas Rendering Standards

Patterns and rules for HTML5 Canvas 2D rendering, animation frame handling, and collision detection in Flappy Kiro.

---

## Canvas API Patterns

### Setup

Always size the canvas via attributes, not CSS, to avoid DPI scaling issues:

```html
<canvas id="gameCanvas" width="480" height="640"></canvas>
```

Get the context once at init and reuse it — never call `getContext` in the game loop:

```js
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
```

### Clear Strategy

Clear the full canvas at the start of each render pass with a background fill rather than `clearRect` — it's one fewer call and sets the background color in one step:

```js
ctx.fillStyle = '#87ceeb';
ctx.fillRect(0, 0, canvas.width, canvas.height);
```

### Draw Order (back to front)

Always draw in this order to get correct layering:

1. Background fill
2. Clouds (background layer)
3. Pipes
4. Particles
5. Ghosty sprite
6. Score popups (+1 floaters)
7. Score bar (bottom strip)
8. State overlays (paused / game over)

### Batching by Style

Group all draws that share the same `fillStyle`, `strokeStyle`, or `font` together. Changing canvas state is expensive — minimize it:

```js
// Good — one style change for all pipes
ctx.fillStyle = '#3a8a3a';
for (const pipe of state.pipes) {
  ctx.fillRect(pipe.x, 0, pipe.width, topHeight);
  ctx.fillRect(pipe.x, bottomY, pipe.width, bottomHeight);
}

// Bad — style set inside loop
for (const pipe of state.pipes) {
  ctx.fillStyle = '#3a8a3a'; // redundant every iteration
  ctx.fillRect(...);
}
```

### ctx.save / ctx.restore

Only use `save`/`restore` when you need to isolate a transform (screen shake). Never use it just to reset `fillStyle` — set it explicitly instead:

```js
// Screen shake — only valid use of save/restore
ctx.save();
applyScreenShake(ctx, state);
drawGameWorld(ctx, state);
ctx.restore();
```

### Text Rendering

Set font once before a block of text draws. Use `textAlign` and `textBaseline` to avoid manual offset math:

```js
ctx.font = '16px "Press Start 2P", monospace';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillStyle = '#ffffff';
ctx.fillText('Score: ' + state.score, canvas.width / 2, canvas.height - 20);
```

### Alpha / Transparency

Use `ctx.globalAlpha` for fade effects (particles, popups). Always restore it to `1` after:

```js
ctx.globalAlpha = particle.life / particle.maxLife;
ctx.fillRect(...);
ctx.globalAlpha = 1;
```

---

## Animation Frame Handling

### Single Loop, Single RAF Call

Only one `requestAnimationFrame` call should exist in the codebase — at the end of `gameLoop`. Never call RAF from multiple places:

```js
function gameLoop(timestamp) {
  // ... update and render ...
  requestAnimationFrame(gameLoop); // only here
}

// Start the loop once
requestAnimationFrame(gameLoop);
```

### Delta Time

Compute delta time from the RAF timestamp, not `Date.now()`. Cap it to prevent spiral-of-death:

```js
const dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.05);
state.lastTimestamp = timestamp;
```

Reset `lastTimestamp` when resuming from pause to discard the elapsed pause time:

```js
function resumeFromPause() {
  state.state = 'PLAYING';
  state.lastTimestamp = performance.now(); // discard pause gap
}
```

### Pause Handling

The loop keeps running while paused — only the update phase is skipped. The render phase always runs so the paused overlay is visible:

```js
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.05);
  state.lastTimestamp = timestamp;

  if (state.state === 'PLAYING') {
    updateAll(dt);   // physics, pipes, collision, score, particles
  }

  Renderer.draw(state); // always runs — handles all state overlays
  requestAnimationFrame(gameLoop);
}
```

### Timers Without setInterval

Track durations using elapsed time accumulated from `dt`, not `setInterval`:

```js
// Good — timer driven by game loop dt
if (state.invincible) {
  state.invincibilityTimer -= dt * 1000; // dt is seconds, timer is ms
  if (state.invincibilityTimer <= 0) {
    state.invincible = false;
    state.state = 'GAME_OVER';
  }
}
```

---

## Collision Detection Algorithms

### Circle vs AABB (Ghosty vs Pipe)

Find the nearest point on the rectangle to the circle center using clamp, then compare squared distance to squared radius. No `Math.sqrt`:

```js
function circleVsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}
```

### Ghosty Hitbox Derivation

Recompute circle fields after every position update — never cache stale values:

```js
// After updating ghosty.y in PhysicsEngine:
ghosty.cx = ghosty.x + ghosty.width * 0.5;
ghosty.cy = ghosty.y + ghosty.height * 0.5;
ghosty.r  = Math.min(ghosty.width, ghosty.height) * 0.5 - CONFIG.HITBOX_INSET;
```

### Pipe Hitbox Derivation

Derive top and bottom pipe rectangles from `gapCenterY` and `CONFIG.GAP_SIZE` on demand — do not store them on the pipe object:

```js
function getTopHitbox(pipe, canvasHeight) {
  return [pipe.x, 0, pipe.width, pipe.gapCenterY - CONFIG.GAP_SIZE * 0.5];
}

function getBottomHitbox(pipe, canvasHeight) {
  const y = pipe.gapCenterY + CONFIG.GAP_SIZE * 0.5;
  return [pipe.x, y, pipe.width, canvasHeight - y];
}
```

### Ground and Ceiling

Check circle bounds directly — no hitbox object needed:

```js
// Ground — triggers game over
if (ghosty.cy + ghosty.r >= canvasHeight) {
  triggerCollision(state, 'ground');
  return;
}

// Ceiling — clamp only, no game over
if (ghosty.cy - ghosty.r <= 0) {
  ghosty.y = ghosty.r - ghosty.height * 0.5;
  ghosty.vy = 0;
  // recompute cy after clamp
  ghosty.cy = ghosty.y + ghosty.height * 0.5;
}
```

### Early Exit Optimisation

Skip pipes that are entirely off-screen to the left or haven't reached Ghosty's x yet. For a small pipe count this is minor, but keeps the pattern correct:

```js
for (const pipe of state.pipes) {
  // skip pipes that can't possibly overlap Ghosty
  if (pipe.x + pipe.width < ghosty.cx - ghosty.r) continue;
  if (pipe.x > ghosty.cx + ghosty.r) continue;

  if (circleVsRect(ghosty.cx, ghosty.cy, ghosty.r, ...getTopHitbox(pipe)) ||
      circleVsRect(ghosty.cx, ghosty.cy, ghosty.r, ...getBottomHitbox(pipe))) {
    triggerCollision(state, 'pipe');
    return;
  }
}
```
