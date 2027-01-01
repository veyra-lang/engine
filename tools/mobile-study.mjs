// Collect the optional simulator and JVM runs after building both variants.
// An APK and a source directory are only included when their exact contents
// match the reports. No provisioning data or local signing identity is packed.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { zipSync, unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { examples } from './ports-fixtures.mjs'
const [folder, index, destination] = process.argv.slice(2)
assert.ok(folder && index && destination, 'Pass the working directory, result JSON and mobile ZIP.')
const at = (...path) => resolve(folder, ...path)
const bytes = (...path) => readFileSync(at(...path))
const json = (...path) => JSON.parse(bytes(...path).toString('utf8'))
const hash = b => createHash('sha256').update(b).digest('hex')
const archive = {},
  sum = []
function put(name, content, exec = false) {
  const data = Buffer.from(content)
  assert.ok(!name.includes('..') && !name.startsWith('/') && !archive[name])
  archive[name] = [
    data,
    { os: 3, attrs: (exec ? 0o100755 : 0o100644) << 16, mtime: new Date(2027, 0, 1) },
  ]
  sum.push(hash(data) + '  ' + name)
}
const screens = ['iphone', 'phone-small', 'tablet']
const versions = ['native', 'web']
const abi = json('mobile-android', 'abi-results.json'),
  swift = json('mobile-tablet', 'abi-results.json')
const build = {
  native: json('apk-android-checked', 'android.json'),
  web: json('apk-web-checked', 'android.json'),
}
const activities = {
  native: json('robolectric/run-android', 'framework.json'),
  web: json('robolectric/run-web-1', 'framework.json'),
}
const iphone = tag => json('ios-' + tag, 'ios.json')
const before = iphone('native')
const devices = screens.map(tag => {
  const n = iphone(tag),
    w = iphone('web-' + tag)
  assert.equal(n.runtime, w.runtime)
  assert.equal(n.device, w.device)
  return { tag, name: n.device, os: n.runtime, native: n.runs, web: w.runs }
})
const results = []
for (const id of examples) {
  const expected = abi.find(v => v.name === id)
  const onMac = swift.find(v => v.name === id)
  assert.ok(onMac.iosBuild && expected.activity && expected.jni)
  for (const field of ['projectSHA256', 'finish', 'start', 'tick', 'memoryBytes'])
    assert.equal(onMac[field], expected[field])
  const captures = []
  const proofs = {}
  for (const version of versions) {
    const local = version === 'native'
    const home = local ? 'mobile-android' : 'mobile-web-tablet'
    const sample = json(home, id, 'manifest.json')
    assert.equal(sample.projectSHA256, expected.projectSHA256)
    const checked = build[version].find(v => v.id === id)
    const apk = bytes(local ? 'apk-android' : 'apk-web', id, 'debug.apk')
    assert.equal(checked.sha256, hash(apk))
    assert.equal(checked.signatures, 'apksig-v2-v3')
    assert.equal(checked.libraries.length, local ? 2 : 0)
    const activity = activities[version].runs.find(v => v.id === id)
    assert.equal(activity.api, 35)
    if (local) {
      assert.ok(activity.replayControl && activity.game.match && activity.layouts === 3)
      assert.equal(activity.game.frame, expected.finish)
      assert.equal(activity.game.tick, expected.tick)
    } else assert.equal(activity.htmlBytes, bytes(home, id, 'ios/game.html').length)
    proofs[version] = { ...checked, activity }
    const prefix = version + '/' + id + '/'
    put(prefix + 'debug.apk', apk)
    for (const file of sample.files) {
      if (!/^(?:ios\/|android\/|LICENSE$|input\.json$)/.test(file.path)) continue
      const data = bytes(home, id, file.path)
      assert.equal(hash(data), file.sha256)
      if (local && file.path.startsWith('ios/'))
        assert.ok(bytes('mobile-tablet', id, file.path).equals(data))
      put(prefix + file.path, data, file.path === 'ios/simulator.sh')
    }
    for (const d of devices) {
      const row = d[version].find(test => test.name === id)
      if (local) {
        assert.ok(row.match && row.viewport.separated)
        assert.equal(row.tick, expected.tick)
        assert.equal(row.frame, expected.finish)
        assert.equal(row.viewport.tick, row.tick)
      } else {
        assert.ok(row.wasm && row.width > 0 && row.height > 0 && !row.error)
        assert.equal(row.touch, json(home, id, 'input.json').touch.length)
      }
      const photo = bytes('ios-' + (local ? '' : 'web-') + d.tag, id + '.png')
      assert.equal(photo.readUInt32BE(0), 0x89504e47)
      put('screens/' + d.tag + '/' + version + '/' + id + '.png', photo)
      captures.push({ device: d.name, version, sha256: hash(photo) })
    }
  }
  for (const size of ['portrait', 'landscape', 'compact']) {
    const photo = bytes('robolectric/run-android', id, size + '.png')
    assert.equal(photo.readUInt32BE(0), 0x89504e47)
    put('screens/android-jvm/' + size + '/' + id + '.png', photo)
  }
  results.push({ id, expected, android: proofs, captures })
}
const old = before.runs.find(v => v.name === 'orchard')
const newScene = devices[0].native.find(v => v.name === 'orchard')
assert.equal(old.frame, newScene.frame)
assert.equal(before.device, devices[0].name)
const original = bytes('ios-native', 'orchard.png'),
  final = bytes('ios-iphone', 'orchard.png')
