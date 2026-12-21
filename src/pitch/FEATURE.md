# Pitch

Launch the pitch and coordinate the player, simulation and world.

Advance the fixed step before drawing. Cap elapsed time after tab switches and discard the accumulator when pausing. Free flight freezes the local game while the input and camera keep updating. Keep sending the local pose at a reduced cadence during pause. A second avatar and the return rope appear only when needed. Pass the partner’s reported load to the local belay and block the occupied cam sites. The opt-in inspection surface reports observations only and cannot alter player or clock state.

## Files

- `src/pitch/avatar.ts`: Assemble and update one climber, their clothing, rack and placed hardware.
- `src/pitch/open.ts`: Load a pitch; connect the clock, renderer, player and read-only inspection interface.
