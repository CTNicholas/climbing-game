import * as T from 'three'
import type { Chain, Pose } from './rig'
import { Loft } from './wardrobe/loft'
import { weave } from './wardrobe/weave'
import { Shoes } from './wardrobe/shoes'
import { Cuffs } from './wardrobe/cuffs'

const V = T.Vector3
const ramp = (x: number, low: number, high: number) => T.MathUtils.smoothstep(x, low, high)
const centre = new V(), target = new V(), point = new V(), axis = new V(), cross = new V()
const up = new V(), down = new V(), radial = new V(), outward = new V(), frame = new T.Quaternion()
const yoke = [new V(), new V()]
const seamX = new V(), seamY = new V(), cap = new V()

/** The front and back are cut together; interpolate in the rig's two local frames
 * so neither the harness nor the collar swims when the thorax twists. */
function trunk(cloth: Loft, p: Pose, wind: number, seat: boolean) {
  // Carry the motion of the shoulder blades into the back panel, fading
  // out at the spine and collar so raising one arm doesn't lift both sides.
  if (!seat) for (let i = 0; i < 2; i++) {
    target.set(i ? .183 : -.183, .04, -.005).applyQuaternion(p.chestQ).add(p.chest)
    yoke[i].subVectors(p.limbs[i].root, target)
  }
  for (let i = 0; i < cloth.rows.length; i++) {
    const [y, width, depth] = cloth.rows[i]
    const chest = ramp(y, .106, .425)
    const neck = ramp(y, .46, .545)
    const bag = ramp(y, .11, .155) * (1 - ramp(y, .255, .38))
    const air = p.breath * ramp(y, .16, .34) * (1 - ramp(y, .434, .516))
    const shoulder = ramp(y, .225, .45) * (1 - ramp(y, .48, .537))
    const blade = ramp(y, .245, .36) * (1 - ramp(y, .382, .493))
    frame.slerpQuaternions(p.pelvisQ, p.chestQ, chest)
    axis.set(1, 0, 0).applyQuaternion(frame)
    cross.set(0, 0, -1).applyQuaternion(frame)
    centre.set(0, y, 0).applyQuaternion(p.pelvisQ).add(p.pelvis)
    target.set(0, y - .425, 0).applyQuaternion(p.chestQ).add(p.chest)
    centre.lerp(target, chest)
    target.set(0, y - .55, 0).applyQuaternion(p.chestQ).add(p.neck)
    centre.lerp(target, neck)
    centre.addScaledVector(axis, wind * bag * .0024)
    for (let j = 0; j < cloth.stride; j++) {
      const id = i * cloth.stride + j, x = cloth.cos[j], z = cloth.sin[j]
      let r = cloth.drape[id]
      if (seat) {
        // A slightly squared seat with paired gluteal lobes and a centre back seam.
        const glute = (1 - ramp(y, -.048, .06)) * Math.max(0, -z)
        r += glute * (.025 * Math.min(1, Math.abs(x) * 4.4) - .011)
        r *= ramp(y, -.109, -.09)
      } else {
        const chestPanel = ramp(y, .21, .34) * (1 - ramp(y, .445, .517))
        r += chestPanel * (.039 * x * x * z * z - .005 * Math.max(0, .94 - Math.abs(x) * 4))
        if (z < 0) {
          const ridge = Math.abs(x) - .49 - .95 * (y - .35)
          r += blade * (.011 / (1 + 36 * ridge * ridge) - .004 / (1 + 48 * x * x))
        }
        r += bag * (wind * x * .0017 + x * z * .004) + air * (.002 + z * z * .002)
        r *= ramp(y, .11, .142) * (1 - ramp(y, .51, .534))
      }
      point.copy(centre).addScaledVector(axis, x * (width + r)).addScaledVector(cross, z * (depth + r))
      if (!seat) point.addScaledVector(yoke[x < 0 ? 0 : 1], shoulder * ramp(Math.abs(x), .08, .96))
      cloth.points.setXYZ(id, point.x, point.y, point.z)
    }
  }
  cloth.finish(p.pelvis)
}

