import { Quaternion, Vector3 } from 'three'

export type Limb = 0 | 1 | 2 | 3
export const limbs: Limb[] = [0, 1, 2, 3]
export const side = (i: Limb) => (i % 2 ? 1 : -1)
export type Grip = 'jam' | 'crimp' | 'ledge' | 'sloper' | 'smear' | 'edge' | 'none'

export class Chain {
  root = new Vector3()
  bend = new Vector3()
  end = new Vector3()
  tip = new Vector3()
  normal = new Vector3(0, 0, 1)
  contact = true
  grip: Grip = 'none'
  load = 0
  fatigue = 0
  hang = 0
}

export class Pose {
  pelvis = new Vector3()
  pelvisQ = new Quaternion()
  chest = new Vector3()
  chestQ = new Quaternion()
  neck = new Vector3()
  head = new Vector3()
  headQ = new Quaternion()
  tie = new Vector3()
  limbs = [new Chain(), new Chain(), new Chain(), new Chain()] as const
  effort = 0
  breath = 0
  falling = false
}

export type RockHeight = (x: number, y: number) => number
export type SoundCue = 'hand' | 'foot' | 'slip' | 'catch' | 'gear' | 'finish' | 'push'
