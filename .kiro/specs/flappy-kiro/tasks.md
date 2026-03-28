# Implementation Plan: Flappy Kiro

## Overview

Implement a three-file vanilla JS browser game (`index.html`, `config.js`, `game.js`) using HTML5 Canvas. The game is structured as a state machine driving a `requestAnimationFrame` loop, with delta-time physics, object pooling, and property-based tests via fast-check + Vitest.

## Tasks

- [ ] 1. Create project files and CONFIG object
  - Create `index.html` with canvas element, `<script src="config.js">`, and `<script src="game.js">` tags
  - Create `config.js` exposing a single `CONFIG` object with all tunable constants: `GRAVITY`, `FLAP_VELOCITY`, `TERMINAL_VELOCITY`, `PIPE_SPACING`, `GAP_SIZE`, `PIPE_SPEED`, `SPEED_INCREMENT`, `MAX_PIPE_SPEED`, `SPEED_MILESTONE`, `HITBOX_INSET`, `INVINCIBILITY_DURATION`, `SCREEN_SHAKE_DURATION`, `PARTICLE_LIFETIME`, `SCORE_POPUP_DURATION`, `PIPE_POOL_SIZE`, `PARTICLE_POOL_SIZE`
  - Create `game.js` with empty module stubs for `InputHandler`, `PhysicsEngine`, `PipeManager`, `CollisionDetector`, `ScoreTracker`, `AudioPlayer`, `ParticleSystem`, `Renderer`, and a `GameState` object
  - Set up Vitest and fast-check: `npm init -y`, `npm install -D vitest fast-check`
  - _Requirements: 1.1, 1.6, 1.7, 1.8_

- [ ] 2. Implement PhysicsEngine
  - [ ] 2.1 Implement `PhysicsEngine.init`, `applyFlap`, `update`, and `reset`
    - `applyFlap` sets `ghosty.vy = CONFIG.FLAP_VELOCITY`
    - `update(dt, canvasHeight)` applies gravity, clamps to `TERMINAL_VELOCITY`, integrates position, clamps top edge, recomputes circle hitbox fields `cx`, `cy`, `r`
    - `reset(startX, startY)` restores initial position and zero velocity
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [ ]* 2.2 Write property test: Flap sets velocity to FLAP_VELOCITY (Property 2)
    - **Property 2: Flap sets velocity to CONFIG.FLAP_VELOCITY**
    - **Validates: Requirements 2.5, 3.2**

  - [ ]* 2.3 Write property test: Physics update applies gravity and integrates position (Property 5)
    - **Property 5: Physics update applies gravity and integrates position**
    - **Validates: Requirements 3.1, 3.3**

  - [ ]* 2.4 Write property test: Terminal velocity clamp (Property 6)
    - **Property 6: Terminal velocity clamp**
    - **Validates: Requirements 3.4**

  - [ ]* 2.5 Write property test: Top edge clamp does not trigger Game Over (Property 7)
    - **Property 7: Top edge clamp does not trigger Game Over**
    - **Validates: Requirements 3.5, 5.7**

  - [ ]* 2.6 Write property test: Ghosty circle hitbox derivation (Property 15)
    - **Property 15: Ghosty circle hitbox derivation**
    - **Validates: Requirements 5.2**

- [ ] 3. Implement GameState and state machine transitions
  - Define the `GameState` object with all fields: `state`, `ghosty`, `pipes`, `score`, `highScore`, `pipeSpeed`, `invincible`, `invincibilityTimer`, `screenShake`, `scorePopups`, `particles`, `musicEnabled`, `lastTimestamp`
  - Implement state transition logic: IDLE → PLAYING on flap, PLAYING → PAUSED on Escape/P, PAUSED → PLAYING on Escape/P, PLAYING → GAME_OVER on collision, GAME_OVER → IDLE on Space/tap
  - Implement game reset: score = 0, clear pipes, restore Ghosty to start position
  - _Requirements: 2.4, 2.6, 2.7, 2.8, 2.9, 7.3, 7.4_

  - [ ]* 3.1 Write property test: Flap in Idle transitions to Playing (Property 1)
    - **Property 1: Flap in Idle transitions to Playing**
    - **Validates: Requirements 2.4**

  - [ ]* 3.2 Write property test: Flap in Game Over resets and transitions to Idle (Property 3)
    - **Property 3: Flap in Game Over resets and transitions to Idle**
    - **Validates: Requirements 2.6, 2.9, 7.4**

  - [ ]* 3.3 Write property test: Pause toggle is a round-trip (Property 4)
    - **Property 4: Pause toggle is a round-trip**
    - **Validates: Requirements 2.7, 2.8, 11.1, 11.4**

  - [ ]* 3.4 Write property test: Updates are frozen in non-playing states (Property 22)
    - **Property 22: Updates are frozen in non-playing states**
    - **Validates: Requirements 7.3, 11.2**

