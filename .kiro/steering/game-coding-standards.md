# Game Coding Standards

Standards and patterns for the Flappy Kiro browser game codebase.

## File Structure

- `index.html` — canvas element, loads `config.js` then `game.js` via `<script>` tags
- `config.js` — single `CONFIG` object with all tunable constants, no logic
- `game.js` — all game logic, modules, and game loop

Never add a fourth file without a clear reason. Keep it minimal.

## Module Pattern

Use plain object literals with methods — no ES6 classes, no `new`, no `this` binding issues.

```js
// Good
const PhysicsEngine = {
  init(ghosty) { ... },
  update(dt, canvasHeight) { ... },
  reset(x, y) { ... }
};

// Avoid
class PhysicsEngine {
  constructor(ghosty) { ... }
}
```

Modules communicate exclusively through the shared `GameState` object. No module holds a reference to another module.

## Naming Conventions

| Thing | Convention | Example |
|---|---|---|
| Modules | PascalCase object literal | `PhysicsEngine`, `PipeManager` |
| Functions | camelCase | `applyFlap`, `checkAndScore` |
| Constants (CONFIG) | UPPER_SNAKE_CASE keys | `CONFIG.GRAVITY`, `CONFIG.GAP_SIZE` |
| Game state fields | camelCase | `state.pipeSpeed`, `state.invincible` |
| Local variables | camelCase | `dt`, `gapCenterY`, `nearestX` |
| Boolean fields | is/has prefix | `pipe.scored`, `state.invincible` |

## CONFIG Usage

Every magic number must live in `config.js`. No numeric literals in `game.js` except `0`, `1`, `2`, and `0.5`.

```js
// Good
ghosty.vy += CONFIG.GRAVITY * dt;

// Bad
ghosty.vy += 1800 * dt;
```

## Game Loop Rules

- Use `requestAnimationFrame` exclusively — never `setInterval` or `setTimeout` for the loop
- Cap delta time at `0.05` (50ms) to prevent physics spiral-of-death after tab switching
- Only update physics/pipes/collision when `state.state === 'PLAYING'`
- Always call `Renderer.draw(state)` every frame regardless of state

```js
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.05);
  state.lastTimestamp = timestamp;
  if (state.state === 'PLAYING') { /* update */ }
  Renderer.draw(state);
  requestAnimationFrame(gameLoop);
}
```

## Performance Rules

- No object literals `{}` or array literals `[]` inside the game loop body — allocate outside, reuse
- Use object pools for pipes (`CONFIG.PIPE_POOL_SIZE`) and particles (`CONFIG.PARTICLE_POOL_SIZE`)
- Recycle off-screen pipes and dead particles back to their pools instead of discarding
- Minimize `ctx.save()` / `ctx.restore()` — only use around screen shake translation
- Batch canvas draws by style: draw all pipes in one pass, all particles in one pass

## Collision Detection

- Ghosty uses a **circle hitbox**: `{ cx, cy, r }` — recompute each physics tick
- Pipes use **AABB rectangles**: `{ x, y, w, h }` — derived from `gapCenterY` and `CONFIG.GAP_SIZE`
- Circle-vs-AABB via clamp + distance check — no `Math.sqrt`, use squared distance

```js
function circleVsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}
```

## Audio

- Wrap every `audio.play()` in `.catch(() => {})` — never let autoplay errors surface
- Flap sound: `audio.cloneNode(true).play()` for overlapping instances
- All other sounds: reset `audio.currentTime = 0` then play
- Unlock audio context on first user interaction before attempting playback

## Error Handling

- Asset load failures (image, audio): fall back silently, never throw
- `localStorage` access: always wrap in `try/catch`, fall back to in-memory value
- Never use `console.error` in production paths — use `console.warn` at most

## Testing

- Test runner: Vitest (`npx vitest --run` for single-pass)
- Property tests: fast-check with `numRuns: 100` minimum
- Tag format above every property test:
  ```js
  // Feature: flappy-kiro, Property N: <description>
  ```
