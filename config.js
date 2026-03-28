// config.js — all tunable constants for Flappy Kiro
// Edit values here to adjust game feel. No logic lives in this file.

export const CONFIG = {
  // Physics
  GRAVITY:               800,   // px/s²
  FLAP_VELOCITY:        -300,   // px/s (negative = upward)
  TERMINAL_VELOCITY:     900,   // px/s (max downward speed)

  // Ghosty sprite
  GHOSTY_WIDTH:           32,   // px
  GHOSTY_HEIGHT:          32,   // px
  GHOSTY_START_X:         80,   // px from left edge
  GHOSTY_START_Y:        200,   // px from top edge
  HITBOX_INSET:            8,   // px inset from sprite edge to circle hitbox

  // Pipes
  PIPE_WIDTH:             52,   // px
  PIPE_SPEED:            120,   // px/s initial scroll speed
  PIPE_SPACING:          350,   // px between consecutive pipe spawn points
  GAP_SIZE:              140,   // px vertical gap between top and bottom pipe
  PIPE_MARGIN:            80,   // px min distance from top/bottom canvas edge
  SCORE_BAR_HEIGHT:       40,   // px height of score bar at bottom
  PIPE_POOL_SIZE:         10,   // pre-allocated pipe objects

  // Difficulty
  SPEED_INCREMENT:        15,   // px/s added per milestone
  MAX_PIPE_SPEED:        400,   // px/s speed cap
  SPEED_MILESTONE:         5,   // pipes passed per speed increase

  // Effects
  INVINCIBILITY_DURATION: 600,  // ms after collision before GAME_OVER
  SCREEN_SHAKE_DURATION:  400,  // ms of screen shake
  PARTICLE_LIFETIME:      300,  // ms per particle
  PARTICLE_POOL_SIZE:      50,  // pre-allocated particle objects
  SCORE_POPUP_DURATION:   600,  // ms for +1 float animation

  // Impossible mode (gravity gate)
  GRAVITY_GATE_CHANCE:    0.35, // probability a gate spawns with each pipe pair
  GRAVITY_GATE_WIDTH:     52,   // px — matches pipe width
  GRAVITY_GATE_HEIGHT:    18,   // px — height of the gate bar
  IMPOSSIBLE_DURATION: 10000,   // ms gravity is reversed

  // Laser
  LASER_COOLDOWN:      20000,   // ms recharge time
  LASER_HOLE_RADIUS:      28,   // px radius of hole blasted in pipe
  LASER_BEAM_DURATION:   300,   // ms the beam flash is visible

  // Canvas
  CANVAS_WIDTH:          480,   // px
  CANVAS_HEIGHT:         640,   // px
};
