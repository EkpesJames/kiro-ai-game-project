# Design Document: Flappy Kiro

## Overview

Flappy Kiro is a minimal multi-file browser game built on HTML5 Canvas with vanilla JavaScript. There are no build tools, frameworks, or server dependencies. The player guides Ghosty — a ghost sprite — through an endless stream of pipe obstacles by tapping or clicking to flap upward against gravity.

The game is structured as a state machine driving a `requestAnimationFrame` game loop. All physics are delta-time scaled for frame-rate independence. Visual style is retro/sketchy with screen shake, particle trails, and floating "+1" score animations.

Key design goals:
- Three-file structure: `index.html`, `config.js`, `game.js`
- `config.js` loaded before `game.js` in `index.html`; exposes a single `CONFIG` object with all tunable constants
- No external libraries (pure Canvas 2D API)
- Clean separation of concerns via module-style objects (no classes required)

---

## Architecture

The game is organized into a set of logical modules that communicate through a shared `GameState` object. There is no framework — modules are plain JS objects with methods.

```mermaid
graph TD
    A[index.html] --> B[config.js]
    A[index.html] --> C[game.js]
    C --> D[InputHandler]
    C --> E[PhysicsEngine]
    C --> F[CollisionDetector]
    C --> G[ScoreTracker]
    C --> H[AudioPlayer]
    C --> I[Renderer]
    C --> J[ParticleSystem]
    C --> K[PipeManager]
    C --> L[GameState]

    D -->|flap / pause| L
    E -->|updates position| L
    F -->|reads positions| L
    F -->|writes collision| L
    G -->|reads/writes score| L
    H -->|reads state| L
    I -->|reads all| L
    J -->|reads/writes particles| L
    K -->|reads/writes pipes| L
```

`config.js` is loaded first via a `<script>` tag before `game.js` in `index.html`, making the `CONFIG` object available globally to all game code.

### Game Loop

```mermaid
sequenceDiagram
    participant RAF as requestAnimationFrame
    participant Loop as gameLoop(timestamp)
    participant Physics as PhysicsEngine
    participant Pipes as PipeManager
    participant Collision as CollisionDetector
    participant Score as ScoreTracker
    participant Particles as ParticleSystem
    participant Render as Renderer

    RAF->>Loop: tick(timestamp)
    Loop->>Loop: compute deltaTime
    alt state == PLAYING
        Loop->>Physics: update(deltaTime)
        Loop->>Pipes: update(deltaTime)
        Loop->>Collision: check()
        Loop->>Score: check(pipes)
        Loop->>Particles: update(deltaTime)
    end
    Loop->>Render: draw()
    Loop->>RAF: requestAnimationFrame
```

### State Machine

```mermaid
stateDiagram-v2
    [*] --> IDLE : page load
    IDLE --> PLAYING : flap input
    PLAYING --> PAUSED : Escape / P
    PAUSED --> PLAYING : Escape / P
    PLAYING --> GAME_OVER : collision / ground
    GAME_OVER --> IDLE : Space / tap
```

---

## Components and Interfaces

### File Structure

```
index.html      — canvas, <script src="config.js">, <script src="game.js">
config.js       — exports CONFIG object with all tunable constants
game.js         — all game logic, modules, and game loop
```

### Constants (config.js)

All tunable values live in `config.js` as properties of a single `CONFIG` object:

```js
const CONFIG = {
  GRAVITY:                1800,  // px/s²
  FLAP_VELOCITY:          -520,  // px/s (upward)
  TERMINAL_VELOCITY:       900,  // px/s (downward max)
  PIPE_SPACING:            280,  // px between pipe spawn points
  GAP_SIZE:                160,  // px vertical gap
  PIPE_SPEED:              200,  // px/s initial
  SPEED_INCREMENT:          15,  // px/s per milestone
  MAX_PIPE_SPEED:          400,  // px/s cap
  SPEED_MILESTONE:           5,  // pipes passed per speed increase
  HITBOX_INSET:              8,  // px inset on each side of Ghosty sprite
  INVINCIBILITY_DURATION:  600,  // ms
  SCREEN_SHAKE_DURATION:   400,  // ms
  PARTICLE_LIFETIME:       300,  // ms
  SCORE_POPUP_DURATION:    600,  // ms
  PIPE_POOL_SIZE:           10,  // pre-allocated PipePair objects in pool
  PARTICLE_POOL_SIZE:       50,  // pre-allocated Particle objects in pool
};
```

