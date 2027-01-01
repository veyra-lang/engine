import { standalone } from './standalone.mjs'
await standalone('examples/beacon/', process.argv[2] ?? '.tmp/beacon.html')
