# Sound

Hear grips, scrapes, rope catches and the changing sounds of the valley.

Unlock Web Audio on the first gesture. Synthesize short material-specific transients and spaced calls using local buffers, place them relative to the camera, and suspend the context when paused. A static loaded hang must not repeatedly retrigger catches.

## Files

- `src/features/sound/foley.ts`: Create and position audio sources, mix, mute and suspend.
- `src/features/sound/index.ts`: Public entry points for other features and the pitch.
- `src/features/sound/tests/foley.test.ts`: Check levels, sample ranges and call spacing.
