import sight from '../assets/icons/crosshair.svg'

export const controls = `
  <div class="it-drive">
    <div class="it-stick" data-touch="stick" aria-label="移动摇杆"><i></i></div>
  </div>
  <button data-touch="fire">${sight}开火</button>
  <button data-touch="zoom" aria-pressed="false">开镜</button>
  <button data-touch="thermal" aria-pressed="false">白热</button>
  <button data-touch="center">回正<small></small></button>`

export function bindTouch(root,actions) {
  const pointers=new Map()
  function release(id) {
    const p=pointers.get(id)
    if(!p) return
    pointers.delete(id)
    if(p.el.hasPointerCapture(id)) p.el.releasePointerCapture(id)
    p.el.classList.remove('held')
    if(p.key==='stick') {
      p.el.firstElementChild.style.transform=''
      p.el.style.removeProperty('--stick-x')
      p.el.style.removeProperty('--stick-y')
      actions.drive(0,0)
    }
    if(p.key==='fire') actions.fire(false)
    if(p.key==='aim'||p.key==='fire') actions.aimHeld([...pointers.values()].some(t=>t.key==='aim'||t.key==='fire'))
  }
  function resetTouch() {
    for(const id of pointers.keys()) release(id)
  }
  function move(e) {
    const p=pointers.get(e.pointerId)
    if(!p) return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(p.tap&&Math.hypot(e.clientX-p.tap.x,e.clientY-p.tap.y)>4)p.tap=null
    if(p.key==='stick') {
      const length=Math.hypot(dx,dy)
      const scale=1/Math.max(length,p.radius)
      p.el.firstElementChild.style.transform=`translate(${dx*scale*p.radius}px,${dy*scale*p.radius}px)`
      const gain=Math.max(0,Math.min(1,(length-4)/(p.radius-4)))/Math.max(1,length)
      actions.drive(-dy*gain,dx*gain)
    } else if(p.key==='fire'||p.key==='aim') {
      if(p.key==='fire'&&!p.dragging) {
        const length=Math.hypot(dx,dy)
        if(length<=4) return
        p.dragging=true
        const gain=(length-4)/length
        actions.aim(dx*gain,dy*gain)
      } else actions.aim(dx,dy)
      p.x=e.clientX
      p.y=e.clientY
    }
  }
  root.addEventListener('pointerdown',e=>{
    if(root.dataset.view!=='battle'||e.button!==0||e.target.closest('[data-do]')) return
    if(root.querySelector('.it-map.it-big')) {
      actions.map()
      return
    }
    const drive=e.target.closest('.it-drive')
    const el=drive?drive.firstElementChild:e.target.closest('[data-touch]')||root
    const key=el.dataset.touch||'aim'
    if([...pointers.values()].some(p=>p.key===key)) return
    const p={key,el,x:e.clientX,y:e.clientY}
    const floating=drive&&e.target===drive
    if((key==='aim'||floating)&&(e.pointerType==='touch'||e.pointerType==='pen'))
      p.tap={x:p.x,y:p.y,start:e.timeStamp}
    pointers.set(e.pointerId,p)
    if(key==='aim'||key==='fire') actions.aimHeld(true)
    el.setPointerCapture(e.pointerId)
    el.classList.add('held')
    if(key==='stick') {
      if(floating) {
        // Clamp only the artwork. The actual touchdown remains neutral.
        const rect=drive.getBoundingClientRect()
        el.style.setProperty('--stick-x',p.x-rect.left+'px')
        el.style.setProperty('--stick-y',p.y-rect.top+'px')
      } else {
        const rect=el.getBoundingClientRect()
        p.x=rect.left+rect.width/2
        p.y=rect.top+rect.height/2
      }
      p.radius=36
      move(e)
    } else if(key==='fire') actions.fire(true)
    else if(key!=='aim') actions[key]()
  })
  root.addEventListener('pointermove',move)
  root.addEventListener('pointerup',e=>{
    const tap=pointers.get(e.pointerId)?.tap
    if(tap&&e.timeStamp-tap.start<260&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=4)
      actions.tapAim(e.clientX,e.clientY)
    release(e.pointerId)
  })
  for(const event of ['pointercancel','lostpointercapture'])
    root.addEventListener(event,e=>release(e.pointerId))
  return resetTouch
}

export function briefing(root,title,subtitle,back) {
  root.innerHTML=`<div class="it-brief">
    <small>${subtitle}</small><h2>${title}</h2>
    <p>守住基地，消灭所有敌军</p>
    <div class="it-training">
      <div class="it-range"><i></i><b>${sight}</b></div>
      <button type="button">试射</button>
    </div>
    <p class="it-tip">左右拖动准星，对准红靶后点试射</p>
    <div class="it-stage"><span>准备战场</span><output>0%</output></div>
    <progress max="1" value="0"></progress>
    <footer>${back}<span>载入完成后自动出战</span></footer>
  </div>`
  const range=root.querySelector('.it-range'),target=range.querySelector('i'),reticle=range.querySelector('b')
  let id
  function track(e) {
    if(id!==e.pointerId) return
    const rect=range.getBoundingClientRect()
    reticle.style.left=Math.max(16,Math.min(rect.width-16,e.clientX-rect.left))+'px'
  }
  range.onpointerdown=e=>{
    if(id!=null) return
    id=e.pointerId
    range.setPointerCapture(id)
    track(e)
  }
  range.onpointermove=track
  range.onlostpointercapture=e=>{ if(id===e.pointerId) id=null }
  root.querySelector('.it-training button').onclick=()=>{
    const hit=Math.abs(reticle.offsetLeft-target.offsetLeft)<=target.offsetWidth/2
    root.querySelector('.it-tip').textContent=hit?'命中！开启点按瞄准后，点敌车再按开火':'未命中，左右拖动准星再试一次'
    if(hit) target.style.left=target.offsetLeft>range.clientWidth/2?'24%':'76%'
  }
}
