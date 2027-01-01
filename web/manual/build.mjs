import { readFileSync as read, existsSync } from 'node:fs'
import { Marked, Renderer } from 'marked'
import { file } from '../site/base.mjs'
import { shell, context, esc, github, host, src } from '../site/shell.mjs'
import { tracks, chapters, companion, aliases } from './catalog.mjs'
import { jumpChart } from '../site/orchard.mjs'
import { highlight, veyraCode } from '../lab/highlight.mjs'
import { prompts } from '../lighting/prompts.mjs'
import { islandPrompts } from '../island/prompts.mjs'
import { pilotPrompts } from '../character/prompts.mjs'

const slug = s =>
  s
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const css = () => src('manual/site.css') + src('site/term-help.css')
const scripts =
  '<script src="../assets/manual.js" defer></script><script src="../assets/help.js" defer></script>'
const arrow = '<span aria-hidden="true">↗</span>'
const headingLink = (label, path) =>
  '<a href="' + esc(path) + '">' + esc(label) + ' ' + arrow + '</a>'

function activity(label, prompt) {
  if (
    typeof label !== 'string' ||
    !label.trim() ||
    typeof prompt !== 'string' ||
    prompt.trim().length < 21
  )
    throw Error('A manual task needs a label and a complete request.')
  return `<details class="task">
    <summary>Ask an agent <span>· ${esc(label)}</span></summary>
    <div><p>${prompt}</p><button class="copy" type="button" aria-live="polite">Copy prompt</button></div>
  </details>`
}
const extra = {
  island: islandPrompts.map(x => [x.name, x.text]),
  character: Object.entries(pilotPrompts).map(([id, p]) => [
    {
      pilot: 'Fit a costume',
      motion: 'Set glide speed',
      camera: 'Follow the pilot',
      route: 'Use Orchard',
      code: 'Raise the jump',
    }[id],
    p.text,
  ]),
  lighting: Object.entries(prompts).map(([id, text]) => [
    id[0].toUpperCase() + id.slice(1),
    text,
    id,
  ]),
}
function examples(id) {
  if (!extra[id]) return ''
  return `<section class="task-index"><h2 id="more-tasks">Other changes to try</h2>${extra[id]
    .map(
      ([label, prompt, key]) =>
        `<div>${activity(label, esc(prompt))}${key ? headingLink('View effect', '../techniques/#' + key) : ''}</div>`,
    )
    .join('')}</section>`
}
function toc(chapter) {
  return tracks
    .map(
      ([title, items]) =>
        `<section><h3>${esc(title)}</h3>${items
          .map(
            ([id, label]) =>
              `<a ${id === chapter ? 'aria-current="page" ' : ''}href="${id}.html">${esc(label)}</a>`,
          )
          .join('')}</section>`,
    )
    .join('')
}
function link(path) {
  if (path.startsWith(host)) return '../' + path.slice(host.length)
  if (/^[a-z0-9-]+\.md(#.*)?$/.test(path)) {
    const id = path.split('.')[0]
    if (!chapters.some(item => item.id === id)) throw Error('Missing manual ' + path)
    return path.replace(/\.md([#]|$)/, '.html$1')
  }
  if (['verified-ports.json', 'verified-native-ports.json', 'verified-compiler.json'].includes(path)) return path
  if (path.startsWith('../')) {
    if (!existsSync('manual/' + path.split('#')[0])) throw Error('Missing source file ' + path)
    return github + '/blob/main/' + path.slice(3)
  }
  if (path.startsWith('https://') || path.startsWith('#')) return path
  throw Error('Unexpected chapter URL ' + path)
}
function article(c, i) {
  const sections = []
  const raw = read('manual/' + c.id + '.md', 'utf8')
  const heading = raw.split('\n')[0].replace(/^# /, '')
  const renderer = new Renderer()
  let agentTitle = ''
  const anchors = new Set()
  renderer.heading = function ({ text, tokens, depth }) {
    if (depth === 1) return ''
    if (depth === 2 && text.endsWith(' with an agent')) {
      agentTitle = text.replace(/ with an agent$/, '')
      return ''
    }
    const key = slug(text),
      content = this.parser.parseInline(tokens)
    if (anchors.has(key) || !key) throw Error(c.id + ' duplicate anchor ' + text)
    anchors.add(key)
    if (depth === 2) sections.push([key, text.replace(/[`*]/g, '')])
    return `<h${depth} id="${key}">${content}</h${depth}>`
  }
  renderer.link = function (token) {
    return Renderer.prototype.link.call(this, { ...token, href: link(token.href) })
  }
  renderer.table = function (token) {
    return (
      '<div class="scroll" role="region" aria-label="Table" tabindex="0">' +
      Renderer.prototype.table.call(this, token) +
      '</div>'
    )
  }
  renderer.blockquote = function (token) {
    if (!agentTitle) return Renderer.prototype.blockquote.call(this, token)
    const current = agentTitle
    agentTitle = ''
    return activity(
      current,
      this.parser
        .parse(token.tokens)
        .trim()
        .replace(/^<p>|<\/p>$/g, ''),
    )
  }
  renderer.code = function ({ text, lang }) {
    const type = lang || 'text'
    const terminal = /^(?:sh|shell|bash|powershell)$/i.test(type)
    const label = terminal
      ? type === 'powershell'
        ? 'PowerShell commands'
        : 'Terminal commands'
      : type
    return `<div class="snippet"><div class="snip-head"><span>${esc(label)}</span><button aria-live="polite" type="button" class="copy">Copy code</button></div>
      <pre tabindex="0"><code>${type === 'veyra' ? veyraCode(text) : terminal ? esc(text) : highlight(text)}</code></pre></div>`
  }
  let authored = new Marked({ renderer, gfm: true }).parse(raw)
  if (agentTitle) throw Error('Missing task for ' + c.id)
  if (companion[c.id]) {
    if (!Array.isArray(companion[c.id]) || companion[c.id].length !== 2)
      throw Error('Invalid task in ' + c.id)
    const [label, prompt] = companion[c.id]
    authored = authored.replace('</p>', () => '</p>' + activity(label, esc(prompt)))
  }
  if (!authored.includes('class="task"')) throw Error('Missing task in ' + c.id)
  const jump = ['agents', 'playtesting'].includes(c.id)
  if (jump) authored = authored.replace('</p>', () => '</p>' + jumpChart('../'))
  const listing = sections.map(([key, name]) => `<a href="#${key}">${esc(name)}</a>`).join('')
  const end = chapters[i + 1] ?? chapters[0]
  const nav = `<nav class="sections" aria-label="Manual chapters"><a class="overview" href="index.html">Engine manual</a>${toc(c.id)}</nav>`
  const game = c.id === 'wheel' || c.id === 'character'
  const source = game
    ? github + '/tree/main/web/' + c.id
    : github + '/blob/main/manual/' + c.id + '.md'
  const actions = c.launch
    ? `<a class="btn" href="../${esc(c.launch)}">Open ${esc(c.id === 'offscreen' ? 'Murmuration' : c.cover ? heading : 'Studio')} ${arrow}</a>`
    : ''
  const body = `<div class="rail article-layout">${nav}
   <article class="prose">
    <div class="section-label"><a href="index.html">Manual</a> / ${esc(c.section)}</div>
    <h1>${esc(heading)}</h1>
    <div class="chapter-actions">${actions}${headingLink(game ? 'Game source' : 'View source', source)}</div>
    ${c.cover ? `<img class="chapter-image${game ? ' game-cover' : ''}" alt="" width="1280" height="${game ? 720 : 800}" src="../assets/${c.cover}">` : ''}
    <details class="compact outline"><summary>On this page</summary>${listing}</details>
    ${authored}${examples(c.id)}
    <div class="next-article">${headingLink('Next · ' + end.title, end.id + '.html')}</div>
   </article>
   <aside class="outline"><h3>On this page</h3>${listing}${extra[c.id] ? '<a href="#more-tasks">Other changes to try</a>' : ''}</aside>
   </div>`
  shell(context('guide', c.id + '.html'), {
    body,
    heading,
    description: c.summary,
    css: css() + (jump ? src('site/jump.css') : ''),
    scripts: scripts + (jump ? '<script defer src="../assets/jump.js"></script>' : ''),
    cover: c.cover || 'cala.jpg',
  })
  return [c.id, aliases[c.id], ...sections.map(([, text]) => text)].join(' ')
}
export function manual() {
  file('assets/manual.js', src('manual/manual.mjs'))
  file('assets/jump.js', src('site/jump.mjs'))
  file('guide/verified-ports.json', read('manual/verified-ports.json'))
  if (existsSync('manual/verified-compiler.json'))
    file('guide/verified-compiler.json', read('manual/verified-compiler.json'))
  if (existsSync('manual/verified-native-ports.json'))
    file('guide/verified-native-ports.json', read('manual/verified-native-ports.json'))
  const search = new Map(chapters.map((c, i) => [c.id, article(c, i)]))
  const groups = tracks
    .map(
      ([label, rows]) => `<section class="topic-group"><h2>${esc(label)}</h2>
   <div>${rows
     .map(
       ([
         id,
         title,
         summary,
       ]) => `<a class="topic" href="${id}.html" data-index="${esc(search.get(id))}">
   <h3>${esc(title)} ${arrow}</h3><p>${esc(summary)}</p></a>`,
     )
     .join('')}</div></section>`,
    )
    .join('')
  const body = `<div class="rail manual">
    <p class="eyebrow">Veyra Engine · Manual</p>
    <h1>Make a game</h1>
    <div class="opening"><img alt="A courier flies over the mountains on a postage stamp" src="../assets/character.jpg" width="1280" height="720">
      <div><h2>Fly the Stamp Rally</h2>
       <p>Start with a short glide through the orchard. Over 50 deliveries you’ll learn to ride springs, fold your wing and land in a crosswind.</p>
       <div><a class="btn light" href="../character/?campaign=1">Play Kite Post</a><a href="character.html">Build the flight</a></div>
      </div>
    </div>
    <div class="filter"><label for="find">Find a guide</label>
      <input id="find" type="search" autocapitalize="off" placeholder="Try a jump, lighting or a mobile build">
      <output for="find" id="matches">${chapters.length} guides</output>
    </div>
    <p hidden id="nothing">Try a shorter word or <button id="reset-filter">show every guide</button>.</p>
    ${groups}
    <div class="lookup"><h2>Looking for one effect?</h2>
      <p>Compare the same frame with and without ${headingLink('contact shading', '../techniques/#occlusion')}, explore ${headingLink('camera collision', '../techniques/#spring-arm')} or ${headingLink('look up a term', '../techniques/')}.</p>
    </div>
  </div>`
  shell(context('guide'), {
    heading: 'Engine manual',
    description: 'Build a game, test a change and export a working project.',
    body,
    css: css(),
    scripts,
    cover: 'character.jpg',
  })
  console.log('Engine manual · ' + chapters.length + ' guides')
}
