// Exercise generated Activities with Android resources in a desktop JVM.
// Robolectric executes JVM bytecode. It cannot prove the embedded DEX,
// Android machine code, system browser, input device or display driver.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { resolve, join, delimiter } from 'node:path'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { examples } from './ports-fixtures.mjs'
const { values } = parseArgs({
  options: Object.fromEntries(
    ['root', 'packages', 'jdk', 'jars', 'out', 'only'].map(k => [k, { type: 'string' }]),
  ),
})
const get = k => {
  assert.ok(values[k], 'Supply --' + k)
  return resolve(values[k])
}
const jdk = get('jdk'),
  jars = get('jars'),
  out = get('out'),
  root = get('root'),
  packages = get('packages')
const projects = values.only ? [values.only] : examples
assert.ok(projects.every(id => examples.includes(id)))
const read = f => JSON.parse(readFileSync(f, 'utf8'))
mkdirSync(out)
const libraries = []
for (const item of readdirSync(jars).sort()) {
  const path = join(jars, item)
  if (item.startsWith('android-all-instrumented-')) continue
  if (item.endsWith('.jar')) libraries.push(path)
  else if (item.endsWith('.aar')) {
    const data = unzipSync(readFileSync(path), { filter: f => f.name === 'classes.jar' })
    assert.ok(data['classes.jar'])
    const file = join(out, item + '.jar')
    writeFileSync(file, data['classes.jar'])
    libraries.push(file)
  }
}
const runs = []
for (const id of projects) {
  const work = join(out, id),
    target = join(packages, id),
    source = join(root, id)
  const manifest = read(join(source, 'manifest.json'))
  const native = manifest.mobileRuntime === 'native'
  const appId = manifest.applicationId + (native ? '.portable' : '.webview')
  const classes = join(target, 'classes')
  const deps = [work, classes, ...libraries].join(delimiter)
  const run = (name, args) =>
    execFileSync(join(jdk, 'bin', name), args, {
      cwd: work,
      timeout: 125000,
      stdio: ['ignore', 'inherit', 'inherit'],
    })
  const folder = join(work, 'com/android/tools')
  mkdirSync(folder, { recursive: true })
  const props = [
    'android_resource_apk=' + join(target, 'debug.apk'),
    'android_merged_manifest=' + join(target, 'AndroidManifest.xml'),
    'android_custom_package=' + appId,
  ]
  writeFileSync(join(folder, 'test_config.properties'), props.join('\n') + '\n')
  run('javac', [
    '--release',
    '17',
    '-proc:none',
    '-cp',
    deps,
    '-d',
    work,
    resolve('tools/mobile/framework/ActivityTest.java'),
  ])
  const android = join(root, 'checks', id, 'abi')
  run('java', [
    '-ea',
    '-Xmx1100m',
    '--add-opens=java.base/java.lang=ALL-UNNAMED',
    '--add-opens=java.base/java.util=ALL-UNNAMED',
    '-Djava.library.path=' + android,
    '-Djava.awt.headless=true',
    '-Drobolectric.offline=true',
    '-Drobolectric.dependency.dir=' + jars,
    '-Dveyra.package=' + appId,
    '-Dveyra.native=' + native,
    '-Dveyra.title=' + (native ? read(join(source, 'abi', 'profile.json')).name : ''),
    '-cp',
    deps,
    'org.junit.runner.JUnitCore',
    'veyra.player.ActivityTest',
  ])
  const status = read(join(work, 'startup.json'))
  if (native) {
    const expected = read(join(root, 'abi-results.json')).find(s => s.name === id)
    assert.equal(status.game.frame, expected.finish)
    assert.equal(status.game.tick, expected.tick)
    assert.equal(status.game.result, 1)
    assert.equal(status.replayControl, true)
  } else
    assert.equal(
      status.htmlBytes,
      readFileSync(join(source, 'android/app/src/main/assets/game.html')).length,
    )
  runs.push({ id, ...status })
  console.log(id, status)
}
writeFileSync(
  join(out, 'framework.json'),
  JSON.stringify({ robolectric: '4.18', execution: 'desktop JVM', runs }, null, 2) + '\n',
)
