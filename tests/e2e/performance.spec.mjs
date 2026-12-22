import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

async function measure() {
  const start = window.pitch.read()
  let last = await new Promise(requestAnimationFrame)
  const intervals = []
  for (let i = 0; i < 90; i++) {
    const now = await new Promise(requestAnimationFrame)
    intervals.push(now - last)
    last = now
  }
  intervals.sort((a, b) => a - b)
  const end = window.pitch.read()
  return {
    fps: Math.round((1000 * intervals.length) / intervals.reduce((s, n) => s + n)),
    medianMs: +intervals[45].toFixed(1),
    p95Ms: +intervals[85].toFixed(1),
    over25ms: intervals.filter((dt) => dt > 25).length,
    buffer: start.size,
    finalBuffer: end.size,
    calls: end.calls,
    triangles: end.triangles,
  }
}

async function budget(url, name) {
  await browserRun(
    1728,
    1080,
    async ({ page, state, seconds, key }) => {
      const start = await state()
      const readyMs = await page.evaluate(() =>
        Math.round(performance.now() - window.pitch.read().time * 1000),
      )
      const follow = await page.evaluate(measure)
      const [x, y] = start.limbs[2].pixel
      await page.mouse.move(x, y)
      const before = performance.now()
      await page.mouse.down()
      await page.mouse.move(x + 14, y - 22)
      await page.evaluate(() => new Promise(requestAnimationFrame))
      const firstDragMs = Math.round(performance.now() - before)
      await page.mouse.move(x + 23, y - 39, { steps: 4 })
      assert.equal((await state()).live, 2)
      const reach = await page.evaluate(measure)
      await page.mouse.up()
      await key('r')
      await page.keyboard.down('Tab')
      await seconds(0.6)
      const survey = await page.evaluate(measure)
      await page.keyboard.up('Tab')
      await seconds(0.5)
      await key('v')
      await seconds(0.3)
      const eye = await page.evaluate(measure)
      const report = { readyMs, firstDragMs, follow, reach, survey, eye }
      console.log(`Frame budget for ${name}:`, report)
      const out = process.env.EVIDENCE ?? '.work/e2e'
      await mkdir(out, { recursive: true })
      await writeFile(`${out}/${name}.json`, JSON.stringify(report, null, 2) + '\n')
      const target = Number(process.env.PERF_MIN_FPS ?? 0)
      assert.ok(Number.isFinite(target) && target >= 0)
      const budgets = { follow: 3_400_000, reach: 3_400_000, survey: 3_950_000, eye: 3_000_000 }
      assert.deepEqual(follow.buffer, [2070, 1294], 'start at full quality on a dense desktop')
      for (const [name, view] of Object.entries({ follow, reach, survey, eye })) {
        const [width, height] = view.buffer
        assert.ok(width * height <= 2_680_000, `${name}: excessive drawing buffer`)
        assert.ok(view.calls > 0 && view.calls <= 200, `${name}: ${view.calls} draws`)
        assert.ok(
          view.triangles > 0 && view.triangles <= budgets[name],
          `${name}: ${view.triangles} triangles`,
        )
        if (target) assert.deepEqual(view.finalBuffer, follow.buffer, `${name}: drawing buffer dropped`)
        assert.ok(view.fps >= target, `${name}: ${view.fps} fps, target ${target}`)
      }
    },
    url,
    2,
  )
}

test('high-density desktop frame budget while following, steering, surveying and checking a hand', () =>
  budget(process.env.PITCH_URL, 'performance'))

test('Split Pillar stays within the same desktop frame and scene budgets', () => {
  const url = new URL(process.env.PITCH_URL ?? 'http://127.0.0.1:5173/')
  url.searchParams.set('wall', 'pillar')
  return budget(url.href, 'performance-pillar')
})

test('Copper Rift keeps the full desktop buffer and the same draw and triangle budgets', () => {
  const url = new URL(process.env.PITCH_URL ?? 'http://127.0.0.1:5173/')
  url.searchParams.set('wall', 'rift')
  return budget(url.href, 'performance-rift')
})
