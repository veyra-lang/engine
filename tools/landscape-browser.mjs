import { gallery } from '../research/landscape/gallery.mjs'
import { catalog } from '../research/landscape/catalog.mjs'
const data = catalog()
import { chromium, webkit } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { strict as a } from 'node:assert'
import { resolve } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { mkdirSync, mkdtempSync } from 'node:fs'
const dir = resolve(process.argv[2] ?? '..')
mkdirSync('.tmp', { recursive: true })
const temp = mkdtempSync(resolve('.tmp/survey-'))
console.log(temp)
const source = pathToFileURL(resolve(dir, 'Veyra-Engine.html')).href
for (const type of [chromium, webkit]) {
  const b = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const p = await b.newPage({ viewport: { width: 1360, height: 910 } })
    p.setDefaultTimeout(10000)
    const errors = []
    p.on('pageerror', e => {
      errors.push(e.message)
      console.log('error', e.message)
    })
    p.on('console', m => {
      if (m.type() === 'error') errors.push('Console error ' + m.text().slice(0, 190))
    })
    p.on('request', r => {
      if (
        !r.url().startsWith('file:') &&
        !r.url().startsWith('data:') &&
        !r.url().startsWith('blob:')
      )
        errors.push('Unexpected request')
    })
    p.on('requestfailed', r => {
      if (r.failure()?.errorText?.includes('abort')) return
      errors.push('Failed ' + r.url().split('/').at(-1)?.slice(0, 48))
    })
    await p.goto(source)
    const shot = name =>
      p.screenshot({ path: resolve(temp, type.name() + '-report-' + name + '.png') })
    await p.waitForTimeout(400)
    await shot('home')
    await p.click('#goLocal')
    a.equal(await p.locator('#goLocal').innerText(), 'Остановить')
    await p.click('#goLocal')
    a.ok((await p.innerText('#localNote')).includes('остановлен'))
    a.equal(await p.isVisible('#saveLocal'), false)
    const count = type === webkit ? 1024 : 16383
    await p.selectOption('#sampleSize', String(count))
    await p.click('#goLocal')
    await p.waitForFunction(
      () => document.getElementById('localResult').getAttribute('aria-busy') === 'false',
      null,
      { timeout: 90000 },
    )
    console.log(type.name(), await p.innerText('#localNote'))
    a.equal(await p.locator('#localResult tbody tr').count(), 5)
    a.equal(await p.locator('#localBar').isVisible(), false)
    const [download] = await Promise.all([p.waitForEvent('download'), p.click('#saveLocal')])
    const timing = JSON.parse(readFileSync(await download.path()))
    a.equal(timing.trials, 21)
    a.equal(timing.touch.hits, 128)
    a.equal(timing.rays.hits, 384)
    a.equal(timing.rays.count, count)
    for (const group of [timing.touch, timing.rays]) {
      for (const result of Object.values(group))
        if (result?.times) {
          const sorted = result.times.toSorted((a, b) => a - b)
          a.equal(result.median, sorted[10])
          a.equal(result.p95, sorted[19])
          a.equal(sorted.length, 21)
        }
    }
    await p.locator('#yourDevice').evaluate(el => el.scrollIntoView({ block: 'center' }))
    await shot('your-device')
    await p.selectOption('#sampleSize', '64')
    a.equal(await p.locator('#localResult table').count(), 0)
    a.equal(await p.isVisible('#saveLocal'), false)
    a.deepEqual(errors, [])
    const info = await p.locator('#highlights').innerText()
    a.ok(info.includes('Выбор'))
    a.ok((await p.locator('#all').innerText()).includes('четыре ракурса'))
    a.ok((await p.locator('#all').innerText()).includes('Удар шара'))
    const trial = await p.locator('#trial').innerText()
    a.ok(trial.includes('Лаборатория') && trial.includes('Все примеры'))
    a.ok(!(await p.locator('#results').textContent()).match(/NaN|undefined|Infinity/))
    await p.click('#highlights [href="#builds/vulkan"]')
    await p.locator('#vkFrame').waitFor()
    await p.waitForFunction(
      () => document.getElementById('vkSection').getBoundingClientRect().top < 48,
    )
    await p.click('nav a[href="#examples"]')
    a.equal(await p.locator('#gallery .example').count(), gallery.length)
    await p.waitForFunction(() =>
      [...document.querySelectorAll('#gallery img')].every(el => el.naturalWidth > 700),
    )
    await shot('examples')
    await p.click('nav a[href="#builds"]')
    a.equal(await p.locator('#iosTable tbody tr').count(), 3)
    a.equal(await p.locator('#androidTable tbody tr').count(), 6)
    for (const target of ['compare', 'android', 'ipad']) {
      await p.click('[data-mobile="' + target + '"]')
      await p.waitForFunction(
        () =>
          [...document.querySelectorAll('#demonstration img')].length === 2 &&
          [...document.querySelectorAll('#demonstration img')].every(
            img => img.complete && img.naturalWidth > 300,
          ),
      )
      a.ok(!(await p.locator('#builds').textContent()).match(/NaN|undefined|Infinity/))
      await shot('builds-' + target)
    }
    a.equal(await p.locator('#vkPick option').count(), 4)
    const native = JSON.parse(readFileSync('research/scale/vulkan.json'))
    a.equal(
      await p.locator('#vkTable tbody tr').count(),
      native.scenes.flatMap(d => d.samples).length,
    )
    for (const { id, samples } of native.scenes) {
      await p.selectOption('#vkPick', id)
      for (const moment of ['start', 'end']) {
        await p.click('[data-moment="' + moment + '"]')
        const expected = samples[0].trials[0].data.find(d => d.test === moment).above
        await p.waitForFunction(
          value => document.getElementById('vkMap').dataset.count === String(value),
          expected,
        )
        a.equal(await p.locator('#vkSoftware').evaluate(e => e.naturalWidth), 960)
        await p.click('#vkDiff')
        a.ok(await p.isVisible('#vkMap'))
        if (id === 'art' && moment === 'start') await shot('native-map')
        await p.click('#vkDiff')
        a.ok(!(await p.isVisible('#vkMap')))
      }
    }
    await p.selectOption('#vkPick', 'orchard')
    await p.click('[data-moment="start"]')
    await p.locator('#vkRange').focus()
    await p.keyboard.press('ArrowRight')
    a.equal(await p.locator('#vkRange').inputValue(), '51')
    await p.locator('#vkSection').evaluate(el => el.scrollIntoView())
    await shot('native')
    await p.click('[data-mobile="compare"]')
    await p.click('nav a[href="#results"]')
    await p.click('[data-new]')
    await p.locator('#matrix table').waitFor()
    a.equal(await p.locator('#scope').inputValue(), 'new')
    await p.selectOption('#scope', 'all')
    await p.click('nav a[href="#results"]')
    await p.click('[data-stat=p95]')
    a.notEqual(info, await p.locator('#highlights').innerText())
    await p.click('#all details:nth-of-type(2) summary')
    a.ok((await p.locator('#all details[open]').innerText()).includes('BVH'))
    const measured = p.locator('#all details')
    const cases = await measured.count()
    const ids = await measured.evaluateAll(ds => ds.map(d => d.dataset.scenario))
    a.ok(cases >= 38)
    a.equal(new Set(ids).size, cases)
    for (const item of data.items)
      for (const cell of Object.values(item.cells))
        if (cell.check?.study)
          a.ok(ids.includes(cell.check.study), item.name + ' ' + cell.check.study)
    await p.fill('#studySearch', 'Godot')
    a.ok((await p.locator('#all details:visible').count()) >= 2)
    await p.getByRole('button', { name: 'Навигация и ECS', exact: true }).click()
    a.equal(await p.locator('details[data-scenario="godot-grid"]:visible').count(), 1)
    a.equal(await p.locator('details[data-scenario="godot-bvh"]:visible').count(), 0)
    await p.click('[data-stat=median]')
    a.equal(await p.locator('details[data-scenario="godot-bvh"]:visible').count(), 0)
    await p.fill('#studySearch', '___missing___')
    a.equal(await p.locator('#all details:visible').count(), 0)
    await p.click('#studyReset')
    a.equal(await p.locator('#all details:visible').count(), cases)
    await p.locator('#studySearch').evaluate(e => e.closest('.studyHead').scrollIntoView())
    await shot('scenario')
    await p.click('[href="#results/three-bvh"]')
    await p.waitForFunction(
      () => document.activeElement?.closest('details')?.dataset.scenario === 'three-bvh',
    )
    await p.reload()
    await p.locator('details[data-scenario="three-bvh"][open]').waitFor()
    a.equal(await p.locator('#all details[open]').count(), 1)
    await p.click('nav a[href="#compare"]')
    await p.locator('#matrix table').waitFor()
    console.log(type.name(), await p.locator('#found').innerText())
    await shot('matrix')
    await p.click('#needs summary')
    await p.click('[data-brief="3"]')
    a.equal(await p.locator('#must button').count(), 6)
    await p.click('#checkEdit')
    await p.click('#clearNeed')
    a.ok(await p.locator('#applyNeed').isDisabled())
    await p.fill('#findNeed', 'Граф материалов')
    await p.click('#pickFound')
    await p.click('#applyNeed')
    a.equal(await p.locator('#must button').count(), 1)
    await p.click('#matches button[data-why="0"]')
    a.ok((await p.innerText('#panel')).includes('Граф материалов'))
    await p.click('#compareNeed')
    a.equal(await p.locator('#matrix tbody [data-metric]').count(), 1)
    await p.click('[data-brief="1"]')
    await p.click('#moreNeed')
    a.equal(await p.locator('#matches [data-why]').count(), data.items.length)
    const [csv] = await Promise.all([p.waitForEvent('download'), p.click('#csvNeed')])
    const exportText = readFileSync(await csv.path(), 'utf8')
      .trim()
      .split('\r\n')
    a.equal(exportText.length, data.items.length + 1)
    a.ok(exportText[0].includes('Трёхмерная сцена'))
    await p.click('#showNeed')
    a.equal(await p.locator('#matrix tbody [data-metric]').count(), 9)
    await p.click('#needs summary')
    await p.selectOption('#scope', 'all')
    await p.fill('#search', 'WebGPU')
    await p.locator('[data-cell="0 webgpu"]').click()
    a.ok((await p.locator('#panel').innerText()).includes('Добавлено'))
    a.ok((await p.locator('#panel a.studyLink').getAttribute('href')).endsWith('/device'))
    a.equal(await p.locator('#panel .reproduce a').count(), 3)
    await p.locator('#panel a.studyLink').click()
    await p.locator('details[data-scenario="device"][open]').waitFor()
    a.equal(await p.locator('#panel').isVisible(), false)
    await p.click('nav a[href="#compare"]')
    await p.locator('[data-cell="0 webgpu"]').click()
    await p.locator('#panel button[data-metric]').click()
    a.ok((await p.locator('#panel').innerText()).includes('PlayCanvas'))
    await p.keyboard.press('Escape')
    await p.fill('#search', '')
    await p.selectOption('#scope', 'new')
    a.equal(
      await p.locator('#matrix tbody [data-metric]').count(),
      Object.values(data.items[0].cells).filter(c => c.state === '*').length,
    )
    await p.selectOption('#scope', 'all')
    await p.click('#pick')
    await p.click('#every')
    await p.click('#apply')
    a.equal(await p.locator('#matrix thead [data-card]').count(), data.items.length)
    await p.click('nav a[href="#profiles"]')
    await p.locator('#projects .profile').first().waitFor()
    await p.fill('#name', 'Rapier')
    a.equal(await p.locator('.profile').count(), 1)
    await p.locator('#projects button').click()
    await p.click('[data-pair]')
    a.equal(await p.locator('#matrix thead [data-card]').count(), 2)
    await p.click('nav a[href="#method"]')
    const local = await p
      .locator('a')
      .evaluateAll(els =>
        els
          .map(e => e.getAttribute('href'))
          .filter(s => !s.startsWith('#') && !s.startsWith('https://')),
      )
    for (const path of local) a.ok(existsSync(resolve(dir, path.split('#')[0])), path)
    for (const width of [390, 320, 844, 768]) {
      await p.setViewportSize({ width, height: 800 })
      for (const name of ['results', 'compare', 'examples', 'builds', 'profiles', 'method']) {
        await p.click('nav a[href="#' + name + '"]')
        await p.locator('#' + name).waitFor()
        await p.waitForTimeout(50)
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        a.ok(overflow <= 0, 'overflow ' + width + ' ' + name + ' ' + overflow)
        if (width === 390 && ['results', 'compare', 'examples', 'builds'].includes(name))
          await shot('mobile-' + name)
        if (name === 'builds' && width === 390) {
          await p.locator('#vkSection').evaluate(el => el.scrollIntoView())
          await shot('mobile-native')
        }
        if (name === 'compare') {
          await p.click('#needs summary')
          a.ok(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            'requirements overflow ' + width,
          )
          await p.click('#needs summary')
        }
      }
    }
    await p.setViewportSize({ width: 1340, height: 830 })
    await p.goto(pathToFileURL(resolve(dir, 'Veyra-Studio.html')).href + '#sparks')
    await p.locator('#workspace[data-ready=true]').waitFor({ timeout: 20000 })
    await p.click('#projects')
    const orchard = p.locator('#modalBody a[href$="index.html#orchard"]')
    await orchard.waitFor()
    a.ok((await orchard.getAttribute('href')).includes('Veyra-Editors/'))
    await orchard.click()
    await p.locator('#canvas canvas').waitFor({ timeout: 20000 })
    await p.click('a.brand')
    await p.locator('#blank2').waitFor({ state: 'attached' })
    await p.click('#blank2')
    await p.locator('#workspace[data-ready=true]').waitFor({ timeout: 20000 })
    await p.goto(pathToFileURL(resolve(dir, 'Cala-Luma.html')).href)
    await p.waitForFunction(
      () => document.querySelector('#cala')?.width > 300 && document.querySelector('#ui button'),
    )
    await p.waitForTimeout(250)
    await shot('island')
    await p.goto(pathToFileURL(resolve(dir, 'Veyra-Beacon.html')).href)
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 20000 })
    await p.locator('#measure').click()
    await p.locator('dialog[open] table').waitFor({ timeout: 20000 })
    await shot('player')
    console.log(type.name(), 'done', errors)
    a.deepEqual(errors, [])
  } finally {
    await b.close()
  }
}
