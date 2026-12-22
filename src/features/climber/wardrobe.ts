import * as T from 'three'
import type { Chain, Pose } from '../../core/rig'
import { Loft } from './wardrobe/loft'
import { teamKit, topDye, trouserDye, type Outfit } from './wardrobe/outfits'
import { weave } from './wardrobe/weave'
import { smoothYoke } from './wardrobe/yoke'
import { Shoes } from './wardrobe/shoes'
import { Cuffs } from './wardrobe/cuffs'

const V = T.Vector3
const ramp = (x: number, low: number, high: number) => T.MathUtils.smoothstep(x, low, high)
const centre = new V(),
  target = new V(),
  point = new V(),
  axis = new V(),
  cross = new V()
const up = new V(),
  down = new V(),
  radial = new V(),
  outward = new V(),
  frame = new T.Quaternion()
const yoke = [new V(), new V()]
const seamX = new V(),
  seamY = new V(),
  cap = new V()

function trunk(cloth: Loft, p: Pose, wind: number, seat: boolean) {
  if (!seat)
    for (let i = 0; i < 2; i++) {
      target
        .set(i ? 0.183 : -0.183, 0.04, -0.005)
        .applyQuaternion(p.chestQ)
        .add(p.chest)
      yoke[i].subVectors(p.limbs[i].root, target)
    }
  for (let i = 0; i < cloth.rows.length; i++) {
    const [y, width, depth] = cloth.rows[i]
    const chest = ramp(y, 0.106, 0.425)
    const neck = ramp(y, 0.46, 0.545)
    const bag = ramp(y, 0.11, 0.155) * (1 - ramp(y, 0.255, 0.38))
    const air = p.breath * ramp(y, 0.16, 0.34) * (1 - ramp(y, 0.434, 0.516))
    const shoulder = ramp(y, 0.225, 0.45) * (1 - ramp(y, 0.48, 0.537))
    const blade = ramp(y, 0.245, 0.36) * (1 - ramp(y, 0.382, 0.493))
    const chestPanel = ramp(y, 0.21, 0.34) * (1 - ramp(y, 0.445, 0.517))
    const seatCurve = 1 - ramp(y, -0.048, 0.06)
    const taper = seat ? ramp(y, -0.109, -0.09) : ramp(y, 0.11, 0.142) * (1 - ramp(y, 0.51, 0.534))
    frame.slerpQuaternions(p.pelvisQ, p.chestQ, chest)
    axis.set(1, 0, 0).applyQuaternion(frame)
    cross.set(0, 0, -1).applyQuaternion(frame)
    centre.set(0, y, 0).applyQuaternion(p.pelvisQ).add(p.pelvis)
    target
      .set(0, y - 0.425, 0)
      .applyQuaternion(p.chestQ)
      .add(p.chest)
    centre.lerp(target, chest)
    target
      .set(0, y - 0.55, 0)
      .applyQuaternion(p.chestQ)
      .add(p.neck)
    centre.lerp(target, neck)
    centre.addScaledVector(axis, wind * bag * 0.0024)
    for (let j = 0; j < cloth.stride; j++) {
      const id = i * cloth.stride + j,
        x = cloth.cos[j],
        z = cloth.sin[j]
      let r = cloth.drape[id]
      if (seat) {
        const glute = seatCurve * Math.max(0, -z)
        r += glute * (0.025 * Math.min(1, Math.abs(x) * 4.4) - 0.011)
      } else {
        r += chestPanel * (0.039 * x * x * z * z - 0.005 * Math.max(0, 0.94 - Math.abs(x) * 4))
        if (z < 0) {
          const ridge = Math.abs(x) - 0.49 - 0.95 * (y - 0.35)
          r += blade * (0.011 / (1 + 36 * ridge * ridge) - 0.004 / (1 + 48 * x * x))
        } else r += air * z * z * 0.00155
        r += bag * (wind * x * 0.0017 + x * z * 0.004)
      }
      r *= taper
      point
        .copy(centre)
        .addScaledVector(axis, x * (width + r))
        .addScaledVector(cross, z * (depth + r))
      if (!seat) point.addScaledVector(yoke[x < 0 ? 0 : 1], shoulder * ramp(Math.abs(x), 0.08, 0.96))
      cloth.points.setXYZ(id, point.x, point.y, point.z)
    }
  }
  cloth.finish(p.pelvis)
}

