// Export the same sources and playable page that went into this site.
import { readFileSync as read, readdirSync, lstatSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { zipSync, unzipSync } from 'fflate'
import { file } from '../web/site/base.mjs'

const games = {
  wheel: {
    title: 'Mimo & the Moonwheel',
    start:
      'Open web/wheel/journeys.vey and find theBreakwater(). Change one pontoon speed limit and replay the line with node tools/wheel-routes.mjs.',
    tools: ['directory', 'wheel-routes', 'wheel-contact', 'wheel-scenery'],
    tests: ['wheel-campaign', 'wheel-regatta', 'wheel-motor', 'wheel-gear', 'wheel-sound'],
    fixtures: ['tests/fixtures/wheel-tour.json'],
  },
  character: {
    title: 'Kite Post',
    start:
      'Open web/character/circuit.mjs to see the three legs of each delivery. Change the crosswind on a route, rebuild, and try it with ?campaign=1. The rules for mandatory seals live in web/character/air.vey.',
    tools: ['directory', 'character-source', 'lib/module-blocks'],
    tests: ['character-motor', 'character-routes', 'character-rally'],
    fixtures: ['tests/character-rally.fixture.mjs'],
  },
}
const bytes = text => Buffer.from(text, 'utf8')
const json = value => bytes(JSON.stringify(value, null, 2) + '\n')
const sha = body => createHash('sha256').update(body).digest('hex')
const source = path => {
  if (!lstatSync(path).isFile()) throw Error('Expected a regular project file at ' + path)
  return read(path)
}

// Retain the versions, integrity hashes and all optional esbuild platforms.
// Publish only the two local workspaces and the tools the game actually uses.
function manifests(id, game) {
  const pkg = JSON.parse(source('package.json'))
  const lock = JSON.parse(source('package-lock.json'))
  const name = 'veyra-' + id
  const workspaces = ['vendor/veyra', 'packages/engine']
  const devDependencies = Object.fromEntries(
    ['@fontsource/manrope', 'esbuild', 'fflate'].map(k => [k, pkg.devDependencies[k]]),
  )
  const project = {
    name,
    version: pkg.version,
    private: true,
    type: 'module',
    license: pkg.license,
    engines: pkg.engines,
    workspaces,
    devDependencies,
    scripts: {
      build: 'node web/' + id + '/build.mjs',
      start: 'node tools/serve.mjs',
      test:
        'node --test --test-concurrency=1 ' +
        game.tests.map(t => 'tests/' + t + '.test.mjs').join(' '),
    },
  }
  const packages = {
    '': {
      name,
      version: pkg.version,
      license: pkg.license,
      workspaces,
      devDependencies,
      engines: pkg.engines,
    },
  }
  for (const [path, data] of Object.entries(lock.packages)) {
    if (
      workspaces.includes(path) ||
      (data.link && workspaces.includes(data.resolved)) ||
      (path.startsWith('node_modules/') &&
        Object.hasOwn(devDependencies, path.slice('node_modules/'.length))) ||
      path.startsWith('node_modules/@esbuild/')
    ) {
      packages[path] = data
    }
  }
  return {
    'package.json': json(project),
    'package-lock.json': json({
      name,
      version: pkg.version,
      lockfileVersion: lock.lockfileVersion,
      requires: true,
      packages,
    }),
  }
}

function collect(files, folder) {
  if (!lstatSync(folder).isDirectory()) throw Error('Unexpected game directory ' + folder)
  for (const name of readdirSync(folder)) {
    if (name.startsWith('.')) continue
    const path = folder + '/' + name
    if (!/^[\w.-]+$/.test(name)) throw Error('Unexpected game filename ' + path)
    if (lstatSync(path).isDirectory()) collect(files, path)
    else if (
      /\.(?:mjs|mts|vey|wasm|html|css|bin|webp)$/.test(name) ||
      ['LICENSE', 'package.json', 'README.md', 'UNICODE-LICENSE.txt'].includes(name) ||
      // The local menu catalog includes the original MIT notice.
      path === 'packages/engine/ui/bootstrap-icons.json' ||
      // Starter games of the command line.
      (folder.startsWith('packages/engine/cli/templates/') &&
        /\.(?:json|md)$|^gitignore$/.test(name))
    ) {
      files[path] = source(path)
    } else throw Error('Review new source asset ' + path)
  }
}

function projectFiles(id, game) {
  const files = manifests(id, game)
  for (const dir of ['web/' + id, 'packages/engine', 'vendor/veyra']) collect(files, dir)
  for (const path of [
    'LICENSE',
    'THIRD_PARTY.md',
    'manual/' + id + '.md',
    'manual/gamepad.md',
    'tools/serve.mjs',
    'tools/policy.mjs',
    'docs/' + id + '/index.html',
    ...game.tools.map(k => 'tools/' + k + '.mjs'),
    ...game.tests.map(k => 'tests/' + k + '.test.mjs'),
    ...game.fixtures,
  ])
    files[path] = source(path)
  files['README.md'] = bytes(
    [
      '# ' + game.title,
      '',
      'Open `docs/' +
        id +
        '/index.html` in a WebGL 2 browser to play offline. No install is needed to play.',
      '',
      '## Rebuild or change the game',
      '',
      'Use Node.js 22.18 or newer. From this folder, run the following commands.',
      '',
      '```sh',
      'npm ci',
      'npm test',
      'npm run build',
      'npm start',
      '```',
      '',
      'Open [the local game](http://127.0.0.1:4173/' +
        id +
        '/). Rebuild after source changes. The first dependency install may need network access.',
      '',
      game.start,
      '',
      'This project includes the game, its offline page, the engine and compiler workspaces, and the gameplay checks used by `npm test`. The [full repository](https://github.com/veyra-lang/engine) also contains Studio, browser tests and release tools.',
      '',
      '[Player guide](manual/' +
        id +
        '.md) · [License](LICENSE) · [Third-party notices](THIRD_PARTY.md)',
      '',
    ].join('\n'),
  )
  return Object.fromEntries(
    Object.keys(files)
      .sort()
      .map(key => [key, files[key]]),
  )
}

export function gameProjects() {
  for (const [id, game] of Object.entries(games)) {
    const data = zipSync(projectFiles(id, game), { level: 6, mtime: new Date(2020, 0, 1) })
    file(id + '/project.zip', data)
  }
}

export function checkGameProjects() {
  for (const [id, game] of Object.entries(games)) {
    const files = projectFiles(id, game)
    const actual = unzipSync(source('docs/' + id + '/project.zip'))
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(files), 'Project file list · ' + id)
    for (const [path, contents] of Object.entries(files))
      assert.equal(sha(actual[path]), sha(contents), 'Stale project file · ' + path)
  }
}
