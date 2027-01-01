import { standalone } from './standalone.mjs'
await standalone('examples/lab/', process.argv[2] ?? '.tmp/lab.html')