All game code references constants as `CONFIG.GRAVITY`, `CONFIG.FLAP_VELOCITY`, etc.
    B --> D[PhysicsEngine]
    B --> E[CollisionDetector]
    B --> F[ScoreTracker]
    B --> G[AudioPlayer]
    B --> H[Renderer]
    B --> I[ParticleSystem]
    B --> J[PipeManager]
    B --> K[GameState]

    C -->|flap / pause| K
    D -->|updates position| K
    E -->|reads positions| K
    E -->|writes collision| K
    F -->|reads/writes score| K
    G -->|reads state| K
    H -->|reads all| K
    I -->|reads/writes particles| K
    J -->|reads/writes pipes| K
```

### Game Loop

```mermaid
sequenceDiagram
    participant RAF as requestAnimationFrame
    participant Loop as gameLoop(timestamp)
    participant Physics as PhysicsEngine
    participant Pipes as PipeManager
    participant Collision as CollisionDetector
    participant Score as ScoreTracker
    participant Particles as ParticleSystem
    participant Render as Renderer

    RAF->>Loop: tick(timestamp)
    Loop->>Loop: compute deltaTime
    alt state == PLAYING
        Loop->>Physics: update(deltaTime)
        Loop->>Pipes: update(deltaTime)
        Loop->>Collision: check()
        Loop->>Score: check(pipes)
        Loop->>Particles: update(deltaTime)
    end
    Loop->>Render: draw()
    Loop->>RAF: requestAnimationFrame
```

### State Machine

```mermaid
stateDiagram-v2
    [*] --> IDLE : page load
    IDLE --> PLAYING : flap input
    PLAYING --> PAUSED : Escape / P
    PAUSED --> PLAYING : Escape / P
    PLAYING --> GAME_OVER : collision / ground
    GAME_OVER --> IDLE : Space / tap
```

---

## Components and Interfaces

### Constants (tunable)

```js
const GRAVITY            = 1800;   // px/s²
const FLAP_VELOCITY      = -520;   // px/s (upward)
const TERMINAL_VELOCITY  = 900;    // px/s (downward max)
const PIPE_SPACING       = 280;    // px between pipe spawn points
const GAP_SIZE           = 160;    // px vertical gap
const PIPE_SPEED         = 200;    // px/s initial
const SPEED_INCREMENT    = 15;     // px/s per milestone
const MAX_PIPE_SPEED     = 400;    // px/s cap
const SPEED_MILESTONE    = 5;      // pipes passed per speed increase
const HITBOX_INSET       = 8;      // px inset on each side of Ghosty sprite
const INVINCIBILITY_DURATION = 600; // ms
### InputHandler

Listens for `keydown`, `click`, and `touchstart` events on the document/canvas.

```js
InputHandler = {
  init(canvas, onFlap, onPause),
  destroy()   // removes event listeners
}
```

- `onFlap()` — called on Space / click / tap
- `onPause()` — called on Escape / P

### PhysicsEngine

Owns Ghosty's velocity and position updates.

```js
PhysicsEngine = {
  init(ghosty),
  applyFlap(),                    // sets vy = CONFIG.FLAP_VELOCITY
  update(deltaTime, canvasHeight), // applies gravity, clamps, moves, updates cx/cy
  reset(startX, startY)
}
```

### PipeManager

Manages the pool of active pipe pairs using object pooling to avoid GC pressure.

