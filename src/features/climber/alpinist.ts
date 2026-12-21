import * as THREE from 'three'
import type { Pose, RockHeight } from '../../core/rig'
import { Hand } from './alpinist/hands'
import { head, neck } from './alpinist/head'
import { finish, V } from './alpinist/surface'

const up = V(0, 1)

export class Alpinist {
  readonly group = new THREE.Group()
  private readonly skull: THREE.Group
  private readonly neck: THREE.Mesh
  private readonly axis = V()
  private readonly hands: Hand[]
  readonly pads: THREE.Vector3[]
  readonly forearmAxes: THREE.Vector3[]

  constructor(height: RockHeight, hand: THREE.SkinnedMesh) {
    const skin = finish(0.62, 0.065)
    this.skull = head(skin)
    this.neck = neck(skin)
    this.hands = [new Hand(-1, hand, height), new Hand(1, hand, height)]
    this.pads = this.hands.flatMap((hand) => hand.pads)
    this.forearmAxes = this.hands.map((hand) => hand.forearmX)
    this.group.add(this.skull, this.neck, this.hands[0].mesh, this.hands[1].mesh)
  }

  update(p: Pose, _time: number, dt: number, firstPerson: boolean): void {
    this.skull.visible = this.neck.visible = !firstPerson
    if (!firstPerson) {
      this.skull.position.copy(p.head)
      this.skull.quaternion.copy(p.headQ)
      this.neck.position.set(0, -0.07, 0).applyQuaternion(p.chestQ).add(p.neck)
      const axis = this.axis
        .set(0, -0.047, 0.012)
        .applyQuaternion(p.headQ)
        .add(p.head)
        .sub(this.neck.position)
      this.neck.scale.set(0.001, axis.length() / 150, 0.001)
      this.neck.quaternion.setFromUnitVectors(up, axis.normalize())
    }
    this.hands[0].update(p.limbs[0], dt)
    this.hands[1].update(p.limbs[1], dt)
  }
}
