# Worked change: steady the camera during a foot correction

Start in the [feature map](../FEATURE_MAP.md). The [camera](../src/features/camera/FEATURE.md) owns framing and projection. The [controls](../src/features/controls/FEATURE.md) choose the limb and translate gestures. The [pitch](../src/pitch/FEATURE.md) advances them on different clocks.

## Reproduce the problem

In the original automatic view, raising the low foot and immediately reversing it moved a stationary spot on the wall by about 70 pixels at 1536 × 900. Releasing the wall changed the camera pitch by 2.58° in one frame. The movement came from using the live target to steer the third-person view and a binary fall flag to change the pitch.

In `src/features/camera/tests/camera.test.ts`, keep a copy of a planted hand's position. Steer the opposite foot up for 26 simulation ticks, down for 26, then release the input. Project the unchanged point into CSS pixels throughout. Measure the largest change, not just where it ends. On a fall, measure the angle between consecutive camera quaternions and keep the pelvis on screen.

Run `npm test -- camera` before changing the rig. The first regression failed with a 59-pixel excursion at the test viewport of 1280 × 800.

## Make the change

- In `camera.ts`, follow the pelvis outside a quiet zone. Damp the focus and distance. Reserve orientation changes for player input and deliberate mode changes. Apply a separate quiet zone to the partner so a small weight shift does not tug the view.
- Keep automatic hand tracking in eye view. Filter breathing there and always respect wall clearance. Launch free flight from outside the helmet, then restore the old eye direction.
- In `input.ts`, distinguish a stationary right press from a turn. In `open.ts`, keep reading input and receiving partner frames during free flight without advancing the local climber.
- Update the owning `FEATURE.md` files and their file lists. No change to the skeleton, balance solver or contact tests is needed for framing.

## Verify

Run `npm run check:feature -- camera`, `npm run check:feature -- controls`, then `npm run check:all`. The first two catch local regressions and interface issues. The browser checks turn and recenter through normal pointer events, compare the pose before and after free flight, and exercise actual holds, a fall and both rope ends.

To inspect a running build, open the local address with `?inspect`. `window.pitch.read()` reports the pose and camera, and `window.pitch.project(x, y)` maps a surface point to the viewport. Neither exposes a way to set game state. Keep route choices in tests, never in the runtime.
