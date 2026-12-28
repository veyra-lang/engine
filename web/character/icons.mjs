const symbols = {
  pilot: 'M9 10a5 5 0 1 1 6 0 M7 11h10 M5 20v-1a7 5 0 0 1 14 0v1Z M9 7h6',
  face: 'M5 8v7a7 7 0 0 0 14 0V8a7 7 0 0 0-14 0ZM9 11v1m6-1v1m-6 4a5 4 0 0 0 6 0M5 8h14',
  route: 'M4 20V4l5 3 6-3 5 3v14l-5-3-6 3z M9 7v14M15 4v14',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  motion: 'M3 13a9 9 0 0 1 18 0v4h-5a4 4 0 0 0-8 0H3Z M12 13l4-5M6 9l2 2',
  code: 'M7 6l-5 6 5 6M17 6l5 6-5 6M14 4l-4 16',
  play: 'M7 4v16l13-8Z',
  stop: 'M5 5h14v14H5Z',
  menu: 'M5 6h14M5 12h14M5 18h14',
  edit: 'M4 20l5-1L21 7l-4-4L5 15zM13 7l4 4M4 20h15',
  reset: 'M5 9V3m0 6h6M5 9a8 8 0 1 1-.2 6',
  save: 'M4 14v6h16v-6 M12 3v12m-5-5 5 5 5-5',
  open: 'M4 14v6h16v-6M12 15V3m-5 5 5-5 5 5',
  close: 'M5 5l14 14m0-14L5 19',
  back: 'M10 5 3 12l7 7M3 12h18',
  undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6',
  redo: 'M15 5l6 6-6 6M21 11H10a6 6 0 0 0-6 6',
  stamp: 'M4 3h16v18H4Z M8 8h8v8H8Z',
  mail: 'M3 5h18v14H3Z M3 6l9 7 9-7',
  jump: 'M12 18V4M5 11l7-7 7 7M5 21h14',
  low: 'M4 6h16M6 12l6 7 6-7',
  wing: 'm2 14 10-9 10 9-10-2z M8 13l4 6 4-6',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  stampOk: 'M5 12l5 5L20 6',
  eye: 'M2 12S6 5 12 5s10 7 10 7-4 7-10 7-10-7-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  move: 'M12 2v20M2 12h20M12 2l-3 3m3-3 3 3M2 12l3-3m-3 3 3 3m7 7-3-3m3 3 3-3m7-7-3-3m3 3-3 3',
  link: 'M8 6H5v13h14v-3 M11 13l10-10m0 0h-7m7 0v7',
  marker: 'M5 10a7 7 0 0 1 14 0c0 3-3 7-7 11-4-4-7-8-7-11ZM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  target: 'M5 5h5m-5 0v5m14-5h-5m5 0v5M5 19h5m-5 0v-5m14 5h-5m5 0v-5M12 10v4m-2-2h4',
  pen: 'M4 20 9 4l12-1-2 12ZM4 20l10-10M10 4l9 10',
  routeEnd: 'M5 21V3c6 4 9-3 15 1v10c-6-4-9 3-15-1',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  arrow: 'M12 3 4 19l8-5 8 5Z',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3v.1',
}
export function icon(name) {
  return (
    '<svg aria-hidden="true" class="i" viewBox="0 0 24 24" fill="' +
    (['arrow', 'play', 'stop'].includes(name) ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    symbols[name] +
    '"/></svg>'
  )
}
export const mark =
  '<svg aria-hidden="true" class="mark" viewBox="0 0 54 46"><path fill="#f35a32" d="M1 10 52 3 32 41 21 24z"/><path fill="#213e4d" d="M52 3 21 24l-8 14 1-19z"/><path fill="#ffb238" d="m1 10 19 6-6 3zM13 38l9-13 6 9z"/><path fill="#fff5d8" d="M14 19 52 3 21 24z"/></svg>'
