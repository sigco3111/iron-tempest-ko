import {REST_PITCH,MOUSE_GAIN,clampPitch,zoomScale,touchGain,scopeScale} from './aim.js'
import {createUI} from './ui.js'
import {createView} from './render.js'
import {createAudio} from './audio.js'
import {createSim} from './sim.js'
import {LEVELS} from './levels.js'
import {stageOf} from './conditions.js'
import {photoGestures,mobileFullscreen} from './mobile-runtime.js'
import {createMetrics} from './metrics.js'
import {gameKey,isDriveKey,driveAxis} from './keyboard.js'

const mobile=typeof __MOBILE__!=='undefined'&&__MOBILE__
const packed=mobile||(typeof __ONLINE__!=='undefined'&&__ONLINE__)
const ticksPerSecond=60
const metrics=typeof __ONLINE__!=='undefined'&&__ONLINE__&&!(typeof __NO_METRICS__!=='undefined'&&__NO_METRICS__)?createMetrics(ticksPerSecond):null
const canvas=document.querySelector('#game'),root=document.querySelector('#ui')
const storage=mobile?'iron-tempest.mobile.v1':'iron-tempest.v1'
const defaults={mode:'headphones',volume:.8,music:.6,sfx:.9,quality:'high',sensitivity:1,scopeSensitivity:mobile?.75:1,shake:true}
if(mobile)defaults.tapAim=true
const validIndex=i=>Number.isInteger(i)&&i>=0&&i<LEVELS.length
let saved
try{saved=JSON.parse(localStorage.getItem(storage))}catch{}
const cleared=Array.isArray(saved?.cleared)?saved.cleared.filter(validIndex):[]
let selected=validIndex(saved?.selected)?saved.selected:0
const options={...defaults}
for(const key of Object.keys(defaults)){
  const value=saved?.options?.[key]
  if(typeof value!==typeof defaults[key])continue
  if(key==='mode'&&!['headphones','speakers','night'].includes(value))continue
  if(key==='quality'&&!['ultra','high','low'].includes(value))continue
  if(typeof value==='number'){
    const [min,max]=key==='sensitivity'?[.3,2]:key==='scopeSensitivity'?[.3,1.5]:[0,1]
    if(!(value>=min&&value<=max))continue
  }
  options[key]=value
}
function save(){
  try{localStorage.setItem(storage,JSON.stringify({cleared,options,selected}))}catch{}
}
let state='menu',sim,view,audio,previewAudio,previewTimers=[],graphicsLost=false
let aim=0,pitch=REST_PITCH,zoom=false,thermal=false,trigger=false,tap=false,activeInput=false,locked=false
let cursor=null,photo,drag,quality,photoDirty
let aiming=false,independentAim=false
let last=0,elapsed=0,escapeAt=-Infinity
let previousX,previousZ,followYaw=0
const shotOrigin={x:0,z:0,yaw:0,pitch:REST_PITCH}
const keys=new Set(),held=code=>keys.has(code)
let throttle=0,steering=0,mapOpen=false,loadId=0,previewId=0
const toggleScreen=mobile?mobileFullscreen(()=>ui.fullscreenHelp()):null
const clearPhoto=mobile?photoGestures(canvas,()=>state==='photo',orbit):null
function tapFire(){
  activeInput=tap=true
  shotOrigin.yaw=aim
  shotOrigin.pitch=pitch
}
function moveSight(dx,dy,gain){
  if(!dx&&!dy)return
  activeInput=true
  gain*=options.sensitivity*scopeScale(view.lens,options.scopeSensitivity)
  aim+=dx*gain
  pitch=clampPitch(pitch-dy*gain)
}
const headingAt=t=>aim-followYaw*(1-t)
function takeAim(){
  // Start from the last displayed bearing, discarding any unshown hull rotation.
  if(followYaw){
    aim=headingAt(elapsed/tick)
    followYaw=0
  }
}
const touch={
  drive(move,turn){
    if(state!=='playing'||mapOpen)return
    throttle=move;steering=turn
    if(move||turn)activeInput=true
    else if(!aiming)independentAim=false
  },
  aimHeld(down){
    if(down)takeAim()
    else if(!throttle&&!steering)independentAim=false
    aiming=down
  },
  aim(dx,dy){
    if(state!=='playing'||mapOpen)return
    if(dx||dy)independentAim=true
    moveSight(dx,dy,touchGain(canvas.clientHeight,view.fov))
  },
  tapAim(x,y){
    if(!mobile||!options.tapAim||state!=='playing'||mapOpen)return
    const target=view.pickAim(sim,x,y,zoom)
    if(!target)return
    activeInput=independentAim=true
    followYaw=0
    aim=target.yaw
    pitch=target.pitch
  },
  fire(down){
    if(state!=='playing'||mapOpen)return
    trigger=down
    if(down)tapFire()
  },
  zoom(){
    if(state!=='playing'||mapOpen)return
    takeAim()
    activeInput=true
    zoom=!zoom
    if(!zoom)thermal=false
  },
  thermal(){
    if(state!=='playing'||mapOpen)return
    takeAim()
    activeInput=zoom=true
    thermal=!thermal
  },
  center(){
    if(state!=='playing'||mapOpen)return
    activeInput=true
    independentAim=false
    aim=sim.player.yaw
    pitch=REST_PITCH
    followYaw=0
  },
  map(){
    if(state!=='playing')return
    const open=!mapOpen
    release()
    mapOpen=open
    activeInput=true
  },
  enterPhoto(){if(state==='paused')enterPhoto()}
}
const ui=createUI(root,LEVELS,{...touch,metrics,start,resume,restart:()=>start(LEVELS.indexOf(sim.level),true),pause,home,preview,savePhoto,leavePhoto,
  lens(name,value){photo[name]=value; photoDirty=true},
  change(patch){
    Object.assign(options,patch)
    audio?.setOptions(options)
    previewAudio?.setOptions(options)
    save()
  },
  async fullscreen(){
    if(mobile)return toggleScreen()
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{}
  }
})

