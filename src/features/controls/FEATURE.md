# Controls

Choose and move a limb with the mouse, keyboard or controller, and pause for help.

All devices share the same steering state. Select without releasing, move, then commit or cancel. Stick selection needs a neutral crossing. A short cancel also undoes the last move; holding it lets go. Keep the screen clear outside active reaches, short hints, outcomes and the pause panel. Losing focus pauses the local player.

## Files

- `src/features/controls/gamepad.ts`: Map stick axes, button edges and holds to actions.
- `src/features/controls/index.ts`: Public entry points for other features and the pitch.
- `src/features/controls/input.ts`: Handle DOM input, action state, prompts and pause.
- `src/features/controls/style.css`: Style the viewport, prompts and pause overlay.
- `src/features/controls/tests/gamepad.test.ts`: Verify dead zones, selection, holds and reconnection.
- `src/features/controls/tests/input.test.ts`: Exercise the pause panel, visibility and sound via the DOM.
