import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshStandardMaterial, ShaderMaterial } from 'three'
import { summarizeFrames, summarizePairs } from '../../tools/profile.mjs'
import { profilePlugin, renderBatches } from '../../tools/profile-browser.mjs'

test('frame costs accumulate repeated steps and charge nested work only to its own stage', () => {
  const report = summarizeFrames([
    {
      rafMs: 52,
      elapsedMs: 53,
      calls: [
        ['sound', 3, 'game'],
        ['game', 5],
        ['game', 6],
        ['avatar.clothes', 10, 'avatar'],
        ['avatar.rack', 2, 'avatar'],
        ['avatar', 16],
        ['input', 1, 'input'],
        ['input', 3],
        ['draw', 5],
      ],
    },
  ])
  assert.equal(report.stagesMs.game.max, 8)
  assert.equal(report.stagesMs.avatar.max, 4)
  assert.equal(report.stagesMs.input.max, 3)
  assert.equal(report.cpuMs.p50, 35)
  assert.equal(report.unaccountedMs.p50, 18)
  assert.deepEqual(report.worst, [
    {
      frame: 1,
      rafMs: 52,
      elapsedMs: 53,
      cpuMs: 35,
      unaccountedMs: 18,
      topMs: { 'avatar.clothes': 10, game: 8, draw: 5 },
    },
  ])
})

test('frame percentiles include idle stages and slow counts use actual animation timestamps', () => {
  const intervals = [...Array(13).fill(15), 25, 26, 50, 51, 60, 70, 80]
  const report = summarizeFrames(
    intervals.map((rafMs, index) => ({
      rafMs,
      elapsedMs: 24,
      calls: index === 0 ? [['sound.unlock', 7]] : [],
    })),
  )
  assert.deepEqual(report.rafMs, { p50: 15, p95: 70, max: 80 })
  assert.deepEqual(report.stagesMs['sound.unlock'], { p50: 0, p95: 0, max: 7 })
  assert.equal(report.over25ms, 6)
  assert.equal(report.over50ms, 4)
  assert.equal(report.fps, 36)
  assert.deepEqual(
    report.worst.map((frame) => frame.frame),
    [20, 19, 18],
  )
})

test('render savings are the median paired difference, not a difference of medians', () => {
  const pairs = [
    [30, 14],
    [20, 23],
    [11, 10],
  ]
  assert.deepEqual(summarizePairs(pairs), { normalMs: 20, changedMs: 14, savedMs: 1, fasterPairs: 2, pairs })
})

test('only the profile build taps the pitch and fails loudly if the insertion point moves', () => {
  const plugin = profilePlugin()
  const path = '/fixture/src/pitch/open.ts'
  const source = 'const inspect = false'
  assert.equal(plugin.enforce, 'pre')
  assert.equal(plugin.transform(source, '/fixture/src/main.ts'), null)
  assert.throws(() => plugin.generateBundle(), /open\.ts/)
  assert.throws(() => plugin.transform('const read = true', path), /const inspect =/)
  assert.throws(() => plugin.transform(`${source}\n${source}`, path), /const inspect =/)
  assert.match(plugin.transform(source, path), /window\.diagnose\(.*\)\s*const inspect = false/)
  plugin.generateBundle()
})

test('each warm render pair changes one variable, reverses order and restores even on failed readback', () => {
  const material = new MeshStandardMaterial()
  material.onBeforeCompile = () => {}
  const mesh = { isMesh: true, material }
  const tree = { visible: true, geometry: { attributes: { treeRoot: {} } } }
  const stone = { group: { visible: true, children: [mesh] } }
  const valley = { group: { visible: true, children: [tree] } }
  const green = { group: { visible: true } }
  const shader = new ShaderMaterial()
  const draws = []
  let reads = 0
  const day = {
    output: { material: shader },
    sun: { castShadow: true },
    renderer: {
      info: { render: { calls: 3, triangles: 4 } },
      getContext: () => ({
        readPixels() {
          reads++
          if (day.output.material !== shader) throw Error('readback failed')
        },
      }),
    },
    draw() {
      const changes = [
        mesh.material !== material,
        !stone.group.visible,
        !tree.visible,
        !valley.group.visible,
        !green.group.visible,
        !this.sun.castShadow,
        this.output.material !== shader,
      ]
      assert.ok(changes.filter(Boolean).length <= 1)
      if (changes[0]) assert.notEqual(mesh.material.onBeforeCompile, material.onBeforeCompile)
      draws.push(changes.indexOf(true))
    },
  }
  const run = () => renderBatches({ warmup: 1, batch: 2, rounds: 2 }, { day, rig: {}, stone, valley, green })
  assert.throws(run, /readback failed/)
  assert.deepEqual(draws.slice(0, 12), [-1, -1, -1, 0, 0, 0, 0, 0, 0, -1, -1, -1])
  assert.deepEqual([...new Set(draws)], [-1, 0, 1, 2, 3, 4, 5, 6])
  assert.equal(reads, 6 * 2 * 2 * 2 + 3)
  assert.equal(day.output.material, shader)
})
