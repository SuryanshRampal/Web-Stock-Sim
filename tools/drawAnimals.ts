// Draws the bull and the bear for the front page, in the style of an old
// banknote engraving. Both heads are simple 3D shapes facing the same way, so
// the two pictures line up when one uncovers the other.
//
// Run with: node tools/drawAnimals.ts <output folder> [size in pixels] [preview]

import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

type Point = [number, number, number]
type Distance = (x: number, y: number, z: number) => number

interface Animal {
  shape: Distance // how far a point is from the surface
  colour: Distance // how bright the surface is at a point, from 0 to 1
  lightLines: boolean // true draws the light areas, for use on dark paper
}

// ---------- Building blocks for 3D shapes ----------

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

function ellipsoid(x: number, y: number, z: number, c: Point, r: Point): number {
  const dx = (x - c[0]) / r[0]
  const dy = (y - c[1]) / r[1]
  const dz = (z - c[2]) / r[2]
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz)
  const k1 = Math.sqrt((dx / r[0]) ** 2 + (dy / r[1]) ** 2 + (dz / r[2]) ** 2)
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}

// A rod from a to b whose thickness changes from ra to rb.
function rod(x: number, y: number, z: number, a: Point, b: Point, ra: number, rb: number): number {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]
  const px = x - a[0], py = y - a[1], pz = z - a[2]
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1)
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t)
}

// Joins two shapes with a soft seam.
function join(a: number, b: number, softness: number): number {
  const h = Math.max(softness - Math.abs(a - b), 0) / softness
  return Math.min(a, b) - (h * h * softness) / 4
}

// Cuts shape b out of shape a, with a soft edge.
const carve = (a: number, b: number, softness: number) => -join(-a, b, softness)

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Smooth random bumps from 0 to 1, used for fur.
function noise(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const fx = x - ix, fy = y - iy, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz)
  let total = 0
  for (let i = 0; i < 8; i++) {
    const dx = i & 1, dy = (i >> 1) & 1, dz = i >> 2
    total +=
      hash(ix + dx, iy + dy, iz + dz) *
      (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w)
  }
  return total
}

// ---------- The two heads ----------
// x is mirrored, so only one side of each head is described.

// A horn is a smooth curve pulled towards four points, thinning to a tip.
const hornPath: Point[] = []
const hornWidth: number[] = []
for (let i = 0; i <= 14; i++) {
  const t = i / 14
  const a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), e = t ** 3
  hornPath.push([
    0.4 * a + 1.15 * b + 1.75 * c + 1.2 * e,
    0.78 * a + 0.72 * b + 1.1 * c + 1.92 * e,
    -0.05 * a - 0.12 * b + 0.1 * c + 0.34 * e,
  ])
  hornWidth.push(0.2 * (1 - t) ** 0.75 + 0.012)
}

function hornDistance(x: number, y: number, z: number): number {
  // Skip the slow part when the point is nowhere near a horn.
  const rough = ellipsoid(x, y, z, [0.95, 1.2, 0.08], [0.85, 1.0, 0.6])
  if (rough > 0.3) return rough
  let d = 99
  for (let i = 0; i < hornPath.length - 1; i++) {
    d = join(d, rod(x, y, z, hornPath[i], hornPath[i + 1], hornWidth[i], hornWidth[i + 1]), 0.03)
  }
  return d
}

