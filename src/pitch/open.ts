import { Vector3 } from 'three'
import { Granite, Stone } from '../features/rock'
import { Climb, step } from '../features/climbing'
import { CameraRig } from '../features/camera'
import { Input, bindCharacter, bindGrowth, bindOutfit, bindTeam, pitchChoice } from '../features/controls'
import { Daylight, Valley } from '../features/scenery'
import { Belay, lowerStation, ReturnStrand } from '../features/rope'
import { loadHand } from '../features/climber'
import { RopeTeam, type Snapshot } from '../features/partners'
import { Protection, type CamSite } from '../features/protection'
import { Foley } from '../features/sound'
import { Avatar, type LocalView } from './avatar'

const canvas = document.querySelector('canvas')!
const loading = document.querySelector<HTMLElement>('#loading')!
const inspectCam = (s: CamSite) => ({
  slot: s.slot,
  clipped: s.clipped,
  point: s.point.toArray(),
  clip: s.clip.toArray(),
})
function failure(error: unknown) {
  console.error(error)
  loading.classList.remove('ready')
  loading.lastElementChild!.textContent = 'Unable to load the pitch. Enable WebGL 2 and reload to try again.'
}

async function openPitch() {
  const face = pitchChoice().wall
  const granite = Granite.load(face)
  const day = new Daylight(canvas)
  const scans = Stone.loadScans(face)
  const hand = loadHand()
  const valley = new Valley(day.clock)
  const wall = await granite
  const master = lowerStation(wall.height)
  const sound = new Foley()
  const stone = new Stone(wall, scans)
  const belay = new Belay(wall.height, master)
  const game = new Climb(wall, belay, (name, at, strength, i, quality) => {
    sound.play(name, at, strength)
    if (quality && i !== undefined) input.placed(i, quality)
    if (name === 'hand') stone.deposit(at)
    if (name === 'hand' || name === 'slip' || name === 'foot')
      stone.puff(at, strength * (i !== undefined && i > 1 ? 0.41 : 1), name === 'slip')
  })
  const gear = new Protection(game, belay)
  const rig = new CameraRig(wall, game.pose)
  const p = game.pose
  const chosen = bindCharacter()
  const player = hand.then(async (model) => {
    const avatar = new Avatar(wall.height, model, false)
    const { character } = chosen
    for (const look of [character === 'man' ? 'woman' : 'man', character] as const) {
      avatar.setCharacter(look)
      await day.prepare(avatar.group, rig.camera)
    }
    return avatar
  })
  const [model, green] = await Promise.all([hand, player, stone.ready, valley.ready])
  day.scene.add(valley.group, stone.group, belay.group, green.group)
  const team = new RopeTeam()
  let rust: Avatar | undefined, strand: ReturnStrand | undefined
  let local = green,
    other: Avatar | undefined
  let guest = false,
    remote: Snapshot | null = null
  const snapshot = (): Snapshot => ({
    pose: p,
    character: chosen.character,
    load: belay.ownLoad,
    resting: game.status === 'resting',
    sites: gear.sites,
    line: belay.line(),
  })

  let last = 0,
    accumulator = 0,
    previous = 0
  const input = new Input(canvas, game, rig, sound, reset, day.clock)
  const view: LocalView = { firstPerson: false, outlineMask: 0, outfit: bindOutfit(), openings: [] }
  bindGrowth(stone)
  input.onGear = (action, hand) => gear.act(action, hand)
  function reset() {
    gear.reset()
    guest = team.seat === 1
    game.reset(guest, pitchChoice().start)
    rig.reset(p)
    stone.reset(p)
    accumulator = previous = last = 0
  }
  reset()
  bindTeam(team, (message, duration) => input.notify(message, duration))
  window.addEventListener('resize', () => {
    day.resize()
    rig.resize()

    if (input.paused) day.draw(rig.camera, rig.wallFocus)
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    failure(new Error('WebGL context lost'))
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())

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
            minutes: day.clock.minutes,
            sun: day.clock.direction.toArray(),
            status: game.status,
            needsReset: game.needsReset,
            pitons: belay.pitons.map((point) => point.toArray()),
            relaxing: game.relaxing,
            moves: game.moves,
            falls: game.falls,
            first: rig.firstPerson,
            free: rig.free,
            wallFocus: rig.wallFocus,
            paused: input.paused,
            character: local.character,
            hip: p.pelvis.toArray(),
            head: p.head.toArray(),
            neck: p.neck.toArray(),
            chest: p.chest.toArray(),
            breathRate: p.breathRate,
            panic: p.panic,
            velocity: game.velocity.toArray(),
            selected: input.steering.selected,
            live: input.steering.live,
            scoping: rig.scoping,
            com: game.body.com.toArray(),
            tension: belay.tension,
            ownLoad: belay.ownLoad,
            partnerLoad: belay.partnerLoad,
            tie: p.tie.toArray(),
            line: belay.line().map((v) => v.toArray()),
            gear: gear.sites.map(inspectCam),
            team: { state: team.state, seat: team.seat },
            remote: remote && {
              character: other?.character,
              hip: remote.pose.pelvis.toArray(),
              tie: remote.pose.tie.toArray(),
              resting: remote.resting,
              gear: remote.sites.map(inspectCam),
              line: remote.line.map((v) => v.toArray()),
              limbs: remote.pose.limbs.map((c) => ({ on: c.contact, tip: c.tip.toArray(), cam: c.cam })),
            },
            eye: rig.camera.position.toArray(),
            direction: rig.camera.getWorldDirection(new Vector3()).toArray(),
            limbs: p.limbs.map((c, i) => ({
              on: c.contact,
              grip: c.grip,
              load: c.load,
              fatigue: c.fatigue,
              strain: c.strain,
              cam: c.cam,
              touching: !!game.supports[i].touch,
              purchase: game.supports[i].touch?.purchase ?? 0,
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

    const dt = Math.min(0.09, elapsed)
    input.poll(dt)
    if (team.seat === 1 && !guest) input.reset()
    if (team.seat === 0) guest = false
    remote = team.advance(dt)
    rig.partner = remote?.pose.pelvis ?? null
    belay.partnerLoad = remote?.load ?? 0
    gear.occupied = remote?.sites.map((s) => s.point) ?? []
    if (input.paused && !view.outlineMask && !view.openings.length && !remote && !strand?.visible) {
      accumulator = 0
      team.publish(now, snapshot, true)
      requestAnimationFrame(frame)
      return
    }
    accumulator = input.paused ? 0 : accumulator + dt
    while (accumulator >= step) {
      input.step(step)
      if (!rig.free) game.tick()
      accumulator -= step
    }
    const t = game.time
    const wind = day.update(t, p.pelvis, rig.free ? 0 : p.panic)
    rig.update(p, dt)
    if ((guest || remote) && !rust) {
      rust = new Avatar(wall.height, model, true)
      strand = new ReturnStrand(wall.height, master, belay.pitons)
      day.scene.add(rust.group, strand)
    }
    green.group.visible = !guest || !!remote
    if (rust) rust.group.visible = guest || !!remote
    if (strand) strand.visible = !!remote
    local = guest ? rust! : green
    other = guest ? green : rust
    view.firstPerson = rig.firstPerson
    view.outlineMask = input.outlineMask
    view.openings = gear.openCracks()
    local.update(p, gear.sites, t, dt, chosen.character, view)
    if (remote && other && strand) {
      other.update(remote.pose, remote.sites, t, dt, remote.character)
      strand.draw(
        remote.pose.tie,
        remote.line,
        remote.sites.filter((s) => s.clipped).map((s) => s.clip),
      )
    }
    belay.draw(p.tie)
    team.publish(now, snapshot, input.paused || rig.free)
    valley.update(t, wind)
    stone.update(
      p,
      dt,
      wind,
      local.climber.pads,
      view.openings,
      remote && other ? { pose: remote.pose, pads: other.climber.pads } : undefined,
    )
    sound.update(rig.camera, p, dt, wind, belay.tension)
    input.draw()
    day.draw(rig.camera, rig.wallFocus)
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

export function start() {
  openPitch().catch(failure)
}
