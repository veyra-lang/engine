// Check references under the Pages project prefix and inspect the shipped
// asset bytes. URL fragments starting a player are handled by that app.
import { parse } from 'parse5'
import { readFileSync as read, existsSync, lstatSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { github, host } from '../web/site/shell.mjs'
import { checkGameProjects } from './game-projects.mjs'
import { recipes } from '../web/island/recipes.mjs'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const issues = new Set()
const ids = new Map()
const refs = []
const base = new URL(host)
const files = new Set()
function visit(dir) {
  for (const name of readdirSync(dir).sort()) {
    const path = dir + '/' + name
    const info = lstatSync(path)
    if (info.isDirectory()) visit(path)
    else {
      assert(info.isFile() && !info.isSymbolicLink(), 'Invalid site file ' + path)
      const file = path.slice(5)
      files.add(file)
      if (
        !/^(?:wheel|character)\/project\.zip$/.test(file) &&
        !/^(?:\.nojekyll|LICENSE\.txt|sitemap\.xml|index\.html|(?:assets|guide|techniques|island|hedgehog|lighting|wheel|character|murmuration|studio|compare)\/[-A-Za-z0-9._/]+\.(?:js|html|txt|css|mp4|svg|webp|png|jpg|woff2|json|vey))$/.test(
          file,
        )
      )
        issues.add('Unexpected output ' + file)
      assert(info.size < 25 * 1024 * 1024, 'Check page weight ' + path)
    }
  }
}
function target(file, url) {
  if (!url || url === '#' || /^(data:|blob:|mailto:)/.test(url)) return
  const parsed = new URL(url, new URL(file, base))
  if (!['http:', 'https:'].includes(parsed.protocol)) issues.add(file + ' invalid target ' + url)
  if (
    parsed.href.startsWith(github + '/blob/main/') ||
    parsed.href.startsWith(github + '/tree/main/')
  ) {
    const source = decodeURIComponent(
      parsed.pathname.replace(/^\/veyra-lang\/engine\/(?:blob|tree)\/main\//, ''),
    )
    if (!existsSync(source)) issues.add(file + ' missing repository source ' + source)
  }
  if (parsed.origin !== base.origin || parsed.pathname.startsWith('/veyra/')) return
  if (!parsed.pathname.startsWith(base.pathname)) {
    issues.add(file + ' leaves the project path ' + url)
    return
  }
  let name = decodeURIComponent(parsed.pathname.slice(base.pathname.length))
  if (!name || name.endsWith('/')) name += 'index.html'
  if (!files.has(name)) {
    issues.add(file + ' missing ' + name)
    return
  }
  const fragment = decodeURIComponent(parsed.hash.slice(1))
  if (
    fragment &&
    ids.has(name) &&
    !ids.get(name).has(fragment) &&
    !(name === 'techniques/index.html' && ids.get(name).has('item-' + fragment)) &&
    !/^(?:studio|wheel|character|murmuration|island|lighting)\//.test(name)
  )
    issues.add(file + ' missing anchor ' + name + '#' + fragment)
}
function inspect(file) {
  const html = read('docs/' + file, 'utf8')
  const page = parse(html)
  const anchors = new Set()
  ids.set(file, anchors)
  let policy = ''
  let lang = ''
  function walk(node) {
    const attrs = Object.fromEntries((node.attrs || []).map(a => [a.name, a.value]))
    if (node.tagName === 'html') lang = attrs.lang
    if (attrs.id) {
      if (anchors.has(attrs.id)) issues.add(file + ' duplicate id ' + attrs.id)
      anchors.add(attrs.id)
    }
    for (const key of ['href', 'src', 'poster', 'data-url', 'data-live', 'data-clip'])
      if (attrs[key]) refs.push([file, attrs[key]])
    if (attrs['http-equiv']?.toLowerCase() === 'content-security-policy') policy = attrs.content
    if (
      node.tagName === 'script' &&
      !attrs.src &&
      !['text/plain', 'application/json'].includes(attrs.type)
    ) {
      const text = node.childNodes.map(n => n.value).join('')
      const hash = createHash('sha256').update(text).digest('base64')
      if (!policy.includes("'sha256-" + hash + "'"))
        issues.add(file + ' inline script hash mismatch')
    }
    for (const child of node.childNodes || []) walk(child)
  }
  walk(page)
  if (!lang) issues.add(file + ' missing language')
  if (!policy.includes("default-src 'none'") || policy.includes("'unsafe-eval'"))
    issues.add(file + ' script policy')
  if (/^(?:wheel|lighting|island|character|murmuration)\//.test(file)) {
    if (/copy (?:AI |agent )?(?:prompt|task)|prompt for an agent|ask an agent/i.test(html))
      issues.add(file + ' authoring controls inside player')
    if (/\b(?:THREE\.WebGLRenderer|THREE\.Scene|three\.module\.js)\b/.test(html))
      issues.add(file + ' unexpected renderer')
  }
}
export function checkSite() {
  visit('docs')
  checkGameProjects()
  for (const file of files) {
    if (file.endsWith('.html')) inspect(file)
    else if (file.endsWith('.css'))
      for (const match of read('docs/' + file, 'utf8').matchAll(/url\((['"]?)([^'")]+)\1\)/g))
        refs.push([file, match[2]])
  }
  for (const match of read('docs/sitemap.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g))
    refs.push(['sitemap.xml', match[1]])
  for (const ref of refs) target(...ref)
  const info = JSON.parse(read('docs/studio/offline-files.json'))
  for (const { name, bytes, sha256 } of info.files) {
    assert.equal(posix.basename(name), name)
    const body = read('docs/studio/' + name)
    assert.equal(body.length, bytes, name)
    assert.equal(sha(body), sha256, name)
  }
  assert.equal(
    info.bytes,
    info.files.reduce((n, f) => n + f.bytes, 0),
  )
  assert.equal(info.revision, sha(JSON.stringify([info.version, info.files])))
  assert.equal(
    sha(read('docs/compare/observations.json')),
    sha(read('research/physics/observations.json')),
  )
  for (const row of recipes)
    assert.ok(read('docs/index.html', 'utf8').includes('data-lesson="' + row.id + '"'))
  if (issues.size) throw Error([...issues].sort().join('\n'))
  console.log(
    files.size,
    'site files,',
    ids.size,
    'pages,',
    refs.length,
    'references and',
    info.files.length,
    'offline assets verified',
  )
  return [...files].sort()
}
if (process.argv[1] === fileURLToPath(import.meta.url)) checkSite()
