# Feature map

Read [AGENTS.md](AGENTS.md) for the contract. Use `npm run graph` for dependencies and `npm run owner -- <path>` for a file.

## Features

| Feature                                          | What a user can do                                                                  | Also called                                                                                                                                                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [camera](src/features/camera/FEATURE.md)         | Follow the climb, turn the view, survey the route or fly freely.                    | lens, eye view, free camera, focus                                                                                                                                                                                                     |
| [climber](src/features/climber/FEATURE.md)       | Choose and dress your climber and see their fingers wrap the rock.                  | character, female climber, male climber, hands, outline, palms, clothes, wardrobe, jumper, sleeves, trousers, shoes, helmet, idle motion                                                                                               |
| [climbing](src/features/climbing/FEATURE.md)     | Steer hands and feet, balance weight, rest on the wall and recover from a fall.     | IK, reach, elbows, hips, knees, fatigue, wall rest, high step, leg drive, step up, crossover, dyno, wobble, breathing, gaze, recovery                                                                                                  |
| [controls](src/features/controls/FEATURE.md)     | Steer limbs, read holds, rest and choose a wall, start, climber and vegetation.     | gamepad, bindings, invite menu, dev menu, start position, character, outfit, hover, hold quality, yellow holds, grip assist, grab offset, fatigue bar, Rest button                                                                     |
| [partners](src/features/partners/FEATURE.md)     | Invite one friend to climb the same pitch on a shared rope.                         | co-op, multiplayer, Liveblocks                                                                                                                                                                                                         |
| [protection](src/features/protection/FEATURE.md) | Pass a cam between hands, place it, clip in, rest and recover the gear.             | rack, cleaning, harness, clip, rope rest, cam glow, handoff                                                                                                                                                                            |
| [rock](src/features/rock/FEATURE.md)             | Find edges, jam cracks and leave chalk as you climb the granite faces.              | Sunward Flake, Split Pillar, Copper Rift, Sundial Arête, Needle Gate, Switchback, Pale Glass, Black Book, Golden Seam, shelves, cracks, granite, jams, chalk dust, wedges, cam glow, diorite knobs, chimney, lichen, moss, grass, soil |
| [rope](src/features/rope/FEATURE.md)             | Feel the rope catch a fall and carry weight through clips to a partner.             | belay, brake, tension, anchor                                                                                                                                                                                                          |
| [scenery](src/features/scenery/FEATURE.md)       | See the valley below and change the time of day, sunlight and shadows on the pitch. | forest, lighting, exposure, golden hour, panic                                                                                                                                                                                         |
| [sound](src/features/sound/FEATURE.md)           | Hear grips, scrapes, rope catches and the changing sounds of the valley.            | Foley, mute, wind, heartbeat                                                                                                                                                                                                           |

## Composition

| Composition                   | Purpose                                                           |
| ----------------------------- | ----------------------------------------------------------------- |
| [pitch](src/pitch/FEATURE.md) | Launch the pitch and coordinate the player, simulation and world. |

## Shared code

| Shared                         | Purpose                                                                    |
| ------------------------------ | -------------------------------------------------------------------------- |
| [math](src/core/math.ts)       | Clamp, interpolate and smoothly ramp quantities across simulations.        |
| [rig](src/core/rig.ts)         | Exchange poses, limb order, grip and sound cues in world units.            |
| [texture](src/core/texture.ts) | Decode local textures with the correct orientation for meshes and atlases. |

## Across features

World positions are metres, +Y up, +X right, +Z out of the cliff. Left hand, right hand, left foot and right foot keep that order. `tests/granite.ts` loads the production relief. `tools/` prepares optional assets and exercises real browser inputs; runtime assets are already in `public/`.

For dropped frames, compare the real game with `npm run perf` and isolate the cost with `npm run profile`. See [performance checks](AGENTS.md#frame-performance).
