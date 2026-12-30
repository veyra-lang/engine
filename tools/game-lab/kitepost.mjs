import { mod } from '../../tests/character-rally.fixture.mjs'
import { circuit } from '../../web/character/circuit.mjs'
import { inspectStep, lineProgram, lineProject, summary } from '../../web/character/routes.mjs'
import { bindCharacter, createCharacter } from '../../packages/engine/character/index.mjs'
const hz = 120
export function open() {
  let cabin = null,
    office
  return {
    id: 'kitepost',
    title: 'Kite Post',
    levels: circuit.map(c => ({ id: c.number, name: c.title })),
    chapters: 5,
    patience: 12,
    // A missed seal sends the bag back to the office. Fly until it arrives.
    play(level, hand) {
      const out = this.fly(level, hand)
      while (!out.won && out.falls.length <= this.patience) {
        const next = this.fly(level, hand)
        const shift = f => ({ ...f, t: f.t + out.seconds })
        out.falls.push(...next.falls.map(shift))
        out.events.push(...next.events.map(([t, k]) => [t + out.seconds, k]))
        for (const k of ['seconds', 'presses']) out[k] += next[k]
        for (const k of ['won', 'moves', 'score', 'rank', 'stars']) out[k] = next[k]
      }
      return out
    },
    fly(level, hand) {
      const card = circuit[level - 1]
      const e = (office = lineProgram(mod, card.id, office))
      const project = lineProject(mod, card.id, e)
      const rig = cabin ? bindCharacter(cabin, project) : createCharacter(project)
      cabin ??= { module: rig.module, exports: rig.api }
      const s = rig.s
      const events = [],
        falls = []
      let cmd = {},
        press = '',
        presses = 0,
        kinds = new Set(),
        cue = 0,
        wait = 0,
        now = 0
      let mail = 0,
        marks = 0,
        deaths = 0,
        ground = true,
        tick = 0
      const span = e.isleZ(3)
      for (; tick < 180 * hz && !s.victory; tick++) {
        const view = hand.see({
          x: s.px,
          z: s.pz,
          vx: s.vx,
          vz: s.vz,
          fly: !s.grounded,
          cue: e.controlCue(s.px, s.pz, !s.grounded),
        })
        if (view.cue !== cue) {
          cue = view.cue
          wait = Math.max(0, hand.slip())
        }
        if (wait) wait--
        else now = cue
        if (hand.ready(tick)) {
          const late = Math.min(0.2, hand.lag)
          const x = view.x + view.vx * late,
            z = view.z + view.vz * late
          const pull = (e.bearingX(x, z, view.fly) + hand.drift * 1.6 - x) * 0.82 - view.vx * 0.12
          const crouch = now === 3
          const wing = now !== 1 && !crouch && view.fly
          cmd = {
            forward: 1,
            right: Math.abs(pull) > 0.25 ? Math.sign(pull) : 0,
            glide: wing,
            jump: wing,
            run: now === 2,
            crouch,
          }
          const key = JSON.stringify(cmd)
          if (key !== press) {
            press = key
            presses++
            for (const k of ['right', 'glide', 'run', 'crouch']) if (cmd[k]) kinds.add(k)
          }
        }
        rig.step(cmd)
        if (!inspectStep(e, s, cmd)) throw Error('Rejected a legal input on ' + card.title)
        const t = tick / hz
        if (s.collected !== mail) {
          mail = s.collected
          events.push([t, 'letter'])
        }
        if (e.postmarks.value !== marks) {
          marks = e.postmarks.value
          events.push([t, 'stamp'])
        }
        if (!s.grounded && ground) events.push([t, 'takeoff'])
        if (s.grounded && !ground) events.push([t, 'landing'])
        ground = s.grounded
        if (s.deaths !== deaths) {
          deaths = s.deaths
          falls.push({ at: -s.pz, t, why: 'gap' })
          hand.forget()
          if (falls.length > this.patience) break
        }
      }
      const out = summary(e)
      const missed = [0, 1, 2].filter(i => e.mandatory(i) && !e.marked(i))
      if (missed.length && s.victory)
        falls.push({ at: -e.ringZ(missed[0]), t: tick / hz, why: 'seal ' + e.job(missed[0]) })
      hand.forget()
      return {
        won: !!s.victory && !missed.length,
        seconds: tick / hz,
        length: -span,
        reached: s.victory ? 1 : Math.min(1, s.pz / span),
        falls,
        events,
        presses,
        moves: kinds.size + 1,
        score: out.marks,
        rank: out.clean ? 1 : 0,
        stars: out.marks,
      }
    },
  }
}
