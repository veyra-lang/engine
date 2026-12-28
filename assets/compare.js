const select = key => document.querySelector('[data-' + key + '][aria-pressed=true]').dataset[key]
function update() {
  const topic = select('filter')
  let count = 0
  for (const row of document.querySelectorAll('[data-topic]')) {
    row.hidden = topic !== 'All' && row.dataset.topic !== topic
    if (!row.hidden) count++
  }
  document.querySelector('#showing').textContent = count + (count === 1 ? ' engine' : ' engines')
  const target = select('mode')
  const active = select('case') + '-' + target
  for (const panel of document.querySelectorAll('[data-panel]'))
    panel.hidden = panel.dataset.panel !== active
  document.querySelector('#runtime-note').hidden = target !== 'web'
  document.querySelector('#native-note').hidden = target !== 'native'
}
for (const group of document.querySelectorAll('.picker')) {
  group.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    for (const choice of group.children)
      choice.setAttribute('aria-pressed', String(choice === button))
    update()
  })
}
update()