const bull: Animal = {
  lightLines: false,
  shape(sx, y, z) {
    const x = Math.abs(sx)
    // Skull, narrowing down to the muzzle.
    let d = ellipsoid(x, y, z, [0, 0.42, -0.05], [0.6, 0.55, 0.5])
    d = join(d, rod(x, y, z, [0, 0.25, 0.05], [0, -0.68, 0.42], 0.47, 0.34), 0.2)
    d = join(d, ellipsoid(x, y, z, [0.34, -0.12, 0.0], [0.28, 0.5, 0.36]), 0.2) // cheek
    d = join(d, ellipsoid(x, y, z, [0, -0.82, 0.5], [0.47, 0.27, 0.31]), 0.16) // muzzle
    d = join(d, ellipsoid(x, y, z, [0, -1.07, 0.38], [0.31, 0.14, 0.27]), 0.06) // chin
    d = join(d, ellipsoid(x, y, z, [0.42, 0.33, 0.3], [0.17, 0.1, 0.17]), 0.12) // brow
    d = carve(d, ellipsoid(x, y, z, [0.49, 0.15, 0.42], [0.13, 0.09, 0.1]), 0.1) // eye socket
    d = Math.min(d, ellipsoid(x, y, z, [0.44, 0.15, 0.34], [0.1, 0.085, 0.1])) // eye
    d = carve(d, ellipsoid(x, y, z, [0.25, -0.78, 0.76], [0.09, 0.075, 0.13]), 0.06) // nostril
    // Curly hair between the horns.
    const tuft = ellipsoid(x, y, z, [0, 0.82, 0.2], [0.36, 0.34, 0.28])
    d = join(d, tuft < 0.2 ? tuft - 0.09 * noise(sx * 8, y * 5, z * 8) : tuft - 0.09, 0.08)
    // Ears hang out to the side, under the horns.
    let ear = ellipsoid(x, y + (x - 0.6) * 0.22, z, [0.88, 0.5, -0.12], [0.36, 0.14, 0.1])
    ear = carve(ear, ellipsoid(x, y + (x - 0.6) * 0.22, z, [0.92, 0.5, 0.0], [0.26, 0.08, 0.08]), 0.04)
    d = join(d, ear, 0.07)
    d = join(d, hornDistance(x, y, z), 0.05)
    // Neck and shoulders.
    d = join(d, ellipsoid(x, y, z, [0, -0.5, -1.0], [1.05, 1.25, 0.75]), 0.2)
    return join(d, ellipsoid(x, y, z, [0, -1.75, -0.9], [1.75, 0.95, 0.8]), 0.3)
  },
  colour(sx, y, z) {
    const x = Math.abs(sx)
    if (hornDistance(x, y, z) < 0.02) return clamp(2.6 - y * 1.25, 0.25, 1)
    if (Math.hypot(x - 0.5, y - 0.185, z - 0.42) < 0.032) return 4 // glint in the eye
    if (ellipsoid(x, y, z, [0.44, 0.15, 0.34], [0.1, 0.085, 0.1]) < 0.012) return 0.02
    if (ellipsoid(x, y, z, [0.25, -0.78, 0.74], [0.1, 0.085, 0.15]) < 0.0) return 0.05
    if (Math.abs(y + 0.985 - x * x * 0.25) < 0.018 && z > 0.4) return 0.1 // mouth
    const coat = 0.62 + 0.25 * noise(sx * 14, y * 5, z * 14)
    return z < -0.3 ? coat * 0.75 : coat
  },
}

