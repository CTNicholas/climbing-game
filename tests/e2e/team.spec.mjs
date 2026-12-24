import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

const read = (page) => page.evaluate(() => window.pitch.read())
const wait = (page, predicate) => page.waitForFunction(predicate, undefined, { timeout: 45000 })
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
const raised = () => {
  const { aim, tip, cam } = window.pitch.read().limbs[1]
  return cam === 0 && aim && Math.hypot(tip[0] - aim[0], tip[1] - aim[1] + 0.035) < 0.025
}

function checkLine(state, other) {
  const partner = state.remote
  assert.ok(partner && distance(other.hip, partner.hip) < 0.04)
  assert.ok(distance(other.tie, partner.tie) < 0.04)
  assert.ok(distance(state.line[0], state.tie) < 0.001)
  assert.ok(distance(partner.line[0], partner.tie) < 0.001)
  assert.ok(distance(state.line.at(-1), partner.line.at(-1)) < 0.001)
  for (const cam of partner.gear.filter((s) => s.clipped)) {
    assert.ok(partner.line.some((v) => distance(v, cam.clip) < 0.001))
  }
}

async function stepAndReset(climber, partner, x, y) {
  await climber.bringToFront()
  const before = await read(climber)
  const project = (point) => climber.evaluate(([x, y]) => window.pitch.project(x, y), point)
  const [sx, sy] = await project(before.limbs[2].tip)
  const [px, py] = await project([x, y])
  await climber.mouse.move(sx, sy)
  await climber.mouse.down()
  await climber.mouse.move(px, py, { steps: 14 })
  await partner.waitForFunction((y) => {
    const foot = window.pitch.read().remote?.limbs[2]
    return foot && !foot.on && Math.abs(foot.tip[1] - y) < 0.045
  }, y)
  assert.equal((await read(climber)).moves, 0)
  await climber.mouse.up()
  await wait(climber, () => window.pitch.read().moves === 1)
  await partner.waitForFunction((y) => {
    const foot = window.pitch.read().remote?.limbs[2]
    return foot?.on && Math.abs(foot.tip[1] - y) < 0.015
  }, y)
  assert.equal((await read(partner)).moves, 0)
  await climber.keyboard.press('r')
  await wait(climber, () => window.pitch.read().time > 0.95)
  const reset = await read(climber)
  assert.equal(reset.team.seat, before.team.seat)
  assert.ok(distance(reset.limbs[2].tip, before.limbs[2].tip) < 0.001)
}

async function background(page) {
  const resume = await page.evaluateHandle(() => {
    const schedule = window.requestAnimationFrame
    const waiting = []
    window.requestAnimationFrame = (frame) => waiting.push(frame)
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    return () => {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
      window.requestAnimationFrame = schedule
      for (const frame of waiting) schedule(frame)
    }
  })
  return () => resume.evaluate((show) => show())
}

