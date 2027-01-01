import { standalone } from './standalone.mjs'
await standalone('examples/maker/', process.argv[2] ?? '.tmp/maker.html')
