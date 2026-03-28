# Flappy Kiro

A browser-based retro endless scroller built with vanilla HTML5 Canvas and JavaScript. Guide Ghosty through an infinite stream of pipe obstacles, trigger gravity-flipping gates, and blast holes in pipes with a laser cannon.

No build tools. No frameworks. Open `index.html` in a browser (via a local server) and play.

---

## Quick Start

```bash
# Serve locally (required — game.js uses ES modules)
npx serve . --listen 8080

# Run property-based tests
npm test
```

Then open **http://localhost:8080** in your browser.

---

## Controls

| Input | Action |
|---|---|
| `Space` / Click / Tap | Flap (jump) |
| `L` | Fire laser |
| `Escape` / `P` | Pause / Resume |

---

## Special Mechanics

### Impossible Mode (Gravity Gate)
Red `FLIP` bars spawn randomly between pipe pairs. Flying through one reverses gravity for **10 seconds**. A countdown timer and progress bar appear in the top-left corner. When gravity is reversed, flap pushes you downward instead of up.

### Laser
Press `L` to fire a cyan laser beam from Ghosty. The beam punches a circular hole through the first pipe it hits — Ghosty can fly through the hole without dying. The laser takes **20 seconds** to recharge. A progress bar and countdown appear in the bottom-left corner.

---

## File Structure

```
index.html      — canvas element, loads game.js as ES module
config.js       — single CONFIG object with all tunable constants
game.js         — all game logic, systems, and game loop

assets/
  ghosty.png    — Ghosty sprite
  jump.wav      — flap sound effect
  game_over.wav — game over sound effect

*.test.js       — property-based tests (Vitest + fast-check)
```

---

## Architecture

The game is a **state machine** driving a `requestAnimationFrame` loop. All logic lives in plain object literals (no classes). Modules communicate exclusively through a shared `GameState` object — no module calls another module directly.

### Module Dependency Graph

```mermaid
graph TD
    A[index.html] -->|loads| B[config.js]
    A -->|loads as module| C[game.js]

    C --> IH[InputHandler]
    C --> PE[PhysicsEngine]
    C --> PM[PipeManager]
    C --> CD[CollisionDetector]
    C --> ST[ScoreTracker]
    C --> AP[AudioPlayer]
    C --> PS[ParticleSystem]
    C --> R[Renderer]
    C --> GGM[GravityGateManager]
    C --> LS[LaserSystem]
    C --> GS[GameState]

    IH -->|sets pendingFlap/Pause/Laser| GS
    PE -->|updates ghosty position| GS
    PM -->|manages pipes array| GS
    CD -->|reads ghosty + pipes| GS
    ST -->|reads/writes score + pipeSpeed| GS
    AP -->|side effects only| GS
    PS -->|reads/writes particles| GS
    GGM -->|reads/writes gravityGates + gravityReversed| GS
    LS -->|reads/writes laserBeam + laserCooldown| GS
    R -->|reads all — never mutates| GS
```

### Game Loop Sequence

```mermaid
sequenceDiagram
    participant RAF as requestAnimationFrame
    participant Loop as gameLoop
    participant Input as processInput
    participant Phys as PhysicsEngine
    participant Pipes as PipeManager
    participant Gates as GravityGateManager
    participant Laser as LaserSystem
    participant Col as CollisionDetector
    participant Score as ScoreTracker
    participant FX as ParticleSystem
    participant Render as Renderer

    RAF->>Loop: tick(timestamp)
    Loop->>Loop: dt = min((ts - last) / 1000, 0.05)
    Loop->>Input: processInput(state)
    Note over Input: clears pendingFlap/Pause/Laser flags

    alt state == PLAYING
        Loop->>Phys: update(ghosty, dt, canvasH, gravityReversed)
        Loop->>Pipes: update(dt, pipeSpeed)
        Loop->>Gates: update + checkCollect
        Loop->>Laser: update(dt)
        Loop->>Col: check(state, canvasH)
        Loop->>Score: checkAndScore(state)
        Loop->>FX: emit + update
    else state == IDLE
        Loop->>Phys: updateHover(ghosty, dt)
    end

    Loop->>Loop: updateClouds(dt)
    Loop->>Render: draw(state)
    Loop->>RAF: requestAnimationFrame(gameLoop)
```

