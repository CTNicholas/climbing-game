# Pitch

Launch the pitch and coordinate the player, simulation and world.

Advance the fixed step before drawing. Cap elapsed time after tab switches and discard the accumulator when pausing. Free flight freezes the local game while the input and camera keep updating. Keep sending the local pose at a reduced cadence during pause. A second avatar and the return rope appear only when needed. Pass the partner’s reported load to the local belay and block the occupied cam sites. The opt-in inspection surface reports observations only and cannot alter player or clock state.

Load the chosen granite face and its matching mineral maps alongside the hand and valley assets. As soon as the hand model is ready, prepare the avatar shaders, including both finger and shoe outlines, before enabling play. The anchor, camera, rope and both climbers use that face. Each reset applies the current starting position and team seat and clears the local gear, chalk and movement. Use one lighting clock for the sun, scenery and developer slider, independent of simulation time.

Send each landing to the sound and dust systems, with lingering chalk only for handholds. Pass a scored landing's hold quality to the local controls only. Send local slip risk to the light and audio mix and camera focus to the final render pass. Each avatar carries its own drawn and placed gear.

Apply the live outfit, eye view, hidden limb outlines and cam placement light only to the local seat. The granite and the local climber use the same set of available cracks so that the glow continues behind the climber without needing a second survey. A partner always renders in team colours, including after a seat change. If pause interrupts a hover or a cam draw, redraw once without either highlight before suspending solo rendering.

## Files

- `src/pitch/avatar.ts`: Assemble and update one climber, their clothing, rack and placed hardware.
- `src/pitch/open.ts`: Load a pitch; connect the clock, renderer, player and read-only inspection interface.
