# Above the Merced

**Sunward Flake** is a short, single-player climbing problem on an exposed granite face. Get both hands onto the upper break beside the anchor, keep at least one foot on, and settle your weight. The finish is about three metres above the starting grips.

## Run

Use a current Node.js release (22.13+ or 24+) and a desktop browser with WebGL 2 and hardware acceleration. From the project root, run `npm ci` once and then `npm run dev`. Open the local address Vite prints, normally http://127.0.0.1:5173/. Click or press a key to enable game sound. The game loads its assets locally. Opening `index.html` directly from disk won't work.

`npm run build` creates `dist/`. `npm run preview` serves it. To play the saved version independently of changes to the source, stop any other preview for this project and run `npm run preview -- --outDir builds/natural-motion`. The previous motion is preserved in `builds/live-reach` and the older controls in `builds/sunward-flake`. Each build is standalone; serve it at the root of an HTTP origin.

## First moves

Press **C** to face the wall squarely. The first suggested limb is the left foot. Hold **W** to lift it, add **D** to move towards the crack, then stop. The shoe should already be there before you click. A solid dot means good purchase, a hollow ring is marginal, and a cross marks an unreachable or poor patch. Changing direction still works until you commit.

- **WASD** steers the suggested hand or foot. **Left click** grips at the current reach, independent of cursor position. Or **drag a limb** and release, or click it once, move the pointer and click again.
- **Space + scroll** overrides the suggestion. Or hold **Space** and tap **W / D** for left / right hand, **A / S** for left / right foot. Release Space before steering. Choosing alone doesn't release a hold.
- **Right click** cancels an active reach or undoes the last placement. Hold it for 0.6 seconds to let go, or press **X**. Re-grip from the rope or press **R** to reset.
- **Q** shakes out a hand in a balanced stance. **Arrow keys** or **Shift + drag** shift weight. Hold **F** to load the legs, then release to push.
- Hold **Tab** to survey. **V** toggles eye view. Drag the wall or right-drag to look around. Scroll to zoom. **Option / Alt + drag** pans in third person.
- **H** or **?** opens controls. **Esc** cancels an active reach or toggles pause. **M** toggles sound.

On a standard gamepad, steer with the **left stick** and grip with **X / Square**. To choose a limb, hold **RB / R1** and tilt the **left stick** diagonally: up-left or up-right for hands, down-left or down-right for feet. Centre the stick before steering again. **B / Circle** cancels or undoes; hold to drop. **Y / Triangle** shakes out, **A / Cross** loads and pushes, **LB / L1** surveys and the **right stick** looks around. **Start** pauses and **Back** resets. Browser audio may need a click or key press.

The [on-wall control notes](docs/superpowers/specs/2026-12-21-live-climbing-design.md) link to the developer's explanation of limb selection and the published Cairn controls. The game uses its own reach, load, contact and cancellation logic.

## Checks and recordings

The [motion clip](evidence/motion/shoulders.mp4) shows a [missed grip](evidence/motion/arm-turned.jpg), the return to the wall and a [high step](evidence/motion/arm-high-step.jpg). The shoulder settles back as the arm drops, and the wrist follows the forearm. Near the top of a step, the hips lift and tilt slightly. From the starting stance this adds about 3.8 cm to the left shoe's reach without lengthening the leg.

The full playthrough uses scripted mouse and keyboard input in Chrome at 1440 × 900. Before clicking to grip, **W** lifted the left shoe 21.5 cm and **S** reversed it. A right click returned it to its original hold. In a separate test the rope caught the climber after a 1.21 m drop, and the right hand regained a hold without resetting.

The first ascent used **Space** to choose each limb, mouse movement to steer and a click to grip. After an in-game reset, the second used direct drag and release. Both finished with 32 placements and zero falls. The video ends at the first finish; the log covers both.

[Playthrough with sound](evidence/motion/playthrough.mp4) · [Wrist and cuff](evidence/motion/arm-grip.jpg) · [Foot steering](evidence/motion/before-grip.jpg) · [Move 24](evidence/motion/move-24.jpg) · [First finish](evidence/motion/finish-1.jpg) · [Second finish](evidence/motion/finish-2.jpg) · [Input and result log](evidence/motion/playtest.json)

- `npm test` exercises steering, gamepad mapping, climbing, rope forces, audio and hand deformation. The hand checks load the shipped mesh, measure finger proportions, check that the cuffs stay open around moving wrists and compare the posed skin with the rock through an ascent. The pitch test repeats the climb at 30, 60 and 144 Hz display schedules.
- `node tools/valley/check.mjs` checks the terrain assets, camera clearance and default view.
- With a server running, `npm run playtest -- http://127.0.0.1:4173/` drives a fresh Chrome page using mouse and keyboard. Use `CHROME_PATH` to select another Chromium executable. The default output is `.work/playtest/`. Add `--record` for a WebM of the canvas and game audio. Browser screenshots include the interface. The `?inspect` page exposes observations and screen projections only. The input choices in `tools/take.mjs` are not loaded by the game.

This is one playable pitch, not a reconstruction of a complete El Capitan route. The wall and holds are synthetic. The 120 Hz simulation approximates joint constraints, grip, fatigue, body torque, rope slack and elastic arrest. Finger poses follow each hand's physical contact patch; a finger can bridge a crack, and soft tissue can intersect a sharp lip slightly. It is not a climbing safety model. See [pitch notes](docs/pitch.md) and [terrain provenance](docs/valley.md).

## Assets

- [Hand mesh and skin credits](public/hand/CREDITS.txt): a re-proportioned CC0 [WillItBlender hand](https://willitblender.dev/assets/1fda09d0-bcdd-4696-a555-aff3022443ea). The adapted photographic colour and relief maps use [Sciencia58's dorsal photograph](https://commons.wikimedia.org/wiki/File:Hand_male_1.jpg) and [Khunou S's palm photograph](https://commons.wikimedia.org/wiki/File:A_hand.jpg) and are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Granite: [Rock032](https://ambientcg.com/view?id=Rock032) from ambientCG, and [Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05) and [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry) from Poly Haven, all CC0. Adapted displacement, colour, normal and roughness maps are combined with locally generated mineral grain.
- Background: modified Mapzen terrain tiles from USGS elevation data, with generated forest, river, shadows and surface colours. The game synthesizes its audio locally with Web Audio.

The finished assets are included. Optional source bakes (`node tools/hand.mjs`, `node tools/stone.mjs`, `node tools/valley/bake.mjs`) download their respective source materials if needed. They are not part of startup or the normal build.