```js
PipeManager = {
  init(canvas),
  update(deltaTime),   // scrolls pipes; recycles off-screen pipes back to pool
  spawnIfNeeded(),     // takes from pool (or allocates) when rightmost pipe < canvas.width + CONFIG.PIPE_SPACING
  reset(),
  getPipes()           // returns array of active PipePair
}
```

Internally maintains a fixed-size pool array of `CONFIG.PIPE_POOL_SIZE` pre-allocated `PipePair` objects. When a pipe scrolls off-screen its properties are reset and it is returned to the pool. `spawnIfNeeded` takes from the pool when available, otherwise allocates a new object.

### CollisionDetector

```js
CollisionDetector = {
  check(ghosty, pipes, canvasHeight) // returns CollisionResult
}
// CollisionResult: { hit: bool, type: 'pipe' | 'ground' | null }
```

Ghosty uses a **circle hitbox**: center `(cx, cy)` derived from the sprite center, radius `r = (min(width, height) / 2) - CONFIG.HITBOX_INSET`. Stored as `{ cx, cy, r }` on the Ghosty object (or derived each frame).

Each pipe segment uses an **AABB rectangle hitbox** `{ x, y, w, h }` matching its visible bounds.

Circle-vs-AABB collision: find the closest point on the rectangle to the circle center using `clamp`, then check if the distance from that point to the circle center is less than `r`.

Ground/ceiling detection uses the circle bounds: `cy + r >= canvasHeight` triggers game over; `cy - r <= 0` clamps position without triggering game over.

### ScoreTracker

```js
ScoreTracker = {
  init(),
  reset(),
  checkAndScore(ghosty, pipes),  // increments score when ghosty passes pipe center
  getScore(),
  getHighScore(),
  saveHighScore()                // writes to localStorage
}
```

### AudioPlayer

```js
AudioPlayer = {
  init(),                  // loads Audio objects, sets up unlock on first interaction
  playFlap(),
  playScore(),
  playGameOver(),
  toggleMusic(),
  pauseMusic(),
  resumeMusic()
}
```

Overlapping flap sounds are handled by cloning the Audio node (`audio.cloneNode(true).play()`).

### ParticleSystem

```js
ParticleSystem = {
  emit(x, y),              // spawns a burst of particles at position
  update(deltaTime),
  draw(ctx),
  reset()
}
```

### Renderer

```js
Renderer = {
  init(canvas, assets),
  draw(gameState)          // draws everything based on current state
}
```

Internally calls sub-draw functions: `drawBackground`, `drawClouds`, `drawPipes`, `drawGhosty`, `drawParticles`, `drawScoreBar`, `drawOverlay`, `drawScreenShake`.

---

## Data Models

### GameState

The central shared object passed to all modules.

```js
{
  state: 'IDLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER',
  ghosty: Ghosty,
  pipes: PipePair[],
  score: number,
  highScore: number,
  pipeSpeed: number,
  invincible: boolean,
  invincibilityTimer: number,   // ms remaining
  screenShake: {
    active: boolean,
    timer: number               // ms remaining
  },
  scorePopups: ScorePopup[],
  particles: Particle[],
  musicEnabled: boolean,
  lastTimestamp: number         // for deltaTime calculation
}
```

### Ghosty

```js
{
  x: number,        // canvas px (top-left of sprite)
  y: number,        // canvas px (top-left of sprite)
  width: number,    // sprite width
  height: number,   // sprite height
  vy: number,       // vertical velocity px/s
  hoverOffset: number,  // for idle hover animation
  hoverTime: number,    // accumulated time for hover sine wave
  // Circle hitbox (derived each frame or kept in sync):
  cx: number,       // circle center x = x + width / 2
  cy: number,       // circle center y = y + height / 2
  r: number         // radius = (min(width, height) / 2) - CONFIG.HITBOX_INSET
}
```

The circle hitbox fields `cx`, `cy`, `r` are recomputed whenever `x`, `y`, or sprite dimensions change.

### PipePair

```js
{
  x: number,          // left edge of both pipes
  gapCenterY: number, // vertical center of the gap
  width: number,      // pipe width (fixed)
  scored: boolean     // true once Ghosty has passed this pair
}
```