function limb(
  cloth: Loft,
  chain: Chain,
  side: number,
  rotation: T.Quaternion,
  wind: number,
  chest?: T.Vector3,
  trim = 0.062,
  fullness = 1,
) {
  const arm = !!chest
  const l1 = up.subVectors(chain.bend, chain.root).length()
  const l2 = down.subVectors(chain.end, chain.bend).length()
  up.normalize()
  down.normalize()
  const joint = arm ? 0.042 : 0.056
  const start = arm ? l1 : l1 + 0.035
  const end = l2 - trim
  const dot = up.dot(down)
  const inv = 1 / Math.max(0.035, 1 + dot)
  const cosHalf = Math.sqrt(Math.max(0, 0.5 * (1 + dot)))
  outward.set(side, 0, 0).applyQuaternion(rotation)
  target.set(0, arm ? 0 : -1, arm ? -1 : 0).applyQuaternion(rotation)
  frame.setFromUnitVectors(target, up)
  axis
    .set(arm ? side : -1, 0, 0)
    .applyQuaternion(rotation)
    .applyQuaternion(frame)
  cross.crossVectors(up, axis)
  const bendX = axis.dot(down),
    bendY = cross.dot(down)
  if (chest) {
    frame.setFromUnitVectors(up, outward)
    seamX.copy(axis).applyQuaternion(frame)
    seamY.copy(cross).applyQuaternion(frame)
    target
      .set(side * 0.094, -0.014, 0)
      .applyQuaternion(rotation)
      .add(chest)
    cap
      .set(side * 0.021, -0.025, 0.003)
      .applyQuaternion(rotation)
      .add(chain.root)
  }
  for (let i = 0; i < cloth.rows.length; i++) {
    const [v, width, depth] = cloth.rows[i]
    if (arm && v < 0.22) {
      const t = (v + 0.11) / 0.33,
        a = 1 - t
      const w0 = a * a * a,
        w1 = 3 * a * a * t,
        w2 = 3 * a * t * t,
        w3 = t * t * t
      centre
        .copy(target)
        .multiplyScalar(w0)
        .addScaledVector(cap, w1)
        .addScaledVector(chain.root, w2 + w3)
        .addScaledVector(outward, w2 * 0.008)
        .addScaledVector(up, w2 * 0.052 + w3 * 0.44 * l1)
      const hole = fullness * (0.071 * w0 + 0.11 * w1)
      const muscle = fullness * 0.077 * w2
      for (let j = 0; j < cloth.stride; j++) {
        const id = (side === 1 ? cloth.size : 0) + i * cloth.stride + j
        const x = cloth.cos[j],
          y = cloth.sin[j],
          r = muscle + cloth.drape[id]
        point
          .copy(centre)
          .addScaledVector(seamX, x * hole)
          .addScaledVector(seamY, y * hole)
          .addScaledVector(axis, x * (r + w3 * width))
          .addScaledVector(cross, y * (r + w3 * depth))
        cloth.points.setXYZ(id, point.x, point.y, point.z)
      }
      continue
    }
    const run = v < 0.5 ? start : end
    const d = (2 * v - 1) * run
    const t = T.MathUtils.clamp(0.5 + d / (2 * joint), 0, 1)
    const from = d < -joint ? -d : joint * (1 - t) ** 2
    const to = d > joint ? d : joint * t * t
    const bow = (2 * t * (1 - t) * cosHalf) / (1 + cosHalf)
    const tension = Math.min(1, (run - Math.abs(d)) / Math.max(0.01, run - joint))
    const slack = 0.71 * Math.max(0, run - joint)
    const seam = 1 - ramp(v, 0, 0.111)
    const loose = ramp(v, 0.11, 0.23) * (1 - ramp(v, 0.8, 0.9))
    const flex = 1 - ramp(Math.abs(d), 0.04, 0.21)
    const ripple = loose * wind * 0.0014 * Math.sin(19 * v)
    centre
      .copy(chain.bend)
      .addScaledVector(outward, -0.025 * seam)
      .addScaledVector(up, -from)
      .addScaledVector(down, to)
    if (arm) centre.y -= 0.0035 * loose * (1 - dot)
    for (let j = 0; j < cloth.stride; j++) {
      const id = (side === 1 ? cloth.size : 0) + i * cloth.stride + j
      const x = cloth.cos[j],
        y = cloth.sin[j]
      const pressure = x * bendX + y * bendY
      const r = cloth.drape[id] * (1 + 0.69 * pressure * flex) + y * ripple
      radial
        .copy(axis)
        .multiplyScalar(x * (width + r))
        .addScaledVector(cross, y * (depth + r))
      const shift = radial.dot(down) * inv
      const compress = Math.min(slack, Math.max(0, shift)) * tension
      const arc = Math.min(0, shift) * bow
      point
        .copy(centre)
        .add(radial)
        .addScaledVector(up, -t * shift - (1 - t) * compress - arc)
        .addScaledVector(down, -t * shift + t * compress + arc)
      cloth.points.setXYZ(id, point.x, point.y, point.z)
    }
  }
}

