// Filter the same sections in place so expanded results survive a change
// of topic. Re-index only after replacing the measurement tables.
export function scenarios(by) {
  const topics = {
    all: 'Все',
    render: 'Кадр',
    pick: 'Выбор объекта',
    shaders: 'Свет и эффекты',
    physics: 'Физика',
    nav: 'Навигация и ECS',
    network: 'Сеть',
    sound: 'Звук и управление',
    studio: 'Редакторы и сборки',
  }
  const filter = by('studySearch'),
    reset = by('studyReset'),
    target = by('studyTopics')
  const normalize = s => s.toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ')
  const tokens = () => normalize(filter.value).trim().split(' ').filter(Boolean)
  let topic = 'all'
  let rows = []
  const buttons = Object.entries(topics).map(([key, label]) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.addEventListener('click', () => {
      topic = key
      apply()
    })
    target.append(button)
    return { key, button }
  })
  function apply() {
    const q = tokens()
    let found = 0
    for (const { element, tag, haystack } of rows) {
      element.hidden =
        (topic !== 'all' && topic !== tag) || q.some(term => !haystack.includes(term))
      if (!element.hidden) found++
    }
    for (const { key, button } of buttons)
      button.setAttribute('aria-pressed', String(key === topic))
    by('studyCount').textContent = found
      ? 'Показано ' + found + ' из ' + rows.length
      : 'Совпадений нет. Измените запрос или тему.'
    reset.hidden = topic === 'all' && !q.length
  }
  function clear() {
    filter.value = ''
    topic = 'all'
    apply()
  }
  filter.addEventListener('input', apply)
  reset.addEventListener('click', () => {
    clear()
    filter.focus()
  })
  return {
    index() {
      rows = Array.from(by('all').querySelectorAll('[data-scenario]'), element => {
        const { scenario, topic: tag, keywords } = element.dataset
        if (!Object.hasOwn(topics, tag)) throw Error('Missing topic ' + tag)
        const haystack = normalize([topics[tag], scenario, keywords, element.textContent].join(' '))
        return { element, tag, scenario, haystack }
      })
      apply()
    },
    navigate(hash) {
      const entry = rows.find(r => hash === 'results/' + r.scenario)
      if (!entry) return false
      if (entry.element.hidden) clear()
      entry.element.open = true
      entry.element.querySelector('summary').focus({ preventScroll: true })
      entry.element.scrollIntoView({ block: 'start' })
      return true
    },
  }
}
