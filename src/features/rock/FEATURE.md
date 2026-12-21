# Rock

Read holds on a continuous granite face and leave chalk as you climb.

Broad grey planes of granite meet at steep ribs and split into small, sharp shelves, scattered crystals and occasional cracks, including a horizontal cam slot. Slanted bands of mica, fine grain and patches of iron staining continue across triangle boundaries. Blank granite can take a resting palm or shoe without supporting weight. A catch stirs a faint puff; a brush sends a few grains downwards. Successful hand placements leave a trace until restart. Even repeated grips on one spot cannot build up a white splat.

The foremost triangle is the hold. On open faces the mesh follows the shallower diagonal. Steep changes get extra samples along the rim and inside each affected cell so that a slanting break keeps its edge without turning into a staircase. Picking, finger purchase, shoe friction and cam fitting all use those same triangles. Fine mineral grain, weathering and lichen are shading only.

Walk the crossed slab cells in ray order. Only the overlapping flake needs a separate spatial index. The camera and shadow passes draw their own visible ranges of shared geometry. Project the full-resolution scans only on contributing axes, with explicit gradients for stable detail on steep lips.

## Files

- `src/features/rock/chalk.ts`: Accumulate faint, capped fingertip marks on the wall.
- `src/features/rock/contact-light.ts`: Shade finger pads, shoes and body contact for one or two climbers.
- `src/features/rock/dust.ts`: Reuse a small particle pool for drifting catches and falling grains.
- `src/features/rock/geology.ts`: Generate relief, build triangle queries and measure contact quality.
- `src/features/rock/index.ts`: Public entry points for other features and the pitch.
- `src/features/rock/shelves.ts`: Form small broken lips, plates and crystal clusters in the contact surface.
- `src/features/rock/stone.ts`: Shade the granite and update localized chalk and falling particles.
- `src/features/rock/surface.ts`: Refine edges, intersect rays, sample contacts and cull shared triangle strips.
- `src/features/rock/tests/contact-light.test.ts`: Keep each climber’s contact shadows attached to the right hands and feet.
- `src/features/rock/tests/dust.test.ts`: Check dust direction, fading, mark density and repeated contacts.
- `src/features/rock/tests/rock.test.ts`: Check grip quality, shelf sharpness, continuous rims and agreement with visible ray hits.
