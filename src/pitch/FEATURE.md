# Pitch

Launch the pitch and coordinate the player, simulation and world.

Advance the fixed step before drawing. Cap elapsed time after tab switches and discard the accumulator when pausing. The opt-in inspection surface reports observations only and cannot alter player or clock state.

## Files

- `src/pitch/open.ts`: Load a pitch; connect the clock, renderer, player and read-only inspection interface.
