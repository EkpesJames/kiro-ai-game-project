# Requirements Document

## Introduction

Flappy Kiro is a browser-based retro endless scroller game inspired by Flappy Bird. The player guides a ghost character (Ghosty) through an infinite series of pipe obstacles by tapping or clicking to make the ghost flap upward against gravity. The game features a hand-drawn/sketchy retro aesthetic with a light blue background, green pipes, floating clouds, and a score bar. All assets (sprite and audio) are pre-existing. No backend is required — the game runs entirely in HTML, CSS, and JavaScript.

## Glossary

- **Game**: The Flappy Kiro browser application as a whole.
- **Ghosty**: The ghost sprite character controlled by the player, rendered using `assets/ghosty.png`.
- **Pipe**: A vertical obstacle pair (one from the top, one from the bottom) with a gap the player must fly through.
- **Gap**: The vertical opening between the top and bottom pipe through which Ghosty must pass.
- **Gravity**: The constant downward acceleration applied to Ghosty during gameplay, defined as a tunable constant `GRAVITY`.
- **Flap**: The upward velocity impulse applied to Ghosty when the player inputs a jump action, defined as a tunable constant `FLAP_VELOCITY`.
- **Terminal Velocity**: The maximum downward speed Ghosty can reach, defined as a tunable constant `TERMINAL_VELOCITY`, beyond which Gravity no longer accelerates Ghosty further.
- **Delta Time**: The elapsed time in seconds between consecutive Game Loop ticks, used to scale Physics Engine updates for frame-rate-independent movement.
- **Score**: The count of Pipe pairs successfully passed by Ghosty in the current session.
- **High Score**: The highest Score achieved across all sessions, persisted in browser local storage.
- **Game Loop**: The continuous update-and-render cycle that drives gameplay.
- **Idle State**: The state before the first input where Ghosty hovers and the game has not started.
- **Playing State**: The active gameplay state where Ghosty moves and Pipes scroll.
- **Game Over State**: The state entered when Ghosty collides with a Pipe or the ground.
- **Canvas**: The HTML5 `<canvas>` element on which all game visuals are rendered.
- **Renderer**: The component responsible for drawing all visual elements to the Canvas.
- **Physics Engine**: The component responsible for applying Gravity and Flap impulses to Ghosty.
- **Collision Detector**: The component responsible for detecting contact between Ghosty and Pipes or the ground.
- **Score Tracker**: The component responsible for incrementing and displaying the Score and High Score.
- **Audio Player**: The component responsible for playing sound effects from the `assets/` directory.
- **Input Handler**: The component responsible for capturing keyboard, mouse, and touch input.
- **PIPE_SPACING**: A tunable constant defining the horizontal distance in pixels between the spawn points of consecutive Pipe pairs.
- **GAP_SIZE**: A tunable constant defining the fixed vertical height in pixels of the Gap between the top and bottom pipes of a Pipe pair.
- **PIPE_SPEED**: A tunable constant defining the initial leftward scroll speed of Pipes in pixels per second.
- **SPEED_INCREMENT**: A tunable constant defining the amount by which Pipe scroll speed increases each time the score milestone is reached.
- **MAX_PIPE_SPEED**: A tunable constant defining the upper bound on Pipe scroll speed, beyond which progressive speed increases no longer apply.
- **Hitbox**: The rectangular region used for collision detection purposes, which may differ from the visible sprite or obstacle bounds.
- **Ghosty Hitbox**: An inset rectangle smaller than Ghosty's sprite bounds, used as Ghosty's collision region to make collision detection feel fair to the player.
- **Pipe Hitbox**: A rectangle matching the visible area of an individual pipe segment (top or bottom), used as that pipe's collision region.
- **Invincibility Duration**: A brief window of time after a collision is detected during which further collisions are ignored, allowing the collision response animation to play out before the Game Over State is entered.
- **INVINCIBILITY_DURATION**: A tunable constant defining the length of the Invincibility Duration in milliseconds.
- **Paused State**: The state entered from the Playing State when the player presses Escape or P; all Game Loop updates are frozen and a "Paused" overlay is displayed until the player resumes.
- **Particle System**: The component responsible for emitting, updating, and rendering short-lived particle effects attached to Ghosty's position during the Playing State.
- **Screen Shake**: A brief camera-offset effect applied to the Canvas when a collision is detected, causing the viewport to oscillate for a short duration before settling.

