const header=document.querySelector('.mast')
const nav=document.querySelector('#toggle-nav')
function setMenu(open) {
  nav?.setAttribute('aria-expanded',String(open))
  header?.classList.toggle('expanded',open)
}
nav?.addEventListener('click',()=>setMenu(nav.getAttribute('aria-expanded')!=='true'))
document.addEventListener('click',ev=>{
  if (!header?.contains(ev.target) || ev.target.closest('a')) setMenu(false)
})
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && nav?.getAttribute('aria-expanded')==='true'){
    setMenu(false)
    nav.focus()
  }
})
