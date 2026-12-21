# Scenery

See the valley below and the effects of wind, sunlight and shadow on the pitch.

The height field, river, canopy and distant cliffs use packed local assets. Sunlight grazes the wall from the upper left so that even a small lip casts a visible shadow across the slab. Cooler sky fill, reflected light and changing cloud cover keep shadowed surfaces legible. The shadow map follows the climbing area. The contact pass samples the exact drawing buffer, including at fractional scales. Avoid rounding up a viewport: it can duplicate a depth column in the middle of the image.

## Files

- `src/features/scenery/index.ts`: Public entry points for other features and the pitch.
- `src/features/scenery/light.ts`: Set up the renderer, sun, shadow map, depth pass and exposure.
- `src/features/scenery/tests/light.test.ts`: Check shelf shadow lengths through the sun cycle and steady shadows as the climber moves.
- `src/features/scenery/tests/valley.test.ts`: Validate the terrain and tree pack against the offline checker.
- `src/features/scenery/valley.ts`: Load and draw cliffs, trees, river and distant ground.
