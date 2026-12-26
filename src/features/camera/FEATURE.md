# Camera

Follow the climb, turn the view, survey the route or fly freely.

Start slightly right and behind. In both the follow and straight-on views, the starting holds span about half the screen height on desktop, leaving room to read the rock above the hands and below the feet. Follow the pelvis outside a quiet zone, not the active wrist or shoe. Critically damp the framing point and distance independently. Widen on a fall without changing pitch. A pointer reach locks the shot. Eye view filters breathing and can follow a steered hand.

On Needle Gate the default angle looks further into the chimney so neither bank hides a starting hand or foot. Recentering and restarting restore this angle. Other walls keep the wider side angle.

Right-drag, IJKL or the right stick turns the shot and keeps the new angle. C recenters a turn, otherwise it switches between straight on and the default view. Hold Tab to survey the route from the lowest foot to the finishing pitons; V toggles eye view. No wheel zoom or middle-button gestures. P detaches the view without releasing any planted limb. Fly with WASD and Q/E, Shift for speed, and drag to look in any direction. Return with P or Escape.

The wall and climber stay sharp while distant trees soften. In eye view and free flight the lens eases focus out to the valley when the centre of the shot clears the rock, and back on return. A strained grip can affect the light and sound without shaking the view.

`CameraRig.partner` accepts a nearby partner pelvis point (`Vector3 | null`) so both climbers can stay in frame when close, without aggressive zooming or rapid jumps when separation grows.

Picking and projection use CSS viewport pixels, independent of the render scale. Probe the actual wall to keep the camera in front of protruding rock.

## Files

- `src/features/camera/camera.ts`: Follow rig, persistent turns, partner-aware framing and screen/world mapping.
- `src/features/camera/free.ts`: Fly from the current shot, respect wall clearance and restore the starting view.
- `src/features/camera/index.ts`: Public entry points for other features and the pitch.
- `src/features/camera/tests/camera.test.ts`: Test projection, framing, locks, survey, steadiness, focus, free flight, partner and reset.
