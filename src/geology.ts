import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import type { Grip } from './rig'

const { abs, min, max, floor, sqrt, exp } = Math
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ramp(a: number, b: number, value: number) {
  const u = clamp((value - a) / (b - a))
  return u * u * (3 - 2 * u)
}

function hash(x: number, y: number) {
  let k = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)
  k = Math.imul(k ^ (k >>> 15), 2246822507)
  return ((k ^ (k >>> 13)) >>> 0) / 2147483648 - 1
}

// Non-periodic, even at the scale of the whole wall. All coordinates in metres.
function noise(x: number, y: number) {
  const ix = floor(x), iy = floor(y)
  const u = x - ix, v = y - iy
  const a = u*u*(3-2*u), b = v*v*(3-2*v)
  return mix(mix(hash(ix, iy), hash(ix+1, iy), a), mix(hash(ix, iy+1), hash(ix+1, iy+1), a), b)
}

// A brittle fracture changes direction at a joint, not in a sinusoid.
function kink(t:number, seed:number) {
  const i=floor(t)
  return mix(hash(i,seed),hash(i+1,seed),t-i)
}
// A broken edge and the long, sloping plane running back into the slab.
function plate(d:number, bevel:number, run:number) {
  return clamp(.5+d/bevel)*clamp(1-d/run)
}

// The same metre-to-texture transform drives the displacement samples and
// the tangent frame in Stone. The bytes are centred on 128, not absolute Z.
export const shearUV = [.199, .096, .186, .507] as const
const size=384
function displacement(tile:Uint8Array,x:number,y:number) {
  const [a,b,du,dv]=shearUV
  const u=(a*x+b*y+du)*size-.5, v=(a*y-b*x+dv)*size-.5
  const i=floor(u), j=floor(v)
  const l=((i%size)+size)%size, r=(l+1)%size
  const d=((j%size)+size)%size*size, t=(d+size)%(size*size)
  const value=mix(mix(tile[d+l],tile[d+r],u-i),mix(tile[t+l],tile[t+r],u-i),v-j)
  return (value-128)*.00031
}

// Map of connected breaks: X and Y through their centres, dip, half-length,
// vertical step, depth of the fracture. These sculpt stone, not a list of holds.
const faults = [
  [-.38, -.04, .14, 1.35, .075, .027],
  [.66, .28, -.25, 1.00, .054, .017],
  [-.62, .55, .37, .86, .046, .015],
  [.02, .93, -.14, 1.35, .026, .013],
  [.78, 1.36, -.42, .85, .066, .025],
  [-.51, 1.83, .11, .96, .028, .011],
  [.24, 2.13, .32, .8, .051, .012],
  [-.78, 2.44, -.31, 1.55, .085, .026],
  [.68, 2.98, .06, 1.35, .037, .010],
  [-.18, 3.29, -.18, .55, .027, .015],
  [.94, 3.58, .31, 1.12, .062, .021],
  [-.55, 3.8, .32, 1.22, .048, .011],
  [.15, 4.52, -.06, 2.8, .125, .032],
  [-.72, 5.25, .41, .92, .065, .02],
  [.75, 5.8, -.12, 2.15, .04, .014],
]

// The two main joints follow the strike of the slab. One curves back and
// pinches out against the other above the headwall.
function split(y: number) {
  return -.44 + .153*y + .065*noise(y*1.26,8.2) + .022*kink(y*3.6,-2)
}
function fork(y: number) {
  return .31 + .081*y - .43*ramp(2.55,4.75,y) + .084*noise(y*1.23,-5.2) + .018*kink(y*3.4,91)
}

