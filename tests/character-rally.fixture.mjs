import { readFileSync as file } from 'node:fs'
import { createCompiler } from '@veyra-lang/veyra/compiler'
import {
  lineProject,
  lineProgram,
  inspectStep,
  summary,
  postBook,
} from '../web/character/routes.mjs'
import { circuit } from '../web/character/circuit.mjs'
import { createCharacter } from '../packages/engine/character/index.mjs'
const compiler = createCompiler(file(new URL(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))))
export const mod = new WebAssembly.Module(
  compiler.compile(file(new URL('../web/character/air.vey', import.meta.url), 'utf8'), {
    metadata: false,
  }).bytes,
)

// Direct pilot input. The first movement starts the clock. Space doubles
// as jump and wing, including on the frames where we switch from Run.
export function dispatchFlight(card, cadence = 6, analog = false, skip = 0) {
  const e = lineProgram(mod, card.id),
    rig = createCharacter(lineProject(mod, card.id)),
    s = rig.s
  let cmd = {},
    prev = 4,
    legs = []
  for (let tick = 0; tick < 3400 && !s.victory && !s.deaths; tick++) {
    if (tick % cadence === 0) {
      const target = e.bearingX(s.px, s.pz, !s.grounded)
      const direction = (target - s.px) * 0.82 - s.vx * 0.12
      const cue = e.controlCue(s.px, s.pz, !s.grounded)
      const right = analog
        ? e.rallyAxis(s.px, s.pz, s.vx, !s.grounded)
        : Math.abs(direction) > 0.253
          ? Math.sign(direction)
          : 0
      const crouch = cue === 3 && skip !== 3
      const wing = (cue !== 1 || skip === 1) && !crouch && !s.grounded
      cmd = { forward: 1, right, glide: wing, jump: wing, run: cue === 2 && skip !== 2, crouch }
    }
    rig.step(cmd)
    if (!inspectStep(e, s, cmd)) throw Error('Rejected a legal input')
    for (let i = 0; i < 3; i++) {
      if (prev > e.ringZ(i) && s.pz <= e.ringZ(i))
        legs.push({ job: e.job(i), wing: s.wingOpen, run: !!e.charged(i), stamp: !!e.marked(i) })
    }
    prev = s.pz
  }
  return { id: card.id, e, rig, s, result: summary(e), take: rig.recording(), legs }
}
export function localOffice() {
  const records = Object.create(null)
  const storage = {
    getItem: k => records[k],
    setItem: (k, v) => {
      records[k] = v
    },
  }
  const book = postBook(mod, storage)
  return { storage, records, book }
}
export function evidence(count = 50) {
  const { records, book } = localOffice()
  for (const c of circuit.slice(0, count)) {
    const f = dispatchFlight(c)
    book.finish(f.id, f.take)
  }
  return records
}
