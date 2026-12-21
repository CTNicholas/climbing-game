import type { Vector3 } from 'three'
import type { Climb } from '../climbing'
import type { Belay } from '../rope'
import type { CamSite } from './hardware'
import { findCrack, nearHand } from './fit'

export type GearAction = 'place' | 'clean' | 'rest'
const success = (message: string) => ({ ok: true, message })
const reject = (message: string) => ({ ok: false, message })
const slots = [0, 1, 2, 3, 4]

export class Protection {
  readonly sites: CamSite[] = []
  occupied: readonly Vector3[] = []

  constructor(
    private game: Climb,
    private belay: Belay,
  ) {}

  reset() {
    this.sites.length = 0
    this.belay.route([], this.game.pose.tie)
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

  act(action: GearAction) {
    const { game, sites } = this
    if (action === 'rest') return this.rest()
    if (game.status === 'resting') return reject('Stand back up before handling gear')
    if (game.status !== 'climbing' || game.pose.falling) return reject('Regain the wall first')
    const moving = game.moving
    const gesture = moving === null ? null : game.movements[moving]
    if (
      moving !== null &&
      (moving > 1 || (gesture?.commit && !gesture.handling) || gesture?.action === 'shake')
    )
      return reject('Finish the move first')
    const [left, right] = game.pose.limbs
    const hand = moving === 0 || moving === 1 ? moving : !left.contact ? 0 : !right.contact ? 1 : undefined
    const target = gesture?.action === 'reach' ? gesture.target?.point : undefined
    if (gesture?.action === 'reach' && !target) return reject('Aim for a crack within reach')
    if (
      !game.pose.limbs.slice(2).some((c) => c.contact) ||
      (hand !== undefined && !game.pose.limbs[1 - hand].contact)
    )
      return reject('Keep a hand and a foot on the wall')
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
    const slot = slots.find((id) => !sites.some((s) => s.slot === id))
    if (slot === undefined) return reject('No cams left on the rack')
    const blocked = [...this.occupied, ...sites.map((s) => s.point)]
    const fit = findCrack(game.wall.height, game.pose, blocked, hand, target)
    if (!fit) return reject('Find an open crack within reach')
    sites.push({ slot, point: fit.point, clip: fit.clip, clipped: false, horizontal: fit.horizontal })
    game.handle(fit.hand, fit.point)
    game.cue('gear', fit.point, 0.8)
    return success('Cam placed')
  }
}
