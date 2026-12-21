import { mkdir, writeFile } from 'node:fs/promises'
import { installProfile, renderBatches } from './profile-browser.mjs'

function distribution(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const rank = (p) => sorted[Math.ceil(sorted.length * p) - 1]
  return { p50: rank(0.5), p95: rank(0.95), max: sorted.at(-1) }
}

export function summarizeFrames(frames) {
  const rows = frames.map(({ rafMs, elapsedMs, calls }, index) => {
    const stages = {}
    for (const [name, ms, parent] of calls) {
      stages[name] = (stages[name] ?? 0) + ms
      if (parent) stages[parent] = (stages[parent] ?? 0) - ms
    }
    const cpuMs = Object.values(stages).reduce((sum, ms) => sum + ms, 0)
    return { frame: index + 1, rafMs, elapsedMs, cpuMs, unaccountedMs: elapsedMs - cpuMs, stages }
  })
  const names = new Set(rows.flatMap((row) => Object.keys(row.stages)))
  const stagesMs = {}
  for (const name of names) stagesMs[name] = distribution(rows.map((row) => row.stages[name] ?? 0))
  const intervals = rows.map((row) => row.rafMs)
  const slow = rows.filter((row) => row.rafMs > 25)
  const worst = slow
    .sort((a, b) => b.rafMs - a.rafMs)
    .slice(0, 3)
    .map(({ stages, ...frame }) => {
      const top = Object.entries(stages)
        .filter(([, ms]) => ms > 0)
        .sort((a, b) => b[1] - a[1])
      return { ...frame, topMs: Object.fromEntries(top.slice(0, 3)) }
    })
  return {
    frames: rows.length,
    fps: Math.round((1000 * rows.length) / intervals.reduce((a, b) => a + b)),
    rafMs: distribution(intervals),
    over25ms: slow.length,
    over50ms: slow.filter((row) => row.rafMs > 50).length,
    cpuMs: distribution(rows.map((row) => row.cpuMs)),
    unaccountedMs: distribution(rows.map((row) => row.unaccountedMs)),
    stagesMs,
    worst,
  }
}

export function summarizePairs(pairs) {
  const saved = pairs.map(([normal, changed]) => normal - changed)
  return {
    normalMs: distribution(pairs.map(([normal]) => normal)).p50,
    changedMs: distribution(pairs.map(([, changed]) => changed)).p50,
    savedMs: distribution(saved).p50,
    fasterPairs: saved.filter((ms) => ms > 0).length,
    pairs,
  }
}

const notes = [
  'Initial quality pinned. Startup is navigation to first draw submission; texture calls overlap startup.',
  'First drag is pointer-down to first active drag submission. Its frame stats cover the enclosing intervals.',
  'CPU stages are exclusive main-thread timings, including driver stalls. Draw is submission, not GPU time.',
  'Unaccounted = elapsed between callbacks minus stages; includes idle, scheduling and unmeasured work.',
  'Render batches freeze the view and synchronize with readPixels. Pairs are [normal, changed] ms/draw.',
  'Savings are median paired differences, not additive. No post keeps a copy pass; no valley includes trees.',
]

async function profile({ page, state, seconds, key }) {
  async function measure() {
    const { frames, ...view } = await page.evaluate(() => window.profile.measure(90))
    return { ...view, ...summarizeFrames(frames) }
  }
  const follow = await measure()
  const [x, y] = (await state()).limbs[2].pixel
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 14, y - 22)
  await page.mouse.move(x + 23, y - 39, { steps: 4 })
  if ((await state()).live !== 2) throw Error('Foot drag missed')
  const reach = await measure()
  await page.mouse.up()
  await key('r')
  await page.keyboard.down('Tab')
  await seconds(0.6)
  const survey = await measure()
  await page.keyboard.up('Tab')
  await seconds(0.5)
  await key('v')
  await seconds(0.3)
  const eye = await measure()
  const { firstDragFrames, ...device } = await page.evaluate(() => window.profile.finish())
  const views = { follow, firstDrag: summarizeFrames(firstDragFrames), reach, survey, eye }

  const settings = { warmup: 2, batch: 6, rounds: 5 }
  const render = {}
  await key('r')
  for (const view of ['follow', 'survey']) {
    if (view === 'survey') await page.keyboard.down('Tab')
    await seconds(0.75)
    const { size, scoping, first } = await state()
    if (scoping !== (view === 'survey') || first) throw Error(`Expected ${view} camera`)
    const batches = await page.evaluate(renderBatches, settings)
    const comparisons = {}
    for (const [name, { pairs, ...counts }] of Object.entries(batches)) {
      comparisons[name] = { ...counts, ...summarizePairs(pairs) }
    }
    render[view] = { buffer: size, comparisons }
  }
  await page.keyboard.up('Tab')
  return { ...device, views, settings, render, notes }
}

function describe({ renderer, startup, firstDragMs, views, render, notes }) {
  const ms = (value) => value.toFixed(2)
  const stats = ({ p50, p95, max }) => [p50, p95, max].map(ms).join('/')
  const texture = Object.values(startup.texture).reduce((sum, op) => sum + op.totalMs, 0)
  const lines = [
    renderer,
    `Ready ${ms(startup.readyMs)} ms, first draw ${ms(startup.firstDrawMs)} ms, texture ${ms(texture)} ms, first drag ${ms(firstDragMs)} ms`,
    ...notes,
    '\nFrame p50/p95/max ms',
  ]
  for (const [name, view] of Object.entries(views)) {
    const top = Object.entries(view.stagesMs)
      .sort((a, b) => b[1].p95 - a[1].p95)
      .slice(0, 4)
    lines.push(
      `${name}: ${view.fps} fps, rAF ${stats(view.rafMs)}, >25/50ms ${view.over25ms}/${view.over50ms} of ${view.frames}`,
      `  CPU ${stats(view.cpuMs)}, unaccounted ${stats(view.unaccountedMs)}`,
      '  ' + top.map(([stage, values]) => `${stage} ${stats(values)}`).join(', '),
    )
    for (const frame of view.worst) {
      const costs = Object.entries(frame.topMs).map(([key, value]) => `${key} ${ms(value)}`)
      lines.push(
        `  #${frame.frame} ${ms(frame.rafMs)} ms: ${costs.join(', ')}, unaccounted ${ms(frame.unaccountedMs)}`,
      )
    }
  }
  for (const [view, { buffer, comparisons }] of Object.entries(render)) {
    lines.push(`\n${view} ${buffer.join('x')} median ms/draw`)
    for (const [name, { normalMs, changedMs, savedMs, fasterPairs, pairs }] of Object.entries(comparisons)) {
      lines.push(
        `  ${name}: ${ms(normalMs)} -> ${ms(changedMs)}, saved ${ms(savedMs)} ms, faster ${fasterPairs}/${pairs.length}`,
      )
    }
  }
  return lines.join('\n') + '\n'
}

if (import.meta.main) {
  const url = process.env.PITCH_URL
  if (!url) throw Error('Run via npm run profile')
  const { browserRun } = await import('./views.mjs')
  let report
  await browserRun(
    1728,
    1080,
    async (tools) => {
      report = await profile(tools)
    },
    url,
    2,
    installProfile,
  )
  const out = process.env.EVIDENCE ?? '.work/profile'
  const text = describe(report)
  const json = JSON.stringify(report, (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v), 2)
  await mkdir(out, { recursive: true })
  await writeFile(`${out}/profile.json`, json + '\n')
  await writeFile(`${out}/profile.txt`, text)
  console.log(text, `Reports: ${out}/profile.{json,txt}`)
}
