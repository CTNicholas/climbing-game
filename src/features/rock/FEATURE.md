# Rock

Read holds on a continuous granite face and leave chalk as you climb.

Broad grey planes of granite meet at steep ribs and split into small, sharp shelves, scattered crystals and occasional cracks, including a horizontal cam slot. Slanted bands of mica, fine grain and patches of iron staining continue across triangle boundaries. Dust follows the wind and chalk stays where a hand found purchase until restart.

The foremost triangle is the hold. On open faces the mesh follows the shallower diagonal. Steep changes get extra samples along the rim and inside each affected cell so that a slanting break keeps its edge without turning into a staircase. Picking, finger purchase, shoe friction and cam fitting all use those same triangles. Fine mineral grain, weathering and lichen are shading only.

## Files

- `src/features/rock/contact-light.ts`: Shade finger pads, shoes and body contact for one or two climbers.
- `src/features/rock/geology.ts`: Generate relief, build triangle queries and measure contact quality.
- `src/features/rock/index.ts`: Public entry points for other features and the pitch.
- `src/features/rock/shelves.ts`: Form small broken lips, plates and crystal clusters in the contact surface.
- `src/features/rock/stone.ts`: Shade the granite and update localized chalk and falling particles.
- `src/features/rock/surface.ts`: Refine steep edges and interpolate contact heights on the resulting triangles.
- `src/features/rock/tests/contact-light.test.ts`: Keep each climber’s contact shadows attached to the right hands and feet.
- `src/features/rock/tests/rock.test.ts`: Check grip quality, shelf sharpness, continuous rims and agreement with visible ray hits.