- [ ] 4. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Implement PipeManager with object pooling
  - [ ] 5.1 Implement `PipeManager.init`, `update`, `spawnIfNeeded`, `reset`, and `getPipes`
    - Pre-allocate `CONFIG.PIPE_POOL_SIZE` `PipePair` objects in the pool at `init`
    - `spawnIfNeeded` takes from pool when available; sets `x`, `gapCenterY`, `width`, `scored = false`; randomizes `gapCenterY` within safe bounds
    - `update(dt)` scrolls pipes by `pipeSpeed * dt`, recycles off-screen pipes back to pool (if pool not full)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.8, 10.2_

  - [ ]* 5.2 Write property test: Pipe spacing invariant (Property 8)
    - **Property 8: Pipe spacing invariant**
    - **Validates: Requirements 4.1**

  - [ ]* 5.3 Write property test: Pipe scrolling by speed × delta time (Property 9)
    - **Property 9: Pipe scrolling by speed × delta time**
    - **Validates: Requirements 4.2**

  - [ ]* 5.4 Write property test: Gap size invariant (Property 10)
    - **Property 10: Gap size invariant**
    - **Validates: Requirements 4.4**

  - [ ]* 5.5 Write property test: Gap center within safe bounds (Property 11)
    - **Property 11: Gap center within safe bounds**
    - **Validates: Requirements 4.5**

  - [ ]* 5.6 Write property test: Off-screen pipes are removed (Property 14)
    - **Property 14: Off-screen pipes are removed**
    - **Validates: Requirements 4.8, 10.2**

- [ ] 6. Implement CollisionDetector
  - [ ] 6.1 Implement `circleVsRect` helper and `CollisionDetector.check`
    - `circleVsRect(cx, cy, r, rx, ry, rw, rh)` uses clamp to find nearest point on rect, returns `true` if distance < `r`
    - `check(state)` skips if `state.invincible`; checks ground (`cy + r >= canvasHeight`); clamps ceiling without game over; iterates pipes using `getTopHitbox` and `getBottomHitbox`
    - On collision: set `state.invincible = true`, `state.invincibilityTimer = CONFIG.INVINCIBILITY_DURATION`, activate screen shake
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11_

  - [ ]* 6.2 Write property test: Circle-vs-AABB correctness (Property 15b)
    - **Property 15b: Circle-vs-AABB correctness**
    - **Validates: Requirements 5.1, 5.3**

  - [ ]* 6.3 Write property test: Pipe hitbox dimensions match visible area (Property 16)
    - **Property 16: Pipe hitbox dimensions match visible area**
    - **Validates: Requirements 5.3, 5.4**

  - [ ]* 6.4 Write property test: Ground collision triggers Game Over (Property 17)
    - **Property 17: Ground collision triggers Game Over**
    - **Validates: Requirements 5.5, 5.6**

  - [ ]* 6.5 Write property test: Invincibility window suppresses repeated collisions (Property 18)
    - **Property 18: Invincibility window suppresses repeated collisions**
    - **Validates: Requirements 5.9, 5.10, 5.11**

- [ ] 7. Implement ScoreTracker with localStorage persistence
  - [ ] 7.1 Implement `ScoreTracker.init`, `reset`, `checkAndScore`, `getScore`, `getHighScore`, and `saveHighScore`
    - `checkAndScore` marks `pipe.scored = true` when `ghosty.cx > pipe.x + pipe.width / 2`; increments `state.score`; calls `AudioPlayer.playScore()` and `spawnScorePopup`; calls `checkSpeedIncrease`
    - `checkSpeedIncrease` increments `pipeSpeed` by `SPEED_INCREMENT` when `score % SPEED_MILESTONE === 0` and `pipeSpeed < MAX_PIPE_SPEED`
    - `saveHighScore` writes to `localStorage`; wraps in try/catch for private browsing
    - `init` reads high score from `localStorage` with fallback to 0
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 4.6, 4.7_

  - [ ]* 7.2 Write property test: Score increments exactly once per pipe pass (Property 19)
    - **Property 19: Score increments exactly once per pipe pass**
    - **Validates: Requirements 6.1**

  - [ ]* 7.3 Write property test: High score persistence round-trip (Property 20)
    - **Property 20: High score persistence round-trip**
    - **Validates: Requirements 6.4, 6.5**

  - [ ]* 7.4 Write property test: Score resets to 0 on game reset (Property 21)
    - **Property 21: Score resets to 0 on game reset**
    - **Validates: Requirements 6.6**

  - [ ]* 7.5 Write property test: Speed increments at score milestones (Property 12)
    - **Property 12: Speed increments at score milestones**
    - **Validates: Requirements 4.6**

  - [ ]* 7.6 Write property test: Pipe speed cap invariant (Property 13)
    - **Property 13: Pipe speed cap invariant**
    - **Validates: Requirements 4.7**

