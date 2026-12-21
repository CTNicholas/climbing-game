import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Mesh, MeshPhysicalMaterial } from 'three'
import { Wardrobe } from '../wardrobe'

test('the two climbers wear distinct wool across the body, sleeves and cuffs without changing the knit', () => {
  const kits = [new Wardrobe(), new Wardrobe(true)]
  const wool = kits.map(({ group }) =>
    group.children.flatMap((m) => {
      if (!(m instanceof Mesh) || !(m.material instanceof MeshPhysicalMaterial) || !m.material.normalMap)
        return []
      const { map, normalMap } = m.material
      assert.ok(map instanceof DataTexture && normalMap instanceof DataTexture)
      return [{ geometry: m.geometry, map, normalMap }]
    }),
  )
  assert.equal(wool[0].length, 3)
  assert.equal(wool[1].length, 3)
  for (const [i, a] of wool[0].entries()) {
    const b = wool[1][i]
    const green = a.map.image.data
    const red = b.map.image.data
    assert.ok(green && red)
    assert.ok(green[1] > green[0] && red[0] > red[1])
    assert.deepEqual(a.normalMap.image.data, b.normalMap.image.data)
    assert.equal(a.geometry.getAttribute('position').count, b.geometry.getAttribute('position').count)
  }
})
