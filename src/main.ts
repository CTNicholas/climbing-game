import { DefaultLoadingManager, Vector3 } from 'three'
import { Granite } from './features/rock'
import { Climb, step } from './features/climbing'
import { CameraRig } from './features/camera'
import { Input } from './features/controls'
import { Stone } from './features/rock'
import { Daylight } from './features/scenery'
import { Belay } from './features/rope'
import { Valley } from './features/scenery'
import { Wardrobe } from './features/climber'
import { Alpinist } from './features/climber'
import { loadHand } from './features/climber'
import { Rack } from './features/protection'
import { Foley } from './features/sound'

const canvas = document.querySelector('canvas')!
const loading = document.querySelector<HTMLElement>('#loading')!
function failure(error: unknown) {
  console.error(error)
  loading.classList.remove('ready')
  loading.lastElementChild!.textContent = 'Unable to load the pitch. Enable WebGL 2 and reload to try again.'
}

async function openPitch() {
  const tile = fetch(`${import.meta.env.BASE_URL}stone/shear.bin`).then(async (response) => {
    if (!response.ok) throw new Error(`Granite displacement: HTTP ${response.status}`)
    return new Uint8Array(await response.arrayBuffer())
  })
  const day = new Daylight(canvas)
  const wall = new Granite(await tile)
  const master = new Vector3(0.94, 4.81, wall.height(0.94, 4.81) + 0.248)
  const sound = new Foley()
  const loaded = new Promise<void>((resolve, reject) => {
    DefaultLoadingManager.onLoad = resolve
    DefaultLoadingManager.onError = (path) => reject(new Error(`Missing local asset: ${path}`))
  })
  const stone = new Stone(wall),
    valley = new Valley()
  const belay = new Belay(wall.height, master)
  const clothes = new Wardrobe(),
    rack = new Rack()
  const game = new Climb(wall, belay, (name, at, strength, i) => {
    sound.play(name, at, strength)
    if (name === 'hand') stone.deposit(at)
    if (name === 'hand' || name === 'slip' || name === 'foot')
      stone.puff(at, strength * (i !== undefined && i > 1 ? 0.41 : 1))
  })
  const rig = new CameraRig(wall, game.pose)
  const p = game.pose
  const [model] = await Promise.all([loadHand(), loaded, valley.ready])
  const climber = new Alpinist(wall.height, model)
  day.scene.add(valley.group, stone.group, belay.group, clothes.group, climber.group, rack.group)

  let last = 0,
    accumulator = 0,
    previous = 0
  const input = new Input(canvas, game, rig, sound, reset)
  function reset() {
    game.reset()
    rig.reset(p)
    stone.reset(p)
    accumulator = previous = last = 0
  }
  reset()
  window.addEventListener('resize', () => {
    day.resize()
    rig.resize()
    // Resizing discards the WebGL back buffer, even while the clock is paused.
    if (input.paused) day.draw(rig.camera)
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    failure(new Error('WebGL context lost'))
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())

  // Opt-in, read-only telemetry for the external input harness. It has no
  // movement, clock, camera, contact or success overrides.
  const inspect = new URLSearchParams(location.search).has('inspect')
  const timings: number[] = []
  if (inspect) {
    Object.assign(window, {
      pitch: {
        project(x: number, y: number) {
          return rig.project(new Vector3(x, y, wall.height(x, y))).toArray()
        },
        read() {
          return {
            time: game.time,
            status: game.status,
            moves: game.moves,
            falls: game.falls,
            first: rig.firstPerson,
            paused: input.paused,
            hip: p.pelvis.toArray(),
            velocity: game.velocity.toArray(),
            selected: input.steering.selected,
            live: input.steering.live,
            scoping: rig.scoping,
            com: game.body.com.toArray(),
            tension: belay.tension,
            eye: rig.camera.position.toArray(),
            limbs: p.limbs.map((c, i) => ({
              on: c.contact,
              grip: c.grip,
              load: c.load,
              fatigue: c.fatigue,
              tip: c.tip.toArray(),
              pixel: rig.project(c.tip.clone().lerp(c.end, 0.3)).toArray(),
              root: c.root.toArray(),
              bend: c.bend.toArray(),
              end: c.end.toArray(),
              moving: !!game.movements[i],
              aim: game.movements[i]?.target?.point.toArray(),
            })),
            viewport: [innerWidth, innerHeight],
            size: [canvas.width, canvas.height],
            calls: day.renderer.info.render.calls,
            triangles: day.renderer.info.render.triangles,
            frames: timings.slice(-240),
          }
        },
      },
    })
  }

  let lowFrames = 0,
    started = false
  function frame(now: number) {
    const elapsed = last ? (now - last) / 1000 : 0
    last = now
    // Avoid propelling the climber through the wall after a tab switch.
    const dt = Math.min(0.09, elapsed)
    input.poll(dt)
    if (input.paused) {
      accumulator = 0
      requestAnimationFrame(frame)
      return
    }
    accumulator += dt
    while (accumulator >= step) {
      input.step(step)
      game.tick()
      accumulator -= step
    }
    const t = game.time
    const wind = day.update(t, p.pelvis)
    rig.update(p, dt)
    climber.update(p, t, dt, rig.firstPerson)
    clothes.update(p, t, climber.forearmAxes)
    rack.update(p, t, dt)
    belay.draw()
    valley.update(t, wind)
    stone.update(p, dt, wind, climber.pads)
    sound.update(rig.camera, p, dt, wind, belay.tension)
    input.draw()
    day.draw(rig.camera)
    if (!started) {
      loading.classList.add('ready')
      started = true
      last = 0
    }
    if (elapsed > 0 && previous > 0) {
      if (inspect) {
        if (timings.length > 480) timings.splice(0, 240)
        timings.push(elapsed * 1000)
      }
      lowFrames = Math.max(0, lowFrames + (elapsed > 0.03 ? 1 : -1))
      if (lowFrames > 65) {
        day.reduce()
        lowFrames = 0
      }
    }
    previous = now
    requestAnimationFrame(frame)
  }
  frame(performance.now())
}

openPitch().catch(failure)
