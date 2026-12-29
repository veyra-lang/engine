import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as file } from 'node:fs'
import { createHash } from 'node:crypto'
import { format } from '@veyra-lang/veyra'
import * as R from '@veyra-lang/engine/render'
import { machine } from '../web/wheel/runtime.mjs'
import { createArchipelago } from '../web/wheel/archipelago.mjs'
import { chart } from '../web/wheel/archipelago-data.mjs'
import { bakeArchipelago } from '../web/wheel/archipelago-bake.mjs'
import { buildStory } from '../web/wheel/archipelago-stories.mjs'
import { paintBox } from '../web/wheel/archipelago-craft.mjs'
import { random } from '../web/wheel/kit.mjs'

const screens = [
  [320, 568, 64, 100],
  [390, 844, 64, 144],
  [568, 320, 36, 55],
  [844, 390, 45, 64],
  [768, 1024, 64, 144],
  [1024, 768, 72, 104],
  [1440, 900, 72, 104],
  [1920, 1080, 72, 104],
]
const routeMachine = () => machine(Buffer.from(chart, 'base64'))
const renderSink = () => ({
  shadowMap: { enabled: false, autoUpdate: false, needsUpdate: true },
  render() {},
})
const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
const xyz = p => [p.x, p.y, p.z]
const separation = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

test('the checked-in chart is current standalone Veyra bytecode', () => {
  const text = file(new URL('../web/wheel/archipelago.vey', import.meta.url), 'utf8')
  assert.equal(format(text, { file: 'web/wheel/archipelago.vey' }), text)
  assert.equal(
    bakeArchipelago(),
    file(new URL('../web/wheel/archipelago-data.mjs', import.meta.url), 'utf8'),
  )
  assert.ok(routeMachine().bytes <= 131072)
})

test('all docks project before any paint, with a clear actor and pennant corridor', () => {
  const map = createArchipelago({ renderer: renderSink() })
  const {
    a: { dock },
    e,
  } = routeMachine()
  for (const [w, h, top, bottom] of [...screens, ...seq(48, j => [320 + j * 71, 800, 0, 0])]) {
    map.resize(w, h, { top, bottom })
    assert.equal(map.resize(w, h, { top, bottom }), false)
    for (let chapter = 0; chapter < 5; chapter++) {
      map.setChapter(chapter)
      e.arrange(w, h, top, bottom, chapter)
      const points = seq(10, i => map.project(i))
      for (const [i, p] of points.entries()) {
        assert.ok(p.visible && p.x >= 0 && p.x <= w)
        assert.ok(p.y <= h - bottom && p.y > top)
        assert.ok(map.project(i, 3.11 * map.actorScale).y >= top - 1)
        assert.ok(Math.abs(map.anchor(i).x - dock.x[i]) < 0.001)
        assert.ok(e.clearance(i, dock.spot[i], dock.rear[i]) > 2.42)
        assert.ok(e.clearance(i, dock.mast[i] * 1.86, dock.bow[i]) > 1.47)
        for (let j = 0; j < i; j++) assert.ok(Math.hypot(p.x - points[j].x, p.y - points[j].y) > 46)
      }
    }
  }
  assert.equal(map.resize(0, 0), false)
  for (const n of [-1, 5, NaN, 1.25]) assert.throws(() => map.setChapter(n), RangeError)
  for (const n of [-1, 10, '5', undefined]) assert.throws(() => map.anchor(n), RangeError)
  assert.throws(() => map.path(0, 10, 0.5), RangeError)
  assert.throws(() => map.draw({ selected: 10 }), RangeError)
  assert.throws(() => map.draw({ spotlight: -2 }), RangeError)
  assert.throws(() => map.draw({ unlocked: 11 }), RangeError)
  map.dispose()
})

