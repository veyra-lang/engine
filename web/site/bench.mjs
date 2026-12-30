// A sample game taken through the command line, with the answers that
// tools/hedgehog-page.mjs recorded, and a table of other engines.
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { hedgehogDigest } from '../../tools/hedgehog-page.mjs'
import { github, esc, src } from './shell.mjs'

const runs = () => {
  const data = JSON.parse(src('site/hedgehog-runs.json'))
  if (data.digest !== hedgehogDigest())
    throw Error('The sample game changed. Run node tools/hedgehog-page.mjs')
  return data
}

/** The offline page that `veyra-engine build` makes. */
export function buildHedgehog() {
  execFileSync(
    process.execPath,
    [
      resolve('packages/engine/cli/main.mjs'),
      'build',
      '--out',
      resolve('docs/hedgehog/index.html'),
    ],
    { cwd: resolve('examples/hedgehog') },
  )
}

const command = text =>
  `<pre class="cmd" tabindex="0"><code><i>$</i> npx veyra-engine ${esc(text)}</code></pre>`

export function bench({ base, clipControl }) {
  const data = runs()
  const won = data.nights.filter(n => n.outcome === 'won').length
  const pictures = [
    ['00900', '0:15'],
    ['02100', '0:35'],
    ['03420', '0:57'],
  ]
  const kilobytes = n => Math.round(n / 1024)
  const card = (id, title, text, line, answer, stage) => `<article class="step step-${id}">
    <div class="step-copy"><h3>${title}</h3><p>${text}</p>${command(line)}${answer}</div>
    <div class="step-stage">${stage}</div>
  </article>`
  return `<section class="bench" id="agent" aria-labelledby="bench-title">
    <div class="rail bench-head"><h2 id="bench-title">Give an agent the controller</h2>
      <p>In Hedgehog Hour you roll through a garden at night and keep beetles away from a moonflower. An agent can play it, look at it, film it and ship it from a terminal. The answers below come from real runs.</p></div>
    <div class="rail steps">
    ${card(
      'play',
      'Play twenty nights in one go',
      'Each line is one night. Pull the handle to any second.',
      `playtest --bot bot.mjs --runs ${data.nights.length}`,
      `<p class="answer"><b>${won} of ${data.nights.length} won</b><b>${data.seconds} s</b><b>${data.nights.reduce((n, v) => n + v.caught, 0)} beetles</b></p>`,
      `<div class="nights" id="nights"><img src="${base}assets/hedgehog/00000.jpg" alt="A garden at night seen from above, with a glowing flower in the middle" width="1600" height="900" loading="lazy"><canvas width="1600" height="900" aria-hidden="true"></canvas>
      <div class="nights-bar"><button type="button" id="nights-play" aria-pressed="true">Pause</button><input type="range" id="nights-at" min="0" max="60" step="0.05" value="0" aria-label="Second of the night"><output id="nights-time">0:00</output></div></div>
      <script type="application/json" id="night-tracks">${JSON.stringify({ every: data.every, scale: data.scale, tracks: data.tracks })}</script>`,
    )}
    ${card(
      'look',
      'Look at any moment',
      'Name the ticks and get the pictures. A tick always holds the same scene, so a change shows up at once.',
      'shot --at 900,2100,3420',
      `<div class="moments" role="group" aria-label="Moment of the night">${pictures.map(([, time], i) => `<button type="button" data-moment="${i}" aria-pressed="${!i}">${time}</button>`).join('')}</div>`,
      pictures
        .map(
          ([id, time], i) =>
            `<img data-shot="${i}" ${i ? 'hidden' : ''} src="${base}assets/hedgehog/${id}.jpg" alt="The garden at ${time}" width="1600" height="900" loading="lazy">`,
        )
        .join(''),
    )}
    ${card(
      'film',
      'Film the last ten seconds',
      'The film tool renders every tick in turn, so a slow computer makes a smooth video too.',
      'record --from 3000 --to 3600',
      '',
      `<video data-control="pause-dawn" playsinline muted loop preload="none" poster="${base}assets/hedgehog/03420.jpg" data-clip="${base}assets/hedgehog/dawn.mp4" width="1280" height="720" aria-label="The sun rises over the garden while the last beetles run"></video>${clipControl('pause-dawn', 'Film of the last ten seconds')}`,
    )}
    ${card(
      'check',
      'Check it before you ship',
      'Rules, tests, a recorded win and the size of the page. The command fails if one line fails.',
      'verify',
      '',
      `<ul class="checks">${data.verify.map(l => `<li>${esc(l.replace(/\s{2,}/g, ' · '))}</li>`).join('')}</ul>`,
    )}
    ${card(
      'ship',
      'Send one file',
      `The finished game is a single page of ${kilobytes(data.size.html)} KB, or ${kilobytes(data.size.gzip)} KB on the wire. It starts without a server.`,
      'build',
      `<p class="step-links"><a class="btn" href="${base}hedgehog/">Play Hedgehog Hour</a><a class="minor" href="${github}/tree/main/examples/hedgehog">Read the source</a></p>`,
      `<button type="button" class="start-game" id="start-hedgehog" data-src="${base}hedgehog/"><img src="${base}assets/hedgehog/02100.jpg" alt="" width="1600" height="900" loading="lazy"><span>Play here</span></button>`,
    )}
    </div>
  </section>`
}

