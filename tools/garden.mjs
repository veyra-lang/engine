import { standalone } from './standalone.mjs'
import { readFileSync } from 'node:fs'
await standalone('examples/garden/', process.argv[2] ?? '.tmp/garden.html', {
  notice: readFileSync('node_modules/fflate/LICENSE', 'utf8'),
})
