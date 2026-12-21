# Rope

Feel the rope catch a fall and carry weight through clips to a partner.

The harness knot follows the pelvis; the upper station is fixed. The strand starts on a catenary and simulates stretch, distributed mass, rock collisions and friction. The skin follows the simulated material coordinates to keep the braid from sliding. Clipping pins the strand through the carabiners in order, shortens the free span and leaves a small allowance for movement. Sitting gradually takes in that span. Cleaning removes a knot and rebuilds the route.

The path for a partner runs from the local tie-in through the clips to the upper station, with the return strand continuing to the partner’s harness. Keep both ends pinned to the visible knots. Each simulation sends only its own load in newtons. Apply a bounded fraction of the other climber's load toward the nearest guide, reduce slack and clear the transfer on disconnect. Never send total tension back.

## Files

- `src/features/rope/belay.ts`: Couple the harness to the live strand and upper anchor.
- `src/features/rope/belay/rope.ts`: Sweep the visible rope through simulated points.
- `src/features/rope/belay/station.ts`: Build the upper steel and webbing assembly.
- `src/features/rope/belay/strand.ts`: Solve material knots, feed, stretch and rock friction.
- `src/features/rope/index.ts`: Public entry points for other features and the pitch.
- `src/features/rope/return.ts`: Draw the partner's reported rope through clips to the common station.
- `src/features/rope/tests/belay.test.ts`: Exercise catches, feed, loading, collisions and rope drawing.
