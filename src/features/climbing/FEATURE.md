# Climbing

Steer hands and feet, balance weight and regain the wall after a fall.

The 120 Hz simulation resolves balance and loads against the actual rock. Selecting a limb does not release it. A fast pointer leads the limb: hands accelerate toward the aim at up to 2.38 m/s and shoes at up to 2.2 m/s. Held keys and full stick deflection start at 0.27 m/s and reach 1.06 m/s after 0.23 seconds. Releasing a drag or confirming a reach ends steering immediately. The limb finishes the move at its usual speed. A second drag can wait for the first landing without lifting two limbs at once. The shoulders turn and the chest eases back on a cross-body reach to let the elbow travel below the wrist.

Every new reachable placement on granite earns a move and at least one bar. On blank stone the climber presses an open palm or smears the shoe. Aiming beyond reach or into a blocking ridge can give a one-bar contact on nearby reachable stone. A palm can take weight but cannot pull the climber in or start a rope rest. With both shoes planted, a braced palm gives the other hand up to 2.5 seconds to finish a reach before tipping builds. Releasing into open air lets the limb hang. A rope rest still uses an unloaded palm.

Right-click or tap Left Shift to lift a hand or foot 2.6 cm straight out from the rock. The stance stays aligned with that spot but the limb takes no weight. Each limb remembers its own previous hold, even if another limb moved since. Adjust and re-grip to replace the move, tap either control again to return to that previous hold, or cancel the adjustment to keep the newer grip. Without a previous hold, a second tap returns to the same spot. Re-grips in place, cancellations and returns do not replay the grade. An ordinary uncommitted reach still cancels in one click.

Return and shake-out never advance the move count. Push off with a charged move; plant both hands by the upper station to finish.

After a mouse placement the next suggestion excludes the limb that just landed. If it has not been steered yet, the first adjustment tap puts it back and lifts the limb just placed instead. Once steered, it returns to its own hold on cancel. The climber waits for all four contacts and stops offering limbs when both hands reach the belay.

Each scored placement reports the quality of the rock at contact, independent of aim time and current fatigue. Purchase below 0.44 for a hand or 0.54 for a shoe is poor. At 0.81 or above the hold is good. The range in between is medium. Balance, reach and load still determine whether the limb can stay there.

On release, the fingers catch the nearest good contact offered by the view that the arm can comfortably reach. If there is no such lip, a poor weight-bearing hand can catch the nearest reachable medium edge instead. If both checks miss, moving fingers can settle back onto a good or medium lip they crossed in the last 160 ms, within 5.5 cm of the aim and fingertips and 3 cm in depth. Pausing, crossing a gap or aiming at a medium or good hold rules out that fallback. The hand lands on the actual edge and uses its purchase for support and the grade. Shoes, cam placement, cancellation and returns use their original targets.

When a hip lifts, that foot gains height as the leg opens sideways. For example, leaning left onto both hands lets the right shoe reach higher out to the right. The same rule applies on the other side. On a high step the knee opens to the side, clear of the elbow, and the heel turns out of projecting rock. Holding up follows the visible shoe, easing it out of a deep recess at full stretch.

In a deep stance with both feet weighted, the legs raise the hips and torso by up to 11 cm without moving the contacts. A deliberate crouch still works. Steer a shoe sideways across a blade and it lifts to clear the step before crossing. The shoe checks clearance at the toe, midsole and heel as the ankle turns, including when the direction reverses. It settles on the chosen face on release.

A hovering shoe tips a few degrees towards a reachable good edge within four centimetres. The ankle turns around the toe, clear of the rock. The hint eases off over good stone, away from the edge or on release. It never snaps the shoe to the edge or changes the placement grade.

When a shoe moves inward it lowers as it crosses under the harness. The waist turns gently and the knee stays on its own side. A foot can reach up to 20 cm across the body's centre, with room for the planted shoe where their paths meet. The body follows the reachable step even if the pointer goes farther. The moving shoe, hold preview and planted stance use the same hip slope and fixed leg lengths.