Top pipe hitbox: `{ x: pair.x, y: 0, w: pair.width, h: gapCenterY - CONFIG.GAP_SIZE/2 }`
Bottom pipe hitbox: `{ x: pair.x, y: gapCenterY + CONFIG.GAP_SIZE/2, w: pair.width, h: canvasHeight - (gapCenterY + CONFIG.GAP_SIZE/2) }`

### Particle

```js
{
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,    // ms remaining
  maxLife: number, // ms total lifetime
  size: number,    // radius px
  color: string
}
```

### ScorePopup

```js
{
  x: number,
  y: number,
  life: number,    // ms remaining
  maxLife: number  // SCORE_POPUP_DURATION
}
```

### Assets

```js
{
  ghostyImg: HTMLImageElement,
  jumpAudio: HTMLAudioElement,
  gameOverAudio: HTMLAudioElement
}
```

---

## Key Algorithms

### Game Loop

```js
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.05); // cap at 50ms
  state.lastTimestamp = timestamp;

  if (state.state === 'PLAYING') {
    PhysicsEngine.update(dt, canvas.height);
    PipeManager.update(dt);
    CollisionDetector.check(state);
    ScoreTracker.checkAndScore(state);
    ParticleSystem.update(dt);
    updateInvincibility(dt);
    updateScreenShake(dt);
    updateScorePopups(dt);
  }

  Renderer.draw(state);
  requestAnimationFrame(gameLoop);
}
```

Delta time is capped at 50ms to prevent large physics jumps after tab switching or pausing.

### Physics Update

```js
function update(dt, canvasHeight) {
  ghosty.vy += CONFIG.GRAVITY * dt;
  if (ghosty.vy > CONFIG.TERMINAL_VELOCITY) ghosty.vy = CONFIG.TERMINAL_VELOCITY;
  ghosty.y += ghosty.vy * dt;
  // clamp top
  if (ghosty.y < 0) { ghosty.y = 0; ghosty.vy = 0; }
  // update circle hitbox
  ghosty.cx = ghosty.x + ghosty.width / 2;
  ghosty.cy = ghosty.y + ghosty.height / 2;
}
```

### Collision Detection (Circle vs AABB)

```js
function circleVsRect(cx, cy, r, rx, ry, rw, rh) {
  // find closest point on rect to circle center
  const nearestX = Math.max(rx, Math.min(cx, rx + rw));
  const nearestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < r * r;
}

function check(state) {
  if (state.invincible) return;
  const { cx, cy, r } = state.ghosty;
  // ground check
  if (cy + r >= canvas.height) { triggerCollision(state, 'ground'); return; }
  // ceiling clamp (no game over)
  if (cy - r <= 0) { state.ghosty.y = r - state.ghosty.height / 2; state.ghosty.vy = 0; return; }
  // pipe checks
  for (const pipe of state.pipes) {
    if (circleVsRect(cx, cy, r, ...getTopHitbox(pipe)) ||
        circleVsRect(cx, cy, r, ...getBottomHitbox(pipe))) {
      triggerCollision(state, 'pipe');
      return;
    }
  }
}
```

`getTopHitbox` and `getBottomHitbox` return `[x, y, w, h]` tuples matching the visible pipe area.

### Pipe Spawning with Object Pool

