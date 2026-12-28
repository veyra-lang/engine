const input = document.getElementById('find')
if (input) {
  const items = Array.from(document.querySelectorAll('.topic'), el => ({
    el,
    words: (el.textContent + ' ' + el.dataset.index).toLowerCase(),
  }))
  function filter() {
    const terms = input.value.toLowerCase().trim().split(/\s+/)
    let visible = 0
    for (const { el, words } of items) {
      el.hidden = !terms.every(word => words.includes(word))
      if (!el.hidden) visible++
    }
    for (const section of document.querySelectorAll('.topic-group'))
      section.hidden = !section.querySelector('.topic:not([hidden])')
    document.getElementById('nothing').hidden = visible > 0
    document.getElementById('matches').value = visible + (visible === 1 ? ' guide' : ' guides')
  }
  input.addEventListener('input', filter)
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') document.querySelector('.topic:not([hidden])')?.focus()
  })
  document.getElementById('reset-filter').onclick = () => {
    input.value = ''
    filter()
    input.focus()
  }
  filter()
}
for (const button of document.querySelectorAll('button.copy')) {
  const idle = button.textContent
  let timer
  button.onclick = async () => {
    const source = button.closest('.task,.snippet').querySelector('.task p,pre code')
    clearTimeout(timer)
    try {
      await navigator.clipboard.writeText(source.textContent)
      button.textContent = 'Copied'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(source)
      const selection = getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      button.textContent = 'Text selected'
    }
    timer = setTimeout(() => {
      button.textContent = idle
    }, 1700)
  }
}
