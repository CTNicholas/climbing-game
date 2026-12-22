# Protection

Place removable cams, clip in, rest and recover the gear.

G draws one of five cams from the harness. Use the selected or reaching hand, or let the climber choose an initial crack. The piece moves from belt to fingers, with its carabiner hanging beside the wrist. Once raised, the hand carrying the cam catches up to a fast cursor at the same speed as an empty hand.

As the cam comes off the belt, a gold outline fades in along open sections of crack within reach of that hand. A fainter trace shows through your own climber where they hide the opening. You can aim and click there too. The survey runs in strips during the draw. It uses the same opposing lips, cam depth and carabiner clearance as an actual placement. It rechecks shoulder reach, support and both climbers’ occupied sites while you aim. Only your own drawn cam lights the rock. Placing, cancelling or dropping the cam clears both traces.

Steer to a vertical crack or a horizontal break and click or press G to place. A suggested crack never takes the piece automatically. If the hand hasn't arrived or the opposing lips don't fit, keep aiming or cancel to recover the piece. Keep a supporting hand and foot, stay within reach and avoid occupied sites, including a partner’s pieces.

On Copper Rift each climber has a reachable placement above the harness at the lower start. As on the other faces, only a slot between opposing rock surfaces takes a cam. An iron stain or the open space under the fin is not enough.

G clips the rope through a nearby placed carabiner. T sits on the last suitable above-harness clip. The rope tightens and both hands unload. One palm stays against the wall while the other arm shakes out; they trade places during a longer rest. T again returns to the same holds. B retrieves a reachable, unloaded piece, reroutes the rope and returns the piece to its slot. These are game rules, not climbing instructions.

The harness follows the pelvis frame and meets the rope at the authoritative tie-in point. The rear elastics, front tapes, hanging draws and chalk bag use the same frame. Hanging pieces swing independently under changes of direction.

## Files

- `src/features/protection/fit.ts`: Probe horizontal and vertical placements and cache nearby slots for the drawn cam.
- `src/features/protection/hardware.ts`: Draw the cam lobes, stem, sling and carabiner in hand and on the wall.
- `src/features/protection/index.ts`: Public entry points for other features and the pitch.
- `src/features/protection/protection.ts`: Manage rack slots, clipping order, gear actions and rest eligibility.
- `src/features/protection/rack.ts`: Fit harness, free rack slots and chalk bag with damped swing.
- `src/features/protection/tests/hardware.test.ts`: Check carried gear, clipping, wrist clearance and rack availability.
- `src/features/protection/tests/protection.test.ts`: Exercise crack highlights, cam placement and rest on each wall, cancellation, loading, arm swaps, cleaning and reset.
- `src/features/protection/tests/rack.test.ts`: Check harness fit and equipment swing.
