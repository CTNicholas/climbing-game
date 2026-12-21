# Climbing

Steer hands and feet, balance weight and regain the wall after a fall.

The 120 Hz simulation resolves balance and loads against the actual rock. Selecting a limb does not release it. A reach moves the limb before the grip; a miss lets the wrist relax. Return and shake-out never advance the move count. Small hip adjustments permit a higher foot without stretching either leg. Push off with a charged move; plant both hands by the upper station to finish.

The guest starts on a separate set of holds to the left. Handling gear sends a hand to the piece and back to its hold. Sitting takes weight on the clipped rope and lets both hands hang and recover while the feet stay planted. Standing restores the previous hand contacts without counting a move or a fall.

## Files

- `src/features/climbing/anatomy.ts`: Solve torso, shoulders, limbs and centre of mass.
- `src/features/climbing/climb.ts`: Advance movement, fatigue, loss of grip, recovery and finish.
- `src/features/climbing/index.ts`: Public entry points for other features and the pitch.
- `src/features/climbing/steering.ts`: Select a limb and translate user movement into contact attempts.
- `src/features/climbing/support.ts`: Calculate grip limits, reaction forces and balance.
- `src/features/climbing/tests/climb.test.ts`: Exercise balance, contact limits, falls and recovery.
- `src/features/climbing/tests/pitch.test.ts`: Climb the complete pitch at several frame rates.
- `src/features/climbing/tests/steering.test.ts`: Exercise reach, shake-out, undo and high-step limits.