/** Bend a single tube, preserving the length of the *outside* arc and trimming the
 * compressed side at the intersection of its two offset rays. The signed shift
 * r·down/(1 + up·down) also parallel-transports each radial vector through the
 * joint. No unstable cross-product axis or twist flip on a completely straight arm. */
function limb(cloth: Loft, chain: Chain, side: number, rotation: T.Quaternion, wind: number,
  chest?: T.Vector3, trim=.062, fullness=1) {
  const arm = !!chest
  const l1 = up.subVectors(chain.bend, chain.root).length()
  const l2 = down.subVectors(chain.end, chain.bend).length()
  up.normalize()
  down.normalize()
  const joint = arm ? .042 : .056
  const start = arm ? l1 : l1 + .035
  const end = l2 - trim
  const dot = up.dot(down)
  const inv = 1 / Math.max(.035, 1 + dot)
  const cosHalf = Math.sqrt(Math.max(0, .5 * (1 + dot)))
  outward.set(side, 0, 0).applyQuaternion(rotation)
  target.set(0, arm ? 0 : -1, arm ? -1 : 0).applyQuaternion(rotation)
  frame.setFromUnitVectors(target, up)
  axis.set(arm ? side : -1, 0, 0).applyQuaternion(rotation).applyQuaternion(frame)
  cross.crossVectors(up, axis)
  if (chest) {
    // Transport the upper arm's cross section back to the armhole on the
    // ribs. The sleeve head can now roll over the deltoid as the arm turns.
    frame.setFromUnitVectors(up, outward)
    seamX.copy(axis).applyQuaternion(frame)
    seamY.copy(cross).applyQuaternion(frame)
    target.set(side * .094, -.014, 0).applyQuaternion(rotation).add(chest)
    cap.set(side * .021, -.025, .003).applyQuaternion(rotation).add(chain.root)
  }
  for (let i = 0; i < cloth.rows.length; i++) {
    const [v, width, depth] = cloth.rows[i]
    if (arm && v < .22) {
      // A cubic from the yoke through the shoulder socket to the upper arm.
      // Blend both the centreline and the fabric circles, not just the radius.
      const t = (v + .11) / .33, a = 1 - t
      const w0 = a*a*a, w1 = 3*a*a*t, w2 = 3*a*t*t, w3 = t*t*t
      centre.copy(target).multiplyScalar(w0).addScaledVector(cap, w1)
        .addScaledVector(chain.root, w2+w3).addScaledVector(outward, w2*.008)
        .addScaledVector(up, w2*.052 + w3*.44*l1)
      const hole = fullness * (.071*w0 + .11*w1)
      const muscle = fullness * .077*w2
      for (let j = 0; j < cloth.stride; j++) {
        const id = (side === 1 ? cloth.size : 0) + i * cloth.stride + j
        const x = cloth.cos[j], y = cloth.sin[j], r = muscle + cloth.drape[id]
        point.copy(centre).addScaledVector(seamX, x*hole).addScaledVector(seamY, y*hole)
          .addScaledVector(axis, x*(r + w3*width)).addScaledVector(cross, y*(r + w3*depth))
        cloth.points.setXYZ(id, point.x, point.y, point.z)
      }
      continue
    }
    const run = v < .5 ? start : end
    const d = (2 * v - 1) * run
    const t = T.MathUtils.clamp(.5 + d / (2 * joint), 0, 1)
    const from = d < -joint ? -d : joint * (1 - t) ** 2
    const to = d > joint ? d : joint * t * t
    const bow = 2 * t * (1 - t) * cosHalf / (1 + cosHalf)
    const tension = Math.min(1, (run - Math.abs(d)) / Math.max(.01, run - joint))
    const seam = 1 - ramp(v, 0, .111)
    const loose = ramp(v, .11, .23) * (1 - ramp(v, .8, .9))
    const flex = 1 - ramp(Math.abs(d), .04, .21)
    const ripple = loose * wind * .0014 * Math.sin(19 * v)
    centre.copy(chain.bend).addScaledVector(outward, -.025 * seam)
      .addScaledVector(up, -from).addScaledVector(down, to)
    if (arm) centre.y -= .0035 * loose * (1-dot)
    for (let j = 0; j < cloth.stride; j++) {
      const id = (side === 1 ? cloth.size : 0) + i * cloth.stride + j
      const x = cloth.cos[j], y = cloth.sin[j]
      const pressure = x * axis.dot(down) + y * cross.dot(down)
      const r = cloth.drape[id] * (1 + .69 * pressure * flex) + y * ripple
      radial.copy(axis).multiplyScalar(x * (width + r)).addScaledVector(cross, y * (depth + r))
      const shift = radial.dot(down) * inv
      const compress = Math.min(.71 * Math.max(0, run - joint), Math.max(0, shift)) * tension
      const arc = Math.min(0, shift) * bow
      point.copy(centre).add(radial)
        .addScaledVector(up, -t * shift - (1 - t) * compress - arc)
        .addScaledVector(down, -t * shift + t * compress + arc)
      cloth.points.setXYZ(id, point.x, point.y, point.z)
    }
  }
}

