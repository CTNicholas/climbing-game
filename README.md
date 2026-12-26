https://github.com/user-attachments/assets/332822eb-09d2-4945-876a-8e3535731e08

## Multiplayer climbing game (work in progress)

This demo shows you how to implement a multiplayer climbing game builder with [Liveblocks](https://liveblocks.io/).

### Set up

- Install all dependencies with `npm install`
- Create an account on [liveblocks.io](https://liveblocks.io/dashboard)
- Copy your **secret** key from the [dashboard](https://liveblocks.io/dashboard/apikeys)
- Create `.env.local` (or `.env`) at the root and add your **secret** key as `LIVEBLOCKS_SECRET_KEY`
- Run `npm run dev` and go to [http://localhost:5173](http://localhost:5173)

### Info

Lead up the wall from the anchor below you. The rope pays out as you climb. Keep a hand and a foot on the rock near the top, then press **G** or **D-pad up** to clip the summit piton with your other hand. The pitch ends when that hand reaches the carabiner.

Press **C** to face the wall squarely. The first suggested limb is the left foot. Hold **W** to lift it, add **D** to move towards the crack, then stop. The shoe should already be there before you click. Change direction at any point before committing. Read the rock and the limb itself: there are no hold labels or targeting rings.

After a hand or shoe grips, **one coral bar means poor, two yellow bars mean medium and three green bars mean good**. The bars fade within a second. Even on smooth stone, a flat palm or shoe can take a little weight. A palm can press against the rock but can't pull you in.

Aim for the lip itself. When you place a hand or foot, it can catch a better edge within 30 screen pixels. It must be visible, reachable and on the same piece of rock. A close yellow edge beats a separate green one farther away. A quick press can also catch an edge the fingers just passed. A hovering shoe tilts slightly towards a good foothold without moving the toe.

To match feet, place one toe on the other. Both shoes share the ledge if they fit, turning together when the ledge is off to one side. On a tiny foothold, the planted foot lifts as the new toe takes its place. Steer past the other shoe to cross legs instead.

The hips ease towards a hold just beyond the normal stance. For a high step, open the knee out to the side. The shoe can reach a little higher on the raised side of the hips. Bring that foot across the body and it dips below the harness. The shoe lifts to clear projecting rock as it moves sideways. In a wide, low stance the climber stands a little taller as both feet take weight. Reach across with a hand and the shoulders turn to make space; the moving hand arcs around the other grip.

If a lip is just out of reach, plant one shoe high on a solid edge and keep reaching up for about a second. With a secure supporting hand, the climber lifts the lower shoe and pushes up through the higher leg. Grip the lip, then find a new spot for the free foot. A quick reach leaves both shoes in place.

If a loaded limb starts shaking, shift your weight or find a better hold. A slipping hand or foot usually takes about 2.3 seconds to give way. The heartbeat and dimming edges warn you to recover. Two shoes can buy time to reach back to the wall. A lone shoe slips in under a second and a lone hand tires quickly under full weight. A deliberate drop is immediate.

- **WASD** steers the suggested hand or foot. **Tap Space** or **left-click** to place it, independent of cursor position. Keep holding **W** to start lifting the next limb as soon as the first takes weight. Let go during the landing to stop there.
- **Click a limb**, move the pointer and click to plant. The next limb lifts just clear of its hold. Keep moving and clicking to climb. Before you steer that next limb, **right-click or tap Left Shift** to lift the one you just placed instead.
- **Drag and release** for a single move, even if the limb is still catching up. If the target is too far away, the limb tries to plant on nearby rock. You can start the next drag while the first is landing.
- **Grab anywhere on a hand or shoe.** The fingertips or toe keep their original offset from the cursor whether you drag or click twice.
- **Hover over your climber** to reveal a warm outline where the body hides a hand or shoe. Grab the outline as you would a visible limb.
- **Space + scroll** overrides the suggestion. Or hold **Space** and tap **W / D** for left / right hand, **A / S** for left / right foot. Release Space before steering. Choosing alone doesn't release a hold.
- **Right-click or tap Left Shift** over a hand or foot to lift it straight off its hold. Away from the climber, either lifts the last placement. Move the pointer to adjust and tap Space or click to grip, or **tap either again** to return that limb to its previous hold. Escape keeps the newer hold. An ordinary reach still cancels in one tap. Hold the right button still for 0.6 seconds to let go, or press **X**.
- After a fall onto a clipped cam, reach back to the rock or reset. Without a clip, the attempt ends. Press **R** or controller **Back** to restart.
- Hold **E** to settle your weight onto your feet. Good footing lets tired limbs recover faster and can save a slipping stance. Poor footing only buys time. Move or let go to resume. This works without a clip and cannot stop a fall once you are off the wall.
- **Q** shakes out a hand in a balanced stance. **Shift + drag** shifts weight manually. Hold **F** to load the legs, then release to push.
- **Right-drag** or **IJKL** turns the camera. **C** recenters a turn, then toggles a straight-on view. Hold **Tab** to survey. **V** toggles eye view. The follow camera ignores small shifts of weight. Middle-click and plain scrolling have no camera action.
- **P** or **Free camera** in the pause panel freezes your climber and lets you fly. **WASD** moves, **Q/E** descends/ascends, **Shift** speeds up and dragging turns the view. **P** or **Esc** returns to the climb.
- **H** or **?** opens controls. **Esc** cancels an active reach or toggles pause. **M** toggles sound.

**F2** or **backtick** opens the developer menu. Pick a rock face and a starting position on the left or right at the bottom, middle or top, then press **Start here**. **R** returns to that start. The choice lives in the URL. The default is Copper Rift, lower right. Choose the setup before inviting a friend.

- **Copper Rift** (`?wall=rift`) has a leaning fin and two lines. From the right, step up twice and reach for the lip of the dark knob above your hands. From the left, start on the low stone bridge and work up the broken shelves. The rusty streaks mark water paths, not holds.
- **Sundial Arête** (`?wall=sundial`) has fewer good holds on either side of an overhanging prow.
- **Needle Gate** (`?wall=needle`) takes the right climber inside a narrowing chimney. Find the thin left crimp to reach the high exit. The other climber follows the raised west bank.
- **Switchback** (`?wall=switchback&start=middle-right`) starts here below a blank sweep of granite. Step down and right to find the way back up.
- **Pale Glass** (`?wall=glass`) is an open slab with very few green edges. Follow the offset crimps, using them again as footholds.
- **Black Book** (`?wall=book`) starts in an inside corner. Look diagonally left for small flakes that lead you out of it.
- **Golden Seam** (`?wall=seam`) follows a crack between pale grey and honey-coloured slabs. Cross the bare rock to the split and look for jams. Only the tighter sections take a cam.
- **Split Pillar** has a deep cleft and sharp-edged overlapping wedges. Try `?wall=pillar&start=upper-left` to start near the overhang.
- **Sunward Flake** (`?wall=sunward`) is the original slab with a curling flake and a horizontal cam slot.

Use **F2 → Character** to switch between **Woman** and **Man** without restarting. Both have the same reach, grip and gear. Your rope partner sees your choice and can choose independently.

Change **Top** and **Trousers** in the same menu to preview five tops and four trouser styles. Choose **Alpine knit** for the diamond pattern across the chest and upper back, cut to the curved sleeve seams. This tab remembers your character and clothes across restarts and wall changes. Clothing changes are local; your partner still sees you in team colours.

**Fatigue** in F2 shows how tired the most fatigued hand or foot is. Hold a foot off the wall to watch load build in the other leg, then rest on solid feet to see it fall. There is no fatigue meter in the climbing view.

Open **Vegetation** to set lichen, moss and grass independently for six areas on each face. Grass grows from soil caught on small ledges and in cracks. This tab remembers the settings for each wall; reset restores only the selected area.

Each face opens at golden hour (19:00). Move **Time of day** in five-minute steps, select **Golden hour** to reset the light, or check the climber's breathing rate. The setting is local and survives a restart on the same wall. Use **P** first to change the light on a frozen pose. Turn out toward the valley in free flight or eye view to bring the distant trees into focus.

On a standard gamepad, steer with the **left stick** and grip with **X / Square**. To choose a limb, hold **RB / R1** and tilt the **left stick** diagonally: up-left or up-right for hands, down-left or down-right for feet. Centre the stick before steering again. **B / Circle** cancels or undoes; hold to drop. **Y / Triangle** shakes out, **A / Cross** loads and pushes, **LB / L1** surveys and the **right stick** looks around. **Start** pauses and **Back** resets. Browser audio may need a click or key press.

The [on-wall control notes](docs/superpowers/specs/2026-12-21-live-climbing-design.md) link to the developer's explanation of limb selection and the published Cairn controls. The game uses its own reach, load, contact and cancellation logic.

### Cams and resting

Press **G** to draw one of five removable cams from the belt. A gold outline shows the open sections of crack that hand can reach. A fainter outline shows through your climber if they block the view. Aim with the mouse or **WASD**, then **click** or press **G** to place the cam. Right-click or tap Left Shift to cancel. Press **G** again to clip the rope through the carabiner. When the summit prompt appears, **G** clips the piton without using a cam.

Choose a hand before drawing, or pass a drawn cam using **Space + W** for left, **Space + D** for right, **Space + scroll** or **RB / R1 + stick**. The hands trade the load when the supporting grip is secure and within reach. Keep at least one shoe planted. Not every crack is deep enough or has room for the carabiner.

**T** sits back on a high clip. One palm stays on the wall while the other arm shakes out. The hands trade places on a longer rest. **T** again regains your holds. **B** retrieves a nearby unloaded cam.

On a controller use **D-pad up** to draw, the **left stick** to aim, **X / Square** to place and **up** to clip. **Down** rests or resumes, **left** retrieves a piece and **right** toggles free flight. In flight the sticks move and turn, up/down change altitude.

### Climb with a friend

Open **H → Invite a friend → Copy link**. The default team colours are green for the host and rust for the guest. The link puts the guest on the same wall, opposite the host's starting position. One rope runs from harness to harness through the clipped gear and lower station. Each end feels a portion of the other player's load. Both climbers can finish and restart independently.

Restart resets only your climb. Pausing or flying doesn't pause your friend. When a connected player switches tabs, their climber, gear and rope stay visible. If updates stop for a second, the rope stops pulling on their partner until fresh movement data arrives. **Leave team** frees the guest seat or, for the host, closes the invite.

If the game reports a solo server, start `npm run dev:local` and open the new address it prints. A tab still pointing at an old solo server cannot create a room.

- **Same computer:** open the link in a second browser window. A `localhost` or `127.0.0.1` link only works here.
- **Trusted local network:** after a build, run `PITCH_HOST=0.0.0.0 npm run preview:local`. Open the printed **Network** address yourself before creating the invite. Share the resulting link with one friend on that network. This exposes the preview to the LAN; stop the process when finished.
- **Hosted Liveblocks:** put `LIVEBLOCKS_SECRET_KEY=` followed by your secret in `.env.local` at the project root and restart `npm run dev` or `npm run preview`. An exported key takes priority. Leave it blank for local play with `npm run dev:local`. Never publish the key or use a `VITE_` prefix.
- **Over the internet:** use a reachable app origin with a server running the [room endpoint](src/features/partners/server.ts) at `/api/partners`. Supply `LIVEBLOCKS_SECRET_KEY` only to that server. The bundled seat store is ephemeral and single-process. Use shared transactional leases before running multiple server replicas; do not expose a Vite development server to the public internet.

The client imports Liveblocks only when creating or joining a team. Poses, tension and rope samples use transient presence. See [partners](src/features/partners/FEATURE.md) for the replaceable transport and disconnect rules.

### Generating pitches

Use Blender 5.3 in a separate background process. The generator reads the two CC0 displacement scans cached by the Split Pillar bake in `.work/scans/`. Players don't need Blender.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/pitches.py -- 136 137 138 --formation chimney --proof
```

Use `--formation` to try a `prow` (default), `corner`, `chimney`, `traverse`, `open` slab or `seam`. Each seed varies the relief and jointed solids. Compare `.work/pitches/<seed>/proof.webp` for the silhouette and `manifest.json` for the named solids, depths along each line and triangle count. The previews show the relief before the game's small holds and lighting.

To keep a piece, copy its full entry into the `pieces` object in an edits JSON file. Adjust the XYZ points and bevel in metres, add another named volume or set an unwanted piece to `null`. Re-run with a seed and `--edits path/to/edits.json --proof`. The surrounding pieces keep their own random streams. Keep an edits file outside the seed folder because re-baking replaces the manifest.

To reproduce the shipped formations, replace the arguments after `--` with the seed and its recipe. Let the recipe choose the formation:

- `911 --edits tools/sundial.json --proof`
- `509 --edits tools/needle.json --proof`
- `327 --edits tools/switchback.json --proof`
- `1237 --edits tools/glass.json --proof`
- `1357 --edits tools/book.json --proof`
- `1759 --formation seam --proof` for Golden Seam, shaped by hand in `tools/seam.py`

Each JSON recipe pairs with hand-shaped rock in the Python file of the same name. `tools/slab.py` holds the shared code for Pale Glass and Black Book, and `tools/massif.py` for Sundial Arête, Needle Gate and Switchback.

Use `--self-test` after `--` to check the generator. Generating alone never changes a playable wall. Run a separate command with, for example, `--install 509 --face needle` after `--` to install the selected pair in `public/stone/`. The installer checks the seed and both hashes. The destination defaults to `sundial`; the other choices are `needle`, `switchback`, `glass`, `book` and `seam`. Play both lines, check cam sites, then run `npm run check:all` and `npm run perf` before shipping a new bake.

### Checks and recordings

`npm run check` validates structure, formatting, lint, types and test counts. `npm run check:all` also builds and runs the browser suite against fresh, keyless local services. `npm run check:feature -- camera` scopes the fast checks. See [the project guide](AGENTS.md) and [feature map](FEATURE_MAP.md).

#### Tracking down dropped frames

- `npm run perf` exercises all nine production faces in Chrome at 1728 × 1080, DPR 2. Under `.work/perf/`, `performance.json` (Sunward Flake) and `performance-<face>.json` record startup, first drag, frame times, missed frames, resolution, draws and triangles in follow, drag, survey and eye views. `PERF_MIN_FPS=50 npm run perf` also fails below 50 fps or on a resolution drop.
- `npm run profile` builds a separate instrumented game with resolution pinned. `.work/profile/profile.txt` and `profile.json` break down the slow frames by main-thread work and compare paired renders with one cost removed at a time. A slow draw submission alone does not measure GPU time. Compare the paired render timings; don't add them up.
- Run one browser benchmark at a time. Set `EVIDENCE` to keep separate before and after reports. The first-drag measurement in `perf` includes browser automation; `profile` measures pointer-down to the first submitted drag frame.

The [rope team playtest](docs/rope-team-verification.md) covers automatic framing, granite contacts, cams, two solo finishes, shared load and disconnects. To capture the same images and input log locally, run `EVIDENCE=evidence/rope-team npm run check:all`.

#### Earlier motion checkpoint

The [motion clip](evidence/motion/shoulders.mp4) shows a [missed grip](evidence/motion/arm-turned.jpg), the return to the wall and a [high step](evidence/motion/arm-high-step.jpg). The shoulder settles back as the arm drops, and the wrist follows the forearm. Near the top of a step, the hips lift and tilt slightly. From the starting stance this adds about 3.8 cm to the left shoe's reach without lengthening the leg.

The archived playthrough below predates lead climbing. The current Chrome test uses scripted mouse and keyboard input at 1440 × 900 to check foot steering, a manual reset after an unprotected fall and a return to the wall after a cam catch.

The first ascent uses **Space** to choose each limb, mouse movement to steer and a click to grip. After an in-game reset, the second uses direct drag and release. Both require a final **G** to clip the summit piton after 32 placements.

[Playthrough with sound](evidence/motion/playthrough.mp4) · [Wrist and cuff](evidence/motion/arm-grip.jpg) · [Foot steering](evidence/motion/before-grip.jpg) · [Move 24](evidence/motion/move-24.jpg) · [First finish](evidence/motion/finish-1.jpg) · [Second finish](evidence/motion/finish-2.jpg) · [Input and result log](evidence/motion/playtest.json)

- `npm test` exercises steering, gamepad mapping, climbing, rope forces, audio and hand deformation. The hand checks load the shipped mesh, measure finger proportions, check that the cuffs stay open around moving wrists and compare the posed skin with the rock through an ascent. The pitch test repeats the climb at 30, 60 and 144 Hz display schedules.
- `node tools/valley/check.mjs` checks the terrain assets, camera clearance and default view.
- With a server running, `npm run playtest -- http://127.0.0.1:4173/` repeats the Sunward Flake checkpoint in a fresh Chrome page using mouse and keyboard. Use `CHROME_PATH` to select another Chromium executable. The default output is `.work/playtest/`. Add `--record` for a WebM of the canvas and game audio. Browser screenshots include the interface. The `?inspect` page exposes observations and screen projections only. The input choices in `tools/take.mjs` are not loaded by the game.

These are short, original climbing lines, not a reconstruction of a complete El Capitan route. The walls combine modelled holds and scanned surface detail. The 120 Hz simulation approximates joint constraints, grip, fatigue, body torque, rope slack and elastic arrest. Finger poses follow each hand's physical contact patch; a finger can bridge a crack, and soft tissue can intersect a sharp lip slightly. It is not a climbing safety model. See [pitch notes](docs/pitch.md) and [terrain provenance](docs/valley.md).

### Assets

- [Hand mesh and skin credits](public/hand/CREDITS.txt): a re-proportioned CC0 [WillItBlender hand](https://willitblender.dev/assets/1fda09d0-bcdd-4696-a555-aff3022443ea). The adapted photographic colour and relief maps use [Sciencia58's dorsal photograph](https://commons.wikimedia.org/wiki/File:Hand_male_1.jpg) and [Khunou S's palm photograph](https://commons.wikimedia.org/wiki/File:A_hand.jpg) and are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Granite: [Rock032](https://ambientcg.com/view?id=Rock032) from ambientCG, plus [Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05), [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry), [Rock Face 03](https://polyhaven.com/a/rock_face_03) and [Lichen Rock](https://polyhaven.com/a/lichen_rock) from Poly Haven, all CC0. Adapted displacement, colour, normal and roughness maps are combined with locally generated mineral grain. `node tools/stone.mjs --weather` rebuilds just the weathering and lichen texture.
- Split Pillar: `blender --background --factory-startup --python-exit-code 1 --python tools/pillar.py` rebuilds `public/stone/pillar.bin` with Blender 5.3. The bake uses the Marble Cliff 05 and Rock Face 03 displacement maps above, downloading them to `.work/scans/` on first use. Only Split Pillar loads the result.
- Copper Rift: `blender --background --factory-startup --python-exit-code 1 --python tools/rift.py` rebuilds `public/stone/rift.bin` and `public/stone/rift-weather.webp` from original geometry and the same two CC0 scans. The bake traces the outer surfaces and follows runoff downhill to place iron stains. A fal-generated study informed the silhouette and colour; no generated image is used as a playable surface.
- Background: modified Mapzen terrain tiles from USGS elevation data, with generated forest, river, shadows and surface colours. The game synthesizes its audio locally with Web Audio.

The finished assets are included. Optional source bakes (`node tools/hand.mjs`, `node tools/stone.mjs`, `node tools/valley/bake.mjs`) download their respective source materials if needed. They are not part of startup or the normal build.
