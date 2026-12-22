import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { Granite } from '../src/features/rock'

// Load the shipped relief, not a flat stand-in or a list of good anchors.
const shear = readFileSync(new URL('../public/stone/shear.bin', import.meta.url))
export const rock = new Granite(shear)
export const station = stationFor(rock)

export function stationFor(wall: Granite) {
  return new Vector3(0.94, 4.81, wall.height(0.94, 4.81) + 0.248)
}

export function splitPillar() {
  return new Granite(shear, readFileSync(new URL('../public/stone/pillar.bin', import.meta.url)))
}

export function copperRift() {
  return new Granite(shear, readFileSync(new URL('../public/stone/rift.bin', import.meta.url)), 'rift')
}
