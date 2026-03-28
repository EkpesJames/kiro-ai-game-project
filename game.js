// game.js — Flappy Kiro game logic
// In browser: config.js loaded first via <script type="module" src="config.js">
// In Vitest: CONFIG imported directly below.

import { CONFIG } from './config.js';

// ---------------------------------------------------------------------------
// Ghosty entity factory
// Returns a plain data object — no class, no methods, no `this`.
// ---------------------------------------------------------------------------
function createGhosty() {
  return {
    // Position (top-left anchor)
    x: CONFIG.GHOSTY_START_X,
    y: CONFIG.GHOSTY_START_Y,
    width:  CONFIG.GHOSTY_WIDTH,
    height: CONFIG.GHOSTY_HEIGHT,

    // Physics
    vy: 0,                // vertical velocity px/s (positive = downward)

    // Circle hitbox (derived from position each physics tick)
    cx: CONFIG.GHOSTY_START_X + CONFIG.GHOSTY_WIDTH  * 0.5,
    cy: CONFIG.GHOSTY_START_Y + CONFIG.GHOSTY_HEIGHT * 0.5,
    r:  Math.min(CONFIG.GHOSTY_WIDTH, CONFIG.GHOSTY_HEIGHT) * 0.5 - CONFIG.HITBOX_INSET,

    // Idle hover animation
    hoverTime:   0,       // accumulated seconds
    hoverOffset: 0,       // current y offset (visual only, never written to y)

    // Animation state machine
    animState: 'idle',    // 'idle' | 'flap' | 'death'
    animTimer: 0,         // ms elapsed in current anim state
    animFrame: 0,         // current frame index (for sprite sheet)
  };
}

// ---------------------------------------------------------------------------
// PhysicsEngine — owns Ghosty velocity and position
// ---------------------------------------------------------------------------
const PhysicsEngine = {
  // Apply upward flap impulse — replaces current velocity entirely
  applyFlap(ghosty, gravityReversed) {
    ghosty.vy = gravityReversed ? CONFIG.FLAP_VELOCITY * -1 : CONFIG.FLAP_VELOCITY;
  },

  // Per-tick update: gravity → clamp → integrate → clamp ceiling → update hitbox
  update(ghosty, dt, canvasHeight, gravityReversed) {
    const gravDir = gravityReversed ? -1 : 1;
    // 1. Apply gravity
    ghosty.vy += CONFIG.GRAVITY * gravDir * dt;

    // 2. Clamp to terminal velocity (in whichever direction)
    if (gravityReversed) {
      if (ghosty.vy < -CONFIG.TERMINAL_VELOCITY) ghosty.vy = -CONFIG.TERMINAL_VELOCITY;
    } else {
      if (ghosty.vy > CONFIG.TERMINAL_VELOCITY) ghosty.vy = CONFIG.TERMINAL_VELOCITY;
    }

    // 3. Integrate position
    ghosty.y += ghosty.vy * dt;

    // 4. Clamp ceiling/floor depending on gravity direction
    if (gravityReversed) {
      // Ceiling becomes the floor — clamp to bottom
      if (ghosty.y + ghosty.height > canvasHeight - CONFIG.SCORE_BAR_HEIGHT) {
        ghosty.y = canvasHeight - CONFIG.SCORE_BAR_HEIGHT - ghosty.height;
        ghosty.vy = 0;
      }
    } else {
      if (ghosty.y < 0) {
        ghosty.y = 0;
        ghosty.vy = 0;
      }
    }

    // 5. Update circle hitbox
    ghosty.cx = ghosty.x + ghosty.width  * 0.5;
    ghosty.cy = ghosty.y + ghosty.height * 0.5;
    ghosty.r  = Math.min(ghosty.width, ghosty.height) * 0.5 - CONFIG.HITBOX_INSET;
  },

  // Update idle hover sine wave (visual only)
  updateHover(ghosty, dt) {
    ghosty.hoverTime   += dt;
    ghosty.hoverOffset  = Math.sin(ghosty.hoverTime * 3) * 6; // ±6px
  },

  // Reset to start position
  reset(ghosty) {
    ghosty.x  = CONFIG.GHOSTY_START_X;
    ghosty.y  = CONFIG.GHOSTY_START_Y;
    ghosty.vy = 0;
    ghosty.cx = ghosty.x + ghosty.width  * 0.5;
    ghosty.cy = ghosty.y + ghosty.height * 0.5;
    ghosty.r  = Math.min(ghosty.width, ghosty.height) * 0.5 - CONFIG.HITBOX_INSET;
    ghosty.hoverTime   = 0;
    ghosty.hoverOffset = 0;
  },
};