function ankle(skin: Loft, chain: Chain, side: number) {
  down.subVectors(chain.end, chain.bend).normalize()
  target.subVectors(chain.end, chain.tip)
  target.y = 0
  if (target.lengthSq() < 1e-6) target.set(0, 0, 1)
  target.normalize()
  for (let i = 0; i < skin.rows.length; i++) {
    const [v, width, depth] = skin.rows[i]
    const t = ramp(v, -0.052, 0.015)
    up.copy(down)
      .lerp(point.set(0, -1, 0), t)
      .normalize()
    frame.setFromUnitVectors(point, up)
    axis.set(target.z, 0, -target.x).applyQuaternion(frame)
    cross.crossVectors(up, axis)
    centre.copy(chain.end).addScaledVector(down, Math.min(v, 0))
    centre.y -= Math.max(v, 0)
    for (let j = 0; j < skin.stride; j++) {
      const id = (side === 1 ? skin.size : 0) + i * skin.stride + j
      point
        .copy(centre)
        .addScaledVector(axis, width * skin.cos[j])
        .addScaledVector(cross, depth * skin.sin[j])
      skin.points.setXYZ(id, point.x, point.y, point.z)
    }
  }
}

export class Wardrobe {
  readonly group = new T.Group()
  private readonly fabric = {
    body: weave('body'),
    sleeve: weave('sleeve'),
    seat: weave('seat'),
    leg: weave('leg'),
  }
  private top?: Outfit['top']
  private trousers?: Outfit['trousers']
  private readonly sweater: Loft
  private readonly sleeves: Loft
  private readonly cuffs: Cuffs

