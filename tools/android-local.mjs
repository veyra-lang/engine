// Offline integration test of generated sources. Uses an AOSP platform JAR,
// native sysroot, AAPT2, D8, Clang and LLD. The normal Android Studio/Gradle
// export is unchanged. No user signing material or connected device is used.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs'
import { resolve, join, delimiter } from 'node:path'
import { randomBytes } from 'node:crypto'
import { parseArgs } from 'node:util'
import { unzipSync, zipSync } from 'fflate'
import assert from 'node:assert/strict'
import { examples } from './ports-fixtures.mjs'

const options = Object.fromEntries(
  ['root', 'out', 'jdk', 'android-api', 'aapt2', 'd8', 'sysroot', 'zig', 'apksig-jar', 'only'].map(
    k => [k, { type: 'string' }],
  ),
)
const { values } = parseArgs({ options })
const get = k => {
  assert.ok(values[k], 'Pass --' + k)
  return resolve(values[k])
}
const root = get('root'),
  out = get('out'),
  jdk = get('jdk'),
  api = get('android-api'),
  aapt = get('aapt2'),
  d8 = get('d8'),
  signer = get('apksig-jar')
const bin = key => join(jdk, 'bin', key)
const run = (cmd, args, cwd = out) =>
  execFileSync(cmd, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 120000,
    encoding: 'utf8',
    maxBuffer: 16 << 20,
  })
const projects = values.only ? [values.only] : examples
assert.ok(projects.every(p => examples.includes(p)))
mkdirSync(out)
const pending = []
run(bin('javac'), [
  '--release',
  '17',
  '-proc:none',
  '-cp',
  signer,
  '-d',
  out,
  resolve('tools/mobile/SignLocalBuild.java'),
])

