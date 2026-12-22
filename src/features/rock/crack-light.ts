import { DataTexture, LinearFilter, RGFormat, Vector4, type Vector3 } from 'three'
import { ramp } from '../../core/math'

const size = 320,
  density = 200,
  radius = 8

export const crackLight = /* glsl */ `
  if (slotArea.w > 0.) {
    vec2 uv = (vPoint.xy - slotArea.xy) * ${density / size};
    vec2 slot = textureLod(slotMap, uv, 0.).rg;
    float depth = vPoint.z - slotArea.z - 3. * (slot.g - .5);
    float lip = 1. - smoothstep(.035, .072, max(depth, -.65 * depth));
    float rim = 1. - smoothstep(0., .115, abs(slot.r - .84));
    vec3 light = vec3(1., .63, .2) * (.84 * rim + .11 * slot.r * slot.r);
    reflectedLight.indirectDiffuse += light * slotArea.w * lip;
  }
`

export class CrackLight {
  readonly area = new Vector4(0, 0, 0, 0)
  private readonly pixels = new Uint8Array(size * size * 2)
  readonly map = new DataTexture(this.pixels, size, size, RGFormat)
  private previous?: readonly Vector3[]
  private age = 0

  constructor() {
    this.map.magFilter = this.map.minFilter = LinearFilter
    this.map.needsUpdate = true
  }

  update(slots: readonly Vector3[], dt: number) {
    if (!slots.length) {
      this.area.w = this.age = 0
      return
    }
    if (slots !== this.previous) {
      this.paint(slots)
      this.previous = slots
    }
    this.age += dt
    this.area.w = ramp(0, 0.18, this.age)
  }

  private paint(slots: readonly Vector3[]) {
    const { pixels, area } = this
    let left = Infinity,
      bottom = Infinity
    for (const p of slots) {
      left = Math.min(left, p.x)
      bottom = Math.min(bottom, p.y)
    }
    const border = (radius + 1.5) / density
    area.set(left - border, bottom - border, slots[0].z, 0)
    pixels.fill(0)
    for (const p of slots) {
      const x = Math.floor((p.x - area.x) * density)
      const y = Math.floor((p.y - area.y) * density)
      const z = Math.round(255 * (0.5 + (p.z - area.z) / 3))
      for (let j = -radius; j <= radius; j++) {
        for (let i = -radius; i <= radius; i++) {
          const v = Math.round(255 * (1 - (i * i + j * j) / (radius * radius)))
          const k = ((y + j) * size + x + i) * 2
          if (v <= pixels[k]) continue
          pixels[k] = v
          pixels[k + 1] = z
        }
      }
    }
    this.map.needsUpdate = true
  }
}
