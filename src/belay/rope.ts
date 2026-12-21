import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three'
import type { RockHeight } from '../core/rig'
import { RADIUS, type Strand } from './strand'

const RINGS = 168,
  SIDES = 10
const TAU = Math.PI * 2

/** Interlaced bias yarns with short bone and burnt-umber tracer picks. */
function sheath() {
  const w = 96,
    h = 256,
    pixels = new Uint8Array(w * h * 4)
  for (let y = 0, k = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h
      const a = u * 10 + v * 24,
        b = u * 10 - v * 24
      const over = (Math.floor(a) + Math.floor(b)) & 1
      const thread = over ? a : b
      const ridge = Math.sin(Math.PI * (thread - Math.floor(thread)))
      const fleck = (u * 4 + v * 3) % 1 < 0.29 && (v * 6 + Math.floor(u * 4) * 0.5) % 1 < 0.34
      const tint = 0.84 + 0.18 * ridge + 0.03 * Math.cos(TAU * (u * 34 + v * 79))
      const light = fleck && over,
        dark = fleck && !over
      pixels[k++] = tint * (light ? 240 : dark ? 94 : 207)
      pixels[k++] = tint * (light ? 188 : dark ? 36 : 63)
      pixels[k++] = tint * (light ? 127 : dark ? 25 : 31)
      pixels[k++] = 255
    }
  }
  const map = new DataTexture(pixels, w, h)
  map.wrapS = map.wrapT = RepeatWrapping
  map.colorSpace = SRGBColorSpace
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return new MeshStandardMaterial({
    name: 'Iron oxide • nylon sheath',
    map,
    bumpMap: map,
    bumpScale: 0.00014,
    roughness: 0.82,
  })
}

function attribute(components: number) {
  return new BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * components), components).setUsage(
    DynamicDrawUsage,
  )
}

/** A single reusable swept tube. UVs follow material, not distance in the shot. */
export class RopeSkin extends Mesh<BufferGeometry, MeshStandardMaterial> {
  private readonly centers = Array.from({ length: RINGS + 1 }, () => new Vector3())
  private readonly vertices = attribute(3)
  private readonly normals = attribute(3)
  private readonly uvs = attribute(2)
  private readonly tangent = new Vector3()
  private readonly u = new Vector3()
  private readonly v = new Vector3()
  private readonly radial = new Vector3()

  constructor(private readonly height: RockHeight) {
    super(new BufferGeometry(), sheath())
    this.name = 'Dynamic strand'
    this.castShadow = this.receiveShadow = true
    this.frustumCulled = false
    const index: number[] = []
    for (let i = 0; i < RINGS; i++) {
      for (let j = 0; j < SIDES; j++) {
        const a = i * (SIDES + 1) + j,
          b = a + SIDES + 1
        index.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
    this.geometry.setIndex(index)
    this.geometry.setAttribute('position', this.vertices)
    this.geometry.setAttribute('normal', this.normals)
    this.geometry.setAttribute('uv', this.uvs)
  }

  update(strand: Strand) {
    const p = strand.points,
      last = p.length - 1
    if (last < 1) return
    for (let i = 0; i <= RINGS; i++) {
      const t = (i * last) / RINGS,
        j = Math.min(Math.floor(t), last - 1)
      const r = t - j,
        r2 = r * r,
        r3 = r2 * r
      const a = p[j],
        b = p[j + 1]
      const c = this.centers[i]
      c.copy(a.position)
        .multiplyScalar(1 - 2.5 * r2 + 1.5 * r3)
        .addScaledVector(b.position, 0.5 * r + 2 * r2 - 1.5 * r3)
        .addScaledVector(p[Math.max(0, j - 1)].position, -0.5 * r + r2 - 0.5 * r3)
        .addScaledVector(p[Math.min(last, j + 2)].position, 0.5 * (r3 - r2))
      // A spline between clear beads can otherwise cut through a thin lip.
      if (i > 0 && i < RINGS) c.z = Math.max(c.z, this.height(c.x, c.y) + RADIUS)
      const s = a.s + (b.s - a.s) * r
      for (let k = 0; k <= SIDES; k++) this.uvs.setXY(i * (SIDES + 1) + k, k / SIDES, s / 0.084)
    }

    // Transport an orthogonal frame along the strand without a Frenet flip
    // where a bight straightens. Ring seams repeat the same vertex normal.
    const { tangent, u, v, radial } = this
    u.set(0, 0, 1)
    for (let i = 0; i <= RINGS; i++) {
      const c = this.centers[i]
      tangent.subVectors(this.centers[Math.min(RINGS, i + 1)], this.centers[Math.max(0, i - 1)]).normalize()
      if (tangent.lengthSq() < 0.5) tangent.set(0, 1, 0)
      if (Math.abs(u.dot(tangent)) > 0.999) {
        if (Math.abs(tangent.x) < 0.9) u.set(1, 0, 0)
        else u.set(0, 0, 1)
      }
      v.crossVectors(tangent, u).normalize()
      u.crossVectors(v, tangent)
      for (let j = 0; j <= SIDES; j++) {
        const a = (TAU * j) / SIDES,
          k = i * (SIDES + 1) + j
        radial.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))
        this.vertices.setXYZ(k, c.x + radial.x * RADIUS, c.y + radial.y * RADIUS, c.z + radial.z * RADIUS)
        this.normals.setXYZ(k, radial.x, radial.y, radial.z)
      }
    }
    this.vertices.needsUpdate = this.normals.needsUpdate = this.uvs.needsUpdate = true
  }
}
