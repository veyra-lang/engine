// Compile the very same stage as the exported Studio recording.
// The chart replays the emitted Wasm. Its decorations are SVG.
import {compile,instantiate} from '@veyra-lang/veyra'
import {sampleScene} from '@veyra-lang/engine/templates'
import {sceneSources,expandInputs} from '@veyra-lang/engine/scene'
import {Playtest} from '@veyra-lang/engine/playtest'
import {courses} from '../studio/courses.mjs'
import {safeJson} from './shell.mjs'

let cached
export function recording(){
  if(cached)return cached
  const scene=sampleScene('orchard')
  const tape=expandInputs(courses.orchard)
  const vm=compile(sceneSources(scene),{simd:false})
  const lab=new Playtest(scene,tape)
  try {
    const sweep=lab.sweep('jump')
    if(!sweep.complete||sweep.wins===0)throw Error('Check the Orchard jump range.')
    // Compare every available press with the replay inspector before shipping.
    const host=instantiate(vm)
    const wins=new Set()
    for(const span of sweep.spans){
      if(span.outcome==='won')for(let t=span.first;t<=span.last;t++)wins.add(t)
    }
    const original=sweep.window.press
    if(!wins.has(original))throw Error('The saved run must win.')
    for(let t=sweep.first;t<=sweep.last;t++){
      const e=host.exports
      e.start()
      for(let i=1;i<=tape.length;i++) {
        const input=(tape[i-1]&~16)|(i>=t&&i<t+sweep.hold?16:0)
        e.advance(input)
      }
      if(!!e.won.value!==wins.has(t))throw Error('Inconsistent recording at '+t)
    }
    const nodes=new Map(scene.nodes.map(node=>[node.id,node]))
    const items=scene.nodes.filter(node=>['floor','pad','portal','light'].includes(node.kind)).map(node=>{
      const parent=nodes.get(node.parent)
      return [node.kind,node.x+(parent?.x??0),node.y+(parent?.y??0),node.width]
    })
    cached={items,hold:sweep.hold,first:sweep.first,last:sweep.last,
      original,hz:lab.hz,ticks:lab.ticks,spans:sweep.spans,won:sweep.wins,
      words:courses.orchard,bytes:Buffer.from(vm.bytes).toString('base64')}
    return cached
  }finally{lab.dispose()}
}

export function jumpChart(base){
  const scene=recording()
  const first=scene.spans.find(s=>s.outcome==='won').first
  const last=scene.spans.findLast(s=>s.outcome==='won').last
  const points=[['One tick early',first-1],['First win',first],['Original',scene.original],['Last win',last],['One tick late',last+1]]
  return `<section class="jump-study" id="jump-window" aria-label="Orchard recording">
    <div class="jump-readout"><span class="eyebrow">Orchard · ${scene.hz} ticks/s</span><strong id="jump-score" aria-live="polite"></strong></div>
    <svg id="trajectory" aria-label="Side view of the player’s measured path" role="img" viewBox="0 0 760 243" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#f0b495"/><stop offset="1" stop-color="#fbe7b9"/></linearGradient>
        <linearGradient id="river" x2="0" y2="1"><stop stop-color="#57b7ac"/><stop offset="1" stop-color="#107276"/></linearGradient>
        <pattern id="rock" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M2 5l3-1" stroke="#ffe0a2" stroke-width="2" opacity=".27"/></pattern>
      </defs>
      <rect width="760" height="243" fill="url(#dawn)"/>
      <circle cx="566" cy="69" r="44" fill="#fff1bc"/>
      <path d="M0 167L57 94 87 101 151 43 244 124 280 109 316 147 352 115 412 144 464 81 541 139 613 73 664 103 706 59 760 128V243H0" fill="#d99873"/>
      <path d="M0 157L86 109 118 130 165 85 213 130 276 98 357 173 430 117 493 160 575 124 632 149 686 116 760 142V243H0" fill="#af8273"/>
      <path d="M0 161Q65 100 149 148T312 164T519 144T760 127V243H0" fill="#508579"/>
      <path d="M0 191H760V243H0" fill="url(#river)"/>
      <path d="M93 212h121m9-7h25m-46 17h64m245-19h107m-118 13h78m-49 14h16" fill="none" stroke="#c7edce" opacity=".7" stroke-width="2"/>
      <g id="jump-level"></g>
      <path id="jump-ghost" stroke="#fff9eb" stroke-width="4" stroke-dasharray="3 7" stroke-linecap="round" fill="none"/>
      <path id="jump-line" stroke="#111f2a" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
      <g id="runner">
        <path d="M-5-3l-5 3m12-3 5 3" stroke="#142932" stroke-width="5" stroke-linecap="round"/>
        <rect x="-7" y="-19" width="14" height="16" rx="4" fill="#1e7871" stroke="#152932" stroke-width="2"/>
        <path d="M-5-15l-16 5 5-6-4-3 14-1" fill="#da4726"/>
        <rect x="-10" y="-31" width="22" height="17" rx="6" fill="#fab83c" stroke="#19282c" stroke-width="2"/>
        <rect x="-5" y="-27" width="17" height="10" rx="4" fill="#142932"/>
        <path d="M1-24v4m7-4v4" stroke="#fff" stroke-width="2.5"/>
      </g>
    </svg>
    <div class="jump-time">
      <label for="jump-at">Press Jump at tick <output id="jump-tick">${scene.original}</output></label>
      <span id="jump-shift"></span><button type="button" class="btn" id="jump-play">Replay</button>
    </div>
    <input id="jump-at" type="range" min="${scene.first}" max="${scene.last}" value="${scene.original}" step="1">
    <div class="jump-cases">${points.map(([label,press])=>`<button type="button" data-press="${press}" aria-pressed="${press===scene.original}">${label} <span>${press}</span></button>`).join('')}</div>
    <p class="jump-note">Hold Jump for ${scene.hold} ticks. The dotted path is the original run. ${scene.won} of ${scene.last-scene.first+1} starting ticks reach the gate with all three lights. <a href="${base}studio/index.html#orchard">Open the level</a></p>
    <script type="application/json" id="jump-tape">${safeJson(scene)}</script>
  </section>`
}
