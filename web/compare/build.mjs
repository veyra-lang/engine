import { readFileSync as read } from 'node:fs'
import { engines, recipes } from './catalog.mjs'
import { checkStudy } from '../../tools/physics-study.mjs'
import { context, esc, shell, github, veyra, src } from '../site/shell.mjs'
import { file } from '../site/base.mjs'

const options = (id, title, choices) =>
  `<div role="group" class="picker" aria-label="${title}">${choices.map(([value, name], i) => `<button type="button" data-${id}="${value}" aria-pressed="${!i}">${esc(name)}</button>`).join('')}</div>`
const val = n => n.toFixed(2)
function bars({ id, mode, values, ratio, ci }) {
  const [, intro, tip] = recipes[id]
  const lead = ci[0] > 1 ? 'Veyra' : ci[1] < 1 ? 'Rust' : 'Unclear'
  const result =
    lead === 'Unclear'
      ? 'The interval includes a tie.'
      : `${lead} was ${val(Math.max(ratio, 1 / ratio))}× faster than ${lead === 'Veyra' ? 'Rust' : 'Veyra'}.`
  const chart = values
    .map(
      ({ name, ns }) =>
        `<div class="bar" data-v="${name === 'Veyra'}"><dt>${esc(name)}</dt><dd><span aria-hidden="true" style="width:${(ns / values.at(-1).ns) * 100}%"></span><b>${(ns / 1000).toFixed(3)} µs</b></dd></div>`,
    )
    .join('')
  return `<article class="result" data-panel="${id}-${mode}"${id === 'impulses' && mode === 'web' ? '' : ' hidden'}>
   <div><h3>${result}</h3><p>${esc(intro)}</p><p>${esc(tip)}</p></div>
   <div class="plot">
    <dl>${chart}</dl>
    <p>Rust time divided by Veyra time, 95% interval from ${ci[0].toFixed(3)} to ${ci[1].toFixed(3)}.</p>
   </div>
  </article>`
}

function row([category, name, url, peer, task, limit, guide, action, section]) {
  const reference = url
    ? `<a href="${esc(url)}">${esc(name)}<span aria-hidden="true"> ↗</span></a>`
    : esc(name)
  return `<tr data-topic="${category}"><th scope="row">${reference}</th>
   <td data-field="Workflow">${esc(peer)}</td>
   <td data-field="In Veyra">${esc(task)} <a href="../guide/${guide}.html${section ? '#' + esc(section) : ''}">${esc(action)}</a></td>
   <td data-field="Check before choosing">${esc(limit)}</td></tr>`
}
export function compare() {
  const { data, rows } = checkStudy()
  const filters = [
    ['All', 'All engines'],
    ['Agent', 'Agent tools'],
    ['World', '3D worlds'],
    ['2D', '2D games'],
    ['Release', 'Publishing'],
  ]
  const body = `<div class="rail study">
    <h1>Choosing an engine</h1>
    <p class="intro">Compare a task, then try it in Veyra. Each example includes a check you can run before committing to a tool.</p>
    <nav class="tabs" aria-label="On this page"><a href="#workflows">Compare ${engines.length} engines</a><a href="#time">Physics timings</a><a href="#shipping">Build targets</a></nav>
    <section id="workflows" aria-labelledby="job">
     <h2 class="sr" id="job">Workflows</h2>
     <div class="controls">${options('filter', 'Choose a workflow', filters)} <span id="showing" role="status">${engines.length} engines</span></div>
     <table class="matrix">
       <caption class="sr">Game development workflows, working examples and limitations.</caption>
       <thead><tr><th scope="col">Engine or library</th><th scope="col">Workflow</th><th scope="col">In Veyra</th><th scope="col">Check before choosing</th></tr></thead>
       <tbody>${engines.map(row).join('')}</tbody>
     </table>
    </section>
    <section aria-labelledby="cost" id="time">
      <p class="eyebrow">Selected Veyra speedups · ${esc(data.cpu)}</p>
      <h2 id="cost">Time for one physics calculation</h2>
      <p>The bars measure time. Shorter is faster. Each row gives the median of ${data.rounds} batches in microseconds per call. Rendering, input and loading are outside the timer.</p>
      <div class="controls">
        ${options(
          'case',
          'Choose a calculation',
          Object.entries(recipes).map(([id, [label]]) => [id, label]),
        )}
        ${options('mode', 'Choose an execution target', [
          ['web', 'WebAssembly'],
          ['native', 'Native'],
        ])}
      </div>
      <div aria-live="polite" aria-atomic="true">${rows.map(bars).join('')}</div>
      <p class="note" id="runtime-note">The web run used Node ${esc(data.tools.node)} and V8. TypeScript compiled to JavaScript. The four other versions ran as WebAssembly.</p>
      <p class="note" id="native-note" hidden>Native code ran on ${esc(data.os)}. Go used a separate timing harness. TypeScript only appears in the web run.</p>
      <p class="note">These three examples use the first random input set from ${esc(data.when.slice(0, 10))}. Other languages win some tasks in the full study. Compare all four input sets before estimating a frame budget.</p>
      <div class="tabs"><a href="${veyra}benchmarks/">All 120 tasks and outcomes</a><a href="observations.json" download>Raw samples</a><a href="${github}/tree/main/research/physics">Method</a></div>
    </section>
    <section id="shipping">
      <h2>Which builds have been tested?</h2>
      <p>Six games share the same recorded inputs across builds. The checks cover the game rules and selected images. The final store submission remains with the publisher.</p>
      <dl class="devices">
       <div><dt>Browser</dt><dd>Open a single exported HTML game, play it offline and compare the recorded outcome.</dd></div>
       <div><dt>Desktop</dt><dd>macOS ran locally. Linux ran in a virtual machine. Windows ran with Wine. Test native Windows before shipping.</dd></div>
       <div><dt>iPhone</dt><dd>Six games completed in the iPhone 17 simulator. Check touch, memory and heat on a phone.</dd></div>
       <div><dt>Android</dt><dd>Built six debug packages and tested activity behaviour in a simulated framework. The device graphics path still needs a hardware run.</dd></div>
       <div><dt>Steam</dt><dd>Validated 30 launch paths locally. Uploads and storefront configuration are separate steps.</dd></div>
       <div><dt>Unreal</dt><dd>The standalone C++ host ran the recordings. Verify the component in the editor and in a packaged level.</dd></div>
      </dl>
      <div class="tabs"><a href="../guide/ports.html">Build a game</a><a href="../guide/verified-compiler.json">Compiler checks</a><a href="../guide/verified-native-ports.json">Earlier platform tests</a></div>
    </section>
   </div>`
  file('compare/observations.json', read('research/physics/observations.json'))
  file('assets/compare.js', src('compare/controls.mjs'))
  shell(context('compare'), {
    heading: 'Choosing a game engine',
    description:
      'Compare game projects by workflow, see physics measurements and check the builds that have actually run.',
    body,
    css: src('compare/compare.css'),
    scripts: '<script defer src="../assets/compare.js"></script>',
  })
}