function nativeLibrary(source, dir, abi) {
  const name = abi === 'arm64-v8a' ? 'aarch64-linux-android' : 'x86_64-linux-android'
  const target = join(dir, abi),
    sysroot = get('sysroot')
  mkdirSync(target)
  const objects = []
  for (const file of ['board', 'game', 'veyra_port', 'native-jni']) {
    const obj = join(target, file + '.o')
    const args = [
      'clang',
      '-target',
      name + '26',
      '--sysroot=' + sysroot,
      '-isystem',
      join(sysroot, 'usr/include', name),
      '-isystem',
      join(sysroot, 'usr/include'),
      '-std=c11',
      '-fvisibility=hidden',
      '-fPIC',
      '-O2',
      '-ffp-contract=off',
      '-fno-math-errno',
      '-c',
      file + '.c',
      '-o',
      obj,
    ]
    run('xcrun', args, source)
    objects.push(obj)
  }
  const lib = join(sysroot, 'usr/lib', name, '26')
  const so = join(target, 'libveyra_game.so')
  run(
    get('zig'),
    [
      'ld.lld',
      '-shared',
      '--no-undefined',
      '-z',
      'max-page-size=16384',
      '-soname',
      'libveyra_game.so',
      '-o',
      so,
      join(lib, 'crtbegin_so.o'),
      ...objects,
      '-L',
      lib,
      '-lm',
      '-lc',
      '-ldl',
      join(lib, 'crtend_so.o'),
    ],
    target,
  )
  return readFileSync(so)
}
for (const id of projects) {
  const directory = join(out, id),
    input = join(root, id),
    src = join(input, 'android/app/src/main')
  const manifest = JSON.parse(readFileSync(join(input, 'manifest.json')))
  const native = manifest.mobileRuntime === 'native'
  assert.match(manifest.applicationId, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*){2,}$/)
  // APKs used for verification have their own ID and can coexist with a
  // developer build. Keep the concrete Activity package when renaming.
  const packageName = manifest.applicationId + (native ? '.portable' : '.webview')
  const classes = join(directory, 'classes')
  mkdirSync(classes, { recursive: true })
  const xml = readFileSync(join(src, 'AndroidManifest.xml'), 'utf8')
    .replace('<manifest ', '<manifest package="' + packageName + '" ')
    .replace(
      '<application ',
      '<application android:debuggable="true" android:extractNativeLibs="true" ',
    )
  assert.ok(!xml.includes('android.permission.INTERNET'))
  writeFileSync(join(directory, 'AndroidManifest.xml'), xml)
  run(aapt, ['compile', '--dir', join(src, 'res'), '-o', 'res.zip'], directory)
  run(
    aapt,
    [
      'link',
      '--manifest',
      'AndroidManifest.xml',
      '-I',
      api,
      '--min-sdk-version',
      '26',
      '--target-sdk-version',
      '36',
      '--version-code',
      '1',
      '--version-name',
      '1.0',
      '-A',
      join(src, 'assets'),
      '-o',
      'base.apk',
      'res.zip',
    ],
    directory,
  )
  const java = join(src, 'java/veyra/player')
  const files = readdirSync(java)
    .filter(n => n.endsWith('.java'))
    .map(n => join(java, n))
  run(
    bin('javac'),
    ['--release', '17', '-proc:none', '-cp', api, '-d', classes, ...files],
    directory,
  )
  const dexInput = join(classes, 'veyra/player')
  run(
    bin('java'),
    [
      '-cp',
      d8,
      'com.android.tools.r8.D8',
      '--debug',
      '--min-api',
      '26',
      '--lib',
      api,
      '--output',
      directory,
      ...readdirSync(dexInput)
        .filter(f => f.endsWith('.class'))
        .map(f => join(dexInput, f)),
    ],
    directory,
  )
  const base = unzipSync(readFileSync(join(directory, 'base.apk')))
  // Store resources.arsc first. Its 14-character name and 30-byte local
  // header align the resource table without padding. Compress native code
  // for the explicit extractNativeLibs path.
  const table = base['resources.arsc']
  assert.ok(table?.length)
  delete base['resources.arsc']
  const entries = {
    'resources.arsc': [table, { level: 0 }],
    ...base,
    'classes.dex': readFileSync(join(directory, 'classes.dex')),
  }
  if (native)
    for (const abi of ['arm64-v8a', 'x86_64'])
      entries['lib/' + abi + '/libveyra_game.so'] = nativeLibrary(join(src, 'cpp'), directory, abi)
  const raw = join(directory, 'unsigned.apk'),
    file = join(directory, 'debug.apk')
  const zip = Buffer.from(zipSync(entries, { level: 6 }))
  assert.equal(zip.readUInt16LE(8), 0)
  assert.equal((30 + zip.readUInt16LE(26) + zip.readUInt16LE(28)) % 4, 0)
  writeFileSync(raw, zip)
  pending.push(raw, file)
  console.log(id, native ? 'C11 + JNI' : 'WebView', packageName)
}
// Fresh local debug identity. No password or private key is passed in
// the environment, stored in the report or printed to an error stream.
const temp = mkdtempSync(join(out, '.sign-'))
try {
  const store = join(temp, 'example.p12')
  const secret = randomBytes(32).toString('hex')
  execFileSync(
    bin('keytool'),
    [
      '-genkeypair',
      '-alias',
      'local-test',
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '365',
      '-dname',
      'CN=Local Veyra Test',
      '-storetype',
      'PKCS12',
      '-keystore',
      store,
    ],
    { input: secret + '\n' + secret + '\n', stdio: ['pipe', 'ignore', 'ignore'], timeout: 30000 },
  )
  execFileSync(
    bin('java'),
    ['-cp', out + delimiter + signer, 'SignLocalBuild', store, ...pending],
    { input: secret, stdio: ['pipe', 'ignore', 'inherit'], timeout: 90000 },
  )
} finally {
  rmSync(temp, { recursive: true, force: true })
}
for (let i = 1; i < pending.length; i += 2) {
  const file = pending[i]
  const badging = run(aapt, ['dump', 'badging', file])
  assert.match(badging, /^(?:minSdkVersion|sdkVersion):'26'$/m)
  assert.match(badging, /targetSdkVersion:'36'/)
  assert.match(badging, /launchable-activity: name='veyra.player.GameActivity'/)
  assert.doesNotMatch(badging, /android.permission.INTERNET/)
  assert.match(badging, /^application-debuggable$/m)
  const manifest = JSON.parse(readFileSync(join(root, projects[(i - 1) / 2], 'manifest.json')))
  const suffix = manifest.mobileRuntime === 'native' ? '.portable' : '.webview'
  assert.ok(badging.includes("package: name='" + manifest.applicationId + suffix + "'"))
  if (suffix === '.portable') assert.match(badging, /native-code:.*'arm64-v8a'.*'x86_64'/)
  const bytes = readFileSync(file)
  assert.equal((30 + bytes.readUInt16LE(26) + bytes.readUInt16LE(28)) % 4, 0)
  console.log(projects[(i - 1) / 2], 'verified local v2/v3 package', bytes.length)
}