- [ ] 8. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Implement InputHandler
  - Implement `InputHandler.init(canvas, onFlap, onPause)` and `destroy()`
  - Register `keydown` (Space → flap, Escape/P → pause), `click` on canvas → flap, `touchstart` on canvas → flap
  - `destroy()` removes all event listeners
  - Coalesce multiple flap inputs per frame (only one flap applied per tick)
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9_

- [ ] 10. Implement AudioPlayer
  - Implement `AudioPlayer.init`, `playFlap`, `playScore`, `playGameOver`, `toggleMusic`, `pauseMusic`, `resumeMusic`
  - `playFlap` uses `audio.cloneNode(true).play()` for overlapping playback
  - `init` registers one-time `click`/`keydown`/`touchstart` listeners to unlock audio context before first play
  - All `play()` calls wrapped in `.catch(() => {})`
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_

  - [ ]* 10.1 Write property test: Overlapping audio playback (Property 25)
    - **Property 25: Overlapping audio playback**
    - **Validates: Requirements 8.2**

- [ ] 11. Implement ParticleSystem and screen shake
  - [ ] 11.1 Implement `ParticleSystem.emit`, `update`, `draw`, and `reset` with object pooling
    - Pre-allocate `CONFIG.PARTICLE_POOL_SIZE` `Particle` objects at init
    - `emit(x, y)` takes from pool (or allocates), sets random `vx`, `vy`, `life = CONFIG.PARTICLE_LIFETIME`, `size`, `color`
    - `update(dt)` decrements `life`; recycles dead particles back to pool
    - `draw(ctx)` renders live particles with alpha proportional to `life / maxLife`
    - _Requirements: 9.7, 10.2_

  - [ ] 11.2 Implement screen shake in `Renderer`
    - `applyScreenShake(ctx, state)` translates by random offset scaled by `(timer / SCREEN_SHAKE_DURATION) * 8` when active
    - Wrap in `ctx.save()` / `ctx.restore()`
    - _Requirements: 9.6_

  - [ ]* 11.3 Write property test: Screen shake is triggered on collision (Property 23)
    - **Property 23: Screen shake is triggered on collision**
    - **Validates: Requirements 9.6**

  - [ ]* 11.4 Write property test: Particles are emitted from Ghosty during Playing (Property 24)
    - **Property 24: Particles are emitted from Ghosty during Playing**
    - **Validates: Requirements 9.7**

- [ ] 12. Implement Renderer
  - Implement `Renderer.init(canvas, assets)` and `Renderer.draw(gameState)`
  - Sub-draw functions: `drawBackground` (light blue), `drawClouds`, `drawPipes` (green sketchy style), `drawGhosty` (sprite or rect fallback), `drawParticles`, `drawScoreBar` (bottom strip, "Score: X | High: X"), `drawOverlay` (idle/paused/game-over text), `drawScorePopups` (floating "+1" fading over 600ms)
  - Idle state: render hover animation using `ghosty.hoverOffset = Math.sin(hoverTime * 3) * 6`
  - Game Over overlay: "Game Over" + "Press Space or Tap to Restart"
  - Idle overlay: "Press Space or Tap to Start" + high score
  - Paused overlay: semi-transparent "Paused" centered on canvas
  - Use retro/pixel font for all text
  - _Requirements: 1.3, 1.4, 1.5, 3.7, 6.2, 6.3, 7.1, 7.2, 9.1, 9.2, 9.3, 9.4, 9.5_

- [ ] 13. Implement the game loop and wire all modules together
  - Implement `gameLoop(timestamp)` in `game.js`
    - Compute `dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.05)`
    - When PLAYING: call `PhysicsEngine.update`, `PipeManager.update`, `CollisionDetector.check`, `ScoreTracker.checkAndScore`, `ParticleSystem.update`, `updateInvincibility`, `updateScreenShake`, `updateScorePopups`
    - Always call `Renderer.draw(state)` and `requestAnimationFrame(gameLoop)`
    - On resume from pause: reset `state.lastTimestamp` to current timestamp (Requirement 11.5)
  - Wire `InputHandler` callbacks to state transitions and `PhysicsEngine.applyFlap`
  - Load assets (`ghosty.png`, `jump.wav`, `game_over.wav`) before starting loop; fall back to rect if image fails
  - Call `ScoreTracker.init()` and `AudioPlayer.init()` on page load
  - _Requirements: 1.2, 1.3, 10.1, 11.5_

- [ ] 14. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use fast-check with `numRuns: 100` and the tag format `// Feature: flappy-kiro, Property N: <text>`
- Run tests with: `npx vitest --run`
