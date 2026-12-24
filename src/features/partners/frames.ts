import { Vector3 } from 'three'
import { limbs, Pose, type Grip } from '../../core/rig'
import type { Character } from '../climber'
import type { CamSite } from '../protection'

export type Snapshot = {
  pose: Pose
  character?: Character
  load: number
  resting: boolean
  sites: readonly CamSite[]
  line: Vector3[]
}

const version = 3
const characters: Character[] = ['man', 'woman']
const grips: Grip[] = ['none', 'jam', 'crimp', 'ledge', 'sloper', 'smear', 'edge']
const positions = ['pelvis', 'chest', 'neck', 'head', 'tie'] as const
const rotations = ['pelvisQ', 'chestQ', 'headQ'] as const
const joints = ['root', 'bend', 'end', 'tip', 'normal'] as const
const milli = (n: number) => Math.round(n * 1000)
const force = (n: number) => Math.min(10000, Math.round(n))

export function encode({ pose, character = 'man', sites, line, load, resting }: Snapshot) {
  const data = [
    version,
    characters.indexOf(character),
    force(load),
    resting ? 2 : Number(pose.falling),
    milli(pose.effort),
    milli(pose.breath),
  ]
  const put = (p: Vector3) => data.push(milli(p.x), milli(p.y), milli(p.z))
  for (const key of positions) put(pose[key])
  for (const key of rotations) {
    const q = pose[key]
    data.push(
      Math.round(q.x * 10000),
      Math.round(q.y * 10000),
      Math.round(q.z * 10000),
      Math.round(q.w * 10000),
    )
  }
  for (const c of pose.limbs) {
    for (const key of joints) put(c[key])
    data.push(
      Number(c.contact),
      grips.indexOf(c.grip),
      force(c.load),
      milli(c.fatigue),
      milli(c.hang),
      milli(c.strain),
    )
  }
  for (const i of [0, 1]) data.push(pose.limbs[i].cam ?? -1)
  data.push(sites.length)
  for (const site of sites) {
    data.push(site.slot, Number(site.clipped), Number(!!site.horizontal))
    put(site.point)
    put(site.clip)
  }
  data.push(line.length)
  for (const p of line) put(p)
  return data
}

export function decode(data: readonly number[]): Snapshot | null {
  const older = data[0] === 2
  if ((!older && data[0] !== version) || data.length < 120 || data.length > 512) return null
  let cursor = 1,
    valid = true
  const take = (max: number, min = 0) => {
    const value = data[cursor++]
    if (Number.isInteger(value) && value >= min && value <= max) return value
    valid = false
    return 0
  }
  const coord = () => take(16000, -16000) / 1000
  const read = (p = new Vector3()) => p.set(coord(), coord(), coord())
  const unit = () => take(10000, -10000) / 10000
  const pose = new Pose()
  const character = older ? 'man' : (characters[take(255)] ?? 'man')
  const load = take(10000),
    state = take(2)
  pose.falling = state === 1
  pose.effort = take(1000) / 1000
  pose.breath = take(1000, -1000) / 1000
  for (const key of positions) read(pose[key])
  for (const key of rotations) {
    const q = pose[key].set(unit(), unit(), unit(), unit())
    if (Math.abs(q.lengthSq() - 1) > 0.01) return null
    q.normalize()
  }
  for (const c of pose.limbs) {
    for (const key of joints) read(c[key])
    if (Math.abs(c.normal.lengthSq() - 1) > 0.01) return null
    c.normal.normalize()
    c.contact = !!take(1)
    c.grip = grips[take(grips.length - 1)]
    c.load = take(10000)
    c.fatigue = take(1000) / 1000
    c.hang = take(1000) / 1000
    c.strain = take(1000) / 1000
  }
  let held = -1
  for (const i of [0, 1]) {
    const slot = take(4, -1)
    if (slot < 0) continue
    const hand = pose.limbs[i]
    if (hand.contact || held !== -1 || state !== 0) return null
    held = hand.cam = slot
  }
  const sites: CamSite[] = []
  const count = take(5)
  for (let i = 0; i < count; i++) {
    const slot = take(4)
    if (held === slot || sites.some((s) => s.slot === slot)) return null
    sites.push({ slot, clipped: !!take(1), horizontal: !!take(1), point: read(), clip: read() })
  }
  const size = take(96, 2)
  if (!valid || cursor + size * 3 !== data.length) return null
  const line = Array.from({ length: size }, () => read())
  if (!valid || !line[0].equals(pose.tie)) return null
  if (sites.some((s) => s.clipped && !line.some((p) => p.equals(s.clip)))) return null
  return { pose, character, sites, line, load, resting: state === 2 }
}

export function interpolate(current: Snapshot, next: Snapshot, dt: number) {
  const p = current.pose,
    q = next.pose
  const alpha = p.pelvis.distanceToSquared(q.pelvis) > 1.5 ? 1 : 1 - Math.exp(-dt * 25)
  for (const key of positions) p[key].lerp(q[key], alpha)
  for (const key of rotations) p[key].slerp(q[key], alpha)
  p.falling = q.falling
  p.breath += (q.breath - p.breath) * alpha
  p.effort += (q.effort - p.effort) * alpha
  for (const i of limbs) {
    const a = p.limbs[i],
      b = q.limbs[i]
    for (const key of joints) a[key].lerp(b[key], alpha)
    a.normal.normalize()
    a.load = b.load
    a.grip = b.grip
    a.contact = b.contact
    a.hang += (b.hang - a.hang) * alpha
    a.fatigue = b.fatigue
    a.strain = b.strain
    a.cam = b.cam
  }
  current.character = next.character
  current.load = next.load
  current.resting = next.resting
  const reroute =
    current.line.length !== next.line.length ||
    current.sites.length !== next.sites.length ||
    next.sites.some((s, i) => s.clipped !== current.sites[i].clipped || !s.clip.equals(current.sites[i].clip))
  current.sites = next.sites
  current.line.length = next.line.length
  current.line[0].copy(p.tie)
  for (let i = 1; i < next.line.length; i++) {
    const v = next.line[i]
    const point = (current.line[i] ??= new Vector3())
    if (reroute || next.sites.some((s) => s.clipped && v.equals(s.clip))) point.copy(v)
    else point.lerp(v, alpha)
  }
}