const bear: Animal = {
  lightLines: true,
  shape(sx, y, z) {
    const x = Math.abs(sx)
    let d = ellipsoid(x, y, z, [0, 0.35, -0.05], [0.8, 0.66, 0.62])
    d = join(d, ellipsoid(x, y, z, [0.48, -0.05, -0.05], [0.46, 0.5, 0.45]), 0.2) // cheek
    d = join(d, rod(x, y, z, [0, 0.0, 0.3], [0, -0.42, 0.82], 0.38, 0.22), 0.2) // muzzle
    d = join(d, ellipsoid(x, y, z, [0, -0.62, 0.62], [0.2, 0.12, 0.24]), 0.06) // jaw
    d = join(d, ellipsoid(x, y, z, [0.31, 0.3 + (x - 0.3) * 0.35, 0.47], [0.22, 0.1, 0.15]), 0.1) // brow
    d = carve(d, ellipsoid(x, y, z, [0.33, 0.15, 0.62], [0.12, 0.08, 0.1]), 0.1) // eye socket
    d = Math.min(d, ellipsoid(x, y, z, [0.31, 0.15, 0.5], [0.075, 0.07, 0.075])) // eye
    d = join(d, ellipsoid(x, y, z, [0, -0.3, 1.02], [0.17, 0.115, 0.1]), 0.04) // nose
    // Round ears with a hollow in front.
    let ear = ellipsoid(x, y, z, [0.66, 0.95, -0.15], [0.28, 0.28, 0.15])
    ear = carve(ear, ellipsoid(x, y, z, [0.66, 0.95, 0.02], [0.17, 0.18, 0.1]), 0.06)
    d = join(d, ear, 0.1)
    d = join(d, ellipsoid(x, y, z, [0, -0.7, -0.75], [1.25, 1.15, 0.8]), 0.25) // neck
    d = join(d, ellipsoid(x, y, z, [0, -1.75, -0.8], [1.9, 1.0, 0.9]), 0.3) // shoulders
    // Shaggy fur, everywhere but the front of the face.
    const furry = clamp((0.75 - z) * 1.6, 0, 1)
    return d - 0.075 * furry * noise(sx * 11, y * 4.5, z * 11)
  },
  colour(sx, y, z) {
    const x = Math.abs(sx)
    // The eyes stay bright, so they shine out of the dark.
    if (Math.hypot(x - 0.3, y - 0.175, z - 0.57) < 0.036) return 5
    if (ellipsoid(x, y, z, [0.31, 0.15, 0.5], [0.075, 0.07, 0.075]) < 0.012) return 0.04
    if (ellipsoid(x, y, z, [0, -0.3, 1.02], [0.17, 0.115, 0.1]) < 0.012) return 0.16
    if (x < 0.012 && y < -0.4 && y > -0.55 && z > 0.5) return 0.1
    if (Math.abs(y + 0.55 - x * x * 1.1) < 0.016 && z > 0.5) return 0.08 // mouth
    const coat = 0.5 + 0.5 * noise(sx * 20, y * 6, z * 20)
    return z > 0.6 ? Math.max(coat, 0.85) : coat
  },
}

// ---------- Drawing ----------

const TURN = -0.3 // the heads look slightly to one side
const TILT = 0.2 // and are seen from slightly above
const VIEW = 2.15 // half the width of the picture, in 3D units
const CENTRE_Y = 0.2
const LINES = 136 // how many engraved lines fit in the picture

