import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

const smooth = Math.cos((48 * Math.PI) / 180)
const lip = Math.cos((26 * Math.PI) / 180)
const unlit = 0xffffffff

function before(corner: number) {
  return corner % 3 === 0 ? corner + 2 : corner - 1
}

function after(corner: number) {
  return corner % 3 === 2 ? corner - 2 : corner + 1
}

export function facets(solid: BufferGeometry) {
  const positions = solid.getAttribute('position')
  const rim = solid.getAttribute('rim').array
  const index = solid.getIndex()!.array
  const first = new Int32Array(positions.count).fill(-1)
  const next = new Int32Array(index.length)
  const drawn = new Uint32Array(index.length).fill(unlit)
  const normals = new Float32Array(index.length)
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(positions, index[i])
    b.fromBufferAttribute(positions, index[i + 1])
    c.fromBufferAttribute(positions, index[i + 2])
    b.sub(a).cross(c.sub(a)).normalize().toArray(normals, i)
    for (let k = i; k < i + 3; k++) {
      const vertex = index[k]
      if (!rim[vertex]) {
        drawn[k] = vertex
        continue
      }
      next[k] = first[vertex]
      first[vertex] = k
    }
  }

  function shadeFan(k: number, group: number) {
    drawn[k] = group
    const left = index[before(k)],
      right = index[after(k)]
    for (let j = first[index[k]]; j >= 0; j = next[j]) {
      if (drawn[j] !== unlit) continue
      const edge = index[after(j)] === left ? left : index[before(j)] === right ? right : -1
      if (edge < 0) continue
      a.fromArray(normals, k - (k % 3))
      b.fromArray(normals, j - (j % 3))
      const limit = rim[edge] === 2 && rim[index[k]] === 2 ? lip : smooth
      if (!rim[edge] || a.dot(b) > limit || !a.lengthSq() || !b.lengthSq()) shadeFan(j, group)
    }
  }

  const extra: number[] = []
  for (let vertex = 0; vertex < first.length; vertex++) {
    if (first[vertex] < 0) continue
    shadeFan(first[vertex], vertex)
    for (let k = next[first[vertex]]; k >= 0; k = next[k]) {
      if (drawn[k] !== unlit) continue
      shadeFan(k, positions.count + extra.length)
      extra.push(vertex)
    }
  }
  const surface = new BufferGeometry()
  surface.setIndex(new BufferAttribute(drawn, 1))
  for (const attribute of ['position', 'stone']) {
    const original = solid.getAttribute(attribute)
    const values = new Float32Array((positions.count + extra.length) * 3)
    values.set(original.array)
    for (let i = 0; i < extra.length; i++)
      a.fromBufferAttribute(original, extra[i]).toArray(values, (positions.count + i) * 3)
    surface.setAttribute(attribute, new BufferAttribute(values, 3))
  }
  surface.computeVertexNormals()
  return surface
}