function stopPreview(){
  if(packed){
    previewId++
    ui.previewLoading(false)
    window.ironPack.cancelUnlock?.()
  }
  previewTimers.forEach(clearTimeout)
  previewTimers=[]
  if(previewAudio&&state==='result')audio?.pause(false)
  previewAudio?.destroy()
  previewAudio=null
}
async function preview(theme='port'){
  stopPreview()
  if(packed){
    const id=previewId
    ui.previewLoading(true)
    try{
      window.ironPack.unlock()
      await window.ironPack.wait('audio',1,()=>{})
      if(id!==previewId)return
      ui.previewLoading(false)
    }catch(error){
      if(id===previewId){
        stopPreview()
        ui.previewLoading(false,'효과음을 불러오지 못했습니다. 다시 불러오세요.')
        console.error(error)
      }
      return
    }
  }
  if(state==='result')audio.pause(true)
  const a=previewAudio=createAudio()
  a.setOptions(options)
  a.scene(theme)
  a.unlock()
  a.update({x:0,z:0,yaw:0,speed:0,turn:0,threat:0,baseDanger:false,occlusion:()=>0,enemies:[],shells:[]})
  a.shot(-104,-60,false)
  previewTimers=[setTimeout(()=>a.shot(14,-5,false),1550),
    setTimeout(()=>a.shot(0,0,true),3050),setTimeout(stopPreview,6900)]
}
root.addEventListener('click',e=>{
  if(e.target.closest('[data-do="back"]'))stopPreview()
},true)

