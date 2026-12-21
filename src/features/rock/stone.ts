import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  Points,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  Vector4,
} from 'three'
import { clamp } from '../../core/math'
import { Granite, shearUV } from './geology'
import { ContactLight, type ContactSource } from './contact-light'
import type { Pose } from '../../core/rig'

const surfaceVertex = /* glsl */ `
  attribute vec3 stone;
  varying vec3 vPoint, vFace, vGeology;
`
const surfaceFragment = /* glsl */ `
  varying vec3 vPoint, vFace, vGeology;
  uniform sampler2D quartz, shear, shearN, veins, veinsN, grain, weather, residue;
  uniform vec4 projection;
  uniform vec4 contactAO[14];
  uniform vec3 fingerPads[20];
  uniform bool paired;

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
    return texture2D(tex,p.xy,-.36).rgb*w.z + texture2D(tex,p.zy,-.36).rgb*w.x
         + texture2D(tex,p.xz,-.36).rgb*w.y;
  }
`

const rockColour = /* glsl */ `

  vec3 average = normalize(vFace);
  vec3 facet = normalize(cross(dFdx(vPoint),dFdy(vPoint)))*(gl_FrontFacing ? 1. : -1.);
  float corner = 1.-smoothstep(.77,.993,dot(average,facet));
  vec3 stoneNormal = normalize(mix(average,facet,.12+.74*corner));
  vec3 weights = pow(abs(mix(average,stoneNormal,.55))+vec3(.035,.035,.069),vec3(3.8));
  weights /= dot(weights,vec3(1.));
  float distanceOut = length(vViewPosition);
  float broad = smoothstep(5.,65.,distanceOut);
  mat2 tilt=mat2(projection.x,-projection.y,projection.y,projection.x);
  vec3 s=vec3(tilt*vPoint.xy+projection.zw,vPoint.z*length(projection.xy)+.38);
  vec3 v=vPoint*.174+vec3(.51,.26,.16);
  vec3 fleck = slab(grain,vPoint*1.36,weights);
  vec3 bed = slab(shear,s,weights);
  vec3 cracks = slab(veins,v,weights);
  vec3 feldspar = slab(quartz,vPoint*.443+vec3(.41,.28,.06),weights);

  vec3 joint=vPoint*.367+vec3(.52,.22,.43);
  vec4 faceRock=texture2D(weather,joint.xy,-.48);
  vec4 cutRock=texture2D(weather,joint.zy,-.48);
  vec4 crownRock=texture2D(weather,joint.xz,-.48);
  vec4 rind=faceRock*weights.z+cutRock*weights.x+crownRock*weights.y;
  float bloom=texture2D(weather,mat2(.72,.43,-.43,.72)*(vPoint.xy+.29*vPoint.z)+vec2(.35,.6),-.42).a;
  float mica=smoothstep(.58,.96,vGeology.y+.67*(.3-feldspar.g)+.72*(.52-rind.b));
  float rust=smoothstep(.31,.93,vGeology.z+.82*(feldspar.r-feldspar.b)-.15*mica);
  float wear=smoothstep(.68,1.04,vGeology.x)*smoothstep(.47,.97,average.z);
  float skin=smoothstep(.415,.70,bloom*.45*weights.z+rind.a*.61+mica*.28+.49*(.30-bed.g));
  float seam=smoothstep(.15,.36,rind.b)*smoothstep(.055,.18,cracks.g);
  float polish=clamp(.62*wear+.36*rind.b-.23*mica,0.,1.);
  vec3 granite=mix(vec3(.304,.297,.283),vec3(.363,.267,.192),rust);
  granite=mix(granite,vec3(.143,.149,.155),mica*.73);
  vec3 rock=granite*mix(vec3(1.),clamp(bed*3.17,.22,1.85),.44-.31*polish);
  rock*=clamp(.65+1.14*mix(vec3(feldspar.g),feldspar,.26),.60,1.42);
  rock*=clamp(.74+.88*mix(vec3(cracks.g),cracks,.48),.59,1.34);
  rock*=clamp(1.+(rind.b-.51)*1.27,.32,1.46)*(.57+.43*seam);
  rock=mix(rock,rock*vec3(.34,.39,.365),skin*.79);
  rock *= clamp(1.+(1.31+.42*mica)*(fleck.b-.485),.19,1.72);
  vec3 streak = slab(veins,vPoint*vec3(.059,.013,.034),weights);
  rock *= mix(vec3(1.),.32+1.87*streak,broad);
  vec2 chalkUV=(vPoint.xy+vec2(2.,2.25))/vec2(4.,8.);
  float chalk = texture2D(residue, chalkUV).r;
  rock = mix(rock, vec3(.97,.975,1.), chalk*(.57+fleck.b*.66));
  float occlusion = mix(1.,vGeology.x,.75)*contactShade(0);
  if(paired) occlusion*=contactShade(1);
  diffuseColor.rgb *= rock*clamp(occlusion,.048,1.18);
`
const rockNormal = /* glsl */ `

  vec3 top=texture2D(shearN,s.xy,-.3).rgb;
  vec2 left=texture2D(shearN,s.zy,-.3).rg*2.-1.;
  vec2 under=texture2D(shearN,s.xz,-.3).rg*2.-1.;
  vec2 slope=(top.xy*2.-1.)*tilt/length(projection.xy);
  vec3 n=vec3(slope,0.)*weights.z + vec3(0.,left.yx)*weights.x + vec3(under.x,0.,under.y)*weights.y;
  vec2 hairline=texture2D(veinsN,v.xy).rg*2.-1.;
  vec3 spall=vec3(faceRock.rg-.502,0.)*weights.z
        +vec3(0.,cutRock.gr-.502)*weights.x+vec3(crownRock.r-.502,0.,crownRock.g-.502)*weights.y;
  n=(.44-.29*polish)*n+spall*1.10+vec3(hairline*.29+(fleck.rg-.502)*1.38,0.)*weights.z;
  n -= stoneNormal*dot(n,stoneNormal);
  normal = normalize(mat3(viewMatrix)*(stoneNormal+n*mix(1.,.5,broad)))*faceDirection;

  float crystal=smoothstep(.54,.78,fleck.b)*smoothstep(.13,.45,feldspar.g);
  roughnessFactor = clamp(.295+.65*top.b-.31*crystal+.08*skin+chalk*.15,.33,1.);
`

