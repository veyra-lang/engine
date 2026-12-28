const get=id=>document.getElementById(id)
const {topics,types,base}=JSON.parse(get('tech-data').textContent)
const search=get('query')
const selector=get('group')
const kind=get('filter')
const list=get('entries')
const reveal=get('browse')
const divider=get('divider')
const article=get('topic')
const unaccent=s=>s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim()
const mobile=matchMedia('(max-width: 760px)')
const terms=new Map()
for(const item of topics){
  item.text=unaccent([item.id,item.en,item.keys,item.group,item.meaning,item.hint,item.example].join(' '))
  item.short=unaccent([item.id,item.en,item.keys].join(' '))
  item.button=get('item-'+item.id)
  terms.set(item.id,item)
}
function showMenu(open) {
  list.hidden=mobile.matches&&!open
  reveal.setAttribute('aria-expanded',String(!list.hidden))
  reveal.textContent=open?('Close list'):('Browse')
}
showMenu(false)
mobile.addEventListener('change',()=>showMenu(false))
reveal.addEventListener('click',()=>showMenu(list.hidden))
function split(percent){
  divider.value=percent
  get('pair').style.setProperty('--pos',percent+'%')
  document.querySelectorAll('[data-pos]').forEach(button=>{
    const on=+button.dataset.pos===50?percent>0&&percent<100:percent===+button.dataset.pos
    button.setAttribute('aria-pressed',String(on))
  })
  document.querySelector('.before').hidden=percent<28
  document.querySelector('.after').hidden=percent>72
  document.querySelector('.split').hidden=percent===100||percent===0
  divider.setAttribute('aria-valuetext',percent+'% without effect')
  if(current?.details){
    const href=current.link.path.replace('split=50','split='+percent)
    get('launch').href=href
    get('diff').href=href+'&diff=1'
  }
}
divider.addEventListener('input',()=>split(+divider.value))
for(const btn of document.querySelectorAll('[data-pos]'))btn.addEventListener('click',()=>split(+btn.dataset.pos))
function link(node,hint,where){
  const button=get(node)
  if(!where){
    button.hidden=true
    button.removeAttribute('href')
    button.textContent=''
    return
  }
  button.hidden=false
  button.textContent=hint
  button.href=where
}
let current
let rows=topics
let copyID
const share=get('share')
const copyInstruction=get('copy-instruction')
let resetInstruction
copyInstruction.addEventListener('click',async()=>{
  const selected=current
  try {
    await navigator.clipboard.writeText(selected.prompt)
    if(current!==selected) return
    clearTimeout(resetInstruction)
    copyInstruction.textContent='Copied'
    resetInstruction=setTimeout(()=>{copyInstruction.textContent='Copy prompt'},1700)
  } catch {
    if(current!==selected) return
    const text=document.createRange()
    text.selectNodeContents(get('instruction'))
    const selection=getSelection()
    selection.removeAllRanges()
    selection.addRange(text)
    copyInstruction.textContent='Selected for copying'
  }
})
function setTopic(item,jump=false){
  if(!item)return
  current?.button.removeAttribute('aria-current')
  current=item
  const {name,button,link:action,id,meaning,hint,details}=item
  button.setAttribute('aria-current','page')
  article.hidden=false
  document.querySelector('.empty').hidden=true
  clearTimeout(copyID)
  share.textContent=share.dataset.label
  document.title=name+' · Veyra Engine'
  get('kicker').textContent=item.group+' · '+types[action.kind]
  get('selected').textContent=name
  get('meaning').textContent=meaning
  get('advice').textContent=hint
  clearTimeout(resetInstruction)
  copyInstruction.textContent='Copy prompt'
  get('example').textContent=item.example
  get('instruction').textContent=item.prompt
  get('agent').open=false
  const shot=get('scene')
  shot.hidden=!action.picture
  if(action.picture){shot.src=base+'assets/'+action.picture;shot.alt=action.title}
  get('pair').hidden=get('effect').hidden=get('diff').hidden=!details
  link('launch',action.title,action.path)
  get('actions').hidden=!action.path
  if(details){
    get('method').textContent=details.method
    get('scope').textContent=details.scope
    get('budget').textContent=details.cost
    get('with').src=base+'assets/light/'+id+'-on.webp'
    get('without').src=base+'assets/light/'+id+'-off.webp'
    split(50)
  }else get('diff').removeAttribute('href')
  get('topics').replaceChildren(...item.related.map(key => {
    const topic = document.createElement('a')
    topic.href = '#' + key
    topic.textContent = terms.get(key).name
    return topic
  }))
  const i=rows.indexOf(item)
  for(const [key,row,caption] of [['prev',rows[i-1],'Previous'],['next',rows[i+1],'Next']]){
    link(key,row&&caption+' · '+row.name,row&&'#'+row.id)
  }
  if(jump){
    showMenu(false)
    get('selected').focus({preventScroll:true})
    if(mobile.matches)article.scrollIntoView({block:'start'})
    else if(article.getBoundingClientRect().top<0)document.querySelector('.browser').scrollIntoView()
  }
  if(!list.hidden){
    const b=button.getBoundingClientRect()
    const l=list.getBoundingClientRect()
    if(b.top<l.top||b.bottom>l.bottom)list.scrollTop+=b.top-l.top-(l.height-b.height)/2
  }
}
const fromUrl=()=>terms.get(location.hash.slice(1))
function refresh(forced,jump=false){
  const q=unaccent(search.value)
  const words=q.split(' ').filter(Boolean)
  const groups=new Set()
  rows=[]
  for(const val of topics){
    const pass=(!selector.value||selector.value===val.section)&&(kind.value==='all'||kind.value===val.link.kind)&&words.every(part=>val.text.includes(part))
    val.button.hidden=!pass
    if(!pass)continue
    rows.push(val)
    groups.add(val.section)
  }
  for(const group of list.querySelectorAll('[data-group]'))group.hidden=!groups.has(group.dataset.group)
  get('found').textContent=rows.length+' / '+topics.length
  reveal.disabled=!rows.length
  if(rows.length){
    const first=q?(rows.find(it=>unaccent(it.name)===q||unaccent(it.en)===q||it.id===q)||rows.find(it=>words.every(part=>it.short.includes(part)))):null
    const next=forced&&rows.includes(forced)?forced:first||rows[0]
    setTopic(next,jump)
    if(!forced)history.replaceState(null,'','#'+next.id)
  }else {
    article.hidden=true
    document.querySelector('.empty').hidden=false
    showMenu(false)
  }
}
function clear(){
  search.value=selector.value=''
  kind.value='all'
}
for(const id of ['reset','empty-reset']) get(id).addEventListener('click',()=>{clear();refresh();showMenu(false);search.focus()})
search.addEventListener('input',()=>{refresh();if(mobile.matches)showMenu(rows.length>1)})
selector.addEventListener('change',()=>{refresh();if(mobile.matches)showMenu(rows.length>1)})
kind.addEventListener('change',()=>{refresh();if(mobile.matches)showMenu(rows.length>1)})
search.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&current&&rows.length){e.preventDefault();setTopic(current,true)}
  if(e.key==='ArrowDown'&&rows.length){
    e.preventDefault();showMenu(true);rows[0].button.focus()
  }
})
list.addEventListener('keydown',e=>{
  if(e.key==='Escape'){showMenu(false);search.focus();return}
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  const row=rows.findIndex(o=>o.button===e.target)
  if(row<0)return
  e.preventDefault()
  const next=rows[row+(e.key==='ArrowUp'?-1:1)]
  if(next)next.button.focus()
  else if(e.key==='ArrowUp')search.focus()
})
list.addEventListener('click',e=>{
  const id=e.target.closest('a')?.dataset.key
  if(id&&current?.id===id&&!e.metaKey&&!e.ctrlKey){e.preventDefault();setTopic(current,true)}
})
addEventListener('hashchange',()=>{
  const item=fromUrl()||terms.get('shadows')
  if(!rows.includes(item))clear()
  refresh(item,true)
})
share.addEventListener('click', async()=>{
  const url=new URL(location.href)
  url.hash=current.id
  try{
    await navigator.clipboard.writeText(url.href)
    share.textContent='Copied'
    copyID=setTimeout(()=>share.textContent=share.dataset.label,1800)
  }catch{window.prompt('Link to article',url.href)}
})
clear()
refresh(fromUrl()||terms.get('shadows'))