function relief(x:number, y:number, tile:Uint8Array) {
  const away = max(abs(x)-1.3, abs(y-2)-3, 0)
  const crest = max(0, -x-2.32 + .16*noise(y*.76, 4))
  // Receding prow, long dihedrals, a steep headwall then talus.
  const rib = x - y*.041
  let z = -crest*(.105 + .57*ramp(4.5,24,crest)) - max(0, x-4)*.29
    - .056*y - .02 + 115*ramp(-433,-635,y) - 135*ramp(254,336,y)
  z += ramp(1,12,away)*(.72*noise(rib*.56,y*.115) - .49*abs(noise(.94*rib,.25*y)))
  z += ramp(3,90,away) * (11*noise(rib*.062,y*.012)+5*noise(rib*.12,.038*y))
  z += ramp(55,280,away) * (16*noise(rib*.014, y*.008) + 5*noise(rib*.21, y*.045))
  // Fins and dihedrals receding from the western silhouette.
  const tilt=clamp(y-1,-3,5)
  const buttress=x-.35*tilt-.07*kink(y*.77,43)-.022*kink(y*3.2,27)
  if(x < -1.25) {
    z+=ramp(-1.25,-1.74,x)*(
      .23*plate(-buttress-1.93,.082,1.43)
      -.18*plate(-buttress-2.23,.062,.67)
      +.38*plate(buttress+2.83,.14,1.33)
      -.18*plate(buttress+3.17,.16,1.05)
      +.18*plate(-buttress-4.35,.41,1.43)
      -.19*abs(noise(buttress*1.28,y*.33))-.135*tilt)
  }
  if (away>5) return z

  // Quiet planes with an intermediate scale of distinct, angular chips.
  const u=x-.195*y, v=y+.19*x
  z+=ramp(5,1,away)*((1+1.27*ramp(-.44,-2.15,x))*displacement(tile,x,y)
    +.026*noise(1.1*u,.75*v)-.024*abs(noise(1.4*u+.4*v,1.23*v))
    +.005*kink(4.7*u+1.83*v,37)+.0024*noise(32*x,28*y))
  const rough=.009*kink(7.8*y,62)+.005*noise(x*21.5,y*24)
  const chip=.019*kink(5.6*x-1.21*y,19)+.008*noise(x*15,y*14)+.004*kink(43*x,41)
  const a = x-split(y)+rough
  const b = x-fork(y)+rough-.008*kink(9*y,0)
  const aperture = .021+.011*kink(y*2.35,-31)
  const pinch = .016+.009*kink(y*1.75,23)
  // One side of each crack has sheared past the other. The lips and the
  // steep faces inside the openings are all climbable triangles.
  const fissure = -.101*clamp(.5+(aperture-abs(a))/.019)
    +.073*plate(-a-.006,.024,.58) + .023*plate(a,.03,.37)
    -.084*clamp(.5+(pinch-abs(b))/.016)
    +.067*plate(b+.006,.022,.53)
  const spur=x+.51*y-1.43+chip
  const dihedral=x-1.31-.12*y+rough
  z += (fissure +
    .061*plate(-a-.053,.112,.74)*ramp(1.56,2.24,y)
    + .119*ramp(2.05,2.95,y) - .06*ramp(3.2,3.9,y)
    + .064*plate(-u-.92+chip,.028,.47)*ramp(.8,2.2,y)
    + (.028*plate(-spur,.018,.61)-.016*clamp(1-abs(spur)*64))*ramp(.28,.79,x)*ramp(.13,.86,y)
    - .047*clamp(1-abs(dihedral)/.017)
    + .139*plate(dihedral+.018,.061,.97)
    + .121*plate(-u-1.27+rough,.042,.68)
    - .064*plate(u+1.36+rough,.023,.62)
  ) * ramp(4,.7,away)

  // Short cross-joints pinch out and occasionally step across a splitter.
  for (let k=0; k<faults.length; k++) {
    const f = faults[k], dx = x-f[0]
    if (abs(dx)>f[3]) continue
    const t = f[1]+dx*f[2]-y
    if (t<-.14 || t>.75) continue
    const h=t+.55*chip+.033*kink(x*2.33,k)+.009*kink(9*x,k)
    const lip=plate(h,.018,.33+f[4]*2.4)
    const notch=clamp(1-abs(h+.014)/.016)
    const broken=k===12 || k===0 ? 1 : ramp(-.45,.27,noise(2.5*u,k*1.4)+.18)
    z+=(f[4]*lip-f[5]*notch*.86)*clamp(1.33-1.33*abs(dx)/f[3])*(.89+.21*kink(4*u,k))*broken
  }
  return z
}

const density = 80
const minX = -3, maxX = 2, minY = -2.5, maxY = 6.5
function axis(start: number, end: number, left: number, right: number) {
  const out = Array.from({length: (end-start)*density+1}, (_,i) => start+i/density)
  let step = 1/density
  for(let d=step; d<max(left, right); d+=step) {
    if(d<left) out.unshift(start-d)
    if(d<right) out.push(end+d)
    step *= 1.118
  }
  return Float32Array.from(out)
}
const xs = axis(minX,maxX,315,315), ys = axis(minY,maxY,635,339)
const W = xs.length, H = ys.length
const x0=xs.indexOf(minX), y0=ys.indexOf(minY)

