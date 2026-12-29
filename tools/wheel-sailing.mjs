// UI-level acceptance. Earn fixtures through ordinary Veyra deliveries,
// then drive the offline app in isolated, profile-free browser contexts.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'
import { buildWheel } from '../web/wheel/build.mjs'
import { records, coursesByName } from '../web/wheel/records.mjs'
import { delivery, motor, perform } from './wheel-routes.mjs'

const driver = process.argv.includes('--webkit') ? webkit : chromium
const out = resolve('.tmp/wheel-sailing', driver.name())
mkdirSync(out, { recursive: true })
const game = await buildWheel(join(out, 'inspect'), { inspect: true })
const release = await buildWheel(join(out, 'release'))
const file = kind => pathToFileURL(join(out, kind, 'wheel/index.html')).href
assert.equal(release.html.includes('__moonwheelInspect'), false)
const bookStore = new Map()
const vm = motor()
const book = records(
  () => ({
    getItem: key => bookStore.get(key) ?? null,
    setItem: (key, value) => bookStore.set(key, value),
  }),
  { day: () => -1, cost: t => vm.e.itemCost(t) },
)
const routes = []
const saves = []
for (let id = 1; id <= coursesByName.length; id++) {
  const route = delivery(vm, id)
  const finish = perform(vm, route)
  assert.ok(finish.won && finish.ticks === route.ticks)
  assert.equal(book.win(vm), true)
  routes[id] = route
  saves[id] = bookStore.get('moonwheel.v2')
}
const report = {
  driver: driver.name(),
  release: release.bytes,
  inspect: game.bytes,
  frames: [],
  checks: [],
  errors: [],
}
const browser = await driver.launch({
  headless: true,
  ...(driver === chromium
    ? {
        channel: 'chromium',
        ...(process.platform === 'darwin' ? { args: ['--use-angle=metal'] } : {}),
      }
    : {}),
})
const mark = label => {
  report.checks.push(label)
  console.log('Passed', label)
}
const actionCodes = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'Space']
const read = (p, n = 0) => p.evaluate(steps => window.__moonwheelInspect.advance(steps, true), n)
async function pageAt(w, h, { reduced = false, dpr = 1, saved, offline = false } = {}) {
  const touch = w < 860
  const p = await browser.newPage({
    viewport: { width: w, height: h },
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: dpr,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  p.setDefaultTimeout(7500)
  p.on('pageerror', e => report.errors.push(e.message))
  p.on('console', e => {
    if (e.type() === 'error') report.errors.push(e.text().slice(-350))
  })
  await p.route(/^https?:/, r => {
    report.errors.push('Unexpected request')
    return r.abort()
  })
  if (offline)
    await p.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw Error('Storage disabled')
        },
      }),
    )
  if (saved)
    await p.addInitScript(data => {
      if (!localStorage.getItem('moonwheel.v2')) localStorage.setItem('moonwheel.v2', data)
    }, saved)
  return p
}
async function load(p, query = '', production = false) {
  await p.goto(file(production ? 'release' : 'inspect') + query)
  await p.evaluate(() => document.fonts.ready)
  assert.deepEqual(report.errors, [])
  if (!production) return read(p)
}
async function hit(p, selector) {
  if (p.viewportSize().width < 860) await p.tap(selector)
  else await p.click(selector)
}

