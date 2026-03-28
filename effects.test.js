// effects.test.js — Property-based tests for AudioPlayer, screen shake, and ParticleSystem
// Pure functions only — no DOM, no canvas.

import { describe, test, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';

import {
  createGameState,
  triggerCollision,
  ParticleSystem,
  AudioPlayer,
} from './game.js';

// ---------------------------------------------------------------------------
// CONFIG constants (mirrors config.js — kept in sync manually)
// ---------------------------------------------------------------------------
const CONFIG = {
  SCREEN_SHAKE_DURATION:  400,
  PARTICLE_LIFETIME:      300,
  PARTICLE_POOL_SIZE:      50,
};

// ---------------------------------------------------------------------------
// Feature: flappy-kiro, Property 25: Overlapping audio playback
// Task 10.1 — Property 25: Overlapping audio playback
// Validates: Requirements 8.2
// ---------------------------------------------------------------------------
describe('AudioPlayer', () => {
  afterEach(() => {
    // Restore _jump to null so other tests aren't affected
    AudioPlayer._jump = null;
  });

  // Feature: flappy-kiro, Property 25: Overlapping audio playback
  test('each playFlap call produces an independent cloneNode instance', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 20 }),
      (n) => {
        // Track clone calls
        let cloneCount = 0;

        // Build a mock jump audio node and inject it directly — avoids calling
        // AudioPlayer.init() which requires `document` (browser-only API).
        const mockJump = {
          play:      () => Promise.resolve(),
          pause:     () => {},
          cloneNode: () => {
            cloneCount++;
            return { play: () => Promise.resolve().catch(() => {}) };
          },
        };

        // Directly set the private _jump field so playFlap uses our mock
        AudioPlayer._jump = mockJump;

        cloneCount = 0;

        for (let i = 0; i < n; i++) {
          AudioPlayer.playFlap();
        }

        return cloneCount === n;
      }
    ), { numRuns: 100 });
  });
});

// ---------------------------------------------------------------------------
// Feature: flappy-kiro, Property 23: Screen shake triggered on collision
// Task 11.3 — Property 23: Screen shake triggered on collision
// Validates: Requirements 9.6
// ---------------------------------------------------------------------------
describe('triggerCollision', () => {
  // Feature: flappy-kiro, Property 23: Screen shake is triggered on collision
  test('triggerCollision always activates screen shake with correct timer', () => {
    fc.assert(fc.property(
      // Vary the game state: score, ghosty position, pipe speed
      fc.integer({ min: 0, max: 200 }),
      fc.double({ min: 50, max: 500, noNaN: true }),
      fc.double({ min: 120, max: 400, noNaN: true }),
      (score, ghostyY, pipeSpeed) => {
        const state = createGameState();
        state.state     = 'PLAYING';
        state.score     = score;
        state.ghosty.y  = ghostyY;
        state.pipeSpeed = pipeSpeed;

        triggerCollision(state);

        return (
          state.screenShake.active === true &&
          state.screenShake.timer  === CONFIG.SCREEN_SHAKE_DURATION
        );
      }
    ), { numRuns: 100 });
  });
});

// ---------------------------------------------------------------------------
// Feature: flappy-kiro, Property 24: Particles emitted from Ghosty during Playing
// Task 11.4 — Property 24: Particles are emitted from Ghosty during Playing
// Validates: Requirements 9.7
// ---------------------------------------------------------------------------
describe('ParticleSystem', () => {
  beforeEach(() => {
    ParticleSystem.init();
  });

  // Feature: flappy-kiro, Property 24: Particles are emitted from Ghosty during Playing
  test('emit(x, y) produces at least one active particle at the given coordinates', () => {
    fc.assert(fc.property(
      fc.double({ min: 0, max: 480, noNaN: true }),
      fc.double({ min: 0, max: 640, noNaN: true }),
      (x, y) => {
        ParticleSystem.init(); // reset between runs
        ParticleSystem.emit(x, y);

        const particles = ParticleSystem.getParticles();
        const hasMatch  = particles.some(p => p.x === x && p.y === y);
        return particles.length > 0 && hasMatch;
      }
    ), { numRuns: 100 });
  });
});
