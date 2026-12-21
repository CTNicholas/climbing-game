# Controls

Choose and move a limb with the mouse, keyboard or controller, and pause for help.

All devices share the same steering state. Select without releasing, move, then commit or cancel. Stick selection needs a neutral crossing. Right click cancels or undoes the last move; a stationary hold lets go. Right drag instead turns the camera without either action. Space plus wheel selects a limb. Wheel alone and middle drag do nothing.

G places or clips, T rests or resumes and B cleans. D-pad up, down and left do the same. P, D-pad right or the pause button switches between climbing and flying. In free flight the controls affect the camera only. A lost focus clears held inputs. The pause panel hosts invitations, restart instructions and sound settings. Invitations use a copyable link with a manual selection fallback. Outside the panel show only brief feedback, active reaches and outcomes.

## Files

- `src/features/controls/gamepad.ts`: Map stick axes, button edges and holds to actions.
- `src/features/controls/index.ts`: Public entry points for other features and the pitch.
- `src/features/controls/input.ts`: Handle DOM input, action state, prompts and pause.
- `src/features/controls/style.css`: Style the viewport, prompts and pause overlay.
- `src/features/controls/team.ts`: Bind the invitation panel, link sharing, joining and local team feedback.
- `src/features/controls/tests/gamepad.test.ts`: Verify dead zones, selection, holds and reconnection.
- `src/features/controls/tests/input.test.ts`: Exercise the pause panel, visibility, sound, gear and camera via the DOM.
- `src/features/controls/tests/team.test.ts`: Check solo isolation, invitation links, clipboard fallback, guest status and leave.
