import * as T from 'three'

// Station, transverse & sagittal radii and baked contact occlusion.
export type Station = [number, number, number, number?]
// Station, half-width, depth, azimuth, diagonal cut, angular spread.
export type Dart = [number, number, number, number, number, number]
const tau = Math.PI * 2
const scratch = new T.Vector3(),
  dv = new T.Vector3()

function subdivide(control: Station[], step: number) {
  const rows: Station[] = []
  for (let i = 1; i < control.length; i++) {
    const [v, x, z, shade = 1] = control[i - 1],
      [end, a, b, color = 1] = control[i]
    const n = Math.max(1, Math.round((end - v) / step))
    for (let j = 0; j < n; j++) {
      const t = j / n
      rows.push([v + t * (end - v), x + t * (a - x), z + t * (b - z), shade + t * (color - shade)])
    }
  }
  rows.push(control[control.length - 1])
  return rows
}

/** Fixed topology, one draw for a matched pair. Duplicate the UV cut but not the lighting seam. */
export class Loft {
  readonly points: T.BufferAttribute
  readonly rows: Station[]
  readonly drape: Float32Array
  readonly cos: Float32Array
  readonly sin: Float32Array
  readonly stride: number
  readonly size: number
  private readonly normals: T.BufferAttribute
  private readonly bounds = new T.Sphere(new T.Vector3(), 1.65)

  constructor(
    parent: T.Group,
    name: string,
    material: T.Material,
    readonly n: number,
    stations: Station[],
    step: number,
    darts: Dart[],
    copies = 1,
  ) {
    const rows = (this.rows = subdivide(stations, step))
    const stride = (this.stride = n + 1)
    const size = (this.size = rows.length * stride)
    const count = size * copies
    this.points = new T.BufferAttribute(new Float32Array(3 * count), 3).setUsage(T.DynamicDrawUsage)
    this.normals = new T.BufferAttribute(new Float32Array(3 * count), 3).setUsage(T.DynamicDrawUsage)
    this.drape = new Float32Array(count)
    this.cos = Float32Array.from({ length: stride }, (_, j) => Math.cos(((j % n) * tau) / n))
    this.sin = Float32Array.from({ length: stride }, (_, j) => Math.sin(((j % n) * tau) / n))
    const color = new T.BufferAttribute(new Float32Array(3 * count), 3)
    const uv = new T.BufferAttribute(new Float32Array(2 * count), 2)
    const index: number[] = []
    const v0 = rows[0][0],
      span = rows[rows.length - 1][0] - v0
    for (let k = 0; k < copies; k++) {
      for (let i = 0; i < rows.length; i++) {
        const [v, , , ao = 1] = rows[i]
        for (let j = 0; j <= n; j++) {
          const id = k * size + i * stride + j
          const theta = (tau * (j % n)) / n
          let offset = 0
          for (const [centre, width, depth, direction, slope, spread] of darts) {
            const a = theta - direction - k * (0.27 + Math.sin(centre * 53) * 0.53)
            const peak =
              centre +
              slope * (Math.sin(a) + 0.26 * Math.sin(2 * a + 13 * centre)) +
              width * (0.33 * Math.sin(3 * theta + 41 * centre + k * 2) + k * 0.6 * Math.cos(70 * centre))
            const q = (v - peak) / width
            if (Math.abs(q) < 4.5) {
              offset +=
                depth *
                (Math.exp(-q * q) - 0.79 * Math.exp(-1.7 * (q + 1.34) ** 2)) *
                Math.max(0, (Math.cos(a) + spread) / (1 + spread))
            }
          }
          this.drape[id] = offset
          const light = ao * (1 + Math.max(-0.31, Math.min(0.055, offset * 44)))
          color.setXYZ(id, light, light, light)
          uv.setXY(id, j / n, (v - v0) / span)
          if (i + 1 < rows.length && j < n) {
            index.push(id, id + 1, id + stride, id + 1, id + stride + 1, id + stride)
          }
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setIndex(index)
    g.setAttribute('position', this.points)
    g.setAttribute('normal', this.normals)
    g.setAttribute('color', color)
    g.setAttribute('uv', uv)
    g.boundingSphere = this.bounds
    const mesh = new T.Mesh(g, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }

  finish(centre: T.Vector3) {
    const { points, normals, stride, size, n } = this
    this.bounds.center.copy(centre)
    for (let row = 0; row < points.count; row += stride) {
      const before = row % size ? row - stride : row
      const after = (row + stride) % size ? row + stride : row
      for (let j = 0; j < n; j++) {
        const a = row + ((j + n - 1) % n),
          b = row + ((j + 1) % n)
        const c = before + j,
          d = after + j
        scratch.set(
          points.getX(b) - points.getX(a),
          points.getY(b) - points.getY(a),
          points.getZ(b) - points.getZ(a),
        )
        dv.set(
          points.getX(d) - points.getX(c),
          points.getY(d) - points.getY(c),
          points.getZ(d) - points.getZ(c),
        )
        scratch.cross(dv).normalize()
        normals.setXYZ(row + j, scratch.x, scratch.y, scratch.z)
      }
      normals.copyAt(row + n, normals, row)
    }
    points.needsUpdate = normals.needsUpdate = true
  }
}