const N = 1024
const particles = 128
export class Stone {
  readonly group = new Group()
  private light = new ContactLight()
  private chalk = new Uint8Array(N * N * 2)
  private residue = new DataTexture(this.chalk, N, N * 2, RedFormat)
  private dust = new BufferGeometry()
  private origins = new Float32Array(3 * particles)
  private velocity = new Float32Array(3 * particles)
  private life = new Float32Array(particles)
  private cursor = 0
  private seed = 1327
  private random() {
    return (this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0) / 4294967296
  }

  constructor(wall: Granite) {
    const loader = new TextureLoader()
    const map = (id: string, colour = false) => {
      const tex = loader.load(`${import.meta.env.BASE_URL}stone/${id}.webp`)
      tex.wrapS = tex.wrapT = RepeatWrapping
      tex.anisotropy = 12
      if (colour) tex.colorSpace = SRGBColorSpace
      return { value: tex }
    }
    this.residue.magFilter = this.residue.minFilter = LinearFilter
    this.residue.needsUpdate = true
    const maps = {
      quartz: map('quartz', true),
      shear: map('shear', true),
      shearN: map('shear-n'),
      veins: map('veins', true),
      veinsN: map('veins-n'),
      grain: map('grain'),
      weather: map('weather'),
      projection: { value: new Vector4(...shearUV) },
      residue: { value: this.residue },
      ...this.light,
    }
    const mat = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.87 })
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
          .replace(
            '#include <lights_fragment_end>',
            `
          #include <lights_fragment_end>

          reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.102,.106,.112)*occlusion;
        `,
          )
    }
    for (const geometry of [wall.slab, wall.flake]) {
      const mesh = new Mesh(geometry, mat)
      mesh.receiveShadow = mesh.castShadow = true
      this.group.add(mesh)
    }
    this.dust.setAttribute('position', new BufferAttribute(this.origins, 3))
    this.dust.setAttribute('life', new BufferAttribute(this.life, 1))
    const motes = new Points(
      this.dust,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
        attribute float life;
        varying float falloff;
        void main(){
          vec4 v = modelViewMatrix * vec4(position,1.);
          gl_Position = projectionMatrix*v;
          gl_PointSize = clamp(5.*(1.45-life)/-v.z,1.,19.);
          falloff=life;
        }`,
        fragmentShader: /* glsl */ `
        varying float falloff;
        void main(){
          vec2 d=2.*gl_PointCoord-1.;
          gl_FragColor=vec4(.91,.88,.81,.46*falloff*max(0.,1.-dot(d,d)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    )
    motes.frustumCulled = false
    this.group.add(motes)
  }

  reset(p: Pose) {
    this.chalk.fill(0)
    this.life.fill(0)
    this.seed = 1327
    this.deposit(p.limbs[0].tip)
    this.deposit(p.limbs[1].tip)
  }

  deposit(at: Vector3) {
    const x = ((at.x + 2) * N) / 4,
      y = ((at.y + 2.25) * N) / 4

    for (let k = 0; k < 4; k++) {
      const dx = x + (k - 1.5) * 5,
        dy = y + this.random() * 5
      for (let n = 0; n < 245; n++) {
        const r = this.random() ** 2
        const i = Math.floor(dx + (this.random() - 0.5) * (6 + 12 * r))
        const j = Math.floor(dy - this.random() * (4 + 26 * r))
        if (i < 1 || i >= N - 1 || j < 1 || j >= N * 2 - 1) continue
        const a = j * N + i
        this.chalk[a] = Math.min(199, this.chalk[a] + 28 + this.random() * 56)
      }
    }
    this.residue.needsUpdate = true
  }

  puff(at: Vector3, amount: number) {
    for (let i = 0; i < 24 * amount; i++) {
      const k = this.cursor++ % particles
      this.origins[k * 3] = at.x + (this.random() - 0.5) * 0.085
      this.origins[k * 3 + 1] = at.y - 0.02
      this.origins[k * 3 + 2] = at.z + 0.017
      this.velocity[k * 3] = (this.random() - 0.42) * 0.27
      this.velocity[k * 3 + 1] = (this.random() - 0.52) * 0.22
      this.velocity[k * 3 + 2] = this.random() * 0.24
      this.life[k] = 0.32 + 0.68 * this.random()
    }
  }

  update(p: Pose, dt: number, wind: number, pads: Vector3[], partner?: ContactSource) {
    this.light.update(p, pads, partner)
    for (let i = 0; i < particles; i++)
      if (this.life[i] > 0) {
        this.life[i] = clamp(this.life[i] - dt * 1.44)
        this.velocity[3 * i] += wind * dt * 0.32
        this.velocity[3 * i + 1] -= dt * 0.91
        for (let j = i * 3; j < i * 3 + 3; j++) this.origins[j] += this.velocity[j] * dt
      }
    this.dust.attributes.position.needsUpdate = this.dust.attributes.life.needsUpdate = true
  }
}