  private knitBody(guest: boolean) {
    return new Loft(
      this.group,
      guest ? 'Madder • stranded wool' : 'Fir • stranded wool',
      this.fabric.body.material,
      60,
      [
        [0.06, 0.147, 0.11, 0.4],
        [0.07, 0.158, 0.118, 0.58],
        [0.085, 0.159, 0.121, 0.64],
        [0.114, 0.159, 0.12, 0.64],
        [0.121, 0.161, 0.122, 0.65],
        [0.126, 0.166, 0.125, 0.59],
        [0.135, 0.176, 0.131, 0.86],
        [0.151, 0.18, 0.134],
        [0.173, 0.178, 0.131],
        [0.204, 0.171, 0.128],
        [0.247, 0.17, 0.126],
        [0.302, 0.179, 0.131],
        [0.365, 0.196, 0.136],
        [0.406, 0.202, 0.133],
        [0.432, 0.204, 0.126],
        [0.456, 0.203, 0.117],
        [0.476, 0.198, 0.109],
        [0.492, 0.186, 0.099],
        [0.505, 0.158, 0.089],
        [0.515, 0.12, 0.08],
        [0.52, 0.089, 0.077, 0.67],
        [0.524, 0.092, 0.081, 0.89],
        [0.534, 0.094, 0.081],
        [0.541, 0.09, 0.079],
        [0.557, 0.088, 0.078],
        [0.564, 0.085, 0.076],
        [0.568, 0.08, 0.072],
        [0.57, 0.046, 0.044, 0.38],
      ],
      0.007,
      [
        [0.148, 0.011, 0.008, 4.24, 0.019, 2],
        [0.17, 0.012, 0.008, 5.41, -0.02, 0.42],
        [0.186, 0.012, 0.006, 3.71, 0.038, 0.72],
        [0.214, 0.012, 0.006, 5.69, 0.043, 0.34],
        [0.227, 0.017, 0.006, 3.13, -0.065, 0.34],
        [0.263, 0.016, 0.004, 5.43, -0.091, 0.57],
        [0.31, 0.014, 0.004, 3.59, 0.11, 0.18],
        [0.326, 0.012, 0.005, 6.05, -0.078, 0.35],
        [0.351, 0.021, 0.003, 4.17, 0.13, 0.27],
        [0.39, 0.014, 0.0035, 5.77, 0.14, 0.15],
        [0.431, 0.012, 0.003, 3.64, -0.079, 0.22],
        [0.488, 0.014, 0.003, 4.89, 0.026, 1],
        [0.337, 0.018, 0.003, 4.08, 0.103, 0.28],
        [0.358, 0.015, 0.0033, 5.42, -0.084, 0.18],
        [0.45, 0.012, 0.0025, 3.68, -0.065, 0.16],
        [0.468, 0.011, 0.002, 5.88, 0.083, 0.18],
        [0.181, 0.014, 0.007, 1.36, -0.031, 1],
        [0.275, 0.015, 0.006, 1.97, -0.087, 0.46],
      ],
    )
  }

  private readonly arms = new Loft(
    this.group,
    'Arms',
    new T.MeshStandardMaterial({
      color: 0xb47c68,
      roughness: 0.67,
      vertexColors: true,
    }),
    24,
    [
      [-0.065, 0.018, 0.018],
      [0, 0.047, 0.046],
      [0.09, 0.057, 0.054],
      [0.18, 0.051, 0.048],
      [0.27, 0.045, 0.048],
      [0.39, 0.038, 0.037],
      [0.48, 0.034, 0.034],
      [0.52, 0.035, 0.036],
      [0.61, 0.041, 0.039],
      [0.69, 0.041, 0.038],
      [0.82, 0.036, 0.033],
      [0.91, 0.031, 0.028],
      [0.96, 0.026, 0.023],
      [1, 0.018, 0.016],
    ],
    0.022,
    [],
    2,
  )
  private knitSleeves() {
    return new Loft(
      this.group,
      'Set-in sleeves',
      this.fabric.sleeve.material,
      44,
      [
        [-0.11, 0.008, 0.008, 0.53],
        [-0.089, 0.039, 0.043, 0.72],
        [-0.061, 0.057, 0.064, 0.87],
        [-0.028, 0.071, 0.074],
        [0.021, 0.076, 0.078],
        [0.063, 0.075, 0.077],
        [0.104, 0.072, 0.074],
        [0.154, 0.067, 0.069],
        [0.216, 0.064, 0.066],
        [0.29, 0.061, 0.065],
        [0.36, 0.059, 0.062],
        [0.43, 0.056, 0.058],
        [0.483, 0.054, 0.055],
        [0.512, 0.055, 0.056],
        [0.57, 0.056, 0.057],
        [0.635, 0.057, 0.056],
        [0.717, 0.054, 0.053],
        [0.79, 0.052, 0.051],
        [0.84, 0.051, 0.049],
        [0.888, 0.054, 0.052],
        [0.915, 0.051, 0.05],
        [0.94, 0.052, 0.05],
        [0.954, 0.053, 0.051],
        [0.967, 0.052, 0.05],
        [0.982, 0.048, 0.046, 0.95],
        [0.991, 0.044, 0.042, 0.84],
        [1, 0.036, 0.035, 0.53],
      ],
      0.009,
      [
        [0.027, 0.018, 0.0026, 1.03, 0.06, 0.35],
        [0.07, 0.019, 0.0035, 3.32, 0.081, 0.34],
        [0.126, 0.014, 0.003, 2.93, 0.065, 0.34],
        [0.189, 0.023, 0.0026, 5.1, -0.098, 0.37],
        [0.11, 0.022, 0.0045, 4.61, 0.074, 0.48],
        [0.17, 0.02, 0.003, 2.7, -0.072, 0.61],
        [0.289, 0.024, 0.004, 1.32, 0.094, 0.32],
        [0.335, 0.02, 0.004, 5.49, -0.068, 0.33],
        [0.385, 0.021, 0.005, 3.81, -0.047, 0.83],
        [0.417, 0.016, 0.006, 0.49, 0.048, 1.5],
        [0.466, 0.019, 0.007, 1.43, -0.044, 2],
        [0.496, 0.015, 0.005, 4.84, 0.03, 1],
        [0.53, 0.023, 0.007, 0.22, 0.031, 1],
        [0.56, 0.017, 0.005, 2.9, -0.044, 0.65],
        [0.592, 0.015, 0.004, 5.2, 0.077, 0.73],
        [0.703, 0.016, 0.004, 0.65, -0.085, 0.5],
        [0.752, 0.02, 0.004, 2.88, 0.06, 0.91],
        [0.807, 0.017, 0.005, 5.89, 0.037, 2],
        [0.845, 0.016, 0.004, 2.79, -0.022, 2],
        [0.868, 0.022, 0.006, 5.18, 0.052, 0.7],
        [0.91, 0.021, 0.0064, 4.76, -0.026, 1.4],
        [0.941, 0.013, 0.0038, 1.84, 0.041, 0.4],
        [0.957, 0.022, 0.0034, 3.14, -0.016, 1.3],
      ],
      2,
    )
  }

