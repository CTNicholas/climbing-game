import * as THREE from 'three'

// Both passes use the host renderer's depth mode, exposure and atmospheric fog.
// Direct light, ambient occlusion and cast shadows are already in the bake.
const vertexHeader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <logdepthbuf_pars_vertex>
  varying vec2 vUv;
`
const project = /* glsl */ `
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }
`
const fragmentHeader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  varying vec2 vUv;
`
const finish = /* glsl */ `
    #include <logdepthbuf_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

function groundMaterial(land: THREE.Texture, granite: THREE.Texture) {
  land.colorSpace = THREE.SRGBColorSpace
  land.anisotropy = 4
  granite.wrapS = granite.wrapT = THREE.RepeatWrapping
  return new THREE.ShaderMaterial({
    name: 'Merced · sun and relief',
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      terrain: { value: land },
      stone: { value: granite },
    },
    vertexShader:
      vertexHeader +
      /* glsl */ `
      varying vec3 vRock;
      void main() {
        vUv = uv;
        vRock = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    ` +
      project,
    fragmentShader:
      fragmentHeader +
      /* glsl */ `
      uniform sampler2D terrain;
      uniform sampler2D stone;
      varying vec3 vRock;
      void main() {
        vec3 rgb = texture2D(terrain, vUv).rgb;
        // Project extra mineral detail vertically, across steep DEM faces.
        vec3 n = normalize(cross(dFdx(vRock), dFdy(vRock)));
        float cliff = 1.0 - smoothstep(0.58, 0.92, abs(n.y));
        vec2 a = vec2(vRock.x - 0.49 * vRock.z, vRock.y + 0.12 * vRock.x);
        vec2 b = vec2(vRock.z + 0.76 * vRock.x, vRock.y - 0.28 * vRock.z);
        float detail = texture2D(stone, a / 248.0).r + 0.68 * texture2D(stone, b / 108.0).r;
        gl_FragColor = vec4(rgb * (1.0 + cliff * (detail - 0.84)), 1.0);
    ` +
      finish,
  })
}

function canopyMaterial(atlas: THREE.Texture, wind: THREE.Vector2) {
  atlas.colorSpace = THREE.SRGBColorSpace
  return new THREE.ShaderMaterial({
    name: 'Merced · conifer and oak crowns',
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      crowns: { value: atlas },
      wind: { value: wind },
    },
    vertexShader:
      vertexHeader +
      /* glsl */ `
      attribute vec3 treeRoot;
      attribute vec3 dimensions;
      attribute vec4 species;
      uniform vec2 wind;
      varying vec3 vTint;
      void main() {
        vec3 root = treeRoot / vec3(8.0, 16.0, 8.0);
        vec3 size = dimensions / 64.0;
        vec3 centre = (modelMatrix * vec4(root + vec3(0.0, size.x * 0.5, 0.0), 1.0)).xyz;
        vec3 eye = normalize(cameraPosition - centre);
        vec3 right = normalize(vec3(eye.z, 0.0, -eye.x));
        vec3 up = cross(eye, right);
        float gust = sin(wind.x + dot(root.xz, vec2(0.058, 0.072))) * wind.y;
        vec3 p = centre + right * (position.x * abs(size.y) + gust * size.x * uv.y * uv.y)
                        + up * position.y * size.z;
        vec2 tile = vec2(mod(species.x, 16.0), floor(species.x / 16.0));
        vUv = (tile + vec2(size.y < 0.0 ? 1.0 - uv.x : uv.x, 1.0 - uv.y)) / vec2(16.0, 12.0);
        vTint = species.yzw / 128.0;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
    ` +
      project,
    fragmentShader:
      fragmentHeader +
      /* glsl */ `
      uniform sampler2D crowns;
      varying vec3 vTint;
      void main() {
        vec4 leaf = texture2D(crowns, vUv);
        if (leaf.a < 0.34) discard;
        gl_FragColor = vec4(leaf.rgb * vTint, 1.0);
    ` +
      finish,
  })
}

// Shared boundary samples, independent frustum culling. The bit mask omits
// terrain hidden by intervening ridges from every viewpoint on the pitch.
function addLand(
  group: THREE.Group,
  material: THREE.Material,
  axis: Float32Array,
  heights: Int16Array,
  hidden: Uint8Array,
) {
  const cells = axis.length - 1,
    span = 64,
    edge = span + 1
  const indices = new Uint16Array(span * span * 6)
  for (let z = 0; z < cells; z += span) {
    for (let x = 0; x < cells; x += span) {
      let count = 0
      for (let j = 0; j < span; j++) {
        for (let i = 0; i < span; i++) {
          const cell = (z + j) * cells + x + i
          if (hidden[cell >> 3] & (1 << (cell & 7))) continue
          const p = j * edge + i
          indices.set([p, p + edge, p + 1, p + 1, p + edge, p + edge + 1], count)
          count += 6
        }
      }
      if (!count) continue
      const xyz = new Float32Array(edge * edge * 3),
        uv = new Float32Array(edge * edge * 2)
      for (let j = 0, k = 0; j < edge; j++) {
        for (let i = 0; i < edge; i++, k++) {
          const u = x + i,
            v = z + j
          xyz[3 * k] = axis[u]
          xyz[3 * k + 1] = heights[u + v * (cells + 1)] / 16
          xyz[3 * k + 2] = axis[v]
          uv[2 * k] = u / cells
          uv[2 * k + 1] = v / cells
        }
      }
      const tile = new THREE.BufferGeometry()
      tile.setAttribute('position', new THREE.BufferAttribute(xyz, 3))
      tile.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      tile.setIndex(new THREE.BufferAttribute(indices.slice(0, count), 1))
      tile.computeBoundingSphere()
      group.add(new THREE.Mesh(tile, material))
    }
  }
}

function addForest(
  group: THREE.Group,
  material: THREE.Material,
  data: ArrayBuffer,
  offset: number,
  counts: Uint32Array,
) {
  const plane = new THREE.PlaneGeometry(1, 1)
  const units = new THREE.Vector3(8, 16, 8)
  for (const count of counts) {
    if (!count) continue
    const roots = new Int16Array(data, offset, count * 3)
    const sizes = new Int16Array(data, offset + count * 6, count * 3)
    const appearance = new Uint8Array(data, offset + count * 12, count * 4)
    offset += count * 16
    const g = new THREE.InstancedBufferGeometry()
    g.setIndex(plane.index)
    g.setAttribute('position', plane.getAttribute('position'))
    g.setAttribute('uv', plane.getAttribute('uv'))
    g.setAttribute('treeRoot', new THREE.InstancedBufferAttribute(roots, 3))
    g.setAttribute('dimensions', new THREE.InstancedBufferAttribute(sizes, 3))
    g.setAttribute('species', new THREE.InstancedBufferAttribute(appearance, 4))
    g.instanceCount = count
    const bounds = new THREE.Box3().setFromArray(roots)
    bounds.min.divide(units)
    bounds.max.divide(units)
    g.boundingSphere = bounds.expandByScalar(80).getBoundingSphere(new THREE.Sphere())
    const stand = new THREE.Mesh(g, material)
    stand.renderOrder = 1
    group.add(stand)
  }
}

export class Valley {
  readonly group = new THREE.Group()
  readonly ready: Promise<void>
  private readonly wind = new THREE.Vector2()

  constructor() {
    this.group.name = 'Merced Valley'
    this.group.renderOrder = 1 // let the foreground wall reject covered fragments first
    const base = `${import.meta.env?.BASE_URL ?? '/'}valley/`
    const texture = new THREE.TextureLoader().setPath(base)
    const file = new THREE.FileLoader().setPath(base).setResponseType('arraybuffer')
    this.ready = Promise.all([
      file.loadAsync('sierra.bin'),
      texture.loadAsync('merced.webp'),
      texture.loadAsync('granite.webp'),
      texture.loadAsync('crowns.webp'),
    ]).then(([data, land, rock, crowns]) => {
      if (!(data instanceof ArrayBuffer)) throw new Error('Expected a packed Sierra height field')
      const header = new Uint32Array(data, 0, 18)
      if (header[0] !== 0x594f5302) throw new Error('Incorrect Sierra bake version')
      const axis = new Float32Array(data, header.byteLength, header[1] + 1)
      const y = new Int16Array(data, axis.byteOffset + axis.byteLength, axis.length ** 2)
      const hidden = new Uint8Array(data, y.byteOffset + y.byteLength, header[1] ** 2 / 8)
      land.flipY = crowns.flipY = false
      addLand(this.group, groundMaterial(land, rock), axis, y, hidden)
      addForest(
        this.group,
        canopyMaterial(crowns, this.wind),
        data,
        hidden.byteOffset + hidden.byteLength,
        header.subarray(2),
      )
    })
  }

  update(time: number, wind: number): void {
    this.wind.set(time * 1.15, 0.002 + 0.006 * Math.min(1.5, Math.abs(wind)))
  }
}
