# Climber

Choose and dress your climber and see their fingers wrap the rock.

The man is the default. The woman has her own face and neck, swept-back chestnut hair in a low ponytail and a fitted cut through the jumper, sleeves and trouser legs. Both use the same helmet, hand and foot contacts, belt and leg loops. Switching preserves the chosen fabrics, the Alpine band, cam grip and hidden-limb outline. Each climber can switch independently.

Her face is made to be seen up close. The skin has pores, freckles and a flush over the cheeks and nose, and stays warm rather than grey in shadow. Her irises have fibres, her lashes are separate hairs, and her brows and hairline are painted one hair at a time. Highlights run across the strands of her hair. A coarse version of her skin appears at once and sharpens over the next few seconds of play, using about two milliseconds a frame. It waits while the game is paused. Two women share one face and one set of skin textures, and each moves her own hair.

The helmet starts on for both characters. Taking it off hides the shell, liner, webbing and fittings together, revealing his short dark hair or her full swept-back hair. Switching characters keeps the helmet choice. The ponytail moves with or without the helmet. Her straps are taken in to fit a narrower jaw and pass behind her ears. Hair hidden inside the shell isn't drawn.

The ponytail is tied below the helmet adjuster. Its loose ends trail a turn, swing and settle against the collar and upper back in about a second. In a fall it streams upwards around the outside of the helmet and drops clear of the jumper at the nape and shoulders, even on a long fall past the lower anchor. Each climber has a separate chain of linked points. Every link pulls back on the one above it, so a sudden move sways the tail instead of cracking it like a whip. A reset or a jump in position settles it back onto the new pose. Eye view hides the local hair with the head and neck, then reinitializes the chain on return.

Both hands share the scanned mesh and atlas, each with an independent skeleton. Finger segments retain fixed lengths. On a hold the palm rolls to clear a sharp lip under the index or little finger while the pads curl over the edge. On blank rock the wrist settles closer to the surface. A one-bar palm stays open with the fingers slightly spread even as it takes weight. This also applies to a partner's interpolated pose. A falling hand releases from the shoulder through the wrist.

When a hovering foot angles towards a nearby foothold, the rubber and straps rotate with the ankle while the tip stays on the aim. The same ankle motion is visible to a partner.

Each long sleeve is sewn into a curved opening in the jumper. The two panels share the same edge and lighting as the shoulder lifts, rolls forward or drops. The sleeve cap stretches over the outside of the shoulder and gathers under the arm, with a narrow welt at the join. Bent sleeves preserve the outside arc of the elbow and the hollow cuffs follow the wrists. Only the part of the arm below the covered shoulder needs a separate skin mesh. Eye view hides only the local head and neck.

Mix team wool, Alpine knit, glacier fleece, oatmeal rib or ochre stripes with indigo twill, sand or lichen canvas or a graphite shell. The host wears fir green and the guest wears rust by default. The Alpine colours follow the seat. Its diamond band crosses the chest and upper back, rising slightly to meet the curved seams without spilling onto the sleeves. The oatmeal ribs fade before the sleeve changes direction. Cuffs, collar and forearms follow the top, and knee panels and hems follow the trousers. A change recolours just those panels on the local climber, using the original fit, folds and shared relief. The partner keeps their own colours.

Hover over your climber to see hidden hands and shoes through your body and harness. A warm contour fades in over 0.18 seconds, tapering at the wrist but following the whole shoe down to the sole. Only the occluded parts light up. Exposed fingers, shoes, granite and the other climber stay unmarked. The local body marks its pixels in the scene target's unused alpha channel. Each potentially covered hand or foot uses two depth-tested silhouettes sharing its mesh and pose: a little shading inside the outline on light fabrics, then a brighter edge. These draws turn off immediately when the pointer leaves or a grab starts.

With a cam in hand, the same body mask lets the usable sections of a crack show through your own climber. One point draw traces the hidden interior first and then its faint gold edge, using the remaining mask so that overlapping samples never stack up to a bright patch. It reuses the buffer while the openings stay the same and turns off when there are no openings.

After a few quiet seconds, one finger lifts, extends and curls back over the lip. Another may follow once the first has settled. The middle finger stays planted. The climber occasionally shifts through one shoulder and, after a longer pause, may give the lighter wrist a few quick flicks around the same hold. This requires a comfortable ledge, another secure hand and two weighted shoes. On the opening Copper Rift stance, look for the first shoulder shift around seven seconds and a wrist shake around fifteen seconds.