  private readonly seat = new Loft(
    this.group,
    'Twill • seat',
    this.fabric.seat.material,
    44,
    [
      [-0.109, 0.0001, 0.0001, 0.4],
      [-0.103, 0.055, 0.062, 0.51],
      [-0.092, 0.101, 0.078, 0.67],
      [-0.073, 0.14, 0.108, 0.78],
      [-0.046, 0.163, 0.123],
      [-0.019, 0.175, 0.129],
      [0.006, 0.177, 0.127],
      [0.033, 0.173, 0.123],
      [0.062, 0.164, 0.12, 0.77],
      [0.087, 0.154, 0.116, 0.47],
      [0.107, 0.151, 0.113, 0.42],
    ],
    0.008,
    [
      [-0.041, 0.012, 0.004, 3.99, -0.043, 0.48],
      [-0.047, 0.011, 0.005, 5.78, 0.037, 0.33],
      [0.019, 0.013, 0.0045, 1.78, -0.044, 1.31],
    ],
  )

  private readonly legs = new Loft(
    this.group,
    'Twill • articulated legs',
    this.fabric.leg.material,
    36,
    [
      [0, 0.036, 0.05, 0.41],
      [0.032, 0.078, 0.083, 0.78],
      [0.076, 0.094, 0.1],
      [0.106, 0.097, 0.101],
      [0.146, 0.096, 0.098, 0.84],
      [0.169, 0.092, 0.094, 0.72],
      [0.186, 0.091, 0.092, 0.68],
      [0.206, 0.093, 0.095, 0.91],
      [0.233, 0.093, 0.096],
      [0.293, 0.087, 0.09],
      [0.345, 0.078, 0.083],
      [0.411, 0.071, 0.076],
      [0.467, 0.067, 0.073],
      [0.495, 0.067, 0.072],
      [0.54, 0.066, 0.071],
      [0.598, 0.066, 0.069],
      [0.662, 0.066, 0.071],
      [0.711, 0.064, 0.07],
      [0.78, 0.057, 0.065],
      [0.85, 0.053, 0.056],
      [0.915, 0.051, 0.053],
      [0.938, 0.053, 0.053],
      [0.945, 0.049, 0.05, 0.74],
      [0.951, 0.051, 0.052],
      [0.985, 0.05, 0.05],
      [0.995, 0.049, 0.049],
      [1, 0.028, 0.029, 0.46],
    ],
    0.01,
    [
      [0.091, 0.014, 0.006, 3.83, 0.046, 0.63],
      [0.121, 0.021, 0.004, 1.21, -0.031, 0.26],
      [0.241, 0.014, 0.005, 1.25, -0.042, 0.82],
      [0.269, 0.019, 0.005, 5.73, 0.057, 0.52],
      [0.315, 0.013, 0.003, 0.58, -0.075, 0.52],
      [0.388, 0.015, 0.004, 2.96, 0.064, 0.52],
      [0.409, 0.015, 0.005, 4.91, 0.032, 0.91],
      [0.447, 0.015, 0.007, 5.93, -0.054, 0.87],
      [0.492, 0.014, 0.005, 3.57, 0.034, 0.75],
      [0.531, 0.017, 0.007, 4.29, 0.05, 0.91],
      [0.556, 0.013, 0.007, 0.06, -0.036, 0.73],
      [0.61, 0.015, 0.004, 2.79, -0.074, 0.54],
      [0.715, 0.017, 0.003, 1.36, -0.078, 0.36],
      [0.796, 0.02, 0.003, 4.72, 0.056, 0.76],
      [0.849, 0.016, 0.005, 2.36, 0.061, 1],
      [0.884, 0.013, 0.004, 5.97, -0.037, 0.79],
      [0.927, 0.014, 0.005, 3.02, -0.032, 2],
    ],
    2,
  )

