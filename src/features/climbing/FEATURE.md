# Climbing

Steer hands and feet, balance weight and regain the wall after a fall.

The 120 Hz simulation resolves balance and loads against the actual rock. Selecting a limb does not release it. A fast pointer leads the limb: hands accelerate toward the aim at up to 2.15 m/s and shoes at up to 2 m/s. Releasing a drag or confirming a reach ends steering immediately. The limb finishes the move at its usual speed. A second drag can wait for the first landing without lifting two limbs at once. The shoulders turn and the chest eases back on a cross-body reach to let the elbow travel below the wrist.

On blank stone the climber plants an open palm or rests the shoe. If the aim is beyond reach or a ridge blocks the landing, the limb tries to settle on nearby reachable stone. This touch takes no weight, earns no move or grade and cannot stop a fall. A change of stance must keep the contact out of reach for about 0.9 seconds before it slips away. With both feet planted, a resting palm gives the other hand up to 2.5 seconds to finish a reach before tipping builds. Releasing into open air lets the limb hang.

Return and shake-out never advance the move count. Push off with a charged move; plant both hands by the upper station to finish.

Each scored placement reports the quality of the rock at contact, independent of aim time and current fatigue. Purchase below 0.44 for a hand or 0.54 for a shoe is poor. At 0.81 or above the hold is good. The range in between is medium. Balance, reach and load still determine whether the limb can stay there.

When a hip lifts, that foot gains height as the leg opens sideways. For example, leaning left onto both hands lets the right shoe reach higher out to the right. The same rule applies on the other side. On a high step the knee opens to the side, clear of the elbow, and the heel turns out of projecting rock. Holding up follows the visible shoe, easing it out of a deep recess at full stretch.

When a shoe moves inward it lowers as it crosses under the harness. The waist turns gently and the knee stays on its own side. A foot can reach up to 20 cm across the body's centre, with room for the planted shoe where their paths meet. The body follows the reachable step even if the pointer goes farther. The moving shoe, hold preview and planted stance use the same hip slope and fixed leg lengths.

Even on good holds the shoulders shift a little. The head follows a reach gradually, turning relative to the chest with a consistent distance between collar and skull. Breathing starts at about 12 breaths per minute. Effort and a threatened slip quicken it; recovery takes longer.

A loaded weak grip or foothold starts to wobble around its fixed tip. A weak hand can keep trembling while the feet carry the climber. Overload threatens it only when the grip is at capacity, the stance is short of support and the hand would need to hold more than 55% of body weight. Exhaustion and sustained overreach can still break contact. A failing support must keep slipping for about 0.9 seconds before it gives way. Danger rises when the remaining contacts are failing together and fades on recovery. Deliberate release is immediate.

Both faces have lower, middle and upper starts on the left and right. Each sets all four contacts on the chosen surface. The guest starts on separate holds across from the host at the same level.

Drawing a cam takes a hand down to the rack and back up to a steerable target. Placing, clipping or cancelling returns the hand to its previous contact. On a rope rest the feet stay planted and one unloaded palm rests on the granite. The more tired arm normally comes off first. It shakes out and returns to the wall before the other hand releases. Standing restores the previous hand contacts without counting a move or a fall.

## Files

- `src/features/climbing/anatomy.ts`: Solve torso, shoulders, limb reach, joint clearance and centre of mass.
- `src/features/climbing/breath.ts`: Track breathing rate, chest motion and airflow through exertion and recovery.
- `src/features/climbing/climb.ts`: Advance movement, fatigue, loss of grip, recovery and finish.
- `src/features/climbing/draw.ts`: Guide the reaching hand to the belt, pick up the cam and follow the aim.
- `src/features/climbing/gaze.ts`: Limit head rotation, preserve neck length and clear protruding rock.
- `src/features/climbing/index.ts`: Public entry points for other features and the pitch.
- `src/features/climbing/rest.ts`: Track rope-seat position, bracing palm, hand swaps and shake-outs.
- `src/features/climbing/starts.ts`: Pair stable four-limb stances for each starting level and side.
- `src/features/climbing/steering.ts`: Select a limb, limit reach speed and resolve releases and queued drags.
- `src/features/climbing/support.ts`: Distinguish touch from support, grade purchase and calculate loads, tremor and slip risk.
- `src/features/climbing/touch.ts`: Check unloaded contact range and find a nearby resting point on the actual wall.
- `src/features/climbing/tests/climb.test.ts`: Exercise balance, contact limits, falls and recovery.
- `src/features/climbing/tests/elbow.test.ts`: Sweep each arm across the body and back, checking elbow clearance and continuity.
- `src/features/climbing/tests/gaze.test.ts`: Check breathing, quiet weight shifts and neck motion through a climb.
- `src/features/climbing/tests/pitch.test.ts`: Climb both faces to the belay and replay Sunward Flake at several frame rates.
- `src/features/climbing/tests/starts.test.ts`: Check all starting stances on both walls for both seats.
- `src/features/climbing/tests/steering.test.ts`: Exercise reach, graded landings, resting palms, shake-out, undo and high-step limits.
- `src/features/climbing/tests/steps.test.ts`: Check hip rotation, shoe clearance and knee motion in high steps and crossovers.
- `src/features/climbing/tests/strain.test.ts`: Check local tremor, warning time, re-gripping and deliberate releases.