// ---------------------------------------------------------------------------
// Animation system — updates Ghosty anim state each render tick
// Lives in Renderer concern but kept pure for testability
// ---------------------------------------------------------------------------
const GhostyAnim = {
  // Trigger transitions from outside (processInput / triggerCollision / resetGame)
  setFlap(ghosty) {
    if (ghosty.animState !== 'death') {
      ghosty.animState = 'flap';
      ghosty.animTimer = 0;
    }
  },

  setDeath(ghosty) {
    ghosty.animState = 'death';
    ghosty.animTimer = 0;
  },

  reset(ghosty) {
    ghosty.animState = 'idle';
    ghosty.animTimer = 0;
    ghosty.animFrame = 0;
  },

  // Advance animation timer and compute current frame index
  update(ghosty, dt) {
    ghosty.animTimer += dt * 1000;

    if (ghosty.animState === 'idle') {
      // Loop at 4fps (250ms per frame), frames 0–1
      ghosty.animFrame = Math.floor(ghosty.animTimer / 250) % 2;

    } else if (ghosty.animState === 'flap') {
      // Play frames 2–3 over 160ms then return to idle
      ghosty.animFrame = Math.min(Math.floor(ghosty.animTimer / 80), 1) + 2;
      if (ghosty.animTimer >= 160) {
        ghosty.animState = 'idle';
        ghosty.animTimer = 0;
      }

    } else if (ghosty.animState === 'death') {
      // Play frames 4–5 over 200ms then hold last frame
      ghosty.animFrame = Math.min(Math.floor(ghosty.animTimer / 100), 1) + 4;
    }
  },
};

// ---------------------------------------------------------------------------
// CollisionDetector — circle vs AABB, ground, ceiling
// ---------------------------------------------------------------------------
const CollisionDetector = {
  // Circle vs axis-aligned rectangle — no Math.sqrt
  circleVsRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  },

  // Derive top pipe hitbox as [x, y, w, h]
  getTopHitbox(pipe) {
    return [pipe.x, 0, pipe.width, pipe.gapCenterY - CONFIG.GAP_SIZE * 0.5];
  },

  // Derive bottom pipe hitbox as [x, y, w, h]
  getBottomHitbox(pipe, canvasHeight) {
    const y = pipe.gapCenterY + CONFIG.GAP_SIZE * 0.5;
    return [pipe.x, y, pipe.width, canvasHeight - y];
  },

  // Main check — returns { hit: bool, type: 'pipe'|'ground'|null }
  check(state, canvasHeight) {
    if (state.invincible) return { hit: false, type: null };

    const { cx, cy, r } = state.ghosty;
    const reversed = state.gravityReversed;

    // Ground/ceiling check — swapped when gravity is reversed
    if (!reversed && cy + r >= canvasHeight) {
      return { hit: true, type: 'ground' };
    }
    if (reversed && cy - r <= 0) {
      return { hit: true, type: 'ground' };
    }

    // Pipe checks — early exit on x-axis before full test
    for (const pipe of state.pipes) {
      if (pipe.x + pipe.width < cx - r) continue; // pipe fully left of ghosty
      if (pipe.x > cx + r)             continue; // pipe fully right of ghosty

      const top = this.getTopHitbox(pipe);
      const bot = this.getBottomHitbox(pipe, canvasHeight);

      if (this.circleVsRect(cx, cy, r, ...top) ||
          this.circleVsRect(cx, cy, r, ...bot)) {
        // Check if Ghosty is inside a laser hole — if so, no collision
        if (pipe.holes && pipe.holes.some(h => {
          const dx = cx - pipe.x - pipe.width * 0.5;
          const dy = cy - h.y;
          return dx * dx + dy * dy < (h.r - r * 0.5) * (h.r - r * 0.5);
        })) continue;
        return { hit: true, type: 'pipe' };
      }
    }

    return { hit: false, type: null };
  },
};

// ---------------------------------------------------------------------------
// PipeManager — pipe pair lifecycle with object pooling
// Pipe pairs are plain data objects: { x, gapCenterY, width, scored }
// Hitboxes are derived on demand by CollisionDetector — not stored on pipe.
// ---------------------------------------------------------------------------
const PipeManager = {
  _pipes:  [],   // active pipe pairs
  _pool:   [],   // recycled pipe objects
  _canvas: null,

  init(canvas) {
    this._canvas = canvas;
    this._pipes.length = 0;
    this._pool.length  = 0;
    // Pre-allocate pool to avoid GC during gameplay
    for (let i = 0; i < CONFIG.PIPE_POOL_SIZE; i++) {
      this._pool.push({ x: 0, gapCenterY: 0, width: CONFIG.PIPE_WIDTH, scored: false });
    }
  },

  reset() {
    // Return all active pipes to pool, clear active list
    for (let i = 0; i < this._pipes.length; i++) {
      if (this._pool.length < CONFIG.PIPE_POOL_SIZE) {
        this._pool.push(this._pipes[i]);
      }
    }
    this._pipes.length = 0;
  },

  getPipes() {
    return this._pipes;
  },

  // Scroll all pipes left; recycle off-screen pipes back to pool
  update(dt, pipeSpeed) {
    for (let i = this._pipes.length - 1; i >= 0; i--) {
      this._pipes[i].x -= pipeSpeed * dt;

      if (this._pipes[i].x + this._pipes[i].width < 0) {
        // Swap-remove and recycle
        const recycled = this._pipes[i];
        this._pipes[i] = this._pipes[this._pipes.length - 1];
        this._pipes.pop();
        if (this._pool.length < CONFIG.PIPE_POOL_SIZE) {
          this._pool.push(recycled);
        }
      }
    }
    this._spawnIfNeeded();
  },

  // Public alias for tests and external callers
  spawnIfNeeded() {
    return this._spawnIfNeeded();
  },

  // Spawn a new pipe pair when the rightmost pipe has scrolled far enough
  _spawnIfNeeded() {
    const canvas = this._canvas;
    let rightmost = -Infinity;
    for (let i = 0; i < this._pipes.length; i++) {
      if (this._pipes[i].x > rightmost) rightmost = this._pipes[i].x;
    }

    if (this._pipes.length === 0 || rightmost < canvas.width) {
      const margin  = CONFIG.PIPE_MARGIN;
      const gapHalf = CONFIG.GAP_SIZE * 0.5;
      const minY    = margin + gapHalf;
      const maxY    = canvas.height - CONFIG.SCORE_BAR_HEIGHT - margin - gapHalf;
      const gapCenterY = minY + Math.random() * (maxY - minY);

      // Acquire from pool or allocate
      const pipe = this._pool.length > 0
        ? this._pool.pop()
        : { x: 0, gapCenterY: 0, width: CONFIG.PIPE_WIDTH, scored: false };

      pipe.x          = canvas.width + CONFIG.PIPE_WIDTH;
      pipe.gapCenterY = gapCenterY;
      pipe.width      = CONFIG.PIPE_WIDTH;
      pipe.scored     = false;

      this._pipes.push(pipe);
    }
  },
};

