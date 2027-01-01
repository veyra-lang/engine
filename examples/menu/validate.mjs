import { inspectMenu, menuRoute } from '@veyra-lang/engine/ui'
import { actions, effects } from './default.mjs'
export function dispatchMenu(source, { draft = false } = {}) {
  const menu = inspectMenu(source)
  const seen = new Set()
  for (const page of menu.pages)
    for (const item of page.items) {
      if (item.type === 'button') {
        if (!Object.hasOwn(actions, item.action) && !item.action.startsWith('page:'))
          throw RangeError('Выберите доступное действие.')
      } else if (item.type === 'switch' || item.type === 'range') {
        if (!Object.hasOwn(effects[item.type], item.action))
          throw RangeError('Выберите параметр игры.')
        if (seen.has(item.action)) throw RangeError('Каждую настройку можно добавить один раз.')
        seen.add(item.action)
        if (item.type === 'range' && item.min < 25) throw RangeError('Минимальная скорость — 25%.')
      }
    }
  if (!draft && !menuRoute(menu, ['play', 'demo']))
    throw RangeError('Добавьте путь от главной страницы к запуску игры или показу маршрута.')
  return menu
}
