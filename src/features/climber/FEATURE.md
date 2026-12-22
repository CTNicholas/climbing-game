# Climber

Dress your climber and see their fingers wrap the rock.

Both hands share the scanned mesh and atlas, each with an independent skeleton. Finger segments retain fixed lengths. On a hold the palm rolls to clear a sharp lip under the index or little finger while the pads curl over the edge. On blank rock the wrist settles closer to the surface and the palm lies open with the fingers slightly spread. This also applies to a partner's interpolated pose. A falling hand releases from the shoulder through the wrist.

Bent sleeves preserve the outside arc, with hollow cuffs following each forearm. The upper back and sleeve caps share a rounded shoulder for lighting. Contrasting knitwork sits below the armholes and the oatmeal ribs fade before the sleeve changes direction. Eye view hides only the local head and neck. The host wears fir green wool and the guest wears rust by default.

Mix team wool, Alpine knit, glacier fleece, oatmeal rib or ochre stripes with indigo twill, sand or lichen canvas or a graphite shell. The Alpine colours follow the seat. Cuffs, collar and forearms follow the top, and knee panels and hems follow the trousers. A change recolours just those panels on the local climber, using the original fit, folds and shared relief. The partner keeps their own colours.

Hover over your climber to see the hidden parts of your hands through your body. A fine warm contour fades in over 0.18 seconds, follows the posed fingers and tapers at the wrist. It never paints over exposed skin on the hands, granite or the other climber. During hover the local body marks its pixels in the scene target's unused alpha channel without changing the garment's blend mode. Each potentially covered hand uses two depth-tested silhouettes sharing the existing skin and bones, shading the interior slightly on light fabrics before lighting the edge. These draws turn off immediately when the pointer leaves or a grab starts.

On a steady hold a single finger occasionally readjusts by a few millimetres. Steering or strain interrupts the adjustment. The hand pinches a drawn cam even while clear of the wall. The neck connects the moving collar to the base of the skull. Breathing lifts the front of the knit by about three millimetres over a full breath without inflating the back.

## Files

- `src/features/climber/alpinist.ts`: Bind exposed skin and limbs to the pose.
- `src/features/climber/alpinist/hands.ts`: Fit the hand mesh to grips, resting palms, idle readjustments and drawn cams.
- `src/features/climber/alpinist/head.ts`: Shape and fit face, hair and neck.
- `src/features/climber/alpinist/helmet.ts`: Build the vented shell and straps.
- `src/features/climber/alpinist/surface.ts`: Share skin shading and mesh construction.
- `src/features/climber/index.ts`: Public entry points for other features and the pitch.
- `src/features/climber/outline.ts`: Trace occluded fingers only on pixels covered by the local climber.
- `src/features/climber/tests/hands.test.ts`: Verify finger spans, palm contact, load response, cam pinch, shoulder drops and cuff fit.
- `src/features/climber/tests/wardrobe.test.ts`: Check breathing displacement, seam normals, shoulder continuity and independent garment changes.
- `src/features/climber/wardrobe.ts`: Dress the climber and fit sleeves and trousers around bent joints.
- `src/features/climber/wardrobe/cuffs.ts`: Join the sleeve and wrist with hollow ribbing.
- `src/features/climber/wardrobe/loft.ts`: Build garment panels with matching tangent seams.
- `src/features/climber/wardrobe/outfits.ts`: Define garment choices, seat colours and dyes for yarn, trim and reinforced panels.
- `src/features/climber/wardrobe/shoes.ts`: Fit climbing rubber, heels and straps to each foot.
- `src/features/climber/wardrobe/weave.ts`: Bake reusable cloth relief, wear and stitching; dye live textures in place.
- `src/features/climber/wardrobe/yoke.ts`: Blend the sleeve cap and upper back normals around each moving shoulder.
