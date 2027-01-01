// Native captures are packed unchanged. The overlay is computed locally
// in the browser, from the two displayed 8-bit RGB buffers.
export function graphics({ data, by, fmt, table, esc, link }) {
  const { vulkan: study } = data.measurements
  const names = {
    orchard: 'Абрикосовый сад',
    crossing: 'Разводной мост',
    midnight: 'Ночной паром',
    art: 'Текстуры и модель GLB',
  }
  const file = data.vulkanZip
    ? '<a class="primary" href="Veyra-Vulkan.zip">Скачать примеры ↓</a>'
    : ''
  by('vkFiles').innerHTML =
    file + link('packages/studio/ports/vulkan/README.md', 'Подключить Vulkan')
  const choose = by('vkPick'),
    slider = by('vkRange'),
    frame = by('vkFrame'),
    diff = by('vkDiff')
  const primary = by('vkSoftware'),
    gpu = by('vkHardware'),
    map = by('vkMap')
  let moment = 'start',
    version = 0,
    show = false,
    valid = false
  for (const entry of study.scenes) choose.add(new Option(names[entry.id], entry.id))
  function split() {
    frame.style.setProperty('--position', slider.value + '%')
    slider.setAttribute(
      'aria-valuetext',
      'Программный рендерер ' + slider.value + '%, Vulkan ' + (100 - slider.value) + '%',
    )
  }
  function reveal() {
    map.hidden = !show || !valid
    slider.hidden = show && valid
    frame.classList.toggle('showDifference', !map.hidden)
    diff.setAttribute('aria-pressed', String(show))
    diff.textContent = show ? 'К сравнению' : 'Подсветить отличия'
    by('vkLegend').hidden = !show || !valid
  }
  async function select() {
    const token = ++version
    const id = choose.value
    const entry = study.scenes.find(v => v.id === id)
    const shot = entry.samples[0].trials[0].data.find(v => v.test === moment)
    for (const button of document.querySelectorAll('[data-moment]'))
      button.setAttribute('aria-pressed', String(button.dataset.moment === moment))
    const desc = names[id] + ', ' + (moment === 'start' ? 'старт' : 'финиш')
    const stats = by('vkPixels')
    stats.textContent =
      desc +
      ' · ' +
      fmt(shot.above) +
      ' из ' +
      fmt(shot.width * shot.height) +
      ' пикселей отличаются больше чем на 3 из 255 по одному или нескольким каналам. Максимум ' +
      fmt(shot.peak) +
      ' из 255.'
    const key = id + '-' + moment + '-'
    primary.src = 'data:image/png;base64,' + data.captures[key + 'cpu']
    gpu.src = 'data:image/png;base64,' + data.captures[key + 'gpu']
    primary.alt = desc + ' · программная отрисовка'
    gpu.alt = desc + ' · Vulkan'
    map.setAttribute('aria-label', 'Различия изображений · ' + desc)
    map.removeAttribute('data-count')
    valid = false
    diff.disabled = true
    reveal()
    try {
      await Promise.all([primary.decode(), gpu.decode()])
      if (token !== version) return
      map.width = shot.width
      map.height = shot.height
      const g = map.getContext('2d', { willReadFrequently: true })
      const sample = img => {
        g.drawImage(img, 0, 0)
        return g.getImageData(0, 0, map.width, map.height)
      }
      const base = sample(primary),
        a = base.data,
        b = sample(gpu).data
      let changed = 0,
        peak = 0
      for (let k = 0; k < a.length; k += 4) {
        const d = Math.max(
          Math.abs(b[k] - a[k]),
          Math.abs(b[k + 1] - a[k + 1]),
          Math.abs(b[k + 2] - a[k + 2]),
        )
        peak = Math.max(peak, d)
        const light = (a[k] + a[k + 1] + a[k + 2]) * 0.067
        a[k] = light + 5
        a[k + 1] = light + 22
        a[k + 2] = light + 27
        if (d > 3) {
          changed++
          a[k] = 255
          a[k + 1] = d > 10 ? 88 : 231
          a[k + 2] = d > 10 ? 56 : 74
        }
      }
      if (changed !== shot.above || peak !== shot.peak) throw Error('Different decoding')
      map.dataset.count = String(changed)
      g.putImageData(base, 0, 0)
      valid = true
      diff.disabled = false
      reveal()
    } catch {
      if (version === token)
        stats.textContent += ' Браузер иначе декодировал цвета. Подсветка отключена.'
    }
  }
  for (const b of document.querySelectorAll('[data-moment]'))
    b.onclick = () => {
      moment = b.dataset.moment
      select()
    }
  diff.onclick = () => {
    show = !show
    reveal()
  }
  choose.onchange = select
  slider.oninput = split
  split()
  select()

  const layout = study.scenes.flatMap(s =>
    s.samples.map(m => [
      esc(names[s.id]),
      fmt(m.width) + ' × ' + fmt(m.height),
      fmt(m.cpu.median, 3),
      fmt(m.gpu.median, 3),
      '×' + fmt(m.ratio, 2),
      m.individual.map(k => '×' + fmt(k, 1)).join(' · '),
      m.parallel ? '×' + fmt(m.parallel, 1) : '—',
      fmt(m.cpu.p95, 3) + ' / ' + fmt(m.gpu.p95, 3),
      fmt(m.maxOff * 100, 4) + '%',
    ]),
  )
  by('vkTable').innerHTML = table(
    [
      'Сцена',
      'Разрешение',
      'CPU, мс',
      'Vulkan, мс',
      'Ускорение',
      'По запускам',
      'С нагрузкой',
      'P95, мс',
      'Макс. доля отличий',
    ],
    layout,
  )
  const life = study.lifetime
  const lo = Math.min(...life.rounds.map(s => s.after)),
    hi = Math.max(...life.rounds.map(s => s.after))
  const range = lo === hi ? fmt(lo) : fmt(lo) + '–' + fmt(hi)
  by('vkTail').textContent =
    'В отдельном тесте Metal показал ' +
    fmt(life.initial) +
    ' байт до первой загрузки и ' +
    range +
    ' байт после закрытия рендера в каждом из ' +
    life.rounds.length +
    ' циклов. За ' +
    life.frames +
    ' кадров менялись размеры буферов. Учитывается память, которую сообщает драйвер. Причина остатка после первого запуска не установлена.'
  by('vkLinks').innerHTML =
    link('research/scale/vulkan.json', 'Измерения') +
    link('research/scale/vulkan-parallel.json', 'Параллельно с тестами') +
    link('research/scale/vulkan-validation.json', 'Диагностика Metal') +
    link('research/scale/vulkan-swift.json', 'Диагностика SwiftShader') +
    '<a href="https://docs.vulkan.org/refpages/latest/refpages/source/VK_KHR_portability_enumeration.html" target="_blank" rel="noreferrer">Расширение совместимости ↗</a>'
}
