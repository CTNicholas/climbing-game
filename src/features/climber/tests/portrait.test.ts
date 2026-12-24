import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  Ray,
  ShaderChunk,
  ShaderLib,
  SkinnedMesh,
  Vector3,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH } from 'three-mesh-bvh'
import { rock, station } from '../../../../tests/granite'
import { Climb } from '../../climbing'
import { Belay } from '../../rope'
import { scatter } from '../alpinist/complexion'
import { comb } from '../alpinist/fibre'
import { Alpinist } from '../index'

const bytes = await readFile(new URL('../../../../public/hand/climber.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
const hand = model.scene.getObjectByName('Hand')
assert.ok(hand instanceof SkinnedMesh)

const { pose } = new Climb(rock, new Belay(rock.height, station))

function woman() {
  const climber = new Alpinist(rock.height, hand as SkinnedMesh)
  climber.setCharacter('woman')
  return climber
}

function part(climber: Alpinist, name: string) {
  const found = climber.group.getObjectByName(name)
  assert.ok(found instanceof Mesh && found.material instanceof MeshStandardMaterial, name)
  return found
}

function maps({ material }: ReturnType<typeof part>) {
  const { map, normalMap, roughnessMap, aoMap } = material
  return [map, normalMap, roughnessMap, aoMap].map((texture) => {
    assert.ok(texture)
    return texture
  })
}

test('her skin is ready at once, sharpens over later frames on a frozen pose and is shared with a partner', () => {
  const climber = woman()
  const face = part(climber, 'Skull, eyes and ears')
  assert.ok(maps(face).every(({ image }) => image.width === 128))
  let frames = 0
  while (maps(face).some(({ image }) => image.width < 1024)) {
    climber.update(pose, 0, 0, frames % 2 === 1)
    assert.ok(++frames < 6000, 'the skin never finished')
  }
  assert.ok(frames > 12, `the whole skin was painted in ${frames} frames`)
  climber.setCharacter('man')
  climber.setCharacter('woman')
  assert.ok(maps(face).every(({ image }) => image.width === 1024))
  const partner = part(woman(), 'Skull, eyes and ears')
  assert.deepEqual(
    maps(partner).map(({ uuid }) => uuid),
    maps(face).map(({ uuid }) => uuid),
  )
})

test('her eyes, brows and lips are painted where the face is shaped for them', () => {
  const face = part(woman(), 'Skull, eyes and ears')
  const [{ image }] = maps(face)
  assert.equal(image.width, 1024)
  const range = { start: 0, count: face.geometry.userData.solid }
  const skin = new MeshBVH(face.geometry, { indirect: true, range })
  const ray = new Ray(new Vector3(), new Vector3(0, 0, 1))
  const colour = (x: number, y: number, spread = 0) => {
    const total = [0, 0, 0]
    for (const [i, j] of [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b]))) {
      ray.origin.set(x + i * spread, y + j * spread, -200)
      const uv = skin.raycastFirst(ray, DoubleSide)?.uv
      assert.ok(uv)
      const at = 4 * (Math.floor(uv.y * 1024) * 1024 + Math.floor(uv.x * 1024))
      for (let c = 0; c < 3; c++) total[c] += image.data[at + c] / 9
    }
    return total
  }
  for (const s of [-1, 1]) {
    const pupil = colour(31.2 * s, -5.9, 0.4)
    const white = colour(40 * s, -6, 0.4)
    const brow = colour(36 * s, 13.6, 1)
    const forehead = colour(36 * s, 24, 2)
    const cheek = colour(38 * s, -40, 2)
    assert.ok(Math.max(...pupil) < 40, `pupil ${pupil}`)
    assert.ok(Math.min(...white) > 125 && white[0] - white[2] < 40, `eye ${white}`)
    assert.ok(brow[0] < forehead[0] - 35, `brow ${brow} on ${forehead}`)
    assert.ok(cheek[0] > cheek[1] + 35 && cheek[1] > cheek[2], `cheek ${cheek}`)
    const lip = colour(6 * s, -75.5, 1)
    assert.ok(lip[1] < cheek[1] - 8 && lip[0] / lip[1] > cheek[0] / cheek[1], `lip ${lip} beside ${cheek}`)
  }
})

test('the rear helmet strap passes behind her ears instead of showing through them', () => {
  const climber = woman()
  const skin = new MeshBVH(part(climber, 'Skull, eyes and ears').geometry, { indirect: true })
  const webbing = new MeshBVH(part(climber, 'EPS liner and chin webbing').geometry, { indirect: true })
  const ray = new Ray()
  let seen = 0
  for (const s of [-1, 1]) {
    for (const forward of [0, 0.5, 0.9]) {
      ray.direction.set(-s, 0, forward).normalize()
      for (let y = -40; y <= 4; y += 2) {
        for (let z = -6; z <= 18; z += 2) {
          if (((y + 18) / 23) ** 2 + ((z - 6) / 12) ** 2 > 1) continue
          ray.origin.set(76 * s, y, z).addScaledVector(ray.direction, -150)
          const ear = skin.raycastFirst(ray, DoubleSide)?.distance ?? Infinity
          const strap = webbing.raycastFirst(ray, DoubleSide)?.distance ?? Infinity
          assert.ok(ear < strap, `strap in front of the ear at ${76 * s},${y},${z} from ${forward}`)
          seen++
        }
      }
    }
  }
  assert.ok(seen > 500)
})

test('her lashes are drawn but cast no shadow, and the man draws exactly as before', () => {
  const climber = woman()
  const face = part(climber, 'Skull, eyes and ears')
  const cast = () => {
    const { geometry } = face
    const args = [null, face, null, null, geometry, null, null]
    Reflect.apply(face.onBeforeShadow, face, args)
    const shaded = Math.min(geometry.drawRange.count, geometry.index!.count)
    Reflect.apply(face.onAfterShadow, face, args)
    assert.equal(geometry.drawRange.count, Infinity)
    return geometry.index!.count - shaded
  }
  const lashes = cast() / 3
  assert.ok(lashes > 500 && lashes < 1500, `${lashes} lash triangles`)
  climber.setCharacter('man')
  assert.equal(cast(), 0)
})

test('the skin and hair shading only use names the renderer declares before them', () => {
  const resolve = (code: string): string =>
    code.replace(/^[ \t]*#include +<(\w+)>/gm, (_, name: keyof typeof ShaderChunk) =>
      resolve(ShaderChunk[name]),
    )
  const lit = ['reflectedLight', 'diffuseColor', 'directionalLights']
  for (const [patch, mark, names] of [
    [scatter, 'float wrap', [...lit, 'normal', 'hemisphereLights', 'vNormalMapUv']],
    [comb, 'vec3 between', [...lit, 'tbn', 'geometryViewDir', 'sampledDiffuseColor']],
  ] as const) {
    const shader = { fragmentShader: ShaderLib.physical.fragmentShader }
    patch(shader)
    const code = resolve(shader.fragmentShader)
    const at = code.indexOf(mark)
    assert.ok(at > 0 && at < code.indexOf('vec3 totalDiffuse'), mark)
    for (const name of names) {
      const declared = new RegExp(
        `\\b(vec[234]|mat3|ReflectedLight|DirectionalLight|HemisphereLight) ${name}\\b`,
      )
      assert.match(code.slice(0, at), declared)
    }
  }
})