async function shot(p, label, ticks = 0) {
  const state = await read(p, ticks)
  const { width: w, height: h } = p.viewportSize()
  const capture = await p.evaluate(() => {
    const dialog = document.querySelector('dialog[open]')
    const scope = dialog ?? document
    const buttons = [...scope.querySelectorAll('button,#voyageLogo')]
    const active = buttons.filter(
      b => b.offsetWidth && b.offsetHeight && !b.closest('.routeBox,#savedLooks'),
    )
    const bad = []
    const name = b => b.id || b.dataset.stop || b.textContent.trim().slice(0, 20)
    const boxes = active.map(b => b.getBoundingClientRect())
    for (const [i, b] of active.entries()) {
      const a = boxes[i]
      if (
        a.left < -0.51 ||
        a.right > innerWidth + 0.51 ||
        a.top < -0.51 ||
        a.bottom > innerHeight + 0.51
      )
        bad.push([name(b), 'outside'])
      if (dialog || !b.closest('#welcome')) continue
      if (b.scrollWidth > b.clientWidth + 4 && b.id !== 'voyageLogo') bad.push([name(b), 'clipped'])
      for (let j = i + 1; j < active.length; j++) {
        const d = boxes[j]
        if (
          Math.min(a.right, d.right) - Math.max(a.left, d.left) > 2 &&
          Math.min(a.bottom, d.bottom) - Math.max(a.top, d.top) > 2
        )
          bad.push([name(b), name(active[j]), 'overlap'])
      }
    }
    const ids = [...document.querySelectorAll('#moorings button')].map(b => Number(b.dataset.stop))
    return { bad, ids }
  })
  assert.deepEqual(capture.bad, [], label + ' ' + w)
  assert.equal(state.error, 0)
  assert.equal(state.width, w * (await p.evaluate(() => devicePixelRatio)))
  if (state.screen === 'menu') {
    assert.equal(capture.ids.length, 10)
    assert.equal(new Set(capture.ids).size, 10)
    assert.ok(capture.ids.includes(state.level))
    assert.ok(state.draws > 0 && state.draws < 90)
  }
  const name = w + '-' + label + '.jpg'
  await p.screenshot({ path: join(out, name), quality: 95 })
  const { screen, level, unlocked, frontier, draws, triangles, clock, voyage, wallet } = state
  report.frames.push({
    name,
    w,
    h,
    screen,
    level,
    unlocked,
    frontier,
    draws,
    triangles,
    clock,
    voyage,
    coins: wallet.coins,
  })
  return state
}

// Issue a real tape as key transitions. The inspector advances time only.
async function ride(p, id) {
  const delivered = await p.evaluate(
    ({ actions, codes }) => {
      const sim = window.__moonwheelInspect
      let mask = 0
      function send(next) {
        for (let bit = 0; bit < codes.length; bit++)
          if ((mask ^ next) & (1 << bit))
            document.body.dispatchEvent(
              new KeyboardEvent(next & (1 << bit) ? 'keydown' : 'keyup', {
                code: codes[bit],
                cancelable: true,
                bubbles: true,
              }),
            )
        mask = next
      }
      for (const [n, b] of actions) {
        send(b)
        sim.advance(n)
      }
      send(0)
      return sim.advance(350, true)
    },
    { actions: routes[id].actions, codes: actionCodes },
  )
  assert.equal(delivered.level, id)
  assert.equal(delivered.screen, 'finish')
  assert.equal(delivered.result, routes[id].ticks)
  assert.equal(delivered.frontier, Math.min(50, id + 1))
  assert.equal(delivered.lastReceipt.opened, id === 50 ? 0 : id + 1)
  return delivered
}

