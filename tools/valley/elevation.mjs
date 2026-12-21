// Mapzen Terrarium, USGS NED 1/3 arc-second for these tiles. Fetch only at
// bake time. No external services, elevation decoder or GIS coordinates ship.
import sharp from 'sharp'

const lat = (37.72864 * Math.PI) / 180
const lon = -119.63746
const centreX = (lon + 180) / 360
const centreY = (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2
const circumference = 40075016.686 * Math.cos(lat)
const lerp = (a, b, t) => a + t * (b - a)

async function tile(zoom, x, y) {
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${x}/${y}.png`
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const source = response.headers.get('x-amz-meta-x-imagery-sources')
  if (source !== 'ned13/imgn38w120_13.tif') throw new Error(`Check source/rights: ${url} (${source})`)
  const { data, info } = await sharp(Buffer.from(await response.arrayBuffer()))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== 256 || info.height !== 256 || info.channels !== 3) throw new Error(url)
  return data
}

async function mosaic(zoom, x0, y0, cols, rows) {
  const width = cols * 256
  const a = new Float32Array(width * rows * 256)
  const scale = 256 * 2 ** zoom
  const u = centreX * scale - x0 * 256 - 0.5
  const v = centreY * scale - y0 * 256 - 0.5
  const metres = circumference / scale
  for (let row = 0; row < rows; ++row) {
    await Promise.all(
      Array.from({ length: cols }, async (_, col) => {
        const rgb = await tile(zoom, x0 + col, y0 + row)
        for (let i = 0; i < 65536; ++i) {
          a[(row * 256 + (i >> 8)) * width + col * 256 + (i & 255)] =
            rgb[i * 3] * 256 + rgb[i * 3 + 1] + rgb[i * 3 + 2] / 256 - 32768
        }
      }),
    )
  }
  return (east, south) => {
    const x = Math.max(0, Math.min(width - 1.001, u + east / metres))
    const y = Math.max(0, Math.min(rows * 256 - 1.001, v + south / metres))
    const i = (y | 0) * width + (x | 0)
    return lerp(lerp(a[i], a[i + 1], x % 1), lerp(a[i + width], a[i + width + 1], x % 1), y % 1)
  }
}

export async function elevation() {
  const coarse = await mosaic(12, 685, 1582, 3, 3)
  const detail = await mosaic(14, 2745, 6334, 4, 4)
  return (east, south) => {
    const r = Math.max(Math.abs(east), Math.abs(south))
    if (r >= 2600) return coarse(east, south)
    if (r <= 2200) return detail(east, south)
    return lerp(detail(east, south), coarse(east, south), (r - 2200) / 400)
  }
}

if (process.argv.includes('--survey')) {
  const dem = await elevation()
  console.log('Relief, 100 m columns, east -5000…5000. North up. + marks the Nose.')
  const shade = [1130, 1170, 1190, 1205, 1215, 1240, 1290, 1370, 1480, 1630, 1800, 1980, 2170, 2350, 2550]
  for (let z = -2000; z <= 4000; z += 100) {
    let s = `${String(z).padStart(5)} `
    for (let x = -5000; x <= 5000; x += 100) {
      const h = dem(x, z)
      s += !x && !z ? '+' : ' .,:;-=~^*/HX#%@'[shade.filter((v) => h > v).length]
    }
    console.log(s)
  }
  console.log('Lowest ground in 50 m steps south along valley, at 200 m intervals east')
  for (let x = -4200; x <= 4200; x += 200) {
    const path = Array.from({ length: 81 }, (_, i) => -1000 + i * 50)
    const heights = path.map((z) => Math.round(dem(x, z)))
    const lowest = Math.min(...heights)
    console.log(
      x,
      lowest,
      path[heights.indexOf(lowest)],
      'floor:',
      path[heights.findIndex((h) => h < lowest + 24)],
      path[heights.findLastIndex((h) => h < lowest + 24)],
    )
  }
}
