# Visual Design Standards

Sprite rendering patterns, animation systems, and particle effect guidelines for Flappy Kiro.

---

## Sprite Rendering

### Drawing Ghosty

Always draw from the top-left anchor (`ghosty.x`, `ghosty.y`). In the Idle state, apply `hoverOffset` to the draw position only — never to `ghosty.y`:

```js
function drawGhosty(ctx, ghosty, assets, state) {
  const drawY = state.state === 'IDLE'
    ? ghosty.y + ghosty.hoverOffset
    : ghosty.y;

  if (assets.ghostyImg.complete && assets.ghostyImg.naturalWidth > 0) {
    ctx.drawImage(assets.ghostyImg, ghosty.x, drawY, ghosty.width, ghosty.height);
  } else {
    // fallback rectangle
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ghosty.x, drawY, ghosty.width, ghosty.height);
  }
}
```

### Collision Flash Effect

During invincibility, flash Ghosty by alternating visibility every 80ms:

```js
function shouldShowGhosty(state) {
  if (!state.invincible) return true;
  // flash at ~6Hz (every 80ms)
  return Math.floor(state.invincibilityTimer / 80) % 2 === 0;
}

// In drawGhosty:
if (!shouldShowGhosty(state)) return;
```

### Sprite Sheet Frame Selection

If `ghosty.png` is a horizontal sprite sheet (32px per frame), use `drawImage` with source clipping:

```js
// frame: 0=idle-a, 1=idle-b, 2=flap-a, 3=flap-b, 4=death-a, 5=death-b
function drawFrame(ctx, img, frame, dx, dy, size) {
  ctx.drawImage(img,
    frame * size, 0, size, size,  // source: sx, sy, sw, sh
    dx, dy, size, size             // dest:   dx, dy, dw, dh
  );
}
```

If `ghosty.png` is a single static sprite (current asset), skip frame selection and draw the full image.

---

## Animation State Machine

Ghosty has three animation states that map to sprite frames and visual behaviours:

| Anim State | Frames | Loop | Trigger | Exit |
|---|---|---|---|---|
| `idle` | 0–1 | yes, 4fps | default / reset | on flap |
| `flap` | 2–3 | no | on flap input | after 2 frames → idle |
| `death` | 4–5 | no, hold last | on collision | stays until reset |

### Animation State Tracking

Add `animState` and `animTimer` to the Ghosty entity:

```js
ghosty.animState = 'idle';   // 'idle' | 'flap' | 'death'
ghosty.animTimer = 0;        // ms elapsed in current state
ghosty.animFrame = 0;        // current frame index within state
```

### Animation Update (Renderer, each tick)

```js
function updateGhostyAnim(ghosty, dt, gameState) {
  ghosty.animTimer += dt * 1000;

  if (ghosty.animState === 'idle') {
    // loop at 4fps (250ms per frame)
    ghosty.animFrame = Math.floor(ghosty.animTimer / 250) % 2; // frames 0–1

  } else if (ghosty.animState === 'flap') {
    ghosty.animFrame = Math.min(Math.floor(ghosty.animTimer / 80), 1) + 2; // frames 2–3
    if (ghosty.animTimer >= 160) {
      ghosty.animState = 'idle';
      ghosty.animTimer = 0;
    }

  } else if (ghosty.animState === 'death') {
    ghosty.animFrame = Math.min(Math.floor(ghosty.animTimer / 100), 1) + 4; // frames 4–5, hold
  }
}
```

### Triggering Animation Transitions

```js
// On flap input (in processInput):
if (ghosty.animState !== 'death') {
  ghosty.animState = 'flap';
  ghosty.animTimer = 0;
}

// On collision (in triggerCollision):
ghosty.animState = 'death';
ghosty.animTimer = 0;

// On reset (in resetGame):
ghosty.animState = 'idle';
ghosty.animTimer = 0;
ghosty.animFrame = 0;
```

---

## Pipe Rendering

Draw pipes in two passes — body first, then caps — to batch by fill style:

