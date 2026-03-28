// score.test.js — Property-based tests for ScoreTracker
// Pure functions only — no DOM, no canvas, no audio in tests.

import { describe, test, beforeEach, vi } from 'vitest';
import * as fc from 'fast-check';
import { ScoreTracker, createGameState, resetGame } from './game.js';

// ---------------------------------------------------------------------------
// CONFIG constants (mirrors config.js — kept in sync manually)
// ---------------------------------------------------------------------------
const CONFIG = {
  PIPE_SPEED:       120,
  SPEED_INCREMENT:   15,
  MAX_PIPE_SPEED:   400,
  SPEED_MILESTONE:    5,
  SCORE_POPUP_DURATION: 600,
};

// ---------------------------------------------------------------------------
// localStorage stub — Map-based, no DOM required
// ---------------------------------------------------------------------------
const localStorageStub = (() => {
  const store = new Map();
  return {
    getItem:   (key)        => store.has(key) ? store.get(key) : null,
    setItem:   (key, value) => store.set(key, String(value)),
    removeItem:(key)        => store.delete(key),
    clear:     ()           => store.clear(),
  };
})();

// Install stub globally before tests run
vi.stubGlobal('localStorage', localStorageStub);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal state suitable for ScoreTracker tests */
function makeState(overrides = {}) {
  const s = createGameState();
  s.scorePopups = [];
  Object.assign(s, overrides);
  return s;
}

/** Build a pipe object */
function makePipe(x, scored = false) {
  return { x, gapCenterY: 300, width: 52, scored };
}

