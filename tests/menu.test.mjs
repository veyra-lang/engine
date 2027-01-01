import test from 'node:test'
import assert from 'node:assert/strict'
import {
  findIcons,
  inspectMenu,
  menuIcons,
  menuRoute,
  iconLicense,
  iconVersion,
} from '@veyra-lang/engine/ui'
import { dispatchMenu } from '../examples/menu/validate.mjs'
import { baseMenu } from '../examples/menu/default.mjs'
test('Menu data is independent of its source, colors and item controls have bounds', () => {
  const first = inspectMenu(baseMenu),
    next = inspectMenu(first)
  assert.deepEqual(next, first)
  next.pages[0].items.length = 1
  next.theme.surface = '#ff3049'
  assert.equal(first.pages[0].items.length, 6)
  assert.notEqual(first.theme.surface, next.theme.surface)
  for (const mutate of [
    d => (d.version = 4),
    d => (d.pages = []),
    d => d.pages.push(d.pages[0]),
    d => d.pages[0].items.push(d.pages[0].items[0]),
    d => (d.theme.radius = -2),
    d => (d.theme.surface = 'url(https://host)'),
    d => (d.pages[1].items[1].value = 0),
    d => (d.pages[0].items[0].icon = '<svg>'),
    d => (d.pages[0].items[1].text = ' '),
    d => (d.pages[0].items[3].action = 'page:no'),
    d => (d.pages[0].items[4].action = 'javascript:void(0)'),
    d => (d.pages[1].items[2].value = 1),
    d => (d.theme.align = '__proto__'),
    d => (d.pages[0].items[2].onclick = 'fn'),
    d => (d.theme.width = Infinity),
    d => d.pages[0].items.push({ type: 'script', id: 'bad' }),
    d => (d.pages[0].items[1].text = 'x'.repeat(91)),
    d => (d.pages[0].items = Array(25).fill({ type: 'divider', id: 'a' })),
  ]) {
    const copy = structuredClone(first)
    mutate(copy)
    assert.throws(() => inspectMenu(copy), String(mutate))
  }
  assert.throws(() => inspectMenu(JSON.parse('{"version":1,"pages":[],"__proto__":1}')))
})
test('Cyclic page routes terminate, shortest paths include every transition and draft traps cannot ship', () => {
  const m = inspectMenu(baseMenu)
  assert.deepEqual(menuRoute(m, ['demo', 'play']), ['play'])
  const [a, b] = m.pages
  a.items = a.items.slice(-1)
  b.items.push({ type: 'button', id: 'cycle', action: 'page:home', text: 'Home' })
  assert.equal(menuRoute(m, ['play']), null)
  assert.throws(() => dispatchMenu(m))
  assert.ok(dispatchMenu(m, { draft: true }))
  b.items.push({ type: 'button', id: 'exit', action: 'play', text: 'Go' })
  assert.deepEqual(menuRoute(m, ['play']), ['settings', 'exit'])
  assert.ok(dispatchMenu(m))
  b.items.push({ type: 'switch', id: 'duplicate', action: 'bots', value: true, text: 'Zero' })
  assert.throws(() => dispatchMenu(m))
})
test('Eighty original Bootstrap names resolve without network access in English and Russian', () => {
  assert.equal(menuIcons.length, 80)
  assert.equal(new Set(menuIcons.map(i => i.id)).size, menuIcons.length)
  assert.equal(findIcons('  Полет  ').length, 0)
  assert.equal(findIcons('путь  САМОЛЕТ')[0].id, 'airplane-fill')
  assert.equal(findIcons('box seam')[0].name, 'Посылка груз')
  assert.equal(findIcons('мир ночь')[0].id, 'moon-stars-fill')
  assert.equal(iconVersion, '1.13.1')
  assert.match(iconLicense, /Copyright .* Bootstrap Authors/)
  assert.throws(() => (menuIcons[0].name = 'ant'))
})
