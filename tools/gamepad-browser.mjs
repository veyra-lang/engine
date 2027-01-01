// Feed synthetic standard snapshots through navigator.getGamepads. Game
// commands go through the shipping adapter. Only the wheel rehearsal clock
// and read-only state checks need an inspection build.
import { chromium, webkit } from 'playwright-core'
import { mkdirSync, writeFileSync as write, readFileSync as read } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { buildCharacter } from '../web/character/build.mjs'
import { buildWheel } from '../web/wheel/build.mjs'
import { rehearsals } from './wheel-routes.mjs'
import { readRecording, replayCharacter } from '../packages/engine/character/index.mjs'

const args = process.argv.slice(2)
const driver = args.includes('--webkit') ? webkit : chromium
const root = resolve(args.find(x => x.startsWith('--root='))?.slice(7) || '.')
const out = resolve(
  args.find(x => x.startsWith('--out='))?.slice(6) || '.tmp/gamepad',
  driver.name(),
)
const release = join(out, 'release'),
  inspect = join(out, 'inspect')
mkdirSync(out, { recursive: true })
const evidence = { driver: driver.name(), results: [], frames: [], issues: [], bytes: {} }
for (const [name, build] of [
  ['wheel', buildWheel],
  ['character', buildCharacter],
]) {
  const product = await build(release, { root })
  assert.ok(product.html.includes('Content-Security-Policy'))
  assert.doesNotMatch(
    product.html,
    /__moonwheelInspect|window\.kite\s*=|getUserMedia\(|getDisplayMedia\(/,
  )
  assert.ok(product.inputs.some(id => id.endsWith('gamepad/bytes.mjs')))
  assert.ok(product.inputs.every(id => !id.endsWith('prompts.mjs')))
  evidence.bytes[name] = product.bytes
  await build(inspect, { root, inspect: true })
}
const check = (name, value = true) => {
  evidence.results.push({ name, value })
  console.log(name, JSON.stringify(value))
}
const file = (name, plain = false) =>
  pathToFileURL(join(plain ? release : inspect, name, 'index.html')).href
function install() {
  let slot = null,
    seen = 0,
    denied = false,
    hidden = false
  const fire = type => {
    const event = new Event(type)
    Object.defineProperty(event, 'gamepad', { value: slot })
    dispatchEvent(event)
  }
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value() {
      seen++
      if (denied) throw new DOMException('Unavailable', 'SecurityError')
      return [null, slot]
    },
  })
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get() {
      return hidden
    },
  })
  const idle = () =>
    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  window.padTest = {
    get calls() {
      return seen
    },
    deny() {
      denied = true
    },
    idle,
    async send(axes = [], pressed = [], lt = 0, rt = 0) {
      const first = slot === null
      slot = {
        index: 1,
        connected: true,
        mapping: 'standard',
        get id() {
          throw Error('A device name was read')
        },
        get timestamp() {
          throw Error('A hardware time was read')
        },
        axes,
        buttons: Array.from({ length: 16 }, (_, i) => {
          const value = i === 6 ? lt : i === 7 ? rt : Number(pressed.includes(i))
          return { pressed: value > 0.55, value }
        }),
      }
      if (first) fire('gamepadconnected')
      await idle()
    },
    async tap(button) {
      await this.send([], [button])
      await this.send()
    },
    async drop() {
      if (slot) {
        slot.connected = false
        fire('gamepaddisconnected')
        slot = null
      }
      await idle()
    },
    async hide(value) {
      hidden = value
      document.dispatchEvent(new Event('visibilitychange'))
      await idle()
    },
  }
}
const browser = await driver.launch({
  headless: true,
  ...(driver === chromium && process.platform === 'darwin' ? { channel: 'chromium' } : {}),
})
const held = (p, axes = [], buttons = [], lt = 0, rt = 0) =>
  p.evaluate(args => padTest.send(...args), [axes, buttons, lt, rt])
const tap = (p, num) => p.evaluate(num => padTest.tap(num), num)
const wheel = (p, n = 0, paint = false) =>
  p.evaluate(([n, paint]) => window.__moonwheelInspect.advance(n, paint), [n, paint])
