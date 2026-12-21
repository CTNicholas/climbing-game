# Camera

Frame a reach, see through the climber’s eyes or survey the route.

Picking and projection use CSS viewport pixels, independent of the render scale. Lock the view during a pointer reach. The survey widens to include the finish; return to the previous lens on release. Probe the actual wall to keep the eye in front of protruding rock.

## Files

- `src/features/camera/camera.ts`: Follow the climber and map between screen pixels and world contacts.
- `src/features/camera/index.ts`: Public entry points for other features and the pitch.
- `src/features/camera/tests/camera.test.ts`: Test projected holds, lens changes and reset.