// Lower shin, ankle bones and Achilles disappear inside the shoe opening.
function ankle(skin: Loft, chain: Chain, side: number) {
  down.subVectors(chain.end, chain.bend).normalize()
  target.subVectors(chain.end, chain.tip)
  target.y = 0
  if (target.lengthSq() < 1e-6) target.set(0, 0, 1)
  target.normalize()
  for (let i = 0; i < skin.rows.length; i++) {
    const [v, width, depth] = skin.rows[i]
    const t = ramp(v, -.052, .015)
    up.copy(down).lerp(point.set(0, -1, 0), t).normalize()
    frame.setFromUnitVectors(point, up)
    axis.set(target.z, 0, -target.x).applyQuaternion(frame)
    cross.crossVectors(up, axis)
    centre.copy(chain.end).addScaledVector(down, Math.min(v, 0))
    centre.y -= Math.max(v, 0)
    for (let j = 0; j < skin.stride; j++) {
      const id = (side === 1 ? skin.size : 0) + i * skin.stride + j
      point.copy(centre).addScaledVector(axis, width * skin.cos[j]).addScaledVector(cross, depth * skin.sin[j])
      skin.points.setXYZ(id, point.x, point.y, point.z)
    }
  }
}

export class Wardrobe {
  readonly group = new T.Group()
  private readonly sweater = new Loft(this.group, 'Fir • stranded wool', weave('body'), 60, [
    [.06,.147,.11,.4], [.07,.158,.118,.58], [.085,.159,.121,.64], [.114,.159,.12,.64],
    [.121,.161,.122,.65], [.126,.166,.125,.59], [.135,.176,.131,.86], [.151,.18,.134],
    [.173,.178,.131], [.204,.171,.128], [.247,.17,.126], [.302,.179,.131],
    [.365,.196,.136], [.406,.202,.133], [.432,.204,.126], [.456,.203,.117],
    [.476,.198,.109], [.492,.186,.099], [.505,.158,.089], [.515,.12,.08],
    [.52,.089,.077,.67], [.524,.092,.081,.89], [.534,.094,.081], [.541,.09,.079],
    [.557,.088,.078], [.564,.085,.076], [.568,.08,.072], [.57,.046,.044,.38],
  ], .007, [
    [.148,.011,.008,4.24,.019,2], [.17,.012,.008,5.41,-.02,.42],
    [.186,.012,.006,3.71,.038,.72], [.214,.012,.006,5.69,.043,.34],
    [.227,.017,.006,3.13,-.065,.34], [.263,.016,.004,5.43,-.091,.57],
    [.31,.014,.004,3.59,.11,.18], [.326,.012,.005,6.05,-.078,.35],
    [.351,.021,.003,4.17,.13,.27], [.39,.014,.0035,5.77,.14,.15],
    [.431,.012,.003,3.64,-.079,.22], [.488,.014,.003,4.89,.026,1],
    [.337,.018,.003,4.08,.103,.28], [.358,.015,.0033,5.42,-.084,.18],
    [.45,.012,.0025,3.68,-.065,.16], [.468,.011,.002,5.88,.083,.18],
    [.181,.014,.007,1.36,-.031,1], [.275,.015,.006,1.97,-.087,.46],
  ])

