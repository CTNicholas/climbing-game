import { MathUtils, Vector3, type Group } from 'three'
import type { Chain } from '../rig'
import { Loft } from './loft'
import { ribs, weave } from './weave'

const along=new Vector3(), across=new Vector3(), bend=new Vector3()
const {smoothstep}=MathUtils

/** A single piece of ribbing runs out from under the gathered sleeve, over
 * the folded hem and back up inside it. The opening stays hollow. */
export class Cuffs {
  readonly cloth:Loft
  constructor(parent:Group) {
    this.cloth=new Loft(parent,'Turned wool cuffs',weave('cuff'),ribs*4,[
      // Distance along the fabric from the fold, radii, contact shadow.
      [-.070,.041,.039,.35],[-.058,.042,.038,.46],[-.053,.042,.037,.62],
      [-.050,.041,.036,.82],[-.047,.042,.036,.98],[-.042,.041,.035],
      [-.031,.040,.033],[-.016,.0385,.0315],[-.008,.038,.031],
      [-.006,.0376,.0306,.92],[-.004,.0394,.0322],[-.002,.039,.0319],[-.0006,.0376,.0308],
      [0,.0358,.029,.96],[.0006,.0343,.0275,.82],[.002,.0332,.0263,.63],
      [.004,.0328,.026,.48],[.009,.033,.0265,.34],[.018,.034,.028,.19],
      [.036,.036,.030,.13],
    ],.0035,[
      [-.043,.006,.0014,4.8,.009,.7],[-.018,.005,.00085,2.2,-.006,.26],
    ],2)
  }

  fit(i:number,c:Chain,wristX:Vector3) {
    along.subVectors(c.end,c.bend).normalize()
    across.crossVectors(along,wristX)
    bend.subVectors(c.tip,c.end).normalize()
    const flexX=bend.dot(wristX), flexZ=bend.dot(across)
    const tension=smoothstep(c.root.distanceTo(c.end),.22,.575)
    const exposed=.044+.014*tension+.005*smoothstep(c.tip.y-c.root.y,.12,.63)+i*.002
    const {rows,stride,cos,sin,drape,size,points}=this.cloth
    for(let j=0;j<stride;j++) {
      const x=cos[j],z=sin[j]
      const pressure=x*flexX+z*flexZ
      const slant=.0042*pressure+.0024*x+.0015*z*(3-4*z*z)
      const ridge=.00055*Math.cos(j*Math.PI*.5)
      for(let k=0;k<rows.length;k++) {
        const [v,w,h]=rows[k], index=i*size+k*stride+j
        const r=drape[index]+ridge*(1-.74*smoothstep(v,-.004,.004))
        // The angular order stays the same while the inner wall travels
        // back toward the elbow. This also reverses its surface normals.
        const d=-exposed-Math.abs(v)+slant*smoothstep(v,-.063,-.005)
        const u=x*(w+r), a=z*(h+r)
        points.setXYZ(index,
          c.end.x+along.x*d+wristX.x*u+across.x*a,
          c.end.y+along.y*d+wristX.y*u+across.y*a,
          c.end.z+along.z*d+wristX.z*u+across.z*a)
      }
    }
    return exposed+.053
  }
}
