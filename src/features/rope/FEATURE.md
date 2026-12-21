# Rope

Climb on slack and feel the rope progressively catch a fall.

The harness knot follows the pelvis; the upper station is fixed. Only the brake end can feed rope. The strand starts on a catenary and simulates stretch, distributed mass, rock collisions and friction. The skin follows the simulated material coordinates to keep the braid from sliding. Tension is in newtons.

## Files

- `src/features/rope/belay.ts`: Couple the harness to the live strand and upper anchor.
- `src/features/rope/belay/rope.ts`: Sweep the visible rope through simulated points.
- `src/features/rope/belay/station.ts`: Build the upper steel and webbing assembly.
- `src/features/rope/belay/strand.ts`: Solve material knots, feed, stretch and rock friction.
- `src/features/rope/index.ts`: Public entry points for other features and the pitch.
- `src/features/rope/tests/belay.test.ts`: Exercise catches, feed, loading, collisions and rope drawing.
