# Controls

Choose and move a limb with the mouse, keyboard or controller, and pause for help.

All devices share the same steering state. Select without releasing, move, then commit or cancel. Stick selection needs a neutral crossing. Right click cancels or undoes the last move; a stationary hold lets go. Right drag instead turns the camera without either action. Space plus wheel selects a limb. Wheel alone and middle drag do nothing.

There is no aiming marker, grip label or quality indicator. Only deliberate selection shows a limb name. The hand or shoe itself follows the input. After release, watch the contact, dust and how the limb takes weight.

G or D-pad up draws a cam. Steer with the mouse, WASD or left stick; click, press G or use X / Square to set the piece. Cancel to return it. G or D-pad up clips an existing piece. T rests or resumes and B cleans; D-pad down and left do the same. P, D-pad right or the pause button switches between climbing and flying. Losing focus clears held inputs. The pause panel hosts invitations, restart instructions and sound settings. Invitations use a copyable link with a manual selection fallback.

F2 or backtick toggles the developer menu without pausing. `?dev` opens it directly. Adjust the local time in five-minute steps, restore golden hour or read the climber's breathing rate. The slider keeps its native arrow-key controls. Escape closes the panel before leaving free flight or cancelling an action.

## Files

- `src/features/controls/developer.ts`: Bind the opt-in clock, breathing readout and developer shortcuts.
- `src/features/controls/gamepad.ts`: Map stick axes, button edges and holds to actions.
- `src/features/controls/index.ts`: Public entry points for other features and the pitch.
- `src/features/controls/input.ts`: Handle DOM input, action state, prompts and pause.
- `src/features/controls/style.css`: Style the viewport, temporary prompts, developer panel and pause overlay.
- `src/features/controls/team.ts`: Bind the invitation panel, link sharing, joining and local team feedback.
- `src/features/controls/tests/gamepad.test.ts`: Verify dead zones, selection, holds and reconnection.
- `src/features/controls/tests/input.test.ts`: Exercise the pause panel, visibility, sound, gear and camera via the DOM.
- `src/features/controls/tests/team.test.ts`: Check solo isolation, invitation links, clipboard fallback, guest status and leave.
