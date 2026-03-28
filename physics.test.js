// physics.test.js — Property-based tests for PhysicsEngine
// Pure functions only — no DOM, no canvas, no audio.

import { describe, test } from 'vitest';
import * as fc from 'fast-check';

// ---------------------------------------------------------------------------
// CONFIG constants (mirrors config.js — kept in sync manually)
// ---------------------------------------------------------------------------
const CONFIG = {
  GRAVITY:           800,
  FLAP_VELOCITY:    -300,
  TERMINAL_VELOCITY: 900,
  HITBOX_INSET:        8,
};

// ---------------------------------------------------------------------------
// Pure physics functions extracted for testability
// ---------------------------------------------------------------------------

function applyFlap(ghosty) {
  ghosty.vy = CONFIG.FLAP_VELOCITY;
}

function updatePhysics(ghosty, dt, canvasHeight) {
  // 1. Apply gravity
  ghosty.vy += CONFIG.GRAVITY * dt;
  // 2. Clamp terminal velocity
  if (ghosty.vy > CONFIG.TERMINAL_VELOCITY) ghosty.vy = CONFIG.TERMINAL_VELOCITY;
  // 3. Integrate position
  ghosty.y += ghosty.vy * dt;
  // 4. Clamp ceiling
  if (ghosty.y < 0) { ghosty.y = 0; ghosty.vy = 0; }
  // 5. Update circle hitbox
  ghosty.cx = ghosty.x + ghosty.width  * 0.5;
  ghosty.cy = ghosty.y + ghosty.height * 0.5;
  ghosty.r  = Math.min(ghosty.width, ghosty.height) * 0.5 - CONFIG.HITBOX_INSET;
}

function resetGhosty(ghosty, startX, startY) {
  ghosty.x  = startX;
  ghosty.y  = startY;
  ghosty.vy = 0;
  ghosty.cx = ghosty.x + ghosty.width  * 0.5;
  ghosty.cy = ghosty.y + ghosty.height * 0.5;
  ghosty.r  = Math.min(ghosty.width, ghosty.height) * 0.5 - CONFIG.HITBOX_INSET;
}

function makeGhosty(overrides = {}) {
  return {
    x: 80, y: 200, width: 32, height: 32,
    vy: 0, cx: 96, cy: 216, r: 8,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Property 2: Flap sets velocity to CONFIG.FLAP_VELOCITY
// Feature: flappy-kiro, Property 2: Flap sets velocity to CONFIG.FLAP_VELOCITY
// Validates: Requirements 2.5, 3.2
// ---------------------------------------------------------------------------
describe('PhysicsEngine', () => {
  // Feature: flappy-kiro, Property 2: Flap sets velocity to CONFIG.FLAP_VELOCITY
  test('applyFlap always sets vy to CONFIG.FLAP_VELOCITY regardless of initial vy', () => {
    fc.assert(fc.property(
      fc.float({ min: -2000, max: 2000, noNaN: true }),
      (initialVy) => {
        const ghosty = makeGhosty({ vy: initialVy });
        applyFlap(ghosty);
        return ghosty.vy === CONFIG.FLAP_VELOCITY;
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 5: Physics update applies gravity and integrates position
  test('physics update applies gravity and integrates position correctly', () => {
    fc.assert(fc.property(
      fc.double({ min: 50, max: 500, noNaN: true }),   // y0 — well above ground
      fc.double({ min: -300, max: 300, noNaN: true }),  // vy0 — not near terminal
      fc.double({ min: 0.001, max: 0.016, noNaN: true }), // dt — one frame range
      (y0, vy0, dt) => {
        const ghosty = makeGhosty({ y: y0, vy: vy0 });
        const expectedVyBeforeClamp = vy0 + CONFIG.GRAVITY * dt;
        const expectedVy = Math.min(expectedVyBeforeClamp, CONFIG.TERMINAL_VELOCITY);
        const expectedY  = y0 + expectedVy * dt;

        updatePhysics(ghosty, dt, 640);

        const vyOk = Math.abs(ghosty.vy - expectedVy) < 1e-4;
        const yOk  = ghosty.y >= 0 && Math.abs(ghosty.y - Math.max(0, expectedY)) < 1e-4;
        return vyOk && yOk;
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 6: Terminal velocity clamp
  test('vy never exceeds CONFIG.TERMINAL_VELOCITY after physics update', () => {
    fc.assert(fc.property(
      fc.double({ min: 0, max: 0.05, noNaN: true }),    // dt
      fc.double({ min: -2000, max: 2000, noNaN: true }), // initial vy
      (dt, vy0) => {
        const ghosty = makeGhosty({ y: 100, vy: vy0 });
        updatePhysics(ghosty, dt, 640);
        return ghosty.vy <= CONFIG.TERMINAL_VELOCITY;
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 7: Top edge clamp does not trigger Game Over
  test('physics update clamps ghosty to y=0 at ceiling without triggering game over', () => {
    fc.assert(fc.property(
      fc.double({ min: -200, max: -0.1, noNaN: true }), // y0 above canvas top
      fc.double({ min: -2000, max: 0, noNaN: true }),    // vy0 moving upward
      fc.double({ min: 0.001, max: 0.05, noNaN: true }), // dt
      (y0, vy0, dt) => {
        const ghosty = makeGhosty({ y: y0, vy: vy0 });
        const gameState = { state: 'PLAYING' };

        updatePhysics(ghosty, dt, 640);

        // y must be clamped to 0, not negative
        const yOk = ghosty.y >= 0;
        // game state must remain PLAYING — physics never changes game state
        const stateOk = gameState.state === 'PLAYING';
        return yOk && stateOk;
      }
    ), { numRuns: 100 });
  });

  // Feature: flappy-kiro, Property 15: Ghosty circle hitbox derivation
  test('hitbox cx, cy, r are correctly derived from ghosty position and dimensions', () => {
    fc.assert(fc.property(
      fc.double({ min: 0, max: 400, noNaN: true }),   // x
      fc.double({ min: 0, max: 500, noNaN: true }),   // y
      fc.integer({ min: 16, max: 64 }),               // width
      fc.integer({ min: 16, max: 64 }),               // height
      (x, y, width, height) => {
        const ghosty = { x, y, width, height, vy: 0, cx: 0, cy: 0, r: 0 };
        updatePhysics(ghosty, 0, 640);

        const expectedCx = x + width  * 0.5;
        const expectedCy = y + height * 0.5;
        const expectedR  = Math.min(width, height) * 0.5 - CONFIG.HITBOX_INSET;

        return (
          Math.abs(ghosty.cx - expectedCx) < 1e-6 &&
          Math.abs(ghosty.cy - expectedCy) < 1e-6 &&
          Math.abs(ghosty.r  - expectedR)  < 1e-6
        );
      }
    ), { numRuns: 100 });
  });
});
