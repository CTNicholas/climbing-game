import * as T from 'three'

// Local sculpt coordinates are millimetres. Bake the small details together by finish.
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const mix = T.MathUtils.lerp
export const clamp = (x: number) => T.MathUtils.clamp(x, 0, 1)
export const bell = (x: number) => Math.exp(-x * x)
export const paint = (hex: number, gain = 1) => new T.Color(hex).multiplyScalar(gain)
export const tau = Math.PI * 2
export type Point = [number, number, number]

export class Surface {
  positions: number[] = []
  colors: number[] = []
  uv: number[] = []
  faces: number[] = []

  point(p: T.Vector3, color: T.Color) {
    this.positions.push(p.x, p.y, p.z)
    this.colors.push(color.r, color.g, color.b)
    this.uv.push((p.x + p.z * 0.54) / 49, (p.y + p.z * 0.7) / 49)
    return this.positions.length / 3 - 1
  }

  join(a: number[], b: number[], reverse = false, closed = true) {
    if (reverse) [a, b] = [b, a]
    for (let i = 0; i < a.length - Number(!closed); i++) {
      const j = (i + 1) % a.length
      this.faces.push(a[i], b[i], a[j], a[j], b[i], b[j])
    }
  }

  grid(nx: number, ny: number, sample: (u: number, v: number) => number, reverse = false, wrap = false) {
    let prev: number[] = []
    for (let j = 0; j <= ny; j++) {
      const row = []
      for (let i = 0; i <= nx - Number(wrap); i++) row.push(sample(i / nx, j / ny))
      if (j) this.join(prev, row, reverse, wrap)
      prev = row
    }
  }

  // Sweep a tapering section with a transported frame. Flatten for webbing or hair.
  sweep(path: Point[], radii: number[], color: number, flat = 1, normal = V(1), n = 8) {
    let prev: number[] = []
    path.forEach((p, i) => {
      const along = V(...(path[i + 1] ?? p))
        .sub(V(...(path[i - 1] ?? p)))
        .normalize()
      const wide = V().crossVectors(along, normal)
      if (wide.lengthSq() < 1e-6) wide.crossVectors(along, V(0, 1))
      wide.normalize()
      normal = V().crossVectors(wide, along)
      const row = []
      for (let j = 0; j < n; j++) {
        const a = (j * tau) / n
        const at = V(...p)
          .addScaledVector(wide, radii[i] * Math.sin(a))
          .addScaledVector(normal, radii[i] * flat * Math.cos(a))
        row.push(this.point(at, paint(color, 0.92 + 0.08 * Math.cos(a))))
      }
      if (i) this.join(prev, row, true)
      prev = row
    })
  }

  geometry() {
    const g = new T.BufferGeometry()
    g.setIndex(this.faces)
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.computeVertexNormals()
    return g
  }

  mesh(name: string, material: T.Material) {
    const m = new T.Mesh(this.geometry(), material)
    m.name = name
    m.castShadow = m.receiveShadow = true
    return m
  }
}

// Tileable fine grain; no canvas, image requests, or changes to the sim's random state.
export function finish(roughness: number, grain: number, metalness = 0) {
  const pixels = new Uint8Array(128 * 128)
  let seed = 37457
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const map = new T.DataTexture(pixels, 128, 128, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness,
    bumpMap: map,
    bumpScale: grain,
    side: T.DoubleSide,
  })
}
