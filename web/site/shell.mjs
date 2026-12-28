import { readFileSync as read, readdirSync } from 'node:fs'
import { dirname, relative } from 'node:path/posix'
import { protect } from '../../tools/policy.mjs'
import { file } from './base.mjs'

const source = name => read(name, 'utf8')
export const title = 'Veyra Engine'
export const host = 'https://veyra-lang.github.io/engine/'
export const github = 'https://github.com/veyra-lang/engine'
export const veyra = 'https://veyra-lang.github.io/veyra/'
export const mark = source('brand/mark.svg').replace('<svg ', '<svg aria-hidden="true" focusable="false" ')
export const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"','&quot;')
export const src = name => source('web/' + name)
export const safeJson = value => JSON.stringify(value).replaceAll('<','\\u003c')

export function siteFiles() {
  file('.nojekyll', '')
  file('LICENSE.txt', read('LICENSE'))
  file('assets/sail.svg', mark.replace('currentColor','#fa5222'))
  file('assets/site.css', src('site/site.css'))
  file('assets/site.js', src('site/site.mjs'))
  for (const weight of [500,700,800]) {
    for (const set of ['latin']) {
      const key = 'manrope-' + set + '-' + weight + '-normal.woff2'
      file('assets/' + key, read('node_modules/@fontsource/manrope/files/' + key))
    }
  }
  file('assets/Manrope.txt', read('node_modules/@fontsource/manrope/LICENSE'))
  for (const path of readdirSync('web/covers', {recursive:true})) {
    if (/\.(webp|jpg|json|png|mp4)$/.test(path))
      file('assets/' + path, read('web/covers/' + path))
  }
}

export function context(section, path='') {
  const out=(section ? section + '/' : '') + (path || 'index.html')
  const base=(relative(dirname(out),'.') || '.')+'/'
  return {section,out,base,internal:base,language:'en'}
}

export function shell(ctx, {heading, description, body, css='', scripts='', cls='', frames=false, cover='cala.jpg', footer=true, nav=true}) {
  const {section,out,base,internal,language}=ctx
  const home=section===''
  const navItem=(path,text,active)=>`<a href="${path}"${active?' aria-current="page"':''}>${text}</a>`
  const wordmark=`<a class="wordmark" href="${internal}" aria-label="Veyra Engine">${mark}<span>Veyra${home?'':' <b>Engine</b>'}</span></a>`
  const html=`<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${home?'#075f85':'#f8f6ed'}">
<title>${esc(heading)}${home?'':' · '+title}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${host+out.replace(/index\.html$/,'')}">
<meta property="og:title" content="${esc(heading)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${host}assets/${esc(cover)}">
<link rel="icon" type="image/svg+xml" href="${base}assets/sail.svg">
<link rel="preload" href="${base}assets/manrope-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}assets/site.css">
${css?'<style>'+css+'</style>':''}
<script src="${base}assets/site.js" defer></script>
</head>
<body class="${cls}">
<a href="#main" class="skip">Skip to content</a>
${nav?`<header class="mast">
<div class="rail mastrow">
${wordmark}
<nav id="primary" aria-label="Main navigation">
${navItem(base+'studio/start.html#orchard','Studio',false)}
${navItem(base+'guide/','Manual',section==='guide')}
${navItem(internal+'compare/','Compare',section==='compare')}
${navItem(github,'GitHub',false)}
</nav>
<div class="utilities"><button aria-controls="primary" aria-expanded="false" id="toggle-nav">Menu</button></div>
</div></header>`:''}
<main id="main">${body}</main>
${footer?`<footer><div class="rail foot">
${wordmark}
<nav aria-label="Project links">
<a href="${veyra}">Language</a>
<a href="${veyra}#gallery">Games</a>
<a href="${internal}techniques/">Reference</a>
<a href="${base}guide/ports.html">Export</a>
<a href="${github}/blob/main/CONTRIBUTING.md">Contribute</a>
<a href="${base}LICENSE.txt">MITNC-1.0</a>
</nav>
</div></footer>`:''}
${scripts}
</body>
</html>`
  file(out,protect(html,{localFrames:frames}))
}
