# Pitch

Launch the pitch and coordinate the player, simulation and world.

Advance the fixed step before drawing. Cap elapsed time after tab switches and discard the accumulator when pausing. Free flight freezes the local game while the input and camera keep updating. Keep sending the local pose at a reduced cadence during pause. A second avatar and the return rope appear only when needed. Pass the partner’s reported load to the local belay and block the occupied cam sites. The opt-in inspection surface reports observations only and cannot alter player or clock state.

Load the chosen granite face and its matching mineral maps alongside the hand and valley assets. As soon as the hand model is ready, prepare the avatar shaders, including both finger and shoe outlines, before enabling play. Both strands use the same lower anchor and summit pitons fitted to that face. Each reset applies the current starting position and team seat and clears the local gear, chalk, finish clip and movement. Use one lighting clock for the sun, scenery and developer slider, independent of simulation time.

Bind the current face's vegetation settings to the local stone. Neither those settings nor the fatigue meter change the partner's view. Inspection distinguishes an on-wall rest (`relaxing`) from sitting on the rope (`status` of `resting`) and reports each limb's fatigue. It reports the clip positions (`pitons`) and whether a fall requires a manual restart (`needsReset`).

Send each landing to the sound and dust systems, with lingering chalk only for handholds. Pass a scored landing's hold quality to the local controls only. Send local slip risk to the light and audio mix and camera focus to the final render pass. Each avatar carries its own drawn and placed gear.

Apply the live outfit, eye view, hidden limb outlines and cam placement light only to the local seat. The granite and the local climber use the same set of available cracks so that the glow continues behind the climber without needing a second survey. A partner always renders in team colours, including after a seat change. If pause interrupts a hover or a cam draw, redraw once without either highlight before suspending solo rendering.

Unlike clothing, the character belongs to both seats. Fit the local choice and the partner's reported one to the head and clothes before each pose, so a change shows whole on the next frame. Fit and prepare both characters while loading, the saved one last, so neither the first frame nor a first switch stops to build a head or compile its materials. Send the local choice with every pose, including the slower ones during pause and free flight. Inspection reports the character each climber was last drawn with, as `character` and `remote.character`.

## Files

- `src/pitch/avatar.ts`: Assemble and update one climber, their character, clothing, rack and placed hardware.
- `src/pitch/open.ts`: Load a pitch; connect the clock, renderer, player and read-only inspection interface.
- `src/pitch/tests/avatar.test.ts`: Check that either seat fits its own character to the head and clothes on the frame it is chosen, and that a saved one is ready before the first frame.