test('every forward, reverse and skipped crossing follows the same spline and heading', () => {
  const map = createArchipelago({ renderer: renderSink() })
  for (const [w, h, top, bottom] of screens) {
    map.resize(w, h, { top, bottom })
    for (let c = 0; c < 5; c++) {
      map.setChapter(c)
      for (let i = 0; i < 10; i++) {
        const start = map.anchor(i)
        assert.ok([...xyz(start), start.yaw].every(Number.isFinite))
        for (let j = 0; j < 10; j++) {
          assert.deepEqual(xyz(map.path(i, j, -0.03)), xyz(start))
          assert.deepEqual(xyz(map.path(i, j, 1.23)), xyz(map.anchor(j)))
          if (i === j) continue
          for (const t of [0.073, 0.225, 0.5, 0.75, 0.961]) {
            const a = map.path(i, j, t)
            const b = map.path(j, i, 1 - t)
            assert.ok(separation(a, b) < 0.00004)
            assert.ok(Math.cos(a.yaw - b.yaw) < -0.9999)
            const n = map.path(i, j, t + 0.0001)
            const dir = Math.atan2(n.x - a.x, n.z - a.z)
            assert.ok(Math.cos(dir - a.yaw) > 0.9997)
          }
        }
      }
    }
  }
  map.dispose()
})

// Check against the mesh that was actually handed to the renderer. Bucket
// its nonvertical faces by x to keep a full pass over 36 spans inexpensive.
function deckTest(geometry) {
  const pos = geometry.attributes.position.array
  const idx = geometry.index.array
  const sorted = new Map()
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3
    const ax = pos[a],
      az = pos[a + 2],
      bx = pos[b],
      bz = pos[b + 2],
      cx = pos[c],
      cz = pos[c + 2]
    const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
    if (area > -0.000001) continue
    for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.floor(Math.max(ax, bx, cx)); x++) {
      if (!sorted.has(x)) sorted.set(x, [])
      sorted.get(x).push(p => {
        const u = ((bz - cz) * (p.x - cx) + (cx - bx) * (p.z - cz)) / area
        const v = ((cz - az) * (p.x - cx) + (ax - cx) * (p.z - cz)) / area
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) return false
        const y = pos[a + 1] * u + pos[b + 1] * v + pos[c + 1] * (1 - u - v)
        return Math.abs(y - p.y) < 0.019
      })
    }
  }
  return p => sorted.get(Math.floor(p.x))?.some(on => on(p))
}

test('tyre contact lies on the built planks, including curved spans at phone widths', () => {
  const map = createArchipelago({ renderer: renderSink() })
  for (const [w, h, top, bottom] of screens.slice(0, 7)) {
    map.resize(w, h, { top, bottom })
    for (let c = 0; c < 5; c++) {
      map.setChapter(c)
      map.draw({ selected: 2, unlocked: 4, spotlight: 8 })
      let road
      const plates = []
      const docks = seq(10, i => map.anchor(i))
      map.scene.traverse(n => {
        if (n.name === 'Sugarwood viaduct') road = n.geometry
        if (!n.isInstancedMesh || !n.name.startsWith('Island works · drum')) return
        for (let k = 0; k < n.count; k++) {
          const matrix = n.getMatrixAt(k, new R.Mat4())
          const e = matrix.elements
          if (e[0] < 3.5 || e[5] > 0.067) continue
          const index = docks.findIndex(a => a.x === e[12] && a.z === e[14])
          if (index >= 0) {
            const shifted = n.geometry.clone().applyMatrix4(matrix)
            plates[index] = deckTest(shifted)
            shifted.dispose()
          }
        }
      })
      const deck = deckTest(road)
      assert.equal(plates.filter(Boolean).length, 10)
      for (let i = 0; i < 9; i++) {
        for (let sample = 0; sample <= 120; sample++) {
          const p = map.path(i, i + 1, sample / 120)
          assert.ok(
            deck(p) || plates[i](p) || plates[i + 1](p),
            'Unsupported contact at ' + [w, h, c, i, sample],
          )
        }
      }
    }
  }
  map.dispose()
})

function print(group) {
  // Growing an instance buffer may change submission order.
  const parts = []
  group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.visible) return
    assert.ok(mesh.count <= mesh.capacity)
    const entries = mesh.instanceMatrix.array.subarray(0, mesh.count * 16)
    assert.ok(entries.every(Number.isFinite))
    parts.push(createHash('sha256').update(mesh.name).update(entries).digest('hex'))
  })
  return createHash('sha256').update(parts.sort().join('')).digest('hex')
}

