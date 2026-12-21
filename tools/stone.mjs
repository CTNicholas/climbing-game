// Optional offline asset preparation. No API is contacted by the game.
import sharp from 'sharp'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'

const cache = '.work/scans'
const run = promisify(execFile)
await mkdir(cache, { recursive: true })
const fetchJpg = async (asset, map, size) => {
  const name = `${asset}_${map}_${size}k.jpg`
  try {
    return await readFile(`${cache}/${name}`)
  } catch {
    const url = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/${size}k/${asset}/${name}`
    const { stdout } = await run('curl', ['-fsSL', '--max-time', '90', url], {
      encoding: 'buffer',
      maxBuffer: 64 * 1024 * 1024,
    })
    await writeFile(`${cache}/${name}`, stdout)
    return stdout
  }
}

// Rock032 is a CC0 PBR material from ambientCG. Only extract the requested
// image from the archive, never paths or scripts contained in the download.
async function ambient() {
  const id = 'Rock032_4K-JPG'
  const file = `${cache}/${id}.zip`
  try {
    await access(file)
  } catch {
    const r = await fetch(`https://ambientcg.com/get?file=${id}.zip`)
    if (!r.ok) throw new Error(`ambientCG: ${r.status}`)
    await writeFile(file, Buffer.from(await r.arrayBuffer()))
  }
  return async (channel) =>
    (
      await run('unzip', ['-p', file, `${id}_${channel}.jpg`], {
        encoding: 'buffer',
        maxBuffer: 64 * 1024 * 1024,
      })
    ).stdout
}

async function bedrock() {
  const maps = await ambient()
  const n = 3072
  const raw = async (channel, mono = false) => {
    const b = sharp(await maps(channel)).resize(n)
    return (mono ? b.greyscale() : b).raw().toBuffer()
  }
  const [colour, ao, normal, rough] = await Promise.all([
    raw('Color'),
    raw('AmbientOcclusion', true),
    raw('NormalGL'),
    raw('Roughness', true),
  ])
  // Sun-bleached feldspar, with darker seams in the chipped surfaces.
  // The roughness channel travels with the two tangent slope components.
  for (let i = 0; i < n * n; i++) {
    const shade = Math.min(1.12, ao[i] / 226)
    for (let c = 0; c < 3; c++) {
      const k = i * 3 + c
      colour[k] = Math.min(255, (colour[k] * 1.19 + 52 - c * 3) * shade)
    }
    normal[i * 3 + 2] = rough[i]
  }
  const rgb = { raw: { width: n, height: n, channels: 3 } }
  await Promise.all([
    sharp(colour, rgb).webp({ quality: 93, effort: 5 }).toFile('public/stone/shear.webp'),
    sharp(normal, rgb)
      .webp({ quality: 96, effort: 5, smartSubsample: true })
      .toFile('public/stone/shear-n.webp'),
  ])

  // Band-limit the displacement to the collision mesh. Let the shader handle
  // the sub-centimetre fragments. The image origin in WebGL is lower left.
  const tile = sharp(await maps('Displacement'))
    .greyscale()
    .resize(384)
    .flip()
  const values = await tile.clone().raw().toBuffer()
  const base = await tile
    .clone()
    .extend({ top: 48, bottom: 48, left: 48, right: 48, extendWith: 'repeat' })
    .png()
    .toBuffer()
  const low = await sharp(base).greyscale().blur(13).raw().toBuffer()
  for (let i = 0; i < values.length; i++) {
    const x = i % 384,
      y = Math.floor(i / 384)
    const delta = values[i] - low[x + 48 + (y + 48) * 480]
    values[i] = Math.max(0, Math.min(255, Math.round(128 + 0.55 * (values[i] - 159) + 1.83 * delta)))
  }
  await writeFile('public/stone/shear.bin', values)
  console.log('Cliff shear, normal/roughness and collision relief ready')
}

async function seams() {
  const [colour, normal] = await Promise.all(
    ['diff', 'nor_gl'].map((channel) => fetchJpg('marble_cliff_05', channel, 4)),
  )
  await Promise.all([
    sharp(colour).resize(2560).webp({ quality: 94, effort: 5 }).toFile('public/stone/veins.webp'),
    sharp(normal)
      .resize(2048)
      .webp({ quality: 94, effort: 5, smartSubsample: true })
      .toFile('public/stone/veins-n.webp'),
  ])
  console.log('Mineral fractures ready')
}