async function firstVisit(w, h, options = {}) {
  const p = await pageAt(w, h, options)
  try {
    let v = await load(p)
    assert.equal(v.frontier, 1)
    assert.equal(v.level, 1)
    assert.equal(await p.locator('#moorings [data-lock=true]').count(), 9)
    await shot(p, options.offline ? 'session' : 'first')
    await hit(p, '[data-stop="2"]')
    v = await shot(p, 'locked', 115)
    assert.equal(v.level, 2)
    assert.equal(v.unlocked, false)
    assert.equal(v.voyage.current, 0)
    assert.equal(v.clock, 0)
    assert.ok(
      await p
        .locator('#number')
        .innerText()
        .then(s => /finish 01/i.test(s)),
    )
    await hit(p, '#go')
    assert.equal((await read(p)).level, 1)
    assert.equal((await read(p)).screen, 'menu')
    if (w >= 860) await p.keyboard.press('Enter')
    else await hit(p, '#go')
    assert.equal((await read(p)).screen, 'ride')
    const finish = await ride(p, 1)
    await shot(p, 'cleared')
    await hit(p, '#continue')
    v = await shot(p, 'crossing', 43)
    assert.equal(v.screen, 'menu')
    assert.equal(v.level, 2)
    assert.equal(v.clock, 0)
    assert.equal(v.wallet.coins, finish.wallet.coins)
    if (options.reduced) {
      assert.equal(v.voyage.current, 1)
      assert.equal(v.voyage.spin, 0)
    } else {
      assert.ok(v.voyage.current > 0.1 && v.voyage.current < 0.94)
      assert.ok(v.voyage.spin > 0)
    }
    v = await shot(p, 'unlocked', 121)
    assert.equal(v.voyage.current, 1)
    assert.ok(v.voyage.arrival >= 0 && v.voyage.arrival <= 1)
    assert.equal(v.clock, 0)
    await hit(p, '#go')
    const second = await ride(p, 2)
    assert.ok(second.wallet.coins > finish.wallet.coins)
    await hit(p, '#again')
    v = await read(p, 14)
    assert.equal(v.level, 2)
    assert.equal(v.screen, 'ride')
    assert.equal(v.wallet.coins, second.wallet.coins)
    await hit(p, '#pause')
    await hit(p, '[data-act="home"]')
    assert.equal((await read(p)).screen, 'menu')
    if (!options.offline) {
      v = await load(p, '?map=1')
      assert.equal(v.frontier, 3)
      assert.equal(v.rows[1].best, routes[2].ticks)
      assert.equal(v.wallet.coins, second.wallet.coins)
    } else assert.equal((await load(p)).frontier, 1)
    mark(
      'Two deliveries, lock, replay and ' +
        (options.offline ? 'a storage-free session' : 'reload') +
        ' at ' +
        w,
    )
  } finally {
    await p.close()
  }
}

async function lockedPaths() {
  const p = await pageAt(390, 844, { dpr: 2 })
  try {
    let v = await load(p, '?stage=50&play=1&challenge=clean')
    assert.equal(v.screen, 'menu')
    assert.equal(v.level, 50)
    v = await shot(p, 'master-locked', 703)
    assert.equal(v.frontier, 1)
    assert.equal(v.unlocked, false)
    assert.equal(v.voyage.actor, false)
    assert.equal(v.wallet.coins, 0)
    await p.keyboard.press('w')
    assert.equal((await read(p)).level, 1)
    v = await load(p, '?stage=15&shop=1#look=0-19')
    assert.equal(v.screen, 'outfit')
    assert.equal(v.look.cheese, 19)
    assert.equal(await p.locator('#testRide').isVisible(), false)
    await hit(p, '#leaveKit')
    assert.equal((await read(p)).screen, 'menu')
    await hit(p, '#courses')
    assert.equal(await p.locator('#dialog').getAttribute('data-card'), 'list')
    await hit(p, '[data-circuit="4"]')
    await hit(p, '[data-act="stage50"]')
    v = await read(p, 3800)
    assert.equal(v.screen, 'menu')
    assert.equal(v.clock, 0)
    assert.equal(v.wallet.coins, 0)
    await hit(p, '#next')
    assert.equal((await read(p)).level, 1)
    await hit(p, '#rush')
    await hit(p, '#gear')
    await hit(p, '[data-equip="2"]')
    v = await read(p)
    assert.equal(v.attachment, 2)
    await load(p, '?cover=1&stage=50&play=1')
    v = await read(p, 5700)
    assert.equal(v.screen, 'preview')
    assert.equal(v.frontier, 1)
    assert.ok(v.rows.every(row => !row.rides))
    assert.equal(v.wallet.coins, 0)
    v = await load(p, '?stage=50')
    assert.equal(v.attachment, 2)
    assert.equal(v.unlocked, false)
    await load(p, '?stage=50&play=1', true)
    assert.equal(await p.locator('#hud').isVisible(), false)
    assert.equal(await p.locator('#welcome').isVisible(), true)
    assert.equal(await p.evaluate(() => typeof window.__moonwheelInspect), 'undefined')
    mark('Share links, wardrobe, gear, journal and spectator without a deposit')
  } finally {
    await p.close()
  }
}