  // A separate arm runs through the sleeve. Its distal end tapers *inside*
  // the skinned forearm, 24 mm past the edge of the hand sculpt.
  private readonly arms = new Loft(this.group,'Arms',new T.MeshStandardMaterial({
    color:0xb47c68, roughness:.67, vertexColors:true,
  }),24,[
    [-.065,.018,.018],[0,.047,.046],[.09,.057,.054],[.18,.051,.048],
    [.27,.045,.048],[.39,.038,.037],[.48,.034,.034],[.52,.035,.036],
    [.61,.041,.039],[.69,.041,.038],[.82,.036,.033],[.91,.031,.028],
    [.96,.026,.023],[1,.018,.016],
  ],.022,[],2)
  private readonly cuffs=new Cuffs(this.group)
  private readonly sleeves = new Loft(this.group, 'Set-in sleeves', weave('sleeve'), 44, [
    [-.11,.008,.008,.53], [-.089,.039,.043,.72], [-.061,.057,.064,.87],
    [-.028,.071,.074], [.021,.076,.078], [.063,.075,.077], [.104,.072,.074],
    [.154,.067,.069], [.216,.064,.066], [.29,.061,.065], [.36,.059,.062],
    [.43,.056,.058], [.483,.054,.055], [.512,.055,.056], [.57,.056,.057],
    [.635,.057,.056], [.717,.054,.053], [.79,.052,.051], [.84,.051,.049],
    [.888,.054,.052], [.915,.051,.050], [.94,.052,.05], [.954,.053,.051],
    [.967,.052,.050], [.982,.048,.046,.95], [.991,.044,.042,.84],
    [1,.036,.035,.53],
  ], .009, [
    [.027,.018,.0026,1.03,.06,.35], [.07,.019,.0035,3.32,.081,.34],
    [.126,.014,.003,2.93,.065,.34], [.189,.023,.0026,5.1,-.098,.37],
    [.11,.022,.0045,4.61,.074,.48], [.17,.02,.003,2.7,-.072,.61],
    [.289,.024,.004,1.32,.094,.32], [.335,.02,.004,5.49,-.068,.33],
    [.385,.021,.005,3.81,-.047,.83], [.417,.016,.006,.49,.048,1.5],
    [.466,.019,.007,1.43,-.044,2], [.496,.015,.005,4.84,.03,1],
    [.53,.023,.007,.22,.031,1], [.56,.017,.005,2.9,-.044,.65],
    [.592,.015,.004,5.2,.077,.73], [.703,.016,.004,.65,-.085,.5],
    [.752,.02,.004,2.88,.06,.91], [.807,.017,.005,5.89,.037,2],
    [.845,.016,.004,2.79,-.022,2], [.868,.022,.006,5.18,.052,.7],
    [.91,.021,.0064,4.76,-.026,1.4], [.941,.013,.0038,1.84,.041,.4],
    [.957,.022,.0034,3.14,-.016,1.3],
  ], 2)

