# Sound

Hear grips, scrapes, rope catches and the changing sounds of the valley.

Prepare a suspended Web Audio context and procedural buffers during loading, then only connect loop layers and resume on the first gesture. Synthesize short material-specific transients and spaced calls using local buffers, place them relative to the camera, and suspend the context when paused. A static loaded hang must not repeatedly retrigger catches.

Breath follows the climber's airflow, with different sounds for inhaling and exhaling. Near a forced slip the wind and valley recede, breathing becomes more prominent and one double heartbeat sounds. The mix returns on recovery or after the fall. Choosing to let go does not trigger the heartbeat.

## Files

- `src/features/sound/foley.ts`: Create and position audio sources, mix, mute and suspend.
- `src/features/sound/index.ts`: Public entry points for other features and the pitch.
- `src/features/sound/tests/foley.test.ts`: Check first input, levels, breath, heartbeats, sample ranges and call spacing.
