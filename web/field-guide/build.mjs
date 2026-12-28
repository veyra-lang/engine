import { file } from '../site/base.mjs'
import { shell, context, esc, safeJson, src } from '../site/shell.mjs'
import { catalogue } from './catalog.mjs'

export function fieldGuide() {
  const page=context('techniques')
  const {base}=page
  const topics=catalogue(page)
  const groups=new Map(topics.map(item=>[item.section,item.group]))
  const pairs=topics.filter(row=>row.details).length
  const title='Game reference'
  const description='Find a game development technique, try it on a scene and see which costs to check.'
  const filters=[
    ['all','All topics'],
    ['pair','Before and after'],
    ['scene','Related scenes'],
    ['guide','Guides and code'],
    ['read','Theory']
  ]
  const grouped=[...groups].map(([key,name])=>{
    const rows=topics.filter(a=>a.section===key)
    return `<section data-group="${key}"><h3>${esc(name)}</h3>
      ${rows.map(a=>`<a href="#${a.id}" id="item-${a.id}" data-key="${a.id}">${esc(a.name)}${a.details?`<span title="${filters[1][1]}" aria-label="${filters[1][1]}" class="split-dot"></span>`:''}</a>`).join('')}
    </section>`
  }).join('')
  const names = new Map(topics.map(topic => [topic.id, topic.name]))
  const entries = topics.map(a=>`<section><h2 id="${a.id}">${esc(a.name)}</h2><p>${esc(a.meaning)}</p><p>${esc(a.example)}</p><p>${esc(a.hint)}</p><details><summary>Ask an agent</summary><p>${esc(a.prompt)}</p></details>${a.link.path?`<a href="${esc(a.link.path)}">${esc(a.link.title)}</a> · `:''}${a.related.map(key => `<a href="#${key}">${esc(names.get(key))}</a>`).join(' · ')}</section>`).join('')
  const body=`<div class="rail book">
    <div class="title-line">
      <h1>${title}</h1>
      <p>${topics.length} topics <span>·</span> ${pairs} visual comparisons</p>
    </div>
    <div class="browser">
      <aside class="navpane">
        <div class="filters">
          <div class="input"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15.5 15.5L22 22"/></svg><input id="query" type="search" aria-label="Find a term" placeholder="Find light, LOD, camera…" autocomplete="off"></div>
          <div class="selects">
            <select id="group" aria-label="Subject"><option value="">All sections</option>${[...groups].map(([key,name])=>`<option value="${key}">${esc(name)}</option>`).join('')}</select>
            <select id="filter" aria-label="Example type">${filters.map(([k,text])=>`<option value="${k}">${esc(text)}</option>`).join('')}</select>
          </div>
          <div class="total"><output id="found" for="query group filter">${topics.length} / ${topics.length}</output><button type="button" id="reset">Clear filters</button><button type="button" id="browse" aria-controls="entries" aria-expanded="false">Browse</button></div>
        </div>
        <nav id="entries" aria-label="Topics">${grouped}</nav>
      </aside>
      <div class="empty" hidden><h2>No matching topic</h2><p>Try a shorter name such as AO, a different spelling or fewer filters.</p><button id="empty-reset" class="btn">Show all topics</button></div>
      <article id="topic" aria-labelledby="selected">
        <div class="topic-name"><p id="kicker" class="eyebrow"></p>
        <button id="share" type="button" data-label="Copy link" data-done="Copied">Copy link</button></div>
        <h2 tabindex="-1" id="selected"></h2>
        <p id="meaning"></p>
        <figure id="pair" hidden>
          <div class="images">
            <img id="with" width="1200" height="760" alt="Effect at full strength">
            <img id="without" width="1200" height="760" alt="Effect switched off">
            <span class="before">Without</span>
            <span class="after">With</span>
            <span class="split" aria-hidden="true"><b></b></span>
            <input id="divider" aria-label="Reveal the image without the effect" min="0" max="100" type="range" value="50">
          </div>
          <figcaption><div role="group" aria-label="Image mode">
             <button data-pos="100">Before</button><button data-pos="50">Compare</button><button data-pos="0">After</button>
          </div><span>Same camera and time · 0.50 s</span></figcaption>
        </figure>
        <img id="scene" alt="" hidden>
        <div id="actions"><a class="btn" id="launch"></a><a id="diff" hidden>Amplify the difference</a></div>
        <div class="practice">
          <h3>Try it</h3><p id="example"></p>
          <details id="agent">
            <summary>Ask an agent</summary>
            <p id="instruction"></p>
            <button type="button" id="copy-instruction" aria-live="polite">Copy prompt</button>
          </details>
        </div>
        <div id="cost"><h3>What to check</h3><p id="advice"></p></div>
        <dl id="effect" hidden>
          <div><dt>When it runs</dt><dd id="method"></dd></div>
          <div><dt>Frame cost</dt><dd id="budget"></dd></div>
          <div><dt>Limits</dt><dd id="scope"></dd></div>
        </dl>
        <div id="related"><span>Related topics</span><span id="topics"></span></div>
        <div class="neighbors"><a id="prev"></a><a id="next"></a></div>
      </article>
    </div>
    <noscript><style>.browser{display:none}</style>${entries}</noscript>
  </div>
  <script type="application/json" id="tech-data">${safeJson({base,topics,types:Object.fromEntries(filters)})}</script>`
  file('assets/guide.js',src('field-guide/client.mjs'))
  shell(page,{heading:title,description,body,css:src('field-guide/style.css'),scripts:`<script defer src="${base}assets/guide.js"></script>`,cover:'honey.webp'})
  file('techniques/index.json',JSON.stringify({topics},null,2)+'\n')
}
