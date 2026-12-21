import { Matrix3, Vector3 } from 'three'
import type { RockHeight } from '../core/rig'

// SI units. Material coordinates run from the first knot towards the brake.
export const RADIUS = 0.0055
const SPACING = 0.105
const LINE_DENSITY = 0.055
const GRAVITY = 9.81
const CONTACT_STIFFNESS = 240_000
const ROCK_FRICTION = 0.44

/** A material knot. A fixed point has infinite mass; only the last point feeds. */
export class Attachment {
  readonly position = new Vector3()
  readonly velocity = new Vector3()
  readonly force = new Vector3()

  constructor(
    public s: number,
    readonly mass = Infinity,
  ) {}

  at(position: Vector3, velocity?: Vector3) {
    this.position.copy(position)
    if (velocity) this.velocity.copy(velocity)
    else this.velocity.setScalar(0)
    return this
  }
}

class Bead {
  readonly position = new Vector3()
  readonly velocity = new Vector3()
  readonly predicted = new Vector3()
  readonly x = new Vector3()
  readonly trial = new Vector3()
  readonly normal = new Vector3()
  plane = -Infinity
  friction = 0
  mass = 0

  // The outgoing edge stores the slowly recovering part of nylon strain.
  memory = 0
  elasticLength = 0
  relaxed = 0
  stiffness = 0

  readonly diagonal = new Matrix3()
  readonly edge = new Matrix3()
  readonly rhs = new Vector3()
  readonly delta = new Vector3()

  constructor(
    public s: number,
    readonly knot?: Attachment,
  ) {}
}

function add(a: Matrix3, b: Matrix3, scale = 1) {
  for (let i = 0; i < 9; i++) a.elements[i] += scale * b.elements[i]
}

// Matrix with one stiffness along n and another in the transverse plane.
function axial(out: Matrix3, n: Vector3, along: number, across: number) {
  const { x, y, z } = n,
    k = along - across
  return out.set(
    across + k * x * x,
    k * x * y,
    k * x * z,
    k * x * y,
    across + k * y * y,
    k * y * z,
    k * x * z,
    k * y * z,
    across + k * z * z,
  )
}

/** Catenary sampled by arc length, used only to start without a coiled-up transient. */
function seed(a: Attachment, b: Attachment, s: number) {
  const length = b.s - a.s,
    t = (s - a.s) / length
  const span = b.position.clone().sub(a.position)
  if (span.length() >= length) return a.position.clone().addScaledVector(span, t)
  const rise = span.y
  span.y = 0
  const run = Math.max(span.length(), 1e-5)
  const ratio = Math.sqrt(length * length - rise * rise) / run
  let lo = 0,
    hi = 20
  for (let i = 0; i < 28; i++) {
    const u = (lo + hi) / 2
    if (Math.sinh(u) / u < ratio) lo = u
    else hi = u
  }
  const c = run / (lo + hi)
  const start = Math.atanh(rise / length) - run / (2 * c)
  const offset = c * Math.sinh(start),
    here = offset + s - a.s
  const p = a.position.clone().addScaledVector(span, (c * (Math.asinh(here / c) - start)) / run)
  p.y += Math.hypot(c, here) - Math.hypot(c, offset)
  if (run < 0.08) p.x += (0.08 - run) * Math.sin(Math.PI * t)
  return p
}

/**
 * One continuous massive strand. All knots and free beads participate in the
 * same implicit solve. External bodies receive reactions, not position edits.
 * This avoids a second, invisible "catch spring" fighting the drawn rope.
 */
export class Strand {
  readonly points: Bead[] = []
  private readonly v = new Vector3()
  private readonly m = new Matrix3()

  constructor(
    private readonly height: RockHeight,
    private readonly knots: readonly Attachment[],
    private readonly deviceLength = 0.45,
  ) {}

  reset() {
    const p = this.points
    p.length = 0
    for (let i = 0; i < this.knots.length; i++) {
      const a = this.knots[i],
        b = this.knots[i + 1]
      const tie = new Bead(a.s, a)
      tie.position.copy(a.position)
      a.force.setScalar(0)
      p.push(tie)
      if (!b) break
      if (b.s <= a.s) throw new Error('Strand attachments must be in material order')
      for (let s = a.s + SPACING; s <= b.s - SPACING; s += SPACING) {
        const bead = new Bead(s)
        bead.position.copy(seed(a, b, s))
        this.clearRock(bead.position)
        p.push(bead)
      }
    }
  }

