# Game Architecture Standards

Modular system design, event handling patterns, and state management for Flappy Kiro.

---

## Modular System Design

### Module Responsibilities

Each module owns exactly one concern. If a module needs to trigger behaviour in another, it does so by writing to `GameState` — never by calling another module directly.

| Module | Owns | Does NOT own |
|---|---|---|
| `InputHandler` | raw browser events → callbacks | game state, physics |
| `PhysicsEngine` | Ghosty velocity + position | collision, scoring |
| `PipeManager` | pipe lifecycle + pool | collision, scoring |
| `CollisionDetector` | overlap tests + invincibility timer | state transitions |
| `ScoreTracker` | score, high score, speed progression | rendering, audio |
| `AudioPlayer` | sound playback + music | game state |
| `ParticleSystem` | particle pool + lifecycle | rendering decisions |
| `Renderer` | all canvas drawing | game logic, state mutation |

### Module Interface Contract

Every module exposes at minimum `init()` and `reset()`. Update modules also expose `update(dt)`. The Renderer exposes `draw(state)`.

```js
const MyModule = {
  init(...args) { /* one-time setup */ },
  reset()       { /* restore to start-of-game state */ },
  update(dt)    { /* per-tick logic, PLAYING state only */ }
};
```

`init` is called once on page load. `reset` is called every time the game restarts (GAME_OVER → IDLE transition). Never conflate the two.

### No Cross-Module Calls

Modules must not hold references to other modules or call their methods:

```js
// Bad — ScoreTracker calling AudioPlayer directly
const ScoreTracker = {
  checkAndScore(state) {
    state.score++;
    AudioPlayer.playScore(); // wrong — creates coupling
  }
};

// Good — write intent to state, let the game loop dispatch
const ScoreTracker = {
  checkAndScore(state) {
    state.score++;
    state.pendingScoreSound = true; // game loop reads and dispatches
  }
};
```

---

## Event Handling Patterns

### Input Coalescing

Browser events fire asynchronously. The game loop runs synchronously. Bridge them with flags on `GameState` — never process input directly inside event handlers:

```js
// InputHandler sets flags only
const InputHandler = {
  init(canvas, onFlap, onPause) {
    const handleFlap = () => onFlap();
    const handlePause = () => onPause();

    document.addEventListener('keydown', e => {
      if (e.code === 'Space') { e.preventDefault(); handleFlap(); }
      if (e.code === 'Escape' || e.code === 'KeyP') handlePause();
    });
    canvas.addEventListener('click', handleFlap);
    canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      handleFlap();
    }, { passive: false });
  },
  destroy() { /* remove listeners */ }
};
```

The `onFlap` and `onPause` callbacks are provided by the game loop wiring code and set flags on `GameState`:

```js
InputHandler.init(
  canvas,
  () => { state.pendingFlap = true; },
  () => { state.pendingPause = true; }
);
```

### Pending Flag Processing

At the start of each game loop tick, process and clear all pending flags before running systems:

```js
function processInput(state) {
  if (state.pendingFlap) {
    state.pendingFlap = false;
    if (state.state === 'IDLE')      { startGame(state); PhysicsEngine.applyFlap(state.ghosty); }
    else if (state.state === 'PLAYING')   { PhysicsEngine.applyFlap(state.ghosty); AudioPlayer.playFlap(); }
    else if (state.state === 'GAME_OVER') { resetGame(state); }
  }
  if (state.pendingPause) {
    state.pendingPause = false;
    if (state.state === 'PLAYING')  { pauseGame(state); }
    else if (state.state === 'PAUSED')   { resumeGame(state); }
  }
}
```

### Touch Event Handling

Always call `e.preventDefault()` on `touchstart` to suppress the 300ms click delay and prevent scroll. Register with `{ passive: false }`:

```js
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  state.pendingFlap = true;
}, { passive: false });
```

### Listener Cleanup

`InputHandler.destroy()` must remove every listener added in `init`. Store handler references to enable removal:

```js
const InputHandler = {
  _handlers: {},
  init(canvas, onFlap, onPause) {
    this._handlers.keydown = e => { /* ... */ };
    document.addEventListener('keydown', this._handlers.keydown);
  },
  destroy() {
    document.removeEventListener('keydown', this._handlers.keydown);
    // ... remove all others
  }
};
```

---

## State Management

### GameState Shape

One flat object, no nesting beyond what's necessary. All systems read from and write to this object:

```js
const GameState = {
  // Game flow
  state: 'IDLE',          // 'IDLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'
  lastTimestamp: 0,

  // Input flags (set by InputHandler, cleared by game loop)
  pendingFlap: false,
  pendingPause: false,

  // Entities
  ghosty: { x:0, y:0, width:32, height:32, vy:0, cx:0, cy:0, r:12, hoverTime:0, hoverOffset:0 },
  pipes: [],

  // Scoring
  score: 0,
  highScore: 0,
  pipeSpeed: 0,

  // Effects
  invincible: false,
  invincibilityTimer: 0,
  screenShake: { active: false, timer: 0 },
  scorePopups: [],
  particles: [],

  // Audio
  musicEnabled: false,
  pendingScoreSound: false,
};
```

### State Transitions

All transitions go through dedicated functions — never mutate `state.state` inline:

```js
function startGame(state) {
  state.state = 'PLAYING';
  state.lastTimestamp = performance.now();
}

function pauseGame(state) {
  state.state = 'PAUSED';
  AudioPlayer.pauseMusic();
}

function resumeGame(state) {
  state.state = 'PLAYING';
  state.lastTimestamp = performance.now(); // discard pause gap
  AudioPlayer.resumeMusic();
}

function triggerCollision(state, type) {
  state.invincible = true;
  state.invincibilityTimer = CONFIG.INVINCIBILITY_DURATION;
  state.screenShake.active = true;
  state.screenShake.timer = CONFIG.SCREEN_SHAKE_DURATION;
  AudioPlayer.playGameOver();
}

function resetGame(state) {
  state.state = 'IDLE';
  state.score = 0;
  state.pipeSpeed = CONFIG.PIPE_SPEED;
  state.invincible = false;
  state.invincibilityTimer = 0;
  state.screenShake.active = false;
  state.pipes.length = 0;   // clear array in place, don't reassign
  state.particles.length = 0;
  state.scorePopups.length = 0;
  PhysicsEngine.reset(state.ghosty, 80, 200);
  PipeManager.reset();
}
```

### Clearing Arrays In Place

Never reassign array fields on `GameState` — clear them in place to avoid stale references in modules that cached the array:

```js
// Good
state.pipes.length = 0;

// Bad — PipeManager still holds a reference to the old array
state.pipes = [];
```

### State Invariants

These must hold at all times — validate in tests:

| Invariant | Description |
|---|---|
| `pipeSpeed <= CONFIG.MAX_PIPE_SPEED` | Speed never exceeds cap |
| `state.invincible === (state.invincibilityTimer > 0)` | Flag and timer stay in sync |
| `state.screenShake.active === (state.screenShake.timer > 0)` | Shake flag and timer stay in sync |
| `state.score >= 0` | Score never goes negative |
| `state.highScore >= state.score` | High score always >= current (after game over save) |
