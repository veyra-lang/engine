import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync as write } from 'node:fs'
import { mod, dispatchFlight, localOffice } from './character-rally.fixture.mjs'
import { circuit, dispatch } from '../web/character/circuit.mjs'
import {
  airFormat,
  lineProgram,
  lineProject,
  postBook,
  verifyLine,
} from '../web/character/routes.mjs'
import { readCharacter, replayCharacter, toStudio } from '../packages/engine/character/index.mjs'
const digest = object => createHash('sha256').update(JSON.stringify(object)).digest('hex')
const raw = f => JSON.stringify({ format: airFormat, line: f.id, commands: f.take.segments })
test('Fifty different operations, physical routes and keyboard solutions all deliver with three clean seals', () => {
  assert.equal(circuit.length, 50)
  const { book, storage } = localOffice()
  const receipts = []
  for (const card of circuit) {
    const flight = dispatchFlight(card)
    const { s, result, legs, take, id, e } = flight
    assert.equal(s.victory, s.tick, id)
    assert.equal(s.collected, 3)
    assert.equal(result.mask, 7, id)
    assert.equal(result.falls, 0, id)
    assert.equal(e.wrongLeg.value, 0)
    assert.equal(result.clean, true)
    assert.equal(legs.length, 3)
    assert.ok(
      take.segments.every(
        row => [0, 1, -1].includes(row[1]) && row[2] === 1 && !!(row[5] & 1) === !!(row[5] & 8),
      ),
    )
    assert.deepEqual(replayCharacter(take).point(), flight.rig.point())
    assert.equal(book.frontier(), card.number)
    const receipt = book.finish(id, take)
    assert.ok(receipt.best && receipt.perfect)
    assert.equal(receipt.checked.ticks, s.victory)
    const sites = [0, 1, 2].map(i => [
      e.isleX(i + 1),
      e.isleY(i + 1),
      e.isleZ(i + 1),
      e.dispatchX(i),
      e.ringX(i),
      e.ringY(i),
      e.ringZ(i),
      !!e.spring(i),
    ])
    receipts.push({
      number: card.number,
      title: card.title,
      place: card.place,
      operations: legs.map(l => l.job).join('-'),
      geometry: digest(sites),
      keys: digest(take.segments),
      ticks: result.ticks,
      split: result.splits,
      marks: result.marks,
    })
    for (const [hz, analog] of [
      [11, true],
      [1, true],
      [12, false],
      [4, true],
      [9, false],
    ]) {
      const check = dispatchFlight(card, hz, analog)
      assert.ok(
        check.result.clean && check.s.victory && !check.e.wrongLeg.value,
        id + ' cadence ' + hz,
      )
    }
    const studio = toStudio(lineProject(mod, id))
    assert.ok(studio.nodes.some(n => n.kind === 'portal'))
    assert.equal(readCharacter(take.project).scene.name, card.title)
  }
  const out = { runs: 300, receipts, verifiedReload: true }
  for (const key of ['title', 'operations', 'geometry', 'keys']) {
    const count = new Set(receipts.map(r => r[key])).size
    assert.equal(count, 50, key)
    out[key] = count
  }
  const start = performance.now()
  const reloaded = postBook(mod, storage)
  assert.equal(reloaded.frontier(), 50)
  assert.ok(reloaded.entry('bag50').full)
  out.coldBookReplayMs = Math.round(performance.now() - start)
  out.marks = receipts.reduce((v, r) => v + r.marks, 0)
  out.ticks = receipts.reduce((v, r) => v + r.ticks, 0)
  mkdirSync('.tmp/kite-campaign', { recursive: true })
  write('.tmp/kite-campaign/flights.json', JSON.stringify(out, null, 2))
})
test('A missed action or unlocked-order violation cannot earn a bag', () => {
  for (const [level, skip] of [
    [8, 2],
    [14, 1],
    [6, 3],
  ]) {
    const failure = dispatchFlight(circuit[level - 1], 6, false, skip)
    assert.ok(failure.e.wrongLeg.value || !failure.s.victory)
    assert.throws(() => verifyLine(mod, failure.id, raw(failure)))
  }
  const { book, storage, records } = localOffice()
  const first = dispatchFlight(circuit[0]),
    second = dispatchFlight(circuit[1])
  assert.equal(book.frontier(), 1)
  assert.throws(() => book.finish(second.id, second.take), /earlier/)
  assert.equal(Object.keys(records).length, 0)
  book.finish(first.id, first.take)
  book.finish(second.id, second.take)
  assert.equal(postBook(mod, storage).frontier(), 3)
  records[airFormat + '.bag1.fast'] = '[]'
  assert.equal(postBook(mod, storage).frontier(), 3)
  records[airFormat + '.bag1.full'] = raw(second)
  assert.equal(postBook(mod, storage).frontier(), 1)
  const denied = postBook(mod, {
    getItem() {
      throw Error()
    },
    setItem() {
      throw Error()
    },
  })
  assert.ok(denied.finish(first.id, first.take).row.inMemory)
  assert.equal(denied.frontier(), 2)
  const altered = structuredClone(second.take)
  altered.project.scene.nodes[1].width += 3
  assert.throws(() => denied.finish(second.id, altered), /Edited/)
  assert.equal(denied.frontier(), 2)
  assert.equal(dispatch('bag51'), undefined)
  assert.throws(() => lineProgram(mod, 'bag50?admin'))
  const e = lineProgram(mod, 'post')
  assert.equal(e.openOffice(51, 0), 0)
  assert.equal(e.openOffice(1, Infinity), 0)
  assert.equal(e.openOffice(1, 0), 1)
  for (const args of [
    [1, 1, 1, 0],
    [0, 12, 1, 0],
    [0, 3, -7, 0],
    [0, 4, 0, 9],
  ])
    assert.equal(e.assignLeg(...args), 0)
  assert.equal(e.assignLeg(0, 1, -1, -1), 1)
  assert.equal(e.assignLeg(0, 1, -1, -1), 0)
})