  private readonly seat = new Loft(this.group, 'Twill • seat', weave('seat'), 44, [
    [-.109,.0001,.0001,.4], [-.103,.055,.062,.51], [-.092,.101,.078,.67], [-.073,.14,.108,.78],
    [-.046,.163,.123], [-.019,.175,.129], [.006,.177,.127], [.033,.173,.123],
    [.062,.164,.12,.77], [.087,.154,.116,.47], [.107,.151,.113,.42],
  ], .008, [
    [-.041,.012,.004,3.99,-.043,.48], [-.047,.011,.005,5.78,.037,.33],
    [.019,.013,.0045,1.78,-.044,1.31],
  ])

  private readonly legs = new Loft(this.group, 'Twill • articulated legs', weave('leg'), 36, [
    [0,.036,.05,.41], [.032,.078,.083,.78], [.076,.094,.1], [.106,.097,.101],
    [.146,.096,.098,.84], [.169,.092,.094,.72], [.186,.091,.092,.68],
    [.206,.093,.095,.91], [.233,.093,.096], [.293,.087,.09], [.345,.078,.083],
    [.411,.071,.076], [.467,.067,.073], [.495,.067,.072], [.54,.066,.071],
    [.598,.066,.069], [.662,.066,.071], [.711,.064,.07], [.78,.057,.065],
    [.85,.053,.056], [.915,.051,.053], [.938,.053,.053], [.945,.049,.05,.74],
    [.951,.051,.052], [.985,.05,.05], [.995,.049,.049], [1,.028,.029,.46],
  ], .01, [
    [.091,.014,.006,3.83,.046,.63], [.121,.021,.004,1.21,-.031,.26],
    [.241,.014,.005,1.25,-.042,.82], [.269,.019,.005,5.73,.057,.52],
    [.315,.013,.003,.58,-.075,.52], [.388,.015,.004,2.96,.064,.52],
    [.409,.015,.005,4.91,.032,.91], [.447,.015,.007,5.93,-.054,.87],
    [.492,.014,.005,3.57,.034,.75], [.531,.017,.007,4.29,.05,.91],
    [.556,.013,.007,.06,-.036,.73], [.61,.015,.004,2.79,-.074,.54],
    [.715,.017,.003,1.36,-.078,.36], [.796,.02,.003,4.72,.056,.76],
    [.849,.016,.005,2.36,.061,1], [.884,.013,.004,5.97,-.037,.79],
    [.927,.014,.005,3.02,-.032,2],
  ], 2)

  private readonly ankles = new Loft(this.group, 'Ankles', new T.MeshStandardMaterial({
    color: 0xb77957, roughness: .68, vertexColors: true,
  }), 20, [
    [-.11,.037,.041,.38], [-.069,.035,.039,.58], [-.052,.034,.038,.83],
    [-.037,.032,.037], [-.019,.032,.037], [-.006,.035,.037], [.004,.036,.036,.86],
    [.013,.032,.034,.64], [.042,.029,.03,.3],
  ], .012, [], 2)
  private readonly shoes = new Shoes(this.group)

  constructor() {
    this.group.name = 'Wardrobe'
  }

  update(p: Pose, time: number, forearmAxes: readonly T.Vector3[]) {
    const gust = Math.sin(time * 2.73 + p.pelvis.y * 3) * .63 + Math.sin(time * 5.18 + p.pelvis.x * 7) * .37
    trunk(this.sweater, p, gust, false)
    trunk(this.seat, p, 0, true)
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const trim=this.cuffs.fit(i,p.limbs[i],forearmAxes[i])
      limb(this.arms,p.limbs[i],side,p.chestQ,0,p.chest,.075,.68)
      limb(this.sleeves, p.limbs[i], side, p.chestQ, gust * side, p.chest,trim)
      limb(this.legs, p.limbs[i + 2], side, p.pelvisQ, gust)
      ankle(this.ankles, p.limbs[i + 2], side)
      this.shoes.fit(i, p.limbs[i + 2])
    }
    this.arms.finish(p.pelvis)
    this.cuffs.cloth.finish(p.pelvis)
    this.sleeves.finish(p.pelvis)
    this.legs.finish(p.pelvis)
    this.ankles.finish(p.pelvis)
  }
}
