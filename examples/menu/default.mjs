export const baseMenu = {
  version: 1,
  theme: {
    align: 'left',
    width: 346,
    accent: '#ffbd58',
    surface: '#14263e',
    radius: 23,
    gap: 11,
    shade: 30,
  },
  pages: [
    {
      id: 'home',
      name: 'Главная',
      items: [
        { id: 'tag', type: 'badge', text: 'Смена № 01', icon: 'moon-stars-fill' },
        { id: 'title', type: 'title', text: 'Ночная почта' },
        {
          id: 'line',
          type: 'text',
          text: 'Заберите три посылки и доедьте до зелёного причала. Берегитесь дронов.',
        },
        {
          id: 'play',
          type: 'button',
          text: 'Играть',
          icon: 'play-fill',
          action: 'play',
          variant: 'primary',
        },
        {
          id: 'show',
          type: 'button',
          text: 'Показать маршрут',
          action: 'demo',
          icon: 'signpost-split',
        },
        {
          id: 'settings',
          type: 'button',
          text: 'Настройки',
          action: 'page:options',
          icon: 'sliders',
          variant: 'quiet',
        },
      ],
    },
    {
      id: 'options',
      name: 'Настройки',
      items: [
        { id: 'optionsTitle', type: 'title', text: 'Настройки' },
        {
          id: 'speed',
          type: 'range',
          action: 'speed',
          text: 'Скорость игры',
          min: 25,
          value: 100,
          icon: 'speedometer',
        },
        {
          id: 'hints',
          type: 'switch',
          action: 'hints',
          text: 'Подсказки',
          value: true,
          icon: 'eye-fill',
        },
        {
          id: 'bots',
          type: 'switch',
          action: 'bots',
          text: 'Режимы дронов',
          value: true,
          icon: 'robot',
        },
        {
          id: 'back',
          type: 'button',
          text: 'На главную',
          icon: 'arrow-left',
          variant: 'primary',
          action: 'back',
        },
      ],
    },
  ],
}
export const actions = {
  play: 'Начать игру',
  demo: 'Показать маршрут',
  help: 'Правила игры',
  back: 'Назад',
}
export const effects = {
  switch: { hints: 'Подсказки', bots: 'Режимы дронов' },
  range: { speed: 'Скорость игры' },
}
export const types = {
  title: 'Заголовок',
  badge: 'Метка',
  text: 'Текст',
  button: 'Кнопка',
  switch: 'Переключатель',
  range: 'Ползунок',
  divider: 'Разделитель',
}