### State Machine

```mermaid
stateDiagram-v2
    [*] --> IDLE : page load
    IDLE --> PLAYING : flap input
    PLAYING --> PAUSED : Escape / P
    PAUSED --> PLAYING : Escape / P
    PLAYING --> GAME_OVER : invincibility expires
    GAME_OVER --> IDLE : Space / tap
```

> Collisions don't immediately end the game. Instead they trigger an **invincibility window** (`INVINCIBILITY_DURATION` ms) during which screen shake and Ghosty's death animation play. The state transitions to `GAME_OVER` only when the timer expires.

---

## Systems Reference

### PhysicsEngine

Owns Ghosty's velocity and position. Supports gravity reversal.

```
applyFlap(ghosty, gravityReversed)   — sets vy to ±FLAP_VELOCITY
update(ghosty, dt, canvasH, reversed) — gravity → clamp → integrate → clamp edge → hitbox
updateHover(ghosty, dt)              — idle sine-wave animation (visual only)
reset(ghosty)                        — restore start position
```

Per-tick physics:
```
1. vy += GRAVITY * direction * dt
2. clamp vy to ±TERMINAL_VELOCITY
3. y  += vy * dt
4. clamp to canvas edge (ceiling or floor depending on gravity direction)
5. cx = x + w/2,  cy = y + h/2,  r = min(w,h)/2 - HITBOX_INSET
```

### PipeManager

Object-pooled pipe lifecycle. Pre-allocates `PIPE_POOL_SIZE` objects at init to avoid GC pressure.

```
init(canvas)          — pre-fill pool
update(dt, pipeSpeed) — scroll left, recycle off-screen pipes, spawn if needed
spawnIfNeeded()       — public alias used by tests
reset()               — return all active pipes to pool
getPipes()            — returns active pipe array
```

Spawn condition: rightmost pipe x < canvas.width (or no pipes exist).

### CollisionDetector

Circle (Ghosty) vs AABB (pipes). No `Math.sqrt` — uses squared distance.

```
circleVsRect(cx, cy, r, rx, ry, rw, rh) — clamp nearest point, compare dist²
getTopHitbox(pipe)                       — [x, 0, w, gapCenterY - GAP_SIZE/2]
getBottomHitbox(pipe, canvasH)           — [x, gapCenterY + GAP_SIZE/2, w, h]
check(state, canvasH)                    — returns { hit, type }
```

Holes punched by the laser are excluded from collision — Ghosty can pass through them safely.

### ScoreTracker

Increments score when `ghosty.cx > pipe.x + pipe.width/2`. Persists high score to `localStorage`. Increases `pipeSpeed` every `SPEED_MILESTONE` pipes up to `MAX_PIPE_SPEED`.

### GravityGateManager

Spawns red `FLIP` gate bars at a random y position midway between pipe pairs (`GRAVITY_GATE_CHANCE` probability). Collecting a gate toggles `state.gravityReversed` and resets `state.impossibleTimer` to `IMPOSSIBLE_DURATION`.

### LaserSystem

```
fire(state)   — if cooldown == 0: find nearest pipe, add hole, show beam, start cooldown
update(state, dt) — drain cooldown and beam flash timer
```

Holes are stored as `{ y, r }` on the pipe object and cleared when the pipe is recycled.

### ParticleSystem

Object-pooled particle effects. Emits 3–5 particles per tick from Ghosty's center while PLAYING. Each particle has random velocity with a slight upward bias and fades out over `PARTICLE_LIFETIME` ms.

### AudioPlayer

All `play()` calls wrapped in `.catch(() => {})`. Flap sounds use `cloneNode(true)` for overlapping playback. Audio context is unlocked on first user interaction to satisfy browser autoplay policy.