async function weather() {
  const n = 2560
  const [stone, normal, lichen] = await Promise.all([
    fetchJpg('rock_face_03', 'diff', 4),
    fetchJpg('rock_face_03', 'nor_gl', 4),
    fetchJpg('lichen_rock', 'diff', 2),
  ])
  const [tone, slopes, growth] = await Promise.all([
    sharp(stone).greyscale().resize(n).raw().toBuffer(),
    sharp(normal).resize(n).raw().toBuffer(),
    sharp(lichen).resize(n).extractChannel(1).raw().toBuffer(),
  ])
  const pixels = new Uint8ClampedArray(n * n * 4)
  for (let i = 0; i < tone.length; i++) {
    pixels[4 * i] = slopes[3 * i]
    pixels[4 * i + 1] = slopes[3 * i + 1]
    pixels[4 * i + 2] = 128 + (tone[i] - 109) * 1.67
    pixels[4 * i + 3] = Math.max(24, Math.round((growth[i] - 18) * 0.42) * 4)
  }
  await sharp(pixels, { raw: { width: n, height: n, channels: 4 } })
    .webp({ quality: 94, alphaQuality: 80, smartSubsample: true, effort: 5 })
    .toFile('public/stone/weather.webp')
}

if (process.argv.includes('--weather')) {
  await weather()
} else if (process.argv.includes('--swatches')) {
  const names = [
    'rock_face',
    'rock_face_03',
    'rock_face_04',
    'rock_boulder_dry',
    'granite_wall',
    'climbing_wall',
    'climbing_wall_02',
    'climbing_wall_base',
    'marble_cliff_01',
    'marble_cliff_02',
    'marble_cliff_03',
    'marble_cliff_04',
    'marble_cliff_05',
    'marble_cliff_06',
    'marble_rock_01',
    'marble_rock_02',
    'marble_rock_03',
    'quarry_wall',
    'quarry_wall_02',
    'seaside_rock',
    'rock_01',
    'rock_04',
    'rock_05',
    'rock_06',
    'rock_08',
    'rock_2',
    'rock_3',
    'tiger_rock',
  ]
  const tiles = [],
    size = 320
  for (let k = 0; k < names.length; k += 4) {
    await Promise.all(
      names.slice(k, k + 4).map(async (id, i) => {
        const input = await fetchJpg(id, 'diff', 1)
          .then((jpg) => sharp(jpg).resize(size).png().toBuffer())
          .catch(() => null)
        if (!input) return
        const left = i * size,
          top = (k / 4) * (size + 24)
        tiles.push({ input, left, top })
        const label = Buffer.from(
          `<svg width="${size}" height="24"><text x="4" y="17" font-size="15" fill="white">${id}</text></svg>`,
        )
        tiles.push({ input: label, left, top: top + size })
      }),
    )
  }
  await sharp({
    create: {
      width: size * 4,
      height: (size + 24) * Math.ceil(names.length / 4),
      channels: 3,
      background: 'black',
    },
  })
    .composite(tiles)
    .jpeg({ quality: 94 })
    .toFile('.work/outcrops.jpg')
} else {
  await mkdir('public/stone', { recursive: true })
  await Promise.all([bedrock(), seams(), weather()])
  const diffuse = await fetchJpg('rock_boulder_dry', 'diff', 2)
  await sharp(diffuse)
    .modulate({ saturation: 0.7 })
    .linear(1.14, -28)
    .webp({ quality: 93, effort: 5 })
    .toFile('public/stone/quartz.webp')

  // A tile of mica, feldspar and quartz, ~0.52m wide. R and G encode
  // micro-relief gradients and B the albedo flecks. Generate once offline.
  let seed = 35697
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const n = 1024
  const index = (x, y) => (x & 1023) + (y & 1023) * n
  const greys = new Float32Array(n * n)
  const relief = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) {
    greys[i] = (rand() + rand() - 1) * 0.9
    relief[i] = greys[i] * 0.35 + (rand() - 0.5) * 0.22
  }
  for (let i = 0; i < 87000; i++) {
    const x0 = (rand() * n) | 0,
      y0 = (rand() * n) | 0,
      a = rand() * Math.PI,
      c = Math.cos(a),
      s = Math.sin(a)
    const rx = 1 + Math.pow(rand(), 3) * 9,
      ry = rx * (0.24 + 0.63 * rand())
    const value = rand() > 0.77 ? -0.6 - rand() * 0.48 : (rand() - 0.38) * 1.12
    const h = rand() * 0.32 + value * 0.15,
      r = Math.ceil(rx)
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const dx = (x * c - y * s) / rx,
          dy = (y * c + x * s) / ry
        if (Math.abs(dx) + Math.abs(dy) * 0.66 > 1.03 + rand() * 0.2 || Math.abs(dy) > 0.65 + rand() * 0.35)
          continue
        const k = index(x0 + x, y0 + y)
        greys[k] = 0.31 * greys[k] + value * (0.68 + rand() * 0.32)
        relief[k] = relief[k] * 0.44 + h + dx * 0.065
      }
  }
  const pixels = new Uint8ClampedArray(n * n * 3)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = index(x, y)
      pixels[3 * i] = 128 + (relief[index(x - 1, y)] - relief[index(x + 1, y)]) * 118
      pixels[3 * i + 1] = 128 + (relief[index(x, y + 1)] - relief[index(x, y - 1)]) * 118
      pixels[3 * i + 2] = 133 + greys[i] * 112
    }
  await sharp(pixels, { raw: { width: n, height: n, channels: 3 } })
    .webp({ lossless: true })
    .toFile('public/stone/grain.webp')
}
