import * as T from 'three'
import { clamp, mix } from '../../../core/math'
import { engrave, ink, touch } from './makeup'
import { column, level, sculpt } from './sculpt'

const { abs, floor, hypot, max, min, round, sqrt } = Math

function* blur(source: Float32Array, half: number, reach: number) {
  const wrap = (i: number) => (i + half) % half
  let from = source
  for (let pass = 0; pass < 2; pass++) {
    const across = new Float32Array(from.length),
      along = new Float32Array(from.length)
    const gain = 1 / (2 * reach + 1)
    for (let j = 0; j < half; j++) {
      for (let c = 0; c < 3; c++) {
        const at = (i: number) => 3 * (j * half + wrap(i)) + c
        let sum = 0
        for (let i = -reach; i <= reach; i++) sum += from[at(i)]
        for (let i = 0; i < half; i++) {
          across[at(i)] = sum * gain
          sum += from[at(i + reach + 1)] - from[at(i - reach)]
        }
      }
      yield
    }
    for (let i = 0; i < half; i++) {
      for (let c = 0; c < 3; c++) {
        const at = (j: number) => 3 * (clamp(j, 0, half - 1) * half + i) + c
        let sum = 0
        for (let j = -reach; j <= reach; j++) sum += across[at(j)]
        for (let j = 0; j < half; j++) {
          along[at(j)] = sum * gain
          sum += across[at(j + reach + 1)] - across[at(j - reach)]
        }
      }
      yield
    }
    from = along
  }
  return from
}

function* survey(half: number) {
  const cells = half * half
  const place = new Float32Array(3 * cells),
    facing = new Float32Array(3 * cells),
    chart = new Float32Array(3 * cells)
  for (let j = 0, k = 0; j < half; j++) {
    const y = level((j + 0.5) / half)
    for (let i = 0; i < half; i++, k += 3) {
      const p = sculpt(column((i + 0.5) / half), y)
      place[k] = p.x
      place[k + 1] = p.y
      place[k + 2] = p.z
      chart[k] = p.east
      chart[k + 1] = p.north
      chart[k + 2] = i ? chart[k - 1] + hypot(p.x - place[k - 3], p.z - place[k - 1]) : 0
    }
    const middle = chart[k + 2 - 3 * (half >> 1)]
    for (let i = 1; i <= half; i++) chart[k + 2 - 3 * i] -= middle
    yield
  }
  const wide = yield* blur(place, half, max(1, round(half / 57)))
  const tight = yield* blur(place, half, max(1, round(half / 171)))
  const shade = new Float32Array(2 * cells)
  for (let j = 0, cell = 0; j < half; j++) {
    const under = 3 * max(0, j - 1) * half,
      over = 3 * min(half - 1, j + 1) * half
    for (let i = 0; i < half; i++, cell++) {
      const k = 3 * cell,
        a = 3 * (j * half + ((i + half - 1) % half)),
        b = 3 * (j * half + ((i + 1) % half)),
        c = under + 3 * i,
        d = over + 3 * i
      const ux = place[b] - place[a],
        uy = place[b + 1] - place[a + 1],
        uz = place[b + 2] - place[a + 2]
      const vx = place[d] - place[c],
        vy = place[d + 1] - place[c + 1],
        vz = place[d + 2] - place[c + 2]
      const x = vy * uz - vz * uy,
        y = vz * ux - vx * uz,
        z = vx * uy - vy * ux
      const length = sqrt(x * x + y * y + z * z) || 1
      facing[k] = x / length
      facing[k + 1] = y / length
      facing[k + 2] = z / length
      let deep = 0,
        sharp = 0
      for (let n = 0; n < 3; n++) {
        deep += (wide[k + n] - place[k + n]) * facing[k + n]
        sharp += (tight[k + n] - place[k + n]) * facing[k + n]
      }
      shade[2 * cell] = deep
      shade[2 * cell + 1] = sharp
    }
    yield
  }
  return { place, facing, chart, shade }
}

