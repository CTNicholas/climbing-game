# Climbing

Steer hands and feet, balance weight and regain the wall after a fall.

The 120 Hz simulation resolves balance and loads against the actual rock. Selecting a limb does not release it. A reach moves the limb before the grip. A hand or shoe on reachable blank rock stays in contact but bears no weight, scores no move and cannot stop a fall. It can be moved again or returned to the last hold. A reach into air lets the limb hang. Return and shake-out never advance the move count. Push off with a charged move; plant both hands by the upper station to finish.

When a hip lifts, that foot gains height as the leg opens sideways. For example, leaning left onto both hands lets the right shoe reach higher out to the right. The same rule applies on the other side. A tightly folded leg or a foot crossing under the body gets no extra height. The moving shoe, hold preview and planted stance all use the same hip slope and fixed leg lengths.

Even on good holds the shoulders shift a little. The head follows a reach gradually, turning relative to the chest with a consistent distance between collar and skull. Breathing starts at about 12 breaths per minute. Effort and a threatened slip quicken it; recovery takes longer. A loaded weak grip or foothold starts to wobble around its fixed tip. A failing support must keep slipping for about 0.68 seconds before it gives way. Danger rises when the remaining contacts are failing together and fades on recovery. Deliberate release is immediate.

The guest starts on separate holds to the left. Drawing a cam takes a hand down to the rack and back up to a steerable target. Placing, clipping or cancelling returns the hand to its previous contact. On a rope rest the feet stay planted and one unloaded palm rests on the granite. The more tired arm normally comes off first. It shakes out and returns to the wall before the other hand releases. Standing restores the previous hand contacts without counting a move or a fall.

## Files

- `src/features/climbing/anatomy.ts`: Solve torso, shoulders, limbs and centre of mass.
- `src/features/climbing/breath.ts`: Track breathing rate, chest motion and airflow through exertion and recovery.
- `src/features/climbing/climb.ts`: Advance movement, fatigue, loss of grip, recovery and finish.
- `src/features/climbing/draw.ts`: Guide the reaching hand to the belt, pick up the cam and follow the aim.
- `src/features/climbing/gaze.ts`: Limit head rotation, preserve neck length and clear protruding rock.
- `src/features/climbing/index.ts`: Public entry points for other features and the pitch.
- `src/features/climbing/rest.ts`: Track rope-seat position, bracing palm, hand swaps and shake-outs.
- `src/features/climbing/steering.ts`: Select a limb and translate user movement into contact attempts.
- `src/features/climbing/support.ts`: Distinguish touch from support and calculate loads, tremor and slip risk.
- `src/features/climbing/tests/climb.test.ts`: Exercise balance, contact limits, falls and recovery.
- `src/features/climbing/tests/gaze.test.ts`: Check breathing, quiet weight shifts and neck motion through a climb.
- `src/features/climbing/tests/pitch.test.ts`: Climb the complete pitch at several frame rates.
- `src/features/climbing/tests/steering.test.ts`: Exercise reach, shake-out, undo and high-step limits.
- `src/features/climbing/tests/strain.test.ts`: Check local tremor, warning time, re-gripping and deliberate releases.
