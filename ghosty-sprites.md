# Ghosty Character Specifications

## Sprite Sheet

- Source file: `assets/ghosty.png`
- Sprite dimensions: 32x32 px per frame
- Layout: horizontal strip (frames left to right)

## Animation States

### Idle (frames 0–1)
- 2 frames, loop at 4 fps
- Gentle hover: sine wave offset ±6px applied in Renderer
- Frame 0: neutral ghost pose
- Frame 1: slight squish/float variant

### Flap (frames 2–3)
- 2 frames, play once on flap input then return to Idle
- Frame 2: upward wing raise
- Frame 3: peak flap position

### Death (frames 4–5)
- 2 frames, play once on collision then hold last frame
- Frame 4: startled expression
- Frame 5: eyes closed / knocked out

## Hitbox

- Shape: circle
- Radius: 12 px
- Center: sprite center (16, 16) relative to top-left corner
- Inset from sprite edge: 4 px (32/2 - 12 = 4)

## Rendering Notes

- Draw at `ghosty.x`, `ghosty.y` (top-left anchor)
- In Idle state, offset y by `ghosty.hoverOffset` before drawing
- If `ghosty.png` fails to load, fall back to a 32x32 white rectangle
- Scale: render at 1x (no scaling); canvas units = px

## Frame Indexing

| State  | Frames | Loop   | Trigger              |
|--------|--------|--------|----------------------|
| Idle   | 0–1    | Yes    | Default / on reset   |
| Flap   | 2–3    | No     | On flap input        |
| Death  | 4–5    | No     | On collision         |
