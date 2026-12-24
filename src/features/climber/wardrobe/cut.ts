import { MathUtils } from 'three'
import type { Loft, Station } from './loft'

const { smoothstep } = MathUtils

function cut(cloth: Loft, pattern: (row: Station) => Station) {
  const regular = cloth.rows.slice()
  const fitted = regular.map(pattern)
  return (slim: boolean) => {
    const rows = slim ? fitted : regular
    for (let i = 0; i < rows.length; i++) cloth.rows[i] = rows[i]
  }
}

function jumper([y, w, d, shade]: Station): Station {
  const hem = smoothstep(y, 0.123, 0.189)
  const waist = hem * (1 - smoothstep(y, 0.235, 0.36))
  const collar = smoothstep(y, 0.46, 0.526)
  const width = w - 0.016 * hem - 0.013 * waist + 0.009 * collar
  const depth = d - 0.009 * hem - 0.009 * waist + 0.004 * collar
  const rise = y - 0.012 * smoothstep(y, 0.523, 0.565)
  return [rise, width, depth, shade]
}

function sleeve([v, w, d, shade]: Station): Station {
  const ease = 0.855 + 0.145 * smoothstep(v, 0.67, 0.965)
  return [v, w * ease, d * ease, shade]
}

function trouser([v, w, d, shade]: Station): Station {
  const taper = smoothstep(v, 0.245, 0.48) * (1 - smoothstep(v, 0.8, 0.945))
  return [v, w - 0.005 * taper, d - 0.004 * taper, shade]
}

export function tailoring(body: Loft, sleeves: Loft, arms: Loft, legs: Loft) {
  const panels = [cut(body, jumper), cut(sleeves, sleeve), cut(arms, sleeve), cut(legs, trouser)]
  return (fitted: boolean) => {
    for (const select of panels) select(fitted)
  }
}