const encoded = Uint8Array.from({ length: 4097 }, (_, i) => {
  const c = i / 4096
  return round(255 * (c < 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
})
const display = (c: number) => encoded[floor(clamp(c) * 4096)]

function texture(data: Uint8Array, size: number, colorSpace: T.ColorSpace = T.NoColorSpace) {
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = colorSpace
  map.wrapS = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

export const bare = 1.012

function* develop(size: number) {
  const half = size / 2
  const { place, facing, chart, shade } = yield* survey(half)
  if (size > 512) yield* engrave()
  const color = new Uint8Array(4 * size * size).fill(255),
    normal = new Uint8Array(4 * size * size).fill(255),
    trait = new Uint8Array(4 * size * size).fill(255)
  const bump = new Float32Array(size * size)
  const blend = (
    from: Float32Array,
    stride: number,
    at: number,
    k: number,
    up: number,
    s: number,
    t: number,
  ) =>
    mix(
      mix(from[stride * k + at], from[stride * k + stride + at], s),
      mix(from[stride * (k + up) + at], from[stride * (k + up) + stride + at], s),
      t,
    )
  for (let j = 0, k = 0; j < size; j++) {
    const v = clamp(j / 2 - 0.25, 0, half - 1),
      row = min(half - 2, floor(v)),
      t = v - row
    for (let i = 0; i < size; i++, k++) {
      const u = clamp(i / 2 - 0.25, 0, half - 1),
        s = u - min(half - 2, floor(u)),
        cell = row * half + min(half - 2, floor(u))
      const front = i > 0.12 * size && i < 0.88 * size
      touch(
        column((i + 0.5) / size),
        blend(chart, 3, 0, cell, half, s, t),
        blend(chart, 3, 1, cell, half, s, t),
        blend(chart, 3, 2, cell, half, s, t),
        front,
        clamp(blend(shade, 2, 0, cell, half, s, t) / 2.6),
        clamp(blend(shade, 2, 1, cell, half, s, t) / 0.5),
      )
      color[4 * k] = display(ink.r)
      color[4 * k + 1] = display(ink.g)
      color[4 * k + 2] = display(ink.b)
      trait[4 * k] = 255 * max(0.12, ink.light)
      trait[4 * k + 1] = 255 * clamp(ink.rough)
      bump[k] = ink.bump
    }
    yield
  }
  for (let j = 0, k = 0; j < size; j++) {
    const row = j >> 1,
      up = min(size - 1, j + 1) * size,
      down = max(0, j - 1) * size,
      t = (j & 1) * 0.5 - 0.25
    for (let i = 0; i < size; i++, k++) {
      const left = (i >> 1) - 1,
        s = (i & 1) * 0.5 - 0.25
      const cell = 3 * (row * half + left + 1),
        a = 3 * (row * half + ((left + half) % half)),
        b = 3 * (row * half + ((left + 2) % half)),
        c = 3 * (max(0, row - 1) * half + left + 1),
        d = 3 * (min(half - 1, row + 1) * half + left + 1)
      const ux = place[b] - place[a],
        uy = place[b + 1] - place[a + 1],
        uz = place[b + 2] - place[a + 2]
      const vx = place[d] - place[c],
        vy = place[d + 1] - place[c + 1],
        vz = place[d + 2] - place[c + 2]
      const du =
          (2 * (bump[j * size + min(size - 1, i + 1)] - bump[j * size + max(0, i - 1)])) /
          (ux * ux + uy * uy + uz * uz || 1),
        dv = (2 * (bump[up + i] - bump[down + i])) / (vx * vx + vy * vy + vz * vz || 1)
      const beside = s < 0 ? a : b,
        beyond = t < 0 ? c : d
      const near = 1 - abs(s) - abs(t)
      const x = facing[cell] * near + facing[beside] * abs(s) + facing[beyond] * abs(t) - ux * du - vx * dv
      const y =
        facing[cell + 1] * near +
        facing[beside + 1] * abs(s) +
        facing[beyond + 1] * abs(t) -
        uy * du -
        vy * dv
      const z =
        facing[cell + 2] * near +
        facing[beside + 2] * abs(s) +
        facing[beyond + 2] * abs(t) -
        uz * du -
        vz * dv
      const length = sqrt(x * x + y * y + z * z) || 1
      normal[4 * k] = 127.5 + (127.5 * x) / length
      normal[4 * k + 1] = 127.5 + (127.5 * y) / length
      normal[4 * k + 2] = 127.5 + (127.5 * z) / length
    }
    yield
  }
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < 0.024 * size; i++) {
      const k = 4 * (j * size + i)
      color.fill(255, k, k + 4)
      trait[k] = 255
      trait[k + 1] = 140
    }
  }
  const traits = texture(trait, size)
  return {
    map: texture(color, size, T.SRGBColorSpace),
    normalMap: texture(normal, size),
    roughnessMap: traits,
    aoMap: traits,
  }
}

export function scatter(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <normal_fragment_maps>',
      /* glsl */ `
        vec3 unmapped = normal;
        #include <normal_fragment_maps>
        if (vNormalMapUv.x > 1.001) normal = unmapped;
      `,
    )
    .replace(
      '#include <lights_fragment_end>',
      /* glsl */ `
        #include <lights_fragment_end>

        float wrap = 1. - smoothstep(-.46,.34,dot(normal,directionalLights[0].direction));
        float day = min(1., 1.9*hemisphereLights[0].skyColor.r);
        reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.15,.073,.051)*(.56+.64*wrap)*day;
      `,
    )
}

type Maps = {
  map: T.DataTexture
  normalMap: T.DataTexture
  roughnessMap: T.DataTexture
  aoMap: T.DataTexture
}

function draft(): Maps {
  const work = develop(128)
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
  }
}

let maps: Maps | undefined
let work: Generator<undefined, Maps> | undefined
let ready: Partial<Maps>[] | undefined

export function complexion(budget = 0) {
  if (!maps) {
    maps = draft()
    work = develop(1024)
  }
  if (ready?.length) Object.assign(maps, ready.shift())
  const stop = performance.now() + budget
  while (work && performance.now() < stop) {
    const step = work.next()
    if (!step.done) continue
    const { map, normalMap, roughnessMap, aoMap } = step.value
    ready = [{ normalMap }, { map }, { roughnessMap, aoMap }]
    work = undefined
  }
  return maps
}