Even on good holds the shoulders shift a little. The head follows a reach gradually, turning relative to the chest with a consistent distance between collar and skull. Breathing starts at about 12 breaths per minute. Effort and a threatened slip quicken it; recovery takes longer.

Hands and feet settle quietly on landing. A weak hold only trembles as it takes sustained pressure. The climber learns the load on each limb with all four contacts in place. Lifting a shoe can make a hand wobble around its fixed fingertips if the weight shifts there; moving the other leg need not. A heavy hang or tipping onto the toes can do the same. Sharing the weight again quiets the limb without a new placement.

Overload threatens a hand only when the grip is at capacity, the stance is short of support and the hand would need to hold more than 55% of body weight. Exhaustion and sustained overreach can still break contact.

A weight-bearing hand or foot has to slip for about 2.3 seconds before it gives way. With both hands off, planted shoes slow the outward swing so the climber can still reach back to the wall. The warning starts after the wobble and peaks in the final half-second. Shift weight, replant a shoe or regain a grip to relieve the load and clear the warning. Letting go deliberately still drops the climber immediately.

All three faces have lower, middle and upper starts on the left and right. Each sets all four contacts on the chosen surface. The guest starts on separate holds across from the host at the same level. Both Copper Rift lines lead to the finish: the right climber steps across the sloping rail and the left climber moves up the west bank from the bridge.

Drawing a cam takes a hand down to the rack and back up to a steerable target. Placing, clipping or cancelling returns the hand to its previous contact. On a rope rest the feet stay planted and one unloaded palm rests on the granite. The more tired arm normally comes off first. It shakes out and returns to the wall before the other hand releases. Standing restores the previous hand contacts without counting a move or a fall.

## Files

- `src/features/climbing/anatomy.ts`: Solve torso, shoulders, limb reach, joint clearance and centre of mass.
- `src/features/climbing/breath.ts`: Track breathing rate, chest motion and airflow through exertion and recovery.
- `src/features/climbing/climb.ts`: Advance movement, fatigue, loss of grip, recovery and finish.
- `src/features/climbing/draw.ts`: Guide the reaching hand to the belt, pick up the cam and follow the aim.
- `src/features/climbing/edging.ts`: Tip a hovering shoe towards nearby good rock as the toe and hip move into reach.
- `src/features/climbing/gaze.ts`: Limit head rotation, preserve neck length and clear protruding rock.
- `src/features/climbing/index.ts`: Public entry points for other features and the pitch.
- `src/features/climbing/rest.ts`: Track rope-seat position, bracing palm, hand swaps and shake-outs.
- `src/features/climbing/starts.ts`: Pair stable four-limb stances for each starting level and side.
- `src/features/climbing/steering.ts`: Select a limb, limit reach speed and resolve queued drags and nearby good or medium grips on release.
- `src/features/climbing/support.ts`: Distinguish touch from support, grade purchase and calculate loads, tremor and slip risk.
- `src/features/climbing/touch.ts`: Check contact range and find nearby rock for a fallback placement.
- `src/features/climbing/tests/climb.test.ts`: Exercise balance, contact limits, falls and recovery.
- `src/features/climbing/tests/elbow.test.ts`: Sweep each arm across the body and back, checking elbow clearance and continuity.
- `src/features/climbing/tests/gaze.test.ts`: Check breathing, quiet weight shifts and neck motion through a climb.
- `src/features/climbing/tests/pitch.test.ts`: Climb all three faces to the belay, including both Copper Rift lines, and replay Sunward Flake at several frame rates.
- `src/features/climbing/tests/starts.test.ts`: Check every starting stance on each wall for both seats.
- `src/features/climbing/tests/steering.test.ts`: Exercise reach, graded landings, resting palms, shake-out, adjustments, undo and high-step limits.
- `src/features/climbing/tests/steps.test.ts`: Check standing height, hip rotation, toe angling, shoe clearance and knee motion across ledges, high steps and crossovers.
- `src/features/climbing/tests/strain.test.ts`: Check quiet landings, pressure transfer and release, warning time, late hand and foot rescues and deliberate drops.
