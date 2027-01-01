import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, dirname } from 'node:path'
import assert from 'node:assert/strict'

export const rev = '29903ab594e6c569e41ec1bf683aff23a5356116'
export const hashes = {
  'ufbx.c': 'fec0fc4fc19b5448bda73107a55ad3a64f84a05db87137f00d1cb06e77216f97',
  'ufbx.h': '8143498efaf5d79b78366e1c5017cf6a43302b0d3f80837d051530571ba9ce65',
  LICENSE: '0dd48ebadf52273c736256325c8f078c03c8bb4facee22a4122de0ad3f615391',
}

const digest = data => createHash('sha256').update(data).digest('hex')
export async function pinned(path, remote, expected, fetchMissing) {
  if (!existsSync(path)) {
    if (!fetchMissing) throw Error('Missing ' + remote + '. Run the command once with --fetch.')
    const response = await fetch(
      'https://raw.githubusercontent.com/ufbx/ufbx/' + rev + '/' + remote,
    )
    if (!response.ok) throw Error(remote + ' HTTP ' + response.status)
    const bytes = new Uint8Array(await response.arrayBuffer())
    assert.equal(digest(bytes), expected, remote)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, bytes, { flag: 'wx' })
  }
  const data = readFileSync(path)
  assert.equal(digest(data), expected, remote)
  return data
}
export async function sources(root, fetchMissing) {
  for (const [name, hash] of Object.entries(hashes))
    await pinned(resolve(root, name), name, hash, fetchMissing)
}
