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

test('F2 switches the character on a frozen pose and the tab keeps it through a restart, a reload and a new wall', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1280,
    800,
    async ({ page, key, seconds, state, shot }) => {
      const panel = page.getByRole('region', { name: 'Developer menu' })
      const character = panel.getByRole('combobox', { name: 'Character' })
      const ready = () =>
        page.waitForFunction(() => window.pitch?.read().time > 0.8, undefined, { timeout: 45000 })
      const shown = (id) => page.waitForFunction((id) => window.pitch.read().character === id, id)
      const changed = (before, after) => {
        let count = 0
        for (let i = 0; i < before.length; i += 3)
          if ([0, 1, 2].some((k) => Math.abs(after[i + k] - before[i + k]) > 28)) count++
        return count
      }
      const settled = async () => {
        const clip = { x: 400, y: 160, width: 520, height: 560 }
        let last
        for (let i = 0; i < 120; i++) {
          await page.evaluate(() => new Promise(requestAnimationFrame))
          const image = await sharp(await page.screenshot({ clip }))
            .removeAlpha()
            .raw()
            .toBuffer()
          if (last && changed(last, image) < 40) return image
          last = image
        }
        assert.fail('a frozen climber should come to rest')
      }
      await key('v')
      await seconds(0.3)
      await key('p')
      await key('F2')
      assert.deepEqual(await character.locator('option').allTextContents(), ['Man', 'Woman'])
      assert.equal(await character.inputValue(), 'man')
      const man = await settled()
      const start = await state()
      assert.ok(start.free)
      assert.equal(start.character, 'man')
      await character.press('w')
      assert.equal(await character.inputValue(), 'woman')
      await shown('woman')
      const switched = changed(man, await settled())
      const end = await state()
      assert.ok(switched > 1000, 'the hair and fitted jumper should show from behind')
      assert.equal(end.time, start.time)
      assert.deepEqual(end.eye, start.eye)
      assert.deepEqual(end.limbs, start.limbs)
      await shot(`${path}/character`)
      await character.selectOption('man')
      await shown('man')
      assert.ok(changed(man, await settled()) < switched / 10, 'switching back should restore the man')
      assert.equal((await state()).calls, start.calls)
      await character.selectOption('woman')
      await key('Escape')
      await key('p')
      await key('r')
      await seconds(0.5)
      assert.equal((await state()).character, 'woman')
      await page.reload()
      await ready()
      assert.equal((await state()).character, 'woman')
      await key('F2')
      assert.equal(await character.inputValue(), 'woman')
      assert.equal(await panel.getByRole('combobox', { name: 'Top' }).inputValue(), 'team')
      await panel.getByRole('combobox', { name: 'Rock face' }).selectOption('pillar')
      await panel.getByRole('button', { name: 'Start here' }).click()
      await page.waitForURL((url) => url.searchParams.get('wall') === 'pillar')
      await ready()
      assert.equal((await state()).character, 'woman')
      assert.doesNotMatch(page.url(), /character|woman/)
    },
    process.env.PITCH_URL,
  )
})
