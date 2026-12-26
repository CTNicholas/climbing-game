import { Vector3 } from 'three'
import { side, type Limb } from '../../core/rig'
import type { Contact } from '../rock'
import { reach } from './anatomy'
import type { Climb } from './climb'
import { holdQuality } from './support'

const ankle = new Vector3()

export function occupiedToe(game: Climb, i: Limb, aim: Contact) {
  if (i < 2 || game.status !== 'climbing') return null
  const hold = game.supports[5 - i].patch
  if (!hold || hold.point.distanceToSquared(aim.point) > 0.098 ** 2) return null
  return hold
}

function alongside(game: Climb, i: Limb, hold: Contact) {
  const { x, y, z } = hold.point
  for (const direction of [side(i), -side(i)]) {
    let best: Contact | null = null
    let cost = Infinity
    for (const width of [0.135, 0.121, 0.15, 0.17]) {
      const u = x + direction * width
      if (Math.abs(u) > 1.78) continue
      for (const rise of [0, -0.015, 0.015, -0.03, 0.03, -0.045, -0.06]) {
        const v = y + rise
        const at = game.wall.contact(u, v, true)
        const depth = Math.abs(at.point.z - z)
        if (depth > 0.075 || game.body.stride.blocks(i, u, v, at.point.z)) continue
        if (holdQuality(i, at) === 'poor' && hold.grip !== 'smear') continue
        const score = Math.abs(width - 0.135) + Math.abs(rise) + depth * 0.5 - 0.05 * at.purchase
        if (score < cost) {
          best = at
          cost = score
        }
      }
    }
    if (best) return best
  }
  return null
}

export function matchFoot(game: Climb, i: Limb, aim: Contact) {
  const hold = occupiedToe(game, i, aim)
  const move = game.movements[i]
  if (!hold || !move || move.hovering || move.action !== 'reach') return false
  const match = alongside(game, i, hold)
  if (match) {
    move.target = match
    move.matching = true
    return true
  }
  if (!game.pose.limbs[0].contact && !game.pose.limbs[1].contact) return false
  const { x, y, z } = hold.point
  const approach = game.wall.contact(x + side(i) * 0.135, y, true)
  approach.point.z = Math.max(approach.point.z + 0.025, z + 0.045)
  move.target = approach
  move.exchange = hold
  move.matching = true
  return true
}

export function canSwitch(game: Climb, i: Limb, hold: Contact) {
  const leg = game.pose.limbs[i]
  const length = game.body.joint(i, hold.point, ankle).distanceTo(leg.root)
  return (
    length >= 0.29 &&
    length <= reach[i] &&
    (game.pose.limbs[0].contact || game.pose.limbs[1].contact) &&
    game.body.toeX(i, hold.point.x) === hold.point.x
  )
}