  private readonly ankles = new Loft(
    this.group,
    'Ankles',
    new T.MeshStandardMaterial({
      color: 0xb77957,
      roughness: 0.68,
      vertexColors: true,
    }),
    20,
    [
      [-0.11, 0.037, 0.041, 0.38],
      [-0.069, 0.035, 0.039, 0.58],
      [-0.052, 0.034, 0.038, 0.83],
      [-0.037, 0.032, 0.037],
      [-0.019, 0.032, 0.037],
      [-0.006, 0.035, 0.037],
      [0.004, 0.036, 0.036, 0.86],
      [0.013, 0.032, 0.034, 0.64],
      [0.042, 0.029, 0.03, 0.3],
    ],
    0.012,
    [],
    2,
  )
  private readonly shoes = new Shoes(this.group)

  constructor(private readonly guest = false) {
    this.group.name = 'Wardrobe'
    this.sweater = this.knitBody(guest)
    this.cuffs = new Cuffs(this.group)
    this.sleeves = this.knitSleeves()
    this.wear()
  }

  wear({ top, trousers }: Outfit = teamKit) {
    if (this.top !== top) {
      this.top = top
      const colour = topDye(top, this.guest)
      this.fabric.body.dye(colour)
      this.fabric.sleeve.dye(colour)
      this.cuffs.fabric.dye(colour)
    }
    if (this.trousers !== trousers) {
      this.trousers = trousers
      this.fabric.seat.dye(trouserDye[trousers])
      this.fabric.leg.dye(trouserDye[trousers])
    }
  }

  update(p: Pose, time: number, forearmAxes: readonly T.Vector3[]) {
    const gust = Math.sin(time * 2.73 + p.pelvis.y * 3) * 0.63 + Math.sin(time * 5.18 + p.pelvis.x * 7) * 0.37
    trunk(this.sweater, p, gust, false)
    trunk(this.seat, p, 0, true)
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const trim = this.cuffs.fit(i, p.limbs[i], forearmAxes[i])
      limb(this.arms, p.limbs[i], side, p.chestQ, 0, p.chest, 0.075, 0.68)
      limb(this.sleeves, p.limbs[i], side, p.chestQ, gust * side, p.chest, trim)
      limb(this.legs, p.limbs[i + 2], side, p.pelvisQ, gust)
      ankle(this.ankles, p.limbs[i + 2], side)
      this.shoes.fit(i, p.limbs[i + 2])
    }
    this.arms.finish(p.pelvis)
    this.cuffs.cloth.finish(p.pelvis)
    this.sleeves.finish(p.pelvis)
    smoothYoke(this.sweater, this.sleeves, p)
    this.legs.finish(p.pelvis)
    this.ankles.finish(p.pelvis)
  }
}