---

## Requirements

### Requirement 1: Game Initialization

**User Story:** As a player, I want the game to load instantly in my browser, so that I can start playing without any setup.

#### Acceptance Criteria

1. THE Game SHALL run entirely in a web browser using only HTML, CSS, and JavaScript with no server-side dependencies.
2. THE Game SHALL load and display the Canvas within 3 seconds on a standard broadband connection.
3. WHEN the Game loads, THE Renderer SHALL display Ghosty in the Idle State at the center-left of the Canvas.
4. WHEN the Game loads, THE Renderer SHALL display a "Press Space or Tap to Start" prompt on the Canvas.
5. WHEN the Game loads, THE Renderer SHALL display the current High Score retrieved from `localStorage` on the main menu screen so that the player can see their best score before starting.
6. THE Game SHALL use `assets/ghosty.png` as the Ghosty sprite.
7. THE Game SHALL use `assets/jump.wav` as the Flap sound effect.
8. THE Game SHALL use `assets/game_over.wav` as the Game Over sound effect.

---

### Requirement 2: Player Input

**User Story:** As a player, I want to control Ghosty by pressing a key or tapping the screen, so that I can play on both desktop and mobile devices.

#### Acceptance Criteria

1. WHEN the player presses the Space key, THE Input Handler SHALL trigger a Flap action.
2. WHEN the player clicks the Canvas, THE Input Handler SHALL trigger a Flap action.
3. WHEN the player taps the Canvas on a touch device, THE Input Handler SHALL trigger a Flap action.
4. WHEN a Flap action is triggered during the Idle State, THE Game SHALL transition to the Playing State.
5. WHEN a Flap action is triggered during the Playing State, THE Physics Engine SHALL apply an upward velocity impulse to Ghosty.
6. WHEN a Flap action is triggered during the Game Over State, THE Game SHALL reset and transition to the Idle State.
7. WHEN the player presses the Escape key or the P key during the Playing State, THE Input Handler SHALL toggle the Paused State.
8. WHEN the player presses the Escape key or the P key during the Paused State, THE Input Handler SHALL resume the Playing State.
9. WHEN the player presses the Space key or taps the Canvas during the Game Over State, THE Game SHALL reset the Score to 0, clear all active Pipes, and transition to the Idle State.

---

### Requirement 3: Physics and Movement

**User Story:** As a player, I want Ghosty to respond to gravity and my flap inputs realistically, so that the game feels satisfying to control.

#### Acceptance Criteria

1. WHILE in the Playing State, THE Physics Engine SHALL apply a constant downward acceleration defined by the tunable constant `GRAVITY` to Ghosty's vertical velocity on every Game Loop tick.
2. WHEN a Flap action is triggered, THE Physics Engine SHALL set Ghosty's vertical velocity to the upward value defined by the tunable constant `FLAP_VELOCITY`, overriding any current vertical velocity.
3. WHILE in the Playing State, THE Physics Engine SHALL update Ghosty's vertical position by adding the product of the current vertical velocity and Delta Time on every Game Loop tick, preserving velocity between frames rather than resetting it.
4. THE Physics Engine SHALL clamp Ghosty's downward vertical velocity to a maximum defined by the tunable constant `TERMINAL_VELOCITY` so that Ghosty cannot accelerate beyond that speed regardless of time in freefall.
5. THE Physics Engine SHALL clamp Ghosty's vertical position so that Ghosty cannot move above the top edge of the Canvas.
6. THE Physics Engine SHALL scale all velocity and position updates by Delta Time to produce smooth, frame-rate-independent movement independent of the actual frame rate.
7. WHILE in the Idle State, THE Renderer SHALL animate Ghosty with a gentle vertical hover effect.

---

### Requirement 4: Pipe Obstacles

**User Story:** As a player, I want an endless stream of pipe obstacles to navigate, so that the game provides a continuous challenge.

#### Acceptance Criteria