### Renderer

Read-only view of `GameState`. Draw order (back to front):

```
1. Sky fill (#87ceeb)
2. Haze overlay (rgba(255,255,255,0.08))
3. Clouds (per-cloud alpha + speed for parallax depth)
4. Pipes (two-pass: body then caps) + laser holes
5. Gravity gates
6. Particles
7. Ghosty (with invincibility flash)
8. Laser beam flash
9. Score popups (+1 floaters)
10. Score bar (bottom strip)
── ctx.restore() ──
11. State overlays (IDLE / PAUSED / GAME_OVER)
12. Impossible mode countdown (top-left)
13. Laser cooldown HUD (bottom-left)
```

---

## Data Models

### GameState

```js
{
  state: 'IDLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER',
  lastTimestamp: number,

  // Input flags
  pendingFlap: bool, pendingPause: bool, pendingLaser: bool,

  // Entities
  ghosty: Ghosty, pipes: PipePair[], clouds: Cloud[],

  // Scoring
  score: number, highScore: number, pipeSpeed: number,

  // Effects
  invincible: bool, invincibilityTimer: number,
  screenShake: { active: bool, timer: number },
  scorePopups: ScorePopup[], particles: Particle[],

  // Impossible mode
  gravityReversed: bool, impossibleTimer: number, gravityGates: GravityGate[],

  // Laser
  laserCooldown: number, laserBeam: { y, timer } | null,

  // Audio
  pendingScoreSound: bool, pendingGameOverSound: bool,
  musicEnabled: bool,
}
```

### Ghosty

```js
{
  x, y,           // top-left anchor (px)
  width, height,  // sprite dimensions
  vy,             // vertical velocity (px/s)
  cx, cy, r,      // circle hitbox (derived each physics tick)
  hoverTime, hoverOffset,  // idle animation
  animState, animTimer, animFrame  // sprite animation state machine
}
```

### PipePair

```js
{
  x,            // left edge (px)
  gapCenterY,   // vertical center of gap (px)
  width,        // pipe width (px)
  scored,       // true once Ghosty has passed
  holes,        // [{ y, r }] — laser holes (optional)
}
```

### Cloud

```js
{
  x, y,         // center position
  rx, ry,       // ellipse radii
  speed,        // scroll speed (px/s) — larger = closer
  alpha,        // opacity — larger = closer
}
```

---

## Parallax Cloud System

Clouds use a two-field parallax model. Larger, more opaque clouds scroll faster (closer to camera); smaller, faint clouds scroll slowly (distant).

```mermaid
graph LR
    subgraph Distant["Distant layer (slow, faint)"]
        C1["rx=35  speed=12  alpha=0.30"]
        C2["rx=38  speed=14  alpha=0.32"]
    end
    subgraph Mid["Mid layer"]
        C3["rx=45  speed=20  alpha=0.45"]
        C4["rx=48  speed=22  alpha=0.48"]
    end
    subgraph Close["Close layer (fast, opaque)"]
        C5["rx=60  speed=35  alpha=0.65"]
    end
    Distant --> Mid --> Close
```

Clouds wrap seamlessly — when a cloud exits the left edge it reappears on the right with a randomised y position.

---

## Collision Detection

Ghosty uses a **circle hitbox**. Pipes use **AABB rectangles**. Circle-vs-AABB uses the clamp method with squared distance (no `Math.sqrt`):

```mermaid
flowchart TD
    A[check called] --> B{state.invincible?}
    B -->|yes| Z[return hit:false]
    B -->|no| C{cy+r >= canvasH?}
    C -->|yes, normal gravity| D[return hit:true, ground]
    C -->|no| E{cy-r <= 0, reversed gravity?}
    E -->|yes| D
    E -->|no| F[loop pipes]
    F --> G{circleVsRect top or bottom?}
    G -->|yes| H{inside laser hole?}
    H -->|yes| F
    H -->|no| I[return hit:true, pipe]
    G -->|no| F
    F -->|done| Z
```

