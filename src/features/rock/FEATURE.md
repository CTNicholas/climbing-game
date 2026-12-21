# Rock

Read holds on two granite faces and leave chalk as you climb.

Sunward Flake is the default slab with sharp shelves, a curling flake and a horizontal cam slot. Split Pillar has a deep cleft, an overhanging blade and two climbing lines over uneven granite. The blade and smaller wedges have sides, backs and undercuts. Look up from below to see daylight through the breaks. Only this face loads `public/stone/pillar.bin`, the Blender bake of the blade and the broad relief from two rock scans.

The foremost triangle is the hold. On open faces the mesh follows the shallower diagonal. Steep changes get extra samples along the rim and inside each affected cell so that a slanting break keeps its edge without turning into a staircase. Picking, finger purchase, shoe friction and cam fitting all use those same triangles. Blank granite can take a resting palm or shoe without supporting weight.

Slanted mica bands, contrasting mineral grains and iron staining continue around the edges. Fine crystals, weathering and lichen add shading, not extra holds. A catch stirs a faint puff; a brush sends a few grains downwards. Successful hand placements leave a trace until restart. Even repeated grips on one spot cannot build up a white splat.

Walk the crossed slab cells in ray order. A bounding volume hierarchy handles oblique rays into overlapping pieces. For frequent depth queries, test only the triangles projected into the surrounding two-centimetre cell. The camera and shadow passes draw their own visible ranges of shared geometry. Project the scans on contributing axes with explicit gradients and filter the grain and weather maps at grazing angles.

## Files

- `src/features/rock/chalk.ts`: Accumulate faint, capped fingertip marks on the wall.
- `src/features/rock/contact-light.ts`: Shade finger pads, shoes and body contact for one or two climbers.
- `src/features/rock/dust.ts`: Reuse a small particle pool for drifting catches and falling grains.
- `src/features/rock/geology.ts`: Load the chosen face, combine its relief with shared holds and measure contact quality.
- `src/features/rock/index.ts`: Public entry points for other features and the pitch.
- `src/features/rock/pillar.ts`: Decode the baked depth field and overhanging blade of Split Pillar.
- `src/features/rock/plates.ts`: Build closed, chipped wedges and smaller flakes on both lines of the pillar.
- `src/features/rock/shelves.ts`: Form small broken lips, plates and crystal clusters in the contact surface.
- `src/features/rock/stone.ts`: Shade the granite and update localized chalk and falling particles.
- `src/features/rock/surface.ts`: Refine edges, intersect rays, index overlapping faces for contact and cull triangle strips.
- `src/features/rock/tests/contact-light.test.ts`: Keep each climber’s contact shadows attached to the right hands and feet.
- `src/features/rock/tests/dust.test.ts`: Check dust direction, fading, mark density and repeated contacts.
- `src/features/rock/tests/pillar.test.ts`: Verify solid wedges, broad relief, air gaps, underside hits and exact contact depth.
- `src/features/rock/tests/rock.test.ts`: Check grip quality, shelf sharpness, continuous rims and agreement with visible ray hits.
