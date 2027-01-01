// Optional examples and verified outputs use one measured record per
// project. The HTML is also usable when rebuilt without downloadable ZIPs.
export function ports({ data, by, fmt, table, link, esc }) {
  const { native, mobile } = data.measurements
  const details = mobile.resize
  const percent = n => fmt(n * 100, 1) + '%'
  const endpoint = (ok, file, text) =>
    ok ? '<a class="primary" href="' + file + '">' + text + ' ↓</a>' : ''
  by('downloads').innerHTML =
    endpoint(data.native, 'Veyra-Native.zip', 'Настольные игры') +
    endpoint(data.mobile, 'Veyra-Mobile.zip', 'Мобильные проекты')
  const demos = {
    compare: {
      title: 'Сколько места занимает игра',
      copy: 'Один и тот же финал Orchard Run на симуляторе iPhone 17. Вместо пустых полос камера показывает больше сцены по вертикали. Используется прежний объём буферов. На изображениях показаны исходные пропорции.',
      photos: [
        ['ios-original', 'До · ' + percent(details.before) + ' высоты'],
        ['ios-phone', 'После · ' + percent(details.after) + ' высоты'],
      ],
    },
    ipad: {
      title: 'От телефона до планшета',
      copy: 'Положение и размеры кнопок рассчитаны для каждого экрана. Тест проверяет, что кнопки целиком помещаются в безопасной области, не пересекаются и не закрывают центр игры.',
      photos: [
        ['ios-small', 'iPhone SE · симулятор'],
        ['ios-tablet', 'iPad mini · симулятор'],
      ],
    },
    android: {
      title: 'Поворот экрана Android',
      copy: 'При смене ориентации используется тот же набор кнопок. Проверены 18 раскладок для шести игр. Кадры получены в Robolectric на модели Android 15 с нативной библиотекой для Mac. На первом кадре показана победа, на втором — новая игра.',
      photos: [
        ['android-upright', '390 × 844'],
        ['android-wide', '844 × 390'],
      ],
    },
  }
  function switchDemo(key) {
    for (const b of document.querySelectorAll('[data-mobile]'))
      b.setAttribute('aria-pressed', String(b.dataset.mobile === key))
    const d = demos[key]
    by('demoTitle').textContent = d.title
    by('demoDescription').textContent = d.copy
    by('demonstration').className = key
    by('demonstration').innerHTML = d.photos
      .map(
        ([id, title]) =>
          '<figure><img src="data:image/png;base64,' +
          data.screens[id] +
          '" alt="Orchard Run · ' +
          esc(title) +
          '"><figcaption>' +
          esc(title) +
          '</figcaption></figure>',
      )
      .join('')
  }
  for (const b of document.querySelectorAll('[data-mobile]'))
    b.onclick = () => switchDemo(b.dataset.mobile)
  switchDemo('compare')
  function grid(id, head, rows, key) {
    by(id).innerHTML =
      table(head, rows) +
      '<div class="links">' +
      link('research/scale/' + key + '.json', 'Исходные данные') +
      '</div>'
  }
  grid(
    'osTable',
    ['Среда', 'Игр', 'Что выполнили', 'Результат'],
    [
      [
        'macOS ARM64',
        native.results.length,
        'Проверка состояния игры в приложении',
        'Все повторы пройдены',
      ],
      ...native.results[0].verified.map(v => [
        esc(v.description),
        native.results.filter(x => x.verified.some(y => y.description === v.description)).length,
        'Повтор и проверка PNG на шаге 30',
        'Совпали с эталоном C',
      ]),
      ['Windows ARM64', native.results.length, 'Сборка и чтение PE32+', 'Запуск не подтверждён'],
    ],
    'native',
  )
  grid(
    'iosTable',
    [
      'Симулятор',
      'Нативные повторы',
      'Открылось в WebKit',
      'Поле Orchard, пт',
      'Доля высоты',
      'ОС',
    ],
    mobile.devices.map(d => {
      const t = d.native.find(s => s.name === 'orchard').viewport
      return [
        esc(d.name),
        d.native.filter(v => v.match).length + ' из ' + d.native.length,
        d.web.filter(v => v.wasm && !v.error).length + ' из ' + d.web.length,
        fmt(Math.round(t.frameWidth)) + ' × ' + fmt(Math.round(t.frameHeight)),
        percent(t.visible),
        esc(d.os),
      ]
    }),
    'mobile',
  )
  grid(
    'androidTable',
    [
      'Игра',
      'APK с JNI, КиБ',
      'APK с WebView, КиБ',
      'Библиотек',
      'Шаг победы',
      'Кадр C',
      'Раскладок',
    ],
    mobile.results.map(s => {
      const { native, web } = s.android
      return [
        esc(s.id),
        fmt(native.bytes / 1024, 1),
        fmt(web.bytes / 1024, 1),
        native.libraries.length,
        fmt(native.activity.game.tick),
        esc(native.activity.game.frame),
        native.activity.layouts,
      ]
    }),
    'mobile',
  )
}