  // Exchange material only at the brake. Other knots, sheath markings and
  // internal strain stay on their original material coordinates.
  private feed() {
    const p = this.points
    const end = p[p.length - 1]
    const s = end.knot!.s
    if (s === end.s) return
    end.s = s
    while (!p[p.length - 2].knot && p[p.length - 2].s > s - SPACING) {
      p.splice(p.length - 2, 1)
    }
    let prev = p[p.length - 2]
    while (prev.s + 2 * SPACING <= s) {
      const bead = new Bead(prev.s + SPACING)
      const t = SPACING / (s - prev.s)
      bead.position.lerpVectors(prev.position, end.position, t)
      bead.velocity.lerpVectors(prev.velocity, end.velocity, t)
      bead.memory = prev.memory
      p.splice(p.length - 1, 0, bead)
      prev = bead
    }
  }

  private clearRock(p: Vector3) {
    const z = this.height(p.x, p.y) + RADIUS
    if (p.z < z) p.z = z
  }

  private contact(b: Bead) {
    const { x, y, z } = b.predicted
    const surface = this.height(x, y)
    b.plane = -Infinity
    if (surface + 0.025 < z || !Number.isFinite(surface)) return
    // A local supporting plane lets load travel *around* a flake, not through it.
    const h = 0.009
    const dx = this.height(x + h, y) - surface
    const dy = this.height(x, y + h) - surface
    const n = b.normal.set(Number.isFinite(dx) ? -dx : 0, Number.isFinite(dy) ? -dy : 0, h).normalize()
    b.plane = n.x * x + n.y * y + n.z * surface + RADIUS
  }

