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

export function sundial() {
  return new Granite(shear, readFileSync(new URL('../public/stone/sundial.bin', import.meta.url)), 'sundial')
}

export function needleGate() {
  return new Granite(shear, readFileSync(new URL('../public/stone/needle.bin', import.meta.url)), 'needle')
}

export function switchback() {
  return new Granite(
    shear,
    readFileSync(new URL('../public/stone/switchback.bin', import.meta.url)),
    'switchback',
  )
}

export function glass() {
  return new Granite(shear, readFileSync(new URL('../public/stone/glass.bin', import.meta.url)), 'glass')
}

export function book() {
  return new Granite(shear, readFileSync(new URL('../public/stone/book.bin', import.meta.url)), 'book')
}

export function seam() {
  return new Granite(shear, readFileSync(new URL('../public/stone/seam.bin', import.meta.url)), 'seam')
}

export const hardPitches = [sundial, needleGate, switchback, glass, book, seam]
export const allPitches = [() => rock, splitPillar, copperRift, ...hardPitches]
