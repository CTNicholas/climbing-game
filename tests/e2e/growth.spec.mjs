import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

test('F2 vegetation controls update locally, persist by wall, reset an area, and survive restart and reload', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, key, state, seconds }) => {
      const panel = page.getByRole('region', { name: 'Developer menu' })
      await key('F2')
      const section = panel.locator('#vegetation')
      const openVegetation = async () => {
        if (!(await section.evaluate((node) => node.open)))
          await section.locator('summary', { hasText: 'Vegetation' }).click()
      }
      await openVegetation()
      const area = panel.getByRole('combobox', { name: 'Area' })
      const lichen = panel.getByRole('slider', { name: 'Lichen' })
      const moss = panel.getByRole('slider', { name: 'Moss' })
      const grass = panel.getByRole('slider', { name: 'Grass' })
      const lichenLive = panel.locator('#growth-lichen-value')
      const mossLive = panel.locator('#growth-moss-value')
      const grassLive = panel.locator('#growth-grass-value')
      const read = async () => ({
        lichen: Number(await lichen.inputValue()),
        moss: Number(await moss.inputValue()),
        grass: Number(await grass.inputValue()),
      })

      assert.equal(await area.inputValue(), 'lower-right')
      const beforeSelect = await state()
      await area.selectOption('upper-left')
      const afterSelect = await state()
      const url = new URL(page.url())
      assert.equal(url.searchParams.get('wall') ?? 'rift', 'rift')
      assert.equal(url.searchParams.get('start') ?? 'lower-right', 'lower-right')
      assert.equal(afterSelect.moves, beforeSelect.moves)
      assert.equal(afterSelect.falls, beforeSelect.falls)
      assert.equal(afterSelect.gear.length, beforeSelect.gear.length)

      const defaults = await read()
      const reset = panel.getByRole('button', { name: 'Reset area' })
      assert.ok(await reset.isDisabled())
      await lichen.fill('0.23')
      await moss.fill('0.47')
      await grass.fill('0.81')
      assert.equal(await lichenLive.textContent(), '23%')
      assert.equal(await mossLive.textContent(), '47%')
      assert.equal(await grassLive.textContent(), '81%')
      let settings = await page.evaluate(() =>
        JSON.parse(window.sessionStorage.getItem('merced.growth.rift')),
      )
      assert.deepEqual(settings[0], { lichen: 0.23, moss: 0.47, grass: 0.81 })

      await area.selectOption('middle-right')
      await area.selectOption('upper-left')
      assert.deepEqual(await read(), { lichen: 0.23, moss: 0.47, grass: 0.81 })

      await reset.click()
      assert.deepEqual(await read(), defaults)
      assert.ok(await reset.isDisabled())

      await lichen.fill('0.35')
      await moss.fill('0.44')
      await grass.fill('0.55')
      await key('Escape')
      await key('r')
      await seconds(0.6)

      await key('F2')
      await openVegetation()
      await area.selectOption('upper-left')
      assert.deepEqual(await read(), { lichen: 0.35, moss: 0.44, grass: 0.55 })

      await page.reload()
      await page.waitForFunction(() => window.pitch?.read().time > 0.77, {}, { timeout: 45000 })
      await key('F2')
      await openVegetation()
      await area.selectOption('upper-left')
      assert.deepEqual(await read(), { lichen: 0.35, moss: 0.44, grass: 0.55 })
      settings = await page.evaluate(() => JSON.parse(window.sessionStorage.getItem('merced.growth.rift')))
      assert.deepEqual(settings[0], { lichen: 0.35, moss: 0.44, grass: 0.55 })
      await page.evaluate(() => window.sessionStorage.setItem('merced.growth.sundial', 'invalid'))
      await panel.getByRole('combobox', { name: 'Rock face' }).selectOption('sundial')
      await panel.getByRole('radio', { name: 'Upper left' }).check()
      await panel.getByRole('button', { name: 'Start here' }).click()
      await page.waitForURL((url) => url.searchParams.get('wall') === 'sundial')
      await page.waitForFunction(() => window.pitch?.read().time > 0.77)
      await key('F2')
      await openVegetation()
      assert.equal(await area.inputValue(), 'upper-left')
      assert.ok(await reset.isDisabled())
      assert.notDeepEqual(await read(), settings[0])
      await grass.fill('0')
      assert.equal(await grassLive.textContent(), '0%')
      assert.deepEqual(
        await page.evaluate(() => JSON.parse(window.sessionStorage.getItem('merced.growth.rift'))),
        settings,
      )
    },
    process.env.PITCH_URL,
  )
})