1. WHILE in the Playing State, THE Game SHALL continuously generate Pipe pairs such that the horizontal distance between consecutive Pipe pair spawn points equals the tunable constant `PIPE_SPACING`.
2. WHILE in the Playing State, THE Game SHALL scroll all Pipes leftward at the current Pipe scroll speed, scaled by Delta Time, on every Game Loop tick.
3. THE Game SHALL set the initial Pipe scroll speed to the tunable constant `PIPE_SPEED` at the start of each session.
4. THE Game SHALL maintain a fixed Gap height for all Pipe pairs equal to the tunable constant `GAP_SIZE`.
5. WHEN a Pipe pair is generated, THE Game SHALL randomize the vertical center of the Gap using a uniform distribution within safe bounds such that the entire Gap remains fully visible within the Canvas height, with a minimum margin from the top and bottom edges.
6. WHEN the Score increases and the number of Pipe pairs passed is a multiple of a tunable milestone constant, THE Game SHALL increase the current Pipe scroll speed by `SPEED_INCREMENT`, up to a maximum of `MAX_PIPE_SPEED`.
7. WHILE the current Pipe scroll speed equals `MAX_PIPE_SPEED`, THE Game SHALL not increase the Pipe scroll speed further regardless of Score.
8. WHEN a Pipe pair scrolls fully off the left edge of the Canvas, THE Game SHALL remove it from the active Pipe list.
9. THE Renderer SHALL draw Pipes with a green, sketchy/retro visual style consistent with the overall aesthetic.

---

### Requirement 5: Collision Detection

**User Story:** As a player, I want the game to accurately detect when Ghosty hits a pipe or the ground, so that the game ends fairly.

#### Acceptance Criteria

1. WHILE in the Playing State, THE Collision Detector SHALL check for overlap between Ghosty's Hitbox and each Pipe Hitbox on every Game Loop tick.
2. THE Collision Detector SHALL define Ghosty's Hitbox as an inset rectangle smaller than the Ghosty sprite bounds, with the inset amount defined as a tunable constant, so that collisions feel fair to the player.
3. THE Collision Detector SHALL define each Pipe Hitbox as a rectangle matching the visible area of that pipe segment.
4. THE Collision Detector SHALL evaluate the top pipe and bottom pipe of each Pipe pair as two separate Pipe Hitboxes.
5. WHILE in the Playing State, THE Collision Detector SHALL check whether Ghosty's Hitbox has reached the bottom edge of the Canvas on every Game Loop tick.
6. WHEN Ghosty's Hitbox reaches the bottom edge of the Canvas, THE Game SHALL transition to the Game Over State.
7. WHEN Ghosty's position would exceed the top edge of the Canvas, THE Physics Engine SHALL clamp Ghosty's position to the top edge without transitioning to the Game Over State.
8. WHEN the Collision Detector detects a collision with a Pipe Hitbox or the bottom edge of the Canvas, THE Renderer SHALL play a brief visual response animation on Ghosty (such as a flash or shake effect) before the Game Over screen is displayed.
9. WHEN the Collision Detector detects a collision, THE Game SHALL enter an Invincibility Duration defined by the tunable constant `INVINCIBILITY_DURATION` during which further collisions are ignored.
10. WHILE the Invincibility Duration is active, THE Collision Detector SHALL not trigger additional collision responses or Game Over State transitions.
11. WHEN the Invincibility Duration expires, THE Game SHALL transition to the Game Over State.

---

### Requirement 6: Scoring

**User Story:** As a player, I want to see my current score and all-time high score, so that I have a goal to beat.

#### Acceptance Criteria

1. WHEN Ghosty's horizontal position passes the center of a Pipe pair, THE Score Tracker SHALL increment the Score by 1.
2. THE Renderer SHALL display the current Score and High Score in a score bar at the bottom of the Canvas in the format "Score: X | High: X".
3. WHEN the Score is incremented, THE Renderer SHALL display a floating "+1" text animation near the score bar that fades out over a duration of 600 milliseconds.
4. WHEN the Game Over State is entered and the current Score exceeds the stored High Score, THE Score Tracker SHALL update the High Score.
5. THE Score Tracker SHALL persist the High Score using browser `localStorage` under a fixed key so that it survives page reloads and browser restarts.
6. WHEN the Game is reset, THE Score Tracker SHALL reset the current Score to 0 while preserving the High Score in `localStorage`.

