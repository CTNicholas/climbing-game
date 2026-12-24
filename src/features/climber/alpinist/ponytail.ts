import * as T from 'three'
import { ramp } from '../../../core/math'
import type { Pose } from '../../../core/rig'
import { length, mane, stations } from './mane'
import { tie } from './parting'
import { mix, V } from './surface'

const joints = 8
const link = length / (joints - 1)
const root = V(...tie).multiplyScalar(0.001)
const lead = V(0, -0.6, 0.8)
const thickness = [0.012, 0.0195, 0.022, 0.021, 0.0175, 0.0135, 0.01, 0.007]
const across = V(1)
const shell = V(0, 0.025, -0.01)
const { abs, ceil, exp, floor, hypot, min, sqrt } = Math

let pattern: ReturnType<typeof mane> | undefined

function dynamic(source: T.BufferAttribute | T.InterleavedBufferAttribute) {
  return new T.BufferAttribute(source.array.slice(), 3).setUsage(T.DynamicDrawUsage)
}

export class Ponytail {
  readonly geometry = new T.BufferGeometry()
  private readonly cut = (pattern ??= mane())
  private readonly positions: T.BufferAttribute
  private readonly normals: T.BufferAttribute
  private readonly span: { start: number; count: number }
  private readonly nodes = Array.from({ length: joints }, () => V())
  private readonly before = Array.from({ length: joints }, () => V())
  private readonly pull = Array.from({ length: joints }, () => V())
  private readonly speed = Array.from({ length: joints }, () => V())
  private readonly local = Array.from({ length: joints + 2 }, () => V())
  private readonly frames = new Float32Array(12 * (stations + 1))
  private readonly anchor = V()
  private readonly from = V()
  private readonly aim = V()
  private readonly out = V()
  private readonly x = V()
  private readonly y = V()
  private readonly z = V()
  private readonly turn = new T.Quaternion()
  private readonly inverse = new T.Quaternion()
  private hung = false

  constructor() {
    const { geometry, first, place } = this.cut
    this.positions = dynamic(geometry.attributes.position)
    this.normals = dynamic(geometry.attributes.normal)
    this.span = { start: first * 3, count: place.length * 3 }
    this.geometry.setIndex(geometry.index)
    this.geometry.setAttribute('position', this.positions)
    this.geometry.setAttribute('normal', this.normals)
    this.geometry.setAttribute('color', geometry.attributes.color)
    this.geometry.setAttribute('uv', geometry.attributes.uv)
    this.geometry.boundingSphere = new T.Sphere(V(0, -70, 40), 420)
  }

  mask(helmet: boolean) {
    this.geometry.setDrawRange(0, helmet ? this.cut.masked : Infinity)
  }

  release() {
    this.hung = false
  }

  fit(p: Pose, dt: number) {
    const { anchor, from, nodes, turn, inverse } = this
    anchor.copy(root).applyQuaternion(p.headQ).add(p.head)
    turn.copy(p.chestQ).invert()
    inverse.copy(p.headQ).invert()
    from.copy(nodes[0])
    if (!this.hung || from.distanceToSquared(anchor) > 0.09) this.hang(p)
    else if (dt > 0) {
      const time = min(dt, 0.09)
      const steps = ceil(time * 110)
      for (let i = 1; i <= steps; i++) {
        nodes[0].lerpVectors(from, anchor, i / steps)
        this.step(p, time / steps, 5.2)
      }
    } else {
      for (const node of nodes) node.sub(from).add(anchor)
    }
    this.drape(p)
  }

  private hang(p: Pose) {
    const { nodes, speed, anchor, aim } = this
    this.hung = true
    aim.copy(lead).applyQuaternion(p.headQ)
    for (let i = 0; i < joints; i++) {
      nodes[i].copy(anchor).addScaledVector(aim, min(i, 1) * link)
      if (i > 1) nodes[i].y -= (i - 1) * link
      speed[i].set(0, 0, 0)
    }
    for (let i = 0; i < 150; i++) this.step(p, 1 / 90, 14)
    for (const v of speed) v.set(0, 0, 0)
  }

  private step(p: Pose, h: number, drag: number) {
    const { nodes, before, pull, speed, aim, out } = this
    const slow = exp(-drag * h)
    for (let i = 1; i < joints; i++) {
      before[i].copy(nodes[i])
      speed[i].multiplyScalar(slow).y -= 9.81 * h
      nodes[i].addScaledVector(speed[i], h)
    }
    for (let i = 1; i < joints; i++) {
      const parent = nodes[i - 1],
        node = nodes[i]
      if (i === 1) aim.copy(lead).applyQuaternion(p.headQ)
      else aim.subVectors(parent, nodes[i - 2]).normalize()
      pull[i].copy(node)
      out.subVectors(node, parent).normalize()
      out.lerp(aim, 1 - exp(-(i === 1 ? 2600 : 210) * h * h)).normalize()
      node.copy(parent).addScaledVector(out, link)
      pull[i].sub(node)
      if (!this.clear(p, node, thickness[i])) continue
      node.sub(parent).setLength(link).add(parent)
      this.clear(p, node, thickness[i])
    }
    for (let i = 1; i < joints; i++) {
      out.subVectors(nodes[i], before[i])
      if (i < joints - 1) out.addScaledVector(pull[i + 1], 0.9)
      speed[i].lerp(out.divideScalar(h), 0.94)
    }
  }

