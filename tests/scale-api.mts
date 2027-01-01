import { createBreakpoints } from '@veyra-lang/engine/debug'
import { toolInput, runPositionTool, applyPositionTool } from '@veyra-lang/engine/extensions'
import { createEmitter } from '@veyra-lang/engine/particles'
import { createComputeField } from '@veyra-lang/engine/compute'
import type { VM } from '@veyra-lang/veyra'
import { createCompoundWorld } from '@veyra-lang/engine/compound'
// Compile only. Values represent application-owned inputs. Exercise the
// same public paths available from a package, including negative cases.
import {
  Mesh,
  Geometry,
  Flat,
  batchMeshes,
  Raycaster,
  LOD,
  Perspective,
  FrameProfiler,
  RenderGraph,
  Scene,
  OcclusionCuller,
  type Renderer,
} from '@veyra-lang/engine/render'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { createXRView, followXR, type Session, type XRLayer } from '@veyra-lang/engine/render/xr'
import { createNav, type FlowStatus } from '@veyra-lang/engine/nav'
import { createCrowd } from '@veyra-lang/engine/crowd'
import { createNavMesh } from '@veyra-lang/engine/navmesh'
import { createRouteGrid } from '@veyra-lang/engine/routes'
import { createECS } from '@veyra-lang/engine/ecs'
import { createBehavior } from '@veyra-lang/engine/behavior'
import { createMixer } from '@veyra-lang/engine/audio'
import {
  createPose,
  createRetargetedPose,
  rigNodes,
  type MeshData,
} from '@veyra-lang/engine/assets'
import { importFBX, convertFBX } from '@veyra-lang/engine/fbx'
import { createRayIndex } from '@veyra-lang/engine/rays'
import { createWorld3, createTriangleSurface } from '@veyra-lang/engine/physics3'
import { createRagdoll } from '@veyra-lang/engine/ragdoll'
import { createVehicleWorld } from '@veyra-lang/engine/vehicle'
import { createCloth } from '@veyra-lang/engine/cloth'
import { createTranslator } from '@veyra-lang/engine/locale'
import { loadGameFont, type PaintOptions } from '@veyra-lang/engine/paint'
import { planLightmap } from '@veyra-lang/engine/lightmap'
import { readSplats, createSplatCloud } from '@veyra-lang/engine/splats'
import { inspectMaterial, createSurfaceMaterial } from '@veyra-lang/engine/material'
import { mountMenu, inspectMenu, menuRoute, findIcons } from '@veyra-lang/engine/ui'
import { createSceneRoom, applyScenePatch } from '@veyra-lang/engine/coedit'
import { compose, type PrefabProject } from '@veyra-lang/engine/prefabs'
import { createArena, prepareGame, connectMatch } from '@veyra-lang/engine/rooms'
import { Timeline, type Simulation } from '@veyra-lang/engine/app'

