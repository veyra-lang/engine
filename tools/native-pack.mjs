import { mkdirSync, readFileSync, writeFileSync, readdirSync, lstatSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve, dirname } from 'node:path'
import assert from 'node:assert/strict'
import { zipSync, unzipSync } from 'fflate'
import { examples } from './ports-fixtures.mjs'
const [from, to] = process.argv.slice(2)
if (!from || !to) throw Error('Pass the verified export tree and a destination ZIP.')
const root = resolve(from),
  destination = resolve(to)
const raw = readFileSync('research/scale/native.json')
const study = JSON.parse(raw)
const tickets = JSON.parse(readFileSync(join(root, 'evidence.json')))
const names = {
  orchard: 'Абрикосовый сад',
  crossing: 'Разводной мост',
  midnight: 'Ночной паром',
  tidepost: 'Почта у причала',
  prism: 'Призмы',
  sparks: 'Пять искр',
}
const map = {
  'linux-arm64': 'Linux-ARM64',
  'linux-x64': 'Linux-x64',
  'win32-arm64': 'Windows-ARM64',
  'win32-x64': 'Windows-x64',
  macos: 'macOS-' + study.results[0].binaries.macos.cpu,
}
assert.deepEqual(
  study.results.map(s => s.id),
  examples,
)
const archive = {},
  digests = []
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
function add(name, data, executable = false) {
  const bytes = Buffer.from(data)
  assert.ok(!archive[name])
  archive[name] = [
    bytes,
    { os: 3, attrs: (executable ? 0o100755 : 0o100644) << 16, mtime: new Date(2027, 0, 1) },
  ]
  digests.push(hash(bytes) + '  ' + name)
}
const table = []
for (const [i, game] of study.results.entries()) {
  const { id, binaries, ticks, reference } = game
  assert.equal(id, tickets[i].id)
  const project = JSON.parse(readFileSync(join(root, 'checks', id, 'input.json')))
  table.push('| ' + id + ' | ' + names[id] + ' | ' + ticks + ' | ' + reference.frame + ' |')
  add('Replays/' + id + '.json', JSON.stringify(project, null, 2) + '\n')
  for (const [platform, folder] of Object.entries(map)) {
    const path = join(root, id, platform)
    const expected = binaries[platform].sha256
    assert.equal(tickets[i].binaries[platform], expected)
    let programs = 0
    function copy(dir = '') {
      for (const file of readdirSync(join(path, dir)).sort()) {
        const relative = dir + file
        const source = join(path, relative)
        const stat = lstatSync(source)
        if (stat.isDirectory()) {
          copy(relative + '/')
          continue
        }
        assert.ok(stat.isFile())
        const executable = ['Game', 'Game.exe', 'Game.app/Contents/MacOS/Game'].includes(relative)
        assert.ok(
          executable ||
            /^(LICENSE|Game\.app\/Contents\/(Info\.plist|_CodeSignature\/CodeResources|Resources\/(LICENSE\.txt|game\.icns|scene\.zlib|stage\.metal)))$/.test(
              relative,
            ),
        )
        const bytes = readFileSync(source)
        if (executable) {
          programs++
          assert.equal(hash(bytes), expected)
        }
        add(folder + '/' + id + '/' + relative, bytes, executable)
      }
    }
    copy()
    assert.equal(programs, 1)
  }
}
add('results.json', raw)
const readme = [
  '# Veyra Engine · шесть настольных игр',
  '',
  'Распакуйте архив целиком. Выберите папку своей системы и игру. Запуск без аргументов открывает окно. В Linux для окна потребуется SDL2. На macOS открывайте Game.app на Apple Silicon. Это локальные тестовые сборки. У них нет подписи для распространения через магазин.',
  '',
  'Сначала попробуйте sparks или orchard. Управление подсказано в игре. Изменяемые проекты и выигрышные повторы лежат в Replays.',
  '',
  '| Папка | Игра | Шаг победы | Контрольная сумма кадра C |',
  '| --- | --- | ---: | --- |',
  ...table,
  '',
  '## Проверка без окна',
  '',
  'В терминале откройте каталог выбранной игры. В Linux выполните \`./Game --verify\`, в Windows PowerShell выполните \`.\\Game.exe --verify\`, на macOS выполните \`./Game.app/Contents/MacOS/Game --verify\`.',
  '',
  'Linux и Windows выводят номер шага и контрольную сумму финального кадра. В macOS проверяется состояние победы, интерфейс и рендерер отличаются. В Linux и Windows ключ \`--frame 30 preview.png\` сохраняет кадр на шаге 30 в новый файл.',
  '',
  'В results.json записаны контрольные значения и варианты запуска. Успешное воспроизведение через Wine, Rosetta или QEMU относится к режиму без окна в соответствующей среде. Проверки на физическом ПК с Windows, графического окна SDL2 и установки из магазина в этот прогон не входили. Список SHA256SUMS относится к содержимому этого архива.',
  '',
]
if (!study.results[0].verified.some(s => s.target === 'win32-arm64'))
  readme.push('Windows ARM64 проверена только на этапе сборки и чтения заголовка PE.', '')
add('README.md', readme.join('\n'))
add('SHA256SUMS', digests.join('\n') + '\n')
const file = zipSync(archive, { level: 7 })
const back = unzipSync(file)
assert.equal(Object.keys(back).length, Object.keys(archive).length)
for (const [name, [data]] of Object.entries(archive)) assert.ok(data.equals(back[name]))
mkdirSync(dirname(destination), { recursive: true })
writeFileSync(destination, file)
console.log(Object.keys(archive).length, 'files', file.length, 'bytes', hash(file))