async function chapters(width, height, reduced = false) {
  const p = await pageAt(width, height, { saved: saves[50], dpr: width === 390 ? 2 : 1, reduced })
  try {
    let v = await load(p, '?stage=1&map=1')
    assert.equal(v.frontier, 50)
    assert.equal(v.unlocked, true)
    assert.equal(v.screen, 'menu')
    const wallet = v.wallet
    const saved = v.rows
    for (let i = 0; i < 5; i++) {
      if (i) await hit(p, '#nextSea')
      assert.equal((await read(p)).voyage.chapter, i)
      for (let j = 0; j < 10; j++) {
        const id = i * 10 + j + 1
        await hit(p, '[data-stop="' + id + '"]')
        v = await read(p, 122)
        assert.equal(v.level, id)
        assert.equal(v.voyage.current, j)
        assert.equal(v.clock, 0)
        assert.ok(v.unlocked)
        assert.deepEqual(v.wallet, wallet)
        assert.equal(await p.locator('#course').innerText(), coursesByName[id - 1])
        if (j === [0, 5, 7, 9, 4][i]) await shot(p, 'sea' + i)
      }
    }
    assert.deepEqual(v.rows, saved)
    await hit(p, '#next')
    v = await read(p, 1)
    assert.equal(v.level, 1)
    await p.keyboard.press('ArrowRight')
    v = await read(p, 56)
    assert.equal(v.level, 2)
    assert.equal(v.screen, 'menu')
    if (!reduced) assert.ok(v.voyage.current > 0 && v.voyage.current < 1)
    const prior = v.voyage.current
    await p.keyboard.press('ArrowLeft')
    v = await read(p, 1)
    assert.equal(v.level, 1)
    if (!reduced) assert.ok(Math.abs(v.voyage.current - prior) < 0.015)
    else assert.equal(v.voyage.current, 0)
    await p.keyboard.press('ArrowDown')
    assert.equal((await read(p)).level, 11)
    await p.keyboard.press('PageDown')
    assert.equal((await read(p)).level, 21)
    await p.keyboard.press('ArrowUp')
    assert.equal((await read(p)).level, 11)
    await p.keyboard.press('End')
    assert.equal((await read(p)).level, 50)
    await p.keyboard.press('Home')
    await p.keyboard.press('ArrowRight')
    await p.keyboard.press('Enter')
    v = await read(p, 3)
    assert.equal(v.screen, 'ride')
    assert.equal(v.level, 2)
    assert.equal(v.clock, 3)
    assert.deepEqual(v.wallet, wallet)
    mark('All 50 selections, chapter keys and reversal at ' + width)
  } finally {
    await p.close()
  }
}

async function boundary() {
  const p = await pageAt(1366, 768, { saved: saves[9] })
  try {
    const v = await load(p, '?stage=10&play=1&challenge=clean')
    assert.equal(v.screen, 'ride')
    assert.ok(v.rush)
    assert.equal(v.level, 10)
    await ride(p, 10)
    await hit(p, '#continue')
    const entry = await shot(p, 'new-sea', 52)
    assert.equal(entry.level, 11)
    assert.equal(entry.voyage.chapter, 1)
    assert.equal(entry.voyage.current, 0)
    assert.ok(entry.voyage.arrival > 0)
    assert.equal(entry.frontier, 11)
    await hit(p, '#previousSea')
    await hit(p, '#nextSea')
    const visit = await read(p, 17)
    assert.equal(visit.voyage.arrival, -1)
    assert.deepEqual(visit.wallet, entry.wallet)
    mark('A chapter boundary on a clean delivery')
  } finally {
    await p.close()
  }
}