```js
function spawnIfNeeded() {
  const rightmost = pipes.reduce((max, p) => Math.max(max, p.x), -Infinity);
  if (rightmost < canvas.width + CONFIG.PIPE_SPACING || pipes.length === 0) {
    const margin = 80;
    const minY = margin + CONFIG.GAP_SIZE / 2;
    const maxY = canvas.height - SCORE_BAR_HEIGHT - margin - CONFIG.GAP_SIZE / 2;
    const gapCenterY = minY + Math.random() * (maxY - minY);
    // take from pool if available, otherwise allocate
    const pipe = pool.length > 0 ? pool.pop() : {};
    pipe.x = canvas.width + PIPE_WIDTH;
    pipe.gapCenterY = gapCenterY;
    pipe.width = PIPE_WIDTH;
    pipe.scored = false;
    pipes.push(pipe);
  }
}

function update(dt) {
  for (let i = pipes.length - 1; i >= 0; i--) {
    pipes[i].x -= state.pipeSpeed * dt;
    if (pipes[i].x + pipes[i].width < 0) {
      // recycle: reset and return to pool
      const recycled = pipes.splice(i, 1)[0];
      if (pool.length < CONFIG.PIPE_POOL_SIZE) pool.push(recycled);
    }
  }
  spawnIfNeeded();
}
```

The pool is initialized at startup with `CONFIG.PIPE_POOL_SIZE` pre-allocated objects so no allocation occurs during steady-state gameplay.

### Screen Shake

```js
function applyScreenShake(ctx, state) {
  if (!state.screenShake.active) return;
  const intensity = (state.screenShake.timer / CONFIG.SCREEN_SHAKE_DURATION) * 8;
  const dx = (Math.random() - 0.5) * 2 * intensity;
  const dy = (Math.random() - 0.5) * 2 * intensity;
  ctx.translate(dx, dy);
}
```

Applied via `ctx.save()` / `ctx.translate()` / draw / `ctx.restore()`.

### Idle Hover Animation

```js
ghosty.hoverTime += dt;
ghosty.hoverOffset = Math.sin(ghosty.hoverTime * 3) * 6; // ±6px at ~0.5Hz
```

### Scoring

```js
function checkAndScore(state) {
  for (const pipe of state.pipes) {
    const pipeCenter = pipe.x + pipe.width / 2;
    const ghostyCenter = state.ghosty.x + state.ghosty.width / 2;
    if (!pipe.scored && ghostyCenter > pipeCenter) {
      pipe.scored = true;
      state.score++;
      AudioPlayer.playScore();
      spawnScorePopup(state);
      checkSpeedIncrease(state);
    }
  }
}
```

### Speed Progression

```js
function checkSpeedIncrease(state) {
  if (state.score % CONFIG.SPEED_MILESTONE === 0 && state.pipeSpeed < CONFIG.MAX_PIPE_SPEED) {
    state.pipeSpeed = Math.min(state.pipeSpeed + CONFIG.SPEED_INCREMENT, CONFIG.MAX_PIPE_SPEED);
  }
}
```

### Audio Unlock (autoplay policy)

```js
function init() {
  // pre-load audio objects but don't play
  document.addEventListener('click', unlockAudio, { once: true });
  document.addEventListener('keydown', unlockAudio, { once: true });
  document.addEventListener('touchstart', unlockAudio, { once: true });
}
function unlockAudio() {
  // play and immediately pause a silent buffer to unlock the audio context
  jumpAudio.play().then(() => jumpAudio.pause()).catch(() => {});
}
```

---


## Performance

### 60fps Optimization Guidelines

**Timing mechanism**: `requestAnimationFrame` is the sole timing mechanism. Never use `setInterval` or `setTimeout` for the game loop.

**Delta time cap**: Delta time is capped at 50ms per tick. This prevents the "spiral of death" where a slow frame causes a large physics step, which causes another slow frame.

**Pipe object pool**: `PipeManager` maintains a fixed pool of `CONFIG.PIPE_POOL_SIZE` pre-allocated `PipePair` objects. Off-screen pipes are reset and returned to the pool rather than garbage-collected, eliminating GC pressure from repeated allocation/deallocation during steady-state gameplay.

**Particle object pool**: `ParticleSystem` uses the same pooling approach with a fixed array of `CONFIG.PARTICLE_POOL_SIZE` pre-allocated `Particle` objects. Dead particles (life ≤ 0) are recycled back into the pool rather than discarded.

**No per-frame object allocation in hot paths**: The game loop body must not contain `{}` or `[]` literals that create new objects on every tick. All transient data should use pre-allocated slots or primitive locals.

