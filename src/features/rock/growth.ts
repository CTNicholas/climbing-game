import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { clamp } from '../../core/math'
import type { Granite } from './geology'

export type Growth = { lichen: number; moss: number; grass: number }

const areas = [
  [52, 16, 34],
  [30, 21, 45],
  [36, 42, 25],
  [47, 26, 31],
  [41, 38, 39],
  [34, 30, 28],
]

const seam = [
  [11, 3, 4],
  [9, 4, 6],
  [19, 9, 8],
  [23, 24, 18],
  [14, 16, 12],
  [12, 7, 5],
]

const climate = {
  sunward: [-8, -7, 3],
  pillar: [2, 6, -5],
  rift: [0, 0, 0],
  sundial: [-4, -5, 5],
  needle: [4, 9, -3],
  switchback: [-2, 2, 1],
  glass: [-15, -11, -13],
  book: [2, 11, -7],
}

export function growthDefaults(face: Granite['face']): Growth[] {
  const regions = face === 'seam' ? seam : areas
  const [crust, damp, ledges] = face === 'seam' ? [0, 0, 0] : climate[face]
  return regions.map(([lichen, moss, grass]) => ({
    lichen: (lichen + crust) / 100,
    moss: (moss + damp) / 100,
    grass: (grass + ledges) / 100,
  }))
}

const width = 512
const height = 768
const density = 96
const centre = 2

export function colonies(wall: Granite) {
  const spots = wall.face === 'seam' ? 8 : 1
  let seed = 61741
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const pixels = new Uint8Array(width * height * 4)
  function lobe(channel: number, x: number, y: number, z: number, radius: number, peak: number) {
    const slope = 0.73 / (radius * radius)
    for (let j = Math.ceil(y - radius); j <= y + radius; j++) {
      for (let i = Math.ceil(x - radius); i <= x + radius; i++) {
        const value = Math.round(255 * (peak - slope * ((i - x) ** 2 + (j - y) ** 2)))
        const k = (j * width + i) * 4 + channel
        if (value <= pixels[k]) continue
        pixels[k] = value
        pixels[k + 2] = Math.round(z * value)
      }
    }
  }
  for (const channel of [0, 1]) {
    for (let i = 0; i < 1100; i++) {
      let x = 0,
        y = 0,
        z = 0,
        shelter = -Infinity
      for (let spot = channel ? spots : 1; spot > 0; spot--) {
        const a = 32 + random() * (width - 64)
        const b = 32 + random() * (height - 64)
        const u = (a - width / 2) / density
        const v = (b - height / 2) / density + centre
        const depth = wall.height(u, v)
        let hollow = wall.height(u, v + 0.055) + wall.height(u, v - 0.055) - 2 * depth
        if (spots > 1) {
          const across = wall.height(u + 0.055, v) + wall.height(u - 0.055, v) - 2 * depth
          hollow = Math.min(0.05, Math.max(hollow, across))
        }
        if (hollow > shelter) [x, y, z, shelter] = [a, b, depth, hollow]
      }
      const rank = 0.91 - 0.69 * random() + clamp(shelter * (channel ? 5 : -1), -0.12, 0.12)
      const size = 2.1 + 5.9 * random() ** 2
      const count = 6 + Math.floor(random() * 17)
      const grade = random() - 0.5
      for (let m = 0; m < count; m++) {
        const dx = size * (random() - 0.5) * 3.6
        const dy = dx * grade + size * (random() - 0.5) * (channel ? 1.25 : 2.7)
        const radius = 0.9 + size * random() ** 2
        lobe(channel, x + dx, y + dy, clamp((z + 0.25) / 1.6), radius, Math.min(1, rank + 0.12 * random()))
      }
    }
  }
  const texture = new DataTexture(pixels, width, height)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

export const growthColour = /* glsl */ `
  vec2 region=vPoint.xy+vec2(.019,-.028)*(rind.b-.5);
  float east=smoothstep(-.56,-.40,region.x);
  vec2 above=mix(growth[0],growth[1],east);
  vec2 middle=mix(growth[2],growth[3],east);
  vec2 below=mix(growth[4],growth[5],east);
  vec2 cover=mix(mix(below,middle,smoothstep(1.53,1.69,region.y)),above,smoothstep(2.90,3.06,region.y));
  vec2 siteUV=(vPoint.xy-vec2(0.,${centre}.))*vec2(${density / width},${density / height})+.5;
  vec4 spores=texture2D(colonyMap,siteUV);
  vec2 burial=abs(spores.ba-spores.rg*((vPoint.z+.25)/1.6));
  float speck=(rind.b-.5)*.34+(fleck.b-.49)*.41+(rind.a-.48)*.16;
  vec2 colony=spores.rg+speck+vec2(.03*stoneNormal.z,.16*(.83-vGeology.x)+.12*skin);
  colony-=smoothstep(.007,.052,burial);
  vec2 edge=colony+cover*.72-1.025;
  vec2 plants=smoothstep(vec2(-.038,-.082),vec2(.043,.075),edge);
  plants*=smoothstep(vec2(0.),vec2(.12),cover)*smoothstep(vec2(.19),vec2(.37),spores.rg);
  plants*=(1.-smoothstep(7.,18.,distanceOut))*(1.-.79*polish);
  vec3 crust=mix(vec3(.088,.106,.072),vec3(.205,.216,.138),smoothstep(.38,.76,rind.a));
  crust+=vec3(.038,.04,.032)*(1.-smoothstep(.02,.105,edge.x));
  vec3 cushion=mix(vec3(.025,.047,.016),vec3(.126,.164,.043),smoothstep(-.075,.25,edge.y));
  float fibre=clamp(.97+1.62*(fleck.b-.5)+.76*(rind.b-.51),.21,1.87);
  float film=mix(1.,min(1.,luminance(rock)/luminance(crust)),.45)*mix(1.,fibre,.5);
  rock=mix(rock,crust*film,plants.x*.83);
  rock=mix(rock,cushion*fibre,plants.y*.94);
`
