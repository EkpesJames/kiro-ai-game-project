// collision.test.js — Property-based tests for CollisionDetector
// Pure functions only — no DOM, no canvas, no audio.

import { describe, test } from 'vitest';
import * as fc from 'fast-check';
import { CollisionDetector, triggerCollision } from './game.js';

// ---------------------------------------------------------------------------
// CONFIG constants (mirrors config.js — kept in sync manually)
// ---------------------------------------------------------------------------
const CONFIG = {
  GAP_SIZE:               140,
  INVINCIBILITY_DURATION: 600,
  SCREEN_SHAKE_DURATION:  400,
  HITBOX_INSET:             8,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeGhosty(cx, cy, r) {
  return { x: cx - 16, y: cy - 16, width: 32, height: 32, vy: 0, cx, cy, r };
}

function makeState(ghosty, pipes = [], invincible = false) {
  return {
    state: 'PLAYING',
    ghosty,
    pipes,
    invincible,
    invincibilityTimer: invincible ? CONFIG.INVINCIBILITY_DURATION : 0,
    screenShake: { active: false, timer: 0 },
    scorePopups: [],
    particles: [],
    score: 0,
    highScore: 0,
    pipeSpeed: 120,
    pendingGameOverSound: false,
  };
}

// ---------------------------------------------------------------------------
// Pure circleVsRect extracted for Property 15b (tests the helper directly)
// ---------------------------------------------------------------------------
function circleVsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

// ---------------------------------------------------------------------------
// Property 15b: Circle-vs-AABB correctness
// Feature: flappy-kiro, Property 15b: Circle-vs-AABB correctness
// Validates: Requirements 5.1, 5.3
// ---------------------------------------------------------------------------
describe('CollisionDetector', () => {
  // Feature: flappy-kiro, Property 15b: Circle-vs-AABB correctness
  test('circleVsRect returns false when nearest rect point is >= r away, true when < r', () => {
    fc.assert(fc.property(
      fc.double({ min: 50, max: 400, noNaN: true }),   // cx
      fc.double({ min: 50, max: 500, noNaN: true }),   // cy
      fc.double({ min: 1, max: 50, noNaN: true }),     // r
      fc.double({ min: 0, max: 300, noNaN: true }),    // rx
      fc.double({ min: 0, max: 400, noNaN: true }),    // ry
      fc.double({ min: 10, max: 200, noNaN: true }),   // rw
      fc.double({ min: 10, max: 200, noNaN: true }),   // rh
      (cx, cy, r, rx, ry, rw, rh) => {
        // Compute nearest point on rect to circle center
        const nx = Math.max(rx, Math.min(cx, rx + rw));
        const ny = Math.max(ry, Math.min(cy, ry + rh));
        const dx = cx - nx;
        const dy = cy - ny;
        const distSq = dx * dx + dy * dy;

        const result = circleVsRect(cx, cy, r, rx, ry, rw, rh);

        if (distSq >= r * r) return result === false;
        if (distSq < r * r)  return result === true;
        return true;
      }
    ), { numRuns: 100 });
  });

  // Also verify CollisionDetector.circleVsRect matches the pure function
  test('CollisionDetector.circleVsRect matches pure circleVsRect reference', () => {
    fc.assert(fc.property(
      fc.double({ min: 10, max: 400, noNaN: true }),
      fc.double({ min: 10, max: 500, noNaN: true }),
      fc.double({ min: 1, max: 40, noNaN: true }),
      fc.double({ min: 0, max: 300, noNaN: true }),
      fc.double({ min: 0, max: 400, noNaN: true }),
      fc.double({ min: 5, max: 150, noNaN: true }),
      fc.double({ min: 5, max: 150, noNaN: true }),
      (cx, cy, r, rx, ry, rw, rh) => {
        return CollisionDetector.circleVsRect(cx, cy, r, rx, ry, rw, rh) ===
               circleVsRect(cx, cy, r, rx, ry, rw, rh);
      }
    ), { numRuns: 100 });
  });

  // ---------------------------------------------------------------------------
  // Property 16: Pipe hitbox dimensions match visible area
  // Feature: flappy-kiro, Property 16: Pipe hitbox dimensions match visible area
  // Validates: Requirements 5.3, 5.4
  // ---------------------------------------------------------------------------

  // Feature: flappy-kiro, Property 16: Pipe hitbox dimensions match visible area
  test('top hitbox height = gapCenterY - GAP_SIZE/2; bottom starts at gapCenterY + GAP_SIZE/2', () => {
    fc.assert(fc.property(
      fc.double({ min: 150, max: 450, noNaN: true }),  // gapCenterY
      fc.integer({ min: 400, max: 700 }),              // canvasHeight
      (gapCenterY, canvasHeight) => {
        const pipe = { x: 100, gapCenterY, width: 52, scored: false };

        const [, , , topH]    = CollisionDetector.getTopHitbox(pipe);
        const [, botY, , botH] = CollisionDetector.getBottomHitbox(pipe, canvasHeight);

        const expectedTopH  = gapCenterY - CONFIG.GAP_SIZE * 0.5;
        const expectedBotY  = gapCenterY + CONFIG.GAP_SIZE * 0.5;
        const expectedBotH  = canvasHeight - expectedBotY;

        return (
          Math.abs(topH  - expectedTopH)  < 1e-6 &&
          Math.abs(botY  - expectedBotY)  < 1e-6 &&
          Math.abs(botH  - expectedBotH)  < 1e-6
        );
      }
    ), { numRuns: 100 });
  });

  // ---------------------------------------------------------------------------
  // Property 17: Ground collision triggers Game Over
  // Feature: flappy-kiro, Property 17: Ground collision triggers Game Over
  // Validates: Requirements 5.5, 5.6
  // ---------------------------------------------------------------------------

  // Feature: flappy-kiro, Property 17: Ground collision triggers Game Over
  test('check returns hit:true type:ground when cy+r >= canvasHeight', () => {
    fc.assert(fc.property(
      fc.integer({ min: 400, max: 700 }),              // canvasHeight
      fc.double({ min: 1, max: 20, noNaN: true }),     // r
      fc.double({ min: 0, max: 50, noNaN: true }),     // extra — how far below ground
      (canvasHeight, r, extra) => {
        // Place ghosty so cy + r >= canvasHeight
        const cy = canvasHeight - r + extra;
        const ghosty = makeGhosty(100, cy, r);
        const state  = makeState(ghosty, []);

        const result = CollisionDetector.check(state, canvasHeight);
        return result.hit === true && result.type === 'ground';
      }
    ), { numRuns: 100 });
  });

  test('check returns hit:false when ghosty is well above ground with no pipes', () => {
    fc.assert(fc.property(
      fc.integer({ min: 400, max: 700 }),              // canvasHeight
      fc.double({ min: 1, max: 12, noNaN: true }),     // r
      (canvasHeight, r) => {
        // Place ghosty safely in the middle
        const cy = canvasHeight * 0.5;
        const ghosty = makeGhosty(100, cy, r);
        const state  = makeState(ghosty, []);

        const result = CollisionDetector.check(state, canvasHeight);
        return result.hit === false && result.type === null;
      }
    ), { numRuns: 100 });
  });

  // ---------------------------------------------------------------------------
  // Property 18: Invincibility suppresses collisions
  // Feature: flappy-kiro, Property 18: Invincibility window suppresses repeated collisions
  // Validates: Requirements 5.9, 5.10, 5.11
  // ---------------------------------------------------------------------------

  // Feature: flappy-kiro, Property 18: Invincibility window suppresses repeated collisions
  test('check returns hit:false when state.invincible=true regardless of position', () => {
    fc.assert(fc.property(
      fc.integer({ min: 400, max: 700 }),              // canvasHeight
      fc.double({ min: 1, max: 20, noNaN: true }),     // r
      fc.double({ min: 0, max: 50, noNaN: true }),     // extra below ground
      (canvasHeight, r, extra) => {
        // Position ghosty on the ground (would normally trigger collision)
        const cy = canvasHeight - r + extra;
        const ghosty = makeGhosty(100, cy, r);
        const state  = makeState(ghosty, [], true /* invincible */);

        const result = CollisionDetector.check(state, canvasHeight);
        return result.hit === false;
      }
    ), { numRuns: 100 });
  });

  test('invincibility suppresses pipe collision too', () => {
    fc.assert(fc.property(
      fc.double({ min: 1, max: 12, noNaN: true }),     // r
      (r) => {
        const canvasHeight = 640;
        // Place ghosty inside a pipe hitbox
        const pipe = { x: 80, gapCenterY: 300, width: 52, scored: false };
        // cy inside top pipe (y=0 to gapCenterY - GAP_SIZE/2 = 230)
        const cy = 100;
        const ghosty = makeGhosty(pipe.x + 10, cy, r);
        const state  = makeState(ghosty, [pipe], true /* invincible */);

        const result = CollisionDetector.check(state, canvasHeight);
        return result.hit === false;
      }
    ), { numRuns: 100 });
  });
});