const snap = async (p, id) => {
  const clipping = await p.evaluate(() => ({
    document: document.documentElement.scrollWidth > innerWidth + 2,
    labels: [...document.querySelectorAll('button,#hint,#keys,dialog,.sheet')]
      .filter(el => el.offsetWidth && el.scrollWidth > el.clientWidth + 4)
      .map(el => el.id || el.textContent.slice(0, 40)),
  }))
  assert.deepEqual(clipping, { document: false, labels: [] }, id)
  const name = p.viewportSize().width + '-' + id + '.jpg'
  await p.screenshot({ path: join(out, name), quality: 92 })
  evidence.frames.push(name)
}
async function open(name, width, height, plain = false, query = '', deliveries) {
  const phone = width < 1000
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'reduce',
    acceptDownloads: true,
  })
  const url = file(name, plain)
  page.setDefaultTimeout(14000)
  page.on('pageerror', err => evidence.issues.push(err.message.slice(0, 180)))
  page.on('console', message => {
    if (message.type() === 'error') evidence.issues.push(message.text().slice(0, 180))
  })
  await page.route(/^https?:/, route => {
    evidence.issues.push('External request')
    return route.abort()
  })
  await page.addInitScript(install)
  if (name === 'wheel' && deliveries?.length)
    await page.addInitScript(
      rows => localStorage.setItem('moonwheel.v2', JSON.stringify({ version: 2, rows })),
      deliveries,
    )
  await page.goto(url + query)
  await page.bringToFront()
  await page.evaluate(() => document.fonts.ready)
  if (!plain)
    await page.waitForFunction(
      name => (name === 'wheel' ? !!window.__moonwheelInspect : !!window.kite),
      name,
    )
  else
    await page.waitForFunction(
      name =>
        name === 'wheel'
          ? document.querySelector('#splash').hidden
          : document.getElementById('flight').width > 300,
      name,
    )
  assert.equal(await page.evaluate(() => padTest.calls), 0)
  return page
}

async function wheelControls(width, height) {
  const p = await open('wheel', width, height)
  try {
    await held(p, [0.09, 0.12])
    assert.equal(await p.locator('body').evaluate(e => e.classList.contains('gamepad')), false)
    await tap(p, 15)
    assert.equal((await wheel(p)).level, 2)
    await tap(p, 14)
    assert.equal((await wheel(p)).level, 1)
    await snap(p, 'menu')
    await tap(p, 3)
    assert.ok((await p.locator('#content').innerText()).includes('Left stick'))
    await snap(p, 'controls')
    await tap(p, 1)
    await tap(p, 8)
    // Drive the real menu, including music, ghost and sky preferences.
    // Their presence varies with course progress. Never change a different
    // preference merely because the dead-zone selector changed position.
    const zone = p.locator('[data-pad-zone]')
    assert.equal(await zone.inputValue(), '0.18')
    const steps = await zone.evaluate(target => {
      const fields = [
        ...document.querySelectorAll(
          '#content select,#content input[type=checkbox],#content button,#content summary',
        ),
      ].filter(el => el.getClientRects().length && !el.disabled)
      return [
        fields.indexOf(document.activeElement),
        fields.indexOf(target),
        fields.map(el => el.dataset.field ?? el.tagName),
      ]
    })
    assert.equal(steps[0], 0)
    assert.ok(steps[1] > 0, 'Missing controller setting')
    for (let i = 0; i < steps[1]; i++) await tap(p, 13)
    assert.equal(
      await zone.evaluate(el => el === document.activeElement),
      true,
      steps[2].join(' → '),
    )
    await tap(p, 15)
    assert.equal(await zone.inputValue(), '0.28')
    await snap(p, 'settings')
    await tap(p, 1)
    await held(p, [0.21, 0], [0])
    let s = await wheel(p, 42, true)
    assert.equal(s.screen, 'ride')
    assert.ok(s.auto && s.grounded)
    assert.equal(s.lastMove, 0)
    await held(p, [0.62, 0, -0.48, 0], [], 0.1, 0.66)
    s = await wheel(p, 30, true)
    assert.equal(s.auto, false)
    assert.ok(s.lastMove > 0 && s.lastMove < 1 && s.lastBalance < 0)
    await held(p, [0.25, 0, -0.43], [0], 0.31, 0.68)
    // The charged jump leaves the surface on release, after a visible
    // wind-up. Keep steering and brake pressure through take-off.
    s = await wheel(p, 43, true)
    assert.ok(s.grounded && s.crouch > 0.46 && s.charge > 0.5)
    await held(p, [0.25, 0, -0.43], [], 0.31, 0.68)
    s = await wheel(p, 5, true)
    assert.equal(s.grounded, false)
    await snap(p, 'ride')
    await held(p)
    await tap(p, 9)
    const paused = await wheel(p, 300)
    assert.equal(paused.held, true)
    assert.equal(paused.clock, s.clock)
    await snap(p, 'pause')
    await tap(p, 13)
    assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'retry')
    await tap(p, 0)
    const retried = await wheel(p, 4)
    assert.equal(retried.penalty - s.penalty, 120)
    assert.ok(retried.grounded)
    await held(p, [], [2])
    const once = await wheel(p, 1)
    await held(p, [], [2])
    assert.equal((await wheel(p, 2)).penalty, once.penalty)
    await held(p, [-1], [], 0, 1)
    await p.evaluate(() => padTest.drop())
    const lost = await wheel(p, 100)
    assert.equal(lost.held, true)
    assert.ok(await p.locator('#padIssue').isVisible())
    await held(p, [-1], [0])
    assert.equal((await wheel(p)).held, true)
    await held(p)
    await tap(p, 9)
    assert.equal((await wheel(p)).held, false)
    await p.evaluate(() => padTest.hide(true))
    assert.equal((await wheel(p, 140)).held, true)
    await p.evaluate(() => padTest.hide(false))
    await held(p)
    await tap(p, 9)
    assert.equal((await wheel(p)).held, false)
    await p.keyboard.down('ArrowLeft')
    assert.ok((await wheel(p)).keys & 4)
    await p.keyboard.up('ArrowLeft')
    assert.equal((await wheel(p)).keys & 4, 0)
    assert.equal(await p.locator('body').evaluate(e => e.classList.contains('gamepad')), false)
    check('Mimo controls ' + width + '×' + height)
  } finally {
    await p.close()
  }
}

