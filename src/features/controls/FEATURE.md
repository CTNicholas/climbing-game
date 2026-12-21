# Controls

Steer limbs, pause for help and choose a wall and starting position.

All devices share the same steering state. Select without releasing, move, then commit or cancel. Stick selection needs a neutral crossing. Right click cancels or undoes the last move; a stationary hold lets go. Right drag instead turns the camera without either action. Space plus wheel selects a limb. Wheel alone and middle drag do nothing.

There is no aiming marker, grip label or quality indicator. Only deliberate selection shows a limb name. The hand or shoe follows the input and trails a fast pointer. Release a drag over reachable rock to finish the move at that spot. A separate click or gamepad grip confirms only an aim the limb has nearly reached. After release, watch the contact, dust and how the limb takes weight.

G or D-pad up draws a cam. Steer with the mouse, WASD or left stick; click, press G or use X / Square to set the piece. Cancel to return it. G or D-pad up clips an existing piece. T rests or resumes and B cleans; D-pad down and left do the same. P, D-pad right or the pause button switches between climbing and flying. Losing focus clears held inputs. The pause panel hosts invitations, restart instructions and sound settings. Invitations use a copyable link with a manual selection fallback.

F2 or backtick toggles the developer menu without pausing. `?dev` opens it directly. Adjust the local time in five-minute steps, restore golden hour or read the climber's breathing rate. The slider, face selector and radio buttons keep their native keyboard controls. Escape closes the panel before leaving free flight or cancelling an action.

Choose Sunward Flake or Split Pillar and one of six positions in the left/right grid. Only **Start here** applies the choice. On the same wall it restarts in place with the current light. Changing walls loads the selected face. R returns to the applied start. `?wall=pillar&start=upper-left` opens the upper left of Split Pillar; missing or unknown choices default to Sunward Flake and lower right. Invitations include the applied face and start but omit debugging options. Leave the rope team before changing either.

## Files

- `src/features/controls/developer.ts`: Bind the opt-in climb setup, clock, breathing readout and developer shortcuts.
- `src/features/controls/gamepad.ts`: Map stick axes, button edges and holds to actions.
- `src/features/controls/index.ts`: Public entry points for other features and the pitch.
- `src/features/controls/input.ts`: Handle DOM input, action state, prompts and pause.
- `src/features/controls/launch.ts`: Validate and apply the wall and starting position in the menu and URL.
- `src/features/controls/style.css`: Style the viewport, temporary prompts, developer panel and pause overlay.
- `src/features/controls/team.ts`: Bind the invitation panel, link sharing, joining and local team feedback.
- `src/features/controls/tests/gamepad.test.ts`: Verify dead zones, selection, holds and reconnection.
- `src/features/controls/tests/input.test.ts`: Exercise the pause panel, visibility, sound, gear and camera via the DOM.
- `src/features/controls/tests/team.test.ts`: Check invitation settings, setup locking, clipboard fallback, guest status and leave.
