import { recipes } from '../island/recipes.mjs'
import { veyraCode } from '../lab/highlight.mjs'
import { bench, buildHedgehog, rivals } from './bench.mjs'
import { context, esc, shell, src, veyra, github } from './shell.mjs'

const examples = {
  canal: {
    en: [
      'Canal',
      'Cut a canal through the square. Add a crossing and keep the path to the lighthouse open.',
    ],
  },
  terrace: {
    en: [
      'Terrace',
      'Raise two houses above the square. Add a smaller house at the foot of the terrace and switch to late afternoon.',
    ],
  },
  garden: {
    en: [
      'Garden',
      'Turn the courtyard house into a garden. Plant two lemon trees and an olive tree among the flowers.',
    ],
  },
}

function editLesson({ title, href, source, instruction, code, prompt }) {
  return `<details class="trip-edit">
    <summary>${esc(title)}</summary>
    <p>${instruction}</p>
    <div class="trip-editor">
      <div><a href="${esc(href)}">${esc(source)}</a>
      <button type="button" data-trip-copy="code" aria-live="polite">Copy code</button></div>
      <pre tabindex="0"><code>${veyraCode(code)}</code></pre>
    </div>
    <div class="trip-request">
      <button type="button" data-trip-copy="p" aria-live="polite">Copy prompt</button>
      <p>${esc(prompt)}</p>
    </div>
  </details>`
}

/** What the engine contains, each part with the page that explains it. */
const parts = ({ base, internal }) => [
  [
    'Editor',
    `Place objects, draw levels, animate them, change a rule and press Play. <a href="${base}guide/studio.html">Studio</a> runs in a browser, also offline.`,
  ],
  [
    'Rules',
    `Write them in Veyra. They run as WebAssembly on the web and as <a href="${base}guide/desktop.html">machine code</a> in an app.`,
  ],
  [
    'Graphics',
    `2D, side view and 3D. Animated glTF models, shadows, reflections and <a href="${base}guide/lighting.html">16 lighting effects</a>.`,
  ],
  [
    'Physics',
    `<a href="${base}guide/physics3.html">Solid bodies</a> with joints, ropes, <a href="${base}guide/nav.html">path finding</a> and crowds.`,
  ],
  [
    'Play',
    `Keyboard, touch and <a href="${base}guide/gamepad.html">gamepad</a>. Sound. <a href="${base}guide/rollback.html">Online rooms</a> for two to four players.`,
  ],
  [
    'Tests',
    `Every run is a recording that repeats to the last bit. <a href="${base}guide/agents.html">Agents</a> play, look and check from a terminal.`,
  ],
  [
    'Release',
    `One web page, or projects for Windows, macOS, Linux, iPhone, Android and Steam. <a href="${base}guide/ports.html">Choose a target</a>.`,
  ],
  [
    'Price',
    `Free, and the <a href="${github}">whole source</a> is on GitHub. The <a href="${github}/blob/main/LICENSE">license</a> says who may use it.`,
  ],
]