test('switching tabs keeps both ends visible, even when joining a hidden host, until a tab closes', async () => {
  const pitch = new URL(process.env.PITCH_URL ?? 'http://127.0.0.1:5175/')
  pitch.searchParams.set('wall', 'pillar')
  pitch.searchParams.set('start', 'middle-left')
  await browserRun(
    1040,
    680,
    async ({ page: host, key, seconds, state, shot }) => {
      await key('h')
      await host.getByRole('button', { name: 'Invite a friend' }).click()
      await wait(host, () => window.pitch.read().team.state === 'waiting')
      const link = new URL(await host.locator('#invite-link').inputValue())
      assert.equal(link.search, pitch.search)
      link.searchParams.set('inspect', '')
      const showHost = await background(host)
      const guest = await host
        .context()
        .browser()
        .newPage({ viewport: { width: 980, height: 660 } })
      await guest.goto(link.href)
      await wait(guest, () => window.pitch?.read().time > 2)
      const joined = await read(guest)
      assert.equal(joined.team.state, 'paired')
      assert.ok(joined.hip[0] > -0.2 && joined.hip[1] > 1.7 && joined.hip[1] < 2.35)
      assert.ok(joined.remote.hip[0] < -0.75 && joined.remote.hip[1] > 2.1)
      checkLine(joined, await state())
      await showHost()
      await host.getByRole('button', { name: 'Resume' }).click()
      await wait(host, () => window.pitch.read().remote)
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/pillar-team`)
      await guest.keyboard.press('x')
      await wait(guest, () => window.pitch.read().status === 'caught')
      await wait(host, () => window.pitch.read().partnerLoad > 300)
      const showGuest = await background(guest)
      const stopped = await read(guest)
      await seconds(1.8)
      const idle = await state()
      assert.equal((await read(guest)).time, stopped.time)
      assert.equal(idle.team.state, 'paired')
      checkLine(idle, stopped)
      assert.equal(idle.partnerLoad, 0)
      await showGuest()
      await wait(host, () => window.pitch.read().partnerLoad > 300)
      await guest.close()
      await wait(host, () => window.pitch.read().team.state === 'waiting')
      await seconds(0.2)
      const alone = await state()
      assert.equal(alone.remote, null)
      assert.equal(alone.partnerLoad, 0)
      await key('h')
      await host.getByRole('button', { name: 'Leave team' }).click()
    },
    pitch.href,
  )
})

async function choose(page, character) {
  await page.bringToFront()
  await page.keyboard.press('F2')
  await page.getByRole('combobox', { name: 'Character' }).selectOption(character)
  await page.keyboard.press('F2')
}

function shows(page, own, partner) {
  return page.waitForFunction(
    ([own, partner]) => {
      const { character, remote } = window.pitch?.read() ?? {}
      return character === own && remote?.character === partner
    },
    [own, partner],
    { timeout: 45000 },
  )
}

test('each seat chooses its own character and both ends show it paused, live and after a reload', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1040,
    680,
    async ({ page: host, key, seconds, state, shot }) => {
      await choose(host, 'woman')
      await key('h')
      await host.getByRole('button', { name: 'Invite a friend' }).click()
      await wait(host, () => window.pitch.read().team.state === 'waiting')
      const link = new URL(await host.locator('#invite-link').inputValue())
      assert.equal(link.search, '?wall=rift')
      assert.match(link.hash, /^#team=[\w-]{32}$/)
      link.searchParams.set('inspect', '')
      const guest = await host
        .context()
        .browser()
        .newPage({ viewport: { width: 980, height: 660 } })
      const errors = []
      guest.on('pageerror', (error) => errors.push(error.message))
      guest.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })
      await guest.goto(link.href)
      await shows(guest, 'man', 'woman')
      await shows(host, 'woman', 'man')
      await choose(guest, 'woman')
      await shows(guest, 'woman', 'woman')
      await shows(host, 'woman', 'woman')
      await guest.reload()
      await shows(guest, 'woman', 'woman')
      await shows(host, 'woman', 'woman')
      assert.equal((await read(guest)).team.seat, 1)
      assert.ok((await state()).paused)
      await host.bringToFront()
      await host.getByRole('button', { name: 'Resume' }).click()
      await choose(host, 'man')
      await shows(host, 'man', 'woman')
      await shows(guest, 'woman', 'man')
      await seconds(0.8)
      await shot(`${path}/team-characters`)
      await guest.screenshot({ path: `${path}/team-characters-guest.jpg`, quality: 94, type: 'jpeg' })
      assert.deepEqual(errors, [])
      await guest.close()
      await wait(host, () => window.pitch.read().team.state === 'waiting')
      await seconds(0.2)
      const alone = await state()
      assert.equal(alone.remote, null)
      assert.equal(alone.character, 'man')
      await key('h')
      await host.getByRole('button', { name: 'Leave team' }).click()
    },
    process.env.PITCH_URL ?? 'http://127.0.0.1:5175/',
  )
})

test('a real invitation connects two independent climbers, routes both ends, shares weight and releases safely', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1536,
    900,
    async ({ page: host, key, state, shot, seconds }) => {
      const browser = host.context().browser()
      const start = await state()
      await key('h')
      const paused = await state()
      await host.getByRole('button', { name: 'Invite a friend' }).click()
      const field = host.getByRole('textbox', { name: 'Invitation link' })
      await field.waitFor({ state: 'visible', timeout: 15000 })
      const link = new URL(await field.inputValue())
      assert.equal(link.origin, new URL(host.url()).origin)
      assert.match(link.hash, /^#team=[\w-]{32}$/)
      assert.equal(link.search, '?wall=rift')
      await shot(`${path}/invite`)
      link.searchParams.set('inspect', '')
      const guest = await browser.newPage({ viewport: { width: 1120, height: 750 } })
      const errors = []
      guest.on('pageerror', (error) => errors.push(error.message))
      guest.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })
      await guest.goto(link.href)
      await wait(guest, () => window.pitch?.read().remote && window.pitch.read().time > 1)
      await wait(host, () => window.pitch.read().remote)
      const first = await state()
      const second = await read(guest)
      assert.equal(await host.locator('#route').textContent(), 'Copper Rift')
      assert.equal(await guest.locator('#route').textContent(), 'Copper Rift')
      assert.ok(first.paused)
      assert.equal(first.team.seat, 0)
      assert.equal(second.team.seat, 1)
      assert.ok(second.hip[0] < first.hip[0] - 0.75)
      assert.deepEqual(first.hip, paused.hip)
      checkLine(second, first)
      checkLine(first, second)
      await host.bringToFront()
      await host.getByRole('button', { name: 'Resume' }).click()
      await seconds(1.55)
      await shot(`${path}/team`)
      await stepAndReset(guest, host, -1.399, 0.578)
      await stepAndReset(host, guest, -0.35, 0.46)
      await guest.reload()
      await wait(guest, () => window.pitch?.read().remote && window.pitch.read().time > 0.95)
      await wait(host, () => window.pitch.read().remote)
      assert.equal((await read(guest)).team.seat, 1)
      await host.bringToFront()
      await key('g')
      await wait(guest, () => window.pitch.read().remote?.limbs[1].cam === 0)
      await wait(host, raised)
      assert.equal((await read(guest)).remote.gear.length, 0)
      await key('g')
      await seconds(0.75)
      await key('g')
      await wait(guest, () => window.pitch.read().remote?.gear[0]?.clipped)
      await seconds(0.85)
      await key('t')
      await wait(guest, () => {
        const s = window.pitch.read()
        return s.remote?.resting && s.partnerLoad > 350 && s.tension > 80
      })
      await seconds(1.55)
      const seated = await state()
      const loaded = await read(guest)
      assert.ok(seated.ownLoad > 300 && loaded.ownLoad < 35 && seated.partnerLoad < 35)
      assert.ok(loaded.remote.limbs.slice(0, 2).every((c) => !c.on))
      checkLine(loaded, seated)
      checkLine(seated, loaded)
      await key('t')
      await seconds(1.15)
      await wait(guest, () => window.pitch.read().partnerLoad < 10)
      await key('b')
      await wait(guest, () => window.pitch.read().remote?.gear.length === 0)
      await guest.bringToFront()
      await guest.keyboard.press('g')
      await wait(host, () => window.pitch.read().remote?.limbs[1].cam === 0)
      await wait(guest, raised)
      assert.ok((await read(guest)).limbs[1].tip[1] > 1.49)
      await guest.keyboard.press('g')
      await wait(host, () => window.pitch.read().remote?.gear.length === 1)
      await guest.keyboard.press('g')
      await wait(host, () => window.pitch.read().remote?.gear[0]?.clipped)
      await wait(guest, () => window.pitch.read().limbs.every((c) => c.on && !c.moving))
      await guest.keyboard.press('t')
      await wait(host, () => window.pitch.read().partnerLoad > 300 && window.pitch.read().tension > 75)
      await host.bringToFront()
      await seconds(1.7)
      checkLine(await state(), await read(guest))
      await shot(`${path}/team-rest`)

      const extra = await browser.newPage({ viewport: { width: 680, height: 490 } })
      await extra.goto(link.href)
      await wait(extra, () => window.pitch?.read().team.state === 'failed')
      assert.match(await extra.locator('#team-status').textContent(), /full/i)
      assert.equal((await read(extra)).remote, null)
      await extra.close()
      await guest.bringToFront()
      await guest.keyboard.press('h')
      await guest.getByRole('button', { name: 'Leave team' }).click()
      await wait(host, () => !window.pitch.read().remote && window.pitch.read().partnerLoad === 0)
      await host.bringToFront()
      await seconds(0.4)
      assert.ok((await state()).tension < 25)
      assert.equal((await state()).falls, start.falls)
      assert.equal((await read(guest)).team.state, 'solo')
      await guest.close()
      await key('h')
      await host.getByRole('button', { name: 'Leave team' }).click()
      assert.equal((await state()).team.state, 'solo')
      assert.equal(new URL(host.url()).hash, '')
      assert.deepEqual(errors, [])
    },
    process.env.PITCH_URL ?? 'http://127.0.0.1:5175/',
  )
})