**Canvas state minimization**: Minimize `ctx.save()` / `ctx.restore()` calls. Batch all draws that share the same style (fill color, stroke, font) together to avoid redundant state changes. Only save/restore around screen shake translation.

**Off-screen canvas (optional)**: If pipe rendering becomes a bottleneck, pipes can be pre-rendered to an off-screen canvas and composited with `drawImage`. This is an optional optimization — profile before applying.

---


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Flap in Idle transitions to Playing

*For any* game in the IDLE state, triggering a flap action should cause the game state to become PLAYING.

**Validates: Requirements 2.4**

---

### Property 2: Flap sets velocity to FLAP_VELOCITY

*For any* Ghosty with any current vertical velocity, calling `applyFlap()` should set `vy` to exactly `FLAP_VELOCITY`, regardless of the previous value.

**Validates: Requirements 2.5, 3.2**

---

### Property 3: Flap in Game Over resets and transitions to Idle

*For any* game in the GAME_OVER state with any score and any set of active pipes, triggering a flap action should produce a game in the IDLE state with score equal to 0 and an empty pipe list.

**Validates: Requirements 2.6, 2.9, 7.4**

---

### Property 4: Pause toggle is a round-trip

*For any* game in the PLAYING state, toggling pause twice (pause then resume) should return the game to the PLAYING state. Conversely, for any game in the PAUSED state, toggling pause should produce the PLAYING state.

**Validates: Requirements 2.7, 2.8, 11.1, 11.4**

---

### Property 5: Physics update applies gravity and integrates position

*For any* Ghosty with initial position `y0` and velocity `vy0`, and any delta time `dt`, after one physics update the new velocity should be `vy0 + GRAVITY * dt` (before clamping) and the new position should be `y0 + newVy * dt`.

**Validates: Requirements 3.1, 3.3**

---

### Property 6: Terminal velocity clamp

*For any* Ghosty whose velocity after gravity application would exceed `TERMINAL_VELOCITY`, the resulting `vy` should be clamped to exactly `TERMINAL_VELOCITY`.

**Validates: Requirements 3.4**

---

### Property 7: Top edge clamp does not trigger Game Over

*For any* physics update that would move Ghosty above `y = 0`, Ghosty's position should be clamped to `y = 0` and the game state should remain PLAYING (not transition to GAME_OVER).

**Validates: Requirements 3.5, 5.7**

---

### Property 8: Pipe spacing invariant

*For any* sequence of generated pipe pairs, the horizontal distance between the x-coordinates of consecutive pipe spawn points should equal `PIPE_SPACING`.

**Validates: Requirements 4.1**

---

### Property 9: Pipe scrolling by speed × delta time

*For any* pipe at position `x0` and any delta time `dt`, after one update tick the pipe's x-coordinate should equal `x0 - pipeSpeed * dt`.

**Validates: Requirements 4.2**

---

### Property 10: Gap size invariant

*For any* generated pipe pair, the vertical distance between the bottom of the top pipe and the top of the bottom pipe should equal exactly `GAP_SIZE`.

**Validates: Requirements 4.4**

---

### Property 11: Gap center within safe bounds

*For any* generated pipe pair on a canvas of height `H`, the `gapCenterY` should satisfy `margin + GAP_SIZE/2 ≤ gapCenterY ≤ H - SCORE_BAR_HEIGHT - margin - GAP_SIZE/2`, ensuring the entire gap is visible.

**Validates: Requirements 4.5**

---

### Property 12: Speed increments at score milestones

*For any* game state where `score % SPEED_MILESTONE === 0` and `pipeSpeed < MAX_PIPE_SPEED`, after a scoring event the new `pipeSpeed` should equal `min(old_pipeSpeed + SPEED_INCREMENT, MAX_PIPE_SPEED)`.

**Validates: Requirements 4.6**

---

### Property 13: Pipe speed cap invariant

*For any* game state at any point in time, `pipeSpeed` should never exceed `MAX_PIPE_SPEED`.

