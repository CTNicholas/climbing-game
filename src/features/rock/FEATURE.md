# Rock

Find edges, jam cracks and leave chalk as you climb the granite faces.

Copper Rift is the default climb. A leaning fin overhangs the right line, with daylight under the lip. Follow the thin shelves onto a sloping rail, or climb the opposite bank from the low bridge. Dark diorite knobs stand proud of the granite; the top of a knob takes weight, not the colour itself. In survey and side views the rock folds back around both banks.

Three runs of offset slabs break up the right line. Look across the face to see the projecting sides, short gaps and unbroken stone between them. The opening to the left of the first stance takes a cam. The small shelves turn over roughly a millimetre of worn stone. Their upper edges catch light separately from the faces below without sharpening the rounded mineral knobs.

Only Copper Rift loads `public/stone/rift.bin` and `public/stone/rift-weather.webp`. The bake traces the exposed faces of the fin and slab and carries iron stains downhill from breaks. The map holds iron, mineral variation and sheltered areas in place of the usual quartz scan. It contains no sunlight. The time of day still lights each facet, catches the crystals and casts shadows into the cracks. Lichen favours damp recesses; the exposed rims stay pale.

The harder faces each load their own relief and matching mineral map. Their holds are part of the geometry:

- On Sundial Arête follow smaller edges on either side of a projecting prow.
- Needle Gate recesses the right line between two broad rock banks. The chimney narrows at the crux and opens again above it. A left crimp sets up the reach to the exit. The west line follows the raised bank.
- Switchback crosses one sloping sheet. The smooth band above the right middle stance offers no usable lip. Follow the break down and right, then climb back left above it. The second line stays on the western slope.
- Pale Glass has little relief between staggered crimps. Move left around the bare section and reuse the handholds for the feet.
- Black Book forms an inside corner. Thin flakes lead diagonally left out of it. The opposite bank has its own sequence of broken edges.
- Golden Seam separates broad, nearly blank sheets of pale granite. Where the lips oppose each other, the opening takes a jam or a cam. On the thin diagonal holds the mesh builder averages samples along the rim. On the left crack it follows the sloping bank up to the ledge, keeping the inner edge of the bevel fixed so the slot still takes a hand, a shoe and a cam. This smooths the centimetre steps without flattening the holds. The silver-grey and honey-coloured rock, dark runoff and small patches of lichen stay in place as the light moves. The upper slabs are almost bare; moss and grass collect in the more sheltered breaks below.

Sunward Flake is the original slab with sharp shelves, a curling flake and a horizontal cam slot. Split Pillar has a deep cleft, an overhanging blade and two climbing lines over uneven granite. The blade and smaller wedges have sides, backs and undercuts. Look up from below to see daylight through the breaks. Only this face loads `public/stone/pillar.bin`, the Blender bake of the blade and the broad relief from two rock scans.

On Split Pillar the broad planes meet in sharp corners. The bake weathers the scans before intersecting the planes, and the smaller flakes turn over millimetre-wide bevels. Steep rims and the sides of the blade catch light independently. The broad faces of the flakes stay smooth across their internal triangles. Only the render mesh separates these normals; the drawn triangles still match the closed solids used for contact.

The foremost triangle is the hold. On open faces the mesh follows the shallower diagonal. Steep changes get extra samples along the rim and inside each affected cell so that a slanting break keeps its edge without turning into a staircase. Picking, finger purchase, shoe friction and cam fitting all use those same triangles. Blank granite has no lip. The climber can still press against it for a one-bar hold, stirring a few grains instead of a catch puff.

Hand purchase depends on the lip under the middle finger and the slightly lower pads on either side. A narrow shelf can catch the fingers even when the rock above projects out again. Touching the flat face just below the lip does not earn the shelf's grade. A deep slot beside the hand only counts as a jam when the fingers reach into it. The steep, unbroken side of a blade has no opposing lip and takes an open palm. The rock scores each point in place; steering can choose a nearby good or medium edge on release.

Slanted mica bands, contrasting mineral grains and iron staining continue around the edges. Fine crystals, weathering and lichen add shading, not extra holds. A catch stirs a faint puff; a brush sends a few grains downwards. Successful hand placements leave a trace until restart. Even repeated grips on one spot cannot build up a white splat.

Each of six regions per face has independent lichen, moss and grass cover. Lichen and moss follow patches on the stone. On the smooth sheets of Golden Seam, moss seeks out the nearest breaks and cracks. Grass grows out of soil caught at small steps and recessed seams, not on smooth slopes. Increasing the amount reveals more tufts without moving the earlier ones. Soil and blades share a single draw, omitted at zero cover. None of the vegetation changes contact, picking or cam fit.

