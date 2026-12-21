# Rock

Read holds on a continuous granite face and leave chalk as you climb.

The foremost triangle is the hold. The slab and folded flake share a world-space relief tile with the material. Rays, shoe friction and finger purchase come from the same mesh. The split and fork provide jams; lips and shelves support edges. Dust follows the wind, and chalk stays where a hand found purchase until restart.

## Files

- `src/features/rock/geology.ts`: Generate relief, build triangle queries and measure contact quality.
- `src/features/rock/index.ts`: Public entry points for other features and the pitch.
- `src/features/rock/stone.ts`: Shade the granite and update localized chalk and falling particles.
- `src/features/rock/tests/rock.test.ts`: Check grip quality, height and finite ray hits.
