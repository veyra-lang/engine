const get = id => document.getElementById(id)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const lightData = navigator.connection?.saveData
const hero = get('cala')
const cover = get('cover')
const clips = [...document.querySelectorAll('video[data-clip]')]
const lang = document.documentElement.lang
const islandPause = get('pause-island')
function display(button, paused) {
  button.classList.toggle('paused', paused)
  button.title = paused ? button.dataset.start : button.dataset.stop
  button.setAttribute('aria-label', button.title + ' · ' + button.dataset.label)
}
let stopped = motion.matches || lightData
let original
let animated = false
let recipe = 'canal'
let liveRecipe = ''
let kind = 'code'
let timer
const picture = get('recipe-poster')
const example = get('example')
const answer = get('open-result')
const status = get('status')
const frameOrigin = location.origin
function post(iframe, type, data = {}) {
  if (frameOrigin !== 'null')
    iframe.contentWindow?.postMessage(
      { channel: 'veyra-island', version: 1, type, ...data },
      frameOrigin,
    )
}
function movie(clip) {
  const button = get(clip.dataset.control)
  let paused = !!stopped,
    visible = false,
    revision = 0
  function update() {
    const at = ++revision
    if (paused || !visible || document.hidden) {
      clip.pause()
      return
    }
    if (!clip.hasAttribute('src')) clip.src = clip.dataset.clip
    clip.play().catch(() => {
      if (at === revision) {
        paused = true
        display(button, true)
      }
    })
  }
  function choose(value) {
    paused = value
    display(button, paused)
    update()
  }
  display(button, paused)
  button.addEventListener('click', () => choose(!paused))
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    update()
  }).observe(clip)
  document.addEventListener('visibilitychange', update)
  motion.addEventListener('change', () => {
    if (motion.matches) choose(true)
  })
}
clips.forEach(movie)
display(islandPause, stopped)
function heroLoad() {
  if (!cover.getAttribute('src')) cover.src = cover.dataset.live
}
if (!lightData) heroLoad()
islandPause.addEventListener('click', () => {
  stopped = !stopped
  heroLoad()
  if (animated) post(cover, stopped ? 'pause' : 'resume')
  display(islandPause, stopped)
})
cover.addEventListener('load', () => post(cover, 'state'))
const returnHome = get('return')
const panels = [
  document.querySelector('.mast'),
  document.querySelector('.sea-inner'),
  ...document.querySelectorAll('main>section:not(.sea),footer'),
]
function expand(mode, from) {
  const inner = !!mode
  const exit = hero.classList.contains('live')
  if (exit === inner) return
  hero.classList.toggle('live', inner)
  document.documentElement.classList.toggle('in-scene', inner)
  hero.querySelector('.live-tools').hidden = !inner
  for (const item of panels) item.inert = inner
  cover.tabIndex = inner ? 0 : -1
  cover.setAttribute('aria-hidden', String(!inner))
  if (inner) {
    original = from
    post(cover, mode)
    cover.focus({ preventScroll: true })
    if (history.state?.inScene !== true) history.pushState({ inScene: true }, '', '#island')
  } else {
    post(cover, 'cover')
    if (stopped) post(cover, 'pause')
    original?.focus({ preventScroll: true })
  }
}
function leave() {
  if (history.state?.inScene === true) history.back()
  else expand(null)
}
addEventListener('popstate', event => {
  if (!event.state?.inScene) expand(null)
  else if (animated) expand(original?.dataset.mode ?? 'edit', original)
})
returnHome.addEventListener('click', leave)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && hero.classList.contains('live')) leave()
})
for (const el of document.querySelectorAll('[data-mode]')) {
  el.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !animated) return
    e.preventDefault()
    expand(el.dataset.mode, el)
  })
}
const plans = new Map(JSON.parse(get('recipe-text').textContent))
const previewStem = picture.getAttribute('src').replace(/canal\.jpg$/, '')
const linkStem = answer.getAttribute('href').replace(/canal$/, '')
const label = document.querySelector('.output-note span')
const note = label.textContent
const run = get('run')
const clipCopy = get('copy')
const instructions = get('lesson-guide')
const codeSwitch = document.querySelectorAll('[data-language]')
function changeKind(next) {
  kind = next
  for (const button of codeSwitch)
    button.setAttribute('aria-pressed', String(button.dataset.language === kind))
  for (const el of document.querySelectorAll('[data-lesson]')) {
    el.querySelector('pre').hidden = kind !== 'code'
    el.querySelector('.prompt').hidden = kind === 'code'
  }
  instructions.textContent = instructions.dataset[kind]
  run.textContent = kind === 'code' ? 'Run code' : 'Run example'
  clipCopy.textContent = clipCopy.dataset.copy
}
for (const button of codeSwitch)
  button.addEventListener('click', () => changeKind(button.dataset.language))