test('all fifty landmarks have distinct geometry and live movement independent of colour', () => {
  const vm = routeMachine()
  const kit = paintBox(),
    world = new R.Group(),
    shapes = new Set()
  for (let c = 0; c < 5; c++) {
    vm.e.arrange(1440, 900, 72, 104, c)
    for (let i = 0; i < 10; i++) {
      const fixed = kit.artist(world, 'Fixed', true),
        live = kit.artist(world, 'Live')
      // Arrange every diorama at the same berth, with the same plant seed.
      vm.a.dock.spot[i] = 2.78
      vm.a.dock.rear[i] = -2.35
      const step = buildStory(fixed, i, c, 1, random(29), vm)
      fixed.flush()
      const motion = t => {
        live.begin()
        step(live, t, 0)
        live.flush()
        return print(live.group)
      }
      const once = motion(0.41)
      assert.notEqual(once, motion(1.11))
      assert.equal(once, motion(0.41))
      shapes.add(print(fixed.group) + once)
      live.dispose()
      fixed.dispose()
    }
  }
  assert.equal(shapes.size, 50)
  assert.equal(world.children.length, 0)
  kit.dispose()
})

test('the caller keeps the actor, camera projections and shadow policy on every path', () => {
  const renderer = renderSink()
  const map = createArchipelago({ renderer, reduced: true })
  const actor = new R.Group()
  map.scene.add(actor)
  const screen = map.project(4)
  const before = { ...renderer.shadowMap }
  let passed = 0
  renderer.render = (s, c) => {
    assert.equal(map.scene, s)
    assert.equal(map.camera, c)
    assert.equal(actor.position.x, map.anchor(4).x)
    assert.equal(renderer.shadowMap.enabled, true)
    passed++
  }
  const opts = {
    selected: 4,
    unlocked: 5,
    arrival: 0.6,
    beforeRender: current => {
      assert.equal(current, map)
      actor.position.x = current.anchor(4).x
    },
  }
  map.draw(opts)
  const live = map.scene.children
    .find(n => n.name === 'The four seas')
    .children.find(n => n.name === 'The fairground')
  const still = print(live)
  map.draw({ ...opts, time: 35, pressure: 1 })
  assert.equal(print(live), still)
  assert.deepEqual(map.project(4), screen)
  assert.equal(passed, 2)
  assert.deepEqual(renderer.shadowMap, before)
  renderer.render = () => {
    throw Error('Rejected frame')
  }
  assert.throws(() => map.draw({ pressure: 4 }), /Rejected frame/)
  assert.deepEqual(renderer.shadowMap, before)
  map.dispose()
  map.dispose()
  assert.equal(actor.parent, map.scene)
  assert.equal(map.scene.children.length, 1)
  assert.throws(() => map.draw(), /disposed/)
})

test('rolling contact follows the rider and the arrival only appears at an open dock', () => {
  const renderer = renderSink(),
    map = createArchipelago({ renderer })
  function named(tag) {
    return map.scene.children[0].children.find(n => n.name === tag)
  }
  const opts = { time: 0.347, unlocked: 3, selected: 2, spotlight: 1 }
  map.draw({ ...opts, rider: map.anchor(2) })
  const mesh = named('Rolling contact').children[0]
  const at = new R.Mat4()
  const check = p => {
    const e = mesh.getMatrixAt(0, at).elements
    assert.ok(mesh.visible)
    assert.ok(Math.hypot(e[12] - p.x, e[14] - p.z) < 0.00001)
    assert.ok(Math.abs(e[13] - p.y - 0.024) < 0.00001)
  }
  check(map.anchor(2))
  const p = map.path(1, 2, 0.396)
  map.draw({ ...opts, beforeRender: () => p })
  check(p)
  const still = print(named('The fairground'))
  map.draw({ ...opts, arrival: 0.5 })
  assert.equal(mesh.visible, false)
  assert.notEqual(print(named('The fairground')), still)
  map.draw({ ...opts, arrival: 1 })
  assert.equal(print(named('The fairground')), still)
  map.draw({ ...opts, unlocked: 2 })
  const locked = print(named('The fairground'))
  map.draw({ ...opts, unlocked: 2, arrival: 0.53 })
  assert.equal(print(named('The fairground')), locked)
  map.dispose()
})
