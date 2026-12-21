# Climber

See an articulated climber with fitted clothing and fingers that wrap the rock.

Both hands share the scanned mesh and atlas, each with an independent skeleton. Finger segments retain fixed lengths. On a hold the palm rolls to clear a sharp lip under the index or little finger while the pads curl over the edge. On blank rock the wrist settles closer to the surface and the palm lies open with the fingers slightly spread. This also applies to a partner's interpolated pose. A falling hand releases from the shoulder through the wrist.

Bent sleeves preserve the outside arc, with hollow cuffs following each forearm. Eye view hides only the local head and neck. The host wears fir green wool and the guest wears rust, using the same knit and fit.

On a steady hold a single finger occasionally readjusts by a few millimetres. Steering or strain interrupts the adjustment. The hand pinches a drawn cam even while clear of the wall. The neck connects the moving collar to the base of the skull. Breathing lifts the front of the knit by about three millimetres over a full breath without inflating the back.

## Files

- `src/features/climber/alpinist.ts`: Bind exposed skin and limbs to the pose.
- `src/features/climber/alpinist/hands.ts`: Fit the hand mesh to grips, resting palms, idle readjustments and drawn cams.
- `src/features/climber/alpinist/head.ts`: Shape and fit face, hair and neck.
- `src/features/climber/alpinist/helmet.ts`: Build the vented shell and straps.
- `src/features/climber/alpinist/surface.ts`: Share skin shading and mesh construction.
- `src/features/climber/index.ts`: Public entry points for other features and the pitch.
- `src/features/climber/tests/hands.test.ts`: Verify finger spans, palm contact, load response, cam pinch, shoulder drops and cuff fit.
- `src/features/climber/tests/wardrobe.test.ts`: Check breathing displacement, seam normals, knit and distinct colours.
- `src/features/climber/wardrobe.ts`: Fit continuous knitwear and denim around bent joints.
- `src/features/climber/wardrobe/cuffs.ts`: Join the sleeve and wrist with hollow ribbing.
- `src/features/climber/wardrobe/loft.ts`: Build garment panels with matching tangent seams.
- `src/features/climber/wardrobe/shoes.ts`: Fit climbing rubber, heels and straps to each foot.
- `src/features/climber/wardrobe/weave.ts`: Bake the matching cloth pattern and relief.
