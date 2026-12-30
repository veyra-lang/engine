// The model, the sounds and the shop pictures. Node reads them from the files
// folder. A page build swaps this module for the one written by pack.mjs.
import { readFileSync } from 'node:fs'
const folder = new URL('files/', import.meta.url)
const load = path => readFileSync(new URL(path, folder))
const two = n => String(n).padStart(2, '0')

export const file = path => new Uint8Array(load(path))
export const portrait = (type, n) =>
  'data:image/webp;base64,' + load('portraits/' + type + '-' + two(n) + '.webp').toString('base64')