export function rivals({ base, internal }) {
  const data = runs()
  const rows = [
    [
      'Runs in a browser tab',
      '+Yes, with WebGL 2',
      'Not listed. Builds native apps',
      '+Yes, with WebGL 2',
    ],
    [
      'Download for a small game',
      `+${Math.round(data.size.gzip / 1024)} KB for all of Hedgehog Hour`,
      'Not measured',
      '9.6 MB for the engine of an empty project',
    ],
    [
      'Same input, same result',
      '+Every tick, checked by hash',
      'Not stated',
      'Not promised for physics',
    ],
    [
      'An agent can play and film',
      '+Yes, plus exact ticks and seeds',
      '+Yes, plus publishing to its launcher',
      'Through add-ons',
    ],
    [
      'Native apps',
      'Desktop and mobile projects',
      '+Windows, macOS, Linux, iOS and Android',
      '+Desktop, mobile and consoles through partners',
    ],
    [
      'Graphics',
      'WebGL 2 with 16 effects',
      '+Cascaded shadows, compute shaders',
      '+Vulkan, Metal and Direct3D 12, global illumination',
    ],
    [
      'Physics',
      '2D, and 3D bodies with joints',
      '+Rapier in 2D and 3D',
      '+Jolt in 3D, own engine in 2D',
    ],
    ['Online play', 'Rollback for two to four', '+Multiplayer server', '+High-level networking'],
    ['Source', 'Open to read, MITNC-1.0', 'Closed, sign-in needed', '+Open, MIT'],
    ['Community', 'Small', 'New', '+Very large'],
  ]
  const names = [
    ['Veyra Engine', github],
    ['Clay Engine', 'https://clayengine.com/'],
    ['Godot 4.8', 'https://docs.godotengine.org/en/stable/'],
  ]
  return `<section class="rail rivals" id="rivals" aria-labelledby="rivals-title">
    <div class="headline"><h2 id="rivals-title">Next to Clay and Godot</h2><a class="minor" href="${internal}compare/">Longer comparison</a></div>
    <p>Pick Veyra Engine for a game that opens from a link, replays to the last bit and can be tested by an agent. Pick Clay for a native 3D app. Pick Godot for a big editor and a big community.</p>
    <div class="rivals-scroll" tabindex="0" role="region" aria-label="Engines compared"><table><thead><tr><td></td>${names.map(([n, url]) => `<th scope="col"><a href="${url}">${n}</a></th>`).join('')}</tr></thead>
    <tbody>${rows.map(([title, ...cells]) => `<tr><th scope="row">${title}</th>${cells.map(c => `<td${c.startsWith('+') ? ' class="plus"' : ''}>${esc(c.replace(/^\+/, ''))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="fine">Checked on 30 December 2026. We have not run Clay Engine. Its column follows public descriptions of its site and documentation. The Godot download is the gzipped WebAssembly file of an empty web export that we made ourselves.</p>
  </section>`
}