// ---------------------------------------------------------------------------
// ScoreTracker — point tracking, high score persistence, speed progression
// ---------------------------------------------------------------------------
const ScoreTracker = {
  _LS_KEY: 'flappyKiroHigh',

  init(state) {
    state.score     = 0;
    state.highScore = this._loadHighScore();
    state.pipeSpeed = CONFIG.PIPE_SPEED;
  },

  reset(state) {
    state.score     = 0;
    state.pipeSpeed = CONFIG.PIPE_SPEED;
    // highScore preserved — not reset on restart
  },

  // Check each pipe; increment score when Ghosty center passes pipe center
  checkAndScore(state) {
    const ghostyCx = state.ghosty.cx;
    for (const pipe of state.pipes) {
      if (!pipe.scored && ghostyCx > pipe.x + pipe.width * 0.5) {
        pipe.scored = true;
        state.score++;
        state.pendingScoreSound = true;
        this._spawnScorePopup(state);
        this._checkSpeedIncrease(state);
      }
    }
  },

  // Save high score on game over if current score beats it
  saveHighScore(state) {
    if (state.score > state.highScore) {
      state.highScore = state.score;
      try {
        localStorage.setItem(this._LS_KEY, String(state.highScore));
      } catch (e) {
        // localStorage unavailable (private browsing, quota) — continue silently
      }
    }
  },

  // Format score bar text
  formatScoreBar(state) {
    return 'Score: ' + state.score + '  |  High: ' + state.highScore;
  },

  _loadHighScore() {
    try {
      return parseInt(localStorage.getItem(this._LS_KEY), 10) || 0;
    } catch (e) {
      return 0;
    }
  },

  _checkSpeedIncrease(state) {
    if (state.score > 0 &&
        state.score % CONFIG.SPEED_MILESTONE === 0 &&
        state.pipeSpeed < CONFIG.MAX_PIPE_SPEED) {
      state.pipeSpeed = Math.min(
        state.pipeSpeed + CONFIG.SPEED_INCREMENT,
        CONFIG.MAX_PIPE_SPEED
      );
    }
  },

  _spawnScorePopup(state) {
    state.scorePopups.push({
      x:       state.ghosty.cx,
      y:       state.ghosty.cy - 20,
      life:    CONFIG.SCORE_POPUP_DURATION,
      maxLife: CONFIG.SCORE_POPUP_DURATION,
    });
  },
};

// ---------------------------------------------------------------------------
// InputHandler — raw browser events → flap / pause callbacks
// ---------------------------------------------------------------------------
const InputHandler = {
  _handlers: {},
  _canvas: null,

  init(canvas, onFlap, onPause, onLaser) {
    this._canvas = canvas;

    this._handlers.keydown = (e) => {
      if (e.code === 'Space') { e.preventDefault(); onFlap(); }
      if (e.code === 'Escape' || e.code === 'KeyP') onPause();
      if (e.code === 'KeyL') onLaser();
    };
    this._handlers.click = () => onFlap();
    this._handlers.touchstart = (e) => { e.preventDefault(); onFlap(); };

    document.addEventListener('keydown', this._handlers.keydown);
    canvas.addEventListener('click', this._handlers.click);
    canvas.addEventListener('touchstart', this._handlers.touchstart, { passive: false });
  },

  destroy() {
    document.removeEventListener('keydown', this._handlers.keydown);
    if (this._canvas) {
      this._canvas.removeEventListener('click', this._handlers.click);
      this._canvas.removeEventListener('touchstart', this._handlers.touchstart);
    }
  },
};

// ---------------------------------------------------------------------------
// AudioPlayer — sound effects and background music
// ---------------------------------------------------------------------------
const AudioPlayer = {
  _jump:         null,
  _gameOver:     null,
  _music:        null,
  _unlocked:     false,
  _musicEnabled: false,

  init() {
    try {
      this._jump     = new Audio('assets/jump.wav');
      this._gameOver = new Audio('assets/game_over.wav');
    } catch (e) {
      // Audio not available (e.g. test environment) — continue silently
      return;
    }

    const unlock = () => {
      if (this._unlocked) return;
      this._unlocked = true;
      if (this._jump) {
        this._jump.play().then(() => this._jump.pause()).catch(() => {});
      }
    };
    document.addEventListener('click',      unlock, { once: true });
    document.addEventListener('keydown',    unlock, { once: true });
    document.addEventListener('touchstart', unlock, { once: true });
  },

  playFlap() {
    if (!this._jump) return;
    this._jump.cloneNode(true).play().catch(() => {});
  },

  playScore() {
    // Reuse jump sound clone for score feedback (overlapping, non-blocking)
    if (!this._jump) return;
    this._jump.cloneNode(true).play().catch(() => {});
  },

  playGameOver() {
    if (!this._gameOver) return;
    this._gameOver.currentTime = 0;
    this._gameOver.play().catch(() => {});
  },

  toggleMusic() {
    this._musicEnabled = !this._musicEnabled;
    if (!this._music) return;
    if (this._musicEnabled) {
      this._music.loop = true;
      this._music.play().catch(() => {});
    } else {
      this._music.pause();
    }
  },

  pauseMusic() {
    if (!this._music || !this._musicEnabled) return;
    this._music.pause();
  },

  resumeMusic() {
    if (!this._music || !this._musicEnabled) return;
    this._music.play().catch(() => {});
  },
};

