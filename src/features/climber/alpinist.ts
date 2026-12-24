import * as THREE from 'three'
import { headOffset, neckBase, type Pose, type RockHeight } from '../../core/rig'
import { Hand } from './alpinist/hands'
import { Head } from './alpinist/head'
import { finish, V } from './alpinist/surface'
import { Idle } from './idle'

const up = V(0, 1)

export type Character = 'man' | 'woman'

export class Alpinist {
  readonly group = new THREE.Group()
  private readonly skull = new Head(finish(0.62, 0.065))
  private readonly neck = this.skull.neck
  private character: Character = 'man'
  private helmet = true
  private readonly axis = V()
  private readonly along = V()
  private readonly align = new THREE.Quaternion()
  private readonly hands: Hand[]
  private readonly idle = new Idle()
  readonly pads: THREE.Vector3[]
  readonly forearmAxes: THREE.Vector3[]

  constructor(height: RockHeight, hand: THREE.SkinnedMesh) {
    this.hands = [new Hand(-1, hand, height), new Hand(1, hand, height)]
    this.pads = this.hands.flatMap((hand) => hand.pads)
    this.forearmAxes = this.hands.map((hand) => hand.forearmX)
    this.group.add(this.skull, this.neck, this.hands[0].mesh, this.hands[1].mesh)
  }

  setCharacter(character: Character) {
    if (this.character === character) return
    this.character = character
    this.skull.select(character === 'woman')
  }

  setHelmet(visible: boolean) {
    if (this.helmet === visible) return
    this.helmet = visible
    this.skull.protect(visible)
  }

  update(p: Pose, time: number, dt: number, firstPerson: boolean): void {
    this.skull.refine()
    if (!firstPerson) this.skull.fit(p, dt)
    this.skull.visible = this.neck.visible = !firstPerson
    if (!firstPerson) {
      neckBase(p, this.neck.position)
      const axis = headOffset(p, this.axis).negate().add(p.head).sub(this.neck.position)
      this.neck.scale.set(0.001, axis.length() / 150, 0.001)
      this.neck.quaternion.slerpQuaternions(p.chestQ, p.headQ, 0.22)
      this.along.copy(up).applyQuaternion(this.neck.quaternion)
      this.neck.quaternion.premultiply(this.align.setFromUnitVectors(this.along, axis.normalize()))
    }
    this.idle.update(p, time)
    const quiet = this.idle.fingers ? time : 0
    this.hands[0].update(this.idle.arm(p, 0), dt, quiet)
    this.hands[1].update(this.idle.arm(p, 1), dt, quiet)
  }
}
