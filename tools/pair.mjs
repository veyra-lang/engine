import { standalone } from './standalone.mjs'
await standalone('examples/pair/', process.argv[2] ?? '.tmp/pair.html')
