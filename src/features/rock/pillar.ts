import { BufferAttribute, BufferGeometry } from 'three'
import { mix } from '../../core/math'
import { seamRelief } from './seam'

const width = 601,
  rows = 901,
  count = width * rows,
  scale = 1 / 4000

const names = {
  pillar: 'Split Pillar',
  rift: 'Copper Rift',
  sundial: 'Sundial Arête',
  needle: 'Needle Gate',
  switchback: 'Switchback',
  glass: 'Pale Glass',
  book: 'Black Book',
  seam: 'Golden Seam',
}
export type BakedFace = keyof typeof names

export function hasDeposits(face: BakedFace | 'sunward') {
  return face !== 'sunward' && face !== 'pillar'
}

export function bakedGranite(bytes: Uint8Array, face: BakedFace) {
  const words = new Uint16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2))
  const vertices = words[count]
  const firstIndex = count + 1 + 4 * vertices
  if (!vertices || words.length <= firstIndex || (bytes.byteLength - 2 * firstIndex) % 6)
    throw new Error(`Invalid ${names[face]} mesh`)
  const data = new Int16Array(bytes.buffer, bytes.byteOffset, firstIndex)
  const position = new Float32Array(vertices * 3)
  const stone = new Float32Array(vertices * 3)
  for (let i = 0, j = count + 1; i < position.length; i += 3, j += 4) {
    position[i] = data[j] * scale
    position[i + 1] = data[j + 1] * scale
    position[i + 2] = data[j + 2] * scale
    stone[i] = data[j + 3] * scale
    stone[i + 1] = 0.48
    stone[i + 2] = 0.39
  }
  const blade = new BufferGeometry()
  blade.setIndex(new BufferAttribute(words.slice(firstIndex), 1))
  blade.setAttribute('position', new BufferAttribute(position, 3))
  blade.setAttribute('stone', new BufferAttribute(stone, 3))
  blade.computeVertexNormals()

  function lift(x: number, y: number) {
    const u = (x + 3) * 100,
      v = (y + 2.5) * 100
    if (u <= 0 || u >= width - 1 || v <= 0 || v >= rows - 1) return 0
    const i = Math.floor(u),
      j = Math.floor(v)
    const n = j * width + i
    const a = mix(data[n], data[n + 1], u - i)
    const b = mix(data[n + width], data[n + width + 1], u - i)
    return mix(a, b, v - j) * scale
  }
  return { face, blade, lift: face === 'seam' ? seamRelief(lift) : lift }
}
