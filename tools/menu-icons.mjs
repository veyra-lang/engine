// Rebuild the small, curated path catalog. Untrusted menu files reference
// an icon id, never an SVG file, URL, data URI or path expression.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const source = resolve(process.argv[2] ?? '.tmp/scale/catalog/node_modules/bootstrap-icons')
const list = {
  Игра: {
    'play-fill': 'Играть старт',
    'pause-fill': 'Пауза',
    'stop-fill': 'Стоп',
    'skip-forward-fill': 'Пропуск',
    repeat: 'Повторить',
    'arrow-counterclockwise': 'Заново',
    'fast-forward-fill': 'Ускорить',
    controller: 'Геймпад',
    joystick: 'Джойстик',
    crosshair: 'Прицел',
    'trophy-fill': 'Кубок победа',
    award: 'Медаль',
    'star-fill': 'Звезда',
    'heart-fill': 'Жизнь сердце',
    gem: 'Кристалл',
    'dice-5-fill': 'Кубик',
  },
  Путь: {
    map: 'Карта',
    compass: 'Компас',
    'signpost-split': 'Маршрут',
    'geo-alt-fill': 'Метка',
    'flag-fill': 'Финиш флаг',
    'house-door-fill': 'Домой',
    'door-open': 'Выход',
    truck: 'Грузовик',
    'car-front-fill': 'Машина',
    bicycle: 'Велосипед',
    'rocket-takeoff': 'Ракета',
    'airplane-fill': 'Самолёт',
    'send-fill': 'Отправить',
    'box-seam': 'Посылка груз',
    'envelope-fill': 'Письмо почта',
    'bag-fill': 'Сумка',
  },
  Панель: {
    'gear-fill': 'Настройки',
    sliders: 'Параметры',
    'question-circle': 'Помощь',
    'info-circle': 'Сведения',
    book: 'Правила',
    list: 'Список',
    'grid-fill': 'Сетка',
    'pencil-fill': 'Редактировать',
    save: 'Сохранить',
    download: 'Скачать',
    upload: 'Загрузить',
    trash: 'Корзина удалить',
    'arrow-left': 'Назад',
    'arrow-right': 'Вперёд',
    'check-lg': 'Готово',
    'x-lg': 'Закрыть',
  },
  Мир: {
    globe2: 'Мир',
    'sun-fill': 'Солнце день',
    'moon-stars-fill': 'Луна ночь',
    'cloud-fill': 'Облако',
    snow: 'Снег',
    fire: 'Огонь',
    'lightning-fill': 'Энергия',
    water: 'Вода',
    'tree-fill': 'Дерево',
    flower1: 'Цветок',
    'bug-fill': 'Жук',
    robot: 'Робот',
    'shield-fill': 'Защита щит',
    'key-fill': 'Ключ',
    'lock-fill': 'Замок',
    'gift-fill': 'Подарок',
  },
  Управление: {
    'volume-up-fill': 'Звук',
    'volume-mute-fill': 'Тишина',
    'music-note-beamed': 'Мелодия',
    headphones: 'Наушники',
    'camera-fill': 'Камера',
    'camera-video-fill': 'Видео',
    'eye-fill': 'Показать',
    'eye-slash-fill': 'Скрыть',
    display: 'Экран',
    'arrows-fullscreen': 'Во весь экран',
    mouse: 'Мышь',
    keyboard: 'Клавиатура',
    phone: 'Телефон',
    speedometer: 'Скорость',
    translate: 'Язык',
    clock: 'Часы',
  },
}
const read = file => readFileSync(resolve(source, file), 'utf8')
const info = JSON.parse(read('package.json'))
assert.equal(info.version, '1.13.1')
const catalog = []
for (const [group, icons] of Object.entries(list))
  for (const [id, name] of Object.entries(icons)) {
    const xml = read('icons/' + id + '.svg')
    assert.match(xml, /viewBox="0 0 16 16"/)
    const paths = []
    const extra = xml
      .replace(/<path\b([^>]+)\/>/g, (_, raw) => {
        const d = /\bd="([^"]+)"/.exec(raw)?.[1]
        assert.match(d, /^[a-zA-Z0-9 .,+-]+$/)
        assert(!/transform=/.test(raw))
        paths.push([d, raw.includes('fill-rule="evenodd"') ? 1 : 0])
        return ''
      })
      .replace(/<\/?svg[^>]*>|\s/g, '')
    assert(!extra && paths.length, 'unexpected shape ' + id)
    catalog.push({ id, name, group, paths })
  }
const license = read('LICENSE').trim()
const result = JSON.stringify({ version: info.version, license, catalog }, null, 2) + '\n'
const out = 'packages/engine/ui/bootstrap-icons.json'
if (process.argv.includes('--check')) assert.equal(readFileSync(out, 'utf8'), result)
else writeFileSync(out, result)
console.log(catalog.length, 'icons', Buffer.byteLength(result), 'bytes')
