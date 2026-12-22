# Scenery

See the valley below and change the time of day, sunlight and shadows on the pitch.

Start at 19:00 with low, warm sunlight grazing the wall from the left. The local clock holds its setting through restarts and free flight. Morning light comes from the right, midday light from above and night removes the direct sun. The sky, cliff lighting, shadow direction, reflected light, haze and valley share one sun path. Cloud cover and wind follow the climb, independently of the time slider.

The height field, river, canopy and distant cliffs use packed local assets. Omit small distant crowns, draw the rest from far to near and move their texture in the wind. Soft edges and fixed geometry avoid blinking as neighbouring branches overlap. Distant scenery softens when the wall is in focus. Before an involuntary fall the periphery briefly cools and darkens without moving the camera.

The shadow map follows the climbing area in whole texels. The contact pass samples the exact drawing buffer, including at fractional scales. Avoid rounding up a viewport: it can duplicate a depth column in the middle of the image. High-density buffers use a contrast-aware edge filter in the existing final pass instead of multisampling the whole scene.

Prepare the climber’s shaders with the scene’s lighting and render target during loading. Resolve their uniforms then too: compiling alone leaves a synchronous driver query for the first time a hidden hand appears.

## Files

- `src/features/scenery/index.ts`: Public entry points for other features and the pitch.
- `src/features/scenery/light.ts`: Prepare scene shaders and control lighting, shadows, exposure, depth-aware focus and the peripheral warning.
- `src/features/scenery/sun.ts`: Convert local minutes to sun direction, daylight, warmth and valley colours.
- `src/features/scenery/tests/light.test.ts`: Check shelf shadow lengths through the sun cycle and steady shadows as the climber moves.
- `src/features/scenery/tests/valley.test.ts`: Validate the terrain and tree pack against the offline checker.
- `src/features/scenery/valley.ts`: Load and draw cliffs, trees, river and distant ground.
