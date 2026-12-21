# Live climbing controls

On the old build, selecting the left shoe and moving the pointer to the first
step left the toe motionless until the click. Separate movement from gripping:
the actual limb follows the player's path while the other contacts take the
weight. Confirming closes a grip or loads a shoe at that position.

Use [the developer's selection modes](https://www.thegamebakers.com/cairn-demo-update-february-2025/),
[the published bindings](https://www.shacknews.com/article/147627/cairn-controls-pc-keybindings)
and [the climbing sequence](https://www.shacknews.com/article/147628/how-to-climb-cairn)
as references. Keep the pitch's own rock contacts, player, rig and camera.

- Choose the next limb from free contacts, posture and load. Don't release it
  until steering starts. Allow an override with Space + wheel or RB + stick.
- WASD / left stick steers continuously. Left click / X (Square) grips. Keep
  direct mouse control: drag a limb or select it, move it and click. A change
  of direction before confirming must change the actual pose.
- Right click / B (Circle) cancels or undoes the last placement; holding lets
  go. Q / Y (Triangle) shakes out on a stable stance. Tab / LB surveys the face.
- Keep the normal view clear. Use transient selection and contact feedback,
  with the full bindings in the pause dialog.

The input layer feeds a single reach to the fixed-step solver. It must not
move an effector after a click to a distant pointer location. Cancel and reset
clear pending actions. Keep planted tips fixed; align the wrists with the
forearms at the two crack grips, bias elbows under the load, and turn or raise
the hips before accepting a high foot. Reject backward shin positions. Check
the full height of the image for a centre seam.

Check live travel, reversal, release, recovery and reset through ordinary
browser input. Repeat the pitch twice and preserve the previous playable build.
