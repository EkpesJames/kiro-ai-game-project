# Audio Assets Specifications

## Existing Assets

| File                    | Used for       |
|-------------------------|----------------|
| `assets/jump.wav`       | Flap sound     |
| `assets/game_over.wav`  | Collision sound |

The score sound is not yet in the assets folder and will need to be created or sourced.

---

## Sound Specifications

### Flap Sound
- File: `assets/jump.wav`
- Duration: ~0.1s
- Character: short whoosh — a quick upward air burst
- Frequency profile: mid-high sweep (800Hz → 1200Hz)
- Envelope: fast attack (0ms), fast decay (100ms), no sustain
- Playback: overlapping — each flap spawns an independent instance via `cloneNode(true)`
- Volume: 0.6 (relative)

### Score Sound
- File: `assets/score.wav` (to be created)
- Duration: ~0.2s
- Character: pleasant chime — a light, rewarding tone
- Frequency profile: single note or two-note ascending (e.g. C5 → E5)
- Envelope: fast attack (5ms), medium decay (200ms), no sustain
- Playback: single instance, no overlap needed
- Volume: 0.5 (relative)

### Collision Sound
- File: `assets/game_over.wav`
- Duration: ~0.3s
- Character: soft thud — a muffled impact, not harsh
- Frequency profile: low thump (80–200Hz) with short reverb tail
- Envelope: fast attack (0ms), slow decay (300ms)
- Playback: single instance, plays once on game over transition
- Volume: 0.7 (relative)

---

## Background Music (Optional)

- File: `assets/music.wav` or `assets/music.mp3` (to be created/sourced)
- Character: looping ambient retro chiptune, upbeat but not distracting
- Loop point: seamless (loop start = 0, loop end = file end)
- Playback: looped via `audio.loop = true`, paused/resumed with game state
- Volume: 0.3 (relative, lower than SFX)
- Toggle: player can mute/unmute via in-game control

---

## Implementation Notes

- All `audio.play()` calls wrapped in `.catch(() => {})` to handle autoplay policy silently
- Audio context unlocked on first user interaction (click / keydown / touchstart)
- Flap uses `audio.cloneNode(true).play()` for overlapping playback
- All other sounds use a single `HTMLAudioElement` instance, reset via `audio.currentTime = 0` before play
- If any file fails to load, the game continues silently — no errors thrown