function choose(id) {
  if (!plans.has(id)) return
  recipe = id
  clearTimeout(timer)
  liveRecipe = ''
  example.hidden = true
  picture.src = previewStem + id + '.jpg'
  picture.alt = plans.get(id)
  answer.href = linkStem + id
  for (const b of document.querySelectorAll('[data-recipe]'))
    b.setAttribute('aria-pressed', String(b.dataset.recipe === id))
  for (const panel of document.querySelectorAll('[data-lesson]'))
    panel.hidden = panel.dataset.lesson !== id
  status.textContent = ''
  label.textContent = note
  clipCopy.textContent = clipCopy.dataset.copy
  post(example, 'pause')
}
for (const button of document.querySelectorAll('[data-recipe]'))
  button.addEventListener('click', () => choose(button.dataset.recipe))
function wireCopy(button, target) {
  const buttonText = button.textContent
  let reset
  button.addEventListener('click', async () => {
    const source = target()
    try {
      await navigator.clipboard.writeText(source.textContent)
      button.textContent = button.dataset.done || 'Copied'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(source)
      const selection = getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      button.textContent = button.dataset.error || 'Select and copy'
    }
    clearTimeout(reset)
    reset = setTimeout(() => {
      button.textContent = button.dataset.copy || buttonText
    }, 1700)
  })
}
wireCopy(clipCopy, () =>
  document.querySelector('[data-lesson]:not([hidden]) ' + (kind === 'code' ? 'code' : '.prompt p')),
)
for (const button of document.querySelectorAll('[data-trip-copy]')) {
  wireCopy(button, () =>
    button.closest('.trip-editor, .trip-request').querySelector(button.dataset.tripCopy),
  )
}
run.addEventListener('click', () => {
  if (frameOrigin === 'null') return location.assign(answer.href)
  clearTimeout(timer)
  liveRecipe = recipe
  status.textContent = status.dataset.running
  example.hidden = false
  if (!example.hasAttribute('src')) example.src = example.dataset.url + '&recipe=' + recipe
  else {
    post(example, 'recipe', { id: recipe })
    post(example, 'resume')
  }
  timer = setTimeout(() => {
    example.hidden = true
    liveRecipe = ''
    status.textContent = status.dataset.unavailable
  }, 16000)
})
addEventListener('message', ev => {
  const data = ev.data
  if (ev.origin !== frameOrigin || data?.channel !== 'veyra-island' || data.version !== 1) return
  if (ev.source === cover.contentWindow && data.type === 'ready') {
    cover.dataset.running = ''
    animated = true
    if (stopped) post(cover, 'pause')
  }
  if (
    ev.source === example.contentWindow &&
    liveRecipe &&
    ['changed', 'ready'].includes(data.type)
  ) {
    if (data.recipe !== liveRecipe) {
      post(example, 'recipe', { id: liveRecipe })
      return
    }
    clearTimeout(timer)
    label.textContent = label.dataset.state
    status.textContent = status.dataset.ready
    if (example.getBoundingClientRect().top > innerHeight * 0.9)
      example.scrollIntoView({ block: 'center', behavior: motion.matches ? 'instant' : 'smooth' })
  }
})
motion.addEventListener('change', () => {
  if (motion.matches) {
    stopped = true
    display(islandPause, true)
    post(cover, 'pause')
  }
})