- Pure functions only in tests — no DOM, no canvas, no audio in unit/property tests
- Mock `AudioPlayer` and `Renderer` in integration tests

## Entity-Component Pattern

Flappy Kiro uses a lightweight data-oriented approach rather than a full ECS framework. Entities are plain data objects; modules act as systems that operate on them.

### Entities (data only)

```js
// Entity — pure data, no methods
const ghosty = {
  x: 0, y: 0, width: 32, height: 32,
  vy: 0, cx: 0, cy: 0, r: 12,
  hoverTime: 0, hoverOffset: 0
};

const pipe = {
  x: 0, gapCenterY: 0, width: 52, scored: false
};

const particle = {
  x: 0, y: 0, vx: 0, vy: 0,
  life: 0, maxLife: 0, size: 0, color: ''
};
```

### Systems (logic only)

Each module is a system that reads/writes entity data from `GameState`. Systems never own entity instances — they operate on whatever is in `state`.

| System | Entities it touches |
|---|---|
| `PhysicsEngine` | `state.ghosty` |
| `PipeManager` | `state.pipes`, pipe pool |
| `CollisionDetector` | `state.ghosty`, `state.pipes` |
| `ScoreTracker` | `state.pipes`, `state.score`, `state.pipeSpeed` |
| `ParticleSystem` | `state.particles`, particle pool |
| `Renderer` | all (read-only) |
| `AudioPlayer` | none (side effects only) |
| `InputHandler` | none (fires callbacks only) |

### Update order matters

Systems must run in this order each tick to avoid one-frame lag:

1. `PhysicsEngine.update` — move Ghosty first
2. `PipeManager.update` — then move pipes
3. `CollisionDetector.check` — check after both have moved
4. `ScoreTracker.checkAndScore` — score after collision check
5. `ParticleSystem.update` — update effects last

## Game Loop Structure

The loop has three distinct phases per tick:

```
INPUT → UPDATE → RENDER
```

- **Input phase**: `InputHandler` fires callbacks synchronously on browser events, setting a `pendingFlap` flag on `GameState`. The loop reads and clears this flag at the start of UPDATE.
- **Update phase**: all systems run in order (see above). Only runs when `state.state === 'PLAYING'`.
- **Render phase**: `Renderer.draw(state)` runs every tick regardless of state — it handles all overlays (idle, paused, game over) internally.

Never mix update logic into the render phase or vice versa.

## Memory Management

### Object Pooling Pattern

Both `PipeManager` and `ParticleSystem` use the same pool pattern:

```js
// Initialise pool with pre-allocated objects
const pool = [];
for (let i = 0; i < CONFIG.PIPE_POOL_SIZE; i++) {
  pool.push({ x: 0, gapCenterY: 0, width: 0, scored: false });
}

// Acquire from pool
function acquire() {
  return pool.length > 0 ? pool.pop() : { x: 0, gapCenterY: 0, width: 0, scored: false };
}

// Release back to pool
function release(obj) {
  if (pool.length < CONFIG.PIPE_POOL_SIZE) pool.push(obj);
}
```

- Always pre-fill pools at `init` time, not lazily
- Pool size is capped — if the pool is full, simply discard the released object
- Never hold a reference to a pooled object after releasing it

### Avoiding GC in the Hot Path

| Avoid | Use instead |
|---|---|
| `const result = {}` in loop | pre-allocated slot, mutate in place |
| `array.filter(...)` in loop | iterate with index, splice or swap-remove |
| `array.map(...)` in loop | for loop with pre-allocated output array |
| `Math.sqrt(...)` in collision | squared distance comparison |
| String concatenation in loop | template literal once, cache if repeated |

### Array Management

Remove elements from arrays without creating new arrays:

```js
// Swap-remove (order doesn't matter — use for pipes/particles)
function swapRemove(arr, i) {
  arr[i] = arr[arr.length - 1];
  arr.pop();
}

// Iterate backwards when removing during loop
for (let i = pipes.length - 1; i >= 0; i--) {
  if (pipes[i].x + pipes[i].width < 0) {
    release(pipes[i]);
    swapRemove(pipes, i);
  }
}
```
