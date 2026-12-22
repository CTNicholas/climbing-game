import * as T from 'three'

export type Station = [number, number, number, number?]

export type Dart = [number, number, number, number, number, number]
const tau = Math.PI * 2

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

export class Loft {
  readonly geometry = new T.BufferGeometry()
  readonly points: T.BufferAttribute
  readonly rows: Station[]
  readonly drape: Float32Array
  readonly cos: Float32Array
  readonly sin: Float32Array
  readonly stride: number
  readonly size: number
  readonly rowCount: number
  readonly normals: T.BufferAttribute
  private readonly positionArray: Float32Array
  private readonly normalArray: Float32Array
  private readonly rowBefore: Uint32Array
  private readonly rowAfter: Uint32Array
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
    this.positionArray = this.points.array as Float32Array
    this.normalArray = this.normals.array as Float32Array
    this.rowCount = rows.length * copies
    this.rowBefore = new Uint32Array(this.rowCount)
    this.rowAfter = new Uint32Array(this.rowCount)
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
    for (let copy = 0; copy < copies; copy++) {
      const base = copy * size
      const offset = copy * rows.length
      for (let i = 0; i < rows.length; i++) {
        const row = base + i * stride
        const slot = offset + i
        this.rowBefore[slot] = i ? row - stride : row
        this.rowAfter[slot] = i + 1 < rows.length ? row + stride : row
      }
    }
    const g = this.geometry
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
    const { points, normals, stride, n, rowBefore, rowAfter, positionArray, normalArray } = this
    this.bounds.center.copy(centre)
    let rowSlot = 0
    for (let row = 0; row < points.count; row += stride) {
      const before = rowBefore[rowSlot]
      const after = rowAfter[rowSlot]
      rowSlot++
      let prev = row + n - 1
      let next = row + 1
      for (let j = 0; j < n; j++) {
        const a = prev * 3
        const b = (next === row + n ? row : next) * 3
        const c = (before + j) * 3
        const d = (after + j) * 3
        const tx = positionArray[b] - positionArray[a]
        const ty = positionArray[b + 1] - positionArray[a + 1]
        const tz = positionArray[b + 2] - positionArray[a + 2]
        const vx = positionArray[d] - positionArray[c]
        const vy = positionArray[d + 1] - positionArray[c + 1]
        const vz = positionArray[d + 2] - positionArray[c + 2]
        let nx = ty * vz - tz * vy
        let ny = tz * vx - tx * vz
        let nz = tx * vy - ty * vx
        const lengthSq = nx * nx + ny * ny + nz * nz
        if (lengthSq > 0) {
          const inv = 1 / Math.sqrt(lengthSq)
          nx *= inv
          ny *= inv
          nz *= inv
        }
        const id = (row + j) * 3
        normalArray[id] = nx
        normalArray[id + 1] = ny
        normalArray[id + 2] = nz
        prev = row + j
        next = row + j + 2
      }
      const seam = (row + n) * 3
      const start = row * 3
      normalArray[seam] = normalArray[start]
      normalArray[seam + 1] = normalArray[start + 1]
      normalArray[seam + 2] = normalArray[start + 2]
    }
    points.needsUpdate = normals.needsUpdate = true
  }
}
