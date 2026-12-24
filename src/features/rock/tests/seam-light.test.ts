import assert from 'node:assert/strict'
import test from 'node:test'
import { ShaderLib, Texture, UniformsUtils, type Mesh, type MeshStandardMaterial } from 'three'
import { copperRift, hardPitches, rock, seam as goldenSeam, splitPillar } from '../../../../tests/granite'
import { type Granite, growthDefaults, Stone } from '..'

const seam = goldenSeam()
const scan = { value: new Texture<HTMLImageElement>() }
const scans = {
  minerals: scan,
  shear: scan,
  shearN: scan,
  veins: scan,
  veinsN: scan,
  grain: scan,
  weather: scan,
}

function granite(wall: Granite) {
  const surface = new Stone(wall, Promise.resolve(scans))
  const [first, ...others] = surface.group.children
    .map((child) => (child as Mesh).material as MeshStandardMaterial)
    .filter((material) => material.isMeshStandardMaterial)
  assert.ok(others.length > 0 && others.every((material) => material === first))
  return { surface, material: first }
}

async function bound(wall: Granite) {
  const { surface, material } = granite(wall)
  await surface.ready
  const { uniforms, vertexShader, fragmentShader } = ShaderLib.standard
  const program = { uniforms: UniformsUtils.clone(uniforms), vertexShader, fragmentShader }
  material.onBeforeCompile(program as never, undefined as never)
  return program.uniforms
}

test('only Golden Seam gets the pale finish, while it keeps the deposit map of the other baked walls', () => {
  const { DEPOSIT_MAP, SEAM } = granite(seam).material.defines!
  assert.ok(DEPOSIT_MAP && SEAM)
  const faces: Granite[] = [rock, splitPillar(), copperRift(), ...hardPitches.map((load) => load())]
  for (const wall of faces.filter(({ face }) => face !== 'seam')) {
    const { defines } = granite(wall).material
    assert.ok(!('SEAM' in defines!), `${wall.face} picked up the Golden Seam finish`)
    assert.equal('DEPOSIT_MAP' in defines!, wall.face !== 'sunward' && wall.face !== 'pillar')
  }
})

test('the pale finish binds nothing that Copper Rift does not already upload', async () => {
  const names = Object.keys(await bound(copperRift())).sort()
  assert.deepEqual(Object.keys(await bound(seam)).sort(), names)
})

test('vegetation changes on Golden Seam reach its granite without a second material', async () => {
  const { surface, material } = granite(seam)
  const cover = (await bound(seam)).growth.value
  assert.deepEqual(
    cover.map(({ x, y }: { x: number; y: number }) => [x, y]),
    growthDefaults('seam').map(({ lichen, moss }) => [lichen, moss]),
  )
  const { version } = material
  surface.setGrowth(growthDefaults('seam').map((region) => ({ ...region, lichen: 0, moss: 0 })))
  assert.equal(material.version, version)
})
