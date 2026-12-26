# Rope

Lead from a lower anchor, protect a fall with cams and clip the summit piton.

The harness knot follows the pelvis. The two-bolt station stays below the lowest starting holds, even on a middle or upper start. The rope pays out on ascent and takes in slack on descent. Nothing runs overhead until a climber clips something above the harness. The strand starts on a catenary and simulates stretch, distributed mass, rock collisions and friction. The skin follows the simulated material coordinates to keep the braid from sliding.

Each clip redirects the strand through its carabiner. Only the span between the last clip and the harness feeds. A climber above a cam falls past it before the rope catches. Sitting gradually takes in the free span. Cleaning removes a guide. A fall with no clips runs past the lower station and requires a manual reset, even after the rope takes the load.

Each line has a fixed piton and hanging carabiner by the upper holds. On a successful clip the rope runs from the harness through that carabiner and back through any earlier cams to the lower station. Restart clears the route.

The return strand continues from the common station to a partner’s harness. Pin both ends and every reported cam and piton to the visible hardware. Each simulation sends only its own load in newtons. Apply a bounded fraction of the other climber's load toward the nearest guide, reduce slack and clear the transfer on disconnect. Never send total tension back.

## Files

- `src/features/rope/belay.ts`: Couple the harness to the live strand, ordered clips and lower anchor.
- `src/features/rope/belay/rope.ts`: Sweep the visible rope through simulated points.
- `src/features/rope/belay/station.ts`: Fit the lower brake, hangers and summit pitons to the granite.
- `src/features/rope/belay/strand.ts`: Solve material knots, feed, stretch and rock friction.
- `src/features/rope/index.ts`: Public entry points for other features and the pitch.
- `src/features/rope/return.ts`: Draw the partner's reported rope through clips to the common station.
- `src/features/rope/tests/belay.test.ts`: Exercise catches, feed, loading, collisions and rope drawing.
- `src/features/rope/tests/station.test.ts`: Check rock clearance, embedded pitons and the fit of the rope in both baskets.