// ---------------------------------------------------------------------------
// ParticleSystem — particle pool, emission, update, draw
// ---------------------------------------------------------------------------
const ParticleSystem = {
  _pool:   [],
  _active: [],

  init() {
    this._pool.length   = 0;
    this._active.length = 0;
    for (let i = 0; i < CONFIG.PARTICLE_POOL_SIZE; i++) {
      this._pool.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, color: '' });
    }
  },

  emit(x, y) {
    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const p = this._pool.length > 0 ? this._pool.pop() : {};
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 40;
      p.x       = x;
      p.y       = y;
      p.vx      = Math.cos(angle) * speed;
      p.vy      = Math.sin(angle) * speed - 30;
      p.life    = CONFIG.PARTICLE_LIFETIME;
      p.maxLife = CONFIG.PARTICLE_LIFETIME;
      p.size    = 2 + Math.random() * 2;
      p.color   = '#ffffff';
      this._active.push(p);
    }
  },

  update(dt) {
    for (let i = this._active.length - 1; i >= 0; i--) {
      const p = this._active[i];
      p.life -= dt * 1000;
      p.x    += p.vx * dt;
      p.y    += p.vy * dt;
      p.vy   += 60 * dt;
      if (p.life <= 0) {
        if (this._pool.length < CONFIG.PARTICLE_POOL_SIZE) this._pool.push(p);
        this._active[i] = this._active[this._active.length - 1];
        this._active.pop();
      }
    }
  },

  draw(ctx) {
    ctx.fillStyle = '#ffffff';
    for (const p of this._active) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },

  reset() {
    for (let i = 0; i < this._active.length; i++) {
      if (this._pool.length < CONFIG.PARTICLE_POOL_SIZE) this._pool.push(this._active[i]);
    }
    this._active.length = 0;
  },

  getParticles() {
    return this._active;
  },
};

