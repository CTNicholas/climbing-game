import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { browserRun } from '../../tools/views.mjs'

test('F2 changes the visible outfit on a frozen pose and keeps it through a restart and a new wall', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1280,
    800,
    async ({ page, key, seconds, state, shot }) => {
      const panel = page.getByRole('region', { name: 'Developer menu' })
      const top = panel.getByRole('combobox', { name: 'Top' })
      const trousers = panel.getByRole('combobox', { name: 'Trousers' })
      const sample = async () => {
        await page.evaluate(() => new Promise(requestAnimationFrame))
        const clip = { x: 400, y: 160, width: 520, height: 560 }
        const image = await page.screenshot({ clip })
        return sharp(image).removeAlpha().raw().toBuffer()
      }
      const brighter = (before, after) => {
        let count = 0
        for (let i = 0; i < before.length; i += 3) if (after[i] - before[i] > 28) count++
        return count
      }
      await key('c')
      await seconds(1)
      await key('p')
      await key('F2')
      assert.ok(await top.isVisible())
      assert.equal(await top.inputValue(), 'team')
      assert.equal(await trousers.inputValue(), 'indigo')
      const start = await state()
      const original = await sample()
      await top.selectOption('glacier')
      await top.press('o')
      await top.press('a')
      assert.equal(await top.inputValue(), 'oat')
      const wool = await sample()
      assert.ok(brighter(original, wool) > 4500, 'the light wool should cover torso and sleeves')
      await trousers.selectOption('sand')
      const canvas = await sample()
      assert.ok(brighter(wool, canvas) > 3000, 'sand trousers should replace indigo')
      const end = await state()
      assert.equal(end.time, start.time)
      assert.deepEqual(end.eye, start.eye)
      assert.deepEqual(end.limbs, start.limbs)
      assert.equal(end.calls, start.calls)
      await shot(`${path}/outfit`)
      await key('Escape')
      assert.ok((await state()).free && !(await panel.isVisible()))
      await key('p')
      await key('r')
      await seconds(0.5)
      await key('F2')
      assert.equal(await top.inputValue(), 'oat')
      assert.equal(await trousers.inputValue(), 'sand')
      await panel.getByRole('combobox', { name: 'Rock face' }).selectOption('pillar')
      await panel.getByRole('button', { name: 'Start here' }).click()
      await page.waitForURL((url) => url.searchParams.get('wall') === 'pillar')
      await page.waitForFunction(() => window.pitch?.read().time > 0.8)
      assert.doesNotMatch(page.url(), /oat|sand/)
      await page.setViewportSize({ width: 320, height: 568 })
      await key('F2')
      assert.equal(await top.inputValue(), 'oat')
      assert.equal(await trousers.inputValue(), 'sand')
      assert.ok(await panel.evaluate((el) => el.scrollWidth === el.clientWidth))
      await top.selectOption('alpine')
      await trousers.selectOption('lichen')
      await shot(`${path}/outfit-narrow`)
    },
    process.env.PITCH_URL,
  )
})
