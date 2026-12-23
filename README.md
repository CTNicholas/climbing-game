# Above the Merced

Climb **Copper Rift** solo or with a friend. Get both hands onto the upper break beside the anchor, keep at least one foot on, and settle your weight. The finish is about three metres above the lowest starting grips.

## Run

Use Node 24+, a desktop browser with WebGL 2 and hardware acceleration, and Bun 1.3+ for local co-op. Run `npm ci` once. **`npm run dev:local`** starts the game and a private local Liveblocks server without keys. Open the address Vite prints. Use `npm run dev` for solo play without Bun, normally at http://127.0.0.1:5173/. Click or press a key to enable sound. The game loads assets locally. Opening `index.html` from disk won't work.

`npm run build` creates `dist/`. `npm run preview:local` serves that build with local multiplayer. `npm run preview` serves it without starting local Liveblocks. Set `PORT` to pin the local runner's address. Saved local checkpoints under `builds/` are independent of source edits: `npm run preview -- --outDir builds/rope-team` or substitute `natural-motion`, `live-reach` or `sunward-flake`. Static files alone support solo play.

## First moves

Press **C** to face the wall squarely. The first suggested limb is the left foot. Hold **W** to lift it, add **D** to move towards the crack, then stop. The shoe should already be there before you click. Change direction at any point before committing. Read the rock and the limb itself: there are no hold labels or targeting rings.

After a hand or shoe grips, **three empty bars mean poor, two yellow bars mean medium and three green bars mean good**. They fade away within a second. Aim for the lip itself. When you release a hand just short, the fingers can catch a good edge within three screen pixels and two centimetres. If there’s no good edge that close, a poor grip can catch a medium one. A catch can stir a faint puff of chalk; a brush sends a few grains downwards. On blank stone the hand rests palm-flat or the shoe presses against the wall. Neither takes weight or shows a grade.

For a high step, open the knee out to the side. The shoe can reach a little higher on the raised side of the hips. Bring that foot across the body and it dips below the harness. The shoe lifts to clear projecting rock as it moves sideways. In a wide, low stance the climber stands a little taller as both feet take weight.

If a loaded limb starts shaking, shift your weight or find a better hold. A slipping hand or foot takes about 2.3 seconds to give way. When you hear the heartbeat and the edges of the view start to dim, you still have about two seconds to recover. Even with both hands off, you can reach back to the wall while your feet are planted. A deliberate drop is immediate.

- **WASD** steers the suggested hand or foot. **Left click** confirms the current reach, independent of cursor position. Or **drag a limb** and release, or click it once, move the pointer and click again. One release is enough, even if the limb is still catching up. If the target is too far away, the limb tries to rest on nearby rock. You can start the next drag while the first is landing.
- **Grab anywhere on a hand or shoe.** The fingertips or toe keep their original offset from the cursor whether you drag or click twice.
- **Hover over your climber** to reveal a warm outline where the body hides a hand or shoe. Grab the outline as you would a visible limb.
- **Space + scroll** overrides the suggestion. Or hold **Space** and tap **W / D** for left / right hand, **A / S** for left / right foot. Release Space before steering. Choosing alone doesn't release a hold.
- **Right-click** after placing a hand to lift it just off the rock. Move the pointer to adjust and left-click to grip, or right-click again to return to the previous hold. You can also right-click a specific hand. An ordinary reach or a foot placement still cancels or undoes in one click. Hold still on the right button for 0.6 seconds to let go, or press **X**. Re-grip from the rope or press **R** to reset.
- **Q** shakes out a hand in a balanced stance. **Arrow keys** or **Shift + drag** shift weight. Hold **F** to load the legs, then release to push.
- **Right-drag** or **IJKL** turns the camera. **C** recenters a turn, then toggles a straight-on view. Hold **Tab** to survey. **V** toggles eye view. The follow camera ignores small shifts of weight. Middle-click and plain scrolling have no camera action.
- **P** or **Free camera** in the pause panel freezes your climber and lets you fly. **WASD** moves, **Q/E** descends/ascends, **Shift** speeds up and dragging turns the view. **P** or **Esc** returns to the climb.
- **H** or **?** opens controls. **Esc** cancels an active reach or toggles pause. **M** toggles sound.

**F2** or **backtick** opens the developer menu. Pick a rock face and a starting position on the left or right at the bottom, middle or top, then press **Start here**. **R** returns to that start. The choice lives in the URL. The default is Copper Rift, lower right. Choose the setup before inviting a friend.

- **Copper Rift** (`?wall=rift`) has a leaning fin and two lines. From the right, step up twice and reach for the lip of the dark knob above your hands. From the left, start on the low stone bridge and work up the broken shelves. The rusty streaks mark water paths, not holds.
- **Split Pillar** has a deep cleft and sharp-edged overlapping wedges. Try `?wall=pillar&start=upper-left` to start near the overhang.
- **Sunward Flake** (`?wall=sunward`) is the original slab with a curling flake and a horizontal cam slot.

