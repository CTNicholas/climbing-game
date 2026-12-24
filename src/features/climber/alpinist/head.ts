import * as T from 'three'
import { ramp } from '../../../core/math'
import type { Pose } from '../../../core/rig'
import { complexion, scatter } from './complexion'
import { crown } from './crown'
import { comb, fibre } from './fibre'
import { helmet } from './helmet'
import { Ponytail } from './ponytail'
import { portrait, throat } from './portrait'
import { nape, neck, skull } from './skull'
import { bell, finish } from './surface'

type Skin = T.MeshStandardMaterial
type Finish = Partial<Skin>
type Shade = Pick<T.Mesh, 'onBeforeShadow' | 'onAfterShadow'>
type Look = { names: string[]; geometry: T.BufferGeometry[]; flesh: Finish; strands: Finish; shade: Shade }

function snug(worn: T.BufferGeometry) {
  const fitted = worn.clone()
  const { position } = fitted.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    if (z > 60) continue
    const slack = 8.5 * ramp(-34, -88, y) * Math.min(1, Math.abs(x) / 30)
    const cradle = 10 * ramp(40, 22, z) * ramp(4, 12, z) * ramp(-26, -17, y) * ramp(8, 0, y)
    position.setX(i, x - Math.sign(x) * (slack + cradle))
    position.setY(i, y + 3.5 * ramp(-94, -113, y) - 6 * bell((z - 12) / 15) * ramp(-24, -42, y))
  }
  return fitted
}

function bareness(skin: Skin): Finish {
  const { roughness, bumpMap, map, normalMap, normalMapType, roughnessMap, aoMap, onBeforeCompile } = skin
  return { roughness, bumpMap, map, normalMap, normalMapType, roughnessMap, aoMap, onBeforeCompile }
}

const lashless: Shade = {
  onBeforeShadow: (_gl, _mesh, _eye, _sun, geometry) => geometry.setDrawRange(0, geometry.userData.solid),
  onAfterShadow: (_gl, _mesh, _eye, _sun, geometry) => geometry.setDrawRange(0, Infinity),
}

let shared: { face: T.BufferGeometry; straps: T.BufferGeometry[]; column: T.BufferGeometry } | undefined

export class Head extends T.Group {
  readonly neck: T.Mesh
  private readonly parts: T.Mesh[]
  private readonly helmet: T.Mesh[]
  private readonly strands = finish(0.83, 0.09)
  private readonly man: Look
  private woman?: Look
  private tail?: Ponytail
  private crop?: T.Mesh
  private tied = false
  private bald = false

  constructor(private readonly flesh: Skin) {
    super()
    this.name = 'Head'
    this.scale.setScalar(0.001)
    this.helmet = helmet()
    this.neck = neck(flesh)
    const [, ...straps] = this.helmet
    this.parts = [skull(flesh), nape(this.strands), ...straps, this.neck]
    const { onBeforeShadow, onAfterShadow } = this.parts[0]
    this.man = {
      names: this.parts.map((part) => part.name),
      geometry: this.parts.map((part) => part.geometry),
      flesh: bareness(flesh),
      strands: bareness(this.strands),
      shade: { onBeforeShadow, onAfterShadow },
    }
    this.add(this.parts[0], this.parts[1], ...this.helmet)
  }

  private style(): Look {
    const { names, geometry } = this.man
    shared ??= { face: portrait(), straps: geometry.slice(2, 4).map(snug), column: throat() }
    this.tail = new Ponytail()
    return {
      names: ['Skull, eyes and ears', 'Swept-back hair and ponytail', ...names.slice(2)],
      geometry: [shared.face, this.tail.geometry, ...shared.straps, shared.column],
      flesh: { bumpMap: null, normalMapType: T.ObjectSpaceNormalMap, roughness: 1, onBeforeCompile: scatter },
      strands: { ...fibre(), bumpMap: null, roughness: 1, onBeforeCompile: comb },
      shade: lashless,
    }
  }

  select(woman: boolean) {
    const look = woman ? (this.woman ??= this.style()) : this.man
    this.tied = woman
    this.tail?.release()
    Object.assign(this.flesh, look.flesh).needsUpdate = true
    Object.assign(this.strands, look.strands).needsUpdate = true
    Object.assign(this.parts[0], look.shade)
    for (const [i, part] of this.parts.entries()) {
      part.name = look.names[i]
      part.geometry = look.geometry[i]
    }
    this.refine(0)
    this.groom()
  }

  protect(helmet: boolean) {
    this.bald = !helmet
    this.groom()
  }

  private groom() {
    const short = this.bald && !this.tied
    if (short && !this.crop) this.add((this.crop = crown(this.strands)))
    if (this.crop) this.crop.visible = short
    for (const part of this.helmet) part.visible = !this.bald
    this.tail?.mask(!this.bald)
  }

  refine(budget = 2) {
    if (this.tied) Object.assign(this.flesh, complexion(budget))
  }

  fit(p: Pose, dt: number) {
    this.position.copy(p.head)
    this.quaternion.copy(p.headQ)
    if (!this.tied) return
    if (!this.visible) this.tail!.release()
    this.tail!.fit(p, dt)
  }
}
