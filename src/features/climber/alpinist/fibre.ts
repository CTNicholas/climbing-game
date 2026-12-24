import * as T from 'three'
import { clamp, ramp } from '../../../core/math'
import { noise } from './markings'

const size = 256
export const weft = 36
export const warp = 300

function pack(data: Uint8Array, colorSpace: T.ColorSpace = T.NoColorSpace) {
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = colorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}

function weave() {
  const hair = noise(41617),
    drift = noise(9689)
  const height = new Float32Array(size * size)
  for (let j = 0, k = 0; j < size; j++) {
    const v = j / size
    for (let i = 0; i < size; i++, k++) {
      const u = (64 * i) / size
      const x = u + 1.6 * (drift(u / 4, 5 * v) - 0.5) * Math.sin(Math.PI * v)
      height[k] =
        0.26 * hair(x / 4, 2.2 * v) +
        0.3 * hair(x, 3 * v + 11) +
        0.36 * hair(2 * x, 4 * v + 23) +
        0.38 * hair(4 * x, 5 * v + 37)
    }
  }
  const color = new Uint8Array(4 * size * size).fill(255),
    normal = new Uint8Array(4 * size * size).fill(255),
    trait = new Uint8Array(4 * size * size).fill(255)
  for (let j = 0, k = 0; j < size; j++) {
    for (let i = 0; i < size; i++, k++) {
      const h = height[k]
      const slope = height[j * size + ((i + 1) % size)] - height[j * size + ((i + size - 1) % size)]
      const light = 0.62 + 0.5 * ramp(0.3, 1.05, h)
      color[4 * k] = 255 * clamp(light) ** 0.45
      color[4 * k + 1] = 255 * clamp(light * (0.95 + 0.05 * h)) ** 0.45
      color[4 * k + 2] = 255 * clamp(light * (0.88 + 0.12 * h)) ** 0.45
      const x = -0.95 * slope,
        length = Math.hypot(x, 1)
      normal[4 * k] = 127.5 + (127.5 * x) / length
      normal[4 * k + 1] = 127.5
      normal[4 * k + 2] = 127.5 + 127.5 / length
      trait[4 * k] = 255 * (0.7 + 0.3 * ramp(0.3, 0.75, h))
      trait[4 * k + 1] = 255 * (0.66 - 0.1 * h)
    }
  }
  const traits = pack(trait)
  return { map: pack(color, T.SRGBColorSpace), normalMap: pack(normal), roughnessMap: traits, aoMap: traits }
}

let woven: ReturnType<typeof weave> | undefined
export const fibre = () => (woven ??= weave())

export function comb(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_end>',
    /* glsl */ `
      #include <lights_fragment_end>

      vec3 between = normalize(directionalLights[0].direction + geometryViewDir);
      vec3 strand = tbn[1]/max(length(tbn[1]), .0001);
      float lean = dot(strand, between) + .3*(sampledDiffuseColor.r - .7);
      float band = sqrt(max(0., 1. - lean*lean));
      vec3 lit = reflectedLight.directDiffuse/max(diffuseColor.rgb, vec3(.004));
      reflectedLight.directSpecular *= .3;
      reflectedLight.directSpecular += lit*(.05*pow(band, 70.) + diffuseColor.rgb*.8*pow(band, 14.));
    `,
  )
}
