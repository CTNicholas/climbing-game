import {
  Bone,
  LoadingManager,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Chain, RockHeight } from '../core/rig'
import { clamp, ramp } from '../core/math'

const { cos, sin, min, max, exp } = Math
const up = new Vector3(0, 1, 0)
const outward = new Vector3(0, 0, 1)

// Both hands share one continuous sculpt and atlas, but not a skeleton.
export async function loadHand() {
  const url = `${import.meta.env.BASE_URL}hand/`
  const manager = new LoadingManager()
  const textures = new TextureLoader(manager)
  const [model, map, bumpMap] = await Promise.all([
    new GLTFLoader(manager).loadAsync(url + 'climber.glb'),
    textures.loadAsync(url + 'skin.webp'),
    textures.loadAsync(url + 'relief.webp'),
  ])
  const hand = model.scene.getObjectByName('Hand')
  if (!(hand instanceof SkinnedMesh) || hand.skeleton.bones.length !== 37) {
    throw new Error('Unexpected hand rig')
  }
  map.colorSpace = SRGBColorSpace
  map.flipY = bumpMap.flipY = false
  map.anisotropy = bumpMap.anisotropy = 8
  const material = new MeshStandardMaterial({ map, bumpMap, bumpScale: 0.58 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        float nail = step(.959,vMapUv.y);
        float chalk = smoothstep(.18,.59,diffuseColor.b);
        float roughnessFactor = mix(.55 + .25*chalk, .46, nail);
      `,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        // Soft warm return at the terminator of a backlit finger. Chalk
        // scatters at the surface; the nail plate keeps its own highlight.
        float wrap = 1. - smoothstep(-.46,.34,dot(normal,directionalLights[0].direction));
        reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.15,.073,.051)
          *(.56+.64*wrap)*(1.-.64*max(nail,chalk));
      `,
      )
  }
  hand.material = material
  return hand
}

// In metres, relative to the supporting middle pad, on a right hand.
// MCP joint, lateral offset, offset down the hold, relaxed curl, pad radius.
const digits = [
  [4, -0.022, -0.009, 0.32, 0.0073],
  [11, 0, 0, 0.39, 0.0076],
  [18, 0.021, -0.006, 0.48, 0.0072],
  [25, 0.04, -0.025, 0.58, 0.0063],
  [31, -0.055, -0.067, 0.38, 0.0084],
]

// Clearance probes along the palm, over the metacarpals, and at the two
// outer knuckles. Wrist and chosen contact remain fixed in world space.
const palmProbes = [
  [-0.012, 0.036, 0.026],
  [0.018, 0.043, 0.023],
  [0, 0.053, 0.025],
  [0.027, 0.053, 0.021],
  [-0.033, 0.064, 0.018],
  [0.035, 0.067, 0.017],
  [-0.035, 0.087, 0.012],
  [0.039, 0.079, 0.011],
]

class Digit {
  readonly start: number
  readonly lateral: number
  readonly down: number
  readonly curl: number
  readonly radius: number
  readonly rest: Vector3[]
  readonly lengths: number[]
  readonly target = new Vector3()
  private readonly along = new Vector3()
  private readonly arch = new Vector3()
  private readonly axis = new Vector3()
  private readonly roll = new Quaternion()
  private readonly rotation = new Quaternion()

  constructor([start, lateral, down, curl, radius]: number[], joints: Bone[]) {
    this.start = start
    this.lateral = lateral
    this.down = down
    this.curl = curl
    this.radius = radius
    this.rest = [0, 1, 2].map((j) => {
      const i = this.start + j
      return joints[i + 1].position.clone().sub(joints[i].position)
    })
    this.lengths = this.rest.map((v) => v.length())
    this.rest.forEach((v) => v.normalize())
  }

  chord(f: number, coupling: number) {
    const a = this.lengths[0],
      b = this.lengths[1],
      c = this.lengths[2] - this.radius
    const g = f * coupling
    return a * a + b * b + c * c + 2 * (a * b * cos(f) + b * c * cos(g) + a * c * cos(f + g))
  }