**Validates: Requirements 4.7**

---

### Property 14: Off-screen pipes are removed

*For any* pipe whose right edge (`x + width`) is less than 0, after the next update tick that pipe should not appear in the active pipe list.

**Validates: Requirements 4.8, 10.2**

---

### Property 15: Ghosty circle hitbox derivation

*For any* Ghosty at position `(x, y)` with dimensions `(w, h)`, the computed circle hitbox should have center `cx = x + w/2`, `cy = y + h/2`, and radius `r = (min(w, h) / 2) - CONFIG.HITBOX_INSET`.

**Validates: Requirements 5.2**

---

### Property 15b: Circle-vs-AABB correctness

*For any* circle `(cx, cy, r)` and rectangle `(rx, ry, rw, rh)`, if the distance from `(cx, cy)` to the nearest point on the rectangle is greater than or equal to `r`, the detector should return `false`; if the circle center is within `r` of any point on the rectangle boundary or interior, the detector should return `true`.

**Validates: Requirements 5.1, 5.3**

---

### Property 16: Pipe hitbox dimensions match visible area

*For any* pipe pair with `gapCenterY` and `CONFIG.GAP_SIZE`, the top pipe hitbox height should equal `gapCenterY - CONFIG.GAP_SIZE/2` and the bottom pipe hitbox should start at `gapCenterY + CONFIG.GAP_SIZE/2` and extend to the canvas bottom.

**Validates: Requirements 5.3, 5.4**

---

### Property 17: Ground collision triggers Game Over

*For any* game state where Ghosty's hitbox bottom edge is greater than or equal to `canvasHeight`, the collision detector should trigger a transition to GAME_OVER.

**Validates: Requirements 5.5, 5.6**

---

### Property 18: Invincibility window suppresses repeated collisions

*For any* game state immediately after a collision is detected, subsequent collision checks within `INVINCIBILITY_DURATION` milliseconds should not trigger additional collision responses or state transitions. After `INVINCIBILITY_DURATION` expires, the game should transition to GAME_OVER.

**Validates: Requirements 5.9, 5.10, 5.11**

---

### Property 19: Score increments exactly once per pipe pass

*For any* pipe pair, the score should increment by exactly 1 when Ghosty's center x crosses the pipe's center x, and should not increment again for the same pipe pair.

**Validates: Requirements 6.1**

---

### Property 20: High score persistence round-trip

*For any* game over where `score > highScore`, after saving, reading the high score key from `localStorage` should return a value equal to `score`. Subsequent game sessions should load this persisted value.

**Validates: Requirements 6.4, 6.5**

---

### Property 21: Score resets to 0 on game reset

*For any* game state with any score value, after a game reset the score should be exactly 0.

**Validates: Requirements 6.6**

---

### Property 22: Updates are frozen in non-playing states

*For any* game in the PAUSED or GAME_OVER state, calling the physics update, pipe update, or score check functions should leave all game state values (Ghosty position, pipe positions, score) unchanged.

**Validates: Requirements 7.3, 11.2**

---

### Property 23: Screen shake is triggered on collision

*For any* collision event, `screenShake.active` should be set to `true` and `screenShake.timer` should be set to `SCREEN_SHAKE_DURATION`.

**Validates: Requirements 9.6**

---

### Property 24: Particles are emitted from Ghosty during Playing

*For any* game loop tick in the PLAYING state, the particle system should emit at least one particle originating at Ghosty's current position.

**Validates: Requirements 9.7**

---

### Property 25: Overlapping audio playback

*For any* sequence of rapid flap inputs, each flap should produce an independent audio playback instance so that sounds overlap rather than being suppressed.

**Validates: Requirements 8.2**

---

## Error Handling

### Asset Loading Failures

- If `ghosty.png` fails to load, the game should fall back to rendering a simple rectangle placeholder so gameplay is still possible.
- If audio files fail to load or are blocked by autoplay policy, the game should continue silently without throwing errors. All `audio.play()` calls are wrapped in `.catch(() => {})`.