async function lastLight() {
  const p = await pageAt(1120, 700, { saved: saves[49] })
  try {
    await load(p, '?stage=50&play=1')
    const last = await ride(p, 50)
    assert.equal(last.lastReceipt.first, true)
    await hit(p, '#continue')
    const v = await shot(p, 'final', 58)
    assert.equal(v.level, 50)
    assert.equal(v.frontier, 50)
    assert.match(await p.locator('#number').innerText(), /all 50 delivered/i)
    await hit(p, '#go')
    const again = await ride(p, 50)
    assert.equal(again.lastReceipt.first, false)
    await hit(p, '#continue')
    assert.equal((await read(p)).voyage.arrival, -1)
    assert.doesNotMatch(await p.locator('#number').innerText(), /new island/i)
    mark('Final delivery and repeat without a fictitious unlock')
  } finally {
    await p.close()
  }
}

async function fit() {
  const p = await pageAt(390, 844, { saved: saves[50] })
  try {
    await load(p, '?map=1&stage=31')
    for (const [w, h] of [
      [568, 320],
      [844, 390],
      [900, 750],
      [768, 1024],
      [320, 568],
      [360, 740],
      [430, 932],
      [1280, 720],
    ]) {
      await p.setViewportSize({ width: w, height: h })
      const v = await shot(p, 'fit', 17)
      assert.equal(v.level, 31)
      assert.equal(v.frontier, 50)
    }
    await hit(p, '#outfit')
    await hit(p, '#leaveKit')
    await hit(p, '#journal')
    await shot(p, 'journal')
    await hit(p, '#close')
    await hit(p, '#manual')
    assert.equal(await p.locator('#heading').innerText(), 'How to play')
    await hit(p, '#close')
    await hit(p, '#prefs')
    assert.equal(await p.locator('#heading').innerText(), 'Settings')
    await hit(p, '#close')
    mark('Resize, touch, journal, shop, guide and preferences')
  } finally {
    await p.close()
  }
}

async function switches() {
  const pair = { baker: 39, cheese: 39 }
  const total = book.quote(pair).total
  assert.ok(total > 0 && book.buyLook(pair, total).ok)
  const p = await pageAt(1190, 720, { saved: bookStore.get('moonwheel.v2') })
  const cycles = []
  try {
    const first = await load(p, '?stage=40')
    assert.deepEqual(first.look, pair)
    await hit(p, '[data-stop="39"]')
    const moving = await shot(p, 'dressed', 45)
    assert.ok(moving.voyage.current < 10 && moving.voyage.current > 8)
    assert.deepEqual(moving.look, pair)
    await read(p, 113)
    for (let i = 0; i < 4; i++) {
      await hit(p, '#go')
      const lap = await read(p, 60)
      assert.equal(lap.screen, 'ride')
      assert.deepEqual(lap.look, pair)
      await hit(p, '#pause')
      await hit(p, '[data-act="home"]')
      const home = await read(p, 17)
      assert.equal(home.screen, 'menu')
      assert.deepEqual(home.look, pair)
      assert.deepEqual(home.wallet, first.wallet)
      cycles.push({ menu: home.resources, ride: lap.resources })
    }
    assert.deepEqual(cycles[3], cycles[2])
    assert.equal(cycles[3].menu.targets, cycles[3].ride.targets + 1)
    report.resources = cycles
    mark('Purchased look retained and map target released on each of four ride transitions')
  } finally {
    await p.close()
  }
}

try {
  await switches()
  await firstVisit(1440, 900)
  await firstVisit(390, 844, { dpr: 2 })
  await firstVisit(320, 568, { reduced: true, offline: true })
  await lockedPaths()
  await chapters(1440, 900)
  await chapters(390, 844)
  await chapters(568, 320, true)
  await boundary()
  await lastLight()
  await fit()
  assert.deepEqual(report.errors, [])
  console.log(driver.name(), report.frames.length, 'frames')
} finally {
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2))
  await browser.close()
}
