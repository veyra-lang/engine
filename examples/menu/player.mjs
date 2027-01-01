import { mountMenu } from '@veyra-lang/engine/ui'
import { dispatchMenu } from './validate.mjs'

const element = id => document.getElementById(id)
const encoded = document.querySelector('meta[name="veyra-menu"]').content
const config = dispatchMenu(
  JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)))),
)
globalThis.veyraMenu = ({ play, pause, speed, watch, help, view }) => {
  const root = document.body
  const guide = element('guide')
  const back = document.createElement('button')
  back.textContent = 'Меню'
  back.id = 'game-menu'
  back.onclick = () => {
    guide.close()
    open()
  }
  guide.querySelector('.guide-actions').prepend(back)
  const style = document.createElement('style')
  style.textContent =
    '[data-no-bots] #sentries,[data-no-hints] #note,[data-no-hints] #hint{display:none} #guide .guide-actions{flex-wrap:wrap} #game-menu{min-height:42px;padding:8px 12px}'
  document.head.append(style)
  let ui,
    values,
    started = false
  function apply(action, value) {
    if (action === 'hints') root.toggleAttribute('data-no-hints', !value)
    if (action === 'bots') root.toggleAttribute('data-no-bots', !value)
    if (action === 'speed') speed(value)
  }
  for (const p of config.pages)
    for (const item of p.items)
      if (item.type === 'switch' || item.type === 'range') apply(item.action, item.value)
  function close() {
    if (!ui) return
    values = ui.values
    ui.dispose()
    ui = null
    delete root.dataset.capture
    view.parentElement.inert = false
    view.focus({ preventScroll: true })
  }
  function open() {
    if (ui) return
    pause()
    view.parentElement.inert = true
    root.dataset.capture = 'bare'
    ui = mountMenu(root, config, {
      backLabel: 'Назад',
      values,
      restoreFocus: false,
      trapFocus: true,
      onCancel() {
        if (started) close()
      },
      onAction({ action, type, value }) {
        if (type !== 'button') {
          apply(action, value)
          return
        }
        if (action === 'help') {
          help()
          return
        }
        close()
        started = true
        if (action === 'demo') watch()
        else play()
      },
    })
    ui.host.id = 'intro'
  }
  open()
  return {
    open,
    get active() {
      return !!ui
    },
    dispose() {
      close()
      back.remove()
      style.remove()
    },
  }
}