export async function probe(
  model: MeshData,
  data: Uint8Array,
  project: PrefabProject,
  input: unknown,
  simulation: Simulation,
  gl: Renderer,
  session: Session,
  layer: XRLayer,
) {
  const checkpoint = { tick: 0, score: 0, available: true }
  const points = createBreakpoints(checkpoint, [
    { field: 'score', when: 'minimum', value: 10 },
    { field: 'available', when: 'equal', value: false },
  ])
  points.check(checkpoint, { tick: 1, score: 12, available: false })?.stops[0].index
  // @ts-expect-error A boolean has no numeric threshold.
  createBreakpoints(checkpoint, [{ field: 'available', when: 'minimum', value: 1 }])
  // @ts-expect-error This project has no field named best.
  createBreakpoints(checkpoint, [{ field: 'best', when: 'change' }])
  const toolRows = [{ id: 'tree', x: 1, y: 2, z: 3, tag: 4 }]
  const trial = toolInput(toolRows, 'tree')
  const changes = runPositionTool(
    'pub fn arrange(n:int, i:int, amount:double) { points[i].x+=amount }',
    trial,
    2,
  )
  applyPositionTool(toolRows, trial, changes)[0].tag
  const room = createSceneRoom(project, { history: 16 })
  const editor = room.join()
  const snapshot = room.snapshot()
  const change = editor.commit({ base: 0, edits: [{ id: 'tree', field: 'x', value: 1 }] })
  if (change.ok && change.patch) applyScenePatch(snapshot, change.patch)
  // @ts-expect-error Must not change a project script through an editor batch.
  editor.commit({ base: 0, edits: [{ id: 'tree', field: 'script', value: 'example' }] })
  // @ts-expect-error Coordinates require numbers.
  editor.commit({ base: 0, edits: [{ id: 'tree', field: 'x', value: '1' }] })
  editor.leave()
  const pose = createPose(model)
  pose.mix(0, 0, 1, 0, 0.5)
  pose.setIK([{ chain: [0, 1, 2], target: [1, 2, 3], pole: [0, 1, 0] }])
  pose.setMorph(0, [0.5, 0.5])
  const motion = createRetargetedPose(model, model, { links: [[0, 1]] })
  motion.seek(0, 0.5)
  rigNodes(model)
  importFBX(data, { sampleRate: 120 })
  convertFBX(data).glb
  // @ts-expect-error unsupported FBX sample rates
  convertFBX(data, { sampleRate: 14 })
  const grid = createNav()
  const state: FlowStatus = grid.planFlow(0, [[1, 2]]).step(23)
  const c = createCrowd()
  c.add([2, 2], { field: 0, radius: 0.2 })
  createRouteGrid().prepareRoutes()
  createNavMesh({ positions: [0, 0, 0, 0, 0, 1, 1, 0, 0] }).locate([0.2, 0, 0.2])
  const entities = createECS({
    components: { speed: { x: 'real' } },
    groups: { live: { include: ['speed'] } },
  })
  entities.groups.live()
  // @ts-expect-error undeclared group
  entities.groups.flying()
  createBehavior({ tree: { selector: [{ wait: 2 }, { action: 'go' }] } })
  createMixer({ test: ['jump'] }).mute('test')
  const batch = batchMeshes(new Mesh(new Geometry(), new Flat()), { mergeColors: true })
  const lod = new LOD(0.12).addLevel(batch.group)
  const renderer = await openRenderer(document.body, {
    shadows: true,
    profile: new FrameProfiler(60),
  })
  const stats = renderer.render(lod, new Perspective())
  new RenderGraph([]).describe(80, 64)
  const scene = new Scene()
  scene.occlusion = new OcclusionCuller()
  createXRView(gl, scene).draw(null, layer)
  followXR(gl, scene, { session, space: {}, layer }).dispose()
  const rgb = planLightmap({ surfaces: [], samples: 2, bounces: 1 })
  rgb.cancel()
  const cloud = createSplatCloud(readSplats(data))
  cloud.prepare(new Perspective())
  scene.add(cloud.mesh)
  const { graph } = inspectMaterial(input)
  const paint = createSurfaceMaterial(graph)
  paint.update('mask', { amount: 0.5 })
  const menu = inspectMenu(input)
  menuRoute(menu, ['play'])
  const view = mountMenu(document.body, menu, { onAction: ({ values }) => void values })
  view.focus(findIcons('map')[0]?.id)
  const language = createTranslator({ ru: { title: 'Полёт' } })
  const options: PaintOptions = {
    language,
    font: await loadGameFont(data),
    masks: { a: { kind: 'disc', x: 0, y: 0, radius: 1 } },
  }
  const world = createCompoundWorld()
  const body = world.compound({
    parts: [
      { shape: 'box', size: [1, 2, 3] },
      { shape: 'sphere', radius: 1 },
    ],
  })
  const queries = createRayIndex(world)
  queries.refresh()
  queries.ray([0, 2, 0], [0, -1, 0], { skip: body })?.part
  queries.scan(new Float32Array(600), { out: new Float32Array(900) })
  // @ts-expect-error Packets use a Float32Array on both sides.
  queries.scan(new Float64Array(6))
  world.components(body)
  world.events()[0]?.partA
  // @ts-expect-error planes cannot be children
  world.compound({ parts: [{ shape: 'plane' }] })
  createRagdoll(world, pose, { bones: [{ from: 'arm', to: 'hand' }] }).sync(0.5)
  createTriangleSurface({ positions: [0, 0, 0, 0, 0, 1, 1, 0, 0] }).ray([0, 1, 0], [0, -1, 0])
  createVehicleWorld().attachVehicle(body)
  createCloth().geometry()
  compose(project, 'New group', [
    { key: 'a', template: 'first' },
    { key: 'b', parent: 'a', template: 'second' },
  ])
  new Timeline(simulation).step(0)
  const game = prepareGame('rules', { players: 2 })
  const host = createArena<string>(game)
  host.join('a')
  host.join('b')
  const client = connectMatch(game, host.pair()[0].welcome)
  const command = client.predict(1)
  if (command) host.submit('a', command)
  for (const row of host.advance()) if (row.frame) client.receive(row.frame)
  return { stats, state, options, memory: new Raycaster().prepare(lod).indexBytes }
}

