# Feature map

Read [AGENTS.md](AGENTS.md) for the contract. Use `npm run graph` for dependencies and `npm run owner -- <path>` for a file.

## Features

| Feature                                    | What a user can do                                                              | Also called                   |
| ------------------------------------------ | ------------------------------------------------------------------------------- | ----------------------------- |
| [rock](src/features/rock/FEATURE.md)       | Read holds on a continuous granite face and leave chalk as you climb.           | stone, slab, jams             |
| [rope](src/features/rope/FEATURE.md)       | Climb on slack and feel the rope progressively catch a fall.                    | belay, brake, tension, anchor |
| [scenery](src/features/scenery/FEATURE.md) | See the valley below and the effects of wind, sunlight and shadow on the pitch. | forest, lighting, exposure    |
| [sound](src/features/sound/FEATURE.md)     | Hear grips, scrapes, rope catches and the changing sounds of the valley.        | Foley, mute, wind             |

## Composition

| Composition | Purpose |
| ----------- | ------- |

## Shared code

| Shared                   | Purpose                                                             |
| ------------------------ | ------------------------------------------------------------------- |
| [math](src/core/math.ts) | Clamp, interpolate and smoothly ramp quantities across simulations. |
| [rig](src/core/rig.ts)   | Exchange poses, limb order, grip and sound cues in world units.     |

## Not yet migrated

| Legacy path               | Moving to                 |
| ------------------------- | ------------------------- |
| `src/alpinist.ts`         | `src/features/climber`    |
| `src/alpinist/hands.ts`   | `src/features/climber`    |
| `src/alpinist/head.ts`    | `src/features/climber`    |
| `src/alpinist/helmet.ts`  | `src/features/climber`    |
| `src/alpinist/surface.ts` | `src/features/climber`    |
| `src/anatomy.ts`          | `src/features/climbing`   |
| `src/camera.ts`           | `src/features/camera`     |
| `src/climb.ts`            | `src/features/climbing`   |
| `src/gamepad.ts`          | `src/features/controls`   |
| `src/input.ts`            | `src/features/controls`   |
| `src/main.ts`             | `src/pitch`               |
| `src/rack.ts`             | `src/features/protection` |
| `src/steering.ts`         | `src/features/climbing`   |
| `src/style.css`           | `src/features/controls`   |
| `src/support.ts`          | `src/features/climbing`   |
| `src/wardrobe.ts`         | `src/features/climber`    |
| `src/wardrobe/cuffs.ts`   | `src/features/climber`    |
| `src/wardrobe/loft.ts`    | `src/features/climber`    |
| `src/wardrobe/shoes.ts`   | `src/features/climber`    |
| `src/wardrobe/weave.ts`   | `src/features/climber`    |

## Across features

World positions are metres, +Y up, +X right, +Z out of the cliff. Left hand, right hand, left foot and right foot keep that order. `tests/granite.ts` loads the production relief. `tools/` prepares optional assets and exercises real browser inputs; runtime assets are already in `public/`.
