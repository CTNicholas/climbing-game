import { Quaternion, Vector3 } from 'three'

// Metres. World up +Y; the climber's right is +X, their back is +Z.
export type Limb = 0 | 1 | 2 | 3
export const limbs: Limb[] = [0, 1, 2, 3] // left hand, right hand, left foot, right foot
export const side = (i: Limb) => (i % 2 ? 1 : -1)
export type Grip = 'jam' | 'crimp' | 'ledge' | 'sloper' | 'smear' | 'edge' | 'none'

export class Chain {
  // Shoulder / elbow / wrist / fingertips or hip / knee / ankle / toe contact.
  root = new Vector3()
  bend = new Vector3()
  end = new Vector3()
  tip = new Vector3()
  normal = new Vector3(0, 0, 1)
  contact = true
  grip: Grip = 'none'
  load = 0 // N
  fatigue = 0 // 0 rested, 1 exhausted
  hang = 0 // 0 gripping or steering, 1 fully relaxed after releasing a hand
}

/** Authoritative joint frames shared by the free-climbing solver and the skin. */
export class Pose {
  pelvis = new Vector3() // hip socket midpoint; hips ±.09 along local X
  pelvisQ = new Quaternion()
  chest = new Vector3() // .425 m above pelvis, shoulders ~.04 higher at ±.185 m
  chestQ = new Quaternion()
  neck = new Vector3() // .55 m above pelvis
  head = new Vector3() // skull centre ~.685 m above pelvis
  headQ = new Quaternion()
  tie = new Vector3() // front harness knot: local (0, .100, -.160) from pelvis
  limbs = [new Chain(), new Chain(), new Chain(), new Chain()] as const
  effort = 0
  breath = 0 // -1 to 1
  falling = false
}

// Query the foremost triangle, including the sides of cracks. No hidden hold list.
export type RockHeight = (x: number, y: number) => number
export type SoundCue = 'hand' | 'foot' | 'slip' | 'catch' | 'gear' | 'finish' | 'push'