---

## Progressive Difficulty

```mermaid
graph LR
    S[score increments] --> M{score % SPEED_MILESTONE == 0?}
    M -->|no| S
    M -->|yes| C{pipeSpeed < MAX_PIPE_SPEED?}
    C -->|no| S
    C -->|yes| INC[pipeSpeed += SPEED_INCREMENT]
    INC --> CAP[clamp to MAX_PIPE_SPEED]
    CAP --> S
```

| Constant | Value | Description |
|---|---|---|
| `PIPE_SPEED` | 120 px/s | Starting speed |
| `SPEED_INCREMENT` | 15 px/s | Added per milestone |
| `SPEED_MILESTONE` | 5 pipes | How often speed increases |
| `MAX_PIPE_SPEED` | 400 px/s | Hard cap |

---

## Object Pooling

Both `PipeManager` and `ParticleSystem` use pre-allocated object pools to eliminate GC pressure during gameplay.

```mermaid
flowchart LR
    subgraph Pool["Pool (pre-allocated)"]
        P1[obj] & P2[obj] & P3[obj]
    end
    subgraph Active["Active list"]
        A1[obj] & A2[obj]
    end

    Pool -->|pool.pop()| Active
    Active -->|off-screen / dead| Pool
```

- Pipes: pool size `PIPE_POOL_SIZE` (10)
- Particles: pool size `PARTICLE_POOL_SIZE` (50)
- No `{}` or `[]` literals in the hot path

---

## Testing

Tests use **Vitest** + **fast-check** (property-based testing). Each property runs 100 iterations with randomly generated inputs.

```bash
npm test          # single-pass run
npx vitest        # watch mode
```

| File | Properties tested |
|---|---|
| `physics.test.js` | Flap velocity, gravity integration, terminal clamp, ceiling clamp, hitbox derivation |
| `state.test.js` | IDLE→PLAYING, GAME_OVER reset, pause round-trip, frozen updates |
| `pipe.test.js` | Spacing invariant, scrolling, gap size, gap bounds, off-screen removal |
| `collision.test.js` | Circle-vs-AABB, hitbox dimensions, ground trigger, invincibility suppression |
| `score.test.js` | Once-per-pipe scoring, localStorage round-trip, reset, speed milestones, speed cap |
| `effects.test.js` | Overlapping audio, screen shake on collision, particle emission |

Tag format used in every property test:
```js
// Feature: flappy-kiro, Property N: <description>
```

---

## CONFIG Reference

All tunable values live in `config.js`. Edit there — never use magic numbers in `game.js`.

| Constant | Value | Description |
|---|---|---|
| `GRAVITY` | 800 px/s² | Downward acceleration |
| `FLAP_VELOCITY` | -300 px/s | Upward impulse on flap |
| `TERMINAL_VELOCITY` | 900 px/s | Max fall speed |
| `PIPE_SPEED` | 120 px/s | Initial pipe scroll speed |
| `GAP_SIZE` | 140 px | Vertical gap between pipes |
| `PIPE_SPACING` | 350 px | Horizontal distance between pipe spawns |
| `HITBOX_INSET` | 8 px | Circle hitbox inset from sprite edge |
| `INVINCIBILITY_DURATION` | 600 ms | Post-collision grace period |
| `SCREEN_SHAKE_DURATION` | 400 ms | Screen shake length |
| `PARTICLE_LIFETIME` | 300 ms | Particle fade duration |
| `SCORE_POPUP_DURATION` | 600 ms | +1 float animation duration |
| `GRAVITY_GATE_CHANCE` | 0.35 | Probability of gate per pipe pair |
| `IMPOSSIBLE_DURATION` | 10 000 ms | Gravity reversal duration |
| `LASER_COOLDOWN` | 20 000 ms | Laser recharge time |
| `LASER_HOLE_RADIUS` | 28 px | Radius of laser hole in pipe |