---

### Requirement 7: Game Over

**User Story:** As a player, I want clear feedback when I lose, so that I know the game has ended and can try again.

#### Acceptance Criteria

1. WHEN the Game transitions to the Game Over State, THE Audio Player SHALL play `assets/game_over.wav`.
2. WHEN the Game transitions to the Game Over State, THE Renderer SHALL display a "Game Over" message and a "Press Space or Tap to Restart" prompt on the Canvas.
3. WHEN the Game transitions to the Game Over State, THE Game SHALL stop all Pipe scrolling and Physics Engine updates.
4. WHEN the player presses the Space key or taps the Canvas during the Game Over State, THE Game SHALL reset the Score to 0, clear all active Pipes, and transition to the Idle State.

---

### Requirement 11: Pause Functionality

**User Story:** As a player, I want to pause the game at any time, so that I can take a break without losing my current run.

#### Acceptance Criteria

1. WHEN the player presses the Escape key or the P key during the Playing State, THE Game SHALL transition to the Paused State.
2. WHILE in the Paused State, THE Game SHALL freeze all Physics Engine updates, Pipe scrolling, Particle System updates, and Score Tracker updates.
3. WHILE in the Paused State, THE Renderer SHALL display a semi-transparent "Paused" overlay centered on the Canvas.
4. WHEN the player presses the Escape key or the P key during the Paused State, THE Game SHALL resume the Playing State and restore all updates from the point of pause.
5. WHEN the Game resumes from the Paused State, THE Game Loop SHALL reset the Delta Time reference to the current timestamp so that the elapsed pause duration does not cause a large physics step.

---

### Requirement 8: Audio Feedback

**User Story:** As a player, I want sound effects and optional background music, so that the game feels responsive and immersive.

#### Acceptance Criteria

1. WHEN a Flap action is triggered during the Playing State, THE Audio Player SHALL play `assets/jump.wav`.
2. THE Audio Player SHALL support overlapping playback so that rapid Flap inputs do not suppress the jump sound.
3. WHEN the Score is incremented, THE Audio Player SHALL play a distinct scoring milestone sound effect.
4. WHEN the Game transitions to the Game Over State, THE Audio Player SHALL play `assets/game_over.wav`.
5. IF the browser blocks autoplay audio, THEN THE Audio Player SHALL defer all sound playback until the first user interaction has occurred.
6. WHERE background music is enabled, THE Audio Player SHALL loop an ambient background music track continuously during the Playing State.
7. WHEN the player toggles the music setting, THE Audio Player SHALL start or stop the background music track without affecting sound effect playback.
8. WHILE in the Paused State, THE Audio Player SHALL pause the background music track if it is currently playing.
9. WHEN the Game resumes from the Paused State, THE Audio Player SHALL resume the background music track from the position at which it was paused.

---

### Requirement 9: Visual Aesthetic

**User Story:** As a player, I want the game to have a retro hand-drawn look with satisfying visual feedback, so that it feels charming and responsive.

#### Acceptance Criteria

1. THE Renderer SHALL draw the Canvas background as a light blue color.
2. THE Renderer SHALL render floating cloud shapes in the background to add depth.
3. THE Renderer SHALL draw all game elements (Pipes, background, UI text) using a sketchy/retro style consistent with the example UI screenshot.
4. THE Renderer SHALL display the score bar at the bottom of the Canvas with a contrasting background strip.
5. THE Game SHALL use a pixel-art or retro-style font for all on-screen text.
6. WHEN the Collision Detector detects a collision, THE Renderer SHALL apply a Screen Shake effect to the Canvas for a duration of 400 milliseconds before the Game Over screen is displayed.
7. WHILE in the Playing State, THE Particle System SHALL emit small particle effects from Ghosty's position on every Game Loop tick, with each particle fading out over a duration of 300 milliseconds.

---

### Requirement 10: Performance

**User Story:** As a player, I want the game to run smoothly, so that the experience is not interrupted by lag or stuttering.

#### Acceptance Criteria

1. THE Game Loop SHALL target 60 frames per second using `requestAnimationFrame`.
2. WHILE in the Playing State, THE Game SHALL maintain a stable frame rate without memory leaks caused by accumulating unused Pipe objects.
