import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { Granite } from '../src/features/rock'

// Load the shipped relief, not a flat stand-in or a list of good anchors.
export const rock = new Granite(readFileSync(new URL('../public/stone/shear.bin', import.meta.url)))
export const station = new Vector3(0.94, 4.81, rock.height(0.94, 4.81) + 0.248)
