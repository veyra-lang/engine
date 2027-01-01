import { localTiming } from './live.mjs'
import { graphics } from './graphics.mjs'
import { scenarios } from './scenarios.mjs'
import { ports } from './ports.mjs'
import { shortlist } from './requirements.mjs'
const by = id => document.getElementById(id)
const data = JSON.parse(by('payload').textContent)
const { metrics, items, labels, measurements: M, repo } = data
const {
  grid,
  godot,
  vehicle,
  graph,
  occlusion,
  ecs,
  beacon,
  batch,
  picking,
  contact,
  flow,
  device,
  sensors,
  surface,
  height,
  views,
} = M
const projectCount = n =>
  n +
  ' ' +
  { one: 'проект', few: 'проекта', many: 'проектов', other: 'проекта' }[
    new Intl.PluralRules('ru').select(n)
  ]
const fmt = (n, places = 2) => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: places })
const esc = text =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const src = ref => (ref.startsWith('https://') ? ref : repo + '/' + ref)
const link = (ref, title) =>
  '<a target="_blank" rel="noreferrer" href="' + esc(src(ref)) + '">' + esc(title) + ' ↗</a>'
const anchor = (name, id, title) => {
  const ref = items.find(e => e.name === name).cells[id].ref
  return link(ref, title || name)
}
const standard = key => items.findIndex(x => x.name === key)
function table(head, rows, classes = '') {
  return (
    '<div class="table-wrap"><table class="' +
    classes +
    '"><thead><tr>' +
    head
      .map(
        (h, i) =>
          '<th scope="col"' + (i === 1 && classes ? ' class="ruler"' : '') + '>' + h + '</th>',
      )
      .join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        r =>
          '<tr>' +
          r
            .map((v, i) => {
              const text = typeof v === 'object' ? v.value : v
              const attr = typeof v === 'object' ? ' class="' + v.css + '"' : ''
              return i === 0
                ? '<th scope="row">' + text + '</th>'
                : '<td' + attr + '>' + text + '</td>'
            })
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  )
}
const ratio = (a, b) => ({
  css: a < b ? 'slow' : 'gain',
  value: '×' + fmt(a / b, a / b > 100 ? 0 : a / b > 10 ? 1 : 2),
})
const harbour = beacon.find(b => b.browser === 'chromium')
const countCalls = harbour.single / harbour.grouped
by('original').textContent = fmt(harbour.single)
by('batched').textContent = fmt(harbour.grouped)
by('factor').textContent = fmt(countCalls, 0)
const overhead = 100 * (harbour.groupedTriangles / harbour.originalTriangles - 1)
const comparePixels = s => {
  const browser = s.browser === 'chromium' ? 'Chromium' : 'WebKit'
  return s.changed
    ? browser +
        ' показал разницу в ' +
        fmt(s.changed) +
        ' из ' +
        fmt(s.total) +
        ' пикселей, максимум ' +
        fmt(s.peak) +
        ' из 255 на канал.'
    : 'В ' + browser + ' кадры совпали до пикселя.'
}
by('color').textContent =
  'Число команд рисования не показывает прирост FPS. Из-за отсечения целых групп видеокарта получила на ' +
  fmt(overhead, 1) +
  '% больше треугольников. ' +
  beacon.map(comparePixels).join(' ')
const peers = {
  before: 'Veyra · f068e70',
  veyra: 'Veyra · сейчас',
  three: 'Three.js',
  babylon: 'Babylon.js',
  playcanvas: 'PlayCanvas',
}
const names = Object.keys(peers)
const engines = ['chromium', 'webkit']
const titleBrowser = b => (b === 'chromium' ? 'Chromium' : 'WebKit')
const versionId = { three: 'three', babylon: '@babylonjs/core', playcanvas: 'playcanvas' }
const peerReport = b => M['peers-' + b]
const versions = peerReport('chromium').versions
const peer = (browser, id, packed = false) =>
  peerReport(browser).tests.find(t => t.name === id && t.packed === packed)
const pair = (browser, name, stat) => [false, true].map(p => fmt(peer(browser, name, p)[stat], 3))
const peerName = id =>
  versionId[id]
    ? anchor(peers[id], 'instance') +
      '<span class="sub">' +
      esc(versions[versionId[id]]) +
      '</span>'
    : esc(peers[id])
const scenes = { bay: 'Общий план', tower: 'Маяк', boat: 'Катер', map: 'Сверху' }
const bay = (i, name = 'bay') => views[i].tests.filter(t => t.name === name)
const added = Object.values(items[0].cells).filter(c => c.state === '*').length
const app = (name, label) =>
  data.files.includes(name) ? '<a href="' + name + '.html">' + label + ' ↗</a>' : ''
by('trial').innerHTML =
  app('Veyra-Lab', 'Лаборатория') +
  app('Veyra-Dispatch', 'Ночная почта') +
  '<a href="#examples">Все примеры · ' +
  data.gallery.length +
  ' →</a>' +
  '<button data-new>Что добавлено · ' +
  added +
  ' →</button>'
ports({ data, by, fmt, table, link, esc })
graphics({ data, by, fmt, table, link, esc })
by('gallery').innerHTML = data.gallery
  .map(
    e =>
      '<a class="example" href="' +
      esc(e.target) +
      '"><img alt="" width="1000" height="625" src="data:image/jpeg;base64,' +
      e.image +
      '"><div class="over">' +
      esc(e.kind) +
      '</div><h2>' +
      esc(e.title) +
      ' <span>↗</span></h2><p>' +
      esc(e.summary) +
      '</p></a>',
  )
  .join('')
const islandSample = picking.samples.find(s => s.label.startsWith('Cala'))
const speed = bay(0)
by('originTiming').textContent =
  fmt(speed[0].sync.median, 1) + ' → ' + fmt(speed[1].sync.median, 1) + ' мс'
by('reach').textContent = projectCount(items.length) + ' · ' + metrics.length + ' параметров'
const frames = views.flatMap(r =>
  Object.keys(scenes).map(k => {
    const [single, grouped] = r.tests.filter(t => t.name === k)
    return { browser: r.browser, scene: scenes[k], single, grouped }
  }),
)
const chartTime = (n, engine) =>
  n == null ? '—' : n === 0 ? (engine === 'webkit' ? '&lt;1' : '&lt;0,1') : fmt(n, 2)
