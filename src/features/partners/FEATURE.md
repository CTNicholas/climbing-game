# Partners

Invite one friend to climb the same pitch on a shared rope.

The host wears green. Opening the invitation starts a second climber in rust on the same wall, on the opposite side of the chosen starting level. Each plays with independent holds, camera, stamina and rack. The harnesses share a lower station. The other end shows the actual pose, cam placements and strand, including weight on the rope. Each climber can clip their own summit piton, finish and restart independently. Joining never restarts the host. A guest can leave and free the second seat. Host departure retires the team.

Both climbers see the other draw a cam, steer it before committing, clip and swap bracing hands on a rope rest. Pose packets include strain and the carried rack slot. Reject a cam held by two hands, a weight-bearing hand or a climber who has already placed that piece. The lighting clock is local to each view.

No invite means no networking. `RopeTeam` accepts a `Connector` returning a `RopeLink`. The default dynamically imports the Liveblocks adapter. To change providers implement that contract, including admission, reconnection and stale-frame detection, and replace the server configuration. Keep simulation, room UI and drawing independent of the SDK.

Send transient presence at most once per 33 ms and slower heartbeats while paused. Only the climber’s own load crosses the network. Accept the other seat's current presence on entry as well as updates. Validate finite, bounded packets before drawing, ease the joints and rope toward the latest sample, preserve knots and never extrapolate.

Each seat chooses its own character and sends it as one number in every packet, so the partner sees it live, while paused and on joining. A change shows at once instead of easing. Version 3 packets carry it; version 2 packets, from a tab opened before characters existed, show the man. So does an unfamiliar character code. Reject the packet if the code is not a whole number from 0 to 255, like any other malformed field. Clothes stay local.

Switching tabs can stop animation frames without leaving the room. Keep the connected partner, gear and rope visible at their last valid pose. After one second without a new sample, remove the pull until fresh presence arrives. A departure, reconnect or invalid snapshot clears both pose and pull.

The invite in `#team=` is separate from both the private room ID and a renewable seat ticket. The server keeps two short-lived seats in one process. An explicit leave releases a seat; leases expire after 90 seconds without renewal. Reload rotates a ticket. The server secret never belongs in browser code. A missing endpoint or HTML fallback directs the player to `npm run dev:local`; a full room or expired link keeps its specific error. See the [local and hosted setup](../../../README.md#climb-with-a-friend).

Vite dev and preview read `LIVEBLOCKS_SECRET_KEY` on the server from the environment or `.env.local`. The local multiplayer commands and browser tests use the temporary server's own credentials, independent of the hosted key.

## Files

- `src/features/partners/frames.ts`: Encode, validate and interpolate bounded pose, character, gear, weight and strand samples.
- `src/features/partners/index.ts`: Public session and provider contracts for the pitch and controls.
- `src/features/partners/liveblocks.ts`: Lazily join a private room, renew a seat and relay transient presence.
- `src/features/partners/server.ts`: Create private rooms, allocate seats and admit same-origin requests and local sockets.
- `src/features/partners/session.ts`: Drive the provider-independent connection lifecycle and sample cadence.
- `src/features/partners/tests/ascent.test.ts`: Climb and clip both lines at once while exchanging real pose and rope samples.
- `src/features/partners/tests/frames.test.ts`: Check real clipped stances, each seat's character, older and invalid packets and interpolation.
- `src/features/partners/tests/rooms.test.ts`: Exercise two-seat admission, expiry, reload, closure and local socket binding.
- `src/features/partners/tests/session.test.ts`: Check transport substitution, cadence, cancellation and idle pose retention without stale tension.
- `src/features/partners/transport.ts`: Define the narrow connection, state and packet interface.