async function wheelCourses() {
  // A fresh tab needs the preceding successful gamepad deliveries.
  const deliveries = []
  for (const plan of rehearsals()) {
    const p = await open('wheel', 980, 620, false, '?stage=' + plan.id, deliveries)
    try {
      // Feed buttons and stick positions only. The existing inspector
      // advances the requested number of 120 Hz ticks between changes.
      const result = await p.evaluate(async actions => {
        const sim = window.__moonwheelInspect
        let now
        for (const [ticks, mask] of actions) {
          const x = Number(!!(mask & 8)) - Number(!!(mask & 4))
          const lean = Number(!!(mask & 32)) - Number(!!(mask & 16))
          await padTest.send(
            [x, 0, lean],
            mask & 64 ? [0] : [],
            Number(!!(mask & 2)),
            Number(!!(mask & 1)),
          )
          now = sim.advance(ticks)
        }
        await padTest.send()
        now = sim.advance(8, true)
        return {
          stage: now.level,
          screen: now.screen,
          tick: now.result,
          awards: now.awards,
          shortcut: now.skipPath,
          hits: now.bumps + now.falls,
        }
      }, plan.actions)
      assert.deepEqual(result, {
        stage: plan.id,
        screen: 'finish',
        tick: plan.ticks,
        awards: 7,
        shortcut: plan.short,
        hits: 0,
      })
      if (!plan.short) deliveries.push({ best: result.tick, rides: 1 })
      check('Mimo course ' + plan.id + (plan.short ? ' shortcut' : ''), result)
      if (!plan.short && plan.id === 1) {
        await snap(p, 'finish')
        await tap(p, 0)
        assert.equal((await wheel(p)).level, 2)
      }
      if (plan.short) {
        await tap(p, 2)
        assert.equal((await wheel(p)).screen, 'ride')
      }
    } finally {
      await p.close()
    }
  }
}