function draw(animal: Animal, size: number): Uint8Array {
  const depth = new Float32Array(size * size).fill(-99)
  const bright = new Float32Array(size * size)
  const along = new Float32Array(size * size) // position across the engraved lines
  const across = new Float32Array(size * size) // the same, for the crossing lines

  const ct = Math.cos(TURN), st = Math.sin(TURN), ci = Math.cos(TILT), si = Math.sin(TILT)
  // Turns a point seen by the camera into a point on the model.
  const toModel = (x: number, y: number, z: number): Point => {
    const y2 = y * ci + z * si
    const z2 = -y * si + z * ci
    return [x * ct + z2 * st, y2, -x * st + z2 * ct]
  }
  const distance = (x: number, y: number, z: number) => animal.shape(...toModel(x, y, z))

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) / size) * 2 * VIEW - VIEW
      const y = VIEW - ((row + 0.5) / size) * 2 * VIEW + CENTRE_Y

      // Walk from the camera towards the model until the surface is reached.
      let z = 2
      let d = 1
      for (let step = 0; step < 90 && z > -2.4; step++) {
        d = distance(x, y, z)
        if (d < 0.002) break
        z -= d * 0.75
      }
      if (d >= 0.01) continue

      const e = 0.006
      let nx = distance(x + e, y, z) - distance(x - e, y, z)
      let ny = distance(x, y + e, z) - distance(x, y - e, z)
      let nz = distance(x, y, z + e) - distance(x, y, z - e)
      const length = Math.hypot(nx, ny, nz) || 1
      nx /= length
      ny /= length
      nz /= length

      // Light from the upper left, darker in the creases.
      const light = Math.max(0, nx * -0.52 + ny * 0.56 + nz * 0.64)
      const open = clamp(distance(x + nx * 0.16, y + ny * 0.16, z + nz * 0.16) / 0.16, 0, 1)
      const [mx, my, mz] = toModel(x, y, z)
      const i = row * size + col
      depth[i] = z
      bright[i] = (0.1 + 0.95 * light) * (0.35 + 0.65 * open) * animal.colour(mx, my, mz)
      along[i] = my * 0.94 - mz * 0.5
      across[i] = mx * 0.72 + my * 0.62 + mz * 0.3
    }
  }

  // How much ink one set of lines puts on a pixel. Thicker lines look darker.
  const spacing = (2 * VIEW) / LINES
  const lineInk = (field: Float32Array, i: number, thickness: number) => {
    const gx = (field[i + 1] - field[i - 1]) / 2
    const gy = (field[i + size] - field[i - size]) / 2
    const pixel = Math.max(Math.hypot(gx, gy) / spacing, 1e-4)
    const position = field[i] / spacing
    const away = Math.abs(position - Math.floor(position) - 0.5)
    // Where lines get too close to tell apart, use a flat tone.
    if (pixel > 0.45) return thickness
    return clamp((thickness / 2 - away) / pixel + 0.5, 0, 1)
  }

  const ink = new Uint8Array(size * size)
  for (let row = 1; row < size - 1; row++) {
    for (let col = 1; col < size - 1; col++) {
      const i = row * size + col
      if (depth[i] < -90) continue
      const tone = clamp(Math.pow(bright[i], 0.8) * 1.12, 0, 1)
      let amount: number
      if (animal.lightLines) {
        amount = lineInk(along, i, tone < 0.07 ? 0 : 0.06 + tone * 0.8)
      } else {
        const dark = 1 - tone
        amount = lineInk(along, i, dark < 0.06 ? 0 : 0.05 + dark * 0.78)
        // Cross the lines in the darkest parts.
        if (dark > 0.6) amount = Math.max(amount, lineInk(across, i, (dark - 0.6) * 1.2))
        // A thin outline where one part is in front of another.
        const jump = Math.max(
          depth[i] - depth[i - 1], depth[i] - depth[i + 1],
          depth[i] - depth[i - size], depth[i] - depth[i + size],
        )
        if (jump > 0.1) amount = 1
      }
      // Fade out towards the bottom and the sides of the shoulders.
      const down = row / size
      const side = Math.abs(col / size - 0.5) * 2
      const fade = clamp((0.985 - down) / 0.17, 0, 1) * clamp((0.98 - side) / 0.2, 0, 1)
      ink[i] = Math.round(255 * amount * fade)
    }
  }
  return ink
}

// ---------- Saving as PNG ----------

function crc(bytes: Uint8Array): number {
  let c = ~0
  for (const byte of bytes) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  }
  return ~c >>> 0
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc(body), body.length + 4)
  return out
}

// Saves pixels as a PNG. channels is 2 for grey + see-through, or 3 for colour.
function savePng(path: string, size: number, channels: 2 | 3, pixels: Uint8Array) {
  const rows = Buffer.alloc(size * (size * channels + 1))
  for (let row = 0; row < size; row++) {
    const from = row * size * channels
    rows.set(pixels.subarray(from, from + size * channels), row * (size * channels + 1) + 1)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = channels === 2 ? 4 : 2
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  writeFileSync(path, Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]))
}

const [folder = '.', sizeText = '1400', preview] = process.argv.slice(2)
const size = Number(sizeText)

for (const [name, animal] of Object.entries({ bull, bear })) {
  const ink = draw(animal, size)
  if (preview) {
    // Show the drawing on its paper colour, to check how it looks.
    const paper = animal.lightLines ? [28, 20, 18] : [246, 224, 210]
    const line = animal.lightLines ? [246, 224, 210] : [30, 23, 21]
    const pixels = new Uint8Array(size * size * 3)
    for (let i = 0; i < size * size; i++) {
      for (let c = 0; c < 3; c++) {
        pixels[i * 3 + c] = paper[c] + ((line[c] - paper[c]) * ink[i]) / 255
      }
    }
    savePng(`${folder}/${name}-preview.png`, size, 3, pixels)
  } else {
    // Only the see-through part matters. The page gives the lines their colour.
    const pixels = new Uint8Array(size * size * 2)
    for (let i = 0; i < size * size; i++) pixels[i * 2 + 1] = ink[i]
    savePng(`${folder}/${name}.png`, size, 2, pixels)
  }
}