Change **Top** and **Trousers** in the same menu to preview five tops and four trouser styles without restarting. Choose **Alpine knit** for the diamond pattern across the chest and upper back, cut to the curved sleeve seams. Your choices stay in this tab when you restart or switch faces. They do not change your partner's view.

Each face opens at golden hour (19:00). Move **Time of day** in five-minute steps, select **Golden hour** to reset the light, or check the climber's breathing rate. The setting is local and survives a restart on the same wall. Use **P** first to change the light on a frozen pose. Turn out toward the valley in free flight or eye view to bring the distant trees into focus.

On a standard gamepad, steer with the **left stick** and grip with **X / Square**. To choose a limb, hold **RB / R1** and tilt the **left stick** diagonally: up-left or up-right for hands, down-left or down-right for feet. Centre the stick before steering again. **B / Circle** cancels or undoes; hold to drop. **Y / Triangle** shakes out, **A / Cross** loads and pushes, **LB / L1** surveys and the **right stick** looks around. **Start** pauses and **Back** resets. Browser audio may need a click or key press.

The [on-wall control notes](docs/superpowers/specs/2026-12-21-live-climbing-design.md) link to the developer's explanation of limb selection and the published Cairn controls. The game uses its own reach, load, contact and cancellation logic.

## Cams and resting

Press **G** to draw one of five removable cams from the belt. A gold outline shows the open sections of crack that hand can reach. A fainter outline shows through your climber if they block the view. Aim with the mouse or **WASD**, then **click** or press **G** to place the cam. Right-click to cancel. Press **G** again to clip the rope through the carabiner.

If the crack you want is on the other side, select a hand before drawing: **Space + W** for left or **Space + D** for right. Release Space, then press **G**. Not every crack is deep enough or has room for the carabiner.

**T** sits back on a high clip. One palm stays on the wall while the other arm shakes out. The hands trade places on a longer rest. **T** again regains your holds. **B** retrieves a nearby unloaded cam.

On a controller use **D-pad up** to draw, the **left stick** to aim, **X / Square** to place and **up** to clip. **Down** rests or resumes, **left** retrieves a piece and **right** toggles free flight. In flight the sticks move and turn, up/down change altitude.

## Climb with a friend

Open **H → Invite a friend → Copy link**. The default team colours are green for the host and rust for the guest. The link puts the guest on the same wall, opposite the host's starting position. One rope runs from harness to harness through the clipped gear and upper station. Each end feels a portion of the other player's load.

Restart resets only your climb. Pausing or flying doesn't pause your friend. When a connected player switches tabs, their climber, gear and rope stay visible. If updates stop for a second, the rope stops pulling on their partner until fresh movement data arrives. **Leave team** frees the guest seat or, for the host, closes the invite.

If the game reports a solo server, start `npm run dev:local` and open the new address it prints. A tab still pointing at an old solo server cannot create a room.

- **Same computer:** open the link in a second browser window. A `localhost` or `127.0.0.1` link only works here.
- **Trusted local network:** after a build, run `PITCH_HOST=0.0.0.0 npm run preview:local`. Open the printed **Network** address yourself before creating the invite. Share the resulting link with one friend on that network. This exposes the preview to the LAN; stop the process when finished.
- **Hosted Liveblocks:** put `LIVEBLOCKS_SECRET_KEY=` followed by your secret in `.env.local` at the project root and restart `npm run dev` or `npm run preview`. An exported key takes priority. Leave it blank for local play with `npm run dev:local`. Never publish the key or use a `VITE_` prefix.
- **Over the internet:** use a reachable app origin with a server running the [room endpoint](src/features/partners/server.ts) at `/api/partners`. Supply `LIVEBLOCKS_SECRET_KEY` only to that server. The bundled seat store is ephemeral and single-process. Use shared transactional leases before running multiple server replicas; do not expose a Vite development server to the public internet.

The client imports Liveblocks only when creating or joining a team. Poses, tension and rope samples use transient presence. See [partners](src/features/partners/FEATURE.md) for the replaceable transport and disconnect rules.

## Checks and recordings

`npm run check` validates structure, formatting, lint, types and test counts. `npm run check:all` also builds and runs the browser suite against fresh, keyless local services. `npm run check:feature -- camera` scopes the fast checks. See [the project guide](AGENTS.md) and [feature map](FEATURE_MAP.md).

### Tracking down dropped frames

- `npm run perf` exercises all three production faces in Chrome at 1728 × 1080, DPR 2. Under `.work/perf/`, `performance.json`, `performance-pillar.json` and `performance-rift.json` record startup, first drag, frame times, missed frames, resolution, draws and triangles in follow, drag, survey and eye views. `PERF_MIN_FPS=50 npm run perf` also fails below 50 fps or on a resolution drop.
- `npm run profile` builds a separate instrumented game with resolution pinned. `.work/profile/profile.txt` and `profile.json` break down the slow frames by main-thread work and compare paired renders with one cost removed at a time. A slow draw submission alone does not measure GPU time. Compare the paired render timings; don't add them up.
- Run one browser benchmark at a time. Set `EVIDENCE` to keep separate before and after reports. The first-drag measurement in `perf` includes browser automation; `profile` measures pointer-down to the first submitted drag frame.

