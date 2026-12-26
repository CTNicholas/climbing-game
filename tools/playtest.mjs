// A real page, a new browser profile, and only mouse/keyboard input. The
// inspect interface supplies projections and observations, never commands.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { browserRun, wallURL } from './views.mjs'
import { moves } from './take.mjs'

const url = process.argv.slice(2).find((arg) => arg.startsWith('http')) ?? 'http://127.0.0.1:5173/'
const video = process.argv.includes('--record')
const out = process.env.EVIDENCE ?? '.work/playtest'
await mkdir(out, { recursive: true })

// Observe only this page's game audio. No microphone, display capture,
// replacement timing source or game-state hooks. The video is the WebGL
// canvas; the separate browser screenshots also include the DOM overlays.
function observe(record) {
  const take = (window.take = { peak: 0, peakTension: 0, low: Infinity })
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (destination, ...args) {
    const value = connect.call(this, destination, ...args)
    if (destination === this.context.destination) {
      AudioNode.prototype.connect = connect
      take.meter = this.context.createAnalyser()
      this.connect(take.meter)
      if (record) {
        take.sound = this.context.createMediaStreamDestination()
        this.connect(take.sound)
      }
    }
    return value
  }
  const samples = new Float32Array(2048)
  function sample() {
    const s = window.pitch.read()
    if (s.status === 'falling' || s.status === 'caught') {
      take.peakTension = Math.max(take.peakTension, s.tension)
      take.low = Math.min(take.low, s.hip[1])
    }
    if (take.meter) {
      take.meter.getFloatTimeDomainData(samples)
      let level = 0
      for (const n of samples) level = Math.max(level, Math.abs(n))
      take.level = level
      take.peak = Math.max(take.peak, level)
    }
    requestAnimationFrame(sample)
  }
  sample()
}

function startRecording() {
  const t = window.take
  const stream = document.querySelector('canvas').captureStream(30)
  stream.addTrack(t.sound.stream.getAudioTracks()[0])
  const rec = (t.recorder = new MediaRecorder(stream, {
    mimeType: 'video/webm;codecs=vp8,opus',
    videoBitsPerSecond: 5700000,
    audioBitsPerSecond: 128000,
  }))
  const parts = []
  rec.ondataavailable = (e) => {
    if (e.data.size) parts.push(e.data)
  }
  rec.onstop = () => {
    const link = document.createElement('a')
    link.download = 'climb.webm'
    link.href = URL.createObjectURL(new Blob(parts, { type: 'video/webm' }))
    link.click()
  }
  rec.start(1000)
}

