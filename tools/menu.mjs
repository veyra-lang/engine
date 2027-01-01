import { bundleGame } from '@veyra-lang/engine/cli'
import { Simulation } from '@veyra-lang/engine/app'
import { iconLicense } from '@veyra-lang/engine/ui'
import { standalone } from './standalone.mjs'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const source = 'examples/menu/'
const { game, html, wasm } = await bundleGame('examples/dispatch')
// Use the compiled game's own initial data for the editor preview. Its
// models and camera are the same ones used by the downloaded game.
const sim = new Simulation(game.project, wasm, { fuel: game.fuel })
const arrays = {}
for (const key of [
  'nvCost',
  'ec_rover.from',
  'ec_rover.cell',
  'ec_rover.since',
  'ec_rover.direction',
  'ec_parcel.cell',
  'ec_parcel.picked',
])
  arrays[key] = Array.from(sim.vm.arrays[key])
const board = {
  vm: { arrays },
  state: { place: sim.state.place, route: sim.state.route },
  result: sim.result,
}
const player = await build({
  entryPoints: [source + 'player.mjs'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  minify: true,
  legalComments: 'none',
  charset: 'utf8',
})
const code = player.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const digest = createHash('sha256').update(code).digest('base64')
const notices = [
  readFileSync('LICENSE', 'utf8'),
  iconLicense,
  readFileSync('vendor/veyra/compiler/UNICODE-LICENSE.txt', 'utf8'),
].join('\n\n')
const packaged = html
  .replace('<html lang="en">', '<html lang="ru">')
  .replace("script-src 'wasm-unsafe-eval'", "script-src 'wasm-unsafe-eval' 'sha256-" + digest + "'")
  .replace(
    '</head>',
    () =>
      '<meta name="veyra-menu" content="__VEYRA_START_MENU__">\n<template>' +
      notices +
      '</template>\n<script>' +
      code +
      '</script>\n</head>',
  )
if (packaged.split('__VEYRA_START_MENU__').length !== 2) throw Error('Invalid menu slot.')
await standalone(source, process.argv[2] ?? '.tmp/menu.html', {
  notice: iconLicense,
  define: {
    __START__: JSON.stringify(board),
    __GAME__: JSON.stringify(Buffer.from(packaged).toString('base64')),
  },
})