### Invalid localStorage

- If `localStorage` is unavailable (private browsing, quota exceeded), `ScoreTracker` catches the exception and treats the high score as 0 for the session.

### Delta Time Spike

- Delta time is capped at 50ms (equivalent to ~20fps) to prevent large physics jumps after tab switching, focus loss, or debugger pauses.

### Canvas Resize

- The canvas dimensions are fixed at initialization. If the window resizes, the game continues at the original resolution. A future enhancement could handle resize events.

### Rapid Input

- Multiple flap inputs in a single frame are coalesced — only one flap is applied per game loop tick to prevent velocity stacking.

---

## Testing Strategy

### Dual Testing Approach

Both unit tests and property-based tests are required. They are complementary:
- Unit tests catch concrete bugs with specific known inputs and verify integration points.
- Property-based tests verify universal correctness across a wide range of generated inputs.

### Property-Based Testing

**Library**: [fast-check](https://github.com/dubzzz/fast-check) (JavaScript, browser and Node compatible, no build tools required for Node-based test runner).

**Configuration**: Each property test runs a minimum of 100 iterations (`numRuns: 100`).

**Tag format**: Each test file includes a comment above each property test:
```
// Feature: flappy-kiro, Property N: <property text>
```

Each of the 26 correctness properties above maps to exactly one property-based test. Example:

```js
// Feature: flappy-kiro, Property 2: Flap sets velocity to CONFIG.FLAP_VELOCITY
test('applyFlap always sets vy to CONFIG.FLAP_VELOCITY', () => {
  fc.assert(fc.property(
    fc.float({ min: -2000, max: 2000 }),
    (initialVy) => {
      const ghosty = { vy: initialVy };
      applyFlap(ghosty);
      return ghosty.vy === CONFIG.FLAP_VELOCITY;
    }
  ), { numRuns: 100 });
});
```

```js
// Feature: flappy-kiro, Property 6: Terminal velocity clamp
test('vy never exceeds CONFIG.TERMINAL_VELOCITY after physics update', () => {
  fc.assert(fc.property(
    fc.float({ min: 0, max: 0.1 }),   // dt
    fc.float({ min: -2000, max: 2000 }), // initial vy
    (dt, vy0) => {
      const ghosty = { y: 100, vy: vy0 };
      updatePhysics(ghosty, dt, 600);
      return ghosty.vy <= CONFIG.TERMINAL_VELOCITY;
    }
  ), { numRuns: 100 });
});
```

```js
// Feature: flappy-kiro, Property 20: High score persistence round-trip
test('saving high score then loading returns same value', () => {
  fc.assert(fc.property(
    fc.integer({ min: 0, max: 10000 }),
    (score) => {
      saveHighScore(score);
      return loadHighScore() === score;
    }
  ), { numRuns: 100 });
});
```

### Unit Tests

Unit tests focus on:
- Specific state transition examples (idle → playing, playing → game over)
- Integration between ScoreTracker and PipeManager (score increments at correct moment)
- Edge cases: score = 0 reset, pipe at exact canvas edge, Ghosty exactly at top/bottom boundary
- Audio trigger verification (mock AudioPlayer, assert `playFlap` called on flap input)
- Renderer overlay text (assert "Game Over" text present in game-over state, "Paused" in paused state)

**Test runner**: [Vitest](https://vitest.dev/) (zero-config, Node-based, compatible with vanilla JS modules).

Run tests with:
```
npx vitest --run
```

### Coverage Goals

| Area | Approach |
|---|---|
| Physics (gravity, flap, clamp) | Property tests (P2, P5, P6, P7) |
| Pipe generation & scrolling | Property tests (P8–P14) |
| Collision detection | Property tests (P15, P15b–P18) |
| Scoring & persistence | Property tests (P19–P21) |
| State transitions | Property tests (P1, P3, P4) + unit examples |
| Audio triggers | Unit examples |
| Renderer overlays | Unit examples |
| Screen shake & particles | Property tests (P23, P24) |
