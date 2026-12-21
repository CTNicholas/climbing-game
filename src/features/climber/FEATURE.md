# Climber

See an articulated climber with fitted clothing and fingers that wrap the rock.

Both hands share the scanned mesh and atlas, each with an independent skeleton. Finger segments retain fixed lengths. The palm rolls to clear a sharp lip under the index or little finger while the pads curl over the edge. A falling hand releases from the shoulder through the wrist. Bent sleeves preserve the outside arc, with hollow cuffs following each forearm. Eye view hides only the local head and neck. The host wears fir green wool and the guest wears rust, using the same knit and fit.

## Files

- `src/features/climber/alpinist.ts`: Bind exposed skin and limbs to the pose.
- `src/features/climber/alpinist/hands.ts`: Load the local hand mesh and solve finger contacts.
- `src/features/climber/alpinist/head.ts`: Shape and fit face, hair and neck.
- `src/features/climber/alpinist/helmet.ts`: Build the vented shell and straps.
- `src/features/climber/alpinist/surface.ts`: Share skin shading and mesh construction.
- `src/features/climber/index.ts`: Public entry points for other features and the pitch.
- `src/features/climber/tests/hands.test.ts`: Verify fixed finger spans, wall clearance, shoulder drops and cuffs through an ascent.
- `src/features/climber/tests/wardrobe.test.ts`: Check distinct climber colours and matching knit relief.
- `src/features/climber/wardrobe.ts`: Fit continuous knitwear and denim around bent joints.
- `src/features/climber/wardrobe/cuffs.ts`: Join the sleeve and wrist with hollow ribbing.
- `src/features/climber/wardrobe/loft.ts`: Build garment panels with matching tangent seams.
- `src/features/climber/wardrobe/shoes.ts`: Fit climbing rubber, heels and straps to each foot.
- `src/features/climber/wardrobe/weave.ts`: Bake the matching cloth pattern and relief.
