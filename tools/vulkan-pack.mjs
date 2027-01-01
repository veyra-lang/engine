// A self-contained source bundle. It deliberately carries neither the
// graphics SDK/loader nor a native library from the measuring machine.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync as read, writeFileSync as write, mkdirSync, lstatSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { unzipSync, zipSync } from 'fflate'
const [from, to] = process.argv.slice(2)
if (!from || !to) throw Error('Pass the study directory and the destination ZIP.')
const dir = resolve(from)
const root = resolve('research/scale')
const screens = join(root, 'vulkan')
mkdirSync(screens, { recursive: true })
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const files = Object.create(null)
const loads = {}
const sums = []
function add(name, input) {
  assert.match(name, /^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$/)
  assert.ok(!name.includes('..') && !Object.hasOwn(files, name))
  const bytes = Buffer.from(input)
  files[name] = [bytes, { mtime: new Date(2027, 0, 1), os: 3, attrs: 0o100644 << 16 }]
  sums.push(hash(bytes) + '  ' + name)
}
for (const name of ['vulkan', 'vulkan-validation', 'vulkan-swift']) {
  const data = read(join(root, name + '.json'))
  loads[name] = JSON.parse(data)
  add(name + '.json', data)
}
const data = loads.vulkan
assert.ok(!data.validation && !data.sanitizer)
assert.equal(data.runs, 3)
assert.equal(data.rounds, 21)
assert.equal(data.lifetime.rounds.length, 12)
assert.deepEqual(
  data.scenes.map(s => s.id),
  ['orchard', 'midnight', 'crossing', 'art'],
)
const images = []
for (const s of data.scenes) {
  const group = join(dir, s.id)
  const manifest = JSON.parse(read(join(group, 'manifest.json')))
  assert.equal(manifest.projectSHA256, s.project)
  assert.equal(manifest.recordedTicks, s.ticks)
  for (const entry of manifest.files) {
    assert.match(entry.path, /^(?:LICENSE|abi\/(?:vulkan\/)?[\w.-]+)$/)
    const path = join(group, entry.path)
    assert.ok(lstatSync(path).isFile())
    const bytes = read(path)
    assert.equal(hash(bytes), entry.sha256)
    add(s.id + '/' + entry.path, bytes)
  }
  for (const [path, digest] of [
    ['vulkan/veyra_vk.c', s.renderer],
    ['vulkan/shaders.h', s.shaders],
    ['art.bin', s.art],
    ['game.c', s.source],
  ])
    assert.equal(hash(files[s.id + '/abi/' + path][0]), digest)
  for (const tag of ['vulkan-validation', 'vulkan-swift']) {
    const check = loads[tag]
    assert.ok(check.validation && check.sanitizer)
    const other = check.scenes.find(x => x.id === s.id)
    for (const key of ['id', 'ticks', 'project', 'renderer', 'shaders', 'source', 'art'])
      assert.equal(s[key], other[key])
  }
  for (const sample of s.samples) {
    const width = sample.width
    for (const [name, expected] of Object.entries(sample.shots)) {
      const img = read(join(dir, s.id + '-' + width, name + '.png'))
      assert.equal(hash(img), expected)
      add('images/' + s.id + '/' + width + '/' + name + '.png', img)
      if (width === 960 && /^(start|end)-/.test(name))
        images.push([s.id + '-' + name + '.png', img])
    }
  }
}
add(
  'README.md',
  [
    '# Veyra · Vulkan',
    '',
    'В каждой папке игры находится каталог abi с C11-исходниками, геометрией, встроенной записью и шейдерами. Для сборки нужны CMake от 3.20, компилятор C11, заголовки и загрузчик Vulkan. Для запуска требуется совместимый драйвер. На Mac проверен MoltenVK. Сторонние пакеты и ключи в ZIP не входят.',
    '',
    'В каталоге orchard/abi выполните',
    '',
    '~~~sh',
    'cmake -S . -B build -DVEYRA_VULKAN=ON',
    'cmake --build build --config Release',
    'ctest --test-dir build -C Release',
    'cd build',
    './veyra_vulkan first.ppm 0',
    './veyra_vulkan last.ppm 366',
    '~~~',
    '',
    'Пример выводит изображение в новый файл PPM без окна. В многоконфигурационных генераторах исполняемый файл может находиться в Release. Запускайте его из папки с art.bin. Описание API находится в abi/vulkan/README.md каждой игры.',
    '',
    '| Сцена | Шаг победы | Что видно |',
    '| --- | ---: | --- |',
    ...data.scenes.map(
      (s, i) =>
        '| ' +
        s.id +
        ' | ' +
        s.ticks +
        ' | ' +
        [
          'Сад и вода',
          'Боковой вид',
          'Мост и ворота',
          'Модель GLB, текстуры, маски и прозрачность',
        ][i] +
        ' |',
    ),
    '',
    'В images лежат исходные кадры в PNG. CPU обозначает встроенный программный рендерер. GPU обозначает Vulkan на Apple M3 Pro через MoltenVK. Результаты трёх запусков по 21 измерению приведены в vulkan.json. Время включает ожидание доступности изображения в оперативной памяти. В тест не входят экран, обмен с оконной системой и сама симуляция.',
    '',
    'В двух других файлах JSON приведены диагностические прогоны с проверкой памяти и слоем проверки Khronos. Эти времена не входят в сравнение скорости. При создании устройства MoltenVK слой сообщил предупреждение о названии расширения VK_KHR_portability_subset. Программный SwiftShader проверен отдельно.',
    '',
    'Изображения CPU и Vulkan имеют небольшие различия, особенно на границах. При откате к программному пути состояние игры сохраняется. Установленные ограничения памяти относятся только к явным выделениям движка. Расход драйвера показан отдельно.',
    '',
    'Файл SHA256SUMS содержит контрольные суммы всех остальных файлов комплекта. Лицензия исходников в каждой папке abi.',
    '',
  ].join('\n'),
)
add('SHA256SUMS', sums.join('\n') + '\n')
const bytes = zipSync(files, { level: 7 })
const decoded = unzipSync(bytes)
for (const [name, [value]] of Object.entries(files)) assert.equal(hash(decoded[name]), hash(value))
assert.equal(images.length, 16)
for (const [name, bytes] of images) write(join(screens, name), bytes)
mkdirSync(dirname(resolve(to)), { recursive: true })
write(to, bytes)
console.log(Object.keys(decoded).length, 'files', images.length, 'screens', bytes.length, 'bytes')
