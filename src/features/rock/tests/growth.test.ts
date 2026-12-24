import assert from 'node:assert/strict'
import test from 'node:test'
import { allPitches, copperRift } from '../../../../tests/granite'
import { growthDefaults, Stone } from '..'
import { areaAt } from '../grass'
import { colonies } from '../growth'

test('each wall has a fresh mix of lichen, moss and grass for all six regions', () => {
  const walls = [
    'sunward',
    'pillar',
    'rift',
    'sundial',
    'needle',
    'switchback',
    'glass',
    'book',
    'seam',
  ] as const
  const settings = walls.map(growthDefaults)
  assert.equal(new Set(settings.map((s) => JSON.stringify(s))).size, walls.length)
  for (const regions of settings) {
    assert.equal(regions.length, 6)
    for (const kind of ['lichen', 'moss', 'grass'] as const) {
      const values = regions.map((s) => s[kind])
      assert.equal(new Set(values).size, regions.length)
      assert.ok(values.every((n) => n > 0 && n < 0.8 && n === Math.round(100 * n) / 100))
    }
  }
  settings[2][5].moss = 0
  assert.ok(growthDefaults('rift')[5].moss > 0)
})

test('Golden Seam is mostly bare above the sheltered break where more soil and moss collect', () => {
  const [left, right, , cleft] = growthDefaults('seam')
  for (const exposed of [left, right]) {
    assert.ok(exposed.lichen < 0.15)
    assert.ok(exposed.moss < 0.06 && exposed.moss * 3 < cleft.moss)
    assert.ok(exposed.grass < 0.08 && exposed.grass * 2 < cleft.grass)
  }
})

test('lichen and moss start as scattered colonies on every wall, with the moss in hollows', () => {
  const density = 96
  for (const make of allPitches) {
    const wall = make()
    const { data, width, height } = colonies(wall).image as {
      data: Uint8Array
      width: number
      height: number
    }
    const settings = growthDefaults(wall.face)
    const kinds = ['lichen', 'moss'] as const
    const found = kinds.map(() => ({ usual: 0, full: 0, hollow: 0 }))
    let total = 0
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const x = (i + 0.5 - width / 2) / density
        const y = (j + 0.5 - height / 2) / density + 2
        if (x < -2.4 || x > 2.3 || y < -0.65 || y > 5.4) continue
        total++
        kinds.forEach((kind, channel) => {
          const needed = (cover: number) => 1.025 - 0.72 * cover
          const spores = data[4 * (j * width + i) + channel] / 255
          if (spores > needed(1)) found[channel].full++
          if (spores < needed(settings[areaAt(x, y)][kind])) return
          found[channel].usual++
          found[channel].hollow +=
            wall.height(x, y + 0.055) + wall.height(x, y - 0.055) - 2 * wall.height(x, y)
        })
      }
    }
    for (const [i, { usual, full }] of found.entries()) {
      const label = `${kinds[i]} on ${wall.face}: ${usual} then ${full} of ${total}`
      assert.ok(usual > 0.004 * total && usual < 0.09 * total, label)
      assert.ok(full > 3 * usual && full < 0.4 * total, label)
    }
    const [lichen, moss] = found.map(({ hollow, usual }) => hollow / usual)
    assert.ok(moss > lichen + 0.001, `moss ${moss} against lichen ${lichen} on ${wall.face}`)
  }
})

test('switching vegetation changes the rendered tufts without rebuilding the cliff or changing its holds', () => {
  const wall = copperRift()
  const before = wall.contact(0.225, 1.594, false)
  const stone = new Stone(wall, new Promise<never>(() => {}))
  const objects = [...stone.group.children]
  const settings = growthDefaults('rift')
  stone.setGrowth(settings.map(() => ({ lichen: 0, moss: 0, grass: 0 })))
  const bare = objects.filter((o) => o.visible)
  stone.setGrowth(settings)
  assert.equal(objects.filter((o) => o.visible).length, bare.length + 1)
  assert.ok(objects.every((o, i) => stone.group.children[i] === o))
  assert.deepEqual(wall.contact(0.225, 1.594, false), before)
})