// ---------------------------------------------------------------------------
// Property 19: Score increments exactly once per pipe pass
// Feature: flappy-kiro, Property 19: Score increments exactly once per pipe pass
// Validates: Requirements 6.1
// ---------------------------------------------------------------------------
describe('ScoreTracker', () => {
  beforeEach(() => {
    localStorageStub.clear();
  });

  // Feature: flappy-kiro, Property 19: Score increments exactly once per pipe pass
  test('score increments by 1 when ghosty.cx crosses pipe center, and pipe.scored prevents double-counting', () => {
    fc.assert(fc.property(
      fc.integer({ min: 100, max: 400 }),  // pipeX — pipe left edge
      fc.integer({ min: 0,   max: 5 }),    // extraPipes — additional already-scored pipes
      (pipeX, extraPipes) => {
        const state = makeState();
        ScoreTracker.init(state);

        const pipeWidth = 52;
        const pipeCenter = pipeX + pipeWidth * 0.5;

        // Place the target pipe so ghosty.cx is just past the pipe center
        const pipe = makePipe(pipeX, false);
        state.pipes = [pipe];

        // Add some already-scored pipes to ensure they don't affect the count
        for (let i = 0; i < extraPipes; i++) {
          state.pipes.push(makePipe(pipeX - 200 * (i + 1), true));
        }

        // Position ghosty center just past the pipe center
        state.ghosty.cx = pipeCenter + 1;

        const scoreBefore = state.score;
        ScoreTracker.checkAndScore(state);

        // Score must have incremented by exactly 1
        const incrementedOnce = state.score === scoreBefore + 1;
        // pipe.scored must be set to prevent double-counting
        const markedScored = pipe.scored === true;

        // Call checkAndScore again — score must NOT increment again
        ScoreTracker.checkAndScore(state);
        const noDoubleCount = state.score === scoreBefore + 1;

        return incrementedOnce && markedScored && noDoubleCount;
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 19 (boundary): ghosty.cx at or before pipe center does not score
  test('score does not increment when ghosty.cx has not yet crossed pipe center', () => {
    fc.assert(fc.property(
      fc.integer({ min: 100, max: 400 }),  // pipeX
      (pipeX) => {
        const state = makeState();
        ScoreTracker.init(state);

        const pipeWidth = 52;
        const pipeCenter = pipeX + pipeWidth * 0.5;

        const pipe = makePipe(pipeX, false);
        state.pipes = [pipe];

        // Position ghosty center exactly at or before pipe center
        state.ghosty.cx = pipeCenter;

        const scoreBefore = state.score;
        ScoreTracker.checkAndScore(state);

        return state.score === scoreBefore && pipe.scored === false;
      }
    ), { numRuns: 100 });
  });

  // ---------------------------------------------------------------------------
  // Property 20: High score persistence round-trip
  // Feature: flappy-kiro, Property 20: High score persistence round-trip
  // Validates: Requirements 6.4, 6.5
  // ---------------------------------------------------------------------------

  // Feature: flappy-kiro, Property 20: High score persistence round-trip
  test('saveHighScore then reading localStorage returns the same value', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 10000 }),  // score (must beat highScore=0)
      (score) => {
        localStorageStub.clear();

        const state = makeState();
        ScoreTracker.init(state);   // loads highScore=0 from empty localStorage
        state.score = score;        // set a score that beats the high score

        ScoreTracker.saveHighScore(state);

        // Read back from the stub
        const stored = parseInt(localStorageStub.getItem('flappyKiroHigh'), 10);
        return stored === score && state.highScore === score;
      }
    ), { numRuns: 100 });
  });

  test('init loads persisted high score from localStorage', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 10000 }),  // persisted value
      (persisted) => {
        localStorageStub.clear();
        localStorageStub.setItem('flappyKiroHigh', String(persisted));

        const state = makeState();
        ScoreTracker.init(state);

        return state.highScore === persisted;
      }
    ), { numRuns: 100 });
  });

  // ---------------------------------------------------------------------------
  // Property 21: Score resets to 0 on game reset
  // Feature: flappy-kiro, Property 21: Score resets to 0 on game reset
  // Validates: Requirements 6.6
  // ---------------------------------------------------------------------------

  // Feature: flappy-kiro, Property 21: Score resets to 0 on game reset
  test('after ScoreTracker.reset, state.score === 0 and highScore is preserved', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 9999 }),   // score before reset
      fc.integer({ min: 0, max: 9999 }),   // highScore before reset
      (score, highScore) => {
        const state = makeState({ score, highScore });

        ScoreTracker.reset(state);

        return state.score === 0 && state.highScore === highScore;
      }
    ), { numRuns: 100 });
  });

  test('after resetGame, state.score === 0', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 9999 }),
      (score) => {
        const state = makeState({ score });
        state.state = 'GAME_OVER';

        resetGame(state);

        return state.score === 0;
      }
    ), { numRuns: 100 });
  });

  // ---------------------------------------------------------------------------
  // Property 12: Speed increments at score milestones
  // Feature: flappy-kiro, Property 12: Speed increments at score milestones
  // Validates: Requirements 4.6
  // ---------------------------------------------------------------------------

  // Feature: flappy-kiro, Property 12: Speed increments at score milestones
  test('pipeSpeed increases by SPEED_INCREMENT when score reaches a milestone and is below MAX_PIPE_SPEED', () => {
    fc.assert(fc.property(
      // milestone multiplier: 1..N so score = milestone * SPEED_MILESTONE
      fc.integer({ min: 1, max: 10 }),
      // pipeSpeed strictly below MAX so there is room to increase
      fc.integer({ min: CONFIG.PIPE_SPEED, max: CONFIG.MAX_PIPE_SPEED - 1 }),
      (multiplier, pipeSpeed) => {
        const state = makeState();
        ScoreTracker.init(state);
        state.pipeSpeed = pipeSpeed;

        // Set score to one below the milestone so the next score triggers it
        const milestoneScore = multiplier * CONFIG.SPEED_MILESTONE;
        state.score = milestoneScore - 1;

        // Build a pipe that ghosty has not yet passed
        const pipeX = 200;
        const pipeWidth = 52;
        const pipe = makePipe(pipeX, false);
        state.pipes = [pipe];

        // Position ghosty just past the pipe center to trigger scoring
        state.ghosty.cx = pipeX + pipeWidth * 0.5 + 1;

        const speedBefore = state.pipeSpeed;
        ScoreTracker.checkAndScore(state);

        // After scoring, state.score === milestoneScore
        const expectedSpeed = Math.min(speedBefore + CONFIG.SPEED_INCREMENT, CONFIG.MAX_PIPE_SPEED);
        return state.pipeSpeed === expectedSpeed;
      }
    ), { numRuns: 100 });
  });

  test('pipeSpeed does NOT increase when score is not a milestone multiple', () => {
    fc.assert(fc.property(
      // score values that are NOT multiples of SPEED_MILESTONE (after increment)
      fc.integer({ min: 1, max: 50 }).filter(n => (n % CONFIG.SPEED_MILESTONE) !== 0),
      (targetScore) => {
        const state = makeState();
        ScoreTracker.init(state);
        state.pipeSpeed = CONFIG.PIPE_SPEED;
        state.score = targetScore - 1; // will become targetScore after scoring

        const pipeX = 200;
        const pipeWidth = 52;
        const pipe = makePipe(pipeX, false);
        state.pipes = [pipe];
        state.ghosty.cx = pipeX + pipeWidth * 0.5 + 1;

        const speedBefore = state.pipeSpeed;
        ScoreTracker.checkAndScore(state);

        return state.pipeSpeed === speedBefore;
      }
    ), { numRuns: 100 });
  });

  // ---------------------------------------------------------------------------
  // Property 13: Pipe speed cap invariant
  // Feature: flappy-kiro, Property 13: Pipe speed cap invariant
  // Validates: Requirements 4.7
  // ---------------------------------------------------------------------------

  // Feature: flappy-kiro, Property 13: Pipe speed cap invariant
  test('pipeSpeed never exceeds MAX_PIPE_SPEED after any number of score increments', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 200 }),   // number of scoring events to simulate
      fc.integer({ min: CONFIG.PIPE_SPEED, max: CONFIG.MAX_PIPE_SPEED }),  // starting pipeSpeed
      (scoringEvents, startSpeed) => {
        const state = makeState();
        ScoreTracker.init(state);
        state.pipeSpeed = startSpeed;

        // Simulate many scoring events by calling checkAndScore repeatedly
        // Each call uses a fresh unscored pipe positioned past ghosty
        for (let i = 0; i < scoringEvents; i++) {
          const pipeX = 100;
          const pipeWidth = 52;
          const pipe = makePipe(pipeX, false);
          state.pipes = [pipe];
          state.ghosty.cx = pipeX + pipeWidth * 0.5 + 1;
          ScoreTracker.checkAndScore(state);
        }

        return state.pipeSpeed <= CONFIG.MAX_PIPE_SPEED;
      }
    ), { numRuns: 100 });
  });
});