async function kiteControls(width, height, complete = false) {
  const p = await open('character', width, height)
  const state = () =>
    p.evaluate(() => {
      const { game, c } = window.kite,
        { s } = game.controller
      return {
        tick: s.tick,
        letters: s.collected,
        victory: s.victory,
        falls: s.deaths,
        mode: c.mode,
        modal: c.modal,
        x: s.px,
        z: s.pz,
        low: s.crouched,
        yaw: s.lensAngle,
        point: game.controller.point(),
      }
    })
  try {
    await held(p, [0.65, -0.25, 0.63, 0.3], [], 0, 1)
    await p.waitForTimeout(140)
    const start = await state()
    assert.ok(start.x !== 0 && start.yaw !== 0)
    await held(p, [0, -0.44], [1])
    await p.waitForFunction(() => window.kite.game.controller.s.crouched)
    await snap(p, 'flight')
    await tap(p, 9)
    const paused = await state()
    assert.equal(paused.modal, 'flight')
    await p.waitForTimeout(130)
    assert.equal((await state()).tick, paused.tick)
    await snap(p, 'flight-pause')
    await tap(p, 0)
    assert.equal((await state()).modal, '')
    await held(p, [0, -1])
    await p.evaluate(() => padTest.drop())
    assert.equal((await state()).modal, 'flight')
    assert.ok(await p.locator('#padIssue').isVisible())
    await held(p, [0, -1], [0])
    assert.equal((await state()).modal, 'flight')
    await held(p)
    await tap(p, 9)
    assert.equal((await state()).modal, '')
    await p.evaluate(() => padTest.hide(true))
    assert.equal((await state()).modal, 'flight')
    await p.evaluate(() => padTest.hide(false))
    await held(p)
    await tap(p, 9)
    await held(p, [1, 0, 0, 0])
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    assert.equal((await state()).modal, 'flight')
    await held(p)
    await p.evaluate(() => window.dispatchEvent(new Event('focus')))
    await held(p)
    await tap(p, 2)
    assert.equal((await state()).modal, '')
    check('Kite Post controls ' + width + '×' + height)
    if (!complete) return

    // Move forward, crouch at the gate and hold A after leaving the ramp.
    // The test observes the courier and presses buttons via the browser.
    const arrival = await p.evaluate(async () => {
      let takeoff = false
      const rig = window.kite.game.controller
      while (!rig.s.victory && !rig.s.deaths && rig.s.tick < 1350) {
        const { pz, hangTime, grounded } = rig.s
        const buttons = []
        if (pz < 2.35 && pz > -0.76) buttons.push(1)
        if (pz < -8 && !grounded && hangTime > 12) buttons.push(0)
        if (rig.s.wingOpen) takeoff = true
        await padTest.send([0, -1], buttons)
      }
      await padTest.send()
      return {
        tick: rig.s.tick,
        letters: rig.s.collected,
        victory: rig.s.victory,
        falls: rig.s.deaths,
        takeoff,
      }
    })
    assert.ok(
      arrival.victory && arrival.letters === 3 && !arrival.falls && arrival.takeoff,
      JSON.stringify(arrival),
    )
    await snap(p, 'delivery')
    const original = await state()
    const click = name =>
      p
        .locator('[data-do="' + name + '"]')
        .first()
        .click()
    await click('menu')
    await click('files')
    const waiting = p.waitForEvent('download')
    await click('take')
    const download = await waiting
    const raw = read(await download.path(), 'utf8')
    write(join(out, 'flight.json'), raw)
    assert.doesNotMatch(raw, /gamepad|inputDevice|mapping|deadzone/i)
    const tape = readRecording(JSON.parse(raw))
    const local = replayCharacter(tape)
    assert.equal(local.s.victory, original.victory)
    await p.locator('#open').setInputFiles({
      name: 'flight.json',
      mimeType: 'application/json',
      buffer: Buffer.from(raw),
    })
    await p.waitForFunction(() => window.kite.c.mode === 'demo' && window.kite.c.route === 'file')
    await held(p, [-1, 0, 1, 1], [1])
    await p.waitForFunction(tick => window.kite.game.controller.s.tick >= tick, tape.length, {
      timeout: 45000,
    })
    const replay = await state()
    assert.equal(replay.victory, original.victory)
    assert.deepEqual(replay.point, original.point)
    assert.equal(replay.letters, 3)
    await held(p)
    await tap(p, 0)
    await tap(p, 2)
    const next = await state()
    assert.ok(next.mode === 'play' && !next.victory)
    check('Courier delivered, exported and replayed the same flight', arrival)
  } finally {
    await p.close()
  }
}

async function shipping() {
  for (const name of ['wheel', 'character']) {
    const p = await open(name, 960, 600, true)
    try {
      await held(p)
      if (name === 'wheel') {
        await tap(p, 0)
        await p.locator('#hud:visible').waitFor()
      } else await held(p, [0, -0.35])
      await tap(p, 9)
      await p.locator(name === 'wheel' ? '#dialog[open]' : '#dialog .sheet').waitFor()
      await tap(p, 0)
      await p
        .locator(name === 'wheel' ? '#dialog[open]' : '#dialog .sheet')
        .waitFor({ state: 'hidden' })
      check(name + ' shipping build controller pause and resume')
    } finally {
      await p.close()
    }

    const fallback = await open(name, 390, 844, true)
    try {
      await fallback.evaluate(() => padTest.deny())
      if (name === 'wheel') {
        await fallback.locator('#go').tap()
        await fallback.locator('#pause').tap()
        await fallback.locator('#dialog[open]').waitFor()
      } else {
        await fallback.keyboard.down('KeyW')
        await fallback.waitForTimeout(150)
        await fallback.keyboard.up('KeyW')
        await fallback.locator('[data-do="menu"]').first().tap()
        await fallback.locator('#dialog .sheet').waitFor()
      }
      assert.equal(
        await fallback.locator('body').evaluate(el => el.classList.contains('gamepad')),
        false,
      )
      check(name + ' unavailable API fallback')
    } finally {
      await fallback.close()
    }

    const cover = await open(name, 750, 500, true, '?cover=1')
    try {
      await held(cover, [1, -1], [0, 9])
      assert.equal(await cover.evaluate(() => padTest.calls), 0)
      check(name + ' passive cover')
    } finally {
      await cover.close()
    }
  }
}
try {
  if (!args.includes('--routes-only')) {
    await shipping()
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
      [320, 568],
      [844, 390],
    ]) {
      await wheelControls(width, height)
      await kiteControls(width, height, width === 1280)
    }
  }
  if (!args.includes('--ui-only')) await wheelCourses()
  assert.deepEqual(evidence.issues, [])
} finally {
  await browser.close()
  write(join(out, 'report.json'), JSON.stringify(evidence, null, 2) + '\n')
}
