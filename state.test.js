// state.test.js — Property-based tests for GameState and state machine transitions
// Pure functions only — no DOM, no canvas, no audio in tests.

import { describe, test } from 'vitest';
import * as fc from 'fast-check';

// ---------------------------------------------------------------------------
// Import state transition functions from game.js
// game.js exports these when running in Node/Vitest environment
// ---------------------------------------------------------------------------
import {
  createGameState,
  processInput,
  resetGame,
  updateEffects,
  ScoreTracker,
} from './game.js';

// ---------------------------------------------------------------------------
// CONFIG constants (mirrors config.js — kept in sync manually)
// ---------------------------------------------------------------------------
const CONFIG = {
  GRAVITY:               800,
  FLAP_VELOCITY:        -300,
  TERMINAL_VELOCITY:     900,
  PIPE_SPEED:            120,
  INVINCIBILITY_DURATION: 600,
  SCREEN_SHAKE_DURATION:  400,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Create a minimal game state in a given flow state */
function makeState(flowState = 'IDLE', overrides = {}) {
  const s = createGameState();
  s.state = flowState;
  // Suppress any localStorage / audio side-effects by zeroing pending flags
  s.pendingFlap  = false;
  s.pendingPause = false;
  Object.assign(s, overrides);
  return s;
}

/** Trigger a flap on a state by setting the pending flag and processing */
function triggerFlap(state) {
  state.pendingFlap = true;
  processInput(state);
}

/** Trigger a pause toggle on a state */
function triggerPause(state) {
  state.pendingPause = true;
  processInput(state);
}

/** Arbitraries */
const arbScore    = fc.integer({ min: 0, max: 9999 });
const arbPipeList = fc.array(
  fc.record({
    x:          fc.integer({ min: -100, max: 600 }),
    gapCenterY: fc.integer({ min: 100, max: 500 }),
    width:      fc.constant(52),
    scored:     fc.boolean(),
  }),
  { minLength: 0, maxLength: 8 }
);

// ---------------------------------------------------------------------------
// Property 1: Flap in Idle transitions to Playing
// Feature: flappy-kiro, Property 1: Flap in Idle transitions to Playing
// Validates: Requirements 2.4
// ---------------------------------------------------------------------------
describe('StateMachine', () => {
  // Feature: flappy-kiro, Property 1: Flap in Idle transitions to Playing
  test('flap in IDLE always transitions to PLAYING', () => {
    fc.assert(fc.property(
      fc.constant(null), // no meaningful input variation needed — state is always IDLE
      () => {
        const state = makeState('IDLE');
        triggerFlap(state);
        return state.state === 'PLAYING';
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 3: Flap in Game Over resets and transitions to Idle
  // Validates: Requirements 2.6, 2.9, 7.4
  test('flap in GAME_OVER resets score to 0, clears pipes, and transitions to IDLE', () => {
    fc.assert(fc.property(
      arbScore,
      arbPipeList,
      (score, pipes) => {
        const state = makeState('GAME_OVER');
        state.score = score;
        // Populate pipes array in-place (state.pipes is the same reference resetGame clears)
        state.pipes.length = 0;
        for (const p of pipes) state.pipes.push(p);

        triggerFlap(state);

        const stateOk  = state.state === 'IDLE';
        const scoreOk  = state.score === 0;
        const pipesOk  = state.pipes.length === 0;
        return stateOk && scoreOk && pipesOk;
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 4: Pause toggle is a round-trip
  // Validates: Requirements 2.7, 2.8, 11.1, 11.4
  test('pause then resume from PLAYING returns to PLAYING', () => {
    fc.assert(fc.property(
      fc.constant(null),
      () => {
        const state = makeState('PLAYING');
        triggerPause(state); // PLAYING → PAUSED
        triggerPause(state); // PAUSED  → PLAYING
        return state.state === 'PLAYING';
      }
    ), { numRuns: 100 });
  });

  test('pause from PAUSED always returns to PLAYING', () => {
    fc.assert(fc.property(
      fc.constant(null),
      () => {
        const state = makeState('PAUSED');
        triggerPause(state); // PAUSED → PLAYING
        return state.state === 'PLAYING';
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 22: Updates are frozen in non-playing states
  // Validates: Requirements 7.3, 11.2
  test('physics update, pipe positions, and score are unchanged in PAUSED state', () => {
    fc.assert(fc.property(
      arbPipeList,
      arbScore,
      fc.double({ min: 0.001, max: 0.05, noNaN: true }),
      (pipes, score, dt) => {
        const state = makeState('PAUSED');
        state.score = score;
        state.pipes.length = 0;
        for (const p of pipes) state.pipes.push({ ...p });

        // Snapshot before
        const ghostyYBefore  = state.ghosty.y;
        const ghostyVyBefore = state.ghosty.vy;
        const scoreBefore    = state.score;
        const pipeXsBefore   = state.pipes.map(p => p.x);

        // Simulate what the game loop does when NOT in PLAYING state:
        // physics update, pipe update, and score check are all skipped.
        // updateEffects still runs but only drains invincibility/shake timers.
        // We call updateEffects to confirm it doesn't mutate ghosty/pipes/score.
        updateEffects(state, dt);

        const ghostyYOk  = state.ghosty.y  === ghostyYBefore;
        const ghostyVyOk = state.ghosty.vy === ghostyVyBefore;
        const scoreOk    = state.score     === scoreBefore;
        const pipesOk    = state.pipes.every((p, i) => p.x === pipeXsBefore[i]);

        return ghostyYOk && ghostyVyOk && scoreOk && pipesOk;
      }
    ), { numRuns: 100 });
  });

  test('physics update, pipe positions, and score are unchanged in GAME_OVER state', () => {
    fc.assert(fc.property(
      arbPipeList,
      arbScore,
      fc.double({ min: 0.001, max: 0.05, noNaN: true }),
      (pipes, score, dt) => {
        const state = makeState('GAME_OVER');
        state.score = score;
        state.pipes.length = 0;
        for (const p of pipes) state.pipes.push({ ...p });

        const ghostyYBefore  = state.ghosty.y;
        const ghostyVyBefore = state.ghosty.vy;
        const scoreBefore    = state.score;
        const pipeXsBefore   = state.pipes.map(p => p.x);

        // In GAME_OVER the game loop skips physics/pipe/score updates.
        // updateEffects drains invincibility timer → transitions to GAME_OVER (already there).
        updateEffects(state, dt);

        const ghostyYOk  = state.ghosty.y  === ghostyYBefore;
        const ghostyVyOk = state.ghosty.vy === ghostyVyBefore;
        const scoreOk    = state.score     === scoreBefore;
        const pipesOk    = state.pipes.every((p, i) => p.x === pipeXsBefore[i]);

        return ghostyYOk && ghostyVyOk && scoreOk && pipesOk;
      }
    ), { numRuns: 100 });
  });
});