export function home() {
  const opening = src('wheel/journeys.vey')
    .split('fn theBreakwater() {')[1]
    ?.match(/pontoon\([^)]*\)/)?.[0]
  if (!opening?.endsWith(', 5.8)')) throw Error('Missing opening pontoon in The Breakwater')
  const c = context('')
  const { language, base, internal } = c
  const pause = 'Pause motion'
  const resume = 'Resume motion'
  const preview = 'A hillside village in the blue sea, with a windmill, a harbour and a lighthouse.'
  const action = 'Build on the island'
  const walk = 'Take a walk'
  const docs = 'Read the manual'
  const summary =
    'A game engine for 2D and 3D games. Edit a live scene, give an agent a change to make, or work directly in Veyra.'
  const locale = '?lang=' + language
  const lang = '#orchard'
  const cards = ['canal', 'terrace', 'garden'].map(id => {
    const { source } = recipes.find(item => item.id === id)
    const [label, goal] = examples[id].en
    const instruction =
      goal +
      ' Work in packages/engine/island using the existing village and editor API. Group the changes as one undoable edit. Test undo, keep the cat reachable and play the route to the lighthouse. Show me the changed cells and the test results.'
    return { id, label, goal, source, instruction }
  })
  const clipControl = (key, caption) =>
    `<button type="button" class="clip-btn" id="${key}" data-start="${resume}" data-stop="${pause}" aria-label="${pause} · ${caption}" title="${pause}" data-label="${caption}"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path class="stop" d="M5 3h3v14H5zM12 3h3v14h-3z"/><path class="start" d="M5 3L17 10 5 17Z"/></svg></button>`
  const body = `<section class="sea" aria-labelledby="name">
    <div class="frame" id="cala">
      <div class="live-tools" hidden><button type="button" id="return">Back to Veyra Engine</button><a href="${base}guide/island.html">Island controls</a></div>
      <img class="poster" src="${base}assets/cala.jpg" fetchpriority="high" alt="${preview}" width="1440" height="900">
      <iframe allow="fullscreen" id="cover" title="Cala Luma" data-live="${base}island/${locale}&amp;cover=1" aria-hidden="true" tabindex="-1"></iframe>
    </div>
    <div class="rail sea-inner">
      <div class="hero-copy">
        <h1 id="name">Veyra <br>Engine</h1>
        <p>Make 2D and 3D games in <a href="${base}studio/start.html">Studio</a>, in Veyra code or with an AI agent. Play them in a browser or ship them as apps.</p>
        <div class="actions">
          <a class="btn light" href="${base}island/${locale}" data-mode="edit">${action}</a>
          <a class="btn ghost" href="${base}island/${locale}&amp;walk=1" data-mode="walk">${walk}</a>
        </div>
      </div>
      <div class="caption"><span>Cala Luma</span>${clipControl('pause-island', 'Cala Luma')}</div>
    </div>
  </section>
  <section class="rail studio" id="studio" aria-labelledby="studio-title">
    <div class="headline"><h2 id="studio-title">Build a whole game in one place</h2>
      <div class="actions"><a class="btn" href="${base}studio/start.html">Open Studio</a><a class="minor" href="${base}guide/index.html">Make your first game</a></div>
    </div>
    <a class="editor-shot" href="${base}studio/index.html#orchard"><img src="${base}assets/studio.webp" loading="lazy" width="2200" height="1314" alt="Studio in a browser. A scene tree on the left, three islands with a small robot in the middle, the robot’s speed, jump and gravity on the right, a timeline below."></a>
    <dl class="parts">
      ${parts({ base, internal })
        .map(([name, words]) => `<div><dt>${name}</dt><dd>${words}</dd></div>`)
        .join('')}
    </dl>
  </section>
  ${bench({ base, clipControl })}
  <section class="rail lesson" id="build">
    <div class="headline">
      <h2>Redraw the square</h2>
      <div class="choices" aria-label="Choose a change" role="group">
      ${cards.map(({ id, label }, i) => `<button data-recipe="${id}" aria-pressed="${!i}">${label}</button>`).join('')}
      </div>
    </div>
    <div class="workshop">
      <div class="listing">
        <div class="subnav">
          <div class="choices" role="group" aria-label="Code or prompt"><button data-language="code" aria-pressed="true">Veyra</button><button data-language="prompt" aria-pressed="false">Agent prompt</button></div>
          <button id="copy" data-copy="Copy" data-done="Copied" data-error="Select and copy">Copy</button>
        </div>
        ${cards
          .map(
            ({ source, instruction, id }, i) => `<div data-lesson="${id}" ${i ? 'hidden' : ''}>
          <pre tabindex="0"><code>${veyraCode(source)}</code></pre>
          <div class="prompt" hidden><p>${esc(instruction)}</p><a href="${base}guide/agents.html">Use in your editor or terminal</a></div>
        </div>`,
          )
          .join('')}
        <div class="lesson-actions">
          <button class="btn light" id="run">Run code</button>
          <span id="status" role="status" data-running="Opening scene…" data-ready="Running" data-unavailable="WebGL 2 unavailable"></span>
          <a href="${github}/blob/main/web/island/recipes.mjs">Source</a>
        </div>
      </div>
      <div class="output" aria-live="polite">
        <img id="recipe-poster" src="${base}assets/canal.jpg" loading="lazy" alt="${esc(cards[0].goal)}" width="1040" height="760">
        <iframe allow="fullscreen" hidden title="Result of the selected Veyra function" id="example" data-url="${base}island/${locale}&amp;detail=1&amp;cover=1"></iframe>
        <div class="output-note"><span data-state="Live">Preview</span><a id="open-result" href="${base}island/${locale}&amp;recipe=canal">Edit this version</a></div>
      </div>
    </div>
    <div class="context"><p id="lesson-guide" data-code="Run the selected Veyra function and open its result in the editor. Each change can be undone in one step." data-prompt="Paste this into an agent with the engine repository open. The preview runs the reference implementation. The site does not send the prompt to a model." >Run the selected Veyra function and open its result in the editor. Each change can be undone in one step.</p><a href="${base}guide/island.html">How the island works</a></div>
    <script type="application/json" id="recipe-text">${JSON.stringify(cards.map(({ id, goal }) => [id, goal])).replaceAll('<', '\\u003c')}</script>
  </section>
  <section class="room" aria-labelledby="lighting-title">
    <div class="rail room-grid">
      <figure class="sunshot">
        <video data-control="pause-room" playsinline muted loop preload="none" poster="${base}assets/blue.webp" data-clip="${base}assets/blue.mp4" width="1280" height="720" aria-label="A working orrery in the observatory at dusk"></video>
        <figcaption class="caption"><span>The Sun Room</span>${clipControl('pause-room', 'The Sun Room')}</figcaption>
      </figure>
      <div class="room-copy">
        <h2 id="lighting-title">Light the room</h2>
        <p>Compare 16 effects on one scene. Turn down the reflections, change the brass finish or catch a moving planet in a long exposure.</p>
        <div class="actions"><a class="btn light" href="${base}lighting/${locale}&amp;effect=reflection&amp;compare=1&amp;preset=blue">Compare the light</a>
        <a class="minor" href="${internal}techniques/#normal">Browse techniques</a></div>
      </div>
    </div>
  </section>
  <section class="rail trips" id="games" aria-labelledby="trips-title">
    <div class="headline"><h2 id="trips-title">50 islands, 50 deliveries</h2></div>
    <div class="trip-grid">
      <article>
        <div class="roll-shot">
         <a class="still" href="${base}wheel/"><video data-control="pause-wheel" playsinline muted loop preload="none" poster="${base}assets/wheel.jpg" data-clip="${base}assets/wheel.mp4" width="960" height="540" aria-label="Mimo rides a wheel of cheese, recovers from a slide and opens a parasol."></video><span>Play Mimo &amp; the Moonwheel ↗</span></a>
         ${clipControl('pause-wheel', 'Mimo')}
        </div>
        <h3>Race the tide</h3>
        <p>Race your own ghost through 50 islands, or start a Night Shift and pick a new cheese between runs. Catch a tailwind on the climb. Listen for the change from stone to wood. At <a href="${base}wheel/?stage=48&amp;cover=1">The Breakwater</a>, brake before the floating bridge sinks.</p>
        <div class="trip-links">
          <a class="minor" href="${base}guide/wheel.html">Rider’s guide</a>
          <a class="minor" href="${base}wheel/project.zip" download>Download project ZIP</a>
        </div>
        ${editLesson({
          title: 'Change the speed limit',
          href: github + '/blob/main/web/wheel/journeys.vey',
          source: 'journeys.vey',
          instruction:
            'In theBreakwater(), replace the first pontoon line. This raises the limit from 5.8 to 6.2 m/s.',
          code: opening.replace(', 5.8)', ', 6.2)'),
          prompt:
            'Raise just the first speed limit in The Breakwater to 6.2 m/s. Check that the bridge still sinks if I never brake.',
        })}
      </article>
      <article>
        <a class="still" href="${base}character/?campaign=1"><img src="${base}assets/character.jpg" loading="lazy" alt="A courier with a red wing flies over the mountains on a postage stamp." width="1280" height="720"><span>Play Kite Post ↗</span></a>
        <h3>Deliver the last letter</h3>
        <p>Follow the post bird through five districts. Fold your wing at the striped hoop. Open it over the spring.</p>
        <div class="trip-links">
          <a class="minor" href="${base}guide/character.html">Pilot’s guide</a>
          <a class="minor" href="${base}character/project.zip" download>Download project ZIP</a>
        </div>
        ${editLesson({
          title: 'Change the glide speed',
          href: base + 'character/?tab=code',
          source: 'Veyra editor',
          instruction:
            'Open the editor and replace onControl() with this rule. Choose Run rules and try the same takeoff again.',
          code: 'fn onControl() {\n    if wingOpen {\n        wishSpeed = 8.5\n    }\n}',
          prompt:
            'Set the glide speed in Kite Post to 8.5 m/s. Keep walking speed and jump height unchanged. Replay the same takeoff and show where I land.',
        })}
      </article>
    </div>
  </section>
  <section class="rail birds" aria-labelledby="flight-title">
    <div>
      <h2 id="flight-title">Turn the flock</h2>
      <p>Drag a path across the lake. Gather the birds or part the flock. Try the same turn at dawn and at night.</p>
      <div class="actions">
        <a class="btn" href="${base}murmuration/">Fly over the lake ↗</a>
        <a class="minor" href="${base}guide/offscreen.html">Draw in a worker</a>
      </div>
    </div>
    <figure class="sunshot">
      <video data-control="pause-flight" playsinline muted loop preload="none" poster="${base}assets/flight.jpg" data-clip="${base}assets/flight.mp4" width="1152" height="720" aria-label="A flock turns over the water at sunset"></video>
      <figcaption class="caption"><span>Murmuration</span>${clipControl('pause-flight', 'Murmuration')}</figcaption>
    </figure>
  </section>
  ${rivals({ base, internal })}`
  buildHedgehog()
  shell(c, {
    heading: 'Veyra Engine for 2D and 3D games',
    description: summary,
    body,
    cls: 'home',
    css: src('site/home.css') + src('site/term-help.css') + src('site/bench.css'),
    scripts: `<script defer src="${base}assets/home.js"></script><script defer src="${base}assets/bench.js"></script><script defer src="${base}assets/help.js"></script>`,
    frames: true,
  })
}
