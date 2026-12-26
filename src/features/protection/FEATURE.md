# Protection

Clip a cam to protect a fall, rest, clean gear and clip the finishing piton.

At a supported stance within reach of a summit piton, G or D-pad up clips it without consuming a cam. An active cam draw or handoff still has to finish first. The final clip leaves any earlier protection in place.

Otherwise G draws one of five cams from the harness. Use the selected or reaching hand, or let the climber choose an initial crack. The piece moves from belt to fingers, with its carabiner hanging beside the wrist. Once raised, the hand carrying the cam catches up to a fast cursor at the same speed as an empty hand.

While aiming, choose the opposite hand to pass the cam. The carrier reaches the supporting fingers, takes over their hold and leaves the piece in the other hand. The hands meet before the carabiner changes wrists. Passing needs a planted foot and a reachable, steady medium or good grip. If the stance fails the check, the carrier keeps the piece. Cancellation returns it to its rack slot. The hands swap holds when both reaches work, or use a nearby return within reach. Both elbows make room when the forearms cross on the return. No handoff counts as a climbing move.

As the cam comes off the belt, a gold outline fades in along open sections of crack within reach of that hand. A fainter trace shows through your own climber where they hide the opening. You can aim and click there too. The survey runs in strips during the draw. It uses the same opposing lips, cam depth and carabiner clearance as an actual placement. It rechecks shoulder reach, support and both climbers’ occupied sites while you aim. Only your own drawn cam lights the rock. Placing, cancelling or dropping the cam clears both traces.

Steer to a vertical crack or a horizontal break and click or press G to place. A suggested crack never takes the piece automatically. If the hand hasn't arrived or the opposing lips don't fit, keep aiming or cancel to recover the piece. Keep a supporting hand and foot, stay within reach and avoid occupied sites, including a partner’s pieces.

On Copper Rift and all six harder faces each climber has a reachable placement above the harness at the lower start. Only a slot between opposing rock surfaces takes a cam. An iron stain or the open space under the fin is not enough. Follow the lit sections of Golden Seam to find where the two lips are close enough.

G clips the rope through a nearby placed carabiner. Only a clipped cam allows recovery from a fall. T sits on the last suitable above-harness clip. The rope tightens and both hands unload. One palm stays against the wall while the other arm shakes out; they trade places during a longer rest. T again returns to the same holds. B retrieves a reachable, unloaded piece, reroutes the rope and returns the piece to its slot. These are game rules, not climbing instructions.

The harness follows the pelvis frame and meets the rope at the authoritative tie-in point. The rear elastics, front tapes, hanging draws and chalk bag use the same frame. Hanging pieces swing independently under changes of direction.

## Files

- `src/features/protection/fit.ts`: Probe horizontal and vertical placements and cache nearby slots for the drawn cam.
- `src/features/protection/hardware.ts`: Draw the cam lobes, stem, sling and carabiner in hand and on the wall.
- `src/features/protection/index.ts`: Public entry points for other features and the pitch.
- `src/features/protection/protection.ts`: Manage rack slots, clipping order, gear actions and rest eligibility.
- `src/features/protection/rack.ts`: Fit harness, free rack slots and chalk bag with damped swing.
- `src/features/protection/tests/handoff.test.ts`: Check hand-to-hand motion, hold exchanges, reach, cancellation, gear count and final placement.
- `src/features/protection/tests/hardware.test.ts`: Check carried gear, clipping, wrist clearance and rack availability.
- `src/features/protection/tests/protection.test.ts`: Exercise crack highlights, cam placement and rest on each wall, cancellation, loading, arm swaps, cleaning and reset.
- `src/features/protection/tests/rack.test.ts`: Check harness fit and equipment swing.
