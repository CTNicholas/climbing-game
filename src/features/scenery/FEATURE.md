# Scenery

See the valley below and the effects of wind, sunlight and shadow on the pitch.

The height field, river, canopy and distant cliffs use packed local assets. A warm glancing sun lights small edges on the wall. Cooler sky fill, reflected light and changing cloud cover keep shadowed surfaces legible. The sun follows the climbing area. The contact pass samples the exact drawing buffer, including at fractional scales. Avoid rounding up a viewport: it can duplicate a depth column in the middle of the image.

## Files

- `src/features/scenery/index.ts`: Public entry points for other features and the pitch.
- `src/features/scenery/light.ts`: Set up the renderer, sun, shadow map, depth pass and exposure.
- `src/features/scenery/tests/light.test.ts`: Verify that the moving sun target keeps stationary rock on the shadow texel grid.
- `src/features/scenery/tests/valley.test.ts`: Validate the terrain and tree pack against the offline checker.
- `src/features/scenery/valley.ts`: Load and draw cliffs, trees, river and distant ground.
