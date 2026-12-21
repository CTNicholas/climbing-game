import { BufferAttribute, BufferGeometry } from 'three'
import type { RockHeight } from '../../core/rig'

const { abs, min, max } = Math

function risingDiagonal(lowerLeft: number, lowerRight: number, upperLeft: number, upperRight: number) {
  return abs(lowerLeft - upperRight) < abs(lowerRight - upperLeft)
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

export function surfaceGrid(width: number, points: Float32Array, stone: Float32Array, sample?: RockHeight) {
  const count = points.length / 3
  const rows = count / width
  const { horizontal, vertical, centres, next } = refinements(width, points, !!sample)
  const positions = new Float32Array(next * 3)
  const geology = new Float32Array(next * 3)
  positions.set(points)
  geology.set(stone)
  const indices = new Uint32Array(((width - 1) * (rows - 1) + next - count) * 6)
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
  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const a = y * width + x,
        b = a + 1,
        c = a + width,
        d = c + 1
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
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('stone', new BufferAttribute(geology, 3))
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.computeVertexNormals()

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
  return { geometry, height }
}