function capture(){
  if(mobile||document.pointerLockElement===canvas)return
  try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
}
function release(){
  keys.clear()
  if(mobile){
    cancelBlur()
    throttle=steering=0
    independentAim=false
    mapOpen=thermal=false
    ui.resetTouch()
    clearPhoto()
  }
  if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
  drag=null
  cursor=null
  activeInput=zoom=trigger=tap=false
  locked=false
  if(document.pointerLockElement===canvas)document.exitPointerLock()
}
function home(){
  loadId++
  state='menu'
  release()
  stopPreview()
  audio?.destroy()
  audio=null
  view?.clear()
  sim=null
  ui.menu(selected,cleared,options)
}
function fail(error,message){
  metrics?.flush()
  console.error(error)
  state='error'
  release()
  audio?.destroy()
  audio=null
  if(packed)window.ironPack.cancelUnlock?.()
  if(mobile)view?.clear()
  ui.error(message||'3D 화면을 불러오지 못했습니다. 브라우저의 WebGL 2와 하드웨어 가속 설정을 확인하세요.')
}
function contextLost(event){
  event.preventDefault()
  graphicsLost=true
  stopPreview()
  pause()
  if(state==='paused'){
    state='recovering'
    ui.recovering()
  }
  if(state==='result')ui.resultWaiting(true)
  view.releaseGPU()
  if(state==='loading'){
    loadId++
    state='error'
    audio?.destroy()
    audio=null
    if(packed)window.ironPack.cancelUnlock?.()
    view.clear()
    ui.error('그래픽 연결이 끊겼습니다. 복구 후 메인 메뉴에서 전투를 다시 시작하세요.')
  }
}
function contextRestored(){
  graphicsLost=false
  if(state!=='recovering'&&state!=='result')return
  view.resize()
  view.frame(sim,0,{shake:false})
  if(state==='result'){ui.resultWaiting(false);return}
  state='paused'
  ui.pause()
}
const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>mobile?setTimeout(resolve,0):requestAnimationFrame(resolve)))
async function start(i,retry=false){
  if(!validIndex(i)||state==='loading')return
  if(graphicsLost){
    if(state!=='result')ui.error('그래픽 복구를 기다리는 중입니다. 잠시 뒤 다시 시도하세요.')
    return
  }
  const reuse=mobile&&retry&&(state==='paused'||state==='result')&&sim.level===LEVELS[i]&&quality===options.quality
  const id=++loadId
  const progress=(fraction,label)=>{if(mobile&&id===loadId)ui.progress(fraction,label)}
  state='loading'
  selected=i
  thermal=false
  save()
  stopPreview()
  release()
  capture()
  if(!reuse)ui.loading(i)
  try{
    audio?.destroy()
    if(packed){
      audio=null
      window.ironPack.unlock()
      if(mobile)toggleScreen(true)
    }
    if(packed&&!reuse){
      progress(0,'전장 리소스 준비')
      await Promise.all([paint(),view?.clear()])
      if(id!==loadId)return
      const level=LEVELS[i]
      try{
        await window.ironPack.wait(level.theme,stageOf(level.seed),f=>progress(.35*f,'전장 리소스 준비'))
      }catch(error){
        if(id===loadId)fail(error,'전장 리소스가 누락되었거나 읽을 수 없습니다. 게임을 다시 여세요.')
        return
      }
      if(id!==loadId)return
      progress(.35,'엔진과 효과음 시작')
      await paint()
      if(id!==loadId)return
    }
    sim=createSim(i,handleEvent)
    aim=sim.player.aim
    pitch=sim.player.pitch
    followYaw=0
    audio=createAudio()
    audio.setOptions(options)
    // Select the room before unlock builds its stereo impulse response.
    audio.scene(sim.level.theme,{grid:sim.grid,blocks:sim.blocks,seed:sim.level.seed})
    audio.unlock()
    if(!reuse){
      if(mobile)progress(.42,'장갑과 사격통제 조립')
      await paint()
      if(id!==loadId)return
      if(view)view.clear()
      else{
        view=createView(canvas)
        // Three must rebuild its renderer before we redraw the paused scene.
        canvas.addEventListener('webglcontextlost',contextLost)
        canvas.addEventListener('webglcontextrestored',contextRestored)
      }
    }
    quality=options.quality
    if(reuse)view.restart(sim)
    else if(mobile){
      progress(.52,'전장 구성')
      await paint()
      if(id!==loadId)return
      await view.load(sim,quality,f=>progress(.65+.21*f,'전장 텍스처 읽기'))
      if(id!==loadId)return
      progress(.87,'전장 셰이더 컴파일')
      await paint()
      if(id!==loadId)return
      await view.compile(sim,false)
      if(id!==loadId)return
      progress(.9,'조종석 셰이더 컴파일')
      await paint()
      if(id!==loadId)return
      await view.compile(sim,true)
      if(id!==loadId)return
      progress(.93,'조종석 렌더링 준비')
      await paint()
      if(id!==loadId)return
      view.warmup(sim)
      progress(.94,'열화상 조준경 준비')
      await paint()
      if(id!==loadId)return
      view.warmSensor(sim)
      progress(.95,'첫 화면 그리기')
      await paint()
      if(id!==loadId)return
      view.frame(sim,0)
      progress(1,'전장 준비 완료')
      await paint()
    }else await view.load(sim,quality)
    if(id!==loadId)return
    ui.playing(i)
    state='playing'
    resetClock()
    audio.cue('start')
    render(0)
    metrics?.start()
    if(document.hidden)pause()
    else if(!document.hasFocus())onBlur()
  }catch(error){if(id===loadId)fail(error)}
}
function enterPhoto(){
  metrics?.flush()
  state='photo'
  release()
  audio.pause(true)
  photo={yaw:sim.player.yaw+.68,pitch:.29,distance:11,focus:0,aperture:(mobile?quality!=='ultra':quality==='low')?0:.42}
  ui.photo(photo,quality,sim.time)
  drawPhoto()
}
function drawPhoto(){
  view.frame(sim,0,{photo,aim:sim.player.aim,shake:false})
  ui.photoReadout(photo)
  photoDirty=false
}
function leavePhoto(){
  if(state!=='photo'||document.hidden||!document.hasFocus())return
  release()
  state='paused'
  resume()
}
function savePhoto(){
  if(state!=='photo')return
  drawPhoto()
  const level=String(LEVELS.indexOf(sim.level)+1).padStart(2,'0')
  const name='Iron-Tempest-Level-'+level+'-'+Date.now()+'.png'
  canvas.toBlob(blob=>{
    if(!blob){ui.photoError();return}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download=name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  },'image/png')
}
function orbit(x,y,z){
  photo.yaw+=x
  photo.pitch=Math.min(1.3,Math.max(.04,photo.pitch+y))
  photo.distance=Math.min(24,Math.max(5,photo.distance+z))
  photoDirty=true
}
function pause(){
  if(state!=='playing'&&state!=='photo')return
  metrics?.flush()
  state='paused'
  release()
  audio.pause(true)
  ui.pause()
}
function resume(){
  if(state!=='paused')return
  stopPreview()
  capture()
  audio.pause(false)
  activeInput=true
  ui.playing(selected)
  resetClock()
  state='playing'
  render(0)
}
function result(){
  state='result'
  release()
  metrics?.flush()
  const win=sim.status==='won'
  if(win)metrics?.clear()
  if(win&&!cleared.includes(selected))cleared.push(selected)
  audio.cue(win?'win':'lose')
  ui.result(win,sim)
  if(win&&selected<LEVELS.length-1)selected++
  save()
}
function handleEvent(e){
  view.event(e)
  ui.event(e)
  switch(e.type){
    case 'shot':audio.shot(e.x,e.z,e.player);break
    case 'impact':audio.impact(e.x,e.z,e.kind);break
    case 'damage':audio.cue('hit');break
    case 'pickup':audio.cue('pickup');break
    case 'warning':audio.cue('ready');break
  }
}