The [rope team playtest](docs/rope-team-verification.md) covers automatic framing, granite contacts, cams, two solo finishes, shared load and disconnects. To capture the same images and input log locally, run `EVIDENCE=evidence/rope-team npm run check:all`.

### Earlier motion checkpoint

The [motion clip](evidence/motion/shoulders.mp4) shows a [missed grip](evidence/motion/arm-turned.jpg), the return to the wall and a [high step](evidence/motion/arm-high-step.jpg). The shoulder settles back as the arm drops, and the wrist follows the forearm. Near the top of a step, the hips lift and tilt slightly. From the starting stance this adds about 3.8 cm to the left shoe's reach without lengthening the leg.

The full playthrough uses scripted mouse and keyboard input in Chrome at 1440 × 900. Before clicking to grip, **W** lifted the left shoe 21.5 cm and **S** reversed it. A right click returned it to its original hold. In a separate test the rope caught the climber after a 1.21 m drop, and the right hand regained a hold without resetting.

The first ascent used **Space** to choose each limb, mouse movement to steer and a click to grip. After an in-game reset, the second used direct drag and release. Both finished with 32 placements and zero falls. The video ends at the first finish; the log covers both.

[Playthrough with sound](evidence/motion/playthrough.mp4) · [Wrist and cuff](evidence/motion/arm-grip.jpg) · [Foot steering](evidence/motion/before-grip.jpg) · [Move 24](evidence/motion/move-24.jpg) · [First finish](evidence/motion/finish-1.jpg) · [Second finish](evidence/motion/finish-2.jpg) · [Input and result log](evidence/motion/playtest.json)

- `npm test` exercises steering, gamepad mapping, climbing, rope forces, audio and hand deformation. The hand checks load the shipped mesh, measure finger proportions, check that the cuffs stay open around moving wrists and compare the posed skin with the rock through an ascent. The pitch test repeats the climb at 30, 60 and 144 Hz display schedules.
- `node tools/valley/check.mjs` checks the terrain assets, camera clearance and default view.
- With a server running, `npm run playtest -- http://127.0.0.1:4173/` repeats the Sunward Flake checkpoint in a fresh Chrome page using mouse and keyboard. Use `CHROME_PATH` to select another Chromium executable. The default output is `.work/playtest/`. Add `--record` for a WebM of the canvas and game audio. Browser screenshots include the interface. The `?inspect` page exposes observations and screen projections only. The input choices in `tools/take.mjs` are not loaded by the game.

These are short, original climbing lines, not a reconstruction of a complete El Capitan route. The walls combine modelled holds and scanned surface detail. The 120 Hz simulation approximates joint constraints, grip, fatigue, body torque, rope slack and elastic arrest. Finger poses follow each hand's physical contact patch; a finger can bridge a crack, and soft tissue can intersect a sharp lip slightly. It is not a climbing safety model. See [pitch notes](docs/pitch.md) and [terrain provenance](docs/valley.md).

## Assets

- [Hand mesh and skin credits](public/hand/CREDITS.txt): a re-proportioned CC0 [WillItBlender hand](https://willitblender.dev/assets/1fda09d0-bcdd-4696-a555-aff3022443ea). The adapted photographic colour and relief maps use [Sciencia58's dorsal photograph](https://commons.wikimedia.org/wiki/File:Hand_male_1.jpg) and [Khunou S's palm photograph](https://commons.wikimedia.org/wiki/File:A_hand.jpg) and are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Granite: [Rock032](https://ambientcg.com/view?id=Rock032) from ambientCG, plus [Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05), [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry), [Rock Face 03](https://polyhaven.com/a/rock_face_03) and [Lichen Rock](https://polyhaven.com/a/lichen_rock) from Poly Haven, all CC0. Adapted displacement, colour, normal and roughness maps are combined with locally generated mineral grain. `node tools/stone.mjs --weather` rebuilds just the weathering and lichen texture.
- Split Pillar: `blender --background --factory-startup --python-exit-code 1 --python tools/pillar.py` rebuilds `public/stone/pillar.bin` with Blender 5.3. The bake uses the Marble Cliff 05 and Rock Face 03 displacement maps above, downloading them to `.work/scans/` on first use. Only Split Pillar loads the result.
- Copper Rift: `blender --background --factory-startup --python-exit-code 1 --python tools/rift.py` rebuilds `public/stone/rift.bin` and `public/stone/rift-weather.webp` from original geometry and the same two CC0 scans. The bake traces the outer surfaces and follows runoff downhill to place iron stains. A fal-generated study informed the silhouette and colour; no generated image is used as a playable surface.
- Background: modified Mapzen terrain tiles from USGS elevation data, with generated forest, river, shadows and surface colours. The game synthesizes its audio locally with Web Audio.

The finished assets are included. Optional source bakes (`node tools/hand.mjs`, `node tools/stone.mjs`, `node tools/valley/bake.mjs`) download their respective source materials if needed. They are not part of startup or the normal build.