await browserRun(
  1440,
  900,
  async ({ page, state, seconds, key, drag, shot }) => {
    const capture = (id) => shot(`${out}/${id}`)
    const xy = (x, y) => page.evaluate((p) => window.pitch.project(...p), [x, y])
    const clear = () => page.mouse.move(24, 225)
    const choose = async (limb) => {
      await page.keyboard.down('Space')
      await key('wdas'[limb])
      await page.keyboard.up('Space')
      assert.equal((await state()).selected, limb)
    }
    const reach = async (i, x, y, dragging = false) => {
      const [u, v] = await xy(x, y),
        stance = await state(),
        start = stance.limbs[i]
      assert.ok(u >= 0 && u < 1440 && v >= 0 && v < 900, `limb ${i} outside viewport`)
      const [fromX, fromY] = dragging ? await xy(...start.tip) : start.pixel
      if (stance.live === null) await page.mouse.move(fromX, fromY)
      if (dragging) await page.mouse.down()
      else await choose(i)
      if (stance.live !== null) await page.mouse.move(fromX, fromY)
      await page.mouse.move(u, v, { steps: 16 })
      await seconds(stance.status === 'caught' ? 0.5 : 0.21)
      const before = await state(),
        l = before.limbs[i]
      assert.equal(before.live, i, `expected limb ${i} to move before grip`)
      assert.ok(
        !l.on && Math.hypot(l.tip[0] - x, l.tip[1] - y) < 0.045,
        `limb ${i} at ${l.tip} before grip, wanted ${x},${y}`,
      )
      return { u, v, tip: l.tip }
    }
    const landedAt = async ({ tip, purchase }, i, x, y, exact) => {
      if (Math.hypot(tip[0] - x, tip[1] - y) <= exact) return true
      const [from, to] = [await xy(x, y), await xy(tip[0], tip[1])]
      return purchase >= (i < 2 ? 0.44 : 0.54) && Math.hypot(from[0] - to[0], from[1] - to[1]) < 31
    }
    const reset = async (front = false) => {
      await clear()
      await key('r')
      if (front) await key('c')
      await seconds(0.8)
      const s = await state()
      assert.ok(s.moves === 0 && s.falls === 0 && s.status === 'climbing' && !s.first)
      assert.ok(s.limbs.every((l) => l.on && !l.moving))
    }
    const report = await page.evaluate(() => ({
      script: document.querySelector('script[type="module"]').getAttribute('src'),
      viewport: window.pitch.read().viewport,
      externalAssets: performance
        .getEntriesByType('resource')
        .filter(
          (r) => new URL(r.name).protocol.startsWith('http') && new URL(r.name).origin !== location.origin,
        )
        .map((r) => r.name),
    }))
    assert.deepEqual(report.externalAssets, [])
    await capture('launch')
    await page.evaluate(observe, video)
    await choose(0)
    await key('Escape')
    await seconds(0.55)
    assert.equal((await state()).paused, false)
    await key('h')
    const paused = await state()
    assert.ok(paused.paused)
    await capture('controls')
    assert.equal((await state()).time, paused.time)
    await page.locator('#back').click()
    await clear()
    await seconds(0.38)
    await key('m')
    await seconds(0.25)
    const muted = await page.evaluate(() => window.take.level)
    assert.ok(muted < 0.00001, `mute output ${muted}`)
    await key('m')
    await seconds(0.32)
    assert.ok(await page.evaluate(() => window.take.level > 0.00001))
    if (video) await page.evaluate(startRecording)
    await capture('stance')
    await seconds(0.8)
    await key('v')
    await seconds(0.5)
    assert.ok((await state()).first)
    await capture('first-person')
    await drag(700, 400, -83, -33)
    for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -225)
    await seconds(0.45)
    await capture('grip')
    await drag(700, 360, 213, 72)
    await seconds(0.52)
    await capture('right-hand')

    await reset(true)
    const initial = await state()
    assert.equal(initial.selected, 2)
    assert.ok(initial.line.at(-1)[1] < Math.min(...initial.limbs.map((l) => l.tip[1])))
    assert.ok(initial.line.every((p) => p[1] <= initial.tie[1] + 0.001))
    await page.keyboard.down('w')
    await seconds(0.31)
    await page.keyboard.up('w')
    await seconds(0.1)
    const up = await state()
    assert.ok(up.live === 2 && up.moves === 0 && up.limbs[2].tip[1] > initial.limbs[2].tip[1] + 0.13)
    await capture('before-grip')
    await page.keyboard.down('s')
    await seconds(0.19)
    await page.keyboard.up('s')
    await seconds(0.08)
    const reversed = await state()
    assert.ok(reversed.limbs[2].tip[1] < up.limbs[2].tip[1] - 0.045 && !reversed.limbs[2].on)
    await page.mouse.click(66, 240, { button: 'right' })
    await seconds(0.85)
    const cancelled = await state()
    assert.ok(cancelled.limbs[2].on && !cancelled.moves)
    assert.deepEqual(cancelled.limbs[2].tip, initial.limbs[2].tip)
    report.steering = {
      start: initial.limbs[2].tip,
      up: up.limbs[2].tip,
      reversed: reversed.limbs[2].tip,
      returned: cancelled.limbs[2].tip,
    }

    // A click away from the shoe confirms the position reached with WASD,
    // rather than sending the shoe to the mouse cursor.
    await page.keyboard.down('w')
    await seconds(0.34)
    await page.keyboard.up('w')
    await seconds(0.15)
    const aimed = (await state()).limbs[2].aim
    await page.mouse.click(1200, 90)
    await seconds(1.1)
    const gripped = await state()
    assert.ok(gripped.moves === 1 && gripped.limbs[2].on)
    const landed = gripped.limbs[2]
    assert.ok(
      await landedAt(landed, 2, aimed[0], aimed[1], 0),
      `aimed ${aimed}, landed ${landed.tip}, purchase ${landed.purchase}`,
    )
    assert.ok(
      gripped.live !== null && gripped.live !== 2 && !gripped.limbs[gripped.live].on,
      `next limb ${gripped.live}, planted ${gripped.limbs.map((l) => l.on)}`,
    )
    await page.mouse.click(1200, 90, { button: 'right' })
    await seconds(0.9)
    const reopened = await state()
    assert.ok(reopened.live === 2 && !reopened.limbs[2].on && reopened.limbs[gripped.live].on)
    await key('Escape')
    await seconds(0.6)
    const restored = await state()
    assert.ok(
      restored.live === null && restored.moves === 1 && restored.limbs.every((l) => l.on),
      `live ${restored.live}, moves ${restored.moves}, planted ${restored.limbs.map((l) => l.on)}`,
    )
    assert.deepEqual(restored.limbs[gripped.live].tip, initial.limbs[gripped.live].tip)
    assert.deepEqual(restored.limbs[2].tip, landed.tip)
    report.steering.keyboardGrip = landed.tip
    await reset(true)

    await page.keyboard.down('Space')
    await page.mouse.wheel(0, 120)
    await seconds(0.13)
    assert.equal((await state()).selected, 3)
    await page.keyboard.up('Space')
    await key('Escape')
    await page.keyboard.down('Tab')
    await seconds(0.38)
    assert.ok((await state()).scoping)
    await capture('overview')
    await page.keyboard.up('Tab')
    await seconds(0.54)
    await key('q')
    await seconds(0.45)
    assert.ok((await state()).limbs.slice(0, 2).some((l) => !l.on))
    await seconds(1.25)
    assert.ok((await state()).limbs.every((l) => l.on))

    await reach(2, -0.4, 0.47, true)
    await page.mouse.up()
    await seconds(0.7)
    const placed = await state()
    assert.equal(placed.moves, 1)
    assert.ok(placed.limbs[2].on)
    report.drag = placed.limbs[2].tip
    await capture('step')
    await page.mouse.click(1310, 185, { button: 'right' })
    await seconds(0.42)
    const lifted = await state()
    const hovering = lifted.limbs[2]
    const [toeX, toeY, toeZ] = placed.limbs[2].tip
    assert.ok(lifted.live === 2 && lifted.moves === 1 && !hovering.touching && !hovering.on && !hovering.load)
    assert.ok(
      Math.hypot(hovering.tip[0] - toeX, hovering.tip[1] - toeY) < 0.003 && hovering.tip[2] > toeZ + 0.015,
    )
    await page.mouse.click(1310, 185, { button: 'right' })
    await seconds(0.9)
    const undone = await state()
    assert.ok(undone.moves === 0 && undone.limbs[2].on)
    assert.deepEqual(undone.limbs[2].tip, initial.limbs[2].tip)
    await reset(true)
    const blank = await reach(0, 0.05, 1.79)
    const noMarker = async () =>
      assert.equal(await page.locator('#mark, #selection:visible, [data-state]').count(), 0)
    await noMarker()
    await capture('blank')
    await page.mouse.click(blank.u, blank.v)
    await seconds(0.87)
    assert.notEqual((await state()).live, null)
    await key('Escape')
    await seconds(0.52)
    const pressed = await state()
    assert.ok(pressed.limbs[0].on && pressed.moves === 1 && pressed.limbs[1].on)
    assert.ok(pressed.limbs[0].load > 0 && pressed.limbs[0].grip === 'smear')
    assert.ok(Math.hypot(pressed.limbs[0].tip[0] - 0.05, pressed.limbs[0].tip[1] - 1.79) < 0.008)
    await noMarker()
    report.palm = { moves: pressed.moves, contacts: pressed.limbs.map((l) => l.on) }
    await clear()
    await capture('slip')
    await reach(0, 0.225, 1.594, true)
    await noMarker()
    await page.mouse.up()
    await seconds(0.64)
    const found = await state()
    assert.ok(found.limbs[0].on && found.moves === 2)
    await noMarker()
    await reach(3, 0.35, 0.4, true)
    await page.mouse.up()
    await seconds(0.83)
    const shoe = await state()
    assert.ok(shoe.limbs[3].on && shoe.limbs[3].load > 0 && shoe.moves === 3)
    assert.ok(await landedAt(shoe.limbs[3], 3, 0.35, 0.4, 0.008))
    await noMarker()

    await reset()
    const before = await state()
    await page.mouse.down({ button: 'right' })
    await seconds(0.69)
    await page.mouse.up({ button: 'right' })
    await seconds(1.35)
    const caught = await state()
    assert.ok(caught.status === 'caught' && caught.falls === 1 && caught.limbs.every((l) => !l.on))
    assert.match(await page.locator('#readout').innerText(), /R to reset/)
    await capture('caught')
    await page.keyboard.down('w')
    await seconds(0.35)
    await page.keyboard.up('w')
    assert.ok((await state()).needsReset && (await state()).live === null)
    await reset(true)
    for (const duration of [1.25, 0.7, 0.9]) {
      await key('g')
      await seconds(duration)
    }
    assert.ok((await state()).gear[0].clipped)
    await key('x')
    await seconds(2.7)
    assert.match(await page.locator('#readout').innerText(), /Reach back/)
    const grab = await reach(1, 0.45, 0.91)
    await page.mouse.click(grab.u, grab.v)
    await seconds(0.99)
    await clear()
    const back = await state()
    assert.ok(
      back.limbs[1].on && back.status === 'climbing' && back.moves === 1 && back.falls === 1,
      'could not re-grip from the rope',
    )
    await capture('recovered')
    const fall = await page.evaluate(() => ({
      peakN: Math.round(window.take.peakTension),
      low: window.take.low,
    }))
    report.fall = { dropM: before.hip[1] - fall.low, peakN: fall.peakN, afterRegrip: back.status }
    assert.ok(report.fall.dropM > 0.45 && fall.peakN > 480)
    console.log('Drag, palm press, catch and recovery:', report.fall)

    report.ascents = []
    for (let n = 1; n <= 2; n++) {
      await reset(true)
      const run = { attempt: n, placements: [] }
      for (const [j, [i, x, y]] of moves.entries()) {
        const hover = await reach(i, x, y, n === 2)
        if (n === 2) await page.mouse.up()
        else await page.mouse.click(hover.u, hover.v)
        await seconds(0.62)
        const s = await state(),
          limb = s.limbs[i]
        const hit = await landedAt(limb, i, x, y, 0.017)
        if (!limb.on || !hit || s.moves !== j + 1 || s.falls !== 0) {
          await capture(`missed-${n}-${j + 1}`)
          throw Error(
            `Run ${n}, placement ${j + 1} (${i} ${x}, ${y}): ${s.status}, ${s.moves} placements, tip ${limb.tip}`,
          )
        }
        run.placements.push({
          limb: i,
          grip: limb.grip,
          hover: hover.tip,
          tip: limb.tip,
          loadN: Math.round(limb.load),
        })
        if (n === 1 && [4, 16, 24, 27].includes(j + 1)) {
          await clear()
          await capture(`move-${j + 1}`)
        }
      }
      await clear()
      await seconds(0.46)
      const top = await state()
      assert.equal(top.status, 'climbing')
      assert.match(await page.locator('#readout').innerText(), /G.*clip.*piton/i)
      assert.ok(top.line.every((p) => p[1] < 4.33))
      await capture(`piton-${n}`)
      await key('g')
      await seconds(0.8)
      const end = await state()
      assert.equal(end.status, 'sent')
      assert.equal(end.moves, moves.length)
      assert.equal(end.falls, 0)
      assert.ok(end.line.some((p) => end.pitons.some((q) => q.every((x, i) => x === p[i]))))
      assert.deepEqual(end.line.at(-1), initial.line.at(-1))
      assert.equal(await page.locator('#readout strong').textContent(), 'Piton clipped')
      await capture(`finish-${n}`)
      const times = end.frames.sort((a, b) => a - b)
      Object.assign(run, {
        finish: end.status,
        moves: end.moves,
        falls: end.falls,
        seconds: end.time,
        buffer: end.size,
        medianMs: times[Math.floor(times.length * 0.5)],
        p95Ms: times[Math.floor(times.length * 0.95)],
      })
      report.ascents.push(run)
      console.log(
        `Ascent ${n}: ${run.finish}, ${run.moves} placements, ${run.falls} falls, ${run.medianMs.toFixed(1)} ms median`,
      )
      if (n === 1 && video) {
        const download = page.waitForEvent('download')
        await page.evaluate(() => window.take.recorder.stop())
        await (await download).saveAs(`${out}/climb.webm`)
      }
    }
    report.audio = { muted, peak: await page.evaluate(() => window.take.peak) }
    assert.ok(report.audio.peak > 0 && report.audio.peak < 1)
    await reset()
    // The pixel budget gives a fractional scale at this aspect ratio. A
    // rounded-up viewport would duplicate a column of depth in the AO pass.
    await page.setViewportSize({ width: 2304, height: 1500 })
    await seconds(0.2)
    report.resize = await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      return { buffer: window.pitch.read().size, viewport: Array.from(gl.getParameter(gl.VIEWPORT)).slice(2) }
    })
    assert.deepEqual(report.resize.viewport, report.resize.buffer)
    await writeFile(`${out}/playtest.json`, JSON.stringify(report, null, 2) + '\n')
    console.log(`Verified final reset. Evidence: ${out}`)
  },
  wallURL('sunward', url),
)