  step(dt: number) {
    if (dt <= 0) return
    this.feed()
    const p = this.points,
      h2 = dt * dt
    // Standard linear solid: EA at rest ~10.5 kN; stiffens on rapid loading.
    // The device adds compliance, not visible slack, especially at the finish.
    const decay = 0.2 / (0.2 + dt)
    const fast = 23_000 * decay,
      ea = 10_464 + fast
    const extra = 1 + this.deviceLength / (p[p.length - 1].s - p[0].s)
    const airDrag = Math.exp(-0.6 * dt)
    for (let i = 0; i < p.length; i++) {
      const b = p[i],
        next = p[i + 1]
      if (b.knot) {
        b.position.copy(b.knot.position)
        b.velocity.copy(b.knot.velocity)
      }
      b.mass = b.knot ? b.knot.mass : (LINE_DENSITY * (next.s - p[i - 1].s)) / 2
      b.predicted.copy(b.position)
      if (b.mass !== Infinity) {
        b.predicted.addScaledVector(b.velocity, dt * (b.knot ? 1 : airDrag))
        b.predicted.y -= GRAVITY * h2
      }
      if (!b.knot) this.contact(b)
      b.x.copy(b.predicted)
      if (!next) continue
      const rest = next.s - b.s
      b.elasticLength = rest * extra
      b.relaxed = rest + (b.elasticLength * fast * b.memory) / ea
      b.stiffness = (h2 * ea) / b.elasticLength
    }

    const wall = CONTACT_STIFFNESS * h2
    for (let iteration = 0; iteration < 10; iteration++) {
      const error = this.solve(wall)
      if (error < 1e-12) break
      // Backtrack if a slack link goes taut or a new contact activates.
      let scale = 1
      const initial = this.energy(0, wall)
      while (scale >= 1 / 128 && this.energy(scale, wall) > initial) scale *= 0.5
      if (scale < 1 / 128) break
      for (const b of p) b.x.copy(b.trial)
    }

    for (const b of p) {
      if (b.knot) {
        b.knot.force.setScalar(0)
      } else {
        b.velocity.subVectors(b.x, b.position).multiplyScalar(1 / dt)
        // Do not turn depenetration at a discontinuous flake edge into a kick.
        const z = b.x.z
        this.clearRock(b.x)
        if (b.x.z > z) b.velocity.z = Math.max(0, b.velocity.z)
      }
      b.position.copy(b.x)
    }
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i],
        b = p[i + 1]
      const axis = this.v.subVectors(b.x, a.x)
      const d = axis.length()
      const strain = Math.max(0, (d - (b.s - a.s)) / a.elasticLength)
      a.memory = decay * a.memory + (1 - decay) * strain
      if (d <= a.relaxed || (!a.knot && !b.knot)) continue
      axis.multiplyScalar((a.stiffness * (d - a.relaxed)) / (h2 * d))
      a.knot?.force.add(axis)
      b.knot?.force.sub(axis)
    }
  }

  // Damped Newton solve for the backward-Euler positions. A chain gives a
  // block-tridiagonal Hessian, so tension can propagate end-to-end in O(n)
  // despite the ~13,000:1 climber/bead mass ratio. No dense matrix needed.
  private solve(wall: number) {
    const p = this.points,
      v = this.v,
      m = this.m
    for (const b of p) {
      const mass = b.mass === Infinity ? 0 : b.mass
      b.diagonal.identity().multiplyScalar(mass)
      b.rhs.subVectors(b.predicted, b.x).multiplyScalar(mass)
      const depth = b.plane - b.normal.dot(b.x)
      b.friction = 0
      if (depth <= 0) continue
      v.subVectors(b.x, b.position)
      v.addScaledVector(b.normal, -v.dot(b.normal))
      // Regularized Coulomb slip: oppose the tangential step up to mu*N.
      b.friction = (ROCK_FRICTION * wall * depth) / Math.max(0.00025, v.length())
      b.rhs.addScaledVector(b.normal, wall * depth).addScaledVector(v, -b.friction)
      add(b.diagonal, axial(m, b.normal, wall, b.friction))
    }
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i],
        b = p[i + 1]
      const d = v.subVectors(b.x, a.x).length()
      if (d <= a.relaxed) {
        a.edge.identity().multiplyScalar(0)
        continue
      }
      v.multiplyScalar(1 / d)
      const pull = (d - a.relaxed) * a.stiffness
      a.rhs.addScaledVector(v, pull)
      b.rhs.addScaledVector(v, -pull)
      axial(a.edge, v, a.stiffness, pull / d)
      add(a.diagonal, a.edge)
      add(b.diagonal, a.edge)
    }
    for (let i = 0; i < p.length; i++) {
      const b = p[i],
        prev = p[i - 1]
      if (b.mass === Infinity) {
        b.diagonal.identity().multiplyScalar(0)
        b.rhs.setScalar(0)
        continue
      }
      if (prev) {
        add(b.diagonal, m.multiplyMatrices(prev.edge, prev.diagonal).multiply(prev.edge), -1)
        b.rhs.add(v.copy(prev.rhs).applyMatrix3(prev.edge))
      }
      b.diagonal.invert()
      b.rhs.applyMatrix3(b.diagonal)
    }
    let error = 0
    for (let i = p.length - 1; i >= 0; i--) {
      const b = p[i],
        next = p[i + 1]
      b.delta.copy(b.rhs)
      if (next) b.delta.add(v.copy(next.delta).applyMatrix3(b.edge).applyMatrix3(b.diagonal))
      error = Math.max(error, b.delta.lengthSq())
    }
    return error
  }

  private energy(scale: number, wall: number) {
    let value = 0
    const p = this.points
    for (let i = 0; i < p.length; i++) {
      const b = p[i],
        a = p[i - 1]
      const x = b.trial.copy(b.x).addScaledVector(b.delta, scale)
      if (b.mass !== Infinity) value += b.mass * x.distanceToSquared(b.predicted)
      if (a) value += a.stiffness * Math.max(0, x.distanceTo(a.trial) - a.relaxed) ** 2
      if (b.plane === -Infinity) continue
      value += wall * Math.max(0, b.plane - b.normal.dot(x)) ** 2
      const d = this.v.subVectors(x, b.position)
      value += b.friction * d.addScaledVector(b.normal, -d.dot(b.normal)).lengthSq()
    }
    return value
  }
}