assert.ok(original.subarray(16, 24).equals(final.subarray(16, 24)))
// The earlier layout used a 16:9 image between two empty margins.
const height = newScene.viewport.deviceHeight
const beforePoints = ((newScene.viewport.deviceWidth - 20) * 540) / 960
const resize = {
  device: before.device,
  originalHeight: height,
  beforePoints,
  afterPoints: newScene.viewport.frameHeight,
  before: beforePoints / height,
  after: newScene.viewport.visible,
}
const report = {
  devices,
  resize,
  results,
  framework: activities.native.robolectric,
  execution: activities.native.execution,
}
const raw = JSON.stringify(report, null, 2) + '\n'
put('results.json', raw)
put('screens/iphone/before-orchard.png', original)
const intro = [
  '# Veyra · мобильные игры',
  '',
  'В папке native игровое состояние рассчитывает код на C. В папке web игра работает из локального HTML в WebView на Android и WebKit на iOS. В каждом варианте шесть примеров. Начните с orchard или sparks.',
  '',
  '## Как открыть',
  '',
  'В каталоге игры находятся проект ios/Game.xcodeproj для Xcode и каталог android для Android Studio. В ios можно выполнить sh simulator.sh на Mac с инструментами Xcode. Для сборки из Android Studio проверяйте версии в app/build.gradle. Во временных APK идентификаторы заканчиваются на .portable и .webview. Эти APK предназначены для тестов и подписаны одноразовым локальным сертификатом. Для публикации требуется собственная сборка и подпись.',
  '',
  '## Что проверено',
  '',
  'Симуляторы iPhone 17, iPhone SE и iPad mini запускали шесть нативных и шесть веб-проектов. В нативном режиме сравнивались шаги победы, состояние и контрольные кадры. Для WebKit проверялся запуск, размер полотна и число элементов управления.',
  '',
  'APK проверены по подписям v2/v3 и содержимому. В тесте использовались Android API 36, AAPT2, D8, Clang и LLD с заголовками NDK r27. Проект для Android Studio настроен на NDK r28c. Прохождение с Java и JNI, повороты и кнопки проверены в Robolectric 4.18 на модели Android 15 с библиотекой C для macOS. У WebView проверены загрузка точного HTML и параметры доступа. Это не запуск кода DEX или библиотек Android на телефоне.',
  '',
  'В screens лежат реальные кадры симулятора и тестового Android-интерфейса. В results.json приведены результаты по играм, версиям и устройствам. SHA256SUMS содержит контрольные суммы файлов. Реальные мобильные устройства и публикация в магазинах не проверялись.',
  '',
]
put('README.md', intro.join('\n'))
put('SHA256SUMS', sum.join('\n') + '\n')
const buffer = zipSync(archive, { level: 5 })
const unpack = unzipSync(buffer)
for (const [file, [data]] of Object.entries(archive)) assert.ok(data.equals(unpack[file]))
mkdirSync(dirname(resolve(index)), { recursive: true })
mkdirSync(dirname(resolve(destination)), { recursive: true })
writeFileSync(index, raw)
writeFileSync(destination, buffer)
console.log(Object.keys(archive).length, 'files', buffer.length, 'bytes', resize)