let stat = 'median'
const baseChart = (a, b) => {
  const bar = (c, k) =>
    '<span class="fill ' + c + '" style="--size:' + (100 * k) / Math.max(a, b) + '%"></span>'
  return { css: 'ruler', value: bar('before', a) + bar('now', b) }
}
const reffile = (key, title = 'Исходные замеры') => link('research/scale/' + key + '.json', title)
const study = scenarios(by)
function renderNumbers() {
  const p = stat === 'p95'
  document
    .querySelectorAll('[data-stat]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.stat === stat)))
  by('explain').textContent =
    (p
      ? 'P95 показывает верхнюю границу для 95% измеренных серий.'
      : 'Медиана делит измеренные серии пополам.') +
    ' Серая полоса показывает исходное время, зелёная — новое. Масштаб у каждой строки свой.'
  const native4K = M.vulkan.scenes
    .find(s => s.id === 'crossing')
    .samples.find(v => v.width === 3840)
  const island = islandSample
  const fr = flow.samples.find(s => s.side === 512).stats
  const contacts = contact.samples.find(s => s.pairs === 12288 && s.kind === 'mixed')
  const scanner = M.rays.samples.at(-1).series
  const maze = grid.samples.find(row => row.name === 'maze128').data
  const render = batch.find(x => x.browser === 'chromium' && x.throttle === 4)
  const row = (what, detail, a, b, unit = 'мс') => [
    what + '<span class="sub">' + detail + '</span>',
    baseChart(a, b),
    fmt(a, 3) + ' ' + unit,
    fmt(b, 3) + ' ' + unit,
    ratio(a, b),
  ]
  by('highlights').innerHTML = table(
    ['Сценарий', 'Время', 'Было', 'Стало', 'Разница'],
    [
      row(
        '<a href="#builds/vulkan">Разводной мост · 4K ↗</a>',
        'CPU и Vulkan · кадр в памяти',
        native4K.cpu[stat],
        native4K.gpu[stat],
      ),
      row('Кадр бухты', 'Chromium · WebGPU, ожидание GPU', ...bay(0).map(t => t.sync[stat])),
      row(
        'Выбор на острове',
        'Один луч, Cala Luma',
        island.data.Before[stat],
        island.data.Veyra[stat],
      ),
      row(
        '<a href="#results/rays">512 лучей по 16 383 телам ↗</a>',
        'Пакет по готовому индексу',
        scanner.base[stat],
        scanner.scan[stat],
      ),
      row(
        'Те же лучи с обновлением',
        'Копирование поз и пересчёт границ',
        scanner.base[stat],
        scanner.refreshScan[stat],
      ),
      row(
        'Физика 3D',
        '256 смешанных запросов',
        contacts.before[stat] * 1000,
        contacts.after[stat] * 1000,
        'мкс',
      ),
      row(
        'Маршрут в лабиринте',
        '128 × 128 · после подготовки индекса',
        maze.Veyra[stat] * 1000,
        maze.indexed[stat] * 1000,
        'мкс',
      ),
      row(
        'Пауза навигации',
        'Длиннейший шаг, 512 × 512',
        fr.before[p ? 'longestP95' : 'longestMedian'],
        fr.sliced[p ? 'longestP95' : 'longestMedian'],
      ),
      row(
        'Отрисовка 4 096 объектов',
        'Chromium, замедление CPU ×4',
        ...render.summary.map(s => s[p ? 'p95' : 'sync']),
      ),
    ],
    'high',
  )
  const titleFor = key =>
    key
      .replace(/^terrain-(\d+)$/, (_, n) => fmt(n) + ' треуг.')
      .replace(/^instances-(\d+)$/, (_, n) => fmt(n) + ' экз.')
  const micro = v => fmt(v * 1000, 3)
  const pickRows = picking.samples.map(s => {
    const a = s.data.Before,
      b = s.data.Veyra
    return [
      titleFor(s.label),
      micro(a[stat]),
      micro(b[stat]),
      ratio(a[stat], b[stat]),
      b.indexBytes ? fmt(b.buildMedian, 3) : '—',
      fmt(b.indexBytes / 1024, 1),
    ]
  })
  const three = picking.samples.filter(s => s.data.Three)
  const refs = three.map(s => {
    const a = s.data.Veyra,
      b = s.data['Three + BVH']
    return [
      titleFor(s.label),
      micro(s.data.Three[stat]),
      micro(b[stat]),
      micro(a[stat]),
      ratio(b[stat], a[stat]),
      fmt(b.buildMedian, 3),
      a.indexBytes ? fmt(a.buildMedian, 3) : '—',
    ]
  })
  const testNames = {
    touch: 'Есть контакт',
    miss: 'Нет контакта',
    mixed: 'Поровну',
    tick: 'Шаг + запросы',
  }
  const files = name =>
    name === 'optics'
      ? reffile('optics-before', 'Промежуточный фильтр') + ' ' + reffile('optics', 'Сейчас')
      : name === 'paired'
        ? ['picking', 'contact']
            .flatMap(group =>
              M[group].files.map((f, i) =>
                reffile(f, (group === 'picking' ? 'Луч' : 'Контакты') + ' · ' + (i + 1)),
              ),
            )
            .join(' ')
        : name === 'picking' || name === 'contact'
          ? M[name].files.map((f, i) => reffile(f, 'Запуск ' + (i + 1))).join(' ') +
            ' ' +
            reffile(name, 'Ранний замер отдельно')
          : ['grid', 'stream', 'rays', 'pile'].includes(name)
            ? M[name].files.map((f, i) => reffile(f, 'Запуск ' + (i + 1))).join(' ')
            : name === 'harbour'
              ? views
                  .flatMap(v =>
                    v.files.map((k, i) => reffile(k, titleBrowser(v.browser) + ' · ' + (i + 1))),
                  )
                  .join(' ')
              : Array.isArray(name)
                ? name.map(b => reffile('peers-' + b, titleBrowser(b) + ' · данные')).join(' ')
                : reffile(name)
  const section = (id, topic, keywords, title, explain, head, rows, name) =>
    '<details data-scenario="' +
    id +
    '" data-topic="' +
    topic +
    '" data-keywords="' +
    esc(keywords) +
    '"><summary>' +
    title +
    '</summary><p>' +
    explain +
    '</p>' +
    table(head, rows) +
    '<div class="links">' +
    files(name) +
    '<a href="#results/' +
    id +
    '">Ссылка на сценарий</a></div></details>'
  const group = by('all')
  const open = [...group.querySelectorAll('details')].map(d => d.open)
  group.innerHTML = [
    section(
      'picking',
      'pick',
      'bvh лучи индекс',
      'Выбор объекта и цена индекса',
      'Время в микросекундах на луч после прогрева. Построение индекса приведено отдельно как медиана 21 сборки с готовыми границами. Проверялись все пересечения. Память включает числовые буферы индекса. Сортировка при сборке временно требует дополнительной памяти.',
      ['Сцена', 'Было, мкс', 'Стало, мкс', 'Выигрыш', 'Сборка, мс', 'Индекс, КиБ'],
      pickRows,
      'picking',
    ),
    section(
      'three-bvh',
      'pick',
      'three.js bvh',
      'Та же геометрия в Three.js',
      'Сетка рельефа, одинаковые лучи и координаты текстур. Время в микросекундах на запрос всех попаданий. Версии ' +
        anchor('Three.js', 'web', 'Three.js') +
        ' ' +
        esc(picking.packages.three) +
        ' и ' +
        anchor('Three.js', 'bvh', 'three-mesh-bvh') +
        ' ' +
        esc(picking.packages.bvh) +
        '. Для внешнего индекса включено сохранение номеров граней. Коэффициент показывает время Three + BVH, делённое на время Veyra. Значение ниже единицы означает преимущество внешнего индекса.',
      ['Сцена', 'Three', 'Three + BVH', 'Veyra', 'Отношение', 'Сборка BVH, мс', 'Сборка Veyra, мс'],
      refs,
      'picking',
    ),
    section(
      'godot-bvh',
      'pick',
      'godot bvh',
      'Ближайшее пересечение в Godot и Veyra',
      'Испытаны ' +
        anchor('Godot', 'bvh', 'TriangleMesh') +
        ' в Godot ' +
        esc(godot.godot) +
        ' и TriangleSurface в Veyra. По 256 отрезков на сетку, 204 попадания и 52 промаха. Позиции вершин и концов отрезков переданы в одном двоичном формате. Номера треугольников совпали. Сборка каждого индекса показана отдельно как медиана семи попыток. Учитывается вызов из GDScript или JavaScript.',
      [
        'Треугольники',
        'Godot, мкс',
        'Veyra, мкс',
        'Godot / Veyra',
        'Сборка Godot, мс',
        'Сборка Veyra, мс',
        'Отклонение, мм',
      ],
      godot.samples.map(({ triangles, data: d, peak }) => [
        fmt(triangles),
        micro(d.Godot[stat]),
        micro(d.Veyra[stat]),
        ratio(d.Godot[stat], d.Veyra[stat]),
        fmt(d.Godot.buildMedian, 3),
        fmt(d.Veyra.buildMedian, 3),
        fmt(peak * 1000, 3),
      ]),
      'godot',
    ),
    section(
      'godot-grid',
      'nav',
      'godot A* Jump Point Search',
      'Поиск пути в Godot и Veyra',
      'Время на один маршрут в микросекундах. Доступны четыре направления, все открытые клетки имеют одну цену. В Godot ' +
        esc(grid.version) +
        ' измерен ' +
        anchor('Godot', 'grid', 'AStarGrid2D') +
        ' с обычным поиском и с пропуском промежуточных точек. В Veyra измерены обычный A* и поиск с предварительно построенными таблицами. Оба режима Veyra возвращают каждую клетку. Все участки проверены на пересечение со стенами, а длины и достижимость сверены с поиском в ширину. Три отдельных запуска по 21 серии. Итог зависит от планировки.',
      ['Карта', 'Пар точек', 'Godot', 'Godot · прыжки', 'Veyra', 'Veyra · индекс', 'Выигрыш Veyra'],
      grid.samples.map(t => {
        const d = t.data
        const title = {
          open: 'Пустая',
          random: '22% стен',
          maze: 'Лабиринт',
          split: 'Нет перехода',
        }[t.name.replace(/\d+$/, '')]
        return [
          title + '<span class="sub">' + t.n + ' × ' + t.n + '</span>',
          t.paths,
          ...[d.Godot, d.jump, d.Veyra, d.indexed].map(v => micro(v[stat])),
          ratio(d.Veyra[stat], d.indexed[stat]),
        ]
      }),
      'grid',
    ),
    section(
      'routes',
      'nav',
      'grid лабиринт',
      'Подготовка маршрутов на сетке',
      'Стоимость четырёх таблиц переходов и разметки связных областей. Индекс хранит геометрию переходов. Готовые маршруты не сохраняются. Последняя колонка оценивает число одинаковых по сложности запросов, после которых окупается подготовка, по медианам. Изменение карты требует новой подготовки. На карте без перехода индекс сразу видит разделение на две области.',
      [
        'Карта',
        'Время, мс',
        'Память, КиБ',
        'Точек Godot · прыжки',
        'Точек Veyra',
        'До окупаемости',
      ],
      grid.samples.map(t => {
        const d = t.data,
          idx = d.indexed,
          delta = d.Veyra.median - idx.median
        return [
          { open: 'Пустая', random: '22% стен', maze: 'Лабиринт', split: 'Нет перехода' }[
            t.name.replace(/\d+$/, '')
          ] +
            ' · ' +
            t.n,
          fmt(idx.buildMedian, 3),
          fmt(idx.indexBytes / 1024),
          fmt(d.jump.points),
          fmt(idx.points),
          delta > 0 ? Math.ceil(idx.buildMedian / delta) : '—',
        ]
      }),
      'grid',
    ),
    section(
      'startup',
      'studio',
      'playcanvas three babylon.js WebGL 2 HTML размер запуск файл сдвиг',
      'Сколько весит и как быстро открывается одна игра',
      'Головоломка «Сдвиг». Одни правила WebAssembly, интерфейс, шрифты и 4 096 кубиков. Для каждой сборки — 21 открытие локального файла в новом контексте уже запущенного браузера. Время в миллисекундах до готовности управления и первого кадра с чтением пикселя. Старт браузера, загрузка из сети и вывод на экран исключены. В первом проходе пройдены семь уровней. Во всех 42 состояниях совпали поля и все пиксели WebGL до обработки CSS. Варианты собраны через esbuild, у Babylon.js точечные импорты. Размер Gzip приведён для сравнения. Браузер получал обычный HTML. ' +
        app('Veyra-Mosaic', 'Открыть игру'),
      ['Рендерер', 'HTML, КиБ', 'Gzip, КиБ', 'Chromium, мс', 'WebKit, мс', 'Ходов в каждом'],
      M.startup.samples.map(s => [
        peerName(s.name),
        fmt(s.bytes / 1024, 1),
        fmt(s.gzip / 1024, 1),
        ...s.measurements.map(x => fmt(x.ready[stat], 1)),
        fmt(s.measurements[0].test.actions),
      ]),
      'startup',
    ),
    section(
      'startup-history',
      'studio',
      'размер запуск вейра было стало загрузка экспорт сдвиг сжатие LZ4 WebAssembly',
      'Эффект упаковки на примере «Сдвига»',
      'Два последовательных эксперимента по 21 запуску с каждой сборкой в каждом браузере. В первой серии новая версия была тяжелее исходной. Во второй сборщик исключает неиспользуемые фигуры, а код геометрии и отсечения хранится в сжатом виде. Исходный вариант повторяется в обеих сериях для оценки разброса. Время указано до первого готового кадра.',
      ['Серия', 'Сборка', 'Байт', 'Chromium, мс', 'WebKit, мс'],
      [M['startup-original'], M.startup].flatMap((data, i) =>
        data.samples
          .slice(0, 2)
          .map(s => [
            i ? 'С упаковкой' : 'До упаковки',
            s.name === 'before' ? 'f068e70' : 'Новая',
            fmt(s.bytes),
            ...s.measurements.map(x => fmt(x.ready[stat], 1)),
          ]),
      ),
      'startup-original',
    ),
    section(
      'module-size',
      'studio',
      'размер сжатие LZ4 WebAssembly Base64 бинарный код варианты',
      'Встроенные модули WebAssembly',
      'Объём сериализованных данных для ' +
        fmt(M.modules.totals.modules) +
        ' вариантов снизился с ' +
        fmt(M.modules.totals.oldSize) +
        ' до ' +
        fmt(M.modules.totals.newSize) +
        ' байт. Это код модулей до включения в HTML. Общий декодер, рабочие буферы и пользовательские ресурсы сюда не входят. Для семейства размеров одна программа служит словарём для остальных. Каждая распакованная программа совпала с исходной побайтно. Проверена совместимость в обе стороны с liblz4 ' +
        esc(M.modules.lib) +
        '.',
      ['Модуль', 'Вариантов', 'Было, КиБ', 'Стало, КиБ', 'Сокращение'],
      M.modules.samples.map(s => [
        esc(s.path.replace(/-bytes$/, '').replace(/\/bytes$/, '')),
        fmt(s.rows.length),
        fmt(s.original / 1024, 2),
        fmt(s.current / 1024, 2),
        fmt((1 - s.current / s.original) * 100, 1) + '%',
      ]),
      'modules',
    ),
    section(
      'module-time',
      'studio',
      'распаковка сжатие DEFLATE LZ4 WebAssembly Base64 Node',
      'Время декодирования, мкс',
      'Все пути возвращают одинаковые массивы байтов. Прежний код перебирал строку после atob, для частиц применял DEFLATE. В новом пути Base64 преобразуется прямо в массив, затем распаковывается LZ4. Быстрее всего читать несжатый Base64 встроенным методом платформы, но файлы занимают больше места. Для каждого метода выполнена 21 серия. Из каждой группы показан наибольший вариант. Компиляция, создание WebAssembly и отрисовка исключены.',
      ['Модуль', 'Прежний код', 'Base64', 'DEFLATE', 'LZ4', 'Было / LZ4'],
      M.modules.samples.map(s => {
        const v = s.rows.at(-1).records
        return [
          esc(s.path.replace(/-bytes$/, '').replace(/\/bytes$/, '')),
          ...['previous', 'raw', 'deflate', 'packed'].map(k => fmt(v[k][stat], 2)),
          ratio(v.previous[stat], v.packed[stat]),
        ]
      }),
      'modules',
    ),
    section(
      'mosaic',
      'studio',
      'сдвиг интерфейс мобильные размеры экрана головоломка',
      'Управление «Сдвигом» в браузере',
      'Проверены стрелки, клавиатура, перетаскивание, отмена, подсказка и запуск без WebGL. На каждом экране проверяются границы и доступность кнопок. Автоматический аудит axe по правилам WCAG 2.1 A и AA на старте и при победе не заменяет испытание с реальным экранным диктором.',
      ['Браузер', 'Размеров окна', 'Контрольных кадров', 'Ходов', 'Замечаний axe', 'Без WebGL'],
      M.mosaic.map(s => [
        titleBrowser(s.browser),
        fmt(s.viewports.length),
        fmt(s.played.frames),
        fmt(s.played.actions),
        s.audits.join(' / '),
        s.flat ? 'Пройдено' : 'Нет данных',
      ]),
      'mosaic',
    ),
    section(
      'frameworks',
      'render',
      'playcanvas three babylon.js',
      'Четыре движка в Chromium и WebKit',
      'Затраты в миллисекундах на кадр. Экран 512 × 512, общая сетка из 4 096 кубиков четырёх цветов. В первом столбце каждого браузера у всех движков по 4 096 отдельных вызовов. Во втором те же кубики собраны явно в четыре вызова через аппаратные экземпляры. На обеих версиях Veyra этот режим доступен. Во всех вариантах совпали все 262 144 пикселя и число треугольников. Время замерено по сериям из ' +
        peerReport('chromium').shots +
        ' кадров с ожиданием видеокарты. Результаты движков в других сценах могут отличаться.',
      ['Движок', 'Chromium', 'В группах', 'WebKit', 'В группах'],
      names.map(id => [peerName(id), ...pair('chromium', id, stat), ...pair('webkit', id, stat)]),
      engines,
    ),
    section(
      'ecs',
      'nav',
      'bitecs',
      'Системы ECS на 65 536 объектах',
      'Время в микросекундах на шаг. В каждом шаге два числа прибавляются к позиции активного объекта. В последнем опыте 2 048 объектов переходят в сон или просыпаются. Сравниваются два способа обхода в Veyra и два способа запроса в ' +
        anchor('bitECS', 'ecs') +
        ' ' +
        esc(ecs.bitecs) +
        '. В Veyra группа занимает дополнительно 512 КиБ и счётчик. Сравнение включает обновление состава группы, исключает создание мира и компиляцию. Все позиции сверены с формулой после одинакового числа шагов.',
      [
        'Активны в начале',
        'Меняют статус',
        'Veyra · поиск',
        'Veyra · группа',
        'bitECS · query',
        'bitECS · registerQuery',
      ],
      ecs.samples.map(({ count, toggled, data: d }) => [
        fmt(count),
        fmt(toggled),
        ...['scan', 'Veyra', 'bitECS', 'registered'].map(k => micro(d[k][stat])),
      ]),
      'ecs',
    ),
    section(
      'sensors',
      'physics',
      'rapier',
      'Датчики в Veyra и Rapier',
      'Затраты в микросекундах на 256 запросов. Одинаковые датчики проверяют пересечение с шарами. Сначала мир неподвижен. Затем в каждом повторе сдвигаются все 256 шаров и выполняется шаг физики. Ответы совпали для каждой пары. Этот опыт с ' +
        anchor('Rapier', 'sensor') +
        ' ' +
        esc(sensors.rapier) +
        ' не охватывает решение столкновений твёрдых тел.',
      ['Сценарий', 'Veyra · было', 'Veyra · сейчас', 'Rapier', 'Rapier / Veyra'],
      sensors.samples.map(({ mode, data: d }) => [
        mode === 'query' ? 'Только опрос' : 'Движение, шаг, опрос',
        micro(d.Before[stat]),
        micro(d.Veyra[stat]),
        micro(d.Rapier[stat]),
        ratio(d.Rapier[stat], d.Veyra[stat]),
      ]),
      'sensors',
    ),
    section(
      'triangle',
      'physics',
      'rapier',
      'Удар шара по треугольной поверхности',
      'Проверка движения шара радиусом 15 см от начала до конца отрезка. В каждом наборе из 192 траекторий оба движка нашли 153 удара. Сравнивается время поиска первого контакта. Последняя колонка показывает наибольшее различие в пройденном расстоянии между Veyra и Rapier. Подготовка сетки исключена.',
      ['Треугольники', 'Veyra, мкс', 'Rapier, мкс', 'Rapier / Veyra', 'Макс. разница, мм'],
      surface.samples.map(s => [
        fmt(s.triangles),
        micro(s.data.Veyra[stat]),
        micro(s.data.Rapier[stat]),
        ratio(s.data.Rapier[stat], s.data.Veyra[stat]),
        fmt(s.peak * 1000, 3),
      ]),
      'surface',
    ),
    section(
      'occlusion',
      'render',
      'окклюзия отсечение',
      'Что скрыто за стеной',
      'На площадке 4 096 отдельных кубов. Время до завершения отрисовки с включённым и выключенным отсечением. Сначала стена полностью закрывает площадку. Затем видны края, камера смещается вбок, а в конце стена уходит из кадра. Сверены все пиксели в 11 ракурсах и состояниях для каждого браузера, включая тени, прозрачность и ортографическую камеру. Изображения внутри каждого графического API совпали.',
      ['Камера', 'Вызовы', 'Без отсечения, мс', 'С отсечением, мс', 'Разница'],
      occlusion.flatMap(r =>
        r.tests.map(t => {
          const [a, b] = t.stats.map(v => v[stat])
          return [
            { front: 'Прямо', edge: 'Видны края', side: 'Сбоку', open: 'Без стены' }[t.label] +
              '<span class="sub">' +
              titleBrowser(r.browser) +
              '</span>',
            t.calls.map(v => fmt(v)).join(' → '),
            fmt(a),
            fmt(b),
            ratio(a, b),
          ]
        }),
      ),
      'occlusion',
    ),
    section(
      'render-graph',
      'render',
      'граф рендера',
      'Память при обработке кадра',
      'Цепочка из восьми промежуточных текстур RGBA8 и вывода на экран. Каждый проход читает предыдущий результат, сдвигает выборку и переставляет каналы. Счётчики WebGL 2 подтвердили число целей. Память расчётная, без служебных данных драйвера и конечного изображения. Последняя строка каждого браузера проверяет возврат к исходному размеру. Ошибка внутри прохода также проверена.',
      ['Окно', 'Цели', 'Отдельно, КиБ', 'С повторным использованием, КиБ', 'Ошибки, пикс.'],
      graph.flatMap(r =>
        r.passes.map(t => [
          t.w + ' × ' + t.h + '<span class="sub">' + titleBrowser(r.browser) + '</span>',
          8 + ' → ' + t.active,
          fmt(t.separateBytes / 1024),
          fmt(t.bytes / 1024),
          t.bad,
        ]),
      ),
      'graph',
    ),
    section(
      'suspension',
      'physics',
      'машина тормоза',
      'Подвеска и торможение автомобиля',
      'Два независимых опыта после осадки подвески. В первом машина разгоняется две секунды с места. Во втором с 10 м/с тормозит до скорости ниже 0,05 м/с. В обоих случаях масса кузова 1 000 кг. Без трения за 10 секунд остановки нет. Величины описывают только игровую модель с четырьмя лучами. Выбор медианы и P95 эту таблицу не меняет.',
      [
        'Частота, Гц',
        'Трение',
        'Высота центра, м',
        'Нагрузка, Н',
        'Разгон, м/с',
        'Тормозной путь, м',
      ],
      vehicle.samples.map(t => [
        t.hz,
        fmt(t.friction),
        fmt(t.height, 3),
        fmt(t.weight, 0),
        fmt(t.speed),
        t.stopped ? fmt(t.distance) : 'Нет остановки',
      ]),
      'vehicle',
    ),
    section(
      'terrain',
      'render',
      'ландшафт terrain',
      'Упрощение рельефа',
      'Границы участков закреплены. Для каждой новой сетки независимая проверка восстанавливает высоту во всех исходных точках. На гладких холмах проверено 1 050 625 точек, на остальных участках по 66 049. Показано сокращение числа треугольников. Статистика времени на эту таблицу не влияет.',
      ['Рельеф', 'Допуск, см', 'Макс. ошибка, см', 'Было', 'Стало', 'Сокращение', 'Буферы, КиБ'],
      height.samples.map(s => [
        { hills: 'Холмы', rough: 'Шум', steps: 'Ступени' }[s.world],
        fmt(100 * s.error),
        fmt(100 * s.maximum, 3),
        fmt(s.full),
        fmt(s.triangles),
        ratio(s.full, s.triangles),
        fmt(s.bytes / 1024, 1),
      ]),
      'height',
    ),
    section(
      'contacts',
      'physics',
      'touching',
      'Касания и шаг физики',
      'В каждой серии 256 запросов. Объекты покоятся на плоскости. Проверка выполняется по спискам контактов тел. Стандартное ядро сохранило размер памяти WebAssembly и контрольную сумму состояния. Дополнительные 256 КиБ нужны только расширению для составных тел. Объём резервной таблицы указан в парах.',
      ['Сценарий', 'Ёмкость', 'Было, мкс', 'Стало, мкс', 'Разница'],
      contact.samples.map(s => [
        testNames[s.kind],
        fmt(s.pairs),
        micro(s.before[stat]),
        micro(s.after[stat]),
        ratio(s.before[stat], s.after[stat]),
      ]),
      'contact',
    ),
    section(
      'flow',
      'nav',
      'flow field',
      'Навигация и задержка кадра',
      'Сетка с 25% препятствий. Один или два пункта назначения, до ' +
        fmt(flow.budget) +
        ' ячеек за вызов. Все цены и направления совпали с исходной версией. Суммарное время исключает ожидание между кадрами. Результат становится доступен после последней порции.',
      ['Сетка', 'Было, мс', 'Сразу, мс', 'Частями, мс', 'Длинный шаг, мс', 'Пауза короче'],
      flow.samples.map(s => {
        const k = p ? 'p95' : 'total',
          long = p ? 'longestP95' : 'longestMedian',
          m = s.stats
        return [
          s.side + ' × ' + s.side + (s.weighted ? ' с весами' : ''),
          fmt(m.before[k], 3),
          fmt(m.sync[k], 3),
          fmt(m.sliced[k], 3),
          fmt(m.sliced[long], 3),
          ratio(m.before[long], m.sliced[long]),
        ]
      }),
      'flow',
    ),
    section(
      'optics',
      'render',
      'дальность линза глубина резкости фокус размытие движения зеркало отражения dof motion blur reflection',
      'Фокус, движение и наклонное зеркало',
      'Две полосатые мишени стоят на глубине 4 и 10. На ближней мишени сравнили контраст соседних пикселей при двух положениях фокуса. Рядом с каждой мишенью проверили по 9 360 пикселей фона. В таблице показаны изменения красного канала больше 3 из 255 для промежуточного фильтра и новой версии. В опыте с зеркалом измерили наибольшее расстояние от расчётного центра отражения до ближайшего красного пикселя при трёх положениях камеры. При удалении скрытого предмета отражение сохранилось. След движущегося объекта измеряли снаружи его контура. На правой половине кадра оставался неподвижный объект. ' +
        ['near', 'far', 'mesh-still', 'mesh-moving', 'mirror1']
          .map((id, i) =>
            link(
              'research/scale/optics/' + id + '.png',
              ['Ближняя мишень', 'Дальняя мишень', 'Без размытия', 'Со следом', 'Зеркало'][i],
            ),
          )
          .join(' · '),
      [
        'Браузер',
        'Контраст в фокусе и вне',
        'Ореол у ближней, пикс.',
        'Ореол у дальней, пикс.',
        'Зеркало, пикс.',
        'След, пикс.',
        'Изменений справа',
      ],
      M.optics.map(s => {
        const b = M['optics-before'].find(x => x.browser === s.browser)
        return [
          titleBrowser(s.browser),
          s.focus.front.map(n => fmt(n, 1)).join(' / '),
          ...s.focus.halo.map((h, i) => fmt(b.focus.halo[i].changed) + ' → ' + fmt(h.changed)),
          fmt(Math.max(...s.mirror.map(x => x.nearest)), 3),
          fmt(b.mesh.trail) + ' → ' + fmt(s.mesh.trail),
          fmt(s.mesh.delta.right),
        ]
      }),
      'optics',
    ),
    section(
      'photo',
      'render',
      'фоторежим объектив резкость снимок выдержка экспозиция PNG',
      'Фоторежим в «Северной бухте»',
      'Откройте «Северную бухту» и нажмите P или значок фотоаппарата. Камера снимает сцену через разные точки диафрагмы. Фокус можно выбрать нажатием на изображение. В тесте он переходит с маяка на катер. Изменения считались по красному каналу с порогом 3 из 255. При нулевом размытии сравнивается весь красный канал без порога. Скачанные PNG сверены с обоими холстами побайтно. ' +
        link('research/scale/exposure.json', 'Тест выдержки и скрытой метки') +
        ' · ' +
        link('research/scale/lens.json', 'Качество выборки'),
      [
        'Браузер',
        'Рендер',
        'PNG',
        'Фокус, м',
        'Изменено пикселей',
        'Изменено при 0%',
        'Размеров окна',
      ],
      M.photo.map(r => [
        titleBrowser(r.browser),
        r.api,
        r.size.join(' × '),
        r.focus.map(x => fmt(x, 1)).join(' → '),
        fmt(r.second.changed),
        fmt(r.zero.changed),
        fmt(r.sizes.length),
      ]),
      'photo',
    ),
    section(
      'draws',
      'render',
      'batching инстансинг',
      'Рендер с ожиданием GPU',
      'Буфер 512 × 512, WebGL 2, 49 152 треугольника. Время включает синхронное чтение одного пикселя. Итоговая картинка сверяется целиком отдельно, включая повторную сборку после правки. Замедление процессора — эмуляция Chromium.',
      ['Среда', 'Вызовы', 'Было, мс', 'Стало, мс', 'Разница', 'Отличия, пикс.'],
      batch.map(s => {
        const [a, b] = s.summary.map(u => u[p ? 'p95' : 'sync'])
        return [
          (s.browser === 'chromium' ? 'Chromium' : 'WebKit') + ' · CPU ×' + s.throttle,
          fmt(s.from.before) + ' → ' + fmt(s.from.after),
          fmt(a, 3),
          fmt(b, 3),
          ratio(a, b),
          fmt(s.from.delta),
        ]
      }),
      'batch',
    ),
    section(
      'harbour',
      'render',
      'бухта',
      'Северная бухта · четыре ракурса',
      'Три отдельных запуска по 21 измерению. Время в миллисекундах до завершения отрисовки, включая ожидание GPU. Chromium использовал WebGPU, WebKit — WebGL 2. Последние колонки показывают изменения при группировке в кадре из 935 680 пикселей. Ошибка на один канал измеряется по шкале от 0 до 255.',
      [
        'Ракурс',
        'По одному, мс',
        'Группы, мс',
        'Разница',
        'Треугольники',
        'Изм. пиксели',
        'Макс. канал',
      ],
      frames.map(({ browser, scene, single: a, grouped: b }) => [
        scene + '<span class="sub">' + titleBrowser(browser) + '</span>',
        fmt(a.sync[stat]),
        fmt(b.sync[stat]),
        ratio(a.sync[stat], b.sync[stat]),
        fmt(a.triangles) + ' → ' + fmt(b.triangles),
        b.pixels,
        b.peak,
      ]),
      'harbour',
    ),
    section(
      'frame',
      'render',
      'бухта',
      'Подготовка CPU и работа видеокарты',
      'Время на процессоре и видеокарте может перекрываться. CPU включает обход сцены и запись команд. GPU отражает только проходы отрисовки, для которых получены метки времени. В WebKit GPU-таймер был недоступен. Малые значения ограничены точностью часов браузера. Последние столбцы показывают медианы времени кадра с ожиданием GPU для каждого запуска.',
      ['Ракурс', 'CPU, мс', 'GPU, мс', 'Серии до, мс', 'Серии после, мс'],
      frames.map(({ browser, scene, single: a, grouped: b }) => {
        const times = k => [a, b].map(t => chartTime(t[k]?.[stat], browser)).join(' → ')
        const runs = t => t.individual.map(n => fmt(n, 1)).join(' / ')
        return [
          scene + '<span class="sub">' + titleBrowser(browser) + '</span>',
          times('cpu'),
          a.gpu && b.gpu ? times('gpu') : '—',
          runs(a),
          runs(b),
        ]
      }),
      'harbour',
    ),
    section(
      'shadows',
      'render',
      'бухта',
      'Порт с освещением и тенями',
      'Один неподвижный ракурс, исходные модели и те же материалы. Учитываются сцена и тени. Сравнение кадров выполнено внутри каждого браузера. Количество вызовов не определяет частоту обновления экрана.',
      [
        'Среда',
        'Режим',
        'Вызовы',
        'Сокращение',
        'Треугольники',
        'Пиксели с отличиями',
        'Макс. канал',
      ],
      beacon.map(s => [
        s.browser === 'chromium' ? 'Chromium' : 'WebKit',
        s.backend,
        fmt(s.single) + ' → ' + fmt(s.grouped),
        ratio(s.single, s.grouped),
        fmt(s.originalTriangles) + ' → ' + fmt(s.groupedTriangles),
        fmt(s.changed) + ' / ' + fmt(s.total),
        s.peak + ' / 255',
      ]),
      'beacon',
    ),
    section(
      'stability',
      'pick',
      'физика стабильность',
      'Стабильность ускорения при повторных запусках',
      'Отдельные процессы выполнили по 21 серии с чередованием исходного и нового вариантов. По каждому запуску показано отношение медиан. В столбце P05 приведён 5-й процентиль 63 попарных отношений. Показатель не гарантирует такое ускорение на каждом кадре.',
      ['Нагрузка', 'Запуск 1', 'Запуск 2', 'Запуск 3', 'Общая медиана', 'P05 отношений'],
      [
        ['Луч, остров', island],
        ['256 проверок', contacts],
        ['Шаг и 256 проверок', contact.samples.find(t => t.pairs === 12288 && t.kind === 'tick')],
      ].map(([label, item]) => {
        const before = item.before ?? item.data.Before,
          after = item.after ?? item.data.Veyra
        return [
          label,
          ...before.individual.map((v, i) => '×' + fmt(v / after.individual[i], 1)),
          '×' + fmt(item.gain, 1),
          '×' + fmt(item.gainP05, 1),
        ]
      }),
      'paired',
    ),
    section(
      'compound',
      'physics',
      'рама',
      'Составные тела в 3D',
      'Шар массой 7 кг со скоростью 11 м/с направлен в проём или по одной из стоек рамы массой 19 кг. У стоек и перекладины общие скорость и инерция. Каждая строка описывает один прогон в браузере.',
      ['Браузер', 'Прицел', 'Первое касание', 'Пик вращения, рад/с'],
      M.lab.flatMap(a => a.hits.map(r => [titleBrowser(a.browser), r.aim, r.target, fmt(r.speed)])),
      'lab',
    ),
    section(
      'pair',
      'network',
      'coedit совместно',
      'Одновременная правка сцены',
      'Два редактора меняют разные поля одного дерева, затем одно и то же поле. Сравниваются обе сохранённые сцены. В третьем опыте клиенты работали через локальный сервер, а дерево входило в связанный компонент Studio. После закрытия главного окна автономного редактора общую версию можно скачать из второго.',
      [
        'Подключение',
        'Версий',
        'Конфликт решён обоими способами',
        'Чужая правка защищена',
        'Файлы совпали',
      ],
      M.pair.result.map(r => [
        r.name === 'cross-browser' ? 'Chromium + WebKit' : titleBrowser(r.name) + ' · два окна',
        r.revisions,
        r.conflictChoices === 2 ? 'Да' : 'Нет',
        r.blockedUndo ? 'Да' : 'Нет',
        r.identical ? 'Да' : 'Нет',
      ]),
      'pair',
    ),
    section(
      'match',
      'network',
      'комнаты',
      'Сетевой матч и автономная тренировка',
      'В первой игре Chromium и WebKit подключались к одному серверу через WebSocket на этом компьютере. Участники получили одинаковые команды, счёт и контрольную сумму. В двух отдельных тренировках соперником управлял компьютер. Все записи проверены повтором.',
      ['Клиент', 'Режим', 'Шагов', 'Поправок', 'Счёт', 'Контрольная сумма'],
      M.rooms.runs.map(r => [
        titleBrowser(r.browser),
        r.offline ? 'Тренировка' : 'WebSocket',
        fmt(r.ticks),
        fmt(r.corrections),
        r.score.join(' : '),
        r.hash.toString(16).padStart(8, '0'),
      ]),
      'rooms',
    ),
    section(
      'server',
      'network',
      'комнаты',
      'Сколько стоит общий шаг сервера',
      'Время обработки команд и расчёта всей группы комнат в Node.js. В каждой комнате четыре программных игрока. Учитываются 1 200 последовательных шагов, включая формирование записей при финише. Сеть, запись на диск и графика исключены. Для каждой комнаты повторно сверено итоговое состояние.',
      ['Комнат', 'Игроков', 'Команд', 'Медиана, мс', 'P95, мс', 'Максимум, мс', 'Шаги > 16,67 мс'],
      M['rooms-load'].samples.map(s => [
        s.rooms,
        s.players,
        fmt(s.accepted),
        fmt(s.median, 4),
        fmt(s.p95, 4),
        fmt(s.max, 4),
        s.over,
      ]),
      'rooms-load',
    ),
    section(
      'nested',
      'studio',
      'prefab',
      'Вложенные шаблоны Studio',
      'Одна копия сохраняет собственную высоту дерева. Вторая получает новую высоту из исходного шаблона. Затем проверена отмена всей операции и выгружен файл проекта.',
      ['Браузер', 'Окно, пикс.', 'Сцена', 'Свойство копии', 'Унаследовано', 'Отмена'],
      M.nesting.map(s => [
        titleBrowser(s.browser),
        s.width,
        s.mode.toUpperCase(),
        fmt(s.local),
        fmt(s.inherited),
        s.undo ? 'Пройдена' : 'Ошибка',
      ]),
      'nesting',
    ),
    section(
      'fbx',
      'studio',
      'анимация',
      'Импорт FBX и отклонение позы',
      'На 12 документах проверено преобразование через ufbx 0.25.0. Для пяти файлов с клипами дополнительно взяты 129 моментов каждого клипа на трёх частотах. Для каждой вершины ищется ближайшая позиция в другом наборе, в обе стороны. Показан максимум для пяти файлов, а размер дан для их суммы. Эталон — расчёт сцены в нативном ufbx с двойной точностью. Это проверка переноса, порядок индексов здесь не оценивается.',
      ['Частота, Гц', 'Моделей с клипами', 'Позы', 'Ключи', 'Итого, КиБ', 'Пик, мм', 'Ошибки GLB'],
      [30, 60, 120].map(rate => {
        const list = M.fbx.samples.filter(s => s.stats.sampleRate === rate && s.tests.length > 1)
        return [
          rate,
          list.length,
          fmt(list.reduce((v, s) => v + s.tests.length - 1, 0)),
          fmt(list.reduce((v, s) => v + s.stats.keys, 0)),
          fmt(list.reduce((v, s) => v + s.glb, 0) / 1024, 1),
          fmt(1000 * Math.max(...list.map(s => s.peak)), 3),
          list.reduce((v, s) => v + s.numErrors, 0),
        ]
      }),
      'fbx',
    ),
    section(
      'fbx-editor',
      'studio',
      'импорт',
      'Загрузка FBX через интерфейс',
      'Открыт тестовый файл с движущейся табличкой. Байты GLB из проигрывателя клипа совпали с данными внутри сохранённой сцены. Проверен и отказ на повреждённом индексе.',
      ['Браузер', 'Окно, пикс.', 'Вершины', 'Треугольники', 'Клипы', 'GLB, байт'],
      M['fbx-browser'].map(s => [
        titleBrowser(s.browser),
        s.width,
        s.vertices,
        s.triangles,
        s.clips,
        fmt(s.glb),
      ]),
      'fbx-browser',
    ),
    section(
      'device',
      'render',
      'webgpu',
      'Совместимость графических API',
      'Проверены модели, освещение, прозрачность, группы материалов, несколько карт, каналы UV и маски цвета. Последний кадр проверяет переход на WebGL 2 для обработчика отрисовки. Отдельно сверен размер тени и проверено разделение поверхностей с зазором 5 см на расстоянии километра.',
      ['Браузер', 'Первый API', 'Кадры', 'Наибольшая ошибка', 'Тень, пикс.', 'Глубина WebGPU'],
      device.map(s => [
        s.browser + ' ' + s.version,
        s.backend,
        s.images.length,
        Math.max(...s.images.map(i => i.max)) + ' / 255',
        s.shadows.map(a => fmt(a.shaded)).join(' → '),
        s.distant ? 'Пройдено' : 'Нет данных',
      ]),
      'device',
    ),
    section(
      'material',
      'shaders',
      'шейдеры',
      'Графы материалов в двух графических API',
      'Каждый граф выведен на двух соседних моделях. После правки параметров второй модели проверялось, что первая сохранила все пиксели. В Chromium сравнивались WebGL 2 и WebGPU. В WebKit контрольные кадры сделаны на WebGL 2.',
      ['Браузер', 'API', 'Операции', 'Пары изображений', 'Пик отклонения', 'Пиксели с ошибкой > 3'],
      device.map(({ browser, materials: g }) => [
        titleBrowser(browser),
        g.backend,
        g.operations,
        g.stats.length,
        Math.max(...g.stats.map(s => s.max)) + ' / 255',
        fmt(g.stats.reduce((n, s) => n + s.off, 0)),
      ]),
      'device',
    ),
    section(
      'lightmap',
      'shaders',
      'свет',
      'Запекание непрямого освещения',
      'В тени проверена плоскость 32 × 32 пикселя при выключенном и включённом отражении от цветной стены. В таблице приведены значения RGB, считанные с видеокарты. Поддержан один диффузный отскок для статической сцены.',
      ['Браузер', 'API', 'Площадь, пикс.', 'Прямой свет', 'С отскоком', 'Лучи с отскоком'],
      device.map(({ browser, lightmap: [a, b] }) => [
        titleBrowser(browser),
        b.backend,
        fmt(b.covered),
        a.rgb.join(', '),
        b.rgb.join(', '),
        fmt(b.rays),
      ]),
      'device',
    ),
    section(
      'splats',
      'shaders',
      'gaussian vr',
      'Сортировка гауссиан и два ракурса WebXR',
      'У двух пересекающихся полупрозрачных гауссиан меняется порядок при развороте камеры. Закрывающая стенка проверяет глубину. В соседние области настоящего буфера выведены ракурсы виртуальных глаз. Позы и потеря слежения смоделированы, физическая гарнитура не проверялась.',
      ['Браузер', 'До поворота, RGB', 'После поворота', 'За стеной', 'Левый глаз', 'Правый глаз'],
      M.splats.map(s => [
        titleBrowser(s.browser),
        ...[s.a.center, s.c.center, s.hidden.center, ...s.stereo.rgb].map(v => v.join(', ')),
      ]),
      'splats',
    ),
    section(
      'compute',
      'shaders',
      'gpu',
      'Вычисления на GPU и возврат данных',
      'Четыре шага одной программы Veyra за вызов, без отрисовки. Варианты для CPU и GPU используют одни исходные данные. Обычный GPU-путь заново передаёт массивы и забирает результат. В новом массивы остаются на GPU. Время включает завершение работы устройства. Для каждого размера три запуска по 21 серии в Chromium. На малых массивах передача команд может оказаться дороже самого расчёта.',
      [
        'Частиц',
        'WebAssembly, мс',
        'Обычный GPU, мс',
        'На GPU, мс',
        'Вернуть XYZ, мс',
        'Вернуть 7 полей, мс',
        'CPU / на GPU',
      ],
      M.stream.samples.map(s => [
        fmt(s.rows),
        ...['wasm', 'roundtrip', 'resident', 'positions', 'outputs'].map(n =>
          fmt(s.results[n][stat], 3),
        ),
        ratio(s.results.wasm[stat], s.results.resident[stat]),
      ]),
      'stream',
    ),
    section(
      'particles',
      'shaders',
      'эмиттер',
      'Точность частиц и нагрузка на обмен данными',
      'У 4 093 частиц сверены возраст, срок жизни и шесть координат движения на четырёх шагах вплоть до 2 401-го. Последние столбцы относятся к отдельной команде на 120 шагов для 65 536 частиц. Подсчитаны байты полей и параметров без команд рендера. При WebGL 2 расчёт работает на процессоре. В нём передаются атрибуты вершин.',
      [
        'Браузер',
        'Шаги × частицы',
        'Расхождений возраста',
        'Макс. отклонение, мкм',
        'На GPU, байт',
        'Обратно, байт',
      ],
      M.particles.map(s => [
        titleBrowser(s.browser),
        fmt(s.rows),
        s.ageMismatch,
        fmt(s.drift * 1e6, 3),
        fmt(s.large.extra + s.large.vertexUploads),
        fmt(s.large.downloads),
      ]),
      'particles',
    ),
    section(
      'garden',
      'shaders',
      'эффекты',
      'Сад огней',
      'Проверены управление с клавиатуры и касанием, поворот камеры, сохранение и загрузка настроек, снимок PNG и предварительный показ при максимальном числе частиц. Скорость первых 64 частиц проверяется по отдельному расчёту в WebAssembly.',
      ['Браузер', 'Графика', 'Шаг', 'Скорость, м/с', 'Предел в сцене', 'Снимок, пикселей'],
      M.garden.map(s => [
        titleBrowser(s.browser),
        esc(s.backend),
        fmt(s.tick),
        fmt(s.mean),
        fmt(s.max),
        s.pixels.join(' × '),
      ]),
      'garden',
    ),
    section(
      'vulkan',
      'render',
      'нативный 4K CPU GPU Vulkan MoltenVK Metal VGP macOS',
      'Нативный рендер в 4K',
      'Время в миллисекундах до получения готового кадра в памяти. Один и тот же нативный проект C11. Программный рендерер и Vulkan через MoltenVK чередуются на одинаковых шагах игры. Измерено 63 кадра на сцену. Отдельно указаны медиана открытия Vulkan с загрузкой сцены и максимум явных выделений памяти Vulkan. Окно и показ на дисплее исключены. <a href="#builds/vulkan">Сравнить оригиналы кадров и все разрешения →</a>',
      ['Сцена', 'CPU, мс', 'Vulkan, мс', 'Отношение', 'Вызовов', 'Открытие, мс', 'Память, МиБ'],
      M.vulkan.scenes.map(s => {
        const m = s.samples.find(v => v.width === 3840)
        return [
          esc(s.id),
          fmt(m.cpu[stat], 3),
          fmt(m.gpu[stat], 3),
          ratio(m.cpu[stat], m.gpu[stat]),
          m.trials[0].data[0].calls,
          fmt(m.open),
          fmt(m.peakAllocation / 1048576),
        ]
      }),
      'vulkan',
    ),
    section(
      'metal',
      'render',
      'металл Apple M3 Pro macOS',
      'Нативный плеер Metal',
      'Проверены четыре экспорта Stage для macOS. Для каждого сохранены три снимка в 1280 × 720. Прогоны проверяют возврат к началу, ввод и воспроизведение. Число цветов оценено по каждому 31-му пикселю. Отдельный тест на повреждённой геометрии проверяет, что плеер вернул ошибку до записи PNG.',
      ['Сцена', 'Шаги', 'Треугольников', 'Мин. цветов', 'Финал, очки'],
      [...new Set(M.metal.captures.map(s => s.id))].map(id => {
        const a = M.metal.captures.filter(s => s.id === id)
        return [
          esc(id),
          a.map(s => fmt(s.tick)).join(' · '),
          fmt(a[0].triangles),
          fmt(Math.min(...a.map(s => s.colors))),
          a.at(-1).score,
        ]
      }),
      'metal',
    ),
    section(
      'rays',
      'physics',
      'тела лучи луч lidar rapier сканер bvh wasm',
      '512 лучей по физической сцене',
      'Миллисекунды на 512 лучей по сетке из сфер, капсул и повёрнутых коробок. Во всех случаях 384 попадания. У каждого запроса проверены тело, точка, расстояние и нормаль. Прежняя версия и полный обход возвращают отдельные объекты. В пакетном режиме ввод и вывод занимают два заранее выделенных массива Float32. Обновление включает копирование всех поз и пересчёт границ по той же сцене. <a href="https://rapier.rs/docs/user_guides/javascript/scene_queries/" target="_blank" rel="noreferrer">Rapier</a> ' +
        esc(M.rays.rapier) +
        ' получает готовые лучи и использует castRayAndGetNormal после первого шага. Это один статический сценарий. Результат зависит от геометрии и порядка в индексе. Например, плотная квадратная сетка из 16 383 тел оказалась быстрее неполной из 8 192.',
      [
        'Тел',
        'Прежняя',
        'Полный обход',
        'Индекс',
        'Пакет',
        'Обновление + пакет',
        'Rapier',
        'Прежняя / пакет',
      ],
      M.rays.samples.map(({ count, series: v }) => [
        fmt(count),
        ...['base', 'linear', 'indexed', 'scan', 'refreshScan', 'rapier'].map(k =>
          fmt(v[k][stat], 3),
        ),
        ratio(v.base[stat], v.scan[stat]),
      ]),
      'rays',
    ),
    section(
      'rays-setup',
      'physics',
      'сборка лучи память индекс начальная загрузка окупаемость',
      'Сколько стоит подготовка лучей',
      'Создание индекса по готовому миру, включая отдельную память WebAssembly и сортировку форм. Первый вызов в каждом процессе новой серии показан отдельно для каждой ёмкости. Скомпилированный модуль повторно используется. Память указана без временных массивов сортировки. Последний столбец оценивает число одиночных запросов до окупаемости относительно нового полного обхода при неподвижных объектах по медианам. Для одного луча по небольшой сцене можно обойтись без построения.',
      ['Тел', 'Подготовка, мс', 'Три первых вызова, мс', 'Память, КиБ', 'Окупаемость, лучей'],
      M.rays.samples.map(v => [
        fmt(v.count),
        fmt(v.build[stat], 3),
        v.cold.map(x => fmt(x, 2)).join(' · '),
        fmt(v.bytes / 1024),
        v.breakEven ? fmt(v.breakEven) : '—',
      ]),
      'rays',
    ),
    section(
      'rays-accuracy',
      'physics',
      'точность лучей нормаль ложные попадания коллизии дальность lidar',
      'Точность прицела от 10 м до 500 км',
      'На каждой дистанции 514 параллельных лучей по сфере и капсуле радиусом полметра. Из них 130 должны попасть, включая касание края. Эталон вычислен по уравнению окружности. Порог ошибки для точки составляет 0,01 мм, для единичной нормали 0,00001. В новой версии координаты и нормаль вычисляются до округления расстояния до Float32. Для произвольных сцен входные координаты всё ещё ограничены точностью Float32.',
      [
        'Дальность, м',
        'Ложные, было',
        'Стало',
        'Неточные, было',
        'Стало',
        'Пропущено, было / стало',
      ],
      [...new Set(M.rays.accuracy.current.map(s => s.distance))].map(distance => {
        const total = k =>
          ['baseline', 'current'].map(v =>
            fmt(
              M.rays.accuracy[v].filter(s => s.distance === distance).reduce((t, r) => t + r[k], 0),
            ),
          )
        return [
          fmt(distance),
          ...total('falseHits'),
          ...total('inaccurate'),
          total('missed').join(' / '),
        ]
      }),
      'rays',
    ),
    section(
      'rays-runtime',
      'physics',
      'составные формы лучи динамика webkit node контрольные суммы повторы',
      'Одинаковые лучи в трёх средах',
      'За 96 кадров меняется положение 205 тел, в середине восстанавливается сохранение. На каждом кадре проверяются 257 лучей. Девять чисел каждого ответа сверены с точным обходом всех форм, включая номер составной детали, расстояние, точку и нормаль. Проверено, что индекс оставляет состояние симуляции неизменным.',
      ['Среда', 'Лучей', 'Попаданий', 'В детали', 'Ответы', 'Состояние игры'],
      M['rays-browser'].map(r => [
        esc(r.browser + ' ' + r.version),
        fmt(r.queries),
        fmt(r.hits),
        fmt(r.parts),
        esc(r.hash),
        esc(r.state),
      ]),
      'rays-browser',
    ),
    section(
      'pile',
      'physics',
      'скорость шаг физика тела активные контакты плотная сцена куча',
      'Полный шаг физики под нагрузкой',
      'Миллисекунды на один шаг при четырёх подшагах. В каждом пакете восемь шагов по одному исходному сохранению после падения тел. Время подготовки и восстановления исключено. Все значения состояния сверены после каждого шага. В новой версии исправлен устаревший флаг касания у опустевших пар. Результаты трёх запусков приведены как отношения медиан. Значение ниже 1 означает замедление. Ускорение отдельных запросов сюда не переносится.',
      [
        'Активных тел',
        'Точек контакта',
        'Было, мс',
        'Стало, мс',
        'Разница',
        'Три запуска, медианы',
      ],
      M.pile.samples.map(s => [
        fmt(s.count),
        fmt(s.contacts),
        fmt(s.base[stat], 3),
        fmt(s.now[stat], 3),
        ratio(s.base[stat], s.now[stat]),
        s.base.individual.map((v, i) => fmt(v / s.now.individual[i], 2) + '×').join(' · '),
      ]),
      'pile',
    ),
    section(
      'sweeps',
      'physics',
      'столкновения обб OBB CCD SAT проход преграда быстрые тела',
      'Удар о тонкую стену на скорости',
      'По 1 440 прямых испытаний для каждой формы. Менялись угол, зазор, скорость от 50 до 1 500 м/с и число подшагов. В отдельных сериях по 4 000 ударов с повёрнутыми стенами и 4 000 пролётов над краем. Пропуск означает, что центр тела оказался за стеной. Ложным ударом считается контакт или изменение скорости тела с зазором над краем. Сравнивается исходная ревизия с новой сборкой. Проверяется перемещение, гарантий для чистого вращения нет.',
      ['Форма', 'Прямые, было', 'Стало', 'Под углом, было', 'Стало', 'Ложные, было', 'Стало'],
      M.sweeps.current.straight.map((s, i) => {
        const builds = [M.sweeps.baseline, M.sweeps.current]
        const off = builds.map(v => v.oriented[i].failures)
        return [
          s.shape === 'box' ? 'Коробка' : 'Капсула',
          ...builds.map(v => fmt(v.straight[i].crossed)),
          ...off.map(v => fmt(v.early + v.passed)),
          ...off.map(v => fmt(v.ghost)),
        ]
      }),
      'sweeps',
    ),
    section(
      'debug',
      'studio',
      'студия точка останова останов отладчик watch debug шаги перемотка',
      'Остановить запись на изменении счёта',
      'В обоих редакторах включены три условия. Сначала игра останавливается на седьмом шаге. После одного шага вручную и продолжения у Orchard меняется счёт, а у Five Sparks загорается вторая лампа. Данные до и после скачаны в JSON. После победы запись отмотана и пройдена ещё раз без потери команд. Чтобы повторить, откройте Debug рядом с Timing.',
      ['Браузер', 'Ширина', 'Игра', 'Шаг', 'Значение', 'Финиш', 'Повторный финиш'],
      M.debug.map(r => [
        titleBrowser(r.browser),
        fmt(r.width),
        r.name === 'orchard' ? 'Orchard' : 'Five Sparks',
        fmt(r.mark),
        r.change.join(' → '),
        fmt(r.continued),
        fmt(r.restored),
      ]),
      'debug',
    ),
    section(
      'extensions',
      'studio',
      'расширения студия position tools плагины veyra редактор позиции',
      'Загрузить инструмент расстановки объектов',
      'В меню проекта выберите Position tools. В браузерах проверены сохранение и открытие файла .vey, предварительный просмотр, применение и отмена всей группы. Отдельно проверены зацикленная программа и неправильная сигнатура. В обоих случаях редактор сохранил сцену. Для Orchard использована привязка к сетке, для Five Sparks — распределение по горизонтали.',
      ['Браузер', 'Ширина', 'Игра', 'Объектов', 'Координат', 'Отклонено', 'Отмена'],
      M.extensions.map(r => [
        titleBrowser(r.browser),
        fmt(r.width),
        r.name === 'orchard' ? 'Orchard' : 'Five Sparks',
        ...r.count
          .split(' · ')
          .slice(0, 2)
          .map(t => fmt(parseInt(t, 10))),
        fmt(r.failed),
        r.undo ? 'Проверена' : 'Нет данных',
      ]),
      'extensions',
    ),
    section(
      'composer',
      'studio',
      'анимация правила таймлайн ключи победа',
      'Собрать и пройти уровень без кода',
      'В Studio добавлен ключ флюгера и увеличена длительность пути с 2,75 до 5,5 секунды. Затем в Rules заданы два условия победы при сборе первого огонька. Проверены изменение и порядок правил, отмена правки пути, скачивание сцены и автономной игры. При движении вправо с первого шага симуляция заканчивается на шаге 45. В реальном браузере до нажатия клавиши проходит ещё несколько шагов.',
      ['Браузер', 'Окно, пикс.', 'Ключи, шаги', 'Условий', 'Очков', 'Шаг повтора'],
      M.composer.map(s => [
        titleBrowser(s.browser),
        s.width,
        s.frames.join(' · '),
        s.checks.length,
        s.score,
        s.tick,
      ]),
      'composer',
    ),
    section(
      'turns',
      'sound',
      'доступность axe клавиатура пошаговая игра без 3d',
      'Вся доставка без 3D и таймера',
      'Одна и та же симуляция в двух режимах. В пошаговом режиме игра ждёт команды. Клавишами Tab, Home, стрелками и Enter пройдены четыре точки на поле из 117 клеток. В проверке совпали шаг, число ходов и контрольная сумма всего состояния с записью обычного прохождения. Проверен также переход в 3D и обратно. Автоматическая проверка axe на старте и финише не заменяет прохождение с экранным диктором.',
      ['Браузер', 'Ходов', 'Шаг победы', 'Итог', 'После смены решения', 'Нарушения axe', 'Без 3D'],
      M.turns.map(s => [
        titleBrowser(s.browser),
        s.turns,
        s.tick,
        esc(s.hash),
        esc(s.branch),
        s.violations.join(' / '),
        s.fallback ? 'Пройдено' : 'Нет',
      ]),
      'turns',
    ),
    section(
      'bindings',
      'sound',
      'gamepad контроллер input мышь управление',
      'Смена кнопок в «Ночной почте»',
      'В автономной игре нажмите K. В тесте изменены кнопки клавиатуры и программного геймпада. Проверены обмен занятых кнопок, отмена, возврат исходных значений и перезагрузка. Номер клетки показывает, что сработало нужное направление. Победная запись довезла три посылки после смены клавиш. Сохранение настроек локального файла зависит от браузера.',
      [
        'Браузер',
        'Размеров окна',
        'Языков',
        'Клетка ↑ / →',
        'После перезапуска',
        'Шаг победы',
        'Ходов',
      ],
      M.bindings.map(s => [
        titleBrowser(s.browser),
        s.screens.length,
        s.languages.length,
        s.keyboard + ' / ' + s.gamepad,
        s.stored ? 'Сохранились' : 'В пределах окна',
        s.victory,
        s.moves,
      ]),
      'bindings',
    ),
    section(
      'spatial',
      'sound',
      'audio HRTF панорама звук катер',
      'Направление и громкость звука',
      'В браузерах записали два канала в память. При повороте камеры на 180° источник перешёл справа налево. Перемещение на расстояние вчетверо больше уменьшило амплитуду до четверти. Изменение одной группы оставило вторую без изменений. В таблице показаны относительные уровни левого и правого канала. В отдельном опыте с HRTF проверено направление сигнала для наушников. Субъективное звучание не оценивалось.',
      [
        'Браузер',
        'Положений',
        'До поворота',
        'После',
        'Дальше в 4 раза',
        'Две группы',
        'Ошибка PCM, ед. из 32 768',
      ],
      M.spatial.map(s => [
        titleBrowser(s.browser),
        s.poses,
        ...[0, 1, 2, 4].map(i => s.segments[i].map(x => fmt(x, 3)).join(' / ')),
        fmt(s.staticPeak, 3),
      ]),
      'spatial',
    ),
    section(
      'native',
      'studio',
      'десктоп',
      'Настольные сборки и воспроизведение',
      'Для каждой игры подготовлены пять исполняемых файлов. На Mac с Apple Silicon проверено состояние победы. В отдельной Ubuntu проверены Linux ARM64, Linux x64 через Rosetta и QEMU, а также Windows x64 через Wine и Rosetta. Сверены числовые поля, контрольная сумма финального кадра и файл PNG на шаге 30. Эти проверки выполнялись без графического окна. Windows ARM64 собрана, но тестовый загрузчик Wine остановился до начала игры. Проверки на настоящей Windows нет.',
      [
        'Игра',
        'Шаг победы',
        'macOS ARM64',
        'Linux ARM64',
        'Linux x64',
        'Windows x64',
        'Windows ARM64',
        'Кадр C',
      ],
      M.native.results.map(s => [
        esc(s.id),
        fmt(s.ticks),
        s.mac.won ? 'Пройдено' : 'Ошибка',
        ...['linux-arm64', 'linux-x64', 'win32-x64', 'win32-arm64'].map(
          t =>
            s.verified
              .filter(v => v.target === t)
              .map(v =>
                v.description === 'Linux ARM64' ? 'ВМ' : v.description.split(' · ').at(-1),
              )
              .join(', ') || 'Только сборка',
        ),
        esc(s.reference.frame),
      ]),
      'native',
    ),
    section(
      'lab',
      'studio',
      'физика ткань',
      'Лаборатория в автономном файле',
      'Пять интерактивных сцен. Файл облака можно заменить локальным. У машины измеряется путь с начальной скорости 10 м/с на трёх поверхностях. Для статического освещения указано число лучей в демонстрационной комнате.',
      ['Браузер', 'Гауссианы', 'Частицы ткани', 'Сухо, м', 'Мокро, м', 'Лёд, м', 'Лучи света'],
      M.lab.map(s => [
        titleBrowser(s.browser),
        s.before['Гауссианы'],
        s.cloth['Частицы'],
        ...s.stops.map(t => fmt(t.distance)),
        s.settings['Лучи'],
      ]),
      'lab',
    ),
    section(
      'menu',
      'studio',
      'интерфейс',
      'Сборка меню и прохождение игры',
      'Проверены поиск значка, переходы, сохранение и повторная загрузка макета, защита от циклического меню без запуска и управление касанием. Игра открывалась из скачанного HTML. Готовая последовательность команд должна завершаться победой.',
      ['Браузер', 'Значки', 'Страницы макета', 'Файл игры, КиБ', 'Победа, шаг', 'Настройки'],
      M.menu.map(s => [
        titleBrowser(s.browser),
        s.icons,
        s.pages,
        fmt(s.exportBytes / 1024, 1),
        s.ticks,
        s.settings ? 'Сохранены' : 'Ошибка',
      ]),
      'menu',
    ),
    section(
      'maker',
      'studio',
      'материалы',
      'Редактор материалов',
      'Проверены перенос узла, соединение проводом и списком, отмена и повтор, экспорт и импорт. Сценарии отказа включают цикл, несовместимые типы, неизвестную операцию и превышение лимита файла.',
      ['Браузер', 'Ширины окна, пикс.', 'Файл графа', 'Снимок PNG', 'Отклонено правок и файлов'],
      M.maker.map(s => [
        titleBrowser(s.browser),
        s.widths.toSorted((a, b) => a - b).join(' · '),
        s.roundTrip ? 'Совпал' : 'Ошибка',
        s.png ? 'Готов' : 'Ошибка',
        s.invalid,
      ]),
      'maker',
    ),
  ].join('')
  group.querySelectorAll('details').forEach((d, i) => (d.open = !!open[i]))
  study.index()
  const slower = three.filter(s => s.data['Three + BVH'][stat] < s.data.Veyra[stat])
  const notes = []
  if (slower.length)
    notes.push(
      'При выборе по лучу Three.js с расширением BVH оказался быстрее на ' +
        slower.length +
        ' из ' +
        three.length +
        ' сеток.',
    )
  const fasterSetup = godot.samples.filter(t => t.data.Godot.buildMedian < t.data.Veyra.buildMedian)
  if (fasterSetup.length)
    notes.push(
      'Godot быстрее готовит индекс для ближайшего пересечения на ' +
        fasterSetup.length +
        ' из ' +
        godot.samples.length +
        ' сеток.',
    )
  const winsECS = ecs.samples.filter(
    ({ data: d }) => Math.min(d.registered[stat], d.bitECS[stat]) < d.Veyra[stat],
  )
  if (winsECS.length)
    notes.push(
      'У bitECS меньше время в ' +
        winsECS.length +
        ' из ' +
        ecs.samples.length +
        ' сценариев с индексированной группой Veyra.',
    )
  const wins = sensors.samples.filter(({ data: d }) => d.Rapier[stat] < d.Veyra[stat])
  if (wins.length)
    notes.push(
      'Rapier потребовалось меньше времени ' +
        (wins.length === 2
          ? 'в обоих тестах датчиков'
          : wins[0].mode === 'query'
            ? 'на опрос неподвижных датчиков'
            : 'на шаг с перемещением шаров') +
        '.',
    )
  for (const b of engines) {
    const candidates = names
      .slice(2)
      .filter(id => peer(b, id)[stat] < peer(b, 'veyra')[stat] * 0.95)
    if (candidates.length)
      notes.push(
        'В ' +
          titleBrowser(b) +
          ' без группировки преимущество получили ' +
          candidates.map(id => peers[id]).join(', ') +
          '.',
      )
  }
  const penalty = occlusion[0].tests.find(t => t.label === 'open').stats.map(v => v[stat])
  if (penalty[1] > penalty[0])
    notes.push(
      'На открытой площадке дополнительная проверка преграды в Chromium увеличила время с ' +
        fmt(penalty[0]) +
        ' до ' +
        fmt(penalty[1]) +
        ' мс.',
    )
  notes.push(
    'Упрощение сетки при допуске 10 см дало большой выигрыш на плавных холмах и лишь ×' +
      fmt(
        height.samples.find(t => t.world === 'rough' && t.error === 0.1).full /
          height.samples.find(t => t.world === 'rough' && t.error === 0.1).triangles,
      ) +
      ' на шумном рельефе.',
  )
  notes.push(
    'При редких запросах построение индекса иногда дороже всей экономии на поиске. Для часто меняющейся геометрии оставлен линейный поиск.',
  )
  by('counter').textContent = notes.join(' ')
}
const presets = [
  ['Основные', ['Godot', 'Unity', 'Unreal Engine', 'PlayCanvas', 'Babylon.js']],
  ['Веб и графика', ['Three.js', 'Babylon.js', 'PlayCanvas', 'PixiJS', 'melonJS']],
  ['Визуальные редакторы', ['GDevelop', 'Construct 3', 'GameMaker', 'Cocos Creator', 'Defold']],
  ['Большие миры', ['Unreal Engine', 'Godot', 'Stride', 'Bevy', 'Flax']],
  ['Физика и пути', ['Rapier', 'Jolt Physics', 'NVIDIA PhysX', 'Box2D', 'Recast & Detour']],
  ['Разработка с ИИ', ['Clay Engine', 'Unity', 'PlayCanvas', 'Roblox Studio', 'GDevelop']],
  ['Платформы', ['Roblox Studio', 'UEFN', 'PICO-8', 'GB Studio', 'WASM-4']],
  ['Сетевая игра', ['Nakama', 'Photon Fusion', 'Photon Quantum', 'Unreal Engine', 'Unity']],
  ['Звук и анимация', ['FMOD Studio', 'Spine', 'Rive', 'Godot', 'Unity']],
  ['Компоненты', ['bitECS', 'Bevy', 'Unity', 'Unreal Engine', 'Stride']],
  ['Поведение агентов', ['BehaviorTree.CPP', 'Unreal Engine', 'Flax', 'libGDX', 'Godot']],
  ['Графика и XR', ['Filament', 'bgfx', 'OGRE', 'Wicked Engine', 'LÖVR']],
]
const status = {
  '+': ['yes', '✓'],
  '~': ['maybe', '◐'],
  '-': ['no', '×'],
  '?': ['unknown', '·'],
  '*': ['new', '★'],
}
const sig = key =>
  '<span class="sig ' + status[key][0] + '" aria-hidden="true">' + status[key][1] + '</span>'
const cell = (i, id) => items[i].cells[id] || { state: '?' }
let columns = [0, ...presets[0][1].map(standard)]
const dialog = by('panel')
function show(body) {
  by('content').innerHTML = body
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function sourceText(ref) {
  return ref.startsWith('https:') ? new URL(ref).hostname : ref
}
function inspect(i, id) {
  const item = items[i],
    m = metrics.find(m => m.id === id),
    { state, note, ref, check } = cell(i, id)
  show(
    '<div class="over">' +
      esc(item.name) +
      ' · ' +
      esc(m.section) +
      '</div><h2 id="heading">' +
      esc(m.title) +
      '</h2><div class="chip">' +
      sig(state) +
      ' <strong>' +
      labels[state] +
      '</strong></div>' +
      (note ? '<p>' + esc(note) + '</p>' : '') +
      '<h3>Как проверить</h3><p>' +
      esc(m.test) +
      '</p>' +
      (ref
        ? '<p>' + link(ref, sourceText(ref)) + '</p>'
        : '<p>Для этой пары в обзоре нет подтверждения. Это ничего не говорит о наличии или отсутствии функции.</p>') +
      (check
        ? '<div class="reproduce"><h3>Проверка в проекте</h3><p>Код для части этого критерия. Объём проверки указан в самом тесте.</p><div class="links">' +
          link(check.path, 'Открыть код') +
          (check.rawFile ? link(check.rawFile, 'Данные') : '') +
          (check.study
            ? '<a class="studyLink" href="#results/' + check.study + '">К сценарию →</a>'
            : '') +
          '</div></div>'
        : '') +
      '<div class="links"><button class="primary" data-metric="' +
      id +
      '">Сравнить этот параметр</button><button data-card="' +
      i +
      '">О проекте</button></div>',
  )
}
function describe(id) {
  const metric = metrics.find(m => m.id === id)
  const found = items.map((e, i) => [i, cell(i, id)]).filter(([, c]) => c.ref)
  show(
    '<div class="over">' +
      esc(metric.section) +
      '</div><h2 id="heading">' +
      esc(metric.title) +
      '</h2><p>' +
      esc(metric.test) +
      '</p><h3>Проекты с данными · ' +
      found.length +
      '</h3>' +
      found
        .map(
          ([i, c]) =>
            '<div class="mini"><b><button data-cell="' +
            i +
            ' ' +
            id +
            '">' +
            esc(items[i].name) +
            '</button> ' +
            sig(c.state) +
            labels[c.state] +
            '</b>' +
            link(c.ref, 'Источник') +
            '</div>',
        )
        .join('') +
      '<p class="small">Для остальных проектов в обзоре нет подтверждения.</p>',
  )
}
function profile(i) {
  const e = items[i],
    sources = [...new Set(Object.values(e.cells).map(c => c.ref))]
  show(
    '<div class="over">' +
      esc(e.group) +
      '</div><h2 id="heading">' +
      esc(e.name) +
      '</h2><p>' +
      esc(e.summary) +
      '</p>' +
      '<p>Оценено ' +
      Object.keys(e.cells).length +
      ' из ' +
      metrics.length +
      ' параметров. Число оценок отражает полноту обзора.</p>' +
      '<button class="primary" data-pair="' +
      i +
      '">' +
      (i ? 'Сопоставить с Veyra' : 'Смотреть в матрице') +
      '</button>' +
      '<h3>Источники · ' +
      sources.length +
      '</h3><ul>' +
      sources
        .map(ref => {
          const names = metrics.filter(m => e.cells[m.id]?.ref === ref).map(m => m.title)
          return (
            '<li>' +
            link(
              ref,
              names.slice(0, 4).join(', ') +
                (names.length > 4 ? ' и ещё ' + (names.length - 4) : ''),
            ) +
            '</li>'
          )
        })
        .join('') +
      '</ul>',
  )
}
const requirements = shortlist({
  items,
  metrics,
  labels,
  by,
  esc,
  show,
  dialog,
  cell,
  sig,
  filter(selected) {
    if (selected) {
      columns = [...new Set([0, ...selected])]
      reset()
      by('scope').value = 'selected'
    }
    matrix()
    if (selected) by('matrix').scrollIntoView({ block: 'start' })
  },
})
function tableData() {
  const list = []
  const search = by('search').value.toLowerCase().trim(),
    section = by('section').value,
    scope = by('scope').value
  for (const m of metrics) {
    if (search && ![m.title, m.id, m.test, m.section].join(' ').toLowerCase().includes(search))
      continue
    if (section && m.section !== section) continue
    const own = cell(0, m.id).state
    if (scope === 'gap' && !['-', '~'].includes(own)) continue
    if (scope === 'new' && own !== '*') continue
    if (scope === 'selected' && !requirements.has(m.id)) continue
    if (scope === 'both' && columns.some(i => !cell(i, m.id).ref)) continue
    if (
      scope === 'ahead' &&
      (!['~', '-'].includes(own) || !columns.slice(1).some(i => cell(i, m.id).state === '+'))
    )
      continue
    list.push(m)
  }
  return list
}
function matrix() {
  const list = tableData(),
    wrap = by('matrix')
  const prefix =
    '<table><thead><tr><th scope="col">Параметр</th>' +
    columns
      .map(
        i =>
          '<th scope="col"><button data-card="' + i + '">' + esc(items[i].name) + '</button></th>',
      )
      .join('') +
    '</tr></thead><tbody>'
  const reviewed = list.reduce((all, m) => all + columns.filter(i => cell(i, m.id).ref).length, 0)
  by('found').textContent =
    'Параметров ' +
    list.length +
    ' из ' +
    metrics.length +
    ' · Оценок ' +
    fmt(reviewed) +
    ' из ' +
    fmt(list.length * columns.length)
  document.querySelectorAll('[data-preset]').forEach(b => {
    const names = presets[Number(b.dataset.preset)][1]
    b.setAttribute('aria-pressed', String(columns.join() === [0, ...names.map(standard)].join()))
  })
  let current = ''
  const rows = []
  for (const m of list) {
    if (current !== m.section) {
      current = m.section
      rows.push(
        '<tr class="category"><th scope="row">' +
          esc(current) +
          '</th><td colspan="' +
          columns.length +
          '"></td></tr>',
      )
    }
    rows.push(
      '<tr><th scope="row"><button data-metric="' +
        m.id +
        '">' +
        esc(m.title) +
        '</button></th>' +
        columns
          .map(i => {
            const state = cell(i, m.id).state
            return (
              '<td><button aria-label="' +
              esc([items[i].name, m.title, labels[state]].join(', ')) +
              '" data-cell="' +
              i +
              ' ' +
              m.id +
              '">' +
              sig(state) +
              '</button></td>'
            )
          })
          .join('') +
        '</tr>',
    )
  }
  wrap.style.setProperty(
    '--width',
    (innerWidth > 750 ? 252 + columns.length * 112 : 137 + columns.length * 92) + 'px',
  )
  wrap.innerHTML = rows.length
    ? prefix + rows.join('') + '</tbody></table>'
    : '<p class="empty">Нет совпадений. <button data-reset>Сбросить фильтры</button></p>'
  wrap.scrollTo(0, 0)
}
const groups = [...new Set(items.map(e => e.group))]
function choose() {
  show(
    '<div class="over">Сравнение</div><h2 id="heading">Проекты в матрице</h2>' +
      '<label>Найти проект<input type="search" id="choice" placeholder="Поиск по названию"></label>' +
      '<div class="links"><button id="every">Выбрать все</button><button id="clear">Оставить Veyra</button></div>' +
      '<div id="options">' +
      items
        .map(
          (e, i) =>
            '<label><input type="checkbox" value="' +
            i +
            '" ' +
            (columns.includes(i) ? 'checked ' : '') +
            (i === 0 ? 'disabled' : '') +
            '>' +
            esc(e.name) +
            '</label>',
        )
        .join('') +
      '</div>' +
      '<button class="primary" id="apply">Применить</button>',
  )
  const inputs = [...by('options').querySelectorAll('input')]
  by('choice').oninput = () => {
    const n = by('choice').value.trim().toLowerCase()
    for (const x of inputs) x.parentNode.hidden = !items[+x.value].name.toLowerCase().includes(n)
  }
  const count = () => {
    by('apply').textContent = 'Показать · ' + inputs.filter(b => b.checked).length
  }
  by('options').onchange = count
  by('every').onclick = () => {
    inputs.forEach(x => {
      if (!x.parentNode.hidden) x.checked = true
    })
    count()
  }
  by('clear').onclick = () => {
    inputs.forEach(x => (x.checked = x.disabled))
    count()
  }
  by('apply').onclick = () => {
    columns = inputs.filter(b => b.checked).map(b => +b.value)
    dialog.close()
    matrix()
  }
  count()
}
function reset() {
  by('search').value = ''
  by('section').value = ''
  by('scope').value = 'all'
}
function changePage() {
  const sectionHash = location.hash.slice(1)
  const hash = sectionHash === 'builds/vulkan' ? 'builds' : sectionHash
  const section = ['results', 'compare', 'examples', 'builds', 'profiles', 'method'].includes(hash)
    ? hash
    : 'results'
  document.querySelectorAll('[data-page]').forEach(p => (p.hidden = p.id !== section))
  document.querySelectorAll('nav a').forEach(a => {
    if (a.hash === '#' + section) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  })
  if (dialog.open) dialog.close()
  if (section === 'compare') matrix()
  if (sectionHash === 'builds/vulkan') by('vkSection').scrollIntoView()
  else if (!study.navigate(hash)) window.scrollTo(0, 0)
}
function projectList() {
  const q = by('name').value.toLowerCase().trim(),
    kind = by('kind').value
  by('projects').innerHTML =
    items
      .map((e, i) => {
        if ((kind && kind !== e.group) || !e.name.toLowerCase().includes(q)) return ''
        return (
          '<article class="profile"><div><h3>' +
          esc(e.name) +
          '</h3><span class="small">' +
          esc(e.group) +
          '</span></div><p>' +
          esc(e.summary) +
          '</p><button data-card="' +
          i +
          '">Подробнее ↗</button></article>'
        )
      })
      .join('') || '<p>Проектов с таким названием в выбранной категории нет.</p>'
}
function guide(name, body, preset) {
  return (
    '<article class="guide"><h3>' +
    name +
    '</h3><p>' +
    body +
    '</p><button data-set="' +
    preset +
    '">Сравнить по параметрам →</button></article>'
  )
}
by('guides').innerHTML = [
  guide(
    'Игры для браузера',
    anchor('PlayCanvas', 'collab') +
      ' подходит для работы в одном редакторе с командой. ' +
      anchor('Babylon.js', 'graph') +
      ' даёт инструменты управления проходами рендера. В Veyra удобно передавать автономную игру вместе с записью, а тяжёлые пользовательские шейдеры требуют WebGL 2.',
    1,
  ),
  guide(
    'Большая трёхмерная сцена',
    anchor('Unreal Engine', 'lod') +
      ' задаёт ориентир по иерархическим уровням детализации, ' +
      anchor('Godot', 'occlusion') +
      ' — по исключению скрытой геометрии. В Veyra есть пакетная отрисовка, отсечение вне кадра и за сплошными стенами, выбор готовых моделей по расстоянию. Упрощённые версии карт высот строятся автоматически, другие модели пока подготавливает автор.',
    3,
  ),
  guide(
    'Пути и столкновения',
    anchor('Recast & Detour', 'navmesh') +
      ' строит полигональную навигацию. ' +
      anchor('Jolt Physics', 'trimesh') +
      ' поддерживает треугольные коллайдеры. В Veyra отдельная навигационная сетка ведёт по мосту и под ним. Поля направлений и уклонение толпы работают в пределах одного этажа. Столкновения с треугольной поверхностью реализованы для шара.',
    4,
  ),
  guide(
    'Агенты в игре',
    anchor('BehaviorTree.CPP', 'treeAI') +
      ' показывает, как прерывать длительные действия. В Veyra поведение, компоненты и поиск маршрута работают в одной программе. На записи в игре «Ночная почта» можно вернуться к погоне и выбрать другую цель.',
    10,
  ),
  guide(
    'Работа с ИИ',
    anchor('Clay Engine', 'agent') +
      ' сочетает нативную сборку и игровые проверки. ' +
      anchor('Unity', 'mcp') +
      ' связывает агента с редактором. В Veyra можно сохранить поток команд, найти первый изменившийся шаг и проверить диапазон успешных нажатий без открытого редактора.',
    5,
  ),
  guide(
    '2D и визуальная логика',
    anchor('GDevelop', 'visual') +
      ' и ' +
      anchor('Construct 3', 'visual') +
      ' удобны как ориентиры по событиям без кода. ' +
      anchor('Defold', 'atlas') +
      ' полезен для сравнения работы с атласами. В Studio есть готовые правила, редактор плиток, атласы спрайтов и рамки с девятью областями. Собственную игровую механику можно написать на Veyra.',
    2,
  ),
  guide(
    'Распространение',
    anchor('Roblox Studio', 'ugc') +
      ' и ' +
      anchor('UEFN', 'ugc') +
      ' публикуют игры внутри своих платформ. В Veyra можно собрать автономный HTML или настольную версию. Экспорт на телефон даёт проект для последующей сборки и теста на устройстве.',
    6,
  ),
].join('')
by('methodBody').innerHTML =
  '<p>Срез на 1 января 2027 года. Сравнение охватывает ' +
  projectCount(items.length) +
  ' и ' +
  metrics.length +
  ' параметров в ' +
  new Set(metrics.map(m => m.section)).size +
  ' разделах. Список включает полнофункциональные движки, узкие библиотеки и платформы. Он не охватывает все закрытые и внутренние разработки.</p>' +
  '<h2>Как читать матрицу</h2><p>' +
  fmt(data.checked) +
  ' оценок опираются на ' +
  fmt(data.references) +
  ' источников и файлов. В остальных ячейках оставлена отметка «Нет данных». Неизвестные ячейки включают функции за пределами специализации продукта. Общий балл не рассчитывается.</p>' +
  '<p>Для ' +
  fmt(data.traced) +
  ' ячеек в карточках есть ссылки на код проверок. Файлы результатов приложены к отдельным опытам. Запуск одного теста не означает проверки остальных свойств платформы.</p>' +
  '<p>Документация и исходники подтверждают отмеченные возможности или ограничения. Для некоторых функций нужен дополнительный модуль. Сценарий проверки в строке — инструкция для воспроизведения. Работа каждого продукта на конкретном устройстве требует отдельного теста. Ограничения лицензий и коммерческие условия не оценивались.</p>' +
  '<p>Звёздочки отмечают новые возможности этой локальной сборки. Изменения скорости и исправления уже существовавших функций учитываются в результатах. Веб-экспорт, подготовленный мобильный проект и запуск на устройстве считаются разными уровнями проверки.</p>' +
  '<h2>Где проверена производительность</h2><p>' +
  esc(picking.cpu) +
  ', Node.js ' +
  esc(picking.runtime) +
  '. Базовая версия Veyra Engine — <code>f068e70</code>. С ней сравнивались пересечения лучей, навигация и запросы контактов. Отрисовка с группировкой и без неё сравнивалась в одной и той же новой сборке. Для Three.js проведены отдельные тесты пересечений. Сравнение графики с Three.js, Babylon.js и PlayCanvas использует WebGL 2. Физика сопоставлялась с Rapier в задаче обнаружения пересечений. Два теста Godot запускались через GDScript без окна. У Veyra это вызовы JavaScript в Node.js. Время загрузки программ исключено. Измерения этих движков выполнялись последовательно в отдельных процессах.</p>' +
  '<p>Для поиска проведено ' +
  picking.rounds +
  ' серий, для контактов ' +
  contact.rounds +
  ', для полей направлений ' +
  flow.rounds +
  '. Время измерено после прогрева. В бухте выполнено три запуска по 21 паре кадров с каждой камеры. Медиана и P95 взяты из объединённых 63 наблюдений. Отображение на экране, загрузка и физика исключены. Варианты чередовались. Ответы сопоставлялись вне таймера. P95 вычислен по среднему времени операции в каждой серии. В тесте автоматической группировки учитывались отдельные синхронные кадры. В сравнении графики четырёх движков было ' +
  peerReport('chromium').rounds +
  ' серий по ' +
  peerReport('chromium').shots +
  ' кадров с синхронным чтением пикселя. В тесте с Rapier было ' +
  sensors.rounds +
  ' серий. Системы ECS сравнивались с bitECS в ' +
  ecs.rounds +
  ' сериях. На других устройствах цифры могут отличаться.</p>' +
  '<p>Отдельный замер в интерактивной бухте использует семь пар кадров. Внешние условия и точность таймеров влияют на короткие серии. Данные о различии цветов получены внутри одного графического API. Между браузерами полное совпадение не предполагается.</p>' +
  '<p>Финальные замеры выбора объектов и проверок касания объединяют три запуска по 21 серии. Ранние замеры приведены по отдельным ссылкам и не входят в эти оценки. Снимки инициализации индекса учитываются отдельно. При сравнении с Godot и библиотеками используются разные API, поэтому показатели относятся только к конкретным сценариям.</p>' +
  '<h2>Что осталось проверить</h2><p>Работу на физических телефонах, консолях и устройствах с другими драйверами. WebGPU выводит непрозрачные и прозрачные поверхности, включая карты нормалей, шероховатости, металлических свойств и свечения. Графы материалов работают в обоих API. При произвольных пользовательских шейдерах, обработчиках отрисовки, линиях или точках режим auto выбирает WebGL 2 для всего вида.</p>' +
  '<p>Индекс ускоряет повторные запросы. Движок пропускает его построение для маленьких и постоянно меняющихся объектов. У групп есть цена в памяти и числе треугольников. Перенос расчёта навигации на несколько обновлений увеличивает задержку до получения нового поля.</p>' +
  '<h2>Данные и воспроизведение</h2><ul><li>' +
  link('research/scale/README.md', 'Инструкции и версии') +
  '</li><li>' +
  link('research/scale/verification.json', 'Протокол релизной проверки') +
  '</li><li>' +
  link('research/landscape/README.md', 'Правила оценки') +
  '</li><li>' +
  link('manual/rendering.md', 'API рендера и памяти') +
  '</li><li>' +
  link('manual/nav.md', 'Навигация и толпа') +
  '</li><li>' +
  link('manual/physics3.md', 'Физика и повторный вход в триггер') +
  '</li><li>' +
  link('manual/assets.md', 'Переходы между анимациями') +
  '</li><li>' +
  link('manual/game-runtime.md', 'Системы ECS и группы звуков') +
  '</li></ul>' +
  '<div class="links"><a href="engines.csv">Матрица CSV ↓</a><a href="sources.csv">Источники CSV ↓</a></div>'
by('legend').innerHTML = ['+', '~', '*', '-', '?']
  .map(s => '<span class="chip">' + sig(s) + esc(labels[s]) + '</span>')
  .join('')
by('matrixTitle').textContent = metrics.length + ' параметров · ' + projectCount(items.length)
for (const name of new Set(metrics.map(m => m.section))) by('section').add(new Option(name, name))
for (const name of groups) by('kind').add(new Option(name, name))
by('presets').innerHTML = presets
  .map(([name], i) => '<button data-preset="' + i + '">' + name + '</button>')
  .join('')
by('search').oninput = by('section').onchange = by('scope').onchange = matrix
by('pick').onclick = choose
by('name').oninput = by('kind').onchange = projectList
by('close').onclick = () => dialog.close()
document.addEventListener('click', ev => {
  if (ev.target.closest('a.studyLink')) dialog.close()
  const btn = ev.target.closest('button')
  if (!btn) return
  const v = btn.dataset
  if ('new' in v) {
    reset()
    by('scope').value = 'new'
    columns = [0, ...presets[0][1].map(standard)]
    location.hash = 'compare'
  }
  if (v.stat) {
    stat = v.stat
    renderNumbers()
  }
  if (v.cell) {
    const [i, id] = v.cell.split(' ')
    inspect(+i, id)
  }
  if (v.metric) describe(v.metric)
  if (v.card) profile(+v.card)
  if (v.pair || v.set) {
    dialog.close()
    reset()
    columns = v.pair ? (+v.pair ? [0, +v.pair] : [0]) : [0, ...presets[+v.set][1].map(standard)]
    if (location.hash === '#compare') matrix()
    else location.hash = 'compare'
  }
  if (v.preset) {
    columns = [0, ...presets[+v.preset][1].map(standard)]
    matrix()
  }
  if ('reset' in v) {
    reset()
    matrix()
  }
})
window.addEventListener('hashchange', changePage)
let compact = innerWidth <= 750
window.addEventListener('resize', () => {
  if (compact !== innerWidth <= 750) {
    compact = !compact
    if (!by('compare').hidden) matrix()
  }
})
renderNumbers()
localTiming(by, fmt, table, ratio)
projectList()
changePage()
