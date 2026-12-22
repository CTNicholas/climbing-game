import { Group, type SkinnedMesh, type Vector3 } from 'three'
import type { Pose, RockHeight } from '../core/rig'
import { Alpinist, HandOutline, Wardrobe, type Outfit } from '../features/climber'
import { Hardware, Rack, type CamSite } from '../features/protection'

export type LocalView = {
  firstPerson: boolean
  handMask: number
  outfit: Outfit
  openings: readonly Vector3[]
}

export class Avatar {
  readonly group = new Group()
  readonly climber: Alpinist
  private readonly clothes: Wardrobe
  private readonly outline: HandOutline
  private readonly rack = new Rack()
  private readonly hardware = new Hardware()

  constructor(height: RockHeight, hand: SkinnedMesh, guest: boolean) {
    this.climber = new Alpinist(height, hand)
    this.clothes = new Wardrobe(guest)
    this.outline = new HandOutline(this.climber.group, this.clothes.group)
    this.group.add(this.climber.group, this.clothes.group, this.rack.group, this.hardware.group)
  }

  update(p: Pose, sites: readonly CamSite[], time: number, dt: number, view?: LocalView) {
    this.climber.update(p, time, dt, !!view?.firstPerson)
    this.clothes.wear(view?.outfit)
    this.clothes.update(p, time, this.climber.forearmAxes)
    this.outline.show(view?.handMask ?? 0, dt, view?.openings)
    this.rack.setUsed(sites.map((s) => s.slot))
    this.rack.update(p, time, dt)
    this.hardware.update(sites, dt, p)
  }
}
