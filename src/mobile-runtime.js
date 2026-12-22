// Only photo mode owns the canvas. Combat pointers belong to the HUD.
export function photoGestures(canvas,enabled,orbit){
  const points=new Map()
  function span(){
    const [a,b]=points.values()
    return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled()||points.size>=2)return
    canvas.setPointerCapture(e.pointerId)
    points.set(e.pointerId,e)
  })
  canvas.addEventListener('pointermove',e=>{
    const old=points.get(e.pointerId)
    if(!old)return
    const before=points.size===2?span():0
    points.set(e.pointerId,e)
    if(points.size===2)orbit(0,0,(before-span())*.045)
    else orbit((old.clientX-e.clientX)*.008,(e.clientY-old.clientY)*.006,0)
  })
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(event,e=>points.delete(e.pointerId))
  return ()=>{
    for(const id of points.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
    points.clear()
  }
}

// A manual request (including an exit) also consumes the single automatic attempt.
export function mobileFullscreen(help){
  let attempted=false,manual=false
  const el=document.documentElement
  function failed(){
    if(manual)help()
    manual=false
  }
  document.addEventListener('webkitfullscreenerror',failed)
  document.addEventListener('webkitfullscreenchange',()=>{manual=false})
  return async function toggle(auto=false){
    if(auto&&attempted)return
    attempted=true
    manual=!auto
    try{
      if(document.fullscreenElement||document.webkitFullscreenElement){
        if(!auto)await (document.fullscreenElement?document.exitFullscreen():document.webkitExitFullscreen())
        return
      }
      if(navigator.standalone||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches)return
      if(el.requestFullscreen&&document.fullscreenEnabled!==false)await el.requestFullscreen({navigationUI:'hide'})
      else if(el.webkitRequestFullscreen&&document.webkitFullscreenEnabled!==false)await el.webkitRequestFullscreen()
      else failed()
    }catch{failed()}
  }
}