// ---------------------------------------------------------------------------
// Renderer — all canvas drawing; reads GameState, never mutates it
// ---------------------------------------------------------------------------
const Renderer = {
  _canvas: null,
  _ctx:    null,
  _assets: null,

  init(canvas, assets) {
    this._canvas = canvas;
    this._ctx    = canvas.getContext('2d');
    this._assets = assets;
  },

  draw(state) {
    const ctx    = this._ctx;
    const canvas = this._canvas;
    if (!ctx) return;

    // Screen shake transform
    ctx.save();
    if (state.screenShake.active) {
      const intensity = (state.screenShake.timer / CONFIG.SCREEN_SHAKE_DURATION) * 8;
      ctx.translate(
        (Math.random() - 0.5) * 2 * intensity,
        (Math.random() - 0.5) * 2 * intensity
      );
    }

    // 1. Background
    ctx.fillStyle = '#87ceeb';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Haze
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 3. Clouds
    this._drawClouds(ctx, state.clouds);

    // 4. Pipes
    this._drawPipes(ctx, state.pipes, canvas.height);

    // 4b. Gravity gates
    this._drawGravityGates(ctx, state.gravityGates);

    // 5. Particles
    ParticleSystem.draw(ctx);

    // 6. Ghosty
    this._drawGhosty(ctx, state.ghosty, state);

    // 6b. Laser beam flash
    if (state.laserBeam) {
      this._drawLaserBeam(ctx, canvas, state.ghosty, state.laserBeam);
    }

    // 7. Score popups
    this._drawScorePopups(ctx, state.scorePopups);

    // 8. Score bar
    this._drawScoreBar(ctx, canvas, state);

    ctx.restore();

    // 9. State overlays (outside shake)
    this._drawOverlay(ctx, canvas, state);

    // 10. Impossible mode countdown (always on top, outside shake)
    if (state.gravityReversed && state.state === 'PLAYING') {
      this._drawImpossibleTimer(ctx, state);
    }

    // 11. Laser cooldown HUD (bottom-left, always visible during play)
    if (state.state === 'PLAYING' || state.state === 'PAUSED') {
      this._drawLaserHUD(ctx, canvas, state);
    }
  },

  _drawClouds(ctx, clouds) {
    if (!clouds) return;
    for (const c of clouds) {
      ctx.fillStyle = `rgba(255,255,255,${c.alpha ?? 0.55})`;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  _drawPipes(ctx, pipes, canvasHeight) {
    const capHeight = 12;
    const gapHalf   = CONFIG.GAP_SIZE * 0.5;

    ctx.fillStyle = '#3a8a3a';
    for (const pipe of pipes) {
      const topH = pipe.gapCenterY - gapHalf;
      const botY = pipe.gapCenterY + gapHalf;
      ctx.fillRect(pipe.x, 0, pipe.width, topH);
      ctx.fillRect(pipe.x, botY, pipe.width, canvasHeight - botY);
    }

    ctx.fillStyle = '#2d6e2d';
    for (const pipe of pipes) {
      const topH = pipe.gapCenterY - gapHalf;
      const botY = pipe.gapCenterY + gapHalf;
      const capX = pipe.x - 3;
      const capW = pipe.width + 6;
      ctx.fillRect(capX, topH - capHeight, capW, capHeight);
      ctx.fillRect(capX, botY, capW, capHeight);
    }

    // Punch laser holes using destination-out
    for (const pipe of pipes) {
      if (!pipe.holes || pipe.holes.length === 0) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      for (const hole of pipe.holes) {
        ctx.beginPath();
        ctx.arc(pipe.x + pipe.width * 0.5, hole.y, hole.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // Cyan glow ring around each hole
      ctx.save();
      ctx.strokeStyle = 'rgba(0,255,255,0.6)';
      ctx.lineWidth   = 2;
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur  = 8;
      for (const hole of pipe.holes) {
        ctx.beginPath();
        ctx.arc(pipe.x + pipe.width * 0.5, hole.y, hole.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  },

  _drawGhosty(ctx, ghosty, state) {
    if (state.invincible && Math.floor(state.invincibilityTimer / 80) % 2 !== 0) return;

    const drawY = state.state === 'IDLE' ? ghosty.y + ghosty.hoverOffset : ghosty.y;
    const assets = this._assets;

    if (assets && assets.ghostyImg && assets.ghostyImg.complete && assets.ghostyImg.naturalWidth > 0) {
      ctx.drawImage(assets.ghostyImg, ghosty.x, drawY, ghosty.width, ghosty.height);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ghosty.x, drawY, ghosty.width, ghosty.height);
    }
  },

  _drawScorePopups(ctx, popups) {
    ctx.font         = '14px "Press Start 2P", monospace';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle    = '#ffd700';
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillText('+1', p.x, p.y);
    }
    ctx.globalAlpha = 1;
  },

  _drawScoreBar(ctx, canvas, state) {
    const barH = CONFIG.SCORE_BAR_HEIGHT;
    ctx.fillStyle = '#2a2a3a';
    ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
    ctx.font         = '12px "Press Start 2P", monospace';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle    = '#ffffff';
    ctx.fillText(
      'Score: ' + state.score + '  |  High: ' + state.highScore,
      canvas.width / 2,
      canvas.height - barH / 2
    );
  },

  _drawLaserBeam(ctx, canvas, ghosty, beam) {
    const alpha = beam.timer / CONFIG.LASER_BEAM_DURATION;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Outer glow
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur  = 18;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth   = 3;
    ctx.beginPath();
    ctx.moveTo(ghosty.cx + ghosty.width * 0.5, beam.y);
    ctx.lineTo(canvas.width, beam.y);
    ctx.stroke();
    // Core beam
    ctx.strokeStyle = '#00ffff';
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.moveTo(ghosty.cx + ghosty.width * 0.5, beam.y);
    ctx.lineTo(canvas.width, beam.y);
    ctx.stroke();
    ctx.restore();
  },

  _drawLaserHUD(ctx, canvas, state) {
    const barW   = 90;
    const barH   = 6;
    const x      = 10;
    const y      = canvas.height - CONFIG.SCORE_BAR_HEIGHT - 28;
    const ready  = state.laserCooldown === 0;
    const frac   = ready ? 1 : 1 - state.laserCooldown / CONFIG.LASER_COOLDOWN;
    const secsLeft = ready ? 0 : Math.ceil(state.laserCooldown / 1000);

    ctx.save();
    ctx.font         = '7px "Press Start 2P", monospace';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle    = ready ? '#00ffff' : '#aaaaaa';
    ctx.fillText(ready ? 'LASER READY  [L]' : `LASER  ${secsLeft}s`, x, y - 2);

    // Track
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, barW, barH);
    // Fill
    ctx.fillStyle = ready ? '#00ffff' : `rgba(0,${Math.floor(180 * frac + 60)},${Math.floor(200 * frac + 55)},0.9)`;
    ctx.fillRect(x, y, barW * frac, barH);
    ctx.restore();
  },

  _drawGravityGates(ctx, gates) {
    if (!gates || gates.length === 0) return;
    for (const gate of gates) {
      if (gate.passed) continue;
      // Glowing red gate bar
      ctx.save();
      ctx.shadowColor = '#ff2222';
      ctx.shadowBlur  = 12;
      ctx.fillStyle   = '#ff3333';
      ctx.fillRect(gate.x, gate.y, gate.width, gate.height);
      // Inner highlight
      ctx.fillStyle = 'rgba(255,180,180,0.6)';
      ctx.fillRect(gate.x + 3, gate.y + 3, gate.width - 6, gate.height * 0.4);
      ctx.restore();
      // Label
      ctx.font         = '8px "Press Start 2P", monospace';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle    = '#ffffff';
      ctx.fillText('FLIP', gate.x + gate.width * 0.5, gate.y + gate.height * 0.5);
    }
  },

  _drawImpossibleTimer(ctx, state) {
    const secs    = Math.ceil(state.impossibleTimer / 1000);
    const frac    = state.impossibleTimer / CONFIG.IMPOSSIBLE_DURATION;
    // Pulse red when < 3s
    const pulse   = secs <= 3 ? (Math.sin(Date.now() / 150) * 0.5 + 0.5) : 1;
    ctx.save();
    ctx.font         = '11px "Press Start 2P", monospace';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle    = `rgba(255,${Math.floor(60 * pulse)},${Math.floor(60 * pulse)},${0.6 + 0.4 * pulse})`;
    ctx.fillText(`FLIP ${secs}s`, 10, 10);
    // Progress bar
    const barW = 80, barH = 5;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(10, 26, barW, barH);
    ctx.fillStyle = `rgba(255,${Math.floor(80 * frac)},${Math.floor(80 * frac)},0.9)`;
    ctx.fillRect(10, 26, barW * frac, barH);
    ctx.restore();
  },

  _drawOverlay(ctx, canvas, state) {
    if (state.state === 'IDLE') {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font         = '16px "Press Start 2P", monospace';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle    = '#ffffff';
      ctx.fillText('Press Space or Tap to Start', canvas.width / 2, canvas.height / 2);
      ctx.font      = '12px "Press Start 2P", monospace';
      ctx.fillStyle = '#ffd700';
      ctx.fillText('High: ' + state.highScore, canvas.width / 2, canvas.height / 2 + 40);

    } else if (state.state === 'PAUSED') {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font         = '20px "Press Start 2P", monospace';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle    = '#ffffff';
      ctx.fillText('Paused', canvas.width / 2, canvas.height / 2);

    } else if (state.state === 'GAME_OVER') {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font         = '20px "Press Start 2P", monospace';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle    = '#ff6b6b';
      ctx.fillText('Game Over', canvas.width / 2, canvas.height / 2 - 20);
      ctx.font      = '10px "Press Start 2P", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Press Space or Tap to Restart', canvas.width / 2, canvas.height / 2 + 20);
    }
  },
};

// ---------------------------------------------------------------------------
// GameState — central shared object; all modules read/write this
// ---------------------------------------------------------------------------
function createGameState() {
  return {
    // Flow
    state:         'IDLE',   // 'IDLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'
    lastTimestamp: 0,

    // Input flags (set by InputHandler, cleared by processInput)
    pendingFlap:  false,
    pendingPause: false,
    pendingLaser: false,

    // Entities
    ghosty: createGhosty(),
    pipes:  [],              // managed by PipeManager
    clouds: [
      // Distant (small, slow, faint)
      { x: 420, y: 60,  rx: 35, ry: 18, speed: 12, alpha: 0.30 },
      { x: 150, y: 320, rx: 38, ry: 20, speed: 14, alpha: 0.32 },
      // Mid-distance
      { x: 80,  y: 80,  rx: 45, ry: 24, speed: 20, alpha: 0.45 },
      { x: 380, y: 280, rx: 48, ry: 26, speed: 22, alpha: 0.48 },
      // Close (large, fast, opaque)
      { x: 260, y: 140, rx: 60, ry: 32, speed: 35, alpha: 0.65 },
    ],

    // Scoring
    score:     0,
    highScore: 0,
    pipeSpeed: CONFIG.PIPE_SPEED,

    // Effects
    invincible:          false,
    invincibilityTimer:  0,
    screenShake:         { active: false, timer: 0 },
    scorePopups:         [],
    particles:           [],

    // Audio flags (read and cleared by game loop, dispatched to AudioPlayer)
    pendingScoreSound:    false,
    pendingGameOverSound: false,

    // Impossible mode
    gravityReversed:      false,
    impossibleTimer:      0,     // ms remaining
    gravityGates:         [],    // active gate objects

    // Laser
    laserCooldown:        0,     // ms until ready (0 = ready)
    laserBeam:            null,  // { y, timer } when firing, else null

    // Music
    musicEnabled: false,
  };
}

// ---------------------------------------------------------------------------
// State transition functions — never mutate state.state inline
// ---------------------------------------------------------------------------
function startGame(state) {
  state.state         = 'PLAYING';
  state.lastTimestamp = performance.now();
}

function pauseGame(state) {
  state.state = 'PAUSED';
  AudioPlayer.pauseMusic();
}

function resumeGame(state) {
  state.state         = 'PLAYING';
  state.lastTimestamp = performance.now(); // discard pause gap
  AudioPlayer.resumeMusic();
}

function triggerCollision(state) {
  state.invincible         = true;
  state.invincibilityTimer = CONFIG.INVINCIBILITY_DURATION;
  state.screenShake.active = true;
  state.screenShake.timer  = CONFIG.SCREEN_SHAKE_DURATION;
  state.pendingGameOverSound = true;
  GhostyAnim.setDeath(state.ghosty);
}

function resetGame(state) {
  state.state              = 'IDLE';
  state.invincible         = false;
  state.invincibilityTimer = 0;
  state.screenShake.active = false;
  state.screenShake.timer  = 0;
  state.pipes.length       = 0;   // clear in place — never reassign
  state.particles.length   = 0;
  state.scorePopups.length = 0;
  state.gravityGates.length = 0;
  state.gravityReversed    = false;
  state.impossibleTimer    = 0;
  state.laserCooldown      = 0;
  state.laserBeam          = null;
  state.pendingFlap        = false;
  state.pendingPause       = false;
  state.pendingLaser       = false;
  state.pendingScoreSound  = false;
  state.pendingGameOverSound = false;
  PhysicsEngine.reset(state.ghosty);
  GhostyAnim.reset(state.ghosty);
  ScoreTracker.reset(state);
  PipeManager.reset();
}

// ---------------------------------------------------------------------------
// Input processing — reads pending flags, dispatches to systems
// Called at the start of each game loop tick before updates
// ---------------------------------------------------------------------------
function processInput(state) {
  if (state.pendingFlap) {
    state.pendingFlap = false;
    if (state.state === 'IDLE') {
      startGame(state);
      PhysicsEngine.applyFlap(state.ghosty, false);
      GhostyAnim.setFlap(state.ghosty);
    } else if (state.state === 'PLAYING') {
      PhysicsEngine.applyFlap(state.ghosty, state.gravityReversed);
      GhostyAnim.setFlap(state.ghosty);
      AudioPlayer.playFlap();
    } else if (state.state === 'GAME_OVER') {
      resetGame(state);
    }
  }

  if (state.pendingPause) {
    state.pendingPause = false;
    if (state.state === 'PLAYING') {
      pauseGame(state);
    } else if (state.state === 'PAUSED') {
      resumeGame(state);
    }
  }

  if (state.pendingLaser) {
    state.pendingLaser = false;
    LaserSystem.fire(state);
  }
}

// ---------------------------------------------------------------------------
// Effect timers — invincibility drain, screen shake decay, popup float
// ---------------------------------------------------------------------------
function updateEffects(state, dt) {
  // Invincibility timer → transition to GAME_OVER when expired
  if (state.invincible) {
    state.invincibilityTimer -= dt * 1000;
    if (state.invincibilityTimer <= 0) {
      state.invincible         = false;
      state.invincibilityTimer = 0;
      state.state              = 'GAME_OVER';
      ScoreTracker.saveHighScore(state);
    }
  }

  // Screen shake decay
  if (state.screenShake.active) {
    state.screenShake.timer -= dt * 1000;
    if (state.screenShake.timer <= 0) {
      state.screenShake.active = false;
      state.screenShake.timer  = 0;
    }
  }

  // Score popup float upward and fade
  for (let i = state.scorePopups.length - 1; i >= 0; i--) {
    state.scorePopups[i].life -= dt * 1000;
    state.scorePopups[i].y   -= 30 * dt;
    if (state.scorePopups[i].life <= 0) {
      state.scorePopups[i] = state.scorePopups[state.scorePopups.length - 1];
      state.scorePopups.pop();
    }
  }
}

// ---------------------------------------------------------------------------
// LaserSystem — fires a beam from Ghosty, punches holes in pipes
// ---------------------------------------------------------------------------
const LaserSystem = {
  fire(state) {
    if (state.laserCooldown > 0) return; // still recharging
    if (state.state !== 'PLAYING') return;

    const beamY = state.ghosty.cy;

    // Find the first pipe the beam hits (leftmost pipe to the right of Ghosty)
    let hitPipe = null;
    for (const pipe of state.pipes) {
      if (pipe.x + pipe.width < state.ghosty.cx) continue; // already passed
      if (hitPipe === null || pipe.x < hitPipe.x) hitPipe = pipe;
    }

    if (hitPipe) {
      // Add a hole to the pipe at the beam's y position
      if (!hitPipe.holes) hitPipe.holes = [];
      hitPipe.holes.push({ y: beamY, r: CONFIG.LASER_HOLE_RADIUS });
    }

    // Show beam flash
    state.laserBeam    = { y: beamY, timer: CONFIG.LASER_BEAM_DURATION };
    state.laserCooldown = CONFIG.LASER_COOLDOWN;
  },

  update(state, dt) {
    // Drain cooldown
    if (state.laserCooldown > 0) {
      state.laserCooldown = Math.max(0, state.laserCooldown - dt * 1000);
    }
    // Drain beam flash
    if (state.laserBeam) {
      state.laserBeam.timer -= dt * 1000;
      if (state.laserBeam.timer <= 0) state.laserBeam = null;
    }
  },
};

// ---------------------------------------------------------------------------
// GravityGateManager — spawns red gates that trigger reversed gravity
// ---------------------------------------------------------------------------
const GravityGateManager = {
  // Called by PipeManager after each pipe spawn — randomly adds a gate
  trySpawn(state, pipeX, canvasHeight) {
    if (Math.random() > CONFIG.GRAVITY_GATE_CHANCE) return;
    const margin  = CONFIG.PIPE_MARGIN + CONFIG.GAP_SIZE * 0.5 + 20;
    const y = margin + Math.random() * (canvasHeight - CONFIG.SCORE_BAR_HEIGHT - margin * 2);
    state.gravityGates.push({
      x:       pipeX + CONFIG.PIPE_SPACING * 0.5, // midway between pipes
      y,
      width:   CONFIG.GRAVITY_GATE_WIDTH,
      height:  CONFIG.GRAVITY_GATE_HEIGHT,
      passed:  false,
    });
  },

  update(state, dt) {
    for (let i = state.gravityGates.length - 1; i >= 0; i--) {
      state.gravityGates[i].x -= state.pipeSpeed * dt;
      if (state.gravityGates[i].x + state.gravityGates[i].width < 0) {
        state.gravityGates[i] = state.gravityGates[state.gravityGates.length - 1];
        state.gravityGates.pop();
      }
    }
  },

  checkCollect(state) {
    const { cx, cy, r } = state.ghosty;
    for (const gate of state.gravityGates) {
      if (gate.passed) continue;
      // Simple AABB overlap with circle
      const nx = Math.max(gate.x, Math.min(cx, gate.x + gate.width));
      const ny = Math.max(gate.y, Math.min(cy, gate.y + gate.height));
      const dx = cx - nx, dy = cy - ny;
      if (dx * dx + dy * dy < r * r) {
        gate.passed          = true;
        state.gravityReversed = !state.gravityReversed;
        state.impossibleTimer = CONFIG.IMPOSSIBLE_DURATION;
      }
    }
  },
};

// ---------------------------------------------------------------------------
// Impossible mode timer — drains countdown, restores gravity when done
// ---------------------------------------------------------------------------
function updateImpossibleMode(state, dt) {
  if (!state.gravityReversed) return;
  state.impossibleTimer -= dt * 1000;
  if (state.impossibleTimer <= 0) {
    state.impossibleTimer = 0;
    state.gravityReversed = false;
  }
}

// ---------------------------------------------------------------------------
// Cloud parallax update — runs every tick regardless of game state
// ---------------------------------------------------------------------------
function updateClouds(clouds, dt, canvasWidth) {
  for (const c of clouds) {
    c.x -= c.speed * dt;
    if (c.x + c.rx < 0) {
      c.x = canvasWidth + c.rx;
      c.y = 40 + Math.random() * 320;
    }
  }
}

// ---------------------------------------------------------------------------
// Main game loop — single RAF call, INPUT → UPDATE → RENDER
// ---------------------------------------------------------------------------
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.05);
  state.lastTimestamp = timestamp;

  // INPUT phase
  processInput(state);

  // UPDATE phase (PLAYING only)
  if (state.state === 'PLAYING') {
    PhysicsEngine.update(state.ghosty, dt, canvas.height, state.gravityReversed);
    PipeManager.update(dt, state.pipeSpeed);
    state.pipes = PipeManager.getPipes();

    // Spawn a gravity gate whenever a new pipe pair appears
    const pipeCount = state.pipes.length;
    if (pipeCount > (state._lastPipeCount || 0)) {
      const newestPipe = state.pipes[state.pipes.length - 1];
      GravityGateManager.trySpawn(state, newestPipe.x, canvas.height);
    }
    state._lastPipeCount = pipeCount;

    GravityGateManager.update(state, dt);
    GravityGateManager.checkCollect(state);
    updateImpossibleMode(state, dt);
    LaserSystem.update(state, dt);

    const collision = CollisionDetector.check(state, canvas.height);
    if (collision.hit) triggerCollision(state);

    ScoreTracker.checkAndScore(state);
    ParticleSystem.emit(state.ghosty.cx, state.ghosty.cy);
    ParticleSystem.update(dt);
    updateEffects(state, dt);

    // AUDIO dispatch — read and clear pending audio flags
    if (state.pendingScoreSound) {
      state.pendingScoreSound = false;
      AudioPlayer.playScore();
    }
    if (state.pendingGameOverSound) {
      state.pendingGameOverSound = false;
      AudioPlayer.playGameOver();
    }
  } else if (state.state === 'IDLE') {
    PhysicsEngine.updateHover(state.ghosty, dt);
  }

  // Laser recharges in all non-playing states too
  if (state.state !== 'PLAYING' && state.laserCooldown > 0) {
    state.laserCooldown = Math.max(0, state.laserCooldown - dt * 1000);
  }

  // Clouds scroll in all states
  updateClouds(state.clouds, dt, canvas.width);

  GhostyAnim.update(state.ghosty, dt);

  // RENDER phase — always runs
  Renderer.draw(state);

  requestAnimationFrame(gameLoop); // single RAF call
}

// ---------------------------------------------------------------------------
// Module-scope variables — referenced by gameLoop and bootstrap
// ---------------------------------------------------------------------------
let state  = null;
let canvas = null;

// ---------------------------------------------------------------------------
// Bootstrap — runs only in browser (guarded so Vitest never executes this)
// ---------------------------------------------------------------------------
if (typeof document !== 'undefined') {
  canvas = document.getElementById('gameCanvas');

  const assets = { ghostyImg: null };

  const img = new Image();

  img.onload = () => {
    assets.ghostyImg = img;
    _init(assets);
  };

  img.onerror = () => {
    assets.ghostyImg = null; // fall back to rect in Renderer
    _init(assets);
  };

  img.src = 'assets/ghosty.png';

  function _init(assets) {
    state = createGameState();

    ScoreTracker.init(state);
    AudioPlayer.init();
    PipeManager.init(canvas);
    ParticleSystem.init();
    Renderer.init(canvas, assets);
    InputHandler.init(
      canvas,
      () => { state.pendingFlap  = true; },
      () => { state.pendingPause = true; },
      () => { state.pendingLaser = true; }
    );

    requestAnimationFrame(gameLoop);
  }
}

// ---------------------------------------------------------------------------
// Exports — used by Vitest test files
// ---------------------------------------------------------------------------
export {
  PhysicsEngine,
  PipeManager,
  CollisionDetector,
  CONFIG,
  createGameState,
  createGhosty,
  processInput,
  startGame,
  pauseGame,
  resumeGame,
  triggerCollision,
  resetGame,
  updateEffects,
  ScoreTracker,
  ParticleSystem,
  AudioPlayer,
};