  // Solve three fixed phalanges in one plane. Couple the two interphalangeal
  // angles, then invert the chord length. A deep fissure can leave one pad
  // bridging the gap, but cannot make the phalanges any longer.
  pose(bones: Bone[], coupling: number, thumb: boolean, dt: number) {
    const { start, along, arch, axis, lengths, radius } = this
    const a = lengths[0],
      b = lengths[1],
      c = lengths[2] - radius
    const d = along.subVectors(this.target, bones[start].position).lengthSq()
    along.normalize()
    if (thumb) arch.set(-0.85, 0.09, 0.76)
    else arch.set(0, -along.z, along.y)
    arch.addScaledVector(along, -arch.dot(along)).normalize()
    let lo = thumb ? 0.54 : 0.24,
      hi = thumb ? 1.18 : 1.65
    for (let i = 0; i < 12; i++) {
      const f = (lo + hi) * 0.5
      if (this.chord(f, coupling) > d) lo = f
      else hi = f
    }
    const f = (lo + hi) * 0.5,
      g = f * coupling
    let angle = Math.atan2(b * sin(f) + c * sin(f + g), a + b * cos(f) + c * cos(f + g))
    for (let j = 0; j < 3; j++) {
      const here = bones[start + j]
      axis.copy(along).multiplyScalar(cos(angle)).addScaledVector(arch, sin(angle))
      this.rotation.setFromUnitVectors(this.rest[j], axis)
      if (thumb) this.rotation.premultiply(this.roll.setFromAxisAngle(axis, -0.17 * (j + 1)))
      here.quaternion.rotateTowards(this.rotation, dt ? 13 * dt : Math.PI)
      axis.copy(this.rest[j]).applyQuaternion(here.quaternion)
      bones[start + j + 1].position.copy(here.position).addScaledVector(axis, lengths[j])
      angle -= j === 0 ? f : g
    }
    bones[start + 3].quaternion.copy(bones[start + 2].quaternion)
    // The original volume weights straddle the outside of each knuckle.
    for (let j = 1; j <= 2; j++) {
      const joint = bones[start + j],
        volume = bones[start + 6 - j]
      volume.position.copy(joint.position)
      volume.quaternion.copy(joint.quaternion).slerp(bones[start + j - 1].quaternion, 0.5)
    }
  }
}

export class Hand {
  readonly mesh: SkinnedMesh
  readonly pads = digits.map(() => new Vector3())
  readonly forearmX = new Vector3()
  private readonly bones: Bone[]
  private readonly fingers: Digit[]
  private readonly forearm: Vector3
  private readonly x = new Vector3(1, 0, 0)
  private readonly y = new Vector3()
  private readonly z = new Vector3()
  private readonly desired = new Vector3()
  private readonly point = new Vector3()
  private readonly direction = new Vector3()
  private readonly palmX = new Vector3()
  private readonly palmY = new Vector3()
  private readonly palmZ = new Vector3()
  private readonly orientation = new Quaternion()
  private readonly padBase = new Vector3()
  private readonly anchor = new Vector3()
  private readonly basis = new Matrix4()
  private readonly inverse = new Quaternion()
  private hook = 0
  private lift = 0

  constructor(
    private side: number,
    source: SkinnedMesh,
    private height: RockHeight,
  ) {
    const mesh = (this.mesh = new SkinnedMesh(source.geometry, source.material))
    mesh.name = side < 0 ? 'Left hand' : 'Right hand'
    mesh.castShadow = mesh.receiveShadow = true
    const joints = (this.bones = source.skeleton.bones.map((b) => b.clone(false)))
    this.forearm = joints[1].position.clone()
    this.fingers = digits.map((spec) => new Digit(spec, joints))
    mesh.add(...joints)
    mesh.bind(new Skeleton(joints))
    mesh.scale.x = side
    mesh.boundingSphere = new Sphere(new Vector3(0, 0.041, 0), 0.18)
  }

  private local(v: Vector3) {
    v.applyQuaternion(this.inverse)
    v.x *= this.side
    return v
  }

  // A crack can be much narrower than a palm. Lift the knuckles or roll
  // onto one side when the neutral grip would put the palm inside the lip.
  private clearPalm(rest: number) {
    const { mesh, desired, y, palmX, palmY, palmZ, point, height } = this
    let best = Infinity,
      roll = 0,
      lift = rest
    for (const r of [0, -0.2, 0.2, -0.43, 0.43, -0.75, 0.75]) {
      palmX.copy(desired).applyAxisAngle(y, r)
      for (const a of [rest, rest + 0.092, rest + 0.182, min(0.61, rest + 0.27)]) {
        palmY.copy(y).applyAxisAngle(palmX, a)
        palmZ.crossVectors(palmX, palmY)
        let inside = 0
        for (const [across, along, thickness] of palmProbes) {
          point
            .copy(mesh.position)
            .addScaledVector(palmX, across * this.side)
            .addScaledVector(palmY, along)
            .addScaledVector(palmZ, -thickness)
          inside = max(inside, height(point.x, point.y) + 0.003 - point.z)
        }
        const cost = inside + 0.006 * r * r + 0.06 * (a - rest) ** 2
        if (cost < best) {
          best = cost
          roll = r
          lift = a
        }
        if (best === 0) return rest
      }
    }
    desired.applyAxisAngle(y, roll)
    return lift
  }