  private clear(p: Pose, node: T.Vector3, radius: number) {
    const brushed = this.shed(p, node, radius)
    return this.rest(p, node, radius) || brushed
  }

  private shed(p: Pose, node: T.Vector3, radius: number) {
    const { out } = this
    out.subVectors(node, p.head).applyQuaternion(this.inverse).sub(shell)
    const wide = 0.11 + radius
    const depth = hypot(out.x / wide, out.y / wide, out.z / (0.145 + radius))
    if (depth >= 1) return false
    out.divideScalar(depth).add(shell)
    node.copy(out.applyQuaternion(p.headQ)).add(p.head)
    return true
  }

  private rest(p: Pose, node: T.Vector3, radius: number) {
    const { out } = this
    out.subVectors(node, p.chest).applyQuaternion(this.turn)
    const x = abs(out.x),
      side = min(1, x / mix(0.26, 0.075, ramp(0.07, 0.1, out.y)))
    const spine = 0.0572 + 0.0438 * ramp(0.108, 0.045, out.y) + 0.028 * ramp(0.045, -0.04, out.y)
    const back =
      spine * sqrt(1 - side * side) +
      0.013 * ramp(0, 0.07, x) * ramp(0.085, 0.03, out.y) -
      0.035 * ramp(0.138, 0.168, out.y)
    if (out.z >= back + radius) return false
    out.z = back + radius
    node.copy(out.applyQuaternion(p.chestQ)).add(p.chest)
    return true
  }

  private drape(p: Pose) {
    const { nodes, local, frames, inverse, turn, aim, x, y, z, out } = this
    for (let i = 0; i < joints; i++) {
      local[i + 1].subVectors(nodes[i], p.head).applyQuaternion(inverse).multiplyScalar(1000)
    }
    local[0].copy(local[1]).addScaledVector(lead, -link * 1000)
    local[joints + 1]
      .copy(local[joints])
      .multiplyScalar(2)
      .sub(local[joints - 1])
    aim.copy(across).applyQuaternion(turn.copy(inverse).multiply(p.chestQ))
    x.copy(across)
    for (let j = 0; j <= stations; j++) {
      const at = (j * (joints - 1)) / stations
      const i = min(floor(at), joints - 2),
        t = at - i
      const a = local[i],
        b = local[i + 1],
        c = local[i + 2],
        d = local[i + 3]
      const t2 = t * t,
        t3 = t2 * t
      out
        .set(0, 0, 0)
        .addScaledVector(a, 0.5 * (2 * t2 - t - t3))
        .addScaledVector(b, 0.5 * (2 - 5 * t2 + 3 * t3))
        .addScaledVector(c, 0.5 * (t + 4 * t2 - 3 * t3))
        .addScaledVector(d, 0.5 * (t3 - t2))
      y.set(0, 0, 0)
        .addScaledVector(a, 0.5 * (1 - 4 * t + 3 * t2))
        .addScaledVector(b, 0.5 * (10 * t - 9 * t2))
        .addScaledVector(c, 0.5 * (9 * t2 - 8 * t - 1))
        .addScaledVector(d, 0.5 * (2 * t - 3 * t2))
        .normalize()
      z.copy(across).lerp(aim, ramp(0, stations * 0.7, j))
      z.addScaledVector(y, -z.dot(y))
      if (z.lengthSq() > 0.05) x.copy(z)
      else x.addScaledVector(y, -x.dot(y))
      x.normalize()
      z.crossVectors(x, y)
      const f = j * 12
      out.toArray(frames, f)
      x.toArray(frames, f + 3)
      y.toArray(frames, f + 6)
      z.toArray(frames, f + 9)
    }
    this.skin()
  }

  private skin() {
    const { frames, positions, normals, span } = this
    const { place, rest, normals: facing } = this.cut
    const position = positions.array,
      normal = normals.array
    for (let i = 0, k = 0, to = span.start; i < place.length; i++, k += 3, to += 3) {
      const f = place[i] * 12
      const x = rest[k],
        y = rest[k + 1],
        z = rest[k + 2]
      const nx = facing[k],
        ny = facing[k + 1],
        nz = facing[k + 2]
      for (let c = 0; c < 3; c++) {
        const across = frames[f + 3 + c],
          up = frames[f + 6 + c],
          back = frames[f + 9 + c]
        position[to + c] = frames[f + c] + across * x + up * y + back * z
        normal[to + c] = across * nx + up * ny + back * nz
      }
    }
    for (const attribute of [positions, normals]) {
      if (!attribute.updateRanges.length) attribute.updateRanges.push(span)
      attribute.needsUpdate = true
    }
  }
}
