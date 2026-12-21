import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  type Camera,
  Frustum,
  Matrix4,
  type Ray,
  Sphere,
  Vector3,
} from 'three'
import type { RockHeight } from '../../core/rig'

const { abs, min, max } = Math

function risingDiagonal(lowerLeft: number, lowerRight: number, upperLeft: number, upperRight: number) {
  return abs(lowerLeft - upperRight) < abs(lowerRight - upperLeft)
}

export function frontSurface(geometry: BufferGeometry) {
  const p = geometry.getAttribute('position').array
  const index = geometry.getIndex()!.array
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const { min: lo, max: hi } = geometry.boundingBox!
  const col = (x: number) => Math.floor((x - lo.x) * 50)
  const row = (y: number) => Math.floor((y - lo.y) * 50)
  const width = col(hi.x) + 1
  const cells: number[][] = new Array(width * (row(hi.y) + 1))
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3,
      b = index[t + 1] * 3,
      c = index[t + 2] * 3
    const left = col(min(p[a], p[b], p[c])),
      right = col(max(p[a], p[b], p[c]))
    const bottom = row(min(p[a + 1], p[b + 1], p[c + 1])),
      top = row(max(p[a + 1], p[b + 1], p[c + 1]))
    for (let y = bottom; y <= top; y++)
      for (let x = left; x <= right; x++) (cells[y * width + x] ??= []).push(t)
  }

  return (x: number, y: number, z: number) => {
    if (x < lo.x || x > hi.x || y < lo.y || y > hi.y) return z
    const bucket = cells[row(y) * width + col(x)]
    if (!bucket) return z
    for (const t of bucket) {
      const a = index[t] * 3,
        b = index[t + 1] * 3,
        c = index[t + 2] * 3
      const dx = x - p[a],
        dy = y - p[a + 1]
      const bx = p[b] - p[a],
        by = p[b + 1] - p[a + 1],
        cx = p[c] - p[a],
        cy = p[c + 1] - p[a + 1]
      const det = bx * cy - by * cx
      if (!det) continue
      const u = (dx * cy - dy * cx) / det
      if (u < 0 || u > 1) continue
      const v = (dy * bx - dx * by) / det
      if (v >= 0 && u + v <= 1) z = max(z, (1 - u - v) * p[a + 2] + u * p[b + 2] + v * p[c + 2])
    }
    return z
  }
}

function refinements(width: number, points: Float32Array, refine: boolean) {
  const count = points.length / 3
  const horizontal = new Uint32Array(count)
  const vertical = new Uint32Array(count)
  const centres = new Uint32Array(count)
  let next = count
  if (refine) {
    const stride = 3 * width
    for (let y = 2; y < count / width - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        const i = y * width + x
        const n = 3 * i
        if (points[n + 3] - points[n - 3] > 0.021 || points[n + stride + 1] - points[n - stride + 1] > 0.021)
          continue
        const twice = 2 * points[n + 2]
        const across = points[n - 1] + points[n + 5] - twice
        const up = points[n + 2 - stride] + points[n + 2 + stride] - twice
        if (max(abs(across), abs(up)) < 0.005) continue
        horizontal[i - 1] ||= next++
        horizontal[i] ||= next++
        vertical[i - width] ||= next++
        vertical[i] ||= next++
      }
    }
    for (let i = 0; i < count - width; i++) {
      if (horizontal[i] || horizontal[i + width] || vertical[i] || vertical[i + 1]) centres[i] = next++
    }
  }
  return { horizontal, vertical, centres, next }
}

function sector(
  centre: number,
  a: number,
  b: number,
  mid: number,
  along: number,
  inward: number,
  positions: Float32Array,
) {
  const tip = centre * (2 * inward)
  if (!mid) return tip + a * (1 - inward - along) + b * (along - inward)
  const w = abs(2 * along - 1)
  return tip + (along < 0.5 ? a : b) * w + positions[mid * 3 + 2] * (1 - 2 * inward - w)
}

const view = new Frustum()
const projection = new Matrix4()

export class Strip extends BufferGeometry {
  private readonly boxes: Box3[] = []

  constructor(
    source: BufferGeometry,
    private readonly cuts: number[],
  ) {
    super()
    for (const [name, data] of Object.entries(source.attributes)) this.setAttribute(name, data)
    const index = source.getIndex()!
    this.setIndex(index)
    this.setDrawRange(cuts[0], cuts[cuts.length - 1] - cuts[0])
    const bounds = new Box3()
    const point = new Vector3()
    const positions = source.getAttribute('position')
    for (let n = 1; n < cuts.length; n++) {
      const box = new Box3()
      for (let i = cuts[n - 1]; i < cuts[n]; i++)
        box.expandByPoint(point.fromBufferAttribute(positions, index.getX(i)))
      this.boxes.push(box)
      bounds.union(box)
    }
    this.boundingSphere = bounds.getBoundingSphere(new Sphere())
    this.boundingSphere.radius += 1e-6
  }

  frame(camera: Camera) {
    view.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const { boxes, cuts } = this
    let a = 0,
      b = boxes.length
    while (a < b && !view.intersectsBox(boxes[a])) a++
    while (b > a && !view.intersectsBox(boxes[b - 1])) b--
    this.setDrawRange(cuts[a], cuts[b] - cuts[a])
  }
}

