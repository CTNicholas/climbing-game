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
import { clamp } from './core/math'
import { Granite, shearUV } from './geology'
import type { Pose } from './core/rig'

const surfaceVertex = /* glsl */ `
  attribute vec3 stone;
  varying vec3 vPoint, vFace, vGeology;
`
const surfaceFragment = /* glsl */ `
  varying vec3 vPoint, vFace, vGeology;
  uniform sampler2D quartz, shear, shearN, veins, veinsN, grain, residue;
  uniform vec4 projection;
  uniform vec4 contactAO[7];
  uniform vec3 fingerPads[10];

  // Keep the scale of inclusions on a cut edge as well as on the face.
  vec3 slab(sampler2D tex, vec3 p, vec3 w) {
    return texture2D(tex,p.xy,-.36).rgb*w.z + texture2D(tex,p.zy,-.36).rgb*w.x
         + texture2D(tex,p.xz,-.36).rgb*w.y;
  }
`

const rockColour = /* glsl */ `
  // A vertex normal averaged across a lip would make a vertical cut look
  // round. Recover its actual plane where the incident faces diverge.
  vec3 average = normalize(vFace);
  vec3 facet = normalize(cross(dFdx(vPoint),dFdy(vPoint)))*(gl_FrontFacing ? 1. : -1.);
  float corner = 1.-smoothstep(.65,.988,dot(average,facet));
  vec3 stoneNormal = normalize(mix(average,facet,.09+.66*corner));
  vec3 weights = pow(abs(average)+vec3(0.,0.,.16),vec3(5.));
  weights /= dot(weights,vec3(1.));
  float distanceOut = length(vViewPosition);
  float broad = smoothstep(5.,65.,distanceOut);
  mat2 tilt=mat2(projection.x,-projection.y,projection.y,projection.x);
  vec3 s=vec3(tilt*vPoint.xy+projection.zw,vPoint.z*length(projection.xy)+.38);
  vec3 v=vPoint*.155+vec3(.51,.26,.16);
  vec3 fleck = slab(grain,vPoint*1.52,weights);
  vec3 bed = slab(shear,s,weights);
  vec3 cracks = slab(veins,v,weights);
  vec3 feldspar = slab(quartz,vPoint*.443+vec3(.41,.28,.06),weights);

  // Dark seams cut through both the pale intrusions and the older patina.
  // Use the contrast of each band, rather than averaging the photographs.
  float dark = smoothstep(.49,.82,vGeology.y+(.30-feldspar.g)*.85);
  float rust = smoothstep(.42,1.1,vGeology.z+1.35*(feldspar.r-feldspar.b));
  vec3 rock = bed * clamp(.74+.79*feldspar,.63,1.45);
  rock *= clamp(.40+2.16*mix(vec3(cracks.g),cracks,.6),.25,1.58);
  rock *= mix(vec3(.91,.97,1.12),vec3(1.14,1.025,.92),rust);
  rock *= mix(vec3(1.07,1.08,1.09),vec3(.75,.79,.85),dark);
  rock *= clamp(1.+1.72*(fleck.b-.486),.12,1.85);
  vec3 streak = slab(veins,vPoint*vec3(.059,.013,.034),weights);
  rock *= mix(vec3(1.),.32+1.87*streak,broad);
  vec2 chalkUV=(vPoint.xy+vec2(2.,2.25))/vec2(4.,8.);
  float chalk = texture2D(residue, chalkUV).r;
  rock = mix(rock, vec3(.97,.975,1.), chalk*(.57+fleck.b*.66));
  float occlusion = mix(1.,vGeology.x,.81);
  for(int i=0;i<7;i++){
    vec3 d=(vPoint-contactAO[i].xyz)*contactAO[i].w;
    occlusion*=1.-.42*max(0.,1.-dot(d,d));
    if(i<2 && dot(d,d)<3.6) {
      // Local occlusion at the actual flesh, including a thumb below the
      // ledge. An unweighted finger above a groove casts no dark decal.
      for(int j=0;j<5;j++){
        vec3 delta=vPoint-fingerPads[i*5+j];
        occlusion*=.42+.58*smoothstep(.000018,.00061,dot(delta,delta));
      }
    }
  }
  diffuseColor.rgb *= rock*clamp(occlusion,.048,1.18);
`
const rockNormal = /* glsl */ `
  // Tangent slopes from the displacement source, rotated back into the same
  // metre frame. Reproject on the steep underside instead of stretching XY.
  vec3 top=texture2D(shearN,s.xy,-.3).rgb;
  vec2 left=texture2D(shearN,s.zy,-.3).rg*2.-1.;
  vec2 under=texture2D(shearN,s.xz,-.3).rg*2.-1.;
  vec2 slope=(top.xy*2.-1.)*tilt/length(projection.xy);
  vec3 n=vec3(slope,0.)*weights.z + vec3(0.,left.yx)*weights.x + vec3(under.x,0.,under.y)*weights.y;
  vec2 hairline=texture2D(veinsN,v.xy).rg*2.-1.;
  n = .58*n + vec3(hairline*.48 + (fleck.rg-.502)*1.14,0.)*weights.z;
  n -= stoneNormal*dot(n,stoneNormal);
  normal = normalize(mat3(viewMatrix)*(stoneNormal+n*mix(1.,.5,broad)))*faceDirection;
  // Small exposed crystals catch the sun. Oxide and chalk stay matte.
  float crystal=smoothstep(.52,.78,fleck.b)*smoothstep(.18,.56,feldspar.g);
  roughnessFactor = clamp(.215+.76*top.b-.21*crystal+.045*rust+chalk*.15,.34,1.);
`

const N = 1024
const particles = 128
export class Stone {
  readonly group = new Group()
  private ao = Array.from({ length: 7 }, () => new Vector4(0, 0, 0, 1))
  private pads = { value: [] as Vector3[] }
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
      projection: { value: new Vector4(...shearUV) },
      residue: { value: this.residue },
      contactAO: { value: this.ao },
      fingerPads: this.pads,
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
          // Indirect return from adjacent sunlit granite, especially on the
          // small facets which turn away from the sun. Deep cuts stay dark.
          reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.165,.153,.145)*occlusion;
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
    // Deposit separated pads and a few rubbed-down streaks; not a hold marker.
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

  update(p: Pose, dt: number, wind: number, pads: Vector3[]) {
    this.pads.value = pads
    for (let i = 0; i < 7; i++) {
      const v = i < 4 ? p.limbs[i].tip : i === 4 ? p.pelvis : i === 5 ? p.chest : p.head
      this.ao[i].set(v.x, v.y, v.z, i < 4 ? 13 : i === 6 ? 3.8 : 2.65)
    }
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
