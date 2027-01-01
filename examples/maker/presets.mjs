const n = (type, id, values = {}, inputs = {}, x, y) => ({ type, id, values, inputs, x, y })
const color = (id, hex, x, y) => n('color', id, { hex }, {}, x, y)
export const recipes = [
  [
    'Малахит',
    [
      color('deep', '#032f33', 32, 28),
      color('light', '#75edac', 32, 146),
      n('noise', 'mist', { scale: 1.65, detail: 0.42, contrast: 1.17 }, {}, 32, 270),
      n('strata', 'grain', { scale: 8.3, detail: 0.93 }, { source: 'mist' }, 231, 266),
      n('contrast', 'veins', { center: 0.59, width: 0.79 }, { source: 'grain' }, 438, 274),
      n('mix', 'tint', {}, { a: 'deep', b: 'light', mask: 'veins' }, 435, 48),
      n(
        'surface',
        'out',
        { roughness: 0.28, metalness: 0.21, relief: 0.008 },
        { color: 'tint', height: 'mist' },
        662,
        84,
      ),
    ],
  ],
  [
    'Тлеющий камень',
    [
      color('coal', '#27263a', 26, 136),
      color('fire', '#ff4b12', 26, 16),
      n('noise', 'stone', { scale: 2.6, detail: 0.43, contrast: 1.2 }, {}, 25, 316),
      n('contrast', 'burn', { center: 0.63, width: 0.11 }, { source: 'stone' }, 239, 300),
      n('tint', 'hot', {}, { color: 'fire', mask: 'burn' }, 444, 16),
      n('mix', 'draw', {}, { a: 'coal', b: 'fire', mask: 'burn' }, 440, 166),
      n(
        'surface',
        'out',
        { roughness: 0.62, metalness: 0.32, relief: 0.077, glow: 2.8 },
        { color: 'draw', glow: 'hot', height: 'stone' },
        665,
        96,
      ),
    ],
  ],
  [
    'Фарфор',
    [
      color('milk', '#ffffe6', 32, 24),
      color('indigo', '#1343ba', 32, 143),
      n('checks', 'grid', { scale: 12 }, {}, 32, 265),
      n('mix', 'porcelain', {}, { a: 'milk', b: 'indigo', mask: 'grid' }, 275, 97),
      n(
        'surface',
        'out',
        { roughness: 0.15, metalness: 0, relief: 0.006 },
        { color: 'porcelain', height: 'grid' },
        527,
        76,
      ),
    ],
  ],
  [
    'Янтарь',
    [
      color('chestnut', '#9d3224', 24, 20),
      color('sun', '#ffd874', 24, 139),
      n('noise', 'wind', { scale: 1.7, contrast: 0.8 }, {}, 24, 271),
      n('wave', 'curves', { scale: 1.8, slope: 0.38, twist: 1.2 }, { warp: 'wind' }, 235, 135),
      n('rings', 'lines', { scale: 2.6, twist: 0.4 }, { warp: 'curves' }, 237, 273),
      n('edge', 'rim', { power: 2.6 }, {}, 442, 260),
      n('mix', 'paint', {}, { a: 'chestnut', b: 'sun', mask: 'lines' }, 440, 57),
      n('tint', 'warm', {}, { color: 'sun', mask: 'rim' }, 666, 247),
      n(
        'surface',
        'out',
        { roughness: 0.3, metalness: 0.32, glow: 0.7 },
        { color: 'paint', glow: 'warm' },
        666,
        12,
      ),
    ],
  ],
  [
    'С чистого листа',
    [color('blue', '#6b8dff', 55, 97), n('surface', 'out', {}, { color: 'blue' }, 305, 55)],
  ],
].map(([name, nodes]) => ({ name, graph: { version: 1, nodes } }))
