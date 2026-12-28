// Keep page helpers private when the same widget appears on a chapter or on the home page.
;(()=>{
'use strict'
const get=id=>document.getElementById(id)
const data=JSON.parse(get('jump-tape').textContent)
const dial=get('jump-at'), play=get('jump-play')
const vm=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(data.bytes),c=>c.charCodeAt(0))),{math:Math}).exports
const tape=data.words.flatMap(([input,n])=>Array(n).fill(input&~16))
const x=v=>Math.round((v+10)*36)
const y=v=>Math.round(171-v*28)
const scenery=get('jump-level')
function add(tag,attrs){
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value)
  scenery.append(node)
}
const rect=(x,y,width,height,fill,rx=0)=>add('rect',{x,y,width,height,fill,rx})
const circle=(cx,cy,r,fill)=>add('circle',{cx,cy,r,fill})
for(const [kind,u,v,w] of data.items){
  const l=x(u-w/2),top=y(v),cx=x(u)
  if(kind==='floor'){
    const width=x(u+w/2)-l
    rect(l,top,width,210,'#744837')
    rect(l+8,top,width-16,210,'#ad6344')
    rect(l+8,top,width-16,210,'url(#rock)')
    rect(l,top,width,14,'#33573a')
    rect(l,top,width,8,'#94b167')
    for(let j=1;j<11;j++)rect(l+j*width/12,top+8,6,6+(j*9)%21,'#33573a',3)
    for(const [a,b] of [[.08,24],[.14,43],[.20,29]]){
      const vx=l+width*a
      rect(vx-2,top-b,5,b,'#614534')
      circle(vx,top-b,10,'#497554')
      circle(vx-5,top-b-6,9,'#7b9753')
      circle(vx+2,top-b-8,3,'#eb7d36')
    }
  }else if(kind==='light'){
    circle(cx,top-5,11,'#ffe57666')
    circle(cx,top-5,7,'#c64715')
    circle(cx,top-6,5,'#fff789')
  }else if(kind==='pad'){
    rect(l,top-5,Math.round(w*36),5,'#ed662c')
  }else if(kind==='portal'){
    rect(cx-17,top-41,34,41,'#164743',8)
    rect(cx-11,top-35,22,36,'#a2dcbd',6)
  }
}
function replay(press){
  const track=[]
  vm.start()
  const point=()=>({x:x(vm.playerX.value),y:y(vm.playerY.value),drops:vm.falls.value})
  track.push(point())
  for(let i=1;i<=tape.length;i++){
    vm.advance(tape[i-1]|(i>=press&&i<press+data.hold?16:0))
    track.push(point())
  }
  const line=track.map(({x,y,drops},i)=>(i>0&&drops===track[i-1].drops?'L':'M')+x+' '+y).join(' ')
  return {line,track,won:!!vm.won.value,lights:vm.lights.value,score:vm.score.value}
}
let run,request=0
function pose(tick){
  const point=run.track[tick]
  get('runner').setAttribute('transform','translate('+point.x+','+point.y+')')
}
function stop(){
  cancelAnimationFrame(request)
  play.textContent='Replay'
  request=0
}
function show(press){
  stop()
  dial.value=String(press)
  run=replay(press)
  get('jump-line').setAttribute('d',run.line)
  const score=get('jump-score')
  score.textContent=(run.won?'Won':'Unfinished')+' · '+run.lights+'/3 lights · '+run.score+' points'
  score.classList.toggle('won',run.won)
  get('jump-tick').textContent=String(press)
  const delta=press-data.original
  get('jump-shift').textContent=!delta?'Original':Math.abs(delta)+' ticks '+(delta<0?'earlier':'later')
  dial.setAttribute('aria-valuetext','Tick '+press+', '+score.textContent)
  for(const b of document.querySelectorAll('[data-press]'))b.setAttribute('aria-pressed',String(+b.dataset.press===press))
  let highest=0
  for(let k=1;k<run.track.length;k++){
    const point=run.track[k]
    if(point.drops)break
    if(point.x>x(2.5))break
    if(point.y<run.track[highest].y)highest=k
  }
  pose(highest)
}
play.onclick=()=>{
  if(request){stop();return}
  const start=performance.now()
  play.textContent='Pause'
  function render(now){
    const t=Math.max(0,Math.floor((now-start)*data.hz/1000))
    pose(Math.min(t,data.ticks))
    if(t>=data.ticks)stop()
    else request=requestAnimationFrame(render)
  }
  request=requestAnimationFrame(render)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
dial.oninput=()=>show(+dial.value)
for(const b of document.querySelectorAll('[data-press]'))b.onclick=()=>show(+b.dataset.press)
get('jump-ghost').setAttribute('d',replay(data.original).line)
show(+dial.value)
})()
