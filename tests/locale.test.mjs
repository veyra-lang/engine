import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTranslator } from '@veyra-lang/engine/locale'
import { Game, arenaProject } from '@veyra-lang/engine/play'

test('language fallback, plural rules, interpolation and number formatting switch without rebuilding a scene', () => {
  const t = createTranslator(
    {
      en: {
        parcels: { one: '{count} parcel', other: '{count} parcels' },
        name: '{user} is here',
        go: 'Play',
      },
      ru: {
        parcels: {
          one: '{count} посылка',
          few: '{count} посылки',
          many: '{count} посылок',
          other: '{count} посылки',
        },
        name: 'Курьер {user}',
      },
      'ru-BY': { name: 'Курьер из Минска · {user}' },
    },
    { locale: 'ru-BY', fallback: 'en' },
  )
  assert.equal(t.text('name', { user: 'Ира' }), 'Курьер из Минска · Ира')
  assert.equal(t.text('go'), 'Play')
  assert.equal(t.text('missing', {}, 'base'), 'base')
  assert.equal(t.text('parcels', { count: 21 }), '21 посылка')
  assert.equal(t.text('parcels', { count: 22 }), '22 посылки')
  assert.equal(t.text('parcels', { count: 11 }), '11 посылок')
  assert.equal(t.number(1.2, 2), '1,20')
  assert.ok(t.use('en-US'))
  assert.equal(t.text('name', { user: '<img>' }), '<img> is here')
  assert.equal(t.text('parcels', { count: 1 }), '1 parcel')
  assert.equal(t.number(1.2, 2), '1.20')
  assert.equal(t.use('en-us'), false)
  assert.throws(() => t.use('$bad locale'))
  assert.equal(t.locale, 'en-US')
  assert.throws(() => t.text('parcels'))
  assert.throws(() => createTranslator({ en: { wrong: { one: 'One' } } }))
  assert.throws(() => createTranslator({ en: {}, EN: {} }))
})
test('relabel values, canvas text and transient messages without mutation or simulation drift', () => {
  const game = new Game(arenaProject())
  try {
    game.step(0)
    const state = game.state
    const source = game.frame()
    const label = source.values[0]
    source.events.push({ id: 'extra', effect: 'label', text: 'One', value: 3 })
    source.graphics.push({ id: 'score', kind: 'text', text: 'Score {value}', value: 12 })
    const t = createTranslator({
      ru: {
        ['values.' + label.id]: 'Почта',
        'graphics.score': 'Счёт {value}',
        'events.extra': 'Три',
      },
    })
    const localized = t.frame(source)
    assert.equal(localized.values[0].label, 'Почта')
    assert.equal(localized.events.at(-1).text, 'Три')
    assert.equal(localized.graphics.at(-1).text, 'Счёт 12')
    assert.equal(source.graphics.at(-1).text, 'Score {value}')
    assert.equal(source.events.at(-1).text, 'One')
    assert.deepEqual(game.state, state)
  } finally {
    game.dispose()
  }
})