```js
function drawPipes(ctx, pipes, canvasHeight) {
  const capHeight = 12;
  const gapHalf = CONFIG.GAP_SIZE * 0.5;

  // Pass 1: pipe bodies
  ctx.fillStyle = '#3a8a3a';
  for (const pipe of pipes) {
    const topH = pipe.gapCenterY - gapHalf;
    const botY = pipe.gapCenterY + gapHalf;
    ctx.fillRect(pipe.x, 0, pipe.width, topH);
    ctx.fillRect(pipe.x, botY, pipe.width, canvasHeight - botY);
  }

  // Pass 2: pipe caps (darker, slightly wider)
  ctx.fillStyle = '#2d6e2d';
  for (const pipe of pipes) {
    const topH = pipe.gapCenterY - gapHalf;
    const botY = pipe.gapCenterY + gapHalf;
    const capX = pipe.x - 3;
    const capW = pipe.width + 6;
    ctx.fillRect(capX, topH - capHeight, capW, capHeight);
    ctx.fillRect(capX, botY, capW, capHeight);
  }
}
```

---

## Particle System

### Particle Emission

Emit a small burst (3–5 particles) from Ghosty's center each tick while PLAYING:

```js
function emit(x, y, pool, active) {
  const count = 3 + Math.floor(Math.random() * 3); // 3–5
  for (let i = 0; i < count; i++) {
    const p = pool.length > 0 ? pool.pop() : {};
    const angle = Math.random() * Math.PI * 2;
    const speed = 20 + Math.random() * 40;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 30; // slight upward bias
    p.life = CONFIG.PARTICLE_LIFETIME;
    p.maxLife = CONFIG.PARTICLE_LIFETIME;
    p.size = 2 + Math.random() * 2;
    p.color = '#ffffff';
    active.push(p);
  }
}
```

### Particle Update

```js
function updateParticles(particles, pool, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt * 1000;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 60 * dt; // light gravity on particles
    if (p.life <= 0) {
      if (pool.length < CONFIG.PARTICLE_POOL_SIZE) pool.push(p);
      particles[i] = particles[particles.length - 1];
      particles.pop();
    }
  }
}
```

### Particle Draw

Batch all particles in one pass. Use `globalAlpha` for fade, restore after:

```js
function drawParticles(ctx, particles) {
  ctx.fillStyle = '#ffffff';
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
```

---

## Score Popup (+1 Floater)

Spawn at a fixed position near the score bar, float upward, fade out:

```js
function spawnScorePopup(state) {
  state.scorePopups.push({
    x: state.ghosty.cx,
    y: state.ghosty.cy - 20,
    life: CONFIG.SCORE_POPUP_DURATION,
    maxLife: CONFIG.SCORE_POPUP_DURATION
  });
}

function updateScorePopups(popups, dt) {
  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i].life -= dt * 1000;
    popups[i].y -= 30 * dt; // float upward at 30px/s
    if (popups[i].life <= 0) {
      popups[i] = popups[popups.length - 1];
      popups.pop();
    }
  }
}

function drawScorePopups(ctx, popups) {
  ctx.font = '14px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd700';
  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillText('+1', p.x, p.y);
  }
  ctx.globalAlpha = 1;
}
```

---

## Cloud Background

Draw 3–5 static cloud shapes at fixed positions. Clouds do not scroll — they are purely decorative:

```js
function drawClouds(ctx, canvas) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  const clouds = [
    { x: 80,  y: 80,  rx: 40, ry: 22 },
    { x: 260, y: 140, rx: 55, ry: 28 },
    { x: 420, y: 60,  rx: 35, ry: 18 },
    { x: 150, y: 320, rx: 45, ry: 24 },
    { x: 380, y: 280, rx: 38, ry: 20 },
  ];
  for (const c of clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
```

---

## Color Palette Reference

