import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const [suite = 'local', ...rest] = process.argv.slice(2)
if (!['local', 'browser', 'release'].includes(suite) || rest.length)
  throw Error('Use npm run verify [-- browser|release]')
mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync('.tmp/checks-')
const log = { suite, passed: false, checks: [] }
const save = () => writeFileSync(folder + '/report.json', JSON.stringify(log, null, 2) + '\n')
console.log('Report', folder + '/report.json')
save()
function run(...args) {
  const line = { command: 'node ' + args.join(' '), ok: false }
  console.log('\n[' + (log.checks.length + 1) + ']', line.command)
  log.checks.push(line)
  save()
  const start = performance.now()
  const child = spawnSync(process.execPath, args, { stdio: 'inherit' })
  line.ok = child.status === 0
  line.ms = Math.round(performance.now() - start)
  save()
  if (!line.ok) throw child.error || Error('Failed ' + line.command)
}
function tool(name, ...args) {
  run('tools/' + name + '.mjs', ...args)
}
tool('compiler')
tool('physics-study')
if (suite !== 'browser') {
  for (const name of [
    'engine-kernels',
    'render-program',
    'vulkan-shaders',
    'gamepad-source',
    'character-source',
    'lighting-kernel',
    'island-source',
    'arena-template',
    'glass-template',
    'bridge-source',
    'physics3-source',
    'cloth-source',
    'particle-kernel',
    'nav-source',
    'fbx',
  ])
    tool(name, '--check')
  for (const compiler of ['typescript-compat', 'typescript'])
    run(
      'node_modules/' + compiler + '/bin/tsc',
      '--noEmit',
      '--strict',
      '--module',
      'nodenext',
      '--target',
      'es2022',
      '--lib',
      'es2022,dom',
      'tests/scale-api.mts',
    )
  run(
    '--test',
    '--test-concurrency=3',
    ...readdirSync('tests')
      .filter(f => f.endsWith('.test.mjs'))
      .sort()
      .map(f => 'tests/' + f),
  )
  run('packages/studio/agent/cli.mjs', '--self-test')
  run('packages/studio/agent/cli.mjs', '--rules', '--self-test')
  tool('studio-docs-test')
  tool('wheel-contact')
}
tool('site')
tool('check-site')
if (suite !== 'local') {
  const server = spawn(process.execPath, ['tools/serve.mjs', '0'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const done = once(server, 'exit')
  const reader = createInterface({ input: server.stdout })
  try {
    const url = await Promise.race([
      once(reader, 'line').then(([s]) => s),
      done.then(() => {
        throw Error('Preview did not start')
      }),
    ])
    if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)) throw Error('Unexpected preview address')
    for (const browser of ['--chromium', '--webkit']) {
      for (const check of [
        'home-test',
        'manual-test',
        'techniques-test',
        'compare-test',
        'studio-test',
        'studio-games-test',
        'studio-versions-test',
      ])
        tool(check, url, browser)
    }
    tool('studio-start-test', url, '320', '1440', '--playtest')
    tool('replay-test', url)
    tool('studio-docs-test', '--browser')
    tool('audio-browser-test', url)
    tool('spatial-browser')
    tool('rays-browser')
    tool('optics-browser')
    tool('exposure-browser')
    tool('mosaic-browser')
    tool('debug-browser')
    tool('extensions-browser')
    run('tests/play-paint-browser.mjs', '--both')
    tool('render-streams-test')
    tool('batch-browser')
    tool('device-browser')
    tool('particles-browser')
    tool('garden-browser')
    tool('splats-browser')
    tool('lab-browser')
    tool('maker-browser')
    tool('menu-browser')
    tool('nesting-browser')
    tool('fbx-browser')
    tool('rooms-browser')
    tool('pair-browser')
    tool('occlusion-browser')
    tool('beacon-browser')
    tool('photo-browser')
    tool('dispatch-browser')
    tool('bindings-browser')
    tool('turns-browser')
    tool('composer-browser')
    tool('locale-browser')
    tool('lighting-resources')
    tool('studio-offline-test')
  } finally {
    reader.close()
    server.kill()
    await done
  }
}
if (suite === 'release') {
  tool('ports-archive-test', '--out', folder + '/source', '--native', '--steam')
  tool('ports-archive-test', '--out', folder + '/webkit', '--native', '--steam', '--webkit')
  tool('ports-test', '--out', folder + '/ports')
  tool('ports-abi-test', '--out', folder + '/abi')
  tool('sprite-native')
  tool('murmuration-browser', '--out=' + folder + '/flock')
  tool('murmuration-browser', '--out=' + folder + '/flock', '--webkit')
  tool('character-browser')
  tool('island-browser')
  tool('wheel-browser', folder + '/wheel')
  tool('wheel-shop')
  tool('wheel-shop', '--webkit')
  tool('wheel-skins-proof')
  tool('wheel-scenery')
  tool('wheel-touch')
  for (const flags of [[], ['--webkit']]) {
    tool('wheel-sound', ...flags)
    tool('wheel-sailing', ...flags)
    run('tests/wheel-archipelago.browser.mjs', ...flags)
    run('tests/character-rally.browser.mjs', ...flags)
    run('tests/character-routes.browser.mjs', ...flags)
  }
  for (const mode of ['--chromium', '--webkit'])
    tool('gamepad-browser', '--out=' + folder + '/pad', mode)
  for (const browser of ['chromium', 'webkit'])
    tool('lighting-browser', '--engine', browser, '--out', folder + '/lighting-' + browser)
}
log.passed = true
save()
console.log(log.checks.length, 'checks passed. Report', folder + '/report.json')
