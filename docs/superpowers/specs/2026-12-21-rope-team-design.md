# Sunward Flake: rope team

Keep the current pitch playable alone, with direct limb steering, the small high-step adjustment, the relaxed hand drop and no persistent HUD. The work below shares the same rock, harness knots, poses and 120 Hz simulation. These are game mechanics, not instructions for using climbing equipment.

## Playing

- Default to a gently offset rear follow shot. Show the feet, hands and room for the next reach. Dampen small movements, frame a fall and widen for a held Tab survey. Hold the view steady while pointer-aiming. Preserve explicit limb dragging, keyboard, controller, eye view and the Space limb selector.
- Camera revision after the playable preview: keep the automatic view, pull it back slightly and let players turn with right drag, IJKL or the right stick. No wheel zoom or middle-button gestures. Offer a separate free camera through P and the pause panel, freezing only the local climber. Do not move the camera for individual hand or foot corrections.
- Use a finite rack of removable cams. G places one into a reachable fissure, G again clips the rope through its carabiner. Use the reaching hand to guide placement or find a nearby crack from a stable stance. Reject bad, occupied and distant sites. Show the hardware and the change on the harness. T sits back on a suitable clip and recovers fatigue; T returns to climbing. B cleans reachable, unloaded gear for reuse. Brief contextual feedback and help explain the actions. A deliberate rest must not score a fall or a move.
- Invite a friend from the pause panel. Joining a private link gives the second climber their own starting stance and controls. Both can climb and rest concurrently. Show a distinct partner on the same face; one rope connects the harnesses by way of their clipped pieces and the upper station. Share load when the rope comes tight. Never let a stale connection yank either player off the wall.
- Target photorealistic granite and natural daylight even close to a hand in eye view. Break up repeated texture, give cleaner planes worn edges, fractures, varied mineral scale and directional weathering, and light the shapes with sky, reflected light and shadow. Preserve the route and the projection/collision agreement. Compare matched climb and close-up captures and iterate.

## Implementation boundaries

Record a local baseline, add checks and tests, then migrate without gameplay changes. Use a thin entry, pitch composition, features with explicit exports and co-located tests and docs, and core rig and scalar math. Split by behaviour and existing imports: no earlier Git history is available for a locality estimate. Apply the requested project contract, formatting, CI and review guidance without installing a hosted reviewer or publishing anything.

The rope owns physics and rendering of connected spans. Protection owns cam fitting, interaction state and the rack. Climbing owns contacts and recovery. The pitch connects those behaviours. A partner session accepts and produces plain typed pose and rope snapshots; only its adapter and server endpoint know Liveblocks. Use transient, bounded, throttled updates with interpolation rather than persisting every frame. Keep solo independent of networking. Enforce two seats, surface failed invites and reconnects, and drop the remote load on disconnect. Use the official local Liveblocks server for keyless play and tests. Hosted invites require a reachable app and server-side configuration; do not expose a secret in the browser.

## Proof

Pin the original controls, camera projection, shared math, poses, terrain, audio and catches first. Exercise two complete climbs and a recovery with normal browser inputs. Verify the new camera without dragging, cam placement, clipping, rest, removal, fall, reset and failure cases. Exercise a real invitation between separate browsers, movement in both directions and a full room. Check both climbers see the same harness-to-harness path through the clipped gear, feel transferred load, and lose that load safely on disconnect. Check scoped and full gates, independent parallel runs and a production build. Preserve the previous playable checkpoint.