export function surfaceGrid(
  width: number,
  points: Float32Array,
  stone: Float32Array,
  sample?: RockHeight,
  bands = [{ bottom: 0, top: points.length / (3 * width) - 1, columns: [0, width - 1] }],
) {
  const count = points.length / 3
  const rows = count / width
  const { horizontal, vertical, centres, next } = refinements(width, points, !!sample)
  const positions = new Float32Array(next * 3)
  const geology = new Float32Array(next * 3)
  positions.set(points)
  geology.set(stone)
  const indices = new Uint32Array(((width - 1) * (rows - 1) + next - count) * 6)
  const first = new Uint32Array(count)
  const lengths = new Uint8Array(count)
  const ranges: number[][] = []
  let cursor = 0
  const triangle = (a: number, b: number, c: number) => {
    indices[cursor++] = a
    indices[cursor++] = b
    indices[cursor++] = c
  }
  const insert = (id: number, a: number, b: number) => {
    if (!id || !sample) return
    const n = id * 3
    const x = (points[a * 3] + points[b * 3]) / 2
    const y = (points[a * 3 + 1] + points[b * 3 + 1]) / 2
    positions[n] = x
    positions[n + 1] = y
    positions[n + 2] = sample(x, y)
    for (let k = 0; k < 3; k++) geology[n + k] = (stone[a * 3 + k] + stone[b * 3 + k]) / 2
  }
  const fan = (centre: number, a: number, mid: number, b: number) => {
    if (mid) {
      triangle(centre, a, mid)
      triangle(centre, mid, b)
    } else triangle(centre, a, b)
  }
  const z = (id: number) => positions[3 * id + 2]
  for (const { bottom, top, columns } of bands) {
    const cuts = [cursor]
    for (let column = 1; column < columns.length; column++) {
      for (let y = bottom; y < top; y++) {
        for (let x = columns[column - 1]; x < columns[column]; x++) {
          const a = y * width + x,
            b = a + 1,
            c = a + width,
            d = c + 1
          first[a] = cursor
          const centre = centres[a]
          if (centre) {
            insert(centre, a, d)
            insert(horizontal[a], a, b)
            insert(vertical[a], a, c)
            fan(centre, a, horizontal[a], b)
            fan(centre, b, vertical[b], d)
            fan(centre, d, horizontal[c], c)
            fan(centre, c, vertical[a], a)
          } else {
            const rising = risingDiagonal(z(a), z(b), z(c), z(d))
            triangle(a, b, rising ? d : c)
            triangle(rising ? a : b, d, c)
          }
          lengths[a] = cursor - first[a]
        }
      }
      cuts.push(cursor)
    }
    ranges.push(cuts)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('stone', new BufferAttribute(geology, 3))
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.computeVertexNormals()
  const tiles = ranges.map((cuts) => new Strip(geometry, cuts))

  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    point = new Vector3()
  const raycast = (ray: Ray, far: number, x: number, y: number) => {
    const { origin, direction } = ray
    const dx = Math.sign(direction.x),
      dy = Math.sign(direction.y)
    while (x >= 0 && x < width - 1 && y >= 0 && y < rows - 1) {
      const cell = y * width + x
      const end = first[cell] + lengths[cell]
      let hit = false
      for (let i = first[cell]; i < end; i += 3) {
        a.fromArray(positions, indices[i] * 3)
        b.fromArray(positions, indices[i + 1] * 3)
        c.fromArray(positions, indices[i + 2] * 3)
        if (!ray.intersectTriangle(a, b, c, false, point)) continue
        const distance = point.distanceTo(origin)
        if (distance < 0.001 || distance > far) continue
        far = distance
        hit = true
      }
      if (hit) return { distance: far, point: ray.at(far, new Vector3()) }
      const tx = dx ? (positions[(dx > 0 ? cell + 1 : cell) * 3] - origin.x) / direction.x : Infinity
      const ty = dy ? (positions[(dy > 0 ? cell + width : cell) * 3 + 1] - origin.y) / direction.y : Infinity
      if (min(tx, ty) > far || (!dx && !dy)) break
      if (tx <= ty) x += dx
      if (ty <= tx) y += dy
    }
    return null
  }

  const height = (i: number, u: number, v: number) => {
    const a = z(i),
      b = z(i + 1),
      c = z(i + width),
      d = z(i + width + 1)
    if (!centres[i]) {
      const w = risingDiagonal(a, b, c, d) ? min(u, v) : max(0, u + v - 1)
      return (1 - u - v + w) * a + (u - w) * b + (v - w) * c + w * d
    }
    const centre = z(centres[i])
    if (u + v < 1)
      return u > v
        ? sector(centre, a, b, horizontal[i], u, v, positions)
        : sector(centre, a, c, vertical[i], v, u, positions)
    return u > v
      ? sector(centre, b, d, vertical[i + 1], v, 1 - u, positions)
      : sector(centre, c, d, horizontal[i + width], u, 1 - v, positions)
  }
  return { geometry, height, tiles, raycast }
}