document.addEventListener('pointerlockchange',()=>{
  cursor=null
  const wasLocked=locked
  locked=document.pointerLockElement===canvas
  if(locked&&state!=='playing'&&state!=='loading')release()
  if(!locked&&wasLocked&&state==='playing'){
    escapeAt=performance.now()
    pause()
  }
})
function suspend(){
  if(packed&&state!=='loading')stopPreview()
  pause()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
let blurTimer
function cancelBlur(){
  clearTimeout(blurTimer)
  blurTimer=undefined
}
function onBlur(){
  if(!mobile||state!=='playing'||document.hidden)return suspend()
  // Mobile browser chrome can briefly take focus without hiding the game.
  if(blurTimer)return
  blurTimer=setTimeout(()=>{
    blurTimer=undefined
    if(state==='playing'&&!document.hasFocus())suspend()
  },200)
}
window.addEventListener('blur',onBlur)
if(mobile)window.addEventListener('focus',cancelBlur)
let landscape=mobile&&canvas.clientWidth>canvas.clientHeight
function resize(){
  cursor=null
  if(graphicsLost)return
  if(!mobile){view?.resize();photoDirty=true;return}
  const nextLandscape=canvas.clientWidth>canvas.clientHeight
  if(landscape!==nextLandscape){
    landscape=nextLandscape
    ui.resetTouch()
    tap=false
  }
  if(!view||!sim||!view.resize())return
  clearPhoto()
  if(state==='photo')drawPhoto()
  else if(state==='playing')render(0)
  else if(state==='paused'||state==='result')view.frame(sim,0,{shake:false})
}
window.addEventListener('resize',resize)
if(mobile&&window.ResizeObserver)new ResizeObserver(resize).observe(canvas)
window.addEventListener('pagehide',e=>{
  metrics?.flush()
  if(e.persisted){suspend();return}
  loadId++
  stopPreview()
  audio?.destroy()
  view?.destroy()
})
const controls=['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyT','Space','Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight']
window.addEventListener('keydown',e=>{
  const code=gameKey(e)
  if(e.ctrlKey||e.metaKey||e.altKey||e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])'))return
  if(e.isComposing&&!(state==='playing'&&isDriveKey(code)))return
  if(code==='Escape'||code==='KeyP'){
    if(e.repeat)return
    if(code==='Escape'){
      if(performance.now()-escapeAt<220)return
      if(mobile&&state==='loading'){home();return}
      stopPreview()
      if(ui.onEscape())return
    }
    if(state==='playing'||state==='photo')pause()
    else if(state==='paused')resume()
    return
  }
  if(code==='KeyF'&&!e.repeat&&!document.hidden&&document.hasFocus()){
    if(state==='playing')enterPhoto()
    else if(state==='photo')leavePhoto()
    return
  }
  if(state==='photo'){
    if(code==='KeyH'&&!e.repeat)ui.togglePhoto()
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Equal','Minus','NumpadAdd','NumpadSubtract'].includes(code))return
    e.preventDefault()
    if(!e.repeat)keys.add(code)
    return
  }
  if(state!=='playing'||!controls.includes(code))return
  e.preventDefault()
  // Reject a stale repeat after losing focus or changing game screens.
  if(e.repeat&&!held(code))return
  activeInput=true
  if(code==='KeyQ')touch.center()
  if(code==='KeyT'&&!e.repeat){
    thermal=!thermal
    if(!zoom)ui.event({type:'optic',label:thermal?'열화상 준비 · 오른쪽 버튼을 눌러 조준경 사용':'광학 조준경으로 전환했습니다'})
  }
  if(code==='Space'&&!e.repeat)tapFire()
  keys.add(code)
})
window.addEventListener('keyup',e=>keys.delete(gameKey(e)))
canvas.addEventListener('contextmenu',e=>e.preventDefault())
if(!mobile){
canvas.addEventListener('pointerdown',e=>{
  if(state!=='photo'||e.button!==0)return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
})
canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  orbit((drag.x-e.clientX)*.005,(e.clientY-drag.y)*.004,0)
  drag.x=e.clientX
  drag.y=e.clientY
})
canvas.addEventListener('lostpointercapture',()=>{drag=null})
canvas.addEventListener('wheel',e=>{
  if(state!=='photo')return
  e.preventDefault()
  orbit(0,0,e.deltaY*(e.deltaMode ? .4 : .012))
},{passive:false})
canvas.addEventListener('mousedown',e=>{
  if(state!=='playing')return
  if(!locked)cursor={x:e.clientX,y:e.clientY}
  activeInput=true
  if(e.button===0){trigger=true;tapFire()}
  if(e.button===2)zoom=true
  if(!locked)capture()
})
window.addEventListener('mouseup',e=>{
  if(e.button===0)trigger=false
  if(e.button===2)zoom=false
})
canvas.addEventListener('mouseleave',()=>{cursor=null})
window.addEventListener('mousemove',e=>{
  if(state!=='playing'||(!locked&&e.target!==canvas))return
  let dx=e.movementX,dy=e.movementY
  if(!locked){
    const previous=cursor
    cursor={x:e.clientX,y:e.clientY}
    if(!previous||held('ShiftLeft')||held('ShiftRight'))return
    dx=cursor.x-previous.x
    dy=cursor.y-previous.y
  }
  moveSight(dx,dy,MOUSE_GAIN*zoomScale(view.fov))
})
}
const turn=()=>driveAxis(held,'KeyD','KeyA',mobile?steering:0)
function resetClock(){
  followYaw=0
  elapsed=0
  last=performance.now()
  previousX=previousZ=null
}
function render(dt){
  const p=sim.player
  audio.update({time:sim.time,x:p.x,z:p.z,yaw:aim,speed:Math.abs(p.speed)/13,turn:turn(),
    threat:sim.threat,baseDanger:sim.baseDanger,occlusion:sim.occlusion,enemies:sim.enemies,shells:sim.shells})
  // Only interpolate completed movement. Mobile hull steering already
  // advances the next aim after step(), so direct turret input stays immediate.
  const t=previousX===null||sim.status!=='playing'?1:elapsed/tick
  const x=t===1?p.x:previousX+(p.x-previousX)*t
  const z=t===1?p.z:previousZ+(p.z-previousZ)*t
  // A high-refresh display may draw again before the tap reaches a physics step.
  if(!tap){
    shotOrigin.x=x
    shotOrigin.z=z
  }
  const heading=headingAt(t)
  view.frame(sim,dt,{x,z,aim:heading,pitch,zoom,thermal:zoom&&thermal,shake:options.shake,activeInput})
  ui.hud(sim,{zoom,fov:view.fov,thermal:zoom&&thermal,target:sim.target(heading,pitch,x,z),map:(mobile&&mapOpen)||held('Tab'),aim:heading})
}
const tick=1/ticksPerSecond
function frame(now){
  requestAnimationFrame(frame)
  if(state!=='playing'&&state!=='photo')return
  const dt=Math.min(.1,Math.max(0,(now-last)/1000))
  last=now
  try{
    if(state==='photo'){
      const x=held('ArrowRight')-held('ArrowLeft'),y=held('ArrowUp')-held('ArrowDown')
      const z=(held('Minus')||held('NumpadSubtract'))-(held('Equal')||held('NumpadAdd'))
      if(x||y||z)orbit(x*dt*1.3,y*dt*.8,z*dt*8)
      if(photoDirty)drawPhoto()
      return
    }
    moveSight(held('ArrowRight')-held('ArrowLeft'),held('ArrowDown')-held('ArrowUp'),dt*zoomScale(view.fov))
    elapsed+=dt
    while(elapsed>=tick&&sim.status==='playing'){
      previousX=sim.player.x
      previousZ=sim.player.z
      const yaw=sim.player.yaw
      sim.step(tick,{move:driveAxis(held,'KeyW','KeyS',mobile?throttle:0),turn:turn(),aim,pitch,
        fire:tap||trigger||held('Space'),shotOrigin:tap?shotOrigin:undefined})
      metrics?.tick()
      followYaw=0
      if(mobile&&steering&&!held('KeyA')&&!held('KeyD')&&!zoom&&!aiming&&!independentAim){
        const delta=sim.player.yaw-yaw
        followYaw=Math.atan2(Math.sin(delta),Math.cos(delta))
        aim+=followYaw
      }
      tap=false
      elapsed-=tick
    }
    render(dt)
    if(sim.status!=='playing')result()
  }catch(error){fail(error)}
}
home()
metrics?.view()
requestAnimationFrame(frame)