export async function stream(vm: VM, host: HTMLElement) {
  const renderer = await openRenderer(host)
  const f = createComputeField(vm, 'advance', { renderer })
  f.repeat(4, 0.25)
  await f.read(['p.x'], 8, 32)
  f.dispose()
  const e = createEmitter(renderer, {
    count: 65536,
    nozzles: 8,
    seed: 17,
    streak: 0.01,
    high: '#abcdef',
  })
  const scene = new Scene()
  scene.add(e.node)
  e.configure({ gravity: [0, -9.8, 0], velocity: [0, 5, 0] })
  e.step(4)
  const rows = await e.read(0, 32, ['x', 'z'])
  rows.x[1]
  // @ts-expect-error A read of X and Z did not request Y.
  rows.y[1]
  // @ts-expect-error Invalid column.
  await e.read(0, 4, ['wrong'])
  e.dispose()
  renderer.dispose()
}

import { createSpatialAudio, positionCue, spatialLevels } from '@veyra-lang/engine/spatial'
import type { SoundCue } from '@veyra-lang/engine/audio'
declare const roomCue: SoundCue, ear: Perspective
const channel = createSpatialAudio(ear, {
  context: new OfflineAudioContext(2, 48000, 48000),
  model: 'HRTF',
  groups: ['engine', 'waves'],
})
const sourcePoint = { x: 1, y: 0, z: -2 }
channel.setVolume('engine', 0.25)
channel.play('click', sourcePoint, {
  group: 'engine',
  loop: true,
  cone: { inner: 30, outer: 150 },
}).rate = 1.15
channel.play({ rate: 24000, samples: new Float32Array(48000) }, ear).stop()
const channelCue: SoundCue = positionCue(roomCue, ear, sourcePoint)
const channelGain: number = spatialLevels(ear, sourcePoint).gain
// @ts-expect-error world sound locations need a Z coordinate
channel.play('spark', { x: 4, y: 0 })
// @ts-expect-error the sound input format is a mono normalized Float32 stream
channel.play({ rate: 16000, samples: new Int16Array(1024) }, ear)

import { createInputMap, type InputProfile } from '@veyra-lang/engine/input'
const shortcuts = createInputMap([
  { id: 'run', keys: ['ArrowUp'], pad: ['leftY-', 'up'], touches: ['go'] },
])
shortcuts.gamepad({ down: 2, leftY: -1 })
shortcuts.key('ArrowUp', true)
shortcuts.touch(7, 'go')
shortcuts.bind('run', 'pad', 0, 'west', { swap: true })
const savedKeys: InputProfile = shortcuts.snapshot()
shortcuts.restore(savedKeys)
// @ts-expect-error unknown gamepad direction
shortcuts.bind('run', 'pad', 0, 'upLeft')

import { retimeTrack, type MotionTrack } from '@veyra-lang/engine/motion'
import { createTurns } from '@veyra-lang/engine/app'
import type { EventRule } from '@veyra-lang/engine/scene'
declare const beforeMotion: MotionTrack, turnTape: Timeline
retimeTrack(beforeMotion, 240)
const turnFrame: number = createTurns(turnTape, { every: 6 }).advance(2)
const visualWin: EventRule = {
  when: 'COLLECTED',
  do: 'win',
  conditions: [{ field: 'lights', test: '>=', value: 1 }],
}

import { Plane, Vec3 } from '@veyra-lang/engine/render'
import { createLighting } from '@veyra-lang/engine/lighting'
function lensTest(renderer: Renderer, scene: Scene, camera: Perspective, mirror: Mesh) {
  const l = createLighting(renderer, scene, camera, {
    focusDistance: 5,
    shutterSeconds: 1 / 48,
    motionBudget: 1048576,
  })
  l.reflect(mirror, new Plane(new Vec3(0, 0, 1), 0))
  l.apply({ focusDistance: l.focusAt(mirror), shutterSeconds: 0 })
  l.track(scene, { vertices: true })
  const bytes: number = l.render(0).memory.motionBytes
  // @ts-expect-error focus needs a world point or a node
  l.focusAt(6)
  l.untrack(scene)
  l.dispose()
  return bytes
}

import { captureExposure, focusDepth } from '@veyra-lang/engine/optics'
async function exposeScreen(
  view: Awaited<ReturnType<typeof openRenderer>>,
  scene: Scene,
  camera: Perspective,
) {
  const depth = focusDepth(camera, new Vec3(0, 0, 0))
  const controller = new AbortController()
  const shot = await captureExposure(view, scene, camera, {
    samples: 12,
    lensRadius: 0.1,
    focusDistance: depth,
    signal: controller.signal,
    onProgress(n, total) {
      if (n > total) controller.abort()
    },
  })
  return shot.pixels
}
