# Feature map

Read [AGENTS.md](AGENTS.md) for the contract. Use `npm run graph` for dependencies and `npm run owner -- <path>` for a file.

## Features

| Feature                                          | What a user can do                                                                  | Also called                                                                                                                   |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [camera](src/features/camera/FEATURE.md)         | Follow the climb, turn the view, survey the route or fly freely.                    | lens, eye view, free camera, focus                                                                                            |
| [climber](src/features/climber/FEATURE.md)       | Dress your climber and see their fingers wrap the rock.                             | hands, outline, palms, clothes, wardrobe, jumper, sleeves, trousers, shoes, helmet, idle motion                               |
| [climbing](src/features/climbing/FEATURE.md)     | Steer hands and feet, balance weight and regain the wall after a fall.              | IK, reach, elbows, hips, knees, fatigue, high step, crossover, dyno, wobble, breathing, gaze, recovery                        |
| [controls](src/features/controls/FEATURE.md)     | Steer limbs, see hold quality, pause for help and choose a wall, start and outfit.  | gamepad, bindings, invite menu, dev menu, start position, outfit, hover, hold quality, yellow holds, grip assist, grab offset |
| [partners](src/features/partners/FEATURE.md)     | Invite one friend to climb the same pitch on a shared rope.                         | co-op, multiplayer, Liveblocks                                                                                                |
| [protection](src/features/protection/FEATURE.md) | Place removable cams, clip in, rest and recover the gear.                           | rack, cleaning, harness, clip, rope rest, cam glow                                                                            |
| [rock](src/features/rock/FEATURE.md)             | Read holds on three granite faces and leave chalk as you climb.                     | Sunward Flake, Split Pillar, Copper Rift, shelves, cracks, granite, jams, chalk dust, wedges, cam glow, diorite knobs         |
| [rope](src/features/rope/FEATURE.md)             | Feel the rope catch a fall and carry weight through clips to a partner.             | belay, brake, tension, anchor                                                                                                 |
| [scenery](src/features/scenery/FEATURE.md)       | See the valley below and change the time of day, sunlight and shadows on the pitch. | forest, lighting, exposure, golden hour, panic                                                                                |
| [sound](src/features/sound/FEATURE.md)           | Hear grips, scrapes, rope catches and the changing sounds of the valley.            | Foley, mute, wind, heartbeat                                                                                                  |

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