| Element | Color |
|---|---|
| Sky background | `#87ceeb` |
| Pipe body | `#3a8a3a` |
| Pipe cap | `#2d6e2d` |
| Score bar background | `#2a2a3a` |
| Score bar text | `#ffffff` |
| Overlay background | `rgba(0,0,0,0.6)` |
| Game over heading | `#ff6b6b` |
| High score gold | `#ffd700` |
| Particle / popup | `#ffffff` / `#ffd700` |
| Cloud fill | `rgba(255,255,255,0.55)` |

---

## Background Parallax

Two-layer parallax gives depth without scrolling sprites. Clouds move slowly left; a distant haze layer is static.

### Layer Definition

```js
const BG_LAYERS = [
  { speed: 0,    elements: 'haze'   }, // static tinted overlay
  { speed: 20,   elements: 'clouds' }, // slow scroll at 20px/s
];
```

Store cloud x-positions in `GameState` so they persist across frames:

```js
// In GameState init:
state.clouds = [
  { x: 80,  y: 80,  rx: 40, ry: 22 },
  { x: 260, y: 140, rx: 55, ry: 28 },
  { x: 420, y: 60,  rx: 35, ry: 18 },
  { x: 150, y: 320, rx: 45, ry: 24 },
  { x: 380, y: 280, rx: 38, ry: 20 },
];
```

### Cloud Scroll Update (PLAYING state only)

```js
function updateClouds(clouds, dt, canvasWidth) {
  for (const c of clouds) {
    c.x -= 20 * dt; // 20px/s — much slower than pipes
    if (c.x + c.rx < 0) {
      // wrap to right edge
      c.x = canvasWidth + c.rx;
      c.y = 40 + Math.random() * (canvasWidth * 0.6);
    }
  }
}
```

Clouds wrap seamlessly — when a cloud exits the left edge it reappears on the right with a randomised y.

### Draw Order with Parallax

```
1. Sky fill          (#87ceeb)
2. Haze overlay      (rgba(255,255,255,0.08) — subtle depth tint)
3. Clouds            (scrolling, layer 1)
4. Pipes             (foreground, no parallax)
5. Particles
6. Ghosty
7. Score popups
8. Score bar
9. State overlays
```

### Haze Layer

A single semi-transparent white rectangle over the sky adds a slight atmospheric depth effect:

```js
function drawHaze(ctx, canvas) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
```

Draw this after the sky fill and before clouds.

---

## Sprite Atlas Usage

Flappy Kiro uses a single sprite image (`assets/ghosty.png`). If the asset is ever expanded into a full atlas, follow these patterns.

### Single Sprite (current)

Draw the full image directly — no source clipping needed:

```js
ctx.drawImage(assets.ghostyImg, ghosty.x, drawY, ghosty.width, ghosty.height);
```

### Sprite Sheet / Atlas (future)

If `ghosty.png` becomes a horizontal strip of 32×32 frames, use source-rect clipping:

```js
// Atlas layout: each frame is 32×32, laid out horizontally
const FRAME_SIZE = 32;

function drawAtlasFrame(ctx, img, frameIndex, dx, dy) {
  ctx.drawImage(
    img,
    frameIndex * FRAME_SIZE, 0, FRAME_SIZE, FRAME_SIZE, // source rect
    dx, dy, FRAME_SIZE, FRAME_SIZE                       // dest rect
  );
}
```

Frame index mapping (matches `ghosty-sprites.md`):

| Index | State |
|---|---|
| 0 | idle-a |
| 1 | idle-b |
| 2 | flap-a |
| 3 | flap-b |
| 4 | death-a |
| 5 | death-b |

### Atlas Loading

Load once at startup, reuse the same `HTMLImageElement` every frame — never create new `Image()` objects in the game loop:

```js
const assets = { ghostyImg: null };

function loadAssets(onReady) {
  const img = new Image();
  img.onload = () => { assets.ghostyImg = img; onReady(); };
  img.onerror = () => { assets.ghostyImg = null; onReady(); }; // fallback to rect
  img.src = 'assets/ghosty.png';
}
```

Start the game loop only inside `onReady` to guarantee the image is available before the first draw.
