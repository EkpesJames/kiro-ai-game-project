# UI Mockups: Flappy Kiro

Canvas dimensions: 480x640px (portrait) or 640x480px (landscape).
All coordinates are relative to canvas top-left (0,0).
Score bar height: 40px, anchored to canvas bottom.

---

## Screen 1: Main Menu (Idle State)

```
┌─────────────────────────────────────────┐
│                                         │
│                                         │
│           ·  ·  ·  clouds  ·  ·        │
│                                         │
│                                         │
│              ┌──────────┐               │
│              │  FLAPPY  │               │
│              │   KIRO   │               │
│              └──────────┘               │
│                                         │
│                  👻                     │  ← Ghosty hovering (sine wave)
│                                         │
│         Press SPACE or Tap to Start     │  ← blinking prompt
│                                         │
│              High Score: 0              │  ← loaded from localStorage
│                                         │
│                                         │
├─────────────────────────────────────────┤
│           Score: 0  |  High: 0          │  ← score bar (40px)
└─────────────────────────────────────────┘
```

### Layout Details
- Title "FLAPPY KIRO": centered horizontally, y=160px, retro/pixel font, size 32px
- Ghosty sprite: centered horizontally, y=280px, animated with ±6px hover
- Start prompt: centered, y=360px, size 16px, blinks at 1Hz
- High score: centered, y=400px, size 14px, color #555
- Score bar: full width, y=canvas.height-40, background #2a2a3a, text centered, white, size 16px

---

## Screen 2: In-Game HUD (Playing State)

```
┌─────────────────────────────────────────┐
│  ║         ║      ║         ║           │  ← pipes (top)
│  ║         ║      ║         ║           │
│  ║         ║      ║         ║           │
│             ·  ·  clouds  ·             │
│  ║                ║         ║           │
│         👻  ✦✦✦                        │  ← Ghosty + particle trail
│  ║         ║      ║         ║           │
│  ║         ║      ║         ║           │
│  ║         ║      ║         ║           │
│                                         │
│                      +1                 │  ← floating score popup (fades)
├─────────────────────────────────────────┤
│           Score: 3  |  High: 7          │  ← score bar
└─────────────────────────────────────────┘
```

### Layout Details
- No overlay text during active play — canvas is clear for gameplay
- Score bar: always visible at bottom, updates in real time
- "+1" popup: appears near score bar (x=canvas.width-60, y=canvas.height-60), floats upward 20px over 600ms, fades alpha 1→0
- Particle trail: 3–5 small circles (r=2–4px) emitted from Ghosty center each tick, fade over 300ms
- Pipes: full canvas height, 52px wide, green (#3a8a3a), with darker cap rectangle on open end

---

## Screen 3: Paused Overlay (Paused State)

```
┌─────────────────────────────────────────┐
│  ║         ║      ║         ║           │
│  ║         ║      ║         ║           │
│                                         │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │
│  ░                                   ░  │
│  ░              PAUSED               ░  │  ← semi-transparent overlay
│  ░                                   ░  │
│  ░       Press P or ESC to resume    ░  │
│  ░                                   ░  │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │
│                                         │
│  ║         ║      ║         ║           │
│  ║         ║      ║         ║           │
├─────────────────────────────────────────┤
│           Score: 3  |  High: 7          │
└─────────────────────────────────────────┘
```

### Layout Details
- Game scene frozen behind overlay (pipes, Ghosty, clouds remain visible)
- Overlay box: centered, ~280x120px, background rgba(0,0,0,0.55), rounded corners (8px)
- "PAUSED": centered in box, size 28px, white, retro font
- Resume prompt: centered below title, size 14px, color #ccc

---

## Screen 4: Game Over Screen (Game Over State)

```
┌─────────────────────────────────────────┐
│  ║         ║      ║         ║           │
│  ║         ║      ║         ║           │
│                                         │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │
│  ░                                   ░  │
│  ░            GAME OVER              ░  │
│  ░                                   ░  │
│  ░           Your Score: 3           ░  │
│  ░           High Score: 7           ░  │
│  ░                                   ░  │
│  ░    Press SPACE or Tap to Restart  ░  │  ← blinking
│  ░                                   ░  │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │
│                                         │
├─────────────────────────────────────────┤
│           Score: 3  |  High: 7          │
└─────────────────────────────────────────┘
```

### Layout Details
- Game scene frozen behind overlay (same as Paused)
- Overlay box: centered, ~280x180px, background rgba(0,0,0,0.65)
- "GAME OVER": centered, size 28px, color #ff6b6b (red-ish), retro font
- "Your Score": size 18px, white
- "High Score": size 16px, color #ffd700 (gold) if new high score, else #ccc
- New high score badge: if score == highScore, show "NEW BEST!" in gold above score line
- Restart prompt: size 14px, #ccc, blinks at 1Hz

---

## Typography

| Usage            | Font                        | Size  | Color   |
|------------------|-----------------------------|-------|---------|
| Title            | "Press Start 2P" / monospace | 32px  | white   |
| Overlay heading  | "Press Start 2P" / monospace | 28px  | varies  |
| Score bar        | "Press Start 2P" / monospace | 16px  | white   |
| Body / prompts   | "Press Start 2P" / monospace | 14px  | #ccc    |
| +1 popup         | "Press Start 2P" / monospace | 14px  | #ffd700 |

Load "Press Start 2P" from Google Fonts or fall back to `monospace`.

---

## Color Palette

| Element          | Color        |
|------------------|--------------|
| Background       | #87ceeb (sky blue) |
| Pipes            | #3a8a3a (green) |
| Pipe cap         | #2d6e2d (dark green) |
| Score bar bg     | #2a2a3a |
| Overlay bg       | rgba(0,0,0,0.6) |
| Text (primary)   | #ffffff |
| Text (secondary) | #cccccc |
| High score gold  | #ffd700 |
| Game over red    | #ff6b6b |
