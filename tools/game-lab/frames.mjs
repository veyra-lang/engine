// Open any built game in a browser, press real keys and measure the picture.
//   node tools/game-lab/frames.mjs dist/index.html --click=#go --keys=KeyW,Space --out=shots
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
export const picture = Object.freeze({
  // Mean brightness of a frame, 0 to 1.
  dark: 0.1,
  bright: 0.86,
  // Brightness between the darkest and the lightest 5% of the picture.
  range: 0.34,
  // Hasler and Süsstrunk colourfulness. 0 is grey, above 60 is vivid.
  colour: 22,
  // Share of pixels that are pure white or pure black.
  clipped: 0.22,
  // Share of the picture that changes within half a second of play.
  motion: 0.015,
  calls: 400,
})
export async function browser() {
  const path = process.env.VEYRA_BROWSER
  return chromium.launch({
    ...(path ? { executablePath: path } : { channel: 'chromium' }),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
}
export function serve(root) {
  const server = createServer((req, res) => {
    let path = join(root, decodeURIComponent(new URL(req.url, 'http://a').pathname))
    try {
      if (!path.startsWith(root)) throw Error()
      if (statSync(path).isDirectory()) path = join(path, 'index.html')
      const body = readFileSync(path)
      res.setHeader('content-type', types[extname(path)] ?? 'application/octet-stream')
      res.end(body)
    } catch {
      res.statusCode = 404
      res.end()
    }
  })
  return new Promise(done =>
    server.listen(0, '127.0.0.1', () =>
      done({ url: 'http://127.0.0.1:' + server.address().port, close: () => server.close() }),
    ),
  )
}
// Counts what the page asks of the graphics card during one frame.
const meter = () => {
  const count = (globalThis.__meter = { calls: 0, triangles: 0, frames: 0, top: 0, dense: 0 })
  const size = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0)
  for (const Type of [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext]) {
    if (!Type) continue
    for (const name of [
      'drawArrays',
      'drawElements',
      'drawArraysInstanced',
      'drawElementsInstanced',
    ]) {
      const old = Type.prototype[name]
      if (!old) continue
      Type.prototype[name] = function (...a) {
        const many = name.endsWith('Instanced') ? a.at(-1) : 1
        count.calls++
        count.triangles += size(a[0], name.startsWith('drawArrays') ? a[2] : a[1]) * many
        return old.apply(this, a)
      }
    }
  }
  const raf = requestAnimationFrame
  let stamp = -1
  globalThis.requestAnimationFrame = f =>
    raf(t => {
      if (t !== stamp) {
        stamp = t
        count.top = Math.max(count.top, count.calls)
        count.dense = Math.max(count.dense, count.triangles)
        count.calls = count.triangles = 0
        count.frames++
      }
      f(t)
    })
}
const analyse = async ([now, before]) => {
  const read = async data => {
    const map = await createImageBitmap(await (await fetch(data)).blob())
    const canvas = new OffscreenCanvas(320, Math.round((320 * map.height) / map.width))
    const ctx = canvas.getContext('2d')
    ctx.drawImage(map, 0, 0, canvas.width, canvas.height)
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data
  }
  const a = await read(now),
    b = before && (await read(before))
  const n = a.length / 4,
    bins = new Uint32Array(256)
  let sum = 0,
    clipped = 0,
    moved = 0
  let rg = 0,
    yb = 0,
    rg2 = 0,
    yb2 = 0
  for (let i = 0; i < a.length; i += 4) {
    const [r, g, u] = [a[i], a[i + 1], a[i + 2]]
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * u
    sum += y
    bins[Math.min(255, y | 0)]++
    if (Math.min(r, g, u) > 252 || Math.max(r, g, u) < 4) clipped++
    const p = r - g,
      q = (r + g) / 2 - u
    rg += p
    yb += q
    rg2 += p * p
    yb2 += q * q
    if (b && Math.abs(r - b[i]) + Math.abs(g - b[i + 1]) + Math.abs(u - b[i + 2]) > 36) moved++
  }
  const at = share => {
    let left = share * n
    for (let i = 0; i < 256; i++) if ((left -= bins[i]) <= 0) return i / 255
    return 1
  }
  const spread = Math.sqrt(rg2 / n - (rg / n) ** 2 + yb2 / n - (yb / n) ** 2)
  return {
    light: sum / n / 255,
    range: at(0.95) - at(0.05),
    colour: spread + 0.3 * Math.hypot(rg / n, yb / n),
    clipped: clipped / n,
    motion: b ? moved / n : null,
  }
}
export async function inspect(
  url,
  { clicks = [], keys = [], shots = 5, every = 600, size = [1280, 720], out, chrome } = {},
) {
  const own = chrome ?? (await browser())
  const page = await own.newPage({ viewport: { width: size[0], height: size[1] } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(meter)
  const start = Date.now()
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(1200)
  const ready = Date.now() - start
  for (const c of clicks) {
    await page.locator(c).first().click({ timeout: 8000 })
    await page.waitForTimeout(700)
  }
  const frames = []
  let before = null
  for (let i = 0; i < shots; i++) {
    const key = keys.length ? keys[i % keys.length] : null
    if (key) await page.keyboard.down(key)
    await page.waitForTimeout(every)
    if (key) await page.keyboard.up(key)
    const data = await page.screenshot({ type: 'jpeg', quality: 86 })
    if (out) {
      mkdirSync(out, { recursive: true })
      writeFileSync(join(out, String(i + 1).padStart(2, '0') + '.jpg'), data)
    }
    frames.push('data:image/jpeg;base64,' + data.toString('base64'))
  }
  const load = await page.evaluate(() => globalThis.__meter)
  await page.close()
  // A blank page does the sums, so the game's own content rules do not apply.
  const desk = await own.newPage()
  const rows = []
  for (const data of frames) {
    rows.push(await desk.evaluate(analyse, [data, before]))
    before = data
  }
  await desk.close()
  if (!chrome) await own.close()
  const mean = k => {
    const list = rows.map(r => r[k]).filter(v => v !== null)
    return list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)
  }
  const look = Object.fromEntries(
    ['light', 'range', 'colour', 'clipped', 'motion'].map(k => [k, +mean(k).toFixed(3)]),
  )
  return Object.assign({
    url,
    ready,
    errors,
    look,
    calls: load.top,
    triangles: Math.round(load.dense),
  })
}
export function review({ look, errors, calls }, bound = picture) {
  const issues = errors.map(e => 'page error: ' + e.slice(0, 160))
  if (look.light < bound.dark) issues.push('too dark: ' + look.light)
  if (look.light > bound.bright) issues.push('too bright: ' + look.light)
  if (look.range < bound.range) issues.push('flat light: ' + look.range)
  if (look.colour < bound.colour) issues.push('grey picture: ' + look.colour)
  if (look.clipped > bound.clipped) issues.push('burnt or crushed areas: ' + look.clipped)
  if (look.motion < bound.motion) issues.push('almost nothing moves: ' + look.motion)
  if (calls > bound.calls) issues.push('draw calls in a frame: ' + calls)
  return issues
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [target, ...rest] = process.argv.slice(2)
  const flag = Object.fromEntries(rest.map(a => /^--([a-z]+)=(.*)$/.exec(a).slice(1)))
  let server,
    url = target
  if (!/^https?:/.test(target)) {
    const file = resolve(target)
    const root = resolve(flag.root ?? join(file, '..'))
    server = await serve(root)
    url = server.url + file.slice(root.length)
  }
  const report = await inspect(url, {
    clicks: flag.click?.split(',') ?? [],
    keys: flag.keys?.split(',') ?? [],
    shots: +(flag.shots ?? 5),
    size: flag.size?.split('x').map(Number),
    out: flag.out,
  })
  report.issues = review(report)
  console.log(JSON.stringify(report, null, 1))
  server?.close()
  if (report.issues.length) process.exitCode = 1
}