While you hold a cam, a fine gold rim and a softer light inside the opening mark usable cracks in the follow view. A local mask records distance to the opening and the depth of its lips. The light reaches further into a deep slot than out towards a separate wedge in front. A steady set of openings reuses its mask. The granite draws this light in its existing pass and clears it as soon as you put the cam down.

Walk the crossed slab cells in ray order. A bounding volume hierarchy handles oblique rays into overlapping pieces. For frequent depth queries, test only the triangles projected into the surrounding two-centimetre cell. The camera and shadow passes draw their own visible ranges of shared geometry. Fade shadows near the edge of the sun's coverage so a straight cutoff doesn't follow the climber across the cliff. Project the scans on contributing axes with explicit gradients and filter the grain and weather maps at grazing angles.

The [offline pitch generator](../../../README.md#generating-pitches) combines a chosen formation with a seed and named, editable solids. The chimney raises a whole bank with its cam sockets. The traverse folds the bed and the closed pieces together. Weathering follows the resulting exposed surface. Only a selected mesh and its matching mineral map go into the game; no Blender generation runs during play.

## Files

- `src/features/rock/book.ts`: Set the thin lips and fractured plates around the Black Book corner.
- `src/features/rock/chalk.ts`: Accumulate faint, capped fingertip marks on the wall.
- `src/features/rock/contact-light.ts`: Shade finger pads, shoes and body contact for one or two climbers.
- `src/features/rock/crack-light.ts`: Light the rim and recess of usable cam slots at their actual depth.
- `src/features/rock/dust.ts`: Reuse a small particle pool for drifting catches and falling grains.
- `src/features/rock/facets.ts`: Separate lighting across steep rims while keeping each smooth patch indexed.
- `src/features/rock/geology.ts`: Load the chosen face, combine its relief with shared holds and measure contact quality.
- `src/features/rock/glass.ts`: Space the narrow edges and broken plates on Pale Glass.
- `src/features/rock/grass.ts`: Find pockets for soil and build one adjustable batch of rooted grass.
- `src/features/rock/growth.ts`: Define regional defaults and shade patches of lichen and moss on granite.
- `src/features/rock/index.ts`: Public entry points for other features and the pitch.
- `src/features/rock/pillar.ts`: Decode the chosen Blender depth field and closed rock pieces.
- `src/features/rock/plates.ts`: Build the chipped wedges, small flakes and mineral knobs on each baked face.
- `src/features/rock/rift-light.ts`: Shade mineral grain, sheltered growth, iron deposits and reflected light on weathered faces.
- `src/features/rock/seam.ts`: Smooth the thin diagonal rims and left crack lip at load time and place the small edges and plate on Golden Seam.
- `src/features/rock/seam-light.ts`: Shade the pale granite, honey weathering, dark runoff and sparse growth on Golden Seam.
- `src/features/rock/shelves.ts`: Form small broken lips, plates and crystal clusters in the contact surface.
- `src/features/rock/stone.ts`: Shade the granite and update localized chalk and falling particles.
- `src/features/rock/surface.ts`: Refine edges, intersect rays, index overlapping faces for contact and cull triangle strips.
- `src/features/rock/switchback.ts`: Lay out the descending break and sparse return above the smooth slab.
- `src/features/rock/tests/book.test.ts`: Check the inside corner, diagonal lips and scarcity of good edges.
- `src/features/rock/tests/contact-light.test.ts`: Check contact shadows and the timing and reuse of the cam light mask.
- `src/features/rock/tests/dust.test.ts`: Check dust direction, fading, mark density and repeated contacts.
- `src/features/rock/tests/glass.test.ts`: Check the open profile, sparse slab and west sweep.
- `src/features/rock/tests/grass.test.ts`: Verify soil contact, tuft distribution, stable density changes and rendering cost.
- `src/features/rock/tests/growth.test.ts`: Check independent regional defaults and adjustments without rebuilding rock.
- `src/features/rock/tests/pillar.test.ts`: Verify sharp corners, continuous slopes, solid wedges, relief, air gaps, underside hits and exact contact depth.
- `src/features/rock/tests/rift.test.ts`: Check the fin, closed slabs, exposed sides, worn rims and purchase on both lines.
- `src/features/rock/tests/rock.test.ts`: Check grip quality, shelf sharpness, continuous rims and agreement with visible ray hits.
- `src/features/rock/tests/seam.test.ts`: Check the leaning crack, blank sheets, closed roof, sparse holds and continuous diagonal rims.
- `src/features/rock/tests/seam-light.test.ts`: Check that only Golden Seam gets the pale finish, without extra textures or materials.
- `src/features/rock/tests/sundial.test.ts`: Measure undercuts, grip density, chimney cross sections and the Needle Gate crux.
- `src/features/rock/tests/switchback.test.ts`: Verify a continuous slope with a blank centre and a usable way around it.
