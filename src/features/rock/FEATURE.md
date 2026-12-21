# Rock

Read holds on a continuous granite face and leave chalk as you climb.

The foremost triangle is the hold. Broad planes of granite break into clusters of small, irregular shelves and scattered crystals, with occasional splits and a horizontal cam slot. The physical shelves sit on the same relief as the material. Picks, finger purchase, shoe friction and cam fitting use that mesh. The extra mineral grain, weathering and lichen are shading only. Dust follows the wind and chalk stays where a hand found purchase until restart.

## Files

- `src/features/rock/contact-light.ts`: Shade finger pads, shoes and body contact for one or two climbers.
- `src/features/rock/geology.ts`: Generate relief, build triangle queries and measure contact quality.
- `src/features/rock/index.ts`: Public entry points for other features and the pitch.
- `src/features/rock/shelves.ts`: Form small broken lips, plates and crystal clusters in the contact surface.
- `src/features/rock/stone.ts`: Shade the granite and update localized chalk and falling particles.
- `src/features/rock/tests/contact-light.test.ts`: Keep each climber’s contact shadows attached to the right hands and feet.
- `src/features/rock/tests/rock.test.ts`: Check grip quality, height and finite ray hits.
