# Game Mechanics

Physics constants, movement algorithms, and game mechanics reference for Flappy Kiro.
Values are sourced from `game-config.json` and take precedence over any defaults in the design doc.

---

## Physics Constants

All values live in `config.js` as `CONFIG.*`. The authoritative tuned values are:

| Constant | Value | Unit | Description |
|---|---|---|---|
| `GRAVITY` | 800 | px/s² | Downward acceleration applied every tick |
| `FLAP_VELOCITY` | -300 | px/s | Vertical velocity set on flap (negative = up) |
| `TERMINAL_VELOCITY` | 900 | px/s | Maximum downward speed |
| `PIPE_SPEED` | 120 | px/s | Initial leftward pipe scroll speed |
| `GAP_SIZE` | 140 | px | Vertical gap between top and bottom pipe |
| `PIPE_SPACING` | 350 | px | Horizontal distance between pipe spawn points |
| `SPEED_INCREMENT` | 15 | px/s | Speed added per milestone |
| `MAX_PIPE_SPEED` | 400 | px/s | Speed cap |
| `SPEED_MILESTONE` | 5 | pipes | Score interval that triggers speed increase |
| `HITBOX_INSET` | 8 | px | Inset from sprite edge to circle hitbox edge |

---

## Ghosty Movement Algorithm

### Per-tick update (PhysicsEngine.update)

```
1. Apply gravity:      vy += GRAVITY * dt
2. Clamp terminal:     vy = min(vy, TERMINAL_VELOCITY)
3. Integrate position: y += vy * dt
4. Clamp ceiling:      if y < 0 → y = 0, vy = 0
5. Update hitbox:      cx = x + width/2
                       cy = y + height/2
                       r  = min(width, height)/2 - HITBOX_INSET
```

### Flap impulse (PhysicsEngine.applyFlap)

```
vy = FLAP_VELOCITY   (overrides current velocity entirely)
```

Flap does not add to velocity — it replaces it. This gives consistent, predictable jump height regardless of current fall speed.

### Idle hover animation

```
hoverTime += dt
hoverOffset = sin(hoverTime * 3) * 6    // ±6px at ~0.48Hz
renderY = y + hoverOffset               // applied in Renderer only, not to physics y
```

The hover offset is purely visual — never write it back to `ghosty.y`.

---

## Pipe Mechanics

### Spawn condition

A new pipe pair spawns when the rightmost active pipe's x-coordinate is less than `canvas.width`. The spawn x is always `canvas.width + PIPE_WIDTH` (just off the right edge).

```
if (rightmostPipeX < canvas.width || pipes.length === 0) → spawn
```

### Gap positioning

Gap center is randomised uniformly within safe vertical bounds each spawn:

```
margin  = 80                                    // px from top/bottom edges
minY    = margin + GAP_SIZE / 2
maxY    = canvasHeight - SCORE_BAR_HEIGHT - margin - GAP_SIZE / 2
gapCenterY = minY + random() * (maxY - minY)
```

This guarantees the full gap is always visible and reachable.

### Pipe scrolling

```
pipe.x -= pipeSpeed * dt    // applied to all active pipes each tick
```

Pipe is recycled to pool when: `pipe.x + pipe.width < 0`

### Progressive difficulty

```
if (score > 0 && score % SPEED_MILESTONE === 0) {
  pipeSpeed = min(pipeSpeed + SPEED_INCREMENT, MAX_PIPE_SPEED)
}
```

Check runs once per score increment inside `ScoreTracker.checkAndScore`. The `scored` flag on each pipe prevents double-counting.

---

## Collision Detection

See `canvas-rendering-standards.md` for the full `circleVsRect` implementation. This section covers the decision logic.

### Collision trigger sequence

```
1. Skip if state.invincible === true
2. Ground check:  cy + r >= canvasHeight  → triggerCollision('ground')
3. Ceiling check: cy - r <= 0            → clamp, no collision
4. Pipe loop:     circleVsRect vs top + bottom hitboxes → triggerCollision('pipe')
```

### triggerCollision side effects

```
state.invincible          = true
state.invincibilityTimer  = INVINCIBILITY_DURATION   // ms
state.screenShake.active  = true
state.screenShake.timer   = SCREEN_SHAKE_DURATION    // ms
state.pendingGameOverSound = true
```

State transitions to `GAME_OVER` only after `invincibilityTimer` reaches 0 — not immediately on collision. This allows the screen shake and flash animation to play out first.

### Invincibility timer drain

```
if (state.invincible) {
  state.invincibilityTimer -= dt * 1000
  if (state.invincibilityTimer <= 0) {
    state.invincible = false
    state.state = 'GAME_OVER'
    ScoreTracker.saveHighScore(state)
  }
}
```

---

## Scoring

### Score increment condition

```
ghostyCenterX = ghosty.x + ghosty.width / 2
pipeCenterX   = pipe.x + pipe.width / 2

if (!pipe.scored && ghostyCenterX > pipeCenterX) {
  pipe.scored = true
  state.score++
  state.pendingScoreSound = true
  spawnScorePopup(state)
  checkSpeedIncrease(state)
}
```

### High score persistence

```
// Save (on game over)
try { localStorage.setItem('flappyKiroHigh', state.score) } catch(e) {}

// Load (on init)
try { state.highScore = parseInt(localStorage.getItem('flappyKiroHigh')) || 0 } catch(e) {}
```

---

## Effects Timing Reference

| Effect | Duration | Trigger |
|---|---|---|
| Invincibility | 600ms (`INVINCIBILITY_DURATION`) | Collision detected |
| Screen shake | 400ms (`SCREEN_SHAKE_DURATION`) | Collision detected |
| Particle lifetime | 300ms (`PARTICLE_LIFETIME`) | Each emit call |
| Score popup (+1) | 600ms (`SCORE_POPUP_DURATION`) | Score increment |
| Ghosty flash | Tied to invincibility timer | Collision detected |