function interval(values: Float32Array, p: number) {
  let a = 0, b = values.length-1
  while (b-a>1) {
    const k = (a+b)>>1
    if (values[k]>p) b=k
    else a=k
  }
  return a
}

function surfaceGrid(width: number, height: number, position: Float32Array, geology: Float32Array) {
  const indices = new Uint32Array((width-1)*(height-1)*6)
  for (let y=0, n=0; y<height-1; y++) {
    for (let x=0; x<width-1; x++) {
      const a=y*width+x
      indices[n++]=a; indices[n++]=a+1; indices[n++]=a+width
      indices[n++]=a+1; indices[n++]=a+width+1; indices[n++]=a+width
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(position,3))
  geo.setAttribute('stone', new BufferAttribute(geology,3))
  geo.setIndex(new BufferAttribute(indices,1))
  geo.computeVertexNormals()
  return geo
}

function graniteSheet(tile:Uint8Array) {
  if(tile.length!==size*size) throw new Error('Invalid granite displacement tile')
  const p = new Float32Array(W*H*3), geo = new Float32Array(p.length)
  for(let j=0,n=0; j<H; j++) {
    for(let i=0; i<W; i++,n+=3) {
      const x=xs[i], y=ys[j]
      p[n]=x; p[n+1]=y; p[n+2]=relief(x,y,tile)
      const streak=x-.31*y+.12*noise(x*.93,y*.88)+.043*noise(x*4,y*2)
      const coarse=noise(1.82*streak,.83*y)
      geo[n+1]=clamp(.49+.68*coarse+.28*noise(5*streak,3*y)+.17*noise(13*x,18*y))
      const vertical=x+.029*noise(x,y*1.5)+.043*coarse
      geo[n+2]=.74+.22*noise(vertical*4.6,.54*y)+.10*noise(vertical*15,y*1.1)
        + .21*noise(x*.37,y*.13) + .065*noise(28*x,23*y)
    }
  }

  // Local horizon occlusion, evaluated once in world space. Use the chord
  // between unequal grid intervals so planar slopes don't darken.
  for(let j=1; j<H-1; j++) for(let i=1; i<W-1; i++) {
    const n=(j*W+i)*3
    let shade=0
    for(const s of [1,3,8,21,55]){
      if(i<s||i+s>=W||j<s||j+s>=H) break
      const dx=xs[i+s]-xs[i-s], dy=ys[j+s]-ys[j-s]
      const mx=mix(p[n+2-s*3],p[n+2+s*3],(xs[i]-xs[i-s])/dx)
      const my=mix(p[n+2-W*s*3],p[n+2+W*s*3],(ys[j]-ys[j-s])/dy)
      shade+=clamp((mx-p[n+2])/dx+(my-p[n+2])/dy, -.047, .86)
    }
      geo[n]=clamp(exp(-.79*shade),.06,1.06)
  }
  return surfaceGrid(W,H,p,geo)
}

// Double-backed flake. The curve returns *behind* the free edge and re-enters
// the parent slab. A camera underneath can see into the gap.
function exfoliation(base:(x:number,y:number)=>number, tile:Uint8Array) {
  const width=58, height=214, p=new Float32Array(width*height*3), geo=new Float32Array(p.length)
  for(let i=0, n=0; i<height; i++) {
    const y=mix(-.8,2.64,i/(height-1))
    const edge=-.718+.136*y+.054*kink(y*2.23,72)+.013*kink(y*9.23,12)
    const widthAt=.52+.09*noise(y*.88,2)
    const lift=ramp(-.76,.52,y)*ramp(2.623,2.36,y)
    for(let j=0; j<width; j++,n+=3){
      const t=j/44
      const turn=ramp(44,49,j)
      const bevel=.008*noise(y*19,t*16)+.003*noise(y*43,t*23)
      const x=edge-widthAt*abs(t-1)+.03*turn+bevel
      const root=base(x,y)
      const front=.105*min(t,1)+.59*displacement(tile,x,y)+.014*kink(2.1*y-t,9)+bevel
      p[n]=x; p[n+1]=y
      p[n+2]=mix(root, -.056*y-.008+front+.021*noise(y*2.15,t*1.6), lift*ramp(.03,.6,t))
        -.044*(1-ramp(.04,.34,t)*lift) -turn*.066 -.115*ramp(49,57,j)
      geo[n]=1-.6*turn; geo[n+1]=.45+.31*noise(5*x,2*y); geo[n+2]=.78+.14*noise(x*14,y*.5)
    }
  }
  return surfaceGrid(width,height,p,geo)
}

export type Contact = {
  point: Vector3
  normal: Vector3
  grip: Grip
  purchase: number
  friction: number
}

/** The triangles used for drawing, picking, grip assessment and collision. */
export class Granite {
  readonly slab:BufferGeometry
  readonly flake:BufferGeometry
  private readonly field:Float32Array
  private readonly peel:MeshBVH
  private readonly vertical = new Ray(new Vector3(), new Vector3(0,0,-1))
  private bvh?: MeshBVH

  constructor(tile:Uint8Array) {
    this.slab=graniteSheet(tile)
    this.field=this.slab.getAttribute('position').array as Float32Array
    this.flake=exfoliation(this.base.bind(this),tile)
    this.peel=new MeshBVH(this.flake)
  }

  private base(x: number,y: number) {
    const i=x>=minX&&x<maxX ? floor((x-minX)*density)+x0 : interval(xs,x)
    const j=y>=minY&&y<maxY ? floor((y-minY)*density)+y0 : interval(ys,y)
    const u=(x-xs[i])/(xs[i+1]-xs[i]), v=(y-ys[j])/(ys[j+1]-ys[j])
    const f=this.field, n=3*(j*W+i)+2
    if(u+v<1) return f[n]*(1-u-v)+u*f[n+3]+v*f[n+W*3]
    return f[n+W*3+3]*(u+v-1)+(1-u)*f[n+W*3]+(1-v)*f[n+3]
  }

  height = (x:number,y:number) => {
    const z=this.base(x,y)
    if(x < -1.52 || x > -.26 || y<-.8 || y>2.64) return z
    this.vertical.origin.set(x,y,2)
    const hit=this.peel.raycastFirst(this.vertical,DoubleSide,0,2-z)
    return hit ? max(z,hit.point.z) : z
  }

  ray(ray: Ray, far = 16) {
    this.bvh ??= new MeshBVH(this.slab, { targetLeafSize: 12 })
    const a=this.bvh.raycastFirst(ray,DoubleSide,.001,far)
    return this.peel.raycastFirst(ray,DoubleSide,.001,a?.distance ?? far) ?? a
  }

  // A finger pad and a rubber edge each sample a *patch*. Measure both a
  // bearing ledge under it and the opposing sidewalls of a possible jam.
  contact(x:number,y:number,foot:boolean): Contact {
    const h=this.height, z=h(x,y)
    const l=h(x-.053,y), r=h(x+.053,y), b=h(x,y-.044), t=h(x,y+.044)
    const ml=h(x-.024,y), mr=h(x+.024,y)
    const normal=new Vector3(clamp(l-r,-.11,.11),clamp(b-t,-.104,.104),.115).normalize()
    const recess=max(0, min(l,r)-min(ml,mr,z))
    const across=max(max(l,ml,z)-min(l,ml,z), max(r,mr,z)-min(r,mr,z))
    const jam=max(ramp(.016,.055,recess), ramp(.038,.084,across))
    const up=h(x,y-.015)-h(x,y+.023)
    const slope=.56*up+.22*(b-t)+.15*(h(x-.021,y-.02)-h(x-.021,y+.022)
      +h(x+.021,y-.02)-h(x+.021,y+.022))
    const edge=ramp(.001,.027,slope)
    const roughness=clamp((abs(z-(ml+mr)*.5)+abs(z-.5*(b+t)))*43)
    const friction = (foot ? .83 : .54) + .205*roughness
    const purchase = clamp(max(jam,edge,.16*roughness)+(foot ? .42+.085*normal.y : .04))
    const grip:Grip = foot ? (jam>.52 ? 'jam' : edge>.19 ? 'edge' : 'smear')
      : jam>.49 && jam>edge ? 'jam' : slope>.028 ? 'ledge' : edge>.21 ? 'crimp'
        : purchase>.13 ? 'sloper' : 'none'
    return { point:new Vector3(x,y,z),normal,grip,purchase,friction }
  }
}
