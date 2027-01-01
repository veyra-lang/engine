// Start only on user action. Terminating the worker releases the two
// independent Wasm heaps and stops a large run without blocking input.
export function localTiming(by, fmt, table, ratio) {
  const run = by('goLocal'),
    size = by('sampleSize'),
    note = by('localNote')
  const bar = by('localBar'),
    output = by('localResult'),
    save = by('saveLocal')
  const title = v => fmt(v, 4)
  let worker = null,
    last = null,
    token = null
  function release() {
    worker?.terminate()
    worker = null
    if (token) URL.revokeObjectURL(token)
    token = null
    run.textContent = last ? 'Повторить' : 'Запустить замер'
    size.disabled = false
    bar.hidden = true
    output.setAttribute('aria-busy', 'false')
  }
  function abort() {
    if (!worker) return
    release()
    note.textContent = 'Замер остановлен. Неполные результаты отброшены.'
  }
  function failed(kind) {
    release()
    note.textContent =
      kind === 'validation'
        ? 'Результаты не прошли проверку или браузер ограничил точность таймера. Закройте фоновые вкладки и повторите.'
        : 'Не удалось запустить тест. Нужен браузер с поддержкой WebAssembly и локальных рабочих потоков.'
  }
  function complete(result) {
    last = result
    release()
    const t = result.touch,
      r = result.rays
    const sample = (name, a, b) => [
      name,
      title(a.median),
      title(b.median),
      ratio(a.median, b.median),
      title(b.p95),
    ]
    output.innerHTML = table(
      ['Сценарий', 'Было, мс', 'Стало, мс', 'По медиане', 'P95 сейчас, мс'],
      [
        sample('256 проверок контактов', t.old, t.now),
        sample('512 лучей · прямой обход', r.old, r.full),
        sample('512 лучей · с индексом', r.old, r.indexed),
        sample('Те же лучи · пакетом', r.old, r.scan),
        sample('Обновление поз и пакет', r.old, r.refresh),
      ],
    )
    note.textContent =
      'Для каждого варианта выполнена ' +
      result.trials +
      ' серия. Проверено 128 контактов. Из 512 лучей попали 384. Тел в сцене — ' +
      fmt(r.count) +
      '. Первая сборка индекса заняла ' +
      (r.firstBuild === 0 ? 'меньше шага таймера' : fmt(r.firstBuild, 2) + ' мс') +
      '. Память индекса — ' +
      fmt(r.indexBytes / 1024) +
      ' КиБ.'
    save.hidden = false
    const wrap = output.querySelector('.table-wrap')
    if (wrap.scrollWidth > wrap.clientWidth) wrap.tabIndex = 0
  }
  run.onclick = () => {
    if (worker) {
      abort()
      return
    }
    last = null
    save.hidden = true
    output.replaceChildren()
    output.setAttribute('aria-busy', 'true')
    note.textContent = 'Подготовка двух одинаковых сцен…'
    bar.value = 0
    bar.hidden = false
    size.disabled = true
    run.textContent = 'Остановить'
    try {
      const program = by('benchSource').textContent
      token = URL.createObjectURL(new Blob([program], { type: 'text/javascript' }))
      const task = new Worker(token)
      worker = task
      task.onerror = event => {
        if (worker !== task) return
        event.preventDefault()
        failed('unsupported')
      }
      task.onmessage = ({ data }) => {
        if (worker !== task) return
        if (data.failure) {
          failed(data.failure)
          return
        }
        if (data.result) {
          complete(data.result)
          return
        }
        const casting = data.phase === 'rays'
        bar.value = (casting ? 50 : 0) + (50 * data.done) / data.total
        if (data.done === 1 || data.done % 5 === 0)
          note.textContent =
            (casting ? 'Лучи' : 'Контакты') + ' · ' + data.done + ' из ' + data.total
      }
      task.postMessage(Number(size.value))
    } catch {
      failed('unsupported')
    }
  }
  size.addEventListener('change', () => {
    if (worker) return
    output.replaceChildren()
    save.hidden = true
    last = null
    run.textContent = 'Запустить замер'
    note.textContent = 'Результаты появятся здесь после проверки совпадений.'
  })
  save.onclick = () => {
    if (!last) return
    const file = new Blob([JSON.stringify(last, null, 2) + '\n'], { type: 'application/json' })
    const a = document.createElement('a')
    const addr = URL.createObjectURL(file)
    a.href = addr
    a.download = 'veyra-' + last.rays.count + '-bodies.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(addr), 1000)
  }
  window.addEventListener('pagehide', abort)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) abort()
  })
  window.addEventListener('hashchange', () => {
    if (by('results').hidden) abort()
  })
}