  private wrist(chain: Chain, dt: number) {
    const { x, y, z, mesh, direction, desired, bones } = this
    mesh.position.copy(chain.end)
    y.subVectors(chain.tip, chain.end).normalize()
    if (y.lengthSq() < 0.01) y.copy(up)
    z.copy(outward).lerp(chain.normal, chain.contact ? 0.41 : 0.09)
    // Roll the palm toward the thigh as the elbow opens, thumb forward.
    z.lerp(desired.set(this.side, 0, 0.48), chain.hang)
    desired.crossVectors(y, z)
    // Parallel transport the lateral axis through a reach directly toward
    // the rock. Never roll the hand 180 degrees in a single frame.
    x.addScaledVector(y, -x.dot(y))
    if (x.lengthSq() < 0.001) x.crossVectors(y, Math.abs(y.z) < 0.8 ? outward : up)
    x.normalize()
    if (desired.lengthSq() < 0.002) desired.copy(x)
    desired.normalize()
    const rest =
      (0.394 - 0.193 * this.hook + 0.17 * max(0, -y.z - 0.51)) * (1 - chain.hang) - 0.045 * chain.hang
    const lift = chain.contact ? this.clearPalm(rest) : rest
    this.lift += (lift - this.lift) * (dt ? 1 - exp(-28 * dt) : 1)
    const delta = Math.atan2(direction.crossVectors(x, desired).dot(y), x.dot(desired))
    x.applyAxisAngle(y, dt ? clamp(delta, -dt * 10, dt * 10) : delta)
    y.applyAxisAngle(x, this.lift)
    z.crossVectors(x, y).normalize()
    this.orientation.setFromRotationMatrix(this.basis.makeBasis(x, y, z))
    if (dt && !chain.contact) {
      mesh.quaternion.rotateTowards(this.orientation, 14 * dt)
      x.set(1, 0, 0).applyQuaternion(mesh.quaternion)
      y.copy(up).applyQuaternion(mesh.quaternion)
      z.copy(outward).applyQuaternion(mesh.quaternion)
    } else mesh.quaternion.copy(this.orientation)
    this.inverse.copy(mesh.quaternion).invert()
    this.local(this.anchor.subVectors(chain.tip, chain.end))
    // Bend inside the cuff, about the carpus, not about the truncated end
    // of the forearm mesh.
    this.local(direction.subVectors(chain.end, chain.bend)).normalize()
    bones[1].quaternion.setFromUnitVectors(up, direction)
    bones[1].position.copy(this.forearm).applyQuaternion(bones[1].quaternion)
    // Carry the oval forearm's actual roll out to the knitted opening.
    this.forearmX.set(1, 0, 0).applyQuaternion(bones[1].quaternion)
    this.forearmX.x *= this.side
    this.forearmX.applyQuaternion(mesh.quaternion)
  }

  private gap(forward: number, depth: number, r: number) {
    const { padBase, y, z, height } = this
    const u = padBase.x + y.x * forward + z.x * depth,
      v = padBase.y + y.y * forward + z.y * depth
    const edge = r + 0.0009
    let surface = max(
      height(u, v) + r + 0.00025,
      height(u - edge, v) + 0.0035,
      height(u + edge, v) + 0.0035,
      height(u, v - edge) + 0.0035,
      height(u, v + edge) + 0.0035,
    )
    if (surface - height(u, v) > r + 0.001) {
      const d = edge * 0.75
      surface = max(
        surface,
        height(u - d, v - d) + 0.003,
        height(u + d, v - d) + 0.003,
        height(u - d, v + d) + 0.003,
        height(u + d, v + d) + 0.003,
      )
    }
    return padBase.z + y.z * forward + z.z * depth - surface
  }