Movement, strain, a lost contact or a reset interrupts these gestures. They move only the visible climber and clothing, leaving grip, fatigue, score and steering unchanged. Q still releases the hand for a full shake-out. The hand pinches a drawn cam even while clear of the wall. The neck connects the moving collar to the base of the skull. Breathing lifts the front of the knit by about three millimetres over a full breath without inflating the back.

## Files

- `src/features/climber/alpinist.ts`: Bind exposed skin and limbs to the pose.
- `src/features/climber/alpinist/complexion.ts`: Bake the woman's skin textures a slice at a time and soften the light across them.
- `src/features/climber/alpinist/crown.ts`: Shape the man's short hair revealed by removing the helmet.
- `src/features/climber/alpinist/ear.ts`: Shape the man's ears and their folded rims.
- `src/features/climber/alpinist/fibre.ts`: Weave the strand textures for swept-back hair and run highlights across them.
- `src/features/climber/alpinist/hands.ts`: Fit the hand mesh to grips, resting palms, idle readjustments and drawn cams.
- `src/features/climber/alpinist/head.ts`: Switch the face, hair, straps and neck between characters and fit the head to the pose.
- `src/features/climber/alpinist/helmet.ts`: Build the vented shell and straps.
- `src/features/climber/alpinist/makeup.ts`: Choose the colour, roughness and relief at each point of the woman's skin, eyes, lips and hairline.
- `src/features/climber/alpinist/mane.ts`: Build the swept-back cap, loose strands and ponytail as one mesh.
- `src/features/climber/alpinist/markings.ts`: Draw the pores, freckles, brow hairs and iris fibres.
- `src/features/climber/alpinist/parting.ts`: Trace the hairline, its fine roots and the path of each lock to the elastic.
- `src/features/climber/alpinist/ponytail.ts`: Simulate the tail from a fixed elastic, keep it clear of the back and helmet and bend the locks along it.
- `src/features/climber/alpinist/portrait.ts`: Build the woman's face, ears, lashes and neck.
- `src/features/climber/alpinist/sculpt.ts`: Define the shape of the woman's head and where its features sit.
- `src/features/climber/alpinist/skull.ts`: Build the man's face, nape hair and neck.
- `src/features/climber/alpinist/surface.ts`: Share skin shading and mesh construction.
- `src/features/climber/idle.ts`: Time quiet gestures and fit the shoulder, elbow and wrist around a fixed grip.
- `src/features/climber/index.ts`: Public entry points for other features and the pitch.
- `src/features/climber/outline.ts`: Trace occluded fingers, shoes and open cam slots only on pixels covered by the local climber.
- `src/features/climber/tests/character.test.ts`: Check character and helmet changes, mask and kit reuse, draw budgets, hair cover, motion and contacts, and eye view.
- `src/features/climber/tests/hands.test.ts`: Verify finger spans, palm contact, load response, cam pinch, shoulder drops and cuff fit.
- `src/features/climber/tests/idle.test.ts`: Check regrips, shoulder shifts, wrist shakes, interruptions and manual shake-out.
- `src/features/climber/tests/portrait.test.ts`: Check gradual skin baking, painted features, strap fit, lash shadows and shader names.
- `src/features/climber/tests/sleeves.test.ts`: Check each armhole edge, seam length, shading and skin coverage in motion.
- `src/features/climber/tests/wardrobe.test.ts`: Check toe-pivoted shoe rotations, breathing displacement, seam normals, shoulder continuity and independent garment changes.
- `src/features/climber/wardrobe.ts`: Dress the climber and fit sleeves and trousers around bent joints.
- `src/features/climber/wardrobe/cuffs.ts`: Join the sleeve and wrist with hollow ribbing.
- `src/features/climber/wardrobe/cut.ts`: Fit the two clothing cuts to the same seams, cuffs and harness.
- `src/features/climber/wardrobe/loft.ts`: Build garment panels with matching tangent seams.
- `src/features/climber/wardrobe/outfits.ts`: Define garment choices, seat colours and dyes for yarn, trim and reinforced panels.
- `src/features/climber/wardrobe/shoes.ts`: Fit climbing rubber, heels and straps to each foot.
- `src/features/climber/wardrobe/weave.ts`: Bake reusable cloth relief, wear and stitching; dye live textures in place.
- `src/features/climber/wardrobe/yoke.ts`: Cut the armholes and fit each sleeve cap from its sewn edge to the upper arm.
