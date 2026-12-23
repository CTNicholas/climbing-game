# Controls

Steer limbs, see hold quality, pause for help and choose a wall, start and outfit.

All devices share the same steering state. Select without releasing, move, then commit or cancel. Tap Space to place the active hand or foot, just like a left click. The aim pauses on key-down and plants on release. Space plus WASD or the wheel selects a limb without placing it; key repeat never commits a second reach. Stick selection needs a neutral crossing. Wheel alone and middle drag do nothing.

Right-click or tap Left Shift over a planted hand or shoe to lift it just clear of the same point. Away from a limb, either lifts the last placement, even if it was still arriving. Steer from there without centring the fingers or toes on the cursor. Space or left-click sets it down; a second tap of either control returns that limb to its previous hold. Escape abandons the adjustment. Either tap cancels an ordinary live reach or a cam. Hold the right button still for 0.6 seconds to let go. Right-drag turns the view without lifting, undoing or dropping. Using Shift to lean, fly or modify another key never counts as a tap.

There is no aiming marker or grip label. Only deliberate selection shows a limb name. Each click, Space tap, drag release or gamepad grip fixes one target, even if the limb is still catching up. Keep WASD held to steer the next suggested limb as soon as the first lands. Release the keys during landing to stop. On rock beyond reach the limb tries to plant where it can touch the wall. Releasing off the wall lets that limb hang.

A mouse click confirming a new hold offers the next limb once all four contacts are secure. It lifts straight out from its own hold and plants on the next click. Until the pointer moves more than three pixels or you steer it, right-click or Left Shift puts the suggestion back and lifts the limb you just placed. Once you steer the suggestion, either tap cancels that new reach alone. Explicit selection overrides the suggestion. A drag released on the rock, a regrip in place or reaching the belay leaves the other limbs planted.

Hover over your climber with a free pointer and an outline of hidden fingers and shoes fades in over 0.18 seconds. Pick or drag a hand or foot through the body just like an exposed one. The outline leaves with the pointer and is off during selection, dragging, pause, rope rest, survey, free flight and eye view. The camera checks the sight line to each palm and shoe against the posed body first so clearly exposed limbs need no extra draws.

Press anywhere on a hand or shoe and the fingertips or toe keep their original screen offset from the pointer. This works both when dragging and when clicking once to select and again to place. Choosing with Space or aiming a cam uses the cursor itself.

At placement only, the fingers can catch a lip within three screen pixels and two centimetres of the aim. The nearest good grip takes priority. If none is available, a poor grip can catch the nearest medium edge in the same area. If both checks miss, a poor aim just above a good lip can settle down onto it by up to five screen pixels and 2.5 cm. Only reachable, visible rock counts. This extra margin never draws the fingers up to a hold or onto a medium edge.

If the fingers just passed a good or medium edge, a quick click, Space tap or release can catch it on the way past. Pause to plant at the new aim. When either limb crosses the underside of a projecting lip it aims for the nearby exposed rim. If no rim is close, use the front of the rock at the hit. A visible undercut is not open air.

Drag a second limb while the first is still landing and the next reach starts as soon as the first finishes. The second release counts even if it happens before the first landing. Escape clears a queued reach.

Once a hand or shoe takes a new hold, three small bars appear beside it. One filled coral bar means poor, two filled yellow bars mean medium and three filled mint bars mean good. Even a palm or shoe pressing on smooth stone gets one bar. The marks track the contact as the camera turns and fade away within 0.9 seconds. A new reach clears them, except when continuing with clicks or held WASD: the grade stays readable for just under half a second as the next limb moves. Loss of contact, reset, pause or free flight clears them. Cancelled moves, undo and the other climber's moves show no marks.

G or D-pad up draws a cam. Steer with the mouse, WASD or left stick; click, press G or use X / Square to set the piece. Cancel to return it. G or D-pad up clips an existing piece. T rests or resumes and B cleans; D-pad down and left do the same. P, D-pad right or the pause button switches between climbing and flying. Losing focus clears held inputs. The pause panel hosts invitations, restart instructions and sound settings. Invitations use a copyable link with a manual selection fallback.

F2 or backtick toggles the developer menu without pausing. `?dev` opens it directly. Adjust the local time in five-minute steps, restore golden hour or read the climber's breathing rate. The slider, selectors and radio buttons keep their native keyboard controls. Escape closes the panel before leaving free flight or cancelling an action.

**Top** and **Trousers** change your local outfit immediately, including on a frozen pose and while paired. They do not require **Start here**. A restart keeps both choices; where session storage is available the same tab remembers them on reload or when changing walls. Unknown styles fall back independently to team wool or indigo twill. The team message uses the selected top. Invites never carry these preferences.

Copper Rift opens at the lower right by default. Missing or unknown wall names choose Copper Rift; an invalid start chooses lower right. Choose any of the three faces and one of six positions in the left/right grid. Only **Start here** applies the choice. On the same wall it restarts in place with the current light. Changing walls loads the selected face. R returns to the applied start. `?wall=pillar&start=upper-left` opens the upper left of Split Pillar and `?wall=sunward` opens the original slab. Invitations always name the applied face, even `?wall=rift`, and preserve the start without debugging options. Leave the rope team before changing either.

## Files

- `src/features/controls/developer.ts`: Bind the opt-in climb setup, clock, breathing readout and developer shortcuts.
- `src/features/controls/fingertips.ts`: Sample the visible stone closest to the screen aim within a fingertip's width.
- `src/features/controls/gamepad.ts`: Map stick axes, button edges and holds to actions.
- `src/features/controls/hold-marks.ts`: Position and fade the local hold quality strokes beside a planted hand or shoe.
- `src/features/controls/hover.ts`: Test pointer hits and possible hand and shoe occlusion against the local pose without scanning garment triangles.
- `src/features/controls/index.ts`: Public entry points for other features and the pitch.
- `src/features/controls/input.ts`: Handle DOM input, action state, prompts and pause.
- `src/features/controls/launch.ts`: Validate and apply the wall and starting position in the menu and URL.
- `src/features/controls/outfit.ts`: Bind the two live garment selectors to validated per-tab preferences.
- `src/features/controls/style.css`: Style the viewport, temporary prompts, developer panel and pause overlay.
- `src/features/controls/team.ts`: Bind the invitation panel, link sharing, joining and local team feedback.
- `src/features/controls/tests/gamepad.test.ts`: Verify dead zones, selection, holds and reconnection.
- `src/features/controls/tests/input.test.ts`: Exercise held directions, Space taps and chords, off-centre grabs, hover, adjustments, grip catches, shoe targeting, releases, feedback, pause, visibility, sound, gear and camera via the DOM.
- `src/features/controls/tests/outfit.test.ts`: Check saved and unavailable clothing choices with and without storage access.
- `src/features/controls/tests/team.test.ts`: Check invitation settings, setup locking, local clothing, clipboard fallback, guest status and leave.
