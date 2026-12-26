import type { Vector3 } from 'three'
import type { Climb } from '../climbing'
import type { Belay } from '../rope'
import type { CamSite } from './hardware'
import { CrackSurvey, findCrack, nearHand } from './fit'
import { rackHooks } from './rack'

export type GearAction = 'place' | 'clean' | 'rest'
const success = (message: string) => ({ ok: true, message })
const reject = (message: string) => ({ ok: false, message })
const slots = rackHooks.map((_, i) => i)
const none: readonly Vector3[] = []

export class Protection {
  readonly sites: CamSite[] = []
  occupied: readonly Vector3[] = []
  private readonly survey = new CrackSurvey()

  constructor(
    private game: Climb,
    private belay: Belay,
  ) {}

  reset() {
    this.sites.length = 0
    this.belay.route([], this.game.pose.tie)
  }

  private get blocked() {
    return this.sites.length ? [...this.occupied, ...this.sites.map((s) => s.point)] : this.occupied
  }

  private supported(hand?: 0 | 1) {
    const { limbs } = this.game.pose
    return (limbs[2].contact || limbs[3].contact) && (hand === undefined || limbs[1 - hand].contact)
  }

  openCracks(): readonly Vector3[] {
    const { game } = this
    const draw = game.drawing
    if (
      !draw ||
      draw.passing ||
      game.status !== 'climbing' ||
      game.pose.falling ||
      !this.supported(draw.hand)
    )
      return none
    const arm = game.pose.limbs[draw.hand]
    this.survey.scan(game.wall.height, arm.root, game.movements[draw.hand]!.age)
    return arm.cam === null ? none : this.survey.open(arm.root, this.blocked)
  }

  private route() {
    this.belay.route(
      this.sites.filter((s) => s.clipped).map((s) => s.clip),
      this.game.pose.tie,
    )
  }

  private rest() {
    const game = this.game
    if (game.status === 'resting') return game.stand() ? success('Back to the wall') : reject('Reaching back')
    const high = this.sites.filter((s) => s.clipped).at(-1)
    if (!high) return reject('Clip the rope to a cam first')
    if (high.clip.y < game.pose.tie.y + 0.18) return reject('Clip higher than your harness to rest')
    if (!game.sit(high.clip)) return reject('Steady both hands and feet first')
    game.cue('gear', high.clip, 0.55)
    return success('Resting on the rope')
  }

  act(action: GearAction, preferred?: 0 | 1) {
    const { game, sites } = this
    const draw = game.drawing
    const moving = game.moving
    const gesture = moving === null ? null : game.movements[moving]
    if (gesture?.action === 'clip') return reject('Clipping the piton')
    if (draw?.passing) return reject('Finish passing the cam first')
    if (draw && action !== 'place') return reject('Place the cam or cancel first')
    if (action === 'rest') return this.rest()
    if (game.status === 'resting') return reject('Stand back up before handling gear')
    if (game.status !== 'climbing' || game.pose.falling) return reject('Regain the wall first')
    if (action === 'place' && game.clipPiton()) return success('Clipping the piton')
    if (
      moving !== null &&
      (moving > 1 || (gesture?.commit && !gesture.handling) || gesture?.action === 'shake')
    )
      return reject('Finish the move first')
    const [left, right] = game.pose.limbs
    const hand = moving === 0 || moving === 1 ? moving : !left.contact ? 0 : !right.contact ? 1 : preferred
    const target = gesture?.action === 'reach' ? gesture.target?.point : undefined
    if (gesture?.action === 'reach' && !target) return reject('Aim for a crack within reach')
    if (!this.supported(hand)) return reject('Keep a hand and a foot on the wall')
    const blocked = this.blocked
    if (draw) {
      const i = draw.hand
      const arm = game.pose.limbs[i]
      if (
        !target ||
        arm.cam === null ||
        gesture!.age < 0.82 ||
        Math.hypot(arm.tip.x - target.x, arm.tip.y + 0.035 - target.y) > 0.105
      )
        return reject('Bring the cam up to a crack')
      const fit = findCrack(game.wall.height, game.pose, blocked, i, target)
      if (!fit) return reject('Find an open crack within reach')
      sites.push({
        slot: draw.slot,
        point: fit.point,
        clip: fit.clip,
        clipped: false,
        horizontal: fit.horizontal,
      })
      game.handle(i, fit.point)
      game.cue('gear', fit.point, 0.8)
      return success('Cam placed')
    }
    const clean = action === 'clean'
    const nearby = sites
      .filter((s) => clean || !s.clipped)
      .map((s) => {
        const at = clean ? s.point : s.clip
        const i = nearHand(game.pose, at, hand)
        const distance = target
          ? Math.min(target.distanceTo(s.point), target.distanceTo(s.clip))
          : at.distanceTo(game.pose.tie)
        return { s, i, at, distance }
      })
      .filter(({ i, distance }) => i !== null && (!target || distance < 0.19))
      .sort((a, b) => a.distance - b.distance)[0]
    if (nearby) {
      const { s, i, at } = nearby
      if (s.clipped && this.belay.tension > 85) return reject('That cam is loaded')
      sites.splice(sites.indexOf(s), 1)
      if (!clean) {
        s.clipped = true
        sites.push(s)
      }
      if (s.clipped) this.route()
      game.handle(i!, at)
      game.cue('gear', at, clean ? 0.69 : 1)
      if (clean) return success('Cam back on the rack')
      return success(s.clip.y >= game.pose.tie.y + 0.18 ? 'Rope clipped' : 'Rope clipped · too low to rest')
    }
    if (clean) return reject('No cam within reach')
    if (gesture && gesture.action !== 'reach') return reject('Finish the move first')
    const free = slots.filter((id) => !sites.some((s) => s.slot === id))
    if (!free.length) return reject('No cams left on the rack')
    const suggestion = target ? null : findCrack(game.wall.height, game.pose, blocked, hand)
    const i = hand ?? suggestion?.hand ?? 1
    const slot = free.find((id) => rackHooks[id].x > 0 === !!i) ?? free[0]
    const at = target ?? suggestion?.point ?? game.pose.limbs[i].tip
    game.drawCam(i, slot, rackHooks[slot], game.wall.contact(at.x, at.y, false))
    return success('Cam in hand')
  }
}
