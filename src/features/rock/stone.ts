import {
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  ShaderChunk,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import { loadTexture } from '../../core/texture'
import { Granite, shearUV } from './geology'
import { hasDeposits } from './pillar'
import { facets } from './facets'
import { Strip } from './surface'
import { Chalk } from './chalk'
import { Dust } from './dust'
import { ContactLight, type ContactSource } from './contact-light'
import { CrackLight, crackLight } from './crack-light'
import { LedgeGrass } from './grass'
import { colonies, growthColour, growthDefaults, type Growth } from './growth'
import { deposits, riftBounce, riftColour, riftNormal } from './rift-light'
import { seamBounce, seamColour, seamGrowth, seamNormal } from './seam-light'
import type { Pose } from '../../core/rig'

const surfaceVertex = /* glsl */ `
  attribute vec3 stone;
  varying vec3 vPoint, vFace, vGeology;
`
const surfaceFragment = /* glsl */ `
  varying vec3 vPoint, vFace, vGeology;
  uniform sampler2D minerals, shear, shearN, veins, veinsN, grain, weather, residue;
  uniform sampler2D slotMap, colonyMap;
  uniform vec2 growth[6];
  uniform vec4 slotArea;
  uniform vec4 projection;
  uniform vec4 contactAO[14];
  uniform vec3 fingerPads[20];
  uniform bool paired;

  float shadowCoverage(vec4 coord) {
    vec2 edge=abs(coord.xy/coord.w-.5);
    return 1.-smoothstep(.353,.498,max(edge.x,edge.y));
  }

  float contactShade(int layer) {
    float shade=1.;
    for(int i=0;i<7;i++){
      vec4 limb=contactAO[layer*7+i];
      vec3 d=(vPoint-limb.xyz)*limb.w;
      shade*=1.-.42*max(0.,1.-dot(d,d));
      if(i<2 && dot(d,d)<3.6) {
        for(int j=0;j<5;j++){
          vec3 delta=vPoint-fingerPads[layer*10+i*5+j];
          shade*=.42+.58*smoothstep(.000018,.00061,dot(delta,delta));
        }
      }
    }
    return shade;
  }

  vec3 slab(sampler2D tex, vec3 p, vec3 w) {
    vec3 dx=dFdx(p)*.78, dy=dFdy(p)*.78;
    vec3 face=textureGrad(tex,p.xy,dx.xy,dy.xy).rgb*w.z;
    if(w.x>0.) face+=textureGrad(tex,p.zy,dx.zy,dy.zy).rgb*w.x;
    if(w.y>0.) face+=textureGrad(tex,p.xz,dx.xz,dy.xz).rgb*w.y;
    return face;
  }
`

const rockLighting = ShaderChunk.lights_fragment_begin.replace(
  'directionalLightShadow.shadowIntensity',
  '$& * shadowCoverage(vDirectionalShadowCoord[ i ])',
)

const rockColour = /* glsl */ `

  vec3 stoneNormal = normalize(vFace);
  vec3 weights = pow(abs(stoneNormal)+vec3(.035,.035,.069),vec3(3.8));
  weights=max(weights-.008,vec3(0.));
  weights /= dot(weights,vec3(1.));
  float distanceOut = length(vViewPosition);
  float broad = smoothstep(8.,65.,distanceOut);
  mat2 tilt=mat2(projection.x,-projection.y,projection.y,projection.x);
  vec3 s=vec3(tilt*vPoint.xy+projection.zw,vPoint.z*length(projection.xy)+.38);
  vec3 v=vPoint*.174+vec3(.51,.26,.16);
  vec3 bed = slab(shear,s,weights);
  vec3 joint=vPoint*.367+vec3(.52,.22,.43);
  vec3 jx=dFdx(joint)*.72, jy=dFdy(joint)*.72;
  vec4 faceRock=textureGrad(weather,joint.xy,jx.xy,jy.xy);
  vec4 cutRock=vec4(0.), crownRock=vec4(0.);
  if(weights.x>0.) cutRock=textureGrad(weather,joint.zy,jx.zy,jy.zy);
  if(weights.y>0.) crownRock=textureGrad(weather,joint.xz,jx.xz,jy.xz);
  vec4 rind=faceRock*weights.z+cutRock*weights.x+crownRock*weights.y;
  #ifdef DEPOSIT_MAP
  vec3 fleck = slab(grain,vPoint*1.32,weights);
  ${deposits}
  #ifdef SEAM
  ${seamColour}
  vec3 bare=rock;
  #else
  ${riftColour}
  #endif
  #else
  vec3 fleck = slab(grain,vPoint*.86,weights);
  vec3 cracks = slab(veins,v,weights);
  vec3 feldspar = slab(minerals,vPoint*.443+vec3(.41,.28,.06),weights);
  vec2 bedPlane=mat2(.14,-.44,.046,1.62)*vPoint.xy+vec2(.12,.18)*vPoint.z;
  bedPlane.y+=.042*vGeology.y+.011*(bed.g-.3);
  vec4 layers=textureGrad(weather,bedPlane+vec2(.35,.6),dFdx(bedPlane)*.81,dFdy(bedPlane)*.81);
  float mica=smoothstep(.20,.78,vGeology.y+.18*(.16-feldspar.g)+.16*(.52-rind.b));
  float rust=smoothstep(.62,.99,vGeology.z+.41*(feldspar.r-feldspar.b)+.56*(.39-rind.b));
  float wear=smoothstep(.68,1.04,vGeology.x)*smoothstep(.47,.97,stoneNormal.z);
  float skin=smoothstep(.56,.85,layers.a*.21*weights.z+rind.a*.77+mica*.16+.34*(.30-bed.g));
  float seam=smoothstep(.05,.235,rind.b)*smoothstep(.04,.156,cracks.g);
  float polish=clamp(.67*wear+.27*rind.b-.19*mica,0.,1.);
  vec3 granite=mix(vec3(.173,.183,.198),vec3(.091,.098,.108),mica);
  granite=mix(granite,vec3(.204,.149,.098),rust*(1.-.52*wear));
  vec3 rock=granite*mix(vec3(1.),clamp(bed*3.17,.22,1.85),.33-.13*polish);
  rock*=min(.79+.69*feldspar.g,1.4);
  rock*=min(.704+1.02*mix(vec3(cracks.g),cracks,.19),1.58);
  rock*=clamp(1.+(rind.b-.51)*.86+(layers.b-.51)*(.32+1.24*mica),.36,1.74)*(.55+.45*seam);
  rock*=mix(vec3(1.),vec3(.56,.57,.54),skin);
  rock *= clamp(1.+(1.29+.32*mica)*(fleck.b-.49),.27,1.76);
  #endif
  ${growthColour}
  #ifdef SEAM
  ${seamGrowth}
  #endif
  vec3 streak = vPoint*vec3(.059,.013,.034);
  vec3 sx=dFdx(streak), sy=dFdy(streak);
  if(broad>0.) {
    vec3 band=textureGrad(veins,streak.xy,sx.xy,sy.xy).rgb*weights.z;
    if(weights.x>0.) band+=textureGrad(veins,streak.zy,sx.zy,sy.zy).rgb*weights.x;
    if(weights.y>0.) band+=textureGrad(veins,streak.xz,sx.xz,sy.xz).rgb*weights.y;
    rock *= mix(vec3(1.),.32+1.87*band,broad);
  }
  vec2 chalkUV=(vPoint.xy+vec2(2.,2.25))/vec2(4.,8.);
  float chalk = texture2D(residue, chalkUV).r;
  rock = mix(rock, vec3(.97,.975,1.), chalk*(.57+fleck.b*.66));
  float occlusion = mix(1.,vGeology.x,.91)*contactShade(0);
  if(paired) occlusion*=contactShade(1);
  diffuseColor.rgb *= rock*clamp(occlusion,.048,1.18);
`
const rockNormal = /* glsl */ `

  vec3 nx=dFdx(s)*.81, ny=dFdy(s)*.81;
  vec3 top=textureGrad(shearN,s.xy,nx.xy,ny.xy).rgb;
  vec2 left=vec2(0.), under=vec2(0.);
  if(weights.x>0.) left=textureGrad(shearN,s.zy,nx.zy,ny.zy).rg*2.-1.;
  if(weights.y>0.) under=textureGrad(shearN,s.xz,nx.xz,ny.xz).rg*2.-1.;
  vec2 slope=(top.xy*2.-1.)*tilt/length(projection.xy);
  vec3 n=vec3(slope,0.)*weights.z + vec3(0.,left.yx)*weights.x + vec3(under.x,0.,under.y)*weights.y;
  vec2 hairline=texture2D(veinsN,v.xy).rg*2.-1.;
  vec3 spall=vec3(faceRock.rg-.502,0.)*weights.z
        +vec3(0.,cutRock.gr-.502)*weights.x+vec3(crownRock.r-.502,0.,crownRock.g-.502)*weights.y;
  vec2 facet=fleck.rg-.502;
  vec3 grainSlope=vec3(facet,0.)*weights.z+vec3(0.,facet.yx)*weights.x+vec3(facet.x,0.,facet.y)*weights.y;
  #if defined(SEAM)
  ${seamNormal}
  #elif defined(DEPOSIT_MAP)
  ${riftNormal}
  #else
  vec2 strata=vec2(-.27,1.)*(layers.g-.502)*(.08+.89*mica);
  n=(.39-.21*polish)*n+spall*.78+vec3(strata+hairline*.37,0.)*weights.z+grainSlope*1.24;
  float crystal=smoothstep(.54,.78,fleck.b)*smoothstep(.13,.45,feldspar.g);
  roughnessFactor = clamp(.295+.65*top.b-.31*crystal+.08*skin+chalk*.15,.33,1.);
  #endif
  roughnessFactor=mix(roughnessFactor,.98,max(.59*plants.x,plants.y));
  n+=.64*plants.y*grainSlope;
  n -= stoneNormal*dot(n,stoneNormal);
  normal = normalize(mat3(viewMatrix)*(stoneNormal+n*mix(1.,.5,broad)))*faceDirection;
`

export class Stone {
  readonly group = new Group()
  readonly ready: Promise<void>
  private light = new ContactLight()
  private readonly cracks = new CrackLight()
  private readonly residue = new Chalk()
  private readonly dust = new Dust()
  private readonly growth = Array.from({ length: 6 }, () => new Vector2())
  private readonly grass: LedgeGrass

  static async loadScans(face: Granite['face']) {
    const map = async (id: string, colour = false) => {
      const tex = await loadTexture(`${import.meta.env.BASE_URL}stone/${id}.webp`, true)
      if (!id.endsWith('-weather')) tex.wrapS = tex.wrapT = RepeatWrapping
      if (id === 'grain' || id === 'weather') tex.anisotropy = 4
      if (colour) tex.colorSpace = SRGBColorSpace
      return { value: tex }
    }
    const [minerals, shear, shearN, veins, veinsN, grain, weather] = await Promise.all([
      hasDeposits(face) ? map(`${face}-weather`) : map('quartz', true),
      map('shear', true),
      map('shear-n'),
      map('veins', true),
      map('veins-n'),
      map('grain'),
      map('weather'),
    ])
    return { minerals, shear, shearN, veins, veinsN, grain, weather }
  }

  constructor(wall: Granite, scans = Stone.loadScans(wall.face)) {
    this.grass = new LedgeGrass(wall)
    this.setGrowth(growthDefaults(wall.face))
    const maps = {
      projection: { value: new Vector4(...shearUV) },
      colonyMap: { value: colonies(wall) },
      growth: { value: this.growth },
      residue: { value: this.residue },
      slotMap: { value: this.cracks.map },
      slotArea: { value: this.cracks.area },
      ...this.light,
    }
    this.ready = scans.then((loaded) => {
      Object.assign(maps, loaded)
    })
    const mat = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.87 })
    if (hasDeposits(wall.face)) mat.defines = { ...mat.defines, DEPOSIT_MAP: 1 }
    if (wall.face === 'seam') mat.defines = { ...mat.defines, SEAM: 1 }
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, maps)
      shader.vertexShader =
        surfaceVertex +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vPoint=position; vFace=normal; vGeology=stone;`,
        )
      shader.fragmentShader =
        surfaceFragment +
        shader.fragmentShader
          .replace('#include <map_fragment>', rockColour)
          .replace('#include <normal_fragment_maps>', rockNormal)
          .replace('#include <lights_fragment_begin>', rockLighting)
          .replace(
            '#include <lights_fragment_end>',
            `
          #include <lights_fragment_end>

          #if defined(SEAM)
          ${seamBounce}
          #elif defined(DEPOSIT_MAP)
          ${riftBounce}
          #else
          reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.102,.106,.112)*occlusion;
          #endif
          ${crackLight}
        `,
          )
    }
    const flake = wall.face === 'sunward' ? wall.flake : facets(wall.flake)
    for (const geometry of [...wall.tiles, flake]) {
      const mesh = new Mesh(geometry, mat)
      mesh.receiveShadow = mesh.castShadow = true
      if (geometry instanceof Strip) {
        mesh.onBeforeRender = (_, __, camera) => geometry.frame(camera)
        mesh.onBeforeShadow = (_, __, ___, light) => geometry.frame(light)
      }
      this.group.add(mesh)
    }
    this.group.add(this.grass.mesh, this.dust.points)
  }

  setGrowth(settings: readonly Growth[]) {
    settings.forEach(({ lichen, moss }, i) => this.growth[i].set(lichen, moss))
    this.grass.setAmounts(settings.map((s) => s.grass))
  }

  reset(p: Pose) {
    this.residue.reset()
    this.dust.reset()
    this.deposit(p.limbs[0].tip)
    this.deposit(p.limbs[1].tip)
  }

  deposit(at: Vector3) {
    this.residue.deposit(at)
  }

  puff(at: Vector3, amount: number, slip: boolean) {
    this.dust.release(at, amount, slip)
  }

  update(
    p: Pose,
    dt: number,
    wind: number,
    pads: Vector3[],
    openings: readonly Vector3[],
    partner?: ContactSource,
  ) {
    this.light.update(p, pads, partner)
    this.cracks.update(openings, dt)
    this.dust.update(dt, wind)
  }
}