  // Close each finger in its own plane. Try a slightly longer or shorter
  // chord on a step, without pulling a digit sideways across its neighbour.
  private pad(f: Digit, base: Vector3, thumb: boolean, coupling: number, tip: Vector3) {
    const { point, anchor, padBase, x, y, z, mesh } = this
    let across = thumb ? f.lateral + 0.012 * this.hook : f.lateral * (1.046 - 0.081 * this.hook)
    if (f.lateral === 0) {
      // The centre of the supporting pad sits beside a crack wall, not
      // directly above it. Offset at most one pad radius along its slope.
      const r = f.radius
      const slope =
        this.height(tip.x - r * x.x, tip.y - r * x.y) -
        this.height(tip.x + r * x.x, tip.y + r * x.y) +
        2 * r * x.z
      across += (this.side * 0.82 * r * slope) / Math.hypot(2 * r, slope)
    }
    const dx = across - base.x,
      dy = anchor.y + f.down - base.y,
      dz = anchor.z + f.radius - base.z
    const low = Math.sqrt(max(0.0001, f.chord(thumb ? 1.18 : 1.65, coupling) - dx * dx))
    const high = Math.sqrt(max(0.0001, f.chord(thumb ? 0.56 : 0.36, coupling) - dx * dx))
    const preferred = clamp(Math.hypot(dy, dz), low, high)
    const start = clamp(Math.atan2(dz, dy), -1.29, 0.12)
    padBase
      .copy(mesh.position)
      .addScaledVector(x, this.side * across)
      .addScaledVector(y, base.y)
      .addScaledVector(z, base.z)
    let best = Infinity
    for (const reach of [preferred, high, low]) {
      const gap = (angle: number) => this.gap(reach * cos(angle), reach * sin(angle), f.radius)
      let angle = start,
        dist = gap(start)
      const step = dist < 0 ? 0.125 : -0.125
      for (let i = 0; i < 11 && Math.abs(dist) > 0.00035; i++) {
        const next = clamp(angle + step, -1.31, 0.16)
        if (angle === next) break
        const other = gap(next)
        if (dist * other <= 0) {
          let open = dist > 0 ? angle : next,
            shut = dist > 0 ? next : angle
          for (let k = 0; k < 5; k++) {
            const mid = (open + shut) * 0.5
            if (gap(mid) > 0) open = mid
            else shut = mid
          }
          angle = open
          dist = gap(open)
          break
        }
        if (dist > 0 && other > dist + 0.001) break
        angle = next
        dist = other
      }
      const u = reach * cos(angle),
        v = reach * sin(angle)
      const score = (u - dy) ** 2 + (v - dz) ** 2 + (dist < 0 ? 90 : 2) * dist ** 2
      if (score < best) {
        best = score
        point.set(across, base.y + u, base.z + v)
      }
      if (best < 0.000016) break
    }
    // If the thumb can't oppose this edge, let it rest beside the index.
    // Do not extend it straight down in search of a distant bit of rock.
    if (thumb && (point.y < 0.059 || best > 0.00082)) {
      const tuck = this.direction.set(-0.052, 0.08, -0.034)
      const clear = this.gap(tuck.y - base.y, tuck.z - base.z, f.radius)
      point.lerp(tuck, ramp(0.001, 0.013, clear))
    }
  }

  update(chain: Chain, dt: number) {
    const grip =
      chain.grip === 'crimp' ? 0.91 : chain.grip === 'jam' ? 0.63 : chain.grip === 'ledge' ? 0.48 : 0.09
    const hook = chain.contact ? min(1, grip + chain.load / 2050) : 0.18
    this.hook += (hook - this.hook) * (dt ? 1 - exp(-25 * dt) : 1)
    this.wrist(chain, dt)
    const air = chain.tip.z - this.height(chain.tip.x, chain.tip.y)
    const free = chain.contact ? 0 : ramp(0.003, 0.069, air)
    for (const [i, f] of this.fingers.entries()) {
      const thumb = f.start === 31
      const base = this.bones[f.start].position
      const coupling = thumb ? 0.71 : 0.64 - 0.49 * this.hook
      const goal = this.point
      if (free < 1) this.pad(f, base, thumb, coupling, chain.tip)
      if (free > 0) {
        // An extended index leads the reach; unloaded ring and little
        // fingers relax further into the palm.
        const v = this.direction,
          rest = chain.hang
        if (thumb) v.set(-0.054 + 0.01 * rest, 0.077 + 0.004 * rest, -0.038 - 0.011 * rest)
        else {
          const length = f.lengths[0] + f.lengths[1] + f.lengths[2] - f.radius
          v.set(f.lateral * 0.19 - 0.003, length * (0.99 - 0.74 * f.curl * f.curl), -length * f.curl)
          if (rest) {
            // The resting fingers gather into a loose cascade, with the
            // pinky more flexed than the index. Preserve every bone length.
            const arc = 0.29 + 1.1 * f.curl
            const span = Math.sqrt(f.chord(0.36 + 0.86 * f.curl, coupling))
            v.lerp(this.padBase.set(-base.x * 0.075, span * cos(arc), -span * sin(arc)), rest)
          }
          v.add(base)
        }
        goal.lerp(v, free)
      }
      f.target.lerp(goal, dt ? 1 - exp(-(chain.contact ? 42 : 25) * dt) : 1)
      f.pose(this.bones, coupling, thumb, dt)
      const pad = this.pads[i]
        .copy(this.bones[f.start + 3].position)
        .lerp(this.bones[f.start + 2].position, f.radius / f.lengths[2])
      pad.x *= this.side
      pad.applyQuaternion(this.mesh.quaternion).add(chain.end)
    }
  }
}
