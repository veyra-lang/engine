import { bundleGame } from '@veyra-lang/engine/cli'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
const { html, size } = await bundleGame('examples/dispatch')
const path = resolve(process.argv[2] ?? '.tmp/dispatch.html')
mkdirSync(dirname(path), { recursive: true })
writeFileSync(path, html.replace('<html lang="en">', '<html lang="ru">'))
console.log(size)
